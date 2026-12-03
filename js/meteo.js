// Fita · meteo de la ruta: MET Norway (gratuït, també per a ús comercial) o Open-Meteo amb clau comercial.
// Com els planificadors de Windy o Meteoblue: previsió a l'hora de pas de cada punt, interpolada per altitud
// entre tres punts de la ruta (inici, punt més alt i final), meteograma del dia i comparació de quatre models
// al punt més alt per saber si la previsió és fiable. Els llindars de la fitxa disparen els avisos.
"use strict";
const meteo = (() => {
  const VARS = "temperature_2m,apparent_temperature,precipitation,precipitation_probability,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,freezing_level_height,visibility";
  const MODELS = [["ecmwf_ifs025", "ECMWF"], ["icon_seamless", "ICON (DWD)"], ["gfs_seamless", "GFS (NOAA)"], ["meteofrance_seamless", "Météo-France"]];
  const WMO = {0: "Serè", 1: "Gairebé serè", 2: "Mig ennuvolat", 3: "Cobert", 45: "Boira", 48: "Boira gebradora", 51: "Plugim feble", 53: "Plugim", 55: "Plugim intens", 56: "Plugim gelant", 57: "Plugim gelant",
    61: "Pluja feble", 63: "Pluja", 65: "Pluja forta", 66: "Pluja gelant", 67: "Pluja gelant", 71: "Neu feble", 73: "Neu", 75: "Neu forta", 77: "Neu granulada", 80: "Ruixats", 81: "Ruixats", 82: "Ruixats forts",
    85: "Ruixats de neu", 86: "Ruixats de neu forts", 95: "Tempesta", 96: "Tempesta i calamarsa", 99: "Tempesta i calamarsa"};
  const LL_DEF = {vent: 50, ratxa: 70, pluja3h: 10, probPluja: 60, fred: -5, cotaZero: null, visib: 200};
  const clau = id => "meteo_" + id;
  const dades = id => store.get(clau(id), null);
  const edat = d => d ? Math.round((Date.now() - d.ts) / 60000) : null;
  const edatTxt = d => { const m = edat(d); if (m == null) return t("sense dades"); return m < 60 ? t("fa {0} min", m) : m < 2880 ? t("fa {0} h", Math.round(m / 60)) : t("fa {0} dies", Math.round(m / 1440)); };
  function puntsRef(an) { const p = an.pts, i = an.iMax || Math.floor(p.length / 2); return [p[0], p[i], p[p.length - 1]].map((q, k) => ({lat: q[0], lon: q[1], e: Math.round(q[2] ?? 0), nom: ["Inici", "Punt més alt", "Final"][k]})); }

  async function carrega(ruta, ans) {
    if (!navigator.onLine) throw new Error("Sense cobertura");
    const refs = ans.map(puntsRef), totsP = refs.flat();
    // sense clau comercial d'Open-Meteo: MET Norway (gratuït també per a ús comercial), un punt rere l'altre
    if (!metno.ambOpenMeteo()) {
      const hs = await metno.molts(totsP, p => metno.horariPunt(p.lat, p.lon, p.e), 3);
      if (hs.every(x => !x)) throw new Error("MET Norway");
      const ple = hs.find(Boolean), H = hs.map(x => x || ple);
      const d = {ts: Date.now(), dies: refs.map((rf, k) => ({refs: rf, h: rf.map((_, n) => H[k * 3 + n])})), mm: null, font: "MET Norway (CC BY 4.0)"};
      store.set(clau(ruta.id), d); return d;
    }
    const u = `${metno.omBase("api")}forecast?${metno.omQ().slice(1)}&latitude=${totsP.map(p => p.lat.toFixed(4)).join(",")}&longitude=${totsP.map(p => p.lon.toFixed(4)).join(",")}&elevation=${totsP.map(p => p.e).join(",")}&hourly=${VARS}&daily=sunrise,sunset&timezone=auto&forecast_days=16`;
    const r = await fetchT(u, 30000); if (!r.ok) throw new Error("Open-Meteo " + r.status);
    let j = await r.json(); j = Array.isArray(j) ? j : [j];
    // multimodel al punt més alt del primer dia
    let mm = null;
    try {
      const a = refs[0][1], um = `${metno.omBase("api")}forecast?${metno.omQ().slice(1)}&latitude=${a.lat.toFixed(4)}&longitude=${a.lon.toFixed(4)}&elevation=${a.e}&hourly=temperature_2m,wind_gusts_10m,precipitation&models=${MODELS.map(m => m[0]).join(",")}&timezone=auto&forecast_days=10`;
      const rm = await fetchT(um, 30000); if (rm.ok) mm = (await rm.json()).hourly;
    } catch (e) {}
    const d = {ts: Date.now(), dies: refs.map((rf, k) => ({refs: rf, h: rf.map((_, n) => j[k * 3 + n].hourly)})), mm, font: "Open-Meteo (CC BY 4.0)"};
    store.set(clau(ruta.id), d) || store.set(clau(ruta.id), {...d, mm: null});
    return d;
  }
  // índex horari d'una data i una hora (minuts locals)
  function idx(h, iso, min) { const hh = Math.max(0, Math.min(23, Math.round(min / 60))); return h.time.indexOf(iso + "T" + pad2(hh) + ":00"); }
  // valors interpolats per altitud
  function a(D, d, i, alt) {
    const dd = D.dies[d]; if (!dd || i < 0) return null;
    const ord = dd.refs.map((r, k) => ({e: r.e, k})).sort((x, y) => x.e - y.e);
    let lo = ord[0], hi = ord[ord.length - 1]; for (let n = 0; n < ord.length - 1; n++) if (alt >= ord[n].e && alt <= ord[n + 1].e) { lo = ord[n]; hi = ord[n + 1]; }
    const f = hi.e === lo.e ? 0 : Math.max(0, Math.min(1, (alt - lo.e) / (hi.e - lo.e)));
    const g = k => { const x = dd.h[lo.k][k][i], y = dd.h[hi.k][k][i]; return x == null || y == null ? (x ?? y) : x + (y - x) * f; };
    const pr = f < .5 ? lo.k : hi.k;
    return {t: g("temperature_2m"), at: g("apparent_temperature"), ws: g("wind_speed_10m"), wg: g("wind_gusts_10m"), wd: dd.h[pr].wind_direction_10m[i], pp: g("precipitation_probability"), pr: g("precipitation"),
      sn: g("snowfall"), cc: g("cloud_cover"), code: dd.h[pr].weather_code[i], fz: g("freezing_level_height"), vis: g("visibility")};
  }
  function avisos(v, cota, LL) {
    const o = []; if (!v) return o;
    if (v.ws > LL.vent) o.push(["bad", t("vent {0} km/h", Math.round(v.ws)), "vent"]);
    if (v.wg > LL.ratxa) o.push(["bad", t("ratxes {0} km/h", Math.round(v.wg)), "vent"]); else if (v.wg > LL.ratxa * .8) o.push(["warn", t("ratxes {0} km/h", Math.round(v.wg)), "vent"]);
    if (v.code >= 95) o.push(["bad", t("tempesta"), "tempesta"]); if (v.sn > 0.2) o.push(["warn", t("neu"), "neu"]); if (v.pp >= LL.probPluja && v.pr >= .5) o.push(["warn", t("pluja {0} %", Math.round(v.pp)), "pluja"]);
    if (v.fz != null && v.fz < cota + 100) o.push(["warn", t("glaç possible (0 °C a {0} m)", Math.round(v.fz)), "glac"]); if (v.at < LL.fred) o.push(["warn", t("sensació {0} °C", Math.round(v.at)), "fredor"]);
    if (v.vis != null && v.vis < LL.visib) o.push(["warn", t("boira (visibilitat {0} m)", Math.round(v.vis)), "boira"]);
    return o;
  }
  // previsió a cada punt a l'hora de pas
  function perPunts(ruta, an, d) {
    const D = dades(ruta.id); if (!D || !D.dies[d]) return null;
    const iso = ruta.dies[d].data, h = D.dies[d].h[0], LL = {...LL_DEF, ...(ruta.fitxa && ruta.fitxa.llindarsMeteo || {})};
    return an.wpts.map(w => { const i = idx(h, iso, w.t), v = a(D, d, i, w.ele ?? 0); return {w, v, av: avisos(v, w.ele ?? 0, LL), hi: i >= 0}; });
  }
  // fiabilitat: dispersió entre models a les hores de la ruta
  function fiabilitat(ruta, an) {
    const D = dades(ruta.id); if (!D || !D.mm) return null; const mm = D.mm, iso = ruta.dies[0].data, t = mm.time;
    const hs = []; for (let m = an.sortida; m <= an.arribada; m += 60) { const i = t.indexOf(iso + "T" + pad2(Math.min(23, Math.round(m / 60))) + ":00"); if (i >= 0) hs.push(i); }
    if (!hs.length) return null;
    const rang = k => { let s = 0, n = 0; for (const i of hs) { const v = MODELS.map(m => mm[k + "_" + m[0]] && mm[k + "_" + m[0]][i]).filter(x => x != null); if (v.length > 1) { s += Math.max(...v) - Math.min(...v); n++; } } return n ? s / n : null; };
    const dt = rang("temperature_2m"), dw = rang("wind_gusts_10m"), dp = rang("precipitation");
    const nivell = (dt != null && dt < 2.5 && dw < 15 && dp < 1) ? "alta" : (dt != null && dt < 5 && dw < 30 && dp < 3) ? "mitjana" : "baixa";
    return {dt, dw, dp, nivell, models: MODELS.filter(m => mm["temperature_2m_" + m[0]]).map(m => m[1])};
  }
  // meteograma del dia de la ruta (al punt més alt) en canvas
  function meteograma(cv, ruta, an, d) {
    const D = dades(ruta.id), c = cv.getContext("2d"), r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1, W = r.width, H = r.height;
    cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
    if (!D || !D.dies[d]) { c.fillStyle = css("--mut"); c.font = "13px system-ui"; c.textAlign = "center"; c.fillText(t("Sense previsió: prem «Actualitzar» amb cobertura."), W / 2, H / 2); return; }
    const iso = ruta.dies[d].data, h = D.dies[d].h[1], i0 = h.time.indexOf(iso + "T05:00"), i1 = i0 + 17;
    if (i0 < 0) { c.fillStyle = css("--mut"); c.font = "13px system-ui"; c.textAlign = "center"; c.fillText(t("La data de la ruta és fora de la previsió (uns 10 dies)."), W / 2, H / 2); return; }
    const L = 34, Rr = 34, T = 10, B = 22, iw = W - L - Rr, ih = H - T - B, X = i => L + (i - i0) / (i1 - i0) * iw;
    const ts = [], gs = []; for (let i = i0; i <= i1; i++) { ts.push(h.temperature_2m[i]); gs.push(h.wind_gusts_10m[i]); }
    const tlo = Math.floor(Math.min(...ts) - 2), thi = Math.ceil(Math.max(...ts) + 2), gmax = Math.max(60, ...gs) * 1.1, YT = v => T + (1 - (v - tlo) / (thi - tlo)) * ih, YG = v => T + (1 - v / gmax) * ih;
    // finestra de la ruta
    const xa = L + (an.sortida / 60 - 5) / 17 * iw, xb = L + (an.arribada / 60 - 5) / 17 * iw; c.fillStyle = "rgba(46,157,87,.12)"; c.fillRect(xa, T, xb - xa, ih);
    // núvols (banda superior) i pluja (barres)
    for (let i = i0; i <= i1; i++) {
      const x = X(i), bw = iw / 17 * .7, cc = h.cloud_cover[i] / 100; c.fillStyle = `rgba(120,130,150,${cc * .55})`; c.fillRect(x - bw / 2, T, bw, 8);
      const p = h.precipitation[i]; if (p > 0) { const ph = Math.min(ih * .6, p * 18); c.fillStyle = h.snowfall[i] > 0 ? "rgba(147,197,253,.95)" : "rgba(37,99,235,.7)"; c.fillRect(x - bw / 2, T + ih - ph, bw, ph); }
      if (h.weather_code[i] >= 95) { c.fillStyle = "#f59e0b"; c.font = "12px system-ui"; c.textAlign = "center"; c.fillText("⚡", x, T + 22); }
    }
    // ratxes
    c.beginPath(); for (let i = i0; i <= i1; i++) { const y = YG(h.wind_gusts_10m[i]); i === i0 ? c.moveTo(X(i), y) : c.lineTo(X(i), y); } c.strokeStyle = "#8b5cf6"; c.lineWidth = 2; c.setLineDash([5, 3]); c.stroke(); c.setLineDash([]);
    // temperatura
    c.beginPath(); for (let i = i0; i <= i1; i++) { const y = YT(h.temperature_2m[i]); i === i0 ? c.moveTo(X(i), y) : c.lineTo(X(i), y); } c.strokeStyle = "#dc2626"; c.lineWidth = 2.5; c.stroke();
    if (tlo < 0 && thi > 0) { c.strokeStyle = "rgba(59,130,246,.5)"; c.lineWidth = 1; c.beginPath(); c.moveTo(L, YT(0)); c.lineTo(W - Rr, YT(0)); c.stroke(); }
    // eixos
    c.fillStyle = css("--mut"); c.font = "11px system-ui"; c.textAlign = "center"; c.textBaseline = "top";
    for (let i = i0; i <= i1; i += 3) c.fillText(h.time[i].slice(11, 13) + "h", X(i), H - B + 5);
    c.textBaseline = "middle"; c.textAlign = "right"; c.fillStyle = "#dc2626"; c.fillText(thi + "°", L - 4, YT(thi)); c.fillText(tlo + "°", L - 4, YT(tlo));
    c.textAlign = "left"; c.fillStyle = "#8b5cf6"; c.fillText(Math.round(gmax) + "", W - Rr + 4, YG(gmax) + 6); c.fillText("km/h", W - Rr + 2, YG(gmax) + 18);
  }
  const enllacos = (lat, lon) => [
    ["Windy", `https://www.windy.com/${lat.toFixed(3)}/${lon.toFixed(3)}?${lat.toFixed(3)},${lon.toFixed(3)},11`],
    ["Meteoblue", `https://www.meteoblue.com/ca/temps/setmana/${Math.abs(lat).toFixed(3)}${lat >= 0 ? "N" : "S"}${Math.abs(lon).toFixed(3)}${lon >= 0 ? "E" : "W"}`],
    ["Meteocat", "https://www.meteo.cat/prediccio/muntanya"],
    ["AEMET muntanya", "https://www.aemet.es/es/eltiempo/prediccion/montana"],
    ["AEMET avisos", "https://www.aemet.es/es/eltiempo/prediccion/avisos"],
    ["Mountain-forecast", `https://www.mountain-forecast.com/`]];
  // resum curt per a l'assistent i per a la fitxa
  function resum(ruta, an, d) {
    const D = dades(ruta.id), pp = perPunts(ruta, an, d); if (!D || !pp) return t("Sense previsió desada.");
    const vals = pp.filter(x => x.v); if (!vals.length) return t("Previsió desada {0}, però la data de la ruta és fora de l'abast (16 dies).", edatTxt(D));
    const tmin = Math.min(...vals.map(x => x.v.at)), gmax = Math.max(...vals.map(x => x.v.wg)), pmax = Math.max(...vals.map(x => x.v.pp ?? 0)), av = [...new Set(vals.flatMap(x => x.av.map(a => t(a[2]))))];
    const cel = [...new Set(vals.map(x => WMO[x.v.code]).filter(Boolean).map(x => t(x)))].slice(0, 3).join(", ");
    return t("{5} ({0}): {1}; sensació mínima {2} °C, ratxa màxima {3} km/h, pluja màx. {4} %.", edatTxt(D), cel, Math.round(tmin), Math.round(gmax), Math.round(pmax), (D.font || "Open-Meteo").split(" (")[0]) + " " + (av.length ? t("Avisos") + ": " + av.join(", ") + "." : t("Cap llindar superat."));
  }
  return {carrega, dades, edat, edatTxt, perPunts, fiabilitat, meteograma, enllacos, resum, WMO, LL_DEF, a, idx};
})();
