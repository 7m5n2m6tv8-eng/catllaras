// Fita · «Què veiem des d'aquí» i «On som» per al briefing.
// - Panorama: cims amb nom fins a 40 km (OpenStreetMap) i comprovació amb el model del terreny de quins es veuen de debò
//   des del punt més alt i els miradors de la ruta; s'ordenen per direcció (N, NE…) i se'n tria el més destacat de cada sector.
// - Entorn: municipi, comarca i província (Nominatim) i els pobles que queden al nord, l'est, el sud i l'oest.
"use strict";
const vistes = (() => {
  const DIRS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"], dirDe = az => DIRS[Math.round(az / 45) % 8];
  const azimut = (a, b) => { const y = Math.sin((b[1] - a[1]) * RAD) * Math.cos(b[0] * RAD), x = Math.cos(a[0] * RAD) * Math.sin(b[0] * RAD) - Math.sin(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.cos((b[1] - a[1]) * RAD); return (Math.atan2(y, x) / RAD + 360) % 360; };
  async function cimsAprop(lat, lon) {
    try { const j = await osm.overpass(`[out:json][timeout:30];node["natural"="peak"]["name"](around:40000,${lat.toFixed(4)},${lon.toFixed(4)});out 400;`);
      return (j.elements || []).map(e => ({nom: (e.tags["name:" + LANG] || e.tags.name), ele: parseFloat(e.tags.ele) || null, lat: e.lat, lon: e.lon})); }
    catch (e) { return []; }
  }
  // panorama des d'un punt
  async function panorama(p, cims, max = 10) {
    const z0 = p[2] ?? (await dem.cota(p[0], p[1])) ?? 0, cand = [];
    for (const c of cims) {
      const d = hav(p[0], p[1], c.lat, c.lon); if (d < 700 || d > 40000) continue;
      const ze = c.ele ?? (await dem.cota(c.lat, c.lon)); if (ze == null) continue;
      const ang = Math.atan2(ze - z0 - 1.7 - d * d / (2 * 6371000 * 1.33), d) / RAD; // angle aparent (amb curvatura i refracció)
      cand.push({...c, ele: Math.round(ze), dist: d, az: azimut(p, [c.lat, c.lon]), ang});
    }
    cand.sort((a, b) => b.ang - a.ang);
    const vist = [];
    for (const c of cand.slice(0, 40)) {
      if (vist.length >= max * 2) break;
      const ok = await dem.visio([p[0], p[1]], [c.lat, c.lon], 1.7, 2, Math.min(40, Math.max(12, Math.round(c.dist / 800))));
      if (ok) vist.push(c);
    }
    // el més destacat de cada sector de 30°
    const sect = new Map(); for (const c of vist) { const k = Math.floor(c.az / 30); if (!sect.has(k) || sect.get(k).ang < c.ang) sect.set(k, c); }
    return [...sect.values()].sort((a, b) => a.az - b.az).slice(0, max).map(c => ({nom: c.nom, ele: c.ele, km: Math.round(c.dist / 100) / 10, dir: dirDe(c.az), az: Math.round(c.az)}));
  }
  // panorames de la ruta: punt més alt de cada dia i miradors / cims de pas
  async function ruta(ruta, ans, onPas) {
    const out = {};
    for (const [d, an] of ans.entries()) {
      if (!an) continue;
      const alt = an.wpts.reduce((b, w) => (w.ele ?? -1e9) > (b.ele ?? -1e9) ? w : b, an.wpts[0]);
      const punts = [alt, ...an.wpts.filter(w => w !== alt && /cim|mirador|coll/.test(w.cat || ""))].slice(0, 4);
      const cims = await cimsAprop(alt.lat, alt.lon); if (!cims.length) continue;
      for (const w of punts) { onPas && onPas(w.codi); try { const v = await panorama([w.lat, w.lon, w.ele], cims); if (v.length) out[w.codi + "@" + d] = v; } catch (e) {} }
    }
    return out;
  }
  // on som: municipi, comarca, província i pobles als quatre punts cardinals
  async function entorn(lat, lon) {
    const o = {};
    try { const j = await (await fetchT(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=${LANG}&lat=${lat}&lon=${lon}`, 12000)).json(); const a = j.address || {};
      o.municipi = a.village || a.town || a.city || a.municipality || ""; o.comarca = a.county || ""; o.provincia = a.province || a.state_district || ""; o.regio = a.state || ""; o.pais = a.country || ""; } catch (e) {}
    try { const j = await osm.overpass(`[out:json][timeout:25];node["place"~"^(town|village)$"]["name"](around:15000,${lat.toFixed(4)},${lon.toFixed(4)});out 150;`);
      const P = (j.elements || []).map(e => ({nom: e.tags["name:" + LANG] || e.tags.name, d: hav(lat, lon, e.lat, e.lon), az: azimut([lat, lon], [e.lat, e.lon]), town: e.tags.place === "town"})).filter(x => x.d > 2500);
      o.cardinals = {}; for (const [k, a0] of [["N", 0], ["E", 90], ["S", 180], ["O", 270]]) { const L = P.filter(x => Math.min(Math.abs(x.az - a0), 360 - Math.abs(x.az - a0)) <= 45).sort((a, b) => (a.d - (a.town ? 3000 : 0)) - (b.d - (b.town ? 3000 : 0))); if (L[0]) o.cardinals[k] = {nom: L[0].nom, km: Math.round(L[0].d / 1000)}; }
    } catch (e) {}
    return o;
  }
  const NOM_DIR = () => ({N: t("al nord"), E: t("a l'est"), S: t("al sud"), O: t("a l'oest")});
  function textEntorn(o, protegits) {
    if (!o) return "";
    const p = [];
    if (o.municipi) p.push(t("Som al terme de {0}", o.municipi) + [o.comarca, o.provincia || o.regio].filter(Boolean).map(x => ", " + x).join("") + ".");
    if (protegits && protegits.length) p.push(t("Dins o a tocar de: {0}.", protegits.slice(0, 3).join(", ")));
    const c = o.cardinals || {}, L = ["N", "E", "S", "O"].filter(k => c[k]).map(k => `${NOM_DIR()[k]} ${c[k].nom} (${c[k].km} km)`);
    if (L.length) p.push(t("Al voltant: {0}.", L.join(", ")));
    return p.join(" ");
  }
  const textPanorama = v => v.map(c => `${c.nom}${c.ele ? " (" + c.ele + " m)" : ""} · ${c.dir} ${String(c.km).replace(".", ",")} km`).join(" · ");
  return {panorama, ruta, entorn, textEntorn, textPanorama, cimsAprop};
})();
