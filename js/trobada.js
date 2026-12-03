// Fita · punt de trobada: aparcaments a prop de l'inici de la ruta (OpenStreetMap).
// Overpass (Private.coffee i altres) i, si no respon, Photon. Es descarten els privats; els de clients es marquen.
// Als que no tenen nom se'ls posa el carrer (Photon, cerca inversa).
"use strict";
const trobada = (() => {
  async function aparcaments(lat, lon) {
    let L = [];
    try {
      const j = await osm.overpass(`[out:json][timeout:25];nwr["amenity"="parking"](around:3000,${lat.toFixed(5)},${lon.toFixed(5)});out center tags 40;`);
      L = (j.elements || []).map(e => { const tg = e.tags || {}, la = e.lat ?? (e.center && e.center.lat), lo = e.lon ?? (e.center && e.center.lon);
        return {nom: tg.name || "", lat: la, lon: lo, acces: tg.access || "", pagament: tg.fee || "", places: tg.capacity || "", superficie: tg.parking || "", clients: tg.access === "customers"}; })
        .filter(x => x.lat != null && !/^(private|no)$/.test(x.acces));
    } catch (e) {
      try { const j = await (await fetchT(`https://photon.komoot.io/api/?q=parking&lat=${lat}&lon=${lon}&osm_tag=amenity:parking&limit=15`, 12000)).json();
        L = j.features.map(f => ({nom: f.properties.name || "", lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], carrer: f.properties.street || ""})); } catch (e2) {}
    }
    L.forEach(x => { x.dist = hav(lat, lon, x.lat, x.lon); });
    L = L.filter(x => x.dist < 4000).sort((a, b) => (a.clients - b.clients) || a.dist - b.dist);
    // fusiona duplicats (mateix nom o a menys de 60 m)
    const out = []; for (const x of L) if (!out.some(o => (x.nom && o.nom === x.nom) || hav(o.lat, o.lon, x.lat, x.lon) < 60)) out.push(x);
    const tria = out.slice(0, 8);
    for (const x of tria.filter(x => !x.nom && !x.carrer).slice(0, 4)) { try { const j = await (await fetchT(`https://photon.komoot.io/reverse?lat=${x.lat}&lon=${x.lon}&limit=1`, 8000)).json(); const p = j.features[0] && j.features[0].properties; if (p) x.carrer = p.street || p.name || p.city || ""; } catch (e) {} }
    return tria;
  }
  const etiqueta = x => (x.nom || t("Aparcament") + (x.carrer ? " · " + x.carrer : "")) ;
  // UI dins de les dades comercials de la fitxa
  async function mostra(el, ruta, an, onTria) {
    const p0 = an.pts[0];
    if (!navigator.onLine) { el.innerHTML = `<p class="xs mut">${t("Cal connexió per buscar aparcaments.")}</p>`; return; }
    el.innerHTML = `<p class="xs mut">${t("Buscant aparcaments a prop de l'inici…")}</p>`;
    const L = await aparcaments(p0[0], p0[1]);
    el.innerHTML = (L.length ? L.map((x, i) => `<button class="btn sm ghost" data-park="${i}" style="display:block;width:100%;text-align:left;margin:3px 0"><b>🅿 ${esc(etiqueta(x))}</b> <span class="xs mut">${fmtKm(x.dist, x.dist < 1000 ? 2 : 1)} ${t("de l'inici")}${x.pagament === "yes" ? " · " + t("de pagament") : x.pagament === "no" ? " · " + t("gratuït") : ""}${x.places ? " · " + t("{0} places", x.places) : ""}${x.clients ? " · " + t("només clients") : ""}</span></button>`).join("") : `<p class="xs mut">${t("No hi ha aparcaments a OpenStreetMap a prop de l'inici.")}</p>`)
      + `<button class="btn sm ghost" data-park="ini" style="display:block;width:100%;text-align:left;margin:3px 0">📍 ${t("A l'inici de la ruta")}</button>`;
    $$("[data-park]", el).forEach(b => b.onclick = () => {
      const k = b.dataset.park, x = k === "ini" ? {nom: t("Inici de la ruta"), lat: p0[0], lon: p0[1]} : L[+k];
      onTria({trobada: k === "ini" ? "" : etiqueta(x), puntTrobada: {lat: +x.lat.toFixed(6), lon: +x.lon.toFixed(6)}});
      el.innerHTML = `<p class="xs ok">✓ ${esc(k === "ini" ? t("A l'inici de la ruta") : etiqueta(x))}</p>`;
    });
  }
  return {aparcaments, mostra};
})();
