import Foundation
import WatchConnectivity
import WidgetKit

private enum RecordDateCodec {
    static func date(from value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return fractional.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }
}
// Same association policy as the iPhone: 15 min early / 180 min late.
struct WatchDose: Identifiable, Equatable {
    let scheduleId: String
    let medicine: String
    let at: Date
    let intervalMinutes: Int

    var id: String { "\(scheduleId)|\(Int64((at.timeIntervalSince1970 * 1000).rounded()))" }
    var scheduledAt: String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: at)
    }
}

struct WatchCheckinRequest: Identifiable {
    let id = UUID()
    let medicine: String
    let choices: [WatchDose]
    let notification: WatchDose?
    let actual: Date
}

enum WatchCheckinPolicy {
    enum Decision: Equatable {
        case direct(WatchDose?)
        case review([WatchDose])
    }

    static func key(_ value: String) -> String {
        value.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "pt-BR"))
    }

    static func minute(_ value: Date) -> Date {
        Date(timeIntervalSince1970: floor(value.timeIntervalSince1970 / 60) * 60)
    }

    static func isEarly(_ dose: WatchDose, at actual: Date) -> Bool {
        dose.at.timeIntervalSince(minute(actual)) > 15 * 60
    }

    static func decision(medicine: String, at actual: Date, doses: [WatchDose], notification: WatchDose? = nil) -> Decision {
        let now = minute(actual)
        let matching = doses.filter { key($0.medicine) == key(medicine) }.sorted { $0.at < $1.at }
        let recent = matching.filter {
            let delta = now.timeIntervalSince($0.at)
            return delta >= -15 * 60 && delta <= Double(max(1440, $0.intervalMinutes)) * 60
        }
        let next = matching.first { $0.at >= now }
        let context = notification.flatMap { n in key(n.medicine) == key(medicine) ? n : nil }
        let contextIsOpen = context.map { n in matching.contains { $0.id == n.id } } ?? false
        let late = recent.contains { now.timeIntervalSince($0.at) > 180 * 60 }
        let contextNeedsReview = context.map { !contextIsOpen || isEarly($0, at: now) || now.timeIntervalSince($0.at) > 180 * 60 } ?? false
        if late || contextNeedsReview {
            var choices = recent
            for candidate in [context, next].compactMap({ $0 }) where !choices.contains(where: { $0.id == candidate.id }) {
                choices.append(candidate)
            }
            return .review(choices.sorted { $0.at < $1.at })
        }
        if let context { return .direct(context) }
        let nearest = recent.filter { now.timeIntervalSince($0.at) <= 180 * 60 }.min {
            let a = abs($0.at.timeIntervalSince(now)), b = abs($1.at.timeIntervalSince(now))
            return a == b ? $0.at < $1.at : a < b
        }
        if let nearest { return .direct(nearest) }
        if let next { return .review([next]) }
        return .direct(nil)
    }
}

import Combine

@MainActor
final class WatchSessionManager: NSObject, ObservableObject {
    @Published var medicines: [String] = []
    @Published var locale = "pt-BR"
    @Published var texts: [String: String] = [:]
    @Published private(set) var projectionOccurrences: [[String: String]] = []
    @Published private(set) var todayPlanned: Int = 0
    @Published private(set) var todayTaken: Int = 0
    @Published private(set) var nextScheduledAt: Date? = nil
    @Published var deliveryMessage: String?
    @Published var notificationConfirmationMedicine: String?
    @Published var checkinRequest: WatchCheckinRequest?
    private let claimedDosesKey = "mm.assistente.watch.claimedDoses.v1"
    private let cachedWatchStateKey = "mm.assistente.watch.cachedState.v1"

    private struct MedicationEvent: Codable, Equatable {
        let id: String
        let medicine: String
        let occurredAt: String
        let localDate: String
        let localTime: String
        let scheduleId: String?
        let scheduledAt: String?
        let associationExplicit: Bool?
        let registeredAt: String?

        var dictionary: [String: Any] {
            var payload: [String: Any] = [
                "type": "medicationTaken",
                "id": id,
                "medicine": medicine,
                "occurredAt": occurredAt,
                "localDate": localDate,
                "localTime": localTime
            ]
            if let scheduleId, !scheduleId.isEmpty { payload["scheduleId"] = scheduleId }
            if let scheduledAt, !scheduledAt.isEmpty { payload["scheduledAt"] = scheduledAt }
            if let associationExplicit { payload["associationExplicit"] = associationExplicit }
            if let registeredAt { payload["registeredAt"] = registeredAt }
            return payload
        }
    }

