import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import postcss from 'postcss';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=postcss.parse(readFileSync(new URL('../src/workspace/evansTheme.css',import.meta.url),'utf8'));
const bootstrap=html.match(/<script>([\s\S]*?)<\/script>/)[1];
for(const [saved,theme] of [[null,'light'],['system','light'],['light','light'],['dark','dark'],['bad','light'],[new Error('Storage disabled'),'light']]){
 const documentElement={dataset:{},style:{}};
 const meta={'theme-color':{},'color-scheme':{}};
 runInNewContext(bootstrap,{localStorage:{getItem(){if(saved instanceof Error)throw saved;return saved}},document:{documentElement,querySelector(selector){return meta[selector.match(/name="(.+?)"/)[1]]}}});
 const scheme=theme==='dark'?'dark':'only light';
 assert.equal(documentElement.dataset.evansTheme,theme);
 assert.equal(documentElement.style.colorScheme,scheme);
 assert.equal(meta['color-scheme'].content,scheme);
 assert.equal(meta['theme-color'].content,theme==='dark'?'#0b1422':'#ffffff');
}
const root=css.nodes.find(n=>n.type==='rule'&&n.selector===':root');
const dark=css.nodes.find(n=>n.type==='rule'&&n.selector===':root[data-evans-theme=dark]');
assert.equal(root.nodes.find(d=>d.prop==='--ev-ui-bg').value,'#ffffff');
assert.equal(dark.nodes.find(d=>d.prop==='--ev-ui-bg').value,'#0b1422');
const lightSurfaces=css.nodes.find(n=>n.type==='rule'&&n.selector.startsWith(':root[data-evans-theme=light] :is('));
for(const selector of ['.ev-home','.ev-login-content','.ev-login-form','.evx-work','.evx-content','.ev-verify-main','.ev-password-page'])assert.ok(lightSurfaces.selector.includes(selector),selector);
assert.equal(lightSurfaces.nodes.find(d=>d.prop==='background').value,'#fff');
assert.ok(html.includes('<meta name="color-scheme" content="only light"'));
console.log('PASS: light default, saved dark, invalid or blocked storage, browser-color metadata, white day canvas and existing dark palette.');
