// Fita · aplicació: biblioteca de rutes, importació de GPX, pantalles (Ara, Mapa, Guia, Fitxa, Meteo, 112),
// assistent IA, edició de la fitxa, impressió i mode prova. Tots els textos passen per t() (5 idiomes).
"use strict";
const VERSIO = "3.6.0";
let R = null, ANS = [], D = 0, PLA = "A", VISTA = store.get("vista", "rutes"), LLISTA = [], estatOff = null, perfilAra = null, perfilFitxa = null;
let tramDe = "pos", tramA = null, temaGuia = store.get("temaGuia", "aprop");
const C = id => document.getElementById(id);
const svgI = (n, st = "") => `<svg class="i" style="${st}"><use href="#i-${n}"/></svg>`;
const codiCls = w => w.decisio ? "dec" : w.cat === "inici" ? "ini" : w.cat === "final" ? "fi" : "";
const nomArx = s => s.replace(/[\\/:*?"<>|]/g, "");

// ---------- Tema ----------
function aplicaTema() { const v = store.get("tema", "auto"); if (v === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v; $$("#segTema button").forEach(b => b.classList.toggle("on", b.dataset.v === v)); }

// ---------- Anàlisi ----------
function analitzaRuta(ruta) {
  const ans = ruta.dies.map(d => { try { return motor.analitza(d, ruta.ritme); } catch (e) { return null; } });
  const pls = [];
  (ruta.plans || []).forEach(p => { const an = ans[p.dia]; if (!an) return; const a = motor.analitzaPla(p, an, ruta.ritme); pls.push({...p, ...a, dist: a.total, importat: true}); });
  let nA = pls.filter(p => p.tipus === "A+").length, hiHaC = pls.some(p => p.tipus === "C");
  (ruta.plansExtra || []).forEach(p => { const an = ans[p.dia]; if (!an) return; if (p.tipus === "C" && hiHaC) return; const a = motor.analitzaPla(p, an, ruta.ritme); pls.push({...p, ...a, dist: a.total, codi: p.tipus === "C" ? "C" : "A+" + (nA++ ? nA : "")}); });
  let n = pls.filter(p => /^B/.test(p.codi)).length;
  (ruta.plansAuto || []).forEach(p => { const an = ans[p.dia]; if (!an) return; const w = an.wpts.find(x => x.id === p.desde); if (!w) return; const f = p.fins ? an.wpts.find(x => x.id === p.fins) : null; pls.push({...p, codi: "B" + (++n), desdeCodi: w.codi, finsCodi: f ? f.codi : p.finsCodi}); });
  pls.forEach(p => { p.nom = ia.nomPla(p); });
  ans.forEach((an, d) => an && an.wpts.forEach(w => { const p = pls.find(x => x.dia === d && x.desdeCodi === w.codi); if (p) w.plaB = p.codi; }));
  ruta.plansCalc = pls;
  return ans;
}
async function desa() { if (R) await db.desa(R); }
async function recalcula(desar = true) { ANS = analitzaRuta(R); if (desar) await desa(); pintaTot(); }

// ---------- Fase ----------
function fase() {
  if (!R) return {tipus: "cap", txt: ""};
  if (seguiment.simulant()) return {tipus: "ruta", txt: t("Mode prova (hora simulada)"), sim: true};
  const avui = isoAvui(), dd = R.dies.map(d => d.data), pri = dd[0], ult = dd[dd.length - 1];
  if (!pri) return {tipus: "preparacio", txt: t("Sense data")};
  if (dd.includes(avui)) return {tipus: "ruta", txt: R.dies.length > 1 ? t("Dia de ruta ({0}/{1})", dd.indexOf(avui) + 1, dd.length) : t("Dia de ruta")};
  const n = diesEntre(avui, pri);
  if (n > 0) return {tipus: "preparacio", txt: n === 1 ? t("Preparació · és demà") : t("Preparació · falten {0} dies", n), dies: n};
  return {tipus: "acabada", txt: t("Ruta feta"), dies: n};
}
const an = () => ANS[D];
function anPla() {
  if (PLA === "A") return an();
  const p = (R.plansCalc || []).find(x => x.codi === PLA); if (!p || !p.pts) return null;
  const w = an().wpts.find(x => x.codi === p.desdeCodi), mk = seguiment.marques(), ini = w && mk[w.id] !== undefined ? fmtHora(mk[w.id]) : (w ? fmtHora(w.dep) : R.dies[D].sortida);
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
  mapa.setRuta(R, ANS, D, true); mapa.setPla(PLA === "A" ? null : PLA); mapa.setRastre(seguiment.rastre()); mapa.setCob(R.cob && R.cob[D] || null);
  const p0 = ANS[0] && ANS[0].pts[0]; if (p0) temps.posaRuta({lat: p0[0], lon: p0[1]});
  pintaTot(); if (vista) vesA(vista);
}
function posaDia(d) { D = d; store.set("dia_" + R.id, d); PLA = "A"; store.set("pla_" + R.id, "A"); seguiment.obreRuta(R.id, D); mapa.setRuta(R, ANS, D, true); mapa.setPla(null); mapa.setRastre(seguiment.rastre()); mapa.setCob(R.cob && R.cob[D] || null); tramA = null; pintaTot(); }
function posaPla(c) { PLA = c; store.set("pla_" + R.id, c); seguiment.obreRuta(R.id + (c === "A" ? "" : "·" + c), D); mapa.setPla(c === "A" ? null : c); mapa.setRastre(seguiment.rastre()); tramA = null; pintaAra(); }

function pintaLlista() {
  const el = C("llistaRutes");
  if (!LLISTA.length) { el.innerHTML = `<div class="buit">${svgI("rutes")}<p><b>${t("Encara no tens cap ruta.")}</b></p><p class="small mut">${t("Importa el GPX de la teva propera sortida o prova amb la ruta d'exemple.")}</p></div>`; return; }
  el.innerHTML = `<h2>${LLISTA.length} ${t(LLISTA.length === 1 ? "ruta" : "rutes")}</h2>` + LLISTA.map(r => {
    const s = r.resum || {}, act = R && R.id === r.id;
    return `<div class="ruta"><canvas class="mini" data-mini="${r.id}"></canvas><div class="esp"><b>${esc(r.nom)} ${act ? `<span class="chip ac">${t("activa")}</span>` : ""}</b>
      <div class="small mut">${r.dies.length > 1 ? t("{0} dies", r.dies.length) + " · " : ""}${dataLlarga(r.dies[0].data)}${s.dist ? " · " + fmtKm(s.dist) + " · +" + Math.round(s.up) + " m · " + fmtDur(s.marxa) : ""}</div>
      <div class="fila" style="margin-top:6px"><button class="btn sm ${act ? "" : "ac"}" data-obre="${r.id}">${t(act ? "Oberta" : "Obrir")}</button><button class="btn sm ghost" data-envia="${r.id}">📤 ${t("Enviar")}</button><button class="btn sm ghost" data-copia="${r.id}">${t("Còpia")}</button><button class="btn sm ghost" data-esborra="${r.id}">${t("Esborrar")}</button></div></div></div>`;
  }).join("");
  $$("canvas[data-mini]", el).forEach(cv => miniatura(cv, LLISTA.find(x => x.id === cv.dataset.mini)));
}
function miniatura(cv, r) {
  const c = cv.getContext("2d"), dpr = devicePixelRatio || 1, W = 64, H = 48; cv.width = W * dpr; cv.height = H * dpr; c.scale(dpr, dpr);
  const pts = r.dies.flatMap(d => d.pts); if (pts.length < 2) return; let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
  const k = Math.cos((s + n) / 2 * RAD), sc = Math.min((W - 10) / Math.max(1e-6, (e - w) * k), (H - 10) / Math.max(1e-6, n - s)), ox = (W - (e - w) * k * sc) / 2, oy = (H - (n - s) * sc) / 2;
  r.dies.forEach((d, i) => { c.beginPath(); d.pts.forEach((p, j) => { const x = ox + (p[1] - w) * k * sc, y = oy + (n - p[0]) * sc; j ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = ["#2f6b3a", "#1d5fb8", "#b45f06"][i % 3]; c.lineWidth = 2; c.stroke(); });
}

// ---------- Importació ----------
let pendents = null;
async function llegeixFitxers(files) {
  const tracks = [], wpts = []; let nom = "";
  for (const f of files) {
    try { const txt = await f.text(); if (/^\s*\{/.test(txt.slice(0, 50))) { await rebRuta(txt); return; } if (!/<(gpx|kml)[\s>]/i.test(txt.slice(0, 3000))) throw new Error(t("no és un fitxer GPX o KML"));
      const g = gpx.llegeix(txt, f.name); if (!nom) nom = g.nom; g.tracks.forEach(x => tracks.push({...x, fitxer: f.name, nom: x.nom || f.name.replace(/\.(gpx|kml|xml)$/i, "")})); wpts.push(...g.wpts); }
    catch (e) { avis(f.name + ": " + e.message, "bad"); }
  }
  if (!tracks.length) return;
  if (files.length > 1 && tracks.length > 1) nom = nom.replace(/\b(dia|day|d|etapa|tag|jour)\s*\d\b.*$/i, "").trim() || nom;
  pendents = {nom, tracks, wpts}; obreImport();
}
function rolDefecte(x, i, tots) {
  const s = (x.nom + " " + x.fitxer).toLowerCase();
  const m = s.match(/\b(?:pla|plan)\s*([bc])\s*(\d?)/) || s.match(/\b([bc])(\d)\b/) || x.nom.toLowerCase().match(/^\s*([bc])\d*\s*[·:\-–]/);
  if (/\ba\s*\+|\bampliaci|\bextension|\berweiter/.test(s)) return "A+";
  if (m) return m[1].toUpperCase() === "C" ? "C" : "B";
  const dm = s.match(/\b(?:dia|day|etapa|d|tag|jour|stage)\s*(\d)/); if (dm) return "D" + dm[1];
  return "D" + (tots.filter((y, j) => j < i && !/^(B|C)/.test(rolDefecte(y, j, tots))).length + 1);
}
function obreImport() {
  const p = pendents, dema = isoSuma(isoAvui(), 1);
  const rols = p.tracks.map((x, i, a) => rolDefecte(x, i, a)), nd = Math.max(1, ...rols.filter(r => r[0] === "D").map(r => +r.slice(1)));
  const opts = r => [...Array(Math.max(nd, 4)).keys()].map(k => `<option value="D${k + 1}" ${r === "D" + (k + 1) ? "selected" : ""}>${t("Dia {0}", k + 1)}</option>`).join("") + `<option value="B" ${r === "B" ? "selected" : ""}>${t("Pla B")}</option><option value="C" ${r === "C" ? "selected" : ""}>${t("Pla C")}</option><option value="A+" ${r === "A+" ? "selected" : ""}>${t("Pla A+ (ampliació)")}</option><option value="X">${t("No fer servir")}</option>`;
  C("importCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fImport">${svgI("x")}</button><h1 class="titol" style="font-size:21px">${t("Nova ruta")}</h1>
    <label class="camp">${t("Nom de la ruta")}<input type="text" id="imNom" value="${esc(p.nom)}"></label>
    <div class="g2"><label class="camp">${t("Data del primer dia")}<input type="date" id="imData" value="${dema}"></label><label class="camp">${t("Hora de sortida")}<input type="time" id="imHora" value="09:00"></label></div>
    <div class="g2"><label class="camp">${t("Ritme del grup")}<select id="imRitme">${(() => { const rd = store.get("ritmeDefecte", 1.2), L = motor.RITMES.some(r => r.f === rd) ? motor.RITMES : [...motor.RITMES, {f: rd, t: "El teu grup"}].sort((x, y) => x.f - y.f); return L.map(r => `<option value="${r.f}" ${r.f === rd ? "selected" : ""}>×${fmtNum(r.f, 2)} · ${t(r.t)}</option>`).join(""); })()}</select></label>
    <label class="camp">${t("Persones")}<input type="number" id="imN" value="10" min="1" max="60"></label></div>
    <h3>${t("Tracks")} (${p.tracks.length}) · ${p.wpts.length} ${t("waypoints")}</h3>
    ${p.tracks.map((x, i) => { const pr = motor.prepara(x.pts).pts; return `<div class="fila nw" style="border-top:1px solid var(--line);padding:8px 0"><div class="esp"><b class="small">${esc(x.nom)}</b><div class="xs mut">${fmtKm(pr.length ? pr[pr.length - 1][3] : 0)} · ${x.pts.length} ${t("punts")}${x.pts[0][2] == null ? " · " + t("sense cota") : ""}</div></div><select data-rol="${i}" style="width:auto;min-width:120px">${opts(rols[i])}</select></div>`; }).join("")}
    <p class="xs mut">${t("Fita ho fa tot sol: punts, horari, límits, plans B traçats pels camins, cobertura, meteo, interpretació i briefing. Amb connexió és més precís; sense, ho completa després.")}</p>
    <button class="btn ac ple" id="imCrea" style="margin-top:6px">${svgI("ia")}${t("Crear la ruta")}</button>`;
  C("fImport").classList.add("on"); C("imCrea").onclick = creaRuta;
}
function catDeNom(n, sym = "") {
  const s = (n + " " + sym).toLowerCase();
  return /\b(cim|pic|tossa|puig|tuc|pico|summit|peak|gipfel|sommet|cima)\b/.test(s) ? "cim" : /\b(coll|collada|port|collado|puerto|pass|col|sattel|joch|passo)\b/.test(s) ? "coll" : /\b(font|fuente|spring|water|source|quelle|fonte)\b/.test(s) ? "font"
    : /\b(refugi|refugio|xalet|hut|cabana|cabaña|barraca|refuge|hütte|rifugio)\b/.test(s) ? "refugi" : /\b(mirador|viewpoint|aussicht|belvédère|belvedere)\b/.test(s) ? "mirador" : /\b(poble|pueblo|village|monestir|esglesia|ermita|dorf|église)\b/.test(s) ? "poble" : /\b(pas|grimpada|via ferrata|cadena|corda|klettersteig)\b/.test(s) ? "pas" : "punt";
}
async function creaRuta() {
  if (!subs.potCrear(LLISTA.length)) { C("fImport").classList.remove("on"); return subs.bloqueja("rutesIlimitades"); }
  const p = pendents, rols = $$("[data-rol]").map(s => s.value), data = C("imData").value || isoAvui(), hora = C("imHora").value || "09:00", dies = [];
  p.tracks.forEach((x, i) => { const r = rols[i]; if (r[0] === "D") { const k = +r.slice(1) - 1; (dies[k] = dies[k] || {pts: [], nom: ""}); dies[k].pts.push(...x.pts); dies[k].nom = dies[k].nom || x.nom; } });
  const dd = dies.filter(Boolean); if (!dd.length) { avis(t("Cal com a mínim un track com a dia."), "bad"); return; }
  const ruta = {id: uid(), nom: C("imNom").value.trim() || p.nom, creat: Date.now(), ritme: {factor: +C("imRitme").value, paradaH: 10}, grup: {persones: +C("imN").value || 10},
    dies: dd.map((x, k) => ({id: uid(), nom: x.nom, data: isoSuma(data, k), sortida: k ? "08:00" : hora, objectiu: "", pts: x.pts.map(q => [q[0], q[1], q[2]]), wpts: []})), plans: [], plansAuto: [], fitxa: null};
  for (const w of p.wpts) {
    let best = null; ruta.dies.forEach((x, k) => { const pr = motor.projecta(motor.prepara(x.pts).pts, w.lat, w.lon); if (pr && (!best || pr.dist < best.dist)) best = {k, dist: pr.dist}; });
    const esCodi = /^[A-Za-z]{1,3}\d{1,3}[a-z]?$/.test(w.nom.trim());
    if (best && best.dist < 300) ruta.dies[best.k].wpts.push({id: uid(), nom: esCodi && w.desc ? w.desc : w.nom, codiGpx: esCodi ? w.nom.trim() : null, lat: w.lat, lon: w.lon, ele: w.ele, cat: catDeNom(w.nom + " " + (w.desc || ""), w.tipus), tipus: "gpx", parada: 0, decisio: false, notes: esCodi ? "" : w.desc || ""});
  }
  let nb = 0;
  let na = 0;
  p.tracks.forEach((x, i) => { const r = rols[i]; if (r !== "B" && r !== "C" && r !== "A+") return;
    let dia = 0, bd = 1e9; ruta.dies.forEach((y, k) => { const pr = motor.projecta(motor.prepara(y.pts).pts, x.pts[0][0], x.pts[0][1]); if (pr.dist < bd) { bd = pr.dist; dia = k; } });
    const codi = r === "C" ? "C" : r === "A+" ? "A+" + (na++ ? na : "") : "B" + (++nb); ruta.plans.push({id: uid(), codi, tipus: r, nom: x.nom.replace(/^\s*(?:(?:pla|plan)\s*)?[bc]\d?\s*[·:\-–]\s*/i, "") || codi, dia, quan: "", pts: x.pts.map(q => [q[0], q[1], q[2]])}); });
  C("fImport").classList.remove("on");
  await db.desa(ruta); await carregaLlista(); await obre(ruta.id); await genera();
}
async function genera() {
  if (!R) return;
  C("genPassos").innerHTML = ""; C("genOk").style.display = "none"; C("genDocs").style.display = "none"; C("fGen").classList.add("on");
  const pinta = log => { C("genPassos").innerHTML = log.map(([x, ok]) => `<li class="fila nw small">${svgI(ok ? "ok" : "info", `width:18px;height:18px;color:var(--${ok ? "ok" : "warn"})`)}<span>${esc(x)}</span></li>`).join(""); };
  if (!subs.te("generacio")) { // pla Gratis: cotes, temps i meteo del dia
    const L = []; await basica.genera(R, x => { L.push([x, true]); pinta(L); });
    ANS = analitzaRuta(R); R.resum = motor.resumRuta(R, ANS.filter(Boolean)); await desa(); await carregaLlista();
    pinta([...L, [t("Ruta a punt: {0} · +{1} m · {2}", fmtKm(R.resum.dist), Math.round(R.resum.up), fmtDur(R.resum.marxa)), true]]);
    mapa.setRuta(R, ANS, D, true); pintaTot();
    C("genOk").style.display = ""; C("genOk").onclick = () => { C("fGen").classList.remove("on"); vesA("fitxa"); }; return;
  }
  delete R.basica;
  let log = []; try { await ia.generaFitxa(R, analitzaRuta, l => { log = l; pinta(l); }); } catch (e) { avis(e.message, "bad"); }
  ANS = analitzaRuta(R); R.resum = motor.resumRuta(R, ANS.filter(Boolean));
  if (subs.te("fitxes")) try { pinta([...log, [t("Preparant les fitxes del client i del guia (mapa, perfil i foto)…"), true]]); R.docs = await fitxes.prepara(R, ANS); pinta([...log, [t("Fitxes del client i del guia a punt (PDF)"), true]]); } catch (e) {}
  await desa(); await carregaLlista();
  mapa.setRuta(R, ANS, D, true); mapa.setCob(R.cob && R.cob[D] || null); pintaTot();
  C("genDocs").style.display = subs.te("fitxes") ? "" : "none"; C("genOk").style.display = ""; C("genOk").onclick = () => { C("fGen").classList.remove("on"); vesA("fitxa"); };
}
async function exemple() {
  try { const r = await fetch("gpx/Lillet_Catllaras_Plans_A_B_C.gpx"); await llegeixFitxers([new File([await r.text()], "Catllaras_Plans_A_B_C.gpx")]); C("imNom").value = t("Travessa del Catllaràs (exemple)"); }
  catch (e) { avis(t("No s'ha pogut carregar l'exemple"), "bad"); }
}

// ---------- ARA ----------
function pintaAra() {
  if (!R || !an()) { C("araCos").style.display = "none"; C("araBuit").innerHTML = `<div class="card buit">${svgI("rutes")}<h1 class="titol">${t("Cap ruta activa")}</h1><p class="mut">${t("Importa un GPX i aquí veuràs l'hora d'arribada a cada punt, el temps i el desnivell que falten, la llum i les decisions.")}</p><button class="btn ac" data-ves="rutes">${t("Anar a Rutes")}</button></div>`; return; }
  C("araBuit").innerHTML = ""; C("araCos").style.display = "";
  const A = an(), F = fase(), plans = (R.plansCalc || []).filter(p => p.dia === D);
  C("araDia").style.display = R.dies.length > 1 ? "" : "none";
  C("araDia").innerHTML = R.dies.map((d, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">${t("Dia {0}", k + 1)} · ${d.data ? +d.data.slice(8, 10) + "/" + +d.data.slice(5, 7) : ""}</button>`).join("");
  C("araPla").innerHTML = ["A", ...plans.map(p => p.codi)].map(c => `<button data-pla="${c}" class="${c === PLA ? "on" : ""}">${c}</button>`).join("");
  C("araPla").parentElement.style.display = plans.length ? "" : "none";
  const AP = anPla() || A, pla = PLA === "A" ? null : plans.find(p => p.codi === PLA);
  const S = seguiment.calcula(AP), n = S.ara, enRuta = F.tipus === "ruta", al = [];
  C("araFase").innerHTML = F.tipus === "preparacio" ? preparacio(F) : F.tipus === "acabada" ? acabada(A) : "";
  const W = AP.wpts;
  let h = "";
  if (S.m != null) {
    const nx = S.next;
    h = `<div class="small mut">${pla ? `${t("Seguint el")} <b>${pla.codi}</b> · ` : ""}${t("Pròxim punt")}</div>
      ${nx ? `<div class="fila nw" style="margin:4px 0 2px"><span class="codi ${codiCls(nx.w)}">${nx.w.codi}</span><b style="font-size:19px">${esc(nx.w.nom)}</b></div>
      <div class="fila" style="align-items:baseline;gap:14px"><span class="gran">${fmtHora(nx.eta)}</span><span class="mut small">${t("arribada")} · ${t("prevista")} ${fmtHora(nx.w.t)}<br>${fmtKm(nx.dist, 2)} · ${t("falten {0}", fmtDur(nx.eta - n))}</span></div>` : `<b style="font-size:19px">${t("Final de l'etapa")}</b>`}
      ${nx && (nx.w.seguretat || nx.w.criteri) ? `<p class="small warn" style="margin:8px 0 0">${svgI("alerta", "width:16px;height:16px;vertical-align:-3px")} ${esc(nx.w.seguretat || nx.w.criteri)}</p>` : ""}`;
  } else {
    h = `<div class="small mut">${pla ? t("Pla") + " " + pla.codi : t("Pla A")} · ${esc(R.dies[D].nom || t("Dia {0}", D + 1))}</div>
      <div class="fila" style="align-items:baseline;gap:14px;margin:4px 0"><span class="gran">${fmtHora(AP.sortida)}</span><span class="mut small">${t("sortida de {0}", esc(W[0].nom))}<br>${t("arribada prevista {0}", fmtHora(AP.arribada))}</span></div>
      <p class="small mut" style="margin:6px 0 0">${seguiment.actiu() ? (S.dist != null ? t("Ets a {0} del track: apropa't o marca l'últim punt.", fmtKm(S.dist, 2)) : t("Buscant senyal GPS…")) : t("Activa el GPS, o marca «Hi som» a l'últim punt per on heu passat.")}</p>`;
  }
  C("araPrin").innerHTML = h;
  const etaFi = S.fi ? S.fi.eta : AP.arribada, marge = AP.segur - etaFi, dec = S.dec || (S.m == null ? W.find(w => w.decisio && w !== W[0]) : null), k = [];
  k.push([S.fi ? fmtKm(S.fi.dist) : fmtKm(AP.total), t("al final · {0}", fmtHora(etaFi))]);
  k.push([S.retard != null ? (S.retard > 0 ? "+" : "") + fmtDur(S.retard) : "--", t("respecte al pla"), S.retard > 20 ? "bad" : S.retard > 5 ? "warn" : S.retard != null ? "ok" : ""]);
  k.push([enRuta ? fmtDur(AP.segur - n) : fmtHora(AP.segur), enRuta ? t("fins a lloc segur ({0})", fmtHora(AP.segur)) : t("lloc segur · posta {0}", fmtHora(AP.posta)), enRuta && AP.segur - n < 45 ? "bad" : enRuta && AP.segur - n < 90 ? "warn" : ""]);
  k.push([fmtDur(marge), t("marge de llum a l'arribada"), marge < 0 ? "bad" : marge < 30 ? "warn" : "ok"]);
  if (dec) k.push([`${dec.codi} · ${fmtHora(dec.limit)}`, enRuta ? (dec.limit - n < 0 ? t("límit superat") : t("decisió · falten {0}", fmtDur(dec.limit - n))) : t("pròxima decisió"), enRuta && dec.limit - n < 0 ? "bad" : enRuta && dec.limit - n < 30 ? "warn" : ""]);
  k.push([S.fi ? "+" + Math.round(S.fi.up) + " m" : "+" + Math.round(AP.up) + " m", t("desnivell que falta")]);
  const g = S.gps; if (g) { k.push([g.alt != null ? Math.round(g.alt) + " m" : "--", t("cota GPS · ±{0} m", Math.round(g.acc))]); k.push([S.dist != null ? Math.round(S.dist) + " m" : "--", t("al track"), S.dist > 100 ? "bad" : S.dist > 40 ? "warn" : "ok"]); }
  if (S.stats) { k.push([fmtNum(S.stats.vel, 1) + " km/h", t("velocitat en moviment")]); k.push([Math.round(S.stats.vam) + " m/h", t("VAM (pujada)")]); }
  C("araKpis").innerHTML = k.map(x => `<div class="kpi"><b class="${x[2] || ""}">${x[0]}</b><span>${x[1]}</span></div>`).join("");
  if (enRuta) {
    if (dec && dec.limit - n < 0) al.push(["bad", t("Límit de {0} superat ({1})", dec.codi, fmtHora(dec.limit)), dec.plaB ? t("Aplicar el pla {0}.", dec.plaB) : t("Valora escurçar la ruta.")]);
    if (S.fi && marge < 0) al.push(["bad", t("Arribada prevista a les {0}, després del lloc segur ({1})", fmtHora(etaFi), fmtHora(AP.segur)), t("Frontals a mà, avís al contacte extern i valorar el pla B.")]);
    else if (AP.segur - n < 60 && AP.segur - n > -240) al.push(["warn", t("Menys d'1 hora de llum útil"), t("Frontals a punt i grup junt.")]);
    if (S.fora) al.push(["bad", t("Fora de ruta ({0} m)", Math.round(S.dist)), t("Comprova el camí al mapa.")]);
    const c = R.cob && R.cob[D]; if (c && S.m != null) { const tr = c.trams.find(x => x.m0 > S.m && x.m0 - S.m < 1500); if (tr) al.push(["warn", t("Sense cobertura d'aquí a {0}", fmtKm(tr.m0 - S.m)), t("Tram {0}–{1}: avisa el contacte extern abans d'entrar-hi.", tr.de, tr.a)]); }
    const pp = meteo.perPunts(R, A, D); if (pp) pp.filter(x => (S.m == null || x.w.m >= S.m) && x.av.some(a => a[0] === "bad")).slice(0, 2).forEach(x => al.push(["warn", t("Meteo a {0} ({1})", x.w.codi, fmtHora(x.w.t)), x.av.map(a => a[1]).join(", ")]));
  }
  C("araAlertes").innerHTML = al.map(a => `<div class="alerta ${a[0]}">${svgI(a[0] === "bad" ? "alerta" : "info")}<span><b>${a[1]}</b>${a[2] ? `<div>${a[2]}</div>` : ""}</span></div>`).join("");
  pintaTram(AP, S);
  if (!perfilAra) perfilAra = Perfil(C("araPerfil"), m => mapa.marca(m));
  perfilAra.posa(AP); perfilAra.pos(S.m ?? null);
  C("araPerfilTxt").textContent = `${fmtKm(AP.total)} · +${Math.round(AP.up)} m · −${Math.round(AP.dn)} m`;
  pintaPuntsAra(AP, S); pintaRec();
  const ac = seguiment.actiu(); C("btGps").querySelector("span").textContent = t(ac ? "Aturar GPS" : "Activar GPS"); C("btGps").classList.toggle("ac", !ac);
  C("btRec").querySelector("span").textContent = t(seguiment.gravant() ? "Gravant…" : "Gravar"); C("btRec").classList.toggle("bad", seguiment.gravant());
  const wk = seguiment.wake(); C("btWake").textContent = !wk.pot ? t("Pantalla encesa: no disponible") : wk.on ? t("Pantalla encesa ✓") : t("Pantalla sempre encesa"); C("btWake").disabled = !wk.pot;
  C("gpsEstat").textContent = g ? `GPS ±${Math.round(g.acc)} m · ${new Date(g.t).toLocaleTimeString(LOCALE[LANG], {hour: "2-digit", minute: "2-digit"})}${seguiment.alarma() ? " · " + t("alarma de fora de ruta activa") : ""}` : t(ac ? "Buscant senyal GPS…" : "GPS aturat · funciona sense cobertura.");
  if (NAV && VISTA === "mapa") colocaAra();
}
// Navegació: el contingut d'«Ara» es mou a un panell plegable sobre el mapa mentre se segueix el track
let NAV = store.get("navega", false);
function colocaAra() {
  const dins = NAV && VISTA === "mapa", cos = C("araCos"), dest = dins ? C("maCos") : C("v-ara");
  if (cos.parentElement !== dest) dest.appendChild(cos);
  C("mapAra").style.display = dins ? "flex" : "none";
  mapa.posaOffY(dins ? Math.round(C("mapAra").offsetHeight / 2) : 0);
}
function navega(on) {
  NAV = on; store.set("navega", on);
  if (on) { if (!R || !an()) return vesA("rutes"); if (!seguiment.actiu()) seguiment.engega(); if (VISTA !== "mapa") vesA("mapa"); pintaAra(); colocaAra(); mapa.seguir(true); }
  else colocaAra();
}
// Calculadora de tram: de X (o de la posició) a Y: distància, desnivell, temps i hora d'arribada; i taula des d'aquí
function pintaTram(A, S) {
  const W = A.wpts, mk = seguiment.marques(), n = S.ara;
  const mDe = tramDe === "pos" ? (S.m ?? 0) : (W.find(w => w.id === tramDe) || W[0]).m;
  if (!tramA || !W.some(w => w.id === tramA) || (W.find(w => w.id === tramA).m <= mDe)) tramA = (W.find(w => w.m > mDe + 25) || W[W.length - 1]).id;
  const wA = W.find(w => w.id === tramA);
  const calc = (m0, m1) => {
    const i0 = motor.idxDe(A.pts, m0), i1 = motor.idxDe(A.pts, m1), z = motor.desnivell(A.pts, i0, i1);
    const pl = m => { for (let i = 0; i < W.length - 1; i++) if (m >= W[i].m && m <= W[i + 1].m) return W[i].dep + (W[i + 1].t - W[i].dep) * (m - W[i].m) / Math.max(1, W[i + 1].m - W[i].m); return m < W[0].m ? W[0].t : W[W.length - 1].t; };
    return {dist: m1 - m0, up: z.up, dn: z.dn, min: Math.max(0, pl(m1) - pl(m0))};
  };
  const c = calc(mDe, wA.m), wDe = tramDe === "pos" ? null : W.find(w => w.id === tramDe);
  const base = tramDe === "pos" ? (S.m != null ? (S.src === "marca" ? mk[S.w ? S.w.id : ""] ?? n : n) : A.sortida) : (mk[tramDe] !== undefined ? mk[tramDe] : wDe.dep);
  const eta = tramDe === "pos" && S.m != null ? base + c.min - (S.src === "marca" ? 0 : 0) : base + c.min;
  const opt = (v, txt, sel) => `<option value="${v}" ${sel ? "selected" : ""}>${esc(txt)}</option>`;
  let h = `<h2>${t("De punt a punt")}</h2><div class="g2"><label class="camp">${t("De")}<select id="trDe">${opt("pos", t("On som ara"), tramDe === "pos")}${W.slice(0, -1).map(w => opt(w.id, w.codi + " · " + w.nom, tramDe === w.id)).join("")}</select></label>
    <label class="camp">${t("A")}<select id="trA">${W.filter(w => w.m > mDe + 25).map(w => opt(w.id, w.codi + " · " + w.nom, tramA === w.id)).join("")}</select></label></div>
    <div class="kpis k4"><div class="kpi"><b>${fmtKm(c.dist, 2)}</b><span>${t("distància")}</span></div><div class="kpi"><b>+${Math.round(c.up)} / −${Math.round(c.dn)} m</b><span>${t("desnivell")}</span></div>
    <div class="kpi"><b>${fmtDur(c.min)}</b><span>${t("temps (amb parades)")}</span></div><div class="kpi"><b>${fmtHora(eta)}</b><span>${t("arribada a {0}", wA.codi)}</span></div></div>`;
  const solD = R.dies[D].sol; if (solD && subs.te("meteo")) { const iT = W.findIndex(w => w.id === tramA) - 1; if (solD[iT]) h += `<p class="small" style="margin:6px 0 0">${t("Tram fins a {0}", wA.codi)}: ${esc(solar.text(solD[iT]))}</p>`; }
  if (tramDe === "pos" && S.m == null) h += `<p class="xs mut" style="margin:6px 0 0">${t("Sense posició: es calcula des de l'inici i l'hora de sortida.")}</p>`;
  // taula des d'aquí fins al final
  const des = tramDe === "pos" ? (S.m ?? 0) : mDe, seg = W.filter(w => w.m > des + 25);
  if (seg.length) {
    h += `<details class="plegDet" data-plegdet="desdAqui" ${store.get("plega_desdAqui", false) ? "" : "open"}><summary><h3>${t("Des d'aquí")}</h3></summary><div class="scroll"><table><tr><th>${t("Punt")}</th><th>km</th><th>+/− m</th><th>${t("Temps")}</th><th>${t("Arribada")}</th></tr>` +
      seg.map(w => { const x = calc(des, w.m), a = base + x.min, tard = w.decisio && enRutaAra() && a > w.limit; return `<tr><td><span class="codi ${codiCls(w)}">${w.codi}</span> ${esc(w.nom)}</td><td>${fmtNum(x.dist / 1000, 1)}</td><td>+${Math.round(x.up)}/−${Math.round(x.dn)}</td><td>${fmtDur(x.min)}</td><td class="${tard ? "bad" : ""}"><b>${fmtHora(a)}</b>${w.decisio ? `<br><span class="xs warn">${t("límit")} ${fmtHora(w.limit)}</span>` : ""}</td></tr>`; }).join("") + `</table></div></details>`;
  }
  C("araTram").innerHTML = h;
  C("trDe").onchange = e => { tramDe = e.target.value; tramA = null; pintaAra(); };
  C("trA").onchange = e => { tramA = e.target.value; pintaAra(); };
}
const enRutaAra = () => fase().tipus === "ruta";
function preparacio(F) {
  const ck = store.get("prep_" + R.id, {}), fit = !!R.fitxa, met = meteo.dades(R.id), edat = meteo.edat(met), cob = R.cob && R.cob.some(Boolean), gd = !!R.guia;
  const items = [
    ["fitxa", t("Fitxa generada"), fit ? t("feta") : t("pendent"), fit],
    ["meteo", t("Meteo actualitzada"), met ? meteo.edatTxt(met) : t("sense previsió"), met && edat < 360],
    ["mapa", t("Mapa sense cobertura"), estatOff ? (estatOff.noOffline ? t("capa no desable") : `${estatOff.fetes}/${estatOff.total}`) : t("comprovant…"), estatOff && estatOff.total && estatOff.fetes >= estatOff.total],
    ["cob", t("Cobertura mòbil calculada"), cob ? R.cob.filter(Boolean).map(c => c.pct + " %").join(" · ") : t("pendent"), cob],
    ["guia", t("Guia d'interpretació"), gd ? t("preparada") : t("pendent"), gd],
    ["gps", t("GPS provat en aquest mòbil"), store.get("gpsProvat", false) ? t("sí") : t("activa'l una vegada"), store.get("gpsProvat", false)],
    ["app", t("App instal·lada a la pantalla d'inici"), matchMedia("(display-mode: standalone)").matches ? t("sí") : t("Compartir → Afegir a la pantalla d'inici"), matchMedia("(display-mode: standalone)").matches],
    ["m:contacte", t("Contacte extern avisat (hora d'alerta)"), "", !!ck.contacte], ["m:material", t("Material revisat"), "", !!ck.material], ["m:grup", t("Grup informat (material, horari, punt de trobada)"), "", !!ck.grup]];
  const fets = items.filter(x => x[3]).length;
  return `<details class="card prepDet" data-prepdet ${store.get("prepObert", false) ? "open" : ""}><summary>${svgI("ok", "width:16px;height:16px")}${t("Abans de sortir")} <span class="dreta chip ${fets === items.length ? "ok" : "warn"}">${fets}/${items.length}</span></summary>
    <p class="small" style="margin-top:0">${esc(F.txt)} · ${dataLlarga(R.dies[0].data)}. ${t("Els avisos d'hora límit s'activen el dia de la ruta (o amb el mode prova).")}</p>
    <div class="chk">${items.map(([kk, tx, s, ok]) => kk.startsWith("m:") ? `<label><input type="checkbox" data-prep="${kk.slice(2)}" ${ok ? "checked" : ""}><span>${tx}</span></label>`
      : `<label><span style="width:22px;text-align:center">${ok ? '<b class="ok">✓</b>' : '<b class="warn">•</b>'}</span><span class="esp">${tx}<br><span class="xs mut">${esc(s)}</span></span>${kk === "mapa" && !ok ? `<button class="btn sm" data-ves="mapaoff">${t("Descarregar")}</button>` : kk === "meteo" && !ok ? `<button class="btn sm" data-ves="meteo">${t("Actualitzar")}</button>` : (kk === "fitxa" || kk === "guia") && !ok ? `<button class="btn sm" data-genera>${t("Generar")}</button>` : kk === "cob" && !ok ? `<button class="btn sm" data-ves="sos">${t("Calcular")}</button>` : ""}</label>`).join("")}</div></details>`;
}
// informe de la sortida: hora real de pas per cada punt (marques automàtiques o manuals) i ritme real del grup
function factorReal(A) {
  const mk = seguiment.marques(), st = seguiment.estadistiques(), fets = A.wpts.filter(w => mk[w.id] !== undefined);
  if (st && st.mov > 20) return st.mov / Math.max(1, A.marxa / A.factor);
  if (fets.length < 2) return null;
  const a = fets[0], b = fets[fets.length - 1], previst = b.t - a.dep, real = mk[b.id] - mk[a.id]; if (previst < 20) return null;
  return A.factor * real / previst; // les parades previstes es mantenen proporcionals
}
function acabada(A) {
  const mk = seguiment.marques(), fets = A.wpts.filter(w => mk[w.id] !== undefined), st = seguiment.estadistiques(), fr = factorReal(A);
  if (!fets.length && !st) return `<div class="alerta info">${svgI("info")}<span><b>${t("Ruta feta.")}</b><div>${t("Cap arribada marcada ni activitat gravada per comparar.")}</div></span></div>`;
  return `<div class="card"><h2>${t("Informe de la sortida")}</h2>${st ? `<div class="kpis k4" style="margin-bottom:10px"><div class="kpi"><b>${fmtKm(st.dist)}</b><span>${t("fets (previstos {0})", fmtKm(A.total))}</span></div><div class="kpi"><b>${fmtDur(st.temps)}</b><span>${t("temps total")}</span></div><div class="kpi"><b>${fmtDur(st.mov)}</b><span>${t("en moviment (MIDE {0})", fmtDur(A.marxa))}</span></div></div>` : ""}
    <table><tr><th>${t("Punt")}</th><th>${t("Previst")}</th><th>${t("Real")}</th><th>${t("Dif.")}</th></tr>${fets.map(w => { const d = mk[w.id] - w.t; return `<tr><td><b>${w.codi}</b> ${esc(w.nom)}</td><td>${fmtHora(w.t)}</td><td>${fmtHora(mk[w.id])}</td><td class="${d > 20 ? "bad" : d > 5 ? "warn" : "ok"}">${d > 0 ? "+" : ""}${fmtDur(d)}</td></tr>`; }).join("")}</table>
    ${fr ? `<p class="small" style="margin-top:8px">${t("Ritme real del grup ≈ ×{0} (el previst era ×{1}).", fmtNum(fr, 2), fmtNum(A.factor, 2))}</p>
      <div class="fila"><button class="btn sm" data-ritme="${fr.toFixed(2)}">${t("Aplicar-lo a aquesta ruta")}</button><button class="btn sm ghost" data-ritmedef="${fr.toFixed(2)}">${t("Fer-lo servir per defecte a les rutes noves")}</button></div>` : ""}</div>`;
}
function pintaPuntsAra(A) {
  const mk = seguiment.marques();
  C("araPuntsCos").innerHTML = A.wpts.map(w => { const r = mk[w.id]; return `<div class="wp"><div class="cap"><span class="codi ${codiCls(w)}">${w.codi}</span><span class="nom">${esc(w.nom)}</span>
    <span class="hores">${fmtHora(w.t)}${w.decisio ? `<br><span class="warn">${t("límit")} ${fmtHora(w.limit)}</span>` : ""}${r !== undefined ? `<br><b class="${r - w.t > 20 ? "bad" : r - w.t > 5 ? "warn" : "ok"}">${t("real")} ${fmtHora(r)}</b>` : ""}</span>
    <button class="btn sm ${r !== undefined ? "ghost" : ""}" data-hisom="${w.id}">${t(r !== undefined ? "Desfer" : "Hi som")}</button></div></div>`; }).join("");
}
function pintaRec() {
  const st = seguiment.estadistiques(), g = seguiment.gravant();
  C("araRec").innerHTML = `<h2>${svgI("rec", "width:16px;height:16px")}${t("Activitat")} ${g ? `<span class="chip bad">${t("gravant")}</span>` : ""}</h2>
    ${st ? `<div class="kpis k4"><div class="kpi"><b>${fmtKm(st.dist, 2)}</b><span>${t("distància")}</span></div><div class="kpi"><b>+${Math.round(st.up)} m</b><span>${t("pujada")}</span></div><div class="kpi"><b>${fmtDur(st.temps)}</b><span>${t("temps total")}</span></div><div class="kpi"><b>${fmtDur(st.mov)}</b><span>${t("en moviment")}</span></div></div>
      <div class="fila" style="margin-top:10px"><button class="btn sm" id="recGpx">${svgI("desc")}${t("Exportar GPX real")}</button><button class="btn sm ghost" id="recDel">${t("Esborrar")}</button></div>`
    : `<p class="small mut" style="margin:0">${t("Prem «Gravar» per desar el recorregut real (km, desnivell, temps en moviment i hora a cada punt) i comparar-lo amb el previst.")}</p>`}`;
  if (C("recGpx")) { C("recGpx").onclick = () => comparteixFitxer(nomArx(`${R.nom} - ${D + 1}.gpx`), seguiment.exportaGpx(R, D, an()), "application/gpx+xml"); C("recDel").onclick = () => { if (confirm(t("Esborrar l'activitat gravada?"))) seguiment.esborraRastre(); }; }
}

// ---------- GUIA (interpretació en ruta) ----------
const TEMES_UI = [["aprop", "A prop"], ["punts", "Per punts"], ["fils", "Fils conductors"], ["historia", "Història"], ["llegendes", "Llegendes"], ["arqueologia", "Arqueologia"], ["paleontologia", "Paleontologia"], ["geologia", "Geologia"], ["flora", "Flora"], ["fauna", "Fauna"], ["natura", "Natura i paisatge"], ["briefing", "Briefing"]];
function pintaGuia() {
  const el = C("guiaCos");
  if (!R || !an()) { el.innerHTML = `<div class="card buit">${svgI("guia")}<h1 class="titol">${t("Sense ruta")}</h1><p class="mut">${t("Importa un GPX: Fita hi afegeix història, llegendes, flora, fauna, arqueologia i paleontologia per explicar en ruta.")}</p></div>`; return; }
  const g = R.guia, A = an(), S = seguiment.calcula(A), f = R.fitxa || {};
  if (g && g.plus) { el.innerHTML = `<div class="card buit">${svgI("guia")}<h1 class="titol">${t("Guia d'interpretació")}</h1><p class="mut">${t("Aquesta ruta es va generar amb el pla Plus. Torna-la a generar per afegir-hi la història, la natura, els fils conductors i el briefing.")}</p><button class="btn ac" data-genera>${t("Generar")}</button></div>`; return; }
  let h = `<h1 class="titol">${t("Què explicarem")}</h1><div class="temes" id="guiaTemes">${TEMES_UI.map(([k, n]) => `<button data-tema="${k}" class="${k === temaGuia ? "on" : ""}">${t(n)}${g && g.temes[k] ? ` <span class="xs">${g.temes[k].length}</span>` : ""}</button>`).join("")}</div>`;
  const GI = g && g.ia && g.ia.lang === LANG ? g.ia : null, pIA = w => GI && GI.punts[w.codi];
  if (g) h += `<div class="card" style="border-left:5px solid var(--ac)"><details ${GI ? "" : "open"}><summary class="small" style="font-weight:700;color:var(--ac)">✨ ${GI ? t("Guia redactada amb una IA de xat el {0}", new Date(GI.ts).toLocaleDateString(LOCALE[LANG])) : t("Redactar la guia amb una IA de xat gratuïta")}</summary>
    <p class="small" style="margin:6px 0">${t("La IA rep tot el material que Fita ha trobat (Viquipèdia, Wikidata, mapa geològic, espècies observades, clima…) i el redacta com un guia intèrpret: un text per tema, un guió per a cada parada (què explicar, què assenyalar, què preguntar al grup) i els fils conductors. Queda desat per fer servir sense cobertura.")}</p>
    <button class="btn ac ple" id="gAuto">⚡ ${t("Fer-ho automàticament (IA gratuïta, sense clau)")}</button><div class="prog" style="margin-top:6px;display:none" id="gProgB"><b id="gProg"></b></div><p class="xs mut" id="gEstat" style="margin:4px 0 8px">${t("Tarda uns 3–4 minuts (el servei gratuït respon un cop cada 45 s). Envia les dades de la ruta i el material públic recollit a Pollinations.ai. Pots seguir fent servir l'app mentrestant.")}</p>
    <p class="small" style="margin:6px 0 4px"><b>${t("O bé amb el teu xat (ChatGPT, Claude, Gemini, Grok):")}</b></p>
    <div class="fila"><button class="btn sm" id="gCopia">1 · ${t("Copiar la petició")}</button>${[["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/new"], ["Gemini", "https://gemini.google.com/app"], ["Grok", "https://grok.com/"]].map(([n, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("")}</div>
    <label class="camp" style="margin-top:8px">2 · ${t("Enganxa aquí la resposta de la IA")}<textarea id="gResp" placeholder="{ … }"></textarea></label>
    <div class="fila"><button class="btn sm ac" id="gAplica">3 · ${t("Aplicar a la guia")}</button>${GI ? `<button class="btn sm ghost" id="gTreu">${t("Tornar als resums automàtics")}</button>` : ""}</div>
    ${GI && GI.avisos.length ? `<p class="xs warn" style="margin-top:6px">⚠ ${t("A comprovar")}: ${GI.avisos.map(esc).join(" · ")}</p>` : ""}<p class="xs mut" style="margin:6px 0 0">${t("Revisa sempre el text: la IA pot equivocar-se.")}</p></details></div>`;
  const guioIA = (w, x) => x ? `${x.titol ? `<p class="small"><b>${esc(x.titol)}</b></p>` : ""}<p class="small" style="line-height:1.55">${ia.md(x.explicar)}</p>${x.veure ? `<p class="small">👁 <b>${t("Què assenyalar")}:</b> ${esc(x.veure)}</p>` : ""}${x.curiositat ? `<p class="small">💡 ${esc(x.curiositat)}</p>` : ""}${x.pregunta ? `<p class="small"><b>${t("Pregunta per al grup")}:</b> ${esc(x.pregunta)}</p>` : ""}` : "";
  const item = x => `<div class="item">${x.foto ? `<img src="${esc(x.foto)}" alt="" loading="lazy">` : ""}<div class="esp"><b>${esc(x.titol)}</b>${x.d != null ? ` <span class="xs mut">· ${fmtKm(x.d, 1)}</span>` : ""}<div class="small">${esc(x.text || "")}</div><div class="font">${esc(x.font || "")}${x.url ? ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">${t("Més")} ↗</a>` : ""}</div></div></div>`;
  if (!g && !["punts", "briefing"].includes(temaGuia)) h += `<div class="card"><p class="small">${t("Encara no hi ha guia d'interpretació. Genera-la amb connexió i quedarà desada per consultar-la sense cobertura.")}</p><button class="btn ac" data-genera>${svgI("ia")}${t("Preparar la guia")}</button></div>`;
  else if (temaGuia === "aprop") {
    const p = S.gps ? {lat: S.gps.lat, lon: S.gps.lon} : S.next ? S.next.w : A.wpts[0];
    const tots = guia.TEMES.flatMap(k => g.temes[k].filter(x => x.lat != null).map(x => ({...x, tema: k, d: hav(p.lat, p.lon, x.lat, x.lon)}))).sort((a, b) => a.d - b.d).slice(0, 10);
    const w = S.next ? S.next.w : A.wpts[0];
    h += `<div class="card"><h2>${S.gps ? t("A prop de la teva posició") : t("A prop de {0}", w.codi + " " + w.nom)}</h2>${pIA(w) ? guioIA(w, pIA(w)) : ""}${!pIA(w) && (w.explicar || guia.perExplicar(g, w)) ? `<p class="small"><b>${w.codi}:</b> ${esc(w.explicar || guia.perExplicar(g, w))}</p>` : ""}${!pIA(w) && w.pregunta ? `<p class="small"><b>${t("Pregunta per al grup")}:</b> ${esc(w.pregunta)}</p>` : ""}${tots.map(x => item({...x, titol: t(x.tema).toUpperCase() + " · " + x.titol})).join("") || `<p class="small mut">${t("Res a menys d'uns quilòmetres.")}</p>`}</div>`;
    // flora i fauna de la zona sempre útils
    if (g.temes.fauna.length || g.temes.flora.length) h += `<div class="card"><h2>${t("Flora i fauna de la zona")}</h2>${[...g.temes.flora.slice(0, 3), ...g.temes.fauna.slice(0, 3)].map(item).join("")}</div>`;
  } else if (temaGuia === "punts") {
    h += A.wpts.map(w => `<div class="card"><h2><span class="codi ${codiCls(w)}">${w.codi}</span> ${esc(w.nom)} <span class="dreta xs mut">${fmtHora(w.t)}</span></h2>${pIA(w) ? guioIA(w, pIA(w)) : w.explicar ? `<p class="small">${esc(w.explicar)}</p>` : `<p class="small mut">${t("Sense guió per a aquest punt.")}</p>`}${!pIA(w) && w.pregunta ? `<p class="small"><b>${t("Pregunta per al grup")}:</b> ${esc(w.pregunta)}</p>` : ""}${w.seguretat ? `<p class="small warn">⚠ ${esc(w.seguretat)}</p>` : ""}${g && g.vistes && g.vistes[w.codi + "@" + D] ? `<p class="small">👁 <b>${t("Des d'aquí es veu")}:</b> ${esc(vistes.textPanorama(g.vistes[w.codi + "@" + D]))}</p>` : ""}
      ${g && g.perPunt[w.id] && g.perPunt[w.id].length ? `<p class="xs mut">${t("Relacionat")}: ${g.perPunt[w.id].map(x => esc(x.titol)).join(" · ")}</p>` : ""}<button class="btn sm ghost" data-llegeix="${w.id}">🔈 ${t("Llegir")}</button></div>`).join("");
  } else if (temaGuia === "fils") {
    const F = guia.fils(g, A);
    if (!F.length) h += `<div class="card"><p class="small mut">${t("No hi ha prou material situat a prop dels punts per fer un fil conductor. Prova de regenerar la guia amb connexió.")}</p></div>`;
    F.forEach((f, k) => { h += `<div class="card" style="border-left:5px solid ${f.col}"><h2>${k ? t("Fil secundari") : t("Fil principal")}: ${esc(f.q)} <span class="dreta"><button class="btn sm ghost" data-llegeixtext="fil${k}">🔈 ${t("Llegir")}</button></span></h2><p class="small">${esc(f.intro)}</p>
      ${f.parades.map(p => `<div class="item"><div class="esp"><b><span class="codi">${esc(p.codi)}</span> ${esc(p.nom)}</b> <span class="xs mut">· ${fmtHora(p.t)}${p.general ? " · " + t("peça general") : ""}</span><div class="small"><b>${esc(p.titol)}</b>: ${esc(p.text)}</div></div></div>`).join("")}
      <p class="small" style="margin-top:8px"><i>${esc(f.tancament)}</i></p></div>`; });
  } else if (temaGuia === "briefing") {
    if (g && (g.entorn || (R.osm && R.osm.protegits && R.osm.protegits.length))) { const te = vistes.textEntorn(g.entorn, (R.osm && R.osm.protegits || []).map(x => x.nom)); if (te) h += `<div class="card"><h2>${t("On som")}</h2><p class="small">${esc(te)}</p></div>`; }
    const pv = g && g.vistes ? Object.entries(g.vistes).filter(([k]) => +k.split("@")[1] === D) : []; if (pv.length) h += `<div class="card"><h2>${t("Què veiem")}</h2>${pv.map(([k, v]) => `<p class="small"><b>${esc(k.split("@")[0])}</b> · ${esc(vistes.textPanorama(v))}</p>`).join("")}<p class="xs mut">${t("Cims d'OpenStreetMap visibles segons el relleu (sense comptar arbres ni boira).")}</p></div>`;
    h += `<div class="card"><h2>${t("Briefing")} <span class="dreta"><button class="btn sm ghost" id="llegeixBrief">🔈 ${t("Llegir")}</button></span></h2><p class="small">${f.briefing ? ia.md(f.briefing) : t("Genera la fitxa per tenir el briefing.")}</p></div>`;
    if (GI && GI.zona || g && g.resums && g.resums.zona) h += `<div class="card"><h2>${t("La zona en poques paraules")}</h2><p class="small">${ia.md(GI && GI.zona || g.resums.zona)}</p></div>`;
    if (g && g.resums && (g.resums.senders || g.resums.clima || g.resums.practica)) h += `<div class="card"><h2>${t("Dades de la zona")}</h2>${["senders", "clima", "practica"].map(k => g.resums[k] ? `<p class="small">${ia.md(g.resums[k])}</p>` : "").join("")}</div>`;
    if (f.resum) h += `<div class="card"><h2>${t("La ruta")}</h2><p class="small">${esc(f.resum)}</p>${f.zona && f.zona.descripcio ? `<p class="small">${esc(f.zona.descripcio)}</p>` : ""}${f.zona && f.zona.normativa ? `<p class="small"><b>${t("Normativa")}:</b> ${esc(f.zona.normativa)}</p>` : ""}</div>`;
  } else {
    const L = g.temes[temaGuia] || [], p = S.gps ? {lat: S.gps.lat, lon: S.gps.lon} : null, rs = g.resums && g.resums[temaGuia], ti = GI && GI.temes[temaGuia];
    if (ti) h += `<div class="card"><h2>${t((TEMES_UI.find(x => x[0] === temaGuia) || [0, "Resum"])[1])} <span class="dreta"><button class="btn sm ghost" data-llegeixtext="${temaGuia}">🔈 ${t("Llegir")}</button></span></h2><p class="small" style="line-height:1.6">${ia.md(ti.text)}</p>${ti.claus.length ? `<p class="small"><b>${t("Claus per recordar")}:</b></p><ul class="small" style="margin:4px 0 0 18px;padding:0">${ti.claus.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}${ti.fonts.length ? `<p class="xs mut">${t("Fonts")}: ${ti.fonts.map(esc).join(", ")}</p>` : ""}</div>`;
    if (rs && ti) h += `<div class="card"><details><summary class="small" style="color:var(--blue);font-weight:700">${t("Resum automàtic de Fita")}</summary><p class="small" style="line-height:1.55">${ia.md(rs)}</p></details></div>`;
    else if (rs) h += `<div class="card"><h2>${t("Resum")} <span class="dreta"><button class="btn sm ghost" data-llegeixtext="${temaGuia}">🔈 ${t("Llegir")}</button></span></h2><p class="small" style="line-height:1.55">${ia.md(rs)}</p></div>`;
    h += L.length ? `<div class="card"><details ${rs || ti ? "" : "open"}><summary class="small" style="color:var(--blue);font-weight:700">${t("Detall i fonts ({0})", L.length)}</summary>${L.map(x => item({...x, d: p && x.lat != null ? hav(p.lat, p.lon, x.lat, x.lon) : null})).join("")}</details></div>` : `<div class="card"><p class="small mut">${t("No s'ha trobat informació fiable d'aquest tema a la zona.")}</p></div>`;
  }
  if (g) h += `<p class="xs mut">${t("Fonts")}: ${g.fonts.join(", ")} · ${new Date(g.ts).toLocaleDateString(LOCALE[LANG])}${g.lang !== LANG ? " · " + t("preparada en un altre idioma: torna a generar-la") : ""}</p>`;
  el.innerHTML = h;
  if (C("llegeixBrief")) C("llegeixBrief").onclick = () => parla(f.briefing || "");
  if (C("gCopia")) C("gCopia").onclick = () => { const pr = ia.promptGuia(R, ANS); (navigator.clipboard ? navigator.clipboard.writeText(pr) : Promise.reject()).then(() => avis(t("Petició copiada: enganxa-la al xat de la IA"))).catch(() => { C("gResp").value = pr; avis(t("Copia el text del quadre i enganxa'l al xat"), "warn"); }); };
  if (C("gAplica")) C("gAplica").onclick = async () => { try { const n = ia.aplicaGuia(R, ANS, C("gResp").value); await desa(); pintaGuia(); avis(t("Guia actualitzada: {0} temes, {1} punts i {2} fils conductors", n.temes, n.punts, n.fils)); } catch (e) { avis(e.message, "bad"); } };
  if (C("gAuto")) C("gAuto").onclick = () => iaAuto("g", n => t("Guia actualitzada: {0} temes, {1} punts i {2} fils conductors", n.temes, n.punts, n.fils), p => ia.guiaAuto(R, ANS, p), pintaGuia);
  if (C("gTreu")) C("gTreu").onclick = async () => { if (!confirm(t("Treure el text de la IA i tornar als resums automàtics?"))) return; delete R.guia.ia; await desa(); pintaGuia(); };
}

// ---------- FITXA ----------
const colP = p => { const a = Math.abs(p); return a < 8 ? "#2e9d57" : a < 15 ? "#c8b400" : a < 25 ? "#e67e22" : a < 35 ? "#d63a2a" : "#7a1d6e"; };
function pintaFitxa() {
  const el = C("fitxaCos");
  if (R && an() && !subs.te("fitxes")) return basica.pinta(el);
  if (!R || !an()) { el.innerHTML = `<div class="card buit">${svgI("fitxa")}<h1 class="titol">${t("Sense ruta")}</h1><p class="mut">${t("Importa un GPX a «Rutes».")}</p></div>`; return; }
  const A = an(), d = R.dies[D], f = R.fitxa || {}, s = R.resum || motor.resumRuta(R, ANS.filter(Boolean)), plans = (R.plansCalc || []).filter(p => p.dia === D), mide = f.mide || {}, vs = d.vessants || [];
  let h = `<h1 class="titol">${esc(R.nom)}</h1>
    <p class="small mut" style="margin-top:0">${R.dies.length > 1 ? t("{0} dies", R.dies.length) + " · " : ""}${dataLlarga(R.dies[0].data)} · ${R.grup && R.grup.persones ? t("{0} persones", R.grup.persones) + " · " : ""}${t("ritme")} ×${fmtNum(R.ritme.factor, 2)}</p>
    ${f.resum ? `<p>${esc(f.resum)}</p>` : ""}
    <div class="kpis k4" style="margin-bottom:12px">
      <div class="kpi"><b>${fmtKm(s.dist)}</b><span>${t("distància")}${s.circular ? " · " + t("circular") : ""}</span></div><div class="kpi"><b>+${Math.round(s.up)} m</b><span>${t("desnivell positiu")}</span></div>
      <div class="kpi"><b>−${Math.round(s.dn)} m</b><span>${t("desnivell negatiu")}</span></div><div class="kpi"><b>${fmtDur(s.marxa)}</b><span>${t("marxa MIDE (sense parades)")}</span></div>
      <div class="kpi"><b>${s.max > -1e8 ? Math.round(s.max) + " m" : "--"}</b><span>${t("cota màxima")}</span></div><div class="kpi"><b>${s.min < 1e8 ? Math.round(s.min) + " m" : "--"}</b><span>${t("cota mínima")}</span></div>
      <div class="kpi"><b>${Math.round(Math.abs(s.pendMax))} %</b><span>${t("pendent màxima")}</span></div><div class="kpi"><b>${mide.medi ? [mide.medi, mide.itinerari ?? "·", mide.desplacament, mide.esforc ?? s.esforc].join(" · ") : t("Esforç {0}/5", s.esforc)}</b><span>${t("MIDE: medi · itinerari · desplaçament · esforç")}${mide.estimat ? " (" + t("estimat") + ")" : ""}</span></div>
    </div>
    <button class="btn ac ple" data-genera style="margin-bottom:12px">${svgI("ia")}${f.generat ? t("Tornar a generar-ho tot") : t("Generar la fitxa")}</button>
    ${R.dies.length > 1 ? `<div class="seg">${R.dies.map((x, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">${t("Dia {0}", k + 1)}</button>`).join("")}</div>` : ""}
    <div class="card"><h2>${t("Dia {0} · horari", D + 1)}</h2>
      <div class="g2"><label class="camp">${t("Data")}<input type="date" data-dcamp="data" value="${d.data}"></label><label class="camp">${t("Sortida")}<input type="time" data-dcamp="sortida" value="${d.sortida}"></label></div>
      <div class="g2"><label class="camp">${t("Hora objectiu d'arribada (opcional)")}<input type="time" data-dcamp="objectiu" value="${d.objectiu || ""}"></label>
      <label class="camp">${t("Ritme del grup")}<select data-rcamp="factor">${motor.RITMES.map(r => `<option value="${r.f}" ${r.f === R.ritme.factor ? "selected" : ""}>×${fmtNum(r.f, 2)} · ${t(r.t)}</option>`).join("")}${motor.RITMES.some(r => r.f === R.ritme.factor) ? "" : `<option selected value="${R.ritme.factor}">×${fmtNum(R.ritme.factor, 2)}</option>`}</select></label></div>
      <label class="camp">${t("Parades: minuts per hora de marxa")}<input type="number" data-rcamp="paradaH" value="${R.ritme.paradaH ?? 10}" min="0" max="30"></label>
      <div class="kpis k4"><div class="kpi"><b>${fmtHora(A.sortida)} → ${fmtHora(A.arribada)}</b><span>${t("amb parades")}</span></div><div class="kpi"><b>${fmtHora(A.posta)}</b><span>${t("posta · surt {0}", fmtHora(A.surt))}</span></div>
        <div class="kpi"><b class="${A.marge < 0 ? "bad" : A.marge < 30 ? "warn" : "ok"}">${fmtDur(A.marge)}</b><span>${t("marge sobre {0}", fmtHora(A.objectiu))}</span></div><div class="kpi"><b>${R.cob && R.cob[D] ? R.cob[D].pct + " %" : "--"}</b><span>${t("cobertura mòbil estimada")}</span></div></div>
    </div>
    <div class="card"><h2>${t("Perfil")} <span class="dreta llegenda"><span><i class="pend" style="background:#2e9d57"></i>&lt;8%</span><span><i class="pend" style="background:#c8b400"></i>15</span><span><i class="pend" style="background:#e67e22"></i>25</span><span><i class="pend" style="background:#d63a2a"></i>35</span><span><i class="pend" style="background:#7a1d6e"></i>+</span></span></h2><canvas class="perfil" id="fitxaPerfil" style="height:190px"></canvas><p class="xs mut" style="margin:4px 0 0">${t("Llisca el dit pel perfil per veure-ho al mapa. Ombrejat: després de la posta.")}</p></div>
    <div class="card"><h2>${t("Roadbook")} · ${A.wpts.length} ${t("punts")} <span class="dreta"><button class="btn sm ghost" id="afegPunt">+ ${t("Punt")}</button></span></h2>`;
  A.wpts.forEach((w, i) => {
    const tr = A.trams[i], v = vs[i];
    h += `<div class="wp"><div class="cap"><span class="codi ${codiCls(w)}">${w.codi}</span><span class="nom">${esc(w.nom)}<br><span class="xs mut">${Math.round(w.ele ?? 0)} m · km ${fmtNum(w.m / 1000, 2)}${w.par ? ` · ${t("parada {0} min", w.par)}` : ""}${w.tipus === "auto" ? " · " + t("proposat") : w.tipus === "osm" ? " · OSM" : ""}</span></span>
      <span class="hores"><b>${fmtHora(w.t)}</b>${w.decisio ? `<br><span class="warn">${t("límit")} ${fmtHora(w.limit)}</span>${w.plaB ? ` → ${w.plaB}` : ""}` : ""}</span><button class="btn sm ghost" data-edita="${w.id}">${t("Editar")}</button></div>
      ${w.criteri ? `<p class="small" style="margin:6px 0 0 40px"><b class="warn">${t("Decisió")}:</b> ${esc(w.criteri)}</p>` : ""}${w.seguretat ? `<p class="small" style="margin:4px 0 0 40px">⚠ ${esc(w.seguretat)}</p>` : ""}
      ${tr ? `<div class="tram"><span>↓ ${fmtKm(tr.dist, 2)}</span><span>+${Math.round(tr.up)} / −${Math.round(tr.dn)} m</span><span><i class="pend" style="background:${colP(tr.pendMax)}"></i>${t("màx")} ${Math.round(Math.abs(tr.pendMax))} %</span><span>${fmtDur(tr.min)}</span>${d.sol && d.sol[i] ? `<span>${esc(solar.text(d.sol[i]))}</span>` : ""}${v ? `<span>${v.obaga >= 40 ? "❄ " + t("obaga") + " " + v.obaga + " %" : v.solell >= 40 ? "☀ " + t("solell") + " " + v.solell + " %" : ""}</span>` : ""}${tr.nit ? `<span class="nit">${t("poca llum")}</span>` : ""}</div>` : ""}</div>`;
  });
  h += `</div><div class="card"><h2>${t("Plans B i C · dia {0}", D + 1)} <span class="dreta"><label class="btn sm ghost"><input type="file" id="fPla" hidden>${t("Importar GPX")}</label></span></h2>`;
  h += plans.length ? plans.map(p => `<div class="wp"><div class="cap"><span class="codi dec">${p.codi}</span><span class="nom">${esc(p.nom)}<br><span class="xs mut">${p.desdeCodi ? t("des de {0}", p.desdeCodi) + " · " : ""}${fmtKm(p.dist || 0)}${p.up != null ? ` · +${Math.round(p.up)}/−${Math.round(p.dn || 0)} m` : ""} · ${fmtDur(p.min)}${p.guany ? " · " + t("estalvia {0}", fmtDur(p.guany)) : ""}${p.vies ? ` · ${t("sender")} ${p.vies.sender} % · ${t("pista")} ${p.vies.pista} %` : ""}${p.auto ? " · " + t("traçat per OSM, validar") : " · GPX"}</span></span>
      <button class="btn sm" data-seguir="${p.codi}">${t("Seguir")}</button><button class="btn sm ghost" data-treupla="${p.codi}">${t("Treure")}</button></div></div>`).join("")
    : `<p class="small mut">${t("Cap pla B per a aquest dia: o no n'hi ha cap que compleixi els criteris, o falta generar la fitxa amb connexió.")}</p>`;
  if (f.planC) h += `<div class="wp"><div class="cap"><span class="codi">C</span><span class="nom">${esc(f.planC.nom)}</span></div><p class="small" style="margin:6px 0 0 40px">${esc(f.planC.descripcio)}</p></div>`;
  h += `</div>`;
  if (Object.keys(seguiment.marques()).length || seguiment.estadistiques()) h += acabada(A);
  if (f.llindars) h += `<div class="card"><h2>${t("Llindars que activen B o C")}</h2><div class="scroll"><table><tr><th>${t("Factor")}</th><th>${t("Llindar")}</th><th>${t("Pla")}</th></tr>${f.llindars.map(l => `<tr><td>${esc(l.factor)}</td><td>${esc(l.llindar)}</td><td><b>${esc(l.pla)}</b></td></tr>`).join("")}</table></div></div>`;
  if (f.riscos) h += `<div class="card"><h2>${t("Matriu de riscos")}</h2>${f.riscos.map(r => `<div class="wp"><b>${esc(r.risc)}</b><div class="small"><b>${t("On")}:</b> ${esc(r.on)}</div><div class="small"><b>${t("Mesura")}:</b> ${esc(r.mesura)}</div><div class="small warn"><b>${t("Llindar")}:</b> ${esc(r.llindar)}</div></div>`).join("")}</div>`;
  if (f.material) { const ck = store.get("mat_" + R.id, {}); h += `<div class="card chk"><h2>${t("Material")}</h2><h3 style="margin-top:0">${t("Grup (guia)")}</h3>${f.material.grup.map((x, i) => `<label><input type="checkbox" data-mat="g${i}" ${ck["g" + i] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}<h3>${t("Cada persona")}</h3>${f.material.persona.map((x, i) => `<label><input type="checkbox" data-mat="p${i}" ${ck["p" + i] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}</div>`; }
  const gR = R.guia && R.guia.resums || {};
  if (gR.clima || gR.senders || gR.practica || f.enllacos) h += `<div class="card"><h2>${t("Dades de la zona")}</h2>${gR.senders ? `<p class="small">🥾 ${ia.md(gR.senders)}</p>` : ""}${gR.clima ? `<p class="small">🌡 ${ia.md(gR.clima)}</p>` : ""}${gR.practica ? `<p class="small">🚗 ${ia.md(gR.practica)}</p>` : ""}${f.enllacos ? `<h3>${t("Fonts oficials a consultar")}</h3><div class="enll">${f.enllacos.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join("")}</div>` : ""}</div>`;
  if (f.telefons) h += `<div class="card"><h2>${t("Telèfons")}</h2>${f.telefons.map(x => `<div class="fila nw" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="esp small"><b>${esc(x.nom)}</b><br><span class="xs mut">${esc(x.font || "")}</span></span><a class="btn sm" href="tel:${esc(String(x.tel).replace(/\s/g, ""))}">${esc(x.tel)}</a></div>`).join("")}</div>`;
  const fonts = [t("Track: GPX importat"), t("Temps: MIDE (FEDME) × ritme del grup"), t("Sol: càlcul astronòmic NOAA"), t("Relleu: Terrarium (Mapzen/AWS)")];
  if (R.osm) fonts.push("© OpenStreetMap contributors"); if (R.guia) fonts.push(...R.guia.fonts); if (R.cob) fonts.push("OpenCelliD (CC BY-SA)"); if (meteo.dades(R.id)) fonts.push("Open-Meteo");
  const cm = fitxes.comercial(R), ln = L => esc((L || []).join("\n"));
  h += `<div class="card"><h2>${t("Fitxes PDF")}</h2><div class="fila"><button class="btn ac" data-doc="client">${t("Fitxa client (PDF)")}</button><button class="btn ac" data-doc="guia">${t("Fitxa del guia (PDF)")}</button><button class="btn sm ghost" data-imp="client">🖨 ${t("Imprimir client")}</button><button class="btn sm ghost" data-imp="guia">🖨 ${t("Imprimir guia")}</button><button class="btn sm ghost" id="expClient">${t("Enviar la fitxa al client")}</button><button class="btn sm ghost" id="expWa">WhatsApp</button><button class="btn sm ghost" id="expImg">${t("Refer mapa i foto")}</button><label class="btn sm ghost">${t("Foto pròpia")}<input type="file" id="expFoto" accept="image/*" hidden></label></div>
    <p class="xs mut">${R.docs ? t("Mapa, perfil i foto preparats el {0}: les fitxes es poden fer sense cobertura.", new Date(R.docs.ts).toLocaleString(LOCALE[LANG])) : t("Genera la ruta amb connexió per tenir el mapa i la foto a les fitxes.")} ${t("El PDF es fa al mòbil i el pots enviar per WhatsApp o correu, o desar-lo. «Imprimir» obre el diàleg d'impressió del navegador.")}</p>
    <details><summary class="small" style="color:var(--blue);font-weight:700">${t("Dades comercials de la fitxa")}</summary>
      <div class="g3" style="margin-top:8px"><label class="camp">${t("Preu / persona (€)")}<input type="number" step="0.01" data-com="preu" value="${cm.preu || ""}"></label><label class="camp">IVA %<input type="number" data-com="iva" value="${cm.iva}"></label><label class="camp">${t("Grup màx.")}<input type="number" data-com="max" value="${cm.max}"></label></div>
      <div class="g2"><label class="camp">${t("Hora de trobada")}<input type="time" data-com="horaTrobada" value="${esc(cm.horaTrobada)}"></label><label class="camp">${t("Punt de trobada")}<input type="text" data-com="trobada" value="${esc(cm.trobada)}"></label></div>
      <button class="btn sm ghost" id="trobBusca">🅿 ${t("Buscar aparcaments a prop de l'inici")}</button>${cm.puntTrobada ? ` <a class="xs" href="https://www.google.com/maps/search/?api=1&query=${cm.puntTrobada.lat},${cm.puntTrobada.lon}" target="_blank" rel="noopener">${t("Veure el punt de trobada")} ↗</a>` : ""}<div id="trobLlista"></div>
      <div class="g3"><label class="camp">${t("Empresa")}<input type="text" data-com="empresa" value="${esc(cm.empresa)}"></label><label class="camp">${t("Guia")}<input type="text" data-com="guia" value="${esc(cm.guia)}"></label><label class="camp">${t("Telèfon del guia")}<input type="tel" data-com="tel" value="${esc(cm.tel)}"></label></div>
      <label class="camp">${t("Titulació")}<input type="text" data-com="titulacio" value="${esc(cm.titulacio)}"></label>
      <label class="camp">${t("Inclou (una línia per element)")}<textarea data-coml="inclou">${ln(cm.inclou)}</textarea></label>
      <label class="camp">${t("No inclou")}<textarea data-coml="noInclou">${ln(cm.noInclou)}</textarea></label>
      <label class="camp">${t("Condicions")}<textarea data-coml="condicions">${ln(cm.condicions)}</textarea></label>
      <label class="camp">${t("Puntualitat")}<textarea data-com="puntualitat">${esc(cm.puntualitat)}</textarea></label>
      <div class="fila"><button class="btn sm" id="comDesa">${t("Desar")}</button><button class="btn sm ghost" id="comDef">${t("Desar com a valors per defecte")}</button></div></details></div>
    <div class="card"><h2>${t("Ajuda d'una IA de xat gratuïta")}</h2><p class="small" style="margin-top:0">${t("Fes servir el ChatGPT, Claude, Gemini o Grok que ja tinguis (gratuït, sense clau): copia la petició, enganxa-la al xat i torna aquí la resposta. Fita la valida i omple la fitxa.")}</p>
      <button class="btn ac ple" id="fAuto">⚡ ${t("Fer-ho automàticament (IA gratuïta, sense clau)")}</button><div class="prog" style="margin-top:6px;display:none" id="fProgB"><b id="fProg"></b></div><p class="xs mut" id="fEstat" style="margin:4px 0 8px">${t("Tarda uns 3–4 minuts (el servei gratuït respon un cop cada 45 s). Envia les dades de la ruta i el material públic recollit a Pollinations.ai. Pots seguir fent servir l'app mentrestant.")}</p>
      <p class="small" style="margin:6px 0 4px"><b>${t("O bé amb el teu xat (ChatGPT, Claude, Gemini, Grok):")}</b></p>
      <div class="fila"><button class="btn sm" id="extCopia">1 · ${t("Copiar la petició")}</button>${[["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/new"], ["Gemini", "https://gemini.google.com/app"], ["Grok", "https://grok.com/"]].map(([n, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("")}</div>
      <label class="camp" style="margin-top:8px">2 · ${t("Enganxa aquí la resposta de la IA")}<textarea id="extResp" placeholder="{ … }"></textarea></label><button class="btn sm ac" id="extAplica">3 · ${t("Aplicar a la fitxa")}</button></div>`;
  h += `<div class="card"><h2>${t("Exportar")}</h2><div class="fila"><button class="btn sm" id="expGpx">${t("GPX (A + plans)")}</button><button class="btn sm" id="expJson">${t("Còpia de seguretat")}</button><button class="btn sm" data-envia="${R.id}">📤 ${t("Enviar a un altre guia")}</button></div>
    <p class="xs mut" style="margin:10px 0 0">${t("Fonts")}: ${fonts.join(" · ")}. ${t("Els temps i els traçats proposats són estimacions: el guia els valida al terreny.")}</p></div>`;
  el.innerHTML = h;
  if (!perfilFitxa || perfilFitxa.cv !== C("fitxaPerfil")) { perfilFitxa = Perfil(C("fitxaPerfil"), m => mapa.marca(m)); perfilFitxa.cv = C("fitxaPerfil"); }
  perfilFitxa.posa(A);
  C("expGpx").onclick = exportaGpx;
  C("trobBusca").onclick = () => trobada.mostra(C("trobLlista"), R, A, async x => { R.com = {...(R.com || {}), ...x}; const inp = document.querySelector('[data-com="trobada"]'); if (inp) inp.value = x.trobada; await desa(); avis(t("Punt de trobada desat")); });
  const llegeixCom = () => { const c = {...(R.com || {})}; $$("[data-com]", el).forEach(i => { c[i.dataset.com] = i.type === "number" ? +i.value || 0 : i.value.trim(); }); $$("[data-coml]", el).forEach(i => { c[i.dataset.coml] = i.value.split("\n").map(x => x.trim()).filter(Boolean); }); return c; };
  C("comDesa").onclick = async () => { R.com = llegeixCom(); await desa(); avis(t("Desat")); };
  C("comDef").onclick = async () => { const c = llegeixCom(); R.com = c; const {preu, iva, max, empresa, guia, tel, titulacio, inclou, noInclou, condicions, puntualitat} = c; store.set("comercial", {preu, iva, max, empresa, guia, tel, titulacio, inclou, noInclou, condicions, puntualitat}); await desa(); avis(t("Desat per a les rutes noves")); };
  C("expClient").onclick = () => comparteixFitxer(nomArx(R.nom) + " - " + t("fitxa client") + ".html", fitxes.document(R.nom, fitxes.client(R, ANS, {gpx: textGpx(), nomGpx: nomArx(R.nom) + ".gpx"})), "text/html");
  C("expWa").onclick = () => window.open("https://wa.me/?text=" + encodeURIComponent(fitxes.missatge(R, ANS)), "_blank", "noopener");
  C("expFoto").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { R.docs = {...(R.docs || {ts: Date.now(), mapes: [], perfils: []}), foto: await fitxes.fotoPropia(f, fitxes.comercial(R).empresa)}; await desa(); avis(t("Foto desada a les fitxes")); } catch (x) { avis(x.message, "bad"); } };
  C("expImg").onclick = async () => { C("expImg").disabled = true; avis(t("Preparant mapa, perfil i foto…")); try { R.docs = await fitxes.prepara(R, ANS); await desa(); avis(t("Fet")); } catch (e) { avis(e.message, "bad"); } pintaFitxa(); };
  C("extCopia").onclick = () => { const p = ia.promptExtern(R, ANS); (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject()).then(() => avis(t("Petició copiada: enganxa-la al xat de la IA"))).catch(() => { C("extResp").value = p; avis(t("Copia el text del quadre i enganxa'l al xat"), "warn"); }); };
  C("fAuto").onclick = () => iaAuto("f", n => t("Fitxa actualitzada amb la IA externa ({0} punts)", n.punts), async p => { const n = await ia.fitxaAuto(R, ANS, p); await recalcula(false); return n; }, pintaFitxa);
  C("extAplica").onclick = async () => { try { const n = ia.aplicaExtern(R, ANS, C("extResp").value); await recalcula(); avis(t("Fitxa actualitzada amb la IA externa ({0} punts)", n)); } catch (e) { avis(e.message, "bad"); } }; C("expJson").onclick = () => descarrega(nomArx(R.nom) + ".fita.json", JSON.stringify(R), "application/json");
  C("afegPunt").onclick = afegeixPunt; C("fPla").onchange = importaPla;
}
function editaPunt(id) {
  const w = R.dies[D].wpts.find(x => x.id === id), wa = an().wpts.find(x => x.id === id);
  if (!w) { avis(t("Aquest punt és automàtic: genera la fitxa per editar-lo."), "warn"); return; }
  C("editCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fEdit">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${wa ? wa.codi : ""} · ${esc(w.nom)}</h1>
    <label class="camp">${t("Nom")}<input type="text" data-w="nom" value="${esc(w.nom)}"></label>
    <div class="g2"><label class="camp">${t("Tipus")}<select data-w="cat">${Object.entries(motor.CAT).map(([k, v]) => `<option value="${k}" ${w.cat === k ? "selected" : ""}>${v[0]} ${t(v[1])}</option>`).join("")}</select></label>
    <label class="camp">${t("Parada (min)")}<input type="number" data-w="parada" value="${w.parada || 0}" min="0" max="240"></label></div>
    <label class="fila small" style="margin:0 0 10px"><input type="checkbox" data-w="decisio" ${w.decisio ? "checked" : ""} style="width:22px;height:22px"> ${t("Punt de decisió (hora límit)")}</label>
    <label class="camp">${t("Hora límit manual (buit = calculada: {0})", wa ? fmtHora(wa.limitAuto) : "--")}<input type="time" data-w="limitMan" value="${w.limitMan || ""}"></label>
    <label class="camp">${t("Criteri de decisió")}<textarea data-w="criteri">${esc(w.criteri || "")}</textarea></label>
    <label class="camp">${t("Notes per al guia")}<textarea data-w="notes">${esc(w.notes || "")}</textarea></label>
    <label class="camp">${t("Seguretat")}<textarea data-w="seguretat">${esc(w.seguretat || "")}</textarea></label>
    <label class="camp">${t("Què explicar")}<textarea data-w="explicar">${esc(w.explicar || "")}</textarea></label>
    <label class="camp">${t("Pregunta per al grup")}<input type="text" data-w="pregunta" value="${esc(w.pregunta || "")}"></label>
    <div class="fila"><button class="btn ac" id="edDesa">${t("Desar")}</button><button class="btn ghost" id="edMapa">${t("Veure al mapa")}</button><button class="btn ghost" id="edTreu" style="color:var(--bad)">${t("Treure el punt")}</button></div>`;
  C("fEdit").classList.add("on");
  C("edDesa").onclick = async () => { $$("[data-w]", C("editCos")).forEach(i => { const k = i.dataset.w; w[k] = i.type === "checkbox" ? i.checked : i.type === "number" ? +i.value : i.value.trim(); }); if (!w.limitMan) w.limitMan = null; C("fEdit").classList.remove("on"); await recalcula(); };
  C("edTreu").onclick = async () => { if (!confirm(t("Treure aquest punt?"))) return; R.dies[D].wpts = R.dies[D].wpts.filter(x => x.id !== id); C("fEdit").classList.remove("on"); await recalcula(); };
  C("edMapa").onclick = () => { C("fEdit").classList.remove("on"); vesA("mapa"); mapa.centra(w.lat, w.lon, 16); };
}
async function afegeixPunt() {
  const v = prompt(t("Quilòmetre del nou punt (0 a {0}):", fmtNum(an().total / 1000, 2))); if (v == null) return;
  const m = parseFloat(String(v).replace(",", ".")) * 1000; if (!isFinite(m) || m < 0 || m > an().total) { avis(t("Quilòmetre fora de la ruta"), "bad"); return; }
  const p = motor.puntA(an().pts, m), w = {id: uid(), nom: t("Punt nou"), cat: "punt", lat: p[0], lon: p[1], ele: p[2], tipus: "user", parada: 0, decisio: false};
  R.dies[D].wpts.push(w); await recalcula(); editaPunt(w.id);
}
async function importaPla(e) {
  const f = e.target.files[0]; if (!f) return;
  try { const g = gpx.llegeix(await f.text(), f.name), x = g.tracks[0], esC = /\b(pla|plan)\s*c\b/i.test(x.nom + f.name) || confirm(t("És un pla C (alternativa de mal temps)? Cancel·la si és un pla B."));
    const nb = (R.plans || []).filter(p => /^B/.test(p.codi)).length; R.plans = R.plans || [];
    R.plans.push({id: uid(), codi: esC ? "C" : "B" + (nb + 1), tipus: esC ? "C" : "B", nom: x.nom || f.name, dia: D, quan: "", pts: x.pts.map(q => [q[0], q[1], q[2]])}); await recalcula(); avis(t("Pla afegit")); }
  catch (er) { avis(er.message, "bad"); }
}
// IA gratuïta automàtica (guia o fitxa): botó, barra de progrés i missatge final
async function iaAuto(pf, msg, fes, repinta) {
  const bt = C(pf + "Auto"), pb = C(pf + "ProgB"), pr = C(pf + "Prog"), es = C(pf + "Estat"); bt.disabled = true; pb.style.display = "";
  try {
    const n = await fes((fets, total, s) => { pr.style.width = Math.round(fets * 100 / Math.max(1, total)) + "%"; es.textContent = t("Redactant… {0} de {1} parts", fets, total) + (s ? " · " + t("torn del servei gratuït d'aquí a {0} s", s) : ""); });
    await desa(); repinta(); avis(msg(n) + (n.saltats ? " · " + t("{0} parts no han sortit: torna-ho a provar per completar-les", n.saltats) : ""));
  } catch (e) { bt.disabled = false; pb.style.display = "none"; es.textContent = e.message; avis(e.message, "bad"); }
}
// ---------- Enviar una ruta completa a un altre guia (fitxer .fita.json) i rebre-la ----------
async function enviaRuta(id, ambComercial) {
  const r = JSON.parse(JSON.stringify(await db.una(id))); if (!r) return;
  if (!ambComercial) delete r.com; // preus, empresa i telèfon són teus: per defecte no s'envien
  const fitxer = {fita: 1, enviat: new Date().toISOString(), ruta: r};
  const ok = await comparteixFitxer(nomArx(r.nom) + ".fita.json", JSON.stringify(fitxer), "application/json");
  avis(ok ? t("Ruta enviada") : t("Ruta desada com a fitxer: envia'l per WhatsApp o correu"));
}
// pantalla «Enviar la ruta»: enllaç amb tota la ruta, QR (només el traçat) o fitxer
async function obreEnviar(id) {
  const r = await db.una(id); if (!r) return;
  const el = C("enviaCos"), pot = enllac.pot();
  el.innerHTML = `<button class="btn sm ghost tanca" data-tanca="fEnvia">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${t("Enviar la ruta")}</h1>
    <p class="small mut" style="margin-top:0">${esc(r.nom)}</p>
    <div class="card"><h2>🔗 ${t("Enllaç curt (WhatsApp)")}</h2><p class="small mut">${t("Porta el traçat, els punts, els plans importats, la data i el ritme. La Fita de qui l'obre torna a generar la resta (horaris, plans B, guia i fitxes) en un minut.")}</p>
      <div class="fila"><button class="btn ac" id="envLink" ${pot ? "" : "disabled"}>${t("Compartir l'enllaç")}</button><button class="btn" id="envCopia" ${pot ? "" : "disabled"}>${t("Copiar")}</button></div><p class="xs mut" id="envLinkTxt" style="margin:6px 0 0"></p></div>
    <div class="card"><h2>🔗 ${t("Enllaç complet")}</h2><p class="small mut">${t("Tot tal com ho tens (plans retocats, guia i fitxes), sense imatges.")}</p>
      <div class="fila"><button class="btn" id="envCopiaC" ${pot ? "" : "disabled"}>📋 ${t("Copiar l'enllaç")}</button></div><p class="xs mut" style="margin:6px 0 0">${t("Després obre el xat de WhatsApp, mantén premut i «Enganxa». (El botó de compartir del mòbil no admet un text tan llarg.)")}</p><p class="xs mut" id="envLinkCTxt" style="margin:6px 0 0"></p></div>
    <div class="card"><h2>📄 ${t("Còpia completa (fitxer)")}</h2><p class="small mut">${t("Tot tal com ho tens: plans retocats, guia, fitxes i imatges. Envia el fitxer per WhatsApp o correu; qui el rep el desa i l'obre a Fita amb «Importar GPX».")}</p>
      ${r.com ? `<label class="fila nw small" style="margin-bottom:8px"><input type="checkbox" id="envCom"> ${t("Incloure també els teus preus, empresa i telèfon")}</label>` : ""}
      <button class="btn" id="envFitxer">${t("Enviar el fitxer")}</button></div>
    <div class="card"><h2>▦ ${t("Codi QR")}</h2><p class="small mut">${t("Perquè un altre guia l'escanegi amb la càmera, al costat teu. Només hi caben rutes d'un dia.")}</p>
      <button class="btn" id="envQr" ${pot ? "" : "disabled"}>${t("Fer el QR")}</button><div id="envQrCos" style="margin-top:8px"></div></div>
    ${pot ? "" : `<p class="small warn">${t("Aquest navegador no pot fer enllaços comprimits: actualitza'l o envia el fitxer.")}</p>`}`;
  C("fEnvia").classList.add("on");
  const amb = () => !!(C("envCom") && C("envCom").checked);
  // l'enllaç es prepara abans de tocar el botó: el mòbil només deixa obrir el menú de compartir just després del toc
  let link = null;
  if (pot) { C("envLink").disabled = C("envCopia").disabled = true; C("envLinkTxt").textContent = t("Preparant l'enllaç…");
    enllac.lleuger(r, enllac.MAX_CURT).then(q => { link = q; C("envLink").disabled = C("envCopia").disabled = !q.cap;
      C("envLinkTxt").textContent = q.cap ? t("{0} caràcters", fmtNum(q.url.length, 0)) + (q.senseP ? " · " + t("sense els plans importats (no hi caben)") : "") : t("Ruta massa gran per a un enllaç: envia el fitxer."); }); }
  const copia = u => { try { const ta = document.createElement("textarea"); ta.value = u; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } };
  const txt = () => t("Et passo la ruta «{0}» per obrir-la a Fita:", r.nom) + "\n" + link.url;
  C("envLink").onclick = () => { if (!link || !link.cap) return;
    if (navigator.share) navigator.share({title: r.nom, text: txt()}).catch(e => { if (e && e.name !== "AbortError") C("envCopia").click(); });
    else C("envCopia").click(); };
  C("envCopia").onclick = () => { if (!link || !link.cap) return; const u = txt(), ok = () => avis(t("Enllaç copiat: enganxa'l al WhatsApp o al correu"));
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok).catch(() => copia(u) ? ok() : avis(t("No s'ha pogut copiar"), "bad")); else copia(u) ? ok() : avis(t("No s'ha pogut copiar"), "bad"); };
  // enllaç complet (preparat també abans de tocar)
  let linkC = null;
  const fesC = () => { if (!pot) return; linkC = null; C("envCopiaC").disabled = true; C("envLinkCTxt").textContent = t("Preparant l'enllaç…");
    enllac.complet(r, amb()).then(u => { linkC = u; const ok = u.length <= enllac.MAX_ENLLAC; C("envCopiaC").disabled = !ok;
      C("envLinkCTxt").textContent = t("{0} caràcters", fmtNum(u.length, 0)) + (ok ? "" : " · " + t("massa llarg: millor envia el fitxer")); }); };
  fesC(); if (C("envCom")) C("envCom").onchange = fesC;
  const txtC = () => t("Et passo la ruta «{0}» per obrir-la a Fita:", r.nom) + "\n" + linkC;
  C("envCopiaC").onclick = () => { if (!linkC) return; const u = txtC(), ok = () => avis(t("Enllaç copiat: enganxa'l al WhatsApp o al correu"));
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok).catch(() => copia(u) ? ok() : avis(t("No s'ha pogut copiar"), "bad")); else copia(u) ? ok() : avis(t("No s'ha pogut copiar"), "bad"); };
  C("envQr").onclick = async () => {
    const q = await enllac.lleuger(r), cos = C("envQrCos");
    if (!q.cap) { cos.innerHTML = `<p class="small warn">${t("Aquesta ruta és massa gran per a un QR (té molts dies o plans). Envia l'enllaç o el fitxer.")}</p>`; return; }
    cos.innerHTML = `<div style="background:#fff;padding:6px;border-radius:12px;max-width:380px;margin:auto">${enllac.qrSvg(q.url)}</div>
      <p class="xs mut" style="text-align:center;margin:6px 0 0">${t("Traçat simplificat a {0} m", q.tol)} · ${t("{0} caràcters", fmtNum(q.url.length, 0))}</p>${q.senseP ? `<p class="small warn">${t("Els plans importats no hi caben: la seva Fita en calcularà de nous. Per passar-los tal qual, envia l'enllaç.")}</p>` : ""}`;
  };
  C("envFitxer").onclick = () => enviaRuta(id, amb());
}
// en obrir l'app amb un enllaç de Fita (#r=… ruta completa, #q=… traçat del QR)
async function obreEnllac() {
  const h = location.hash; if (!/^#[rq]=/.test(h)) return false;
  history.replaceState(null, "", location.pathname + location.search);
  try {
    const x = await enllac.llegeix(h); if (!x) throw new Error(t("Enllaç no vàlid"));
    if (x.tipus === "ruta") await rebRuta(x.text);
    else { vesA("rutes"); await llegeixFitxers([new File([x.text], (x.nom || "ruta") + ".gpx", {type: "application/gpx+xml"})]);
      const o = x.dades, d0 = o.d && o.d[0];
      if (C("imNom")) C("imNom").value = o.n || C("imNom").value;
      if (d0 && d0.f && C("imData") && d0.f >= new Date().toISOString().slice(0, 10)) C("imData").value = d0.f;
      if (d0 && d0.s && C("imHora")) C("imHora").value = d0.s;
      if (o.r && C("imRitme")) { const sel = C("imRitme"); if (![...sel.options].some(op => +op.value === +o.r)) sel.add(new Option("×" + fmtNum(o.r, 2) + " · " + t("El teu grup"), o.r)); sel.value = [...sel.options].find(op => +op.value === +o.r).value; }
      if (o.g && C("imN")) C("imN").value = o.g;
      avis(t("Ruta rebuda: revisa-la i prem «Crear la ruta» perquè Fita la generi")); }
    return true;
  } catch (e) { avis(t("No s'ha pogut obrir l'enllaç de la ruta ({0})", e.message), "bad"); return false; }
}
async function rebRuta(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error(t("No és una còpia de Fita")); }
  const r = o && o.ruta ? o.ruta : o; if (!r || !Array.isArray(r.dies) || !r.dies.length) throw new Error(t("No és una còpia de Fita"));
  const ja = r.id && await db.una(r.id);
  if (!ja && !subs.potCrear(LLISTA.length)) return subs.bloqueja("rutesIlimitades");
  if (ja && !confirm(t("Ja tens aquesta ruta («{0}»). La vols substituir? (Cancel·la per afegir-la com a còpia)", ja.nom))) { r.id = uid(); r.nom += " (" + t("rebuda") + ")"; }
  r.id = r.id || uid(); r.creat = r.creat || Date.now();
  await db.desa(r); await carregaLlista(); await obre(r.id, "fitxa"); avis(t("Ruta «{0}» afegida amb els plans, la guia i les fitxes", r.nom));
}
// fitxa del client o del guia en PDF: el fitxer es fa dins de l'app i es comparteix (WhatsApp, correu, Fitxers…) o es descarrega
async function fitxaPdf(qui, bt) {
  const txt = bt.innerHTML; bt.disabled = true; bt.textContent = t("Fent el PDF…");
  try {
    // client: PDF d'una pàgina amb text real; guia: document complet de diverses pàgines
    let blob; if (qui === "client") { try { blob = await pdfClient.fes(R, ANS); } catch (e) { console.warn(e); } }
    if (!blob) blob = await fitxes.pdf(qui === "client" ? fitxes.client(R, ANS) : fitxes.guia(R, ANS));
    await comparteixFitxer(`${nomArx(R.nom)} - ${qui === "client" ? t("fitxa client") : t("fitxa guia")}.pdf`, blob, "application/pdf");
  } catch (e) { avis(t("No s'ha pogut fer el PDF ({0}). Prova «Imprimir».", e.message), "bad"); }
  bt.disabled = false; bt.innerHTML = txt;
}
function exportaGpx() { comparteixFitxer(nomArx(R.nom) + ".gpx", textGpx(), "application/gpx+xml"); }
function textGpx() {
  const tracks = R.dies.map((d, k) => ({nom: `${R.nom} · ${t("Dia {0}", k + 1)}`, pts: d.pts})).concat((R.plansCalc || []).filter(p => p.pts).map(p => ({nom: `${p.codi} · ${p.nom}`, pts: p.pts})));
  const wps = ANS.flatMap((a, k) => a ? a.wpts.map(w => ({nom: `${R.dies.length > 1 ? "D" + (k + 1) + " " : ""}${w.codi} ${w.nom}`, lat: w.lat, lon: w.lon, ele: w.ele, desc: `${fmtHora(w.t)}${w.decisio ? " · " + t("límit") + " " + fmtHora(w.limit) : ""}${w.notes ? " · " + w.notes : ""}`})) : []);
  return gpx.escriu(R.nom, tracks, wps);
}

// ---------- METEO ----------
function pintaMeteo() {
  pintaTempsUI();
  const el = C("meteoCos");
  if (!R || !an()) { el.innerHTML = ""; return; }
  const A = an(), M = meteo.dades(R.id), pp = meteo.perPunts(R, A, D), fb = meteo.fiabilitat(R, A), ref = A.pts[A.iMax || 0];
  el.innerHTML = `<h1 class="titol" style="margin-top:14px">${t("Meteo de la ruta")}</h1>
    <div class="fila" style="margin-bottom:12px"><button class="btn ac" id="metAct">${t("Actualitzar")}</button><span class="small mut">${M ? t("Baixada {0}", meteo.edatTxt(M)) : t("Sense previsió desada")}${fb ? ` · <span class="chip ${fb.nivell === "alta" ? "ok" : fb.nivell === "mitjana" ? "warn" : "bad"}">${t("fiabilitat {0}", t(fb.nivell))}</span>` : ""}</span></div>
    ${R.dies.length > 1 ? `<div class="seg">${R.dies.map((x, k) => `<button data-dia="${k}" class="${k === D ? "on" : ""}">${t("Dia {0}", k + 1)}</button>`).join("")}</div>` : ""}
    <div class="card"><h2>${t("Meteograma al punt més alt")} · ${dataLlarga(R.dies[D].data)}</h2><canvas id="metCv" style="width:100%;height:200px;display:block"></canvas>
      <div class="llegenda" style="margin-top:6px"><span style="color:#dc2626">━ ${t("temperatura")}</span><span style="color:#8b5cf6">┅ ${t("ratxes")}</span><span style="color:#2563eb">▮ ${t("pluja")}</span><span>▬ ${t("núvols")}</span><span style="color:var(--ok)">▒ ${t("horari de la ruta")}</span></div></div>
    <div class="card"><h2>${t("A l'hora de pas per cada punt")}</h2>${pp ? `<div class="scroll"><table class="met"><tr><th>${t("Punt")}</th><th>${t("Hora")}</th><th>m</th><th>T</th><th>${t("Vent")}</th><th>${t("Pluja")}</th><th>0 °C</th></tr>${pp.map(x => {
      const v = x.v; if (!v) return `<tr><td><b>${x.w.codi}</b></td><td>${fmtHora(x.w.t)}</td><td colspan="5" class="mut">${t("fora de la previsió")}</td></tr>`;
      const cc = k2 => x.av.some(a => a[0] === "bad" && a[2] === k2) ? "bad" : x.av.some(a => a[2] === k2) ? "warn" : "";
      return `<tr><td><b>${x.w.codi}</b></td><td>${fmtHora(x.w.t)}</td><td>${Math.round(x.w.ele ?? 0)}</td><td>${Math.round(v.t)}° (${Math.round(v.at)}°)</td><td class="${cc("vent")}">${Math.round(v.ws)}/${Math.round(v.wg)} ${cardinal(v.wd)}</td><td class="${cc("pluja")}">${Math.round(v.pp ?? 0)}% ${fmtNum(v.pr, 1)}</td><td class="${cc("glac")}">${v.fz != null ? Math.round(v.fz) : "--"}</td></tr>`; }).join("")}</table></div>`
      : `<p class="small mut">${t("Prem «Actualitzar» amb cobertura. La previsió arriba fins a 16 dies vista i queda desada.")}</p>`}</div>
    ${fb ? `<div class="card"><h2>${t("Comparació de models")}</h2><p class="small">${fb.models.join(" · ")}: ${t("dispersió de {0} °C, {1} km/h de ratxa i {2} mm de pluja.", fmtNum(fb.dt, 1), Math.round(fb.dw), fmtNum(fb.dp, 1))} ${t(fb.nivell === "alta" ? "Els models coincideixen: previsió fiable." : fb.nivell === "mitjana" ? "Hi ha diferències: deixa més marge." : "Els models no coincideixen: prepara el pla C.")}</p></div>` : ""}
    <div class="card"><h2>${t("Fonts oficials")}</h2><div class="enll">${meteo.enllacos(ref[0], ref[1]).map(([nn, u]) => `<a href="${u}" target="_blank" rel="noopener">${nn} ↗</a>`).join("")}</div></div>`;
  meteo.meteograma(C("metCv"), R, A, D);
  C("metAct").onclick = async () => { C("metAct").disabled = true; try { await meteo.carrega(R, ANS.filter(Boolean)); await solar.calculaRuta(R, ANS); await desa(); avis(t("Meteo actualitzada")); } catch (e) { avis(t("No s'ha pogut actualitzar"), "bad"); } pintaMeteo(); };
}
function pintaTempsUI() {
  $$("#tmVista button").forEach(b => b.classList.toggle("on", b.dataset.v === temps.vista()));
  $$("#tmCapa button").forEach(b => b.classList.toggle("on", b.dataset.v === temps.capa()));
  const o = temps.ops(); C("tmOps").innerHTML = [["iso", "Isòbares"], ["ad", "Anticiclons i depressions"], ...(temps.font() === "MET Norway" ? [] : [["fro", "Fronts"]]), ["part", "Partícules de vent"]].map(([k, n]) => `<label class="fila small" style="gap:6px"><input type="checkbox" data-tmop="${k}" ${o[k] ? "checked" : ""} style="width:18px;height:18px">${t(n)}</label>`).join("");
  const esc2 = temps.escala(), u = {vent: "km/h", ratxes: "km/h", temp: "°C", pluja: "mm/3h", nuvols: "%", pressio: "hPa"}[temps.capa()];
  C("tmEsc").innerHTML = `<div class="esc" style="background:linear-gradient(90deg,${esc2.map(e => `rgba(${e[1][0]},${e[1][1]},${e[1][2]},${e[1][3] ?? 1})`).join(",")})"></div><div class="fila xs mut" style="justify-content:space-between"><span>${esc2[0][0]}</span><span>${u}</span><span>${esc2[esc2.length - 1][0]}</span></div>`;
  const dd = temps.dades(); C("tmSl").max = Math.max(0, temps.passos() - 1); C("tmSl").value = temps.pas(); C("tmHora").textContent = dd ? new Date(temps.hora()).toLocaleString(LOCALE[LANG], {weekday: "short", hour: "2-digit", minute: "2-digit"}) : "";
  const ed = temps.edat(); C("tmEstat").textContent = (ed != null ? t("Dades de {0} baixades fa {1}.", temps.font(), fmtDur(ed)) + " " : t("Sense dades desades.") + " ") + (temps.font() === "MET Norway" ? t("Els fronts oficials són a la targeta de sota.") : t("Els fronts són estimats (gradient de temperatura a 850 hPa i vent), no l'anàlisi oficial."));
}
async function mostraTemps() { await temps.mostra(); pintaTempsUI(); if (!temps.dades() && navigator.onLine) actualitzaTemps(); }
async function actualitzaTemps() { C("tmAct").disabled = true; C("tmEstat").textContent = t("Baixant el mapa del temps…"); try { await temps.actualitza((a, b) => { C("tmEstat").textContent = t("Baixant el mapa del temps… {0}/{1} punts", a, b); }); } catch (e) { avis(t("No s'ha pogut actualitzar"), "bad"); } C("tmAct").disabled = false; pintaTempsUI(); }

// ---------- 112 ----------
const PROTO = () => `<h2>${t("Protocol PAS")}</h2><ol style="padding-left:20px;margin:4px 0"><li><b>${t("Protegir")}</b> ${t("el grup i la víctima: fora de perill, no fer més víctimes.")}</li><li><b>${t("Avisar")}</b> ${t("al 112: on (codi del punt i coordenades), què ha passat, quantes persones, estat i accés.")}</li><li><b>${t("Socórrer")}</b>: ${t("víctima calenta i aïllada de terra, telèfon lliure i amb bateria.")}</li></ol>
  <p class="small"><b>${t("Ferit que no camina o hipotèrmia amb confusió:")}</b> ${t("no baixar-lo a peu. Abrigar i esperar el rescat. Senyal per a l'helicòpter: braços en Y = necessitem ajuda.")}</p>`;
function pintaSos() {
  const g = seguiment.gps() || null, ul = store.get("darreraPos", null), p = g || ul;
  let near = null; if (p && an()) near = an().wpts.reduce((b, w) => { const d = hav(p.lat, p.lon, w.lat, w.lon); return !b || d < b.d ? {w, d} : b; }, null);
  if (!p) C("sosPos").innerHTML = `<p class="mut" style="margin:0">${t("Activa el GPS per veure les coordenades (funciona sense cobertura).")}</p>`;
  else { const u = utm(p.lat, p.lon);
    C("sosPos").innerHTML = `${!g ? `<p class="small warn" style="margin:0 0 6px">${t("Última posició coneguda ({0}): pot no ser l'actual.", new Date(p.t).toLocaleTimeString(LOCALE[LANG], {hour: "2-digit", minute: "2-digit"}))}</p>` : ""}
      <div class="coord">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</div><div class="xs mut">WGS84 · ±${Math.round(p.acc || 0)} m</div>
      <div class="coord" style="font-size:16px;margin-top:6px">${dms(p.lat, "N", "S")} ${dms(p.lon, "E", CARDS[LANG][6])}</div>
      <div class="coord" style="margin-top:6px">${u.zona} ${u.x} ${u.y}</div><div class="xs mut">UTM ETRS89</div>
      ${near ? `<p class="small" style="margin:8px 0 0">${t("Punt més proper")}: <b>${near.w.codi} ${esc(near.w.nom)}</b> · ${near.d < 1000 ? Math.round(near.d) + " m" : fmtKm(near.d)}</p>` : ""}`; }
  C("sosGps").innerHTML = `${svgI("gps")}${t(seguiment.actiu() ? "GPS actiu" : "Activar GPS")}`;
  C("sosTxt").textContent = textSos(p, near);
  // cobertura
  const c = R && R.cob && R.cob[D];
  let h = `<h2>${svgI("senyal", "width:16px;height:16px")}${t("Cobertura mòbil")}</h2>`;
  if (!R) h += `<p class="small mut">${t("Sense ruta activa.")}</p>`;
  else if (!c) h += `<p class="small">${t("Calcula on tindreu cobertura al llarg de la ruta: antenes reals (OpenCelliD) i línia de visió sobre el relleu. Cal connexió una vegada; després queda desat.")}</p><button class="btn ac" id="cobCalc">${t("Calcular la cobertura")}</button><div class="prog"><b id="cobProg"></b></div><p class="xs mut" id="cobEst"></p>`;
  else {
    const bm = p ? cobertura.mesProper(c, p.lat, p.lon) : null;
    h += `<div class="kpis k3"><div class="kpi"><b class="${c.pct > 80 ? "ok" : c.pct > 50 ? "warn" : "bad"}">${c.pct} %</b><span>${t("del recorregut amb cobertura probable")}</span></div><div class="kpi"><b>${c.trams.length}</b><span>${t("trams sense cobertura")}</span></div>${bm ? `<div class="kpi"><b>${fmtKm(bm.d, 2)} ${cardinal(rumb(p.lat, p.lon, bm.lat, bm.lon))}</b><span>${t("cobertura més propera")}</span></div>` : ""}</div>
      ${c.trams.length ? `<p class="small" style="margin-top:8px"><b class="bad">${t("Sense cobertura")}:</b> ${c.trams.map(x => `${x.de}–${x.a} (${fmtKm(x.m1 - x.m0)})`).join(" · ")}. ${t("Abans d'entrar-hi, avisa el contacte extern i acorda l'hora de tornada.")}</p>` : `<p class="small ok">${t("Sense trams llargs sense cobertura.")}</p>`}
      <p class="small">${t("Punts")}: ${c.punts.map(x => `<span class="cobT" style="background:${["#dc2626", "#eab308", "#22c55e"][x.e]}"></span>${x.codi}`).join(" ")}</p>
      <div class="fila"><button class="btn sm" id="cobMapa">${t("Veure al mapa")}</button><button class="btn sm ghost" id="cobCalc">${t("Tornar a calcular")}</button></div>
      <p class="xs mut">${t("Estimació amb {0} emplaçaments d'antenes (OpenCelliD) i el relleu. Verd: bona · groc: possible · vermell: improbable. Confirma-ho sobre el terreny.", (c.llocs || []).length)}</p>`;
  }
  if (R && an() && cobertura.aCatalunya(an().pts[0][0], an().pts[0][1])) h += `<label class="fila small" style="margin-top:8px"><input type="checkbox" id="cobCat" ${mapa.cobCat() ? "checked" : ""} style="width:20px;height:20px"> ${t("Capa oficial de cobertura del 112 de la Generalitat al mapa")}</label>`;
  C("sosCob").innerHTML = h;
  if (C("cobCalc")) C("cobCalc").onclick = calculaCob;
  if (C("cobMapa")) C("cobMapa").onclick = () => { mapa.setCob(c); vesA("mapa"); mapa.encaixa(); };
  if (C("cobCat")) C("cobCat").onchange = e => mapa.posaCobCat(e.target.checked);
  C("sosProt").innerHTML = PROTO();
  const f = R && R.fitxa || {}, pais = R && an() ? ia.paisDe(an().pts[0][0], an().pts[0][1]) : "es", tels = f.telefons || [{nom: t("Emergències"), tel: "112", font: ""}, ...(ia.EMERG[pais] || []).map(e => ({nom: t(e[0]), tel: e[1], font: t(e[2])}))];
  C("sosServeis").innerHTML = `<h2>${t("Telèfons i serveis")}</h2>${tels.map(x => `<div class="fila nw" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="esp small"><b>${esc(x.nom)}</b><br><span class="xs mut">${esc(x.font || "")}</span></span><a class="btn sm" href="tel:${esc(String(x.tel).replace(/\s/g, ""))}">${esc(x.tel)}</a></div>`).join("")}`;
}
async function calculaCob() {
  if (!subs.te("cobertura")) return subs.bloqueja("cobertura");
  if (!R || !navigator.onLine) { avis(t("Cal connexió una vegada per calcular la cobertura."), "warn"); return; }
  const b = C("cobCalc"); if (b) b.disabled = true; const pr = (x, y) => { if (C("cobProg")) C("cobProg").style.width = Math.round(x / y * 100) + "%"; if (C("cobEst")) C("cobEst").textContent = t("Antenes: {0}/{1} teselles", x, y); };
  try { const llocs = await cobertura.antenes(R.dies.flatMap(d => d.pts.filter((p, i) => i % 5 === 0)), 12000, pr); if (C("cobEst")) C("cobEst").textContent = t("Calculant la línia de visió amb el relleu…");
    R.cob = []; for (const [d, A] of ANS.entries()) if (A) R.cob[d] = {...await cobertura.calcula(A, llocs), dia: d};
    await desa(); mapa.setCob(R.cob[D]); avis(t("Cobertura calculada")); } catch (e) { avis(e.message, "bad"); }
  pintaSos();
}
function textSos(p, near) {
  if (!p) return t("Activa el GPS per omplir-lo amb la posició.");
  const u = utm(p.lat, p.lon);
  return `${t("Emergència a la muntanya.")}\n${t("Sóc el guia d'un grup de {0} persones", R && R.grup ? R.grup.persones : "?")}${R ? " · " + R.nom : ""}.\n${t("Posició")}: ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} (±${Math.round(p.acc || 0)} m).\nUTM ${u.zona} ${u.x} ${u.y}.\n${near ? `${t("Punt més proper")}: ${near.w.codi} ${near.w.nom}, ${Math.round(near.d)} m.\n` : ""}${t("Què ha passat")}: …\n${t("Persones afectades i estat")}: …\nhttps://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
}

// ---------- Capes del mapa ----------
async function obreCapes() {
  const c = mapa.capa(), cob = R && R.cob && R.cob[D];
  C("capesCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fCapes">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${t("Mapa")}</h1>
    <div class="sec">${t("Capa base")}</div><div class="seg" style="flex-wrap:wrap">${Object.entries(mapa.CAPES).map(([k, v]) => `<button data-capa="${k}" class="${k === c ? "on" : ""}">${v.nom}</button>`).join("")}</div>
    <div class="sec">${t("Opacitat del mapa base")}</div><input type="range" id="capOpac" min="0.3" max="1" step="0.05" value="${mapa.opac()}" style="width:100%">
    <div class="sec">${t("Radar de pluja")}</div>${metno.personal() ? `<div class="fila" style="margin-bottom:8px"><label class="fila small"><input type="checkbox" id="capRadar" ${mapa.radar() ? "checked" : ""} style="width:18px;height:18px"> ${t("Mostrar el radar (RainViewer, darrera imatge)")}</label><span class="xs mut" id="radarHora">${mapa.radar() ? new Date(mapa.radar().ts).toLocaleTimeString(LOCALE[LANG], {hour: "2-digit", minute: "2-digit"}) : ""}</span></div>
      <div class="fila nw" id="radarCtl" style="margin:-4px 0 8px;${mapa.radar() ? "" : "display:none"}"><button class="btn sm" id="radarPlay">▶</button><input type="range" id="radarSl" min="0" max="${mapa.radar() ? mapa.radar().frames.length - 1 : 0}" value="${mapa.radar() ? mapa.radar().i : 0}" style="flex:1"></div>` : `<div class="fila" style="margin-bottom:4px"><a class="btn sm ghost" href="https://www.aemet.es/es/eltiempo/observacion/radar" target="_blank" rel="noopener">AEMET ↗</a><a class="btn sm ghost" href="https://www.meteo.cat/observacions/radar" target="_blank" rel="noopener">Meteocat ↗</a></div><p class="xs mut" style="margin:0 0 8px">${t("El radar sobre el mapa (RainViewer) només es permet en ús personal. En ús professional, obre el radar oficial.")}</p>`}
    <div class="sec">${t("Track")}</div><div class="seg"><button data-estil="pendent" class="${mapa.estil() === "pendent" ? "on" : ""}">${t("Per pendent")}</button><button data-estil="dia" class="${mapa.estil() !== "pendent" ? "on" : ""}">${t("Per dia")}</button></div>
    <div class="sec">${t("Cobertura mòbil")}</div><div class="fila" style="margin-bottom:8px">${cob ? `<button class="btn sm" id="capCob">${t("Mostrar / amagar")}</button>` : `<button class="btn sm" data-ves="sos">${t("Calcular a la pestanya 112")}</button>`}${R && an() && cobertura.aCatalunya(an().pts[0][0], an().pts[0][1]) ? `<label class="fila small"><input type="checkbox" id="capCat" ${mapa.cobCat() ? "checked" : ""} style="width:18px;height:18px"> ${t("112 Generalitat")}</label>` : ""}</div>
    <div class="llegenda" style="margin-bottom:12px"><span><i class="pend" style="background:#2e9d57"></i>&lt;8 %</span><span><i class="pend" style="background:#c8b400"></i>8–15 %</span><span><i class="pend" style="background:#e67e22"></i>15–25 %</span><span><i class="pend" style="background:#d63a2a"></i>25–35 %</span><span><i class="pend" style="background:#7a1d6e"></i>&gt;35 %</span><span>◆ ${t("decisió")}</span><span style="color:#e67e22">┅ ${t("pla B")}</span><span style="color:#e11d48">━ ${t("gravat")}</span></div>
    <div class="sec">${t("Sense cobertura")}</div><div id="offEstat" class="small">${t("comprovant…")}</div><div class="prog"><b id="offProg"></b></div>
    <button class="btn ac ple" id="offBaixa">${svgI("desc")}${t("Descarregar el mapa de la ruta")}</button>
    <p class="xs mut">${t("Zooms 12 a 16 al voltant dels tracks i dels plans, de la capa triada (mapes oficials: ICGC, IGN, IGN França, swisstopo, basemap.at, TopPlus, Kartverket). Fes-ho amb wifi abans de sortir.")}</p><p class="xs mut">${esc(mapa.CAPES[c].atr)}</p>`;
  C("fCapes").classList.add("on");
  const est = async () => { estatOff = await mapa.estatOffline(); const pc = estatOff.total ? Math.round(estatOff.fetes * 100 / estatOff.total) : 0; C("offProg").style.width = pc + "%"; C("offEstat").innerHTML = estatOff.noOffline ? `<span class="warn">${t("Aquesta capa no es pot desar per anar sense cobertura.")}</span>` : estatOff.fetes >= estatOff.total ? `<b class="ok">${t("Mapa desat: {0} teselles.", estatOff.total)}</b>` : t("{0}/{1} teselles desades ({2} %).", estatOff.fetes, estatOff.total, pc); };
  est();
  C("offBaixa").onclick = async () => { if (!subs.te("offline")) return subs.bloqueja("offline"); C("offBaixa").disabled = true; try { const r = await mapa.descarregaOffline((f, x) => { C("offProg").style.width = Math.round(f * 100 / x) + "%"; C("offEstat").textContent = t("Descarregant… {0}/{1}", f, x); }); if (R) await dem.precarrega(an().bbox); await est(); if (r && r.errs) avis(t("{0} teselles han fallat: torna-ho a provar", r.errs), "warn"); } catch (e) { avis(e.message, "bad"); } C("offBaixa").disabled = false; };
  if (C("capCob")) C("capCob").onclick = () => { const on = !mapa._cobOn; mapa._cobOn = on; mapa.setCob(on ? cob : null); };
  if (C("capCat")) C("capCat").onchange = e => mapa.posaCobCat(e.target.checked);
  C("capOpac").oninput = e => mapa.posaOpac(+e.target.value);
  const radarTxt = r => { if (!C("radarHora") || !r) return; const f = r.frames[r.i]; C("radarHora").textContent = new Date(f.ts).toLocaleTimeString(LOCALE[LANG], {hour: "2-digit", minute: "2-digit"}) + (f.prev ? " · " + t("previsió") : "") + (!navigator.onLine ? " · " + t("desat") : ""); if (C("radarSl")) C("radarSl").value = r.i; };
  if (C("radarSl")) C("radarSl").oninput = e => radarTxt(mapa.radarPas(+e.target.value));
  if (C("radarPlay")) C("radarPlay").onclick = () => { const on = mapa.radarAnima(radarTxt); C("radarPlay").textContent = on ? "❚❚" : "▶"; };
  if (C("capRadar")) C("capRadar").onchange = async e => { try { const r = await mapa.posaRadar(e.target.checked); C("radarHora").textContent = ""; C("radarCtl").style.display = r ? "" : "none"; if (r) { C("radarSl").max = r.frames.length - 1; radarTxt(r); } } catch (x) { e.target.checked = false; avis(x.message, "bad"); } };
}

// ---------- Plans de la ruta (panell del mapa): veure, centrar, seguir, treure, dibuixar, regenerar i proposar amb IA ----------
// enllaç al mapa de calor públic de Strava al mig del tram (només s'obre la web: no se'n llegeixen dades)
const stravaBt = pts => { if (!pts || !pts.length) return ""; const m = pts[Math.floor(pts.length / 2)]; return `<a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.strava.com/maps/global-heatmap?sport=Run&style=standard#15/${m[0].toFixed(5)}/${m[1].toFixed(5)}" title="${t("Comprova al mapa de calor de Strava si el camí és transitat")}">🔥 Strava</a>`; };
function obrePlans() {
  if (!R || !an()) return avis(t("Primer obre una ruta"), "warn");
  const A = an(), pls = (R.plansCalc || []).filter(p => p.dia === D), s = A;
  const fila = (col, codi, nom, info, extra, botons) => `<div class="item" style="align-items:flex-start"><span style="flex:0 0 auto;min-width:40px;text-align:center;border-radius:8px;padding:3px 6px;font-weight:800;color:#fff;background:${col}">${esc(codi)}</span><div class="esp"><b>${esc(nom)}</b><div class="xs mut">${info}</div>${extra ? `<div class="small" style="margin-top:3px">${extra}</div>` : ""}<div class="fila" style="gap:6px;margin-top:6px">${botons}</div></div></div>`;
  const tipusNom = p => p.tipus === "C" ? t("Mal temps (pla C)") : p.tipus === "A+" ? t("Ampliació (pla A+)") : t("Escapatòria (pla B)");
  let h = `<button class="btn sm ghost tanca" data-tanca="fPlans">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${t("Plans de la ruta")}</h1>
    <p class="xs mut" style="margin-top:0">${R.dies.length > 1 ? t("Dia {0}", D + 1) + " · " : ""}${t("Toca un pla per veure'l al mapa.")}</p>`;
  h += fila(["#7b3fbf", "#1f6fd1", "#0f8a6a", "#c2410c"][D % 4], "A", R.dies[D].nom || R.nom, `${fmtKm(s.total)} · +${Math.round(s.up)}/−${Math.round(s.dn)} m · ${fmtHora(s.sortida)} → ${fmtHora(s.arribada)}`, "", `<button class="btn sm" data-placentra="A">🎯 ${t("Veure")}</button><button class="btn sm ghost" data-editatracat="1">✏️ ${t("Editar el traçat")}</button>${stravaBt(s.pts)}`);
  for (const grup of [["B", "#e67e22"], ["A+", "#2e7d32"], ["C", "#1f6fd1"]]) {
    const L = pls.filter(p => grup[0] === "B" ? !["A+", "C"].includes(p.tipus) : p.tipus === grup[0]);
    h += `<div class="sec">${grup[0] === "B" ? t("Plans B · escapatòries") : grup[0] === "A+" ? t("Plans A+ · ampliacions") : t("Pla C · mal temps")}</div>`;
    if (!L.length) { h += `<p class="xs mut" style="margin:2px 0 8px">${grup[0] === "B" ? t("Cap pla B: el pla A ja passa a prop d'accessos o no hi ha camins alternatius.") : grup[0] === "A+" ? t("Cap ampliació que càpiga a l'horari a prop de la ruta.") : t("Sense pla C: dibuixa'l o demana'l a la IA.")}</p>`; continue; }
    for (const p of L) {
      const vis = !mapa.amagat(p.codi), info = `${fmtKm(p.dist || 0)} · +${Math.round(p.up || 0)}/−${Math.round(p.dn || 0)} m · ${fmtDur(p.min || 0)}${p.desdeCodi ? " · " + t("des de {0}", p.desdeCodi) : ""}${p.tipus === "A+" && p.extraMin ? " · +" + fmtDur(p.extraMin) : ""}`;
      const extra = [p.nota ? "✨ " + esc(p.nota) : "", p.auto ? `<span class="xs mut">${t("Calculat per Fita")}</span>` : p.ia ? `<span class="xs mut">${t("Proposat per la IA i traçat per Fita")}</span>` : p.dibuixat ? `<span class="xs mut">${t("Dibuixat a mà")}</span>` : `<span class="xs mut">${t("Importat del GPX")}</span>`].filter(Boolean).join(" ");
      h += fila(mapa.colPla(p), p.codi, p.nom || tipusNom(p), info, extra, `<button class="btn sm" data-placentra="${esc(p.codi)}">🎯 ${t("Veure")}</button><button class="btn sm ghost" data-plaveu="${esc(p.codi)}">${vis ? "👁 " + t("Amagar") : "🚫 " + t("Mostrar")}</button><button class="btn sm ghost" data-seguir="${esc(p.codi)}">${t("Seguir")}</button>${stravaBt(p.pts || p.linia)}<button class="btn sm ghost" data-treupla="${esc(p.codi)}">${t("Treure")}</button>`);
    }
  }
  h += `<div class="sec">${t("Crear o recrear plans")}</div>
    <div class="fila" style="gap:6px"><button class="btn sm" id="plDibuixa">✏️ ${t("Dibuixar un pla")}${subs.te("editorPlans") ? "" : " 🔒"}</button><button class="btn sm" id="plRegen">🔄 ${t("Regenerar els plans automàtics")}</button><button class="btn sm ac" id="plIA">⚡ ${t("Proposar plans amb IA gratuïta")}${subs.te("editorPlans") ? "" : " 🔒"}</button></div>
    <p class="xs mut" id="plEstat" style="margin:6px 0">${t("La IA tria els destins (refugis, pobles, cims, miradors…) i Fita traça el camí real pels senders d'OpenStreetMap.")}</p>
    <details><summary class="small" style="color:var(--blue);font-weight:700">${t("O bé amb el teu xat (ChatGPT, Claude, Gemini, Grok):")}</summary>
      <div class="fila" style="margin-top:6px"><button class="btn sm" id="plCopia">1 · ${t("Copiar la petició")}</button>${[["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/new"], ["Gemini", "https://gemini.google.com/app"], ["Grok", "https://grok.com/"]].map(([n, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("")}</div>
      <label class="camp" style="margin-top:8px">2 · ${t("Enganxa aquí la resposta de la IA")}<textarea id="plResp" placeholder="{ … }"></textarea></label><button class="btn sm ac" id="plAplica">3 · ${t("Traçar els plans proposats")}</button></details>`;
  C("plansCos").innerHTML = h; C("fPlans").classList.add("on");
  const estat = x => { if (C("plEstat")) C("plEstat").textContent = x; };
  const acaba = async (msg) => { await recalcula(); obrePlans(); avis(msg); };
  C("plDibuixa").onclick = () => { if (!subs.te("editorPlans")) return subs.bloqueja("editorPlans"); C("fPlans").classList.remove("on"); if (VISTA !== "mapa") vesA("mapa"); window.triaDibuix(); };
  C("plRegen").onclick = async () => { C("plRegen").disabled = true; try { const n = await ia.regeneraPlans(R, analitzaRuta, estat); await acaba(t("Plans recalculats: {0} B, {1} A+, pla C: {2}", n.b, n.a, n.c ? t("sí") : t("no"))); } catch (e) { estat(e.message); avis(e.message, "bad"); C("plRegen").disabled = false; } };
  C("plIA").onclick = async () => { if (!subs.te("editorPlans")) return subs.bloqueja("editorPlans"); C("plIA").disabled = true; try { const r = await ia.plansIA(R, ANS, estat); await acaba(t("Plans traçats: {0}", r.fets.join(", ") || "—") + (r.fallits.length ? " · " + t("sense camí: {0}", r.fallits.join(", ")) : "")); } catch (e) { estat(e.message); avis(e.message, "bad"); C("plIA").disabled = false; } };
  C("plCopia").onclick = () => { const pr = ia.promptPlans(R, ANS); (navigator.clipboard ? navigator.clipboard.writeText(pr) : Promise.reject()).then(() => avis(t("Petició copiada: enganxa-la al xat de la IA"))).catch(() => { C("plResp").value = pr; avis(t("Copia el text del quadre i enganxa'l al xat"), "warn"); }); };
  C("plAplica").onclick = async () => { try { const r = await ia.aplicaPlansText(R, ANS, C("plResp").value, estat); await acaba(t("Plans traçats: {0}", r.fets.join(", ") || "—") + (r.fallits.length ? " · " + t("sense camí: {0}", r.fallits.join(", ")) : "")); } catch (e) { estat(e.message); avis(e.message, "bad"); } };
}
// ---------- Assistent ----------
let veu = store.get("veu", false), pensant = false;
function parla(x) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(x).replace(/\*\*/g, "")); u.lang = LOCALE[LANG]; speechSynthesis.speak(u); } catch (e) {} }
function sugg() {
  const F = fase();
  const s = !R ? ["Què pots fer?"] : F.tipus === "ruta" ? ["Com anem d'hora?", "Pròxim punt", "Què fem si es gira el temps?", "Quanta llum ens queda?", "On tindrem cobertura?", "Què explico ara?", "Llegendes de la zona"]
    : ["Resum per al briefing", "Quins plans B tenim?", "Quina meteo farà?", "Quins riscos té?", "On tindrem cobertura?", "Quin material cal?", "Flora i fauna"];
  C("iaSug").innerHTML = s.map(x => `<button type="button" data-sug="${esc(t(x))}">${esc(t(x))}</button>`).join("");
}
function afegeixMsg(rol, html, peu) { const d = document.createElement("div"); d.className = "msg " + rol; d.innerHTML = html + (peu ? `<span class="peu">${peu}</span>` : ""); C("iaMsg").appendChild(d); C("iaMsg").scrollTop = 1e9; return d; }
const NOM_MOTOR = () => ({local: t("Sistema expert de Fita · sense connexió"), mobil: t("IA al mòbil"), dispositiu: t("IA del navegador"), claude: "Claude"});
async function envia(q) {
  q = q.trim(); if (!q || pensant) return; pensant = true; C("iaIn").value = "";
  afegeixMsg("u", esc(q)); const b = afegeixMsg("a", '<span class="mut">…</span>');
  try {
    const r = await ia.pregunta(q, x => { b.innerHTML = ia.md(x); C("iaMsg").scrollTop = 1e9; });
    const nom = NOM_MOTOR()[r.motor];
    b.innerHTML = ia.md(r.text) + `<span class="peu">${nom}${r.fonts && r.fonts.length ? " · " + r.fonts.join(", ") : ""}</span>`; C("iaMotor").textContent = nom;
    if (r.accio && R) { if (r.accio.tipus === "sortida") R.dies[D].sortida = r.accio.valor; if (r.accio.tipus === "factor") R.ritme.factor = r.accio.valor; await recalcula(); }
    if (veu) parla(r.text);
  } catch (e) { b.innerHTML = `<span class="bad">${esc(e.message || e)}</span>`; }
  pensant = false; C("iaMsg").scrollTop = 1e9;
}
function obreIA() {
  C("ia").classList.add("on"); sugg(); C("iaMotor").textContent = ia.llmCarregat() ? NOM_MOTOR().mobil : NOM_MOTOR().local;
  if (!C("iaMsg").children.length) afegeixMsg("a", ia.md(R ? t("Hola! Tinc carregada **{0}**. Pregunta'm l'hora d'arribada, el temps i el desnivell que falten, els plans B, la meteo, la cobertura o què explicar, també sense cobertura.", R.nom) : t("Hola! Importa un GPX a «Rutes» i en preparo tota la ruta sola.")), "Fita");
  C("iaVeu").textContent = veu ? "🔊" : "🔈"; setTimeout(() => C("iaIn").focus(), 200);
}
async function pintaEstatIA() {
  const c = ia.cfg(), disp = await ia.dispDisponible();

  C("iaClau").value = c.clau ? "••••••••••" + c.clau.slice(-4) : ""; C("iaWeb").checked = !!c.web;
  C("iaEstat").innerHTML = `<b class="ok">✓ ${t("Sistema expert")}</b> · ${t("IA gratuïta automàtica (Guia, Fitxa i Plans)")} · ${t("o el teu xat (ChatGPT, Claude, Gemini, Grok)")}${c.clau ? ` · <b class="ok">✓ Claude</b>` : ""}`;
}

// ---------- Navegació ----------
function vesA(v) {
  if (v === "mapaoff") { vesA("mapa"); obreCapes(); return; }
  if (VISTA === "meteo" && v !== "meteo") { temps.atura(); fronts.atura(); } if (VISTA === "mapa" && v !== "mapa" && editor.actiu()) editor.tanca();
  if ((v === "guia" && !subs.te("guia")) || (v === "meteo" && !subs.te("meteo"))) {
    VISTA = v; $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v)); $$(".vista").forEach(s => s.classList.toggle("on", s.id === "v-bloc"));
    C("blocCos").innerHTML = subs.pagina(v); window.scrollTo(0, 0); return;
  }
  VISTA = v; store.set("vista", v);
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $$(".vista").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  if (v === "mapa") mapa.mostra();
  colocaAra(); if (v === "mapa" && NAV) pintaAra();
  if (v === "fitxa") pintaFitxa(); if (v === "guia") pintaGuia(); if (v === "meteo") { pintaMeteo(); mostraTemps(); fronts.mostra(C("frCos")); } if (v === "sos") pintaSos(); if (v === "rutes") pintaLlista(); if (v === "ara") pintaAra();
  if (v !== "mapa") window.scrollTo(0, 0);
}
function pintaCap() {
  const F = fase(); C("rellotge").textContent = fmtHora(seguiment.ara()) + (seguiment.simulant() ? "*" : "");
  C("hdrNom").textContent = R ? R.nom : "Fita";
  C("hdrFase").textContent = R ? F.txt : t("Guia de rutes"); C("hdrFase").className = "chip " + (F.tipus === "ruta" ? "ok" : F.tipus === "preparacio" ? "ac" : "");
  C("hdrSub").textContent = R ? (R.dies.length > 1 ? t("Dia {0}/{1}", D + 1, R.dies.length) : dataLlarga(R.dies[0].data)) : "";
}
function pintaTot() { pintaCap(); if (VISTA === "ara") pintaAra(); if (VISTA === "fitxa") pintaFitxa(); if (VISTA === "guia") pintaGuia(); if (VISTA === "meteo") pintaMeteo(); if (VISTA === "sos") pintaSos(); if (VISTA === "rutes") pintaLlista(); mapa.dibuixa(); }

// ---------- Esdeveniments ----------
function lliga() {
  $$("#nav button").forEach(b => b.onclick = () => vesA(b.dataset.v));
  C("hdrRuta").onclick = () => vesA("rutes"); C("btIA").onclick = () => subs.te("ia") ? obreIA() : subs.bloqueja("ia"); C("iaTanca").onclick = () => C("ia").classList.remove("on");
  C("iaVeu").onclick = () => { veu = !veu; store.set("veu", veu); C("iaVeu").textContent = veu ? "🔊" : "🔈"; if (!veu) speechSynthesis.cancel(); };
  C("iaForm").onsubmit = e => { e.preventDefault(); envia(C("iaIn").value); };
  C("iaSug").onclick = e => { const b = e.target.closest("[data-sug]"); if (b) envia(b.dataset.sug); };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) C("iaMic").style.display = "none"; else C("iaMic").onclick = () => { const r = new SR(); r.lang = LOCALE[LANG]; r.interimResults = false; C("iaMic").classList.add("on"); r.onresult = e => envia(e.results[0][0].transcript); r.onend = () => C("iaMic").classList.remove("on"); r.start(); };
  C("fGpx").onchange = e => { if (e.target.files.length) llegeixFitxers([...e.target.files]); e.target.value = ""; };
  const dr = C("drop"); ["dragover", "dragenter"].forEach(x => dr.addEventListener(x, e => { e.preventDefault(); dr.classList.add("sobre"); })); ["dragleave", "drop"].forEach(x => dr.addEventListener(x, () => dr.classList.remove("sobre")));
  dr.addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) llegeixFitxers([...e.dataTransfer.files]); });
  C("btExemple").onclick = exemple;
  C("fCopia").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { await rebRuta(await f.text()); } catch (er) { avis(er.message, "bad"); } };
  document.addEventListener("click", async e => {
    const x = e.target.closest("[data-obre],[data-esborra],[data-copia],[data-dia],[data-pla],[data-hisom],[data-edita],[data-seguir],[data-treupla],[data-tanca],[data-ves],[data-genera],[data-capa],[data-estil],[data-tema],[data-llegeix],[data-llegeixtext],[data-doc],[data-imp],[data-placentra],[data-plaveu],[data-envia],[data-plans],[data-editatracat],[data-ritme],[data-ritmedef],[data-navega]"); if (!x) return;
    const ds = x.dataset;
    if (ds.obre) await obre(ds.obre, "ara");
    else if (ds.esborra) { if (confirm(t("Esborrar aquesta ruta del mòbil?"))) { await db.esborra(ds.esborra); if (R && R.id === ds.esborra) { R = null; ANS = []; store.del("rutaActiva"); mapa.setRuta(null, []); } await carregaLlista(); pintaTot(); } }
    else if (ds.plans) subs.obre();
    else if (ds.ritme) { R.ritme.factor = Math.round(+ds.ritme * 100) / 100; await recalcula(); avis(t("Ritme ×{0} aplicat: horaris i hores límit recalculats", fmtNum(R.ritme.factor, 2))); }
    else if (ds.ritmedef) { store.set("ritmeDefecte", Math.round(+ds.ritmedef * 100) / 100); avis(t("Les rutes noves faran servir el ritme ×{0}", fmtNum(+ds.ritmedef, 2))); }
    else if (ds.editatracat) { C("fPlans").classList.remove("on"); if (VISTA !== "mapa") vesA("mapa"); setTimeout(() => { mapa.encaixa(); editor.obreEdicio(); }, 300); }
    else if (ds.envia && !subs.te("enviar")) subs.bloqueja("enviar");
    else if (ds.envia) obreEnviar(ds.envia);
    else if (ds.copia) { const r = await db.una(ds.copia); r.id = uid(); r.nom += " (" + t("còpia") + ")"; r.creat = Date.now(); await db.desa(r); await carregaLlista(); pintaLlista(); }
    else if (ds.dia !== undefined) posaDia(+ds.dia);
    else if (ds.pla) posaPla(ds.pla);
    else if (ds.hisom) seguiment.marca(ds.hisom, seguiment.marques()[ds.hisom] !== undefined ? null : undefined);
    else if (ds.edita) editaPunt(ds.edita);
    else if (ds.seguir) { C("fPlans").classList.remove("on"); posaPla(ds.seguir); navega(true); }
    else if (ds.placentra) { const p = ds.placentra === "A" ? {pts: an().pts} : (R.plansCalc || []).find(y => y.codi === ds.placentra); if (!p) return; C("fPlans").classList.remove("on"); if (VISTA !== "mapa") vesA("mapa"); if (ds.placentra !== "A") mapa.amaga(ds.placentra, false); mapa.destaca(ds.placentra === "A" ? null : ds.placentra); setTimeout(() => mapa.encaixaPts(p.pts), 60); }
    else if (ds.plaveu) { mapa.amaga(ds.plaveu, !mapa.amagat(ds.plaveu)); obrePlans(); }
    else if (ds.treupla) { const p = (R.plansCalc || []).find(y => y.codi === ds.treupla); if (!p || !confirm(t("Treure el pla {0}?", p.codi))) return; if (p.importat) R.plans = R.plans.filter(y => y.id !== p.id); else if (p.tipus === "A+" || p.tipus === "C") R.plansExtra = (R.plansExtra || []).filter(y => !(y.tipus === p.tipus && y.dia === p.dia && y.desti && p.desti && y.desti.nom === p.desti.nom)); else R.plansAuto = R.plansAuto.filter(y => !(y.desde === p.desde && y.dia === p.dia)); if (PLA === p.codi) posaPla("A"); await recalcula(); if (C("fPlans").classList.contains("on")) obrePlans(); }
    else if (ds.tanca) C(ds.tanca).classList.remove("on");
    else if (ds.navega !== undefined) navega(true);
    else if (ds.ves) vesA(ds.ves);
    else if (ds.genera !== undefined) { if (!navigator.onLine) avis(t("Sense connexió: es fa el que es pot i la resta es completa després."), "warn"); genera(); }
    else if (ds.capa) { mapa.posaCapa(ds.capa); obreCapes(); }
    else if (ds.estil) { mapa.posaEstil(ds.estil); obreCapes(); }
    else if (ds.tema) { temaGuia = ds.tema; store.set("temaGuia", ds.tema); pintaGuia(); }
    else if (ds.doc) { if (!R || !ANS[0]) return avis(t("La ruta no té cap dia calculat."), "bad"); fitxaPdf(ds.doc, x); }
    else if (ds.imp) { if (!R || !ANS[0]) return avis(t("La ruta no té cap dia calculat."), "bad"); fitxes.imprimeix(ds.imp === "client" ? fitxes.client(R, ANS) : fitxes.guia(R, ANS)); }
    else if (ds.llegeixtext) { const fm = ds.llegeixtext.match(/^fil(\d)$/); if (fm) { const f = guia.fils(R.guia, an())[+fm[1]]; if (f) parla([f.intro, ...f.parades.map(p => `${p.codi}. ${p.titol}: ${p.text}`), f.tancament].join(" ")); return; } const ti = R.guia && R.guia.ia && R.guia.ia.temes[ds.llegeixtext], rs = ti ? ti.text : R.guia && R.guia.resums && R.guia.resums[ds.llegeixtext]; if (rs) parla(rs.replace(/•/g, "")); }
    else if (ds.llegeix) { const w = an().wpts.find(y => y.id === ds.llegeix); if (w) { const x = R.guia && R.guia.ia && R.guia.ia.lang === LANG && R.guia.ia.punts[w.codi]; parla((x ? [w.nom, x.explicar, x.veure, x.curiositat, x.pregunta] : [w.nom, w.explicar, w.pregunta]).filter(Boolean).join(". ")); } }
  });
  document.addEventListener("toggle", e => { if (e.target.matches && e.target.matches("[data-prepdet]")) store.set("prepObert", e.target.open); }, true);
  document.addEventListener("toggle", e => { if (e.target.matches && e.target.matches("[data-plegdet]")) store.set("plega_" + e.target.dataset.plegdet, !e.target.open); }, true);
  // targetes plegables d'«Ara» (perfil, punts del dia): es recorda com les deixes
  $$(".card[data-plega]").forEach(c => { c.classList.toggle("plegat", !!store.get("plega_" + c.dataset.plega, false));
    c.querySelector("h2").onclick = () => { const on = !c.classList.contains("plegat"); c.classList.toggle("plegat", on); store.set("plega_" + c.dataset.plega, on); if (!on) pintaAra(); }; });
  document.addEventListener("change", async e => {
    const x = e.target, ds = x.dataset;
    if (ds.prep) { const ck = store.get("prep_" + R.id, {}); ck[ds.prep] = x.checked; store.set("prep_" + R.id, ck); pintaAra(); }
    if (ds.mat) { const ck = store.get("mat_" + R.id, {}); ck[ds.mat] = x.checked; store.set("mat_" + R.id, ck); }
    if (ds.dcamp) { R.dies[D][ds.dcamp] = x.value; if (ds.dcamp === "data") for (let i = D + 1; i < R.dies.length; i++) R.dies[i].data = isoSuma(x.value, i - D); await recalcula(); }
    if (ds.rcamp) { R.ritme[ds.rcamp] = +x.value; await recalcula(); }
    if (ds.tmop) temps.posaOp(ds.tmop, x.checked);
  });
  $$(".full").forEach(f => f.addEventListener("click", e => { if (e.target === f && f.id !== "fGen") f.classList.remove("on"); }));
  C("btGps").onclick = () => { if (seguiment.actiu()) seguiment.atura(); else seguiment.engega(); };
  C("btExpl").onclick = () => vesA("guia");
  C("sosGps").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); };
  C("btRec").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); seguiment.grava(!seguiment.gravant()); };
  C("btNav").onclick = () => navega(true);
  C("maTanca").onclick = () => navega(false);
  C("maTog").onclick = () => { C("mapAra").classList.toggle("min"); colocaAra(); };
  C("btWake").onclick = () => seguiment.posaWake(!seguiment.wake().on);
  C("sosCopia").onclick = () => { navigator.clipboard && navigator.clipboard.writeText(C("sosTxt").textContent).then(() => avis(t("Copiat"))); };
  C("sosSms").onclick = () => { location.href = "sms:?&body=" + encodeURIComponent(C("sosTxt").textContent); };
  C("sosComp").onclick = () => { const x = C("sosTxt").textContent; if (navigator.share) navigator.share({text: x}).catch(() => {}); else navigator.clipboard && navigator.clipboard.writeText(x).then(() => avis(t("Copiat"))); };
  C("mMes").onclick = () => mapa.zoom(1); C("mMenys").onclick = () => mapa.zoom(-1); C("mEncaixa").onclick = () => mapa.encaixa();
  C("mSeguir").onclick = () => { if (!seguiment.actiu()) seguiment.engega(); mapa.seguir(!mapa.esSeguir()); }; C("mCapes").onclick = obreCapes; C("mPlans").onclick = () => subs.te("plans") ? obrePlans() : subs.bloqueja("plans");
  C("mNord").onclick = () => { seguiment.engegaBruixola(); if (!seguiment.actiu()) seguiment.engega(); mapa.nord(); };
  // meteo
  C("tmVista").onclick = async e => { const b = e.target.closest("button"); if (!b) return; await temps.posaVista(b.dataset.v); pintaTempsUI(); if (!temps.dades() && navigator.onLine) actualitzaTemps(); };
  C("tmCapa").onclick = e => { const b = e.target.closest("button"); if (!b) return; temps.posaCapa(b.dataset.v); pintaTempsUI(); };
  C("tmAct").onclick = actualitzaTemps; C("tmSl").oninput = e => { temps.posaPas(+e.target.value); pintaTempsUI(); };
  C("tmPlay").onclick = () => temps.play();
  // ajustos
  C("cfgLang").innerHTML = Object.entries(IDIOMES).map(([k, v]) => `<option value="${k}" ${k === LANG ? "selected" : ""}>${v}</option>`).join("");
  C("cfgLang").onchange = async e => { posaIdioma(e.target.value); if (R) { ANS = analitzaRuta(R); } pintaTot(); pintaEstatIA(); if (R && R.fitxa && R.fitxa.generat && R.fitxa.generat.lang !== LANG) avis(t("Per tenir la fitxa i la guia en aquest idioma, torna a generar-les."), "warn"); };
  C("segTema").onclick = e => { const b = e.target.closest("button"); if (!b) return; store.set("tema", b.dataset.v); aplicaTema(); setTimeout(pintaTot, 50); };
  const pintaUs = () => { const u = metno.us(); $$("#segUs button").forEach(b => b.classList.toggle("on", b.dataset.v === u)); C("usInfo").textContent = u === "pro" ? t("Professional: meteo de MET Norway (o Open-Meteo amb la teva clau), clima de NASA POWER, radar i fronts als webs oficials. Tot permès per a ús comercial.") : t("Personal: també Open-Meteo gratuït (4 models), el radar de RainViewer i els fronts del Met Office dins l'app. No ho facis servir per guiar clients."); C("omClau").value = store.get("omClau", ""); C("polClau").value = store.get("polClau", ""); };
  pintaUs();
  C("segUs").onclick = e => { const b = e.target.closest("button"); if (!b) return; store.set("usDades", b.dataset.v); pintaUs(); avis(t("Desat. Actualitza la meteo per aplicar-ho.")); };
  C("clausDesa").onclick = () => { store.set("omClau", C("omClau").value.trim()); store.set("polClau", C("polClau").value.trim()); avis(t("Desat")); };
  C("iaDesa").onclick = () => { const v = C("iaClau").value.trim(), c = {web: C("iaWeb").checked}; if (v && !v.startsWith("••")) c.clau = v; ia.posaCfg(c); pintaEstatIA(); avis(t("Desat")); };
  C("iaTreu").onclick = () => { ia.posaCfg({clau: ""}); pintaEstatIA(); avis(t("Clau treta")); };
  C("iaProva").onclick = async () => { C("iaProva").disabled = true; try { avis("Claude: " + await ia.prova()); } catch (er) { avis(String(er.message || er), "bad"); } C("iaProva").disabled = false; };
  C("cfgAlarma").checked = seguiment.alarma(); C("cfgAlarma").onchange = e => seguiment.posaAlarma(e.target.checked);
  C("simOn").onclick = () => { const v = C("simHora").value; if (v) { seguiment.simula(toMin(v)); vesA("ara"); } };
  C("simOff").onclick = () => { aturaCaminada(); seguiment.simula(null); };
  C("simCam").onclick = caminada;
}
let camT = null;
function aturaCaminada() { if (camT) { clearInterval(camT); camT = null; seguiment.simulaGps(null); } }
function caminada() {
  if (!R || !an()) return; if (seguiment.actiu()) seguiment.atura(); aturaCaminada();
  const A = an(); let m = 0;
  camT = setInterval(() => {
    m += 35; if (m >= A.total) { aturaCaminada(); return; }
    const p = motor.puntA(A.pts, m), q = motor.puntA(A.pts, Math.min(A.total, m + 20));
    const plan = (() => { const w = A.wpts; for (let k = 0; k < w.length - 1; k++) if (m >= w[k].m && m <= w[k + 1].m) return w[k].dep + (w[k + 1].t - w[k].dep) * (m - w[k].m) / Math.max(1, w[k + 1].m - w[k].m); return A.arribada; })();
    seguiment.simula(plan + 8); seguiment.simulaGps({lat: p[0], lon: p[1], alt: p[2], acc: 6, hdg: rumb(p[0], p[1], q[0], q[1]), spd: 1.2, t: Date.now()});
  }, 400);
  vesA("ara");
}

