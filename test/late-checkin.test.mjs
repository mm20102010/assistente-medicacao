import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { IDBFactory, IDBObjectStore } from './vendor/fake-indexeddb/index.js';

// Synthetic reproduction of the reported sequence; no personal backup is shipped.
process.env.TZ='America/Sao_Paulo';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const start='2026-12-07T02:00:00.000Z';
const morning='2026-12-07T10:00:00.000Z';
const afternoon='2026-12-07T18:00:00.000Z';
const evening='2026-12-08T02:00:00.000Z';
const now='2026-12-07T11:32:00.000Z';
const med='Medication A';
const schedule={id:'s1',status:'active',createdAt:'2026-12-07T01:24:31.800Z',updatedAt:'2026-12-07T01:24:31.800Z',revisions:[{id:'rev1',effectiveFrom:start,medicine:med,intervalMinutes:480,planStartAt:start,endAt:'2026-12-10T02:00:00.000Z'}]};
function record(id='new',time='08:32',at='',date='2026-12-07',medicine=med){return {id,date,time,medicine,rawDate:'',relief:'Não definido',scheduleId:at?'s1':'',scheduledAt:at,createdAt:now,updatedAt:now};}
const plain=x=>JSON.parse(JSON.stringify(x));
function setup(records=[],schedules=[schedule]){
  const requests=[],prompts=[],writes=[],saved=[];
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return new Date(now).getTime();}}
  const ctx=vm.createContext({window:{MMI18n:null,MMNative:{isIOS:true,async reconcileMedicationNotifications(items,on){requests.push({items:plain(items),on});return {accepted:true,scheduled:items.length};}}},document:{addEventListener(){},getElementById(){return null;},visibilityState:'visible'},console,Date:Clock,Intl,Math,Set,Map,JSON,Promise,structuredClone,crypto:{randomUUID:()=> 'new'},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask});
  vm.runInContext(source,ctx);
  ctx.data={version:2,records:structuredClone(records),medicines:[med],schedules:structuredClone(schedules),remindersEnabled:true};
  ctx.prompts=prompts;ctx.writes=writes;ctx.saved=saved;
  const run=expr=>vm.runInContext(expr,ctx);
  run(`state=data; globalThis.originalSaveState=saveState; updateStatus=()=>{}; entryDateTimeAuto=false; els.entryDateTime={value:'2026-12-07T08:32'};els.entryMedicine={value:'${med}'};els.addBtn={textContent:'Record'};els.editId={value:'a'};els.editDateTime={value:'2026-12-07T00:24'};els.editMedicine={value:'${med}'};els.editRelief={value:'Não definido'}; saveState=async ({reason})=>writes.push({reason,records:JSON.parse(JSON.stringify(state.records))});renderAll=()=>{};closeSheet=()=>{};showToast=()=>{};setNow=()=>{};showRecordSavedConfirmation=(...args)=>saved.push(args);confirmAction=async (...args)=>{prompts.push(args);return true;};`);
  const result=()=>plain(run('state.records'));
  const pending=async()=>{await run('reconcileMedicationNotifications()');return requests.at(-1).items.map(x=>x.at);};
  const choose=(at,date='2026-12-07',time='00:24')=>{ctx.selection={at,date,time};run(`askLateCheckin=async (r,c)=>{prompts.push(c.map(o=>o.at.toISOString()));return {date:selection.date,time:selection.time,occurrence:selection.at?c.find(o=>o.at.toISOString()===selection.at):null};};`);};
  return {ctx,run,result,pending,choose,requests,prompts,writes,saved};
}

