// Fita · sistema expert (sense IA externa): decisions de guia amb dades reals.
// - Plans B traçats per la xarxa de camins d'OpenStreetMap (Dijkstra), amb desnivell i pendent del DEM:
//   dreceres que tornen al pla A, sortides a pista o carretera, tornada pel mateix camí i refugis.
//   Criteris (fitxes reals i guies en actiu): guany ≥ 30 min i ≥ 20 %, cap pla si el pla A ja passa per un accés en < 20 min,
//   refugis només lluny de tot, cap camí amb pendent > 60 % ni d'escalada (SAC ≥ T4), màxim 4 plans per dia.
// - MIDE estimat (medi, itinerari, desplaçament, esforç) a partir del tipus de camí, l'escala SAC, el pendent i l'aïllament.
// - Orientació dels trams (solell / obaga) amb el DEM.
"use strict";
const expert = (() => {
  const CRIT = {guanyMin: 30, guanyFrac: .2, accesProper: 20, refugiSiAcces: 60, pendMax: 60, maxPlans: 4, cerca: 9000};
  const k6 = (a, b) => a.toFixed(5) + "," + b.toFixed(5);
  // ---------- graf de camins ----------
  function graf(xarxa) {
    const id = new Map(), N = [], adj = [];
    const node = (lat, lon) => { const k = k6(lat, lon); let i = id.get(k); if (i === undefined) { i = N.length; id.set(k, i); N.push([lat, lon]); adj.push([]); } return i; };
    for (const w of xarxa || []) {
      if (w.sac >= 4) continue;
      const f = [1.6, 1.15, 1, 1, 1.35][w.v] * (w.sac === 3 ? 1.6 : 1) * (w.vis === "bad" || w.vis === "horrible" || w.vis === "no" ? 1.5 : 1);
      let prev = null;
      for (const g of w.g) { const i = node(g[0], g[1]); if (prev !== null && prev !== i) { const d = hav(N[prev][0], N[prev][1], g[0], g[1]); adj[prev].push([i, d, d * f, w]); adj[i].push([prev, d, d * f, w]); } prev = i; }
    }
    // índex espacial (cel·les de ~200 m)
    const cel = new Map(), ck = (la, lo) => Math.floor(la / .0018) + ":" + Math.floor(lo / .0024);
    N.forEach((p, i) => { const k = ck(p[0], p[1]); if (!cel.has(k)) cel.set(k, []); cel.get(k).push(i); });
    function proper(lat, lon, max = 120) {
      const bx = Math.floor(lat / .0018), by = Math.floor(lon / .0024); let best = -1, bd = max;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of cel.get((bx + a) + ":" + (by + b)) || []) { const d = hav(lat, lon, N[i][0], N[i][1]); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    // extrems solts (camins tallats per les teselles o mal dibuixats): s'uneixen amb el node més proper a menys de 12 m
    const grau1 = N.map((_, i) => i).filter(i => adj[i].length === 1);
    for (const i of grau1) {
      const [la, lo] = N[i], bx = Math.floor(la / .0018), by = Math.floor(lo / .0024), vei = adj[i][0][0]; let b = -1, bd = 12;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const j of cel.get((bx + a) + ":" + (by + c)) || []) { if (j === i || j === vei || adj[i].some(e => e[0] === j)) continue; const d = hav(la, lo, N[j][0], N[j][1]); if (d < bd) { bd = d; b = j; } }
      if (b >= 0) { const w = adj[i][0][3], d = Math.max(.5, bd); adj[i].push([b, d, d, w]); adj[b].push([i, d, d, w]); }
    }
    return {N, adj, proper};
  }
  // Dijkstra amb monticle binari
  function dijkstra(G, src, prohibit, maxCost) {
    const n = G.N.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), via = new Array(n);
    const h = [[0, src]]; dist[src] = 0;
    const push = x => { h.push(x); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } };
    const pop = () => { const t = h[0], l = h.pop(); if (h.length) { h[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < h.length && h[a][0] < h[m][0]) m = a; if (b < h.length && h[b][0] < h[m][0]) m = b; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } } return t; };
    while (h.length) {
      const [c, u] = pop(); if (c > dist[u]) continue; if (c > maxCost) break;
      for (const [v, d, w, way] of G.adj[u]) { if (prohibit && prohibit(u, v)) continue; const nc = c + w; if (nc < dist[v]) { dist[v] = nc; prev[v] = u; via[v] = way; push([nc, v]); } }
    }
    return {dist, prev, via};
  }
  function cami(D, G, t) { const pts = [], vies = []; for (let u = t; u !== -1; u = D.prev[u]) { pts.push(G.N[u]); if (D.via[u]) vies.push(D.via[u]); } return {pts: pts.reverse(), vies: vies.reverse()}; }
  // perfil d'un camí amb el DEM: distància, desnivells i pendent màxima
  async function perfil(pts) {
    const out = [[pts[0][0], pts[0][1], await dem.cota(pts[0][0], pts[0][1])]]; let dist = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], d = hav(a[0], a[1], b[0], b[1]), n = Math.max(1, Math.floor(d / 40));
      for (let k = 1; k <= n; k++) { const la = a[0] + (b[0] - a[0]) * k / n, lo = a[1] + (b[1] - a[1]) * k / n; out.push([la, lo, await dem.cota(la, lo)]); }
      dist += d;
    }
    let up = 0, dn = 0, ref = out[0][2], pm = 0, m = 0; const acc = [0];
    for (let i = 1; i < out.length; i++) { m += hav(out[i - 1][0], out[i - 1][1], out[i][0], out[i][1]); acc.push(m); const z = out[i][2]; if (z == null || ref == null) continue; if (z - ref >= 3) { up += z - ref; ref = z; } else if (ref - z >= 3) { dn += ref - z; ref = z; } }
    for (let i = 0, j = 0; i < out.length; i++) { while (j < out.length - 1 && acc[j] - acc[i] < 80) j++; if (acc[j] - acc[i] >= 60 && out[i][2] != null && out[j][2] != null) pm = Math.max(pm, Math.abs(out[j][2] - out[i][2]) / (acc[j] - acc[i]) * 100); }
    return {pts: out, dist, up, dn, pendMax: pm};
  }
  const resumVies = vies => { const c = [0, 0, 0, 0, 0]; vies.forEach(w => c[w.v]++); const t = vies.length || 1; const noms = [...new Set(vies.map(w => w.n).filter(Boolean))].slice(0, 3); return {carretera: Math.round((c[0] + c[1]) / t * 100), pista: Math.round(c[2] / t * 100), sender: Math.round((c[3] + c[4]) / t * 100), noms, sacMax: Math.max(0, ...vies.map(w => w.sac))}; };

  // ---------- Plans B ----------
  async function plansB(an, osmD, ritme, diaIdx, prog) {
    if (!osmD || !osmD.xarxa || !osmD.xarxa.length) return null; // sense xarxa: el motor fa servir el mètode simple
    const G = graf(osmD.xarxa), f = ritme.factor || 1.2, par = 1 + (ritme.paradaH ?? 10) / 60, W = an.wpts, fi = W[W.length - 1];
    // posició de cada node sobre la ruta (si hi és a menys de 25 m)
    const mRuta = new Float64Array(G.N.length).fill(NaN);
    G.N.forEach((p, i) => { if (Math.abs(p[0] - an.bbox.s - (an.bbox.n - an.bbox.s) / 2) > (an.bbox.n - an.bbox.s) / 2 + .01) return; const pr = motor.projecta(an.pts, p[0], p[1]); if (pr.dist < 25) mRuta[i] = pr.m; });
    const accessos = (osmD.accessos || []).filter(a => a.tipus !== "pista"), refugis = (osmD.pois || []).filter(p => p.cat === "refugi");
    const out = [];
    const decs = W.filter(w => w.decisio && w !== W[0] && w !== fi);
    for (const [k, wp] of decs.entries()) {
      prog && prog(k, decs.length);
      const src = G.proper(wp.lat, wp.lon, 150); if (src < 0) continue;
      const tA = fi.t - wp.dep, cand = [];
      const prohibit = (u, v) => { const a = mRuta[u], b = mRuta[v]; return a === a && b === b && Math.max(a, b) > wp.m + 120; }; // no seguir el pla A endavant
      const D = dijkstra(G, src, prohibit, CRIT.cerca * 1.6);
      // a) drecera que torna al pla A més endavant (salta un bucle, un cim o un pas)
      for (const wj of W.filter(x => x.m > wp.m + 400)) {
        let best = -1, bc = Infinity; G.N.forEach((p, i) => { const m = mRuta[i]; if (m === m && Math.abs(m - wj.m) < 80 && D.dist[i] < bc) { bc = D.dist[i]; best = i; } });
        if (best < 0 || !isFinite(bc)) continue;
        const c = cami(D, G, best); if (c.pts.length < 2) continue;
        const P = await perfil(c.pts), tB = motor.mide(P.dist, P.up, P.dn, f) * par, tAij = wj.t - wp.dep;
        if (P.pendMax > CRIT.pendMax || P.dist < 150) continue;
        const guany = tAij - tB;
        if (guany >= CRIT.guanyMin && guany >= tAij * CRIT.guanyFrac) cand.push({tipus: "drecera", fins: wj.id, finsCodi: wj.codi, P, vies: resumVies(c.vies), min: tB, guany, prio: 0});
      }
      // b) sortida a carretera o poble (fora del pla A)
      const jaAprop = accessos.some(a => hav(wp.lat, wp.lon, a.lat, a.lon) < 600 || W.some(x => x.m > wp.m && x.t - wp.dep < CRIT.accesProper && hav(x.lat, x.lon, a.lat, a.lon) < 300));
      if (!jaAprop) {
        let best = -1, bc = Infinity, desti = null;
        for (const a of accessos) { const i = G.proper(a.lat, a.lon, 150); if (i >= 0 && mRuta[i] !== mRuta[i] && D.dist[i] < bc) { bc = D.dist[i]; best = i; desti = a; } }
        if (best >= 0 && isFinite(bc)) {
          const c = cami(D, G, best), P = await perfil(c.pts), tB = motor.mide(P.dist, P.up, P.dn, f) * par;
          if (P.pendMax <= CRIT.pendMax && tB + CRIT.guanyMin < tA) cand.push({tipus: "acces", desti: {nom: desti.nom, tipus: desti.tipus, lat: desti.lat, lon: desti.lon}, P, vies: resumVies(c.vies), min: tB, guany: tA - tB, prio: 1});
        }
      }
      // c) tornada pel mateix camí, si és millor que seguir
      const i0 = motor.idxDe(an.pts, wp.m), back = an.pts.slice(0, i0 + 1).reverse(), zb = motor.desnivell(back.map(p => [p[0], p[1], p[2], 0])), tb = motor.mide(wp.m, zb.up, zb.dn, f) * par;
      const zf = motor.desnivell(an.pts, i0, an.pts.length - 1);
      if (!an.circular && wp.m > an.total * .25 && tb + CRIT.guanyMin < tA && zb.up <= zf.up) cand.push({tipus: "tornada", P: {pts: back.map(p => [p[0], p[1], p[2]]), dist: wp.m, up: zb.up, dn: zb.dn, pendMax: Math.abs(an.pendMax)}, vies: null, min: tb, guany: tA - tb, prio: 2});
      // d) refugi, només si l'accés queda lluny
      const tAcc = cand.find(c => c.tipus === "acces") ? cand.find(c => c.tipus === "acces").min : Infinity;
      if (tAcc > CRIT.refugiSiAcces) {
        let best = -1, bc = Infinity, rf = null;
        for (const r of refugis) { const i = G.proper(r.lat, r.lon, 200); if (i >= 0 && D.dist[i] < bc) { bc = D.dist[i]; best = i; rf = r; } }
        if (best >= 0 && isFinite(bc) && hav(rf.lat, rf.lon, fi.lat, fi.lon) > 500) { const c = cami(D, G, best), P = await perfil(c.pts); cand.push({tipus: "refugi", desti: {nom: rf.nom, lat: rf.lat, lon: rf.lon, tel: rf.tel}, P, vies: resumVies(c.vies), min: motor.mide(P.dist, P.up, P.dn, f) * par, guany: 0, prio: 3}); }
      }
      cand.sort((a, b) => a.prio - b.prio || b.guany - a.guany);
      const c = cand[0]; if (!c) continue;
      out.push({tipus: c.tipus, desde: wp.id, desdeCodi: wp.codi, fins: c.fins || null, finsCodi: c.finsCodi || null, desti: c.desti || null, pts: c.P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]),
        dist: c.P.dist, up: Math.round(c.P.up), dn: Math.round(c.P.dn), pendMax: Math.round(c.P.pendMax), min: c.min, guany: c.guany, vies: c.vies, dia: diaIdx, auto: true, osm: c.tipus !== "tornada"});
    }
    return out.sort((a, b) => b.guany - a.guany).slice(0, CRIT.maxPlans).sort((a, b) => W.findIndex(w => w.id === a.desde) - W.findIndex(w => w.id === b.desde));
  }

  // ---------- Pla A+: ampliacions opcionals (anar i tornar a un cim, mirador, salt d'aigua, llac o refugi proper) ----------
  // Criteris: fora del pla A (> 150 m), afegeix 20–150 min, cap camí de més del 60 %, i cap a l'hora objectiu amb 15 min de marge.
  const INTERES = {cim: 3, mirador: 2.5, salt: 2.5, llac: 2.5, cova: 2, historia: 1.5, arqueo: 2, refugi: 1.5, coll: 1};
  async function plansAplus(an, osmD, ritme, diaIdx) {
    if (!osmD || !osmD.xarxa || !osmD.xarxa.length) return [];
    const G = graf(osmD.xarxa), f = ritme.factor || 1.2, par = 1 + (ritme.paradaH ?? 10) / 60, fi = an.wpts[an.wpts.length - 1], marge = an.objectiu - fi.t - 15;
    if (marge < 25) return []; // no hi ha temps per a cap ampliació
    const cands = (osmD.pois || []).filter(q => INTERES[q.cat] && q.nom).map(q => ({q, pr: motor.projecta(an.pts, q.lat, q.lon)})).filter(o => o.pr.dist > 150 && o.pr.dist < 2500);
    const out = [];
    for (const {q, pr} of cands.sort((a, b) => a.pr.dist - b.pr.dist).slice(0, 25)) {
      const i0 = motor.idxDe(an.pts, pr.m), p0 = an.pts[i0], src = G.proper(p0[0], p0[1], 120), dst = G.proper(q.lat, q.lon, 150); if (src < 0 || dst < 0) continue;
      const D = dijkstra(G, src, null, 6000); if (!isFinite(D.dist[dst])) continue;
      const c = cami(D, G, dst); if (c.pts.length < 2) continue;
      const P = await perfil(c.pts); if (P.pendMax > CRIT.pendMax || P.dist < 200) continue;
      const extra = (motor.mide(P.dist, P.up, P.dn, f) + motor.mide(P.dist, P.dn, P.up, f)) * par + 10;
      if (extra < 20 || extra > Math.min(150, marge)) continue;
      const w = an.wpts.filter(x => x.m <= pr.m).pop() || an.wpts[0], cimAlt = q.cat === "cim" && q.ele && an.max != null && q.ele > an.max;
      const valor = (INTERES[q.cat] + (cimAlt ? 1.5 : 0)) / Math.sqrt(extra / 60);
      const anada = P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
      out.push({tipus: "A+", dia: diaIdx, auto: true, desti: {nom: q.nom, cat: q.cat, lat: q.lat, lon: q.lon, ele: q.ele}, desdeCodi: w.codi, extraMin: Math.round(extra), valor,
        pts: [...anada, ...anada.slice(0, -1).reverse()]});
    }
    out.sort((a, b) => b.valor - a.valor);
    const tria = []; for (const p of out) { if (tria.length >= 2) break; if (tria.some(x => hav(x.desti.lat, x.desti.lon, p.desti.lat, p.desti.lon) < 800)) continue; tria.push(p); }
    return tria;
  }
  // ---------- Pla C: alternativa de mal temps des de la sortida (més baixa, més curta i per sota del tram exposat) ----------
  async function plaC(an, osmD, ritme, diaIdx) {
    const f = ritme.factor || 1.2, par = 1 + (ritme.paradaH ?? 10) / 60, z0 = an.pts[0][2] ?? 0, sostre = Math.min(z0 + 300, (an.max ?? z0 + 600) - 150), tA = an.marxa * par;
    const objectiu = Math.max(90, Math.min(240, tA * .55));
    if (osmD && osmD.xarxa && osmD.xarxa.length) {
      const G = graf(osmD.xarxa), src = G.proper(an.pts[0][0], an.pts[0][1], 150);
      if (src >= 0) {
        const D = dijkstra(G, src, null, 9000), cands = [];
        for (const q of (osmD.pois || []).filter(q => q.nom && ["refugi", "font", "mirador", "salt", "llac", "historia", "arqueo", "cova", "poble", "arbre", "cim", "coll"].includes(q.cat))) {
          if (q.ele != null && q.ele > sostre) continue;
          const dst = G.proper(q.lat, q.lon, 150); if (dst < 0 || dst === src || !isFinite(D.dist[dst])) continue;
          const c = cami(D, G, dst); if (c.pts.length < 2) continue;
          cands.push({q, c, d0: D.dist[dst]});
        }
        const triats = [];
        for (const o of cands.sort((a, b) => Math.abs(a.d0 - 4000) - Math.abs(b.d0 - 4000)).slice(0, 12)) {
          const P = await perfil(o.c.pts), alt = Math.max(...P.pts.map(p => p[2] ?? -1e9));
          if (P.pendMax > 40 || alt > sostre || P.dist < 800) continue;
          const t = (motor.mide(P.dist, P.up, P.dn, f) + motor.mide(P.dist, P.dn, P.up, f)) * par;
          if (t < 60 || t > Math.min(300, tA * .85)) continue;
          triats.push({o, P, t, valor: (INTERES[o.q.cat] || 1) - Math.abs(t - objectiu) / 60});
        }
        triats.sort((a, b) => b.valor - a.valor);
        if (triats[0]) { const {o, P, t} = triats[0], anada = P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
          return {tipus: "C", dia: diaIdx, auto: true, desti: {nom: o.q.nom, cat: o.q.cat, lat: o.q.lat, lon: o.q.lon}, minuts: Math.round(t), sostre: Math.round(Math.max(...anada.map(p => p[2] ?? -1e9))), pts: [...anada, ...anada.slice(0, -1).reverse()]}; }
      }
    }
    // sense camins o sense destí: el primer tram del pla A (fins que puja massa o a ~45 % del temps) i tornada
    let k = 0; const lim = an.sortida + objectiu / 2 / par;
    for (const w of an.wpts) { if ((w.ele ?? z0) > sostre || w.t > lim) break; k = an.wpts.indexOf(w); }
    const w = an.wpts[k]; if (!w || w.m < 1000) return null;
    const i1 = motor.idxDe(an.pts, w.m), anada = an.pts.slice(0, i1 + 1).map(p => [p[0], p[1], p[2]]);
    return {tipus: "C", dia: diaIdx, auto: true, desti: {nom: w.nom, codi: w.codi, lat: w.lat, lon: w.lon}, primerTram: true, pts: [...anada, ...anada.slice(0, -1).reverse()]};
  }
  // ---------- MIDE estimat ----------
  function mide(an, osmD, iso) {
    const mes = +(iso || isoAvui()).split("-")[1], hivern = [11, 12, 1, 2, 3].includes(mes);
    let tipus = {via: 0, pista: 0, sender: 0, res: 0}, sacMax = 0, n = 0;
    if (osmD && osmD.xarxa && osmD.xarxa.length) {
      const G = graf(osmD.xarxa);
      for (let i = 0; i < an.pts.length; i += 4) {
        const p = an.pts[i], j = G.proper(p[0], p[1], 30); n++;
        if (j < 0) { tipus.res++; continue; }
        const w = (G.adj[j][0] || [])[3]; if (!w) { tipus.res++; continue; }
        if (w.v <= 1) tipus.via++; else if (w.v === 2) tipus.pista++; else tipus.sender++;
        sacMax = Math.max(sacMax, w.sac);
      }
    }
    const fr = k => n ? tipus[k] / n : 0, pend = Math.abs(an.pendMax);
    // aïllament: distància màxima de la ruta a un accés amb vehicle
    let aill = 0; const acc = (osmD && osmD.accessos || []).filter(a => a.tipus !== "pista");
    if (acc.length) for (let i = 0; i < an.pts.length; i += 10) { const p = an.pts[i]; let m = Infinity; for (const a of acc) m = Math.min(m, hav(p[0], p[1], a.lat, a.lon)); aill = Math.max(aill, m); }
    let medi = 1 + (aill > 2000 ? 1 : 0) + (aill > 6000 || (an.max ?? 0) > 2200 ? 1 : 0) + (hivern && (an.max ?? 0) > 1500 ? 1 : 0); medi = Math.min(5, medi);
    let itin = fr("res") > .3 ? 4 : fr("res") > .1 || fr("sender") > .6 ? 3 : fr("sender") > .15 ? 2 : 1; if (!n) itin = null;
    let despl = sacMax >= 5 ? 5 : sacMax === 4 ? 4 : sacMax === 3 || pend > 45 ? 3 : sacMax === 2 || pend > 25 ? 2 : 1;
    return {medi, itinerari: itin, desplacament: despl, esforc: an.esforc, base: {aillament: Math.round(aill), sender: Math.round(fr("sender") * 100), pista: Math.round(fr("pista") * 100), via: Math.round(fr("via") * 100), sensecami: Math.round(fr("res") * 100), sacMax}, estimat: true};
  }

  // ---------- Solell / obaga per trams ----------
  async function vessants(an) {
    const out = [];
    for (const t of an.trams) {
      const a = an.wpts.find(w => w.codi === t.de), b = an.wpts.find(w => w.codi === t.a); if (!a || !b) { out.push(null); continue; }
      const c = {obaga: 0, solell: 0, llevant: 0, ponent: 0, pla: 0}, n = Math.max(3, Math.min(10, Math.round(t.dist / 250)));
      for (let k = 0; k < n; k++) {
        const p = motor.puntA(an.pts, a.m + (b.m - a.m) * (k + .5) / n), v = await dem.vessant(p[0], p[1]);
        if (!v) continue; if (v.pend < 8) { c.pla++; continue; }
        const g = v.aspecte; c[g >= 315 || g < 45 ? "obaga" : g < 135 ? "llevant" : g < 225 ? "solell" : "ponent"]++;
      }
      const tot = Object.values(c).reduce((s, x) => s + x, 0) || 1;
      out.push(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v / tot * 100)])));
    }
    return out;
  }
  return {CRIT, plansB, plansAplus, plaC, mide, vessants, perfil, graf, dijkstraDe: (G, src, max = 40000) => dijkstra(G, src, null, max)};
})();