    private let pendingEventsKey = "mm.assistente.watch.outgoingMedicationEvents.v1"
    private let synchronizationResetAtKey = "mm.assistente.watch.lastSynchronizationResetAt.v1"
    private let lastAppliedStateSourceIDKey = "mm.assistente.watch.lastAppliedStateSourceID.v1"
    private let lastAppliedStateRevisionKey = "mm.assistente.watch.lastAppliedStateRevision.v1"
    private let retiredStateSourceIDsKey = "mm.assistente.watch.retiredStateSourceIDs.v1"
    private let maxRetiredStateSourceIDs = 16
    private let maxPendingEvents = 10_000
    private var backgroundTransferIDs = Set<String>()
    private var immediateTransferIDs = Set<String>()
    private var quietEventIDs = Set<String>()
    private static let immediateSendFallbackSeconds: TimeInterval = 1.5

    // Impede que o timer de uma confirmação antiga apague
    // uma mensagem mais recente.
    private var deliveryMessageGeneration = 0
    private var notificationConfirmationGeneration = 0

    override init() {
        super.init()

        guard WCSession.isSupported() else {
            return
        }

        let session = WCSession.default
        session.delegate = self
        session.activate()

        if let cached = UserDefaults.standard.dictionary(forKey: cachedWatchStateKey) {
            apply(context: cached)
        }
        apply(context: session.receivedApplicationContext)
    }

    func text(_ key: String, fallback: String) -> String {
        texts[key] ?? Bundle.main.localizedString(forKey: key, value: fallback, table: nil)
    }

    private var openDoses: [WatchDose] {
        projectionOccurrences.compactMap { item in
            guard let id = item["scheduleId"], !id.isEmpty,
                  let medicine = item["medicine"], !medicine.isEmpty,
                  let at = RecordDateCodec.date(from: item["at"] ?? "") else { return nil }
            return WatchDose(scheduleId: id, medicine: medicine, at: at,
                             intervalMinutes: Int(item["intervalMinutes"] ?? "") ?? 1440)
        }
    }

    func registerMedication(_ rawMedicine: String) {
        let medicine = Self.normalizedMedicine(rawMedicine)
        guard !medicine.isEmpty, checkinRequest == nil else { return }
        beginCheckin(medicine: medicine, notification: nil)
    }

    func registerScheduledMedicationFromNotification(
        medicine rawMedicine: String,
        scheduleId rawScheduleId: String,
        scheduledAt rawScheduledAt: String
    ) {
        let medicine = Self.normalizedMedicine(rawMedicine)
        let scheduleId = rawScheduleId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !medicine.isEmpty, !scheduleId.isEmpty, let at = RecordDateCodec.date(from: rawScheduledAt), checkinRequest == nil else { return }
        let dose = WatchDose(scheduleId: String(scheduleId.prefix(100)), medicine: medicine, at: at, intervalMinutes: 1440)
        guard !claimedDoseIDs().contains(dose.id) else {
            showDeliveryMessage(text("unavailable", fallback: "A dose mudou. Confira e tente novamente."), dismissAfter: 3)
            return
        }
        beginCheckin(medicine: medicine, notification: dose)
    }

    private func beginCheckin(medicine: String, notification: WatchDose?) {
        let now = Date()
        switch WatchCheckinPolicy.decision(medicine: medicine, at: now, doses: openDoses, notification: notification) {
        case .direct(let dose):
            _ = commitMedication(medicine: medicine, actual: now, dose: dose, notification: notification != nil)
        case .review(let choices):
            checkinRequest = WatchCheckinRequest(medicine: medicine, choices: choices, notification: notification, actual: WatchCheckinPolicy.minute(now))
        }
    }

