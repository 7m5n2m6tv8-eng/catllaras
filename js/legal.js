// Fita · condicions d'ús, privacitat, crèdits de les dades i pantalla de la llicència Pro.
"use strict";
const legal = (() => {
  const CREDITS = [
    ["OpenStreetMap", "© OpenStreetMap contributors · ODbL", "https://www.openstreetmap.org/copyright"],
    ["OpenFreeMap", "Teselles vectorials (dades OSM)", "https://openfreemap.org"],
    ["Overpass · Private.coffee", "Consultes d'OpenStreetMap", "https://private.coffee"],
    ["ICGC", "© Institut Cartogràfic i Geològic de Catalunya · CC BY 4.0", "https://www.icgc.cat"],
    ["IGN España / PNOA", "© Instituto Geográfico Nacional · CC BY 4.0", "https://www.ign.es"],
    ["IGN France", "© IGN · Licence Ouverte Etalab", "https://geoservices.ign.fr"],
    ["swisstopo", "© swisstopo", "https://www.swisstopo.admin.ch"],
    ["basemap.at", "© basemap.at · CC BY 4.0", "https://basemap.at"],
    ["TopPlusOpen", "© BKG · dl-de/by-2-0", "https://gdz.bkg.bund.de"],
    ["Kartverket", "© Kartverket · CC BY 4.0", "https://www.kartverket.no"],
    ["Esri", "Foto aèria © Esri, Maxar, Earthstar Geographics", "https://www.esri.com"],
    ["OpenTopoMap", "© OpenTopoMap · CC BY-SA", "https://opentopomap.org"],
    ["MET Norway", "Previsió meteorològica · CC BY 4.0", "https://api.met.no"],
    ["NASA POWER", "Clima històric · domini públic", "https://power.larc.nasa.gov"],
    ["Open-Meteo", "Només amb clau comercial o en ús personal · CC BY 4.0", "https://open-meteo.com"],
    ["Mapzen / AWS Terrain Tiles", "Model del terreny", "https://registry.opendata.aws/terrain-tiles/"],
    ["OpenCelliD", "Antenes de telefonia · CC BY-SA 4.0", "https://opencellid.org"],
    ["Generalitat de Catalunya", "Cobertura teòrica del 112", "https://sig.gencat.cat"],
    ["Wikipedia / Wikidata / Wikivoyage / Wikimedia Commons", "CC BY-SA i CC0 (fotos: llicència de cada autor)", "https://wikimediafoundation.org"],
    ["Macrostrat", "Mapa geològic · CC BY 4.0", "https://macrostrat.org"],
    ["iNaturalist", "Observacions d'espècies", "https://www.inaturalist.org"],
    ["Natural Earth", "Costes i fronteres · domini públic", "https://www.naturalearthdata.com"],
    ["html2pdf.js", "Generació de PDF · MIT", "https://github.com/eKoopmans/html2pdf.js"]
  ];
  function html() {
    return `<button class="btn sm ghost tanca" data-tanca="fLegal">${svgI("x")}</button><h1 class="titol" style="font-size:20px">${t("Avís legal, privacitat i crèdits")}</h1>
      <div class="sec">${t("Condicions d'ús")}</div>
      <p class="small">${t("Fita és una eina d'ajuda per a guies de muntanya. Els horaris, les hores límit, els plans B, A+ i C, la meteo, la cobertura i els textos són estimacions automàtiques a partir de dades públiques i poden contenir errors.")}</p>
      <p class="small"><b>${t("La decisió és sempre del guia.")}</b> ${t("Comprova els itineraris al terreny, consulta les previsions i els avisos oficials, i no facis servir Fita com a única font de seguretat. En cas d'emergència, truca al 112.")}</p>
      <p class="small">${t("Els textos generats per IA s'han de revisar abans de fer-los servir amb clients.")}</p>
      <div class="sec">${t("Privacitat")}</div>
      <p class="small">${t("Fita no té servidor ni comptes: les rutes, les fitxes, els preus i la configuració es desen només en aquest dispositiu. Ningú més hi té accés.")}</p>
      <p class="small">${t("Per generar una ruta, l'app envia les coordenades de la ruta (no cap dada personal) als serveis de dades públiques de la llista de crèdits. Si fas servir la IA automàtica, la ruta i el material públic recollit s'envien a Pollinations.ai; si poses una clau de Claude, a Anthropic; si actives una llicència, la clau va a Lemon Squeezy.")}</p>
      <p class="small">${t("No posis dades de salut ni dades personals dels clients a les notes si comparteixes la ruta.")}</p>
      <div class="sec">${t("Crèdits de les dades")}</div>
      ${CREDITS.map(([n, d, u]) => `<div class="small" style="margin:3px 0"><a href="${u}" target="_blank" rel="noopener"><b>${esc(n)}</b></a> · <span class="mut">${esc(t(d))}</span></div>`).join("")}
      <p class="xs mut" style="margin-top:10px">Fita ${esc(typeof VERSIO_APP !== "undefined" ? VERSIO_APP : "")}</p>`;
  }
  function obre() { C("legalCos").innerHTML = html(); C("fLegal").classList.add("on"); }
  // avís el primer cop que s'obre l'app
  function primerCop() {
    if (store.get("avisAcceptat", 0) >= 1) return;
    C("legalCos").innerHTML = `<h1 class="titol" style="font-size:20px">${t("Benvingut a Fita")}</h1>
      <p class="small">${t("Fita és una eina d'ajuda per a guies de muntanya. Els horaris, les hores límit, els plans B, A+ i C, la meteo, la cobertura i els textos són estimacions automàtiques a partir de dades públiques i poden contenir errors.")}</p>
      <p class="small"><b>${t("La decisió és sempre del guia.")}</b> ${t("Comprova els itineraris al terreny, consulta les previsions i els avisos oficials, i no facis servir Fita com a única font de seguretat. En cas d'emergència, truca al 112.")}</p>
      <p class="small">${t("Les teves rutes es desen només en aquest dispositiu: fes còpies de seguretat.")}</p>
      <div class="fila"><button class="btn ac" id="avisOk">${t("Entesos")}</button><button class="btn sm ghost" id="avisMes">${t("Llegir-ho tot")}</button></div>`;
    C("fLegal").classList.add("on");
    C("avisOk").onclick = () => { store.set("avisAcceptat", 1); C("fLegal").classList.remove("on"); };
    C("avisMes").onclick = () => { store.set("avisAcceptat", 1); obre(); };
  }
  // ---------- Fita Pro ----------
  function obrePro(motiu) {
    const l = llicencia.dades(), pro = llicencia.pro();
    C("legalCos").innerHTML = `<button class="btn sm ghost tanca" data-tanca="fLegal">${svgI("x")}</button><h1 class="titol" style="font-size:20px">Fita Pro</h1>
      ${motiu ? `<p class="small warn">${esc(motiu)}</p>` : ""}
      ${pro && l ? `<p class="small ok"><b>${t("Llicència activa")}</b>${l.client ? " · " + esc(l.client) : ""}${l.caduca ? " · " + t("fins al {0}", new Date(l.caduca).toLocaleDateString(LOCALE[LANG])) : ""}</p><p class="xs mut">${t("Última comprovació: {0}", new Date(l.revisat).toLocaleString(LOCALE[LANG]))}</p><button class="btn sm ghost" id="proTreu">${t("Desactivar en aquest dispositiu")}</button>`
      : `<p class="small">${t("Amb la versió gratuïta pots tenir {0} rutes. Fita Pro les desbloqueja totes.", FITA_CONFIG.rutesGratis)}</p>
        ${FITA_CONFIG.compra ? `<a class="btn ac" href="${esc(FITA_CONFIG.compra)}" target="_blank" rel="noopener">${t("Comprar Fita Pro")} ↗</a>` : ""}
        <label class="camp" style="margin-top:10px">${t("Clau de llicència (t'arriba per correu en comprar)")}<input type="text" id="proClau" autocomplete="off" placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"></label>
        <button class="btn sm ac" id="proActiva">${t("Activar")}</button>`}
      <p class="xs mut" style="margin-top:10px">${t("La llicència funciona sense cobertura i es comprova un cop per setmana quan hi ha connexió.")}</p>`;
    C("fLegal").classList.add("on");
    if (C("proActiva")) C("proActiva").onclick = async () => { C("proActiva").disabled = true; try { await llicencia.activa(C("proClau").value); avis(t("Fita Pro activada. Gràcies!")); obrePro(); } catch (e) { avis(e.message, "bad"); C("proActiva").disabled = false; } };
    if (C("proTreu")) C("proTreu").onclick = async () => { if (!confirm(t("Desactivar la llicència en aquest dispositiu? La podràs activar en un altre."))) return; await llicencia.desactiva(); obrePro(); };
  }
  return {obre, primerCop, obrePro};
})();
