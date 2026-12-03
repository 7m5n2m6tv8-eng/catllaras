// Fita · vista de la ruta per als plans Gratis i Plus (a l'estil de Wikiloc o Mapy; el Plus hi afegeix seguretat i planificació):
// dades de la ruta, perfil, horari estimat, meteo del dia, seguir-la i exportar-la en GPX.
"use strict";
const basica = (() => {
  // generació bàsica: només cotes del terreny i càlcul de temps (sense OpenStreetMap, plans, guia ni fitxes)
  async function genera(ruta, onPas) {
    for (const d of ruta.dies) if (d.pts.filter(p => p[2] != null).length < d.pts.length * .8 && navigator.onLine) {
      onPas && onPas(t("Completant les cotes amb el model del terreny…")); try { d.pts = await dem.cotes(d.pts); } catch (e) {}
    }
    ruta.basica = true;
    if (navigator.onLine) { onPas && onPas(t("Meteo del dia…")); try { await meteoDia(ruta, true); } catch (e) {} }
  }
  // meteo del dia a l'inici de la ruta (MET Norway, o Open-Meteo si està configurat)
  async function meteoDia(ruta, forca) {
    const m = ruta.meteoDia, d0 = ruta.dies[0], p0 = d0.pts[0];
    if (!forca && m && Date.now() - m.ts < 3 * 3600e3 && m.data === d0.data) return m;
    if (!navigator.onLine) return m;
    const h = await metno.horariPunt(p0[0], p0[1], p0[2]), ini = toMin(d0.sortida || "09:00"), hs = [];
    h.time.forEach((tm, i) => { if (tm.slice(0, 10) !== d0.data) return; const mn = +tm.slice(11, 13) * 60; if (mn >= ini - 60 && mn <= ini + 8 * 60) hs.push(i); });
    if (!hs.length) { ruta.meteoDia = {ts: Date.now(), data: d0.data, fora: true}; return ruta.meteoDia; }
    const v = k => hs.map(i => h[k][i]).filter(x => x != null), codi = v("weather_code").reduce((b, c) => Math.max(b, c), 0);
    ruta.meteoDia = {ts: Date.now(), data: d0.data, tmin: Math.min(...v("temperature_2m")), tmax: Math.max(...v("temperature_2m")), sens: Math.min(...v("apparent_temperature")), ratxa: Math.max(...v("wind_gusts_10m")),
      pluja: v("precipitation").reduce((s, x) => s + x, 0), prob: Math.max(...v("precipitation_probability")), codi, font: "MET Norway"};
    return ruta.meteoDia;
  }
  // pla Plus: escapatòries, cobertura, sol i abric per trams i què es veu (calculats a la generació)
  function plus(A, d) {
    if (!subs.te("generacio")) return "";
    if (R.basica) return `<div class="card"><h2>${t("Seguretat i planificació")}</h2><p class="small">${t("Aquesta ruta es va preparar amb el pla gratuït. Torna-la a generar per afegir-hi escapatòries, cobertura, meteo per punts i sol per trams.")}</p><button class="btn sm ac" data-genera>${t("Generar")}</button></div>`;
    let h = "";
    const pl = (R.plansCalc || []).filter(p => p.dia === D), c = R.cob && R.cob[D];
    if (pl.length || c) {
      h += `<div class="card"><h2>🛟 ${t("Escapatòries i cobertura")}</h2>`;
      if (c) h += `<p class="small" style="margin-top:0">${t("Cobertura mòbil estimada: {0}", c.pct + " %")}${c.trams && c.trams.length ? " · " + t("sense cobertura: {0}", c.trams.map(x => x.de + "–" + x.a).join(", ")) : ""}</p>`;
      h += pl.map(p => `<div class="fila nw" style="border-top:1px solid var(--line);padding:6px 0"><span class="codi" style="background:${mapa.colPla(p)};color:#fff">${esc(p.codi)}</span><span class="esp small">${esc(p.nom || "")}<br><span class="xs mut">${p.total ? fmtKm(p.total) + " · +" + Math.round(p.up || 0) + " m · " + fmtDur(p.min || 0) : ""}${p.desdeCodi ? " · " + t("des de {0}", p.desdeCodi) : ""}</span></span><button class="btn sm" data-placentra="${esc(p.codi)}">🎯 ${t("Veure")}</button></div>`).join("");
      h += `</div>`;
    }
    const so = d.sol, W = A.wpts;
    if (so && so.some(Boolean)) h += `<div class="card"><h2>☀️ ${t("Sol, ombra i abric per a cada tram")}</h2>${W.slice(1).map((w, k) => so[k] ? `<p class="small" style="margin:4px 0"><b>${esc(W[k].codi)}→${esc(w.codi)}</b> · ${esc(solar.text(so[k]))}</p>` : "").join("")}</div>`;
    const g = R.guia, pv = g && g.vistes ? Object.entries(g.vistes).filter(([k]) => +k.split("@")[1] === D) : [];
    const te = g && g.entorn ? vistes.textEntorn(g.entorn, []) : "";
    if (pv.length || te) h += `<div class="card"><h2>⛰ ${t("Què veiem")}</h2>${te ? `<p class="small" style="margin-top:0">${esc(te)}</p>` : ""}${pv.map(([k, v]) => `<p class="small"><b>${esc(k.split("@")[0])}</b> · ${esc(vistes.textPanorama(v))}</p>`).join("")}${pv.length ? `<p class="xs mut">${t("Cims d'OpenStreetMap visibles segons el relleu (sense comptar arbres ni boira).")}</p>` : ""}</div>`;
    return h;
  }
  let perfil = null;
  function pinta(el) {
    const A = ANS[D], d = R.dies[D], s = R.resum || motor.resumRuta(R, ANS.filter(Boolean)), m = R.meteoDia;
    if (!A) { el.innerHTML = `<div class="card"><p class="small">${t("La ruta no té cap dia calculat.")}</p></div>`; return; }
    const kpi = (n, v) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`;
    let h = `<h1 class="titol">${esc(R.nom)}</h1>
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)">${kpi(t("Distància"), fmtKm(A.total))}${kpi(t("Desnivell +"), Math.round(A.up) + " m")}${kpi(t("Desnivell −"), Math.round(A.dn) + " m")}${kpi(t("Temps estimat"), fmtDur(A.marxa))}${kpi(t("Alçada màx."), A.max != null ? Math.round(A.max) + " m" : "—")}${kpi(t("Dificultat"), s.esforc != null ? "MIDE " + s.esforc : "—")}</div>
      <div class="card"><div class="g2"><label class="camp">${t("Data")}<input type="date" id="bData" value="${esc(d.data || "")}"></label><label class="camp">${t("Hora de sortida")}<input type="time" id="bHora" value="${esc(d.sortida || "09:00")}"></label></div>
        <p class="small" style="margin:0">${t("Arribada prevista cap a les {0} · posta de sol {1}", fmtHora(A.arribada), fmtHora(A.posta))}${A.arribada > A.posta - 30 ? ` · <b class="warn">${t("arribareu amb poca llum")}</b>` : ""}</p></div>
      <div class="card"><h2>${t("Perfil")}</h2><canvas id="bPerfil" style="width:100%;height:150px"></canvas></div>
      <div class="card"><h2>${t("Meteo del dia")} <span class="dreta"><button class="btn sm ghost" id="bMeteo">${t("Actualitzar")}</button></span></h2>${!m ? `<p class="small mut">${t("Sense dades: prem «Actualitzar» amb cobertura.")}</p>` : m.fora ? `<p class="small mut">${t("La data de la ruta és fora de la previsió (uns 10 dies).")}</p>`
        : `<p class="small" style="margin:0"><b>${t(meteo.WMO[m.codi] || "")}</b> · ${Math.round(m.tmin)}–${Math.round(m.tmax)} °C (${t("sensació {0} °C", Math.round(m.sens))}) · ${t("ratxes {0} km/h", Math.round(m.ratxa))} · ${t("pluja {0} %", Math.round(m.prob))}${m.pluja >= .5 ? " (" + fmtNum(m.pluja, 1) + " mm)" : ""}</p><p class="xs mut" style="margin:4px 0 0">${t("A l'inici de la ruta, en l'horari previst · {0}", m.font)}</p>`}</div>
      <div class="fila" style="gap:6px"><button class="btn ac" data-navega>▶ ${t("Seguir la ruta")}</button><button class="btn" data-ves="mapa">🗺 ${t("Veure al mapa")}</button><button class="btn" data-editatracat="1">✏️ ${t("Editar el traçat")}</button><button class="btn" id="bGpx">⤓ GPX</button><button class="btn ghost" id="bCopia">${t("Còpia de seguretat")}</button></div>
      ${plus(A, d)}
      ${subs.te("generacio") ? `<div class="card" style="margin-top:14px;border-left:5px solid var(--ac)"><h2>⭐ ${t("Amb Guia Pro")}</h2><ul class="small" style="margin:4px 0 8px 18px;padding:0">${["Plans A+ i C, editor de plans i plans amb IA", "Guia d'interpretació, fils conductors i IA que redacta", "Fitxes PDF del client i del guia, punt de trobada, dades comercials i briefing"].map(x => `<li>${t(x)}</li>`).join("")}</ul>
        <button class="btn sm ac" data-plans="1">${t("Veure els plans")}</button></div>`
      : `<div class="card" style="margin-top:14px;border-left:5px solid var(--ac)"><h2>⭐ ${t("Amb Plus")}</h2><ul class="small" style="margin:4px 0 8px 18px;padding:0">${["Rutes il·limitades i mapes sense connexió", "Escapatòries (plans B) automàtiques pels camins i cobertura del 112", "Horari de cada punt, marge de llum i calculadora «de punt a punt»", "Meteo per hores als punts de la ruta i mapa del temps", "Sol, ombra i quina roba portar a cada tram", "Què es veu des dels cims i miradors"].map(x => `<li>${t(x)}</li>`).join("")}</ul>
        <button class="btn sm ac" data-plans="1">${t("Veure els plans")}</button></div>`}`;
    el.innerHTML = h;
    if (!perfil || perfil.cv !== C("bPerfil")) { perfil = Perfil(C("bPerfil"), mm => mapa.marca(mm)); perfil.cv = C("bPerfil"); }
    perfil.posa(A);
    const canvi = async () => { d.data = C("bData").value || d.data; d.sortida = C("bHora").value || d.sortida; R.meteoDia = null; await recalcula(); };
    C("bData").onchange = canvi; C("bHora").onchange = canvi;
    C("bMeteo").onclick = async () => { C("bMeteo").disabled = true; try { await meteoDia(R, true); await desa(); } catch (e) { avis(t("No s'ha pogut actualitzar"), "bad"); } pinta(el); };
    C("bGpx").onclick = exportaGpx; C("bCopia").onclick = () => descarrega(nomArx(R.nom) + ".fita.json", JSON.stringify(R), "application/json");
    if (!m && navigator.onLine) meteoDia(R).then(x => { if (x) { desa(); if (VISTA === "fitxa") pinta(el); } }).catch(() => {});
  }
  return {genera, meteoDia, pinta};
})();
