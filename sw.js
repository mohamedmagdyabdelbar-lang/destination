/* German Vocabulary Trainer — offline shell.
   The page is network-first so a new build is never hidden behind the cache;
   the cached copy is only used when the network cannot answer. */
var VERSION = "gvt-2026-12-25-1231";
var SHELL = [
  "./index.html",
  "./styles.css?v=2026-12-25-1231",
  "./app.js?v=2026-12-25-1231",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function(e){
  e.waitUntil(
    caches.open(VERSION).then(function(c){ return c.addAll(SHELL); })
      .then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        return k===VERSION ? null : caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET") return;

  var url;
  try{ url = new URL(req.url); }catch(err){ return; }

  // Supabase and everything else off this origin must never be cached or replayed
  if(url.origin !== self.location.origin) return;

  var isPage = req.mode === "navigate" ||
               (req.headers.get("accept")||"").indexOf("text/html") > -1;

  if(isPage){
    e.respondWith(
      // bypass the browser's HTTP cache entirely: GitHub Pages holds index.html for
      // ten minutes, which is how a new build stays invisible even when it is deployed
      fetch(req, { cache: "no-store" }).then(function(r){
        var copy = r.clone();
        caches.open(VERSION).then(function(c){ c.put("./index.html", copy); });
        return r;
      }).catch(function(){
        return caches.match("./index.html").then(function(hit){
          return hit || new Response("Offline and nothing cached yet.", {
            status: 503, headers: { "Content-Type": "text/plain" }
          });
        });
      })
    );
    return;
  }

  // Everything else is network-first too. A cache-first stylesheet or script is how
  // a phone ends up with new markup and old CSS; the cache is only a fallback offline.
  e.respondWith(
    fetch(req).then(function(r){
      if(r && r.ok){
        var copy=r.clone();
        caches.open(VERSION).then(function(c){ c.put(req, copy); });
      }
      return r;
    }).catch(function(){
      return caches.match(req).then(function(hit){
        return hit || new Response("", { status:504 });
      });
    })
  );
});
