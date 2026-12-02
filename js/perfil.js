// Fita · perfil d'elevació interactiu (canvas): pendent per colors, punts, hores de pas, tram nocturn
// i posició actual. En lliscar el dit es mostra km, cota, pendent i hora prevista, i es marca al mapa.
"use strict";
function Perfil(canvas, onMarca) {
  const ctx = canvas.getContext("2d");
  let an = null, pos = null, sel = null, W = 0, H = 0, dpr = 1;
  const PAD = {l: 40, r: 10, t: 14, b: 24};
  const colPend = p => { const a = Math.abs(p); return a < 8 ? "#2e9d57" : a < 15 ? "#c8b400" : a < 25 ? "#e67e22" : a < 35 ? "#d63a2a" : "#7a1d6e"; };
  const css = v => getComputedStyle(document.body).getPropertyValue(v).trim() || "#888";
  function mida() { const r = canvas.getBoundingClientRect(); if (!r.width) return false; dpr = devicePixelRatio || 1; W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); return true; }
  // hora prevista (minuts) a una distància, interpolant l'horari dels punts
  function horaA(m) { const w = an.wpts; for (let i = 0; i < w.length - 1; i++) if (m >= w[i].m && m <= w[i + 1].m) { const f = (m - w[i].m) / Math.max(1, w[i + 1].m - w[i].m); return w[i].dep + (w[i + 1].t - w[i].dep) * f; } return m <= 0 ? an.sortida : an.arribada; }
  function pinta() {
    if (!an || !mida()) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const pts = an.pts, tot = an.total, iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
    if (an.senseCota) { ctx.fillStyle = css("--mut"); ctx.font = "13px system-ui"; ctx.fillText(t("El GPX no té cota: genera la fitxa per completar-la."), 12, H / 2); return; }
    let lo = an.min, hi = an.max; const marg = Math.max(30, (hi - lo) * .12); lo = Math.floor((lo - marg) / 50) * 50; hi = Math.ceil((hi + marg / 2) / 50) * 50;
    const X = m => PAD.l + m / tot * iw, Y = z => PAD.t + (1 - (z - lo) / (hi - lo)) * ih;
    // tram nocturn (després de la posta)
    ctx.fillStyle = "rgba(30,41,82,.16)";
    let nitM = null; for (let m = 0; m <= tot; m += tot / 200) if (horaA(m) > an.posta) { nitM = m; break; }
    if (nitM !== null) ctx.fillRect(X(nitM), PAD.t, X(tot) - X(nitM), ih);
    // graella
    ctx.strokeStyle = css("--line"); ctx.lineWidth = 1; ctx.fillStyle = css("--mut"); ctx.font = "11px system-ui"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    const pasZ = (hi - lo) > 1200 ? 400 : (hi - lo) > 500 ? 200 : 100;
    for (let z = Math.ceil(lo / pasZ) * pasZ; z <= hi; z += pasZ) { ctx.beginPath(); ctx.moveTo(PAD.l, Y(z)); ctx.lineTo(W - PAD.r, Y(z)); ctx.stroke(); ctx.fillText(z, PAD.l - 5, Y(z)); }
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    const pasK = tot > 30000 ? 5000 : tot > 12000 ? 2000 : 1000;
    for (let m = 0; m <= tot; m += pasK) ctx.fillText(m / 1000 + (m ? "" : " km"), X(m), H - PAD.b + 6);
    // farciment per pendent
    for (let i = 1; i < pts.length; i++) {
      ctx.fillStyle = colPend(an.pend[i]); ctx.globalAlpha = .9;
      ctx.beginPath(); ctx.moveTo(X(pts[i - 1][3]), Y(pts[i - 1][2])); ctx.lineTo(X(pts[i][3]), Y(pts[i][2])); ctx.lineTo(X(pts[i][3]) + .6, PAD.t + ih); ctx.lineTo(X(pts[i - 1][3]), PAD.t + ih); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p[3]), Y(p[2])) : ctx.moveTo(X(p[3]), Y(p[2]))); ctx.strokeStyle = css("--tx"); ctx.lineWidth = 1.5; ctx.stroke();
    // punts
    ctx.font = "700 10px system-ui"; ctx.textBaseline = "bottom";
    an.wpts.forEach(w => { const x = X(w.m), y = Y(w.ele ?? lo); ctx.strokeStyle = w.decisio ? "#e67e22" : css("--mut"); ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, PAD.t); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = w.decisio ? "#e67e22" : css("--tx"); ctx.fillText(w.codi, x, PAD.t + 10); });
    // posició
    if (pos != null) { const p = motor.puntA(pts, pos); ctx.beginPath(); ctx.arc(X(pos), Y(p[2]), 6, 0, 7); ctx.fillStyle = "#2563eb"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke(); }
    // selecció
    if (sel != null) {
      const p = motor.puntA(pts, sel), i = motor.idxDe(pts, sel), x = X(sel);
      ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, PAD.t); ctx.lineTo(x, PAD.t + ih); ctx.stroke();
      const t = `${fmtKm(sel, 2)} · ${Math.round(p[2])} m · ${Math.round(an.pend[i])} % · ${fmtHora(horaA(sel))}`;
      ctx.font = "700 12px system-ui"; const tw = ctx.measureText(t).width + 12, bx = Math.min(Math.max(PAD.l, x - tw / 2), W - PAD.r - tw);
      ctx.fillStyle = "rgba(17,24,39,.88)"; ctx.fillRect(bx, PAD.t + 2, tw, 20); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(t, bx + 6, PAD.t + 12);
    }
  }
  const mDe = ev => { const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left; return Math.max(0, Math.min(an.total, (x - PAD.l) / (W - PAD.l - PAD.r) * an.total)); };
  canvas.addEventListener("pointerdown", e => { if (!an) return; canvas.setPointerCapture(e.pointerId); sel = mDe(e); pinta(); onMarca && onMarca(sel); });
  canvas.addEventListener("pointermove", e => { if (!an || !canvas.hasPointerCapture(e.pointerId)) return; sel = mDe(e); pinta(); onMarca && onMarca(sel); });
  canvas.addEventListener("pointerup", () => {});
  window.addEventListener("resize", pinta);
  return {posa(a) { an = a; sel = null; pinta(); }, pos(m) { pos = m; pinta(); }, pinta, horaA: m => an ? horaA(m) : null};
}
