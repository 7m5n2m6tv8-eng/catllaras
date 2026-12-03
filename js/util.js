// Fita · utilitats comunes: DOM, format, emmagatzematge, geodèsia i sol.
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const pad2 = n => String(n).padStart(2, "0");
const toMin = t => { if (!t) return null; const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
const fmtHora = m => { if (m == null || !isFinite(m)) return "--:--"; m = Math.round(m); const d = ((m % 1440) + 1440) % 1440; return pad2(Math.floor(d / 60)) + ":" + pad2(d % 60) + (m >= 1440 ? "⁺¹" : ""); };
const fmtDur = m => { if (m == null || !isFinite(m)) return "--"; m = Math.round(m); const s = m < 0 ? "−" : ""; m = Math.abs(m); const h = Math.floor(m / 60); return s + (h ? h + " h " + pad2(m % 60) : (m % 60) + " min"); };
const fmtKm = (m, dec = 1) => (m / 1000).toFixed(dec).replace(".", ",") + " km";
const fmtNum = (x, dec = 0) => Number(x).toFixed(dec).replace(".", ",");
const isoAvui = () => { const d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
const isoSuma = (iso, dies) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(y, m - 1, d + dies); return t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate()); };
const dataLlarga = iso => { if (!iso) return t("sense data"); const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(LOCALE[LANG], {weekday: "short", day: "numeric", month: "short", year: "numeric"}); };
const diesEntre = (a, b) => { const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Preferències petites (localStorage). Les rutes van a IndexedDB (db.js).
const store = {
  get(k, d) { try { const v = localStorage.getItem("fita_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("fita_" + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem("fita_" + k); } catch (e) {} }
};

// ---------- Geodèsia ----------
const RAD = Math.PI / 180;
function hav(a, b, c, d) { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(x)); }
function rumb(a, b, c, d) { const y = Math.sin((d - b) * RAD) * Math.cos(c * RAD), x = Math.cos(a * RAD) * Math.sin(c * RAD) - Math.sin(a * RAD) * Math.cos(c * RAD) * Math.cos((d - b) * RAD); return (Math.atan2(y, x) / RAD + 360) % 360; }
const CARDS = {ca: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"], es: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"], fr: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"], it: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"], de: ["N", "NO", "O", "SO", "S", "SW", "W", "NW"], en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]};
const cardinal = g => (CARDS[typeof LANG !== "undefined" ? LANG : "es"] || CARDS.es)[Math.round(((g % 360) + 360) % 360 / 45) % 8];
// UTM (ETRS89/WGS84) amb fus calculat
function utm(lat, lon) {
  const zona = Math.floor((lon + 180) / 6) + 1, lon0 = (zona - 1) * 6 - 180 + 3;
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const phi = lat * RAD, lam = (lon - lon0) * RAD, N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = lam * Math.cos(phi);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const X = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let Y = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) Y += 10000000;
  return {zona: zona + (lat >= 0 ? "N" : "S"), x: Math.round(X), y: Math.round(Y)};
}
function dms(v, pos, neg) { const s = v < 0 ? neg : pos; v = Math.abs(v); const g = Math.floor(v), m = Math.floor((v - g) * 60), sec = ((v - g) * 60 - m) * 60; return `${g}°${pad2(m)}′${sec.toFixed(1).padStart(4, "0")}″${s}`; }

// ---------- Sol (algorisme NOAA) ----------
// Minuts locals (fus horari del mòbil per a aquella data) de sortida i posta del sol.
function sol(iso, lat, lon) {
  const [y, mo, d] = iso.split("-").map(Number);
  const N = Math.floor(Date.UTC(y, mo - 1, d) / 864e5) - Math.floor(Date.UTC(y, 0, 1) / 864e5) + 1, g = 2 * Math.PI / 365 * (N - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const c = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec);
  const ha = Math.acos(Math.max(-1, Math.min(1, c))) / RAD, off = -new Date(y, mo - 1, d, 12).getTimezoneOffset();
  return {surt: 720 - 4 * (lon + ha) - eq + off, posta: 720 - 4 * (lon - ha) - eq + off};
}

// ---------- Fitxers ----------
function descarrega(nom, text, tipus = "application/octet-stream") {
  const b = new Blob([text], {type: tipus}), u = URL.createObjectURL(b), a = document.createElement("a");
  a.href = u; a.download = nom; a.rel = "noopener"; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(u); }, 4000);
}
async function comparteixFitxer(nom, text, tipus) {
  try {
    const f = new File([text], nom, {type: tipus});
    if (navigator.canShare && navigator.canShare({files: [f]})) { await navigator.share({files: [f], title: nom}); return true; }
  } catch (e) { if (e && e.name === "AbortError") return true; }
  descarrega(nom, text, tipus); return false;
}
function avis(txt, tipus = "") { // missatge breu a la part de baix
  let el = $("#toast"); if (!el) { el = document.createElement("div"); el.id = "toast"; document.body.appendChild(el); }
  el.className = "on " + tipus; el.textContent = txt; clearTimeout(avis.t); avis.t = setTimeout(() => el.className = "", 3200);
}
async function fetchT(url, ms = 25000, opts = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, {...opts, signal: ctl.signal}); } finally { clearTimeout(t); }
}
