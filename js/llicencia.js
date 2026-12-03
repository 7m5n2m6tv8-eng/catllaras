// Fita · llicència Pro (Lemon Squeezy License API, sense servidor propi).
// La clau s'activa una vegada en aquest dispositiu; després es torna a comprovar cada 7 dies amb connexió.
// Sense connexió, la llicència continua valent FITA_CONFIG.diesSenseConnexio dies des de l'última comprovació.
"use strict";
const llicencia = (() => {
  const API = "https://api.lemonsqueezy.com/v1/licenses/";
  const L = () => store.get("llicencia", null);
  const actiu = () => !!(typeof FITA_CONFIG !== "undefined" && FITA_CONFIG.llicencies);
  async function crida(accio, dades) {
    const r = await fetchT(API + accio, 20000, {method: "POST", headers: {Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded"}, body: new URLSearchParams(dades).toString()});
    const j = await r.json().catch(() => ({}));
    return {ok: r.ok, j};
  }
  const nostra = meta => !meta || ((!FITA_CONFIG.botiga || meta.store_id === FITA_CONFIG.botiga) && (!FITA_CONFIG.producte || meta.product_id === FITA_CONFIG.producte));
  // és Pro? (si les llicències no estan activades, tothom ho és)
  function pro() {
    if (!actiu()) return true;
    const l = L(); if (!l || !l.valida) return false;
    return Date.now() - (l.revisat || 0) < FITA_CONFIG.diesSenseConnexio * 864e5;
  }
  async function activa(clau) {
    clau = (clau || "").trim(); if (!clau) throw new Error(t("Escriu la clau de llicència."));
    if (!navigator.onLine) throw new Error(t("Cal connexió per activar la llicència."));
    const {j} = await crida("activate", {license_key: clau, instance_name: "Fita · " + (navigator.userAgentData && navigator.userAgentData.platform || navigator.platform || "mòbil")});
    if (!j.activated) throw new Error(/limit/i.test(j.error || "") ? t("Aquesta clau ja s'ha activat al màxim de dispositius. Desactiva-la en un altre dispositiu.") : t("La clau no és vàlida ({0}).", j.error || "?"));
    if (!nostra(j.meta)) throw new Error(t("Aquesta clau no és de Fita."));
    store.set("llicencia", {clau, instancia: j.instance && j.instance.id, valida: true, revisat: Date.now(), client: j.meta && j.meta.customer_email ? j.meta.customer_email.replace(/^(.).*(@.*)$/, "$1…$2") : "", estat: j.license_key && j.license_key.status, caduca: j.license_key && j.license_key.expires_at});
    return L();
  }
  // comprovació periòdica (cada 7 dies amb connexió)
  async function revisa(forca) {
    const l = L(); if (!actiu() || !l || !navigator.onLine) return pro();
    if (!forca && Date.now() - (l.revisat || 0) < 7 * 864e5) return pro();
    try {
      const {j} = await crida("validate", {license_key: l.clau, ...(l.instancia ? {instance_id: l.instancia} : {})});
      if (j && j.valid === false && j.license_key) store.set("llicencia", {...l, valida: false, estat: j.license_key.status, revisat: Date.now()});
      else if (j && j.valid && nostra(j.meta)) store.set("llicencia", {...l, valida: true, estat: j.license_key && j.license_key.status, caduca: j.license_key && j.license_key.expires_at, revisat: Date.now()});
    } catch (e) {}
    return pro();
  }
  async function desactiva() {
    const l = L(); if (!l) return;
    if (navigator.onLine && l.instancia) { try { await crida("deactivate", {license_key: l.clau, instance_id: l.instancia}); } catch (e) {} }
    store.del("llicencia");
  }
  // es pot afegir una ruta nova?
  const potCrear = n => pro() || n < FITA_CONFIG.rutesGratis;
  return {actiu, pro, activa, revisa, desactiva, potCrear, dades: L};
})();
