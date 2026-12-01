import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url),'utf8');
const css = fs.readFileSync(new URL('../public/styles.css', import.meta.url),'utf8');
const source = app.slice(app.indexOf('const duoViewportQuery'),app.indexOf('function renderAll()'));

function setup(platform,initialMatches=false) {
  const calls=[];
  const media={matches:initialMatches,addEventListener(type,handler){assert.equal(type,'change');this.handler=handler;calls.push('media-listener');}};
  const context=vm.createContext({window:{MMNative:{isIOS:platform==='ios'}},document:{documentElement:{lang:'pt-BR'},body:{classList:{toggle(name,value){calls.push([name,value]);}}}},matchMedia(query){calls.push(query);return media;},$:id=>({addEventListener(type){calls.push([id,type]);}})});
  vm.runInContext(source+'\nduoRefresh=()=>calls.push("refresh");duoRestore=()=>calls.push("restore");',Object.assign(context,{calls}));
  return {calls,media,run:code=>vm.runInContext(code,context),context};
}

test('Duo: WebApp e outras plataformas não instalam listeners adaptativos',()=>{
  for(const platform of ['web','android']) { const x=setup(platform,true);x.run('initDuoLayout()');assert.deepEqual(x.calls,[]);assert.equal(x.run('duoActive()'),false); }
});
test('Duo: expansão e recolhimento ativam e restauram layout sem listeners duplicados',()=>{
  const x=setup('ios');x.run('initDuoLayout();initDuoLayout()');
  assert.equal(x.calls.filter(v=>v==='media-listener').length,1);
  assert.match(x.calls[0],/min-width: 820px/);assert.match(x.calls[0],/min-height: 820px/);
  assert.equal(x.run('duoActive()'),false);
  x.media.matches=true;x.media.handler();assert.equal(x.run('duoActive()'),true);assert.deepEqual(x.calls.slice(-2),[['assistente-duo',true],'refresh']);
  x.media.matches=false;x.media.handler();assert.equal(x.run('duoActive()'),false);assert.deepEqual(x.calls.slice(-2),[['assistente-duo',false],'restore']);
});
test('Duo: novas mensagens selecionam os três idiomas sem modificar catálogo compartilhado',()=>{
  const x=setup('ios');for(const [locale,label] of [['pt-BR','PT'],['en-US','EN'],['es-ES','ES']]){x.context.document.documentElement.lang=locale;assert.equal(x.run('duoText("PT","EN","ES")'),label);}
});
test('Duo: painel de agenda usa associações existentes e não grava registros nem muda horários de tomada',()=>{
  const home=source.slice(source.indexOf('function duoRenderHome'),source.indexOf('function duoRenderRecord'));
  assert.match(home,/usedScheduledOccurrenceKeys\(\)/);assert.match(home,/allScheduleOccurrences\(start,end\)/);
  assert.match(home,/selected && !consumed\(selected\)/);assert.match(home,/fillMedicineSelect\(els\.entryMedicine,selected\.medicine\)/);
  assert.doesNotMatch(source,/\b(?:saveState|addRecord|saveScheduleFromForm|dbPut|reconcileMedicationNotifications)\s*\(/);
  assert.doesNotMatch(home,/els\.entryDateTime\.value\s*=|state\.records\.(?:push|splice)\(/);
});
test('Duo: restauração usa os próprios nós, e não cópias dos controles',()=>{
  const arrange=source.slice(source.indexOf('function duoArrange'),source.indexOf('function duoRefresh'));
  assert.match(arrange,/node\.before\(anchor\)/);assert.match(arrange,/pane\.append\(node\)/);assert.match(arrange,/anchor\.replaceWith\(node\)/);assert.doesNotMatch(arrange,/cloneNode|innerHTML/);
});
test('Duo: estilos adicionais têm escopo nativo e mantêm margem de 32 pontos no vinco',()=>{
  const block=css.slice(css.indexOf('/* Assistente: native iPhone Duo only.'));
  assert.match(block,/gap:32px/);assert.match(block,/grid-template-rows:minmax\(0,calc\(50dvh - var\(--duo-top\) - 16px\)\)/);
  for(const line of block.split('\n').filter(line=>line.includes('{')&&!line.trim().startsWith('@media')))assert.match(line,/assistente-duo|^\.duo-card\{/);
});
