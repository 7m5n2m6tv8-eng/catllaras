// Fita · aplicació: biblioteca de rutes, importació de GPX, pantalles (Ara, Mapa, Fitxa, Meteo, 112),
// assistent IA, edició de la fitxa, impressió i mode prova.
"use strict";
const VERSIO = "1.0.0";
let R = null, ANS = [], D = 0, PLA = "A", VISTA = store.get("vista", "rutes"), LLISTA = [], estatOff = null, perfilAra = null, perfilFitxa = null;
const C = id => document.getElementById(id);
const svgI = (n, st = "") => `<svg class="i" style="${st}"><use href="#i-${n}"/></svg>`;
const codiCls = w => w.decisio ? "dec" : w.cat === "inici" ? "ini" : w.cat === "final" ? "fi" : "";

// ---------- Tema ----------
function aplicaTema() { const t = store.get("tema", "auto"); if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; $$("#segTema button").forEach(b => b.classList.toggle("on", b.dataset.v === t)); }

// ---------- Anàlisi ----------
function analitzaRuta(ruta) {
  const ans = ruta.dies.map(d => { try { return motor.analitza(d, ruta.ritme); } catch (e) { return null; } });
  // plans B i C: importats (GPX) i proposats automàticament
  const pls = [];
  (ruta.plans || []).forEach(p => { const an = ans[p.dia]; if (!an) return; const a = motor.analitzaPla(p, an, ruta.ritme); pls.push({...p, ...a, dist: a.total, importat: true}); });
  let n = pls.filter(p => /^B/.test(p.codi)).length;
  (ruta.plansAuto || []).forEach(p => { const an = ans[p.dia]; if (!an) return; const w = an.wpts.find(x => x.id === p.desde); if (!w) return; pls.push({...p, codi: "B" + (++n), desdeCodi: w.codi}); });
  (ruta.valPlans || []).forEach(v => { const p = pls.find(x => x.codi === v.codi); if (p) { p.valoracio = v.valoracio; if (!p.quan) p.quan = v.quan; } });
  // el pla de cada punt de decisió
  ans.forEach((an, d) => an && an.wpts.forEach(w => { const p = pls.find(x => x.dia === d && x.desdeCodi === w.codi); if (p) w.plaB = p.codi; }));
  ruta.plansCalc = pls;
  return ans;
}
async function desa() { if (R) await db.desa(R); }
async function recalcula(desar = true) { ANS = analitzaRuta(R); if (desar) await desa(); pintaTot(); }

// ---------- Fase de la ruta ----------
function fase() {
  if (!R) return {tipus: "cap", txt: ""};
  if (seguiment.simulant()) return {tipus: "ruta", txt: "Mode prova (hora simulada)", sim: true};
  const avui = isoAvui(), dd = R.dies.map(d => d.data), pri = dd[0], ult = dd[dd.length - 1];
  if (!pri) return {tipus: "preparacio", txt: "Sense data"};
  if (dd.includes(avui)) return {tipus: "ruta", txt: R.dies.length > 1 ? `Dia de ruta (${dd.indexOf(avui) + 1}/${dd.length})` : "Dia de ruta"};
  const n = diesEntre(avui, pri);
  if (n > 0) return {tipus: "preparacio", txt: n === 1 ? "Preparació · és demà" : `Preparació · falten ${n} dies`, dies: n};
  return {tipus: "acabada", txt: diesEntre(ult, avui) === 1 ? "Ruta feta ahir" : "Ruta feta", dies: n};
}
const an = () => ANS[D];
function anPla() { // anàlisi del pla que se segueix (A o un pla B amb traçat)
  if (PLA === "A") return an();
  const p = (R.plansCalc || []).find(x => x.codi === PLA); if (!p || !p.pts || p.linia) return null;
  const w = an().wpts.find(x => x.codi === p.desdeCodi), ini = w && seguiment.marques()[w.id] !== undefined ? fmtHora(seguiment.marques()[w.id]) : (w ? fmtHora(w.dep) : R.dies[D].sortida);
  try { return motor.analitza({pts: p.pts.map(q => [q[0], q[1], q[2]]), wpts: [], data: R.dies[D].data, sortida: ini, objectiu: R.dies[D].objectiu}, R.ritme); } catch (e) { return null; }
}

// ---------- Rutes ----------
async function carregaLlista() { LLISTA = await db.totes(); }
async function obre(id, vista) {
  R = await db.una(id); if (!R) return;
  store.set("rutaActiva", id); ANS = analitzaRuta(R);
  const avui = isoAvui(), iD = R.dies.findIndex(d => d.data === avui); D = iD >= 0 ? iD : Math.min(store.get("dia_" + id, 0), R.dies.length - 1);
  PLA = store.get("pla_" + id, "A"); if (PLA !== "A" && !(R.plansCalc || []).some(p => p.codi === PLA && p.dia === D)) PLA = "A";
  seguiment.obreRuta(R.id + (PLA === "A" ? "" : "·" + PLA), D);
  mapa.setRuta(R, ANS, D, true); mapa.setPla(PLA === "A" ? null : PLA); mapa.setRastre(seguiment.rastre());
  pintaTot(); if (vista) vesA(vista);
}
function posaDia(d) { D = d; store.set("dia_" + R.id, d); PLA = "A"; store.set("pla_" + R.id, "A"); seguiment.obreRuta(R.id, D); mapa.setRuta(R, ANS, D, true); mapa.setPla(null); mapa.setRastre(seguiment.rastre()); pintaTot(); }
function posaPla(c) { PLA = c; store.set("pla_" + R.id, c); seguiment.obreRuta(R.id + (c === "A" ? "" : "·" + c), D); mapa.setPla(c === "A" ? null : c); mapa.setRastre(seguiment.rastre()); pintaAra(); }