test('reported incident: from notification for 07:00, offer 23:00, save actual 00:24, preserve 07:00 and 15:00 associations',async()=>{
  const h=setup(); h.choose(start);
  h.run(`pendingScheduledNotificationContext={scheduleId:'s1',medicine:'${med}',scheduledAt:'${morning}'}`);
  await h.run('addRecord()');
  assert.deepEqual(plain(h.prompts[0]),[start,morning,afternoon]);
  assert.equal(h.result()[0].scheduledAt,start);assert.equal(h.result()[0].time,'00:24');assert.equal(h.result()[0].date,'2026-12-07');
  assert.deepEqual(plain(h.saved[0]),[med,'2026-12-07','00:24']);
  assert.equal(h.requests.at(-1).items.length,7);assert.equal(h.requests.at(-1).items[0].at,afternoon);
  h.ctx.crypto.randomUUID=()=> 'second'; await h.run('addRecord()');
  assert.equal(h.result()[1].scheduledAt,morning);assert.equal(h.result()[1].time,'08:32');
  assert.equal(h.requests.at(-1).items.length,7);assert.equal(h.requests.at(-1).items[0].at,afternoon);
  assert.equal(h.prompts.length,1);
});
test('late check-in without notification can retain the actual current time or choose a previous time',async()=>{
  const h=setup();h.choose(start,'2026-12-07','08:32');await h.run('addRecord()');assert.equal(h.result()[0].scheduledAt,start);assert.equal(h.result()[0].time,'08:32');assert.equal(h.requests.at(-1).items[0].at,afternoon);
});
test('normal check-in within tolerance without missed earlier dose does not prompt',async()=>{
  const h=setup([record('a','00:24',start)]);await h.run('addRecord()');assert.equal(h.prompts.length,0);assert.equal(h.result()[1].scheduledAt,morning);
});
test('late modal cancellation never writes or reconciles',async()=>{
  const h=setup();h.run('askLateCheckin=async()=>null');await h.run('addRecord()');assert.equal(h.result().length,0);assert.equal(h.writes.length,0);assert.equal(h.requests.length,0);assert.equal(h.run('recordSaveInProgress'),false);
});
test('choosing occasional is persisted and survives exact-time legacy repair',async()=>{
  const h=setup();h.choose(null,'2026-12-07','07:00');await h.run('addRecord()');assert.equal(h.result()[0].scheduleLinkDeclined,true);assert.equal(h.result()[0].scheduledAt,'');assert.equal(h.run('state=validateState(state);repairNearScheduleAssociations()'),0);assert.equal(h.result()[0].scheduleLinkDeclined,true);assert.equal(h.requests.at(-1).items[0].at,afternoon);
});
test('intentional future link is warned and declining does not save',async()=>{
  const h=setup();h.choose(afternoon,'2026-12-07','08:32');h.run('confirmAction=async(...args)=>{prompts.push(args);return false;}');await h.run('addRecord()');assert.equal(h.result().length,0);assert.equal(h.prompts[1][1],'assistant.earlyLinkWarning');assert.equal(h.requests.length,0);
});
test('intentional future link after explicit confirmation is permitted',async()=>{
  const h=setup();h.choose(afternoon,'2026-12-07','08:32');await h.run('addRecord()');assert.equal(h.result()[0].scheduledAt,afternoon);assert.equal(h.requests.at(-1).items[0].at,evening);
});
test('concurrent Watch consumption while modal open cannot duplicate an occurrence',async()=>{
  const h=setup();h.ctx.concurrent=record('watch','00:24',start);h.run(`askLateCheckin=async(r,c)=>{state.records.push(concurrent);return {date:'2026-12-07',time:'00:24',occurrence:c[0]};}`);await h.run('addRecord()');assert.equal(h.result().length,1);assert.equal(h.result()[0].id,'watch');assert.equal(h.writes.length,0);
});
test('original faulty sequence repaired on retroactive edit with consent; exactly one reminder restored',async()=>{
  const h=setup([record('a','08:32',morning),record('b','08:32',afternoon)]);
  assert.equal((await h.pending()).length,6);await h.run('saveEdit()');
  assert.equal(h.result()[0].scheduledAt,start);assert.equal(h.result()[1].scheduledAt,morning);assert.equal(h.result()[1].time,'08:32');assert.equal(h.prompts.length,1);assert.equal(h.prompts[0][1],'assistant.reviewLinkCopy');assert.equal(h.requests.at(-1).items.length,7);assert.equal(h.requests.at(-1).items[0].at,afternoon);assert.equal(h.writes.length,1);
});
test('declining proposed correction never silently changes other record',async()=>{
  const h=setup([record('a','08:32',morning),record('b','08:32',afternoon)]);h.run('confirmAction=async()=>false');await h.run('saveEdit()');assert.equal(h.result()[0].scheduledAt,start);assert.equal(h.result()[1].scheduledAt,afternoon);assert.equal(h.requests.at(-1).items[0].at,evening);
});
test('already inconsistent history: saving unchanged actual time offers correction, restores future notification',async()=>{
  const h=setup([record('a','00:24',start),record('b','08:32',afternoon)]);h.run(`els.editId.value='b';els.editDateTime.value='2026-12-07T08:32'`);await h.run('saveEdit()');assert.equal(h.result()[1].scheduledAt,morning);assert.equal(h.requests.at(-1).items[0].at,afternoon);
});
test('normal relief-only edit preserves exact link and unrelated records',async()=>{
  const other=record('other','08:32','','2026-12-07','Medication B');const h=setup([record('a','00:24',start),other]);h.run(`els.editDateTime.value='2026-12-07T00:24';els.editRelief.value='New note'`);await h.run('saveEdit()');assert.equal(h.result()[0].scheduledAt,start);assert.equal(h.result()[0].relief,'New note');assert.deepEqual(h.result()[1],other);assert.equal(h.prompts.length,0);
});
test('deletion offers correction after releasing prior occurrence, without altering actual time',async()=>{
  const h=setup([record('a','08:32',morning),record('b','08:32',afternoon)]);await h.run('deleteRecordSelected(state.records[0])');assert.equal(h.result().length,1);assert.equal(h.result()[0].scheduledAt,morning);assert.equal(h.result()[0].time,'08:32');assert.equal(h.prompts.length,2);assert.equal(h.requests.at(-1).items[0].at,afternoon);
});
test('deletion does not reassign across separate treatment plans or equal ambiguous records',()=>{
  const b=record('b','08:32',afternoon);b.scheduleId='s2';const h=setup([record('a','08:32',morning),b]);assert.equal(h.run('releasedOccurrenceReview(state.records[0])'),null);
  h.run(`state.records[1].scheduleId='s1';state.records.push({...state.records[1],id:'c',scheduledAt:'${evening}'})`);assert.equal(h.run('releasedOccurrenceReview(state.records[0])'),null);
});
test('missed dose remains available after treatment ends, cancelled and old plans excluded',()=>{
  const recent=structuredClone(schedule);recent.revisions[0].endAt='2026-12-07T03:00:00.000Z';const old=structuredClone(schedule);old.id='old';old.revisions[0].planStartAt='2026-11-01T02:00:00.000Z';old.revisions[0].effectiveFrom=old.revisions[0].planStartAt;old.revisions[0].endAt='2026-11-02T02:00:00.000Z';const cancelled=structuredClone(schedule);cancelled.id='cancelled';cancelled.status='cancelled';const h=setup([],[recent,old,cancelled]);h.ctx.r=record();assert.deepEqual(plain(h.run('lateCheckinCandidates(r).map(o=>o.at.toISOString())')),[start]);
});
test('revised schedule does not offer superseded occurrence; different medication excluded',()=>{
  const revised=structuredClone(schedule);revised.revisions.push({...revised.revisions[0],id:'rev2',medicine:'Medication B',planStartAt:morning,effectiveFrom:morning});const h=setup([],[revised]);h.ctx.r=record();assert.deepEqual(plain(h.run('lateCheckinCandidates(r).map(o=>o.at.toISOString())')),[start]);
});
test('unrelated medication never sees the late check-in dialog',async()=>{
  const h=setup();h.run(`els.entryMedicine.value='Medication B'`);await h.run('addRecord()');assert.equal(h.result()[0].scheduleId,'');assert.equal(h.prompts.length,0);
});

