import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {once} from 'node:events';
import {createGateway} from '../railwayGateway.mjs';
const root=path.resolve('dist');
const server=createGateway({base:new URL('http://127.0.0.1:1'),key:'k'.repeat(64),publicOrigin:new URL('https://evans.up.railway.app'),root});
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
try{
  const official='/images/business/evans-trading-logo.webp', expected=await fs.readFile(path.join(root,official));
  const actual=await fetch(url+official);
  assert.equal(actual.status,200);assert.equal(actual.headers.get('content-type'),'image/webp');assert.deepEqual(Buffer.from(await actual.arrayBuffer()),expected);
  for(const old of ['/chalin03-logo.png','/evans-mark.svg','/evans-brand.svg','/images/business/evans-icon.png','/images/business/evans-official-logo.webp']){
    const response=await fetch(url+old,{redirect:'manual'});assert.equal(response.status,302);assert.equal(response.headers.get('location'),official);
    await assert.rejects(fs.access(path.join(root,old)));
  }
  const manifest=await (await fetch(url+'/site.webmanifest')).json();assert.equal(manifest.name,'Evans Cobbina Trading Enterprise');
  for(const icon of [...manifest.icons.map(i=>i.src),'/favicon.ico','/apple-touch-icon.png','/images/business/evans-trading-icon.png']){
    const r=await fetch(url+icon);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^image\//);
  }
  const home=await (await fetch(url+'/')).text();assert.match(home,/evans-trading-icon\.png/);
  for(const asset of await fs.readdir(path.join(root,'assets'))){
    if(!/\.(js|css)$/.test(asset))continue;
    const r=await fetch(url+'/assets/'+asset,{method:'HEAD'});assert.equal(r.status,200);
  }
  console.log('PASS: official artwork bytes, old-logo redirects, manifest, app icons and all built assets.');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
