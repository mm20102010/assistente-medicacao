import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const watch=read('ios/App/Assistente Watch Watch App/WatchSessionManager.swift');
const phone=read('ios/App/App/WatchSessionManager.swift');
const view=read('ios/App/Assistente Watch Watch App/ContentView.swift');

test('Build 2: exact Swift policy compiles and passes anticipation, late, notification, ambiguity and normalization cases',t=>{
  if(spawnSync('swiftc',['--version']).status!==0){t.skip('Swift compiler unavailable');return;}
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'am-watch-'));
  try{
    const policy=watch.slice(watch.indexOf('struct WatchDose:'),watch.indexOf('import Combine'));
    const codec=phone.slice(phone.indexOf('private enum RecordDateCodec'),phone.indexOf('// Owns the latest'));
    const normalizer=phone.slice(phone.indexOf('    private static func compactString'),phone.indexOf('    private static func normalizedMedicationEvent')).replaceAll('private static func','static func');
    const tests=String.raw`
func at(_ value:String)->Date { ISO8601DateFormatter().date(from:value)! }
func dose(_ value:String,_ medicine:String="Medication A",_ interval:Int=480,_ id:String="s1")->WatchDose { WatchDose(scheduleId:id,medicine:medicine,at:at(value),intervalMinutes:interval) }
let previous=dose("2026-12-07T02:00:00Z"), morning=dose("2026-12-07T10:00:00Z"), afternoon=dose("2026-12-07T18:00:00Z")
let now=at("2026-12-07T11:32:00Z")
func decision(_ time:Date,_ doses:[WatchDose],_ context:WatchDose?=nil,_ medicine:String="Medication A")->WatchCheckinPolicy.Decision { WatchCheckinPolicy.decision(medicine:medicine,at:time,doses:doses,notification:context) }
precondition(decision(at("2026-12-07T17:45:59Z"),[afternoon]) == .direct(afternoon))
precondition(decision(at("2026-12-07T17:44:59Z"),[afternoon]) == .review([afternoon]))
precondition(decision(at("2026-12-07T21:00:59Z"),[afternoon]) == .direct(afternoon))
precondition(decision(at("2026-12-07T21:01:00Z"),[afternoon]) == .review([afternoon]))
precondition(decision(now,[previous,morning,afternoon]) == .review([previous,morning,afternoon]))
precondition(decision(now,[previous,morning,afternoon],morning) == .review([previous,morning,afternoon]))
precondition(decision(now,[morning,afternoon],morning) == .direct(morning))
precondition(decision(now,[morning,afternoon],previous) == .review([previous,morning,afternoon]))
precondition(decision(now,[morning,afternoon],nil,"Unscheduled") == .direct(nil))
precondition(decision(now,[morning,afternoon],nil," medication  a ") == .direct(morning))
let older=dose("2026-12-06T08:00:00Z")
precondition(decision(now,[older,morning,afternoon]) == .direct(morning))
let long=dose("2026-12-03T10:00:00Z","Medication A",14880,"s2")
precondition(decision(now,[long,morning,afternoon]) == .review([long,morning,afternoon]))
precondition(!WatchCheckinPolicy.isEarly(previous,at:at("2026-12-07T03:24:00Z")))
precondition(WatchCheckinPolicy.isEarly(afternoon,at:now))
let projection=Normalizer.normalizedProjection(["occurrences":[["scheduleId":"s1","medicine":"Medication A","at":"2026-12-07T10:00:00.000Z","intervalMinutes":480],["scheduleId":"bad","medicine":"A","at":"invalid"]],"todayPlanned":3,"todayTaken":1,"nextScheduledAt":NSNull()])
precondition(PropertyListSerialization.propertyList(projection,isValidFor:.binary))
precondition((projection["occurrences"] as! [[String:Any]]).count==1)
precondition(projection["nextScheduledAt"] as! String == "")
precondition(((projection["occurrences"] as! [[String:Any]])[0]["intervalMinutes"] as! Int)==480)
print("Swift policy and property list: PASS")
`;
    const source=path.join(dir,'main.swift');fs.writeFileSync(source,`import Foundation\n${policy}\n${codec}\nenum Normalizer {\n${normalizer}\n}\n${tests}`);
    const executable=path.join(dir,'check');const compile=spawnSync('swiftc',[source,'-o',executable],{encoding:'utf8',timeout:60000});assert.equal(compile.status,0,compile.stderr);
    const run=spawnSync(executable,[],{encoding:'utf8',timeout:10000});assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/PASS/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Build 2: projection is actually transferred in both WatchConnectivity paths, without null values',()=>{
  assert.match(phone,/let normalizedProjection = Self\.normalizedProjection\(projection\)/);
  assert.match(phone,/latestProjection = normalizedProjection/);
  assert.match(phone,/projection: latestProjection, revision: latestStateRevision/);
  assert.match(phone,/"projection": snapshot\.projection/);
  assert.match(phone,/try session\.updateApplicationContext\(context\)[\s\S]*?var liveContext = context/);
  assert.match(watch,/context\["projection"\] as\? \[String: Any\]/);
  assert.match(watch,/locallyClaimed = claimedDoseIDs\(\)/);
});

