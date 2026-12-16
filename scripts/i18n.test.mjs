import test from 'node:test';
import assert from 'node:assert/strict';
import {locales,translate,resolveLocale,preferredLocale,desktopFormats,isRTL,languageNames,setChoice,t} from '../src/i18n.ts';
import {ui} from '../src/locales/ui.ts';
import {home} from '../src/locales/home.ts';
import {messages} from '../src/locales/messages.ts';
test('all 30 locale dictionaries match every English key',()=>{
 assert.equal(locales.length,30);
 for(const table of [ui,home,messages]){
  assert.deepEqual(Object.keys(table).sort(),[...locales].sort());
  for(const locale of locales){assert.deepEqual(Object.keys(table[locale]).sort(),Object.keys(table.en).sort());for(const value of Object.values(table[locale]))assert.ok(value.trim());}
 }
 for(const locale of locales){assert.ok(languageNames[locale].name);assert.ok(translate(locale,'title'));assert.ok(desktopFormats(locale).month);assert.ok(desktopFormats(locale).temp(24));}
});
test('locale negotiation supports regional and legacy identifiers',()=>{
 for(const [raw,want] of [['zh-TW','zh-Hant'],['zh-Hant-HK','zh-Hant'],['zh-CN','zh-Hans'],['zh-SG','zh-Hans'],['es-ES','es-MX'],['pt-PT','pt-BR'],['en-GB','en'],['no-NO','nb'],['iw-IL','he'],['in-ID','id']])assert.equal(resolveLocale(raw),want);
 assert.equal(preferredLocale(['xx-XX','ja-JP']),'ja');assert.equal(preferredLocale(['xx']),'en');assert.equal(isRTL('ar'),true);assert.equal(isRTL('he'),true);assert.equal(isRTL('en'),false);
});

test('runtime lookup returns every translated value for every locale without changing the dictionary',()=>{
 for(const locale of locales){
  assert.equal(setChoice(locale,['en-US']),locale);
  for(const dictionary of [ui,home,messages])for(const [key,value] of Object.entries(dictionary[locale])){
   assert.equal(translate(locale,key),value,locale+' '+key);
   assert.equal(t(key),value,locale+' '+key);
  }
 }
 assert.equal(setChoice('system',['ja-JP']),'ja');
 assert.equal(t('title'),ui.ja.title);
 setChoice('system',['en-US']);
});

test('wallpaper labels are localized across all supported languages',()=>{
 assert.equal(translate('en','photo'),'Wallpaper');
 assert.equal(translate('zh-Hans','photo'),'壁纸');
 assert.equal(translate('zh-Hans','wallpaperIcons'),'显示桌面图标');
 for(const locale of locales)for(const key of ['photo','defaultScreen','wallpaperChoose','wallpaperIcons'])assert.ok(translate(locale,key).trim());
});
