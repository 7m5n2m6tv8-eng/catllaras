// Fita · rutes desades al mòbil (IndexedDB). Sense servidor: cada guia té les seves rutes al seu dispositiu.
"use strict";
const db = (() => {
  let obert = null;
  function obre() {
    if (obert) return obert;
    obert = new Promise((ok, ko) => {
      if (!("indexedDB" in window)) return ko(new Error("Aquest navegador no pot desar rutes."));
      const r = indexedDB.open("fita", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("rutes", {keyPath: "id"}); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    return obert;
  }
  async function tx(mode, fn) {
    const d = await obre();
    return new Promise((ok, ko) => { const t = d.transaction("rutes", mode), s = t.objectStore("rutes"), res = fn(s); t.oncomplete = () => ok(res && res.result !== undefined ? res.result : res); t.onerror = () => ko(t.error); });
  }
  return {
    async totes() { const d = await obre(); return new Promise((ok, ko) => { const r = d.transaction("rutes").objectStore("rutes").getAll(); r.onsuccess = () => ok(r.result.sort((a, b) => (b.mod || 0) - (a.mod || 0))); r.onerror = () => ko(r.error); }); },
    async una(id) { const d = await obre(); return new Promise((ok, ko) => { const r = d.transaction("rutes").objectStore("rutes").get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ko(r.error); }); },
    desa(ruta) { ruta.mod = Date.now(); return tx("readwrite", s => s.put(ruta)); },
    esborra(id) { return tx("readwrite", s => s.delete(id)); }
  };
})();