test('Build 2: explicit association and creation timestamp traverse bridge and both durable native queues',async()=>{
  const event={id:'w1',medicine:'Medication A',occurredAt:'2026-12-07T03:24:00Z',localDate:'2026-12-07',localTime:'00:24',registeredAt:'2026-12-07T11:32:00Z',associationExplicit:true,scheduleId:'s1',scheduledAt:'2026-12-07T02:00:00.000Z'};
  const ctx={window:null,console,document:{documentElement:{dataset:{}}},Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'ios',registerPlugin:()=>({getPendingMedicationEvents:async()=>({events:[event]})})}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(read('public/native-runtime.js'),ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(await ctx.MMNative.getWatchMedicationEvents())),[event]);
  for(const native of [phone,watch]){
    assert.match(native,/let associationExplicit: Bool\?/);assert.match(native,/let registeredAt: String\?/);
    assert.match(native,/payload\["associationExplicit"\] = associationExplicit/);assert.match(native,/payload\["registeredAt"\] = registeredAt/);
    assert.match(native,/RecordDateCodec\.date\(from: event\.registeredAt \?\? event\.occurredAt\)/);
  }
  assert.match(phone,/associationExplicit: payload\["associationExplicit"\] as\? Bool/);
  assert.match(watch,/registeredAt: ISO8601DateFormatter\(\)\.string\(from: Date\(\)\)/);
});

test('Build 2: review has explicit selection, separate date/time, consent and no write on cancellation',()=>{
  assert.match(view,/\.sheet\(item: \$watch\.checkinRequest, onDismiss: handlePendingScheduledNotification\)/);
  assert.match(view,/guard watch\.checkinRequest == nil,\s+let context = WatchNotificationRouter\.consumePendingContext\(\)/);
  assert.match(view,/@State private var selection: String\? = nil/);
  assert.match(view,/DatePicker\([^\n]*displayedComponents: \.date\)/);
  assert.match(view,/DatePicker\([^\n]*displayedComponents: \.hourAndMinute\)/);
  assert.match(view,/if let dose, WatchCheckinPolicy\.isEarly\(dose, at: actual\)/);
  assert.match(view,/\.disabled\(!valid\)/);
  assert.match(watch,/guard checkinRequest\?\.id == request\.id, actual <= Date\(\)/);
  assert.match(watch,/guard !WatchCheckinPolicy\.isEarly\(dose, at: actual\) \|\| confirmedEarly/);
  assert.match(watch,/guard appendPendingEvent\(event\) else/);
  assert.match(watch,/case \.direct\(let dose\):[\s\S]*?commitMedication/);
});

test('Build 3: marketing version unchanged, all six build configurations use build 3',()=>{
  const pbx=read('ios/App/App.xcodeproj/project.pbxproj');assert.equal([...pbx.matchAll(/CURRENT_PROJECT_VERSION = 3;/g)].length,6);assert.equal([...pbx.matchAll(/MARKETING_VERSION = 1\.0\.7;/g)].length,6);
});

test('Build 2: offline restart restores last accepted snapshot before older session context; reset clears claims',()=>{
  assert.match(watch,/UserDefaults\.standard\.dictionary\(forKey: cachedWatchStateKey\)[\s\S]*?apply\(context: cached\)[\s\S]*?apply\(context: session\.receivedApplicationContext\)/);
  assert.match(watch,/incomingRevision > 0, incomingRevision < lastRevision \{ return \}[\s\S]*?UserDefaults\.standard\.set\(context, forKey: cachedWatchStateKey\)/);
  assert.match(watch,/checkinRequest = nil\s+UserDefaults\.standard\.removeObject\(forKey: claimedDosesKey\)/);
  assert.match(phone,/latestProjection = Self\.normalizedProjection\(\[:\]\)/);
});