    func finishCheckin(_ request: WatchCheckinRequest, actual: Date, dose: WatchDose?, confirmedEarly: Bool) -> Bool {
        guard checkinRequest?.id == request.id, actual <= Date() else { return false }
        if let dose {
            guard request.choices.contains(where: { $0.id == dose.id }), !claimedDoseIDs().contains(dose.id),
                  openDoses.contains(where: { $0.id == dose.id }) || request.notification?.id == dose.id else {
                checkinRequest = nil
                showDeliveryMessage(text("unavailable", fallback: "A dose mudou. Confira e tente novamente."), dismissAfter: 3)
                return false
            }
            guard !WatchCheckinPolicy.isEarly(dose, at: actual) || confirmedEarly else { return false }
        }
        guard commitMedication(medicine: request.medicine, actual: actual, dose: dose, notification: request.notification != nil) else { return false }
        checkinRequest = nil
        return true
    }

    private func commitMedication(medicine: String, actual: Date, dose: WatchDose?, notification: Bool) -> Bool {
        if let dose, claimedDoseIDs().contains(dose.id) { return false }
        let event = makeMedicationEvent(medicine: medicine, actual: actual, scheduleId: dose?.scheduleId, scheduledAt: dose?.scheduledAt)
        guard appendPendingEvent(event) else {
            showDeliveryMessage(text("saveFailed", fallback: "Não foi possível salvar"))
            return false
        }
        if let dose {
            var claims = UserDefaults.standard.dictionary(forKey: claimedDosesKey) as? [String: Double] ?? [:]
            claims[dose.id] = Date().timeIntervalSince1970
            UserDefaults.standard.set(claims, forKey: claimedDosesKey)
            applyOptimisticProjection(scheduleId: dose.scheduleId, scheduledAt: dose.scheduledAt, medicine: medicine)
        }
        if notification {
            quietEventIDs.insert(event.id)
            showNotificationConfirmation(medicine: medicine)
        } else {
            showDeliveryMessage(text("sending", fallback: "Enviando…"))
        }
        transmit(event)
        return true
    }

    private func claimedDoseIDs() -> Set<String> {
        let now = Date().timeIntervalSince1970
        let claims = UserDefaults.standard.dictionary(forKey: claimedDosesKey) as? [String: Double] ?? [:]
        var result = Set(claims.filter { now - $0.value <= 72 * 3600 }.keys)
        for event in loadPendingEvents() {
            if let id = event.scheduleId, let at = RecordDateCodec.date(from: event.scheduledAt ?? "") {
                result.insert(WatchDose(scheduleId: id, medicine: event.medicine, at: at, intervalMinutes: 1440).id)
            }
        }
        return result
    }

    private static func normalizedMedicine(_ rawMedicine: String) -> String {
        String(
            rawMedicine
                .split(whereSeparator: { $0.isWhitespace })
                .joined(separator: " ")
                .trimmingCharacters(in: .whitespacesAndNewlines)
                .prefix(80)
        )
    }

