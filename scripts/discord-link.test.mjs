import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Discord opens the approved invite from the utility menu',()=>{
 const html=read('index.html');
 const row=html.split('<div class="utility-row">')[1].split('<div id="settings-panel"')[0];
 const link=row.match(/<a\b[^>]*\bid="discord"[^>]*>[\s\S]*?<\/a>/)?.[0];
 assert(link);
 assert(link.includes('href="https://discord.gg/afeFgQ7KMr"'));
 assert(link.includes('target="_blank"') && link.includes('rel="noopener noreferrer"'));
 assert(link.includes('src="/src/assets/icons/discord.webp"') && link.includes('data-i18n="discord"'));
 const main=read('src/main.ts');
 assert(main.includes("'jsbridge_ios' in window") && main.includes("'jsbridge_android' in window"));
 assert(main.includes("discordLink.target='_self'"));
 assert.equal((read('src/locales/ui.ts').match(/^    "discord": "Discord",/gm)||[]).length,30);
});
