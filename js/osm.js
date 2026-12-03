// Fita · dades obertes al voltant de la ruta (cal cobertura una vegada; després queden desades amb la ruta).
// - OpenStreetMap (Overpass): cims, colls, refugis, fonts, miradors, pobles i accessos amb vehicle (carreteres i pistes).
// - Viquipèdia: articles geolocalitzats a prop dels punts, per preparar la interpretació.
// - Open-Meteo Elevation (Copernicus GLO-90): cota quan el GPX no en porta.
"use strict";
const osm = (() => {
  // Private.coffee permet expressament l'ús comercial (demana una donació); el servidor públic principal (overpass-api.de)
  // és per a ús lleuger no comercial: en ús professional només s'hi recorre si els altres fallen
  const SERVIDORS = ["https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter"];
  async function overpass(q) {
    let err;
    for (const s of (metno.personal() ? [SERVIDORS[2], SERVIDORS[0], SERVIDORS[1]] : SERVIDORS)) {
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
    : (t.tourism === "alpine_hut" || t.tourism === "wilderness_hut" || t.amenity === "shelter") ? "refugi" : t.tourism === "viewpoint" ? "mirador" : t.place ? "poble"
    : t.geological === "palaeontological_site" ? "paleo" : /^(archaeological_site|tomb|menhir|dolmen)$/.test(t.historic || "") || t.site_type === "megalith" ? "arqueo"
    : /^(castle|ruins|monument|memorial|church|monastery|tower|bridge|mine|wayside_cross|wayside_shrine|charcoal_pile|milestone|boundary_stone)$/.test(t.historic || "") || (t.amenity === "place_of_worship" && t.name) ? "historia"
    : t.natural === "cave_entrance" ? "cova" : t.natural === "tree" && t.name ? "arbre" : t.natural === "waterfall" || t.waterway === "waterfall" ? "salt" : null;
  const SAC = {hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3, alpine_hiking: 4, demanding_alpine_hiking: 5, difficult_alpine_hiking: 6};
  // codis de via: 0 carretera, 1 carrer o camí asfaltat, 2 pista, 3 sender, 4 escales
  const viaDe = h => /^(primary|secondary|tertiary|trunk)(_link)?$/.test(h) ? 0 : /^(unclassified|residential|service|living_street|road)$/.test(h) ? 1 : h === "track" ? 2 : /^(path|footway|bridleway|cycleway|pedestrian)$/.test(h) ? 3 : h === "steps" ? 4 : -1;
  const nomL = (t, lang) => t["name:" + lang] || t.name || t["name:ca"] || t["name:es"] || "";
  // Tot en una consulta: llocs d'interès, patrimoni, xarxa de camins i vies (per als plans B), espais protegits i serveis d'emergència
  async function enriqueix(totsPts, lang = "ca") {
    const bb = caixa(totsPts, 1500), bbA = caixa(totsPts, 3000), bbS = caixa(totsPts, 15000);
    const q = `[out:json][timeout:90];(
      node["natural"~"^(peak|saddle|spring|cave_entrance|waterfall)$"](${bb});node["natural"="tree"]["name"](${bb});node["mountain_pass"="yes"](${bb});node["amenity"~"^(drinking_water|shelter)$"](${bb});
      node["tourism"~"^(alpine_hut|wilderness_hut|viewpoint)$"](${bb});way["tourism"~"^(alpine_hut|wilderness_hut)$"](${bb});node["place"~"^(village|hamlet|town|isolated_dwelling)$"](${bb});
      nwr["historic"](${bb});nwr["geological"="palaeontological_site"](${bb});node["amenity"="place_of_worship"]["name"](${bb});
    );out center tags;
    way["highway"~"^(primary|secondary|tertiary|unclassified|residential|service|track|path|footway|bridleway|steps)$"](${bbA});out geom tags;
    nwr["boundary"="protected_area"](${bb});out tags center;nwr["leisure"="nature_reserve"](${bb});out tags center;
    nwr["amenity"~"^(hospital|clinic|doctors|pharmacy|police)$"](${bbS});out center tags;nwr["emergency"~"^(ambulance_station|mountain_rescue)$"](${bbS});out center tags;`;
    const j = await overpass(q), pois = [], accessos = [], xarxa = [], protegits = [], serveis = [], senders = [];
    try {
      const pas = Math.max(1, Math.floor(totsPts.length / 120)), linia = totsPts.filter((p, i) => i % pas === 0).map(p => p[0].toFixed(5) + "," + p[1].toFixed(5)).join(",");
      const r = await overpass(`[out:json][timeout:40];way(around:25,${linia})["highway"];rel(bw)["route"~"^(hiking|foot)$"];out tags;`);
      for (const el of r.elements || []) { const tg = el.tags || {}; senders.push({nom: nomL(tg, lang) || tg.ref || "", ref: tg.ref || "", xarxa: tg.network || "", operador: tg.operator || "", marca: tg["osmc:symbol"] || "", web: tg.website || ""}); }
    } catch (e) {}
    for (const el of j.elements || []) {
      const t = el.tags || {}, lat = el.lat ?? (el.center && el.center.lat), lon = el.lon ?? (el.center && el.center.lon);
      if (el.type === "way" && t.highway && el.geometry) {
        const v = viaDe(t.highway); if (v < 0) continue;
        const sac = SAC[t.sac_scale] || 0;
        xarxa.push({v, sac, n: t.name || t.ref || "", vis: t.trail_visibility || "", g: el.geometry.map(p => [+p.lat.toFixed(6), +p.lon.toFixed(6)])});
        if (v <= 1 || (v === 2 && !/^(grade4|grade5)$/.test(t.tracktype || ""))) { const g = el.geometry; for (let i = 0; i < g.length; i += Math.max(1, Math.floor(g.length / 12))) accessos.push({lat: g[i].lat, lon: g[i].lon, tipus: v === 2 ? "pista" : "carretera", nom: t.name || t.ref || ""}); }
        continue;
      }
      if (t.boundary === "protected_area" || t.leisure === "nature_reserve") { if (t.name) protegits.push({nom: nomL(t, lang), classe: t.protect_class || "", tipus: t.protection_title || t.designation || (t.leisure === "nature_reserve" ? "reserva natural" : ""), web: t.website || t.url || "", wikipedia: t.wikipedia || ""}); continue; }
      if (t.amenity && /^(hospital|clinic|doctors|pharmacy|police)$/.test(t.amenity) || t.emergency) { if (lat != null) serveis.push({tipus: t.emergency || t.amenity, nom: nomL(t, lang) || t.operator || "", tel: t.phone || t["contact:phone"] || t["emergency:phone"] || "", lat, lon, lloc: t["addr:city"] || ""}); continue; }
      const cat = catDe(t); if (!cat || lat == null) continue;
      pois.push({id: el.type + "/" + el.id, cat, lloc: t.place || "", nom: nomL(t, lang), lat, lon, ele: t.ele ? parseFloat(t.ele) : null, tel: t.phone || t["contact:phone"] || "", wikipedia: t.wikipedia || "", wikidata: t.wikidata || "",
        info: [t.description, t.inscription, t.heritage ? "patrimoni protegit" : "", t.start_date ? "(" + t.start_date + ")" : "", t.historic && t.historic !== "yes" ? t.historic.replace(/_/g, " ") : "", t.drinking_water === "no" ? "aigua no potable" : "", t.capacity ? "capacitat " + t.capacity : ""].filter(Boolean).join(" · ")});
    }
    for (const p of pois.filter(p => p.cat === "poble" && p.lloc !== "isolated_dwelling")) accessos.push({lat: p.lat, lon: p.lon, tipus: "poble", nom: p.nom});
    const vistos = new Set();
    return {pois, accessos, xarxa, senders, protegits: protegits.filter(p => !vistos.has(p.nom) && vistos.add(p.nom)), serveis, ts: Date.now(), lang, font: "© OpenStreetMap contributors (ODbL)"};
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
      if (!metno.ambOpenMeteo()) throw new Error("No s'han pogut obtenir les cotes");
      const r = await fetchT(`${metno.omBase("api")}elevation?${metno.omQ().slice(1)}&latitude=${lot.map(i => pts[i][0].toFixed(5)).join(",")}&longitude=${lot.map(i => pts[i][1].toFixed(5)).join(",")}`, 20000);
      if (!r.ok) throw new Error("No s'han pogut obtenir les cotes");
      const j = await r.json(); lot.forEach((i, n) => out[i][2] = j.elevation[n]);
    }
    for (let i = 0; i < out.length; i++) if (out[i][2] == null) { const a = Math.floor(i / pas) * pas, b = Math.min(out.length - 1, a + pas); out[i][2] = out[a][2] + ((out[b][2] ?? out[a][2]) - out[a][2]) * (i - a) / Math.max(1, b - a); }
    return out;
  }
  return {enriqueix, viquipedia, cotes, overpass};
})();