test('modal adapter offers explicit choices, starts with actual time and returns adjusted date/time on confirmation',async()=>{
  const h=setup(); h.ctx.r=record();
  h.run(`document.createElement=()=>({});els.lateCheckinOccurrence={value:'',replaceChildren(...items){this.items=items;}};els.lateCheckinDateTime={};els.lateCheckinCopy={};els.lateCheckinDialog={returnValue:'',addEventListener(type,fn,options){this.closeHandler=fn;this.once=options.once;},showModal(){this.open=true;}};`);
  const promise=h.run('askLateCheckin(r,lateCheckinCandidates(r))');
  assert.equal(h.run('els.lateCheckinDialog.open'),true);assert.equal(h.run('els.lateCheckinOccurrence.value'),'');assert.equal(h.run('els.lateCheckinOccurrence.items.length'),5);assert.equal(h.run('els.lateCheckinDateTime.value'),'2026-12-07T08:32');
  h.run(`els.lateCheckinOccurrence.value='0';els.lateCheckinDateTime.value='2026-12-07T00:24';els.lateCheckinDialog.returnValue='confirm';els.lateCheckinDialog.closeHandler()`);
  const selected=await promise;assert.equal(selected.occurrence.at.toISOString(),start);assert.equal(selected.time,'00:24');
});
test('modal Escape or invalid datetime cannot save a stale choice',async()=>{
  const h=setup(); h.ctx.r=record();h.run(`document.createElement=()=>({});els.lateCheckinOccurrence={value:'',replaceChildren(){}};els.lateCheckinDateTime={};els.lateCheckinCopy={};els.lateCheckinDialog={addEventListener(type,fn){this.closeHandler=fn;},showModal(){}};`);
  let p=h.run('askLateCheckin(r,lateCheckinCandidates(r))');h.run('els.lateCheckinOccurrence.value="0";els.lateCheckinDialog.closeHandler()');assert.equal(await p,null);
  p=h.run('askLateCheckin(r,lateCheckinCandidates(r))');h.run(`els.lateCheckinOccurrence.value='0';els.lateCheckinDateTime.value='2026-02-31T08:32';els.lateCheckinDialog.returnValue='confirm';els.lateCheckinDialog.closeHandler()`);assert.equal(await p,null);
});
test('a long-interval plan offers a dose more than 24h late without opening unrelated old plans',()=>{
  const weekly=structuredClone(schedule);weekly.revisions[0].intervalMinutes=7*1440;weekly.revisions[0].planStartAt='2026-12-03T02:00:00.000Z';weekly.revisions[0].effectiveFrom=weekly.revisions[0].planStartAt;weekly.revisions[0].endAt='2026-12-20T02:00:00.000Z';const h=setup([],[weekly]);h.ctx.r=record();assert.deepEqual(plain(h.run('lateCheckinCandidates(r).map(o=>o.at.toISOString())')),['2026-12-03T02:00:00.000Z','2026-12-10T02:00:00.000Z']);
});
test('failed edit write rolls back both changed links and does not reconcile notifications',async()=>{
  const initial=[record('a','08:32',morning),record('b','08:32',afternoon)];const h=setup(initial);h.run('saveState=async()=>{throw new Error("quota")};');await h.run('saveEdit()');assert.deepEqual(h.result(),initial);assert.equal(h.requests.length,0);
});
test('failed deletion write restores deleted record and corrected link, no notification change',async()=>{
  const initial=[record('a','08:32',morning),record('b','08:32',afternoon)];const h=setup(initial);h.run('saveState=async()=>{throw new Error("quota")};');await h.run('deleteRecordSelected(state.records[0])');assert.deepEqual(h.result().sort((a,b)=>a.id.localeCompare(b.id)),initial);assert.equal(h.requests.length,0);
});

