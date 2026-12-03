// Fita · guia d'interpretació de la ruta: què explicar al grup a cada punt i per temes.
// Fonts obertes, en l'idioma de l'app: Viquipèdia/Wikipedia (articles geolocalitzats i cerques per tema),
// iNaturalist (espècies de flora i fauna observades a prop, grau de recerca), OpenStreetMap (patrimoni, jaciments,
// coves, arbres monumentals, salts d'aigua) i espais protegits. Es desa amb la ruta i es consulta sense cobertura.
"use strict";
const guia = (() => {
  const TEMES = ["historia", "llegendes", "arqueologia", "paleontologia", "geologia", "flora", "fauna", "natura"];
  // paraules per classificar articles (tots els idiomes)
  const KW = {
    llegendes: /llegend|leyend|légende|legend|sage\b|mite\b|mito\b|mythe|bruix|brujas|sorcière|hexe|encantad|dimoni|demonio|diable|teufel|drac\b|dragón|dragon|tresor|tesoro|leggend|strega|drago/i,
    arqueologia: /arqueol|archéol|archäolog|archaeolog|dolmen|menhir|megal|neol[ií]t|néolith|bronze|bronce|ibèric|ibéric|ibère|roman[ao]? |romain|römisch|roman villa|vil·la romana|villa romana|jaciment|yacimiento|necr[oò]pol|poblat|castro|archeolog|necropol|romano /i,
    paleontologia: /paleont|palaeont|fòssil|fósil|fossil|dinosaure|dinosaurio|dinosaur|ammon|icnit|icnita|trilob|juràssic|jurásico|jurassique|jura\b|cretaci|cretácico|crétacé|kreide|fossil|giurassic|cretaceo/i,
    geologia: /geolog|géolog|calcàri|calcár|calcaire|kalk|granit|conglomer|karst|càrstic|kárstic|plegament|pliegue|anticlinal|falla\b|faille|verwerfung|glacera|glaciar|glacier|gletscher|erosi|mineral|mina\b|mines\b|minería|carbó|carbón|calcare|granito|carsic|ghiacciai|faglia|miniera/i,
    historia: /castell|castillo|château|burg\b|castle|esglési|iglesi|église|kirche|church|ermit|monest|monaster|abbaye|kloster|abbey|segle|siglo|siècle|jahrhundert|century|guerra|war\b|krieg|medieval|edat mitjana|edad media|moyen âge|mittelalter|middle ages|pont\b|puente|torre|tower|fàbrica|fábrica|usine|colònia|colonia|ferrocarril|tren|gaudí|castello|chiesa|abbazia|eremo|secolo|guerra|medioev/i,
    natura: /parc natural|parque natural|parc naturel|naturpark|natural park|reserva|réserve|reservat|espai natural|espacio natural|xarxa natura|red natura|natura 2000|protegit|protegido|protégé|geschützt|protected|parco naturale|parco nazionale|riserva|protett/i
  };
  const KW_CERCA = {
    ca: {llegendes: "llegenda", arqueologia: "jaciment arqueològic", paleontologia: "fòssils", geologia: "geologia", historia: "història"},
    es: {llegendes: "leyenda", arqueologia: "yacimiento arqueológico", paleontologia: "fósiles", geologia: "geología", historia: "historia"},
    it: {llegendes: "leggenda", arqueologia: "sito archeologico", paleontologia: "fossili", geologia: "geologia", historia: "storia"},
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
    const loc = {ca: "ca", es: "es", fr: "fr", it: "it", de: "de", en: "en"}[lang] || "es";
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
      const q = `SELECT ?item ?itemLabel ?itemDescription ?tipusLabel ?img ?inici ?patLabel ?coord ?art ?artL WHERE { SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${c.lon.toFixed(5)} ${c.lat.toFixed(5)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "2.5" . } ?item wdt:P31 ?tipus . OPTIONAL{?item wdt:P18 ?img} OPTIONAL{?item wdt:P571 ?inici} OPTIONAL{?item wdt:P1435 ?pat} OPTIONAL{?art schema:about ?item ; schema:isPartOf <https://${lang}.wikipedia.org/>} OPTIONAL{?artL schema:about ?item ; schema:isPartOf <https://${llenguaLocal(c)}.wikipedia.org/>} SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},es,ca,fr,de,it,en". } } LIMIT 400`;
      const r = await fetchT("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), 30000, {headers: {Accept: "application/sparql-results+json"}}); if (!r.ok) continue;
      for (const b of (await r.json()).results.bindings) {
        const id = b.item.value, it = items.get(id) || {titol: b.itemLabel && b.itemLabel.value, desc: b.itemDescription ? b.itemDescription.value : "", tipus: new Set(), pat: new Set(), img: null, inici: null, coord: b.coord.value};
        if (b.tipusLabel) it.tipus.add(b.tipusLabel.value); if (b.patLabel) it.pat.add(b.patLabel.value); if (b.img) it.img = b.img.value; if (b.inici) it.inici = b.inici.value.slice(0, 5).replace(/^-/, "−").replace(/^\+/, ""); if (b.art) it.art = b.art.value; if (b.artL && !it.artL) { it.artL = b.artL.value; it.langL = llenguaLocal(c); }
        items.set(id, it);
      }
    }
    // text de l'article de Wikipedia (idioma de l'app o, si no n'hi ha, el del país)
    const perIdioma = {};
    for (const it of items.values()) { const u = it.art || it.artL; if (!u) continue; const lg = it.art ? lang : it.langL; (perIdioma[lg] = perIdioma[lg] || []).push([decodeURIComponent(u.split("/wiki/")[1]).replace(/_/g, " "), it]); }
    for (const [lg, ll] of Object.entries(perIdioma)) for (let i = 0; i < ll.length && i < 80; i += 20) {
      try { const tr = ll.slice(i, i + 20), j = await wikiJSON(lg, `action=query&prop=extracts|pageimages&exintro=1&explaintext=1&exlimit=20&piprop=thumbnail&pithumbsize=240&redirects=1&titles=${tr.map(x => encodeURIComponent(x[0])).join("|")}`);
        for (const pg of Object.values((j.query && j.query.pages) || {})) { const x = tr.find(y => y[0] === pg.title); if (x && pg.extract) { x[1].article = frases(pg.extract, 4); x[1].artLang = lg; x[1].artUrl = `https://${lg}.wikipedia.org/wiki/${encodeURIComponent(pg.title)}`; if (!x[1].img && pg.thumbnail) x[1].imgW = pg.thumbnail.source; } } } catch (e) {}
    }
    const out = [];
    for (const [id, it] of items) {
      if (!it.titol || /^Q\d+$/.test(it.titol)) continue;
      const tps = [...it.tipus].join(", "), txt = [it.desc, tps, it.pat.size ? [...it.pat].join(", ") : "", it.inici ? "(" + it.inici + ")" : ""].filter(Boolean).join(" · ");
      if (/^(municipi|municipio|commune|gemeinde|municipality|comune|human settlement|entitat de població|entidad|nucli|núcleo|barri|calle|carrer|street|road|carretera|corrent d'aigua|curso de agua|river|riu|río|ruisseau|bach)/i.test(tps)) continue;
      const mm = it.coord.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
      if (/autob[uú]s|bus line|línia|línea|ligne|linie|ferrocarril|railway|estaci[oó] de tren|estación de tren|gare|bahnhof|train station|parada|aparcament|aparcamiento|parking|telefèric|teleférico|funicular|telecabina/i.test(tps)) { out.push({tema: "practica", titol: it.titol, text: [it.desc, tps].filter(Boolean).join(" · "), lat: mm ? +mm[2] : null, lon: mm ? +mm[1] : null, font: "Wikidata", url: "https://www.wikidata.org/wiki/" + id.split("/").pop()}); continue; }
      let tema = classifica(it.titol, txt); if (/montanya|montaña|montagne|mountain|berg|cim|pico|sierra|serra|massís|macizo|collad|coll\b|col\b|vall|valle|vallée|tal\b|àrea protegida|área protegida|protected|réserve|reserva|parc|parque|park|bosc|bosque|forêt|wald|forest|llac|lago|lac|see\b|lake|salt|cascada|cascade|wasserfall|waterfall/i.test(tps) && !["arqueologia", "paleontologia", "llegendes"].includes(tema) && !/castell|castillo|château|burg|castle|esglési|iglesia|église|kirche|church|ermita|monest|monaster|refugi|refugio|hut|hütte|refuge|fàbrica|fábrica|mina|mine/i.test(tps)) tema = /cova|cueva|grotte|höhle|cave/i.test(tps) ? "geologia" : "natura";
      const m = it.coord.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
      const meta = [it.pat.size ? [...it.pat][0] : "", it.inici ? it.inici : ""].filter(Boolean).join(", ");
      out.push({tema, titol: it.titol, text: it.article ? it.article + (it.artLang !== lang ? " (" + it.artLang + ")" : "") : txt, meta, tipus: tps, lat: m ? +m[2] : null, lon: m ? +m[1] : null, font: it.article ? "Wikipedia" : "Wikidata", url: it.artUrl || "https://www.wikidata.org/wiki/" + id.split("/").pop(), foto: it.img ? it.img.replace("http://", "https://") + "?width=240" : it.imgW || null, ric: !!it.article});
    }
    return out;
  }
  // Macrostrat: unitat geològica a sota de cada punt (litologia, edat i descripció del mapa geològic oficial)
  async function geologia(punts) {
    const vistos = new Map();
    for (const p of punts.filter((x, i) => i % Math.max(1, Math.ceil(punts.length / 14)) === 0)) {
      try { let d = null; for (const sc of ["large", "medium", "small"]) { const r = await fetchT(`https://macrostrat.org/api/v2/geologic_units/map?lat=${p.lat.toFixed(5)}&lng=${p.lon.toFixed(5)}&scale=${sc}`, 15000); if (!r.ok) continue; d = (((await r.json()).success || {}).data || [])[0]; if (d) break; }
        if (!d) continue;
        const k = d.map_id; if (!vistos.has(k)) vistos.set(k, {d, punts: []}); vistos.get(k).punts.push(p); } catch (e) {}
    }
    return [...vistos.values()].map(({d, punts: ps}) => ({titol: (d.name || (d.lith ? String(d.lith).split(/[,;·]/)[0] : "") || t("Unitat geològica")) + (d.best_int_name ? " · " + d.best_int_name : ""), text: [(() => { const [loc, en] = String(d.descrip || "").split(/English:/i); return (LANG === "ca" || !en ? loc : en).trim(); })(), d.lith, d.b_age ? Math.round(d.b_age) + "–" + Math.round(d.t_age) + " Ma" : ""].filter(Boolean).join(" · ").slice(0, 600), lat: ps[0].lat, lon: ps[0].lon, font: "Macrostrat", url: "https://macrostrat.org/map/#/z=13/x=" + ps[0].lon + "/y=" + ps[0].lat, punts: ps.map(x => x.codi).filter(Boolean)}));
  }
  // Recull tot el material d'interpretació. punts: [{id,codi,lat,lon}], osmD: dades d'enriqueix
  async function recull(ruta, punts, osmD, lang, onPas = () => {}) {
    const temes = Object.fromEntries(TEMES.map(k => [k, []])), fonts = new Set(), vist = new Set();
    const pracWd = [], TRANSP = /estaci[oó]n? de (tren|ferrocarril|autob)|railway station|train station|gare\b|bahnhof|bus line|l[ií]nia d'autob|l[ií]nea de autob|l[ií]nea \d|ligne de bus|buslinie|telef[eè]ric|telefé|funicular|aparcament|aparcamiento|parking/i;
    const afegeix = (tema, it) => { const k = (it.titol || "").toLowerCase(); if (!k || vist.has(k)) return; vist.add(k); if (TRANSP.test(it.titol + " " + (it.text || "").slice(0, 160) + " " + (it.tipus || ""))) { pracWd.push(it); return; } temes[tema].push(it); };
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
    try { const wd = await wikidata(punts, lang); wd.forEach(x => x.tema === "practica" ? pracWd.push(x) : afegeix(x.tema, x)); if (wd.length) fonts.add("Wikidata"); onPas("Wikidata: " + wd.length); } catch (er) {}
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
    // clima de l'època i informació pràctica
    let clm = null, prac = [];
    try { const pm = punts.reduce((b2, p) => (p.ele ?? -1e9) > (b2.ele ?? -1e9) ? p : b2, punts[0]); clm = await clima(pm.lat, pm.lon, pm.ele, (ruta.dies[0] && ruta.dies[0].data) || isoAvui()); if (clm) fonts.add(clm.font || "Open-Meteo ERA5"); } catch (er) {}
    try { prac = await viatge(punts, lang); if (prac.length) fonts.add("Wikivoyage"); } catch (er) {}
    prac = [...prac, ...pracWd.slice(0, 5)];
    // associa a cada punt el material a menys de 900 m
    const perPunt = {};
    for (const p of punts) perPunt[p.id] = TEMES.flatMap(k => temes[k].filter(x => x.lat != null && hav(p.lat, p.lon, x.lat, x.lon) < 900).map(x => ({tema: k, titol: x.titol}))).slice(0, 6);
    const G = {lang, ts: Date.now(), temes, perPunt, fonts: [...fonts], clima: clm, practica: prac, senders: (osmD && osmD.senders) || []}; G.resums = resums(G, ruta); return G;
  }
  // Clima habitual per a la data (±4 dies, últims 10 anys, ERA5 via Open-Meteo): útil quan la sortida és fora de la previsió
  async function clima(lat, lon, ele, iso) {
    if (!metno.ambOpenMeteo()) return metno.clima(lat, lon, ele, iso); // NASA POWER (domini públic)
    const [y, m, d] = iso.split("-").map(Number), any = new Date().getFullYear() - 1;
    const r = await fetchT(`${metno.omBase("archive-api")}archive?${metno.omQ().slice(1)}&latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&elevation=${Math.round(ele || 0)}&start_date=${any - 7}-01-01&end_date=${any}-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max&timezone=auto`, 45000);
    if (!r.ok) throw new Error("archive " + r.status);
    const dd = (await r.json()).daily, sel = [];
    dd.time.forEach((tm, i) => { const [yy, mm, dy] = tm.split("-").map(Number), dif = Math.abs((Date.UTC(2001, mm - 1, dy) - Date.UTC(2001, m - 1, d)) / 864e5); if (Math.min(dif, 365 - dif) <= 4) sel.push(i); });
    if (!sel.length) return null;
    const mit = k => sel.reduce((s2, i) => s2 + (dd[k][i] || 0), 0) / sel.length, frac = (k, v) => sel.filter(i => (dd[k][i] || 0) > v).length / sel.length * 100;
    return {tmax: mit("temperature_2m_max"), tmin: mit("temperature_2m_min"), pluja: frac("precipitation_sum", 1), neu: frac("snowfall_sum", .5), ratxa: mit("wind_gusts_10m_max"), forts: frac("wind_gusts_10m_max", 60), anys: 8, cota: Math.round(ele || 0)};
  }
  // Wikivoyage: informació pràctica de la zona (accés, transport, serveis)
  async function viatge(punts, lang) {
    const c = punts[Math.floor(punts.length / 2)], wv = l => fetchT(`https://${l}.wikivoyage.org/w/api.php?action=query&list=geosearch&gscoord=${c.lat}|${c.lon}&gsradius=10000&gslimit=3&format=json&origin=*`, 15000).then(r => r.json());
    let lg = lang, j = await wv(lg); if (!((j.query && j.query.geosearch) || []).length && lang !== "en") { lg = "en"; j = await wv("en"); }
    const ids = ((j.query && j.query.geosearch) || []).map(g => g.pageid); if (!ids.length) return [];
    const r = await fetchT(`https://${lg}.wikivoyage.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exlimit=3&pageids=${ids.join("|")}&format=json&origin=*`, 15000), q = await r.json();
    return Object.values(q.query.pages || {}).filter(p => p.extract && p.extract.length > 80).map(p => ({titol: p.title, text: frases(p.extract, 3), font: "Wikivoyage", url: `https://${lg}.wikivoyage.org/?curid=${p.pageid}`}));
  }
  // ---------- Resums per tema: el que és important, redactat i desat per a l'ús sense connexió ----------
  const primera = (x, n = 1) => { const f = frases(x || "", n).replace(/\s+/g, " ").trim(); return f.length > 260 ? f.slice(0, 257).replace(/\s\S*$/, "") + "…" : f; };
  const valor = x => (x.ric ? 3 : 0) + (x.font === "Wikipedia" ? 2 : 0) + (x.meta ? 1 : 0) + Math.min(2, (x.text || "").length / 200) + (x.foto ? .5 : 0);
  function resums(G, ruta) {
    const R = {}, T = G.temes;
    for (const k of ["historia", "arqueologia", "llegendes", "paleontologia", "natura"]) {
      const L = T[k].filter(x => (x.text || "").length > 40).sort((a, b) => valor(b) - valor(a)).slice(0, 6); if (!L.length) continue;
      R[k] = t("intro_" + k, T[k].length) + "\n" + L.map(x => `• **${x.titol}**${x.meta ? " (" + x.meta + ")" : ""}: ${primera(x.text, x.ric || x.font === "Wikipedia" ? 2 : 1)}`).join("\n");
    }
    // geologia: unitats del mapa geològic + coves i formes del relleu
    const geo = T.geologia.filter(x => x.font === "Macrostrat"), altres = T.geologia.filter(x => x.font !== "Macrostrat" && (x.text || "").length > 40).sort((a, b) => valor(b) - valor(a)).slice(0, 3);
    if (geo.length || altres.length) R.geologia = (geo.length ? t("intro_geologia_roques") + "\n" + geo.slice(0, 4).map(x => `• **${x.titol}**${x.punts && x.punts.length ? " (" + x.punts.slice(0, 4).join(", ") + ")" : ""}: ${primera(x.text, 2)}`).join("\n") : "") + (altres.length ? (geo.length ? "\n" : "") + altres.map(x => `• **${x.titol}**: ${primera(x.text)}`).join("\n") : "");
    // flora i fauna (iNaturalist): les espècies més observades i les protegides
    const nom = x => x.titol.split(" · ")[0];
    for (const k of ["flora", "fauna"]) {
      const L = T[k]; if (!L.length) continue;
      const grups = {}; L.forEach(x => { const g = (x.text.match(/(Plantae|Fungi|Aves|Mammalia|Reptilia|Amphibia|Insecta|Actinopterygii)/) || [0, k === "flora" ? "Plantae" : "Altres"])[1]; (grups[g] = grups[g] || []).push(nom(x)); });
      const prot = L.filter(x => / · (?!Plantae|Fungi|Aves|Mammalia|Reptilia|Amphibia|Insecta|Actinopterygii)[^·]+ · /.test(x.text) || /amenaç|threat|vulnera|endang|protegi|protect/i.test(x.text)).map(nom);
      R[k] = t("intro_" + k) + "\n" + Object.entries(grups).map(([g, ns]) => `• **${t("grup_" + g)}**: ${ns.slice(0, 7).join(", ")}`).join("\n") + (prot.length ? "\n" + t("Amb algun grau de protecció o amenaça: {0}.", prot.slice(0, 5).join(", ")) : "") + "\n" + t("Font: observacions verificades d'iNaturalist a pocs quilòmetres de la ruta.");
    }
    if (G.clima) { const c = G.clima; R.clima = t("Clima habitual en aquestes dates (mitjana de {0} anys a {1} m): màximes de {2} °C i mínimes de {3} °C; pluja el {4} % dels dies, neu el {5} %, ratxes mitjanes de {6} km/h (més de 60 km/h el {7} % dels dies).", c.anys, c.cota, Math.round(c.tmax), Math.round(c.tmin), Math.round(c.pluja), Math.round(c.neu), Math.round(c.ratxa), Math.round(c.forts)); }
    if (G.senders && G.senders.length) R.senders = t("La ruta segueix senders senyalitzats: {0}.", [...new Set(G.senders.map(x => [x.ref, x.nom].filter(Boolean).join(" · ")))].slice(0, 6).join("; ")) + (G.senders.some(x => /GR/.test(x.ref)) ? " " + t("GR: marques blanques i vermelles.") : "") + (G.senders.some(x => /^PR/.test(x.ref)) ? " " + t("PR: marques blanques i grogues.") : "") + (G.senders.some(x => /^SL/.test(x.ref)) ? " " + t("SL: marques blanques i verdes.") : "");
    if (G.practica && G.practica.length) R.practica = G.practica.map(x => `• **${x.titol}**: ${primera(x.text, 2)}`).join("\n");
    // per a cada tema, frases rellevants de TOTS els textos trobats (articles de la serra, del poble, del cim…)
    const totes = []; for (const k of TEMES) for (const x of T[k]) if ((x.text || "").length > 60 && x.font !== "iNaturalist") (x.text.match(/[^.!?]+[.!?]/g) || []).forEach(f => totes.push({f: f.trim(), de: x.titol}));
    for (const k of ["historia", "llegendes", "arqueologia", "paleontologia", "geologia", "natura"]) {
      const usats = new Set(), fr = totes.filter(o => KW[k].test(o.f) && o.f.length > 40 && o.f.length < 330 && !usats.has(o.f) && usats.add(o.f)).slice(0, 5);
      if (!fr.length) continue;
      const extra = fr.map(o => `• ${o.f} (${o.de})`).join("\n");
      if (!R[k]) R[k] = t("intro_mines_" + k) + "\n" + extra;
      else if ((R[k].match(/•/g) || []).length < 3) R[k] += "\n" + t("Altres dades de les fonts:") + "\n" + fr.slice(0, 3).map(o => `• ${o.f} (${o.de})`).join("\n");
    }
    // panorama general de la zona
    const p = [];
    if (T.natura.length) p.push(t("Espais i paisatges: {0}.", T.natura.slice(0, 4).map(x => x.titol).join(", ")));
    const hist = T.historia.filter(x => x.meta || x.ric).slice(0, 4); if (hist.length) p.push(t("Patrimoni destacat: {0}.", hist.map(x => x.titol + (x.meta ? " (" + x.meta + ")" : "")).join(", ")));
    if (geo.length) p.push(t("Terreny: {0}.", geo.slice(0, 2).map(x => x.titol).join("; ")));
    if (T.fauna.length || T.flora.length) p.push(t("Espècies característiques: {0}.", [...T.flora.slice(0, 3), ...T.fauna.slice(0, 3)].map(nom).join(", ")));
    if (T.llegendes.length) p.push(t("Llegendes: {0}.", T.llegendes.slice(0, 3).map(x => x.titol).join(", ")));
    if (p.length) R.zona = p.join(" ");
    return R;
  }
  // ---------- fils conductors: 1 o 2 temes que travessen tota la ruta; cada parada n'aporta una peça ----------
  const FILS = [
    {id: "aigua", temes: ["geologia", "natura"], kw: /glac|gel\b|hielo|lagun|tarn\b|eis\b|ice\b|llac|lago|lac\b|see\b|lake|estany|ibón|ibon|riu|río|rio\b|rivi|fluss|river|torrent|font\b|fuente|source|quelle|spring|circ|cirque|kar\b|morren|moraine|karst|cova|cueva|grotte|höhle|cave|erosi|congost|garganta|gorge|schlucht|cascad|salt\b|waterfall|wasserfall|aigua|agua|eau\b|wasser|water/i,
      q: "Com l'aigua i el gel han dibuixat aquest paisatge?", col: "#1f6fd1"},
    {id: "vida", temes: ["historia", "arqueologia", "llegendes"], kw: null, q: "Com s'ha viscut aquesta muntanya al llarg del temps?", col: "#9a3412"},
    {id: "roca", temes: ["geologia", "paleontologia"], kw: null, q: "De què està fet aquest relleu i quina història explica?", col: "#57534e"},
    {id: "natura", temes: ["natura", "flora", "fauna"], kw: null, q: "Qui viu aquí i com s'adapta a la muntanya?", col: "#2e7d32"}
  ];
  function fils(G, an) {
    if (!G || !an) return [];
    // si una IA externa ha redactat els fils, es fan servir els seus (lligats als punts de la ruta)
    if (G.ia && G.ia.fils && G.ia.fils.length) {
      const C = ["#1f6fd1", "#9a3412"], F = G.ia.fils.map((f, k) => ({id: "ia" + k, q: f.pregunta, col: C[k % 2], intro: f.intro, tancament: f.tancament, ia: true,
        parades: f.parades.map(p => { const w = an.wpts.find(x => x.codi === p.codi); return w ? {id: w.id, codi: w.codi, nom: w.nom, t: w.t, titol: p.titol, text: p.peca} : null; }).filter(Boolean)})).filter(f => f.parades.length);
      if (F.length) return F;
    }
    const W = an.wpts, cands = [], presos = new Set(); // cada peça només pot ser d'un fil (els més concrets trien primer)
    for (const F of FILS) {
      const items = F.temes.flatMap(k => (G.temes[k] || []).map(x => ({...x, tema: k}))).filter(x => (x.text || "").length > 40 && !presos.has(x.titol) && (!F.kw || F.kw.test(x.titol + " " + x.text)));
      if (!items.length) continue;
      const usats = new Set(), parades = [];
      for (const w of W) {
        const it = items.filter(x => x.lat != null && !usats.has(x.titol)).map(x => ({x, d: hav(w.lat, w.lon, x.lat, x.lon)})).filter(o => o.d < 1200).sort((a, b) => a.d - b.d)[0];
        if (it) { usats.add(it.x.titol); parades.push({id: w.id, codi: w.codi, nom: w.nom, t: w.t, titol: it.x.titol, tema: it.x.tema, text: primera(it.x.text, 2)}); }
      }
      // peces generals (sense coordenades o lluny) per a les parades llargues que no en tenen cap
      const generals = items.filter(x => !usats.has(x.titol)).sort((a, b) => valor(b) - valor(a));
      if (parades.length < 2 && generals.length) for (const w of [W[0], W.reduce((b, x) => (x.ele ?? 0) > (b.ele ?? 0) ? x : b, W[0]), W[W.length - 1]]) {
        if (parades.some(p => p.id === w.id) || !generals.length) continue; const x = generals.shift(); parades.push({id: w.id, codi: w.codi, nom: w.nom, t: w.t, titol: x.titol, tema: x.tema, text: primera(x.text, 2), general: true});
      }
      if (parades.length < 2) continue;
      parades.forEach(p => presos.add(p.titol));
      parades.sort((a, b) => a.t - b.t);
      cands.push({id: F.id, q: t(F.q), col: F.col, parades, valor: (parades.filter(p => !p.general).length * 2 + parades.length + Math.min(3, items.length / 4)) * (F.kw ? 1.3 : 1)});
    }
    cands.sort((a, b) => b.valor - a.valor);
    const tria = cands.slice(0, 1); const seg = cands.find(c => c !== cands[0] && c.parades.some(p => !cands[0].parades.some(q => q.id === p.id))); if (seg && seg.valor >= cands[0].valor * .45) tria.push(seg);
    return tria.map(f => ({...f, intro: t("Fil conductor de la jornada: {0} El plantegem a l'inici i, a {1} parades, hi afegim una peça; al final el lliguem tot.", f.q, f.parades.length),
      tancament: t("Per tancar: recordem les peces ({0}) i responem plegats la pregunta del principi.", f.parades.map(p => p.titol).slice(0, 5).join(", "))}));
  }
  // text breu per explicar a un punt, a partir del material més proper
  function perExplicar(g, w) {
    if (!g) return "";
    const PRI = {historia: 0, arqueologia: 0, llegendes: 0, paleontologia: 1, natura: 2, geologia: 3, flora: 4, fauna: 4};
    const it = TEMES.flatMap(k => g.temes[k].filter(x => x.lat != null).map(x => ({...x, tema: k, d: hav(w.lat, w.lon, x.lat, x.lon)}))).filter(x => x.d < 900 && x.text && x.text.length > 30).sort((a, b) => (PRI[a.tema] - PRI[b.tema]) || a.d - b.d)[0];
    if (!it) return "";
    const segon = TEMES.flatMap(k => g.temes[k].filter(x => x.lat != null && x !== it && x.titol !== it.titol).map(x => ({...x, tema: k, d: hav(w.lat, w.lon, x.lat, x.lon)}))).filter(x => x.d < 700 && (x.text || "").length > 60 && x.tema !== "flora" && x.tema !== "fauna").sort((a, b) => valor(b) - valor(a))[0];
    return `${it.titol}${it.meta ? " (" + it.meta + ")" : ""}: ${primera(it.text, 2)}` + (segon ? ` ${t("A prop")}: ${segon.titol} — ${primera(segon.text)}` : "");
  }
  return {TEMES, recull, perExplicar, wikidata, llenguaLocal, resums, fils};
})();
