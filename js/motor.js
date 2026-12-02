// Fita · motor d'anàlisi de rutes.
// A partir del track i dels waypoints calcula: distància, desnivells (cota suavitzada), pendents,
// temps per trams amb el mètode MIDE (FEDME) i el ritme del grup, horari, hores límit, punts automàtics,
// punts de decisió i plans B (tornada, sortida a pista o carretera, refugi). Tot és local i sense connexió.
"use strict";
const motor = (() => {
  // Criteris dels plans B: recull de l'experiència de les dues apps (fitxa del Catllaràs i criteris d'en Sergi).
  const CRIT = {maxPlansDia: 4, accesProper: 20, guanyMin: 30, accesMaxKm: 2.5, refugiSiAccesMin: 60, refugiMaxKm: 3, maxTram: 75, pendentMax: 60};
  const RITMES = [
    {f: 1.0, t: "Grup en forma / experts"},
    {f: 1.2, t: "Grup estàndard (per defecte)"},
    {f: 1.35, t: "Iniciació o motxilla pesant (bivac)"},
    {f: 1.5, t: "Grup lent, infants o gent gran"}];
  const CAT = { // tipus de punt: icona curta i nom
    inici: ["▶", "Inici"], final: ["■", "Final"], cim: ["▲", "Cim"], coll: ["⌒", "Coll"], font: ["💧", "Font"], refugi: ["⌂", "Refugi"],
    mirador: ["◉", "Mirador"], poble: ["●", "Poble"], pujada: ["↗", "Inici de pujada forta"], baixada: ["↘", "Inici de baixada forta"],
    descans: ["☕", "Descans"], baix: ["▼", "Punt baix"], pas: ["⚠", "Pas delicat"], cruilla: ["✕", "Cruïlla"], punt: ["•", "Punt"],
    historia: ["⛫", "Patrimoni"], arqueo: ["◬", "Jaciment"], paleo: ["⧗", "Jaciment paleontològic"], salt: ["≋", "Salt d'aigua"], cova: ["◖", "Cova"], arbre: ["♣", "Arbre singular"]};

  // MIDE: 5 km/h en horitzontal, 400 m/h de pujada, 600 m/h de baixada; temps = màxim + meitat del mínim.
  function mide(dist, up, dn, factor = 1) {
    const th = dist / 1000 / 5 * 60, tv = up / 400 * 60 + dn / 600 * 60;
    return (Math.max(th, tv) + Math.min(th, tv) / 2) * factor;
  }

  // ---------- Preparació del track ----------
  // pts: [[lat,lon,ele|null]] → [[lat,lon,eleSuau,metres]]; elimina punts duplicats o massa junts (< 4 m)
  function prepara(raw) {
    const out = [];
    let m = 0, prev = null;
    for (const p of raw) {
      if (!isFinite(p[0]) || !isFinite(p[1])) continue;
      if (prev) { const d = hav(prev[0], prev[1], p[0], p[1]); if (d < 4) continue; m += d; }
      out.push([p[0], p[1], p[2], m]); prev = p;
    }
    // cota: interpola els forats; si no n'hi ha cap, queda null
    const amb = out.filter(p => p[2] != null).length;
    if (amb) {
      let last = null;
      for (let i = 0; i < out.length; i++) {
        if (out[i][2] != null) { if (last !== null && i - last > 1) { const a = out[last], b = out[i]; for (let j = last + 1; j < i; j++) out[j][2] = a[2] + (b[2] - a[2]) * (out[j][3] - a[3]) / Math.max(1, b[3] - a[3]); } last = i; }
      }
      const f = out.findIndex(p => p[2] != null); for (let i = 0; i < f; i++) out[i][2] = out[f][2];
      for (let i = out.length - 1; i >= 0 && out[i][2] == null; i--) out[i][2] = out[last][2];
      // suavitzat per distància (finestra de ±40 m): treu el soroll del GPS sense menjar-se els colls
      const raw2 = out.map(p => p[2]);
      for (let i = 0, a = 0, b = 0, s = 0; i < out.length; i++) {
        while (b < out.length && out[b][3] - out[i][3] <= 40) { s += raw2[b]; b++; }
        while (out[i][3] - out[a][3] > 40) { s -= raw2[a]; a++; }
        out[i][2] = s / (b - a);
      }
    }
    return {pts: out, senseCota: !amb, percentCota: out.length ? amb / out.length : 0};
  }
  // desnivell positiu i negatiu amb llindar d'histèresi de 3 m
  function desnivell(pts, i0 = 0, i1 = pts.length - 1) {
    let up = 0, dn = 0, ref = pts[i0] ? pts[i0][2] : null;
    if (ref == null) return {up: 0, dn: 0};
    for (let i = i0 + 1; i <= i1; i++) { const d = pts[i][2] - ref; if (d >= 3) { up += d; ref = pts[i][2]; } else if (d <= -3) { dn -= d; ref = pts[i][2]; } }
    return {up, dn};
  }
  const idxDe = (pts, m) => { let lo = 0, hi = pts.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (pts[mid][3] < m) lo = mid + 1; else hi = mid; } return lo; };
  function puntA(pts, m) { // punt interpolat a m metres
    const i = idxDe(pts, m); if (i <= 0) return pts[0]; const a = pts[i - 1], b = pts[i], f = (m - a[3]) / Math.max(1, b[3] - a[3]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] == null ? null : a[2] + (b[2] - a[2]) * f, m];
  }
  // pendent (%) en finestres de ~100 m
  function pendents(pts) {
    const out = new Float32Array(pts.length);
    if (pts[0] && pts[0][2] == null) return out;
    for (let i = 0; i < pts.length; i++) {
      const a = puntA(pts, Math.max(0, pts[i][3] - 50)), b = puntA(pts, Math.min(pts[pts.length - 1][3], pts[i][3] + 50)), d = b[3] - a[3];
      out[i] = d > 20 ? (b[2] - a[2]) / d * 100 : 0;
    }
    return out;
  }
  // projecta un punt sobre el track; prefereix posicions >= desde (per als waypoints en ordre i les rutes circulars)
  function projecta(pts, lat, lon, desde = null) {
    const kx = Math.cos(lat * RAD) * 111320, ky = 110540;
    let best = null, win = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], ax = (p[1] - lon) * kx, ay = (p[0] - lat) * ky, bx = (q[1] - lon) * kx, by = (q[0] - lat) * ky;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? -(ax * dx + ay * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const dist = Math.hypot(ax + t * dx, ay + t * dy), m = p[3] + t * (q[3] - p[3]), c = {dist, m, i};
      if (!best || dist < best.dist) best = c;
      if (desde !== null && m >= desde - 30 && (!win || dist < win.dist)) win = c;
    }
    if (win && win.dist < best.dist + 60) return win;
    return best;
  }

  // ---------- Anàlisi d'un dia ----------
  // dia: {pts, wpts, data, sortida, objectiu}; ritme: {factor, paradaH}
  function analitza(dia, ritme = {factor: 1.2, paradaH: 10}) {
    const P = prepara(dia.pts), pts = P.pts;
    if (pts.length < 2) throw new Error("El track és massa curt.");
    const total = pts[pts.length - 1][3], dz = desnivell(pts), pend = pendents(pts);
    let max = -1e9, min = 1e9, iMax = 0;
    if (!P.senseCota) pts.forEach((p, i) => { if (p[2] > max) { max = p[2]; iMax = i; } if (p[2] < min) min = p[2]; });
    let pMax = 0; for (const v of pend) if (Math.abs(v) > Math.abs(pMax)) pMax = v;
    const circular = hav(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]) < 250;
    // waypoints sobre el track, en ordre
    let desde = 0;
    const wps = (dia.wpts || []).map(w => ({...w})).map(w => { const pr = projecta(pts, w.lat, w.lon, desde); w.m = pr.m; w.distTrack = pr.dist; if (pr.dist < 300) desde = pr.m; return w; });
    const sobre = wps.filter(w => w.distTrack < 300).sort((a, b) => a.m - b.m), fora = wps.filter(w => w.distTrack >= 300);
    // inici i final sempre
    if (!sobre.length || sobre[0].m > 120) sobre.unshift({id: "ini", nom: t("Inici"), cat: "inici", lat: pts[0][0], lon: pts[0][1], ele: pts[0][2], m: 0, virtual: true});
    if (sobre[sobre.length - 1].m < total - 120) sobre.push({id: "fi", nom: circular ? t("Arribada a l'inici") : t("Final"), cat: "final", lat: pts[pts.length - 1][0], lon: pts[pts.length - 1][1], ele: pts[pts.length - 1][2], m: total, virtual: true});
    // codis: els del GPX (P4a…) si n'hi ha; els punts afegits prenen el codi anterior + lletra (P2b, P2c…)
    const fixos = sobre.some(w => w.codiGpx);
    let prevC = null, suf = 0;
    sobre.forEach((w, i) => { if (!fixos) w.codi = "P" + i; else if (w.codiGpx) { w.codi = w.codiGpx; prevC = w.codiGpx; suf = 0; } else { suf++; w.codi = prevC ? prevC.replace(/[a-z]$/, "") + "bcdefgh"[Math.min(6, suf - 1)] : "P0"; } });
    sobre.forEach((w, i) => { if (w.ele == null) w.ele = puntA(pts, w.m)[2]; else if (!P.senseCota) w.ele = puntA(pts, w.m)[2]; });
    // trams
    const f = ritme.factor || 1.2, trams = [];
    for (let i = 0; i < sobre.length - 1; i++) {
      const a = sobre[i], b = sobre[i + 1], ia = idxDe(pts, a.m), ib = Math.max(ia, idxDe(pts, b.m)), z = desnivell(pts, ia, ib);
      let pm = 0; for (let k = ia; k <= ib; k++) if (Math.abs(pend[k]) > Math.abs(pm)) pm = pend[k];
      const d = b.m - a.m;
      trams.push({de: a.codi, a: b.codi, dist: d, up: z.up, dn: z.dn, pendMax: pm, pendMitj: d > 0 && !P.senseCota ? (b.ele - a.ele) / d * 100 : 0, min: mide(d, z.up, z.dn, f)});
    }
    // horari: sortida + temps de marxa + parades (min/h de marxa + parades fixes als punts)
    const sortida = toMin(dia.sortida || "09:00");
    let hh = sortida, marxa = 0, parades = 0;
    sobre.forEach((w, i) => {
      if (i > 0) { const tr = trams[i - 1], pr = tr.min * (ritme.paradaH ?? 10) / 60; hh += tr.min + pr; marxa += tr.min; parades += pr; }
      w.t = hh; w.par = +w.parada || 0; w.dep = hh + w.par; hh = w.dep; parades += w.par;
    });
    const fi = sobre[sobre.length - 1];
    // llum: posta al punt més alt (o al final) el dia de la ruta
    const ref = pts[Math.floor(pts.length / 2)], S = sol(dia.data || isoAvui(), ref[0], ref[1]);
    const segur = S.posta - 30, objectiu = dia.objectiu ? Math.min(toMin(dia.objectiu), segur) : segur;
    // hora límit a cada punt: l'última hora de sortida que permet arribar al final abans de l'objectiu
    sobre.forEach(w => { const falta = fi.t - w.dep; w.limitAuto = objectiu - falta; w.limit = w.limitMan ? toMin(w.limitMan) : w.limitAuto; w.nit = w.t > S.posta; });
    trams.forEach((tr, i) => { tr.nit = sobre[i + 1].t > S.posta - 15; tr.tPas = sobre[i].dep; });
    return {pts, pend, total, up: dz.up, dn: dz.dn, max: P.senseCota ? null : max, min: P.senseCota ? null : min, iMax, pendMax: pMax, circular, senseCota: P.senseCota,
      wpts: sobre, fora, trams, sortida, arribada: fi.t, marxa, parades, posta: S.posta, surt: S.surt, segur, objectiu, marge: objectiu - fi.t, factor: f,
      esforc: esforc(marxa), bbox: bbox(pts)};
  }
  function bbox(pts) { let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); } return {s, n, w, e}; }
  // MIDE · esforç segons el temps de marxa sense parades
  function esforc(min) { const h = min / 60; return h < 1 ? 1 : h < 3 ? 2 : h < 6 ? 3 : h < 10 ? 4 : 5; }

  // ---------- Punts automàtics ----------
  // Proposa punts de pas quan el GPX en porta pocs: cims, punts baixos, inici de pujades i baixades fortes,
  // llocs d'OpenStreetMap a tocar del track (cims, colls, refugis, fonts, miradors, pobles) i descansos perquè cap tram passi d'1 h 15.
  function puntsAuto(dia, ritme, pois = []) {
    const P = prepara(dia.pts), pts = P.pts, total = pts[pts.length - 1][3], cand = [];
    const add = (m, cat, nom, prio, extra = {}) => { const p = puntA(pts, m); cand.push({m, cat, nom, prio, lat: p[0], lon: p[1], ele: p[2], ...extra}); };
    (dia.wpts || []).filter(w => w.cat !== "descans" || w.tipus === "user").forEach(w => { const pr = projecta(pts, w.lat, w.lon); if (pr.dist < 300) cand.push({...w, m: pr.m, prio: 0, conserva: true}); });
    for (const o of pois) {
      const pr = projecta(pts, o.lat, o.lon), lim = o.cat === "poble" ? 200 : 90;
      if (pr.dist < lim && o.nom) add(pr.m, o.cat, o.nom, 1, {osm: o.id, ele: o.ele ?? undefined});
    }
    if (!P.senseCota) {
      const pend = pendents(pts);
      // màxims i mínims locals amb prominència
      const prom = 45;
      let iMax = 0; pts.forEach((p, i) => { if (p[2] > pts[iMax][2]) iMax = i; });
      add(pts[iMax][3], "cim", t("Punt més alt ({0} m)", Math.round(pts[iMax][2])), 2);
      for (let i = 1; i < pts.length - 1; i++) {
        const z = pts[i][2]; let esq = z, dre = z, maxE = true, minE = true;
        for (let k = i - 1; k >= 0 && pts[i][3] - pts[k][3] < 1500; k--) { esq = Math.min(esq, pts[k][2]); if (pts[k][2] > z) { maxE = false; break; } }
        for (let k = i + 1; k < pts.length && pts[k][3] - pts[i][3] < 1500; k++) { dre = Math.min(dre, pts[k][2]); if (pts[k][2] > z) { maxE = false; break; } }
        if (maxE && z - esq > prom && z - dre > prom) add(pts[i][3], "cim", t("Cim ({0} m)", Math.round(z)), 3);
        let e2 = z, d2 = z;
        for (let k = i - 1; k >= 0 && pts[i][3] - pts[k][3] < 1500; k--) { e2 = Math.max(e2, pts[k][2]); if (pts[k][2] < z) { minE = false; break; } }
        for (let k = i + 1; k < pts.length && pts[k][3] - pts[i][3] < 1500; k++) { d2 = Math.max(d2, pts[k][2]); if (pts[k][2] < z) { minE = false; break; } }
        if (minE && e2 - z > prom && d2 - z > prom) add(pts[i][3], "baix", t("Punt baix ({0} m)", Math.round(z)), 4);
      }
      // pujades i baixades fortes (≥ 15 % durant ≥ 300 m)
      let ini = null, signe = 0;
      for (let i = 0; i <= pts.length; i++) {
        const s = i < pts.length ? (pend[i] >= 15 ? 1 : pend[i] <= -15 ? -1 : 0) : 0;
        if (s !== signe) {
          if (signe && ini !== null && pts[i - 1][3] - pts[ini][3] >= 300) {
            const z = pts[i - 1][2] - pts[ini][2], d = pts[i - 1][3] - pts[ini][3];
            add(pts[ini][3], signe > 0 ? "pujada" : "baixada", `${t(signe > 0 ? "Peu de pujada forta" : "Inici de baixada forta")}: ${signe > 0 ? "+" : "−"}${Math.abs(Math.round(z))} m en ${fmtKm(d)} (${Math.round(Math.abs(z / d * 100))} %)`, 5, {dz: z, dpend: d});
          }
          signe = s; ini = s ? i : null;
        }
      }
    }
    // fusiona candidats a menys de 250 m (manté el de més prioritat)
    cand.sort((a, b) => a.prio - b.prio);
    const triats = [];
    for (const c of cand) {
      if (c.m < 150 || c.m > total - 150) { if (!c.conserva) continue; }
      if (triats.some(t => Math.abs(t.m - c.m) < (c.conserva ? 30 : 250))) { if (!c.conserva) continue; }
      triats.push(c);
    }
    triats.sort((a, b) => a.m - b.m);
    // descansos perquè cap tram passi del màxim
    const f = ritme.factor || 1.2, pdz = (m0, m1) => { const i0 = idxDe(pts, m0), i1 = idxDe(pts, m1); return P.senseCota ? {up: 0, dn: 0} : desnivell(pts, i0, i1); };
    const llista = [{m: 0}, ...triats, {m: total}];
    for (let i = 0; i < llista.length - 1; i++) {
      const a = llista[i].m, b = llista[i + 1].m, z = pdz(a, b), tm = mide(b - a, z.up, z.dn, f);
      if (tm > CRIT.maxTram) { const n = Math.ceil(tm / CRIT.maxTram); for (let k = 1; k < n; k++) { const m = a + (b - a) * k / n, p = puntA(pts, m); triats.push({m, cat: "descans", nom: t("Descans i reagrupament"), prio: 6, lat: p[0], lon: p[1], ele: p[2]}); } }
    }
    triats.sort((a, b) => a.m - b.m);
    const circ = hav(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]) < 250;
    if (!triats.length || triats[0].m > 120) triats.unshift({m: 0, cat: "inici", nom: t("Inici"), lat: pts[0][0], lon: pts[0][1], ele: pts[0][2]});
    if (triats[triats.length - 1].m < total - 120) { const q = pts[pts.length - 1]; triats.push({m: total, cat: "final", nom: circ ? t("Arribada a l'inici") : t("Final"), lat: q[0], lon: q[1], ele: q[2]}); }
    return triats.map(c => ({id: c.id || uid(), codiGpx: c.codiGpx || null, nom: c.nom, cat: c.cat || "punt", lat: c.lat, lon: c.lon, ele: c.ele ?? null, desc: c.desc || "", tipus: c.conserva ? (c.tipus || "gpx") : (c.osm ? "osm" : "auto"), osm: c.osm, parada: c.parada || 0,
      decisio: c.decisio || false, limitMan: c.limitMan || null, notes: c.notes || "", explicar: c.explicar || "", pregunta: c.pregunta || "", seguretat: c.seguretat || ""}));
  }

  // ---------- Punts de decisió ----------
  // Just abans del tram més exigent (la pujada més llarga o el punt més alt) i, si el dia és llarg, cap a la meitat.
  function decisions(an) {
    const ids = new Set(), w = an.wpts;
    if (w.length < 3) return ids;
    let best = -1, bi = -1;
    an.trams.forEach((t, i) => { const s = t.up + Math.max(0, Math.abs(t.pendMax) - 20) * 8; if (s > best && i > 0) { best = s; bi = i; } });
    if (bi > 0) ids.add(w[bi].id);
    const iAlt = w.reduce((b, x, i) => (x.ele ?? -1e9) > (w[b].ele ?? -1e9) ? i : b, 0);
    if (iAlt > 1) ids.add(w[iAlt - 1].id);
    if (an.marxa > 240) { const mig = an.wpts.reduce((b, x) => Math.abs(x.t - (an.sortida + an.arribada) / 2) < Math.abs(b.t - (an.sortida + an.arribada) / 2) ? x : b); if (mig !== w[0] && mig !== w[w.length - 1]) ids.add(mig.id); }
    ids.add(w[0].id); // sempre: decisió de sortida a l'inici (A o C)
    return ids;
  }

  // ---------- Plans B ----------
  // osm.accessos: [{lat,lon,tipus:'carretera'|'pista'|'poble',nom}], osm.pois amb refugis
  function plansB(an, osm = {}, diaIdx = 0) {
    const out = [], f = an.factor, w = an.wpts, fi = w[w.length - 1];
    // accessos fora del track: una pista o carretera per on ja passa la ruta no és una sortida
    const accs = (osm.accessos || []).filter(a => { const pr = projecta(an.pts, a.lat, a.lon); return pr && pr.dist > 200; });
    const tempsA = wp => fi.t - wp.dep; // temps (amb parades) fins al final pel pla A
    for (const wp of w) {
      if (!wp.decisio || wp === w[0] || wp === fi) continue;
      const cand = [];
      // tornar enrere pel mateix camí
      const i0 = idxDe(an.pts, wp.m), back = an.pts.slice(0, i0 + 1).reverse(), zb = desnivell(back.map((p, k) => [p[0], p[1], p[2], 0])), tb = mide(wp.m, zb.up, zb.dn, f) * 1.15;
      const zf = desnivell(an.pts, i0, an.pts.length - 1);
      if (!an.circular && wp.m > an.total * .25 && tb + CRIT.guanyMin < tempsA(wp) && zb.up <= zf.up) cand.push({tipus: "tornada", nom: `Tornar a l'inici des de ${wp.codi}`, min: tb, dist: wp.m, up: zb.up, dn: zb.dn, pts: back.map(p => [p[0], p[1], p[2]]), guany: tempsA(wp) - tb});
      // sortida a carretera o pista
      let acc = null;
      for (const a of accs) { const d = hav(wp.lat, wp.lon, a.lat, a.lon); if (!acc || d < acc.d) acc = {...a, d}; }
      const jaAprop = (osm.accessos || []).filter(a => a.tipus !== "pista").some(a => w.some(x => x.m > wp.m && x.t - wp.dep < CRIT.accesProper && hav(x.lat, x.lon, a.lat, a.lon) < 300));
      if (acc && acc.d < CRIT.accesMaxKm * 1000 && !jaAprop) {
        const ta = mide(acc.d * 1.35, Math.max(0, (acc.ele ?? wp.ele) - wp.ele), Math.max(0, wp.ele - (acc.ele ?? wp.ele)), f) * 1.15;
        if (ta + CRIT.guanyMin < tempsA(wp)) cand.push({tipus: "acces", nom: `Sortida a ${acc.tipus === "pista" ? "pista" : "carretera"}${acc.nom ? " (" + acc.nom + ")" : ""}`, min: ta, dist: acc.d * 1.35, linia: [[wp.lat, wp.lon], [acc.lat, acc.lon]], desti: acc, guany: tempsA(wp) - ta});
      }
      // refugi, només si som lluny de tot
      const accMin = acc ? mide(acc.d * 1.35, 0, 0, f) : 1e9;
      if (accMin > CRIT.refugiSiAccesMin) {
        let rf = null; for (const p of (osm.pois || []).filter(p => p.cat === "refugi")) { const d = hav(wp.lat, wp.lon, p.lat, p.lon); if (!rf || d < rf.d) rf = {...p, d}; }
        if (rf && rf.d < CRIT.refugiMaxKm * 1000) cand.push({tipus: "refugi", nom: `Refugi: ${rf.nom || "refugi proper"}`, min: mide(rf.d * 1.35, 0, 0, f) * 1.15, dist: rf.d * 1.35, linia: [[wp.lat, wp.lon], [rf.lat, rf.lon]], desti: rf, guany: 0});
      }
      cand.sort((a, b) => b.guany - a.guany);
      if (cand[0]) out.push({...cand[0], desde: wp.id, desdeCodi: wp.codi, dia: diaIdx, auto: true});
    }
    return out.slice(0, CRIT.maxPlansDia).map((p, i) => ({...p, codi: "B" + (i + 1)}));
  }

  // ---------- Anàlisi d'un pla B o C importat com a GPX ----------
  function analitzaPla(pla, anA, ritme) {
    const P = prepara(pla.pts), pts = P.pts, z = desnivell(pts), total = pts.length ? pts[pts.length - 1][3] : 0;
    const ini = pts[0], pr = anA ? projecta(anA.pts, ini[0], ini[1]) : null;
    let desde = null; if (pr && pr.dist < 400) desde = anA.wpts.reduce((b, x) => Math.abs(x.m - pr.m) < Math.abs(b.m - pr.m) ? x : b);
    return {pts, total, up: z.up, dn: z.dn, min: mide(total, z.up, z.dn, ritme.factor || 1.2) * (1 + (ritme.paradaH ?? 10) / 60), desde: desde ? desde.id : null, desdeCodi: desde ? desde.codi : null};
  }

  // ---------- Dificultat i resum ----------
  function resumRuta(ruta, ans) {
    const t = ans.reduce((s, a) => ({dist: s.dist + a.total, up: s.up + a.up, dn: s.dn + a.dn, marxa: s.marxa + a.marxa, max: Math.max(s.max, a.max ?? -1e9), min: Math.min(s.min, a.min ?? 1e9)}), {dist: 0, up: 0, dn: 0, marxa: 0, max: -1e9, min: 1e9});
    t.esforc = Math.max(...ans.map(a => a.esforc));
    t.pendMax = ans.reduce((m, a) => Math.abs(a.pendMax) > Math.abs(m) ? a.pendMax : m, 0);
    t.circular = ans.length === 1 ? ans[0].circular : false;
    return t;
  }
  return {CRIT, RITMES, CAT, mide, prepara, desnivell, analitza, puntsAuto, decisions, plansB, analitzaPla, resumRuta, projecta, puntA, idxDe, esforc};
})();
