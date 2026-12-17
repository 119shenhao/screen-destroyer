import {loadSettings,updateSettings} from './settings-save.ts';
import {ui} from './locales/ui.ts';
import {home} from './locales/home.ts';
import {messages} from './locales/messages.ts';
import {roundTranslation,type InfestationKey} from './locales/infestation.ts';
export type Locale=keyof typeof ui;
export type Key=keyof typeof ui.en|keyof typeof home.en|keyof typeof messages.en|InfestationKey;
export const locales=Object.keys(ui) as Locale[];
// Widen values before indexing: spreading 30 literal unions creates 30³ object
// combinations and exhausts TypeScript's relation cache. Keep exact locale/key sets.
type Dictionary=Readonly<Partial<Record<Key,string>>>;
const uiStrings:Readonly<Record<Locale,Readonly<Record<keyof typeof ui.en,string>>>>=ui;
const homeStrings:Readonly<Record<Locale,Readonly<Record<keyof typeof home.en,string>>>>=home;
const messageStrings:Readonly<Record<Locale,Readonly<Record<keyof typeof messages.en,string>>>>=messages;
const dictionaries:readonly Readonly<Record<Locale,Dictionary>>[]=[uiStrings,homeStrings,messageStrings];
export const languageNames:Readonly<Record<Locale,{readonly name:string}>>=uiStrings;
export function resolveLocale(raw:string):Locale|undefined{
 const p=raw.toLowerCase().replace(/_/g,'-').split('-'),lang=p[0];
 if(lang==='zh')return p.includes('hant')||p.some(x=>['tw','hk','mo'].includes(x))?'zh-Hant':'zh-Hans';
 if(lang==='es')return 'es-MX';if(lang==='pt')return 'pt-BR';if(lang==='no'||lang==='nn')return 'nb';if(lang==='iw')return 'he';if(lang==='in')return 'id';
 return locales.find(x=>x.toLowerCase()===lang);
}
export function preferredLocale(languages:readonly string[]):Locale{
 for(const l of languages){const found=resolveLocale(l);if(found)return found;}return 'en';
}
export function isRTL(l:Locale){return l==='ar'||l==='he';}
export function translate(l:Locale,key:Key):string{
 for(const dictionary of dictionaries){const value=dictionary[l][key];if(value!==undefined)return value;}
 return roundTranslation(l,key)??key;
}
let choice:Locale|'system'='system',current:Locale='en';

export function getLocale(){return current;}
export function t(key:Key):string{
 // The three dictionaries are immutable; avoid rebuilding combined tables in game hot paths.
 return translate(current,key);
}
export function setChoice(value:string,system:readonly string[]):Locale{
 choice=locales.includes(value as Locale)?value as Locale:'system';
 current=choice==='system'?preferredLocale(system):choice;return current;
}
export function formatNumber(n:number){return new Intl.NumberFormat(current,{useGrouping:false}).format(n);}
export function desktopFormats(locale:Locale,regionHint=''){
 const date=new Date(Date.UTC(2026,11,8,10,8));
 const clockLocale=locale==='en'&&/^en-/i.test(regionHint)?regionHint:locale;
 const fmt=(options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(clockLocale,{...options,timeZone:'UTC',calendar:'gregory'}).format(date);
 const num=new Intl.NumberFormat(locale,{useGrouping:false});
 const fahrenheit=locale==='en'&&/^en-US(?:-|$)/i.test(regionHint);
 const temp=(n:number)=>num.format(fahrenheit?Math.round(n*1.8+32):n)+'°'+(fahrenheit?'F':'C');
 return {month:fmt({month:'long'}),weekday:fmt({weekday:'long'}),day:num.format(8),time:fmt({hour:'numeric',minute:'2-digit'}),charge:new Intl.NumberFormat(locale,{style:'percent'}).format(.82),temp};
}
export function initLocale(){
 let chosen=false;
 const systemLanguages=()=>navigator.languages?.length?navigator.languages:[navigator.language||'en'];
 setChoice('system',systemLanguages());
 const select=document.querySelector<HTMLSelectElement>('#language-select')!;
 for(const l of locales){const option=document.createElement('option');option.value=l;option.textContent=languageNames[l].name;option.lang=l;option.dir=isRTL(l)?'rtl':'ltr';select.append(option);}
 const apply=()=>{
  const lang=getLocale();document.documentElement.lang=lang;document.documentElement.dir=isRTL(lang)?'rtl':'ltr';document.title=t('title');
  document.querySelector<HTMLElement>('#game')!.dataset.locale=lang;
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(e=>{e.textContent=t(e.dataset.i18n as Key);e.dir='auto';});
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.i18nAria as Key)));
  document.querySelector<HTMLElement>('#simulation-title')!.textContent=lang==='en'?t('title').toUpperCase():t('title');
  document.querySelector<HTMLElement>('#simulation-label')!.textContent=' · '+(lang==='en'?t('simulation').toUpperCase():t('simulation'));
  for(const [id,key] of [['sound','sound'],['vibration','vibration']] as const){const b=document.querySelector<HTMLButtonElement>('#'+id)!;b.textContent=t(key)+' · '+t(b.getAttribute('aria-pressed')==='true'?'on':'off');}
  select.value=choice;
 };
 apply();
 const change=(value:string)=>{setChoice(value,systemLanguages());chosen=true;updateSettings({language:choice});apply();document.dispatchEvent(new Event('game-language-change'));};
 void loadSettings().then(s=>{
  if(!chosen&&s){setChoice(s.language,systemLanguages());apply();document.dispatchEvent(new Event('game-language-change'));}
 });
 select.addEventListener('change',()=>change(select.value));
 window.addEventListener('languagechange',()=>{if(choice==='system')change('system');});
}