test('actual IndexedDB transaction and reopen preserve both associations and eventual choice',async()=>{
  const h=setup([record('a','08:32',morning),record('b','08:32',afternoon)]);
  const factory=new IDBFactory();h.ctx.indexedDB=factory;
  await h.run('saveState=originalSaveState;openDatabase().then(value=>{db=value;return saveState()})');
  let puts=0;const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){if(this.name==='records')puts++;return put.apply(this,args);};
  try{await h.run('saveEdit()');assert.equal(puts,2);assert.equal(h.requests.at(-1).items[0].at,afternoon);}finally{IDBObjectStore.prototype.put=put;}
  const stored=await h.run('dbGet(STATE_KEY)');assert.equal(stored.records.find(r=>r.id==='a').scheduledAt,start);assert.equal(stored.records.find(r=>r.id==='b').scheduledAt,morning);
  h.run('db.close()');const reopened=setup();reopened.ctx.indexedDB=factory;await reopened.run('saveState=originalSaveState;openDatabase().then(value=>{db=value;return loadState()})');
  assert.equal(reopened.result().find(r=>r.id==='a').time,'00:24');assert.equal((await reopened.pending())[0],afternoon);reopened.run('db.close()');
});
test('actual aborted IndexedDB transaction does not persist or reconcile either reassignment',async()=>{
  const initial=[record('a','08:32',morning),record('b','08:32',afternoon)];const h=setup(initial);h.ctx.indexedDB=new IDBFactory();
  await h.run('saveState=originalSaveState;openDatabase().then(value=>{db=value;return saveState()})');const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){if(this.name==='records'){this.transaction.abort();throw new Error('quota');}return put.apply(this,args);};
  try{await h.run('saveEdit()');}finally{IDBObjectStore.prototype.put=put;}
  assert.deepEqual(h.result(),initial);assert.equal(h.requests.length,0);assert.deepEqual(plain((await h.run('dbGet(STATE_KEY)')).records),initial);h.run('db.close()');
});

