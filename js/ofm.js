// Fita · camins i llocs d'OpenStreetMap a partir de les teselles vectorials d'OpenFreeMap (gratuïtes, sense clau, amb CORS).
// Es fa servir quan Overpass no respon o torna pocs camins: dona la xarxa per als plans B, A+ i C i els llocs (cims, colls, refugis, fonts, miradors, pobles).
// Lector propi del format Mapbox Vector Tile (protobuf), sense dependències.
"use strict";
const ofm = (() => {
  const Z = 14;
  // ---------- lector de protobuf / MVT ----------
  function capes(buf) {
    const u = new Uint8Array(buf), td = new TextDecoder(); let p = 0;
    const vint = () => { let r = 0, m = 1, b; do { b = u[p++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
    const salta = w => { if (w === 0) vint(); else if (w === 1) p += 8; else if (w === 2) p += vint(); else if (w === 5) p += 4; };
    const str = n => { const s = td.decode(u.subarray(p, p + n)); p += n; return s; };
    const empaquetat = () => { const n = vint(), fi = p + n, o = []; while (p < fi) o.push(vint()); return o; };
    const out = [];
    while (p < u.length) {
      const k = vint(), f = k >> 3, w = k & 7;
      if (f !== 3 || w !== 2) { salta(w); continue; }
      const fi = p + vint(), L = {nom: "", claus: [], vals: [], feats: [], ext: 4096};
      while (p < fi) {
        const k2 = vint(), f2 = k2 >> 3, w2 = k2 & 7;
        if (f2 === 1) L.nom = str(vint());
        else if (f2 === 3) L.claus.push(str(vint()));
        else if (f2 === 5) L.ext = vint();
        else if (f2 === 4) { const f4 = p + vint(); let v = null; while (p < f4) { const k3 = vint(), f3 = k3 >> 3, w3 = k3 & 7; if (f3 === 1) v = str(vint()); else if (w3 === 0) { const r = vint(); v = f3 === 6 ? (r % 2 ? -(r + 1) / 2 : r / 2) : r; } else if (w3 === 1 && f3 === 3) { v = new DataView(u.buffer, u.byteOffset + p, 8).getFloat64(0, true); p += 8; } else if (w3 === 5 && f3 === 2) { v = new DataView(u.buffer, u.byteOffset + p, 4).getFloat32(0, true); p += 4; } else salta(w3); } L.vals.push(v); }
        else if (f2 === 2) { const f4 = p + vint(), F = {tags: [], tipus: 0, geom: []}; while (p < f4) { const k3 = vint(), f3 = k3 >> 3, w3 = k3 & 7; if (f3 === 2) F.tags = empaquetat(); else if (f3 === 3) F.tipus = vint(); else if (f3 === 4) F.geom = empaquetat(); else salta(w3); } L.feats.push(F); }
        else salta(w2);
      }
      out.push(L);
    }
    return out;
  }
  // geometria → llistes de punts (coordenades de tesella)
  function linies(g) {
    const out = []; let x = 0, y = 0, i = 0, cur = null; const zz = n => (n >>> 1) ^ -(n & 1);
    while (i < g.length) { const c = g[i++], cmd = c & 7, n = c >> 3;
      if (cmd === 7) { if (cur && cur.length) cur.push(cur[0]); continue; }
      for (let j = 0; j < n; j++) { x += zz(g[i++]); y += zz(g[i++]); if (cmd === 1) { cur = [[x, y]]; out.push(cur); } else cur.push([x, y]); } }
    return out;
  }
  const latlon = (tx, ty, ext, x, y) => { const n = 2 ** Z, X = (tx + x / ext) / n, Y = (ty + y / ext) / n; return [+(Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) * 180 / Math.PI).toFixed(6), +(X * 360 - 180).toFixed(6)]; };
  const tag = (L, F, k) => { const ki = L.claus.indexOf(k); if (ki < 0) return ""; for (let j = 0; j < F.tags.length; j += 2) if (F.tags[j] === ki) return L.vals[F.tags[j + 1]]; return ""; };
  // classe d'OpenMapTiles → tipus de via de Fita (0 carretera, 1 carretera local, 2 pista, 3 sender, 4 escales)
  const via = (cl, sub) => /^(motorway|trunk|primary|secondary|tertiary)$/.test(cl) ? 0 : /^(minor|service)$/.test(cl) ? 1 : cl === "track" ? 2 : cl === "path" ? (sub === "steps" ? 4 : 3) : -1;
  const catPoi = (cl, sub, nom) => { const s = (cl + " " + sub).toLowerCase(), n = (nom || "").toLowerCase();
    if (/alpine_hut|wilderness_hut|shelter/.test(s) || /^(refugi|refugio|refuge|hütte|rifugio|cabaña|cabana)\b/.test(n)) return "refugi";
    if (/spring|drinking_water|water_point/.test(s) || /^(font|fuente|fontaine|quelle)\b/.test(n)) return "font";
    if (/viewpoint/.test(s)) return "mirador"; return null; };
  async function tesela(url) { for (let k = 0; k < 2; k++) { try { const r = await fetch(url); if (r.ok) return await r.arrayBuffer(); if (r.status === 404) return null; } catch (e) {} } return null; }
  // camins i llocs dins d'un requadre {s, n, w, e}
  async function camins(bb, onPas) {
    const tj = await (await fetch("https://tiles.openfreemap.org/planet")).json(), tpl = tj.tiles[0];
    const tx = lon => Math.floor((lon + 180) / 360 * 2 ** Z), ty = lat => { const s = Math.sin(lat * Math.PI / 180); return Math.floor((.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** Z); };
    const T = []; for (let x = tx(bb.w); x <= tx(bb.e); x++) for (let y = ty(bb.n); y <= ty(bb.s); y++) T.push([x, y]);
    if (T.length > 160) throw new Error("massa teselles");
    const xarxa = [], pois = [], accessos = []; let fet = 0, i = 0;
    const treball = async () => { while (i < T.length) { const [x, y] = T[i++], b = await tesela(tpl.replace("{z}", Z).replace("{x}", x).replace("{y}", y)); fet++; onPas && onPas(fet, T.length); if (!b) continue;
      for (const L of capes(b)) {
        if (L.nom === "transportation") for (const F of L.feats) { if (F.tipus !== 2) continue; const v = via(String(tag(L, F, "class")), String(tag(L, F, "subclass"))); if (v < 0) continue;
          for (const ln of linies(F.geom)) { const g = ln.map(([a, c]) => latlon(x, y, L.ext, a, c)); if (g.length < 2) continue; xarxa.push({v, sac: 0, n: "", vis: "", g});
            if (v <= 1) for (let k = 0; k < g.length; k += Math.max(1, Math.floor(g.length / 6))) accessos.push({lat: g[k][0], lon: g[k][1], tipus: "carretera", nom: ""}); } }
        else if (L.nom === "mountain_peak" || L.nom === "poi" || L.nom === "place") for (const F of L.feats) { if (F.tipus !== 1) continue;
          const cl = String(tag(L, F, "class")), sub = String(tag(L, F, "subclass")), nom = String(tag(L, F, "name") || "");
          const cat = L.nom === "mountain_peak" ? (/saddle/.test(cl) ? "coll" : /peak|volcano/.test(cl) ? "cim" : null) : L.nom === "place" ? (/^(village|hamlet|town|city)$/.test(cl) ? "poble" : null) : catPoi(cl, sub, nom);
          if (!cat) continue;
          for (const ln of linies(F.geom)) { const [la, lo] = latlon(x, y, L.ext, ln[0][0], ln[0][1]); if (la < bb.s || la > bb.n || lo < bb.w || lo > bb.e) continue;
            pois.push({id: "ofm/" + cat + "/" + la + "," + lo, cat, lloc: cat === "poble" ? cl : "", nom, lat: la, lon: lo, ele: +tag(L, F, "ele") || null, tel: "", wikipedia: "", wikidata: String(tag(L, F, "wikidata") || ""), info: ""}); } }
      } } };
    await Promise.all([treball(), treball(), treball(), treball()]);
    const vistos = new Set(), unics = pois.filter(q => { const k = q.cat + q.nom + q.lat.toFixed(3) + q.lon.toFixed(3); return !vistos.has(k) && vistos.add(k); });
    for (const q of unics.filter(q => q.cat === "poble")) accessos.push({lat: q.lat, lon: q.lon, tipus: "poble", nom: q.nom});
    return {xarxa, pois: unics, accessos};
  }
  return {camins, capes, linies};
})();
