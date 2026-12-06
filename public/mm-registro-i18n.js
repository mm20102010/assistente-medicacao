/* MM Registro i18n 4.0 — ten supported languages with automatic device locale (Assistente local adaptation) */
(function (global) {
  'use strict';

  const VERSION = '4.0.0';
  const SUPPORTED = Object.freeze(["pt-BR", "en-US", "es-ES", "ja-JP", "zh-CN", "zh-TW", "ko-KR", "de-DE", "fr-FR", "it-IT"]);
  const AUTO = 'auto';
  const catalogs = new Map();
  const nodeKeys = new WeakMap();
  const attrKeys = new WeakMap();
  let appName = 'common';
  let storageKey = 'mm.locale.mode';
  let mode = AUTO;
  let observer = null;

  const COMMON = {
    'pt-BR': {
      'nav.home':'Início','nav.history':'Histórico','nav.tools':'Ferramentas',
      'common.close':'Fechar','common.back':'Voltar','common.cancel':'Cancelar','common.confirm':'Confirmar','common.save':'Salvar','common.done':'Concluir','common.select':'Selecionar','common.clear':'Limpar','common.delete':'Excluir','common.edit':'Editar','common.add':'Adicionar','common.update':'Atualizar','common.image':'Imagem','common.yes':'Sim','common.no':'Não','common.all':'Tudo','common.from':'De','common.to':'Até','common.export':'Exportar','common.import':'Importar','common.loading':'Carregando…','common.ok':'OK',
      'section.record':'Registro','section.reports':'Relatórios','section.data':'Dados','section.install':'Instalar','section.language':'Idioma',
      'language.title':'Idioma','language.description':'Idioma da interface e das exportações','language.auto':'Automático','language.ptBR':'Português','language.enUS':'English','language.esES':'Español','language.device':'Automático — idioma do dispositivo','language.autoDesc':'Usar o idioma do dispositivo quando disponível','language.ptDesc':'Português','language.enDesc':'Inglês','language.esDesc':'Espanhol',
      'language.changed':'Idioma atualizado','language.autoUnsupported':'Idioma do dispositivo não suportado; usando Português (Brasil).',
      'confirm.title':'Confirmar','confirm.cancel':'Cancelar','confirm.confirm':'Confirmar',
      'export.preview':'Prévia da imagem','export.image':'Exportar imagem','export.filtered.title':'Exportar histórico?','export.generating':'Gerando imagem…',
      'filter.clear':'Limpar filtros','filter.select':'Selecionar','filter.empty':'Nenhuma opção disponível.',
      'time.hour.one':'hora','time.hour.other':'horas','time.minute.one':'minuto','time.minute.other':'minutos','time.at':'às',
      'count.record.one':'registro','count.record.other':'registros','range.between':'{start} a {end}',
      'install.homeScreen':'Instalar na Tela de Início',
      'aria.mainNavigation':'Navegação principal','aria.back':'Voltar','aria.close':'Fechar','aria.tools':'Ferramentas',
      "language.jaJP":"日本語","language.jaDesc":"Japonês","language.zhCN":"简体中文","language.zhDesc":"Chinês simplificado","language.zhTW":"繁體中文","language.zhTWDesc":"Chinês tradicional","language.koKR":"한국어","language.koDesc":"Coreano","language.deDE":"Deutsch","language.deDesc":"Alemão","language.frFR":"Français","language.frDesc":"Francês","language.itIT":"Italiano","language.itDesc":"Italiano"
    },
    'en-US': {
      'nav.home':'Home','nav.history':'History','nav.tools':'Tools',
      'common.close':'Close','common.back':'Back','common.cancel':'Cancel','common.confirm':'Confirm','common.save':'Save','common.done':'Done','common.select':'Select','common.clear':'Clear','common.delete':'Delete','common.edit':'Edit','common.add':'Add','common.update':'Update','common.image':'Image','common.yes':'Yes','common.no':'No','common.all':'All','common.from':'From','common.to':'To','common.export':'Export','common.import':'Import','common.loading':'Loading…','common.ok':'OK',
      'section.record':'Record','section.reports':'Reports','section.data':'Data','section.install':'Install','section.language':'Language',
      'language.title':'Language','language.description':'Language used in the interface and exports','language.auto':'Automatic','language.ptBR':'Português','language.enUS':'English','language.esES':'Español','language.device':'Automatic — device language','language.autoDesc':'Use the device language when available','language.ptDesc':'Portuguese','language.enDesc':'English','language.esDesc':'Spanish',
      'language.changed':'Language updated','language.autoUnsupported':'Device language is not supported; using Portuguese (Brazil).',
      'confirm.title':'Confirm','confirm.cancel':'Cancel','confirm.confirm':'Confirm',
      'export.preview':'Image preview','export.image':'Export image','export.filtered.title':'Export history?','export.generating':'Generating image…',
      'filter.clear':'Clear filters','filter.select':'Select','filter.empty':'No options available.',
      'time.hour.one':'hour','time.hour.other':'hours','time.minute.one':'minute','time.minute.other':'minutes','time.at':'at',
      'count.record.one':'record','count.record.other':'records','range.between':'{start} to {end}',
      'install.homeScreen':'Add to Home Screen',
      'aria.mainNavigation':'Main navigation','aria.back':'Back','aria.close':'Close','aria.tools':'Tools',
      "language.jaJP":"日本語","language.jaDesc":"Japanese","language.zhCN":"简体中文","language.zhDesc":"Simplified Chinese","language.zhTW":"繁體中文","language.zhTWDesc":"Traditional Chinese","language.koKR":"한국어","language.koDesc":"Korean","language.deDE":"Deutsch","language.deDesc":"German","language.frFR":"Français","language.frDesc":"French","language.itIT":"Italiano","language.itDesc":"Italian"
    },
    'es-ES': {
      'nav.home':'Inicio','nav.history':'Historial','nav.tools':'Herramientas',
      'common.close':'Cerrar','common.back':'Volver','common.cancel':'Cancelar','common.confirm':'Confirmar','common.save':'Guardar','common.done':'Listo','common.select':'Seleccionar','common.clear':'Limpiar','common.delete':'Eliminar','common.edit':'Editar','common.add':'Añadir','common.update':'Actualizar','common.image':'Imagen','common.yes':'Sí','common.no':'No','common.all':'Todo','common.from':'Desde','common.to':'Hasta','common.export':'Exportar','common.import':'Importar','common.loading':'Cargando…','common.ok':'OK',
      'section.record':'Registro','section.reports':'Informes','section.data':'Datos','section.install':'Instalar','section.language':'Idioma',
      'language.title':'Idioma','language.description':'Idioma de la interfaz y de las exportaciones','language.auto':'Automático','language.ptBR':'Português','language.enUS':'English','language.esES':'Español','language.device':'Automático — idioma del dispositivo','language.autoDesc':'Usar el idioma del dispositivo cuando esté disponible','language.ptDesc':'Portugués','language.enDesc':'Inglés','language.esDesc':'Español',
      'language.changed':'Idioma actualizado','language.autoUnsupported':'El idioma del dispositivo no es compatible; se usará Portugués (Brasil).',
      'confirm.title':'Confirmar','confirm.cancel':'Cancelar','confirm.confirm':'Confirmar',
      'export.preview':'Vista previa de la imagen','export.image':'Exportar imagen','export.filtered.title':'¿Exportar historial?','export.generating':'Generando imagen…',
      'filter.clear':'Limpiar filtros','filter.select':'Seleccionar','filter.empty':'No hay opciones disponibles.',
      'time.hour.one':'hora','time.hour.other':'horas','time.minute.one':'minuto','time.minute.other':'minutos','time.at':'a las',
      'count.record.one':'registro','count.record.other':'registros','range.between':'{start} a {end}',
      'install.homeScreen':'Añadir a la pantalla de inicio',
      'aria.mainNavigation':'Navegación principal','aria.back':'Volver','aria.close':'Cerrar','aria.tools':'Herramientas',
      "language.jaJP":"日本語","language.jaDesc":"Japonés","language.zhCN":"简体中文","language.zhDesc":"Chino simplificado","language.zhTW":"繁體中文","language.zhTWDesc":"Chino tradicional","language.koKR":"한국어","language.koDesc":"Coreano","language.deDE":"Deutsch","language.deDesc":"Alemán","language.frFR":"Français","language.frDesc":"Francés","language.itIT":"Italiano","language.itDesc":"Italiano"
    },
    "ja-JP": {
      "nav.home": "ホーム",
      "nav.history": "履歴",
      "nav.tools": "ツール",
      "common.close": "閉じる",
      "common.back": "戻る",
      "common.cancel": "キャンセル",
      "common.confirm": "確認",
      "common.save": "保存",
      "common.done": "完了",
      "common.select": "選択",
      "common.clear": "クリア",
      "common.delete": "削除",
      "common.edit": "編集",
      "common.add": "追加",
      "common.update": "更新",
      "common.image": "画像",
      "common.yes": "はい",
      "common.no": "いいえ",
      "common.all": "すべて",
      "common.from": "開始",
      "common.to": "終了",
      "common.export": "エクスポート",
      "common.import": "インポート",
      "common.loading": "読み込み中…",
      "common.ok": "OK",
      "section.record": "記録",
      "section.reports": "レポート",
      "section.data": "データ",
      "section.install": "インストール",
      "section.language": "言語",
      "language.title": "言語",
      "language.description": "画面とエクスポートで使用する言語",
      "language.auto": "自動",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "自動 — デバイスの言語",
      "language.autoDesc": "対応している場合はデバイスの言語を使用",
      "language.ptDesc": "ポルトガル語",
      "language.enDesc": "英語",
      "language.esDesc": "スペイン語",
      "language.changed": "言語を更新しました",
      "language.autoUnsupported": "デバイスの言語に対応していないため、ポルトガル語を使用します。",
      "confirm.title": "確認",
      "confirm.cancel": "キャンセル",
      "confirm.confirm": "確認",
      "export.preview": "画像プレビュー",
      "export.image": "画像をエクスポート",
      "export.filtered.title": "履歴をエクスポートしますか？",
      "export.generating": "画像を生成中…",
      "filter.clear": "フィルターをクリア",
      "filter.select": "選択",
      "filter.empty": "選択肢がありません。",
      "time.hour.one": "時間",
      "time.hour.other": "時間",
      "time.minute.one": "分",
      "time.minute.other": "分",
      "time.at": "時刻",
      "count.record.one": "件",
      "count.record.other": "件",
      "range.between": "{start} ～ {end}",
      "install.homeScreen": "ホーム画面に追加",
      "aria.mainNavigation": "メインナビゲーション",
      "aria.back": "戻る",
      "aria.close": "閉じる",
      "aria.tools": "ツール",
      "language.jaJP": "日本語",
      "language.jaDesc": "日本語",
      "language.zhCN": "简体中文",
      "language.zhDesc": "簡体字中国語",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "繁体字中国語",
      "language.koKR": "한국어",
      "language.koDesc": "韓国語",
      "language.deDE": "Deutsch",
      "language.deDesc": "ドイツ語",
      "language.frFR": "Français",
      "language.frDesc": "フランス語",
      "language.itIT": "Italiano",
      "language.itDesc": "イタリア語"
    },
    "zh-CN": {
      "nav.home": "首页",
      "nav.history": "历史记录",
      "nav.tools": "工具",
      "common.close": "关闭",
      "common.back": "返回",
      "common.cancel": "取消",
      "common.confirm": "确认",
      "common.save": "保存",
      "common.done": "完成",
      "common.select": "选择",
      "common.clear": "清除",
      "common.delete": "删除",
      "common.edit": "编辑",
      "common.add": "添加",
      "common.update": "更新",
      "common.image": "图片",
      "common.yes": "是",
      "common.no": "否",
      "common.all": "全部",
      "common.from": "从",
      "common.to": "至",
      "common.export": "导出",
      "common.import": "导入",
      "common.loading": "加载中…",
      "common.ok": "确定",
      "section.record": "记录",
      "section.reports": "报告",
      "section.data": "数据",
      "section.install": "安装",
      "section.language": "语言",
      "language.title": "语言",
      "language.description": "界面和导出使用的语言",
      "language.auto": "自动",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "自动 — 设备语言",
      "language.autoDesc": "在支持时使用设备语言",
      "language.ptDesc": "葡萄牙语",
      "language.enDesc": "英语",
      "language.esDesc": "西班牙语",
      "language.changed": "语言已更新",
      "language.autoUnsupported": "设备语言不受支持，使用葡萄牙语。",
      "confirm.title": "确认",
      "confirm.cancel": "取消",
      "confirm.confirm": "确认",
      "export.preview": "图片预览",
      "export.image": "导出图片",
      "export.filtered.title": "导出历史记录？",
      "export.generating": "正在生成图片…",
      "filter.clear": "清除筛选",
      "filter.select": "选择",
      "filter.empty": "没有可用选项。",
      "time.hour.one": "小时",
      "time.hour.other": "小时",
      "time.minute.one": "分钟",
      "time.minute.other": "分钟",
      "time.at": "于",
      "count.record.one": "条记录",
      "count.record.other": "条记录",
      "range.between": "{start} 至 {end}",
      "install.homeScreen": "添加到主屏幕",
      "aria.mainNavigation": "主导航",
      "aria.back": "返回",
      "aria.close": "关闭",
      "aria.tools": "工具",
      "language.jaJP": "日本語",
      "language.jaDesc": "日语",
      "language.zhCN": "简体中文",
      "language.zhDesc": "简体中文",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "繁体中文",
      "language.koKR": "한국어",
      "language.koDesc": "韩语",
      "language.deDE": "Deutsch",
      "language.deDesc": "德语",
      "language.frFR": "Français",
      "language.frDesc": "法语",
      "language.itIT": "Italiano",
      "language.itDesc": "意大利语"
    },
    "zh-TW": {
      "nav.home": "首頁",
      "nav.history": "歷史紀錄",
      "nav.tools": "工具",
      "common.close": "關閉",
      "common.back": "返回",
      "common.cancel": "取消",
      "common.confirm": "確認",
      "common.save": "儲存",
      "common.done": "完成",
      "common.select": "選擇",
      "common.clear": "清除",
      "common.delete": "刪除",
      "common.edit": "編輯",
      "common.add": "新增",
      "common.update": "更新",
      "common.image": "圖片",
      "common.yes": "是",
      "common.no": "否",
      "common.all": "全部",
      "common.from": "從",
      "common.to": "至",
      "common.export": "匯出",
      "common.import": "匯入",
      "common.loading": "載入中…",
      "common.ok": "確定",
      "section.record": "紀錄",
      "section.reports": "報告",
      "section.data": "資料",
      "section.install": "安裝",
      "section.language": "語言",
      "language.title": "語言",
      "language.description": "介面和匯出使用的語言",
      "language.auto": "自動",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "自動 — 裝置語言",
      "language.autoDesc": "支援時使用裝置語言",
      "language.ptDesc": "葡萄牙語",
      "language.enDesc": "英語",
      "language.esDesc": "西班牙語",
      "language.changed": "語言已更新",
      "language.autoUnsupported": "裝置語言不受支援，使用葡萄牙語。",
      "confirm.title": "確認",
      "confirm.cancel": "取消",
      "confirm.confirm": "確認",
      "export.preview": "圖片預覽",
      "export.image": "匯出圖片",
      "export.filtered.title": "匯出歷史紀錄？",
      "export.generating": "正在產生圖片…",
      "filter.clear": "清除篩選",
      "filter.select": "選擇",
      "filter.empty": "沒有可用選項。",
      "time.hour.one": "小時",
      "time.hour.other": "小時",
      "time.minute.one": "分鐘",
      "time.minute.other": "分鐘",
      "time.at": "於",
      "count.record.one": "筆紀錄",
      "count.record.other": "筆紀錄",
      "range.between": "{start} 至 {end}",
      "install.homeScreen": "加入主畫面",
      "aria.mainNavigation": "主要導覽",
      "aria.back": "返回",
      "aria.close": "關閉",
      "aria.tools": "工具",
      "language.jaJP": "日本語",
      "language.jaDesc": "日語",
      "language.zhCN": "简体中文",
      "language.zhDesc": "簡體中文",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "繁體中文",
      "language.koKR": "한국어",
      "language.koDesc": "韓語",
      "language.deDE": "Deutsch",
      "language.deDesc": "德語",
      "language.frFR": "Français",
      "language.frDesc": "法語",
      "language.itIT": "Italiano",
      "language.itDesc": "義大利語"
    },
    "ko-KR": {
      "nav.home": "홈",
      "nav.history": "기록",
      "nav.tools": "도구",
      "common.close": "닫기",
      "common.back": "뒤로",
      "common.cancel": "취소",
      "common.confirm": "확인",
      "common.save": "저장",
      "common.done": "완료",
      "common.select": "선택",
      "common.clear": "지우기",
      "common.delete": "삭제",
      "common.edit": "편집",
      "common.add": "추가",
      "common.update": "업데이트",
      "common.image": "이미지",
      "common.yes": "예",
      "common.no": "아니요",
      "common.all": "전체",
      "common.from": "시작",
      "common.to": "종료",
      "common.export": "내보내기",
      "common.import": "가져오기",
      "common.loading": "불러오는 중…",
      "common.ok": "확인",
      "section.record": "기록",
      "section.reports": "보고서",
      "section.data": "데이터",
      "section.install": "설치",
      "section.language": "언어",
      "language.title": "언어",
      "language.description": "화면 및 내보내기에 사용할 언어",
      "language.auto": "자동",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "자동 — 기기 언어",
      "language.autoDesc": "지원되는 경우 기기 언어 사용",
      "language.ptDesc": "포르투갈어",
      "language.enDesc": "영어",
      "language.esDesc": "스페인어",
      "language.changed": "언어가 변경되었습니다",
      "language.autoUnsupported": "지원되지 않는 기기 언어이므로 포르투갈어를 사용합니다.",
      "confirm.title": "확인",
      "confirm.cancel": "취소",
      "confirm.confirm": "확인",
      "export.preview": "이미지 미리보기",
      "export.image": "이미지 내보내기",
      "export.filtered.title": "기록을 내보낼까요?",
      "export.generating": "이미지 생성 중…",
      "filter.clear": "필터 지우기",
      "filter.select": "선택",
      "filter.empty": "사용 가능한 옵션이 없습니다.",
      "time.hour.one": "시간",
      "time.hour.other": "시간",
      "time.minute.one": "분",
      "time.minute.other": "분",
      "time.at": "시간",
      "count.record.one": "건",
      "count.record.other": "건",
      "range.between": "{start} ~ {end}",
      "install.homeScreen": "홈 화면에 추가",
      "aria.mainNavigation": "기본 탐색",
      "aria.back": "뒤로",
      "aria.close": "닫기",
      "aria.tools": "도구",
      "language.jaJP": "日本語",
      "language.jaDesc": "일본어",
      "language.zhCN": "简体中文",
      "language.zhDesc": "중국어 간체",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "중국어 번체",
      "language.koKR": "한국어",
      "language.koDesc": "한국어",
      "language.deDE": "Deutsch",
      "language.deDesc": "독일어",
      "language.frFR": "Français",
      "language.frDesc": "프랑스어",
      "language.itIT": "Italiano",
      "language.itDesc": "이탈리아어"
    },
    "de-DE": {
      "nav.home": "Start",
      "nav.history": "Verlauf",
      "nav.tools": "Werkzeuge",
      "common.close": "Schließen",
      "common.back": "Zurück",
      "common.cancel": "Abbrechen",
      "common.confirm": "Bestätigen",
      "common.save": "Speichern",
      "common.done": "Fertig",
      "common.select": "Auswählen",
      "common.clear": "Leeren",
      "common.delete": "Löschen",
      "common.edit": "Bearbeiten",
      "common.add": "Hinzufügen",
      "common.update": "Aktualisieren",
      "common.image": "Bild",
      "common.yes": "Ja",
      "common.no": "Nein",
      "common.all": "Alle",
      "common.from": "Von",
      "common.to": "Bis",
      "common.export": "Exportieren",
      "common.import": "Importieren",
      "common.loading": "Wird geladen…",
      "common.ok": "OK",
      "section.record": "Eintrag",
      "section.reports": "Berichte",
      "section.data": "Daten",
      "section.install": "Installieren",
      "section.language": "Sprache",
      "language.title": "Sprache",
      "language.description": "Sprache für Oberfläche und Exporte",
      "language.auto": "Automatisch",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "Automatisch — Gerätesprache",
      "language.autoDesc": "Gerätesprache verwenden, sofern unterstützt",
      "language.ptDesc": "Portugiesisch",
      "language.enDesc": "Englisch",
      "language.esDesc": "Spanisch",
      "language.changed": "Sprache aktualisiert",
      "language.autoUnsupported": "Gerätesprache nicht unterstützt; Portugiesisch wird verwendet.",
      "confirm.title": "Bestätigen",
      "confirm.cancel": "Abbrechen",
      "confirm.confirm": "Bestätigen",
      "export.preview": "Bildvorschau",
      "export.image": "Bild exportieren",
      "export.filtered.title": "Verlauf exportieren?",
      "export.generating": "Bild wird erstellt…",
      "filter.clear": "Filter zurücksetzen",
      "filter.select": "Auswählen",
      "filter.empty": "Keine Optionen verfügbar.",
      "time.hour.one": "Stunde",
      "time.hour.other": "Stunden",
      "time.minute.one": "Minute",
      "time.minute.other": "Minuten",
      "time.at": "um",
      "count.record.one": "Eintrag",
      "count.record.other": "Einträge",
      "range.between": "{start} bis {end}",
      "install.homeScreen": "Zum Home-Bildschirm hinzufügen",
      "aria.mainNavigation": "Hauptnavigation",
      "aria.back": "Zurück",
      "aria.close": "Schließen",
      "aria.tools": "Werkzeuge",
      "language.jaJP": "日本語",
      "language.jaDesc": "Japanisch",
      "language.zhCN": "简体中文",
      "language.zhDesc": "Chinesisch (vereinfacht)",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "Chinesisch (traditionell)",
      "language.koKR": "한국어",
      "language.koDesc": "Koreanisch",
      "language.deDE": "Deutsch",
      "language.deDesc": "Deutsch",
      "language.frFR": "Français",
      "language.frDesc": "Französisch",
      "language.itIT": "Italiano",
      "language.itDesc": "Italienisch"
    },
    "fr-FR": {
      "nav.home": "Accueil",
      "nav.history": "Historique",
      "nav.tools": "Outils",
      "common.close": "Fermer",
      "common.back": "Retour",
      "common.cancel": "Annuler",
      "common.confirm": "Confirmer",
      "common.save": "Enregistrer",
      "common.done": "Terminé",
      "common.select": "Sélectionner",
      "common.clear": "Effacer",
      "common.delete": "Supprimer",
      "common.edit": "Modifier",
      "common.add": "Ajouter",
      "common.update": "Mettre à jour",
      "common.image": "Image",
      "common.yes": "Oui",
      "common.no": "Non",
      "common.all": "Tout",
      "common.from": "Du",
      "common.to": "Au",
      "common.export": "Exporter",
      "common.import": "Importer",
      "common.loading": "Chargement…",
      "common.ok": "OK",
      "section.record": "Enregistrement",
      "section.reports": "Rapports",
      "section.data": "Données",
      "section.install": "Installer",
      "section.language": "Langue",
      "language.title": "Langue",
      "language.description": "Langue de l’interface et des exports",
      "language.auto": "Automatique",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "Automatique — langue de l’appareil",
      "language.autoDesc": "Utiliser la langue de l’appareil si disponible",
      "language.ptDesc": "Portugais",
      "language.enDesc": "Anglais",
      "language.esDesc": "Espagnol",
      "language.changed": "Langue mise à jour",
      "language.autoUnsupported": "Langue de l’appareil non prise en charge ; utilisation du portugais.",
      "confirm.title": "Confirmer",
      "confirm.cancel": "Annuler",
      "confirm.confirm": "Confirmer",
      "export.preview": "Aperçu de l’image",
      "export.image": "Exporter l’image",
      "export.filtered.title": "Exporter l’historique ?",
      "export.generating": "Création de l’image…",
      "filter.clear": "Effacer les filtres",
      "filter.select": "Sélectionner",
      "filter.empty": "Aucune option disponible.",
      "time.hour.one": "heure",
      "time.hour.other": "heures",
      "time.minute.one": "minute",
      "time.minute.other": "minutes",
      "time.at": "à",
      "count.record.one": "enregistrement",
      "count.record.other": "enregistrements",
      "range.between": "{start} au {end}",
      "install.homeScreen": "Ajouter à l’écran d’accueil",
      "aria.mainNavigation": "Navigation principale",
      "aria.back": "Retour",
      "aria.close": "Fermer",
      "aria.tools": "Outils",
      "language.jaJP": "日本語",
      "language.jaDesc": "Japonais",
      "language.zhCN": "简体中文",
      "language.zhDesc": "Chinois simplifié",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "Chinois traditionnel",
      "language.koKR": "한국어",
      "language.koDesc": "Coréen",
      "language.deDE": "Deutsch",
      "language.deDesc": "Allemand",
      "language.frFR": "Français",
      "language.frDesc": "Français",
      "language.itIT": "Italiano",
      "language.itDesc": "Italien"
    },
    "it-IT": {
      "nav.home": "Home",
      "nav.history": "Cronologia",
      "nav.tools": "Strumenti",
      "common.close": "Chiudi",
      "common.back": "Indietro",
      "common.cancel": "Annulla",
      "common.confirm": "Conferma",
      "common.save": "Salva",
      "common.done": "Fine",
      "common.select": "Seleziona",
      "common.clear": "Cancella",
      "common.delete": "Elimina",
      "common.edit": "Modifica",
      "common.add": "Aggiungi",
      "common.update": "Aggiorna",
      "common.image": "Immagine",
      "common.yes": "Sì",
      "common.no": "No",
      "common.all": "Tutto",
      "common.from": "Da",
      "common.to": "A",
      "common.export": "Esporta",
      "common.import": "Importa",
      "common.loading": "Caricamento…",
      "common.ok": "OK",
      "section.record": "Registrazione",
      "section.reports": "Report",
      "section.data": "Dati",
      "section.install": "Installa",
      "section.language": "Lingua",
      "language.title": "Lingua",
      "language.description": "Lingua dell’interfaccia e delle esportazioni",
      "language.auto": "Automatico",
      "language.ptBR": "Português",
      "language.enUS": "English",
      "language.esES": "Español",
      "language.device": "Automatico — lingua del dispositivo",
      "language.autoDesc": "Usa la lingua del dispositivo se disponibile",
      "language.ptDesc": "Portoghese",
      "language.enDesc": "Inglese",
      "language.esDesc": "Spagnolo",
      "language.changed": "Lingua aggiornata",
      "language.autoUnsupported": "Lingua del dispositivo non supportata; si usa il portoghese.",
      "confirm.title": "Conferma",
      "confirm.cancel": "Annulla",
      "confirm.confirm": "Conferma",
      "export.preview": "Anteprima immagine",
      "export.image": "Esporta immagine",
      "export.filtered.title": "Esportare la cronologia?",
      "export.generating": "Generazione immagine…",
      "filter.clear": "Cancella filtri",
      "filter.select": "Seleziona",
      "filter.empty": "Nessuna opzione disponibile.",
      "time.hour.one": "ora",
      "time.hour.other": "ore",
      "time.minute.one": "minuto",
      "time.minute.other": "minuti",
      "time.at": "alle",
      "count.record.one": "registrazione",
      "count.record.other": "registrazioni",
      "range.between": "{start} a {end}",
      "install.homeScreen": "Aggiungi alla schermata Home",
      "aria.mainNavigation": "Navigazione principale",
      "aria.back": "Indietro",
      "aria.close": "Chiudi",
      "aria.tools": "Strumenti",
      "language.jaJP": "日本語",
      "language.jaDesc": "Giapponese",
      "language.zhCN": "简体中文",
      "language.zhDesc": "Cinese semplificato",
      "language.zhTW": "繁體中文",
      "language.zhTWDesc": "Cinese tradizionale",
      "language.koKR": "한국어",
      "language.koDesc": "Coreano",
      "language.deDE": "Deutsch",
      "language.deDesc": "Tedesco",
      "language.frFR": "Français",
      "language.frDesc": "Francese",
      "language.itIT": "Italiano",
      "language.itDesc": "Italiano"
    }
  };
  catalogs.set('common', COMMON);

  const LANGUAGE_KEYS = Object.freeze({"pt-BR": "ptBR", "en-US": "enUS", "es-ES": "esES", "ja-JP": "jaJP", "zh-CN": "zhCN", "zh-TW": "zhTW", "ko-KR": "koKR", "de-DE": "deDE", "fr-FR": "frFR", "it-IT": "itIT"});
  function normalizeLocale(value) {
    const parts = String(value || '').trim().toLowerCase().replace(/_/g, '-').split('-');
    if (parts[0] === 'zh') {
      if (parts.includes('hant')) return 'zh-TW';
      if (parts.includes('hans')) return 'zh-CN';
      return parts.some(p => ['tw','hk','mo'].includes(p)) ? 'zh-TW' : 'zh-CN';
    }
    return SUPPORTED.find(locale => locale.split('-')[0] === parts[0] && !locale.startsWith('zh-')) || null;
  }

  function orderedLanguages() {
    const primary = normalizeLocale(global.navigator?.language || global.navigator?.languages?.[0]);
    return primary ? [AUTO, primary, ...SUPPORTED.filter(l => l !== primary)] : [AUTO, ...SUPPORTED];
  }

  function deviceLocale() {
    const values = Array.isArray(global.navigator?.languages) && global.navigator.languages.length
      ? global.navigator.languages
      : [global.navigator?.language];
    for (const value of values) {
      const normalized = normalizeLocale(value);
      if (normalized) return normalized;
    }
    return 'pt-BR';
  }

  function resolveLocale(value = mode) {
    if (value === AUTO) return deviceLocale();
    return normalizeLocale(value) || 'pt-BR';
  }

  function readMode() {
    try {
      const value = global.localStorage?.getItem(storageKey);
      if (value === AUTO || SUPPORTED.includes(value)) return value;
    } catch (_) {}
    return AUTO;
  }

  function interpolate(text, vars = {}) {
    return String(text ?? '').replace(/\{([A-Za-z0-9_]+)\}/g, (_, key) => vars[key] ?? '');
  }

  function catalogValue(catalogName, locale, key) {
    const catalog = catalogs.get(catalogName);
    return catalog?.[locale]?.[key] ?? catalog?.['pt-BR']?.[key];
  }

  function t(key, vars = {}, locale = resolveLocale()) {
    const value = catalogValue(appName, locale, key) ?? catalogValue('common', locale, key) ?? catalogValue(appName, 'pt-BR', key) ?? catalogValue('common', 'pt-BR', key) ?? key;
    return interpolate(value, vars);
  }

  function allCatalogsForLocale(locale) {
    const result = [];
    const order = appName === 'common' ? ['common'] : ['common', appName];
    for (const name of order) {
      const cat = catalogs.get(name);
      if (cat) result.push(cat);
    }
    return result;
  }

  // Preserve first-match precedence while avoiding repeated scans across ten catalogs.
  let lookupCache = null;
  function translationLookups() {
    if (lookupCache?.app === appName) return lookupCache;
    const source = new Map(), known = new Map();
    const order = appName === 'common' ? ['common'] : [appName, 'common'];
    for (const name of order) {
      const cat = catalogs.get(name);
      if (!cat) continue;
      for (const [key,value] of Object.entries(cat['pt-BR'] || {})) if (!source.has(String(value))) source.set(String(value),key);
      for (const locale of SUPPORTED) {
        for (const [key,value] of Object.entries(cat[locale] || {})) if (!known.has(String(value))) known.set(String(value),key);
      }
    }
    return lookupCache = {app:appName,source,known};
  }

  function keyForSource(source) {
    const normalized = String(source ?? '').trim();
    return normalized ? translationLookups().source.get(normalized) || null : null;
  }

  function keyForKnownTranslation(source) {
    const normalized = String(source ?? '').trim();
    return normalized ? translationLookups().known.get(normalized) || null : null;
  }

  function valueMatchesKey(key, source) {
    const normalized = String(source ?? '').trim();
    if (!normalized || !key) return false;
    const order = appName === 'common' ? ['common'] : [appName, 'common'];
    for (const name of order) {
      const cat = catalogs.get(name);
      if (!cat) continue;
      for (const locale of SUPPORTED) if (String(cat[locale]?.[key] ?? '') === normalized) return true;
    }
    return false;
  }

  function translateSource(source, vars = {}, locale = resolveLocale()) {
    const key = keyForSource(source);
    return key ? t(key, vars, locale) : String(source ?? '');
  }

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    if (node.parentElement?.hasAttribute?.('data-i18n')) return;
    const raw = node.nodeValue || '';
    const trimmed = raw.trim();
    if (!trimmed) return;
    let key = nodeKeys.get(node);
    if (key && !valueMatchesKey(key, trimmed)) {
      key = keyForKnownTranslation(trimmed);
      if (key) nodeKeys.set(node, key);
      else { nodeKeys.delete(node); return; }
    }
    if (!key) {
      key = keyForKnownTranslation(trimmed) || keyForSource(trimmed);
      if (!key) return;
      nodeKeys.set(node, key);
    }
    const leading = raw.match(/^\s*/)?.[0] || '';
    const trailing = raw.match(/\s*$/)?.[0] || '';
    const nextValue = `${leading}${t(key)}${trailing}`;
    if (node.nodeValue !== nextValue) node.nodeValue = nextValue;
  }

  function translateAttributes(element) {
    if (!element?.getAttribute) return;
    let map = attrKeys.get(element);
    if (!map) { map = {}; attrKeys.set(element, map); }
    for (const attr of ['aria-label', 'title', 'placeholder']) {
      const current = element.getAttribute(attr);
      if (!current) continue;
      let key = map[attr];
      if (key && !valueMatchesKey(key, current)) {
        key = keyForKnownTranslation(current);
        if (key) map[attr] = key;
        else { delete map[attr]; continue; }
      }
      if (!key) {
        key = keyForKnownTranslation(current) || keyForSource(current);
        if (!key) continue;
        map[attr] = key;
      }
      const nextValue = t(key);
      if (element.getAttribute(attr) !== nextValue) element.setAttribute(attr, nextValue);
    }
  }

  function applyElement(element) {
    if (!element || element.nodeType !== 1) return;
    const key = element.getAttribute('data-i18n');
    if (key) {
      const nextText = t(key);
      if (element.textContent !== nextText) element.textContent = nextText;
    }
    for (const attr of ['aria-label','title','placeholder']) {
      const attrKey = element.getAttribute(`data-i18n-${attr}`);
      if (attrKey) element.setAttribute(attr, t(attrKey));
    }
    translateAttributes(element);
    for (const child of element.childNodes) {
      if (child.nodeType === 3) translateTextNode(child);
      else if (child.nodeType === 1 && !['SCRIPT','STYLE','SVG','TEXTAREA'].includes(child.nodeName)) applyElement(child);
    }
  }

  function apply(root = global.document) {
    const doc = root?.nodeType === 9 ? root : root?.ownerDocument || global.document;
    if (doc?.documentElement) doc.documentElement.lang = resolveLocale();
    const start = root?.nodeType === 9 ? root.documentElement : root;
    if (start) applyElement(start);
    updateLanguageSelector(doc || global.document);
  }

  function updateLanguageSelector(doc = global.document) {
    if (!doc) return;
    const current = doc.querySelector('[data-mm-language-current]');
    if (current) current.textContent = languageLabel(mode);
    const buttons = [...doc.querySelectorAll('[data-locale-mode]')];
    const order = orderedLanguages();
    const group = buttons[0]?.parentElement;
    if (group && buttons.length === order.length && buttons.some((b,i) => b.dataset.localeMode !== order[i])) {
      for (const locale of order) {
        const button = buttons.find(b => b.dataset.localeMode === locale);
        if (button) group.append(button);
      }
    }
    for (const button of buttons) {
      const active = button.dataset.localeMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      const check = button.querySelector('[data-language-check]');
      if (check) check.textContent = active ? '✓' : '';
    }
  }

  function languageLabel(value = mode) {
    const locale = value === AUTO ? resolveLocale() : normalizeLocale(value);
    const label = locale ? t(`language.${LANGUAGE_KEYS[locale]}`) : t('language.auto');
    return value === AUTO ? `${t('language.auto')} · ${label}` : label;
  }

  function emitLocaleChange(previousLocale, previousMode) {
    const detail = { mode, locale:resolveLocale(), previousLocale, previousMode };
    if (typeof global.CustomEvent === 'function') global.document?.dispatchEvent(new global.CustomEvent('mm:localechange', { detail }));
  }

  function setMode(nextMode, options = {}) {
    const normalizedMode = nextMode === AUTO ? AUTO : normalizeLocale(nextMode);
    if (normalizedMode !== AUTO && !SUPPORTED.includes(normalizedMode)) return false;
    const previousMode = mode;
    const previousLocale = resolveLocale(previousMode);
    mode = normalizedMode;
    try { global.localStorage?.setItem(storageKey, mode); } catch (_) {}
    apply(global.document);
    if (options.emit !== false) emitLocaleChange(previousLocale, previousMode);
    return true;
  }

  function registerCatalog(name, catalog) {
    if (!name || !catalog) throw new Error('MMI18n.registerCatalog requer nome e catálogo.');
    for (const locale of SUPPORTED) if (!catalog[locale]) throw new Error(`Catálogo ${name} sem locale ${locale}.`);
    const baseKeys = Object.keys(catalog['pt-BR']).sort();
    for (const locale of SUPPORTED.slice(1)) {
      const keys = Object.keys(catalog[locale]).sort();
      if (keys.length !== baseKeys.length || keys.some((key, i) => key !== baseKeys[i])) throw new Error(`Catálogo ${name}: chaves divergentes em ${locale}.`);
    }
    catalogs.set(name, catalog);
    lookupCache = null;
  }

  function init(options = {}) {
    appName = options.app || appName;
    storageKey = options.storageKey || storageKey;
    mode = readMode();
    apply(global.document);
    if (observer) observer.disconnect();
    if (global.MutationObserver && global.document?.body) {
      observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
          if (mutation.type === 'characterData') translateTextNode(mutation.target);
          for (const node of mutation.addedNodes || []) {
            if (node.nodeType === 3) translateTextNode(node);
            else if (node.nodeType === 1) applyElement(node);
          }
        }
      });
      observer.observe(global.document.body, { childList:true, characterData:true, subtree:true });
    }
    return api;
  }

  function bindLanguageSelector(options = {}) {
    const doc = options.document || global.document;
    const trigger = typeof options.trigger === 'string' ? doc.querySelector(options.trigger) : options.trigger;
    const dialog = typeof options.dialog === 'string' ? doc.querySelector(options.dialog) : options.dialog;
    if (trigger && dialog) trigger.addEventListener('click', () => {
      updateLanguageSelector(doc);
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open','');
    });
    for (const button of doc.querySelectorAll('[data-locale-mode]')) {
      button.addEventListener('click', () => {
        setMode(button.dataset.localeMode);
        if (typeof dialog?.close === 'function') dialog.close(); else dialog?.removeAttribute('open');
      });
    }
    updateLanguageSelector(doc);
  }

  function formatDate(value, options = {}) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(resolveLocale(), options).format(date);
  }

  function formatNumber(value, options = {}) {
    return new Intl.NumberFormat(resolveLocale(), options).format(value);
  }

  function formatPercent(value, digits = 0) {
    return new Intl.NumberFormat(resolveLocale(), { style:'percent', minimumFractionDigits:digits, maximumFractionDigits:digits }).format(Number(value) / 100);
  }

  function formatDateTime(value, options = {}) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const locale = resolveLocale();
    const dateText = new Intl.DateTimeFormat(locale, { day:'2-digit', month:'2-digit', year:'numeric', ...(options.date || {}) }).format(date);
    const timeText = new Intl.DateTimeFormat(locale, { hour:locale === 'en-US' ? 'numeric' : '2-digit', minute:'2-digit', ...(locale === 'en-US' ? { hour12:true } : { hourCycle:'h23' }), ...(options.time || {}) }).format(date);
    const connector = ({'en-US':' at ','es-ES':' a las ','pt-BR':' às ','de-DE':' um ','fr-FR':' à ','it-IT':' alle '})[locale] || ' ';
    return `${dateText}${connector}${timeText}`;
  }

  function validateCatalog(name = appName) {
    const cat = catalogs.get(name);
    if (!cat) return { ok:false, error:`Catálogo ausente: ${name}` };
    const base = Object.keys(cat['pt-BR'] || {}).sort();
    const missing = {};
    for (const locale of SUPPORTED) missing[locale] = base.filter(key => !(key in (cat[locale] || {})));
    return { ok:Object.values(missing).every(list => !list.length), keys:base.length, missing };
  }

  const api = {
    VERSION, SUPPORTED, AUTO,
    registerCatalog, init, t, translateSource, apply, setMode,
    get mode(){ return mode; }, get locale(){ return resolveLocale(); },
    resolveLocale, normalizeLocale, deviceLocale, languageLabel, orderedLanguages,
    bindLanguageSelector, formatDate, formatDateTime, formatNumber, formatPercent,
    validateCatalog, hasSource(source){ return Boolean(keyForSource(source)); }
  };
  global.MMI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
