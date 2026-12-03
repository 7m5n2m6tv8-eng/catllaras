// Fita · plans Gratis, Plus i Guia Pro (SIMULATS: no es cobra res).
// - Gratis: crear rutes (importar GPX o dibuixar-les al mapa), seguir-les, exportar GPX, dades bàsiques i meteo del dia. Màxim 2 rutes.
// - Plus (senderista que vol anar segur): rutes il·limitades, mapes sense connexió, plans B automàtics, cobertura del 112, horaris amb
//   marge de llum, meteo per punts i mapa del temps, sol/ombra/abric per trams, «de punt a punt», què veiem, enviar rutes i informe de ritme.
// - Guia Pro: el treball amb clients (fitxes PDF, briefing, guia d'interpretació, IA, punt de trobada, plans A+/C i editor de plans).
// Mentre FITA_CONFIG.llicencies és false, el pla es tria al simulador de la pantalla de plans (per defecte, Pro: res no canvia per als usuaris actuals).
"use strict";
const subs = (() => {
  const PREUS = {plus: 19.99, pro: 79, fundador: 49, equip: 299}, PROVA = 14, NIV = {gratis: 0, plus: 1, pro: 2};
  // nivell mínim de cada funció
  const FUNC = {rutesIlimitades: "plus", offline: "plus", generacio: "plus", plans: "plus", meteo: "plus", cobertura: "plus", enviar: "plus", vistes: "plus", ritme: "plus",
    plansExtra: "pro", editorPlans: "pro", guia: "pro", fitxes: "pro", ia: "pro", editarPunts: "pro", trobada: "pro"};
  const NOM = {get gratis() { return t("Gratis"); }, plus: "Plus", get pro() { return t("Guia Pro"); }};
  const simulat = () => store.get("plaSimulat", "pro");
  function diesProva() { const t0 = store.get("provaInici", 0); return t0 ? Math.max(0, PROVA - Math.floor((Date.now() - t0) / 864e5)) : null; }
  function pla() {
    const pv = diesProva(), base = FITA_CONFIG.llicencies ? (llicencia.pro() && llicencia.dades() ? llicencia.dades().pla || "pro" : "gratis") : simulat();
    return pv && NIV[base] < NIV.pro ? "pro" : base;
  }
  const te = f => NIV[pla()] >= NIV[FUNC[f] || "gratis"];
  const maxRutes = () => pla() === "gratis" ? FITA_CONFIG.rutesGratis : Infinity;
  const potCrear = n => n < maxRutes();
  const eur = x => x.toLocaleString(LOCALE[LANG], {style: "currency", currency: "EUR", minimumFractionDigits: x % 1 ? 2 : 0});
  const enProva = () => { const p = diesProva(); return p > 0 && NIV[FITA_CONFIG.llicencies ? "gratis" : simulat()] < NIV.pro; };
  // ---------- pantalla de plans ----------
  const FILES = [
    ["Rutes", t => t("2 rutes"), t => t("Il·limitades"), t => t("Il·limitades")],
    ["Crear rutes tocant el mapa (pels senders) i importar o exportar GPX", 1, 1, 1],
    ["Seguir la ruta: on soc, brúixola, avís de fora de ruta", 1, 1, 1],
    ["Distància, desnivell, temps i meteo del dia", 1, 1, 1],
    ["Mapes sense connexió", 0, 1, 1],
    ["Escapatòries (plans B) automàtiques pels camins i cobertura del 112", 0, 1, 1],
    ["Horari de cada punt, marge de llum i calculadora «de punt a punt»", 0, 1, 1],
    ["Meteo per hores als punts de la ruta i mapa del temps", 0, 1, 1],
    ["Sol, ombra i quina roba portar a cada tram", 0, 1, 1],
    ["Què es veu des dels cims i miradors", 0, 1, 1],
    ["Enviar rutes amb un enllaç o un QR i informe del teu ritme", 0, 1, 1],
    ["Plans A+ i C, editor de plans i plans amb IA", 0, 0, 1],
    ["Guia d'interpretació, fils conductors i IA que redacta", 0, 0, 1],
    ["Fitxes PDF del client i del guia, punt de trobada, dades comercials i briefing", 0, 0, 1]
  ];
  function html(motiu) {
    const p = pla(), pv = diesProva(), cel = v => typeof v === "function" ? `<b>${v(t)}</b>` : v ? `<b class="ok">✓</b>` : `<span class="mut">—</span>`;
    const col = k => p === k ? "background:var(--sf2);border-radius:8px" : "";
    return `<button class="btn sm ghost tanca" data-tanca="fLegal">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${t("Plans de Fita")}</h1>
      ${motiu ? `<p class="small warn" style="margin-top:0">🔒 ${esc(motiu)}</p>` : ""}
      <p class="small" style="margin-top:0">${t("El teu pla: {0}", `<b>${NOM[p]}</b>`)}${enProva() ? " · " + t("prova gratuïta: queden {0} dies", pv) : ""}</p>
      <div style="overflow-x:auto"><table class="small" style="width:100%;border-collapse:collapse">
        <tr><th></th>${["gratis", "plus", "pro"].map(k => `<th style="padding:6px 4px;${col(k)}">${NOM[k]}<div class="xs mut" style="font-weight:600">${k === "gratis" ? "0 €" : t("{0}/any", eur(PREUS[k]))}</div></th>`).join("")}</tr>
        ${FILES.map(([n, a, b, c]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:6px 4px">${t(n)}</td><td style="text-align:center;${col("gratis")}">${cel(a)}</td><td style="text-align:center;${col("plus")}">${cel(b)}</td><td style="text-align:center;${col("pro")}">${cel(c)}</td></tr>`).join("")}
      </table></div>
      <p class="xs mut">${t("Preu de llançament per als 100 primers guies: Guia Pro a {0}/any mentre es mantingui la subscripció. Equips de 5 guies: {1}/any. IVA inclòs.", eur(PREUS.fundador), eur(PREUS.equip))}</p>
      <div class="fila" style="gap:6px;margin-top:8px">
        ${pv == null && p !== "pro" ? `<button class="btn ac" id="plProva">${t("Provar Guia Pro gratis {0} dies", PROVA)}</button>` : ""}
        ${p !== "plus" && p !== "pro" ? `<button class="btn" data-compra="plus">${t("Comprar Plus · {0}/any", eur(PREUS.plus))}</button>` : ""}
        ${p !== "pro" || enProva() ? `<button class="btn ac" data-compra="pro">${t("Comprar Guia Pro · {0}/any", eur(PREUS.pro))}</button>` : ""}
      </div>
      ${FITA_CONFIG.llicencies ? `<button class="btn sm ghost" id="plClau" style="margin-top:8px">${t("Ja tinc una clau de llicència")}</button>` : `
      <div class="card" style="background:var(--sf2);box-shadow:none;margin-top:12px"><b class="small">🧪 ${t("Simulador de plans")}</b>
        <p class="xs mut" style="margin:4px 0 8px">${t("Encara no es cobra res: tria un pla per veure com es veu l'app per a cada client. Els botons de compra només ho simulen.")}</p>
        <div class="seg" id="plSim">${["gratis", "plus", "pro"].map(k => `<button data-v="${k}" class="${simulat() === k ? "on" : ""}">${NOM[k]}</button>`).join("")}</div>
        <div class="fila" style="margin-top:6px"><button class="btn sm ghost" id="plReprova">${pv == null ? t("Començar la prova de {0} dies", PROVA) : t("Reiniciar la prova ({0} dies)", pv)}</button>${pv != null ? `<button class="btn sm ghost" id="plTreuProva">${t("Acabar la prova")}</button>` : ""}</div></div>`}`;
  }
  function obre(motiu) {
    C("legalCos").innerHTML = html(motiu); C("fLegal").classList.add("on");
    const fet = () => { obre(); if (typeof pintaTot === "function") pintaTot(); aplicaNav(); };
    if (C("plProva")) C("plProva").onclick = () => { store.set("provaInici", Date.now()); avis(t("Prova de Guia Pro activada: {0} dies", PROVA)); fet(); };
    if (C("plReprova")) C("plReprova").onclick = () => { store.set("provaInici", Date.now()); fet(); };
    if (C("plTreuProva")) C("plTreuProva").onclick = () => { store.del("provaInici"); fet(); };
    if (C("plSim")) C("plSim").onclick = e => { const b = e.target.closest("button"); if (!b) return; store.set("plaSimulat", b.dataset.v); fet(); };
    if (C("plClau")) C("plClau").onclick = () => legal.obrePro();
    $$("[data-compra]", C("legalCos")).forEach(b => b.onclick = () => {
      const k = b.dataset.compra;
      if (FITA_CONFIG.llicencies && FITA_CONFIG.compra) { window.open(FITA_CONFIG.compra, "_blank", "noopener"); return; }
      if (confirm(t("Simulació: aquí s'obriria el pagament de {0} ({1}/any) i arribaria una clau de llicència per correu. Vols activar ara el pla per provar-lo?", NOM[k], eur(PREUS[k])))) { store.set("plaSimulat", k); store.del("provaInici"); avis(t("Pla {0} activat (simulació)", NOM[k])); fet(); }
    });
  }
  // missatge de bloqueig: obre la pantalla de plans
  function bloqueja(f) {
    const M = {rutesIlimitades: t("Has arribat a les {0} rutes del pla gratuït.", FITA_CONFIG.rutesGratis), offline: t("Els mapes sense connexió són del pla Plus i Guia Pro."), enviar: t("Enviar rutes és del pla Plus i Guia Pro."), cobertura: t("La cobertura del 112 és del pla Plus i Guia Pro."), plans: t("Els plans B són del pla Plus i Guia Pro."), meteo: t("La meteo per punts és del pla Plus i Guia Pro."), editorPlans: t("Dibuixar plans i proposar-los amb IA és de Guia Pro.")};
    obre(M[f] || t("Aquesta funció és de Guia Pro."));
  }
  // pestanyes bloquejades (cadenat a la barra inferior)
  function aplicaNav() {
    $$("#nav button").forEach(b => { const k = b.dataset.v, bloc = (k === "guia" && !te("guia")) || (k === "meteo" && !te("meteo")); b.classList.toggle("bloc", bloc); });
    const bt = C("btPlans"); if (bt) bt.innerHTML = `⭐ ${t("Pla {0}", NOM[pla()])}${enProva() ? " · " + t("prova: {0} dies", diesProva()) : ""}`;
  }
  // pàgina de bloqueig d'una pestanya Pro
  function pagina(v) {
    const T = {guia: [t("Guia d'interpretació"), t("Història, llegendes, geologia, flora i fauna de cada punt, fils conductors i guió per a cada parada, redactats per explicar-ho al grup. També sense cobertura.")],
      meteo: [t("Meteo professional"), t("Previsió a l'hora de pas per cada punt i a la seva alçada, meteograma, mapa del temps amb vent, pluja, isòbares i fronts, i avisos segons els teus llindars.")]}[v];
    return `<div class="card buit" style="text-align:left"><h1 class="titol">🔒 ${T[0]}</h1><p>${T[1]}</p><p class="small mut">${t("És una funció de Guia Pro.")}</p>
      <div class="fila"><button class="btn ac" data-plans="1">${t("Veure els plans")}</button></div></div>`;
  }
  return {pla, te, potCrear, maxRutes, obre, bloqueja, aplicaNav, pagina, diesProva, enProva, PREUS, NOM};
})();
