// Fita · fitxes en PDF: fitxa per al client (1 pàgina) i fitxa tècnica del guia (roadbook, mapa, perfil, plans B
// comparats, pla A+, meteo i coordenades per punt, pla C, telèfons, material, abans de sortir i informació per al client).
// Les imatges (mapa, perfil i foto de capçalera) es generen en crear la ruta i es desen amb ella: funcionen sense cobertura.
"use strict";
const fitxes = (() => {
  // ---------- dades comercials ----------
  const DEF = () => ({preu: 0, iva: 21, max: 10, horaTrobada: "", trobada: "", empresa: "", guia: "", tel: "", titulacio: t("Guia de muntanya"),
    inclou: [t("Guia de muntanya titulat durant tota l'activitat"), t("Assegurança d'accidents i de responsabilitat civil"), t("Planificació de la ruta, plans alternatius i seguiment de la meteo"), t("Farmaciola i material de seguretat del grup")],
    noInclou: [t("Transport fins al punt de trobada"), t("Menjar i beguda"), t("Qualsevol servei no indicat a «Inclou»")],
    condicions: [t("L'activitat es pot modificar o anul·lar per meteorologia o per seguretat del grup; el guia decideix els canvis d'itinerari."), t("Si l'anul·lem nosaltres, retornem l'import íntegre o canviem de data."), t("Cal avisar de qualsevol problema de salut, al·lèrgia o lesió abans de la sortida.")],
    puntualitat: t("Si us plau, sigueu puntuals a l'hora de trobada. Recomanem arribar-hi 10–15 minuts abans. Si us endarreriu, truqueu al guia.")});
  function comercial(ruta) { return {...DEF(), ...store.get("comercial", {}), ...(ruta.com || {})}; }
  function nivell(s) {
    const h = s.marxa / 60, up = s.up / Math.max(1, s.dies || 1);
    return h < 3 && up < 500 ? t("Fàcil") : h < 5.5 && up < 900 ? t("Moderat") : h < 7.5 && up < 1300 ? t("Exigent") : t("Molt exigent");
  }
  const eur = x => (Math.round(x * 100) / 100).toLocaleString(LOCALE[LANG], {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " €";
  const gmaps = (la, lo) => `https://www.google.com/maps/search/?api=1&query=${la.toFixed(5)},${lo.toFixed(5)}`;
  const heatmap = (la, lo) => `https://www.strava.com/maps/global-heatmap?sport=Hike&style=standard#14/${la.toFixed(5)}/${lo.toFixed(5)}`;

  // ---------- comparació dels plans B i el pla A+ ----------
  function compara(ruta, ans) {
    const out = [];
    for (const p of ruta.plansCalc || []) {
      const an = ans[p.dia]; if (!an) continue; const W = an.wpts, fi = W[W.length - 1], wp = W.find(w => w.codi === p.desdeCodi); if (!wp) continue;
      const i0 = motor.idxDe(an.pts, wp.m), zA = motor.desnivell(an.pts, i0, an.pts.length - 1), tA = fi.t - wp.dep, kmA = an.total - wp.m;
      if (p.tipus === "A+") {
        const ult = p.pts[p.pts.length - 1], pr = motor.projecta(an.pts, ult[0], ult[1], wp.m), wj = W.reduce((b, w) => Math.abs(w.m - pr.m) < Math.abs(b.m - pr.m) ? w : b, W[0]);
        const tAp = p.min, tAtram = wj.t - wp.dep, limit = an.objectiu - 15 - (tAp + (fi.t - wj.dep));
        out.push({p, tipus: "A+", wp, wj, km: p.dist, up: p.up, dn: p.dn, min: tAp, mesKm: p.dist - (wj.m - wp.m), mesMin: tAp - tAtram, limit}); continue;
      }
      let tDest = p.min, kmDest = p.dist, upD = p.up || 0, dnD = p.dn || 0, desti = t("final de la ruta"), alFinal = true;
      if (p.tipus === "drecera" && p.fins) { const wj = W.find(w => w.id === p.fins); if (wj) { const j0 = motor.idxDe(an.pts, wj.m), z = motor.desnivell(an.pts, j0, an.pts.length - 1); tDest += fi.t - wj.dep; kmDest += an.total - wj.m; upD += z.up; dnD += z.dn; } }
      else if (p.tipus === "acces") { desti = t("accés amb vehicle") + (p.desti && p.desti.nom ? " (" + p.desti.nom + ")" : ""); alFinal = false; }
      else if (p.tipus === "refugi") { desti = t("refugi") + (p.desti && p.desti.nom ? " " + p.desti.nom : ""); alFinal = false; }
      else if (p.tipus === "tornada") desti = t("inici de la ruta");
      else if (p.tipus === "C") { desti = t("final del pla C"); }
      else if (!p.auto) desti = t("final del pla B");
      const mig = p.pts ? p.pts[Math.floor(p.pts.length / 2)] : [wp.lat, wp.lon];
      out.push({p, tipus: p.tipus, wp, desti, tDest, kmDest, upD, dnD, arribB: wp.dep + tDest, tA, kmA, upA: zA.up, dnA: zA.dn, arribA: fi.t, dif: tDest - tA, difKm: kmDest - kmA,
        sencera: {min: (wp.dep - an.sortida) + tDest, km: wp.m + kmDest, alFinal}, heat: heatmap(mig[0], mig[1])});
    }
    return out;
  }

  // ---------- mapa estàtic (teselles amb CORS, sense passar per la memòria del mapa) ----------
  const wx = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z, wy = (lat, z) => { const s = Math.sin(lat * RAD); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
  async function tesela(url) { try { const r = await fetchT(url + (url.includes("?") ? "&" : "?") + "fita=pdf", 20000, {mode: "cors", cache: "no-store"}); if (!r.ok) return null; return await createImageBitmap(await r.blob()); } catch (e) { return null; } }
  async function mapaEstatic(ruta, ans, d, W = 1500, H = 1100) {
    const an = ans[d]; if (!an) return null;
    const capa = mapa.capa() && mapa.CAPES[mapa.capa()].offline ? mapa.capa() : (cobertura.aCatalunya(an.pts[0][0], an.pts[0][1]) ? "icgc" : "ign");
    const pls = (ruta.plansCalc || []).filter(p => p.dia === d && p.pts), tots = [...an.pts, ...pls.flatMap(p => p.pts)];
    let s = 90, n = -90, w = 180, e = -180; for (const p of tots) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
    let z = 16; for (; z > 8; z--) if (wx(e, z) - wx(w, z) < W * .86 && wy(s, z) - wy(n, z) < H * .86) break;
    const cx = (wx(w, z) + wx(e, z)) / 2, cy = (wy(s, z) + wy(n, z)) / 2, x0 = cx - W / 2, y0 = cy - H / 2;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"); g.fillStyle = "#eef0ea"; g.fillRect(0, 0, W, H);
    const url = mapa.CAPES[capa].url, T = [];
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++) T.push([tx, ty]);
    for (let i = 0; i < T.length; i += 8) { const bs = await Promise.all(T.slice(i, i + 8).map(([tx, ty]) => tesela(url.replace("{z}", z).replace("{x}", tx).replace("{y}", ty)))); bs.forEach((b, k) => { if (b) g.drawImage(b, T[i + k][0] * 256 - x0, T[i + k][1] * 256 - y0, 256.5, 256.5); }); }
    const P = (la, lo) => [wx(lo, z) - x0, wy(la, z) - y0];
    const linia = (pts, col, wd, dash) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineJoin = g.lineCap = "round"; g.setLineDash([]); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = wd + 5; g.stroke(); g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = wd; g.stroke(); g.setLineDash([]); };
    for (const p of pls) linia(p.pts, p.tipus === "A+" || p.tipus === "C" ? "#15803d" : "#d97706", 5, p.tipus === "A+" ? [2, 9] : p.tipus === "C" ? [16, 6, 3, 6] : [14, 9]);
    linia(an.pts, "#b91c1c", 7, []);
    g.font = "bold 26px Arial"; g.textBaseline = "middle";
    const etiqueta = (x, y, txt, col = "#111") => { const tw = g.measureText(txt).width; g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(x + 14, y - 16, tw + 12, 32); g.fillStyle = col; g.fillText(txt, x + 20, y); };
    for (const p of pls) { const m = p.pts[Math.floor(p.pts.length / 2)], [x, y] = P(m[0], m[1]); etiqueta(x - 30, y, p.codi, p.tipus === "A+" || p.tipus === "C" ? "#15803d" : "#b45309"); }
    const fets = [];
    for (const wpt of an.wpts) {
      const [x, y] = P(wpt.lat, wpt.lon); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 5; g.strokeStyle = "#111"; g.stroke();
      const prop = fets.find(f => Math.hypot(f.x - x, f.y - y) < 36); if (prop) { prop.txt += " / " + wpt.codi; continue; } fets.push({x, y, txt: wpt.codi});
    }
    for (const f of fets) etiqueta(f.x, f.y, f.txt);
    // nord i escala
    g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.arc(70, 70, 40, 0, 7); g.fill(); g.fillStyle = "#111"; g.beginPath(); g.moveTo(70, 38); g.lineTo(54, 86); g.lineTo(70, 76); g.lineTo(86, 86); g.closePath(); g.fill(); g.font = "bold 22px Arial"; g.textAlign = "center"; g.fillText("N", 70, 26); g.textAlign = "start";
    const mpp = 156543.03 * Math.cos((s + n) / 2 * RAD) / 2 ** z, opc = [250, 500, 1000, 2000, 5000]; let m = opc[0]; for (const o of opc) if (o / mpp < 380) m = o;
    g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(W - m / mpp - 70, H - 80, m / mpp + 50, 56); g.fillStyle = "#111"; g.fillRect(W - m / mpp - 45, H - 40, m / mpp, 8); g.font = "bold 22px Arial"; g.fillText(m >= 1000 ? m / 1000 + " km" : m + " m", W - m / mpp / 2 - 70, H - 58);
    return {img: cv.toDataURL("image/jpeg", .86), atr: mapa.CAPES[capa].atr};
  }
  // ---------- perfil estàtic ----------
  function perfilEstatic(an, W = 1500, H = 360) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), pts = an.pts; if (an.senseCota) return null;
    const L = 70, R2 = 30, T = 80, B = 50, iw = W - L - R2, ih = H - T - B, lo = an.min, hi = an.max, X = m => L + m / an.total * iw, Y = z => T + (1 - (z - lo) / Math.max(1, hi - lo)) * ih;
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    g.beginPath(); g.moveTo(X(0), T + ih); pts.forEach(p => g.lineTo(X(p[3]), Y(p[2]))); g.lineTo(X(an.total), T + ih); g.closePath(); g.fillStyle = "#e9dcc3"; g.fill();
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[3]), Y(p[2])) : g.moveTo(X(p[3]), Y(p[2]))); g.strokeStyle = "#7f1d1d"; g.lineWidth = 3; g.stroke();
    g.fillStyle = "#555"; g.font = "20px Arial"; g.textAlign = "right"; g.fillText(Math.round(hi), L - 8, T + 6); g.fillText(Math.round(lo), L - 8, T + ih);
    g.textAlign = "center"; const pas = an.total > 20000 ? 5000 : 2000; for (let m = 0; m <= an.total; m += pas) g.fillText(m / 1000 + " km", X(m), H - 14);
    g.font = "bold 20px Arial"; let alt = 0;
    an.wpts.forEach((w, i) => { const x = X(w.m); g.strokeStyle = "#999"; g.setLineDash([4, 5]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, Y(w.ele ?? lo)); g.lineTo(x, 34 + (i % 2) * 24); g.stroke(); g.setLineDash([]); g.fillStyle = "#111"; g.fillText(w.codi, x, 26 + (i % 2) * 24); g.beginPath(); g.arc(x, Y(w.ele ?? lo), 5, 0, 7); g.fillStyle = "#7f1d1d"; g.fill(); alt++; });
    return cv.toDataURL("image/png");
  }
  // ---------- foto de capçalera (Wikimedia Commons, amb autor i llicència) ----------
  async function foto(ruta) {
    const cands = ruta.guia ? ["natura", "historia", "geologia", "arqueologia"].flatMap(k => ruta.guia.temes[k]).filter(x => x.foto && /wikimedia|wikipedia/.test(x.foto)) : [];
    for (const c of cands.slice(0, 6)) {
      try {
        let fitxer = decodeURIComponent(c.foto.split("/").pop().split("?")[0]).replace(/^\d+px-/, ""); if (c.foto.includes("Special:FilePath")) fitxer = decodeURIComponent(c.foto.split("Special:FilePath/")[1].split("?")[0]);
        const r = await fetchT(`https://commons.wikimedia.org/w/api.php?action=query&titles=File:${encodeURIComponent(fitxer)}&prop=imageinfo&iiprop=extmetadata|url&iiurlwidth=1400&format=json&origin=*`, 15000), j = await r.json();
        const ii = Object.values(j.query.pages)[0].imageinfo; if (!ii) continue; const info = ii[0], md = info.extmetadata || {};
        const bl = await (await fetchT(info.thumburl || info.url, 20000)).blob(); if (!/^image\//.test(bl.type)) continue;
        const data = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(bl); });
        const autor = ((md.Artist && md.Artist.value) || "").replace(/<[^>]+>/g, "").trim().slice(0, 60), llic = (md.LicenseShortName && md.LicenseShortName.value) || "";
        return {img: data, credit: [t("Foto") + ": " + (autor || "—"), llic, "Wikimedia Commons"].filter(Boolean).join(" · "), titol: c.titol};
      } catch (e) {}
    }
    return null;
  }
  // Prepara les imatges de les fitxes (es crida en generar la ruta)
  async function prepara(ruta, ans) {
    const docs = {ts: Date.now(), mapes: [], perfils: []};
    for (let d = 0; d < ans.length; d++) { if (!ans[d]) continue; try { docs.mapes[d] = await mapaEstatic(ruta, ans, d); } catch (e) { docs.mapes[d] = null; } docs.perfils[d] = perfilEstatic(ans[d]); }
    const fp = ruta.docs && ruta.docs.foto; if (fp && fp.propia) docs.foto = fp; else try { docs.foto = await foto(ruta); } catch (e) {}
    return docs;
  }

  // ---------- estils comuns (A4) ----------
  const CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;font:10.5pt/1.4 "Helvetica Neue",Arial,sans-serif;color:#1c1917}
  .doc{max-width:190mm;margin:0 auto}.cap{position:relative;border-radius:10px;overflow:hidden;background:#2f3b2f;color:#fff;padding:16px 20px;min-height:110px}
  .cap.foto{min-height:170px;background-size:cover;background-position:center}.cap.foto::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.7),rgba(0,0,0,.15))}.cap>*{position:relative}
  .cap .marca{font:800 9.5pt Arial;letter-spacing:.12em;text-transform:uppercase;color:#f3e6c6}.cap h1{font:800 22pt/1.1 Arial;margin:4px 0 6px}.cap .preu{position:absolute;right:20px;bottom:16px;text-align:right;font:800 18pt Arial}.cap .preu small{display:block;font:400 9pt Arial}
  .credit{font-size:7pt;color:#777;text-align:right;margin:2px 0 6px}
  .kpis{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin:8px 0}.kpis.k4{grid-template-columns:repeat(4,1fr)}.kpi{background:#f3efe4;border-radius:6px;padding:6px 7px;min-width:0}.kpi span{display:block;font-size:7.5pt;color:#57534e}.kpi b{display:block;font:800 10pt/1.15 Arial;overflow-wrap:anywhere;white-space:normal;overflow:visible;text-overflow:clip}
  .caixa{border:1.5px solid #7f1d1d;border-radius:6px;padding:8px 10px;font-size:9pt}.caixa.av{border-color:#dc2626;background:#fef2f2}.g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}
  h2{font:800 12.5pt Arial;color:#7f1d1d;border-bottom:2px solid #7f1d1d;margin:14px 0 6px;padding-bottom:2px;break-after:avoid}h3{break-after:avoid}.g3,.kpis,tr,figure,img{break-inside:avoid}h3{font:800 10.5pt Arial;color:#7f1d1d;margin:8px 0 4px;border-bottom:1px solid #d6cfc0}
  img.mapa{width:100%;border-radius:6px;border:1px solid #ccc;display:block}img.perfil{width:100%;display:block}ul{margin:2px 0;padding-left:16px}li{margin:1px 0}
  table{width:100%;border-collapse:collapse;font-size:8.6pt}th{background:#2f3b2f;color:#fff;text-align:left;padding:4px 5px;font-weight:700}td{padding:4px 5px;border-bottom:1px solid #e7e2d6;vertical-align:top}tr:nth-child(even) td{background:#faf7f0}
  .mut{color:#57534e}.xs{font-size:7.5pt}.ok{color:#15803d;font-weight:700}.bad{color:#b91c1c;font-weight:700}.peu{border:1.5px solid #c2410c;border-radius:6px;padding:8px 10px;margin-top:10px;display:flex;gap:14px;align-items:center;background:#fff7ed}
  .btn{background:#2f3b2f;color:#fff;border-radius:5px;padding:5px 10px;font-weight:700;text-decoration:none}.salt{page-break-before:always}a{color:#7f1d1d}`;
  const li = L => `<ul>${(L || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;

  // ---------- fitxa del client ----------
  function client(ruta, ans, op = {}) {
    const c = comercial(ruta), s = motor.resumRuta(ruta, ans.filter(Boolean)), f = ruta.fitxa || {}, docs = ruta.docs || {}, a0 = ans[0], fo = docs.foto;
    const dur = ans.reduce((x, a) => x + (a ? a.arribada - a.sortida : 0), 0), parades = ans.reduce((x, a) => x + (a ? a.parades : 0), 0), ini = a0.wpts[0];
    const trob = c.puntTrobada || {lat: ini.lat, lon: ini.lon}, mx = ans.reduce((b, a) => a && (a.max ?? 0) > (b.ele ?? 0) ? a.wpts.reduce((q, w) => (w.ele ?? 0) > (q.ele ?? 0) ? w : q) : b, {ele: -1});
    const menjar = [t("Mínim {0} l d'aigua per persona", s.marxa > 300 || [6, 7, 8].includes(+ruta.dies[0].data.split("-")[1]) ? "2" : "1,5"), s.marxa > 240 ? t("Esmorzar i dinar de motxilla") : t("Esmorzar de motxilla"), t("Alguna cosa energètica per picar (fruits secs, barretes, fruita)")];
    const met = ans.map((a, k) => a ? meteo.resum(ruta, a, k) : "").filter(Boolean).join(" ");
    return `<div class="doc"><div class="cap ${fo ? "foto" : ""}" ${fo ? `style="background-image:url('${fo.img}')"` : ""}><div class="marca">${esc(c.empresa || "Fita")}</div><h1>${esc(ruta.nom)}</h1><div>${dataLlarga(ruta.dies[0].data)}${ruta.dies.length > 1 ? " · " + t("{0} dies", ruta.dies.length) : ""}</div>${c.preu ? `<div class="preu">${esc(eur(c.preu))} / ${t("persona")}<small>${t("IVA inclòs")}</small></div>` : ""}</div>
      ${fo ? `<div class="credit">${esc(fo.credit)}</div>` : ""}
      <div class="kpis"><div class="kpi"><span>${t("Trobada")}</span><b>${esc(c.horaTrobada || "—")}</b></div><div class="kpi"><span>${t("Sortida a peu")}</span><b>${fmtHora(a0.sortida)}</b></div><div class="kpi"><span>${t("Durada aprox.")}</span><b>${fmtDur(dur)}</b></div><div class="kpi"><span>${t("Grup")}</span><b>${t("fins a {0} pers.", c.max)}</b></div>
        <div class="kpi"><span>${t("Distància")}</span><b>${fmtKm(s.dist)}</b></div><div class="kpi"><span>${t("Desnivell")}</span><b>+${Math.round(s.up)} / −${Math.round(s.dn)} m</b></div><div class="kpi"><span>${t("Temps de marxa")}</span><b>${fmtDur(s.marxa)}</b></div><div class="kpi"><span>${t("Nivell")}</span><b>${nivell({...s, dies: ruta.dies.length})}</b></div></div>
      <div class="g2"><div class="caixa"><b>${t("Punt de trobada")}:</b> ${esc(c.trobada || t("per confirmar"))}<br><a href="${gmaps(trob.lat, trob.lon)}">&gt; ${c.puntTrobada ? t("Punt de trobada al mapa (Google Maps)") : t("Inici de la ruta al mapa (Google Maps)")}</a></div><div class="caixa av"><b style="color:#dc2626">${t("Puntualitat")}:</b> ${esc(c.puntualitat)}</div></div>
      <h2 style="border:0;margin-bottom:0;color:#7f1d1d">${esc(ruta.nom)}</h2><div class="xs mut">${dataLlarga(ruta.dies[0].data)} · ${fmtKm(s.dist)} · +${Math.round(s.up)} / −${Math.round(s.dn)} m · ${t("{0} de marxa + {1} de parades", fmtDur(s.marxa), fmtDur(parades))} · ${t("punt més alt {0} m", Math.round(s.max))} · ${t("posta de sol {0}", fmtHora(a0.posta))}</div>
      ${docs.mapes && docs.mapes[0] ? `<img class="mapa" src="${docs.mapes[0].img}" style="margin-top:6px">` : ""}${docs.perfils && docs.perfils[0] ? `<img class="perfil" src="${docs.perfils[0]}">` : ""}
      <div class="g3"><div><h3>${t("Inclou")}</h3>${li(c.inclou)}<h3>${t("No inclou")}</h3>${li(c.noInclou)}</div><div><h3>${t("Material personal")}</h3>${li((f.material && f.material.persona) || [])}</div><div><h3>${t("Menjar i aigua")}</h3>${li(menjar)}</div></div>
      <table style="margin-top:8px"><tr><td style="width:24mm;background:none"><b style="color:#7f1d1d">${t("Meteo")}</b></td><td style="background:none">${esc(met)}<br><span class="mut">${t("La revisarem abans de sortir: si el temps no acompanya, farem un pla alternatiu.")}</span></td></tr>
      ${c.preu ? `<tr><td style="background:none"><b style="color:#7f1d1d">${t("Preu i condicions")}</b></td><td style="background:none"><b>${t("{0} per persona, IVA inclòs (grup de fins a {1} persones).", eur(c.preu), c.max)}</b>${li(c.condicions)}</td></tr>` : `<tr><td style="background:none"><b style="color:#7f1d1d">${t("Condicions")}</b></td><td style="background:none">${li(c.condicions)}</td></tr>`}</table>
      ${op.gpx ? `<p style="margin:10px 0"><a href="data:application/gpx+xml;base64,${b64(op.gpx)}" download="${esc(op.nomGpx || "ruta.gpx")}" style="font-weight:700;color:#7f1d1d">⤓ ${t("Descarregar el track (GPX) per al GPS o el mòbil")}</a></p>` : ""}
      <div class="peu"><b style="color:#c2410c">${t("Emergències")}: 112</b> · ${t("Guia")}: ${esc(c.guia || "—")}${c.tel ? " · " + esc(c.tel) : ""} · ${esc(c.empresa || "Fita")}</div>
      ${docs.mapes && docs.mapes[0] ? `<div class="xs mut" style="margin-top:4px">${esc(docs.mapes[0].atr)}</div>` : ""}</div>`;
  }

  // ---------- fitxa tècnica del guia ----------
  function fitxaGuia(ruta, ans) {
    const c = comercial(ruta), s = motor.resumRuta(ruta, ans.filter(Boolean)), f = ruta.fitxa || {}, docs = ruta.docs || {}, n = c.max || (ruta.grup && ruta.grup.persones) || 1, total = (c.preu || 0) * n, base = total / (1 + (c.iva || 0) / 100);
    const cmp = compara(ruta, ans);
    let h = `<div class="doc"><div class="cap"><div class="marca">${esc(c.empresa || "Fita")} · ${t("Fitxa tècnica del guia")}</div><h1>${esc(ruta.nom)}</h1><div>${dataLlarga(ruta.dies[0].data)}</div><div class="preu" style="font-size:11pt">${t("Guia")}<small style="font-size:10pt">${esc(c.guia || "—")}<br>${esc(c.titulacio || "")}</small></div></div>
      <div class="kpis k4"><div class="kpi"><span>${t("Grup")}</span><b>${n} ${t("pers.")}</b></div><div class="kpi"><span>${t("Preu / persona")}</span><b>${c.preu ? eur(c.preu) : "—"}</b></div><div class="kpi"><span>${t("Total grup")}</span><b>${c.preu ? eur(total) : "—"}</b></div><div class="kpi"><span>${t("Base + IVA {0} %", c.iva)}</span><b>${c.preu ? eur(base) + " + " + eur(total - base) : "—"}</b></div>
        <div class="kpi"><span>${t("Trobada")}</span><b>${esc(c.horaTrobada || "—")}</b></div><div class="kpi"><span>${t("Nivell")}</span><b>${nivell({...s, dies: ruta.dies.length})}</b></div><div class="kpi"><span>${t("Total")}</span><b>${fmtKm(s.dist)}</b></div><div class="kpi"><span>${t("Desnivell")}</span><b>+${Math.round(s.up)} / −${Math.round(s.dn)}</b></div></div>
      <p class="xs mut">${t("Temps: MIDE (5 km/h en pla, 400 m/h de pujada, 600 m/h de baixada) × {0} per al grup, més {1} min de parades per hora. Hora límit: l'última hora de sortida que permet arribar abans de l'hora objectiu o del lloc segur (posta − 30 min). Punt de trobada: {2}.", fmtNum(ruta.ritme.factor, 2), ruta.ritme.paradaH ?? 10, esc(c.trobada || t("per confirmar")))}</p>`;
    ans.forEach((an, d) => {
      if (!an) return; const dd = ruta.dies[d];
      h += `<h2>${ruta.dies.length > 1 ? t("Dia {0}", d + 1) + " · " : ""}${esc(dd.nom || ruta.nom)}</h2><p><b>${dataLlarga(dd.data)}</b> · ${t("sortida")} ${fmtHora(an.sortida)}${dd.objectiu ? " · " + t("hora objectiu d'arribada {0}", dd.objectiu) : ""} · ${t("arribada prevista {0}", fmtHora(an.arribada))} · ${t("sol: surt {0}, es pon {1}", fmtHora(an.surt), fmtHora(an.posta))}</p>
        <table><tr><th>${t("Punt")}</th><th>${t("Alt.")}</th><th>${t("km acum.")}</th><th>D+</th><th>D−</th><th>${t("Temps acum.")}</th><th>${t("Prevista")}</th><th>${t("Límit")}</th><th>${t("Parada")}</th></tr>` +
        an.wpts.map((w, i) => { const tr = an.trams[i - 1], acc = w.t - an.sortida - (an.wpts.slice(0, i).reduce((x, q) => x + q.par, 0)); return `<tr><td><b>${w.codi}</b> ${esc(w.nom)}${w.criteri ? `<br><span class="xs mut">${esc(w.criteri)}</span>` : ""}</td><td>${Math.round(w.ele ?? 0)}</td><td>${tr ? fmtNum(tr.dist / 1000, 2) : "—"}<br><span class="mut">${fmtNum(w.m / 1000, 2)}</span></td><td>${tr ? Math.round(tr.up) : "—"}</td><td>${tr ? Math.round(tr.dn) : "—"}</td><td>${tr ? fmtDur(tr.min) : "—"}<br><span class="mut">${fmtDur(acc)}</span></td><td><b>${fmtHora(w.t)}</b></td><td>${w.decisio || i ? fmtHora(w.limit) : "—"}</td><td>${w.par ? w.par + " min" : ""}</td></tr>`; }).join("") +
        `<tr><td><b>${t("Total")}</b></td><td>${Math.round(an.max ?? 0)}<br><span class="mut">${t("màx")}</span></td><td><b>${fmtNum(an.total / 1000, 2)}</b></td><td><b>${Math.round(an.up)}</b></td><td><b>${Math.round(an.dn)}</b></td><td><b>${fmtDur(an.marxa)}</b><br><span class="mut">+ ${fmtDur(an.parades)} ${t("parades")}</span></td><td><b>${fmtHora(an.arribada)}</b></td><td></td><td></td></tr></table>`;
      if (docs.mapes && docs.mapes[d]) h += `<div class="salt"></div><img class="mapa" src="${docs.mapes[d].img}"><p class="xs mut">${esc(docs.mapes[d].atr)}. ${t("Track en vermell, plans B en taronja discontinu, pla A+ en verd puntejat.")}</p>`;
      if (docs.perfils && docs.perfils[d]) h += `<img class="perfil" src="${docs.perfils[d]}">`;
      const B = cmp.filter(x => x.p.dia === d && x.tipus !== "A+");
      if (B.length) h += `<h2>${t("Plans B")}</h2><p class="xs">${t("El que importa en una emergència: quant trigarem a arribar al destí (final, pista o refugi) si prenem el pla B des del punt on surt, comparat amb continuar pel pla A. Temps amb parades.")}</p>
        <table><tr><th>${t("Pla")}</th><th>${t("Surt de · pas previst")}</th><th>${t("Des d'aquí fins al destí amb el pla B")}</th><th>${t("Des d'aquí fins al final seguint el pla A")}</th><th>${t("Diferència")}</th><th>${t("Ruta sencera amb el pla B")}</th></tr>` +
        B.map(x => `<tr><td><b>${x.p.codi}</b></td><td>${x.wp.codi} ${esc(x.wp.nom)}<br><span class="mut">${t("pas previst {0}", fmtHora(x.wp.t))}</span></td><td>${t("destí")}: <b>${esc(x.desti)}</b><br><b>${fmtDur(x.tDest)}</b><br>${fmtKm(x.kmDest, 2)} · +${Math.round(x.upD)} / −${Math.round(x.dnD)} m<br>${t("arribada ≈ {0}", fmtHora(x.arribB))}</td><td>${fmtDur(x.tA)}<br>${fmtKm(x.kmA, 2)} · +${Math.round(x.upA)} / −${Math.round(x.dnA)} m<br>${t("arribada ≈ {0}", fmtHora(x.arribA))}</td><td class="${x.dif < 0 ? "ok" : "bad"}">${x.dif < 0 ? "−" : "+"}${fmtDur(Math.abs(x.dif))}<br><span class="mut" style="font-weight:400">${x.difKm < 0 ? "−" : "+"}${fmtKm(Math.abs(x.difKm), 2)}</span></td><td>${t("{0} de marxa", fmtDur(x.sencera.min))}<br>${fmtKm(x.sencera.km, 2)}${x.sencera.alFinal ? "" : "<br><span class='mut'>" + t("(acaba al destí del pla B, no al final)") + "</span>"}</td></tr>
          <tr><td colspan="6" class="xs">${esc(x.p.nom)}${x.p.vies && x.p.vies.noms && x.p.vies.noms.length ? " · " + esc(x.p.vies.noms.join(", ")) : ""}${x.p.quan ? " — " + esc(x.p.quan) : ""} · <a href="${x.heat}">heatmap</a></td></tr>`).join("") + `</table><p class="xs mut">${t("Calculats sobre els camins d'OpenStreetMap: comprova'ls al terreny i amb el heatmap abans de la sortida.")}</p>`;
      const AP = cmp.filter(x => x.p.dia === d && x.tipus === "A+");
      if (AP.length) h += `<h2>${t("Pla A+ · ampliació opcional")}</h2><table><tr><th>${t("Pla")}</th><th>${t("Surt de → torna a")}</th><th>km</th><th>D+ / D−</th><th>${t("Temps")}</th><th>${t("Més que el pla A")}</th><th>${t("Decisió")}</th></tr>` +
        AP.map(x => `<tr><td><b>A+</b></td><td>${x.wp.codi} → ${x.wj.codi}<br><span class="mut">${esc(x.p.nom)}</span></td><td>${fmtNum(x.km / 1000, 2)}</td><td>+${Math.round(x.up)} / −${Math.round(x.dn)}</td><td>${fmtDur(x.min)}</td><td>+${fmtKm(Math.max(0, x.mesKm), 1)} · +${fmtDur(Math.max(0, x.mesMin))}</td><td>${t("a {0} abans de les {1}", x.wp.codi, `<b>${fmtHora(x.limit)}</b>`)}<br><span class="mut">${t("pas previst {0}", fmtHora(x.wp.t))}</span></td></tr>`).join("") + `</table><p class="xs mut">${t("Hora de decisió: arribant a l'hora objectiu amb 15 min de marge, fent l'A+ i la resta de la ruta.")}</p>`;
      const pp = meteo.perPunts(ruta, an, d);
      if (pp && pp.some(x => x.v)) h += `<h2>${t("Meteo als punts de pas")}</h2><table><tr><th>${t("Punt")}</th><th>${t("Hora")}</th><th>${t("Cel")}</th><th>${t("T (sens.)")}</th><th>${t("Vent / ratxa km/h")}</th><th>${t("Pluja")}</th></tr>` +
        pp.map(x => x.v ? `<tr><td>${x.w.codi} ${esc(x.w.nom)}</td><td>${fmtHora(x.w.t)}</td><td>${esc(t(meteo.WMO[x.v.code] || ""))}</td><td>${Math.round(x.v.t)} (${Math.round(x.v.at)}) °C</td><td>${cardinal(x.v.wd)} ${Math.round(x.v.ws)} / ${Math.round(x.v.wg)}</td><td>${Math.round(x.v.pp ?? 0)} %</td></tr>` : "").join("") + `</table><p class="xs mut">${t("Previsió Open-Meteo a la coordenada i l'alçada de cada punt, per a l'hora de pas prevista · consultada {0}.", meteo.edatTxt(meteo.dades(ruta.id)))}</p>`;
      h += `<h2>${t("Coordenades dels punts")} (UTM ${utm(an.pts[0][0], an.pts[0][1]).zona} ETRS89)</h2><table><tr><th>${t("Punt")}</th><th>X</th><th>Y</th><th>${t("Alt.")}</th><th>Lat, lon</th></tr>` +
        an.wpts.map(w => { const u = utm(w.lat, w.lon); return `<tr><td>${w.codi} ${esc(w.nom)}</td><td>${u.x}</td><td>${u.y}</td><td>${Math.round(w.ele ?? 0)}</td><td>${w.lat.toFixed(5)}, ${w.lon.toFixed(5)}</td></tr>`; }).join("") + `</table>`;
    });
    const C = (ruta.plansCalc || []).filter(p => p.tipus === "C");
    const FC = ruta.guia ? guia.fils(ruta.guia, ans[0]) : [];
    if (FC.length) h += `<h2>${t("Fils conductors de la interpretació")}</h2>` + FC.map(f => `<p><b style="color:${f.col}">${esc(f.q)}</b><br><span class="mut">${esc(f.intro)}</span></p><table>${f.parades.map(p => `<tr><td><b>${esc(p.codi)}</b> ${fmtHora(p.t)}</td><td><b>${esc(p.titol)}</b> · ${esc(p.text)}</td></tr>`).join("")}</table><p class="xs mut"><i>${esc(f.tancament)}</i></p>`).join("");
    h += `<h2>${t("Plans alternatius (pla C)")}</h2>${C.length ? C.map(p => `<p><b>${p.codi}</b> · ${esc(p.nom)} · ${fmtKm(p.dist)} · +${Math.round(p.up || 0)} m · ${fmtDur(p.min)}</p>`).join("") : ""}${f.planC ? `<p><b>${esc(f.planC.nom)}</b>: ${esc(f.planC.descripcio)}</p>` : ""}${!C.length && !f.planC ? `<p class="xs mut">${t("Pla C sense omplir.")}</p>` : ""}
      <h2>${t("Telèfons")}</h2><table>${(f.telefons || [{nom: t("Emergències"), tel: "112"}]).map(x => `<tr><td><b>${esc(x.nom)}</b></td><td><b>${esc(x.tel)}</b></td><td class="mut">${esc(x.font || "")}</td></tr>`).join("")}</table>
      <div class="g2"><div><h2>${t("Material de grup")}</h2>${li((f.material && f.material.grup) || [])}</div><div><h2>${t("Abans de sortir")}</h2>${li([t("Meteo: isòbares i fronts (setmana abans), taula per punts i avisos (3 dies abans), radar el matí"), t("Restriccions d'accés al medi natural i incendis"), t("Reserves i telèfons del pla C confirmats"), t("Salut, al·lèrgies i material de cada client"), t("Contacte extern avisat amb l'hora de tornada"), t("Mapes descarregats a l'app i bateria carregada")])}</div></div>
      ${f.riscos ? `<h2>${t("Matriu de riscos")}</h2><table><tr><th>${t("Risc")}</th><th>${t("On")}</th><th>${t("Mesura")}</th><th>${t("Llindar")}</th></tr>${f.riscos.map(r => `<tr><td>${esc(r.risc)}</td><td>${esc(r.on)}</td><td>${esc(r.mesura)}</td><td>${esc(r.llindar)}</td></tr>`).join("")}</table>` : ""}
      ${f.llindars ? `<h2>${t("Llindars que activen B o C")}</h2><table>${f.llindars.map(l => `<tr><td>${esc(l.factor)}</td><td>${esc(l.llindar)}</td><td><b>${esc(l.pla)}</b></td></tr>`).join("")}</table>` : ""}
      ${ruta.cob && ruta.cob.some(Boolean) ? `<h2>${t("Cobertura mòbil estimada")}</h2><p>${ruta.cob.map((cb, k) => cb ? `${ruta.dies.length > 1 ? t("Dia {0}", k + 1) + ": " : ""}${cb.pct} %${cb.trams.length ? " · " + t("Sense cobertura") + ": " + cb.trams.map(x => x.de + "–" + x.a).join(", ") : ""}` : "").filter(Boolean).join("<br>")}</p>` : ""}
      <h2>${t("Informació per al client")}</h2><div class="g2"><div><h3>${t("Inclou")}</h3>${li(c.inclou)}</div><div><h3>${t("No inclou")}</h3>${li(c.noInclou)}</div></div>
      <p class="xs mut">${t("Generada amb Fita el {0}.", new Date().toLocaleString(LOCALE[LANG]))}</p></div>`;
    return h;
  }
  const b64 = txt => { const b = new TextEncoder().encode(txt); let x = ""; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(x); };
  // foto pròpia del guia per a la capçalera (es redueix a JPEG)
  async function fotoPropia(fitxer, credit) {
    const bm = await createImageBitmap(fitxer, {imageOrientation: "from-image"}).catch(() => null); if (!bm) throw new Error(t("No s'ha pogut llegir la imatge"));
    const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), cv = document.createElement("canvas"); cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k);
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bm, 0, 0, cv.width, cv.height);
    return {img: cv.toDataURL("image/jpeg", .82), credit: credit || "", propia: true};
  }
  // missatge curt per enviar al client per WhatsApp
  function missatge(ruta, ans) {
    const c = comercial(ruta), s = motor.resumRuta(ruta, ans.filter(Boolean)), a0 = ans[0];
    return [`*${ruta.nom}*`, dataLlarga(ruta.dies[0].data), c.horaTrobada || c.trobada ? `${t("Trobada")}: ${[c.horaTrobada, c.trobada].filter(Boolean).join(" · ")}` : "",
      `${fmtKm(s.dist)} · +${Math.round(s.up)} m · ${t("Nivell")}: ${nivell({...s, dies: ruta.dies.length})}`, a0 ? `${t("Durada aprox.")}: ${fmtDur(a0.arribada - a0.sortida)}` : "",
      c.preu ? t("{0} per persona, IVA inclòs (grup de fins a {1} persones).", eur(c.preu), c.max) : "", c.puntualitat, c.guia ? `${t("Guia")}: ${c.guia}${c.tel ? " · " + c.tel : ""}` : ""].filter(Boolean).join("\n");
  }
  // ---------- impressió (PDF) i compartir ----------
  // dins de l'app, els estils de la fitxa només afecten la fitxa (no el cos de l'app)
  const CSS_APP = () => CSS.replace("*{box-sizing:border-box}", ".fpdf,.fpdf *{box-sizing:border-box}").replace("body{", ".fpdf{");
  function imprimeix(html) { const el = $("#imprimir"); el.innerHTML = `<style>${CSS_APP()}</style><div class="fpdf">${html}</div>`; window.print(); }
  // PDF fet dins de l'app (html2pdf.js: html2canvas + jsPDF, desat amb l'app per funcionar sense cobertura).
  // Funciona a tots els mòbils, també on «Imprimir» no fa res (iPhone amb l'app a la pantalla d'inici, Firefox d'Android…).
  let carregant = null;
  const carregaPdf = () => window.html2pdf ? Promise.resolve() : carregant || (carregant = new Promise((ok, ko) => {
    const s = document.createElement("script"); s.src = "js/vendor/html2pdf.bundle.min.js"; s.onload = ok; s.onerror = () => { carregant = null; ko(new Error(t("No s'ha pogut carregar el generador de PDF. Obre l'app un cop amb connexió."))); }; document.head.appendChild(s); }));
  async function pdf(html) {
    await carregaPdf();
    const box = document.createElement("div"); box.style.cssText = "position:fixed;left:-12000px;top:0;width:718px;background:#fff;color:#1c1917;z-index:-1";
    box.innerHTML = `<style>${CSS_APP()}.fpdf .doc{max-width:none}</style><div class="fpdf">${html}</div>`; document.body.appendChild(box);
    try {
      await Promise.all([...box.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
      const h = box.scrollHeight, escala = Math.max(1, Math.min(2, Math.sqrt(14e6 / (718 * h)))); // els mòbils limiten la mida del llenç
      return await html2pdf().set({margin: [10, 10, 12, 10], image: {type: "jpeg", quality: .9}, html2canvas: {scale: escala, useCORS: true, backgroundColor: "#ffffff", logging: false},
        jsPDF: {unit: "mm", format: "a4", orientation: "portrait"}, pagebreak: {mode: ["css", "legacy"], avoid: ["tr", ".kpis", ".g3", "h2", "h3", "img", ".peu", ".cap"]}}).from(box.querySelector(".fpdf")).outputPdf("blob");
    } finally { box.remove(); }
  }
  const document_ = (titol, html) => `<!DOCTYPE html><html lang="${LANG}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titol)}</title><style>${CSS}body{padding:10px}</style></head><body>${html}</body></html>`;
  return {DEF, comercial, nivell, compara, prepara, client, guia: fitxaGuia, imprimeix, pdf, carregaPdf, mapaEstatic, document: document_, fotoPropia, missatge};
})();
