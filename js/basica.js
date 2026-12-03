// Fita · vista bàsica (plans Gratis i Plus), a l'estil de Wikiloc o Mapy:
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
      <div class="fila" style="gap:6px"><button class="btn ac" data-ves="ara">▶ ${t("Seguir la ruta")}</button><button class="btn" data-ves="mapa">🗺 ${t("Veure al mapa")}</button><button class="btn" data-editatracat="1">✏️ ${t("Editar el traçat")}</button><button class="btn" id="bGpx">⤓ GPX</button><button class="btn ghost" id="bCopia">${t("Còpia de seguretat")}</button></div>
      <div class="card" style="margin-top:14px;border-left:5px solid var(--ac)"><h2>⭐ ${t("Amb Guia Pro")}</h2><ul class="small" style="margin:4px 0 8px 18px;padding:0">${["Horari MIDE, hores límit i punts de decisió", "Plans B, A+ i C (automàtics, dibuixats o amb IA)", "Meteo per punts, mapa del temps i cobertura del 112", "Guia d'interpretació, fils conductors i IA que redacta", "Fitxes PDF del client i del guia, dades comercials i briefing"].map(x => `<li>${t(x)}</li>`).join("")}</ul>
        <button class="btn sm ac" data-plans="1">${t("Veure els plans")}</button></div>`;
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
