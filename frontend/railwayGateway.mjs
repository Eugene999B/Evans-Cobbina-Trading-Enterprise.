import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
export function createGateway({base,key,publicOrigin,root,release=true,upstreamTimeout=90000,enforcePublicHosts=false}) {
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.woff2':'font/woff2'};
const CATALOGUE_HOST="spareparts.evanscobbinatradingenterprise.com";
const PUBLIC_EVANS_HOSTS = new Set([CATALOGUE_HOST,publicOrigin.hostname,"evans-frontend-production.up.railway.app","evanscobbinatradingenterprise.com","www.evanscobbinatradingenterprise.com","api.evanscobbinatradingenterprise.com"]);
const requestOrigin=req=>{const host=String(req.headers.host||"").toLowerCase().replace(/:443$/,'');return PUBLIC_EVANS_HOSTS.has(host)?"https://"+host:publicOrigin.origin;};
const HOP = new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','host','x-chalin-origin-key','x-forwarded-host','x-forwarded-proto','x-forwarded-for','forwarded']);
function json(res,code,body) {
  if(res.destroyed || res.writableEnded || res.headersSent)return;
  res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));
}
function proxy(req,res,url) {
  const headers=Object.fromEntries(Object.entries(req.headers).filter(([k])=>!HOP.has(k)));
  // The internal origin key is never taken from the incoming request.
  const catalogueHost=String(req.headers.host||"").toLowerCase().replace(/:443$/,"")===CATALOGUE_HOST;
  if(catalogueHost){delete headers.cookie;delete headers.authorization;delete headers.origin;delete headers["x-branch-id"];delete headers["x-workspace-code"];}
  if(!catalogueHost && !headers.origin && req.headers['sec-fetch-site']==='same-origin' && ['GET','HEAD'].includes(req.method))headers.origin=requestOrigin(req);
  headers.host=base.host;headers['x-chalin-origin-key']=key;headers['x-forwarded-proto']='https';
  let incoming;
  const closed=()=>res.destroyed||res.writableEnded||req.aborted;
  const upstream=http.request(base,{port:base.port,path:url.pathname+url.search,method:req.method,headers,timeout:url.pathname.startsWith("/api/auth/")?Math.min(upstreamTimeout,25000):upstreamTimeout},r=>{
    incoming=r;
    // Mobile browsers cancel navigation requests frequently. A late response must
    // not be piped into an already-closed client, which can terminate Node.
    if(closed()){r.destroy();return;}
    if(!release || ["/api/health","/api/readiness"].includes(url.pathname)){
      r.on('error',()=>{});r.resume();return json(res,r.statusCode===200?200:503,{status:r.statusCode===200?'ready':'not-ready'});
    }
    const safe=Object.fromEntries(Object.entries(r.headers).filter(([k])=>!HOP.has(k)));
    if(safe.location){
      try{if(new URL(safe.location,requestOrigin(req)).origin!==requestOrigin(req)){r.resume();return json(res,502,{status:'blocked-external-redirect'});}}
      catch{r.resume();return json(res,502,{status:'invalid-upstream-redirect'});}
    }
    try {
      if(closed()){r.destroy();return;}
      res.writeHead(r.statusCode||502,safe);
      pipeline(r,res,error=>{if(error&&!res.destroyed)res.destroy();});
    } catch(error) {
      r.destroy();
      if(!closed()){if(!res.headersSent)json(res,502,{status:'upstream-response-error'});else res.destroy();}
    }
  });
  const cancel=()=>{if(incoming&&!incoming.destroyed)incoming.destroy();if(!upstream.destroyed)upstream.destroy();};
  res.once('close',()=>{if(!res.writableFinished)cancel();});
  res.once('error',cancel);
  req.once('aborted',cancel);
  req.once('error',cancel);
  upstream.on('error',()=>{if(closed())return;if(!res.headersSent)json(res,503,{status:'backend-unavailable'});else res.destroy();});
  upstream.on('timeout',()=>{if(!closed()&&!res.headersSent)json(res,504,{status:'backend-timeout'});cancel();});
  // Do not pipeline a client request into the upstream: pipeline destroys the
  // client socket on upstream failure and prevents a controlled error response.
  if(closed()){cancel();return;}
  req.pipe(upstream);
}
const holding='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Evans Cobbina Trading Enterprise</title><body style="font:16px system-ui;max-width:38rem;margin:12vh auto;padding:24px;color:#162333"><h1>Evans Cobbina Trading Enterprise</h1><p>System setup in progress. The business portal is not yet open to users.</p></body></html>';
return http.createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex,nofollow,noarchive');res.setHeader('Cache-Control','no-store');
  if (!req.url?.startsWith('/') || req.url.startsWith('//')) return json(res,400,{status:'invalid-path'});
  let url;try{url=new URL(req.url,publicOrigin);}catch{return json(res,400,{status:'invalid-path'});}
  if(url.origin!==publicOrigin.origin)return json(res,400,{status:'invalid-origin'});
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{status:'success',service:'evans-frontend'});
  if(enforcePublicHosts&&!PUBLIC_EVANS_HOSTS.has(String(req.headers.host||'').toLowerCase().replace(/:443$/,'')))return json(res,421,{message:'This hostname is not an approved Evans address.'});
  if(!release) {
    if(req.method==='GET'&&url.pathname==='/api/health')return proxy(req,res,url);
    if(req.method==='GET'&&url.pathname==='/api/readiness')return proxy(req,res,url);
    if(url.pathname.startsWith('/api'))return json(res,503,{status:'setup-in-progress'});
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(holding);
  }
  if(String(req.headers.host||"").toLowerCase().replace(/:443$/,"")===CATALOGUE_HOST){
    if(!["GET","HEAD"].includes(req.method))return json(res,405,{status:"method-not-allowed"});
    if(url.pathname==="/"){res.writeHead(302,{location:"/shop"+url.search});return res.end();}
    if(!(/^\/api\/catalogue(?:\/photo\/\d+)?$/.test(url.pathname)||url.pathname==="/shop"||/^\/(?:assets\/|images\/(?:business|catalogue)\/|favicon|app-icon|apple-touch-icon|site\.webmanifest|sw\.js)/.test(url.pathname)))
      return json(res,404,{message:"This address is dedicated to the public Evans product catalogue."});
  }
  if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return proxy(req,res,url);
  if(String(req.headers.host||'').toLowerCase().replace(/:443$/,'')==='api.evanscobbinatradingenterprise.com')return json(res,404,{message:'Use the /api/ endpoint for the Evans API.'});
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{status:'method-not-allowed'});
  // Serve only the current official artwork. Old URLs are compatibility redirects
  // for already-open tabs, not stored copies of obsolete branding.
  if(['/chalin03-logo.png','/chalin03-logo-original.jpg','/logo.png','/evans-brand.svg','/evans-mark.svg','/images/business/evans-icon.png','/images/business/evans-official-logo.webp'].includes(url.pathname)){
    res.writeHead(302,{'location':'/images/business/evans-trading-logo.webp','cache-control':'no-store'});return res.end();
  }
  if(['/chalin03-pwa-192.png','/chalin03-pwa-512.png'].includes(url.pathname)){
    res.writeHead(302,{'location':url.pathname.includes('192')?'/favicon-192x192.png':'/favicon-512x512.png','cache-control':'no-store'});return res.end();
  }
  let selected;try{selected=path.resolve(root,'.'+decodeURIComponent(url.pathname));}catch{return json(res,400,{status:'invalid-path'});}
  if(selected!==root&&!selected.startsWith(root+path.sep))return json(res,400,{status:'invalid-path'});
  const staticAsset=/^\/(?:assets\/|images\/(?:business|catalogue)\/|(?:favicon(?:-\d+x\d+)?\.(?:png|ico)|app-icon-\d+\.png|apple-touch-icon\.png|site\.webmanifest|sw\.js)$)/.test(url.pathname);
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
  res.setHeader('content-type',mime[path.extname(selected)]||'application/octet-stream');
  if(req.method==='HEAD')return res.end();
  try {
    if(res.destroyed||res.writableEnded)return;
    const file=fs.createReadStream(selected);
    pipeline(file,res,error=>{if(error&&!res.destroyed)res.destroy();});
  } catch(error){if(!res.destroyed)res.destroy();}
});
}

if (process.argv[1] && fileURLToPath(import.meta.url)===path.resolve(process.argv[1])) {
  const port=Number(process.env.PORT||8080);
const base = new URL(process.env.BACKEND_INTERNAL_URL || 'http://invalid.railway.internal:5000');
const key = process.env.GATEWAY_ORIGIN_SECRET || '';
if (base.protocol !== 'http:' || !base.hostname.endsWith('.railway.internal') || base.username || base.password || base.pathname !== '/' || base.search || base.hash || key.length < 64) throw new Error('Evans gateway requires its private backend and a strong origin key.');
const release = true; // Public trade landing and staff access; backend retains independent scheduler controls.
const publicOrigin = new URL(process.env.EVANS_PUBLIC_ORIGIN || 'https://invalid.up.railway.app');
if (publicOrigin.protocol !== 'https:' || publicOrigin.hostname.includes('chalin03.com')) throw new Error('Evans gateway requires an independent HTTPS origin.');
const root = path.resolve('dist');
  createGateway({base,key,publicOrigin,root,release,enforcePublicHosts:true}).listen(port,'::',()=>console.log('Evans Railway gateway listening on '+port+(release?' (released)':' (foundation mode)')));
}
