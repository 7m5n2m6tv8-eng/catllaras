// Fita · proveïdors meteorològics aptes per a ús comercial (gratuïts):
// - MET Norway (api.met.no, Locationforecast 2.0, CC BY 4.0): previsió per punts i per al mapa del temps.
// - NASA POWER (domini públic): clima habitual (mitjanes de 8 anys) per a la guia.
// Open-Meteo només es fa servir si l'usuari posa la seva clau comercial (Ajustos), amb el servidor de clients.
"use strict";
const metno = (() => {
  // ús de les dades: "pro" (amb clients, per defecte: només serveis que permeten ús comercial) o "personal" (sense ànim de lucre)
  const us = () => store.get("usDades", "pro"), personal = () => us() === "personal";
  const omClau = () => (store.get("omClau", "") || "").trim();
  const ambOpenMeteo = () => !!omClau() || personal();
  // Open-Meteo: amb clau comercial, servidor de clients; en mode personal, el gratuït
  const omBase = sub => `https://${omClau() ? "customer-" : ""}${sub}.open-meteo.com/v1/`, omQ = () => omClau() ? "&apikey=" + encodeURIComponent(omClau()) : "";
  // ---------- MET Norway ----------
  const CACHE = new Map();
  async function punt(lat, lon, alt) {
    const u = `https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}${alt != null ? "&altitude=" + Math.round(alt) : ""}`;
    if (CACHE.has(u) && Date.now() - CACHE.get(u).ts < 3 * 3600e3) return CACHE.get(u).j; // el servei demana guardar-ho com a mínim 3 h
    const r = await fetchT(u, 30000); if (!r.ok) throw new Error("MET Norway " + r.status);
    const j = await r.json(); CACHE.set(u, {ts: Date.now(), j}); return j;
  }
  // símbols de MET Norway → codis WMO que fa servir Fita
  function wmo(sym) {
    const s = (sym || "").replace(/_(day|night|polartwilight)$/, "");
    if (/thunder/.test(s)) return 95; if (s === "clearsky") return 0; if (s === "fair") return 1; if (s === "partlycloudy") return 2; if (s === "cloudy") return 3; if (s === "fog") return 45;
    if (/sleet/.test(s)) return /heavy/.test(s) ? 67 : 66;
    if (/snowshowers/.test(s)) return /heavy/.test(s) ? 86 : 85; if (/snow/.test(s)) return /heavy/.test(s) ? 75 : /light/.test(s) ? 71 : 73;
    if (/rainshowers/.test(s)) return /heavy/.test(s) ? 82 : 80; if (/rain/.test(s)) return /heavy/.test(s) ? 65 : /light/.test(s) ? 61 : 63;
    return 3;
  }
  const isoLocal = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" + pad2(d.getHours()) + ":00";
  // sensació tèrmica (refredament pel vent; amb calor, la temperatura)
  const sensacio = (tc, kmh) => tc <= 10 && kmh > 4.8 ? 13.12 + .6215 * tc - 11.37 * kmh ** .16 + .3965 * tc * kmh ** .16 : tc;
  // sèrie horària amb el mateix format que Open-Meteo (hourly), a partir de la resposta de MET Norway
  function horari(j, alt) {
    const S = j.properties.timeseries, h = {time: [], temperature_2m: [], apparent_temperature: [], precipitation: [], precipitation_probability: [], snowfall: [], weather_code: [], cloud_cover: [],
      wind_speed_10m: [], wind_gusts_10m: [], wind_direction_10m: [], freezing_level_height: [], visibility: [], pressure_msl: []};
    for (let i = 0; i < S.length; i++) {
      const e = S[i], d = e.data.instant.details, n1 = e.data.next_1_hours, n6 = e.data.next_6_hours, t0 = new Date(e.time), seg = i + 1 < S.length ? (new Date(S[i + 1].time) - t0) / 3600e3 : 1;
      const blocs = Math.max(1, Math.min(6, Math.round(seg))), bloc = n1 && blocs === 1 ? n1 : n6 || n1, pr = bloc ? (bloc.details.precipitation_amount || 0) / (bloc === n6 ? 6 : 1) : 0, prob = bloc && bloc.details.probability_of_precipitation;
      const sym = bloc && bloc.summary && bloc.summary.symbol_code, code = wmo(sym), ws = (d.wind_speed || 0) * 3.6, wg = d.wind_speed_of_gust != null ? d.wind_speed_of_gust * 3.6 : ws * 1.5, tc = d.air_temperature;
      for (let k = 0; k < blocs; k++) {
        const tk = new Date(t0.getTime() + k * 3600e3);
        h.time.push(isoLocal(tk)); h.temperature_2m.push(tc); h.apparent_temperature.push(Math.round(sensacio(tc, ws) * 10) / 10); h.precipitation.push(Math.round(pr * 10) / 10);
        h.precipitation_probability.push(prob != null ? prob : pr > .2 ? 60 : pr > 0 ? 30 : 5); h.snowfall.push(/snow|sleet/.test(sym || "") ? Math.round(pr * .7 * 10) / 10 : 0); h.weather_code.push(code);
        h.cloud_cover.push(d.cloud_area_fraction); h.wind_speed_10m.push(Math.round(ws)); h.wind_gusts_10m.push(Math.round(wg)); h.wind_direction_10m.push(d.wind_from_direction);
        h.freezing_level_height.push(alt != null && tc != null ? Math.round(alt + tc / .0065) : null); // estimada amb el gradient tèrmic estàndard
        h.visibility.push(d.fog_area_fraction != null && d.fog_area_fraction > 50 ? 150 : 20000); h.pressure_msl.push(d.air_pressure_at_sea_level);
      }
    }
    return h;
  }
  async function horariPunt(lat, lon, alt) { return horari(await punt(lat, lon, alt), alt); }
  // diversos punts amb poques connexions alhora (bon ús del servei)
  async function molts(llista, fes, conc = 6, onPas) { const out = new Array(llista.length); let i = 0, fets = 0; const w = async () => { while (i < llista.length) { const k = i++; try { out[k] = await fes(llista[k]); } catch (e) { out[k] = null; } onPas && onPas(++fets, llista.length); } }; await Promise.all(Array.from({length: conc}, w)); return out; }
  // ---------- NASA POWER: clima habitual en aquestes dates ----------
  async function clima(lat, lon, ele, iso) {
    const [, m, d] = iso.split("-").map(Number), any = new Date().getFullYear() - 1;
    const r = await fetchT(`https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR,WS10M_MAX&community=AG&longitude=${lon.toFixed(3)}&latitude=${lat.toFixed(3)}&start=${any - 7}0101&end=${any}1231&format=JSON`, 60000);
    if (!r.ok) throw new Error("NASA POWER " + r.status);
    const j = await r.json(), P = j.properties.parameter, zc = j.geometry.coordinates[2], corr = ele != null && zc != null ? -.0065 * (ele - zc) : 0; // la cel·la de 0,5° té una altitud mitjana: es corregeix
    const dies = Object.keys(P.T2M_MAX).filter(k => { const mm = +k.slice(4, 6), dy = +k.slice(6, 8), dif = Math.abs((Date.UTC(2001, mm - 1, dy) - Date.UTC(2001, m - 1, d)) / 864e5); return Math.min(dif, 365 - dif) <= 4 && P.T2M_MAX[k] > -900; });
    if (!dies.length) return null;
    const mit = k => dies.reduce((s, x) => s + P[k][x], 0) / dies.length, frac = f => dies.filter(f).length / dies.length * 100;
    return {tmax: mit("T2M_MAX") + corr, tmin: mit("T2M_MIN") + corr, pluja: frac(x => P.PRECTOTCORR[x] > 1), neu: frac(x => P.PRECTOTCORR[x] > 1 && P.T2M_MAX[x] + corr < 1), ratxa: mit("WS10M_MAX") * 3.6 * 1.4, forts: frac(x => P.WS10M_MAX[x] * 3.6 * 1.4 > 60), anys: 8, cota: Math.round(ele || 0), font: "NASA POWER"};
  }
  return {ambOpenMeteo, omBase, omQ, omClau, us, personal, punt, horari, horariPunt, molts, clima, wmo};
})();
