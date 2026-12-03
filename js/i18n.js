// Fita · idiomes: castellà, català, francès, italià, alemany i anglès.
// Les claus són el text en català; els diccionaris (js/i18n-dict.js) en donen la traducció. {0}, {1}… són valors.
"use strict";
const IDIOMES = {es: "Español", ca: "Català", fr: "Français", it: "Italiano", de: "Deutsch", en: "English"};
let LANG = (() => {
  try { const s = JSON.parse(localStorage.getItem("fita_lang")); if (s && IDIOMES[s]) return s; } catch (e) {}
  for (const l of navigator.languages || [navigator.language || "es"]) { const k = String(l).slice(0, 2).toLowerCase(); if (IDIOMES[k]) return k; }
  return "es";
})();
const LOCALE = {es: "es-ES", ca: "ca-ES", fr: "fr-FR", it: "it-IT", de: "de-DE", en: "en-GB"};
function t(s, ...a) {
  let r = (typeof I18N !== "undefined" && I18N[LANG] && I18N[LANG][s]) || s;
  if (a.length) r = r.replace(/\{(\d)\}/g, (m, i) => a[i] ?? "");
  return r;
}
function posaIdioma(l) { if (!IDIOMES[l]) return; LANG = l; try { localStorage.setItem("fita_lang", JSON.stringify(l)); } catch (e) {} aplicaIdioma(); }
// textos estàtics de l'HTML: data-t (contingut), data-tp (placeholder), data-tt (title / aria-label)
function aplicaIdioma(arrel = document) {
  document.documentElement.lang = LANG;
  arrel.querySelectorAll("[data-t]").forEach(e => { e.textContent = t(e.dataset.t); });
  arrel.querySelectorAll("[data-tp]").forEach(e => { e.placeholder = t(e.dataset.tp); });
  arrel.querySelectorAll("[data-tt]").forEach(e => { e.title = t(e.dataset.tt); e.setAttribute("aria-label", t(e.dataset.tt)); });
}
