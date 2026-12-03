// Fita · editor sobre el mapa: toca el mapa i el traçat segueix els camins d'OpenStreetMap (Dijkstra). Sense camí, en línia recta.
// Tres usos: (1) crear una ruta nova des de zero (un o diversos dies); (2) editar el traçat d'una ruta (afegir al final, a l'inici
// o dibuixar-la de nou); (3) dibuixar plans B, A+ i C (el pla A compta com a camí).
// Els camins de la zona es baixen d'OpenFreeMap a mesura que toques el mapa (o es fan servir els de la ruta).
"use strict";
const editor = (() => {
  const COL = {A: "#c2410c", B: "#e67e22", "A+": "#2e7d32", C: "#1f6fd1"};
  let E = null; // {mode: "nova"|"edita"|"pla", tipus, G, nA, osm, xarxa, zones, base, ini, fi, accions, eina, dies, cami}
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
  function node(lat, lon) {
    if (!E.G) return -1;
    let bA = -1, dA = 60; for (const k of E.nA) { const d = hav(lat, lon, E.G.N[k][0], E.G.N[k][1]); if (d < dA) { dA = d; bA = k; } }
    if (bA >= 0) return bA;
    return E.osm ? E.G.proper(lat, lon, 150) : -1;
  }
  function cami(a, b) { // a i b: [lat, lon]
    if (!E.cami) return null; const na = node(a[0], a[1]), nb = node(b[0], b[1]); if (na < 0 || nb < 0) return null;
    const D = expert.dijkstraDe(E.G, na, 40000); if (!isFinite(D.dist[nb])) return null;
    const out = []; for (let u = nb; u !== -1; u = D.prev[u]) out.push(E.G.N[u]); return out.reverse();
  }
  // camins de la zona (ruta nova o editada): es baixen d'OpenFreeMap quan el toc cau fora del que ja hi ha
  const dins = (z, la, lo) => la > z.s + .008 && la < z.n - .008 && lo > z.w + .01 && lo < z.e - .01;
  async function zona(lat, lon) {
    if (E.mode === "pla" || E.zones.some(z => dins(z, lat, lon)) || !navigator.onLine) return;
    const z = {s: lat - .035, n: lat + .035, w: lon - .05, e: lon + .05};
    E.carregant = true; C("edInfo").textContent = t("Baixant els camins de la zona…");
    try { const r = await ofm.camins(z); E.xarxa.push(...r.xarxa); E.zones.push(z); Object.assign(E, preparaGraf(E.xarxa)); } catch (e) { avis(t("No s'han pogut baixar els camins: es farà en línia recta"), "warn"); E.zones.push(z); }
    E.carregant = false;
  }
  // traçat actual: inici afegit (al revés) + base + final afegit
  const punts = () => unic([...E.ini.slice().reverse().flat(), ...E.base, ...E.fi.flat()]);
  const extrems = () => { const P = punts(); return P.length ? [P[0], P[P.length - 1]] : [null, null]; };
  async function toc(lat, lon) {
    if (!E) return; if (E.carregant) return avis(t("Un moment: s'estan baixant els camins…"));
    await zona(lat, lon); if (!E) return;
    const n = node(lat, lon), q = n >= 0 ? E.G.N[n] : [lat, lon], [a, b] = extrems();
    if (E.eina === "tall") {
      const P = punts(); if (P.length < 2) return;
      if (!E.tall) E.tall = {a: mesProper(P, lat, lon), b: null, taps: []};
      else if (E.tall.b == null) { let x = mesProper(P, lat, lon), y = E.tall.a; if (x < y) [x, y] = [y, x]; if (x - y < 2) return avis(t("Toca un altre punt del traçat per marcar el final del tram.")); E.tall.a = y; E.tall.b = x; }
      else E.tall.taps.push(q);
      return pinta();
    }
    if (E.eina === "ini" && a) { E.ini.push(cami(q, a) || [q, a]); E.accions.push("ini"); }
    else if (!b) { E.fi.push([q]); E.accions.push("fi"); }
    else { E.fi.push(cami(b, q) || [b, q]); E.accions.push("fi"); }
    pinta();
  }
  function pinta() {
    const pts = punts(), tocs = [...E.ini.map(s => s[0]), ...E.fi.map(s => s[s.length - 1])], senseCamins = E.mode === "pla" ? !(R && R.osm && R.osm.xarxa && R.osm.xarxa.length) : !E.xarxa.length && E.zones.length;
    const T = E.tall, marc = T && T.b != null ? pts.slice(T.a, T.b + 1) : null, tocsT = T ? [pts[T.a], ...(T.b != null ? [pts[T.b]] : []), ...T.taps] : [];
    mapa.setEdicio({pts: [...(E.dies || []).flat(), ...pts], tocs: pts.length ? [pts[0], ...tocs, ...tocsT] : [], col: COL[E.tipus], marc, extra: T && T.taps.length ? [pts[T.a], ...T.taps] : null});
    const n = pts.length >= 2;
    C("edInfo").innerHTML = !n ? (E.mode === "pla" ? t("Toca el mapa on comença el pla (millor sobre el pla A) i després els punts per on ha de passar.") : t("Toca el mapa on comença la ruta i després els punts per on ha de passar. El traçat segueix els senders."))
      : `<b>${fmtKm(km(pts))}</b>${E.dies && E.dies.length ? " · " + t("dia {0}", E.dies.length + 1) : ""}${senseCamins ? " · " + t("sense camins d'OSM: línies rectes") : ""}`;
    C("edCami").classList.toggle("on", E.cami); C("edDesfer").disabled = !E.accions.length && !E.tall; C("edDesa").disabled = !n;
    C("edTorna").style.display = E.mode !== "pla" && n ? "" : "none";
    C("edDesa").textContent = E.mode === "nova" ? t("Desar la ruta") : E.mode === "edita" ? t("Desar els canvis") : t("Desar el pla");
    if (E.eina === "tall") C("edInfo").innerHTML = !T ? t("Toca el punt on comença el tram que vols canviar.") : T.b == null ? t("Ara toca on acaba el tram.") : t("Toca per on ha de passar el traçat nou i prem «Aplicar el canvi».");
    C("edAplica").style.display = T && T.b != null ? "" : "none";
    C("edEines").style.display = E.mode === "edita" ? "" : "none"; $$("#edEines [data-eina]").forEach(b => b.classList.toggle("on", b.dataset.eina === E.eina));
    C("edCerca").style.display = E.mode === "pla" ? "none" : "";
    C("edDia").style.display = E.mode === "nova" && n ? "" : "none";
  }
  const nou = (mode, extra) => ({mode, tipus: "A", base: [], ini: [], fi: [], accions: [], eina: "fi", cami: true, G: null, nA: [], osm: 0, xarxa: [], zones: [], dies: [], tall: null, hist: [], ...extra});
  // índex del punt del traçat més proper a un toc
  const mesProper = (P, lat, lon) => { let b = 0, bd = Infinity; P.forEach((p, i) => { const d = hav(lat, lon, p[0], p[1]); if (d < bd) { bd = d; b = i; } }); return b; };
  // substituir un tram: [inici del tram] → punts tocats → [final del tram] pels camins
  function aplicaTall() {
    const P = punts(), T = E.tall; if (!T || T.b == null) return;
    const seq = [P[T.a], ...T.taps, P[T.b]], nou = [];
    for (let k = 1; k < seq.length; k++) { const c = cami(seq[k - 1], seq[k]) || [seq[k - 1], seq[k]]; nou.push(...(k > 1 ? c.slice(1) : c)); }
    E.hist.push(P); E.base = unic([...P.slice(0, T.a), ...nou, ...P.slice(T.b + 1)]); E.ini = []; E.fi = []; E.accions.push("tall"); E.tall = null; E.eina = "fi"; pinta();
  }
  function mostra(titol) { C("mEdit").style.display = "block"; C("edForm").innerHTML = ""; C("edCercaR").innerHTML = ""; C("edTitol").textContent = titol; mapa.posaToc(toc); pinta(); }
  // (3) plans B, A+ i C
  function obre(tipus) {
    if (!R || !an()) return avis(t("Primer obre una ruta"), "warn");
    E = nou("pla", {tipus, ...preparaGraf(R.osm && R.osm.xarxa || [], an().pts)});
    mostra(t("Dibuixant el pla {0}", tipus));
  }
  // (1) ruta nova
  function obreNova() { E = nou("nova"); mapa.setEdicio(null); mostra(t("Nova ruta")); }
  // (2) editar el traçat de la ruta oberta (dia actual)
  function obreEdicio() {
    if (!R || !an()) return avis(t("Primer obre una ruta"), "warn");
    E = nou("edita", {base: R.dies[D].pts.map(p => [p[0], p[1]]), xarxa: (R.osm && R.osm.xarxa || []).slice()});
    if (E.xarxa.length) { Object.assign(E, preparaGraf(E.xarxa)); const bb = an().bbox; E.zones.push({s: bb.s - .01, n: bb.n + .01, w: bb.w - .015, e: bb.e + .015}); }
    mostra(t("Editant el traçat"));
  }
  function tanca() { E = null; mapa.posaToc(null); mapa.setEdicio(null); C("mEdit").style.display = "none"; }
  const perfil = async pts => { let P; try { P = await expert.perfil(pts); } catch (e) { P = {pts: pts.map(p => [p[0], p[1], null])}; } return P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]); };
  async function desa() {
    if (!E || punts().length < 2) return;
    if (E.mode === "nova") return formulari();
    const pts = punts(); C("edDesa").disabled = true; C("edInfo").textContent = t("Calculant cotes i desnivell…");
    const net = await perfil(pts);
    if (E.mode === "edita") {
      R.dies[D].pts = net; R.tracatEditat = Date.now(); tanca(); await recalcula();
      avis(subs.te("generacio") && R.fitxa ? t("Traçat desat. Torna a generar la fitxa per actualitzar plans, meteo i guia.") : t("Traçat desat: {0}", fmtKm(km(pts)))); return;
    }
    const tipus = E.tipus; R.plans = R.plans || []; const n = R.plans.filter(p => p.tipus === tipus).length;
    const codi = tipus === "B" ? "B" + (R.plans.filter(p => /^B/.test(p.codi)).length + 1) : tipus + (n ? n + 1 : "");
    const nom = prompt(t("Nom del pla"), codi === "C" ? t("Pla C") : codi) || codi;
    R.plans.push({id: uid(), codi, tipus, nom, dia: D, quan: "", dibuixat: true, pts: net});
    tanca(); await recalcula(); avis(t("Pla {0} desat: {1}", codi, fmtKm(km(pts))));
  }
  // ruta nova: dades abans de crear-la
  function formulari() {
    const dema = isoSuma(isoAvui(), 1);
    C("edForm").innerHTML = `<label class="camp" style="margin-top:6px">${t("Nom de la ruta")}<input id="edNom" placeholder="${esc(t("p. ex. Pic i estanys de …"))}"></label>
      <div class="g2"><label class="camp">${t("Data")}<input type="date" id="edData" value="${dema}"></label><label class="camp">${t("Sortida")}<input type="time" id="edHora" value="09:00"></label></div>
      <label class="camp">${t("Arribada objectiu")} <span class="xs mut">(${t("opcional")})</span><input type="time" id="edObj"></label>
      <div class="fila"><button class="btn sm ac" id="edCrea">${t("Crear la ruta")}</button><button class="btn sm ghost" id="edTornaDib">${t("Seguir dibuixant")}</button></div>`;
    C("edNom").focus(); C("mEdit").scrollTop = C("mEdit").scrollHeight;
    C("edTornaDib").onclick = () => { C("edForm").innerHTML = ""; };
    C("edCrea").onclick = async () => {
      C("edCrea").disabled = true; C("edInfo").textContent = t("Calculant cotes i desnivell…");
      const dies = [...E.dies, punts()].filter(d => d.length >= 2), out = [];
      for (const d of dies) out.push(await perfil(d));
      const nom = C("edNom").value.trim() || t("Ruta nova"), dades = {data: C("edData").value || dema, sortida: C("edHora").value || "09:00", objectiu: C("edObj").value || ""};
      tanca(); window.novaRutaDibuixada(out, nom, dades);
    };
  }
  // ruta nova de diversos dies: el dia següent comença on acaba aquest
  function diaSeguent() { const P = punts(); if (P.length < 2) return; E.dies.push(P); const f = P[P.length - 1]; E.ini = []; E.base = []; E.fi = [[f]]; E.accions = []; avis(t("Dia {0}: comença on acaba el dia anterior. Toca el recorregut.", E.dies.length + 1)); pinta(); }
  // cerca de llocs (Photon, d'OpenStreetMap; si falla, Nominatim)
  async function cerca() {
    const q = C("edCercaQ").value.trim(), el = C("edCercaR"); if (!q) return;
    if (!navigator.onLine) { el.innerHTML = `<p class="xs mut">${t("Sense connexió per cercar.")}</p>`; return; }
    el.innerHTML = `<p class="xs mut">${t("Cercant…")}</p>`;
    const c = mapa.centre(), lg = ["de", "en", "fr"].includes(LANG) ? "&lang=" + LANG : "";
    let L = [];
    try { const j = await (await fetchT(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=${c[0].toFixed(3)}&lon=${c[1].toFixed(3)}${lg}`, 12000)).json();
      L = j.features.map(f => ({nom: f.properties.name, desc: [f.properties.osm_value, f.properties.city || f.properties.county, f.properties.state, f.properties.country].filter(Boolean).join(" · "), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0]})); }
    catch (e) { try { const j = await (await fetchT(`https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=${LANG}&q=${encodeURIComponent(q)}`, 12000)).json(); L = j.map(x => ({nom: x.display_name.split(",")[0], desc: x.display_name.split(",").slice(1, 4).join(","), lat: +x.lat, lon: +x.lon})); } catch (e2) {} }
    el.innerHTML = L.length ? L.map((x, i) => `<button class="btn sm ghost" data-lloc="${i}" style="display:block;width:100%;text-align:left;margin:3px 0"><b>${esc(x.nom || "")}</b> <span class="xs mut">${esc(x.desc)}</span></button>`).join("") : `<p class="xs mut">${t("No he trobat res.")}</p>`;
    $$("[data-lloc]", el).forEach(b => b.onclick = () => { const x = L[+b.dataset.lloc]; mapa.centra(x.lat, x.lon, 15); el.innerHTML = ""; });
  }
  function init() {
    window.triaDibuix = () => { if (E) return tanca(); const el = C("edTria"); el.style.display = el.style.display === "flex" ? "none" : "flex"; };
    C("edTria").onclick = e => { const b = e.target.closest("[data-edtipus]"); if (!b) return; C("edTria").style.display = "none"; obre(b.dataset.edtipus); };
    C("edDesfer").onclick = () => { if (!E) return; if (E.tall) { if (E.tall.taps.length) E.tall.taps.pop(); else E.tall = null; return pinta(); } if (!E.accions.length) return; const a = E.accions.pop(); if (a === "tall") { E.base = E.hist.pop(); E.ini = []; E.fi = []; } else (a === "ini" ? E.ini : E.fi).pop(); pinta(); };
    C("edAplica").onclick = () => { if (E) aplicaTall(); };
    C("edCami").onclick = () => { if (E) { E.cami = !E.cami; pinta(); } };
    C("edTorna").onclick = () => { if (!E) return; const [a] = extrems(); if (a) { E.eina = "fi"; toc(a[0], a[1]); } };
    C("edEines").onclick = e => { const b = e.target.closest("[data-eina]"); if (!b || !E) return;
      if (b.dataset.eina === "nou") { if (!confirm(t("Esborrar el traçat d'aquest dia i dibuixar-lo de nou?"))) return; E.base = []; E.ini = []; E.fi = []; E.accions = []; E.eina = "fi"; }
      else { E.eina = b.dataset.eina; E.tall = null; } pinta(); };
    C("edDia").onclick = diaSeguent;
    C("edCercaB").onclick = cerca; C("edCercaQ").onkeydown = e => { if (e.key === "Enter") cerca(); };
    C("edGps").onclick = () => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(p => mapa.centra(p.coords.latitude, p.coords.longitude, 15), () => avis(t("No s'ha pogut obtenir la posició"), "warn"), {enableHighAccuracy: true, timeout: 15000}); };
    C("edCancela").onclick = tanca; C("edDesa").onclick = desa;
  }
  return {init, obre, obreNova, obreEdicio, tanca, actiu: () => !!E, toc, punts: () => E ? punts().length : 0};
})();
