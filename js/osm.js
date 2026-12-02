// Fita · dades obertes al voltant de la ruta (cal cobertura una vegada; després queden desades amb la ruta).
// - OpenStreetMap (Overpass): cims, colls, refugis, fonts, miradors, pobles i accessos amb vehicle (carreteres i pistes).
// - Viquipèdia: articles geolocalitzats a prop dels punts, per preparar la interpretació.
// - Open-Meteo Elevation (Copernicus GLO-90): cota quan el GPX no en porta.
"use strict";
const osm = (() => {
  const SERVIDORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
  async function overpass(q) {
    let err;
    for (const s of SERVIDORS) {
      try { const r = await fetchT(s, 60000, {method: "POST", body: "data=" + encodeURIComponent(q), headers: {"Content-Type": "application/x-www-form-urlencoded"}}); if (r.ok) return await r.json(); err = new Error("Overpass " + r.status); }
      catch (e) { err = e; }
    }
    throw err || new Error("Overpass no respon");
  }
  function caixa(pts, marge = 1500) {
    let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
    const dl = marge / 110540, dn = marge / (111320 * Math.cos((s + n) / 2 * RAD));
    return [s - dl, w - dn, n + dl, e + dn].map(v => v.toFixed(5)).join(",");
  }
  const catDe = t => t.natural === "peak" ? "cim" : t.natural === "saddle" || t.mountain_pass === "yes" ? "coll" : (t.natural === "spring" || t.amenity === "drinking_water") ? "font"
    : (t.tourism === "alpine_hut" || t.tourism === "wilderness_hut" || t.amenity === "shelter") ? "refugi" : t.tourism === "viewpoint" ? "mirador" : t.place ? "poble" : null;
  // Tot en una consulta: punts d'interès i vies amb vehicle (geometria simplificada a nodes)
  async function enriqueix(totsPts) {
    const bb = caixa(totsPts, 1500), bbA = caixa(totsPts, 2600);
    const q = `[out:json][timeout:50];(
      node["natural"~"^(peak|saddle|spring|cave_entrance)$"](${bb});node["mountain_pass"="yes"](${bb});node["amenity"~"^(drinking_water|shelter)$"](${bb});
      node["tourism"~"^(alpine_hut|wilderness_hut|viewpoint)$"](${bb});way["tourism"~"^(alpine_hut|wilderness_hut)$"](${bb});node["place"~"^(village|hamlet|town|isolated_dwelling)$"](${bb});
    );out center tags;
    way["highway"~"^(primary|secondary|tertiary|unclassified|residential|service|track)$"](${bbA});out geom tags;`;
    const j = await overpass(q), pois = [], accessos = [];
    for (const el of j.elements || []) {
      const t = el.tags || {};
      if (el.type === "way" && t.highway) {
        if (!el.geometry) continue;
        const tipus = t.highway === "track" ? "pista" : "carretera";
        if (tipus === "pista" && /^(grade4|grade5)$/.test(t.tracktype || "")) continue;
        const g = el.geometry; for (let i = 0; i < g.length; i += Math.max(1, Math.floor(g.length / 12))) accessos.push({lat: g[i].lat, lon: g[i].lon, tipus, nom: t.name || t.ref || ""});
        continue;
      }
      const cat = catDe(t); if (!cat) continue;
      const lat = el.lat ?? (el.center && el.center.lat), lon = el.lon ?? (el.center && el.center.lon); if (lat == null) continue;
      pois.push({id: el.type + "/" + el.id, cat, nom: t.name || t["name:ca"] || t["name:es"] || "", lat, lon, ele: t.ele ? parseFloat(t.ele) : null, info: [t.description, t.drinking_water === "no" ? "aigua no potable" : "", t.capacity ? "capacitat " + t.capacity : ""].filter(Boolean).join(" · ")});
    }
    // poblacions també compten com a accés amb vehicle
    for (const p of pois.filter(p => p.cat === "poble")) accessos.push({lat: p.lat, lon: p.lon, tipus: "poble", nom: p.nom});
    return {pois, accessos, ts: Date.now(), font: "© OpenStreetMap contributors (ODbL)"};
  }
  // Articles de la Viquipèdia a prop dels punts (idioma ca). Una consulta per zona de ≤ 9 km (pocs accessos a l'API).
  async function viquipedia(punts, lang = "ca") {
    if (!punts.length) return [];
    let s = 90, n = -90, w = 180, e = -180; for (const p of punts) { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); }
    const dl = .012, dn = .016; s -= dl; n += dl; w -= dn; e += dn;
    const pasLa = 0.08, pasLo = 0.1, vistos = new Map();
    for (let la = s; la < n; la += pasLa) for (let lo = w; lo < e; lo += pasLo) {
      if (vistos.size > 60) break;
      const bb = `${Math.min(n, la + pasLa).toFixed(4)}|${lo.toFixed(4)}|${la.toFixed(4)}|${Math.min(e, lo + pasLo).toFixed(4)}`;
      try { const r = await fetchT(`https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gsbbox=${bb}&gslimit=40&format=json&origin=*`, 15000); if (!r.ok) continue; const j = await r.json();
        for (const g of (j.query && j.query.geosearch) || []) if (punts.some(p => hav(p.lat, p.lon, g.lat, g.lon) < 1500)) vistos.set(g.pageid, {id: g.pageid, titol: g.title, lat: g.lat, lon: g.lon}); } catch (er) {}
    }
    const ids = [...vistos.keys()].slice(0, 20);
    if (ids.length) {
      try { const r = await fetchT(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exlimit=20&pageids=${ids.join("|")}&format=json&origin=*`, 20000);
        const j = await r.json(); for (const id of ids) { const pg = j.query && j.query.pages && j.query.pages[id]; if (pg && pg.extract) vistos.get(id).text = pg.extract.split(/(?<=\.)\s/).slice(0, 4).join(" ").slice(0, 700); } } catch (er) {}
    }
    return [...vistos.values()].filter(v => v.text).map(v => ({...v, url: `https://${lang}.wikipedia.org/?curid=${v.id}`, lang}));
  }
  // Cota del model Copernicus GLO-90 per als punts que no en tenen (lots de 100)
  async function cotes(pts) {
    const out = pts.map(p => p.slice()), pas = Math.max(1, Math.ceil(pts.length / 1500)), idx = [];
    for (let i = 0; i < pts.length; i += pas) idx.push(i);
    if (idx[idx.length - 1] !== pts.length - 1) idx.push(pts.length - 1);
    for (let k = 0; k < idx.length; k += 100) {
      const lot = idx.slice(k, k + 100);
      const r = await fetchT(`https://api.open-meteo.com/v1/elevation?latitude=${lot.map(i => pts[i][0].toFixed(5)).join(",")}&longitude=${lot.map(i => pts[i][1].toFixed(5)).join(",")}`, 20000);
      if (!r.ok) throw new Error("No s'han pogut obtenir les cotes");
      const j = await r.json(); lot.forEach((i, n) => out[i][2] = j.elevation[n]);
    }
    for (let i = 0; i < out.length; i++) if (out[i][2] == null) { const a = Math.floor(i / pas) * pas, b = Math.min(out.length - 1, a + pas); out[i][2] = out[a][2] + ((out[b][2] ?? out[a][2]) - out[a][2]) * (i - a) / Math.max(1, b - a); }
    return out;
  }
  return {enriqueix, viquipedia, cotes};
})();
