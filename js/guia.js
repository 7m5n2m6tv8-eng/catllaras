// Fita · guia d'interpretació de la ruta: què explicar al grup a cada punt i per temes.
// Fonts obertes, en l'idioma de l'app: Viquipèdia/Wikipedia (articles geolocalitzats i cerques per tema),
// iNaturalist (espècies de flora i fauna observades a prop, grau de recerca), OpenStreetMap (patrimoni, jaciments,
// coves, arbres monumentals, salts d'aigua) i espais protegits. Es desa amb la ruta i es consulta sense cobertura.
"use strict";
const guia = (() => {
  const TEMES = ["historia", "llegendes", "arqueologia", "paleontologia", "geologia", "flora", "fauna", "natura"];
  // paraules per classificar articles (tots els idiomes)
  const KW = {
    llegendes: /llegend|leyend|légende|legend|sage\b|mite\b|mito\b|mythe|bruix|brujas|sorcière|hexe|encantad|dimoni|demonio|diable|teufel|drac\b|dragón|dragon|tresor|tesoro/i,
    arqueologia: /arqueol|archéol|archäolog|archaeolog|dolmen|menhir|megal|neol[ií]t|néolith|bronze|bronce|ibèric|ibéric|ibère|roman[ao]? |romain|römisch|roman villa|vil·la romana|villa romana|jaciment|yacimiento|necr[oò]pol|poblat|castro/i,
    paleontologia: /paleont|palaeont|fòssil|fósil|fossil|dinosaure|dinosaurio|dinosaur|ammon|icnit|icnita|trilob|juràssic|jurásico|jurassique|jura\b|cretaci|cretácico|crétacé|kreide/i,
    geologia: /geolog|géolog|calcàri|calcár|calcaire|kalk|granit|conglomer|karst|càrstic|kárstic|plegament|pliegue|anticlinal|falla\b|faille|verwerfung|glacera|glaciar|glacier|gletscher|erosi|mineral|mina\b|mines\b|minería|carbó|carbón/i,
    historia: /castell|castillo|château|burg\b|castle|esglési|iglesi|église|kirche|church|ermit|monest|monaster|abbaye|kloster|abbey|segle|siglo|siècle|jahrhundert|century|guerra|war\b|krieg|medieval|edat mitjana|edad media|moyen âge|mittelalter|middle ages|pont\b|puente|torre|tower|fàbrica|fábrica|usine|colònia|colonia|ferrocarril|tren|gaudí/i,
    natura: /parc natural|parque natural|parc naturel|naturpark|natural park|reserva|réserve|reservat|espai natural|espacio natural|xarxa natura|red natura|natura 2000|protegit|protegido|protégé|geschützt|protected/i
  };
  const KW_CERCA = {
    ca: {llegendes: "llegenda", arqueologia: "jaciment arqueològic", paleontologia: "fòssils", geologia: "geologia", historia: "història"},
    es: {llegendes: "leyenda", arqueologia: "yacimiento arqueológico", paleontologia: "fósiles", geologia: "geología", historia: "historia"},
    fr: {llegendes: "légende", arqueologia: "site archéologique", paleontologia: "fossiles", geologia: "géologie", historia: "histoire"},
    de: {llegendes: "Sage", arqueologia: "archäologische Fundstätte", paleontologia: "Fossilien", geologia: "Geologie", historia: "Geschichte"},
    en: {llegendes: "legend", arqueologia: "archaeological site", paleontologia: "fossils", geologia: "geology", historia: "history"}};
  const classifica = (t, x) => { const s = t + " " + x; for (const k of ["paleontologia", "arqueologia", "llegendes", "natura", "geologia", "historia"]) if (KW[k].test(s)) return k; return "historia"; };
  const frases = (s, n = 4) => (s || "").replace(/\s*\([^)]{0,80}\)/g, "").split(/(?<=[.!?])\s+/).slice(0, n).join(" ").slice(0, 800);

  async function wikiJSON(lang, q) { const r = await fetchT(`https://${lang}.wikipedia.org/w/api.php?${q}&format=json&origin=*`, 20000); if (!r.ok) throw new Error("Wikipedia " + r.status); return r.json(); }
  async function extractes(lang, ids) {
    const out = {}; for (let i = 0; i < ids.length; i += 20) { const j = await wikiJSON(lang, `action=query&prop=extracts|coordinates|pageimages&exintro=1&explaintext=1&exlimit=20&piprop=thumbnail&pithumbsize=240&pageids=${ids.slice(i, i + 20).join("|")}`); Object.assign(out, (j.query && j.query.pages) || {}); }
    return out;
  }
  async function inat(lat, lon, radi, lang, taxa) {
    const loc = {ca: "ca", es: "es", fr: "fr", de: "de", en: "en"}[lang] || "es";
    const r = await fetchT(`https://api.inaturalist.org/v1/observations/species_counts?lat=${lat.toFixed(4)}&lng=${lon.toFixed(4)}&radius=${radi}&quality_grade=research&iconic_taxa=${taxa}&locale=${loc}&per_page=14`, 20000);
    if (!r.ok) throw new Error("iNaturalist " + r.status); return (await r.json()).results || [];
  }
  const llenguaLocal = p => { const la = p.lat, lo = p.lon; if (la > 40.5 && la < 42.9 && lo > 0.15 && lo < 3.35) return "ca"; if (la > 42.85 && lo > -1.8 && lo < 8.3 && la < 51.1) return "fr"; if (la > 36.6 && la < 47.1 && lo > 6.6 && lo < 18.6) return "it"; if (la > 47.2 && lo > 5.8 && lo < 17) return "de"; if (lo < -6.2 && la < 42.2) return "pt"; return "es"; };
  async function geoWiki(punts, lang) {
    let s = 90, n = -90, w = 180, e = -180; for (const p of punts) { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); }
    const geo = new Map(); s -= .015; n += .015; w -= .02; e += .02;
    for (let la = s; la < n; la += .085) for (let lo = w; lo < e; lo += .11) { const j = await wikiJSON(lang, `action=query&list=geosearch&gsbbox=${Math.min(n, la + .085).toFixed(4)}|${lo.toFixed(4)}|${la.toFixed(4)}|${Math.min(e, lo + .11).toFixed(4)}&gslimit=50`); for (const g of (j.query && j.query.geosearch) || []) if (punts.some(p => hav(p.lat, p.lon, g.lat, g.lon) < 2500)) geo.set(g.pageid, g); }
    const ex = await extractes(lang, [...geo.keys()].slice(0, 40)), out = [];
    for (const [id, g] of geo) { const pg = ex[id]; if (pg && pg.extract && pg.extract.length > 60) out.push({titol: pg.title, text: frases(pg.extract), lat: g.lat, lon: g.lon, font: "Wikipedia", url: `https://${lang}.wikipedia.org/?curid=${id}`, foto: pg.thumbnail && pg.thumbnail.source}); }
    return out;
  }
  // Wikidata (SPARQL): tot el que té coordenades a prop de la ruta, amb el tipus, la descripció, la data, la protecció i la imatge
  async function wikidata(punts, lang) {
    const centres = []; for (const p of punts) if (!centres.some(c => hav(c.lat, c.lon, p.lat, p.lon) < 3500)) centres.push(p);
    const items = new Map();
    for (const c of centres.slice(0, 8)) {
      const q = `SELECT ?item ?itemLabel ?itemDescription ?tipusLabel ?img ?inici ?patLabel ?coord WHERE { SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${c.lon.toFixed(5)} ${c.lat.toFixed(5)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "2.5" . } ?item wdt:P31 ?tipus . OPTIONAL{?item wdt:P18 ?img} OPTIONAL{?item wdt:P571 ?inici} OPTIONAL{?item wdt:P1435 ?pat} SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},es,ca,fr,de,it,en". } } LIMIT 400`;
      const r = await fetchT("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), 30000, {headers: {Accept: "application/sparql-results+json"}}); if (!r.ok) continue;
      for (const b of (await r.json()).results.bindings) {
        const id = b.item.value, it = items.get(id) || {titol: b.itemLabel && b.itemLabel.value, desc: b.itemDescription ? b.itemDescription.value : "", tipus: new Set(), pat: new Set(), img: null, inici: null, coord: b.coord.value};
        if (b.tipusLabel) it.tipus.add(b.tipusLabel.value); if (b.patLabel) it.pat.add(b.patLabel.value); if (b.img) it.img = b.img.value; if (b.inici) it.inici = b.inici.value.slice(0, 5).replace(/^-/, "−").replace(/^\+/, "");
        items.set(id, it);
      }
    }
    const out = [];
    for (const [id, it] of items) {
      if (!it.titol || /^Q\d+$/.test(it.titol)) continue;
      const tps = [...it.tipus].join(", "), txt = [it.desc, tps, it.pat.size ? [...it.pat].join(", ") : "", it.inici ? "(" + it.inici + ")" : ""].filter(Boolean).join(" · ");
      if (/^(municipi|municipio|commune|gemeinde|municipality|comune|human settlement|entitat de població|entidad|nucli|núcleo|barri|calle|carrer|street|road|carretera|corrent d'aigua|curso de agua|river|riu|río|ruisseau|bach)/i.test(tps)) continue;
      let tema = classifica(it.titol, txt); if (/montanya|montaña|montagne|mountain|berg|cim|pico|sierra|serra|massís|macizo|collad|coll\b|col\b|vall|valle|vallée|tal\b|àrea protegida|área protegida|protected|réserve|reserva|parc|parque|park|bosc|bosque|forêt|wald|forest|llac|lago|lac|see\b|lake|salt|cascada|cascade|wasserfall|waterfall/i.test(tps) && !["arqueologia", "paleontologia", "llegendes"].includes(tema) && !/castell|castillo|château|burg|castle|esglési|iglesia|église|kirche|church|ermita|monest|monaster|refugi|refugio|hut|hütte|refuge|fàbrica|fábrica|mina|mine/i.test(tps)) tema = /cova|cueva|grotte|höhle|cave/i.test(tps) ? "geologia" : "natura";
      const m = it.coord.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
      out.push({tema, titol: it.titol, text: txt, lat: m ? +m[2] : null, lon: m ? +m[1] : null, font: "Wikidata", url: "https://www.wikidata.org/wiki/" + id.split("/").pop(), foto: it.img ? it.img.replace("http://", "https://") + "?width=240" : null});
    }
    return out;
  }
  // Macrostrat: unitat geològica a sota de cada punt (litologia, edat i descripció del mapa geològic oficial)
  async function geologia(punts) {
    const vistos = new Map();
    for (const p of punts.filter((x, i) => i % Math.max(1, Math.ceil(punts.length / 14)) === 0)) {
      try { const r = await fetchT(`https://macrostrat.org/api/v2/geologic_units/map?lat=${p.lat.toFixed(5)}&lng=${p.lon.toFixed(5)}&scale=large`, 15000); if (!r.ok) continue;
        const d = (((await r.json()).success || {}).data || [])[0]; if (!d) continue;
        const k = d.map_id; if (!vistos.has(k)) vistos.set(k, {d, punts: []}); vistos.get(k).punts.push(p); } catch (e) {}
    }
    return [...vistos.values()].map(({d, punts: ps}) => ({titol: (d.name || "") + (d.best_int_name ? " · " + d.best_int_name : ""), text: [(() => { const [loc, en] = String(d.descrip || "").split(/English:/i); return (LANG === "ca" || !en ? loc : en).trim(); })(), d.lith, d.b_age ? Math.round(d.b_age) + "–" + Math.round(d.t_age) + " Ma" : ""].filter(Boolean).join(" · ").slice(0, 600), lat: ps[0].lat, lon: ps[0].lon, font: "Macrostrat", url: "https://macrostrat.org/map/#/z=13/x=" + ps[0].lon + "/y=" + ps[0].lat, punts: ps.map(x => x.codi).filter(Boolean)}));
  }
  // Recull tot el material d'interpretació. punts: [{id,codi,lat,lon}], osmD: dades d'enriqueix
  async function recull(ruta, punts, osmD, lang, onPas = () => {}) {
    const temes = Object.fromEntries(TEMES.map(k => [k, []])), fonts = new Set(), vist = new Set();
    const afegeix = (tema, it) => { const k = (it.titol || "").toLowerCase(); if (!k || vist.has(k)) return; vist.add(k); temes[tema].push(it); };
    // 1) OpenStreetMap: patrimoni, jaciments, coves, arbres, salts
    for (const p of (osmD && osmD.pois) || []) {
      const tema = {historia: "historia", arqueo: "arqueologia", paleo: "paleontologia", cova: "geologia", arbre: "flora", salt: "geologia"}[p.cat]; if (!tema || !p.nom) continue;
      afegeix(tema, {titol: p.nom, text: p.info || "", lat: p.lat, lon: p.lon, font: "OpenStreetMap", url: p.wikipedia ? `https://${p.wikipedia.split(":")[0]}.wikipedia.org/wiki/${encodeURIComponent(p.wikipedia.split(":").slice(1).join(":"))}` : ""}); fonts.add("OpenStreetMap");
    }
    for (const e of (osmD && osmD.protegits) || []) afegeix("natura", {titol: e.nom, text: [e.tipus, e.classe ? "IUCN " + e.classe : ""].filter(Boolean).join(" · "), font: "OpenStreetMap", url: e.web || ""});
    // 2) Wikipedia: articles geolocalitzats a la zona
    try {
      let s = 90, n = -90, w = 180, e = -180; for (const p of punts) { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); }
      s -= .015; n += .015; w -= .02; e += .02; const geo = new Map();
      for (let la = s; la < n; la += .085) for (let lo = w; lo < e; lo += .11) {
        const j = await wikiJSON(lang, `action=query&list=geosearch&gsbbox=${Math.min(n, la + .085).toFixed(4)}|${lo.toFixed(4)}|${la.toFixed(4)}|${Math.min(e, lo + .11).toFixed(4)}&gslimit=50`);
        for (const g of (j.query && j.query.geosearch) || []) if (punts.some(p => hav(p.lat, p.lon, g.lat, g.lon) < 2500)) geo.set(g.pageid, g);
        if (geo.size > 60) break;
      }
      onPas("Wikipedia: " + geo.size);
      const ex = await extractes(lang, [...geo.keys()].slice(0, 60));
      for (const [id, g] of geo) { const pg = ex[id]; if (!pg || !pg.extract || pg.extract.length < 60) continue; afegeix(classifica(pg.title, pg.extract), {titol: pg.title, text: frases(pg.extract), lat: g.lat, lon: g.lon, font: "Wikipedia", url: `https://${lang}.wikipedia.org/?curid=${id}`, foto: pg.thumbnail && pg.thumbnail.source}); }
      fonts.add("Wikipedia");
    } catch (er) { onPas("Wikipedia: —"); }
    // 2b) Wikidata: patrimoni, jaciments, coves, castells, esglésies, espais protegits… (tipus, data, protecció i imatge)
    try { const wd = await wikidata(punts, lang); wd.forEach(x => afegeix(x.tema, x)); if (wd.length) fonts.add("Wikidata"); onPas("Wikidata: " + wd.length); } catch (er) {}
    // 2c) Geologia real de cada punt (Macrostrat, a partir dels mapes geològics oficials)
    try { const gg = await geologia(punts); gg.forEach(x => afegeix("geologia", x)); if (gg.length) fonts.add("Macrostrat"); } catch (er) {}
    // 2d) Wikipedia en l'idioma del país si en el de l'app n'hi ha poca
    try { const loc = llenguaLocal(punts[0]); if (loc !== lang && TEMES.reduce((n, k) => n + temes[k].filter(x => x.font === "Wikipedia").length, 0) < 8) { const ex2 = await geoWiki(punts, loc); ex2.forEach(x => afegeix(classifica(x.titol, x.text), {...x, text: x.text + " (" + loc + ")"})); } } catch (er) {}
    // 3) Wikipedia: cerques per tema amb els noms de la zona (pobles i espais protegits)
    try {
      const llocs = [...new Set([...(osmD && osmD.protegits || []).map(p => p.nom), ...((osmD && osmD.pois) || []).filter(p => p.cat === "poble" && p.nom).map(p => p.nom)])].slice(0, 2);
      const kw = KW_CERCA[lang] || KW_CERCA.es;
      for (const lloc of llocs) for (const tema of ["llegendes", "arqueologia", "paleontologia", "geologia"]) {
        const j = await wikiJSON(lang, `action=query&list=search&srsearch=${encodeURIComponent(`"${lloc}" ${kw[tema]}`)}&srlimit=2`);
        const ids = ((j.query && j.query.search) || []).map(r => r.pageid); if (!ids.length) continue;
        const ex = await extractes(lang, ids);
        for (const id of ids) { const pg = ex[id]; if (!pg || !pg.extract) continue; if (!pg.extract.toLowerCase().includes(lloc.toLowerCase().split(" ")[0]) || !KW[tema].test(pg.title + " " + pg.extract)) continue;
          afegeix(tema, {titol: pg.title, text: frases(pg.extract), font: "Wikipedia", url: `https://${lang}.wikipedia.org/?curid=${id}`, foto: pg.thumbnail && pg.thumbnail.source}); }
      }
    } catch (er) {}
    // 4) iNaturalist: flora i fauna observades a menys de 5 km del centre de cada dia
    try {
      const c = punts[Math.floor(punts.length / 2)];
      const plantes = await inat(c.lat, c.lon, 6, lang, "Plantae,Fungi"), animals = await inat(c.lat, c.lon, 8, lang, "Aves,Mammalia,Reptilia,Amphibia,Insecta,Actinopterygii");
      const it = r => { const t = r.taxon || {}; return {titol: (t.preferred_common_name ? t.preferred_common_name.replace(/^./, x => x.toUpperCase()) + " · " : "") + t.name, text: `${r.count} obs.` + (t.conservation_status && t.conservation_status.status_name ? " · " + t.conservation_status.status_name : "") + (t.iconic_taxon_name ? " · " + t.iconic_taxon_name : ""), font: "iNaturalist", url: t.wikipedia_url || `https://www.inaturalist.org/taxa/${t.id}`, foto: t.default_photo && t.default_photo.square_url, cient: t.name}; };
      plantes.forEach(r => afegeix("flora", it(r))); animals.forEach(r => afegeix("fauna", it(r))); fonts.add("iNaturalist");
      onPas("iNaturalist: " + (plantes.length + animals.length));
    } catch (er) { onPas("iNaturalist: —"); }
    temes.geologia.sort((a, b) => (b.font === "Macrostrat") - (a.font === "Macrostrat"));
    // associa a cada punt el material a menys de 900 m
    const perPunt = {};
    for (const p of punts) perPunt[p.id] = TEMES.flatMap(k => temes[k].filter(x => x.lat != null && hav(p.lat, p.lon, x.lat, x.lon) < 900).map(x => ({tema: k, titol: x.titol}))).slice(0, 6);
    return {lang, ts: Date.now(), temes, perPunt, fonts: [...fonts]};
  }
  // text breu per explicar a un punt, a partir del material més proper
  function perExplicar(g, w) {
    if (!g) return "";
    const PRI = {historia: 0, arqueologia: 0, llegendes: 0, paleontologia: 1, natura: 2, geologia: 3, flora: 4, fauna: 4};
    const it = TEMES.flatMap(k => g.temes[k].filter(x => x.lat != null).map(x => ({...x, tema: k, d: hav(w.lat, w.lon, x.lat, x.lon)}))).filter(x => x.d < 900 && x.text && x.text.length > 30).sort((a, b) => (PRI[a.tema] - PRI[b.tema]) || a.d - b.d)[0];
    return it ? `${it.titol}: ${it.text}` : "";
  }
  return {TEMES, recull, perExplicar, wikidata, llenguaLocal};
})();