function pintaLlista() {
  const el = C("llistaRutes");
  if (!LLISTA.length) { el.innerHTML = `<div class="buit">${svgI("rutes")}<p><b>Encara no tens cap ruta.</b></p><p class="small mut">Importa el GPX de la teva propera sortida o prova amb la ruta d'exemple.</p></div>`; return; }
  el.innerHTML = `<h2>${LLISTA.length} ${LLISTA.length === 1 ? "ruta" : "rutes"}</h2>` + LLISTA.map(r => {
    const t = r.resum || {}, act = R && R.id === r.id;
    return `<div class="ruta"><canvas class="mini" data-mini="${r.id}"></canvas><div class="esp"><b>${esc(r.nom)} ${act ? '<span class="chip ac">activa</span>' : ""}</b>
      <div class="small mut">${r.dies.length > 1 ? r.dies.length + " dies · " : ""}${dataLlarga(r.dies[0].data)}${t.dist ? " · " + fmtKm(t.dist) + " · +" + Math.round(t.up) + " m · " + fmtDur(t.marxa) : ""}</div>
      <div class="fila" style="margin-top:6px"><button class="btn sm ${act ? "" : "ac"}" data-obre="${r.id}">${act ? "Oberta" : "Obrir"}</button><button class="btn sm ghost" data-copia="${r.id}">Còpia</button><button class="btn sm ghost" data-esborra="${r.id}">Esborrar</button></div></div></div>`;
  }).join("");
  $$("canvas[data-mini]", el).forEach(cv => { const r = LLISTA.find(x => x.id === cv.dataset.mini); miniatura(cv, r); });
}
function miniatura(cv, r) {
  const c = cv.getContext("2d"), dpr = devicePixelRatio || 1, W = 64, H = 48; cv.width = W * dpr; cv.height = H * dpr; c.scale(dpr, dpr);
  const pts = r.dies.flatMap(d => d.pts); if (pts.length < 2) return; let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
  const k = Math.cos((s + n) / 2 * RAD), sx = (W - 10) / Math.max(1e-6, (e - w) * k), sy = (H - 10) / Math.max(1e-6, n - s), sc = Math.min(sx, sy), ox = (W - (e - w) * k * sc) / 2, oy = (H - (n - s) * sc) / 2;
  r.dies.forEach((d, i) => { c.beginPath(); d.pts.forEach((p, j) => { const x = ox + (p[1] - w) * k * sc, y = oy + (n - p[0]) * sc; j ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = ["#2f6b3a", "#1d5fb8", "#b45f06"][i % 3]; c.lineWidth = 2; c.stroke(); });
}

// ---------- Importació ----------
let pendents = null;
async function llegeixFitxers(files) {
  const tracks = [], wpts = []; let nom = "";
  for (const f of files) {
    try { const g = gpx.llegeix(await f.text(), f.name); if (!nom) nom = g.nom; g.tracks.forEach(t => tracks.push({...t, fitxer: f.name, nom: t.nom || f.name.replace(/\.(gpx|kml)$/i, "")})); wpts.push(...g.wpts); }
    catch (e) { avis(f.name + ": " + e.message, "bad"); }
  }
  if (!tracks.length) return;
  if (files.length > 1 && tracks.length > 1) nom = nom.replace(/\b(dia|day|d)\s*\d\b.*$/i, "").trim() || nom;
  pendents = {nom, tracks, wpts}; obreImport();
}
function rolDefecte(t, i, tots) {
  const s = (t.nom + " " + t.fitxer).toLowerCase();
  const m = s.match(/\b(?:pla|plan)\s*([bc])\s*(\d?)/) || s.match(/\b([bc])(\d)\b/) || t.nom.toLowerCase().match(/^\s*([bc])\d*\s*[·:\-–]/);
  if (m) return m[1].toUpperCase() === "C" ? "C" : "B";
  const dm = s.match(/\b(?:dia|day|etapa|d)\s*(\d)/); if (dm) return "D" + dm[1];
  return "D" + (tots.filter((x, j) => j < i && !/^(B|C)/.test(rolDefecte(x, j, tots))).length + 1);
}
function obreImport() {
  const p = pendents, dema = isoSuma(isoAvui(), 1);
  const rols = p.tracks.map((t, i, a) => rolDefecte(t, i, a)), nd = Math.max(1, ...rols.filter(r => r[0] === "D").map(r => +r.slice(1)));
  const opts = r => [...Array(Math.max(nd, 4)).keys()].map(k => `<option value="D${k + 1}" ${r === "D" + (k + 1) ? "selected" : ""}>Dia ${k + 1}</option>`).join("") + `<option value="B" ${r === "B" ? "selected" : ""}>Pla B</option><option value="C" ${r === "C" ? "selected" : ""}>Pla C</option><option value="X">No fer servir</option>`;
  C("importCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fImport">${svgI("x")}</button><h1 class="titol" style="font-size:21px">Nova ruta</h1>
    <label class="camp">Nom de la ruta<input type="text" id="imNom" value="${esc(p.nom)}"></label>
    <div class="g2"><label class="camp">Data del primer dia<input type="date" id="imData" value="${dema}"></label><label class="camp">Hora de sortida<input type="time" id="imHora" value="09:00"></label></div>
    <div class="g2"><label class="camp">Ritme del grup<select id="imRitme">${motor.RITMES.map(r => `<option value="${r.f}" ${r.f === 1.2 ? "selected" : ""}>×${fmtNum(r.f, 2)} · ${r.t}</option>`).join("")}</select></label>
    <label class="camp">Persones<input type="number" id="imN" value="10" min="1" max="60"></label></div>
    <h3>Tracks (${p.tracks.length}) · ${p.wpts.length} waypoints</h3>
    ${p.tracks.map((t, i) => { const pr = motor.prepara(t.pts).pts; return `<div class="fila nw" style="border-top:1px solid var(--line);padding:8px 0"><div class="esp"><b class="small">${esc(t.nom)}</b><div class="xs mut">${fmtKm(pr.length ? pr[pr.length - 1][3] : 0)} · ${t.pts.length} punts${t.pts[0][2] == null ? " · sense cota" : ""}</div></div><select data-rol="${i}" style="width:auto;min-width:120px">${opts(rols[i])}</select></div>`; }).join("")}
    <p class="xs mut">Cada dia necessita un track. Els plans B i C s'enganxen al punt del pla A d'on surten. Després de crear-la, Fita genera la fitxa (pots continuar sense cobertura).</p>
    <button class="btn ac ple" id="imCrea" style="margin-top:6px">${svgI("ia")}Crear la ruta i generar la fitxa</button>`;
  C("fImport").classList.add("on");
  C("imCrea").onclick = creaRuta;
}
async function creaRuta() {
  const p = pendents, rols = $$("[data-rol]").map(s => s.value), data = C("imData").value || isoAvui(), hora = C("imHora").value || "09:00";
  const dies = [], plans = [];
  p.tracks.forEach((t, i) => { const r = rols[i]; if (r[0] === "D") { const k = +r.slice(1) - 1; (dies[k] = dies[k] || {pts: [], nom: ""}); dies[k].pts.push(...t.pts); dies[k].nom = dies[k].nom || t.nom; } });
  const dd = dies.filter(Boolean); if (!dd.length) { avis("Cal com a mínim un track com a dia.", "bad"); return; }
  const ruta = {id: uid(), nom: C("imNom").value.trim() || p.nom, creat: Date.now(), ritme: {factor: +C("imRitme").value, paradaH: 10}, grup: {persones: +C("imN").value || 10},
    dies: dd.map((d, k) => ({id: uid(), nom: d.nom, data: isoSuma(data, k), sortida: k ? "08:00" : hora, objectiu: "", pts: d.pts.map(q => [q[0], q[1], q[2]]), wpts: []})), plans: [], plansAuto: [], fitxa: null};
  // waypoints: al dia del track més proper
  for (const w of p.wpts) {
    let best = null; ruta.dies.forEach((d, k) => { const pr = motor.projecta(motor.prepara(d.pts).pts, w.lat, w.lon); if (pr && (!best || pr.dist < best.dist)) best = {k, dist: pr.dist}; });
    const esCodi = /^[A-Za-z]{1,3}\d{1,3}[a-z]?$/.test(w.nom.trim()); if (best && best.dist < 300) ruta.dies[best.k].wpts.push({id: uid(), nom: esCodi && w.desc ? w.desc : w.nom, codiGpx: esCodi ? w.nom.trim() : null, lat: w.lat, lon: w.lon, ele: w.ele, desc: w.desc, cat: catDeNom(w.nom + " " + (w.desc || ""), w.tipus), tipus: "gpx", parada: 0, decisio: false, notes: esCodi ? "" : w.desc || ""});
  }
  let nb = 0;
  p.tracks.forEach((t, i) => { const r = rols[i]; if (r !== "B" && r !== "C") return;
    let dia = 0, bd = 1e9; ruta.dies.forEach((d, k) => { const pr = motor.projecta(motor.prepara(d.pts).pts, t.pts[0][0], t.pts[0][1]); if (pr.dist < bd) { bd = pr.dist; dia = k; } });
    const codi = r === "C" ? "C" : "B" + (++nb); ruta.plans.push({id: uid(), codi, tipus: r, nom: t.nom.replace(/^\s*(?:(?:pla|plan)\s*)?[bc]\d?\s*[·:\-–]\s*/i, "") || codi, dia, quan: "", pts: t.pts.map(q => [q[0], q[1], q[2]])}); });
  C("fImport").classList.remove("on");
  await db.desa(ruta); await carregaLlista(); await obre(ruta.id);
  await genera();
}
function catDeNom(n, sym = "") {
  const s = (n + " " + sym).toLowerCase();
  return /\b(cim|pic|tossa|puig|tuc|pico|summit|peak)\b/.test(s) ? "cim" : /\b(coll|collada|port|collado|puerto|pass)\b/.test(s) ? "coll" : /\b(font|fuente|spring|water)\b/.test(s) ? "font" : /\b(refugi|refugio|xalet|hut|cabana|cabaña|barraca)\b/.test(s) ? "refugi" : /\b(mirador|viewpoint)\b/.test(s) ? "mirador" : /\b(poble|pueblo|village|monestir|esglesia|ermita)\b/.test(s) ? "poble" : /\b(pas|grimpada|via ferrata|cadena|corda)\b/.test(s) ? "pas" : "punt";
}
async function genera() {
  if (!R) return;
  C("genPassos").innerHTML = ""; C("genOk").style.display = "none"; C("fGen").classList.add("on");
  const pinta = log => { C("genPassos").innerHTML = log.map(([t, ok]) => `<li class="fila nw small">${svgI(ok ? "ok" : "info", `width:18px;height:18px;color:var(--${ok ? "ok" : "warn"})`)}<span>${esc(t)}</span></li>`).join(""); };
  try { await ia.generaFitxa(R, analitzaRuta, pinta); }
  catch (e) { avis("Error en generar: " + e.message, "bad"); }
  ANS = analitzaRuta(R); R.resum = motor.resumRuta(R, ANS.filter(Boolean)); await desa(); await carregaLlista();
  mapa.setRuta(R, ANS, D, true); pintaTot();
  C("genOk").style.display = ""; C("genOk").onclick = () => { C("fGen").classList.remove("on"); vesA("fitxa"); };
}
async function exemple() {
  try { const r = await fetch("gpx/Lillet_Catllaras_Plans_A_B_C.gpx"); const t = await r.text(); await llegeixFitxers([new File([t], "Catllaras_Plans_A_B_C.gpx")]); C("imNom").value = "Travessa del Catllaràs (exemple)"; }
  catch (e) { avis("No s'ha pogut carregar l'exemple", "bad"); }
}

// ---------- Pantalla ARA ----------
function pintaAra() {
  if (!R || !an()) { C("araCos").style.display = "none"; C("araBuit").innerHTML = `<div class="card buit">${svgI("rutes")}<h1 class="titol">Cap ruta activa</h1><p class="mut">Importa un GPX a «Rutes» i aquí veuràs l'hora d'arribada a cada punt, el retard, la llum que queda i les decisions.</p><button class="btn ac" onclick="vesA('rutes')">Anar a Rutes</button></div>`; return; }
  C("araBuit").innerHTML = ""; C("araCos").style.display = "";
  const A = an(), F = fase(), plans = (R.plansCalc || []).filter(p => p.dia === D);
  C("araDia").style.display = R.dies.length > 1 ? "" : "none";
  C("araDia").innerHTML = R.dies.map((d, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">Dia ${k + 1} · ${d.data ? d.data.slice(8, 10).replace(/^0/, "") + "/" + d.data.slice(5, 7).replace(/^0/, "") : ""}</button>`).join("");
  C("araPla").innerHTML = ["A", ...plans.map(p => p.codi)].map(c => `<button data-pla="${c}" class="${c === PLA ? "on" : ""}">${c}</button>`).join("");
  C("araPla").parentElement.style.display = plans.length ? "" : "none";
  const AP = anPla(), pla = PLA === "A" ? null : plans.find(p => p.codi === PLA);
  const S = AP ? seguiment.calcula(AP) : {ara: seguiment.ara()}, n = S.ara, enRuta = F.tipus === "ruta";
  const al = [];
  // fase
  let fh = "";
  if (F.tipus === "preparacio") fh = preparacio(F);
  else if (F.tipus === "acabada") fh = acabada(A);
  C("araFase").innerHTML = fh;
  // seguint un pla sense traçat (sortida a pista, refugi): navegar al destí
  if (pla && !AP) {
    const g = S.gps || seguiment.gps(), dst = pla.desti;
    C("araPrin").innerHTML = `<h2><span class="codi dec">${pla.codi}</span> ${esc(pla.nom)}</h2>${g && dst ? `<div class="fila"><span style="font-size:34px;display:inline-block;transform:rotate(${rumb(g.lat, g.lon, dst.lat, dst.lon)}deg)">⬆</span><span class="gran">${fmtKm(hav(g.lat, g.lon, dst.lat, dst.lon), 2)}</span></div><p class="small">Rumb ${Math.round(rumb(g.lat, g.lon, dst.lat, dst.lon))}° (${cardinal(rumb(g.lat, g.lon, dst.lat, dst.lon))}) en línia recta · ${fmtDur(pla.min)} previstos.</p>` : `<p class="mut">Activa el GPS per veure distància i rumb al destí.</p>`}<p class="xs mut">Traçat proposat a partir d'OpenStreetMap, en línia recta: busca el camí al mapa i valida'l al terreny.</p>`;
    C("araKpis").innerHTML = ""; C("araAlertes").innerHTML = ""; pintaPuntsAra(A); pintaRec(); return;
  }
  const W = AP.wpts, fi = W[W.length - 1];
  // principal
  let h = "";
  if (S.m != null) {
    const nx = S.next;
    h = `<div class="small mut">${pla ? `Seguint el <b>${pla.codi}</b> · ` : ""}Pròxim punt</div>
      ${nx ? `<div class="fila nw" style="margin:4px 0 2px"><span class="codi ${codiCls(nx.w)}">${nx.w.codi}</span><b style="font-size:19px">${esc(nx.w.nom)}</b></div>
      <div class="fila" style="align-items:baseline;gap:14px"><span class="gran">${fmtHora(nx.eta)}</span><span class="mut small">arribada · prevista ${fmtHora(nx.w.t)}<br>${fmtKm(nx.dist, 2)} pel track</span></div>` : `<b style="font-size:19px">Final de l'etapa</b>`}
      ${nx && (nx.w.seguretat || nx.w.criteri) ? `<p class="small warn" style="margin:8px 0 0">${svgI("alerta", "width:16px;height:16px;vertical-align:-3px")} ${esc(nx.w.seguretat || nx.w.criteri)}</p>` : ""}
      ${nx && nx.w.explicar ? `<details style="margin-top:8px"><summary class="small" style="color:var(--blue);font-weight:700">Què explicar a ${nx.w.codi}</summary><p class="small">${esc(nx.w.explicar)}</p>${nx.w.pregunta ? `<p class="small"><b>Pregunta:</b> ${esc(nx.w.pregunta)}</p>` : ""}</details>` : ""}`;
  } else {
    h = `<div class="small mut">${pla ? "Pla " + pla.codi : "Pla A"} · ${esc(R.dies[D].nom || "Dia " + (D + 1))}</div>
      <div class="fila" style="align-items:baseline;gap:14px;margin:4px 0"><span class="gran">${fmtHora(AP.sortida)}</span><span class="mut small">sortida de ${esc(W[0].nom)}<br>arribada prevista ${fmtHora(AP.arribada)}</span></div>
      <p class="small mut" style="margin:6px 0 0">${seguiment.actiu() ? (S.dist != null ? `Ets a ${fmtKm(S.dist, 2)} del track: apropa't o marca l'últim punt.` : "Buscant senyal GPS…") : "Activa el GPS, o marca «Hi som» a l'últim punt per on heu passat."}</p>`;
  }
  C("araPrin").innerHTML = h;
  // KPIs
  const etaFi = S.fi ? S.fi.eta : AP.arribada, marge = AP.segur - etaFi, dec = S.dec || (S.m == null ? W.find(w => w.decisio && w !== W[0]) : null);
  const k = [];
  k.push([S.fi ? fmtKm(S.fi.dist) : fmtKm(AP.total), `al final · ${fmtHora(etaFi)}`]);
  k.push([S.retard != null ? (S.retard > 0 ? "+" : "") + fmtDur(S.retard) : "--", "respecte al pla", S.retard > 20 ? "bad" : S.retard > 5 ? "warn" : S.retard != null ? "ok" : ""]);
  k.push([enRuta ? fmtDur(AP.segur - n) : fmtHora(AP.segur), enRuta ? `fins a lloc segur (${fmtHora(AP.segur)})` : `lloc segur · posta ${fmtHora(AP.posta)}`, enRuta && AP.segur - n < 45 ? "bad" : enRuta && AP.segur - n < 90 ? "warn" : ""]);
  k.push([fmtDur(marge), "marge de llum a l'arribada", marge < 0 ? "bad" : marge < 30 ? "warn" : "ok"]);
  if (dec) k.push([`${dec.codi} · ${fmtHora(dec.limit)}`, enRuta ? (dec.limit - n < 0 ? "límit superat" : "decisió · falten " + fmtDur(dec.limit - n)) : "pròxima decisió", enRuta && dec.limit - n < 0 ? "bad" : enRuta && dec.limit - n < 30 ? "warn" : ""]);
  k.push([S.fi ? "+" + Math.round(S.fi.up) + " m" : "+" + Math.round(AP.up) + " m", "desnivell que falta"]);
  const g = S.gps; if (g) { k.push([g.alt != null ? Math.round(g.alt) + " m" : "--", `cota GPS · ±${Math.round(g.acc)} m`]); k.push([S.dist != null ? Math.round(S.dist) + " m" : "--", "al track", S.dist > 100 ? "bad" : S.dist > 40 ? "warn" : "ok"]); }
  if (S.stats) { k.push([fmtNum(S.stats.vel, 1) + " km/h", "velocitat en moviment"]); k.push([Math.round(S.stats.vam) + " m/h", "VAM (pujada)"]); }
  C("araKpis").innerHTML = k.map(x => `<div class="kpi"><b class="${x[2] || ""}">${x[0]}</b><span>${x[1]}</span></div>`).join("");
  // alertes (només el dia de la ruta o en prova)
  if (enRuta) {
    if (dec && dec.limit - n < 0) al.push(["bad", `Límit de ${dec.codi} superat (${fmtHora(dec.limit)})`, dec.plaB ? `Aplicar el pla <b>${dec.plaB}</b>${dec.criteri ? ": " + esc(dec.criteri) : ""}.` : "Valora escurçar la ruta."]);
    if (S.fi && marge < 0) al.push(["bad", `Arribada prevista a les ${fmtHora(etaFi)}, després del lloc segur (${fmtHora(AP.segur)})`, "Frontals a mà, avís al contacte extern i valorar el pla B."]);
    else if (AP.segur - n < 60 && AP.segur - n > -240) al.push(["warn", "Menys d'1 hora de llum útil", "Frontals a punt i grup junt."]);
    if (S.fora) al.push(["bad", `Fora de ruta (${Math.round(S.dist)} m)`, "Comprova el camí al mapa. Si és una variant, ignora-ho."]);
    const pp = meteo.perPunts(R, A, D); if (pp) { const prox = pp.filter(x => (S.m == null || x.w.m >= S.m) && x.av.some(a => a[0] === "bad")).slice(0, 2); prox.forEach(x => al.push(["warn", `Meteo a ${x.w.codi} (${fmtHora(x.w.t)})`, x.av.map(a => a[1]).join(", ") + "."])); }
  }
  C("araAlertes").innerHTML = al.map(a => `<div class="alerta ${a[0]}">${svgI(a[0] === "bad" ? "alerta" : "info")}<span><b>${a[1]}</b>${a[2] ? `<div>${a[2]}</div>` : ""}</span></div>`).join("");
  // perfil
  if (!perfilAra) perfilAra = Perfil(C("araPerfil"), m => mapa.marca(m));
  perfilAra.posa(AP); perfilAra.pos(S.m ?? null);
  C("araPerfilTxt").textContent = `${fmtKm(AP.total)} · +${Math.round(AP.up)} m · −${Math.round(AP.dn)} m`;
  pintaPuntsAra(AP); pintaRec();
  // botons
  const ac = seguiment.actiu(); C("btGps").querySelector("span").textContent = ac ? "Aturar GPS" : "Activar GPS"; C("btGps").classList.toggle("ac", !ac);
  C("btRec").querySelector("span").textContent = seguiment.gravant() ? "Gravant…" : "Gravar"; C("btRec").classList.toggle("bad", seguiment.gravant());
  const wk = seguiment.wake(); C("btWake").textContent = !wk.pot ? "Pantalla encesa: no disponible" : wk.on ? (wk.actiu ? "Pantalla encesa ✓" : "Pantalla encesa (pausa)") : "Pantalla sempre encesa"; C("btWake").disabled = !wk.pot;
  C("gpsEstat").textContent = g ? `GPS ±${Math.round(g.acc)} m · ${new Date(g.t).toLocaleTimeString("ca", {hour: "2-digit", minute: "2-digit"})}${seguiment.alarma() ? " · alarma de fora de ruta activa" : ""}` : (ac ? "Buscant senyal GPS…" : "GPS aturat · funciona sense cobertura.");
}
function preparacio(F) {
  const ck = store.get("prep_" + R.id, {}), fit = !!R.fitxa, met = meteo.dades(R.id), edat = meteo.edat(met);
  const items = [
    ["fitxa", "Fitxa generada", fit ? (R.fitxa.generat && R.fitxa.generat.font === "claude" ? "redactada per Claude" : "base local") : "pendent", fit],
    ["meteo", "Meteo actualitzada", met ? meteo.edatTxt(met) : "sense previsió", met && edat < 360],
    ["mapa", "Mapa sense cobertura", estatOff ? (estatOff.noOffline ? "capa no desable" : `${estatOff.fetes}/${estatOff.total} teselles`) : "comprovant…", estatOff && estatOff.total && estatOff.fetes >= estatOff.total],
    ["gps", "GPS provat en aquest mòbil", store.get("gpsProvat", false) ? "sí" : "activa'l una vegada", store.get("gpsProvat", false)],
    ["app", "App instal·lada a la pantalla d'inici", matchMedia("(display-mode: standalone)").matches ? "sí" : "Compartir → Afegir a la pantalla d'inici", matchMedia("(display-mode: standalone)").matches],
    ["m:contacte", "Contacte extern avisat (hora d'alerta)", "", !!ck.contacte],
    ["m:material", "Material revisat", "", !!ck.material],
    ["m:grup", "Grup informat (material, horari, punt de trobada)", "", !!ck.grup]];
  const fets = items.filter(x => x[3]).length;
  return `<div class="card"><h2>${svgI("ok", "width:16px;height:16px")}Abans de sortir <span class="dreta chip ${fets === items.length ? "ok" : "warn"}">${fets}/${items.length}</span></h2>
    <p class="small" style="margin-top:0">${esc(F.txt)} · ${dataLlarga(R.dies[0].data)}. Els avisos d'hora límit s'activen el dia de la ruta (o amb el mode prova).</p>
    <div class="chk">${items.map(([k, t, s, ok]) => k.startsWith("m:") ? `<label><input type="checkbox" data-prep="${k.slice(2)}" ${ok ? "checked" : ""}><span>${t}</span></label>`
      : `<label><span style="width:22px;text-align:center">${ok ? '<b class="ok">✓</b>' : '<b class="warn">•</b>'}</span><span class="esp">${t}<br><span class="xs mut">${esc(s)}</span></span>${k === "mapa" && !ok ? '<button class="btn sm" data-ves="mapaoff">Descarregar</button>' : k === "meteo" && !ok ? '<button class="btn sm" data-ves="meteo">Actualitzar</button>' : k === "fitxa" && !ok ? '<button class="btn sm" data-genera>Generar</button>' : ""}</label>`).join("")}</div></div>`;
}
function acabada(A) {
  const mk = seguiment.marques(), fets = A.wpts.filter(w => mk[w.id] !== undefined), st = seguiment.estadistiques();
  if (!fets.length && !st) return `<div class="alerta info">${svgI("info")}<span><b>Ruta feta.</b><div>Cap arribada marcada ni activitat gravada per comparar.</div></span></div>`;
  return `<div class="card"><h2>Real vs previst</h2>${st ? `<div class="kpis k4" style="margin-bottom:10px"><div class="kpi"><b>${fmtKm(st.dist)}</b><span>fets (previstos ${fmtKm(A.total)})</span></div><div class="kpi"><b>${fmtDur(st.temps)}</b><span>temps total</span></div><div class="kpi"><b>${fmtDur(st.mov)}</b><span>en moviment (MIDE ${fmtDur(A.marxa)})</span></div><div class="kpi"><b>+${Math.round(st.up)} m</b><span>pujada real</span></div></div>` : ""}
    <table><tr><th>Punt</th><th>Previst</th><th>Real</th><th>Dif.</th></tr>${fets.map(w => { const d = mk[w.id] - w.t; return `<tr><td><b>${w.codi}</b> ${esc(w.nom)}</td><td>${fmtHora(w.t)}</td><td>${fmtHora(mk[w.id])}</td><td class="${d > 20 ? "bad" : d > 5 ? "warn" : "ok"}">${d > 0 ? "+" : ""}${fmtDur(d)}</td></tr>`; }).join("")}</table>
    ${st ? `<p class="xs mut">Factor de ritme real ≈ ×${fmtNum(st.mov / Math.max(1, A.marxa / A.factor), 2)} (el previst era ×${fmtNum(A.factor, 2)}). Fes-lo servir a la propera ruta amb aquest grup.</p>` : ""}</div>`;
}
function pintaPuntsAra(A) {
  const mk = seguiment.marques();
  C("araPuntsCos").innerHTML = A.wpts.map(w => { const r = mk[w.id]; return `<div class="wp"><div class="cap"><span class="codi ${codiCls(w)}">${w.codi}</span><span class="nom">${esc(w.nom)}</span>
    <span class="hores">${fmtHora(w.t)}${w.decisio ? `<br><span class="warn">límit ${fmtHora(w.limit)}</span>` : ""}${r !== undefined ? `<br><b class="${r - w.t > 20 ? "bad" : r - w.t > 5 ? "warn" : "ok"}">real ${fmtHora(r)}</b>` : ""}</span>
    <button class="btn sm ${r !== undefined ? "ghost" : ""}" data-hisom="${w.id}">${r !== undefined ? "Desfer" : "Hi som"}</button></div></div>`; }).join("");
}
function pintaRec() {
  const st = seguiment.estadistiques(), g = seguiment.gravant();
  C("araRec").innerHTML = `<h2>${svgI("rec", "width:16px;height:16px")}Activitat ${g ? '<span class="chip bad">gravant</span>' : ""}</h2>
    ${st ? `<div class="kpis k4"><div class="kpi"><b>${fmtKm(st.dist, 2)}</b><span>distància</span></div><div class="kpi"><b>+${Math.round(st.up)} m</b><span>pujada</span></div><div class="kpi"><b>${fmtDur(st.temps)}</b><span>temps total</span></div><div class="kpi"><b>${fmtDur(st.mov)}</b><span>en moviment</span></div></div>
      <div class="fila" style="margin-top:10px"><button class="btn sm" id="recGpx">${svgI("desc")}Exportar GPX real</button><button class="btn sm ghost" id="recDel">Esborrar</button></div>`
    : `<p class="small mut" style="margin:0">Prem «Gravar» per desar el recorregut real (km, desnivell, temps en moviment i hora a cada punt) i comparar-lo amb el previst.</p>`}`;
  if (C("recGpx")) { C("recGpx").onclick = () => comparteixFitxer(`${R.nom} - dia ${D + 1} - real.gpx`.replace(/[\\/:*?"<>|]/g, ""), seguiment.exportaGpx(R, D, an()), "application/gpx+xml"); C("recDel").onclick = () => { if (confirm("Esborrar l'activitat gravada?")) seguiment.esborraRastre(); }; }
}

// ---------- FITXA ----------
function pintaFitxa() {
  const el = C("fitxaCos");
  if (!R || !an()) { el.innerHTML = `<div class="card buit">${svgI("fitxa")}<h1 class="titol">Sense ruta</h1><p class="mut">Importa un GPX a «Rutes».</p></div>`; return; }
  const A = an(), d = R.dies[D], f = R.fitxa || {}, t = R.resum || motor.resumRuta(R, ANS.filter(Boolean)), plans = (R.plansCalc || []).filter(p => p.dia === D);
  const mide = f.mide || {};
  let h = `<h1 class="titol">${esc(R.nom)}</h1>
    <p class="small mut" style="margin-top:0">${R.dies.length > 1 ? R.dies.length + " dies · " : ""}${dataLlarga(R.dies[0].data)} · ${R.grup && R.grup.persones ? R.grup.persones + " persones · " : ""}ritme ×${fmtNum(R.ritme.factor, 2)} ${f.generat ? `· fitxa ${f.generat.font === "claude" ? "redactada per Claude" : "base local"}` : ""}</p>
    ${f.resum ? `<p>${esc(f.resum)}</p>` : ""}
    <div class="kpis k4" style="margin-bottom:12px">
      <div class="kpi"><b>${fmtKm(t.dist)}</b><span>distància${t.circular ? " · circular" : ""}</span></div><div class="kpi"><b>+${Math.round(t.up)} m</b><span>desnivell positiu</span></div>
      <div class="kpi"><b>−${Math.round(t.dn)} m</b><span>desnivell negatiu</span></div><div class="kpi"><b>${fmtDur(t.marxa)}</b><span>marxa MIDE (sense parades)</span></div>
      <div class="kpi"><b>${t.max > -1e8 ? Math.round(t.max) + " m" : "--"}</b><span>cota màxima</span></div><div class="kpi"><b>${t.min < 1e8 ? Math.round(t.min) + " m" : "--"}</b><span>cota mínima</span></div>
      <div class="kpi"><b>${Math.round(Math.abs(t.pendMax))} %</b><span>pendent màxima</span></div><div class="kpi"><b>${mide.medi ? [mide.medi, mide.itinerari, mide.desplacament, mide.esforc ?? t.esforc].join(" · ") : "Esforç " + (mide.esforc ?? t.esforc) + "/5"}</b><span>${mide.medi ? "MIDE: medi · itinerari · desplaçament · esforç" : "MIDE (la resta, a valorar pel guia)"}</span></div>
    </div>
    <button class="btn ac ple" data-genera style="margin-bottom:12px">${svgI("ia")}${f.generat ? "Tornar a generar la fitxa amb IA" : "Generar la fitxa amb IA"}</button>
    ${R.dies.length > 1 ? `<div class="seg" id="fitxaDia">${R.dies.map((x, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">Dia ${k + 1}</button>`).join("")}</div>` : ""}
    <div class="card"><h2>Dia ${D + 1} · horari</h2>
      <div class="g2"><label class="camp">Data<input type="date" data-dcamp="data" value="${d.data}"></label><label class="camp">Sortida<input type="time" data-dcamp="sortida" value="${d.sortida}"></label></div>
      <div class="g2"><label class="camp">Hora objectiu d'arribada (opcional)<input type="time" data-dcamp="objectiu" value="${d.objectiu || ""}"></label>
      <label class="camp">Ritme del grup<select data-rcamp="factor">${motor.RITMES.map(r => `<option value="${r.f}" ${r.f === R.ritme.factor ? "selected" : ""}>×${fmtNum(r.f, 2)} · ${r.t}</option>`).join("")}${motor.RITMES.some(r => r.f === R.ritme.factor) ? "" : `<option selected value="${R.ritme.factor}">×${fmtNum(R.ritme.factor, 2)} · personalitzat</option>`}</select></label></div>
      <label class="camp">Parades: minuts per hora de marxa<input type="number" data-rcamp="paradaH" value="${R.ritme.paradaH ?? 10}" min="0" max="30"></label>
      <div class="kpis k4"><div class="kpi"><b>${fmtHora(A.sortida)} → ${fmtHora(A.arribada)}</b><span>amb parades</span></div><div class="kpi"><b>${fmtHora(A.posta)}</b><span>posta · surt ${fmtHora(A.surt)}</span></div>
        <div class="kpi"><b class="${A.marge < 0 ? "bad" : A.marge < 30 ? "warn" : "ok"}">${fmtDur(A.marge)}</b><span>marge sobre ${d.objectiu ? "l'objectiu" : "el lloc segur"} (${fmtHora(A.objectiu)})</span></div><div class="kpi"><b>${fmtKm(A.total)} · +${Math.round(A.up)}</b><span>dia ${D + 1}</span></div></div>
    </div>
    <div class="card"><h2>Perfil <span class="dreta llegenda"><span><i class="pend" style="background:#2e9d57"></i>&lt;8 %</span><span><i class="pend" style="background:#c8b400"></i>15</span><span><i class="pend" style="background:#e67e22"></i>25</span><span><i class="pend" style="background:#d63a2a"></i>35</span><span><i class="pend" style="background:#7a1d6e"></i>+</span></span></h2><canvas class="perfil" id="fitxaPerfil" style="height:190px"></canvas><p class="xs mut" style="margin:4px 0 0">Llisca el dit pel perfil per veure-ho al mapa. Ombrejat: després de la posta.</p></div>
    <div class="card"><h2>Roadbook · ${A.wpts.length} punts <span class="dreta"><button class="btn sm ghost" id="afegPunt">+ Punt</button></span></h2>`;
  A.wpts.forEach((w, i) => {
    const tr = A.trams[i];
    h += `<div class="wp"><div class="cap"><span class="codi ${codiCls(w)}">${w.codi}</span><span class="nom">${esc(w.nom)}<br><span class="xs mut">${Math.round(w.ele ?? 0)} m · km ${fmtNum(w.m / 1000, 2)}${w.par ? ` · parada ${w.par} min` : ""}${w.tipus === "auto" ? " · proposat" : w.tipus === "osm" ? " · OSM" : ""}</span></span>
      <span class="hores"><b>${fmtHora(w.t)}</b>${w.decisio ? `<br><span class="warn">límit ${fmtHora(w.limit)}</span>${w.plaB ? ` → ${w.plaB}` : ""}` : ""}</span><button class="btn sm ghost" data-edita="${w.id}">Editar</button></div>
      ${w.criteri ? `<p class="small" style="margin:6px 0 0 40px"><b class="warn">Decisió:</b> ${esc(w.criteri)}</p>` : ""}
      ${w.seguretat ? `<p class="small" style="margin:4px 0 0 40px">⚠ ${esc(w.seguretat)}</p>` : ""}
      ${w.explicar ? `<details style="margin:4px 0 0 40px"><summary class="small" style="color:var(--blue);font-weight:700">Interpretació</summary><p class="small">${esc(w.explicar)}</p>${w.pregunta ? `<p class="small"><b>Pregunta:</b> ${esc(w.pregunta)}</p>` : ""}</details>` : ""}
      ${tr ? `<div class="tram"><span>↓ ${fmtKm(tr.dist, 2)}</span><span>+${Math.round(tr.up)} / −${Math.round(tr.dn)} m</span><span><i class="pend" style="background:${colP(tr.pendMax)}"></i>màx ${Math.round(Math.abs(tr.pendMax))} %</span><span>${fmtDur(tr.min)}</span>${tr.nit ? '<span class="nit">poca llum</span>' : ""}</div>` : ""}</div>`;
  });
  if (A.fora.length) h += `<p class="xs mut">${A.fora.length} waypoints del GPX queden a més de 300 m del track i no compten a l'horari.</p>`;
  h += `</div><div class="card"><h2>Plans B i C · dia ${D + 1} <span class="dreta"><label class="btn sm ghost"><input type="file" id="fPla" accept=".gpx,.kml" hidden>Importar GPX</label></span></h2>`;
  h += plans.length ? plans.map(p => `<div class="wp"><div class="cap"><span class="codi dec">${p.codi}</span><span class="nom">${esc(p.nom)}<br><span class="xs mut">${p.desdeCodi ? "des de " + p.desdeCodi + " · " : ""}${fmtKm(p.dist || 0)}${p.up != null ? ` · +${Math.round(p.up)}/−${Math.round(p.dn || 0)} m` : ""} · ${fmtDur(p.min)}${p.auto ? " · proposat (validar)" : " · GPX"}</span></span>
      <button class="btn sm" data-seguir="${p.codi}">Seguir</button><button class="btn sm ghost" data-treupla="${p.codi}">Treure</button></div>
      ${p.quan ? `<p class="small" style="margin:6px 0 0 40px"><b>Quan:</b> ${esc(p.quan)}</p>` : ""}${p.valoracio ? `<p class="small mut" style="margin:4px 0 0 40px">${esc(p.valoracio)}</p>` : ""}</div>`).join("")
    : `<p class="small mut">Cap pla B per a aquest dia. Genera la fitxa amb IA (proposa tornades, sortides a pista o carretera i refugis quan compleixen els criteris) o importa'n el GPX.</p>`;
  if (f.planC) h += `<div class="wp"><div class="cap"><span class="codi">C</span><span class="nom">${esc(f.planC.nom)}</span></div><p class="small" style="margin:6px 0 0 40px">${esc(f.planC.descripcio)}</p></div>`;
  h += `</div>`;
  if (f.llindars) h += `<div class="card"><h2>Llindars que activen B o C</h2><div class="scroll"><table><tr><th>Factor</th><th>Llindar</th><th>Pla</th></tr>${f.llindars.map(l => `<tr><td>${esc(l.factor)}</td><td>${esc(l.llindar)}</td><td><b>${esc(l.pla)}</b></td></tr>`).join("")}</table></div></div>`;
  if (f.riscos) h += `<div class="card"><h2>Matriu de riscos</h2>${f.riscos.map(r => `<div class="wp"><b>${esc(r.risc)}</b><div class="small"><b>On:</b> ${esc(r.on)}</div><div class="small"><b>Mesura:</b> ${esc(r.mesura)}</div><div class="small warn"><b>Llindar:</b> ${esc(r.llindar)}</div></div>`).join("")}</div>`;
  if (f.material) { const ck = store.get("mat_" + R.id, {}); h += `<div class="card chk"><h2>Material</h2><h3 style="margin-top:0">Grup (guia)</h3>${f.material.grup.map((x, i) => `<label><input type="checkbox" data-mat="g${i}" ${ck["g" + i] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}<h3>Cada persona</h3>${f.material.persona.map((x, i) => `<label><input type="checkbox" data-mat="p${i}" ${ck["p" + i] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}</div>`; }
  if (f.briefing) h += `<div class="card"><h2>Briefing <span class="dreta"><button class="btn sm ghost" id="llegeixBrief">🔈 Llegir</button></span></h2><p class="small">${ia.md(f.briefing)}</p></div>`;
  if (f.zona && (f.zona.descripcio || f.zona.normativa)) h += `<div class="card"><h2>Zona</h2>${f.zona.descripcio ? `<p class="small">${esc(f.zona.descripcio)}</p>` : ""}${f.zona.normativa ? `<p class="small"><b>Normativa:</b> ${esc(f.zona.normativa)}</p>` : ""}</div>`;
  if (f.telefons) h += `<div class="card"><h2>Telèfons</h2>${f.telefons.map(x => `<div class="fila nw" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="esp small"><b>${esc(x.nom)}</b><br><span class="xs mut">${esc(x.font || "")}</span></span><a class="btn sm" href="tel:${esc(String(x.tel).replace(/\s/g, ""))}">${esc(x.tel)}</a></div>`).join("")}</div>`;
  const fonts = ["Track i waypoints: GPX importat", "Temps: MIDE (FEDME) × ritme del grup", "Sol: càlcul astronòmic NOAA"];
  if (R.osm) fonts.push("Llocs i accessos: © OpenStreetMap contributors"); if (R.wiki && R.wiki.length) fonts.push("Interpretació: Viquipèdia (CC BY-SA)"); if (meteo.dades(R.id)) fonts.push("Meteo: Open-Meteo"); if (f.generat && f.generat.font === "claude") fonts.push("Textos: Claude (Anthropic)" + (f.generat.web ? " amb cerca web" : ""));
  h += `<div class="card"><h2>Exportar</h2><div class="fila"><button class="btn sm" id="expPdf">Fitxa PDF / imprimir</button><button class="btn sm" id="expGpx">GPX (A + plans)</button><button class="btn sm" id="expJson">Còpia de seguretat</button></div>
    <p class="xs mut" style="margin:10px 0 0">Fonts: ${fonts.join(" · ")}. Els temps i els traçats proposats són estimacions: el guia els valida al terreny.</p></div>`;
  el.innerHTML = h;
  if (!perfilFitxa || perfilFitxa.cv !== C("fitxaPerfil")) { perfilFitxa = Perfil(C("fitxaPerfil"), m => mapa.marca(m)); perfilFitxa.cv = C("fitxaPerfil"); }
  perfilFitxa.posa(A);
  C("expPdf").onclick = imprimeix; C("expGpx").onclick = exportaGpx; C("expJson").onclick = () => descarrega(R.nom.replace(/[\\/:*?"<>|]/g, "") + ".fita.json", JSON.stringify(R), "application/json");
  C("afegPunt").onclick = afegeixPunt;
  C("fPla").onchange = importaPla;
  if (C("llegeixBrief")) C("llegeixBrief").onclick = () => parla(f.briefing.replace(/\*\*/g, ""));
}
const colP = p => { const a = Math.abs(p); return a < 8 ? "#2e9d57" : a < 15 ? "#c8b400" : a < 25 ? "#e67e22" : a < 35 ? "#d63a2a" : "#7a1d6e"; };
function editaPunt(id) {
  const w = R.dies[D].wpts.find(x => x.id === id), wa = an().wpts.find(x => x.id === id);
  if (!w) { avis("Aquest punt és l'inici o el final automàtic: genera la fitxa per editar-lo.", "warn"); return; }
  C("editCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fEdit">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${wa ? wa.codi : ""} · ${esc(w.nom)}</h1>
    <label class="camp">Nom<input type="text" data-w="nom" value="${esc(w.nom)}"></label>
    <div class="g2"><label class="camp">Tipus<select data-w="cat">${Object.entries(motor.CAT).map(([k, v]) => `<option value="${k}" ${w.cat === k ? "selected" : ""}>${v[0]} ${v[1]}</option>`).join("")}</select></label>
    <label class="camp">Parada (min)<input type="number" data-w="parada" value="${w.parada || 0}" min="0" max="240"></label></div>
    <label class="fila small" style="margin:0 0 10px"><input type="checkbox" data-w="decisio" ${w.decisio ? "checked" : ""} style="width:22px;height:22px"> Punt de decisió (hora límit)</label>
    <label class="camp">Hora límit manual (buit = calculada: ${wa ? fmtHora(wa.limitAuto) : "--"})<input type="time" data-w="limitMan" value="${w.limitMan || ""}"></label>
    <label class="camp">Criteri de decisió<textarea data-w="criteri">${esc(w.criteri || "")}</textarea></label>
    <label class="camp">Notes per al guia<textarea data-w="notes">${esc(w.notes || "")}</textarea></label>
    <label class="camp">Seguretat<textarea data-w="seguretat">${esc(w.seguretat || "")}</textarea></label>
    <label class="camp">Què explicar<textarea data-w="explicar">${esc(w.explicar || "")}</textarea></label>
    <label class="camp">Pregunta per al grup<input type="text" data-w="pregunta" value="${esc(w.pregunta || "")}"></label>
    <div class="fila"><button class="btn ac" id="edDesa">Desar</button><button class="btn ghost" id="edMapa">Veure al mapa</button><button class="btn ghost bad" id="edTreu" style="color:var(--bad)">Treure el punt</button></div>`;
  C("fEdit").classList.add("on");
  C("edDesa").onclick = async () => { $$("[data-w]", C("editCos")).forEach(i => { const k = i.dataset.w; w[k] = i.type === "checkbox" ? i.checked : i.type === "number" ? +i.value : i.value.trim(); }); if (!w.limitMan) w.limitMan = null; C("fEdit").classList.remove("on"); await recalcula(); };
  C("edTreu").onclick = async () => { if (!confirm("Treure aquest punt?")) return; R.dies[D].wpts = R.dies[D].wpts.filter(x => x.id !== id); C("fEdit").classList.remove("on"); await recalcula(); };
  C("edMapa").onclick = () => { C("fEdit").classList.remove("on"); vesA("mapa"); mapa.centra(w.lat, w.lon, 16); };
}
async function afegeixPunt() {
  const v = prompt(`Quilòmetre del nou punt (0 a ${fmtNum(an().total / 1000, 2)}):`); if (v == null) return;
  const m = parseFloat(String(v).replace(",", ".")) * 1000; if (!isFinite(m) || m < 0 || m > an().total) { avis("Quilòmetre fora de la ruta", "bad"); return; }
  const p = motor.puntA(an().pts, m), w = {id: uid(), nom: "Punt nou", cat: "punt", lat: p[0], lon: p[1], ele: p[2], tipus: "user", parada: 0, decisio: false};
  R.dies[D].wpts.push(w); await recalcula(); editaPunt(w.id);
}
async function importaPla(e) {
  const f = e.target.files[0]; if (!f) return;
  try { const g = gpx.llegeix(await f.text(), f.name), t = g.tracks[0], esC = /\b(pla|plan)\s*c\b/i.test(t.nom + f.name) || confirm("És un pla C (alternativa de mal temps)? Cancel·la si és un pla B.");
    const nb = (R.plans || []).filter(p => /^B/.test(p.codi)).length; R.plans = R.plans || [];
    R.plans.push({id: uid(), codi: esC ? "C" : "B" + (nb + 1), tipus: esC ? "C" : "B", nom: t.nom || f.name, dia: D, quan: "", pts: t.pts.map(q => [q[0], q[1], q[2]])}); await recalcula(); avis("Pla afegit"); }
  catch (er) { avis(er.message, "bad"); }
}
function exportaGpx() {
  const tracks = R.dies.map((d, k) => ({nom: `${R.nom} · dia ${k + 1}`, pts: d.pts})).concat((R.plansCalc || []).filter(p => p.pts).map(p => ({nom: `${p.codi} · ${p.nom}`, pts: p.pts})));
  const wps = ANS.flatMap((a, k) => a ? a.wpts.map(w => ({nom: `${R.dies.length > 1 ? "D" + (k + 1) + " " : ""}${w.codi} ${w.nom}`, lat: w.lat, lon: w.lon, ele: w.ele, desc: `Previst ${fmtHora(w.t)}${w.decisio ? " · límit " + fmtHora(w.limit) : ""}${w.notes ? " · " + w.notes : ""}`})) : []);
  comparteixFitxer(R.nom.replace(/[\\/:*?"<>|]/g, "") + ".gpx", gpx.escriu(R.nom, tracks, wps), "application/gpx+xml");
}
function imprimeix() {
  const f = R.fitxa || {}, t = R.resum || motor.resumRuta(R, ANS.filter(Boolean));
  let h = `<h1>${esc(R.nom)}</h1><p>${dataLlarga(R.dies[0].data)} · ${fmtKm(t.dist)} · +${Math.round(t.up)}/−${Math.round(t.dn)} m · marxa ${fmtDur(t.marxa)} · ritme ×${fmtNum(R.ritme.factor, 2)} · MIDE esforç ${t.esforc}</p>${f.resum ? `<p>${esc(f.resum)}</p>` : ""}`;
  ANS.forEach((A, k) => { if (!A) return; h += `<h2>Dia ${k + 1} · ${dataLlarga(R.dies[k].data)} · sortida ${fmtHora(A.sortida)} · arribada ${fmtHora(A.arribada)} · posta ${fmtHora(A.posta)}</h2><table><tr><th>Codi</th><th>Punt</th><th>Cota</th><th>Km</th><th>Hora</th><th>Límit</th><th>Tram següent</th><th>Notes</th></tr>` +
    A.wpts.map((w, i) => { const tr = A.trams[i]; return `<tr><td><b>${w.codi}</b></td><td>${esc(w.nom)}</td><td>${Math.round(w.ele ?? 0)}</td><td>${fmtNum(w.m / 1000, 2)}</td><td>${fmtHora(w.t)}</td><td>${w.decisio ? "<b>" + fmtHora(w.limit) + "</b>" + (w.plaB ? " → " + w.plaB : "") : ""}</td><td>${tr ? `${fmtNum(tr.dist / 1000, 2)} km · +${Math.round(tr.up)}/−${Math.round(tr.dn)} · ${fmtDur(tr.min)}` : ""}</td><td>${esc([w.criteri, w.seguretat, w.notes].filter(Boolean).join(" · "))}</td></tr>`; }).join("") + `</table>`; });
  const pls = R.plansCalc || []; if (pls.length || f.planC) h += `<h2>Plans B i C</h2><table><tr><th>Pla</th><th>Dia</th><th>Des de</th><th>Recorregut</th><th>Quan</th></tr>${pls.map(p => `<tr><td><b>${p.codi}</b></td><td>${p.dia + 1}</td><td>${p.desdeCodi || ""}</td><td>${esc(p.nom)} · ${fmtNum((p.dist || 0) / 1000, 1)} km · ${fmtDur(p.min)}</td><td>${esc(p.quan || "")}</td></tr>`).join("")}${f.planC ? `<tr><td><b>C</b></td><td></td><td></td><td>${esc(f.planC.nom)}: ${esc(f.planC.descripcio)}</td><td></td></tr>` : ""}</table>`;
  if (f.llindars) h += `<h2>Llindars</h2><table>${f.llindars.map(l => `<tr><td>${esc(l.factor)}</td><td>${esc(l.llindar)}</td><td><b>${esc(l.pla)}</b></td></tr>`).join("")}</table>`;
  if (f.riscos) h += `<h2>Riscos</h2><table><tr><th>Risc</th><th>On</th><th>Mesura</th><th>Llindar</th></tr>${f.riscos.map(r => `<tr><td>${esc(r.risc)}</td><td>${esc(r.on)}</td><td>${esc(r.mesura)}</td><td>${esc(r.llindar)}</td></tr>`).join("")}</table>`;
  h += `<h2>Meteo</h2><p>${esc(ANS.map((A, k) => A ? meteo.resum(R, A, k) : "").join(" "))}</p>`;
  if (f.material) h += `<h2>Material</h2><p><b>Grup:</b> ${f.material.grup.map(esc).join(", ")}</p><p><b>Persona:</b> ${f.material.persona.map(esc).join(", ")}</p>`;
  if (f.briefing) h += `<h2>Briefing</h2><p>${ia.md(f.briefing)}</p>`;
  h += `<h2>Emergències</h2><p>112 · Coordenades dels punts:</p><table>${ANS.flatMap((A, k) => A ? A.wpts.map(w => { const u = utm(w.lat, w.lon); return `<tr><td>${R.dies.length > 1 ? "D" + (k + 1) + " " : ""}<b>${w.codi}</b></td><td>${esc(w.nom)}</td><td>${w.lat.toFixed(5)}, ${w.lon.toFixed(5)}</td><td>UTM ${u.zona} ${u.x} ${u.y}</td></tr>`; }) : []).join("")}</table>`;
  h += `<p style="font-size:8pt;color:#555">Generat amb Fita el ${new Date().toLocaleString("ca")}. Temps segons MIDE i el ritme del grup: estimacions que el guia valida al terreny.</p>`;
  C("imprimir").innerHTML = h; window.print();
}

// ---------- METEO ----------
function pintaMeteo() {
  const el = C("meteoCos");
  if (!R || !an()) { el.innerHTML = `<div class="card buit">${svgI("meteo")}<h1 class="titol">Sense ruta</h1></div>`; return; }
  const A = an(), M = meteo.dades(R.id), pp = meteo.perPunts(R, A, D), fb = meteo.fiabilitat(R, A), ref = A.pts[A.iMax || 0];
  el.innerHTML = `<h1 class="titol">Meteo de la ruta</h1>
    <div class="fila" style="margin-bottom:12px"><button class="btn ac" id="metAct">Actualitzar</button><span class="small mut">${M ? "Baixada " + meteo.edatTxt(M) : "Sense previsió desada"}${fb ? ` · <span class="chip ${fb.nivell === "alta" ? "ok" : fb.nivell === "mitjana" ? "warn" : "bad"}">fiabilitat ${fb.nivell}</span>` : ""}</span></div>
    ${R.dies.length > 1 ? `<div class="seg" id="metDia">${R.dies.map((x, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">Dia ${k + 1}</button>`).join("")}</div>` : ""}
    <div class="card"><h2>Meteograma al punt més alt · ${dataLlarga(R.dies[D].data)}</h2><canvas id="metCv" style="width:100%;height:200px;display:block"></canvas>
      <div class="llegenda" style="margin-top:6px"><span style="color:#dc2626">━ temperatura</span><span style="color:#8b5cf6">┅ ratxes</span><span style="color:#2563eb">▮ pluja</span><span>▬ núvols</span><span style="color:var(--ok)">▒ horari de la ruta</span></div></div>
    <div class="card"><h2>A l'hora de pas per cada punt</h2>${pp ? `<div class="scroll"><table class="met"><tr><th>Punt</th><th>Hora</th><th>Cota</th><th>T (sens.)</th><th>Vent / ratxa</th><th>Pluja</th><th>0 °C</th><th>Cel</th></tr>${pp.map(x => {
      const v = x.v; if (!v) return `<tr><td><b>${x.w.codi}</b></td><td>${fmtHora(x.w.t)}</td><td colspan="6" class="mut">fora de la previsió</td></tr>`;
      const c = k => x.av.some(a => a[0] === "bad" && a[1].includes(k)) ? "bad" : x.av.some(a => a[1].includes(k)) ? "warn" : "";
      return `<tr><td><b>${x.w.codi}</b></td><td>${fmtHora(x.w.t)}</td><td>${Math.round(x.w.ele ?? 0)}</td><td class="${c("sensació")}">${Math.round(v.t)}° (${Math.round(v.at)}°)</td><td class="${c("vent") || c("ratxes")}">${Math.round(v.ws)} / ${Math.round(v.wg)} ${cardinal(v.wd)}</td><td class="${c("pluja")}">${Math.round(v.pp ?? 0)} % · ${fmtNum(v.pr, 1)}</td><td class="${c("glaç")}">${v.fz != null ? Math.round(v.fz) : "--"}</td><td>${meteo.WMO[v.code] || ""}</td></tr>`; }).join("")}</table></div>
      <p class="xs mut">Interpolat per altitud entre l'inici, el punt més alt i el final. Vent i ratxes en km/h, pluja en % i mm/h, cota de 0 °C en metres.</p>` : `<p class="small mut">Prem «Actualitzar» amb cobertura. La previsió arriba fins a 16 dies vista i queda desada per consultar-la sense cobertura.</p>`}</div>
    ${fb ? `<div class="card"><h2>Comparació de models</h2><p class="small">${fb.models.join(" · ")}: dispersió mitjana durant la ruta de <b>${fmtNum(fb.dt, 1)} °C</b>, <b>${Math.round(fb.dw)} km/h</b> de ratxa i <b>${fmtNum(fb.dp, 1)} mm</b> de pluja. ${fb.nivell === "alta" ? "Els models coincideixen: previsió fiable." : fb.nivell === "mitjana" ? "Hi ha diferències: deixa més marge i torna a mirar-ho." : "Els models no coincideixen: previsió poc fiable, prepara el pla C."}</p></div>` : ""}
    <div class="card"><h2>Fonts oficials i mapes</h2><div class="enll">${meteo.enllacos(ref[0], ref[1]).map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("")}</div><p class="xs mut" style="margin:8px 0 0">Dades: Open-Meteo (CC BY 4.0) amb els models ECMWF, ICON, GFS i Météo-France. És una previsió de model: per decidir, contrasta-la amb Meteocat i AEMET.</p></div>`;
  meteo.meteograma(C("metCv"), R, A, D);
  C("metAct").onclick = async () => { C("metAct").disabled = true; C("metAct").textContent = "Actualitzant…"; try { await meteo.carrega(R, ANS); avis("Meteo actualitzada"); } catch (e) { avis("No s'ha pogut actualitzar: " + e.message, "bad"); } pintaMeteo(); pintaAra(); };
}

// ---------- 112 ----------
function pintaSos() {
  const g = seguiment.gps() || null, ul = store.get("darreraPos", null), p = g || ul;
  let near = null; if (p && an()) near = an().wpts.reduce((b, w) => { const d = hav(p.lat, p.lon, w.lat, w.lon); return !b || d < b.d ? {w, d} : b; }, null);
  if (!p) C("sosPos").innerHTML = `<p class="mut" style="margin:0">Activa el GPS per veure les coordenades (funciona sense cobertura).</p>`;
  else { const u = utm(p.lat, p.lon), vell = !g;
    C("sosPos").innerHTML = `${vell ? `<p class="small warn" style="margin:0 0 6px">Última posició coneguda (${new Date(p.t).toLocaleTimeString("ca", {hour: "2-digit", minute: "2-digit"})}): pot no ser l'actual.</p>` : ""}
      <div class="coord">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</div><div class="xs mut">WGS84 decimal · ±${Math.round(p.acc || 0)} m</div>
      <div class="coord" style="font-size:16px;margin-top:6px">${dms(p.lat, "N", "S")} ${dms(p.lon, "E", "O")}</div>
      <div class="coord" style="margin-top:6px">${u.zona} ${u.x} ${u.y}</div><div class="xs mut">UTM ETRS89 (fus, X, Y)</div>
      ${near ? `<p class="small" style="margin:8px 0 0">Punt més proper: <b>${near.w.codi} ${esc(near.w.nom)}</b> a ${near.d < 1000 ? Math.round(near.d) + " m" : fmtKm(near.d)}.</p>` : ""}`; }
  C("sosGps").innerHTML = `${svgI("gps")}${seguiment.actiu() ? "GPS actiu" : "Activar GPS"}`;
  C("sosTxt").textContent = textSos(p, near);
  const f = R && R.fitxa || {};
  C("sosRuta").innerHTML = R ? `<h2>Ruta activa</h2><p class="small" style="margin-top:0"><b>${esc(R.nom)}</b> · ${R.grup && R.grup.persones ? R.grup.persones + " persones" : ""}</p>${(f.telefons || []).map(x => `<div class="fila nw" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="esp small"><b>${esc(x.nom)}</b></span><a class="btn sm" href="tel:${esc(String(x.tel).replace(/\s/g, ""))}">${esc(x.tel)}</a></div>`).join("")}
    <p class="xs mut">Coordenades de tots els punts a la fitxa (PDF) i al GPX exportat.</p>` : `<p class="small mut">Sense ruta activa.</p>`;
}
function textSos(p, near) {
  if (!p) return "Activa el GPS per omplir-lo amb la posició.";
  const u = utm(p.lat, p.lon);
  return `Emergència a la muntanya.\nSóc el guia d'un grup de ${R && R.grup ? R.grup.persones : "?"} persones${R ? " a la ruta «" + R.nom + "»" : ""}.\nPosició: ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} (±${Math.round(p.acc || 0)} m).\nUTM ${u.zona} ${u.x} ${u.y}.\n${near ? `Punt més proper: ${near.w.codi} ${near.w.nom}, a ${Math.round(near.d)} m.\n` : ""}Què ha passat: …\nPersones afectades i estat: …\nhttps://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
}

// ---------- Capes del mapa ----------
async function obreCapes() {
  const c = mapa.capa();
  C("capesCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fCapes">${svgI("x")}</button><h1 class="titol" style="font-size:20px">Mapa</h1>
    <div class="sec">Capa base</div><div class="seg" style="flex-wrap:wrap">${Object.entries(mapa.CAPES).map(([k, v]) => `<button data-capa="${k}" class="${k === c ? "on" : ""}">${v.nom}</button>`).join("")}</div>
    <div class="sec">Track</div><div class="seg"><button data-estil="pendent" class="${mapa.estil() === "pendent" ? "on" : ""}">Per pendent</button><button data-estil="dia" class="${mapa.estil() !== "pendent" ? "on" : ""}">Per dia</button></div>
    <div class="llegenda" style="margin-bottom:12px"><span><i class="pend" style="background:#2e9d57"></i>&lt;8 %</span><span><i class="pend" style="background:#c8b400"></i>8–15 %</span><span><i class="pend" style="background:#e67e22"></i>15–25 %</span><span><i class="pend" style="background:#d63a2a"></i>25–35 %</span><span><i class="pend" style="background:#7a1d6e"></i>&gt;35 %</span><span>◆ decisió</span><span style="color:#e67e22">┅ pla B</span><span style="color:#e11d48">━ gravat</span></div>
    <div class="sec">Sense cobertura</div><div id="offEstat" class="small">Comprovant…</div><div class="prog"><b id="offProg"></b></div>
    <button class="btn ac ple" id="offBaixa">${svgI("desc")}Descarregar el mapa de la ruta</button>
    <p class="xs mut">Zooms 12 a 16 al voltant dels tracks i dels plans, de la capa triada (ICGC o IGN). Fes-ho amb wifi abans de sortir.</p>
    <p class="xs mut">${esc(mapa.CAPES[c].atr)}</p>`;
  C("fCapes").classList.add("on");
  const est = async () => { estatOff = await mapa.estatOffline(); const pc = estatOff.total ? Math.round(estatOff.fetes * 100 / estatOff.total) : 0; C("offProg").style.width = pc + "%"; C("offEstat").innerHTML = estatOff.noOffline ? `<span class="warn">Aquesta capa no es pot desar per anar sense cobertura.</span>` : estatOff.fetes >= estatOff.total ? `<b class="ok">Mapa desat: ${estatOff.total} teselles.</b>` : `${estatOff.fetes}/${estatOff.total} teselles desades (${pc} %).`; };
  est();
  C("offBaixa").onclick = async () => { C("offBaixa").disabled = true; try { const r = await mapa.descarregaOffline((f, t) => { C("offProg").style.width = Math.round(f * 100 / t) + "%"; C("offEstat").textContent = `Descarregant… ${f}/${t}`; }); await est(); if (r && r.errs) avis(r.errs + " teselles han fallat: torna-ho a provar", "warn"); } catch (e) { avis(e.message, "bad"); } C("offBaixa").disabled = false; };
}

// ---------- Assistent ----------
let veu = store.get("veu", false), pensant = false;
function parla(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/\*\*/g, "")); u.lang = "ca-ES"; speechSynthesis.speak(u); } catch (e) {} }
function sugg() {
  const F = fase();
  const s = !R ? ["Què pots fer?", "Com importo una ruta?"] : F.tipus === "ruta" ? ["Com anem d'hora?", "Pròxim punt", "Què fem si es gira el temps?", "Quanta llum ens queda?", "Coordenades per al 112", "Què explico ara?"]
    : ["Resum per al briefing", "Quins plans B tenim?", "Quina meteo farà?", "Quins riscos té?", "Quin material cal?", "A quina hora es pon el sol?"];
  C("iaSug").innerHTML = s.map(x => `<button type="button" data-sug="${esc(x)}">${esc(x)}</button>`).join("");
}
function afegeixMsg(rol, html, peu) { const d = document.createElement("div"); d.className = "msg " + rol; d.innerHTML = html + (peu ? `<span class="peu">${peu}</span>` : ""); C("iaMsg").appendChild(d); C("iaMsg").scrollTop = 1e9; return d; }
async function envia(q) {
  q = q.trim(); if (!q || pensant) return; pensant = true; C("iaIn").value = "";
  afegeixMsg("u", esc(q)); const b = afegeixMsg("a", '<span class="mut">…</span>');
  try {
    const r = await ia.pregunta(q, t => { b.innerHTML = ia.md(t); C("iaMsg").scrollTop = 1e9; });
    const nom = {local: "Assistent local · sense connexió", dispositiu: "IA del dispositiu", claude: "Claude"}[r.motor];
    b.innerHTML = ia.md(r.text) + `<span class="peu">${nom}${r.fonts && r.fonts.length ? " · " + r.fonts.join(", ") : ""}${r.nota ? " · " + esc(r.nota) : ""}</span>`;
    C("iaMotor").textContent = nom;
    if (r.accio && R) { if (r.accio.tipus === "sortida") R.dies[D].sortida = r.accio.valor; if (r.accio.tipus === "factor") R.ritme.factor = r.accio.valor; await recalcula(); }
    if (veu) parla(r.text);
  } catch (e) { b.innerHTML = `<span class="bad">${esc(e.message || e)}</span>`; }
  pensant = false; C("iaMsg").scrollTop = 1e9;
}
function obreIA() {
  C("ia").classList.add("on"); sugg();
  if (!C("iaMsg").children.length) afegeixMsg("a", ia.md(R ? `Hola! Tinc carregada **${R.nom}**. Pregunta'm l'hora d'arribada, els plans B, la meteo, el 112 o què explicar, també sense cobertura.` : "Hola! Importa un GPX a **Rutes** i en preparo la fitxa sencera. Després, pregunta'm el que vulguis de la ruta."), "Assistent de Fita");
  C("iaVeu").textContent = veu ? "🔊" : "🔈";
  setTimeout(() => C("iaIn").focus(), 200);
}
async function pintaEstatIA() {
  const c = ia.cfg(), disp = await ia.dispDisponible();
  $$("#segMotor button").forEach(b => b.classList.toggle("on", b.dataset.v === c.motor));
  C("iaClau").value = c.clau ? "••••••••••" + c.clau.slice(-4) : ""; C("iaWeb").checked = !!c.web;
  C("iaEstat").innerHTML = `Motors: <b class="ok">assistent local ✓</b> · IA del dispositiu ${disp === "available" ? '<b class="ok">✓</b>' : disp === "downloadable" || disp === "downloading" ? "(es pot baixar)" : '<span class="mut">no disponible en aquest navegador</span>'} · Claude ${c.clau ? '<b class="ok">✓ configurat</b>' : '<span class="mut">sense clau</span>'}`;
}

// ---------- Navegació ----------
function vesA(v) {
  if (v === "mapaoff") { vesA("mapa"); obreCapes(); return; }
  VISTA = v; store.set("vista", v);
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $$(".vista").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  if (v === "mapa") { mapa.mostra(); }
  if (v === "fitxa") pintaFitxa(); if (v === "meteo") pintaMeteo(); if (v === "sos") pintaSos(); if (v === "rutes") pintaLlista(); if (v === "ara") pintaAra();
  if (v !== "mapa") window.scrollTo(0, 0);
}
function pintaCap() {
  const F = fase(); C("rellotge").textContent = fmtHora(seguiment.ara()) + (seguiment.simulant() ? "*" : "");
  C("hdrNom").textContent = R ? R.nom : "Fita";
  C("hdrFase").textContent = R ? F.txt : "Guia de rutes"; C("hdrFase").className = "chip " + (F.tipus === "ruta" ? "ok" : F.tipus === "preparacio" ? "ac" : "");
  C("hdrSub").textContent = R ? (R.dies.length > 1 ? `Dia ${D + 1}/${R.dies.length}` : dataLlarga(R.dies[0].data)) : "";
}
function pintaTot() { pintaCap(); if (VISTA === "ara") pintaAra(); if (VISTA === "fitxa") pintaFitxa(); if (VISTA === "meteo") pintaMeteo(); if (VISTA === "sos") pintaSos(); if (VISTA === "rutes") pintaLlista(); mapa.dibuixa(); }

// ---------- Esdeveniments ----------
function lliga() {
  $$("#nav button").forEach(b => b.onclick = () => vesA(b.dataset.v));
  C("hdrRuta").onclick = () => vesA("rutes"); C("btIA").onclick = obreIA; C("iaTanca").onclick = () => C("ia").classList.remove("on");
  C("iaVeu").onclick = () => { veu = !veu; store.set("veu", veu); C("iaVeu").textContent = veu ? "🔊" : "🔈"; if (!veu) speechSynthesis.cancel(); };
  C("iaForm").onsubmit = e => { e.preventDefault(); envia(C("iaIn").value); };
  C("iaSug").onclick = e => { const b = e.target.closest("[data-sug]"); if (b) envia(b.dataset.sug); };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) C("iaMic").style.display = "none"; else C("iaMic").onclick = () => { const r = new SR(); r.lang = "ca-ES"; r.interimResults = false; C("iaMic").classList.add("on"); r.onresult = e => envia(e.results[0][0].transcript); r.onend = () => C("iaMic").classList.remove("on"); r.start(); };
  // fitxers
  C("fGpx").onchange = e => { if (e.target.files.length) llegeixFitxers([...e.target.files]); e.target.value = ""; };
  const dr = C("drop"); ["dragover", "dragenter"].forEach(t => dr.addEventListener(t, e => { e.preventDefault(); dr.classList.add("sobre"); })); ["dragleave", "drop"].forEach(t => dr.addEventListener(t, () => dr.classList.remove("sobre")));
  dr.addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) llegeixFitxers([...e.dataTransfer.files]); });
  C("btExemple").onclick = exemple;
  C("fCopia").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const r = JSON.parse(await f.text()); if (!r.dies) throw new Error("No és una còpia de Fita"); r.id = r.id || uid(); await db.desa(r); await carregaLlista(); await obre(r.id, "fitxa"); avis("Ruta restaurada"); } catch (er) { avis(er.message, "bad"); } };
  // clics delegats
  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-obre],[data-esborra],[data-copia],[data-dia],[data-pla],[data-hisom],[data-edita],[data-seguir],[data-treupla],[data-tanca],[data-ves],[data-genera],[data-capa],[data-estil]"); if (!t) return;
    const ds = t.dataset;
    if (ds.obre) { await obre(ds.obre, "ara"); }
    else if (ds.esborra) { if (confirm("Esborrar aquesta ruta del mòbil?")) { await db.esborra(ds.esborra); if (R && R.id === ds.esborra) { R = null; ANS = []; store.del("rutaActiva"); mapa.setRuta(null, []); } await carregaLlista(); pintaTot(); } }
    else if (ds.copia) { const r = await db.una(ds.copia); r.id = uid(); r.nom += " (còpia)"; r.creat = Date.now(); await db.desa(r); await carregaLlista(); pintaLlista(); }
    else if (ds.dia !== undefined) posaDia(+ds.dia);
    else if (ds.pla) posaPla(ds.pla);
    else if (ds.hisom) { seguiment.marca(ds.hisom, seguiment.marques()[ds.hisom] !== undefined ? null : undefined); }
    else if (ds.edita) editaPunt(ds.edita);
    else if (ds.seguir) { posaPla(ds.seguir); vesA("ara"); }
    else if (ds.treupla) { const p = (R.plansCalc || []).find(x => x.codi === ds.treupla); if (!p || !confirm("Treure el pla " + p.codi + "?")) return; if (p.importat) R.plans = R.plans.filter(x => x.id !== p.id); else R.plansAuto = R.plansAuto.filter(x => !(x.desde === p.desde && x.dia === p.dia)); if (PLA === p.codi) posaPla("A"); await recalcula(); }
    else if (ds.tanca) C(ds.tanca).classList.remove("on");
    else if (ds.ves) vesA(ds.ves);
    else if (ds.genera !== undefined) genera();
    else if (ds.capa) { mapa.posaCapa(ds.capa); obreCapes(); }
    else if (ds.estil) { mapa.posaEstil(ds.estil); obreCapes(); }
  });
  document.addEventListener("change", async e => {
    const t = e.target, ds = t.dataset;
    if (ds.prep) { const ck = store.get("prep_" + R.id, {}); ck[ds.prep] = t.checked; store.set("prep_" + R.id, ck); pintaAra(); }
    if (ds.mat) { const ck = store.get("mat_" + R.id, {}); ck[ds.mat] = t.checked; store.set("mat_" + R.id, ck); }
    if (ds.dcamp) { R.dies[D][ds.dcamp] = t.value; if (ds.dcamp === "data") { const k = D; for (let i = k + 1; i < R.dies.length; i++) R.dies[i].data = isoSuma(t.value, i - k); } await recalcula(); }
    if (ds.rcamp) { R.ritme[ds.rcamp] = +t.value; await recalcula(); }
  });
  $$(".full").forEach(f => f.addEventListener("click", e => { if (e.target === f && f.id !== "fGen") f.classList.remove("on"); }));
  // Ara
  C("btGps").onclick = () => { if (seguiment.actiu()) seguiment.atura(); else seguiment.engega(); };
  C("sosGps").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); };
  C("btRec").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); seguiment.grava(!seguiment.gravant()); };
  C("btWake").onclick = () => seguiment.posaWake(!seguiment.wake().on);
  C("sosCopia").onclick = () => { const t = C("sosTxt").textContent; navigator.clipboard && navigator.clipboard.writeText(t).then(() => avis("Copiat")); };
  C("sosSms").onclick = () => { location.href = "sms:?&body=" + encodeURIComponent(C("sosTxt").textContent); };
  C("sosComp").onclick = () => { const t = C("sosTxt").textContent; if (navigator.share) navigator.share({text: t}).catch(() => {}); else navigator.clipboard && navigator.clipboard.writeText(t).then(() => avis("Copiat")); };
  // mapa
  C("mMes").onclick = () => mapa.zoom(1); C("mMenys").onclick = () => mapa.zoom(-1); C("mEncaixa").onclick = () => mapa.encaixa();
  C("mSeguir").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); mapa.seguir(!mapa.esSeguir()); }; C("mCapes").onclick = obreCapes;
  // ajustos
  C("segTema").onclick = e => { const b = e.target.closest("button"); if (!b) return; store.set("tema", b.dataset.v); aplicaTema(); setTimeout(pintaTot, 50); };
  C("segMotor").onclick = e => { const b = e.target.closest("button"); if (!b) return; ia.posaCfg({motor: b.dataset.v}); pintaEstatIA(); };
  C("iaDesa").onclick = () => { const v = C("iaClau").value.trim(); const c = {web: C("iaWeb").checked}; if (v && !v.startsWith("••")) c.clau = v; ia.posaCfg(c); pintaEstatIA(); avis("Desat"); };
  C("iaTreu").onclick = () => { ia.posaCfg({clau: ""}); pintaEstatIA(); avis("Clau treta"); };
  C("iaProva").onclick = async () => { C("iaProva").disabled = true; try { const r = await ia.prova(); avis("Claude respon: " + r); } catch (er) { avis("Error: " + (er.message || er), "bad"); } C("iaProva").disabled = false; };
  C("cfgAlarma").checked = seguiment.alarma(); C("cfgAlarma").onchange = e => seguiment.posaAlarma(e.target.checked);
  C("simOn").onclick = () => { const v = C("simHora").value; if (v) { seguiment.simula(toMin(v)); vesA("ara"); } };
  C("simOff").onclick = () => { aturaCaminada(); seguiment.simula(null); };
  C("simCam").onclick = caminada;
}
let camT = null;
function aturaCaminada() { if (camT) { clearInterval(camT); camT = null; seguiment.simulaGps(null); } }
function caminada() {
  if (!R || !an()) return; if (seguiment.actiu()) seguiment.atura(); aturaCaminada();
  const A = an(); let m = 0, i = 0;
  camT = setInterval(() => {
    m += 35; if (m >= A.total) { aturaCaminada(); return; }
    const p = motor.puntA(A.pts, m), q = motor.puntA(A.pts, Math.min(A.total, m + 20));
    const plan = (() => { const w = A.wpts; for (let k = 0; k < w.length - 1; k++) if (m >= w[k].m && m <= w[k + 1].m) return w[k].dep + (w[k + 1].t - w[k].dep) * (m - w[k].m) / Math.max(1, w[k + 1].m - w[k].m); return A.arribada; })();
    seguiment.simula(plan + 8); seguiment.simulaGps({lat: p[0], lon: p[1], alt: p[2], acc: 6, hdg: rumb(p[0], p[1], q[0], q[1]), t: Date.now()});
  }, 400);
  vesA("ara");
}

