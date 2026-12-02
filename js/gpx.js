// Fita · lectura i escriptura de GPX (tracks, rutes i waypoints). També accepta KML senzill.
"use strict";
const gpx = (() => {
  const num = v => (v === null || v === undefined || v === "" ? null : (isFinite(+v) ? +v : null));
  const txt = (el, tag) => { const e = el.getElementsByTagName(tag)[0]; return e ? e.textContent.trim() : ""; };

  // Retorna {nom, tracks:[{nom, pts:[[lat,lon,ele|null]]}], wpts:[{nom,lat,lon,ele,desc,tipus}]}
  function llegeix(text, nomFitxer = "") {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("El fitxer no és un GPX vàlid.");
    if (doc.getElementsByTagName("kml").length) return llegeixKml(doc, nomFitxer);
    const meta = doc.getElementsByTagName("metadata")[0];
    const tracks = [];
    for (const trk of doc.getElementsByTagName("trk")) {
      const pts = [];
      for (const p of trk.getElementsByTagName("trkpt")) pts.push([+p.getAttribute("lat"), +p.getAttribute("lon"), num(txt(p, "ele"))]);
      if (pts.length > 1) tracks.push({nom: txt(trk, "name") || "", pts});
    }
    for (const rte of doc.getElementsByTagName("rte")) {
      const pts = [];
      for (const p of rte.getElementsByTagName("rtept")) pts.push([+p.getAttribute("lat"), +p.getAttribute("lon"), num(txt(p, "ele"))]);
      if (pts.length > 1) tracks.push({nom: txt(rte, "name") || "", pts});
    }
    const wpts = [...doc.getElementsByTagName("wpt")].map(w => ({nom: txt(w, "name") || "Punt", lat: +w.getAttribute("lat"), lon: +w.getAttribute("lon"), ele: num(txt(w, "ele")), desc: txt(w, "desc") || txt(w, "cmt"), tipus: txt(w, "sym") || txt(w, "type")}));
    if (!tracks.length) throw new Error("El GPX no té cap track ni ruta.");
    const nom = (meta && txt(meta, "name")) || tracks[0].nom || nomFitxer.replace(/\.(gpx|kml)$/i, "").replace(/[_-]+/g, " ");
    return {nom: nom.trim() || "Ruta nova", tracks, wpts};
  }
  function llegeixKml(doc, nomFitxer) {
    const tracks = [], wpts = [];
    for (const pm of doc.getElementsByTagName("Placemark")) {
      const nom = txt(pm, "name");
      const ls = pm.getElementsByTagName("LineString")[0], pt = pm.getElementsByTagName("Point")[0];
      if (ls) { const pts = txt(ls, "coordinates").split(/\s+/).filter(Boolean).map(c => { const [lo, la, e] = c.split(",").map(Number); return [la, lo, isFinite(e) ? e : null]; }); if (pts.length > 1) tracks.push({nom, pts}); }
      else if (pt) { const [lo, la, e] = txt(pt, "coordinates").split(",").map(Number); wpts.push({nom: nom || "Punt", lat: la, lon: lo, ele: isFinite(e) ? e : null, desc: txt(pm, "description"), tipus: ""}); }
    }
    if (!tracks.length) throw new Error("El KML no té cap línia.");
    return {nom: txt(doc, "name") || nomFitxer.replace(/\.kml$/i, ""), tracks, wpts};
  }

  const x = s => esc(s).replace(/'/g, "&apos;");
  // Escriu un GPX amb un o més tracks i els waypoints
  function escriu(nom, tracks, wpts = []) {
    let s = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Fita" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(nom)}</name><time>${new Date().toISOString()}</time></metadata>\n`;
    for (const w of wpts) s += `<wpt lat="${w.lat.toFixed(6)}" lon="${w.lon.toFixed(6)}">${w.ele != null ? `<ele>${Math.round(w.ele)}</ele>` : ""}<name>${x(w.nom)}</name>${w.desc ? `<desc>${x(w.desc)}</desc>` : ""}${w.temps ? `<time>${w.temps}</time>` : ""}</wpt>\n`;
    for (const t of tracks) {
      s += `<trk><name>${x(t.nom)}</name><trkseg>\n`;
      for (const p of t.pts) s += `<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}">${p[2] != null ? `<ele>${Math.round(p[2] * 10) / 10}</ele>` : ""}${p[4] ? `<time>${new Date(p[4]).toISOString()}</time>` : ""}</trkpt>\n`;
      s += `</trkseg></trk>\n`;
    }
    return s + `</gpx>\n`;
  }
  return {llegeix, escriu};
})();