    private func showNotificationConfirmation(medicine: String) {
        notificationConfirmationGeneration += 1
        let generation = notificationConfirmationGeneration
        notificationConfirmationMedicine = medicine

        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(2))
            guard let self, self.notificationConfirmationGeneration == generation else { return }
            self.notificationConfirmationMedicine = nil
        }
    }

    // Exibe o estado atual da entrega. Confirmações de sucesso podem
    // desaparecer automaticamente sem apagar mensagens posteriores.
    private func showDeliveryMessage(
        _ message: String,
        dismissAfter seconds: Double? = nil
    ) {
        deliveryMessageGeneration += 1
        let generation = deliveryMessageGeneration

        deliveryMessage = message

        guard let seconds else {
            return
        }

        Task { @MainActor [weak self] in
            try? await Task.sleep(
                for: .seconds(seconds)
            )

            guard let self else {
                return
            }

            guard self.deliveryMessageGeneration == generation else {
                return
            }

            self.deliveryMessage = nil
        }
    }

    private func makeMedicationEvent(
        medicine: String,
        actual: Date,
        scheduleId: String? = nil,
        scheduledAt: String? = nil
    ) -> MedicationEvent {
        let now = actual
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current

        let year = calendar.component(
            .year,
            from: now
        )

        let month = calendar.component(
            .month,
            from: now
        )

        let day = calendar.component(
            .day,
            from: now
        )

        let hour = calendar.component(
            .hour,
            from: now
        )

        let minute = calendar.component(
            .minute,
            from: now
        )

        return MedicationEvent(
            id: UUID().uuidString,
            medicine: medicine,
            occurredAt: ISO8601DateFormatter().string(from: now),
            localDate: String(
                format: "%04d-%02d-%02d",
                year,
                month,
                day
            ),
            localTime: String(
                format: "%02d:%02d",
                hour,
                minute
            ),
            scheduleId: scheduleId,
            scheduledAt: scheduledAt,
            associationExplicit: true,
            registeredAt: ISO8601DateFormatter().string(from: Date())
        )
    }

    private func apply(
        context: [String: Any]
    ) {
        guard !context.isEmpty else { return }

        let incomingRevision = Self.int64(context["stateRevision"]) ?? 0
        let incomingSourceID = String(context["stateSourceID"] as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let lastSourceID = UserDefaults.standard.string(forKey: lastAppliedStateSourceIDKey) ?? ""
        let retiredSources = Set(UserDefaults.standard.stringArray(forKey: retiredStateSourceIDsKey) ?? [])

        // Once an identified epoch has been accepted, anonymous legacy snapshots
        // cannot regain authority. A previously retired iPhone installation also
        // cannot become authoritative again if a delayed applicationContext arrives.
        if incomingSourceID.isEmpty, !lastSourceID.isEmpty { return }
        if !incomingSourceID.isEmpty, incomingSourceID != lastSourceID, retiredSources.contains(incomingSourceID) { return }

        let sourceChanged = !incomingSourceID.isEmpty && incomingSourceID != lastSourceID
        var lastRevision = Int64(UserDefaults.standard.integer(forKey: lastAppliedStateRevisionKey))
        if sourceChanged { lastRevision = 0 }
        if incomingRevision == 0, lastRevision > 0 { return }
        if incomingRevision > 0, incomingRevision < lastRevision { return }

        // Cache the accepted snapshot before advancing its revision; after an offline restart
        // the WCSession context may lag behind the most recent interactive message.
        if PropertyListSerialization.propertyList(context, isValidFor: .binary) {
            UserDefaults.standard.set(context, forKey: cachedWatchStateKey)
        }
        if sourceChanged {
            if !lastSourceID.isEmpty {
                checkinRequest = nil
                UserDefaults.standard.removeObject(forKey: claimedDosesKey)
            }
            retireStateSourceID(lastSourceID)
            UserDefaults.standard.set(incomingSourceID, forKey: lastAppliedStateSourceIDKey)
            UserDefaults.standard.set(0, forKey: lastAppliedStateRevisionKey)
        }
        if incomingRevision > 0 {
            UserDefaults.standard.set(Int(incomingRevision), forKey: lastAppliedStateRevisionKey)
        }

        if let resetAt = context["syncResetAt"] as? String {
            applySynchronizationResetIfNewer(resetAt)
        }
        if let medicines = context["medicines"] as? [String] {
            self.medicines = medicines
        }
        if let locale = context["locale"] as? String, !locale.isEmpty {
            self.locale = locale
        }
        if let rawTexts = context["texts"] as? [String: Any] {
            self.texts = rawTexts.reduce(into: [String: String]()) { result, entry in
                if let value = entry.value as? String { result[entry.key] = value }
            }
        }
        if let projection = context["projection"] as? [String: Any] {
            if let value = projection["todayPlanned"] as? Int { todayPlanned = value }
            if let value = projection["todayTaken"] as? Int { todayTaken = value }
            nextScheduledAt = (projection["nextScheduledAt"] as? String).flatMap(RecordDateCodec.date(from:))
            if let raw = projection["occurrences"] as? [[String: Any]] {
                projectionOccurrences = raw.map { [
                    "scheduleId": String($0["scheduleId"] as? String ?? ""),
                    "medicine": String($0["medicine"] as? String ?? ""),
                    "at": String($0["at"] as? String ?? ""),
                    "intervalMinutes": String($0["intervalMinutes"] as? Int ?? 1440)
                ] }
                let authoritative = Set(openDoses.map(\.id))
                let now = Date().timeIntervalSince1970
                let claims = UserDefaults.standard.dictionary(forKey: claimedDosesKey) as? [String: Double] ?? [:]
                UserDefaults.standard.set(claims.filter { authoritative.contains($0.key) && now - $0.value <= 72 * 3600 }, forKey: claimedDosesKey)
                let locallyClaimed = claimedDoseIDs()
                for dose in openDoses where locallyClaimed.contains(dose.id) {
                    applyOptimisticProjection(scheduleId: dose.scheduleId, scheduledAt: dose.scheduledAt, medicine: dose.medicine, publish: false)
                }
            }
            publishAssistenteComplicationSnapshot()
        }
    }



    private func applyOptimisticProjection(scheduleId: String, scheduledAt: String, medicine: String, publish: Bool = true) {
        guard let date = RecordDateCodec.date(from: scheduledAt) else { return }
        guard let index = projectionOccurrences.firstIndex(where: {
            $0["scheduleId"] == scheduleId && RecordDateCodec.date(from: $0["at"] ?? "").map { abs($0.timeIntervalSince(date)) < 0.0005 } == true
        }) else { return }
        projectionOccurrences.remove(at: index)
        let calendar = Calendar.current
        if calendar.isDate(date, inSameDayAs: Date()) { todayTaken = min(todayPlanned, todayTaken + 1) }
        nextScheduledAt = projectionOccurrences.compactMap { $0["at"].flatMap(RecordDateCodec.date(from:)) }.filter { $0 > Date() }.sorted().first
        if publish { publishAssistenteComplicationSnapshot() }
    }

    private func publishAssistenteComplicationSnapshot() {
        guard let defaults = UserDefaults(suiteName: "group.br.com.mmregistro.assistentemedicacao.watch") else { return }
        let payload:[String:Any] = ["todayPlanned":todayPlanned,"todayTaken":todayTaken,"nextScheduledAt":nextScheduledAt?.timeIntervalSince1970 as Any]
        defaults.set(payload, forKey:"mm.assistente.complication.snapshot.v1")
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }

    private func retireStateSourceID(_ rawID: String) {
        let id = rawID.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else { return }
        var retired = UserDefaults.standard.stringArray(forKey: retiredStateSourceIDsKey) ?? []
        if !retired.contains(id) { retired.append(String(id.prefix(100))) }
        if retired.count > maxRetiredStateSourceIDs {
            retired.removeFirst(retired.count - maxRetiredStateSourceIDs)
        }
        UserDefaults.standard.set(retired, forKey: retiredStateSourceIDsKey)
    }

    private static func int64(_ raw: Any?) -> Int64? {
        if let value = raw as? Int64 { return value }
        if let value = raw as? Int { return Int64(value) }
        if let value = raw as? NSNumber { return value.int64Value }
        return nil
    }

    private func applySynchronizationResetIfNewer(_ rawResetAt: String) {
        guard let incoming = RecordDateCodec.date(from: rawResetAt) else { return }
        let currentRaw = UserDefaults.standard.string(forKey: synchronizationResetAtKey)
        let current = currentRaw.flatMap { RecordDateCodec.date(from: $0) }
        guard current == nil || incoming > current! else { return }

        UserDefaults.standard.set(rawResetAt, forKey: synchronizationResetAtKey)
        guard UserDefaults.standard.string(forKey: synchronizationResetAtKey) == rawResetAt else { return }
        checkinRequest = nil
        UserDefaults.standard.removeObject(forKey: claimedDosesKey)
        let retained = loadPendingEvents().filter { event in
            guard let occurred = RecordDateCodec.date(from: event.registeredAt ?? event.occurredAt) else { return false }
            return occurred > incoming
        }
        _ = savePendingEvents(retained)
        let retainedIDs = Set(retained.map(\.id))
        backgroundTransferIDs = backgroundTransferIDs.intersection(retainedIDs)
        immediateTransferIDs = immediateTransferIDs.intersection(retainedIDs)
    }

    private func loadPendingEvents() -> [MedicationEvent] {
        guard let data = UserDefaults.standard.data(
            forKey: pendingEventsKey
        ) else {
            return []
        }

        return (
            try? JSONDecoder().decode(
                [MedicationEvent].self,
                from: data
            )
        ) ?? []
    }

    @discardableResult
    private func savePendingEvents(
        _ events: [MedicationEvent]
    ) -> Bool {
        if events.isEmpty {
            UserDefaults.standard.removeObject(
                forKey: pendingEventsKey
            )
            return UserDefaults.standard.data(forKey: pendingEventsKey) == nil
        }

        guard let data = try? JSONEncoder().encode(events) else {
            return false
        }

        UserDefaults.standard.set(
            data,
            forKey: pendingEventsKey
        )
        guard let stored = UserDefaults.standard.data(forKey: pendingEventsKey),
              let decoded = try? JSONDecoder().decode([MedicationEvent].self, from: stored) else {
            return false
        }
        return decoded == events
    }

    @discardableResult
    private func appendPendingEvent(
        _ event: MedicationEvent
    ) -> Bool {
        var events = loadPendingEvents()

        if events.contains(where: { $0.id == event.id }) {
            return true
        }
        guard events.count < maxPendingEvents else { return false }

        events.append(event)
        return savePendingEvents(events)
    }

    @discardableResult
    private func removePendingEvent(
        id: String
    ) -> Bool {
        var events = loadPendingEvents()
        events.removeAll { $0.id == id }
        let saved = savePendingEvents(events)
        if saved {
            backgroundTransferIDs.remove(id)
            immediateTransferIDs.remove(id)
        }
        return saved
    }

    private func transmit(
        _ event: MedicationEvent
    ) {
        let session = WCSession.default

        guard session.activationState == .activated else {
            if !quietEventIDs.contains(event.id) {
                showDeliveryMessage(
                    "⏳ \(self.text("waitingPhoneShort", fallback: "Aguardando iPhone"))"
                )
            }
            return
        }

        if session.isReachable {
            sendImmediately(
                event,
                through: session
            )
        } else {
            queueBackgroundDelivery(
                event,
                through: session
            )
        }
    }

    private func sendImmediately(
        _ event: MedicationEvent,
        through session: WCSession
    ) {
        guard immediateTransferIDs.insert(event.id).inserted else {
            if !quietEventIDs.contains(event.id) {
                showDeliveryMessage(
                    "⏳ \(self.text("queued", fallback: "Na fila"))"
                )
            }
            return
        }

        scheduleImmediateSendFallback(event)

        session.sendMessage(
            event.dictionary,
            replyHandler: { reply in
                let accepted = reply["accepted"] as? Bool ?? false
                let persisted = reply["persisted"] as? Bool ?? false

                Task { @MainActor in
                    self.immediateTransferIDs.remove(event.id)
                    guard self.loadPendingEvents().contains(where: { $0.id == event.id }) else {
                        return
                    }
                    let quiet = self.quietEventIDs.contains(event.id)
                    if accepted && persisted {
                        _ = self.removePendingEvent(id: event.id)
                        self.quietEventIDs.remove(event.id)
                        if !quiet {
                            self.showDeliveryMessage(
                                "✓ \(event.medicine)",
                                dismissAfter: 2
                            )
                        }
                    } else if !quiet && (accepted || self.backgroundTransferIDs.contains(event.id)) {
                        self.showDeliveryMessage(
                            "⏳ \(self.text("queued", fallback: "Na fila"))"
                        )
                    } else if !quiet {
                        self.showDeliveryMessage(
                            "⏳ \(self.text("waitingPhoneShort", fallback: "Aguardando iPhone"))"
                        )
                    }
                }
            },
            errorHandler: { _ in
                Task { @MainActor in
                    self.immediateTransferIDs.remove(event.id)
                    guard self.loadPendingEvents().contains(where: { $0.id == event.id }) else {
                        return
                    }
                    self.queueBackgroundDelivery(
                        event,
                        through: WCSession.default
                    )
                }
            }
        )
    }

    private func scheduleImmediateSendFallback(
        _ event: MedicationEvent
    ) {
        Task { @MainActor [weak self] in
            try? await Task.sleep(
                for: .seconds(Self.immediateSendFallbackSeconds)
            )

            guard let self,
                  self.immediateTransferIDs.contains(event.id),
                  self.loadPendingEvents().contains(where: { $0.id == event.id }) else {
                return
            }

            // O sendMessage é somente o fast path. Se o callback interativo
            // demorar, mudamos para o transporte durável e evitamos deixar o
            // usuário preso visualmente em "Enviando…".
            self.immediateTransferIDs.remove(event.id)
            self.queueBackgroundDelivery(
                event,
                through: WCSession.default
            )
        }
    }

    private func queueBackgroundDelivery(
        _ event: MedicationEvent,
        through session: WCSession
    ) {
        guard session.activationState == .activated else {
            if !quietEventIDs.contains(event.id) {
                showDeliveryMessage(
                    "⏳ \(self.text("waitingPhoneShort", fallback: "Aguardando iPhone"))"
                )
            }
            return
        }

        #if targetEnvironment(simulator)

        // transferUserInfo não é usado no Simulator.
        // O evento permanece localmente e será tentado novamente
        // quando a conectividade mudar.
        if !quietEventIDs.contains(event.id) {
            showDeliveryMessage(
                "⏳ \(self.text("waitingPhoneShort", fallback: "Aguardando iPhone"))"
            )
        }

        #else

        guard !backgroundTransferIDs.contains(event.id) else {
            if !quietEventIDs.contains(event.id) {
                showDeliveryMessage(
                    "⏳ \(self.text("queued", fallback: "Na fila"))"
                )
            }
            return
        }

        backgroundTransferIDs.insert(event.id)

        session.transferUserInfo(
            event.dictionary
        )

        if !quietEventIDs.contains(event.id) {
            showDeliveryMessage(
                "⏳ \(self.text("queued", fallback: "Na fila"))"
            )
        }

        #endif
    }

    private func rebuildBackgroundTransferIDs(from session: WCSession) {
        backgroundTransferIDs = Set(
            session.outstandingUserInfoTransfers.compactMap { transfer in
                guard (transfer.userInfo["type"] as? String) == "medicationTaken" else { return nil }
                return transfer.userInfo["id"] as? String
            }
        )
    }

    private func handlePersistedAcknowledgement(_ payload: [String: Any]) {
        guard (payload["type"] as? String) == "medicationPersistedAck",
              let id = payload["id"] as? String, !id.isEmpty else { return }

        let medicine = loadPendingEvents().first(where: { $0.id == id })?.medicine
        let quiet = quietEventIDs.contains(id)
        guard removePendingEvent(id: id) else { return }
        quietEventIDs.remove(id)
        if let medicine, !quiet {
            showDeliveryMessage("✓ \(medicine)", dismissAfter: 2)
        }
    }

    private func flushPendingEvents() {
        let events = loadPendingEvents()

        guard !events.isEmpty else {
            return
        }

        let session = WCSession.default

        guard session.activationState == .activated else {
            return
        }

        for event in events {
            if session.isReachable {
                sendImmediately(
                    event,
                    through: session
                )
            } else {
                queueBackgroundDelivery(
                    event,
                    through: session
                )
            }
        }
    }
}

