// Fita · model digital del terreny (DEM) a partir de les teselles Terrarium (AWS Open Data, Mapzen/Tilezen, sense clau).
// Serveix per a: cota quan el GPX no en porta, pendents i orientació (solell / obaga), línia de visió per a la cobertura
// i pendent màxima dels camins dels plans B. Les teselles es desen a la memòria cau per anar sense cobertura.
"use strict";
const dem = (() => {
  const URL_T = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const CACHE = "fita-dem-v1", Z = 12, mem = new Map();
  const tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const ty = (lat, z) => { const s = Math.sin(lat * RAD); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
  async function tesela(z, x, y) {
    const k = z + "/" + x + "/" + y; if (mem.has(k)) return mem.get(k);
    const p = (async () => {
      const u = URL_T(z, x, y); let blob = null;
      try { const c = await caches.open(CACHE); const r = await c.match(u); if (r) blob = await r.blob(); else { const n = await fetchT(u, 20000); if (!n.ok) throw 0; await c.put(u, n.clone()); blob = await n.blob(); } }
      catch (e) { try { const n = await fetchT(u, 20000); if (n.ok) blob = await n.blob(); } catch (er) {} }
      if (!blob) return null;
      const bmp = await createImageBitmap(blob), cv = new OffscreenCanvas(256, 256), cx = cv.getContext("2d"); cx.drawImage(bmp, 0, 0);
      const d = cx.getImageData(0, 0, 256, 256).data, e = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      return e;
    })();
    mem.set(k, p); if (mem.size > 80) mem.delete(mem.keys().next().value);
    return p;
  }
  // cota bilineal; null si no hi ha tesela
  async function cota(lat, lon, z = Z) {
    const X = tx(lon, z) * 256, Y = ty(lat, z) * 256, x0 = Math.floor(X - .5), y0 = Math.floor(Y - .5), fx = X - .5 - x0, fy = Y - .5 - y0;
    const v = async (x, y) => { const t = await tesela(z, Math.floor(x / 256), Math.floor(y / 256)); return t ? t[(((y % 256) + 256) % 256) * 256 + (((x % 256) + 256) % 256)] : null; };
    const [a, b, c, d] = await Promise.all([v(x0, y0), v(x0 + 1, y0), v(x0, y0 + 1), v(x0 + 1, y0 + 1)]);
    if (a == null || b == null || c == null || d == null) return a ?? b ?? c ?? d ?? null;
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  }
  // precarrega les teselles d'una caixa (per anar sense cobertura i accelerar)
  async function precarrega(bb, z = Z) {
    const xs = [Math.floor(tx(bb.w, z)), Math.floor(tx(bb.e, z))], ys = [Math.floor(ty(bb.n, z)), Math.floor(ty(bb.s, z))], ps = [];
    for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) ps.push(tesela(z, x, y));
    const r = await Promise.all(ps); return {total: r.length, ok: r.filter(Boolean).length};
  }
  // cotes per a molts punts (es fa servir per completar un track sense cota)
  async function cotes(pts) { const out = []; for (const p of pts) out.push([p[0], p[1], await cota(p[0], p[1])]); return out; }
  // orientació del vessant (0 = nord) i pendent (%) en un punt, amb diferències finites de ~60 m
  async function vessant(lat, lon) {
    const d = 60, dl = d / 110540, dn = d / (111320 * Math.cos(lat * RAD));
    const [n, s, e, w] = await Promise.all([cota(lat + dl, lon), cota(lat - dl, lon), cota(lat, lon + dn), cota(lat, lon - dn)]);
    if ([n, s, e, w].some(v => v == null)) return null;
    const gx = (e - w) / (2 * d), gy = (n - s) / (2 * d), pend = Math.hypot(gx, gy) * 100;
    return {pend, aspecte: (Math.atan2(-gx, -gy) / RAD + 360) % 360};
  }
  // línia de visió: true si el terreny no talla la recta entre a (alçada ha sobre el terra) i b (hb)
  async function visio(a, b, ha = 1.7, hb = 30, mostres = 24) {
    const za = await cota(a[0], a[1]), zb = await cota(b[0], b[1]); if (za == null || zb == null) return null;
    const A = za + ha, B = zb + hb, L = hav(a[0], a[1], b[0], b[1]);
    for (let i = 1; i < mostres; i++) {
      const f = i / mostres, z = await cota(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); if (z == null) continue;
      const corba = (f * L) * ((1 - f) * L) / (2 * 6371000 * 1.33); // curvatura terrestre amb refracció (k = 4/3)
      if (z + corba > A + (B - A) * f) return false;
    }
    return true;
  }
  return {cota, cotes, precarrega, vessant, visio, tesela};
})();
