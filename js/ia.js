// Fita · IA integrada.
// Tres motors, de més a menys disponible:
//  1. Assistent local: sense connexió i gratuït. Respon amb les dades de la ruta, la posició i la meteo desada.
//  2. IA del dispositiu (Prompt API de Chrome, Gemini Nano): gratuïta, si el navegador la porta.
//  3. Claude (Anthropic): opcional, amb la clau d'API del guia desada només al mòbil (pagament per ús, sense subscripció).
// I el generador de fitxes: a partir del GPX crea punts, horaris, límits, plans B, riscos, material, interpretació i briefing.
"use strict";
const ia = (() => {
  const SDK_URL = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.8.0/+esm";
  const MODEL = "claude-opus-5-5";
  let cfg = Object.assign({motor: "auto", clau: "", web: false}, store.get("ia", {}));
  let sdk = null, sessioDisp = null, historial = [];

  // ---------- Coneixement de base ----------
  // El que s'ha après de la fitxa del Catllaràs, de l'app d'en Sergi (criteris de plans B) i de les apps de referència
  // (Wikiloc, TwoNav, Mapy, Windy, Meteoblue), més els estàndards del sector (MIDE de la FEDME, protocol PAS).
  const CONEIXEMENT = `Ets l'assistent de Fita, l'app d'un guia de muntanya professional (TD2 de media montaña, senderisme i travesses amb clients). Parles com un company guia expert: frases curtes, accionables, sense farciment.

CRITERIS DE TREBALL (apresos de fitxes reals i de guies en actiu):
- Pla A amb hores límit als punts de decisió. L'hora límit és l'última hora de sortida d'aquell punt que permet arribar al final abans de l'hora objectiu o del «lloc segur» (posta del sol − 30 min), amb el ritme del grup i les parades.
- Punts de decisió: just abans del tram exigent (pujada forta, cim, pas equipat, carena exposada), i a l'inici (A o C segons la meteo).
- Plans B: entre 2 i 4 per dia, i només bons. Cada pla B resol un problema real (arribar tard a la llum, mal temps, una persona que no pot seguir, un pas que no es pot fer). Són sobretot retalls del pla A (saltar un bucle, un cim o el pas difícil) des de cruïlles clau. Al costat d'un poble o d'una carretera no cal pla B. Un refugi només quan som lluny de tot. Tornar enrere val si és millor que seguir (menys temps i no més desnivell). Una drecera ha d'estalviar com a mínim 30 min i el 20 % del temps. Res de camins poc transitats ni amb pendents de més del 60 %.
- Pla C: activitat alternativa completa per a mal temps decidida a l'inici (circuit baix, curt i protegit, amb un taller formatiu).
- Llindars habituals: vent sostingut > 50 km/h o ratxes > 70 km/h a la carena → C abans de sortir, B en ruta; tempesta elèctrica → C i suspendre trams exposats; cota de neu o glaç per sota de la ruta → C; boira amb visibilitat < 100 m a la carena → B; fred al bivac < −5 °C sense material → C o B; hora límit superada → el B d'aquell punt.
- Ritme: mètode MIDE (5 km/h en horitzontal, 400 m/h de pujada, 600 m/h de baixada) × factor del grup (1,0 experts; 1,2 estàndard; 1,35 iniciació o motxilla de bivac; 1,5 grup lent) + parades. Els temps són estimacions que el guia valida al terreny.
- Conducció: el guia obre i marca el ritme del més lent; hi ha un tancador; reagrupar a cada punt i a les cruïlles; recompte a l'inici, als punts de decisió i al final. Contacte extern avisat a la sortida i a l'arribada, amb una hora d'alerta.
- Emergència (PAS): Protegir, Avisar (112 amb codi del punt, coordenades WGS84 i UTM, què ha passat, persones afectades), Socórrer. Ferit que no camina o hipotèrmia amb confusió: no baixar-lo a peu; abrigar, aïllar de terra i esperar el rescat.
- Meteo: previsió a l'hora de pas de cada punt i a la seva cota (com Windy o Meteoblue), contrastant models; si els models no coincideixen, la previsió és poc fiable i cal més marge. Fonts oficials: Meteocat, AEMET (muntanya i avisos).
- Interpretació: a cada punt, 2-4 frases que s'expliquen de peu i una pregunta per al grup; les llegendes s'expliquen com a llegendes.
- Navegació (com TwoNav o Wikiloc): seguiment del track, alarma de fora de ruta, distància i hora d'arribada al pròxim punt i al final, gravació de l'activitat real per comparar-la amb la prevista.

REGLES:
- Fes servir NOMÉS les dades que et passen (ruta, estat, meteo). Si una dada no hi és, digues «a confirmar» o què cal comprovar. Mai inventis telèfons, normativa, previsions ni horaris.
- La seguretat va primer. La decisió final és sempre del guia: tu recomanes i justifiques amb dades.
- Respon en l'idioma de la pregunta (català per defecte). Màxim 120 paraules si no et demanen més. Fes servir negretes per a la xifra o la decisió clau.`;

  // ---------- Utilitats de text ----------
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w\s:,.]/g, " ");
  const hi = (q, ks) => ks.some(k => q.includes(k));
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");

  // ---------- Context de l'app (el construeix app.js) ----------
  let fonts = () => null; // app.estatIA
  function estatText(E) {
    if (!E || !E.ruta) return "No hi ha cap ruta activa.";
    const {ruta, an, d, seg} = E, w = an.wpts, f = ruta.fitxa || {};
    let s = `RUTA: ${ruta.nom}${ruta.zona ? " (" + ruta.zona + ")" : ""}. Dia ${d + 1}/${ruta.dies.length}: ${ruta.dies[d].nom || ""} · data ${ruta.dies[d].data} · sortida ${ruta.dies[d].sortida}.\n`;
    s += `Total: ${fmtKm(an.total)} · +${Math.round(an.up)}/−${Math.round(an.dn)} m · cota ${an.min ?? "?"}–${an.max ?? "?"} m · marxa ${fmtDur(an.marxa)} · amb parades fins a les ${fmtHora(an.arribada)} · ritme ×${fmtNum(an.factor, 2)} · MIDE esforç ${an.esforc}.\n`;
    s += `Llum: posta ${fmtHora(an.posta)}, lloc segur ${fmtHora(an.segur)}${ruta.dies[d].objectiu ? ", hora objectiu " + ruta.dies[d].objectiu : ""}. Marge previst: ${fmtDur(an.marge)}.\n`;
    s += `PUNTS (codi · nom · cota · km · hora prevista · hora límit · decisió):\n` + w.map(x => `${x.codi} · ${x.nom} · ${Math.round(x.ele ?? 0)} m · ${fmtKm(x.m, 2)} · ${fmtHora(x.t)} · límit ${fmtHora(x.limit)}${x.decisio ? " · DECISIÓ" : ""}${x.notes ? " · " + x.notes : ""}`).join("\n") + "\n";
    s += `TRAMS: ` + an.trams.map(t => `${t.de}→${t.a} ${fmtKm(t.dist, 2)} +${Math.round(t.up)}/−${Math.round(t.dn)} pend.màx ${Math.round(t.pendMax)} % ${fmtDur(t.min)}${t.nit ? " (NIT)" : ""}`).join("; ") + "\n";
    const pls = (ruta.plansCalc || []).filter(p => p.dia === d);
    if (pls.length) s += `PLANS B/C: ` + pls.map(p => `${p.codi} ${p.nom} des de ${p.desdeCodi || "?"}: ${fmtKm(p.dist || 0)} ${fmtDur(p.min)}${p.quan ? " · quan: " + p.quan : ""}`).join("; ") + "\n";
    if (f.llindars && f.llindars.length) s += `LLINDARS: ` + f.llindars.map(l => `${l.factor}: ${l.llindar} → ${l.pla}`).join("; ") + "\n";
    if (f.riscos && f.riscos.length) s += `RISCOS: ` + f.riscos.map(r => `${r.risc} (${r.on}): ${r.mesura}; llindar ${r.llindar}`).join("; ") + "\n";
    if (f.telefons && f.telefons.length) s += `TELÈFONS: ` + f.telefons.map(t => `${t.nom} ${t.tel}`).join("; ") + "\n";
    s += `METEO: ${meteo.resum(ruta, an, d)}\n`;
    s += `ARA: ${fmtHora(E.ara)} · fase: ${E.fase.txt}.`;
    if (seg) {
      if (seg.m != null) s += ` Posició al km ${fmtNum(seg.m / 1000, 2)}${seg.dist != null ? " (a " + Math.round(seg.dist) + " m del track)" : ""}; retard ${fmtDur(seg.retard)}.`;
      if (seg.next) s += ` Pròxim punt ${seg.next.w.codi} ${seg.next.w.nom} a ${fmtKm(seg.next.dist, 2)}, arribada ${fmtHora(seg.next.eta)}.`;
      if (seg.fi) s += ` Final a ${fmtKm(seg.fi.dist)}, arribada ${fmtHora(seg.fi.eta)}.`;
      if (seg.gps) s += ` GPS ${seg.gps.lat.toFixed(5)}, ${seg.gps.lon.toFixed(5)} ±${Math.round(seg.gps.acc)} m.`;
    }
    if (E.pla) s += ` Seguint el pla ${E.pla}.`;
    return s;
  }

  // ---------- Motor local ----------
  function local(pregunta) {
    const E = fonts(), q = norm(pregunta);
    if (!E || !E.ruta) return {text: "Encara no hi ha cap ruta. Ves a **Rutes** i importa un GPX: jo en preparo la fitxa (punts, horaris, límits, plans B, riscos i briefing).", fonts: []};
    const {ruta, an, d, seg} = E, w = an.wpts, f = ruta.fitxa || {}, out = [], F = new Set(["fitxa de la ruta"]);
    const fi = w[w.length - 1];
    // ordres d'edició
    let m = q.match(/(sortida|salida|sortim|salimos)\D{0,12}(\d{1,2})[:.h ]?(\d{2})?/);
    if (m && hi(q, ["posa", "canvia", "pon", "cambia", "a les", "a las"])) { const h = pad2(+m[2]) + ":" + pad2(+(m[3] || 0)); return {text: `Fet: sortida del dia ${d + 1} a les **${h}**. He recalculat l'horari i les hores límit.`, accio: {tipus: "sortida", valor: h}, fonts: []}; }
    m = q.match(/(ritme|ritmo|factor)\D{0,10}(\d[.,]\d{1,2})/);
    if (m) { const v = parseFloat(m[2].replace(",", ".")); if (v >= .7 && v <= 2) return {text: `Fet: factor de ritme **×${fmtNum(v, 2)}**. Horaris i límits recalculats.`, accio: {tipus: "factor", valor: v}, fonts: []}; }
    const pc = q.match(/\bp\s?(\d{1,2})\b/);
    if (pc) {
      const x = w.find(y => y.codi === "P" + pc[1]);
      if (x) { const i = w.indexOf(x), tr = an.trams[i];
        out.push(`**${x.codi} · ${x.nom}** · ${Math.round(x.ele ?? 0)} m · km ${fmtNum(x.m / 1000, 2)}`);
        out.push(`Hora prevista **${fmtHora(x.t)}**${x.par ? ` (parada ${x.par} min)` : ""} · límit ${fmtHora(x.limit)}${x.decisio ? " · **punt de decisió**" : ""}.`);
        if (tr) out.push(`Tram següent ${tr.de}→${tr.a}: ${fmtKm(tr.dist, 2)}, +${Math.round(tr.up)}/−${Math.round(tr.dn)} m, pendent màx. ${Math.round(Math.abs(tr.pendMax))} %, ${fmtDur(tr.min)}.`);
        if (x.seguretat) out.push("⚠ " + x.seguretat); if (x.explicar) out.push("Per explicar: " + x.explicar); if (x.pregunta) out.push("Pregunta: " + x.pregunta);
        return {text: out.join("\n"), fonts: [...F]};
      }
    }
    const estat = hi(q, ["com anem", "com va", "arribarem", "arribem", "arribada", "retard", "tard", "vamos", "llegamos", "llegada", "eta", "quant falta", "cuanto falta", "falta", "a quina hora arrib", "a que hora llegamos"]) && !hi(q, ["posta", "sol ", "fosc", "meteo", "vent", "pluja"]);
    const seguent = hi(q, ["proxim", "seguent", "siguiente", "proximo", "next"]);
    if (estat || seguent) {
      if (E.fase.tipus !== "ruta" && !(seg && seg.m != null)) {
        out.push(`${E.fase.txt}. Previsió del dia ${d + 1}: sortida **${fmtHora(an.sortida)}**, arribada **${fmtHora(an.arribada)}**, marge de llum ${fmtDur(an.marge)} (posta ${fmtHora(an.posta)}).`);
        const dec = w.filter(x => x.decisio && x !== w[0]); if (dec.length) out.push("Decisions: " + dec.map(x => `${x.codi} abans de les ${fmtHora(x.limit)}`).join(" · ") + ".");
      } else if (seg && seg.m != null) {
        if (seg.next) out.push(`Pròxim: **${seg.next.w.codi} ${seg.next.w.nom}** a ${fmtKm(seg.next.dist, 2)} → arribada **${fmtHora(seg.next.eta)}** (prevista ${fmtHora(seg.next.w.t)}).`);
        out.push(`Retard respecte al pla: **${seg.retard > 0 ? "+" : ""}${fmtDur(seg.retard)}**.`);
        if (seg.fi) { const mg = an.segur - seg.fi.eta; out.push(`Final a ${fmtKm(seg.fi.dist)}: arribada **${fmtHora(seg.fi.eta)}**, ${mg < 0 ? "**" + fmtDur(-mg) + " després del lloc segur** → valora el pla B" : "marge de " + fmtDur(mg) + " de llum"}.`); }
        F.add("posició GPS o última marca");
      } else out.push("Activa el GPS o marca l'últim punt per on heu passat i et dic l'hora d'arribada.");
      return {text: out.join("\n"), fonts: [...F]};
    }
    if (hi(q, ["decisio", "decision", "limit", "pla b", "plan b", "plans b", "planes b", "alternativ", "escapator", "retirada", "abandon", "que fem si", "que hacemos si", "si plou", "si llueve", "lesio", "lesion", "ferit lleu"])) {
      const dec = w.filter(x => x.decisio), pend = seg && seg.m != null ? dec.filter(x => x.m > seg.m - 20) : dec;
      if (pend.length) out.push("Punts de decisió: " + pend.map(x => `**${x.codi}** ${x.nom} (límit ${fmtHora(x.limit)})`).join(" · ") + ".");
      const pls = (ruta.plansCalc || []).filter(p => p.dia === d);
      const clau = [["vent", "viento", "ratxa"], ["pluja", "plou", "lluvia", "llueve"], ["boira", "niebla"], ["lesi", "ferit", "herido", "cansat", "cansado"], ["tard", "retard", "llum", "luz"], ["neu", "nieve", "glac", "hielo"]];
      const ll = (f.llindars || []).filter(l => clau.some(ks => hi(q, ks) && hi(norm(l.factor + " " + l.llindar), ks)));
      if (ll.length) out.push(ll.map(l => `${l.factor}: ${l.llindar} → **${l.pla}**`).join("\n"));
      if (pls.length) out.push(pls.map(p => `**${p.codi}** · ${p.nom}${p.desdeCodi ? " des de " + p.desdeCodi : ""}: ${fmtKm(p.dist || 0)}, ${fmtDur(p.min)}${p.quan ? ". Quan: " + p.quan : ""}${p.auto ? " (proposat, validar al terreny)" : ""}`).join("\n"));
      else out.push("No hi ha plans B en aquest dia. A la fitxa pots generar-ne o importar-ne un GPX.");
      if (hi(q, ["lesi", "ferit", "herido"])) out.push("Ferit que no camina o hipotèrmia amb confusió: **112**, no baixar-lo a peu. Abrigar i aïllar de terra.");
      return {text: out.join("\n"), fonts: [...F]};
    }
    if (hi(q, ["sol", "posta", "fosc", "oscur", "llum", "luz", "nit", "noche", "frontal", "amanec", "surt"])) {
      out.push(`Dia ${d + 1} (${dataLlarga(ruta.dies[d].data)}): surt el sol a les **${fmtHora(an.surt)}**, posta a les **${fmtHora(an.posta)}**; lloc segur a les **${fmtHora(an.segur)}**.`);
      out.push(`Arribada prevista ${fmtHora(seg && seg.fi ? seg.fi.eta : an.arribada)}: ${an.marge < 0 ? "**sense marge de llum**, frontals i valorar B" : "marge de " + fmtDur(seg && seg.fi ? an.segur - seg.fi.eta : an.marge)}.`);
      const nit = an.trams.filter(t => t.nit); if (nit.length) out.push("Trams amb risc de fer-se fosc: " + nit.map(t => t.de + "→" + t.a).join(", ") + ".");
      return {text: out.join("\n"), fonts: ["càlcul astronòmic (NOAA)"]};
    }
    if (hi(q, ["meteo", "temps", "tiempo", "vent", "viento", "pluja", "lluvia", "neu", "nieve", "fred", "frio", "tempesta", "tormenta", "boira", "niebla", "previsi", "calor"])) {
      out.push(meteo.resum(ruta, an, d));
      const fb = meteo.fiabilitat(ruta, an); if (fb) out.push(`Acord entre models (${fb.models.join(", ")}): fiabilitat **${fb.nivell}** (dispersió ${fmtNum(fb.dt, 1)} °C, ${Math.round(fb.dw)} km/h de ratxa).`);
      const pp = meteo.perPunts(ruta, an, d); if (pp) { const pit = pp.filter(x => x.av.some(a => a[0] === "bad")); if (pit.length) out.push("Punts amb llindar superat: " + pit.map(x => x.w.codi + " (" + x.av.map(a => a[1]).join(", ") + ")").join("; ") + "."); }
      out.push("Contrasta-ho amb Meteocat o AEMET muntanya abans de decidir.");
      return {text: out.join("\n"), fonts: ["Open-Meteo"]};
    }
    if (hi(q, ["112", "emergenc", "accident", "rescat", "rescate", "socor", "coordenad", "on som", "donde estamos", "posicio", "ubicaci"])) {
      if (seg && seg.gps) { const u = utm(seg.gps.lat, seg.gps.lon); out.push(`Posició: **${seg.gps.lat.toFixed(5)}, ${seg.gps.lon.toFixed(5)}** (±${Math.round(seg.gps.acc)} m) · UTM ${u.zona} ${u.x} ${u.y}.`); }
      else out.push("Activa el GPS a la pestanya 112 per tenir les coordenades.");
      const near = seg && seg.gps ? w.reduce((b, x) => hav(seg.gps.lat, seg.gps.lon, x.lat, x.lon) < hav(seg.gps.lat, seg.gps.lon, b.lat, b.lon) ? x : b) : null;
      if (near) out.push(`Punt més proper: **${near.codi} ${near.nom}**.`);
      out.push("**P**rotegir el grup i la víctima · **A**visar al 112: on (codi i coordenades), què ha passat, quantes persones · **S**ocórrer: víctima calenta, telèfon lliure.");
      return {text: out.join("\n"), fonts: [...F]};
    }
    if (hi(q, ["material", "motxilla", "mochila", "portar", "llevar", "equip"])) {
      const mt = f.material || {}; out.push("**Grup (guia):** " + (mt.grup || []).join(", ")); out.push("**Cada persona:** " + (mt.persona || []).join(", "));
      return {text: out.join("\n"), fonts: [...F]};
    }
    if (hi(q, ["risc", "riesgo", "perill", "peligro", "seguretat", "seguridad", "dificil", "dificultat", "dificultad", "exposat"])) {
      out.push((f.riscos || []).map(r => `**${r.risc}** (${r.on}): ${r.mesura}. Llindar: ${r.llindar}`).join("\n") || "Encara no hi ha matriu de riscos: genera la fitxa.");
      const fort = an.trams.filter(t => Math.abs(t.pendMax) >= 30); if (fort.length) out.push("Trams amb pendent ≥ 30 %: " + fort.map(t => `${t.de}→${t.a} (${Math.round(Math.abs(t.pendMax))} %)`).join(", ") + ".");
      return {text: out.join("\n"), fonts: [...F]};
    }
    if (hi(q, ["explic", "interpret", "histor", "curiosit", "geolog", "flora", "fauna", "patrimon", "que hi ha", "que hay"])) {
      const x = seg && seg.next ? seg.next.w : w.find(y => y.explicar) || w[0];
      out.push(`**${x.codi} · ${x.nom}**: ${x.explicar || "sense guió encara (genera la fitxa amb IA)."}`); if (x.pregunta) out.push("Pregunta per al grup: " + x.pregunta);
      if (f.zona && f.zona.descripcio) out.push("Zona: " + f.zona.descripcio);
      return {text: out.join("\n"), fonts: [...F, ...(ruta.wiki && ruta.wiki.length ? ["Viquipèdia"] : [])]};
    }
    if (hi(q, ["briefing", "resum", "resumen", "fitxa", "ficha", "quants km", "cuantos km", "desnivell", "desnivel", "distancia", "durada", "duracion"])) {
      out.push(f.briefing || `**${ruta.nom}** · ${fmtKm(an.total)} · +${Math.round(an.up)}/−${Math.round(an.dn)} m · ${fmtDur(an.marxa)} de marxa · sortida ${fmtHora(an.sortida)}, arribada ${fmtHora(an.arribada)}.`);
      return {text: out.join("\n"), fonts: [...F]};
    }
    // cerca de text a la fitxa
    const docs = [...w.map(x => [`${x.codi} ${x.nom}`, [x.notes, x.explicar, x.seguretat].filter(Boolean).join(" ")]), ...(f.riscos || []).map(r => [r.risc, `${r.on} ${r.mesura} ${r.llindar}`]), ...(f.zona ? [["Zona", f.zona.descripcio || ""]] : [])];
    const paraules = q.split(/\s+/).filter(p => p.length > 3);
    const pun = docs.map(([t, x]) => [t, x, paraules.filter(p => norm(t + " " + x).includes(p)).length]).filter(r => r[2] > 0).sort((a, b) => b[2] - a[2]);
    if (pun.length) return {text: pun.slice(0, 2).map(r => `**${r[0]}**: ${r[1]}`).join("\n"), fonts: [...F]};
    return {text: "Puc respondre (també sense cobertura): **com anem d'hora**, **pròxim punt**, **plans B i decisions**, **llum**, **meteo**, **112 i coordenades**, **material**, **riscos**, **què explicar**, informació d'un punt (p. ex. «P3») i ordres com «posa la sortida a les 8:30» o «ritme 1,35». Amb Claude o la IA del dispositiu, també preguntes lliures.", fonts: []};
  }

  // ---------- IA del dispositiu (Chrome Prompt API) ----------
  async function dispDisponible() {
    try { if (!("LanguageModel" in self)) return "no"; const a = await LanguageModel.availability({expectedInputs: [{type: "text", languages: ["es", "en"]}], expectedOutputs: [{type: "text", languages: ["es"]}]}); return a; } catch (e) { return "no"; }
  }
  async function preguntaDisp(pregunta, onDelta) {
    if (!sessioDisp) sessioDisp = await LanguageModel.create({initialPrompts: [{role: "system", content: CONEIXEMENT}], expectedInputs: [{type: "text", languages: ["es", "en"]}], expectedOutputs: [{type: "text", languages: ["es"]}]});
    const prompt = `ESTAT ACTUAL DE LA RUTA:\n${estatText(fonts())}\n\nPREGUNTA DEL GUIA: ${pregunta}`;
    let acc = "";
    const st = sessioDisp.promptStreaming(prompt);
    for await (const ch of st) { acc = ch.startsWith(acc) && acc ? ch : acc + ch; onDelta && onDelta(acc); }
    return acc;
  }

  // ---------- Claude ----------
  async function client() {
    if (!cfg.clau) throw new Error("Falta la clau d'API de Claude (Ajustos).");
    if (!sdk) { const mod = await import(SDK_URL); sdk = mod.default || mod.Anthropic; }
    return new sdk({apiKey: cfg.clau, dangerouslyAllowBrowser: true});
  }
  async function preguntaClaude(pregunta, onDelta) {
    const c = await client();
    const msgs = [...historial.slice(-8), {role: "user", content: [{type: "text", text: `<estat_actual>\n${estatText(fonts())}\n</estat_actual>`}, {type: "text", text: pregunta}]}];
    const stream = c.beta.messages.stream({
      model: MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: {effort: "low"},
      system: [{type: "text", text: CONEIXEMENT, cache_control: {type: "ephemeral"}}],
      messages: msgs
    });
    let acc = "";
    for await (const ev of stream) if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") { acc += ev.delta.text; onDelta && onDelta(acc); }
    const fin = await stream.finalMessage();
    if (fin.stop_reason === "refusal") throw new Error("Claude no ha pogut respondre aquesta pregunta.");
    historial.push({role: "user", content: pregunta}, {role: "assistant", content: acc || "(sense resposta)"});
    return acc;
  }

  // Tria del motor: Claude si hi ha clau i cobertura; si no, IA del dispositiu; si no, local.
  async function pregunta(q, onDelta) {
    const loc = local(q);
    if (loc.accio || cfg.motor === "local") return {...loc, motor: "local"};
    if (cfg.clau && navigator.onLine && cfg.motor !== "dispositiu") {
      try { const t = await preguntaClaude(q, onDelta); return {text: t, motor: "claude", fonts: ["Claude · dades de la ruta"]}; }
      catch (e) { const r = local(q); return {...r, motor: "local", nota: "Claude no disponible (" + (e.message || e) + "): resposta local."}; }
    }
    if ((await dispDisponible()) === "available") {
      try { const t = await preguntaDisp(q, onDelta); return {text: t, motor: "dispositiu", fonts: ["IA del dispositiu · dades de la ruta"]}; } catch (e) {}
    }
    return {...loc, motor: "local"};
  }

  // ---------- Generador de fitxes ----------
  function mesDe(iso) { return +(iso || isoAvui()).split("-")[1]; }
  function fitxaLocal(ruta, ans) {
    const an0 = ans[0], mes = mesDe(ruta.dies[0].data), hivern = [11, 12, 1, 2, 3].includes(mes), estiu = [6, 7, 8].includes(mes), multi = ruta.dies.length > 1;
    const maxAlt = Math.max(...ans.map(a => a.max ?? 0)), marxa = ans.reduce((s, a) => s + a.marxa, 0), pmax = Math.max(...ans.map(a => Math.abs(a.pendMax)));
    const fonts = (ruta.osm && ruta.osm.pois || []).filter(p => p.cat === "font").length;
    const riscos = [];
    const margeMin = Math.min(...ans.map(a => a.marge));
    if (margeMin < 60 || hivern) riscos.push({risc: "Poca llum", on: "Final de cada dia", mesura: "Sortida puntual, hores límit, frontals a mà", llindar: `Arribada prevista després de les ${fmtHora(Math.min(...ans.map(a => a.segur)))} → pla B`});
    if (pmax >= 25) riscos.push({risc: "Relliscades i caigudes", on: ans.flatMap((a, d) => a.trams.filter(t => Math.abs(t.pendMax) >= 25).map(t => (multi ? "D" + (d + 1) + " " : "") + t.de + "→" + t.a)).slice(0, 6).join(", "), mesura: "Bastons, ritme lent, espaiar el grup a les baixades", llindar: "Terreny glaçat o mullat: variant o pla B"});
    if (maxAlt > 1400 || hivern) riscos.push({risc: "Hipotèrmia i vent", on: `Carenes i punts alts (fins a ${Math.round(maxAlt)} m)`, mesura: "Capes seques, para-vent, beguda calenta, refugi previst", llindar: "Ratxes > 70 km/h o tremolor persistent: baixar o refugiar-se"});
    if (estiu) riscos.push({risc: "Calor i tempestes de tarda", on: "Trams exposats al sol i carenes", mesura: "Sortida d'hora, 2–3 l d'aigua per persona, gorra", llindar: "Avís de tempesta o cúmuls creixent: escurçar per la sortida més propera"});
    if (marxa > 360) riscos.push({risc: "Cansament", on: "Segona meitat de la ruta", mesura: "Parades curtes cada hora, menjar i aigua, vigilar el més lent", llindar: "Retard > 30 min en un punt de decisió: pla B"});
    if (!fonts && marxa > 240) riscos.push({risc: "Manca d'aigua", on: "Tota la ruta (cap font a OpenStreetMap)", mesura: "Portar tota l'aigua des de l'inici", llindar: "Menys d'1 l per persona a mig camí: escurçar"});
    riscos.push({risc: "Desorientació", on: "Cruïlles i zones obertes amb boira", mesura: "Mapa, brúixola i GPX offline; reagrupament a cada punt", llindar: "Visibilitat < 100 m en zona oberta: pla B"});
    riscos.push({risc: "Lesió lleu", on: "Qualsevol punt", mesura: "Farmaciola, immobilització", llindar: "Camina: pla B més curt · no camina: abrigar i 112"});
    const llindars = [
      {factor: "Vent a la carena", llindar: "> 50 km/h sostingut o ratxes > 70 km/h", pla: "C (abans de sortir) · B (en ruta)"},
      {factor: "Tempesta elèctrica", llindar: "Qualsevol avís o tempesta propera", pla: "C i suspendre trams exposats"},
      {factor: "Pluja", llindar: "Persistent o > 10 mm en 3 h", pla: "C · B en ruta"},
      {factor: "Neu o glaç", llindar: `Cota de neu o 0 °C per sota de ${Math.round(maxAlt)} m`, pla: "C"},
      {factor: "Boira", llindar: "Visibilitat < 100 m en zona oberta", pla: "B"},
      {factor: "Horari", llindar: "Hora límit superada en un punt de decisió", pla: "El B d'aquell punt"}];
    if (multi) llindars.push({factor: "Fred a la nit", llindar: "Mínima < −5 °C sense material adequat", pla: "C o B"});
    const grup = ["Farmaciola", "Manta tèrmica i sac d'emergència", "Mapa, brúixola i altímetre", "Mòbil amb la ruta i el mapa offline", "Bateria externa", "Frontal de recanvi", "Xiulet", "Ganivet o multieina"];
    if (pmax >= 45) grup.push("Corda auxiliar de 30 m, bagues i mosquetons (pas delicat)");
    if (hivern && maxAlt > 1300) grup.push("Microcrampons de recanvi");
    const persona = ["Motxilla de 25–35 l", "Calçat de muntanya trencat", "Capes: tèrmica, folre polar, jaqueta impermeable", "Gorro i guants", "Frontal", `Aigua (${estiu ? "2–3" : "1,5–2"} l)`, "Menjar i picar", "Protecció solar i ulleres", "Bastons (recomanats)", "DNI i targeta sanitària"];
    if (multi) persona.push("Sac de dormir adequat a la mínima prevista", "Màrfega", "Fogonet i menjar del vespre");
    // interpretació bàsica: Viquipèdia a prop de cada punt i pregunta per tipus
    const PREG = {cim: "Quins cims i valls reconeixeu des d'aquí? Com ens orientem amb el mapa?", coll: "Per què creieu que els camins històrics passen per aquest coll?", font: "D'on ve l'aigua d'aquesta font i per què no sempre és potable?",
      refugi: "Qui manté aquest refugi i quines normes hi ha?", mirador: "Què ha modelat aquest paisatge: l'aigua, el gel o les persones?", poble: "De què vivia aquest poble fa cent anys?", pujada: "Com regulem el ritme en una pujada llarga?", descans: "Com ens trobem? Mengem i bevem una mica."};
    ans.forEach((an, d) => an.wpts.forEach(x => {
      const src = ruta.dies[d].wpts.find(y => y.id === x.id); if (!src) return;
      if (!src.explicar && ruta.wiki) { const wk = ruta.wiki.filter(v => hav(v.lat, v.lon, x.lat, x.lon) < 1500).sort((a, b) => hav(a.lat, a.lon, x.lat, x.lon) - hav(b.lat, b.lon, x.lat, x.lon))[0]; if (wk) src.explicar = `${wk.titol}: ${wk.text.split(". ").slice(0, 2).join(". ").replace(/\.?$/, ".")} (Viquipèdia)`; }
      if (!src.pregunta && PREG[x.cat]) src.pregunta = PREG[x.cat];
      const i = an.wpts.indexOf(x), tr = an.trams[i];
      if (!src.seguretat && tr && Math.abs(tr.pendMax) >= 30) src.seguretat = `Tram següent amb pendent de fins al ${Math.round(Math.abs(tr.pendMax))} %: espaiar el grup${tr.pendMax < 0 ? " i baixar a poc a poc" : ""}.`;
      if (!src.seguretat && tr && tr.nit) src.seguretat = "Si s'arriba tard, aquest tram es fa amb poca llum: frontals a mà.";
    }));
    const t = motor.resumRuta(ruta, ans);
    const resum = `${ruta.nom}: ${multi ? ruta.dies.length + " dies, " : ""}${fmtKm(t.dist)} i +${Math.round(t.up)}/−${Math.round(t.dn)} m, entre ${Math.round(t.min)} i ${Math.round(t.max)} m. ${t.circular ? "Circular. " : ""}Marxa prevista ${fmtDur(t.marxa)} (MIDE, factor ×${fmtNum(ruta.ritme.factor, 2)}). Esforç MIDE ${t.esforc}/5.`;
    const briefing = ans.map((an, d) => {
      const dec = an.wpts.filter(x => x.decisio && x !== an.wpts[0]);
      return `${multi ? "**Dia " + (d + 1) + "** · " : ""}Sortida a les ${fmtHora(an.sortida)} · ${fmtKm(an.total)} · +${Math.round(an.up)}/−${Math.round(an.dn)} m · arribada prevista ${fmtHora(an.arribada)} (posta ${fmtHora(an.posta)}).` +
        `\nPunts clau: ${an.wpts.filter(x => x.cat !== "descans").slice(1, 6).map(x => x.codi + " " + x.nom).join(" · ")}.` +
        (dec.length ? `\nDecisions: ${dec.map(x => x.codi + " abans de les " + fmtHora(x.limit)).join(" · ")}.` : "") +
        `\nNormes: anem junts, el guia obre i el tancador tanca; reagrupem a cada punt; aviseu si algú no es troba bé. Meteo: ${meteo.resum(ruta, an, d)}`;
    }).join("\n\n");
    const zona = {descripcio: ruta.wiki && ruta.wiki.length ? "Llocs d'interès a prop: " + [...new Set(ruta.wiki.map(v => v.titol))].slice(0, 8).join(", ") + "." : "", normativa: "A confirmar: espai protegit, regulació d'accés, caça i incendis.", fonts: ruta.wiki && ruta.wiki.length ? ["Viquipèdia"] : []};
    return {resum, riscos, llindars, material: {grup, persona}, briefing, zona, telefons: [{nom: "Emergències", tel: "112", font: "Estàndard europeu"}], mide: {medi: null, itinerari: null, desplacament: null, esforc: t.esforc}, generat: {ts: Date.now(), font: "local"}};
  }

  // Esquema JSON per a les sortides estructurades de Claude
  const S = (props, req) => ({type: "object", additionalProperties: false, properties: props, required: req || Object.keys(props)});
  const STR = {type: "string"}, ARR = it => ({type: "array", items: it});
  const ESQUEMA = S({
    resum: STR,
    zona: S({descripcio: STR, normativa: STR}),
    punts: ARR(S({codi: STR, explicar: STR, pregunta: STR, seguretat: STR})),
    decisions: ARR(S({codi: STR, criteri: STR})),
    plans: ARR(S({codi: STR, quan: STR, valoracio: STR})),
    planC: S({nom: STR, descripcio: STR}),
    riscos: ARR(S({risc: STR, on: STR, mesura: STR, llindar: STR})),
    llindars: ARR(S({factor: STR, llindar: STR, pla: STR})),
    material: S({grup: ARR(STR), persona: ARR(STR)}),
    mide: S({medi: {type: "integer"}, itinerari: {type: "integer"}, desplacament: {type: "integer"}}),
    briefing: STR,
    telefons: ARR(S({nom: STR, tel: STR, font: STR}))
  });
  async function fitxaClaude(ruta, ans, onPas) {
    const c = await client();
    const dades = {
      ruta: ruta.nom, zona: ruta.zona || "", grup: ruta.grup || {}, ritme: ruta.ritme,
      dies: ans.map((an, d) => ({dia: d + 1, data: ruta.dies[d].data, sortida: ruta.dies[d].sortida, objectiu: ruta.dies[d].objectiu || null, km: +(an.total / 1000).toFixed(2), up: Math.round(an.up), dn: Math.round(an.dn), cotaMin: an.min, cotaMax: an.max, marxa: fmtDur(an.marxa), arribada: fmtHora(an.arribada), posta: fmtHora(an.posta), marge: fmtDur(an.marge),
        punts: an.wpts.map(x => ({codi: x.codi, nom: x.nom, tipus: x.cat, cota: Math.round(x.ele ?? 0), km: +(x.m / 1000).toFixed(2), hora: fmtHora(x.t), limit: fmtHora(x.limit), decisio: !!x.decisio, notes: x.notes || ""})),
        trams: an.trams.map(t => ({de: t.de, a: t.a, km: +(t.dist / 1000).toFixed(2), up: Math.round(t.up), dn: Math.round(t.dn), pendMax: Math.round(t.pendMax), temps: fmtDur(t.min), nit: t.nit}))})),
      plans: (ruta.plansCalc || []).map(p => ({codi: p.codi, dia: p.dia + 1, nom: p.nom, desde: p.desdeCodi, km: +((p.dist || 0) / 1000).toFixed(2), temps: fmtDur(p.min), tipus: p.tipus, proposatAutomaticament: !!p.auto})),
      llocsOSM: (ruta.osm && ruta.osm.pois || []).slice(0, 60).map(p => `${p.cat}: ${p.nom || "(sense nom)"}${p.ele ? " " + p.ele + " m" : ""}`),
      viquipedia: (ruta.wiki || []).slice(0, 14).map(v => ({titol: v.titol, text: v.text})),
      meteo: ans.map((an, d) => meteo.resum(ruta, an, d))
    };
    const instr = `Prepara la fitxa tècnica professional d'aquesta ruta per al guia, en català. Les xifres (km, desnivells, hores, límits) ja estan calculades: no les canviïs ni n'inventis. Escriu:
- resum: 2-3 frases per vendre i entendre la ruta.
- zona: descripció útil de l'entorn i normativa (espai protegit, accés, caça, foc); el que no sàpigues segur, «a confirmar».
- punts: per a CADA codi de punt, "explicar" (2-4 frases d'interpretació de peu, a partir de la Viquipèdia i dels llocs OSM; si no hi ha res fiable, explica el paisatge o la tècnica de muntanya del moment), "pregunta" per al grup i "seguretat" (buit si no cal).
- decisions: criteri concret de cada punt de decisió.
- plans: valoració de cada pla B segons els criteris (si un no compleix, digues-ho a "valoracio") i "quan" s'activa.
- planC: alternativa de mal temps a la zona (curta, baixa i protegida, amb taller formatiu).
- riscos (5-8), llindars (5-8), material (grup i persona), mide (1-5 per medi, itinerari i desplaçament segons el terreny), briefing (guió de 6-10 línies per llegir al grup a l'inici).
- telefons: només 112 i els que trobis en fonts fiables${cfg.web ? " amb la cerca web (indica la font)" : " (sense cerca web, només el 112)"}.`;
    const req = {
      model: MODEL, max_tokens: 64000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "medium"},
      system: [{type: "text", text: CONEIXEMENT, cache_control: {type: "ephemeral"}}],
      messages: [{role: "user", content: [{type: "text", text: "<dades_ruta>\n" + JSON.stringify(dades) + "\n</dades_ruta>"}, {type: "text", text: instr}]}]
    };
    if (cfg.web) { req.tools = [{type: "web_search_20260209", name: "web_search", max_uses: 6}]; req.messages[0].content.push({type: "text", text: "Respon al final NOMÉS amb un objecte JSON que segueixi aquest esquema: " + JSON.stringify(ESQUEMA)}); }
    else req.output_config.format = {type: "json_schema", schema: ESQUEMA};
    let fin = null, text = "";
    for (let volta = 0; volta < 4; volta++) {
      const st = c.beta.messages.stream(req); let n = 0;
      for await (const ev of st) { if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") { n += ev.delta.text.length; if (n % 400 < ev.delta.text.length) onPas && onPas(`Claude està escrivint la fitxa… (${Math.round(n / 1000)} k caràcters)`); } }
      fin = await st.finalMessage();
      if (fin.stop_reason === "pause_turn") { req.messages = [...req.messages, {role: "assistant", content: fin.content}]; continue; }
      break;
    }
    if (fin.stop_reason === "refusal") throw new Error("Claude ha declinat generar la fitxa.");
    text = fin.content.filter(b => b.type === "text").map(b => b.text).join("");
    const j = text.lastIndexOf("{") >= 0 ? JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) : null;
    if (!j) throw new Error("Resposta sense JSON.");
    return j;
  }
  function aplicaClaude(ruta, ans, j) {
    const f = ruta.fitxa;
    if (j.resum) f.resum = j.resum; if (j.zona) f.zona = {...f.zona, ...j.zona};
    for (const k of ["riscos", "llindars"]) if (Array.isArray(j[k]) && j[k].length) f[k] = j[k];
    if (j.material && j.material.grup && j.material.grup.length) f.material = j.material;
    if (j.briefing) f.briefing = j.briefing; if (j.planC) f.planC = j.planC;
    if (j.mide) f.mide = {...f.mide, ...j.mide};
    if (Array.isArray(j.telefons) && j.telefons.length) f.telefons = j.telefons;
    ans.forEach((an, d) => an.wpts.forEach(x => {
      const src = ruta.dies[d].wpts.find(y => y.id === x.id), p = (j.punts || []).find(y => y.codi === x.codi); if (!src || !p) return;
      if (p.explicar) src.explicar = p.explicar; if (p.pregunta) src.pregunta = p.pregunta; if (p.seguretat) src.seguretat = p.seguretat;
      const dc = (j.decisions || []).find(y => y.codi === x.codi); if (dc && dc.criteri) src.criteri = dc.criteri;
    }));
    ruta.valPlans = j.plans || [];
    f.generat = {ts: Date.now(), font: "claude", model: MODEL, web: cfg.web};
  }

  // Pipeline complet. Modifica i retorna la ruta. onPas(text, fet) informa del progrés.
  async function generaFitxa(ruta, analitzaFn, onPas = () => {}) {
    const on = navigator.onLine, log = [];
    const pas = (t, ok = true) => { log.push([t, ok]); onPas(log); };
    // 1. cotes
    for (const d of ruta.dies) if (d.pts.filter(p => p[2] != null).length < d.pts.length * .8) {
      if (!on) { pas("Cotes: el GPX no en porta i no hi ha cobertura", false); break; }
      try { d.pts = await osm.cotes(d.pts); pas("Cotes completades amb el model Copernicus GLO-90"); } catch (e) { pas("No s'han pogut completar les cotes", false); }
    }
    // 2. OpenStreetMap
    if (on && (!ruta.osm || Date.now() - ruta.osm.ts > 30 * 864e5)) {
      try { ruta.osm = await osm.enriqueix(ruta.dies.flatMap(d => d.pts)); pas(`OpenStreetMap: ${ruta.osm.pois.length} llocs d'interès i ${ruta.osm.accessos.length} punts d'accés amb vehicle`); }
      catch (e) { pas("OpenStreetMap no ha respost: es fan servir només el terreny i el GPX", false); }
    } else if (ruta.osm) pas("OpenStreetMap: dades desades"); else pas("Sense cobertura: OpenStreetMap més tard", false);
    // 3. punts automàtics
    for (const d of ruta.dies) {
      const kms = (d.pts.length > 1 ? motor.prepara(d.pts).pts.slice(-1)[0][3] : 0) / 1000, propis = d.wpts.filter(w => w.tipus === "gpx" || w.tipus === "user").length;
      const nous = motor.puntsAuto({...d, wpts: d.wpts}, ruta.ritme, ruta.osm ? ruta.osm.pois : []);
      d.wpts = propis >= Math.max(4, kms / 1.5) ? nous.filter(w => w.tipus === "gpx" || w.tipus === "user" || w.cat === "descans" || d.wpts.some(x => x.id === w.id)) : nous;
    }
    pas(`Punts de pas: ${ruta.dies.map(d => d.wpts.length).join(" + ")} (GPX, terreny i OpenStreetMap)`);
    // 4. anàlisi i decisions
    let ans = analitzaFn(ruta);
    ans.forEach((an, d) => { const ids = motor.decisions(an); if (!ruta.dies[d].wpts.some(w => w.decisio)) ruta.dies[d].wpts.forEach(w => { if (ids.has(w.id)) w.decisio = true; }); });
    ans = analitzaFn(ruta);
    pas(`Horari MIDE i hores límit calculats (${ans.map(a => fmtHora(a.sortida) + "→" + fmtHora(a.arribada)).join(", ")})`);
    // 5. plans B
    // si el dia ja porta 2 o més plans B dissenyats pel guia (GPX), no se n'hi afegeixen d'automàtics
    ruta.plansAuto = ans.flatMap((an, d) => (ruta.plans || []).filter(p => p.dia === d && p.tipus === "B").length >= 2 ? [] : motor.plansB(an, ruta.osm || {}, d));
    ans = analitzaFn(ruta);
    pas(`Plans B proposats: ${ruta.plansAuto.length} (criteris: guany ≥ 30 min, cap pla al costat d'un accés)`);
    // 6. Viquipèdia
    if (on) { try { ruta.wiki = await osm.viquipedia(ans.flatMap(a => a.wpts)); pas(`Viquipèdia: ${ruta.wiki.length} articles a prop dels punts`); } catch (e) { pas("Viquipèdia no ha respost", false); } }
    // 7. meteo
    if (on) { try { await meteo.carrega(ruta, ans); pas("Previsió meteo per punts i 4 models baixada"); } catch (e) { pas("Meteo no disponible ara", false); } }
    // 8. textos locals
    ruta.fitxa = {...(ruta.fitxa || {}), ...fitxaLocal(ruta, ans)};
    ans = analitzaFn(ruta);
    pas("Fitxa base: riscos, llindars, material, interpretació i briefing");
    // 9. Claude
    if (cfg.clau && on && cfg.motor !== "local") {
      try { pas("Claude redacta la fitxa professional…"); const j = await fitxaClaude(ruta, ans, t => onPas([...log, [t, true]])); aplicaClaude(ruta, ans, j); pas(`Fitxa redactada per Claude${cfg.web ? " amb cerca web" : ""}`); }
      catch (e) { pas("Claude: " + (e.message || e) + " (es manté la fitxa base)", false); }
    } else pas(cfg.clau ? "Claude: sense cobertura (es manté la fitxa base)" : "Claude no configurat: fitxa base local (pots afegir la clau a Ajustos)", !!cfg.clau);
    return ruta;
  }

  return {
    CONEIXEMENT, local, pregunta, generaFitxa, estatText, md,
    font(fn) { fonts = fn; },
    cfg: () => ({...cfg}), posaCfg(c) { cfg = {...cfg, ...c}; store.set("ia", cfg); sessioDisp = null; },
    dispDisponible, oblida() { historial = []; },
    async prova() { const c = await client(); const r = await c.beta.messages.create({model: MODEL, max_tokens: 2000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: {effort: "low"}, messages: [{role: "user", content: "Respon només: OK"}]}); return r.content.filter(b => b.type === "text").map(b => b.text).join("").trim(); }
  };
})();