test('Build 2: real native Codable structs decode old queues and round-trip retroactive records',t=>{
  if(spawnSync('swiftc',['--version']).status!==0){t.skip('Swift compiler unavailable');return;}
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'am-watch-queue-'));
  try{
    function extract(source){const start=source.indexOf('    private struct MedicationEvent: Codable, Equatable {');const end=source.indexOf('\n    }',start)+6;return source.slice(start,end).replace('private struct','struct');}
    const body=String.raw`
let old=Data("""
{"id":"a","medicine":"Medication A","occurredAt":"2026-12-07T10:00:00Z","localDate":"2026-12-07","localTime":"07:00"}
""".utf8)
let legacy=try JSONDecoder().decode(WatchQueue.MedicationEvent.self,from:old)
precondition(legacy.registeredAt == nil && legacy.associationExplicit == nil)
let new=WatchQueue.MedicationEvent(id:"b",medicine:"Medication A",occurredAt:"2026-12-07T03:24:00Z",localDate:"2026-12-07",localTime:"00:24",scheduleId:"s1",scheduledAt:"2026-12-07T02:00:00.000Z",associationExplicit:true,registeredAt:"2026-12-07T11:32:00Z")
let data=try JSONEncoder().encode(new)
let received=try JSONDecoder().decode(PhoneQueue.MedicationEvent.self,from:data)
precondition(received.dictionary["localTime"] as! String == "00:24")
precondition(received.dictionary["registeredAt"] as! String == "2026-12-07T11:32:00Z")
precondition(received.dictionary["scheduledAt"] as! String == "2026-12-07T02:00:00.000Z")
precondition(received.dictionary["associationExplicit"] as! Bool)
let oldPhone=try JSONDecoder().decode(PhoneQueue.MedicationEvent.self,from:old)
precondition(oldPhone.registeredAt == nil && oldPhone.associationExplicit == nil)
print("Native queue compatibility: PASS")
`;
    const src=path.join(dir,'main.swift');fs.writeFileSync(src,`import Foundation\nenum WatchQueue {\n${extract(watch)}\n}\nenum PhoneQueue {\n${extract(phone)}\n}\n${body}`);
    const result=spawnSync('swiftc',[src,'-o',path.join(dir,'check')],{encoding:'utf8',timeout:60000});assert.equal(result.status,0,result.stderr);
    const run=spawnSync(path.join(dir,'check'),[],{encoding:'utf8',timeout:10000});assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/PASS/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Build 3: check-in uses the original Watch palette and layout, not default action button styles',()=>{
  const sheet=view.slice(view.indexOf('private struct WatchCheckinSheet: View'));
  const style=view.slice(view.indexOf('private struct MedicationButtonStyle: ButtonStyle'),view.indexOf('// MARK: - Tela principal'));
  assert.equal([...sheet.matchAll(/\.buttonStyle\(MedicationButtonStyle\(\)\)/g)].length,5);
  assert.match(style,/minHeight: DiarioWatchLayout\.medicineHeight/);
  assert.match(style,/DiarioWatchLayout\.medicineCornerRadius/);
  assert.match(style,/DiarioWatchPalette\.buttonTop,[\s\S]*?DiarioWatchPalette\.buttonBottom/);
  assert.match(sheet,/VStack\(spacing: DiarioWatchLayout\.medicineSpacing\)/);
  for(const side of ['Horizontal','Top','Bottom']) assert.ok(sheet.includes(`DiarioWatchLayout.medicines${side}`));
  assert.match(sheet,/DiarioWatchPalette\.backgroundTop,[\s\S]*?DiarioWatchPalette\.backgroundMiddle,[\s\S]*?DiarioWatchPalette\.backgroundBottom/);
  assert.match(sheet,/\.ignoresSafeArea\(\)/);
  assert.match(sheet,/\.scrollIndicators\(\.hidden\)/);
  assert.doesNotMatch(sheet,/\.borderedProminent|\.gray/);
});

test('Build 3: selected and disabled states are visible; long translated labels wrap',()=>{
  const sheet=view.slice(view.indexOf('private struct WatchCheckinSheet: View'));
  assert.match(sheet,/\.accessibilityAddTraits\(selection == item\.id \? \.isSelected : \[\]\)/);
  assert.match(sheet,/\.accessibilityAddTraits\(selection == "eventual" \? \.isSelected : \[\]\)/);
  assert.equal([...sheet.matchAll(/Image\(systemName: "checkmark\.circle\.fill"\)\s*\.foregroundStyle\(DiarioWatchPalette\.secondaryText\)/g)].length,2);
  assert.match(sheet,/\.disabled\(!valid\)\s*\.opacity\(valid \? 1 : 0\.45\)/);
  assert.ok([...sheet.matchAll(/\.fixedSize\(horizontal: false, vertical: true\)/g)].length>=7);
  assert.doesNotMatch(sheet,/\.lineLimit\(1\)/);
});

test('Build 3: native picker and alert behavior remain intact under the visual treatment',()=>{
  const sheet=view.slice(view.indexOf('private struct WatchCheckinSheet: View'));
  assert.match(sheet,/DatePicker\([^\n]*displayedComponents: \.date\)\s*\.frame\(minHeight: DiarioWatchLayout\.medicineHeight\)/);
  assert.match(sheet,/DatePicker\([^\n]*displayedComponents: \.hourAndMinute\)\s*\.frame\(minHeight: DiarioWatchLayout\.medicineHeight\)/);
  assert.match(sheet,/\.tint\(DiarioWatchPalette\.secondaryText\)/);
  assert.match(sheet,/\.alert\(watch\.text\("chooseDose", fallback: "Qual dose tomou\?"\), isPresented: \$confirmingEarly\)/);
  assert.match(sheet,/Button\(watch\.text\("save", fallback: "Registrar"\)\) \{ save\(confirmedEarly: true\) \}/);
  assert.match(sheet,/Button\(watch\.text\("cancel", fallback: "Cancelar"\), role: \.cancel\) \{\}/);
  assert.match(sheet,/Button\(role: \.cancel\) \{\s*dismiss\(\)/);
});
