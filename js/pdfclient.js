// Fita · fitxa del client en PDF d'una sola pàgina A4 amb text real (jsPDF, inclòs a html2pdf.js; funciona sense connexió).
// Capçalera amb la foto, dades clau, punt de trobada i puntualitat, mapa (ocupa l'espai que queda), perfil,
// què inclou, material, menjar i aigua, meteo, preu i condicions, i peu amb el 112 i el guia.
"use strict";
const pdfClient = (() => {
  const A4 = {w: 210, h: 297}, M = 12, W = A4.w - 2 * M;
  // les fonts estàndard del PDF només tenen el joc de caràcters occidental: es canvien els que no hi són
  const net = s => String(s ?? "").replace(/−/g, "-").replace(/→/g, "->").replace(/≈/g, "~").replace(/⁺¹/g, " (+1)").replace(/\*\*/g, "").replace(/[^\x00-\xFF€…–—‘’“”•·«»]/gu, "").replace(/\s+/g, " ").trim();
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  async function nouDoc() {
    await fitxes.carregaPdf();
    const pdf = await html2pdf().set({margin: 0, jsPDF: {unit: "mm", format: "a4", orientation: "portrait"}}).from("<div></div>").toPdf().get("pdf");
    pdf.deletePage(1); pdf.addPage("a4", "portrait"); return pdf;
  }
  // retalla una imatge (dataURL) a una proporció, centrada, i la torna en JPEG
  async function retalla(src, ratio, maxW = 1400) {
    const im = new Image(); im.src = src; await im.decode();
    let w = im.naturalWidth, h = w / ratio; if (h > im.naturalHeight) { h = im.naturalHeight; w = h * ratio; }
    const cv = document.createElement("canvas"), k = Math.min(1, maxW / w); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext("2d").drawImage(im, (im.naturalWidth - w) / 2, (im.naturalHeight - h) / 2, w, h, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", .85);
  }
  const mida = src => new Promise(ok => { const im = new Image(); im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok([4, 3]); im.src = src; });
  async function fes(ruta, ans) {
    const pdf = await nouDoc(), c = fitxes.comercial(ruta), s = motor.resumRuta(ruta, ans.filter(Boolean)), f = ruta.fitxa || {}, docs = ruta.docs || {}, a0 = ans[0], fo = docs.foto;
    const dur = ans.reduce((x, a) => x + (a ? a.arribada - a.sortida : 0), 0), ini = a0.wpts[0], trob = c.puntTrobada || {lat: ini.lat, lon: ini.lon};
    const eur = x => x.toLocaleString(LOCALE[LANG], {style: "currency", currency: "EUR", minimumFractionDigits: x % 1 ? 2 : 0});
    const menjar = [t("Mínim {0} l d'aigua per persona", s.marxa > 300 || [6, 7, 8].includes(+ruta.dies[0].data.split("-")[1]) ? "2" : "1,5"), s.marxa > 240 ? t("Esmorzar i dinar de motxilla") : t("Esmorzar de motxilla"), t("Alguna cosa energètica per picar (fruits secs, barretes, fruita)")];
    const met = ans.map((a, k) => a ? meteo.resum(ruta, a, k) : "").filter(Boolean).join(" ");
    const font = (st, sz, col = "#1c1917") => { pdf.setFont("helvetica", st); pdf.setFontSize(sz); pdf.setTextColor(...hex(col)); };
    const linies = (txt, w, sz) => { pdf.setFontSize(sz); return pdf.splitTextToSize(net(txt), w); };
    const lh = sz => sz * .3528 * 1.25; // alçada de línia en mm
    let y = M;
    // ---- capçalera ----
    const HC = 44;
    if (fo) { try { pdf.addImage(await retalla(fo.img, W / HC), "JPEG", M, y, W, HC); pdf.setGState(new pdf.GState({opacity: .5})); pdf.setFillColor(0, 0, 0); pdf.rect(M, y, W, HC, "F"); pdf.setGState(new pdf.GState({opacity: 1})); } catch (e) { pdf.setFillColor(...hex("#2f3b2f")); pdf.rect(M, y, W, HC, "F"); } }
    else { pdf.setFillColor(...hex("#2f3b2f")); pdf.rect(M, y, W, HC, "F"); }
    font("bold", 8, "#f3e6c6"); pdf.text(net(c.empresa || "Fita").toUpperCase(), M + 6, y + 8, {charSpace: .6});
    font("bold", 20, "#ffffff"); const tl = linies(ruta.nom, c.preu ? 125 : 170, 20).slice(0, 2); pdf.text(tl, M + 6, y + 17);
    font("normal", 10, "#ffffff"); pdf.text(net(dataLlarga(ruta.dies[0].data) + (ruta.dies.length > 1 ? " · " + t("{0} dies", ruta.dies.length) : "")), M + 6, y + 17 + tl.length * lh(20) + 1);
    if (c.preu) { font("bold", 18, "#ffffff"); pdf.text(net(eur(c.preu)), M + W - 6, y + 18, {align: "right"}); font("normal", 7.5, "#ffffff"); pdf.text(net(t("per persona") + " · " + t("IVA inclòs")), M + W - 6, y + 23, {align: "right"}); }
    y += HC + 1.5;
    if (fo && fo.credit) { font("normal", 5.5, "#78716c"); pdf.text(net(fo.credit).slice(0, 140), M + W, y + 1.5, {align: "right"}); }
    y += 3;
    // ---- dades clau (4 × 2) ----
    const K = [[t("Trobada"), c.horaTrobada || "—"], [t("Sortida a peu"), fmtHora(a0.sortida)], [t("Durada aprox."), fmtDur(dur)], [t("Grup"), t("fins a {0} pers.", c.max)],
      [t("Distància"), fmtKm(s.dist)], [t("Desnivell"), `+${Math.round(s.up)} / -${Math.round(s.dn)} m`], [t("Temps de marxa"), fmtDur(s.marxa)], [t("Nivell"), fitxes.nivell({...s, dies: ruta.dies.length})]];
    const kw = (W - 9) / 4, kh = 12;
    K.forEach(([l, v], i) => { const x = M + (i % 4) * (kw + 3), yy = y + Math.floor(i / 4) * (kh + 2.5);
      pdf.setFillColor(...hex("#f3efe4")); pdf.roundedRect(x, yy, kw, kh, 1.5, 1.5, "F"); font("normal", 6.5, "#57534e"); pdf.text(net(l), x + 3, yy + 4.2); font("bold", 10.5); pdf.text(net(v), x + 3, yy + 9.5, {maxWidth: kw - 5}); });
    y += 2 * kh + 2.5 + 4;
    // ---- trobada i puntualitat ----
    const bw = (W - 4) / 2, tt = linies(t("Punt de trobada") + ": " + (c.trobada || t("per confirmar")), bw - 6, 8.5), pt = linies(c.puntualitat, bw - 6, 8.5);
    const bh = Math.max(tt.length * lh(8.5) + 9, pt.length * lh(8.5) + 5) + 1;
    pdf.setDrawColor(...hex("#d6d3d1")); pdf.setFillColor(255, 255, 255); pdf.roundedRect(M, y, bw, bh, 1.5, 1.5, "S");
    font("normal", 8.5); pdf.text(tt, M + 3, y + 5);
    font("bold", 8.5, "#7f1d1d"); pdf.textWithLink(net("> " + (c.puntTrobada ? t("Punt de trobada al mapa (Google Maps)") : t("Inici de la ruta al mapa (Google Maps)"))), M + 3, y + 5 + tt.length * lh(8.5) + 1, {url: `https://www.google.com/maps/search/?api=1&query=${trob.lat.toFixed(5)},${trob.lon.toFixed(5)}`});
    pdf.setDrawColor(...hex("#dc2626")); pdf.roundedRect(M + bw + 4, y, bw, bh, 1.5, 1.5, "S"); font("normal", 8.5); pdf.text(pt, M + bw + 7, y + 5);
    y += bh + 4;
    // ---- reserva per a la part de baix (es calcula abans de posar el mapa) ----
    const col = (W - 8) / 3, mat = (f.material && f.material.persona) || [];
    const llista = L => L.reduce((n, x) => n + linies("• " + x, col - 2, 7.8).length, 0);
    const hLlistes = Math.max(llista(c.inclou) + llista(c.noInclou) + 2.5, llista(mat), llista(menjar)) * lh(7.8) + 13;
    const metL = linies(met + " " + t("La revisarem abans de sortir: si el temps no acompanya, farem un pla alternatiu."), W - 28, 7.8);
    const condL = (c.preu ? [t("{0} per persona, IVA inclòs (grup de fins a {1} persones).", eur(c.preu), c.max)] : []).concat(c.condicions || []).flatMap(x => linies("• " + x, W - 28, 7.8));
    const hBaix = 22 + 3 + hLlistes + (metL.length + condL.length) * lh(7.8) + 8 + 12;
    const hMapa = Math.max(45, Math.min(105, A4.h - M - y - hBaix));
    // ---- mapa (sense deformar, centrat) ----
    // mapa fet a mida del forat (panoràmic); sense connexió, el desat amb la ruta
    let mapa = docs.mapes && docs.mapes[0];
    if (navigator.onLine) { try { const m = await Promise.race([fitxes.mapaEstatic(ruta, ans, 0, 1800, Math.round(1800 * hMapa / W)), new Promise(r => setTimeout(() => r(null), 12000))]); if (m) mapa = m; } catch (e) {} }
    if (mapa) {
      const [iw, ih] = await mida(mapa.img), r = Math.min(W / iw, hMapa / ih), mw = iw * r, mh = ih * r;
      pdf.addImage(mapa.img, "JPEG", M + (W - mw) / 2, y, mw, mh); pdf.setDrawColor(...hex("#d6d3d1")); pdf.rect(M + (W - mw) / 2, y, mw, mh, "S"); y += mh + 2;
    }
    if (docs.perfils && docs.perfils[0]) { const [iw, ih] = await mida(docs.perfils[0]), ph = Math.min(22, W * ih / iw); pdf.addImage(docs.perfils[0], "PNG", M, y, W, ph); y += ph + 3; }
    // ---- llistes en 3 columnes ----
    const bloc = (tit, L, x, y0) => { font("bold", 9.5, "#7f1d1d"); pdf.text(net(tit), x, y0); pdf.setDrawColor(...hex("#7f1d1d")); pdf.setLineWidth(.4); pdf.line(x, y0 + 1.2, x + col, y0 + 1.2); pdf.setLineWidth(.2);
      font("normal", 7.8); let yy = y0 + 5; for (const it of L) { const ls = linies("• " + it, col - 2, 7.8); pdf.text(ls, x, yy); yy += ls.length * lh(7.8); } return yy; };
    const yA = bloc(t("Inclou"), c.inclou, M, y + 3); bloc(t("No inclou"), c.noInclou, M, yA + 3);
    bloc(t("Material personal"), mat, M + col + 4, y + 3); bloc(t("Menjar i aigua"), menjar, M + 2 * (col + 4), y + 3);
    y += hLlistes;
    // ---- meteo, preu i condicions ----
    const fila = (tit, ls) => { font("bold", 8.5, "#7f1d1d"); const tl = pdf.splitTextToSize(net(tit), 24); pdf.text(tl, M, y + 3); font("normal", 7.8); pdf.text(ls, M + 26, y + 3); y += Math.max(tl.length * lh(8.5), ls.length * lh(7.8)) + 2.5; };
    if (met) fila(t("Meteo"), metL);
    fila(c.preu ? t("Preu i condicions") : t("Condicions"), condL);
    // ---- peu ----
    const yp = A4.h - M - 9; pdf.setFillColor(...hex("#fff7ed")); pdf.setDrawColor(...hex("#fdba74")); pdf.roundedRect(M, yp, W, 8, 1.5, 1.5, "FD");
    font("bold", 9, "#c2410c"); pdf.text(net(t("Emergències") + ": 112"), M + 3, yp + 5.3); font("normal", 8.5); pdf.text(net(`${t("Guia")}: ${c.guia || "—"}${c.tel ? " · " + c.tel : ""} · ${c.empresa || "Fita"}`), M + 34, yp + 5.3);
    if (docs.mapes && docs.mapes[0]) { font("normal", 5.5, "#78716c"); pdf.text(net(docs.mapes[0].atr), M, A4.h - M + 2.5); }
    return pdf.output("blob");
  }
  return {fes};
})();
