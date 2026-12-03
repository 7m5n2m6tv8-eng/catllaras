// Fita · mapes de fronts oficials del Met Office (anàlisi i previsió fins a 5 dies, Atlàntic i Europa).
// L'índex no es pot llegir des del navegador (CORS); les imatges sí: es proven les passades recents (00 i 12 UTC) i els passos que existeixen.
"use strict";
const fronts = (() => {
  const BASE = "https://data.consumer-digital.api.metoffice.gov.uk/v1/surface-pressure/colour/", PASSOS = [0, 12, 24, 36, 48, 60, 72, 84, 96, 120];
  let idx = store.get("fronts", null), i = 0, play = null, el = null;
  const url = (run, h) => BASE + run + "/FSXX00T_" + String(h).padStart(2, "0") + ".gif";
  const prova = u => new Promise(ok => { const im = new Image(), tm = setTimeout(() => ok(false), 12000); im.onload = () => { clearTimeout(tm); ok(true); }; im.onerror = () => { clearTimeout(tm); ok(false); }; im.src = u; });
  async function index() {
    if (!navigator.onLine || idx && Date.now() - idx.ts < 30 * 60e3) return idx;
    const r = new Date(); r.setUTCMinutes(0, 0, 0); r.setUTCHours(r.getUTCHours() >= 12 ? 12 : 0);
    for (let k = 0; k < 4; k++) {
      const d = new Date(+r - k * 12 * 3600e3), run = d.toISOString().slice(0, 10) + "T" + String(d.getUTCHours()).padStart(2, "0") + "00";
      if (!(await prova(url(run, 0)))) continue;
      const ok = await Promise.all(PASSOS.map(h => prova(url(run, h))));
      idx = {run: +d, ts: Date.now(), p: PASSOS.filter((h, j) => ok[j]).map(h => ({t: +d + h * 3600e3, h, u: url(run, h)}))};
      store.set("fronts", idx); return idx;
    }
    return idx;
  }
  const txt = f => new Date(f.t).toLocaleString(LOCALE[LANG], {weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit"}) + " · " + (f.h ? t("previsió +{0} h", f.h) : t("anàlisi"));
  function pinta() {
    if (!el) return;
    if (!idx || !idx.p.length) { el.innerHTML = `<p class="small mut">${navigator.onLine ? t("No s'han pogut trobar els mapes de fronts. Torna-ho a provar més tard.") : t("Sense connexió: obre aquesta pestanya amb cobertura abans de sortir.")}</p>`; return; }
    if (i >= idx.p.length) i = 0; const f = idx.p[i];
    el.innerHTML = `<img src="${f.u}" alt="${esc(txt(f))}" id="frImg" style="width:100%;display:block;border-radius:10px;background:#fff">
      <div class="fila nw" style="margin-top:8px"><button class="btn sm" id="frPlay">${play ? "❚❚" : "▶"}</button><input type="range" id="frSl" min="0" max="${idx.p.length - 1}" value="${i}" style="flex:1"><span class="xs num"><b>${esc(txt(f))}</b></span></div>
      <p class="xs mut" style="margin:6px 0 0">${t("Anàlisi i previsió oficials de pressió en superfície i fronts. Passada de les {0}.", new Date(idx.run).toLocaleString(LOCALE[LANG], {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}))} © Crown Copyright, Met Office</p>`;
    C("frImg").onerror = e => { e.target.outerHTML = `<p class="small mut">${esc(t("Aquest mapa no està desat: cal cobertura."))}</p>`; };
    C("frSl").oninput = e => { i = +e.target.value; atura(); pinta(); };
    C("frPlay").onclick = () => { if (play) { atura(); pinta(); return; } play = setInterval(() => { i = (i + 1) % idx.p.length; pinta(); }, 1400); pinta(); };
  }
  function atura() { if (play) { clearInterval(play); play = null; } }
  const ENLLACOS = [["Met Office · " + "surface pressure", "https://www.metoffice.gov.uk/weather/maps-and-charts/surface-pressure"], ["AEMET · mapa de frentes", "https://www.aemet.es/es/eltiempo/prediccion/mapa_frentes"], ["DWD · Europakarten", "https://www.dwd.de/DE/leistungen/hobbymet_wk_europa/hobbyeuropakarten.html"]];
  async function mostra(contenidor) {
    // en ús professional les imatges del Met Office no es poden incrustar (drets de la Corona): enllaços als mapes oficials
    if (!metno.personal()) { contenidor.innerHTML = `<p class="small" style="margin-top:0">${t("Anàlisi i previsió oficials de fronts als serveis meteorològics (s'obren al navegador):")}</p><div class="fila">${ENLLACOS.map(([n, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join("")}</div><p class="xs mut" style="margin:6px 0 0">${t("En mode personal es poden veure aquí dins (Ajustos → Dades i llicències).")}</p>`; return; }
    el = contenidor; pinta(); await index(); pinta(); if (idx) idx.p.forEach(x => { const im = new Image(); im.src = x.u; }); } // queden a la memòria cau
  return {mostra, atura};
})();
