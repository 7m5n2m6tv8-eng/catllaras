// Fita · intel·ligència integrada.
// El cervell principal és el SISTEMA EXPERT (expert.js, motor.js, guia.js, cobertura.js): gratuït, sense clau, en tots els idiomes.
// Amb connexió consulta internet (OpenStreetMap, relleu, Wikipedia, iNaturalist, antenes, Open-Meteo) per crear la ruta amb precisió;
// sense connexió treballa amb el que ja té desat.
// Motors de conversa, per ordre: IA al mòbil (WebLLM, opcional, sense connexió) · IA del navegador (Chrome) · Claude (opcional, clau pròpia) · assistent local.
"use strict";
const ia = (() => {
  const SDK_URL = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.8.0/+esm", MODEL = "claude-opus-5-5";
  const WEBLLM_URL = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.88/+esm", LLM_MODEL = "Qwen3-1.7B-q4f16_1-MLC";
  let cfg = Object.assign({motor: "auto", clau: "", web: false, llm: false}, store.get("ia", {}));
  let sdk = null, sessioDisp = null, llm = null, llmCarregant = null, historial = [];
  const NOM_LANG = {es: "Spanish", ca: "Catalan", fr: "French", it: "Italian", de: "German", en: "English"};

  // ---------- Coneixement de base (per als models de llenguatge) ----------
  const CONEIXEMENT = () => `You are the assistant inside Fita, the app of a professional mountain guide (hiking and trekking with clients, Spain and Europe). Talk like an expert fellow guide: short, actionable sentences. Always answer in ${NOM_LANG[LANG]}.

WORKING CRITERIA (learned from real route sheets and active guides):
- Plan A with cut-off times at decision points. The cut-off is the latest time to leave that point and still arrive at the end before the target time or before the "safe time" (sunset − 30 min), with the group's pace and stops.
- Decision points: right before the demanding section (steep climb, summit, equipped passage, exposed ridge) and at the start (A or C depending on weather).
- Plan B: 2–4 per day, only good ones. Each solves a real problem (late for daylight, bad weather, someone who cannot continue, a passage that cannot be done). Mostly cut-offs of plan A from key junctions. No plan B next to a village or road. A hut only when far from everything. Going back is valid if better than continuing. A shortcut must save ≥ 30 min and ≥ 20 %. No little-used paths or slopes > 60 %.
- Plan C: complete alternative for bad weather decided at the start (low, short, sheltered circuit with a training workshop).
- Usual thresholds: sustained wind > 50 km/h or gusts > 70 km/h on ridges → C before leaving, B on route; thunderstorm → C, suspend exposed sections; snow or 0 °C level below the route → C; fog with visibility < 100 m on open ground → B; night < −5 °C without gear → C or B; cut-off exceeded → that point's B.
- Pace: MIDE method (5 km/h flat, 400 m/h up, 600 m/h down) × group factor (1.0 experts; 1.2 standard; 1.35 beginners or bivouac pack; 1.5 slow) + stops. Times are estimates the guide validates.
- Leading: guide in front at the pace of the slowest, a sweeper at the back, regroup at every point and junction, headcount at start, decisions and end. External contact informed at start and arrival, with an alert time.
- Emergency (PAS): Protect, Alert (112 with point code, WGS84 and UTM coordinates, what happened, people affected), Help. Injured who cannot walk or hypothermia with confusion: do not walk them down; insulate, keep warm, wait for rescue.
- Interpretation: at each point 2–4 sentences told standing and one question for the group; legends told as legends.
RULES: Use ONLY the data provided (route, state, weather, verified answer). If data is missing, say what to check. Never invent phone numbers, rules, forecasts or times. Safety first; the final decision is always the guide's. Max 120 words unless asked. Use **bold** for the key figure or decision.`;

  // ---------- Utilitats ----------
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w\s:,.]/g, " ");
  const hi = (q, ks) => ks.some(k => q.includes(k));
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
  let fonts = () => null;
  // noms dels plans en l'idioma actual
  function nomPla(p) {
    if (!p.auto) return p.nom;
    if (p.tipus === "drecera") return t("Drecera de {0} a {1}", p.desdeCodi, p.finsCodi) + (p.vies && p.vies.noms && p.vies.noms[0] ? " · " + p.vies.noms[0] : "");
    if (p.tipus === "acces") return t("Sortida a {0}", p.desti && p.desti.nom ? p.desti.nom : t(p.desti && p.desti.tipus === "poble" ? "poble" : "carretera")) + (p.vies && p.vies.noms && p.vies.noms[0] ? " · " + p.vies.noms[0] : "");
    if (p.tipus === "tornada") return t("Tornar a l'inici des de {0}", p.desdeCodi);
    if (p.tipus === "refugi") return t("Refugi: {0}", p.desti && p.desti.nom ? p.desti.nom : t("refugi proper"));
    if (p.tipus === "A+") return t("Ampliació a {0}", p.desti && p.desti.nom || "?") + (p.extraMin ? " (+" + fmtDur(p.extraMin) + ")" : "");
    if (p.tipus === "C") return p.primerTram ? t("Pla C: primer tram fins a {0} i tornada", p.desti.codi + " " + p.desti.nom) : t("Pla C: {0}, anar i tornar per baix", p.desti && p.desti.nom || "?");
    return p.nom || p.codi;
  }
  function estatText(E) {
    if (!E || !E.ruta) return "No active route.";
    const {ruta, an, d, seg} = E, w = an.wpts, f = ruta.fitxa || {};
    let s = `ROUTE: ${ruta.nom}. Day ${d + 1}/${ruta.dies.length}, date ${ruta.dies[d].data}, start ${ruta.dies[d].sortida}.\n`;
    s += `Total ${fmtKm(an.total)} +${Math.round(an.up)}/−${Math.round(an.dn)} m, altitude ${an.min ?? "?"}–${an.max ?? "?"} m, walking ${fmtDur(an.marxa)}, arrival ${fmtHora(an.arribada)}, pace ×${an.factor}, MIDE effort ${an.esforc}.\n`;
    s += `Sunset ${fmtHora(an.posta)}, safe time ${fmtHora(an.segur)}, margin ${fmtDur(an.marge)}.\n`;
    s += `POINTS (code · name · alt · km · planned · cut-off): ` + w.map(x => `${x.codi} ${x.nom} ${Math.round(x.ele ?? 0)}m km${(x.m / 1000).toFixed(1)} ${fmtHora(x.t)}${x.decisio ? " cut-off " + fmtHora(x.limit) : ""}`).join("; ") + "\n";
    s += `SECTIONS: ` + an.trams.map(t2 => `${t2.de}→${t2.a} ${(t2.dist / 1000).toFixed(1)}km +${Math.round(t2.up)}/−${Math.round(t2.dn)} max${Math.round(t2.pendMax)}% ${fmtDur(t2.min)}`).join("; ") + "\n";
    const pls = (ruta.plansCalc || []).filter(p => p.dia === d); if (pls.length) s += `PLANS B/C: ` + pls.map(p => `${p.codi} ${nomPla(p)} from ${p.desdeCodi}: ${fmtKm(p.dist || 0)} ${fmtDur(p.min)}`).join("; ") + "\n";
    if (f.llindars) s += `THRESHOLDS: ` + f.llindars.map(l => `${l.factor}: ${l.llindar} → ${l.pla}`).join("; ") + "\n";
    if (ruta.cob && ruta.cob[d]) s += `MOBILE COVERAGE (estimated): ${ruta.cob[d].pct}% of route; without coverage: ${ruta.cob[d].trams.map(x => x.de + "–" + x.a).join(", ") || "none long"}.\n`;
    const gd = ruta.guia || {}, rs = gd.resums || {};
    if (rs.clima) s += `CLIMATE NORMALS: ${rs.clima}\n`; if (rs.senders) s += `WAYMARKED TRAILS: ${rs.senders}\n`; if (rs.zona) s += `AREA: ${rs.zona}\n`;
    for (const k of ["historia", "llegendes", "arqueologia", "paleontologia", "geologia", "natura", "flora", "fauna"]) if (rs[k]) s += `${k.toUpperCase()}: ${rs[k].replace(/\n/g, " ").slice(0, 600)}\n`;
    s += `WEATHER: ${meteo.resum(ruta, an, d)}\nNOW ${fmtHora(E.ara)} · phase: ${E.fase.txt}.`;
    if (seg && seg.m != null) s += ` Position km ${(seg.m / 1000).toFixed(2)}, delay ${fmtDur(seg.retard)}.${seg.next ? ` Next ${seg.next.w.codi} ${seg.next.w.nom} in ${fmtKm(seg.next.dist, 2)}, ETA ${fmtHora(seg.next.eta)}.` : ""}${seg.fi ? ` End in ${fmtKm(seg.fi.dist)}, ETA ${fmtHora(seg.fi.eta)}.` : ""}`;
    return s;
  }

  // ---------- Assistent local (sistema expert de conversa) ----------
  const K = {
    sortida: ["sortida", "salida", "sortim", "salimos", "depart", "abfahrt", "start", "start at", "partenza", "partiamo"],
    ordre: ["posa", "canvia", "pon", "cambia", "mets", "change", "set", "stell", "a les", "a las", "a ", "um ", "metti", "cambia", "alle "],
    ritme: ["ritme", "ritmo", "rythme", "tempo", "pace", "factor", "ritmo", "passo"],
    estat: ["com anem", "com va", "arribarem", "arribem", "arribada", "retard", "anem tard", "vamos", "llegamos", "llegada", "retraso", "quant falta", "cuanto falta", "eta", "on arrive", "retard", "combien", "wann kommen", "verspat", "ankunft", "how are we", "arrive", "late", "how long", "a quina hora arrib", "a que hora llegamos", "come andiamo", "quanto manca", "arriveremo", "arrivo", "ritardo", "in ritardo"],
    seguent: ["proxim", "seguent", "siguiente", "proximo", "prochain", "suivant", "nachste", "next", "prossimo", "successivo"],
    plans: ["decisio", "decision", "limit", "pla b", "plan b", "plans b", "planes b", "alternativ", "escapator", "retirada", "abandon", "que fem si", "que hacemos si", "si plou", "si llueve", "s il pleut", "wenn es regnet", "what if", "if it rains", "lesio", "lesion", "blesse", "verletz", "injur", "notausstieg", "echappatoire", "decisione", "limite", "piano b", "alternativ", "ritirata", "se piove", "cosa facciamo se"],
    llum: ["posta", "fosc", "oscur", "llum", "luz", "noche", "frontal", "amanec", "coucher", "nuit", "lumiere", "sonnenuntergang", "dunkel", "licht", "sunset", "dark", "daylight", "headlamp", "sol ", "tramonto", "buio", "luce", "frontale", "notte"],
    meteo: ["meteo", "temps", "tiempo", "vent", "viento", "pluja", "lluvia", "neu", "nieve", "fred", "frio", "tempesta", "tormenta", "boira", "niebla", "previsi", "calor", "pluie", "neige", "orage", "brouillard", "wetter", "regen", "schnee", "gewitter", "nebel", "wind", "weather", "rain", "snow", "storm", "fog", "meteo", "tempo", "vento", "pioggia", "neve", "freddo", "temporale", "nebbia", "previsione", "caldo"],
    sos: ["112", "emergenc", "accident", "rescat", "rescate", "socor", "secours", "notfall", "rettung", "rescue", "coordenad", "coordonn", "koordinat", "coordinat", "on som", "donde estamos", "ou sommes", "wo sind", "where are we", "posicio", "ubicaci", "position", "standort", "emergenz", "soccorso", "incidente", "coordinate", "dove siamo"],
    cob: ["cobertura", "couverture", "netz", "empfang", "coverage", "signal", "senyal", "senal", "mobil", "movil", "telefon", "copertura", "segnale", "telefono", "cellulare"],
    material: ["material", "motxilla", "mochila", "portar", "llevar", "equip", "sac a dos", "rucksack", "ausrust", "gear", "pack", "bring", "materiale", "zaino", "portare", "attrezzatura"],
    riscos: ["risc", "riesgo", "perill", "peligro", "seguretat", "seguridad", "dificil", "dificultat", "dificultad", "exposat", "risque", "danger", "difficult", "risiko", "gefahr", "schwierig", "risk", "safety", "rischio", "pericol", "sicurezza", "difficil", "espost"],
    explicar: ["natur", "paisat", "paisaj", "paysage", "landschaft", "landscape", "roca", "rock", "explic", "interpret", "histor", "curiosit", "geolog", "flora", "fauna", "patrimon", "que hi ha", "que hay", "llegend", "leyend", "legend", "sage", "arqueo", "archeo", "archao", "paleo", "fossil", "animal", "planta", "plant", "pflanze", "tier", "oiseau", "ocell", "pajaro", "vogel", "bird", "natura", "paesaggio", "roccia", "spiega", "storia", "curiosit", "geologia", "leggend", "patrimonio", "cosa c e"],
    resum: ["briefing", "resum", "resumen", "resume", "zusammenfassung", "summary", "fitxa", "ficha", "fiche", "quants km", "cuantos km", "desnivell", "desnivel", "denivele", "hohenmeter", "elevation gain", "distancia", "distance", "durada", "duracion", "duree", "dauer", "duration", "mide", "riassunto", "scheda", "quanti km", "dislivello", "distanza"]
  };
  function local(pregunta) {
    const E = fonts(), q = " " + norm(pregunta) + " ";
    if (!E || !E.ruta) return {text: t("Encara no hi ha cap ruta. Importa un GPX i en preparo tota la fitxa: punts, horaris, límits, plans B, cobertura, meteo, interpretació i briefing."), fonts: []};
    const {ruta, an, d, seg} = E, w = an.wpts, f = ruta.fitxa || {}, out = [], F = [t("fitxa de la ruta")];
    let m = q.match(/(\d{1,2})[:.h](\d{2})/) || q.match(/\b(\d{1,2})\s?h\b/);
    if (m && hi(q, K.sortida) && hi(q, K.ordre)) { const h = pad2(+m[1]) + ":" + pad2(+(m[2] || 0)); return {text: t("Fet: sortida del dia {0} a les **{1}**. He recalculat l'horari i les hores límit.", d + 1, h), accio: {tipus: "sortida", valor: h}, fonts: []}; }
    m = q.match(/(\d[.,]\d{1,2})/);
    if (m && hi(q, K.ritme)) { const v = parseFloat(m[1].replace(",", ".")); if (v >= .7 && v <= 2) return {text: t("Fet: ritme **×{0}**. Horaris i límits recalculats.", fmtNum(v, 2)), accio: {tipus: "factor", valor: v}, fonts: []}; }
    const pc = q.match(/\bp\s?(\d{1,2}[a-z]?)\b/);
    if (pc) { const x = w.find(y => y.codi.toLowerCase() === "p" + pc[1]); if (x) { const i = w.indexOf(x), tr = an.trams[i];
      out.push(`**${x.codi} · ${x.nom}** · ${Math.round(x.ele ?? 0)} m · km ${fmtNum(x.m / 1000, 2)}`);
      out.push(t("Hora prevista **{0}** · límit {1}", fmtHora(x.t), fmtHora(x.limit)) + (x.decisio ? " · **" + t("punt de decisió") + "**" : ""));
      if (tr) out.push(t("Tram següent {0}→{1}: {2}, +{3}/−{4} m, pendent màx. {5} %, {6}.", tr.de, tr.a, fmtKm(tr.dist, 2), Math.round(tr.up), Math.round(tr.dn), Math.round(Math.abs(tr.pendMax)), fmtDur(tr.min)));
      if (x.seguretat) out.push("⚠ " + x.seguretat); if (x.explicar) out.push(t("Per explicar") + ": " + x.explicar); if (x.pregunta) out.push(t("Pregunta") + ": " + x.pregunta);
      return {text: out.join("\n"), fonts: F}; } }
    const g0 = ruta.guia || {}, rs0 = g0.resums || {};
    if (hi(q, ["senyal", "marca", "marques", "gr ", "pr ", "sl ", "balis", "balisage", "markier", "waymark", "sender", "sendero", "trail", "sentiero", "segnav"]) && rs0.senders) return {text: rs0.senders, fonts: ["OpenStreetMap"]};
    if (hi(q, ["clima", "climat", "klima", "climate", "normal", "habitual", "sol fer", "suele hacer", "fait d", "typisch", "usually", "di solito", "clima"])) return {text: rs0.clima || t("Encara no hi ha dades de clima: genera la fitxa amb connexió."), fonts: ["Open-Meteo ERA5"]};
    if (hi(q, ["acces", "acceso", "zugang", "anfahrt", "anreise", "parking", "aparca", "transport", "autobus", " bus", "tren ", "train", " zug", "com arribar", "com s hi arriba", "com hi arribem", "como llegar", "como se llega", "como llego", "como llegamos al inicio", "how to get", "how do we get", "comment aller", "comment s y rendre", "wie kommt man"])) { const pr = rs0.practica ? rs0.practica + "\n" : ""; const pl = (ruta.osm && ruta.osm.accessos || []).filter(a => a.tipus !== "pista" && a.nom).slice(0, 3).map(a => a.nom); return {text: pr + (pl.length ? t("Accessos amb vehicle a prop") + ": " + [...new Set(pl)].join(", ") + "." : "") || t("Sense informació pràctica desada."), fonts: ["Wikivoyage", "OpenStreetMap"]}; }
    if (hi(q, K.cob)) {
      const c = ruta.cob && ruta.cob[d];
      if (!c) return {text: t("Encara no he calculat la cobertura d'aquesta ruta: pestanya 112 → «Calcular la cobertura» (cal connexió una vegada)."), fonts: []};
      out.push(t("Cobertura mòbil estimada al **{0} %** del recorregut.", c.pct));
      if (c.trams.length) out.push(t("Sense cobertura") + ": " + c.trams.map(x => `${x.de}–${x.a} (${fmtKm(x.m1 - x.m0)})`).join(" · ") + ". " + t("Abans d'entrar-hi, avisa el contacte extern."));
      if (seg && seg.gps) { const b = cobertura.mesProper(c, seg.gps.lat, seg.gps.lon); if (b) out.push(t("Cobertura més propera: a {0}, cap al {1}.", fmtKm(b.d, 2), cardinal(rumb(seg.gps.lat, seg.gps.lon, b.lat, b.lon)))); }
      return {text: out.join("\n"), fonts: ["OpenCelliD", t("relleu")]};
    }
    if (hi(q, K.plans)) {
      const dec = w.filter(x => x.decisio), pend = seg && seg.m != null ? dec.filter(x => x.m > seg.m - 20) : dec;
      if (pend.length) out.push(t("Punts de decisió") + ": " + pend.map(x => `**${x.codi}** ${x.nom} (${t("límit")} ${fmtHora(x.limit)})`).join(" · ") + ".");
      const pls = (ruta.plansCalc || []).filter(p => p.dia === d);
      const ll = (f.llindars || []).filter(l => [["vent", "viento", "wind", "ratxa"], ["pluja", "plou", "lluvia", "rain", "regen", "pluie"], ["boira", "niebla", "fog", "nebel", "brouillard"], ["neu", "nieve", "snow", "schnee", "neige", "glac", "hielo"]].some(ks => hi(q, ks) && hi(norm(l.factor + " " + l.llindar), ks)));
      if (ll.length) out.push(ll.map(l => `${l.factor}: ${l.llindar} → **${l.pla}**`).join("\n"));
      if (pls.length) out.push(pls.map(p => `**${p.codi}** · ${nomPla(p)}: ${fmtKm(p.dist || 0)}, ${fmtDur(p.min)}${p.guany ? " · " + t("estalvia {0}", fmtDur(p.guany)) : ""}${p.quan ? ". " + p.quan : ""}`).join("\n"));
      else out.push(t("No hi ha plans B en aquest dia."));
      if (hi(q, ["lesi", "ferit", "herido", "injur", "blesse", "verletz", "ferito"])) out.push(t("Ferit que no camina o hipotèrmia amb confusió: **112**, no baixar-lo a peu. Abrigar i aïllar de terra."));
      return {text: out.join("\n"), fonts: F};
    }
    if (hi(q, K.llum)) {
      out.push(t("Surt el sol a les **{0}**, posta a les **{1}**; lloc segur a les **{2}**.", fmtHora(an.surt), fmtHora(an.posta), fmtHora(an.segur)));
      const eta = seg && seg.fi ? seg.fi.eta : an.arribada, mg = an.segur - eta;
      out.push(t("Arribada prevista {0}: {1}.", fmtHora(eta), mg < 0 ? "**" + t("sense marge de llum") + "**" : t("marge de {0}", fmtDur(mg))));
      return {text: out.join("\n"), fonts: ["NOAA"]};
    }
    if (hi(q, K.estat) || hi(q, K.seguent)) {
      if (seg && seg.m != null) {
        if (seg.next) out.push(t("Pròxim: **{0} {1}** a {2} → arribada **{3}** (prevista {4}).", seg.next.w.codi, seg.next.w.nom, fmtKm(seg.next.dist, 2), fmtHora(seg.next.eta), fmtHora(seg.next.w.t)));
        out.push(t("Retard respecte al pla: **{0}**.", (seg.retard > 0 ? "+" : "") + fmtDur(seg.retard)));
        if (seg.fi) { const mg = an.segur - seg.fi.eta; out.push(t("Final a {0}: arribada **{1}**, {2}.", fmtKm(seg.fi.dist), fmtHora(seg.fi.eta), mg < 0 ? "**" + t("{0} després del lloc segur", fmtDur(-mg)) + "** → " + t("valora el pla B") : t("marge de {0}", fmtDur(mg)))); }
      } else {
        out.push(t("Previsió del dia {0}: sortida **{1}**, arribada **{2}**, marge de llum {3}.", d + 1, fmtHora(an.sortida), fmtHora(an.arribada), fmtDur(an.marge)));
        const dec = w.filter(x => x.decisio && x !== w[0]); if (dec.length) out.push(t("Decisions") + ": " + dec.map(x => `${x.codi} < ${fmtHora(x.limit)}`).join(" · "));
      }
      return {text: out.join("\n"), fonts: F};
    }
    if (hi(q, K.meteo)) {
      out.push(meteo.resum(ruta, an, d));
      const fb = meteo.fiabilitat(ruta, an); if (fb) out.push(t("Acord entre models: fiabilitat **{0}**.", t(fb.nivell)));
      const R2 = typeof temps !== "undefined" && temps.dades() ? temps.resum(an.pts[0][0], an.pts[0][1]) : null;
      if (R2) { const c = R2.centres[0]; if (c) out.push(t("{0} de {1} hPa a {2} km cap al {3}.", t(c.t === "A" ? "Anticicló" : "Depressió"), c.v, Math.round(c.d), cardinal(c.b))); const fr = R2.fronts[0]; if (fr && fr.d < 500) out.push(t("Front {0} a {1} km cap al {2}.", t(fr.tipus), Math.round(fr.d), cardinal(fr.b))); }
      out.push(t("Contrasta-ho amb el servei meteorològic oficial abans de decidir."));
      return {text: out.join("\n"), fonts: ["Open-Meteo"]};
    }
    if (hi(q, K.sos)) {
      if (seg && seg.gps) { const u = utm(seg.gps.lat, seg.gps.lon); out.push(`**${seg.gps.lat.toFixed(5)}, ${seg.gps.lon.toFixed(5)}** (±${Math.round(seg.gps.acc)} m) · UTM ${u.zona} ${u.x} ${u.y}`); }
      else out.push(t("Activa el GPS a la pestanya 112 per tenir les coordenades."));
      out.push(t("**P**rotegir el grup i la víctima · **A**visar al 112: on, què ha passat, quantes persones · **S**ocórrer: víctima calenta, telèfon lliure."));
      return {text: out.join("\n"), fonts: F};
    }
    if (hi(q, K.material)) { const mt = f.material || {}; out.push("**" + t("Grup (guia)") + ":** " + (mt.grup || []).join(", ")); out.push("**" + t("Cada persona") + ":** " + (mt.persona || []).join(", ")); return {text: out.join("\n"), fonts: F}; }
    if (hi(q, K.riscos)) { out.push((f.riscos || []).map(r => `**${r.risc}** (${r.on}): ${r.mesura}. ${t("Llindar")}: ${r.llindar}`).join("\n") || t("Encara no hi ha matriu de riscos: genera la fitxa.")); return {text: out.join("\n"), fonts: F}; }
    if (hi(q, K.explicar)) {
      const g = ruta.guia; let tema = null;
      for (const [k, ks] of Object.entries({llegendes: ["llegend", "leyend", "legend", "sage"], arqueologia: ["arqueo", "archeo", "archao"], paleontologia: ["paleo", "fossil"], geologia: ["geolog", "roca", "roque", "gestein", "rock", "relleu", "relieve"], natura: ["natur", "paisat", "paisaj", "paysage", "landschaft", "landscape", "espai protegit", "espacio protegido"], flora: ["flora", "planta", "plant", "pflanze", "arbre", "arbol", "tree"], fauna: ["fauna", "animal", "ocell", "pajaro", "oiseau", "vogel", "bird", "tier"], historia: ["histor", "patrimon"]})) if (hi(q, ks)) tema = k;
      if (g && tema && g.resums && g.resums[tema]) return {text: g.resums[tema], fonts: g.fonts};
      if (g && tema && g.temes[tema] && g.temes[tema].length) { out.push(`**${t(tema)}**:`); g.temes[tema].slice(0, 4).forEach(x => out.push(`• **${x.titol}**: ${x.text}`)); return {text: out.join("\n"), fonts: g.fonts}; }
      if (tema) return {text: g ? t("No s'ha trobat informació fiable d'aquest tema a la zona.") : t("Encara no hi ha guia d'interpretació. Genera-la amb connexió i quedarà desada per consultar-la sense cobertura."), fonts: g ? g.fonts : []};
      const x = seg && seg.next ? seg.next.w : w.find(y => y.explicar) || w[0];
      out.push(`**${x.codi} · ${x.nom}**: ${x.explicar || guia.perExplicar(g, x) || t("sense guió encara: genera la fitxa amb connexió.")}`); if (x.pregunta) out.push(t("Pregunta per al grup") + ": " + x.pregunta);
      return {text: out.join("\n"), fonts: g ? g.fonts : F};
    }
    if (hi(q, K.resum)) { out.push(f.briefing || `**${ruta.nom}** · ${fmtKm(an.total)} · +${Math.round(an.up)}/−${Math.round(an.dn)} m · ${fmtDur(an.marxa)}`); return {text: out.join("\n"), fonts: F}; }
    // cerca de text
    const docs = [...w.map(x => [`${x.codi} ${x.nom}`, [x.notes, x.explicar, x.seguretat].filter(Boolean).join(" ")]), ...(f.riscos || []).map(r => [r.risc, `${r.on} ${r.mesura} ${r.llindar}`]), ...(ruta.guia ? guia.TEMES.flatMap(k => ruta.guia.temes[k].map(x => [x.titol, x.text])) : [])];
    const par = q.split(/\s+/).filter(p => p.length > 3), pun = docs.map(([a, b]) => [a, b, par.filter(p => norm(a + " " + b).includes(p)).length]).filter(r => r[2] > 0).sort((a, b) => b[2] - a[2]);
    if (pun.length) return {text: pun.slice(0, 2).map(r => `**${r[0]}**: ${r[1]}`).join("\n"), fonts: F, cerca: true};
    return {text: t("Puc respondre (també sense cobertura): com anem d'hora, pròxim punt, plans B i decisions, llum, meteo, cobertura, 112 i coordenades, material, riscos, què explicar (història, llegendes, flora, fauna…), un punt (p. ex. «P3») i ordres com «posa la sortida a les 8:30» o «ritme 1,35»."), fonts: [], ajuda: true};
  }

  // ---------- IA al mòbil (WebLLM, sense connexió) ----------
  async function carregaLLM(prog) {
    if (llm) return llm; if (llmCarregant) return llmCarregant;
    if (!("gpu" in navigator)) throw new Error(t("Aquest mòbil o navegador no té WebGPU."));
    llmCarregant = (async () => { const w = await import(WEBLLM_URL); const e = await w.CreateMLCEngine(LLM_MODEL, {initProgressCallback: r => prog && prog(r.progress || 0, r.text || "")}); llm = e; cfg.llm = true; store.set("ia", cfg); return e; })();
    try { return await llmCarregant; } catch (e) { llmCarregant = null; throw e; }
  }
  async function preguntaLLM(pregunta, base, onDelta) {
    const e = await carregaLLM();
    const msgs = [{role: "system", content: CONEIXEMENT()}, ...historial.slice(-6), {role: "user", content: `${estatText(fonts())}\n\nVERIFIED ANSWER FROM THE APP (use these facts): ${base}\n\nGUIDE'S QUESTION: ${pregunta} /no_think`}];
    let acc = ""; const st = await e.chat.completions.create({messages: msgs, stream: true, temperature: .3, max_tokens: 400});
    for await (const ch of st) { acc += (ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content) || ""; onDelta && onDelta(acc.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim()); }
    acc = acc.replace(/<think>[\s\S]*?<\/think>/g, "").trim(); historial.push({role: "user", content: pregunta}, {role: "assistant", content: acc}); return acc;
  }
  // ---------- IA del navegador (Chrome) ----------
  async function dispDisponible() { try { if (!("LanguageModel" in self)) return "no"; return await LanguageModel.availability({expectedInputs: [{type: "text", languages: ["en"]}], expectedOutputs: [{type: "text", languages: [LANG === "ca" ? "es" : LANG]}]}); } catch (e) { return "no"; } }
  async function preguntaDisp(pregunta, base, onDelta) {
    if (!sessioDisp) sessioDisp = await LanguageModel.create({initialPrompts: [{role: "system", content: CONEIXEMENT()}]});
    let acc = ""; for await (const ch of sessioDisp.promptStreaming(`${estatText(fonts())}\nVERIFIED ANSWER: ${base}\nQUESTION: ${pregunta}`)) { acc = ch.startsWith(acc) && acc ? ch : acc + ch; onDelta && onDelta(acc); } return acc;
  }
  // ---------- Claude (opcional) ----------
  async function client() { if (!cfg.clau) throw new Error(t("Falta la clau d'API de Claude.")); if (!sdk) { const mod = await import(SDK_URL); sdk = mod.default || mod.Anthropic; } return new sdk({apiKey: cfg.clau, dangerouslyAllowBrowser: true}); }
  async function preguntaClaude(pregunta, onDelta) {
    const c = await client(), msgs = [...historial.slice(-8), {role: "user", content: [{type: "text", text: `<state>\n${estatText(fonts())}\n</state>`}, {type: "text", text: pregunta}]}];
    const st = c.beta.messages.stream({model: MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "low"}, system: [{type: "text", text: CONEIXEMENT(), cache_control: {type: "ephemeral"}}], messages: msgs});
    let acc = ""; for await (const ev of st) if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") { acc += ev.delta.text; onDelta && onDelta(acc); }
    const fin = await st.finalMessage(); if (fin.stop_reason === "refusal") throw new Error("refusal");
    historial.push({role: "user", content: pregunta}, {role: "assistant", content: acc || "-"}); return acc;
  }
  async function pregunta(q, onDelta) {
    const loc = local(q);
    if (loc.accio || cfg.motor === "local") return {...loc, motor: "local"};
    const lliure = loc.ajuda || loc.cerca;
    if (llm) { try { return {text: await preguntaLLM(q, loc.text, onDelta), motor: "mobil", fonts: loc.fonts}; } catch (e) {} }
    if (cfg.clau && navigator.onLine && cfg.motor === "auto" && lliure) { try { return {text: await preguntaClaude(q, onDelta), motor: "claude", fonts: ["Claude"]}; } catch (e) {} }
    if (lliure && (await dispDisponible()) === "available") { try { return {text: await preguntaDisp(q, loc.text, onDelta), motor: "dispositiu", fonts: loc.fonts}; } catch (e) {} }
    return {...loc, motor: "local"};
  }

  // ---------- Fitxa (sistema expert) ----------
  const mesDe = iso => +(iso || isoAvui()).split("-")[1];
  function fitxaLocal(ruta, ans) {
    const mes = mesDe(ruta.dies[0].data), hivern = [11, 12, 1, 2, 3].includes(mes), estiu = [6, 7, 8].includes(mes), multi = ruta.dies.length > 1;
    const maxAlt = Math.max(...ans.map(a => a.max ?? 0)), marxa = ans.reduce((s, a) => s + a.marxa, 0), pmax = Math.max(...ans.map(a => Math.abs(a.pendMax)));
    const fonts = (ruta.osm && ruta.osm.pois || []).filter(p => p.cat === "font").length, riscos = [];
    const obagaH = hivern && (ruta.dies.some(d => (d.vessants || []).some(v => v && v.obaga >= 40)));
    if (Math.min(...ans.map(a => a.marge)) < 60 || hivern) riscos.push({risc: t("Poca llum"), on: t("Final de cada dia"), mesura: t("Sortida puntual, hores límit, frontals a mà"), llindar: t("Arribada prevista després del lloc segur → pla B")});
    if (pmax >= 25) riscos.push({risc: t("Relliscades i caigudes"), on: ans.flatMap((a, d) => a.trams.filter(x => Math.abs(x.pendMax) >= 25).map(x => (multi ? "D" + (d + 1) + " " : "") + x.de + "→" + x.a)).slice(0, 6).join(", "), mesura: t("Bastons, ritme lent, espaiar el grup a les baixades"), llindar: t("Terreny glaçat o mullat: variant o pla B")});
    if (obagaH) riscos.push({risc: t("Glaç a l'obaga"), on: ruta.dies.flatMap((d, k) => (d.vessants || []).map((v, i) => v && v.obaga >= 40 && ans[k] ? (multi ? "D" + (k + 1) + " " : "") + ans[k].trams[i].de + "→" + ans[k].trams[i].a : null).filter(Boolean)).slice(0, 6).join(", "), mesura: t("Microcrampons i pas curt; passar-hi a les hores centrals"), llindar: t("Placa de glaç contínua: no passar, pla B")});
    if (maxAlt > 1400 || hivern) riscos.push({risc: t("Hipotèrmia i vent"), on: t("Carenes i punts alts (fins a {0} m)", Math.round(maxAlt)), mesura: t("Capes seques, para-vent, beguda calenta"), llindar: t("Ratxes > 70 km/h o tremolor persistent: baixar o refugiar-se")});
    if (estiu) riscos.push({risc: t("Calor i tempestes de tarda"), on: t("Trams exposats al sol i carenes"), mesura: t("Sortida d'hora, 2–3 l d'aigua per persona"), llindar: t("Avís de tempesta o cúmuls creixent: escurçar")});
    if (marxa > 360) riscos.push({risc: t("Cansament"), on: t("Segona meitat de la ruta"), mesura: t("Parades curtes cada hora, menjar i aigua"), llindar: t("Retard > 30 min en un punt de decisió: pla B")});
    if (!fonts && marxa > 240) riscos.push({risc: t("Manca d'aigua"), on: t("Tota la ruta (cap font coneguda)"), mesura: t("Portar tota l'aigua des de l'inici"), llindar: t("Menys d'1 l per persona a mig camí: escurçar")});
    const cobs = (ruta.cob || []).filter(Boolean); if (cobs.some(c => c.trams.length)) riscos.push({risc: t("Sense cobertura mòbil"), on: cobs.flatMap(c => c.trams.map(x => x.de + "–" + x.a)).slice(0, 5).join(", "), mesura: t("Avisar el contacte extern abans d'entrar-hi; hora d'alerta acordada"), llindar: t("Emergència sense senyal: anar al punt amb cobertura més proper")});
    riscos.push({risc: t("Desorientació"), on: t("Cruïlles i zones obertes amb boira"), mesura: t("Mapa, brúixola i GPX offline; reagrupament a cada punt"), llindar: t("Visibilitat < 100 m en zona oberta: pla B")});
    riscos.push({risc: t("Lesió lleu"), on: t("Qualsevol punt"), mesura: t("Farmaciola, immobilització"), llindar: t("Camina: pla B més curt · no camina: 112")});
    const llindars = [
      {factor: t("Vent a la carena"), llindar: t("> 50 km/h sostingut o ratxes > 70 km/h"), pla: t("C (abans de sortir) · B (en ruta)")},
      {factor: t("Tempesta elèctrica"), llindar: t("Qualsevol avís o tempesta propera"), pla: t("C i suspendre trams exposats")},
      {factor: t("Pluja"), llindar: t("Persistent o > 10 mm en 3 h"), pla: t("C · B en ruta")},
      {factor: t("Neu o glaç"), llindar: t("Cota de neu o 0 °C per sota de {0} m", Math.round(maxAlt)), pla: "C"},
      {factor: t("Boira"), llindar: t("Visibilitat < 100 m en zona oberta"), pla: "B"},
      {factor: t("Horari"), llindar: t("Hora límit superada en un punt de decisió"), pla: t("El B d'aquell punt")}];
    if (multi) llindars.push({factor: t("Fred a la nit"), llindar: t("Mínima < −5 °C sense material adequat"), pla: t("C o B")});
    const grup = [t("Farmaciola"), t("Manta tèrmica i sac d'emergència"), t("Mapa, brúixola i altímetre"), t("Mòbil amb la ruta i el mapa offline"), t("Bateria externa"), t("Frontal de recanvi"), t("Xiulet"), t("Ganivet o multieina")];
    if (pmax >= 45) grup.push(t("Corda auxiliar, bagues i mosquetons (pas delicat)")); if (hivern && maxAlt > 1300) grup.push(t("Microcrampons de recanvi"));
    const persona = [t("Motxilla de 25–35 l"), t("Calçat de muntanya"), t("Capes: tèrmica, folre polar, jaqueta impermeable"), t("Gorro i guants"), t("Frontal"), t("Aigua ({0} l)", estiu ? "2–3" : "1,5–2"), t("Menjar i picar"), t("Protecció solar i ulleres"), t("Bastons (recomanats)"), t("DNI i targeta sanitària")];
    if (multi) persona.push(t("Sac de dormir adequat a la mínima prevista"), t("Màrfega"), t("Fogonet i menjar del vespre"));
    const PREG = {cim: "Quins cims i valls reconeixeu des d'aquí? Com ens orientem amb el mapa?", coll: "Per què creieu que els camins històrics passen per aquest coll?", font: "D'on ve l'aigua d'aquesta font i per què no sempre és potable?", refugi: "Qui manté aquest refugi i quines normes hi ha?", mirador: "Què ha modelat aquest paisatge: l'aigua, el gel o les persones?", poble: "De què vivia aquest poble fa cent anys?", pujada: "Com regulem el ritme en una pujada llarga?", descans: "Com ens trobem? Mengem i bevem una mica."};
    ans.forEach((an, d) => an.wpts.forEach(x => {
      const src = ruta.dies[d].wpts.find(y => y.id === x.id); if (!src) return;
      if (!src.explicar) src.explicar = guia.perExplicar(ruta.guia, x);
      if (!src.pregunta && PREG[x.cat]) src.pregunta = t(PREG[x.cat]);
      const i = an.wpts.indexOf(x), tr = an.trams[i], v = (ruta.dies[d].vessants || [])[i];
      if (!src.seguretat && tr && Math.abs(tr.pendMax) >= 30) src.seguretat = t("Tram següent amb pendent de fins al {0} %: espaiar el grup.", Math.round(Math.abs(tr.pendMax)));
      if (!src.seguretat && v && hivern && v.obaga >= 50) src.seguretat = t("Tram següent per l'obaga ({0} %): possible glaç.", v.obaga);
      if (!src.seguretat && tr && tr.nit) src.seguretat = t("Si s'arriba tard, aquest tram es fa amb poca llum: frontals a mà.");
      if (!src.criteri && x.decisio && x !== an.wpts[0]) { const p = (ruta.plansCalc || []).find(z => z.dia === d && z.desdeCodi === x.codi); src.criteri = t("Ser aquí abans de les {0}. Si no, o si el grup va just o la meteo empitjora: {1}.", fmtHora(x.limit), p ? p.codi + " (" + nomPla(p) + ")" : t("escurçar per la sortida més propera")); }
      if (!src.criteri && x === an.wpts[0]) src.criteri = t("Decidir A o C segons la meteo i l'estat del grup abans de sortir.");
    }));
    const tt = motor.resumRuta(ruta, ans), prot = (ruta.osm && ruta.osm.protegits || []).map(p => p.nom);
    const resum = t("{0}: {1}{2} i +{3}/−{4} m, entre {5} i {6} m. Marxa prevista {7} (MIDE, ritme ×{8}).", ruta.nom, multi ? t("{0} dies, ", ruta.dies.length) : "", fmtKm(tt.dist), Math.round(tt.up), Math.round(tt.dn), Math.round(tt.min), Math.round(tt.max), fmtDur(tt.marxa), fmtNum(ruta.ritme.factor, 2)) + (prot.length ? " " + t("Espais protegits: {0}.", prot.slice(0, 3).join(", ")) : "");
    const briefing = ans.map((an, d) => {
      const dec = an.wpts.filter(x => x.decisio && x !== an.wpts[0]), c = ruta.cob && ruta.cob[d];
      return (multi ? "**" + t("Dia {0}", d + 1) + "** · " : "") + t("Sortida a les {0} · {1} · +{2}/−{3} m · arribada prevista {4} (posta {5}).", fmtHora(an.sortida), fmtKm(an.total), Math.round(an.up), Math.round(an.dn), fmtHora(an.arribada), fmtHora(an.posta)) +
        "\n" + t("Punts clau") + ": " + an.wpts.filter(x => x.cat !== "descans").slice(1, 6).map(x => x.codi + " " + x.nom).join(" · ") + "." +
        (dec.length ? "\n" + t("Decisions") + ": " + dec.map(x => x.codi + " < " + fmtHora(x.limit)).join(" · ") + "." : "") +
        (c ? "\n" + t("Cobertura mòbil al {0} % del recorregut.", c.pct) + (c.trams.length ? " " + t("Sense senyal") + ": " + c.trams.map(x => x.de + "–" + x.a).join(", ") + "." : "") : "") +
        "\n" + t("Normes: anem junts, el guia obre i el tancador tanca; reagrupem a cada punt; aviseu si algú no es troba bé.") + "\n" + t("Meteo") + ": " + meteo.resum(ruta, an, d);
    }).join("\n\n");
    const serveis = (ruta.osm && ruta.osm.serveis || []).filter(s => s.tel), tels = [{nom: t("Emergències"), tel: "112", font: t("Europa")}];
    const pais = paisDe(ans[0].pts[0][0], ans[0].pts[0][1]); (EMERG[pais] || []).forEach(e => tels.push({nom: t(e[0]), tel: e[1], font: t(e[2])}));
    serveis.sort((a, b) => ({hospital: 0, clinic: 1, doctors: 2, mountain_rescue: 0, ambulance_station: 1, police: 3, pharmacy: 4}[a.tipus] ?? 5) - ({hospital: 0, clinic: 1, doctors: 2, mountain_rescue: 0, ambulance_station: 1, police: 3, pharmacy: 4}[b.tipus] ?? 5)).slice(0, 6).forEach(s => tels.push({nom: `${t(s.tipus)} · ${s.nom}${s.lloc ? " (" + s.lloc + ")" : ""}`, tel: s.tel, font: "OpenStreetMap"}));
    (ruta.osm && ruta.osm.pois || []).filter(p => p.cat === "refugi" && p.tel).slice(0, 3).forEach(p => tels.push({nom: t("Refugi") + " · " + p.nom, tel: p.tel, font: "OpenStreetMap"}));
    const zona = {descripcio: ruta.guia && ruta.guia.resums && ruta.guia.resums.zona ? ruta.guia.resums.zona : [prot.length ? t("Espais protegits") + ": " + prot.join(", ") + "." : "", ruta.guia && ruta.guia.temes.historia.length ? t("Llocs d'interès") + ": " + ruta.guia.temes.historia.slice(0, 6).map(x => x.titol).join(", ") + "." : ""].filter(Boolean).join(" "),
      normativa: prot.length ? t("Ruta dins d'espais protegits: consulta la normativa d'accés, grups, gossos, foc i acampada de cada espai.") : t("A confirmar: regulació d'accés, caça i risc d'incendi.")};
    const mideD = ruta.dies.map(d => d.mide).filter(Boolean), mideR = mideD.length ? {medi: Math.max(...mideD.map(m => m.medi)), itinerari: Math.max(...mideD.map(m => m.itinerari || 0)) || null, desplacament: Math.max(...mideD.map(m => m.desplacament)), esforc: tt.esforc, estimat: true} : {esforc: tt.esforc};
    const g = ruta.guia || {}, rs = g.resums || {};
    const zonaPrac = [rs.senders, rs.clima].filter(Boolean).join("\n");
    const brief2 = briefing + (rs.senders ? "\n\n" + rs.senders : "") + (rs.clima ? "\n" + rs.clima : "");
    if (g.clima && g.clima.neu > 20 && !riscos.some(r => /neu|nieve|snow|neige|schnee/i.test(r.risc))) riscos.splice(1, 0, {risc: t("Neu i glaç"), on: t("Trams alts i obagues"), mesura: t("Microcrampons, bastons i ritme lent"), llindar: t("Neu dura o placa de glaç: pla B")});
    return {resum, riscos, llindars, material: {grup, persona}, briefing: brief2, zona, zonaPrac, telefons: tels, enllacos: enllacosOficials(ans[0].pts[0][0], ans[0].pts[0][1], ruta.osm), mide: mideR, generat: {ts: Date.now(), font: "expert", lang: LANG}};
  }
  // fonts oficials per consultar abans de sortir, segons el país i la regió
  function enllacosOficials(lat, lon, osmD) {
    const p = paisDe(lat, lon), L = [], cat = lat > 40.5 && lat < 42.9 && lon > 0.15 && lon < 3.35, pir = lat > 42.3 && lat < 43.3;
    if (p === "es") { L.push(["AEMET · avisos", "https://www.aemet.es/es/eltiempo/prediccion/avisos"], ["AEMET · montaña", "https://www.aemet.es/es/eltiempo/prediccion/montana"]); if (pir) L.push(["AEMET · aludes", "https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes"]); }
    if (cat) L.push(["Meteocat", "https://www.meteo.cat"], ["ICGC · allaus", "https://www.icgc.cat"]);
    if (p === "fr") L.push(["Météo-France · montagne", "https://meteofrance.com/meteo-montagne"], ["Vigilance Météo-France", "https://vigilance.meteofrance.fr"]);
    if (p === "ad") L.push(["Meteo Andorra", "https://www.meteo.ad"]);
    if (p === "it") L.push(["AINEVA · valanghe", "https://www.aineva.it"]);
    if (p === "ch") L.push(["MeteoSchweiz", "https://www.meteoswiss.admin.ch"], ["SLF · Lawinen", "https://www.slf.ch"]);
    if (p === "at" || p === "de") L.push(["Lawinen.report", "https://lawinen.report"], ["DWD", "https://www.dwd.de"]);
    L.push(["EFFIS · " + t("risc d'incendi"), "https://forest-fire.emergency.copernicus.eu"]);
    for (const e of (osmD && osmD.protegits || [])) if (e.web) L.push([e.nom, e.web]);
    return L;
  }
  // telèfons d'emergència i rescat de muntanya per país (fonts oficials)
  const EMERG = {
    es: [["Guàrdia Civil (rescat de muntanya, GREIM)", "062", "Guardia Civil"]],
    fr: [["SAMU (urgències mèdiques)", "15", "França"], ["Gendarmeria (PGHM, rescat de muntanya)", "17", "França"]],
    ad: [["Bombers d'Andorra", "118", "Andorra"], ["Policia d'Andorra", "110", "Andorra"]],
    it: [["Soccorso sanitario e alpino (CNSAS)", "118", "Itàlia"]],
    ch: [["Rega (rescat aeri)", "1414", "Suïssa"], ["Urgències sanitàries", "144", "Suïssa"]],
    at: [["Bergrettung (rescat de muntanya)", "140", "Àustria"]],
    de: [["Rescat i bombers", "112", "Alemanya"]],
    pt: [["Emergència", "112", "Portugal"]]};
  function paisDe(lat, lon) {
    if (lat > 42.42 && lat < 42.66 && lon > 1.41 && lon < 1.79) return "ad";
    if (lat > 45.8 && lat < 47.81 && lon > 5.95 && lon < 10.5 && !(lat < 46.13 && lon < 7.05)) return "ch"; if (lat > 46.37 && lat < 49.02 && lon > 9.53 && lon < 17.17) return "at";
    if (lat > 36.6 && lat < 47.1 && lon > 6.6 && lon < 18.6 && !(lat > 43.7 && lon < 7.6)) return "it"; if (lat > 47.2 && lat < 55.1 && lon > 5.8 && lon < 15.1) return "de";
    if (lat > 42.33 && lon > -1.8 && lat < 51.1 && lon < 8.3 && !(lat < 43.3 && lon < 3.2 && lat < 42.85)) return lat < 42.85 && lon > 0.6 && lon < 3.2 ? "es" : (lat < 43.0 && lon < -1.4 ? "es" : "fr");
    if (lon < -6.2 && lat < 42.2 && lat > 36.9) return "pt"; return "es";
  }
  // ---------- Pipeline complet ----------
  async function generaFitxa(ruta, analitzaFn, onPas = () => {}) {
    const on = navigator.onLine, log = [];
    const pas = (x, ok = true) => { log.push([x, ok]); onPas(log); }, sub = x => onPas([...log, [x, true]]);
    // 1. relleu
    for (const d of ruta.dies) if (d.pts.filter(p => p[2] != null).length < d.pts.length * .8) {
      try { sub(t("Completant les cotes amb el model del terreny…")); d.pts = await dem.cotes(d.pts); if (d.pts.some(p => p[2] == null)) d.pts = await osm.cotes(d.pts); pas(t("Cotes completades amb el model del terreny")); }
      catch (e) { pas(t("No s'han pogut completar les cotes"), false); }
    }
    // 2. OpenStreetMap
    if (on && (!ruta.osm || !ruta.osm.xarxa || Date.now() - ruta.osm.ts > 30 * 864e5 || ruta.osm.lang !== LANG)) {
      try { sub(t("Consultant OpenStreetMap…")); ruta.osm = await osm.enriqueix(ruta.dies.flatMap(d => d.pts), LANG); pas(t("OpenStreetMap: {0} llocs, {1} camins, {2} espais protegits, {3} serveis", ruta.osm.pois.length, ruta.osm.xarxa.length, ruta.osm.protegits.length, ruta.osm.serveis.length)); }
      catch (e) {
        pas(t("OpenStreetMap no ha respost: es fan servir el terreny i el GPX"), false);
        try { const pts = ruta.dies.flatMap(d => d.pts.filter((p, i) => i % 20 === 0).map(p => ({lat: p[0], lon: p[1]}))), wd = await guia.wikidata(pts, LANG);
          const cat = x => /cim|pic|pico|montanya|montaña|mountain|peak|summit|gipfel|sommet/i.test(x) ? "cim" : /coll|collado|col\b|pass|sattel/i.test(x) ? "coll" : /refugi|refugio|hut|hütte|refuge|xalet|chalet/i.test(x) ? "refugi" : /font|fuente|spring|source|quelle/i.test(x) ? "font" : /mirador|viewpoint|aussicht/i.test(x) ? "mirador" : null;
          const pois = wd.map(x => ({id: x.url, cat: cat(x.text + " " + x.titol), nom: x.titol, lat: x.lat, lon: x.lon, ele: null, info: x.text})).filter(x => x.cat && x.lat != null);
          if (pois.length) { ruta.osm = {pois, accessos: [], xarxa: [], protegits: [], serveis: [], ts: 0, lang: LANG, font: "Wikidata"}; pas(t("Llocs de Wikidata: {0} (cims, colls, refugis, fonts)", pois.length)); } } catch (e2) {}
      }
    } else pas(ruta.osm ? t("OpenStreetMap: dades desades") : t("Sense cobertura: OpenStreetMap més tard"), !!ruta.osm);
    // 2b. si Overpass no ha donat camins (o molt pocs), es baixen de les teselles vectorials d'OpenFreeMap
    if (on && (!ruta.osm || !ruta.osm.xarxa || ruta.osm.xarxa.length < 30)) {
      try {
        const P = ruta.dies.flatMap(d => d.pts); let s = 90, n = -90, w = 180, e = -180; for (const p of P) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
        const m = .02, bb = {s: s - m, n: n + m, w: w - m * 1.35, e: e + m * 1.35};
        const r = await ofm.camins(bb, (a, b) => sub(t("Camins d'OpenFreeMap: {0}/{1} teselles", a, b)));
        const o = ruta.osm || {pois: [], accessos: [], xarxa: [], protegits: [], serveis: [], senders: [], lang: LANG};
        const vistos = new Set(o.pois.map(q => q.cat + (q.nom || "") + q.lat.toFixed(3)));
        ruta.osm = {...o, xarxa: r.xarxa, accessos: [...(o.accessos || []), ...r.accessos], pois: [...o.pois, ...r.pois.filter(q => !vistos.has(q.cat + (q.nom || "") + q.lat.toFixed(3)))], ts: o.ts || Date.now(), lang: LANG, font: "© OpenStreetMap contributors (ODbL) · OpenFreeMap"};
        pas(t("Camins d'OpenStreetMap (via OpenFreeMap): {0} trams, {1} llocs", r.xarxa.length, r.pois.length));
      } catch (e) { pas(t("No s'han pogut baixar els camins: els plans B es faran amb el mètode simple"), false); }
    }
    // 3. punts
    for (const d of ruta.dies) {
      const kms = (motor.prepara(d.pts).pts.slice(-1)[0] || [0, 0, 0, 0])[3] / 1000, propis = d.wpts.filter(w => w.tipus === "gpx" || w.tipus === "user").length;
      const nous = motor.puntsAuto(d, ruta.ritme, ruta.osm ? ruta.osm.pois.filter(p => ["cim", "coll", "font", "refugi", "mirador", "poble", "historia", "arqueo", "salt"].includes(p.cat)) : []);
      d.wpts = propis >= Math.max(4, kms / 1.5) ? nous.filter(w => w.tipus === "gpx" || w.tipus === "user" || ["descans", "inici", "final"].includes(w.cat) || d.wpts.some(x => x.id === w.id)) : nous;
    }
    pas(t("Punts de pas: {0}", ruta.dies.map(d => d.wpts.length).join(" + ")));
    // 4. decisions
    let ans = analitzaFn(ruta);
    ans.forEach((an, d) => { if (!an) return; const ids = motor.decisions(an); if (!ruta.dies[d].wpts.some(w => w.decisio)) ruta.dies[d].wpts.forEach(w => { if (ids.has(w.id)) w.decisio = true; }); });
    ans = analitzaFn(ruta); pas(t("Horari MIDE i hores límit: {0}", ans.map(a => a ? fmtHora(a.sortida) + "→" + fmtHora(a.arribada) : "-").join(", ")));
    // 5. plans B amb traçat real
    ruta.plansAuto = [];
    for (const [d, an] of ans.entries()) {
      if (!an || (ruta.plans || []).filter(p => p.dia === d && p.tipus === "B").length >= 2) continue;
      let pl = null; try { sub(t("Traçant plans B pels camins (dia {0})…", d + 1)); pl = await expert.plansB(an, ruta.osm, ruta.ritme, d); } catch (e) { pl = null; }
      ruta.plansAuto.push(...(pl || motor.plansB(an, ruta.osm || {}, d)));
    }
    ans = analitzaFn(ruta); pas(t("Plans B: {0} (traçats pels camins, amb el relleu i els criteris de guia)", ruta.plansAuto.length));
    // 5b. plans A+ (ampliacions que caben a l'horari) i pla C (alternativa baixa i curta per a mal temps), si no se n'han importat (Guia Pro)
    const pro = subs.te("guia");
    ruta.plansExtra = [];
    if (subs.te("plansExtra")) for (const [d, an] of ans.entries()) {
      if (!an) continue; const imp = (ruta.plans || []).filter(p => p.dia === d);
      if (!imp.some(p => p.tipus === "A+")) try { sub(t("Buscant ampliacions (pla A+)…")); ruta.plansExtra.push(...await expert.plansAplus(an, ruta.osm, ruta.ritme, d)); } catch (e) {}
      if (!imp.some(p => p.tipus === "C") && d === 0) try { sub(t("Buscant una alternativa de mal temps (pla C)…")); const c = await expert.plaC(an, ruta.osm, ruta.ritme, d); if (c) ruta.plansExtra.push(c); } catch (e) {}
    }
    ans = analitzaFn(ruta); if (subs.te("plansExtra")) pas(t("Plans A+: {0} · pla C: {1}", ruta.plansExtra.filter(p => p.tipus === "A+").length, ruta.plansExtra.some(p => p.tipus === "C") ? t("sí") : t("no")));
    // 6. MIDE i orientació
    for (const [d, an] of ans.entries()) { if (!an) continue; try { ruta.dies[d].mide = expert.mide(an, ruta.osm, ruta.dies[d].data); ruta.dies[d].vessants = await expert.vessants(an); } catch (e) {} }
    pas(t("MIDE estimat i orientació dels trams (solell / obaga)"));
    // 7. interpretació (Guia Pro); al pla Plus només es prepara l'estructura per a l'entorn i les vistes
    if (on && !pro) ruta.guia = {lang: LANG, ts: Date.now(), plus: true, temes: Object.fromEntries(guia.TEMES.map(k => [k, []])), perPunt: {}, fonts: [], resums: {}};
    if (on && pro) { try { sub(t("Buscant història, llegendes, flora i fauna…")); ruta.guia = await guia.recull(ruta, ans.flatMap(a => a ? a.wpts : []), ruta.osm, LANG, x => sub(x)); const n = guia.TEMES.reduce((s, k) => s + ruta.guia.temes[k].length, 0); pas(t("Guia d'interpretació: {0} elements ({1})", n, ruta.guia.fonts.join(", "))); } catch (e) { pas(t("Interpretació: sense dades ara"), false); } }
    // 7a. on som (municipi, comarca, pobles al voltant) i què es veu des del punt més alt i els miradors
    if (on && ruta.guia) {
      try { const p0 = ans[0].pts[Math.floor(ans[0].pts.length / 2)]; ruta.guia.entorn = await vistes.entorn(p0[0], p0[1]); } catch (e) {}
      try { sub(t("Què es veu des dels cims i miradors…")); ruta.guia.vistes = await vistes.ruta(ruta, ans, c => sub(t("Què es veu des de {0}…", c))); const n = Object.keys(ruta.guia.vistes).length; if (n) pas(t("Panorames calculats amb el relleu: {0} punts", n)); } catch (e) {}
    }
    // 7b. redacció dels resums amb IA, si n'hi ha (al mòbil o Claude); si no, es queden els del sistema expert
    if (pro && ruta.guia && ruta.guia.resums && (llm || (cfg.clau && on && cfg.motor === "auto"))) {
      try { sub(t("Millorant els resums amb IA…")); ruta.guia.resumsBase = {...ruta.guia.resums}; for (const [k, v] of Object.entries(ruta.guia.resums)) ruta.guia.resums[k] = await redacta(v, k) || v; pas(t("Resums redactats amb IA")); } catch (e) {}
    }
    // 8. cobertura
    if (on) {
      try { sub(t("Calculant la cobertura mòbil…")); const llocs = await cobertura.antenes(ruta.dies.flatMap(d => d.pts.filter((p, i) => i % 5 === 0)), 12000, (a, b) => sub(t("Antenes: {0}/{1} teselles", a, b)));
        ruta.cob = []; for (const [d, an] of ans.entries()) if (an) { const c = await cobertura.calcula(an, llocs); ruta.cob[d] = {...c, dia: d}; }
        pas(t("Cobertura mòbil estimada: {0}", ruta.cob.map(c => c ? c.pct + " %" : "-").join(" · "))); }
      catch (e) { pas(t("Cobertura: no s'ha pogut calcular ara"), false); }
    }
    // 9. meteo
    if (on) { try { await meteo.carrega(ruta, ans.filter(Boolean)); pas(metno.ambOpenMeteo() ? t("Previsió meteo per punts i 4 models") : t("Previsió meteo per punts (MET Norway)")); } catch (e) { pas(t("Meteo no disponible ara"), false); } }
    // 9b. sol, ombra i abric per trams (amb la previsió si n'hi ha; si no, amb el clima habitual)
    try { sub(t("Sol, ombra i abric per trams…")); await solar.calculaRuta(ruta, ans); pas(t("Sol, ombra i abric per a cada tram")); } catch (e) {}
    // 10. textos
    ruta.fitxa = {...(ruta.fitxa || {}), ...fitxaLocal(ruta, ans.filter(Boolean))};
    pas(pro ? t("Fitxa: riscos, llindars, material, telèfons, interpretació i briefing") : t("Riscos, llindars, material i telèfons"));
    // 11. Claude (complement opcional)
    if (pro && cfg.clau && on && cfg.motor === "auto") { try { sub(t("Claude revisa i redacta…")); const j = await fitxaClaude(ruta, analitzaFn(ruta).filter(Boolean)); aplicaClaude(ruta, analitzaFn(ruta).filter(Boolean), j); pas(t("Textos revisats per Claude")); } catch (e) { pas("Claude: " + (e.message || e), false); } }
    return ruta;
  }
  // reescriu un resum com un paràgraf fluid per explicar al grup, sense afegir fets
  async function redacta(text, tema) {
    const ord = `Rewrite these notes about "${tema}" along a hiking route as one fluent paragraph (max 130 words) in ${NOM_LANG[LANG]}, for a mountain guide to tell the group. Keep ONLY facts present in the notes, keep proper names and dates, no lists, no links, no invented facts.\n\nNOTES:\n${text}`;
    if (llm) { const r = await llm.chat.completions.create({messages: [{role: "user", content: ord + " /no_think"}], temperature: .2, max_tokens: 400}); return (r.choices[0].message.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim(); }
    const c = await client(), r = await c.beta.messages.create({model: MODEL, max_tokens: 4000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "low"}, messages: [{role: "user", content: ord}]});
    if (r.stop_reason === "refusal") return null; return r.content.filter(b2 => b2.type === "text").map(b2 => b2.text).join("").trim();
  }
  // ---------- Claude: esquema i aplicació ----------
  const Sx = (p, r) => ({type: "object", additionalProperties: false, properties: p, required: r || Object.keys(p)}), STR = {type: "string"}, ARR = i => ({type: "array", items: i});
  const ESQUEMA = Sx({resum: STR, zona: Sx({descripcio: STR, normativa: STR}), punts: ARR(Sx({codi: STR, explicar: STR, pregunta: STR, seguretat: STR})), decisions: ARR(Sx({codi: STR, criteri: STR})), planC: Sx({nom: STR, descripcio: STR}), riscos: ARR(Sx({risc: STR, on: STR, mesura: STR, llindar: STR})), briefing: STR});
  async function fitxaClaude(ruta, ans) {
    const c = await client(), dades = {ruta: ruta.nom, estat: ans.map((an, d) => estatText({ruta, an, d, fase: {txt: ""}, ara: 0})), guia: ruta.guia ? guia.TEMES.map(k => ({tema: k, items: ruta.guia.temes[k].slice(0, 6).map(x => x.titol + ": " + x.text)})) : [], espais: (ruta.osm && ruta.osm.protegits || []).map(p => p.nom)};
    const req = {model: MODEL, max_tokens: 64000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "medium"}, system: [{type: "text", text: CONEIXEMENT(), cache_control: {type: "ephemeral"}}],
      messages: [{role: "user", content: [{type: "text", text: "<route>\n" + JSON.stringify(dades) + "\n</route>"}, {type: "text", text: `Write the professional route sheet texts in ${NOM_LANG[LANG]}. Do not change any figure. For EVERY point code: "explicar" (2–4 sentences of interpretation from the data), "pregunta" for the group, "seguretat" (empty if none). Plus decision criteria, plan C for bad weather, 5–8 risks, and a 6–10 line briefing.`}]}]};
    if (cfg.web) { req.tools = [{type: "web_search_20260209", name: "web_search", max_uses: 5}]; req.messages[0].content.push({type: "text", text: "End with ONLY a JSON object following this schema: " + JSON.stringify(ESQUEMA)}); } else req.output_config.format = {type: "json_schema", schema: ESQUEMA};
    let fin = null; for (let v = 0; v < 4; v++) { const st = c.beta.messages.stream(req); fin = await st.finalMessage(); if (fin.stop_reason === "pause_turn") { req.messages = [...req.messages, {role: "assistant", content: fin.content}]; continue; } break; }
    if (fin.stop_reason === "refusal") throw new Error("refusal");
    const txt = fin.content.filter(b => b.type === "text").map(b => b.text).join(""); return JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
  }
  function aplicaClaude(ruta, ans, j) {
    const f = ruta.fitxa; if (j.resum) f.resum = j.resum; if (j.zona) f.zona = {...f.zona, ...j.zona}; if (j.riscos && j.riscos.length) f.riscos = j.riscos; if (j.briefing) f.briefing = j.briefing; if (j.planC) f.planC = j.planC;
    ans.forEach((an, d) => an.wpts.forEach(x => { const src = ruta.dies[d].wpts.find(y => y.id === x.id), p = (j.punts || []).find(y => y.codi === x.codi); if (!src || !p) return; if (p.explicar) src.explicar = p.explicar; if (p.pregunta) src.pregunta = p.pregunta; if (p.seguretat) src.seguretat = p.seguretat; const dc = (j.decisions || []).find(y => y.codi === x.codi); if (dc && dc.criteri) src.criteri = dc.criteri; }));
    if (!aplicaClaude.extern) f.generat = {...f.generat, claude: true, model: MODEL};
  }
  // ---------- Pont amb qualsevol IA de xat gratuïta (ChatGPT, Claude, Gemini, Grok…): copiar i enganxar ----------
  // ---------- Guia d'interpretació redactada per una IA de xat gratuïta (copiar i enganxar) ----------
  // Se li passa tot el material que Fita ha recollit (amb fonts i el punt més proper) perquè el redacti com un guia intèrpret professional.
  const TEMES_G = ["historia", "llegendes", "arqueologia", "paleontologia", "geologia", "flora", "fauna", "natura"];
  function promptGuia(ruta, ans) {
    const g = ruta.guia, W = ans.flatMap((a, d) => a ? a.wpts.map(w => ({...w, d})) : []);
    const prop = x => { if (x.lat == null) return ""; let b = null, bd = 2500; for (const w of W) { const dd = hav(w.lat, w.lon, x.lat, x.lon); if (dd < bd) { bd = dd; b = w; } } return b ? `${b.codi} (${Math.round(bd)} m)` : ""; };
    const material = {};
    let pressupost = 15000; // caràcters de material (cap xat gratuït té problemes amb aquesta mida)
    for (const k of TEMES_G) {
      const L = (g && g.temes[k] || []).filter(x => x.titol).sort((a, b) => (b.text || "").length - (a.text || "").length).slice(0, k === "flora" || k === "fauna" ? 14 : 10);
      material[k] = L.map(x => { const txt = (x.text || "").replace(/\s+/g, " ").slice(0, Math.max(80, Math.min(420, pressupost / 30))); pressupost -= txt.length; return {nom: x.titol, dada: x.meta || undefined, text: txt || undefined, font: x.font || undefined, aprop: prop(x) || undefined}; });
    }
    const dades = {ruta: ruta.nom, data: ruta.dies[0] && ruta.dies[0].data, pais: ans[0] ? paisDe(ans[0].pts[0][0], ans[0].pts[0][1]) : "",
      espais_protegits: (ruta.osm && ruta.osm.protegits || []).map(p => p.nom).slice(0, 8), senders: g && g.resums ? g.resums.senders || "" : "", clima: g && g.resums ? g.resums.clima || "" : "",
      punts: W.map(w => ({codi: w.codi, nom: w.nom, alcada: w.ele != null ? Math.round(w.ele) : undefined, km: +(w.m / 1000).toFixed(1), hora: fmtHora(w.t), dia: ruta.dies.length > 1 ? w.d + 1 : undefined})),
      material};
    const esquema = {zona: "80–120 words: overview of the area for the group",
      temes: Object.fromEntries(TEMES_G.map(k => [k, {text: "120–220 words, organised and concrete (names, dates, ages, species); \"\" if there is nothing reliable", claus: ["3–5 short key facts"], fonts: ["source names used"]}])),
      fils: [{pregunta: "thematic question that runs through the whole day", intro: "2–3 sentences to open it at the start", parades: [{codi: "P2", titol: "short title", peca: "40–70 words: the piece this stop adds"}], tancament: "2–3 sentences to close it at the end"}],
      punts: [{codi: "P0", titol: "short title", explicar: "60–120 words, spoken script for this stop", veure: "what to point at in the landscape", pregunta: "question to ask the group", curiositat: "optional surprising fact"}],
      avisos: ["facts you are not sure about, or that the guide should check on site"]};
    return `You are an experienced mountain guide and heritage interpreter. Write the INTERPRETATION GUIDE for this guided hike, in ${NOM_LANG[LANG]}, following good interpretation practice (Tilden, Sam Ham's TORE: thematic, organised, relevant to the visitors, enjoyable). Tone: warm, precise and professional, for adult clients; short sentences that are easy to say aloud.
FACTS: use the MATERIAL below as your factual base (collected from Wikipedia, Wikidata, OpenStreetMap, the Macrostrat geological map, iNaturalist observations and climate data). You may add well-established facts you are sure about (or that you verify with web search if you have it). Never invent names, dates, legends, species or numbers; if unsure, leave it out or list it in "avisos". Do not change any route figure. No links, no markdown except **bold**.
STRUCTURE: "fils" = 1 or 2 storylines (a thematic question that ties the day together), each with a piece at 3–6 stops that really relate to it. "punts" = one entry for EVERY point code in "punts" (use the material whose "aprop" is that point; if none, use the landscape, the altitude, the route or general topics of the area).
ROUTE AND MATERIAL (JSON):
${JSON.stringify(dades)}

ANSWER ONLY with one JSON object (no text before or after) with exactly this shape:
${JSON.stringify(esquema)}`;
  }
  function aplicaGuia(ruta, ans, text) {
    const i = text.indexOf("{"), j = text.lastIndexOf("}"); if (i < 0 || j < i) throw new Error(t("No hi ha cap JSON a la resposta."));
    let o; try { o = JSON.parse(text.slice(i, j + 1)); } catch (e) { throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar.")); }
    return aplicaGuiaObj(ruta, ans, o);
  }
  function aplicaGuiaObj(ruta, ans, o) {
    if (!o || typeof o !== "object") throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar."));
    if (!ruta.guia) throw new Error(t("Primer prepara la guia amb connexió."));
    const net = (v, n = 2500) => typeof v === "string" ? v.replace(/<[^>]*>/g, "").trim().slice(0, n) : "", llista = (v, n = 8) => Array.isArray(v) ? v.map(x => net(x, 300)).filter(Boolean).slice(0, n) : [];
    const codis = new Set(ans.flatMap(a => a ? a.wpts.map(w => w.codi) : []));
    const temes = {}; for (const k of TEMES_G) { const x = o.temes && o.temes[k]; if (x && net(x.text)) temes[k] = {text: net(x.text, 4000), claus: llista(x.claus, 6), fonts: llista(x.fonts, 8)}; }
    const fils = (Array.isArray(o.fils) ? o.fils : []).slice(0, 2).map(f => ({pregunta: net(f.pregunta, 300), intro: net(f.intro, 800), tancament: net(f.tancament, 800),
      parades: (Array.isArray(f.parades) ? f.parades : []).filter(p => p && codis.has(String(p.codi).trim())).slice(0, 8).map(p => ({codi: String(p.codi).trim(), titol: net(p.titol, 120), peca: net(p.peca, 900)}))})).filter(f => f.pregunta && f.parades.length);
    const punts = {}; (Array.isArray(o.punts) ? o.punts : []).forEach(p => { const c = p && String(p.codi).trim(); if (!codis.has(c)) return; punts[c] = {titol: net(p.titol, 120), explicar: net(p.explicar, 1500), veure: net(p.veure, 400), pregunta: net(p.pregunta, 300), curiositat: net(p.curiositat, 500)}; });
    const n = Object.keys(temes).length + Object.keys(punts).length;
    if (!n) throw new Error(t("La resposta no té cap text de la guia. Torna-la a demanar."));
    ruta.guia.ia = {ts: Date.now(), lang: LANG, zona: net(o.zona, 1500), temes, fils, punts, avisos: llista(o.avisos, 10)};
    return {temes: Object.keys(temes).length, punts: Object.keys(punts).length, fils: fils.length};
  }
  // ---------- IA gratuïta automàtica, sense clau (Pollinations: text.pollinations.ai, compatible amb OpenAI) ----------
  // El pla anònim talla cada resposta a ~1.500 tokens: per això tot es demana a trossos petits i l'app els ajunta.
  // Si un tros es talla, es parteix en dos i es torna a demanar.
  const IA_GRATIS = "https://text.pollinations.ai/openai";
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const grups = (L, n) => { const o = []; for (let i = 0; i < L.length; i += n) o.push(L.slice(i, i + n)); return o; };
  // el pla gratuït respon 1 cop cada 45 s per connexió: si toca esperar, s'espera el temps que diu el servei (amb compte enrere)
  async function demanaJSON(prompt, espera_) {
    for (let k = 0, errs = 0; k < 14; k++) {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 150000); let r;
      const pk = (store.get("polClau", "") || "").trim();
      try { r = await fetch(IA_GRATIS, {method: "POST", headers: {"Content-Type": "application/json", ...(pk ? {Authorization: "Bearer " + pk} : {})}, signal: ac.signal,
        body: JSON.stringify({model: "openai", messages: [{role: "user", content: prompt}], response_format: {type: "json_object"}})}); }
      catch (e) { clearTimeout(tm); if (!navigator.onLine) throw new Error(t("Cal connexió per fer servir la IA gratuïta.")); if (++errs > 3) break; await espera(4000); continue; }
      clearTimeout(tm);
      if (r.status === 402 || r.status === 429) { const s = Math.min(90, (+r.headers.get("Retry-After") || 45) + 2); for (let q = s; q > 0; q--) { espera_ && espera_(q); await espera(1000); } espera_ && espera_(0); continue; }
      if (r.status >= 500) { if (++errs > 3) break; await espera(8000); continue; }
      if (!r.ok) throw new Error(t("La IA gratuïta no està disponible ara ({0}). Fes servir el xat.", r.status));
      const j = await r.json().catch(() => null), c = j && j.choices && j.choices[0]; if (!c) continue;
      if (c.finish_reason === "length") return {tallat: true};
      const txt = (c.message && c.message.content) || "", a = txt.indexOf("{"), b = txt.lastIndexOf("}");
      try { return {o: JSON.parse(txt.slice(a, b + 1))}; } catch (e) { return {tallat: true}; }
    }
    throw new Error(t("La IA gratuïta no respon. Torna-ho a provar d'aquí a una estona o fes servir el xat."));
  }
  async function perTrossos(trossos, prog) {
    const cua = [...trossos]; let fets = 0, total = cua.length, saltats = 0;
    while (cua.length) {
      const tr = cua.shift(); prog && prog(fets, total);
      const r = await demanaJSON(tr.prompt(tr.items), s => prog && prog(fets, total, s));
      if (r.tallat) { if (tr.items.length > 1) { const m = Math.ceil(tr.items.length / 2); cua.unshift({...tr, items: tr.items.slice(0, m)}, {...tr, items: tr.items.slice(m)}); total++; } else { fets++; saltats++; } continue; }
      try { tr.junta(r.o, tr.items); } catch (e) {} fets++;
    }
    prog && prog(fets, total); return saltats;
  }
  const NORMES = () => `Write in ${NOM_LANG[LANG]}. Use the MATERIAL as your factual base; you may add well-established facts you are sure about. Never invent names, dates, legends, species or numbers. Do not change route figures. No links, no markdown except **bold**. Tone: warm, precise, professional, easy to say aloud. ANSWER ONLY with one JSON object, no text before or after.`;
  // Guia d'interpretació automàtica
  async function guiaAuto(ruta, ans, prog) {
    const D = JSON.parse(promptGuia(ruta, ans).split("ROUTE AND MATERIAL (JSON):\n")[1].split("\n\nANSWER ONLY")[0]);
    const ctx = {ruta: D.ruta, pais: D.pais, espais_protegits: D.espais_protegits, senders: D.senders};
    const intro = `You are an experienced mountain guide and heritage interpreter (Tilden, Sam Ham's TORE) preparing the interpretation guide of a guided hike. ${NORMES()}`;
    const out = {zona: "", temes: {}, fils: [], punts: [], avisos: []}, temesAmb = TEMES_G.filter(k => D.material[k] && D.material[k].length);
    const titols = Object.fromEntries(temesAmb.map(k => [k, D.material[k].map(x => ({nom: x.nom, aprop: x.aprop, text: x.text ? x.text.slice(0, 110) : undefined}))]));
    const aprop = codis => Object.fromEntries(temesAmb.map(k => [k, D.material[k].filter(x => x.aprop && codis.includes(x.aprop.split(" ")[0]))]).filter(([, v]) => v.length));
    const trossos = [
      {items: [0], prompt: () => `${intro}\nROUTE: ${JSON.stringify({...ctx, punts: D.punts.map(p => p.codi + " " + p.nom)})}\nMATERIAL: ${JSON.stringify(titols)}\nTASK: write "zona" (80–110 words overview of the area), "fils" (1 or 2 storylines: a thematic question that ties the day together, with a piece at 3–5 stops that really relate to it) and "avisos" (facts to check).\nJSON shape: ${JSON.stringify({zona: "...", fils: [{pregunta: "...", intro: "2 sentences", parades: [{codi: "P2", titol: "short", peca: "35–60 words"}], tancament: "2 sentences"}], avisos: ["..."]})}`,
        junta: o => { out.zona = o.zona || ""; out.fils = o.fils || []; out.avisos = o.avisos || []; }},
      ...grups(temesAmb, 3).map(g => ({items: g, prompt: it => `${intro}\nROUTE: ${JSON.stringify(ctx)}\nMATERIAL: ${JSON.stringify(Object.fromEntries(it.map(k => [k, D.material[k]])))}\nTASK: for each topic (${it.join(", ")}), write "text" (110–170 words, organised and concrete: names, dates, ages, species; "" if nothing reliable), "claus" (3–4 short key facts) and "fonts" (source names).\nJSON shape: ${JSON.stringify({temes: Object.fromEntries(it.map(k => [k, {text: "...", claus: ["..."], fonts: ["..."]}]))})}`,
        junta: o => Object.assign(out.temes, o.temes || {})})),
      ...grups(D.punts, 5).map(g => ({items: g, prompt: it => `${intro}\nROUTE: ${JSON.stringify(ctx)}\nSTOPS: ${JSON.stringify(it)}\nMATERIAL NEAR THESE STOPS: ${JSON.stringify(aprop(it.map(p => p.codi)))}\nTASK: one entry for EACH stop listed (use the nearby material; if none, the landscape, altitude or general topics of the area).\nJSON shape: ${JSON.stringify({punts: [{codi: it[0].codi, titol: "short title", explicar: "50–90 words spoken script", veure: "what to point at", pregunta: "question for the group", curiositat: "optional"}]})}`,
        junta: o => out.punts.push(...(o.punts || []))}))
    ];
    const saltats = await perTrossos(trossos, prog);
    const n = aplicaGuiaObj(ruta, ans, out); n.saltats = saltats; ruta.guia.ia.auto = true; return n;
  }
  // Fitxa (resum, zona, briefing, riscos, decisions, pla C i guió per punts) automàtica
  async function fitxaAuto(ruta, ans, prog) {
    const dades = JSON.parse(promptExtern(ruta, ans).split("ROUTE DATA:\n")[1].split("\n\nANSWER ONLY")[0]);
    const intro = `${CONEIXEMENT()}\n\nTASK: help prepare the professional route sheet for this hike. ${NORMES()}\nROUTE DATA: ${JSON.stringify(dades)}`;
    const out = {punts: []};
    const trossos = [
      {items: ["general", "riscos"], prompt: it => `${intro}\nWrite ${it.includes("general") ? `"resum" (3–4 sentences), "zona" {descripcio, normativa}, "briefing" (90–130 words to say at the start), "planC" {nom, descripcio}` : ""}${it.length > 1 ? " and " : ""}${it.includes("riscos") ? `"riscos" (3–5 main risks of THIS route: where, measure, threshold) and "decisions" (a criterion for each decision point that has a cut-off)` : ""}.\nJSON shape: ${JSON.stringify({...(it.includes("general") ? {resum: "...", zona: {descripcio: "...", normativa: "..."}, briefing: "...", planC: {nom: "...", descripcio: "..."}} : {}), ...(it.includes("riscos") ? {riscos: [{risc: "...", on: "...", mesura: "...", llindar: "..."}], decisions: [{codi: "P3", criteri: "..."}]} : {})})}`,
        junta: o => ["resum", "zona", "briefing", "planC", "riscos", "decisions"].forEach(k => { if (o[k]) out[k] = o[k]; })},
      ...grups(dades.codis, 6).map(g => ({items: g, prompt: it => `${intro}\nFor EACH of these points: ${JSON.stringify(it)}, write "explicar" (2–3 sentences to tell the group), "pregunta" (for the group) and "seguretat" ("" if none).\nJSON shape: ${JSON.stringify({punts: [{codi: it[0].split(" ")[0], explicar: "...", pregunta: "...", seguretat: ""}]})}`, junta: o => out.punts.push(...(o.punts || []))}))
    ];
    const saltats = await perTrossos(trossos, prog);
    return {punts: aplicaExtern(ruta, ans, JSON.stringify(out)), saltats};
  }
  // ---------- Plans B, A+ i C proposats per una IA (la IA tria el destí; Fita traça el camí real per la xarxa d'OSM) ----------
  function llocsPlans(ruta, ans) {
    const an = ans[0], W = ans.flatMap(a => a ? a.wpts : []);
    return (ruta.osm && ruta.osm.pois || []).filter(q => q.nom && ["cim", "coll", "refugi", "font", "mirador", "poble", "salt", "llac", "historia", "arqueo", "cova"].includes(q.cat))
      .map(q => { let b = null, bd = 1e9; for (const w of W) { const d = hav(w.lat, w.lon, q.lat, q.lon); if (d < bd) { bd = d; b = w; } } return {q, b, bd}; })
      .filter(o => o.bd < 4000).sort((a, b) => a.bd - b.bd).slice(0, 60)
      .map((o, i) => ({id: i + 1, nom: o.q.nom, tipus: o.q.cat, alcada: o.q.ele != null ? Math.round(o.q.ele) : undefined, prop_de: o.b.codi, distancia_m: Math.round(o.bd), _q: o.q}));
  }
  function promptPlans(ruta, ans) {
    const L = llocsPlans(ruta, ans), dades = {ruta: ruta.nom, data: ruta.dies[0] && ruta.dies[0].data,
      dies: ans.map((an, d) => an ? {dia: d + 1, sortida: fmtHora(an.sortida), arribada: fmtHora(an.arribada), hora_objectiu: fmtHora(an.objectiu), punt_mes_alt: an.max != null ? Math.round(an.max) : undefined,
        punts: an.wpts.map(w => ({codi: w.codi, nom: w.nom, km: +(w.m / 1000).toFixed(1), alcada: w.ele != null ? Math.round(w.ele) : undefined, hora: fmtHora(w.t), decisio: w.decisio ? fmtHora(w.limit) : undefined}))} : null).filter(Boolean),
      plans_actuals: (ruta.plansCalc || []).map(p => ({codi: p.codi, nom: p.nom, desde: p.desdeCodi})), llocs: L.map(({_q, ...x}) => x)};
    return `You are an experienced mountain guide planning the alternatives of a guided hike. Write every "motiu" in ${NOM_LANG[LANG]} (even if place names are in another language).
Choose destinations ONLY from "llocs" (by "id"); the app will trace the real path along OpenStreetMap trails, so do not describe paths.
- "B" = escape/shortcut from a decision point (a point with "decisio"): to a village/road access, a refuge or back towards the start. 1–3 plans, each from a different point.
- "A+" = optional extension (out and back) to an interesting place (peak, viewpoint, waterfall, lake…) near the route, only if it fits before "hora_objectiu". 0–2 plans.
- "C" = bad-weather alternative for the whole day: low, short and sheltered, starting at the start point (P0). 1 plan.
For each plan give "motiu" (one sentence: why it is a good choice for a guide).
ROUTE: ${JSON.stringify(dades)}
ANSWER ONLY with one JSON object, no text before or after: ${JSON.stringify({plans: [{tipus: "B", desde: "P3", desti: 12, motiu: "..."}, {tipus: "A+", desde: "P4", desti: 5, motiu: "..."}, {tipus: "C", desde: "P0", desti: 20, motiu: "..."}]})}`;
  }
  // traça les propostes per la xarxa de camins i les afegeix com a plans de la ruta
  async function aplicaPlans(ruta, ans, o, onPas) {
    if (!o || !Array.isArray(o.plans)) throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar."));
    if (!ruta.osm || !ruta.osm.xarxa || !ruta.osm.xarxa.length) throw new Error(t("Primer cal baixar els camins: toca «Regenerar els plans automàtics» amb connexió."));
    const L = llocsPlans(ruta, ans), G = expert.graf(ruta.osm.xarxa), f = ruta.ritme.factor || 1.2, fets = [], fallits = [];
    ruta.plans = ruta.plans || [];
    for (const pr of o.plans.slice(0, 6)) {
      const tipus = ["B", "A+", "C"].includes(pr.tipus) ? pr.tipus : null, lloc = L.find(x => x.id === +pr.desti);
      const d = Math.max(0, ans.findIndex(a => a && a.wpts.some(w => w.codi === pr.desde))), an = ans[d]; if (!tipus || !lloc || !an) { fallits.push(pr.desti); continue; }
      const w = tipus === "C" ? an.wpts[0] : an.wpts.find(x => x.codi === pr.desde) || an.wpts[0];
      onPas && onPas(t("Traçant {0} cap a {1}…", tipus, lloc.nom));
      const src = G.proper(w.lat, w.lon, 150), dst = G.proper(lloc._q.lat, lloc._q.lon, 200); if (src < 0 || dst < 0) { fallits.push(lloc.nom); continue; }
      const D = expert.dijkstraDe(G, src, 15000); if (!isFinite(D.dist[dst])) { fallits.push(lloc.nom); continue; }
      const pts = []; for (let u = dst; u !== -1; u = D.prev[u]) pts.push(G.N[u]); pts.reverse(); if (pts.length < 2) { fallits.push(lloc.nom); continue; }
      const P = await expert.perfil(pts), anada = P.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
      const tot = tipus === "B" ? anada : [...anada, ...anada.slice(0, -1).reverse()];
      const n = ruta.plans.filter(p => p.tipus === tipus).length, nb = ruta.plans.filter(p => /^B/.test(p.codi)).length;
      const codi = tipus === "B" ? "B" + (nb + 1) : tipus + (n ? n + 1 : "");
      const nom = tipus === "B" ? t("{0} → {1}", w.codi, lloc.nom) : tipus === "A+" ? t("Ampliació a {0}", lloc.nom) : t("Pla C: {0}, anar i tornar per baix", lloc.nom);
      // el pla de la IA substitueix el pla automàtic que anava al mateix lloc
      const mateix = p => p.desti && (p.desti.nom === lloc.nom || p.desti.lat != null && hav(p.desti.lat, p.desti.lon, lloc._q.lat, lloc._q.lon) < 300);
      if (tipus === "C") ruta.plansExtra = (ruta.plansExtra || []).filter(p => p.tipus !== "C");
      else if (tipus === "A+") ruta.plansExtra = (ruta.plansExtra || []).filter(p => !(p.tipus === "A+" && mateix(p)));
      else ruta.plansAuto = (ruta.plansAuto || []).filter(p => !mateix(p));
      ruta.plans.push({id: uid(), codi, tipus, nom, dia: d, quan: "", ia: true, nota: String(pr.motiu || "").slice(0, 400), desti: {nom: lloc.nom, cat: lloc.tipus, lat: lloc._q.lat, lon: lloc._q.lon}, pts: tot});
      fets.push(codi + " " + lloc.nom);
    }
    return {fets, fallits};
  }
  async function plansIA(ruta, ans, onPas) { onPas && onPas(t("La IA està triant els destins…")); const r = await demanaJSON(promptPlans(ruta, ans), s => onPas && onPas(t("torn del servei gratuït d'aquí a {0} s", s))); if (r.tallat) throw new Error(t("La IA gratuïta no respon. Torna-ho a provar d'aquí a una estona o fes servir el xat.")); return aplicaPlans(ruta, ans, r.o, onPas); }
  function aplicaPlansText(ruta, ans, text, onPas) { const i = text.indexOf("{"), j = text.lastIndexOf("}"); if (i < 0 || j < i) throw new Error(t("No hi ha cap JSON a la resposta.")); let o; try { o = JSON.parse(text.slice(i, j + 1)); } catch (e) { throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar.")); } return aplicaPlans(ruta, ans, o, onPas); }
  // tornar a calcular els plans automàtics (B, A+ i C) d'una ruta ja creada; baixa els camins si no n'hi ha
  async function regeneraPlans(ruta, analitzaFn, onPas) {
    if ((!ruta.osm || !ruta.osm.xarxa || ruta.osm.xarxa.length < 30) && navigator.onLine) {
      let r = null; try { onPas(t("Consultant OpenStreetMap…")); const o = await osm.enriqueix(ruta.dies.flatMap(d => d.pts), LANG); if (o.xarxa.length >= 30) ruta.osm = o; } catch (e) {}
      if (!ruta.osm || !ruta.osm.xarxa || ruta.osm.xarxa.length < 30) {
        const P = ruta.dies.flatMap(d => d.pts); let s = 90, n = -90, w = 180, e = -180; for (const p of P) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
        r = await ofm.camins({s: s - .02, n: n + .02, w: w - .027, e: e + .027}, (a, b) => onPas(t("Camins d'OpenFreeMap: {0}/{1} teselles", a, b)));
        const o = ruta.osm || {pois: [], accessos: [], xarxa: [], protegits: [], serveis: [], senders: [], lang: LANG}; ruta.osm = {...o, xarxa: r.xarxa, accessos: [...(o.accessos || []), ...r.accessos], pois: [...o.pois, ...r.pois], ts: o.ts || Date.now(), lang: LANG};
      }
    }
    let ans = analitzaFn(ruta); ruta.plansAuto = []; ruta.plansExtra = [];
    for (const [d, an] of ans.entries()) { if (!an) continue; onPas(t("Traçant plans B pels camins (dia {0})…", d + 1)); let pl = null; try { pl = await expert.plansB(an, ruta.osm, ruta.ritme, d); } catch (e) {} ruta.plansAuto.push(...(pl || motor.plansB(an, ruta.osm || {}, d))); }
    ans = analitzaFn(ruta);
    for (const [d, an] of ans.entries()) { if (!an) continue; const imp = (ruta.plans || []).filter(p => p.dia === d);
      if (subs.te("plansExtra") && !imp.some(p => p.tipus === "A+")) { onPas(t("Buscant ampliacions (pla A+)…")); try { ruta.plansExtra.push(...await expert.plansAplus(an, ruta.osm, ruta.ritme, d)); } catch (e) {} }
      if (subs.te("plansExtra") && d === 0 && !imp.some(p => p.tipus === "C")) { onPas(t("Buscant una alternativa de mal temps (pla C)…")); try { const c = await expert.plaC(an, ruta.osm, ruta.ritme, d); if (c) ruta.plansExtra.push(c); } catch (e) {} } }
    return {b: ruta.plansAuto.length, a: ruta.plansExtra.filter(p => p.tipus === "A+").length, c: ruta.plansExtra.some(p => p.tipus === "C")};
  }
  function promptExtern(ruta, ans) {
    const dades = {ruta: ruta.nom, estat: ans.map((an, d) => an ? estatText({ruta, an, d, fase: {txt: ""}, ara: 0}) : "").filter(Boolean), espais: (ruta.osm && ruta.osm.protegits || []).map(p => p.nom), senders: ruta.guia && ruta.guia.resums ? ruta.guia.resums.senders || "" : "", codis: ans.flatMap(a => a ? a.wpts.map(w => w.codi + " " + w.nom) : [])};
    return `${CONEIXEMENT()}\n\nTASK: You are helping prepare the professional route sheet for this hike. Research what you know about the area (history, legends, archaeology, palaeontology, geology, flora, fauna, protected-area rules, access, risks) and write the texts in ${NOM_LANG[LANG]}. Do NOT change any figure (distances, times, cut-offs). If you are not sure of a fact, leave it out.\n\nROUTE DATA:\n${JSON.stringify(dades)}\n\nANSWER ONLY with one JSON object (no text before or after) with exactly these keys: ${JSON.stringify(ESQUEMA)}\n- "punts": one entry for EVERY point code listed in "codis", with "explicar" (2–4 sentences to tell the group), "pregunta" for the group and "seguretat" (empty if none).`;
  }
  function aplicaExtern(ruta, ans, text) {
    const i = text.indexOf("{"), j = text.lastIndexOf("}"); if (i < 0 || j < i) throw new Error(t("No hi ha cap JSON a la resposta."));
    let o; try { o = JSON.parse(text.slice(i, j + 1)); } catch (e) { throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar.")); }
    if (typeof o !== "object" || !o) throw new Error(t("La resposta no és un JSON vàlid: torna-la a demanar."));
    const net = v => typeof v === "string" ? v.slice(0, 2000) : "";
    const j2 = {resum: net(o.resum), zona: o.zona && {descripcio: net(o.zona.descripcio), normativa: net(o.zona.normativa)}, briefing: net(o.briefing), planC: o.planC && {nom: net(o.planC.nom), descripcio: net(o.planC.descripcio)},
      riscos: Array.isArray(o.riscos) ? o.riscos.slice(0, 12).map(r => ({risc: net(r.risc), on: net(r.on), mesura: net(r.mesura), llindar: net(r.llindar)})) : null,
      punts: Array.isArray(o.punts) ? o.punts.map(p => ({codi: net(p.codi), explicar: net(p.explicar), pregunta: net(p.pregunta), seguretat: net(p.seguretat)})) : [], decisions: Array.isArray(o.decisions) ? o.decisions.map(d => ({codi: net(d.codi), criteri: net(d.criteri)})) : []};
    if (!ruta.fitxa) ruta.fitxa = {};
    aplicaClaude(ruta, ans, j2); ruta.fitxa.generat = {...ruta.fitxa.generat, extern: Date.now()}; delete ruta.fitxa.generat.claude;
    return j2.punts.length;
  }
  return {
    promptExtern, aplicaExtern, promptGuia, aplicaGuia, guiaAuto, fitxaAuto, promptPlans, plansIA, aplicaPlansText, regeneraPlans,
    local, pregunta, generaFitxa, estatText, md, nomPla, paisDe, EMERG,
    font(fn) { fonts = fn; }, cfg: () => ({...cfg}), posaCfg(c) { cfg = {...cfg, ...c}; store.set("ia", cfg); sessioDisp = null; },
    dispDisponible, carregaLLM, llmCarregat: () => !!llm, oblida() { historial = []; },
    async prova() { const c = await client(); const r = await c.beta.messages.create({model: MODEL, max_tokens: 2000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "low"}, messages: [{role: "user", content: "OK?"}]}); return r.content.filter(b => b.type === "text").map(b => b.text).join("").trim(); }
  };
})();