extension WatchSessionManager: WCSessionDelegate {
    nonisolated func session(
        _ session: WCSession,
        activationDidCompleteWith activationState: WCSessionActivationState,
        error: Error?
    ) {
        let context =
            session.receivedApplicationContext

        Task { @MainActor in
            self.apply(context: context)
            self.rebuildBackgroundTransferIDs(from: session)
            self.flushPendingEvents()
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveApplicationContext applicationContext: [String: Any]
    ) {
        Task { @MainActor in
            self.apply(
                context: applicationContext
            )
        }
    }

    nonisolated func sessionReachabilityDidChange(
        _ session: WCSession
    ) {
        Task { @MainActor in
            self.rebuildBackgroundTransferIDs(from: session)
            self.flushPendingEvents()
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveMessage message: [String: Any]
    ) {
        Task { @MainActor in
            switch message["type"] as? String {
            case "watchState": self.apply(context: message)
            case "medicationPersistedAck": self.handlePersistedAcknowledgement(message)
            default: break
            }
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveUserInfo userInfo: [String: Any]
    ) {
        Task { @MainActor in
            self.handlePersistedAcknowledgement(userInfo)
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didFinish userInfoTransfer: WCSessionUserInfoTransfer,
        error: Error?
    ) {
        let id =
            userInfoTransfer.userInfo["id"] as? String

        Task { @MainActor in
            guard let id else {
                return
            }

            self.backgroundTransferIDs.remove(id)
            // ACK e didFinish podem chegar em qualquer ordem. Se o ACK já removeu
            // este UUID da fila local, um callback de transporte atrasado não pode
            // regredir a UI de sucesso para “Na fila”.
            guard self.loadPendingEvents().contains(where: { $0.id == id }) else { return }

            if self.quietEventIDs.contains(id) { return }
            if error == nil {
                self.showDeliveryMessage(
                    "⏳ \(self.text("queued", fallback: "Na fila"))"
                )
            } else {
                self.showDeliveryMessage(
                    "⏳ \(self.text("waitingPhoneShort", fallback: "Aguardando iPhone"))"
                )
            }
        }
    }
}
