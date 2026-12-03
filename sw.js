// Fita · funcionament sense cobertura.
// APP: fitxers de l'app (canvieu VERSIO en publicar canvis). TESELLES: mapes desats; no s'esborren en actualitzar.
const VERSIO = "fita-3.5.0";
const TESELLES = "fita-teselles-v1";
const FITXERS = ["./", "./index.html", "./manifest.webmanifest", "./fita-180.png", "./fita-192.png", "./fita-512.png",
  "./js/i18n.js", "./js/i18n-dict.js", "./js/util.js", "./js/dem.js", "./js/expert.js", "./js/guia.js", "./js/cobertura.js", "./js/costa.js", "./js/temps.js", "./js/fronts.js", "./js/editor.js", "./js/ofm.js", "./js/metno.js", "./js/config.js", "./js/llicencia.js", "./js/legal.js", "./js/plans.js", "./js/basica.js", "./js/sol.js", "./js/trobada.js", "./js/vistes.js", "./js/pdfclient.js", "./js/enllac.js", "./js/vendor/qrcode.js", "./js/vendor/html2pdf.bundle.min.js", "./js/db.js", "./js/gpx.js", "./js/motor.js", "./js/osm.js", "./js/meteo.js", "./js/mapa.js", "./js/perfil.js", "./js/seguiment.js", "./js/ia.js", "./js/fitxes.js", "./js/app.js",
  "./gpx/Lillet_Catllaras_Plans_A_B_C.gpx"];
const MAPES = ["geoserveis.icgc.cat", "www.ign.es", "tile.opentopomap.org", "data.geopf.fr", "wmts.geo.admin.ch", "mapsneu.wien.gv.at", "sgx.geodatenzentrum.de", "cache.kartverket.no"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSIO).then(c => c.addAll(FITXERS.map(f => new Request(f, {cache: "reload"})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSIO && k !== TESELLES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (MAPES.includes(url.hostname)) { // teselles: primer les desades; si no, xarxa (i es desen les de l'ICGC i l'IGN)
    e.respondWith(caches.open(TESELLES).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request).then(r => { if ((r.ok || r.type === "opaque") && url.hostname !== "tile.opentopomap.org") c.put(e.request.url, r.clone()); return r; }))).catch(() => new Response("", {status: 504})));
    return;
  }
  if (url.hostname === "tilecache.rainviewer.com") { e.respondWith(fetch(e.request).catch(() => caches.open("fita-radar").then(c => c.match(e.request.url)).then(r => r || new Response("", {status: 504})))); return; }
  if (url.origin !== location.origin) return; // API (Open-Meteo, OSM, Viquipèdia, Anthropic): sempre a la xarxa
  e.respondWith(caches.open(VERSIO).then(c => c.match(e.request, {ignoreSearch: true}).then(hit => {
    const xarxa = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(xarxa); return hit; }
    return xarxa.then(r => r || c.match("./index.html"));
  })));
});