// ---------- Inici ----------
async function inicia() {
  aplicaTema(); C("ver").textContent = VERSIO;
  mapa.init(C("mapcv")); lliga();
  ia.font(() => R && an() ? {ruta: R, an: an(), d: D, seg: seguiment.calcula(anPla() || an()), ara: seguiment.ara(), fase: fase(), pla: PLA === "A" ? null : PLA} : null);
  seguiment.onCanvi((tipus, txt) => { if (tipus === "gpsErr") avis(txt, "bad"); const g = seguiment.gps(); mapa.setGps(g); mapa.setRastre(seguiment.rastre()); if (VISTA === "ara") pintaAra(); if (VISTA === "sos") pintaSos(); pintaCap(); });
  try { await carregaLlista(); } catch (e) { avis(e.message, "bad"); }
  const act = store.get("rutaActiva", null);
  if (act && LLISTA.some(r => r.id === act)) await obre(act); else if (LLISTA[0]) await obre(LLISTA[0].id);
  vesA(R ? VISTA : "rutes"); pintaCap();
  pintaEstatIA();
  setInterval(() => { pintaCap(); if (VISTA === "ara") pintaAra(); }, 15000);
  if (R) mapa.estatOffline().then(e => { estatOff = e; if (VISTA === "ara") pintaAra(); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").then(reg => reg.addEventListener("updatefound", () => { const w = reg.installing; w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) { const d = document.createElement("div"); d.className = "alerta info"; d.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(var(--nh) + 16px);z-index:80"; d.innerHTML = `${svgI("info")}<span class="esp"><b>Hi ha una versió nova de Fita.</b></span><button class="btn sm ac">Actualitzar</button>`; d.querySelector("button").onclick = () => location.reload(); document.body.appendChild(d); } }); })).catch(() => {});
  }
}
inicia();
