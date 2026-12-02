// Fita · cobertura mòbil estimada al llarg de la ruta.
// Antenes: OpenCelliD (CC BY-SA 4.0) en format PMTiles publicat per UN Smart Maps a Source Cooperative (sense clau).
// Model: un punt té cobertura «probable» si hi ha una antena a prop o si n'hi ha alguna dins l'abast amb línia de visió
// sobre el terreny (DEM Terrarium, amb curvatura terrestre). És una estimació: el guia la confirma sobre el terreny.
// A Catalunya s'afegeix la capa oficial de cobertura teòrica del 112 (Generalitat, CTTI) al mapa.
"use strict";
const cobertura = (() => {
  const PMT = "https://data.source.coop/smartmaps/opencellid/cellid.pmtiles", ZC = 13;
  // operadors d'Espanya, França, Andorra, Portugal, Itàlia i Alemanya (MCC-MNC)
  const OPS = {"214-1": "Vodafone", "214-3": "Orange", "214-4": "Yoigo/MásMóvil", "214-7": "Movistar", "214-5": "Movistar", "214-6": "Vodafone", "214-22": "Digi", "214-19": "Simyo", "214-33": "Orange",
    "208-1": "Orange", "208-10": "SFR", "208-15": "Free", "208-20": "Bouygues", "213-3": "Andorra Telecom", "268-1": "Vodafone", "268-3": "NOS", "268-6": "MEO",
    "222-1": "TIM", "222-10": "Vodafone", "222-88": "Wind Tre", "262-1": "Telekom", "262-2": "Vodafone", "262-3": "O2", "228-1": "Swisscom", "228-2": "Sunrise"};
  let cap = null;

  // ---------- PMTiles v3 (lectura per rangs) ----------
  async function rang(off, len) { const r = await fetchT(PMT, 30000, {headers: {Range: `bytes=${off}-${off + len - 1}`}}); if (r.status !== 206 && r.status !== 200) throw new Error("PMTiles " + r.status); return new Uint8Array(await r.arrayBuffer()); }
  async function gunzip(u8) { const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip")); return new Uint8Array(await new Response(s).arrayBuffer()); }
  const u64 = (b, o) => { let v = 0; for (let i = 7; i >= 0; i--) v = v * 256 + b[o + i]; return v; };
  function varints(b) { let p = 0; return () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }; }
  function directori(b) {
    const rv = varints(b), n = rv(), e = []; let id = 0;
    for (let i = 0; i < n; i++) { id += rv(); e.push({id}); }
    for (let i = 0; i < n; i++) e[i].run = rv(); for (let i = 0; i < n; i++) e[i].len = rv();
    for (let i = 0; i < n; i++) { const v = rv(); e[i].off = v === 0 && i > 0 ? e[i - 1].off + e[i - 1].len : v - 1; }
    return e;
  }
  async function capcalera() {
    if (cap) return cap;
    const b = await rang(0, 16384), h = {root: u64(b, 8), rootLen: u64(b, 16), leaf: u64(b, 40), data: u64(b, 56)};
    h.arrel = directori(await gunzip(b.slice(h.root, h.root + h.rootLen))); h.fulles = new Map();
    return cap = h;
  }
  function tileId(z, x, y) {
    let acc = 0; for (let a = 0; a < z; a++) acc += 4 ** a;
    const xy = [x, y]; let d = 0;
    for (let s = 2 ** z / 2; s >= 1; s /= 2) {
      const rx = (xy[0] & s) > 0 ? 1 : 0, ry = (xy[1] & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) { if (rx === 1) { xy[0] = s - 1 - xy[0]; xy[1] = s - 1 - xy[1]; } const t = xy[0]; xy[0] = xy[1]; xy[1] = t; }
    }
    return acc + d;
  }
  function busca(e, id) { let lo = 0, hi = e.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (e[m].id < id) lo = m + 1; else if (e[m].id > id) hi = m - 1; else return e[m]; } if (hi >= 0 && (e[hi].run === 0 || id - e[hi].id < e[hi].run)) return e[hi]; return null; }
  async function tesela(z, x, y) {
    const h = await capcalera(), id = tileId(z, x, y); let dir = h.arrel;
    for (let prof = 0; prof < 4; prof++) {
      const e = busca(dir, id); if (!e) return null;
      if (e.run > 0) { if (id - e.id >= e.run && e.id !== id) return null; return gunzip(await rang(h.data + e.off, e.len)); }
      const k = e.off; if (!h.fulles.has(k)) h.fulles.set(k, directori(await gunzip(await rang(h.leaf + e.off, e.len)))); dir = h.fulles.get(k);
    }
    return null;
  }
  // ---------- Mapbox Vector Tile (només punts) ----------
  function mvtPunts(b, z, x, y) {
    let p = 0; const out = [];
    const vint = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    const salta = t => { if (t === 0) vint(); else if (t === 1) p += 8; else if (t === 2) { const l = vint(); p += l; } else if (t === 5) p += 4; };
    while (p < b.length) {
      const k = vint(), f = k >> 3, t = k & 7;
      if (f !== 3 || t !== 2) { salta(t); continue; }
      const fi = p + vint(); let ext = 4096; const claus = [], vals = [], feats = [];
      while (p < fi) {
        const k2 = vint(), f2 = k2 >> 3, t2 = k2 & 7;
        if (f2 === 2 && t2 === 2) { const l = vint(); feats.push([p, p + l]); p += l; }
        else if (f2 === 3 && t2 === 2) { const l = vint(); claus.push(new TextDecoder().decode(b.subarray(p, p + l))); p += l; }
        else if (f2 === 4 && t2 === 2) { const l = vint(), e = p + l; let v = null; while (p < e) { const k3 = vint(), f3 = k3 >> 3, t3 = k3 & 7;
            if (f3 === 1) { const l3 = vint(); v = new TextDecoder().decode(b.subarray(p, p + l3)); p += l3; } else if (f3 === 2) { v = new DataView(b.buffer, b.byteOffset + p, 4).getFloat32(0, true); p += 4; } else if (f3 === 3) { v = new DataView(b.buffer, b.byteOffset + p, 8).getFloat64(0, true); p += 8; }
            else if (f3 === 4 || f3 === 5) v = vint(); else if (f3 === 6) { const n = vint(); v = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f3 === 7) v = !!vint(); else salta(t3); } vals.push(v); }
        else if (f2 === 5 && t2 === 0) ext = vint(); else salta(t2);
      }
      for (const [a, e] of feats) {
        p = a; const tags = {}; let gx = null, gy = null;
        while (p < e) { const k3 = vint(), f3 = k3 >> 3, t3 = k3 & 7;
          if (f3 === 2 && t3 === 2) { const l = vint(), fi2 = p + l; while (p < fi2) { const ki = vint(), vi = vint(); tags[claus[ki]] = vals[vi]; } }
          else if (f3 === 4 && t3 === 2) { const l = vint(), fi2 = p + l; const cmd = vint(); if ((cmd & 7) === 1) { const zz = n => (n >> 1) ^ -(n & 1); gx = zz(vint()); gy = zz(vint()); } p = fi2; }
          else salta(t3); }
        if (gx == null) continue;
        const n = 2 ** z, lon = (x + gx / ext) / n * 360 - 180, yy = (y + gy / ext) / n, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) / RAD;
        out.push({lat, lon, ...tags});
      }
      p = fi;
    }
    return out;
  }
  // ---------- Antenes al voltant de la ruta ----------
  async function antenes(pts, marge = 12000, prog) {
    let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
    const dl = marge / 110540, dn = marge / (111320 * Math.cos((s + n) / 2 * RAD)); s -= dl; n += dl; w -= dn; e += dn;
    const T = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), U = (lat, z) => { const q = Math.sin(lat * RAD); return Math.floor((0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)) * 2 ** z); };
    const tl = []; for (let x = T(w, ZC); x <= T(e, ZC); x++) for (let y = U(n, ZC); y <= U(s, ZC); y++) tl.push([x, y]);
    if (tl.length > 160) throw new Error("Zona massa gran per calcular la cobertura");
    const cel = []; let fet = 0;
    for (let i = 0; i < tl.length; i += 6) {
      const r = await Promise.all(tl.slice(i, i + 6).map(([x, y]) => tesela(ZC, x, y).then(b => b ? mvtPunts(b, ZC, x, y) : []).catch(() => [])));
      r.forEach(a => cel.push(...a)); fet += r.length; prog && prog(fet, tl.length);
    }
    // agrupa cel·les per emplaçament (~150 m)
    const llocs = [];
    for (const c of cel) {
      let l = llocs.find(q => Math.abs(q.lat - c.lat) < .0014 && Math.abs(q.lon - c.lon) < .0019);
      if (!l) { l = {lat: c.lat, lon: c.lon, radios: new Set(), ops: new Set(), abast: 0, mostres: 0}; llocs.push(l); }
      l.radios.add(c.radio); const op = OPS[c.mcc + "-" + c.net]; if (op) l.ops.add(op); l.abast = Math.max(l.abast, +c.range || 0); l.mostres += +c.samples || 0;
    }
    return llocs.map(l => ({...l, radios: [...l.radios], ops: [...l.ops]}));
  }
  // ---------- Estimació al llarg del track ----------
  // retorna {mostres:[{m,lat,lon,estat:0 sense|1 possible|2 bona, lloc}], pct, trams sense cobertura, llocs}
  async function calcula(an, llocs, prog) {
    const pts = an.pts, tot = an.total, pas = Math.max(150, tot / 140), mostres = [];
    for (let m = 0, k = 0; m <= tot; m += pas, k++) {
      const p = motor.puntA(pts, m), prop = llocs.map(l => ({l, d: hav(p[0], p[1], l.lat, l.lon)})).filter(x => x.d < 25000).sort((a, b) => a.d - b.d).slice(0, 8);
      let estat = 0, lloc = null;
      for (const {l, d} of prop) {
        if (d < 1200) { estat = 2; lloc = l; break; }
        const abast = Math.max(6000, Math.min(25000, (l.abast || 3000) * 3));
        if (d > abast) continue;
        const v = await dem.visio([p[0], p[1]], [l.lat, l.lon], 1.7, 30, Math.min(40, Math.ceil(d / 400)));
        if (v) { estat = d < 9000 ? 2 : 1; lloc = l; break; }
        if (d < 3000 && estat < 1) { estat = 1; lloc = l; }
      }
      mostres.push({m, lat: p[0], lon: p[1], estat, lloc});
      if (prog && k % 8 === 0) prog(m, tot);
    }
    let amb = 0; const trams = []; let cur = null;
    mostres.forEach((s, i) => { if (s.estat) amb++; if (!s.estat) { if (!cur) cur = {m0: s.m, m1: s.m}; cur.m1 = s.m; } else if (cur) { trams.push(cur); cur = null; } });
    if (cur) trams.push(cur);
    const wp = m => an.wpts.reduce((b, w) => Math.abs(w.m - m) < Math.abs(b.m - m) ? w : b, an.wpts[0]);
    return {ts: Date.now(), mostres: mostres.map(s => ({m: s.m, lat: s.lat, lon: s.lon, e: s.estat})), pct: Math.round(amb / mostres.length * 100),
      trams: trams.filter(t => t.m1 - t.m0 >= 400).map(t => ({...t, de: wp(t.m0).codi, a: wp(t.m1).codi})),
      punts: an.wpts.map(w => { const s = mostres.reduce((b, x) => Math.abs(x.m - w.m) < Math.abs(b.m - w.m) ? x : b, mostres[0]); return {id: w.id, codi: w.codi, e: s.estat}; }),
      llocs: llocs.filter(l => an.pts.some((p, i) => i % 10 === 0 && hav(p[0], p[1], l.lat, l.lon) < 15000)).slice(0, 120).map(l => ({lat: l.lat, lon: l.lon, radios: l.radios, ops: l.ops}))};
  }
  // punt més proper amb cobertura (per a la pantalla 112)
  function mesProper(res, lat, lon) {
    let b = null; for (const s of res.mostres || []) if (s.e) { const d = hav(lat, lon, s.lat, s.lon); if (!b || d < b.d) b = {...s, d}; } return b;
  }
  const aCatalunya = (lat, lon) => lat > 40.5 && lat < 42.9 && lon > 0.15 && lon < 3.35;
  // capa WMS oficial del 112 a Catalunya (tesel·la EPSG:3857)
  const wmsCat = (z, x, y) => { const E = 20037508.342789244, s = 2 * E / 2 ** z; return `https://sig.gencat.cat/ows/wms?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=TELCO_COBERTURA_112&STYLES=&SRS=EPSG:3857&FORMAT=image/png&TRANSPARENT=true&WIDTH=256&HEIGHT=256&BBOX=${-E + x * s},${E - (y + 1) * s},${-E + (x + 1) * s},${E - y * s}`; };
  return {_cap: capcalera, _id: tileId, _busca: busca, antenes, calcula, mesProper, aCatalunya, wmsCat, OPS, _tesela: tesela, _mvt: mvtPunts};
})();
