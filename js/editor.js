// Fita · editor sobre el mapa: toca el mapa i el traçat segueix els camins d'OpenStreetMap (Dijkstra). Sense camí, en línia recta.
// Dos usos: (1) dibuixar plans B, A+ i C d'una ruta (el pla A compta com a camí); (2) crear una ruta nova des de zero:
// els camins de la zona es baixen d'OpenFreeMap a mesura que toques el mapa.
// En desar: cotes del model del terreny, distància, desnivell i temps MIDE.
"use strict";
const editor = (() => {
  const COL = {A: "#c2410c", B: "#e67e22", "A+": "#2e7d32", C: "#1f6fd1"};
  let E = null; // {tipus, nova, G, nA, osm, xarxa, zones, segs:[{toc, pts}], cami}
  const unic = pts => pts.filter((p, i) => !i || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  const km = pts => { let m = 0; for (let i = 1; i < pts.length; i++) m += hav(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); return m; };

  // graf: camins d'OSM + (per als plans) el track del pla A enllaçat amb el camí més proper a menys de 25 m
  function preparaGraf(xarxa, A) {
    const G = expert.graf(xarxa), osmN = G.N.length, nA = [];
    (A || []).forEach((p, i) => { const k = G.N.length; G.N.push([p[0], p[1]]); G.adj.push([]); nA.push(k);
      if (i) { const d = hav(A[i - 1][0], A[i - 1][1], p[0], p[1]); G.adj[k - 1].push([k, d, d, null]); G.adj[k].push([k - 1, d, d, null]); }
      const o = osmN ? G.proper(p[0], p[1], 25) : -1; if (o >= 0 && o < osmN) { const d = hav(p[0], p[1], G.N[o][0], G.N[o][1]); G.adj[k].push([o, d, d, null]); G.adj[o].push([k, d, d, null]); } });
    return {G, nA, osm: osmN};
  }
  // node del graf més proper a un punt: el pla A té preferència si és a menys de 60 m
  function node(lat, lon) {
    if (!E.G) return -1;
    let bA = -1, dA = 60; for (const k of E.nA) { const d = hav(lat, lon, E.G.N[k][0], E.G.N[k][1]); if (d < dA) { dA = d; bA = k; } }
    if (bA >= 0) return bA;
    return E.osm ? E.G.proper(lat, lon, 150) : -1;
  }
  function ruta(a, b) {
    if (!E.cami || a < 0 || b < 0) return null;
    const D = expert.dijkstraDe(E.G, a, 40000); if (!isFinite(D.dist[b])) return null;
    const out = []; for (let u = b; u !== -1; u = D.prev[u]) out.push(E.G.N[u]); return out.reverse();
  }
  // ruta nova: baixa els camins de la zona del toc si encara no hi són
  const dins = (z, la, lo) => la > z.s + .008 && la < z.n - .008 && lo > z.w + .01 && lo < z.e - .01;
  async function zona(lat, lon) {
    if (!E.nova || E.zones.some(z => dins(z, lat, lon))) return;
    if (!navigator.onLine) return;
    const z = {s: lat - .035, n: lat + .035, w: lon - .05, e: lon + .05};
    E.carregant = true; C("edInfo").textContent = t("Baixant els camins de la zona…");
    try { const r = await ofm.camins(z); E.xarxa.push(...r.xarxa); E.zones.push(z); Object.assign(E, preparaGraf(E.xarxa)); } catch (e) { avis(t("No s'han pogut baixar els camins: es farà en línia recta"), "warn"); E.zones.push(z); }
    E.carregant = false;
  }
  async function toc(lat, lon) {
    if (!E) return; if (E.carregant) return avis(t("Un moment: s'estan baixant els camins…"));
    await zona(lat, lon); if (!E) return;
    const n = node(lat, lon), q = n >= 0 ? E.G.N[n] : [lat, lon];
    if (!E.segs.length) E.segs.push({toc: q, pts: [q]});
    else { const prev = E.segs[E.segs.length - 1], r = ruta(node(prev.toc[0], prev.toc[1]), n); E.segs.push({toc: q, pts: r || [prev.toc, q]}); }
    pinta();
  }
  const punts = () => unic(E.segs.flatMap(s => s.pts));
  function pinta() {
    const pts = punts(), senseCamins = E.nova ? !E.xarxa.length && E.zones.length : !(R && R.osm && R.osm.xarxa && R.osm.xarxa.length);
    mapa.setEdicio({pts, tocs: E.segs.map(s => s.toc), col: COL[E.tipus]});
    C("edInfo").innerHTML = E.segs.length < 2 ? (E.nova ? t("Toca el mapa on comença la ruta i després els punts per on ha de passar. El traçat segueix els senders.") : t("Toca el mapa on comença el pla (millor sobre el pla A) i després els punts per on ha de passar."))
      : `<b>${fmtKm(km(pts))}</b> · ${E.segs.length} ${t("punts")}${senseCamins ? " · " + t("sense camins d'OSM: línies rectes") : ""}`;
    C("edCami").classList.toggle("on", E.cami); C("edDesfer").disabled = !E.segs.length; C("edDesa").disabled = E.segs.length < 2;
    C("edTorna").style.display = E.nova && E.segs.length >= 2 ? "" : "none"; C("edDesa").textContent = E.nova ? t("Desar la ruta") : t("Desar el pla");
  }
  function obre(tipus) {
    if (!R || !an()) return avis(t("Primer obre una ruta"), "warn");
    E = {tipus, segs: [], cami: true, ...preparaGraf(R.osm && R.osm.xarxa || [], an().pts)};
    C("mEdit").style.display = "block"; C("edTitol").textContent = t("Dibuixant el pla {0}", tipus);
    mapa.posaToc(toc); pinta();
  }
  // crear una ruta nova des de zero
  function obreNova() {
    E = {tipus: "A", nova: true, segs: [], cami: true, G: null, nA: [], osm: 0, xarxa: [], zones: []};
    C("mEdit").style.display = "block"; C("edTitol").textContent = t("Nova ruta");
    mapa.posaToc(toc); mapa.setEdicio(null); pinta();
  }
  function tanca() { E = null; mapa.posaToc(null); mapa.setEdicio(null); C("mEdit").style.display = "none"; }
  async function desa() {
    if (!E || E.segs.length < 2) return;
    const tipus = E.tipus, pts = punts(); C("edDesa").disabled = true; C("edInfo").textContent = t("Calculant cotes i desnivell…");
    let P; try { P = await expert.perfil(pts); } catch (e) { P = {pts: pts.map(p => [p[0], p[1], null])}; }
    const net = P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
    if (E.nova) { const nom = prompt(t("Nom de la ruta"), t("Ruta nova")) ; if (nom === null) { pinta(); return; } tanca(); return window.novaRutaDibuixada(net, nom || t("Ruta nova")); }
    R.plans = R.plans || []; const n = R.plans.filter(p => p.tipus === tipus).length;
    const codi = tipus === "B" ? "B" + (R.plans.filter(p => /^B/.test(p.codi)).length + 1) : tipus + (n ? n + 1 : "");
    const nom = prompt(t("Nom del pla"), codi === "C" ? t("Pla C") : codi) || codi;
    R.plans.push({id: uid(), codi, tipus, nom, dia: D, quan: "", dibuixat: true, pts: net});
    tanca(); await recalcula(); avis(t("Pla {0} desat: {1}", codi, fmtKm(km(pts))));
  }
  function init() {
    window.triaDibuix = () => { if (E) return tanca(); const el = C("edTria"); el.style.display = el.style.display === "flex" ? "none" : "flex"; };
    C("edTria").onclick = e => { const b = e.target.closest("[data-edtipus]"); if (!b) return; C("edTria").style.display = "none"; obre(b.dataset.edtipus); };
    C("edDesfer").onclick = () => { if (E && E.segs.length) { E.segs.pop(); pinta(); } };
    C("edCami").onclick = () => { if (E) { E.cami = !E.cami; pinta(); } };
    C("edTorna").onclick = () => { if (E && E.segs.length >= 2) toc(E.segs[0].toc[0], E.segs[0].toc[1]); };
    C("edCancela").onclick = tanca; C("edDesa").onclick = desa;
  }
  return {init, obre, obreNova, tanca, actiu: () => !!E, toc, punts: () => E ? E.segs.length : 0};
})();
