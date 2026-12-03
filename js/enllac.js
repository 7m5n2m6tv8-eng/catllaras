// Fita · enviar una ruta amb un enllaç o un codi QR, sense servidor.
// La ruta va comprimida dins de l'enllaç, després del # (el # no s'envia mai a cap servidor: només el llegeix l'app de qui l'obre).
// · Enllaç complet: tota la ruta (plans, guia, fitxa, cobertura…) menys les imatges i la memòria cau de camins.
// · Enllaç lleuger (QR): només el traçat de cada dia, els punts i els plans importats; qui el rep el genera de nou.
"use strict";
const enllac = (() => {
  const MAX_QR = 1500, MAX_CURT = 6000, MAX_ENLLAC = 60000;
  const F = [1e5, 1e5, 1];
  // polilínia (algorisme de Google) amb 3 dimensions: lat, lon i cota
  function codifica(pts, n = 3) {
    let s = ""; const p = [0, 0, 0];
    for (const q of pts) for (let k = 0; k < n; k++) {
      const v = Math.round((q[k] || 0) * F[k]); let d = v - p[k]; p[k] = v; d = d < 0 ? ~(d << 1) : d << 1;
      while (d >= 32) { s += String.fromCharCode((32 | (d & 31)) + 63); d >>= 5; } s += String.fromCharCode(d + 63);
    }
    return s;
  }
  function descodifica(s, n = 3) {
    const pts = [], p = [0, 0, 0]; let i = 0, k = 0, q = [];
    while (i < s.length) {
      let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
      p[k] += r & 1 ? ~(r >> 1) : r >> 1; q.push(k === 2 ? p[k] : +(p[k] / F[k]).toFixed(6));
      if (++k === n) { if (n === 2) q.push(null); pts.push(q); q = []; k = 0; }
    }
    return pts;
  }
  // simplificació Douglas-Peucker (tolerància en metres)
  function simplifica(P, tol) {
    if (!P || P.length < 3) return P || [];
    const xy = P.map(p => [p[1] * 111320 * Math.cos(p[0] * RAD), p[0] * 110540]), keep = new Uint8Array(P.length), st = [[0, P.length - 1]];
    keep[0] = keep[P.length - 1] = 1;
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = xy[a], [bx, by] = xy[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1; let mx = 0, mi = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (xy[i][0] - ax) - dx * (xy[i][1] - ay)) / L; if (d > mx) { mx = d; mi = i; } }
      if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return P.filter((_, i) => keep[i]);
  }
  const esPts = v => Array.isArray(v) && v.length && Array.isArray(v[0]) && typeof v[0][0] === "number";
  function empaqueta(x) { if (Array.isArray(x)) return x.map(empaqueta); if (x && typeof x === "object") { const o = {}; for (const k in x) o[k] = esPts(x[k]) && x[k][0].length <= 3 ? {$p: codifica(x[k])} : empaqueta(x[k]); return o; } return x; }
  function desempaqueta(x) { if (Array.isArray(x)) return x.map(desempaqueta); if (x && typeof x === "object") { if (typeof x.$p === "string") return descodifica(x.$p); const o = {}; for (const k in x) o[k] = desempaqueta(x[k]); return o; } return x; }

  const b64u = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const deb64u = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/")), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function comprimeix(txt) { const st = new Blob([txt]).stream().pipeThrough(new CompressionStream("deflate-raw")); return b64u(new Uint8Array(await new Response(st).arrayBuffer())); }
  async function descomprimeix(s) { const st = new Blob([deb64u(s)]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return await new Response(st).text(); }
  const base = () => location.origin + location.pathname;

  // ruta completa (sense imatges ni memòria cau de camins, que es tornen a fer)
  async function complet(r, ambCom) {
    const o = JSON.parse(JSON.stringify(r)); delete o.docs; delete o.osm; delete o.plansCalc; if (!ambCom) delete o.com;
    return base() + "#r=" + await comprimeix(JSON.stringify({fita: 1, k: "c", r: empaqueta(o)}));
  }
  // només traçat, punts del GPX i plans importats; prova toleràncies fins que càpiga en un QR
  // max: MAX_QR per al codi QR o MAX_CURT per a l'enllaç de WhatsApp (que no accepta missatges gaire llargs)
  async function lleuger(r, max = MAX_QR) {
    let url = null;
    for (const [tol, ambPlans] of [[2, 1], [3, 1], [6, 1], [10, 1], [15, 1], [6, 0], [10, 0], [15, 0]]) {
      const o = {fita: 1, k: "l", v2: 1, n: r.nom, r: r.ritme && r.ritme.factor, g: r.grup && r.grup.persones, d: r.dies.map(d => ({n: d.nom, f: d.data, s: d.sortida, o: d.objectiu || "", p: codifica(simplifica(d.pts, tol), 2),
          w: (d.wpts || []).filter(w => w.tipus === "gpx" || w.tipus === "user").map(w => [w.nom, +(+w.lat).toFixed(5), +(+w.lon).toFixed(5), Math.round(w.ele || 0)])})),
        p: ambPlans ? (r.plans || []).filter(p => p.pts && p.pts.length > 1).map(p => [(p.codi ? p.codi + " · " : "") + (p.nom || ""), p.dia || 0, codifica(simplifica(p.pts, tol), 2)]) : []};
      url = base() + "#q=" + await comprimeix(JSON.stringify(o));
      if (url.length <= max) return {url, tol, cap: true, senseP: !ambPlans && (r.plans || []).length > 0};
    }
    return {url, cap: false};
  }
  // de l'enllaç lleuger a un GPX (així es fa servir la mateixa importació que amb un fitxer)
  function aGpx(o) {
    const tracks = o.d.map((d, k) => ({nom: o.d.length > 1 ? `${o.n} · ${t("Dia {0}", k + 1)}` : o.n, pts: descodifica(d.p, o.v2 ? 2 : 3)}))
      .concat((o.p || []).map(p => ({nom: p[0], pts: descodifica(p[2], o.v2 ? 2 : 3)})));
    const wps = o.d.flatMap(d => d.w.map(w => ({nom: w[0], lat: w[1], lon: w[2], ele: w[3]})));
    return gpx.escriu(o.n, tracks, wps);
  }
  // llegeix l'enllaç amb què s'ha obert l'app: {tipus: "ruta", text} o {tipus: "gpx", nom, text, dades}
  async function llegeix(hash) {
    const m = (hash || "").match(/^#([rq])=([A-Za-z0-9_-]+)$/); if (!m) return null;
    const o = JSON.parse(await descomprimeix(m[2]));
    if (o.k === "c") return {tipus: "ruta", text: JSON.stringify({fita: 1, ruta: desempaqueta(o.r)})};
    if (o.k === "l") return {tipus: "gpx", nom: o.n, text: aGpx(o), dades: o};
    return null;
  }
  // codi QR en SVG (biblioteca qrcode-generator, MIT)
  function qrSvg(text) { const q = qrcode(0, "L"); q.addData(text); q.make(); return q.createSvgTag({cellSize: 3, margin: 4, scalable: true}).replace("<svg ", '<svg shape-rendering="crispEdges" '); }
  const pot = () => "CompressionStream" in window;
  return {complet, lleuger, llegeix, qrSvg, pot, MAX_QR, MAX_CURT, MAX_ENLLAC, codifica, descodifica, simplifica};
})();
