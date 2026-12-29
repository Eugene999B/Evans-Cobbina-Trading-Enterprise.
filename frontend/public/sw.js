// Evans uses the Railway gateway, never the inherited Chalin app-shell cache.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys()){if(/^(?:chalin03-|evans-)/i.test(key))await caches.delete(key);}await self.clients.claim();await self.registration.unregister();})()));
