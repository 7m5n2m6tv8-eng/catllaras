// Fita · sol, ombra i abric per trams.
// Per a cada tram, a l'hora de pas prevista: posició del sol (algorisme NOAA), orientació i pendent del vessant (model del terreny)
// i ombra del relleu (es mira el terreny en la direcció del sol fins a 5 km). Amb la sensació tèrmica de la previsió
// (o el clima habitual si no n'hi ha), l'esforç (pujada o baixada) i el sol, es proposa quina capa portar.
"use strict";
const solar = (() => {
  // posició del sol: elevació i azimut (graus, 0 = nord) per a un instant i un lloc
  function posicio(data, lat, lon) {
    const d = data, N = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1;
    const h = d.getUTCHours() + d.getUTCMinutes() / 60, g = 2 * Math.PI / 365 * (N - 1 + (h - 12) / 24);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const tst = h * 60 + eq + 4 * lon, ha = (tst / 4 - 180) * RAD, la = lat * RAD;
    const cz = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha), zen = Math.acos(Math.max(-1, Math.min(1, cz)));
    let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(la) * Math.cos(zen) - Math.sin(dec)) / (Math.cos(la) * Math.sin(zen))))) / RAD;
    az = ha > 0 ? (az + 180) % 360 : (540 - az) % 360;
    return {elev: 90 - zen / RAD, az};
  }
  // el relleu tapa el sol? (angle del terreny en la direcció del sol més alt que el sol)
  async function ombraRelleu(lat, lon, z0, s) {
    if (s.elev <= 0) return true;
    for (const dist of [150, 400, 900, 1800, 3000, 5000]) {
      const dl = dist * Math.cos(s.az * RAD) / 110540, dn = dist * Math.sin(s.az * RAD) / (111320 * Math.cos(lat * RAD));
      const z = await dem.cota(lat + dl, lon + dn); if (z == null) continue;
      if (Math.atan2(z - z0, dist) / RAD > s.elev) return true;
    }
    return false;
  }
  // data local (data ISO + minuts locals) → Date
  const instant = (iso, min) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, Math.floor(min / 60), Math.round(min % 60)); };
  // capa recomanada segons la temperatura "efectiva" (sensació + sol + esforç)
  function capa(ef) {
    return ef >= 20 ? {k: 1, t: "Samarreta"} : ef >= 14 ? {k: 2, t: "Samarreta i màniga llarga a mà"} : ef >= 8 ? {k: 3, t: "Màniga llarga o folre fi"} : ef >= 3 ? {k: 4, t: "Folre polar"} : ef >= -3 ? {k: 5, t: "Folre i jaqueta tallavent"} : {k: 6, t: "Jaqueta, guants i gorro"};
  }
  // càlcul per a tots els trams d'un dia
  async function calcula(ruta, an, d) {
    const iso = ruta.dies[d].data || isoAvui(), M = typeof meteo !== "undefined" ? meteo.dades(ruta.id) : null, cl = ruta.guia && ruta.guia.clima, out = [];
    for (let i = 0; i < an.trams.length; i++) {
      const tr = an.trams[i], a = an.wpts[i], b = an.wpts[i + 1]; if (!a || !b) { out.push(null); continue; }
      const n = Math.max(3, Math.min(8, Math.round(tr.dist / 300))); let sol = 0, mostres = 0, zMitja = 0;
      for (let k = 0; k < n; k++) {
        const f = (k + .5) / n, p = motor.puntA(an.pts, a.m + (b.m - a.m) * f), mn = tr.tPas + tr.min * f, s = posicio(instant(iso, mn), p[0], p[1]);
        const v = await dem.vessant(p[0], p[1]), z0 = p[2] ?? (await dem.cota(p[0], p[1])) ?? 0; zMitja += z0; mostres++;
        if (s.elev <= 1) continue;
        // incidència sobre el vessant (pla si el pendent és petit)
        const pend = v ? Math.atan(v.pend / 100) : 0, asp = v ? v.aspecte * RAD : 0;
        const inc = Math.cos(pend) * Math.sin(s.elev * RAD) + Math.sin(pend) * Math.cos(s.elev * RAD) * Math.cos(s.az * RAD - asp);
        if (inc <= .05) continue;
        if (await ombraRelleu(p[0], p[1], z0 + 2, s)) continue;
        sol++;
      }
      const pct = mostres ? Math.round(sol / mostres * 100) : 0, alt = zMitja / (mostres || 1), mig = tr.tPas + tr.min / 2;
      // sensació tèrmica: previsió a l'hora i alçada del tram; si no, clima habitual corregit per l'alçada
      let at = null, font = "";
      if (M && M.dies && M.dies[d]) { const h = M.dies[d].h[0], ix = meteo.idx(h, iso, mig), v = meteo.a(M, d, ix, alt); if (v && v.at != null) { at = v.at; font = "previsió"; } }
      if (at == null && cl) { const tm = cl.tmin + (cl.tmax - cl.tmin) * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (mig / 60 - 6) / 14)))); at = tm - .0065 * (alt - (cl.cota || alt)); font = "clima"; }
      const esforc = tr.up > tr.dn * 1.5 && tr.up / Math.max(.1, tr.dist / 1000) > 60 ? 5 : tr.dn > tr.up * 1.5 ? -1 : 2;
      const ef = at == null ? null : at + esforc + (pct >= 60 ? 4 : pct >= 30 ? 2 : -1);
      out.push({sol: pct, at: at == null ? null : Math.round(at), font, capa: ef == null ? null : capa(ef)});
    }
    return out;
  }
  async function calculaRuta(ruta, ans) { for (const [d, an] of ans.entries()) if (an) { try { ruta.dies[d].sol = await calcula(ruta, an, d); ruta.dies[d].solTs = Date.now(); } catch (e) {} } }
  // text curt per a un tram
  const text = s => !s ? "" : `${s.sol >= 60 ? "☀" : s.sol >= 25 ? "⛅" : "🌥"} ${t("sol {0} %", s.sol)}${s.capa ? " · " + t(s.capa.t) : ""}${s.at != null ? " (" + t("sensació {0} °C", s.at) + ")" : ""}`;
  return {posicio, calcula, calculaRuta, text, capa};
})();
