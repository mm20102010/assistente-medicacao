import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
const read = p => fs.readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const locales=['pt-BR','en-US','es-ES','ja-JP','zh-CN','zh-TW','ko-KR','de-DE','fr-FR','it-IT'];
const native=['pt','en','es','ja','zh-Hans','zh-Hant','ko','de','fr','it'];
const nativeNames=['Português','English','Español','日本語','简体中文','繁體中文','한국어','Deutsch','Français','Italiano'];
const aliases=['pt-PT','en-GB','es-MX','ja','zh-Hans','zh-Hant-HK','ko','de-AT','fr-CA','it-CH'];
const store=new Map();
const context={console,Intl,Date,crypto:webcrypto,URL,URLSearchParams,Blob,File:globalThis.File,navigator:{language:'pt-BR',languages:['pt-BR']},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},document:{addEventListener:()=>{},querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,documentElement:{},body:null},window:null,setTimeout,clearTimeout};context.window=context;vm.createContext(context);
vm.runInContext(read('public/mm-registro-i18n.js'),context);
vm.runInContext(read('public/i18n.js'),context);const I=context.MMI18n;I.init({app:'diario'});
vm.runInContext(read('public/app.js').replace(/document\.addEventListener\("DOMContentLoaded", init\);\s*$/,'')+'\nglobalThis._export=toCsv;globalThis._txt=toTxt;globalThis._import=parseTextHistory;globalThis._relief=canonicalEditedRelief;globalThis._analysis=parseReliefInfo;',context);
const plain=v=>JSON.parse(JSON.stringify(v));
test('all ten locales: automatic device priority, explicit persistence, region aliases and unsupported device order',()=>{
 assert.deepEqual(plain(I.SUPPORTED),locales);
 for(const [idx,locale] of locales.entries()){
  context.navigator.language=aliases[idx];context.navigator.languages=[aliases[idx]];assert.equal(I.normalizeLocale(aliases[idx]),locale);I.setMode('auto',{emit:false});assert.equal(I.locale,locale);assert.deepEqual(plain(I.orderedLanguages()),['auto',locale,...locales.filter(l=>l!==locale)]);
  I.setMode('en-US',{emit:false});assert.equal(I.locale,'en-US');assert.equal(store.get('mm.locale.mode'),'en-US');assert.equal(I.languageLabel(locale),nativeNames[idx]);
 }
 assert.equal(I.normalizeLocale('zh-Hant-CN'),'zh-TW');assert.equal(I.normalizeLocale('zh-Hans-TW'),'zh-CN');assert.equal(I.normalizeLocale('zh-MO'),'zh-TW');assert.equal(I.normalizeLocale('constructor'),null);
 context.navigator.language='nl-NL';context.navigator.languages=['nl-NL','de-DE'];assert.deepEqual(plain(I.orderedLanguages()),['auto',...locales]);I.setMode('auto',{emit:false});assert.equal(I.locale,'de-DE');context.navigator.languages=['nl-NL'];assert.equal(I.locale,'pt-BR');
});
test('app/common catalogs have exact key parity and placeholder parity across ten languages',()=>{
 const all={};vm.runInNewContext(read('public/i18n.js'),{window:{MMI18n:{registerCatalog:(name,c)=>Object.assign(all,c)}}});
 const common={};vm.runInNewContext(read('public/mm-registro-i18n.js').replace("catalogs.set('common', COMMON);","global.__capture(COMMON); catalogs.set('common', COMMON);"),{__capture:c=>Object.assign(common,c)});
 const placeholders=v=>(v.match(/\{[A-Za-z0-9_]+\}|%[0-9$]*[@d]/g)||[]).sort();
 for(const c of [all,common]) for(const locale of locales){assert.deepEqual(Object.keys(c[locale]).sort(),Object.keys(c['en-US']).sort());for(const [key,value] of Object.entries(c[locale])){assert.ok(value.trim(),`${locale} ${key}`);assert.deepEqual(placeholders(value),placeholders(c['en-US'][key]),`${locale} ${key}`);}}
 assert.equal(I.validateCatalog('diario').keys,355);assert.equal(I.validateCatalog('common').keys,80);
});
test('CSV/TXT round trip every locale and every relief preset; canonical data and arbitrary notes preserved',()=>{
 const presets=['30 minutos','1 hora','2 horas','3 horas','Sem alívio','Não definido'];
 const records=[...presets,'User note: no automatic translation'].map((relief,i)=>({id:String(i),date:`2026-12-${String(i+1).padStart(2,'0')}`,time:'16:30',medicine:'Medication X',relief}));
 for(const locale of locales){I.setMode(locale,{emit:false});for(const exporter of [context._export,context._txt]){const exported=exporter(records);const imported=context._import(exported);assert.equal(imported.rejected.length,0,`${locale}: ${exported}`);assert.deepEqual(plain(imported.records.map(({date,time,medicine,relief})=>({date,time,medicine,relief})).sort((a,b)=>a.date.localeCompare(b.date))),records.map(({date,time,medicine,relief})=>({date,time,medicine,relief})),locale);}
 if(!locales.slice(0,3).includes(locale)){assert.equal(context._relief(I.t('relief.value2')),'2 horas');assert.equal(context._relief(I.t('relief.value2')+'. User note'),'2 horas. User note');assert.equal(context._analysis(context._relief(I.t('relief.value2'))).minutes,120);assert.equal(context._relief('User note'),'User note');}}
});
test('ten native names, Watch fallback strings, complication placeholders and privacy articles',()=>{
 const pbx=read('ios/App/App.xcodeproj/project.pbxproj');const comp=JSON.parse(read('ios/App/Assistente Watch Complications/Localizable.xcstrings'));const privacy=read('public/privacy.html');
 for(const [i,l] of native.entries()){
  assert.ok(pbx.includes(`${l}.lproj/InfoPlist.strings`));
  for(const folder of ['App','Assistente Watch Watch App'])assert.match(read(`ios/App/${folder}/${l}.lproj/InfoPlist.strings`),/"CFBundleDisplayName"\s*=\s*"[^"]+"/);
  const fallback=read(`ios/App/Assistente Watch Watch App/${l}.lproj/Localizable.strings`);for(const key of ['title','waitingPhone','waitingPhoneShort','sending','queued','saveFailed','registeredFormat','chooseDose','actualTime','adjustTime','earlyWarning','cancel','save','day','hour','eventual','unavailable'])assert.match(fallback,new RegExp(`"${key}"\\s*=`));assert.match(fallback,/%@/);
  for(const entry of Object.values(comp.strings))assert.ok(entry.localizations[l].stringUnit.value);
  assert.deepEqual(comp.strings['complication.status.accessibility'].localizations[l].stringUnit.value.match(/%\d\$[@d]/g).sort(),['%1$d','%2$d','%3$@']);
  assert.ok(privacy.includes(`data-locale="${locales[i]}"`));
 }
});
