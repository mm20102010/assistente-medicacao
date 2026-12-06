/* MM Registro: preferência de aparência puramente visual e independente por app. */
(()=>{
'use strict';
const app=document.currentScript?.dataset.mmApp||'starter';
const key=`mm.appearance.${app}`,root=document.documentElement;
const values=['light','dark','auto'];
const labels={
 'pt-BR':{title:'Aparência',light:'Claro',dark:'Escuro',auto:'Automático',desc:'Escolha entre claro, escuro ou automático.',close:'Cancelar'},
 'en-US':{title:'Appearance',light:'Light',dark:'Dark',auto:'Automatic',desc:'Choose light, dark, or automatic.',close:'Cancel'},
 'es-ES':{title:'Aspecto',light:'Claro',dark:'Oscuro',auto:'Automático',desc:'Elige claro, oscuro o automático.',close:'Cancelar'},
 "ja-JP":{"title": "外観", "light": "ライト", "dark": "ダーク", "auto": "自動", "desc": "ライト、ダーク、自動から選択。", "close": "キャンセル"},
 "zh-CN":{"title": "外观", "light": "浅色", "dark": "深色", "auto": "自动", "desc": "选择浅色、深色或自动。", "close": "取消"},
 "zh-TW":{"title": "外觀", "light": "淺色", "dark": "深色", "auto": "自動", "desc": "選擇淺色、深色或自動。", "close": "取消"},
 "ko-KR":{"title": "화면 모드", "light": "라이트", "dark": "다크", "auto": "자동", "desc": "라이트, 다크 또는 자동을 선택하세요.", "close": "취소"},
 "de-DE":{"title": "Darstellung", "light": "Hell", "dark": "Dunkel", "auto": "Automatisch", "desc": "Wähle Hell, Dunkel oder Automatisch.", "close": "Abbrechen"},
 "fr-FR":{"title": "Apparence", "light": "Clair", "dark": "Sombre", "auto": "Automatique", "desc": "Choisissez clair, sombre ou automatique.", "close": "Annuler"},
 "it-IT":{"title": "Aspetto", "light": "Chiaro", "dark": "Scuro", "auto": "Automatico", "desc": "Scegli chiaro, scuro o automatico.", "close": "Annulla"}
};
const media=window.matchMedia?.('(prefers-color-scheme: dark)');
let choice='dark'; // mantém o padrão anterior até o usuário alterar.
try{const stored=localStorage.getItem(key);if(values.includes(stored))choice=stored;}catch{}
const actual=()=>choice==='auto'?(media?.matches?'dark':'light'):choice;
const lang=()=>{const name=window.MMI18n?.locale||root.lang||navigator.language||'pt-BR';return window.MMI18n?.normalizeLocale(name)||(name.startsWith('es')?'es-ES':name.startsWith('en')?'en-US':'pt-BR');};
function paint(){
 const theme=actual();root.dataset.theme=theme;root.style.colorScheme=theme;
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta){const color=theme==='light'?'#fff6e8':'#07111c';if(meta.content!==color){meta.content=color;if(meta.isConnected)meta.replaceWith(meta.cloneNode(false));}}
}
function refresh(){
 paint();const words=labels[lang()];
 document.querySelectorAll('[data-mm-appearance-title]').forEach(e=>{e.textContent=words.title;});
 document.querySelectorAll('[data-mm-appearance-current]').forEach(e=>{e.textContent=words[choice];});
 for(const [attr,key] of [['data-mm-appearance-description','desc'],['data-mm-appearance-close','close']]){document.querySelectorAll(`[${attr}]`).forEach(e=>{e.textContent=words[key];});}
 document.querySelectorAll('[data-mm-appearance-option]').forEach(e=>{
  const value=e.dataset.mmAppearanceOption,selected=value===choice;
  const name=e.querySelector('[data-mm-appearance-option-label]');if(name)name.textContent=words[value];
  e.classList.toggle('is-active',selected);e.setAttribute('aria-pressed',String(selected));
  const mark=e.querySelector('[data-mm-appearance-check]');if(mark)mark.textContent=selected?'✓':'';
 });
}
paint(); // antes do CSS e da primeira pintura, tal como em Viagem.
function init(){
 const trigger=document.getElementById('appearanceBtn'),dialog=document.getElementById('appearanceDialog');
 if(!trigger||!dialog)return;
 trigger.addEventListener('click',()=>{
  refresh();
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  // showModal() foca automaticamente o primeiro botão ('Claro'), criando uma falsa segunda seleção.
  // O título recebe o foco inicial; Tab continua navegando pelas opções normalmente.
  const title=dialog.querySelector('#appearanceDialogTitle');
  if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
 });
 dialog.querySelectorAll('[data-mm-appearance-option]').forEach(button=>button.addEventListener('click',()=>{
  choice=button.dataset.mmAppearanceOption;
  try{localStorage.setItem(key,choice);}catch{}
  refresh();if(dialog.close)dialog.close();else dialog.removeAttribute('open');
 }));
 document.addEventListener('mm:localechange',refresh);
 refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
function restore(){try{const v=localStorage.getItem(key);if(values.includes(v))choice=v;}catch{}refresh();}
window.addEventListener('pageshow',restore);
window.addEventListener('storage',event=>{if(event.key===key)restore();});
media?.addEventListener?.('change',()=>{if(choice==='auto')refresh();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)restore();});
})();
