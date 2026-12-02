// Fita · seguiment en ruta: GPS sobre el track, hora d'arribada a cada punt i al final, retard respecte al pla,
// alarma de fora de ruta (vibració i so), arribades marcades soles a menys de 40 m del punt, gravació de l'activitat
// real (km, desnivell, temps en moviment, VAM) i exportació en GPX amb l'hora real a cada punt. Pantalla sempre encesa.
"use strict";
const seguiment = (() => {
  let watchId = null, gps = null, lastM = null, sim = null, onCanvi = () => {}, wake = null, wakeOn = false;
  let alarma = store.get("alarma", true), foraN = 0, darreraAlarma = 0;
  let clauR = null, marques = {}, rastre = [], gravant = false;
  const arrel = (rid, d) => rid + ":" + d;
  function obreRuta(rid, d) {
    clauR = arrel(rid, d);
    marques = store.get("marques_" + clauR, {});
    rastre = store.get("rastre_" + clauR, []);
    gravant = store.get("gravant_" + clauR, false) && rastre.length > 0;
    lastM = null;
  }
  const desa = () => { if (!clauR) return; store.set("marques_" + clauR, marques); if (!store.set("rastre_" + clauR, rastre)) avis("Memòria plena: el rastre no es desa", "warn"); store.set("gravant_" + clauR, gravant); };
  const ara = () => sim !== null ? sim : (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; })();

  function engega() {
    engegaBruixola();
    if (!("geolocation" in navigator)) { avis("Aquest navegador no dona GPS", "bad"); return; }
    if (watchId !== null) return;
    watchId = navigator.geolocation.watchPosition(p => {
      const c = p.coords; gps = {lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, hdg: c.heading, spd: c.speed, t: Date.now()};
      if (gravant) grava(gps);
      store.set("darreraPos", {lat: gps.lat, lon: gps.lon, acc: gps.acc, t: gps.t});
      store.set("gpsProvat", true);
      onCanvi("gps");
    }, e => { onCanvi("gpsErr", e.code === 1 ? "Permís de localització denegat: activa'l al navegador." : "Sense senyal GPS"); }, {enableHighAccuracy: true, maximumAge: 4000, timeout: 30000});
    onCanvi("gps");
  }
  function atura() { if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null; gps = null; onCanvi("gps"); }
  function grava(p) {
    const u = rastre[rastre.length - 1];
    if (u && hav(u[0], u[1], p.lat, p.lon) < Math.max(5, Math.min(25, p.acc / 2))) return;
    if (p.acc > 60) return;
    rastre.push([+p.lat.toFixed(6), +p.lon.toFixed(6), p.alt != null ? Math.round(p.alt) : null, 0, p.t]);
    if (rastre.length % 5 === 0) desa();
  }
  function estadistiques() {
    if (rastre.length < 2) return null;
    let d = 0, mov = 0, up = 0, ref = null;
    for (let i = 1; i < rastre.length; i++) {
      const a = rastre[i - 1], b = rastre[i], s = hav(a[0], a[1], b[0], b[1]), dt = (b[4] - a[4]) / 1000; d += s; if (dt > 0 && s / dt > .35 && dt < 300) mov += dt;
      if (b[2] != null) { if (ref == null) ref = b[2]; else if (b[2] - ref >= 4) { up += b[2] - ref; ref = b[2]; } else if (ref - b[2] >= 4) ref = b[2]; }
    }
    const tot = (rastre[rastre.length - 1][4] - rastre[0][4]) / 60000;
    return {dist: d, temps: tot, mov: mov / 60, up, vel: mov ? d / mov * 3.6 : 0, vam: mov ? up / (mov / 3600) : 0};
  }
  // posició sobre el pla: GPS a menys de 300 m del track, o la darrera arribada marcada
  function planA(an, m) { const w = an.wpts; for (let i = 0; i < w.length - 1; i++) if (m >= w[i].m && m <= w[i + 1].m) { const f = (m - w[i].m) / Math.max(1, w[i + 1].m - w[i].m); return w[i].dep + (w[i + 1].t - w[i].dep) * f; } return m < w[0].m ? w[0].t : w[w.length - 1].t; }
  function calcula(an) {
    const n = ara(), out = {ara: n, gps, gravant, alarma, stats: estadistiques()};
    // arribades automàtiques
    if (gps && gps.acc < 50) for (const w of an.wpts) if (marques[w.id] === undefined && hav(gps.lat, gps.lon, w.lat, w.lon) < 40) { if (!w.virtual || w === an.wpts[0] || w === an.wpts[an.wpts.length - 1]) { marques[w.id] = Math.round(n); desa(); } }
    let pr = null;
    if (gps) { const s = motor.projecta(an.pts, gps.lat, gps.lon, lastM); if (s && s.dist < 300) { lastM = s.m; pr = {m: s.m, src: "gps", dist: s.dist}; } else if (s) out.dist = s.dist; }
    if (!pr) { let last = null; for (const w of an.wpts) if (marques[w.id] !== undefined) last = w; if (last) pr = {m: last.m, src: "marca", w: last}; }
    if (!pr) return out;
    out.m = pr.m; out.src = pr.src; if (pr.dist != null) out.dist = pr.dist;
    const base = pr.src === "marca" ? marques[pr.w.id] : n, pla = planA(an, pr.m);
    out.retard = pr.src === "marca" ? marques[pr.w.id] - pr.w.t : n - pla;
    const nxt = an.wpts.find(w => w.m > pr.m + 25), fi = an.wpts[an.wpts.length - 1];
    if (nxt) out.next = {w: nxt, dist: nxt.m - pr.m, eta: base + Math.max(0, nxt.t - pla)};
    out.fi = {w: fi, dist: an.total - pr.m, eta: base + Math.max(0, fi.t - pla), up: Math.max(0, motor.desnivell(an.pts, motor.idxDe(an.pts, pr.m), an.pts.length - 1).up)};
    out.dec = an.wpts.find(w => w.decisio && w.m > pr.m - 20 && marques[w.id] === undefined);
    // alarma de fora de ruta
    if (pr.src === "gps" && pr.dist > Math.max(60, gps.acc * 1.5)) { foraN++; if (alarma && foraN >= 2 && Date.now() - darreraAlarma > 120000) { darreraAlarma = Date.now(); sona(); } } else foraN = 0;
    out.fora = foraN >= 2;
    return out;
  }
  function sona() {
    try { navigator.vibrate && navigator.vibrate([350, 150, 350, 150, 350]); } catch (e) {}
    try { const A = new (window.AudioContext || window.webkitAudioContext)(), o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; o.connect(g); g.connect(A.destination); g.gain.setValueAtTime(.25, A.currentTime); o.start(); o.stop(A.currentTime + .6); } catch (e) {}
  }
  // ---------- brúixola ----------
  let rumbB = null, brOn = false, ultimR = 0;
  function onOri(e) {
    let h = null;
    if (e.webkitCompassHeading != null && isFinite(e.webkitCompassHeading)) h = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) h = 360 - e.alpha;
    if (h == null) return;
    const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0; h = (h + so + 360) % 360;
    rumbB = rumbB == null ? h : (rumbB + (((h - rumbB + 540) % 360) - 180) * .25 + 360) % 360; // suavitzat
    const n = Date.now(); if (n - ultimR > 120) { ultimR = n; onCanvi("rumb"); }
  }
  async function engegaBruixola() { // s'ha de cridar des d'un toc (l'iPhone demana permís)
    if (brOn) return true;
    try { if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") { const r = await DeviceOrientationEvent.requestPermission(); if (r !== "granted") return false; } } catch (e) { return false; }
    window.addEventListener("deviceorientationabsolute", onOri, true); window.addEventListener("deviceorientation", onOri, true); brOn = true; return true;
  }
  async function demanaWake() { try { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; onCanvi("wake"); }); } catch (e) { wake = null; } onCanvi("wake"); }
  document.addEventListener("visibilitychange", () => { if (wakeOn && document.visibilityState === "visible" && !wake) demanaWake(); });
  function exportaGpx(ruta, d, an) {
    const wps = an.wpts.filter(w => marques[w.id] !== undefined).map(w => { const dt = new Date(); const [y, m, dd] = ruta.dies[d].data.split("-").map(Number); const t = new Date(y, m - 1, dd, 0, Math.round(marques[w.id])); return {nom: `${w.codi} ${w.nom} (real ${fmtHora(marques[w.id])} · previst ${fmtHora(w.t)})`, lat: w.lat, lon: w.lon, ele: w.ele, temps: t.toISOString()}; });
    return gpx.escriu(`${ruta.nom} · dia ${d + 1} · activitat real`, [{nom: "Activitat real", pts: rastre}], wps);
  }
  return {
    obreRuta, engega, atura, engegaBruixola, rumb: () => rumbB != null ? rumbB : (gps && gps.spd > .6 && gps.hdg != null ? gps.hdg : null), calcula, estadistiques, exportaGpx, sona,
    actiu: () => watchId !== null, gps: () => gps, rastre: () => rastre, gravant: () => gravant,
    grava(on) { gravant = on; if (on && gps) grava(gps); desa(); onCanvi("rec"); },
    esborraRastre() { rastre = []; gravant = false; desa(); onCanvi("rec"); },
    marca(id, v) { if (v === null) delete marques[id]; else marques[id] = Math.round(v ?? ara()); desa(); onCanvi("marca"); },
    marques: () => marques, esborraMarques() { marques = {}; desa(); onCanvi("marca"); },
    alarma: () => alarma, posaAlarma(v) { alarma = v; store.set("alarma", v); },
    ara, simula(min) { sim = min; onCanvi("sim"); }, simulant: () => sim !== null,
    simulaGps(p) { gps = p; onCanvi("gps"); },
    wake: () => ({on: wakeOn, actiu: !!wake, pot: "wakeLock" in navigator}),
    posaWake(on) { wakeOn = on; if (on) demanaWake(); else { if (wake) wake.release(); wake = null; onCanvi("wake"); } },
    onCanvi(fn) { onCanvi = fn; }
  };
})();