// ---------- Inici ----------
async function inicia() {
  aplicaIdioma(); aplicaTema(); C("ver").textContent = VERSIO; window.VERSIO_APP = VERSIO;
  C("btLegal").onclick = legal.obre; C("btPro").onclick = () => legal.obrePro(); C("btPro").style.display = llicencia.actiu() ? "" : "none";
  legal.primerCop(); llicencia.revisa(); subs.aplicaNav();
  C("btPlans").onclick = () => subs.obre();
  C("btNova").onclick = () => { if (!subs.potCrear(LLISTA.length)) return subs.bloqueja("rutesIlimitades"); vesA("mapa"); setTimeout(() => editor.obreNova(), 300); };
  // ruta nova dibuixada al mapa: es desa com qualsevol ruta i es prepara segons el pla
  window.novaRutaDibuixada = async (dies, nom, dd) => {
    if (!subs.potCrear(LLISTA.length)) return subs.bloqueja("rutesIlimitades");
    const ruta = {id: uid(), nom, creat: Date.now(), dibuixada: true, ritme: {factor: store.get("ritmeDefecte", 1.2), paradaH: 10}, grup: {persones: 1},
      dies: dies.map((pts, k) => ({id: uid(), nom: dies.length > 1 ? t("Dia {0}", k + 1) : nom, data: isoSuma(dd.data, k), sortida: k ? "08:00" : dd.sortida, objectiu: k ? "" : dd.objectiu, pts, wpts: []})), plans: [], plansAuto: [], fitxa: null};
    await db.desa(ruta); await carregaLlista(); await obre(ruta.id); await genera();
  };
  mapa.init(C("mapcv")); editor.init(); temps.init(C("tmCv"), (inf, pas) => { if (pas != null) { pintaTempsUI(); return; } if (!inf) return; C("tmInfo").innerHTML = `<b>${inf.lat.toFixed(2)}, ${inf.lon.toFixed(2)}</b> · ${Math.round(inf.t)} °C · ${t("vent")} ${Math.round(inf.ws)} km/h ${cardinal(inf.dir)} · ${t("ratxes")} ${Math.round(inf.wg)} · ${t("pluja")} ${fmtNum(inf.pr, 1)} mm · ${t("núvols")} ${Math.round(inf.cc)} % · ${Math.round(inf.p)} hPa · T850 ${Math.round(inf.t8)} °C`; });
  lliga();
  ia.font(() => R && an() ? {ruta: R, an: an(), d: D, seg: seguiment.calcula(anPla() || an()), ara: seguiment.ara(), fase: fase(), pla: PLA === "A" ? null : PLA} : null);
  seguiment.onCanvi((tipus, txt) => {
    if (tipus === "gpsErr") avis(txt, "bad");
    if (tipus === "rumb") { mapa.setRumb(seguiment.rumb()); return; }
    mapa.setGps(seguiment.gps()); mapa.setRastre(seguiment.rastre()); if (VISTA === "ara" || (NAV && VISTA === "mapa")) pintaAra(); if (VISTA === "sos") pintaSos(); pintaCap();
  });
  try { await carregaLlista(); } catch (e) { avis(e.message, "bad"); }
  const act = store.get("rutaActiva", null);
  if (act && LLISTA.some(r => r.id === act)) await obre(act); else if (LLISTA[0]) await obre(LLISTA[0].id);
  const perEnllac = /^#[rq]=/.test(location.hash);
  vesA(R ? (VISTA === "rutes" ? "ara" : VISTA) : "rutes"); pintaCap(); pintaEstatIA();
  if (perEnllac) await obreEnllac();
  window.addEventListener("hashchange", () => obreEnllac());
  setInterval(() => { pintaCap(); if (VISTA === "ara" || (NAV && VISTA === "mapa")) pintaAra(); }, 15000);
  if (R) mapa.estatOffline().then(e => { estatOff = e; if (VISTA === "ara") pintaAra(); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").then(reg => reg.addEventListener("updatefound", () => { const w = reg.installing; w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) { const d = document.createElement("div"); d.className = "alerta info"; d.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(var(--nh) + 16px);z-index:80"; d.innerHTML = `${svgI("info")}<span class="esp"><b>${t("Hi ha una versió nova de Fita.")}</b></span><button class="btn sm ac">${t("Actualitzar")}</button>`; d.querySelector("button").onclick = () => location.reload(); document.body.appendChild(d); } }); })).catch(() => {});
  }
}
inicia();
