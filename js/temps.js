// Fita · mapa del temps d'Espanya i Europa (estil Windy), sense llibreries.
// Dades: MET Norway (CC BY 4.0, gratuït també comercial) o Open-Meteo amb clau comercial; costes i fronteres: Natural Earth.
// Capes: vent amb partícules animades, ratxes, pluja, núvols, temperatura i pressió; isòbares, anticiclons (A),
// depressions (B) i fronts estimats (a partir del gradient de temperatura a 850 hPa i del vent: no és l'anàlisi oficial).
"use strict";
const temps = (() => {
  const VISTES_OM = {
    eu: {lon0: -26, lat0: 33, d: 2.5, nx: 27, ny: 15, k: 6},   // Europa: -26…39 °E, 33…68 °N (405 punts)
    es: {lon0: -10, lat0: 35, d: .75, nx: 21, ny: 13, k: 6}    // Espanya i Balears: -10…5 °E, 35…44 °N (273 punts)
  };
  // amb MET Norway (un punt per petició) la graella és més ampla: 112 i 77 punts
  const VISTES_MET = {
    eu: {lon0: -26, lat0: 33, d: 5, nx: 14, ny: 8, k: 12},
    es: {lon0: -10, lat0: 35, d: 1.5, nx: 11, ny: 7, k: 12}
  };
  const VISTES = new Proxy({}, {get: (o, k) => (metno.ambOpenMeteo() ? VISTES_OM : VISTES_MET)[k]});
  const VARS = "pressure_msl,temperature_2m,temperature_850hPa,wind_speed_10m,wind_direction_10m,wind_gusts_10m,wind_speed_850hPa,wind_direction_850hPa,precipitation,cloud_cover";
  const CLAU = ["p", "t", "t8", "ws", "wd", "wg", "w8", "d8", "pr", "cc"], CACHE = "fita-temps-v1";
  let vista = store.get("tempsVista", "es"), capa = store.get("tempsCapa", "vent"), ops = Object.assign({iso: true, ad: true, fro: true, part: true}, store.get("tempsOps", {}));
  let D = null, step = 0, cv = null, ctx = null, W = 0, H = 0, dpr = 1, anim = null, parts = [], ruta = null, playT = null, onInfo = null, camps = {};
  const G = () => VISTES[vista], NXU = () => (G().nx - 1) * G().k + 1, NYU = () => (G().ny - 1) * G().k + 1;
  const latM = () => G().lat0 + (G().ny - 1) * G().d / 2, kx = () => Math.cos(latM() * RAD);
  // projecció equirectangular corregida
  function proj() { const g = G(), w = (g.nx - 1) * g.d * kx(), h = (g.ny - 1) * g.d, s = Math.min(W / w, H / h); return {s, ox: (W - w * s) / 2, oy: (H - h * s) / 2}; }
  const X = (lon, P = proj()) => P.ox + (lon - G().lon0) * kx() * P.s, Y = (lat, P = proj()) => P.oy + (G().lat0 + (G().ny - 1) * G().d - lat) * P.s;
  const gx2lon = x => G().lon0 + x / (NXU() - 1) * (G().nx - 1) * G().d, gy2lat = y => G().lat0 + y / (NYU() - 1) * (G().ny - 1) * G().d;

  // ---------- dades ----------
  // MET Norway: cada punt de la graella per separat; la temperatura i el vent a 850 hPa (fronts) s'estimen des de la superfície
  async function carregaMet(g, la, lo, onPas) {
    const R = await metno.molts(la.map((_, i) => i), i => metno.punt(+la[i], +lo[i]), 6, onPas);
    const ok = R.find(Boolean); if (!ok) throw new Error("MET Norway");
    const t0 = Date.now() - 3 * 3600e3, T = ok.properties.timeseries.map(e => new Date(e.time)).filter(d => d.getTime() >= t0 && d.getTime() < Date.now() + 5 * 864e5 && (d.getUTCHours() % 3 === 0));
    const at = (r, tm) => { if (!r) return null; const S = r.properties.timeseries; let b = null; for (const e of S) { const d = new Date(e.time); if (d <= tm) b = e; else break; } return b; };
    const dd = {ts: Date.now(), vista, n: la.length, font: "MET Norway", t: T.map(d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" + pad2(d.getHours()) + ":00"), el: R.map(r => r ? Math.round(r.geometry.coordinates[2] || 0) : 0), v: {}};
    CLAU.forEach(k => { dd.v[k] = []; });
    for (const tm of T) {
      const fila = {}; CLAU.forEach(k => { fila[k] = []; });
      R.forEach((r, i) => { const e = at(r, tm), d = e && e.data.instant.details, b = e && (e.data.next_1_hours || e.data.next_6_hours), alt = dd.el[i];
        const ws = d ? (d.wind_speed || 0) * 3.6 : null, pr = b ? (b.details.precipitation_amount || 0) * (e.data.next_1_hours ? 3 : .5) : 0;
        const v = d ? {p: d.air_pressure_at_sea_level, t: d.air_temperature, t8: d.air_temperature - .0065 * (1460 - alt), ws, wd: d.wind_from_direction, wg: d.wind_speed_of_gust != null ? d.wind_speed_of_gust * 3.6 : ws * 1.5, w8: ws * 1.3, d8: d.wind_from_direction, pr, cc: d.cloud_area_fraction} : {};
        CLAU.forEach(k => fila[k].push(v[k] == null ? null : Math.round(v[k] * 10) / 10)); });
      CLAU.forEach(k => dd.v[k].push(fila[k]));
    }
    return dd;
  }
  async function carrega(onPas) {
    const g = G(), la = [], lo = [];
    for (let y = 0; y < g.ny; y++) for (let x = 0; x < g.nx; x++) { la.push((g.lat0 + y * g.d).toFixed(2)); lo.push((g.lon0 + x * g.d).toFixed(2)); }
    if (!metno.ambOpenMeteo()) { const dd = await carregaMet(g, la, lo, onPas); try { const c = await caches.open(CACHE); await c.put("/temps-" + vista, new Response(JSON.stringify(dd))); } catch (e) {} D = dd; camps = {}; step = pasDefecte(); return D; }
    const u = `${metno.omBase("api")}forecast?${metno.omQ().slice(1)}&latitude=${la.join(",")}&longitude=${lo.join(",")}&hourly=${VARS}&forecast_days=5&timezone=auto&wind_speed_unit=kmh`;
    const r = await fetchT(u, 90000); if (!r.ok) throw new Error("Open-Meteo " + r.status);
    let j = await r.json(); j = Array.isArray(j) ? j : [j];
    const T = j[0].hourly.time, ix = []; T.forEach((t, i) => { if (+t.slice(11, 13) % 3 === 0) ix.push(i); });
    const noms = VARS.split(","), dd = {ts: Date.now(), vista, n: la.length, font: "Open-Meteo", t: ix.map(i => T[i]), el: j.map(a => Math.round(a.elevation || 0)), v: {}};
    noms.forEach((n, k) => { dd.v[CLAU[k]] = ix.map(i => j.map(a => { const h = a.hourly[n]; let v = h[i]; if (n === "precipitation") v = (h[i] || 0) + (h[i - 1] || 0) + (h[i - 2] || 0); return v == null ? null : Math.round(v * 10) / 10; })); });
    try { const c = await caches.open(CACHE); await c.put("/temps-" + vista, new Response(JSON.stringify(dd))); } catch (e) {}
    D = dd; camps = {}; step = pasDefecte(); return D;
  }
  async function desat() { try { const c = await caches.open(CACHE), r = await c.match("/temps-" + vista); if (r) { D = await r.json(); if (D.n !== G().nx * G().ny) D = null; else { camps = {}; step = pasDefecte(); } } else D = null; } catch (e) { D = null; } return D; }
  function pasDefecte() { if (!D) return 0; if (D.font === "MET Norway") { const ara = Date.now(); let b = 0, bd = Infinity; D.t.forEach((x, i) => { const dd = Math.abs(new Date(x) - ara); if (dd < bd) { bd = dd; b = i; } }); return b; } const ara = new Date(), iso = ara.getFullYear() + "-" + pad2(ara.getMonth() + 1) + "-" + pad2(ara.getDate()) + "T" + pad2(Math.floor(ara.getHours() / 3) * 3) + ":00"; const i = D.t.indexOf(iso); return i >= 0 ? i : 0; }

  // ---------- camps interpolats ----------
  const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  function brut(k, s) { const a = D.v[k][s], f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] == null ? NaN : a[i]; return f; }
  function up(f) {
    const g = G(), K = g.k, nu = NXU(), mu = NYU(), tmp = new Float32Array(nu * g.ny);
    for (let y = 0; y < g.ny; y++) for (let x2 = 0; x2 < nu; x2++) { const x = Math.min(g.nx - 2, Math.floor(x2 / K)), t = x2 / K - x, q = i => f[y * g.nx + Math.max(0, Math.min(g.nx - 1, i))]; tmp[y * nu + x2] = cr(q(x - 1), q(x), q(x + 1), q(x + 2), t); }
    const out = new Float32Array(nu * mu);
    for (let y2 = 0; y2 < mu; y2++) { const y = Math.min(g.ny - 2, Math.floor(y2 / K)), t = y2 / K - y; for (let x2 = 0; x2 < nu; x2++) { const q = j => tmp[Math.max(0, Math.min(g.ny - 1, j)) * nu + x2]; out[y2 * nu + x2] = cr(q(y - 1), q(y), q(y + 1), q(y + 2), t); } }
    return out;
  }
  function blur(f, n) {
    const w = NXU(), h = NYU(); let a = f, b = new Float32Array(f.length);
    for (let k = 0; k < n; k++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const v = a[yy * w + xx]; if (v === v) { s += v; c++; } } b[y * w + x] = c ? s / c : NaN; } const t = a; a = b; b = t; }
    return a;
  }
  function camp(k, s) { const key = k + ":" + s; if (!camps[key]) { if (k === "u" || k === "v") { const ws = brut("ws", s), wd = brut("wd", s), U = new Float32Array(ws.length), V = new Float32Array(ws.length); for (let i = 0; i < ws.length; i++) { const r = wd[i] * RAD; U[i] = -ws[i] * Math.sin(r); V[i] = -ws[i] * Math.cos(r); } camps["u:" + s] = up(U); camps["v:" + s] = up(V); } else camps[key] = up(brut(k, s)); if (Object.keys(camps).length > 30) camps = {}; } return camps[key] || camp(k, s); }
  function mostra(F, lon, lat) { const g = G(), x = (lon - g.lon0) / ((g.nx - 1) * g.d) * (NXU() - 1), y = (lat - g.lat0) / ((g.ny - 1) * g.d) * (NYU() - 1), w = NXU(); if (x < 0 || y < 0 || x > w - 1 || y > NYU() - 1) return NaN; const x0 = Math.min(w - 2, Math.floor(x)), y0 = Math.min(NYU() - 2, Math.floor(y)), tx = x - x0, ty = y - y0; return F[y0 * w + x0] * (1 - tx) * (1 - ty) + F[y0 * w + x0 + 1] * tx * (1 - ty) + F[(y0 + 1) * w + x0] * (1 - tx) * ty + F[(y0 + 1) * w + x0 + 1] * tx * ty; }

  // ---------- isòbares, centres i fronts ----------
  function contour(F, lv, mask) {
    const segs = [], w = NXU(), h = NYU();
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      if (mask && !mask[y * w + x]) continue; const a = F[y * w + x], b = F[y * w + x + 1], c = F[(y + 1) * w + x + 1], d = F[(y + 1) * w + x];
      if (a !== a || b !== b || c !== c || d !== d) continue; const q = [], r = (v0, v1) => (lv - v0) / (v1 - v0);
      if ((a < lv) !== (b < lv)) q[0] = [x + r(a, b), y]; if ((b < lv) !== (c < lv)) q[1] = [x + 1, y + r(b, c)]; if ((d < lv) !== (c < lv)) q[2] = [x + r(d, c), y + 1]; if ((a < lv) !== (d < lv)) q[3] = [x, y + r(a, d)];
      const e = []; for (let k = 0; k < 4; k++) if (q[k]) e.push(k);
      if (e.length === 2) segs.push([...q[e[0]], ...q[e[1]]]); else if (e.length === 4) { if (((a + b + c + d) / 4 < lv) === (a < lv)) segs.push([...q[0], ...q[1]], [...q[2], ...q[3]]); else segs.push([...q[0], ...q[3]], [...q[1], ...q[2]]); }
    }
    return segs;
  }
  function chain(segs) {
    const key = (x, y) => Math.round(x * 1000) + "," + Math.round(y * 1000), m = new Map();
    segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) { if (!m.has(k)) m.set(k, []); m.get(k).push(i); } });
    const used = new Uint8Array(segs.length), out = [];
    for (let i = 0; i < segs.length; i++) { if (used[i]) continue; used[i] = 1; const pts = [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]];
      for (const fwd of [true, false]) for (;;) { const p = fwd ? pts[pts.length - 1] : pts[0], k = key(p[0], p[1]), c = (m.get(k) || []).find(j => !used[j]); if (c === undefined) break; used[c] = 1; const s = segs[c], nx = key(s[0], s[1]) === k ? [s[2], s[3]] : [s[0], s[1]]; if (fwd) pts.push(nx); else pts.unshift(nx); }
      out.push(pts); }
    return out;
  }
  function centres(F) {
    const R = vista === "eu" ? 10 : 12, w = NXU(), h = NYU(), out = [];
    for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { const v = F[y * w + x]; if (v !== v) continue; let mn = true, mx = true;
      for (let dy = -R; dy <= R && (mn || mx); dy += 2) for (let dx = -R; dx <= R; dx += 2) { if ((!dx && !dy) || dx * dx + dy * dy > R * R) continue; const q = F[(y + dy) * w + x + dx]; if (q < v) mn = false; if (q > v) mx = false; if (!mn && !mx) break; }
      if (!mn && !mx) continue; let sm = 0, nn = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * Math.PI, q = F[Math.round(y + R * Math.sin(a)) * w + Math.round(x + R * Math.cos(a))]; if (q === q) { sm += q; nn++; } } const pr = nn ? sm / nn - v : 0;
      if (mn && v < 1015 && pr > 2) out.push({t: "B", x, y, v}); else if (mx && v > 1018 && -pr > 2) out.push({t: "A", x, y, v}); }
    out.sort((a, b) => Math.abs(b.v - 1016) - Math.abs(a.v - 1016)); const res = [];
    for (const c of out) if (!res.some(r => Math.hypot(r.x - c.x, r.y - c.y) < (r.t === c.t ? 22 : 8))) res.push(c);
    return res.map(c => ({...c, lon: gx2lon(c.x), lat: gy2lat(c.y), v: Math.round(c.v)}));
  }
  function fronts(s) {
    const key = "fr:" + s; if (camps[key]) return camps[key];
    const w = NXU(), h = NYU(), g = G(), T = blur(camp("t8", s), vista === "eu" ? 5 : 3), U = up((() => { const ws = brut("w8", s), wd = brut("d8", s), u = new Float32Array(ws.length); for (let i = 0; i < u.length; i++) u[i] = -ws[i] * Math.sin(wd[i] * RAD); return u; })()), V = up((() => { const ws = brut("w8", s), wd = brut("d8", s), v = new Float32Array(ws.length); for (let i = 0; i < v.length; i++) v[i] = -ws[i] * Math.cos(wd[i] * RAD); return v; })());
    const cel = y => { const lat = gy2lat(y); return [g.d / g.k * 111.2 * Math.cos(lat * RAD), g.d / g.k * 111.2]; };
    const gxA = new Float32Array(w * h), gyA = new Float32Array(w * h), GG = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const [dx, dy] = cel(y), i = y * w + x; gxA[i] = (T[i + 1] - T[i - 1]) / (2 * dx) * 100; gyA[i] = (T[i + w] - T[i - w]) / (2 * dy) * 100; GG[i] = Math.hypot(gxA[i], gyA[i]); }
    const F = new Float32Array(w * h).fill(NaN);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const [dx, dy] = cel(y), i = y * w + x; if (!(GG[i] > .05)) continue; F[i] = -(((GG[i + 1] - GG[i - 1]) / (2 * dx) * 100) * gxA[i] + ((GG[i + w] - GG[i - w]) / (2 * dy) * 100) * gyA[i]) / GG[i]; }
    const EL = D.el ? up(Float32Array.from(D.el)) : null, mask = new Uint8Array(w * h);
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; if ((GG[i] + GG[i + 1] + GG[i + w] + GG[i + w + 1]) / 4 >= 1.0 && !(EL && Math.max(EL[i], EL[i + 1], EL[i + w], EL[i + w + 1]) > 1100)) mask[i] = 1; }
    const samp = (A, x, y) => { const x0 = Math.max(0, Math.min(w - 2, Math.floor(x))), y0 = Math.max(0, Math.min(h - 2, Math.floor(y))), tx = x - x0, ty = y - y0; return A[y0 * w + x0] * (1 - tx) * (1 - ty) + A[y0 * w + x0 + 1] * tx * (1 - ty) + A[(y0 + 1) * w + x0] * (1 - tx) * ty + A[(y0 + 1) * w + x0 + 1] * tx * ty; };
    const minLen = vista === "eu" ? 14 : 24, out = [];
    for (const pts of chain(contour(F, 0, mask))) {
      let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (len < minLen) continue;
      let adv = 0, nx = 0, ny = 0, gm = 0; for (const [x, y] of pts) { const g1 = samp(GG, x, y) || 1e-6, ex = samp(gxA, x, y) / g1, ey = samp(gyA, x, y) / g1; adv += samp(U, x, y) * ex + samp(V, x, y) * ey; nx += ex; ny += ey; gm += g1; }
      adv /= pts.length; gm /= pts.length; const nn = Math.hypot(nx, ny) || 1, sg = adv >= 0 ? 1 : -1;
      const tipus = adv > 6 ? "fred" : adv < -6 ? "calid" : "estacionari"; if (tipus === "estacionari" && (gm < 2.2 || len < minLen * 1.4)) continue;
      out.push({tipus, pts, mx: nx / nn * sg, my: ny / nn * sg});
    }
    return camps[key] = out;
  }

  // ---------- colors ----------
  const ESC = {
    vent: [[0, [98, 113, 183]], [10, [57, 97, 159]], [20, [74, 148, 169]], [30, [77, 141, 123]], [40, [83, 165, 83]], [55, [53, 159, 53]], [70, [167, 157, 81]], [85, [159, 127, 58]], [100, [161, 108, 92]], [130, [129, 58, 78]], [160, [175, 80, 136]], [200, [117, 74, 147]]],
    temp: [[-25, [115, 70, 155]], [-15, [70, 90, 190]], [-5, [80, 160, 220]], [0, [150, 210, 230]], [5, [120, 200, 150]], [12, [200, 220, 110]], [18, [245, 200, 90]], [25, [240, 140, 60]], [32, [210, 60, 50]], [40, [140, 20, 50]]],
    pluja: [[0, [0, 0, 0, 0]], [.3, [150, 200, 250, .5]], [1, [80, 150, 240, .7]], [4, [40, 90, 210, .8]], [10, [140, 50, 200, .85]], [25, [220, 40, 140, .9]]],
    nuvols: [[0, [30, 40, 60, 0]], [30, [200, 205, 215, .25]], [70, [225, 228, 235, .55]], [100, [245, 246, 250, .8]]],
    pressio: [[970, [120, 40, 140]], [990, [60, 90, 190]], [1005, [90, 170, 200]], [1015, [160, 210, 160]], [1025, [240, 210, 110]], [1040, [220, 110, 60]]]};
  const CAPA_VAR = {vent: "ws", ratxes: "wg", temp: "t", pluja: "pr", nuvols: "cc", pressio: "p"};
  function color(esc, v) {
    if (v !== v) return null; if (v <= esc[0][0]) return esc[0][1];
    for (let i = 1; i < esc.length; i++) if (v <= esc[i][0]) { const [a, c0] = esc[i - 1], [b, c1] = esc[i], t = (v - a) / (b - a); return c0.map((x, k) => x + ((c1[k] ?? 1) - x) * t); }
    return esc[esc.length - 1][1];
  }
  const escDe = c => c === "ratxes" ? ESC.vent : ESC[c] || ESC.vent;
  function imatgeCapa() {
    const F = camp(CAPA_VAR[capa], step), w = NXU(), h = NYU(), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), im = g.createImageData(w, h), esc = escDe(capa);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const col = color(esc, F[y * w + x]); if (!col) continue; const o = ((h - 1 - y) * w + x) * 4; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = Math.round((col[3] ?? .85) * 255); }
    g.putImageData(im, 0, 0); return c;
  }

  // ---------- dibuix ----------
  let fons = null;
  function terra(P) {
    const c = document.createElement("canvas"); c.width = W * dpr; c.height = H * dpr; const g = c.getContext("2d"); g.scale(dpr, dpr);
    g.fillStyle = "#1b2433"; g.fillRect(0, 0, W, H);
    const [o0, o1] = COSTA.o, pt = (a, i, acc) => [X(o0 + acc[0] / 10, P), Y(o1 + acc[1] / 10, P)];
    const poli = (arr, tanca) => { let x = arr[0], y = arr[1]; g.beginPath(); g.moveTo(X(o0 + x / 10, P), Y(o1 + y / 10, P)); for (let i = 2; i < arr.length; i += 2) { x += arr[i]; y += arr[i + 1]; g.lineTo(X(o0 + x / 10, P), Y(o1 + y / 10, P)); } if (tanca) g.closePath(); };
    g.fillStyle = "#3a4436"; for (const l of COSTA.l) { poli(l, true); g.fill(); }
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = .8; for (const l of COSTA.l) { poli(l, true); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,.22)"; g.setLineDash([3, 3]); for (const f of COSTA.f) { poli(f, false); g.stroke(); } g.setLineDash([]);
    return c;
  }
  function pinta() {
    if (!cv) return; const r = cv.getBoundingClientRect(); if (!r.width) return;
    const g = G(), asp = ((g.ny - 1) * g.d) / ((g.nx - 1) * g.d * kx());
    W = r.width; H = Math.round(Math.min(r.width * asp, innerHeight * .62)); cv.style.height = H + "px"; dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr;
    const P = proj(); fons = terra(P);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fons, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!D) { ctx.fillStyle = "#fff"; ctx.font = "600 14px system-ui"; ctx.textAlign = "center"; ctx.fillText(t("Sense dades: prem «Actualitzar»"), W / 2, H / 2); ctx.textAlign = "start"; capaEstatica = null; return; }
    const img = imatgeCapa(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = capa === "nuvols" || capa === "pluja" ? 1 : .78;
    ctx.drawImage(img, X(g.lon0, P), Y(g.lat0 + (g.ny - 1) * g.d, P), (g.nx - 1) * g.d * kx() * P.s, (g.ny - 1) * g.d * P.s); ctx.globalAlpha = 1;
    // costa per sobre
    const [o0, o1] = COSTA.o; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = .9;
    for (const l of COSTA.l) { let x = l[0], y = l[1]; ctx.beginPath(); ctx.moveTo(X(o0 + x / 10, P), Y(o1 + y / 10, P)); for (let i = 2; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; ctx.lineTo(X(o0 + x / 10, P), Y(o1 + y / 10, P)); } ctx.closePath(); ctx.stroke(); }
    const gx = x => X(gx2lon(x), P), gy = y => Y(gy2lat(y), P);
    if (ops.iso) { const Fp = blur(camp("p", step), 2); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.1; ctx.font = "700 10px system-ui"; ctx.fillStyle = "#fff";
      for (let lv = 960; lv <= 1048; lv += 4) for (const pts of chain(contour(Fp, lv))) { if (pts.length < 6) continue; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(gx(x), gy(y)) : ctx.moveTo(gx(x), gy(y))); ctx.stroke(); const m = pts[Math.floor(pts.length / 2)]; if (pts.length > 25) { ctx.fillStyle = "rgba(27,36,51,.75)"; ctx.fillRect(gx(m[0]) - 13, gy(m[1]) - 7, 26, 13); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(lv, gx(m[0]), gy(m[1])); } } }
    if (ops.fro && D.font !== "MET Norway") for (const f of fronts(step)) { // amb la graella gruixuda de MET Norway els fronts estimats no són fiables
      const col = f.tipus === "fred" ? "#3b82f6" : f.tipus === "calid" ? "#ef4444" : "#a855f7"; ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath(); f.pts.forEach(([x, y], i) => i ? ctx.lineTo(gx(x), gy(y)) : ctx.moveTo(gx(x), gy(y))); ctx.stroke();
      ctx.fillStyle = col; for (let i = 3; i < f.pts.length - 2; i += 6) { const [x, y] = f.pts[i], px = gx(x), py = gy(y), a = Math.atan2(-f.my, f.mx); ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.beginPath(); if (f.tipus === "fred") { ctx.moveTo(0, -5); ctx.lineTo(8, 0); ctx.lineTo(0, 5); } else ctx.arc(0, 0, 5, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.restore(); }
    }
    if (ops.ad) { ctx.textAlign = "center"; ctx.textBaseline = "middle"; for (const c of centres(camp("p", step))) { const x = X(c.lon, P), y = Y(c.lat, P); ctx.font = "900 24px system-ui"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.55)"; const L = t(c.t === "A" ? "lletraA" : "lletraB"); ctx.strokeText(L, x, y); ctx.fillStyle = c.t === "A" ? "#60a5fa" : "#f87171"; ctx.fillText(L, x, y); ctx.font = "700 11px system-ui"; ctx.strokeText(c.v, x, y + 17); ctx.fillStyle = "#fff"; ctx.fillText(c.v, x, y + 17); } }
    if (ruta) { const x = X(ruta.lon, P), y = Y(ruta.lat, P); ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#111"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.stroke(); }
    // hora
    const tt = D.t[step]; ctx.font = "700 13px system-ui"; const txt = new Date(tt).toLocaleString(document.documentElement.lang || "es", {weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit"}); const tw = ctx.measureText(txt).width;
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(8, 8, tw + 14, 24); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(txt, 15, 20);
    capaEstatica = ctx.getImageData(0, 0, cv.width, cv.height);
    iniciaParticules();
  }
  // ---------- partícules de vent ----------
  let capaEstatica = null;
  function iniciaParticules() {
    if (anim) cancelAnimationFrame(anim); anim = null; if (!ops.part || !D) return;
    const P = proj(), g = G(), U = camp("u", step), V = camp("v", step), n = Math.round(W * H / 260);
    const lonMin = g.lon0, lonMax = g.lon0 + (g.nx - 1) * g.d, latMin = g.lat0, latMax = g.lat0 + (g.ny - 1) * g.d;
    const nova = () => ({lon: lonMin + Math.random() * (lonMax - lonMin), lat: latMin + Math.random() * (latMax - latMin), age: Math.random() * 60});
    parts = Array.from({length: n}, nova);
    const tr = document.createElement("canvas"); tr.width = cv.width; tr.height = cv.height; const tg = tr.getContext("2d"); tg.scale(dpr, dpr);
    const vel = (vista === "eu" ? .0016 : .00045);
    const pas = () => {
      tg.globalCompositeOperation = "destination-in"; tg.fillStyle = "rgba(0,0,0,.9)"; tg.fillRect(0, 0, W, H); tg.globalCompositeOperation = "source-over";
      tg.strokeStyle = "rgba(255,255,255,.95)"; tg.lineWidth = 1.4; tg.beginPath();
      for (const p of parts) {
        const u = mostra(U, p.lon, p.lat), v = mostra(V, p.lon, p.lat);
        if (!(u === u) || p.age > 80) { Object.assign(p, nova(), {age: 0}); continue; }
        const x0 = X(p.lon, P), y0 = Y(p.lat, P); p.lon += u * vel / Math.cos(p.lat * RAD); p.lat += v * vel; p.age++;
        tg.moveTo(x0, y0); tg.lineTo(X(p.lon, P), Y(p.lat, P));
      }
      tg.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0); if (capaEstatica) ctx.putImageData(capaEstatica, 0, 0); ctx.drawImage(tr, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      anim = requestAnimationFrame(pas);
    };
    anim = requestAnimationFrame(pas);
  }
  function info(ev) {
    if (!D) return; const r = cv.getBoundingClientRect(), P = proj(), x = ev.clientX - r.left, y = ev.clientY - r.top, g = G();
    const lon = g.lon0 + (x - P.ox) / P.s / kx(), lat = g.lat0 + (g.ny - 1) * g.d - (y - P.oy) / P.s;
    const v = k => mostra(camp(k, step), lon, lat); if (!(v("t") === v("t"))) return;
    const u = v("u"), w = v("v"), dir = (Math.atan2(-u, -w) / RAD + 360) % 360;
    onInfo && onInfo({lat, lon, t: v("t"), ws: v("ws"), wg: v("wg"), dir, pr: Math.max(0, v("pr")), cc: v("cc"), p: v("p"), t8: v("t8")});
  }
  // resum del mapa per a l'assistent i per al text sota el mapa
  function resum(lat, lon) {
    if (!D) return null; const F = camp("p", step), cs = centres(F).map(c => ({...c, d: hav(lat, lon, c.lat, c.lon) / 1000, b: rumb(lat, lon, c.lat, c.lon)})).sort((a, b) => a.d - b.d);
    const fr = fronts(step).map(f => { let b = null; for (const [x, y] of f.pts) { const d = hav(lat, lon, gy2lat(y), gx2lon(x)) / 1000; if (!b || d < b.d) b = {d, b: rumb(lat, lon, gy2lat(y), gx2lon(x))}; } return {...f, ...b}; }).sort((a, b) => a.d - b.d);
    return {centres: cs.slice(0, 3), fronts: fr.slice(0, 2), p: mostra(F, lon, lat)};
  }
  return {
    VISTES, CAPA_VAR,
    init(c, cb) { cv = c; ctx = cv.getContext("2d"); onInfo = cb; cv.addEventListener("click", info); window.addEventListener("resize", () => { if (cv.offsetParent) pinta(); }); },
    async mostra() { if (!D || D.vista !== vista) await desat(); pinta(); return D; },
    atura() { if (anim) cancelAnimationFrame(anim); anim = null; if (playT) { clearInterval(playT); playT = null; } },
    async actualitza(onPas) { await carrega(onPas); pinta(); return D; }, font: () => D && D.font || "Open-Meteo",
    dades: () => D, edat: () => D ? Math.round((Date.now() - D.ts) / 60000) : null,
    pas: () => step, passos: () => D ? D.t.length : 0, hora: i => D ? D.t[i ?? step] : null,
    posaPas(i) { if (!D) return; step = Math.max(0, Math.min(D.t.length - 1, i)); pinta(); },
    play() { if (playT) { clearInterval(playT); playT = null; return false; } playT = setInterval(() => { if (!D) return; step = (step + 1) % D.t.length; pinta(); onInfo && onInfo(null, step); }, 1100); return true; },
    vista: () => vista, async posaVista(v) { vista = v; store.set("tempsVista", v); camps = {}; await desat(); pinta(); },
    capa: () => capa, posaCapa(c) { capa = c; store.set("tempsCapa", c); pinta(); },
    ops: () => ({...ops}), posaOp(k, v) { ops[k] = v; store.set("tempsOps", ops); pinta(); },
    posaRuta(p) { ruta = p; },
    escala: c => escDe(c || capa), resum
  };
})();
