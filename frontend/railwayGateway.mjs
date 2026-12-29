import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
const port = Number(process.env.PORT || 8080);
const base = new URL(process.env.BACKEND_INTERNAL_URL || 'http://invalid.railway.internal:5000');
const key = process.env.GATEWAY_ORIGIN_SECRET || '';
if (base.protocol !== 'http:' || !base.hostname.endsWith('.railway.internal') || base.username || base.password || base.pathname !== '/' || base.search || base.hash || key.length < 64) throw new Error('Evans gateway requires its private backend and a strong origin key.');
const release = true; // Public trade landing and staff access; backend retains independent scheduler controls.
const publicOrigin = new URL(process.env.EVANS_PUBLIC_ORIGIN || 'https://invalid.up.railway.app');
if (publicOrigin.protocol !== 'https:' || publicOrigin.hostname.includes('chalin03.com')) throw new Error('Evans gateway requires an independent HTTPS origin.');
const root = path.resolve('dist');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.woff2':'font/woff2'};
const HOP = new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','host','x-chalin-origin-key','x-forwarded-host','x-forwarded-proto','x-forwarded-for','forwarded']);
function json(res,code,body) { res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body)); }
function proxy(req,res,url) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k])=>!HOP.has(k)));
  if(!headers.origin && req.headers['sec-fetch-site']==='same-origin' && ['GET','HEAD'].includes(req.method)) headers.origin=publicOrigin.origin;
  headers.host=base.host; headers['x-chalin-origin-key']=key; headers['x-forwarded-proto']='https';
  // Never forward caller-supplied proxy/edge headers or override the validated origin.
  const upstream=http.request(base,{port:base.port,path:url.pathname+url.search,method:req.method,headers,timeout:90000},r=>{
    if(!release || ["/api/health","/api/readiness"].includes(url.pathname)) { r.resume(); return json(res,r.statusCode===200?200:503,{status:r.statusCode===200?'ready':'not-ready'}); }
    const safe=Object.fromEntries(Object.entries(r.headers).filter(([k])=>!HOP.has(k)));
    if(safe.location && /^https?:/i.test(safe.location) && new URL(safe.location).origin!==publicOrigin.origin) {r.resume();return json(res,502,{status:'blocked-external-redirect'});}
    res.writeHead(r.statusCode||502,safe);pipeline(r,res,()=>{});
  });
  upstream.on('error',()=>{if(!res.headersSent)json(res,503,{status:'backend-unavailable'});else res.destroy();});
  upstream.on('timeout',()=>upstream.destroy());req.on('aborted',()=>upstream.destroy());pipeline(req,upstream,()=>{});
}
const holding='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Evans Cobbina Trading Enterprise</title><body style="font:16px system-ui;max-width:38rem;margin:12vh auto;padding:24px;color:#162333"><h1>Evans Cobbina Trading Enterprise</h1><p>System setup in progress. The business portal is not yet open to users.</p></body></html>';
http.createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex,nofollow,noarchive');res.setHeader('Cache-Control','no-store');
  if (!req.url?.startsWith('/') || req.url.startsWith('//')) return json(res,400,{status:'invalid-path'});
  let url;try{url=new URL(req.url,publicOrigin);}catch{return json(res,400,{status:'invalid-path'});}
  if(url.origin!==publicOrigin.origin)return json(res,400,{status:'invalid-origin'});
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{status:'success',service:'evans-frontend'});
  if(!release) {
    if(req.method==='GET'&&url.pathname==='/api/health')return proxy(req,res,url);
    if(req.method==='GET'&&url.pathname==='/api/readiness')return proxy(req,res,url);
    if(url.pathname.startsWith('/api'))return json(res,503,{status:'setup-in-progress'});
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(holding);
  }
  if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return proxy(req,res,url);
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{status:'method-not-allowed'});
  let selected;try{selected=path.resolve(root,'.'+decodeURIComponent(url.pathname));}catch{return json(res,400,{status:'invalid-path'});}
  if(selected!==root&&!selected.startsWith(root+path.sep))return json(res,400,{status:'invalid-path'});
  const staticAsset=/^\/(?:assets\/|images\/(?:business|catalogue)\/|evans-(?:brand|mark)\.svg$)/.test(url.pathname);
  if(staticAsset) {
    if(!fs.existsSync(selected)||!fs.statSync(selected).isFile()) {
      // Recover the specific retired account-security chunk requested by pre-upgrade clients.
      // Reload the existing route, preserving the session and letting current authorization decide the destination.
      if(url.pathname==='/assets/StaffAccountSecurityPage-D79dnl67.js') {
        res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});
        return res.end(req.method==='HEAD'?undefined:`const target=new URL(window.location.href);const now=Date.now();if(now-Number(target.searchParams.get('_evans_refresh')||0)<60000)throw new Error('Updated portal: please reload the page.');target.searchParams.set('_evans_refresh',String(now));window.location.replace(target.href);export default function RetiredAccountSecurity(){return null;}`);
      }
      res.writeHead(404,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'});
      return res.end(req.method==='HEAD'?undefined:'Asset not found');
    }
    // Hashed Vite assets are immutable; HTML remains uncacheable to avoid stale chunk references.
    if(/^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(url.pathname))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  } else if(path.extname(url.pathname)&&!url.pathname.startsWith('/verify/')) {
    res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});
    return res.end(req.method==='HEAD'?undefined:'Asset not found');
  } else {
    selected=path.join(root,'index.html');
  }
  res.setHeader('content-type',mime[path.extname(selected)]||'application/octet-stream');if(req.method==='HEAD')return res.end();fs.createReadStream(selected).pipe(res);
}).listen(port,'::',()=>console.log('Evans Railway gateway listening on '+port+(release?' (released)':' (foundation mode)')));
