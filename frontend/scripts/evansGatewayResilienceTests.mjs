import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createGateway } from '../railwayGateway.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'evans-gateway-'));
await fs.mkdir(path.join(root,'assets'));
await fs.writeFile(path.join(root,'index.html'),'<!doctype html><html>Evans</html>');
await fs.writeFile(path.join(root,'assets','index-Abcd1234.js'),'export default 1;');
const key='k'.repeat(64);
let received=0;
const backend=http.createServer((req,res)=>{
  req.on('error',()=>{});
  req.on('data',()=>{});
  req.on('end',()=>{
    assert.equal(req.headers['x-chalin-origin-key'],key);
    received++;
    if(req.url==='/api/abort'||req.url==='/api/auth/passwordless/mode')return setTimeout(()=>{if(!res.destroyed)res.end('late response');},70);
    if(req.url==='/api/timeout')return;
    if(req.url==='/api/reset')return req.socket.destroy();
    if(req.url==='/api/stream'){res.writeHead(200);res.write('partial');return setTimeout(()=>{if(!res.destroyed)res.end('rest');},80);}
    if(req.url==='/api/redirect'){res.writeHead(302,{location:'//external.example/path'});return res.end();}
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({status:'success',method:req.method}));
  });
});
backend.listen(0,'127.0.0.1');await once(backend,'listening');
const base=new URL('http://127.0.0.1:'+backend.address().port);
const gateway=createGateway({base,key,publicOrigin:new URL('https://evans.up.railway.app'),root,upstreamTimeout:200});
gateway.listen(0,'127.0.0.1');await once(gateway,'listening');
const origin='http://127.0.0.1:'+gateway.address().port;
const get=(p,opts)=>fetch(origin+p,opts);
function abandon(p,afterHeaders=false){return new Promise(resolve=>{
  const req=http.get(origin+p,r=>{if(afterHeaders)req.destroy();else r.resume();});
  req.on('error',()=>resolve());req.on('close',resolve);
  if(!afterHeaders)setTimeout(()=>req.destroy(),10);
});}
try{
  assert.equal((await get('/health')).status,200);
  const changed=await get('/api/auth/change-password',{method:'POST',headers:{'content-type':'application/json','x-chalin-origin-key':'spoofed'},body:'{}'});
  assert.deepEqual(await changed.json(),{status:'success',method:'POST'});
  assert.equal((await get('/login')).status,200);
  // Reproduce the exact navigation cancellation and streaming disconnect repeatedly.
  for(let i=0;i<10;i++)await Promise.all([abandon('/api/auth/passwordless/mode'),abandon('/api/abort'),abandon('/api/stream',true),abandon('/login')]);
  await new Promise(r=>setTimeout(r,100));
  assert.equal((await get('/health')).status,200);
  assert.equal((await get('/api/health')).status,200);
  const timeout=await get('/api/timeout');assert.equal(timeout.status,504);assert.equal((await timeout.json()).status,'backend-timeout');
  const reset=await get('/api/reset');assert.equal(reset.status,503);assert.equal((await reset.json()).status,'backend-unavailable');
  assert.equal((await get('/api/redirect',{redirect:'manual'})).status,502);
  for(const route of ['/login','/change-password','/account-security','/workspace','/verify/test.token'])assert.match((await get(route)).headers.get('content-type'),/text\/html/);
  assert.match((await get('/assets/index-Abcd1234.js')).headers.get('content-type'),/text\/javascript/);
  const missing=await get('/assets/nonexistent.js');assert.equal(missing.status,404);assert.match(missing.headers.get('content-type'),/text\/plain/);
  assert.match((await get('/assets/StaffAccountSecurityPage-D79dnl67.js')).headers.get('content-type'),/text\/javascript/);
  assert.ok(received>=30);
  console.log('PASS: gateway handles 40 cancelled/streamed connections, password POST, correct MIME, timeout, reset, redirect and route fallback without crashing.');
}finally{
  gateway.closeAllConnections();backend.closeAllConnections();
  await Promise.all([new Promise(r=>gateway.close(r)),new Promise(r=>backend.close(r))]);
  await fs.rm(root,{recursive:true,force:true});
}