test('Build 2: 15 minutes early inclusive, 16 minutes prompts; no premature cancellation on decline',async()=>{
  const a=setup([record('a','00:24',start),record('b','08:32',morning)]);
  a.run(`els.entryDateTime.value='2026-12-07T14:45'`);await a.run('addRecord()');
  assert.equal(a.result().at(-1).scheduledAt,afternoon);assert.equal(a.prompts.length,0);
  const b=setup([record('a','00:24',start),record('b','08:32',morning)]);
  b.run(`els.entryDateTime.value='2026-12-07T14:44';confirmAction=async (...args)=>{prompts.push(args);return false;};`);
  await b.run('addRecord()');assert.equal(b.prompts[0][1],'assistant.earlyLinkWarning');
  assert.equal(b.result().at(-1).scheduleId,'');assert.equal(b.result().at(-1).scheduleLinkDeclined,true);
  assert.ok((await b.pending()).includes(afternoon));
});
function watchEvent(id,actual,localTime,scheduledAt,explicit=true){return {id,medicine:med,occurredAt:actual,registeredAt:now,localDate:'2026-12-07',localTime,associationExplicit:explicit,...(scheduledAt?{scheduleId:'s1',scheduledAt}:{})};}
test('Build 2: Watch actual vs registration times and selected dose survive conversion and preserve 15:00',async()=>{
  const h=setup();h.ctx.events=[watchEvent('w1','2026-12-07T03:24:00Z','00:24',start),watchEvent('w2',now,'08:32',morning)];
  h.run('state.records=events.map(watchMedicationEventToRecord)');
  assert.equal(h.result()[0].time,'00:24');assert.equal(h.result()[0].createdAt,now);assert.equal(h.result()[0].scheduledAt,start);
  assert.equal(h.result()[1].scheduledAt,morning);const pending=await h.pending();assert.equal(pending.length,7);assert.equal(pending[0],afternoon);
});
test('Build 2: explicit Watch eventual never reattaches, including exact dose time and reload repair',()=>{
  const h=setup();h.ctx.e=watchEvent('w','2026-12-07T10:00:00Z','07:00',null);
  h.run('state.records=[watchMedicationEventToRecord(e)];state=validateState(state)');
  assert.equal(h.result()[0].scheduleLinkDeclined,true);assert.equal(h.run('repairNearScheduleAssociations()'),0);assert.equal(h.result()[0].scheduledAt,'');
});
test('Build 2: a cancelled or revised offline dose cannot silently consume another dose',async()=>{
  const cancelled=structuredClone(schedule);cancelled.status='cancelled';const next=structuredClone(schedule);next.id='replacement';
  const h=setup([],[cancelled,next]);h.ctx.e=watchEvent('w',now,'08:32',morning);
  h.run('state.records=[watchMedicationEventToRecord(e)]');assert.equal(h.result()[0].scheduleId,'');assert.equal(h.result()[0].scheduleLinkDeclined,true);
  assert.ok((await h.pending()).includes(afternoon));
});
test('Build 2: legacy Watch event still follows matching and retains timestamp fallback',()=>{
  const h=setup([record('a','00:24',start)]);h.ctx.e={id:'legacy',medicine:med,occurredAt:now,localDate:'2026-12-07',localTime:'08:32'};
  const r=h.run('watchMedicationEventToRecord(e)');assert.equal(r.scheduledAt,morning);assert.equal(r.createdAt,now);assert.equal(r.scheduleLinkDeclined,undefined);
});
test('Build 2: Watch projection includes recent missed doses and first future beyond 72h, excludes consumed/cancelled',()=>{
  const long=structuredClone(schedule);long.id='long';long.revisions[0].medicine='Long interval';long.revisions[0].intervalMinutes=14880;long.revisions[0].planStartAt='2026-12-03T10:00:00Z';long.revisions[0].effectiveFrom=long.revisions[0].planStartAt;long.revisions[0].endAt='2026-12-30T10:00:00Z';
  const cancelled=structuredClone(schedule);cancelled.id='cancelled';cancelled.status='cancelled';
  const h=setup([record('a','00:24',start)],[schedule,long,cancelled]);h.run(`state.medicines.push('Long interval')`);
  const p=plain(h.run('medicationProjectionForWatch()'));
  assert.ok(!p.occurrences.some(o=>o.at===start||o.scheduleId==='cancelled'));
  assert.ok(p.occurrences.some(o=>o.scheduleId==='long'&&o.at==='2026-12-03T10:00:00.000Z'&&o.intervalMinutes===14880));
  assert.ok(p.occurrences.some(o=>o.scheduleId==='long'&&o.at==='2026-12-13T18:00:00.000Z'));
});

test('Build 2: old queued event is not retroactively classified under new anticipation threshold',()=>{
  const h=setup([record('a','00:24',start),record('b','08:32',morning)]);
  h.ctx.e={id:'legacy-early',medicine:med,occurredAt:'2026-12-07T17:50:00Z',localDate:'2026-12-07',localTime:'14:50'};
  assert.equal(h.run('watchMedicationEventToRecord(e).scheduledAt'),'');
  h.ctx.e={...h.ctx.e,associationExplicit:true,scheduleId:'s1',scheduledAt:afternoon,registeredAt:'2026-12-07T17:50:00Z'};
  assert.equal(h.run('watchMedicationEventToRecord(e).scheduledAt'),afternoon);
});
