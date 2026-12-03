// Fita · editor de plans sobre el mapa: toca el mapa i el traçat segueix els camins d'OpenStreetMap
// (Dijkstra sobre la xarxa desada amb la ruta, amb el pla A inclòs com a camí). Sense camí, en línia recta.
// En desar: cotes del model del terreny, distància, desnivell i temps MIDE com qualsevol pla importat.
"use strict";
const editor = (() => {
  const COL = {B: "#e67e22", "A+": "#2e7d32", C: "#1f6fd1"};
  let E = null; // {tipus, G, nA, segs:[{toc, pts}], cami}
  const unic = pts => pts.filter((p, i) => !i || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  const km = pts => { let m = 0; for (let i = 1; i < pts.length; i++) m += hav(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); return m; };

  // graf: camins d'OSM + el track del pla A (enllaçat amb el camí més proper a menys de 25 m)
  function preparaGraf() {
    const xarxa = R.osm && R.osm.xarxa || [], A = an().pts, G = expert.graf(xarxa), osmN = G.N.length, nA = [];
    A.forEach((p, i) => { const k = G.N.length; G.N.push([p[0], p[1]]); G.adj.push([]); nA.push(k);
      if (i) { const d = hav(A[i - 1][0], A[i - 1][1], p[0], p[1]); G.adj[k - 1].push([k, d, d, null]); G.adj[k].push([k - 1, d, d, null]); }
      const o = osmN ? G.proper(p[0], p[1], 25) : -1; if (o >= 0 && o < osmN) { const d = hav(p[0], p[1], G.N[o][0], G.N[o][1]); G.adj[k].push([o, d, d, null]); G.adj[o].push([k, d, d, null]); } });
    return {G, nA, osm: osmN};
  }
  // node del graf més proper al toc: el pla A té preferència si és a menys de 60 m
  function node(lat, lon) {
    let bA = -1, dA = 60; for (const k of E.nA) { const d = hav(lat, lon, E.G.N[k][0], E.G.N[k][1]); if (d < dA) { dA = d; bA = k; } }
    if (bA >= 0) return bA;
    return E.osm ? E.G.proper(lat, lon, 150) : -1;
  }
  function ruta(a, b) {
    if (!E.cami || a < 0 || b < 0) return null;
    const D = expert.dijkstraDe(E.G, a, 40000); if (!isFinite(D.dist[b])) return null;
    const out = []; for (let u = b; u !== -1; u = D.prev[u]) out.push(E.G.N[u]); return out.reverse();
  }
  function toc(lat, lon) {
    if (!E) return;
    const n = node(lat, lon), q = n >= 0 ? E.G.N[n] : [lat, lon];
    if (!E.segs.length) E.segs.push({n, toc: q, pts: [q]});
    else { const prev = E.segs[E.segs.length - 1], r = ruta(prev.n, n); E.segs.push({n, toc: q, pts: r || [prev.toc, q]}); }
    pinta();
  }
  const punts = () => unic(E.segs.flatMap(s => s.pts));
  function pinta() {
    const pts = punts();
    mapa.setEdicio({pts, tocs: E.segs.map(s => s.toc), col: COL[E.tipus]});
    C("edInfo").innerHTML = E.segs.length < 2 ? t("Toca el mapa on comença el pla (millor sobre el pla A) i després els punts per on ha de passar.") : `<b>${fmtKm(km(pts))}</b> · ${E.segs.length} ${t("punts")}${R.osm && R.osm.xarxa && R.osm.xarxa.length ? "" : " · " + t("sense camins d'OSM: línies rectes")}`;
    C("edCami").classList.toggle("on", E.cami); C("edDesfer").disabled = !E.segs.length; C("edDesa").disabled = E.segs.length < 2;
  }
  function obre(tipus) {
    if (!R || !an()) return avis(t("Primer obre una ruta"), "warn");
    E = {tipus, segs: [], cami: true, ...preparaGraf()};
    C("mEdit").style.display = "block"; C("edTitol").textContent = t("Dibuixant el pla {0}", tipus);
    mapa.posaToc(toc); pinta();
  }
  function tanca() { E = null; mapa.posaToc(null); mapa.setEdicio(null); C("mEdit").style.display = "none"; }
  async function desa() {
    if (!E || E.segs.length < 2) return;
    const tipus = E.tipus, pts = punts(); C("edDesa").disabled = true; C("edInfo").textContent = t("Calculant cotes i desnivell…");
    let P; try { P = await expert.perfil(pts); } catch (e) { P = {pts: pts.map(p => [p[0], p[1], null])}; }
    R.plans = R.plans || []; const n = R.plans.filter(p => p.tipus === tipus).length;
    const codi = tipus === "B" ? "B" + (R.plans.filter(p => /^B/.test(p.codi)).length + 1) : tipus + (n ? n + 1 : "");
    const nom = prompt(t("Nom del pla"), codi === "C" ? t("Pla C") : codi) || codi;
    R.plans.push({id: uid(), codi, tipus, nom, dia: D, quan: "", dibuixat: true, pts: P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])])});
    tanca(); await recalcula(); avis(t("Pla {0} desat: {1}", codi, fmtKm(km(pts))));
  }
  function init() {
    C("mDibuixa").onclick = () => { if (E) return tanca(); const el = C("edTria"); el.style.display = el.style.display === "flex" ? "none" : "flex"; };
    C("edTria").onclick = e => { const b = e.target.closest("[data-edtipus]"); if (!b) return; C("edTria").style.display = "none"; obre(b.dataset.edtipus); };
    C("edDesfer").onclick = () => { if (E && E.segs.length) { E.segs.pop(); pinta(); } };
    C("edCami").onclick = () => { if (E) { E.cami = !E.cami; pinta(); } };
    C("edCancela").onclick = tanca; C("edDesa").onclick = desa;
  }
  return {init, obre, tanca, actiu: () => !!E, toc, punts: () => E ? E.segs.length : 0};
})();
