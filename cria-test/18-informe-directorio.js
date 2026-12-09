
// ═══ v325 -- Generador del Informe al Directorio (HTML de 13 páginas, pesos o dólares) ═══
/* Informe al Directorio — Agroganadera Los Médanos (v325)
 * Uso: var html = buildInformeDirectorioHtml_(D);  // D según esquema_D.md
 * Devuelve un documento HTML completo (16:9, 1280x720 px por página) para imprimir con window.print().
 * JS de navegador ES2020, sin dependencias.
 */
function buildInformeDirectorioHtml_(D) {
  'use strict';
  // ------------------------------------------------------------------ paleta
  var DG = '#2F4F2F', DG2 = '#4A6B3F', OL = '#7E9A3C', OL2 = '#B5C77F', TC = '#C8502D', TC2 = '#E3A58C',
      GD = '#B08D3C', GD2 = '#E4D3A6', CR = '#F8F5EE', SD = '#EDE6D6', INK = '#22301F', MU = '#6E7266',
      GR = '#D9D3C4', GY = '#8C8F86', BL = '#5E7B8C';
  var LOGO = 'https://agroganaderalosmedanos.github.io/isologo.png';
  var NB = ' ';

  D = D || {};
  var USD = D.moneda === 'USD';
  var camp = D.camp || {};
  var cons = D.cons || {};
  var A = D.acts || {};
  var ACTS = [['cria', 'Cría'], ['recria', 'Recría'], ['term', 'Terminación']];
  var act = function (k) { return A[k] || {}; };
  var H = D.hacienda || {};
  var R = D.repro || {};
  var CA = D.carne || {};
  var SAN = D.sanidad || {};
  var enCurso = camp.enCurso !== false;

  // ------------------------------------------------------------------ utilidades
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function has(x) { return x !== null && x !== undefined && x !== '' && isFinite(Number(x)); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function round(x, d) { // redondeo half-up (lejos de cero), sin errores binarios
    var s = x < 0 ? -1 : 1, a = Math.abs(x);
    var r = Number(Math.round(Number(a + 'e' + d)) + 'e-' + d);
    return s * r;
  }
  function fmt(x, d) { // formato argentino
    d = d || 0;
    var v = round(num(x), d);
    var neg = v < 0; v = Math.abs(v);
    var parts = v.toFixed(d).split('.');
    var ent = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '−' : '') + ent + (d ? ',' + parts[1] : '');
  }
  function sgn(x, s) { return (x > 0 ? '+' : '') + s; } // el signo negativo ya lo pone fmt
  function pct(x, d) { return has(x) ? fmt(x, d === undefined ? 1 : d) + '%' : '—'; }
  function pctOf(a, b, d) { return num(b) ? pct(num(a) / num(b) * 100, d) : '—'; }
  function sym() { return USD ? 'U$S' + NB : '$'; }
  // importe "grande" (titulares): ARS $1.506,6 M ; USD U$S 480.768
  function big(x) {
    x = num(x);
    if (USD) return (x < 0 ? '−' : '') + 'U$S' + NB + fmt(Math.abs(x));
    if (Math.abs(x) >= 1e6) return (x < 0 ? '−' : '') + '$' + fmt(Math.abs(x) / 1e6, 1) + NB + 'M';
    return (x < 0 ? '−' : '') + '$' + fmt(Math.abs(x));
  }
  function bigS(x) { return (num(x) > 0 ? '+' : '') + big(x); }
  // importe de tabla: ARS $ 1.506.615.825 ; USD U$S 480.768
  function tab(x) { x = num(x); return (x < 0 ? '−' : '') + (USD ? 'U$S' : '$') + NB + fmt(Math.abs(x)); }
  // por kg / por cabeza: ARS $1.471 ; USD U$S 1,01
  function unit(x) { x = num(x); return (x < 0 ? '−' : '') + (USD ? 'U$S' + NB + fmt(Math.abs(x), 2) : '$' + fmt(Math.abs(x))); }
  // etiquetas de gráficos (sin símbolo): ARS millones 1 decimal ; USD entero
  function chartV(x) { return USD ? fmt(x) : fmt(num(x) / 1e6, 1); }
  var chartUnit = USD ? 'U$S' : '$ millones';
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function parseD(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; }
  function dmy(s) { var p = parseD(s); return p ? ('0' + p.d).slice(-2) + '/' + ('0' + p.m).slice(-2) + '/' + p.y : esc(s || ''); }
  function largo(s) { var p = parseD(s); return p ? p.d + ' de ' + MESES[p.m - 1] + ' de ' + p.y : esc(s || ''); }
  var corte = parseD(D.corte);
  var campNom = esc(camp.nombre || '');
  var finY = (parseD(camp.fin) || {}).y;
  var entoreY = (function () {
    var m = /entore\s+(\d{4})/i.exec(camp.descripcion || ''); if (m) return m[1];
    var y = parseInt(camp.nombre, 10); return isFinite(y) ? String(y - 1) : '';
  })();
  var destY = (function () { var m = /destete\s+(\d{4})/i.exec(camp.descripcion || ''); return m ? m[1] : (finY || ''); })();
  var otraNom = USD ? 'pesos' : 'dólares', propNom = USD ? 'dólares' : 'pesos';

  // ------------------------------------------------------------------ SVG
  function svg(w, h, body) { return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">' + body + '</svg>'; }
  function t(x, y, s, size, fill, anchor, weight, extra) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + (size || 12) + '" fill="' + (fill || INK) + '" text-anchor="' + (anchor || 'start') + '" font-weight="' + (weight || 400) + '" ' + (extra || '') + '>' + s + '</text>';
  }
  function r(x, y, w, h, fill) { if (h < 0) { y += h; h = -h; } return '<rect x="' + x + '" y="' + y + '" width="' + Math.max(w, 0) + '" height="' + Math.max(h, 0) + '" fill="' + fill + '"/>'; }
  function ln(x1, y1, x2, y2, stroke, sw, dash) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (stroke || GR) + '" stroke-width="' + (sw || 1) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; }

  // cascada genérica. steps: {label, sub, v, kind:'abs'|'delta', color, labelColor, txt}
  function waterfall(steps, W, Hh, top, base, bw, x0) {
    var cum = 0, levels = [0];
    steps.forEach(function (s) { cum = s.kind === 'abs' ? num(s.v) : cum + num(s.v); levels.push(cum); });
    var hi = Math.max.apply(null, levels), lo = Math.min.apply(null, levels);
    if (hi === lo) hi = lo + 1;
    var Y = function (v) { return top + (hi - v) / (hi - lo) * (base - top); };
    var n = steps.length, gap = n > 1 ? (W - 2 * x0 - n * bw) / (n - 1) : 0, b = '';
    cum = 0;
    steps.forEach(function (s, k) {
      var x = x0 + k * (bw + gap), from, to;
      if (s.kind === 'abs') { from = 0; to = num(s.v); } else { from = cum; to = cum + num(s.v); }
      var y1 = Y(Math.max(from, to)), y2 = Y(Math.min(from, to));
      b += r(x, y1, bw, Math.max(y2 - y1, 1), s.color);
      var up = s.kind === 'abs' ? to >= 0 : true;
      var ly = up ? y1 - 8 : y2 + 17;
      b += t(x + bw / 2, ly, s.txt, 14, s.labelColor || INK, 'middle', 700);
      String(s.label).split('\n').forEach(function (p, j) { b += t(x + bw / 2, base + 20 + j * 15, esc(p), 12.5, INK, 'middle', s.kind === 'abs' ? 700 : 500); });
      if (s.sub) b += t(x + bw / 2, base + 37, s.sub, 11, MU, 'middle');
      cum = to;
      if (k < n - 1) b += ln(x + bw, Y(cum), x + bw + gap, Y(cum), MU, 1, '3,3');
    });
    b += ln(0, Y(0), W, Y(0), INK, 1);
    if (Y(0) < base - 1) b += ln(0, base, W, base, GR, 1);
    return svg(W, Hh, b);
  }

  // ------------------------------------------------------------------ CSS y marco
  var CSS = '@page { size: 1280px 720px; margin: 0; }\n' +
    '* { box-sizing: border-box; margin: 0; padding: 0; }\n' +
    'html, body { background: ' + CR + '; }\n' +
    "body { font-family: 'Inter', sans-serif; color: " + INK + "; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-feature-settings: 'tnum' 1; }\n" +
    '.page { width: 1280px; height: 720px; position: relative; overflow: hidden; background: ' + CR + '; page-break-after: always; break-after: page; padding: 34px 56px 0 56px; }\n' +
    '.page:last-child { page-break-after: auto; break-after: auto; }\n' +
    'header { display: flex; justify-content: space-between; align-items: flex-start; height: 112px; border-bottom: 1px solid ' + GR + '; }\n' +
    '.hd { max-width: 1060px; }\n' +
    '.kicker { font-size: 11px; letter-spacing: 2.2px; text-transform: uppercase; color: ' + GD + '; font-weight: 600; margin-bottom: 8px; }\n' +
    "h1 { font-family: 'Lora', serif; font-weight: 600; font-size: 28px; line-height: 1.22; color: " + DG + '; text-wrap: balance; font-feature-settings: normal; }\n' +
    '.lora, .big { font-feature-settings: normal !important; }\n' +
    'img.mini { width: 46px; height: 46px; margin-top: 2px; object-fit: contain; }\n' +
    '.content { position: absolute; top: 160px; left: 56px; right: 56px; bottom: 50px; }\n' +
    'footer { position: absolute; left: 56px; right: 56px; bottom: 16px; display: flex; justify-content: space-between; font-size: 10px; color: ' + MU + '; border-top: 1px solid ' + GR + '; padding-top: 8px; letter-spacing: .3px; }\n' +
    'footer .pn { font-weight: 600; color: ' + DG + '; }\n' +
    '.row { display: flex; gap: 32px; height: 100%; }\n' +
    '.col { display: flex; flex-direction: column; }\n' +
    '.lbl { font-size: 11px; letter-spacing: 1.4px; text-transform: uppercase; color: ' + MU + '; font-weight: 600; margin-bottom: 10px; }\n' +
    '.note { font-size: 11.5px; color: ' + MU + '; line-height: 1.45; }\n' +
    '.note b { color: ' + INK + '; font-weight: 600; }\n' +
    'table.t { border-collapse: collapse; width: 100%; font-size: 13px; }\n' +
    'table.t th { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1px; color: ' + MU + '; font-weight: 600; text-align: right; padding: 0 10px 8px 10px; border-bottom: 1.5px solid ' + DG + '; vertical-align: bottom; }\n' +
    'table.t th:first-child, table.t td:first-child { text-align: left; padding-left: 0; }\n' +
    'table.t td { text-align: right; padding: 8px 10px; border-bottom: 1px solid ' + GR + '; white-space: nowrap; }\n' +
    'table.t tr.tot td { font-weight: 700; color: ' + DG + '; border-top: 1.5px solid ' + DG + '; border-bottom: none; }\n' +
    'table.t tr.sub td { color: ' + MU + '; }\n' +
    'table.t tr.hl td { background: #F3E3DA; }\n' +
    '.callout { background: ' + SD + '; border-left: 3px solid ' + GD + '; padding: 12px 16px; font-size: 12.5px; line-height: 1.5; color: ' + INK + '; }\n' +
    '.callout b { color: ' + DG + '; }\n' +
    ".big { font-family: 'Lora', serif; font-weight: 600; color: " + DG + '; }\n' +
    ".lora { font-family: 'Lora', serif; font-weight: 600; }\n" +
    '.card { background: #FFFFFF; border: 1px solid ' + GR + '; border-radius: 4px; padding: 18px 20px; }\n';

  var footTxt = 'Agroganadera Los Médanos · Campaña ' + campNom + ' · ' + (enCurso ? 'al ' + dmy(D.corte) : 'campaña cerrada') + (USD ? ' · Valores en dólares estadounidenses (U$S)' : '');
  var pages = []; // {cover:bool, kicker, title, body}
  function addPage(kicker, title, body) { pages.push({ kicker: kicker, title: title, body: body }); }
  function render() {
    var total = pages.length;
    return pages.map(function (p, i) {
      if (p.cover) return p.html;
      return '<section class="page"><header><div class="hd"><div class="kicker">' + p.kicker + '</div><h1>' + p.title + '</h1></div>' +
        '<img class="mini" src="' + LOGO + '" alt=""/></header><div class="content">' + p.body + '</div>' +
        '<footer><span>' + footTxt + '</span><span class="pn">' + (i + 1) + ' / ' + total + '</span></footer></section>';
    }).join('\n');
  }

  // ------------------------------------------------------------------ datos derivados comunes
  var utilT = num(cons.util);
  var utilPos = utilT > 0;
  var cabDelta = num(H.efCab) - num(H.eiCab);
  var cabPct = num(H.eiCab) ? cabDelta / num(H.eiCab) * 100 : 0;
  var valDelta = num(H.efVal) - num(H.eiVal);
  var valPct = num(H.eiVal) ? valDelta / num(H.eiVal) * 100 : 0;
  var byUtil = ACTS.slice().sort(function (a, b) { return num(act(b[0]).util) - num(act(a[0]).util); });
  var top = byUtil[0];
  var maxMargin = ACTS.slice().sort(function (a, b) { return num(act(b[0]).margenPct) - num(act(a[0]).margenPct); })[0];
  var losers = ACTS.filter(function (a) { return num(act(a[0]).util) < 0; });
  function shareTxt(k) { return pct(act(k).share); }
  var parcial = enCurso ? 'parcial' : 'final';

  // =================================================================== 1. PORTADA
  pages.push({ cover: true, html:
    '<section class="page" style="padding:0;">' +
    '<div style="position:absolute;left:0;top:0;bottom:0;width:470px;background:' + DG + ';"></div>' +
    '<div style="position:absolute;left:0;top:0;bottom:0;width:470px;display:flex;align-items:center;justify-content:center;">' +
    '<div style="width:300px;height:300px;border-radius:50%;background:' + CR + ';display:flex;align-items:center;justify-content:center;overflow:hidden;">' +
    '<img src="' + LOGO + '" alt="" style="width:262px;height:262px;object-fit:contain;"/></div></div>' +
    '<div style="position:absolute;left:540px;top:150px;right:80px;">' +
    '<div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:' + GD + ';font-weight:600;">Agroganadera Los Médanos</div>' +
    '<div class="lora" style="font-size:58px;line-height:1.08;color:' + DG + ';margin-top:22px;">Informe al<br/>Directorio</div>' +
    '<div style="width:64px;height:3px;background:' + TC + ';margin:30px 0 26px 0;"></div>' +
    '<div style="font-size:24px;color:' + INK + ';font-weight:500;">Campaña ' + campNom + '</div>' +
    '<div style="font-size:17px;color:' + MU + ';margin-top:8px;">' + (enCurso ? 'Resultado parcial al ' + dmy(D.corte) : 'Campaña cerrada — resultado final') + '</div>' +
    (USD ? '<div style="font-size:14px;color:' + GD + ';font-weight:600;margin-top:14px;letter-spacing:.3px;">Valores en dólares estadounidenses (U$S)</div>' : '') +
    '<div style="font-size:13px;color:' + MU + ';margin-top:' + (USD ? 34 : 46) + 'px;line-height:1.7;">Cría · Recría · Terminación a corral<br/>El Cencerro · El Misterio · El Clavo Chico</div></div>' +
    '<div style="position:absolute;left:540px;right:80px;bottom:34px;font-size:10.5px;color:' + MU + ';border-top:1px solid ' + GR + ';padding-top:10px;">' +
    'Período de la campaña: ' + dmy(camp.inicio) + ' al ' + dmy(camp.fin) + ' · ' + (enCurso ? 'Campaña en curso: cifras parciales a la fecha de corte' : 'Campaña cerrada: cifras finales') +
    '</div></section>' });

  // =================================================================== 2. MENSAJE AL DIRECTORIO
  (function () {
    var cr = act('cria'), rc = act('recria'), te = act('term');
    function cabStat(a, extra) {
      var d = num(a.efCab) - num(a.eiCab);
      var cc = extra || (num(a.eiCab) ? sgn(d, pctOf(d, a.eiCab)) : '');
      return ['Cabezas', fmt(a.eiCab) + ' → ' + fmt(a.efCab), cc];
    }
    function valStat(a) { var d = num(a.efVal) - num(a.eiVal); return ['Valor de la hacienda', bigS(d), num(a.eiVal) ? sgn(d, pctOf(d, a.eiVal)) : '']; }
    // v325b -- valor POR CABEZA (Crist: el valor total baja cuando la actividad entrega hacienda)
    function porCab(v, c) { return num(c) ? num(v) / num(c) : null; }
    function fCab(x) { return (USD ? 'U$S' + NB : '$') + fmt(x); }
    function valCabStat(a) {
      var i = porCab(a.eiVal, a.eiCab), f = porCab(a.efVal, a.efCab);
      if (!has(i) || !has(f)) return valStat(a);
      return ['Valor por cabeza', fCab(i) + ' → ' + fCab(f), i ? sgn(f - i, pctOf(f - i, i)) : ''];
    }
    function salioStat(partes) {
      var p = partes.filter(function (x) { return num(x[0]) > 0; });
      if (!p.length) return null;
      var tot = p.reduce(function (s, x) { return s + num(x[0]); }, 0);
      return ['Hacienda que salió', fmt(tot) + ' cab.', p.map(function (x) { return fmt(x[0]) + ' ' + x[1]; }).join(' · ')];
    }
    function utilStat(a) { return [num(a.util) < 0 ? 'Pérdida' : 'Utilidad', big(Math.abs(num(a.util))), utilPos ? pct(a.share) + ' del total' : '']; }
    function resultSentence(k) {
      var a = act(k);
      if (num(a.util) < 0) return ' Cierra con una pérdida de <b>' + big(-num(a.util)) + '</b>.';
      if (top[0] === k && utilPos) return ' Aporta el <b>' + pct(a.share) + ' de la utilidad</b> ' + (maxMargin[0] === k ? 'con el mayor margen de la empresa (' + pct(a.margenPct) + ').' : 'con un margen de ' + pct(a.margenPct) + '.');
      return '';
    }
    // Cría
    var crTxt = 'Es la base de todo el negocio: de cada entore salen los terneros que después recriamos y terminamos. Con <b>' + pct(R.prenezPct) + ' de preñez</b> y <b>' + pct(R.paricionPct) + ' de parición</b>, ' + (enCurso ? 'hoy tiene' : 'cerró con') + ' <b>' + fmt(R.alPie) + ' terneros al pie</b>.';
    crTxt += resultSentence('cria').replace(/^ Aporta/, ' Aporta');
    if (USD && num(cr.util) >= 0 && num(cr.margenPct) < 5) crTxt += ' Su margen en dólares es bajo (' + pct(cr.margenPct) + ') porque su existencia inicial se valoriza al dólar del inicio de campaña.';
    if (USD && num(cr.util) < 0) crTxt += ' En dólares el resultado se ve afectado porque su existencia inicial se valoriza al dólar del inicio de campaña.';
    // Recría
    var rcTxt = resultSentence('recria').trim();
    var prod = [];
    if (has(CA.recria && CA.recria.kg)) prod.push('produjo <b>' + fmt(CA.recria.kg) + ' kg</b>');
    if (num(cr.cesRecCab) > 0) prod.push('repuso <b>' + fmt(cr.cesRecCab) + ' vientres</b> a la Cría');
    if (num(te.cesRecCab) > 0) prod.push('abasteció a los corrales con <b>' + fmt(te.cesRecCab) + ' novillitos</b>');
    if (prod.length) {
      var ps = prod.length > 1 ? prod.slice(0, -1).join(', ') + ' y ' + prod[prod.length - 1] : prod[0];
      rcTxt += (rcTxt ? ' ' : '') + ps.charAt(0).toUpperCase() + ps.slice(1) + '.';
    }
    // Terminación
    var nov = H.novillos || {};
    var teTxt = '';
    if (num(nov.cab) > 0) {
      teTxt = 'Vendió <b>' + fmt(nov.cab) + ' novillos con un promedio de ' + fmt(nov.kgProm) + ' kg</b> en campo';
      teTxt += num(nov.kgProm) >= 550 ? ', por encima de los 550 kg: capturamos el valor completo del animal.' : '.';
    }
    var tk = CA.term || {};
    if (has(tk.kg)) teTxt += (teTxt ? ' ' : '') + 'Produjo <b>' + fmt(tk.kg) + ' kg</b>' + (has(tk.gdp) ? ' con una ganancia de ' + fmt(tk.gdp, 3) + ' kg por día.' : '.');
    teTxt += resultSentence('term');
    var entrego = [];
    if (num(cr.cesRecCab) > 0) entrego.push(fmt(cr.cesRecCab) + ' vientres');
    if (num(te.cesRecCab) > 0) entrego.push(fmt(te.cesRecCab) + ' novillitos');
    var rcCab = (num(rc.efCab) < num(rc.eiCab) && entrego.length) ? 'entregó ' + entrego.join(' y ') : null;
    var teCab = (num(te.efCab) < num(te.eiCab) && num(te.ventasCab) > 0) ? 'tras vender ' + fmt(te.ventasCab) : null;
    var salCr = salioStat([[cr.cesEnvCab, 'a Recría'], [cr.ventasCab, 'vendidas']]);
    var salRc = salioStat([[cr.cesRecCab, 'vientres a Cría'], [te.cesRecCab, 'novillitos a corral'], [num(rc.cesEnvCab) - num(cr.cesRecCab) - num(te.cesRecCab), 'cedidas'], [rc.ventasCab, 'vendidas']]);
    var salTe = salioStat([[te.ventasCab, 'novillos vendidos'], [te.cesEnvCab, 'cedidos']]);
    // si la actividad crece en cabezas (Cría) se muestra el valor TOTAL; si entrega hacienda y baja, el valor POR CABEZA
    var st3 = function (a, cabX, sal) { return [cabStat(a, cabX), (num(a.efCab) >= num(a.eiCab) ? valStat(a) : valCabStat(a))].concat(sal ? [sal] : []).concat([utilStat(a)]); };
    var cards = [
      ['Cría', '“Nuestra fábrica”', DG, crTxt, st3(cr, null, salCr)],
      ['Recría', top[0] === 'recria' && utilPos ? 'El motor del resultado' : 'Recría y reposición', OL, rcTxt, st3(rc, null, salRc)],
      ['Terminación', 'Valor agregado en el corral', TC, teTxt.trim(), st3(te, null, salTe)]
    ];
    var ac = cards.map(function (c) {
      var st = c[4].map(function (s) {
        return '<div style="display:flex;justify-content:space-between;align-items:baseline;padding:2px 0;border-top:1px solid ' + GR + ';font-size:11px;">' +
          '<span style="color:' + MU + ';">' + s[0] + '</span><span><b style="color:' + INK + ';">' + s[1] + '</b> <span style="color:' + MU + ';font-size:11px;">' + s[2] + '</span></span></div>';
      }).join('');
      return '<div style="background:#fff;border:1px solid ' + GR + ';border-top:3px solid ' + c[2] + ';border-radius:3px;padding:8px 16px 4px 16px;display:flex;flex-direction:column;min-height:0;overflow:hidden;">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;"><div class="lora" style="font-size:17px;color:' + DG + ';">' + c[0] + '</div>' +
        '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + c[2] + ';font-weight:700;">' + c[1] + '</div></div>' +
        '<div style="font-size:11.5px;line-height:1.38;margin:4px 0 4px 0;">' + c[3] + '</div><div style="margin-top:auto;">' + st + '</div></div>';
    }).join('');
    var cuando = enCurso ? 'Al ' + largo(D.corte) + ', con la campaña ' + campNom + ' todavía en curso,' : 'Al cierre de la campaña ' + campNom + ' (' + dmy(camp.fin) + '),';
    var p1;
    if (utilPos) {
      var calif = num(cons.margenPct) >= 15 ? 'Es un resultado destacado para' : 'Es un resultado positivo' + (USD ? ' en moneda dura' : '') + ', en';
      p1 = cuando + ' Agroganadera Los Médanos alcanza un <b style="color:' + DG + ';">margen bruto de ' + (USD ? big(utilT) : big(utilT).replace(NB + 'M', ' millones')) + ', el ' + pct(cons.margenPct) + ' de sus ingresos' + (USD ? ' medidos en dólares' : '') + '</b>. ' +
        calif + ' una actividad de ciclos largos y márgenes ajustados' + (cabDelta > 0 ? ', y se logra sin resignar crecimiento.' : '.');
    } else {
      p1 = cuando + ' Agroganadera Los Médanos registra un <b style="color:' + TC + ';">resultado negativo de ' + big(-utilT) + ' (' + pct(cons.margenPct) + ' de sus ingresos' + (USD ? ' en dólares' : '') + ')</b>.';
    }
    var vI = USD ? big(H.eiVal) : '$' + fmt(num(H.eiVal) / 1e6, 1), vF = USD ? big(H.efVal) : big(H.efVal).replace(NB + 'M', ' millones');
    var vDet = USD ? ' (' + bigS(valDelta) + ', ' + sgn(valDelta, pct(valPct)) + ')' : ' (' + sgn(valDelta, pct(valPct)) + ')';
    var p2 = (valDelta > 0 ? 'La empresa además <b style="color:' + DG + ';">se capitalizó</b>: la' : 'La') + ' hacienda pasó de ' + fmt(H.eiCab) + ' a <b style="color:' + DG + ';">' + fmt(H.efCab) + ' cabezas (' + sgn(cabDelta, pct(cabPct)) + ')</b> y su valor, de ' + vI + ' a <b style="color:' + DG + ';">' + vF + vDet + '</b>.' +
      (valDelta > 0 ? ' Buena parte de lo generado quedó en el rodeo, como mayor capacidad de producción para las próximas campañas.' : '');
    var p3 = 'Las tres actividades cumplieron su papel en el ciclo completo, de la cría al novillo terminado.';
    // v325b -- aclaración de calendario (Crist, 07/12/2026): mientras no se haga el destete, las existencias por actividad no son comparables
    var aclar = (enCurso && num(R.alPie) > 0) ? '<b style="color:' + DG + ';">Una aclaración para leer las existencias por actividad.</b> La campaña comienza después del destete: por eso la existencia inicial de Cría no incluía terneros, mientras que la final contiene los ' + fmt(R.alPie) + ' terneros nacidos en esta campaña, lo que explica su aumento. A la inversa, la existencia inicial de Recría incluía el destete de la campaña anterior y la final todavía no refleja el de esta campaña, que se recibirá' + (destY ? ' en ' + destY : ' con el destete') + '. Cuando se haga el destete, ambas actividades se emparejan.' : '';
    var desafio = (enCurso ? 'Para lo que resta de la campaña, el desafío es sostener estos índices' : 'Para la próxima campaña, el desafío es sostener estos índices') +
      (num(R.depred) > 0 ? ', reforzar el control de la depredación en la cría' : '') +
      (enCurso && destY ? ' y completar el destete ' + destY + ' con la misma eficiencia.' : ' y seguir mejorando la eficiencia del ciclo completo.');
    var body = '<div class="row" style="gap:36px;"><div class="col" style="width:470px;flex:none;">' +
      '<div style="font-size:' + (aclar ? '13.5px;line-height:1.5' : '14.5px;line-height:1.62') + ';color:' + INK + ';"><p style="margin-bottom:' + (aclar ? 8 : 12) + 'px;">' + p1 + '</p><p style="margin-bottom:' + (aclar ? 8 : 12) + 'px;">' + p2 + '</p><p>' + p3 + '</p></div>' +
      (aclar ? '<div style="font-size:12px;line-height:1.45;color:' + INK + ';margin-top:10px;padding:9px 12px;border:1px solid ' + GR + ';background:#fff;border-radius:3px;">' + aclar + '</div>' : '') +
      '<div class="callout" style="margin-top:auto;' + (aclar ? 'padding:9px 14px;font-size:12px;' : '') + '">' + desafio + '<div style="margin-top:' + (aclar ? 4 : 8) + 'px;font-weight:600;color:' + DG + ';">Gerencia · Agroganadera Los Médanos</div></div></div>' +
      '<div style="flex:1;display:grid;grid-template-rows:repeat(3,1fr);gap:10px;min-height:0;">' + ac + '</div></div>';
    var cabFr = cabDelta >= 0 ? pct(cabPct) + ' más de cabezas' : 'un rodeo ' + pct(-cabPct) + ' más chico';
    var title;
    if (utilPos) title = 'Una campaña rentable' + (USD ? ' en dólares' : '') + (valDelta > 0 || cabDelta > 0 ? ' que además capitalizó a la empresa' : '') + ': ' + pct(cons.margenPct) + ' de margen y ' + cabFr;
    else title = 'La campaña registra una pérdida de ' + big(-utilT) + (USD ? ' en dólares' : '') + ', con ' + cabFr;
    addPage('Mensaje al Directorio', title, body);
  })();

  // =================================================================== 3. RESUMEN EJECUTIVO
  (function () {
    var kpis = [
      [big(utilT), utilPos ? 'Utilidad total' : 'Resultado total', 'margen bruto consolidado, en ' + propNom, DG],
      [pct(cons.margenPct), 'Margen sobre ingresos', 'consolidado, sin transferencias internas', DG],
      [sgn(cabDelta, fmt(cabDelta)) + ' cab', cabDelta >= 0 ? 'Crecimiento de la existencia' : 'Variación de la existencia', fmt(H.eiCab) + ' → ' + fmt(H.efCab) + ' cabezas (' + sgn(cabDelta, pct(cabPct)) + ')', OL],
      [pct(R.prenezPct), 'Preñez', fmt(R.prenadas) + ' preñadas de ' + fmt(R.entoradas) + ' vientres', TC],
      [pct(R.paricionPct), 'Parición', fmt(R.paridas) + ' vacas paridas', TC],
      [fmt(H.ventasCab) + ' cab', 'Cabezas vendidas', fmt(H.ventasKg) + ' kg · ' + big(H.ventasVal), GD]
    ];
    var kp = kpis.map(function (k) {
      return '<div style="background:#fff;border:1px solid ' + GR + ';border-top:3px solid ' + k[3] + ';padding:16px 18px 14px 18px;border-radius:3px;">' +
        '<div class="big" style="font-size:' + (k[0].length > 12 ? 31 : 36) + 'px;line-height:1;white-space:nowrap;">' + k[0] + '</div>' +
        '<div style="font-size:13px;font-weight:600;margin-top:10px;color:' + INK + ';">' + k[1] + '</div>' +
        '<div style="font-size:11.5px;color:' + MU + ';margin-top:3px;">' + k[2] + '</div></div>';
    }).join('');
    var msgs = [];
    var ta = act(top[0]);
    if (utilPos) msgs.push([top[1] + ' es el motor del resultado:', 'aporta el ' + pct(ta.share) + ' de la utilidad, ' + (maxMargin[0] === top[0] ? 'con el mayor margen (' + pct(ta.margenPct) + ').' : 'con un margen de ' + pct(ta.margenPct) + '.')]);
    else msgs.push(['Resultado negativo:', 'la campaña pierde ' + big(-utilT) + '; ' + top[1] + ' es la actividad con mejor resultado (' + big(ta.util) + ').']);
    losers.forEach(function (l) { if (utilPos) msgs.push([l[1] + ' cierra con una pérdida', 'de ' + big(-num(act(l[0]).util)) + ' (margen ' + pct(act(l[0]).margenPct) + ').']); });
    if (valDelta >= 0) msgs.push(['La empresa se capitaliza:', 'la hacienda vale ' + big(valDelta) + ' más (' + sgn(valDelta, pct(valPct)) + ') y ' + (cabDelta >= 0 ? 'suma ' + fmt(cabDelta) + ' cabezas (' + sgn(cabDelta, pct(cabPct)) + ').' : 'tiene ' + fmt(-cabDelta) + ' cabezas menos (' + pct(cabPct) + ').')]);
    else msgs.push(['La hacienda pierde valor:', big(valDelta) + ' (' + pct(valPct) + ') con ' + fmt(H.efCab) + ' cabezas.']);
    if (USD) {
      var low = ACTS.filter(function (a) { return num(act(a[0]).util) >= 0 && num(act(a[0]).margenPct) < 5; })[0];
      if (low) msgs.push([low[1] + ' da ' + pct(act(low[0]).margenPct) + ' en dólares:', 'su existencia inicial se valoriza al dólar del inicio de campaña. En pesos el margen total es ' + pct(cons.margenPctOtra) + '.']);
      else msgs.push(['En pesos el margen es ' + pct(cons.margenPctOtra) + ':', 'la diferencia con dólares es el efecto de la devaluación sobre la hacienda.']);
    } else if (has(cons.margenPctOtra)) {
      msgs.push(['En dólares el margen es ' + pct(cons.margenPctOtra) + ':', num(cons.margenPctOtra) < num(cons.margenPct) ? 'la diferencia con pesos es devaluación sobre la hacienda.' : 'la diferencia con pesos refleja el tipo de cambio aplicado a la hacienda.']);
    }
    var buena = num(R.prenezPct) >= 90 ? 'Buena reproducción' : 'Reproducción';
    if (num(R.depred) > 0) {
      var pr = (D.perdidas || []).slice().sort(function (a, b) { return num(b.dep) - num(a.dep); })[0];
      msgs.push([buena + ' con una alerta:', fmt(R.alPie) + ' terneros al pie; la depredación mató ' + fmt(R.depred) + ' terneros' + (pr && num(pr.dep) > 0 ? ', ' + fmt(pr.dep) + ' en ' + esc(String(pr.rodeo).replace(/\s*\(.*?\)\s*/g, '')) : '') + '.']);
    } else msgs.push([buena + ':', pct(R.prenezPct) + ' de preñez, ' + pct(R.paricionPct) + ' de parición y ' + fmt(R.alPie) + ' terneros al pie.']);
    msgs = msgs.slice(0, 5);
    var ms = msgs.map(function (m, i) {
      return '<div style="display:flex;gap:14px;align-items:flex-start;padding:' + (msgs.length > 4 ? 9 : 12) + 'px 0;border-bottom:1px solid ' + GR + ';">' +
        '<div class="lora" style="font-size:20px;color:' + TC + ';width:20px;line-height:1.1;">' + (i + 1) + '</div>' +
        '<div style="font-size:' + (msgs.length > 4 ? 13.5 : 14) + 'px;line-height:1.45;"><b style="color:' + DG + ';">' + m[0] + '</b> ' + m[1] + '</div></div>';
    }).join('');
    var pie = enCurso ? 'Resultado parcial: la campaña cierra el ' + dmy(camp.fin) + '.' + (corte ? ' Falta ' + MESES[corte.m - 1] + ' de sueldos' : '') + (destY ? (corte ? ' y el' : ' El') + ' destete se hace en ' + destY + '.' : '.') : 'Campaña cerrada: resultado final.';
    pie += ' Hacienda valorizada a precios de mercado' + (corte ? ' de ' + MESES[corte.m - 1] + ' ' + corte.y : '') + '.' + (USD ? ' Cada importe en U$S al dólar de su fecha.' : '');
    if (D.ventasProv && num(D.ventasProv.n) > 0) pie += ' Incluye ' + tab(D.ventasProv.importe) + ' de ' + fmt(D.ventasProv.n) + ' venta' + (num(D.ventasProv.n) > 1 ? 's' : '') + ' sin liquidar todavía' + (num(D.ventasProv.frigo) > 0 ? ', estimada' + (num(D.ventasProv.n) > 1 ? 's' : '') + ' con el rinde del frigorífico' : '') + ' (provisorio).'; // v345
    var body = '<div class="row"><div style="width:640px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(3,1fr);gap:14px;">' + kp + '</div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Mensajes clave</div><div style="border-top:1.5px solid ' + DG + ';">' + ms + '</div>' +
      '<div class="note" style="margin-top:auto;">' + pie + '</div></div></div>';
    var title = (utilPos ? 'Utilidad ' + parcial + ' de ' + big(utilT) + ' (' + pct(cons.margenPct) + ' de margen)' : 'Pérdida ' + parcial + ' de ' + big(-utilT) + ' (' + pct(cons.margenPct) + ' de margen)') +
      (cabDelta >= 0 ? ' con un rodeo que crece ' + fmt(cabDelta) + ' cabezas' : ' con un rodeo que baja ' + fmt(-cabDelta) + ' cabezas');
    addPage('Resumen ejecutivo', title, body);
  })();

  // =================================================================== 4. RESULTADO POR ACTIVIDAD
  (function () {
    var tb = '<table class="t"><tr><th>Actividad</th><th>Ingresos</th><th>Egresos</th><th>Utilidad</th><th>Margen</th><th>% utilidad</th></tr>';
    ACTS.forEach(function (a) {
      var x = act(a[0]);
      tb += '<tr' + (a[0] === top[0] && utilPos ? ' class="hl"' : '') + '><td><b>' + a[1] + '</b></td><td>' + tab(x.ing) + '</td><td>' + tab(x.eg) + '</td><td><b' + (num(x.util) < 0 ? ' style="color:' + TC + ';"' : '') + '>' + tab(x.util) + '</b></td><td>' + pct(x.margenPct) + '</td><td>' + pct(x.share) + '</td></tr>';
    });
    tb += '<tr class="sub"><td>Suma de las actividades</td><td>' + tab(cons.sumaIng) + '</td><td>' + tab(cons.sumaEg) + '</td><td></td><td></td><td></td></tr>';
    tb += '<tr class="sub"><td>− Transferencias internas</td><td>' + tab(-num(cons.internas)) + '</td><td>' + tab(-num(cons.internas)) + '</td><td>—</td><td></td><td></td></tr>';
    tb += '<tr class="tot"><td>Total consolidado</td><td>' + tab(cons.ing) + '</td><td>' + tab(cons.eg) + '</td><td>' + tab(cons.util) + '</td><td>' + pct(cons.margenPct) + '</td><td>100%</td></tr></table>';
    var cols = { cria: DG2, recria: DG, term: OL };
    var steps = ACTS.map(function (a) {
      var v = num(act(a[0]).util);
      return { label: a[1], sub: has(act(a[0]).share) ? pct(act(a[0]).share) + ' del total' : '', v: v, kind: 'delta', color: v < 0 ? TC2 : cols[a[0]], txt: chartV(v) };
    });
    steps.push({ label: 'Total', sub: 'consolidado', v: utilT, kind: 'abs', color: utilT < 0 ? TC2 : TC, labelColor: TC, txt: chartV(utilT) });
    var wf = waterfall(steps, 440, 400, 40, 340, 74, 10);
    var body = '<div class="row"><div class="col" style="width:690px;"><div class="lbl">Resultado por actividad, en ' + (USD ? 'U$S' : 'pesos') + '</div>' + tb +
      '<div class="callout" style="margin-top:auto;"><b>Transferencias internas (' + big(cons.internas) + '):</b> cesiones Cría→Recría y Recría→Terminación y reposición de vientres Recría→Cría. Son ingreso de una actividad y egreso de otra, por lo que se cancelan en el consolidado y no cambian la utilidad total.</div></div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Cómo se forma la utilidad · ' + chartUnit + '</div>' + wf + '</div></div>';
    var ta = act(top[0]), title;
    if (!utilPos) title = 'La campaña cierra con una pérdida de ' + big(-utilT) + (USD ? ' en dólares' : '') + '; ' + top[1] + ' es la actividad con mejor resultado (' + big(ta.util) + ')';
    else if (losers.length) title = top[1] + ' aporta el ' + pct(ta.share) + ' de la utilidad; ' + losers.map(function (l) { return l[1] + ' cierra con una pérdida de ' + big(-num(act(l[0]).util)); }).join(' y ');
    else title = top[1] + ' aporta el ' + pct(ta.share) + ' de la utilidad' + (USD ? ' en dólares' : '') + ', ' + (maxMargin[0] === top[0] ? 'con el mayor margen de la empresa (' + pct(ta.margenPct) + ')' : 'con un margen de ' + pct(ta.margenPct));
    if (D.ventasProv && num(D.ventasProv.n) > 0) body = body.replace('<div class="callout" style="margin-top:auto;">', '<div class="note" style="margin-top:10px;">⏳ Los ingresos incluyen ' + tab(D.ventasProv.importe) + ' de venta' + (num(D.ventasProv.n) > 1 ? 's' : '') + ' sin liquidar todavía' + (num(D.ventasProv.frigo) > 0 ? ' (kg vivos × rinde estimado × precio por kg de carne)' : '') + ': es un valor provisorio hasta la liquidación.</div><div class="callout" style="margin-top:auto;">'); // v345
    addPage('Resultado económico', title, body);
  })();

  // =================================================================== 4b. PRODUCTIVO Y TENENCIA (v328)
  (function () {
    var TN = D.tenencia;
    if (!TN) return;
    var ten = num(TN.ten), prod = num(TN.prod);
    var tb = '<table class="t"><tr><th>Actividad</th><th>Resultado productivo</th><th>Resultado por tenencia</th><th>Utilidad</th></tr>';
    ACTS.forEach(function (a) {
      var x = act(a[0]), pr = num(x.util) - num(x.ten);
      tb += '<tr><td><b>' + a[1] + '</b></td><td' + (pr < 0 ? ' style="color:' + TC + ';"' : '') + '>' + tab(pr) + '</td><td' + (num(x.ten) < 0 ? ' style="color:' + TC + ';"' : '') + '>' + tab(x.ten) + '</td><td><b>' + tab(x.util) + '</b></td></tr>';
    });
    tb += '<tr class="tot"><td>Total consolidado</td><td>' + tab(prod) + '</td><td>' + tab(ten) + '</td><td>' + tab(cons.util) + '</td></tr></table>';
    var cols = { cria: DG2, recria: DG, term: OL };
    var steps = ACTS.map(function (a) {
      var x = act(a[0]), v = num(x.util) - num(x.ten);
      return { label: a[1], sub: 'productivo', v: v, kind: 'delta', color: v < 0 ? TC2 : cols[a[0]], txt: chartV(v) };
    });
    steps.push({ label: 'Resultado\nproductivo', v: prod, kind: 'abs', color: prod < 0 ? TC2 : DG, txt: chartV(prod) });
    steps.push({ label: 'Tenencia', sub: ten >= 0 ? 'suba de precio' : 'baja vs. dólar', v: ten, kind: 'delta', color: ten < 0 ? TC2 : GD, txt: chartV(ten) });
    steps.push({ label: 'Utilidad', sub: 'consolidada', v: num(cons.util), kind: 'abs', color: num(cons.util) < 0 ? TC2 : TC, labelColor: TC, txt: chartV(cons.util) });
    var wf = waterfall(steps, 470, 380, 40, 315, 52, 6);
    var share = num(cons.util) ? prod / Math.abs(num(cons.util)) * 100 : null;
    var expl = '<div class="callout" style="margin-top:14px;"><b>Cómo se lee.</b> El <b>resultado por tenencia</b> es lo que se ganó o perdió solo por tener la hacienda mientras cambiaba su precio: la existencia inicial (las mismas cabezas y kilos) valorizada al precio del corte' + (TN.fechaCorte ? ' (' + dmy(TN.fechaCorte) + ')' : '') + ' menos su valor al precio de inicio' + (TN.fechaEI ? ' (' + dmy(TN.fechaEI) + ')' : '') + '. El <b>resultado productivo</b> es la utilidad menos la tenencia: lo que generó el trabajo en kilos, terneros y cabezas. Es lo mismo que valorizar la existencia inicial y la final al mismo precio, el del corte.' +
      '</div>';
    var ej = '<div class="note" style="margin-top:10px;">Ejemplo: 100 vacas a $1.000.000 al inicio; al corte hay 110 y valen $1.300.000. Utilidad $43 M = tenencia $30 M (las 100 vacas que ya estaban valen más) + productivo $13 M (las 10 vacas nuevas al precio del corte).</div>';
    if (USD && has(TN.eiARS) && num(TN.eiARS) > 0 && has(TN.dolarEI) && has(TN.dolarCorte)) {
      // En dólares: la tenencia compara la suba del precio de la hacienda (en pesos) con la suba del dólar
      var pH = (num(TN.corARS) / num(TN.eiARS) - 1) * 100, pDol = (num(TN.dolarCorte) / num(TN.dolarEI) - 1) * 100;
      var arsM = function (x) { return '$' + fmt(num(x) / 1e6, 1) + NB + 'M'; };
      var pq = ten < 0 ? '<b>Por qué la tenencia da negativa en dólares.</b> La hacienda que teníamos al inicio subió <b>' + pct(pH) + '</b> en pesos (de ' + arsM(TN.eiARS) + ' a ' + arsM(TN.corARS) + '), pero el dólar subió <b>' + pct(pDol) + '</b> (de $' + fmt(TN.dolarEI) + ' a $' + fmt(TN.dolarCorte) + '). Como el precio subió menos que el dólar, medida en dólares la misma hacienda vale menos. No perdimos cabezas ni kilos: es una pérdida de valor en dólares, no de producción.'
        : '<b>La tenencia da positiva en dólares</b> porque la hacienda que teníamos al inicio subió <b>' + pct(pH) + '</b> en pesos, más que el dólar (<b>' + pct(pDol) + '</b>, de $' + fmt(TN.dolarEI) + ' a $' + fmt(TN.dolarCorte) + ').';
      expl = '<div class="callout" style="margin-top:14px;">' + pq + '</div>';
      var V = TN.vaca;
      if (V && num(V.ini) > 0) {
        var uI = num(V.ini) / num(TN.dolarEI), uC = num(V.cor) / num(TN.dolarCorte);
        ej = '<div class="note" style="margin-top:10px;line-height:1.5;"><b>Ejemplo con nuestras vacas:</b> el ' + dmy(TN.fechaEI) + ' una vaca valía $' + fmt(V.ini) + ' con el dólar a $' + fmt(TN.dolarEI) + ': U$S' + NB + fmt(uI) + '. El ' + dmy(TN.fechaCorte) + ' vale $' + fmt(V.cor) + ' (' + sgn(num(V.cor) - num(V.ini), pct((num(V.cor) / num(V.ini) - 1) * 100)) + ' en pesos), pero con el dólar a $' + fmt(TN.dolarCorte) + ' son U$S' + NB + fmt(uC) + ': U$S' + NB + fmt(Math.abs(uC - uI)) + (uC < uI ? ' menos' : ' más') + ' por vaca. Por las ' + fmt(V.cab) + ' vacas que ya teníamos, ' + tab(num(V.cab) * (uC - uI)) + ' de tenencia. <b>Tenencia</b> = lo que se ganó o perdió por la variación del precio de la hacienda que ya estaba; <b>resultado productivo</b> = utilidad − tenencia.</div>';
      }
    }
    var body = '<div class="row"><div class="col" style="width:640px;"><div class="lbl">Utilidad por actividad, separada en productivo y tenencia · ' + (USD ? 'U$S' : 'pesos') + '</div>' + tb + expl + ej + '</div>' +
      '<div class="col" style="flex:1;"><div class="lbl">De la producción a la utilidad · ' + chartUnit + '</div>' + wf + '</div></div>';
    var title;
    if (prod >= 0 && ten >= 0) title = big(prod) + ' de la utilidad' + (has(share) ? ' (' + pct(share, 0) + ')' : '') + ' es resultado productivo; la suba de precio de la hacienda que ya teníamos suma ' + big(ten);
    else if (prod >= 0) title = 'El resultado productivo es ' + big(prod) + (USD ? ' en dólares' : '') + '; la tenencia resta ' + big(-ten) + (USD ? ' porque la hacienda subió menos que el dólar' : ' por la baja de precio de la hacienda');
    else title = 'El resultado productivo es negativo (' + big(prod) + '); la tenencia ' + (ten >= 0 ? 'suma ' + big(ten) : 'resta ' + big(-ten));
    addPage('Resultado económico', title, body);
  })();

  // =================================================================== 4c. RESULTADOS POR HECTÁREA (v333)
  (function () {
    var PH = D.porHa;
    if (!PH || !PH.tot || !(num(PH.tot.ha) > 0)) return;
    var rows = PH.lst.concat([PH.tot]);
    var q = function (v, ha) { return num(ha) > 0 && has(v) ? num(v) / num(ha) : null; };
    var cell = function (v, kind) { if (v === null) return '<td style="color:' + MU + ';">—</td>'; var neg = v < 0 ? ' style="color:' + TC + ';"' : ''; return '<td' + neg + '>' + (kind === 'kg' ? fmt(v) + NB + 'kg' : kind === 'ev' ? fmt(v, 2) : tab(v)) + '</td>'; };
    var tb = '<table class="t"><tr><th>Actividad</th><th>Hectáreas</th><th>Utilidad / ha</th><th>Productivo / ha</th><th>Tenencia / ha</th><th>Costo directo / ha</th><th>Kg / ha</th><th>Cab / ha</th><th>EV / ha</th></tr>';
    rows.forEach(function (x) {
      var tot = x.k === 'total';
      tb += '<tr' + (tot ? ' class="tot"' : '') + '><td>' + (tot ? 'Total' : '<b>' + esc(x.nom) + '</b>') + '</td><td>' + (num(x.ha) > 0 ? fmt(x.ha) : '—') + '</td>' +
        cell(q(x.mg, x.ha)).replace('<td', '<td style="font-weight:700;"').replace('style="font-weight:700;" style=', 'style=') + cell(q(num(x.mg) - num(x.tn), x.ha)) + cell(q(x.tn, x.ha)) + cell(q(x.costo, x.ha)) + cell(q(x.kg, x.ha), 'kg') + cell(q(x.cab, x.ha), 'ev') + cell(q(x.ev, x.ha), 'ev') + '</tr>';
    });
    tb += '</table>';
    // barras: utilidad por ha
    var cols = { cria: DG2, recria: DG, terminacion: OL, total: TC };
    var list = rows.filter(function (x) { return num(x.ha) > 0; }).map(function (x) { return [x.k === 'total' ? 'Total' : x.nom, num(x.mg) / num(x.ha), cols[x.k] || DG]; });
    var mx = Math.max.apply(null, list.map(function (z) { return Math.abs(z[1]); }).concat([1]));
    var W = 400, rowh = 62, x0 = 110, b = '';
    list.forEach(function (z, k) {
      var y = k * rowh + 8, w = Math.max(Math.abs(z[1]) / mx * (W - x0 - 110), 2);
      b += t(0, y + 30, esc(z[0]), 14, INK, 'start', z[0] === 'Total' ? 700 : 400);
      b += r(x0, y + 10, w, 34, z[1] < 0 ? TC2 : z[2]);
      b += t(x0 + w + 8, y + 33, (z[1] < 0 ? '−' : '') + chartV(Math.abs(z[1])), 14, z[0] === 'Total' ? TC : INK, 'start', 700);
    });
    var ch = svg(W, list.length * rowh + 16, b);
    var T = PH.tot, uHa = num(T.mg) / num(T.ha);
    var byk = {}; PH.lst.forEach(function (x) { byk[x.k] = x; });
    var hT = function (v) { return USD ? 'U$S' + NB + fmt(v) : '$' + fmt(v / 1e6, 2) + NB + 'M'; };
    var parts = PH.lst.filter(function (x) { return num(x.ha) > 0; }).sort(function (a, b) { return num(b.mg) / num(b.ha) - num(a.mg) / num(a.ha); }).map(function (x) { return x.nom + ' ' + hT(num(x.mg) / num(x.ha)); });
    var title = 'Cada hectárea dejó ' + hT(uHa) + ' de utilidad: ' + parts.join(', ');
    var nota = '<div class="note" style="margin-top:10px;line-height:1.5;">Hectáreas de cada actividad en cada campo para esta campaña: ' + fmt(T.ha) + ' ha en total. La carga animal (cabezas y EV por ha) usa la existencia media de la campaña; en Cría no se cuentan los terneros al pie, que van incluidos en la vaca. En Terminación los kg/ha y la utilidad por hectárea son altos porque los corrales comen alimento que viene de afuera.' + (PH.faltan && PH.faltan.length ? ' Sin hectáreas cargadas: ' + esc(PH.faltan.join(', ')) + '.' : '') + '</div>';
    var body = '<div class="row"><div class="col" style="width:740px;"><div class="lbl">Resultados por hectárea · ' + (USD ? 'U$S' : 'pesos') + '</div>' + tb + nota + '</div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Utilidad por hectárea · ' + chartUnit + '</div>' + ch + '</div></div>';
    addPage('Resultado económico', title, body);
  })();

  // =================================================================== 5. DETALLE INGRESOS Y EGRESOS
  (function () {
    var C_EXF = DG, C_VTA = TC, C_TR = GD2, C_EXI = DG, C_ALI = OL, C_VET = TC2, C_SUE = GD, C_HON = GY, C_COM = BL;
    var cr = act('cria').det || {}, rc = act('recria').det || {}, te = act('term').det || {};
    function clean(list) { return list.filter(function (x) { return x[0] !== 'Compras de hacienda' || num(x[1]) > 0; }); }
    var defs = [
      ['Cría', 'El Cencerro · El Misterio · El Clavo Chico', 'cria',
        [['Existencia final valorizada', cr.ef, C_EXF], ['Ventas', cr.ingVentas, C_VTA], ['Cesiones a Recría', cr.ingCes, C_TR]],
        clean([['Existencia inicial', cr.ei, C_EXI], ['Compras de hacienda', cr.compras, C_COM], ['Reposición de vientres recibida', cr.repos, C_TR], ['Alimentación', cr.alim, C_ALI], ['Sueldos', cr.sueldos, C_SUE], ['Veterinaria', cr.vet, C_VET], ['Honorarios veterinarios', cr.hon, C_HON]])],
      ['Recría', 'El Misterio', 'recria',
        [['Existencia final valorizada', rc.ef, C_EXF], ['Reposición de vientres a Cría', rc.ingRepos, C_TR], ['Cesiones a Terminación', rc.ingCesEng, C_TR], ['Ventas', rc.ingVentas, C_VTA]],
        clean([['Existencia inicial', rc.ei, C_EXI], ['Compras de hacienda', rc.compras, C_COM], ['Alimentación', rc.alim, C_ALI], ['Sueldos', rc.sueldos, C_SUE], ['Cesión recibida de Cría', rc.cesCria, C_TR], ['Veterinaria', rc.vet, C_VET], ['Honorarios veterinarios', rc.hon, C_HON]])],
      ['Terminación', 'Corral 1 El Cencerro · Corral 2 El Misterio', 'term',
        [['Existencia final valorizada', te.ef, C_EXF], ['Ventas', te.ingVentas, C_VTA]],
        clean([['Existencia inicial', te.ei, C_EXI], ['Compras de hacienda', te.compras, C_COM], ['Cesión recibida de Recría', te.cesRec, C_TR], ['Alimentación', te.alim, C_ALI], ['Sueldos', te.sueldos, C_SUE], ['Veterinaria', te.vet, C_VET], ['Honorarios veterinarios', te.hon, C_HON]])]
    ];
    var anyCompras = [cr.compras, rc.compras, te.compras].some(function (v) { return num(v) > 0; });
    function stackbar(items) {
      var tot = items.reduce(function (s, i) { return s + Math.max(num(i[1]), 0); }, 0) || 1, x = 0, s = '';
      items.forEach(function (i) { var w = Math.max(num(i[1]), 0) / tot * 330; s += r(x, 0, w, 12, i[2]); x += w; });
      return svg(330, 12, s);
    }
    function lst(items) {
      return items.map(function (i) {
        return '<div style="display:flex;align-items:center;font-size:11.5px;padding:2.5px 0;"><span style="width:8px;height:8px;background:' + i[2] + ';display:inline-block;margin-right:7px;flex:none;"></span>' +
          '<span style="flex:1;color:' + INK + ';">' + i[0] + '</span><span>' + tab(i[1]) + '</span></div>';
      }).join('');
    }
    var cards = defs.map(function (d) {
      var x = act(d[2]);
      return '<div class="card" style="flex:1;padding:16px 18px;display:flex;flex-direction:column;min-width:0;">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;"><div class="lora" style="font-size:20px;color:' + DG + ';">' + d[0] + '</div><div style="font-size:10px;color:' + MU + ';">' + d[1] + '</div></div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:11px;font-weight:700;color:' + DG + ';letter-spacing:1px;text-transform:uppercase;"><span>Ingresos</span><span>' + tab(x.ing) + '</span></div>' +
        '<div style="margin:6px 0;">' + stackbar(d[3]) + '</div>' + lst(d[3]) +
        '<div style="display:flex;justify-content:space-between;margin-top:14px;font-size:11px;font-weight:700;color:' + DG + ';letter-spacing:1px;text-transform:uppercase;"><span>Egresos</span><span>' + tab(x.eg) + '</span></div>' +
        '<div style="margin:6px 0;">' + stackbar(d[4]) + '</div>' + lst(d[4]) +
        '<div style="margin-top:auto;border-top:1.5px solid ' + DG + ';padding-top:8px;display:flex;justify-content:space-between;font-weight:700;color:' + TC + ';font-size:13.5px;"><span>' + (num(x.util) < 0 ? 'Pérdida' : 'Utilidad') + '</span><span>' + tab(x.util) + '</span></div></div>';
    }).join('');
    var legItems = [['Hacienda (existencias)', DG], ['Ventas', TC], ['Transferencias internas', GD2]].concat(anyCompras ? [['Compras', BL]] : []).concat([['Alimentación', OL], ['Sueldos', GD], ['Veterinaria', TC2], ['Honorarios', GY]]);
    var leg = legItems.map(function (l) { return '<span style="display:inline-flex;align-items:center;margin-right:18px;"><span style="width:9px;height:9px;background:' + l[1] + ';margin-right:6px;"></span>' + l[0] + '</span>'; }).join('');
    var body = '<div class="col" style="height:100%;"><div style="display:flex;gap:18px;flex:1;min-height:0;">' + cards + '</div>' +
      '<div style="display:flex;justify-content:space-between;margin-top:10px;font-size:10.5px;color:' + MU + ';"><div>' + leg + '</div><div>En ' + (USD ? 'U$S' : 'pesos') + '</div></div></div>';
    var domina = defs.every(function (d) { var x = act(d[2]), det = x.det || {}; return num(x.ing) > 0 && num(det.ef) / num(x.ing) > 0.5 && num(x.eg) > 0 && num(det.ei) / num(x.eg) > 0.5; });
    var title = domina ? 'La valorización de la hacienda domina ingresos y egresos en las tres actividades' : 'Ingresos y egresos por actividad: hacienda, ventas, transferencias y costos';
    addPage('Detalle por actividad', title, body);
  })();

  // =================================================================== 6. LECTURA EN LA OTRA MONEDA
  (function () {
    var rows = ACTS.map(function (a) { return [a[1], act(a[0]).margenPct, act(a[0]).margenPctOtra]; });
    rows.push(['Consolidado', cons.margenPct, cons.margenPctOtra]);
    var vals = []; rows.forEach(function (x) { vals.push(num(x[1]), num(x[2])); });
    var mx = Math.max.apply(null, vals.map(Math.abs).concat([1])) * 1.06;
    var mn = Math.min.apply(null, vals.concat([0]));
    var W = 520, lx = 110, maxw = W - lx - 60, rowh = 76, b = '';
    var negw = mn < 0 ? Math.abs(mn) / (mx + Math.abs(mn)) * maxw : 0;
    var scale = (maxw - negw) / mx, x0 = lx + negw;
    var cOwn = DG, cOtra = USD ? GD : TC;
    rows.forEach(function (rw, k) {
      var y = 20 + k * rowh;
      if (rw[0] === 'Consolidado') b += ln(0, y - 10, W, y - 10, GR, 1);
      b += t(0, y + 22, rw[0], 13, INK, 'start', rw[0] === 'Consolidado' ? 700 : 500);
      [[rw[1], cOwn, 4], [rw[2], cOtra, 26]].forEach(function (p) {
        if (!has(p[0])) { b += t(x0 + 6, y + p[2] + 14, 's/d', 12, MU); return; }
        var v = num(p[0]), w = Math.abs(v) * scale;
        if (v >= 0) { b += r(x0, y + p[2], w, 18, p[1]); b += t(x0 + w + 6, y + p[2] + 14, pct(v), 12, p[1], 'start', 700); }
        else { b += r(x0 - w, y + p[2], w, 18, p[1]); b += t(x0 + 6, y + p[2] + 14, pct(v), 12, p[1], 'start', 700); }
      });
    });
    b += ln(x0, 10, x0, 20 + 4 * rowh - 20, INK, 1);
    var ch = svg(W, 330, b);
    // v325 -- utilidad en la otra moneda (si viene en D: acts.*.utilOtra / cons.utilOtra)
    var utilOtraDe = ACTS.map(function (a) { return act(a[0]).utilOtra; }).concat([cons.utilOtra]);
    var conUtil = utilOtraDe.some(function (v) { return has(v); });
    var fOtra = function (v) { if (!has(v)) return '—'; var n = num(v); return (n < 0 ? '−' : '') + (USD ? '$ ' : 'U$S ') + fmt(Math.abs(n)); };
    var tbl = '<table class="t"><tr><th>Actividad</th>' + (conUtil ? '<th>Utilidad en ' + otraNom + '</th>' : '') + '<th>Margen en ' + propNom + '</th><th>Margen en ' + otraNom + '</th><th>Diferencia</th></tr>';
    rows.forEach(function (rw, k) {
      var isT = rw[0] === 'Consolidado';
      var dif = has(rw[1]) && has(rw[2]) ? fmt(num(rw[2]) - num(rw[1]), 1) + ' pp' : '—';
      if (has(rw[1]) && has(rw[2]) && num(rw[2]) - num(rw[1]) > 0) dif = '+' + dif;
      tbl += '<tr' + (isT ? ' class="tot"' : '') + '><td>' + (isT ? rw[0] : '<b>' + rw[0] + '</b>') + '</td>' + (conUtil ? '<td>' + fOtra(utilOtraDe[k]) + '</td>' : '') + '<td>' + pct(rw[1]) + '</td><td>' + pct(rw[2]) + '</td><td>' + dif + '</td></tr>';
    });
    tbl += '</table>';
    var dI = has(D.dolarIni) ? ' (' + dmy(camp.inicio) + ': $' + fmt(D.dolarIni) + ')' : '';
    var dC = has(D.dolarCorte) ? ' (' + dmy(D.corte) + ': $' + fmt(D.dolarCorte) + ')' : '';
    var usdMenor = num(USD ? cons.margenPct : cons.margenPctOtra) < num(USD ? cons.margenPctOtra : cons.margenPct);
    var efecto = usdMenor ? 'Por eso el margen en dólares es menor que en pesos: parte de la ganancia en pesos es efecto de la devaluación sobre el valor de la hacienda.' : 'La diferencia entre ambos márgenes refleja la evolución del tipo de cambio aplicada sobre el valor de la hacienda.';
    var crit = '<b>Criterio.</b> ' + (USD ? 'En este informe cada' : 'Cada') + ' importe se convierte al dólar de su fecha: la existencia inicial al dólar del inicio de campaña' + dI + ' y la final al del corte' + dC + '; ventas, compras, consumos y sueldos al dólar de su día. ' + efecto;
    var body = '<div class="row"><div class="col" style="width:540px;"><div class="lbl">Margen sobre ingresos: <span style="color:' + cOwn + ';">■ en ' + propNom + '</span> &nbsp; <span style="color:' + cOtra + ';">■ en ' + otraNom + '</span></div>' + ch + '</div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Margen en ' + otraNom + ' (referencia)</div>' + tbl +
      '<div class="note" style="margin-top:8px;">Márgenes sobre ingresos sin transferencias internas. Diferencia en puntos porcentuales (pp).</div>' +
      '<div class="callout" style="margin-top:auto;">' + crit + '</div></div></div>';
    var title, mUsd = USD ? cons.margenPct : cons.margenPctOtra, mArs = USD ? cons.margenPctOtra : cons.margenPct;
    var causa = usdMenor ? 'la diferencia es la devaluación sobre la hacienda' : 'la diferencia es el tipo de cambio aplicado a la hacienda';
    if (USD) title = 'En pesos el margen es ' + pct(mArs) + ' frente a ' + pct(mUsd) + ' en dólares: ' + causa;
    else title = 'En dólares el margen es ' + pct(mUsd) + ' frente a ' + pct(mArs) + ' en pesos: ' + causa;
    addPage(USD ? 'Lectura en pesos (referencia)' : 'Lectura en dólares', title, body);
  })();

  // =================================================================== 7. COSTOS
  (function () {
    var rub = [['Alimentación', 'alim', OL], ['Sueldos', 'sueldos', GD], ['Veterinaria', 'vet', TC2], ['Honorarios', 'hon', GY]];
    var tot = {}, totAll = 0, actTot = {};
    rub.forEach(function (rb) { tot[rb[1]] = 0; });
    ACTS.forEach(function (a) {
      var d = act(a[0]).det || {}; actTot[a[0]] = 0;
      rub.forEach(function (rb) { tot[rb[1]] += num(d[rb[1]]); actTot[a[0]] += num(d[rb[1]]); });
    });
    rub.forEach(function (rb) { totAll += tot[rb[1]]; });
    var W = 640, b = '', cw = W - 10, x = 0;
    b += t(0, 12, 'Composición del total · ' + big(totAll), 11, MU, 'start', 600, 'letter-spacing="1"');
    var small = [];
    rub.forEach(function (rb) {
      var v = tot[rb[1]], w = totAll ? v / totAll * cw : 0;
      b += r(x, 22, w, 30, rb[2]);
      var lab = rb[0] + ' ' + pctOf(v, totAll);
      if (w > 9 * lab.length) b += t(x + 8, 42, lab, 12, rb[2] === TC2 ? INK : '#fff', 'start', 600);
      else if (v > 0) small.push({ lab: lab, x: x + w / 2 });
      x += w;
    });
    if (small.length) {
      b += t(cw, 70, small.map(function (s) { return s.lab; }).join(' · '), 11, MU, 'end', 500);
      b += ln(small[0].x, 54, small[0].x, 60, MU, 1);
    }
    b += t(0, 112, 'Costo por actividad · ' + (USD ? 'U$S miles' : '$ millones'), 11, MU, 'start', 600, 'letter-spacing="1"');
    var lx = 100, mxA = Math.max.apply(null, ACTS.map(function (a) { return actTot[a[0]]; }).concat([1]));
    var sc = (W - lx - 150) / mxA;
    ACTS.forEach(function (a, k) {
      var y = 132 + k * 92, xx = lx, d = act(a[0]).det || {};
      b += t(0, y + 24, a[1], 13.5, INK, 'start', 600);
      rub.forEach(function (rb) {
        var v = num(d[rb[1]]), w = v * sc; if (w <= 0) return;
        b += r(xx, y + 2, w, 40, rb[2]);
        var lab = USD ? fmt(v / 1000, 1) : fmt(v / 1e6, 1);
        if (w > 46) b += t(xx + w / 2, y + 26, lab, 11.5, rb[2] === TC2 ? INK : '#fff', 'middle', 600);
        xx += w;
      });
      b += t(xx + 10, y + 21, big(actTot[a[0]]), 13.5, DG, 'start', 700);
      b += t(xx + 10, y + 37, pctOf(actTot[a[0]], totAll) + ' del total', 11, MU, 'start');
    });
    var ch = svg(W, 420, b);
    // bloque derecho: alimentación por tipo (si hay) o tabla por rubro
    var right = '';
    var at = (D.costos && D.costos.alimTipo) || [];
    if (at.length) {
      var mxT = Math.max.apply(null, at.map(function (z) { return num(z.total); }).concat([1]));
      var totAl = at.reduce(function (s, z) { return s + num(z.total); }, 0);
      var rows = at.slice(0, 6).map(function (z) {
        var parts = ACTS.filter(function (a) { return num(z[a[0]]) > 0; }).map(function (a) { return a[1] + ' ' + (USD ? fmt(z[a[0]]) : fmt(num(z[a[0]]) / 1e6, 1) + ' M'); });
        return '<div style="padding:6px 0;border-bottom:1px solid ' + GR + ';"><div style="display:flex;justify-content:space-between;font-size:12.5px;"><span style="font-weight:600;">' + esc(z.tipo) + '</span><span style="font-weight:700;color:' + DG + ';">' + big(z.total) + '</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;margin-top:4px;"><div style="width:' + Math.round(num(z.total) / mxT * 150) + 'px;height:6px;background:' + OL + ';flex:none;"></div><span style="font-size:10.5px;color:' + MU + ';">' + (parts.length > 1 ? parts.join(' · ') : '') + '</span></div></div>';
      }).join('');
      right = '<div class="lbl">Alimentación por tipo · ' + big(totAl) + '</div><div style="border-top:1.5px solid ' + DG + ';">' + rows + '</div>';
    } else {
      var cv = function (v) { return USD ? fmt(v) : fmt(num(v) / 1e6, 1); };
      var tc = '<table class="t" style="font-size:12px;"><tr><th>Rubro</th><th>Cría</th><th>Recría</th><th>Termin.</th><th>Total</th><th>%</th></tr>';
      rub.forEach(function (rb) {
        tc += '<tr><td>' + rb[0] + '</td>' + ACTS.map(function (a) { return '<td>' + cv((act(a[0]).det || {})[rb[1]]) + '</td>'; }).join('') + '<td><b>' + cv(tot[rb[1]]) + '</b></td><td>' + pctOf(tot[rb[1]], totAll) + '</td></tr>';
      });
      tc += '<tr class="tot"><td>Total</td>' + ACTS.map(function (a) { return '<td>' + cv(actTot[a[0]]) + '</td>'; }).join('') + '<td>' + cv(totAll) + '</td><td>100%</td></tr></table>';
      right = '<div class="lbl">Costos por rubro y actividad · ' + (USD ? 'U$S' : '$ millones') + '</div>' + tc;
    }
    var cc = ACTS.map(function (a) {
      var x = act(a[0]), v = num(x.cabManejadas) ? num(x.costo) / num(x.cabManejadas) : null;
      return '<div style="flex:1;"><div style="font-size:11px;color:' + MU + ';">' + a[1] + '</div><div class="big" style="font-size:21px;white-space:nowrap;">' + (v === null ? '—' : unit(v)) + '</div><div style="font-size:10.5px;color:' + MU + ';">' + fmt(x.cabManejadas) + ' cab</div></div>';
    }).join('');
    var cnt = ACTS.map(function (a) {
      var x = act(a[0]);
      var parts = [x.efCab, x.ventasCab, x.cesEnvCab, x.mortCab].filter(function (v) { return num(v) > 0; }).map(function (v) { return fmt(v); });
      return a[1] + ' ' + (parts.join(' + ') || '0');
    }).join(' · ');
    var body = '<div class="row"><div class="col" style="width:650px;">' + ch +
      '<div class="note" style="margin-top:auto;">Costos de producción sin la hacienda (existencias y transferencias). Veterinaria incluye remedios, pajuelas y gastos.</div></div>' +
      '<div class="col" style="flex:1;">' + right +
      '<div class="lbl" style="margin-top:22px;">Costo por cabeza (cabezas que pasaron por la actividad)</div>' +
      '<div style="display:flex;gap:12px;border-top:1.5px solid ' + DG + ';padding-top:10px;">' + cc + '</div>' +
      '<div class="note" style="margin-top:8px;">Cabezas = existencia final + vendidas + cedidas + muertas. ' + cnt + '.</div></div></div>';
    var mxR = rub.slice().sort(function (a, c) { return tot[c[1]] - tot[a[1]]; })[0];
    var title = 'La ' + mxR[0].toLowerCase() + ' explica el ' + pctOf(tot[mxR[1]], totAll) + ' de los ' + big(totAll) + ' de costo de producción';
    if (mxR[1] === 'sueldos' || mxR[1] === 'hon') title = 'Los ' + mxR[0].toLowerCase() + ' explican el ' + pctOf(tot[mxR[1]], totAll) + ' de los ' + big(totAll) + ' de costo de producción';
    addPage('Costos de producción', title, body);
  })();

  // =================================================================== 8. PRODUCCIÓN DE CARNE
  (function () {
    var res = (USD ? 'utilidad' : 'margen');
    var Res = (USD ? 'Utilidad' : 'Margen');
    var info = [['cria', 'Cría', DG2], ['recria', 'Recría', DG], ['term', 'Terminación', OL]].map(function (a) {
      var c = CA[a[0]] || {}, x = act(a[0]);
      var ok = has(c.kg) && num(c.kg) > 0;
      return { k: a[0], nom: a[1], col: a[2], ok: ok, kg: c.kg, kgCab: c.kgCab, costo: ok ? num(x.costo) / num(c.kg) : null, util: ok ? num(x.util) / num(c.kg) : null };
    });
    var hayCria = info[0].ok; if (!hayCria) info = info.slice(1); // v328 -- Cría solo si hay kilos
    function kcard(i) {
      return '<div class="card" style="flex:1;border-top:3px solid ' + i.col + ';display:flex;flex-direction:column;justify-content:center;' + (hayCria ? 'padding:10px 16px;' : '') + '">' +
        '<div class="lora" style="font-size:18px;color:' + DG + ';">' + i.nom + (i.k === 'cria' ? ' <span style="font-size:11px;color:' + MU + ';font-family:Inter,sans-serif;">· con pesos de referencia</span>' : '') + '</div>' +
        (i.ok ? '<div class="big" style="font-size:' + (hayCria ? 26 : 32) + 'px;margin-top:' + (hayCria ? 4 : 8) + 'px;">' + fmt(i.kg) + ' <span style="font-size:16px;">kg</span></div><div style="font-size:11.5px;color:' + MU + ';">producidos en la campaña</div>' +
          (has(i.kgCab) ? '<div style="font-size:16px;font-weight:700;margin-top:' + (hayCria ? 4 : 10) + 'px;color:' + INK + ';">' + fmt(i.kgCab) + ' kg <span style="font-size:11.5px;font-weight:400;color:' + MU + ';">por cabeza promedio</span></div>' : '')
          : '<div class="big" style="font-size:22px;margin-top:8px;color:' + MU + ';">sin datos suficientes</div><div style="font-size:11.5px;color:' + MU + ';">kg producidos en la campaña</div>') + '</div>';
    }
    var okI = info.filter(function (i) { return i.ok; });
    var ch;
    if (!okI.length) ch = '<div style="height:300px;display:flex;align-items:center;justify-content:center;color:' + MU + ';font-size:14px;border:1px dashed ' + GR + ';">Sin datos suficientes de kg producidos</div>';
    else {
      var vals = []; okI.forEach(function (i) { vals.push(i.costo, i.util); });
      var pos = Math.max.apply(null, vals.concat([0])), neg = Math.abs(Math.min.apply(null, vals.concat([0])));
      var avail = 210, sc = avail / ((pos + neg) || 1), base = 40 + pos * sc, b = '', W = 470;
      var lblY = base + neg * sc;
      var gW = okI.length > 2 ? 150 : 230, bW = okI.length > 2 ? 60 : 70, bG = bW + 8;
      okI.forEach(function (i, k) {
        var x0 = 20 + k * gW;
        [[i.costo, GY, 'Costo'], [i.util, i.util < 0 ? TC : i.col, Res]].forEach(function (p, j) {
          var x = x0 + j * bG, h = p[0] * sc;
          if (p[0] >= 0) { b += r(x, base - h, bW, h, p[1]); b += t(x + bW / 2, base - h - 8, unit(p[0]), okI.length > 2 ? 12.5 : 14, INK, 'middle', 700); }
          else { b += r(x, base, bW, -h, p[1]); b += t(x + bW / 2, base - 8, unit(p[0]), okI.length > 2 ? 12.5 : 14, TC, 'middle', 700); }
          b += t(x + bW / 2, lblY + 16, p[2], 11, MU, 'middle');
        });
        b += t(x0 + (bG + bW) / 2, lblY + 38, i.nom, 13.5, INK, 'middle', 700);
      });
      b += ln(0, base, W, base, INK, 1);
      ch = svg(W, lblY + 50, b);
    }
    var R0 = info.filter(function (i) { return i.k === 'recria'; })[0], T0 = info.filter(function (i) { return i.k === 'term'; })[0], C0 = hayCria ? info[0] : null, noteC = '', title;
    var both = R0.ok && T0.ok;
    if (both && R0.util > 0 && T0.util > 0) {
      var hiI = R0.util >= T0.util ? R0 : T0, loI = hiI === R0 ? T0 : R0;
      var ratio = fmt(hiI.util / loI.util, 1);
      noteC = hiI.nom + ' deja ' + unit(hiI.util) + ' de ' + res + ' por kg, ' + ratio + ' veces ' + (USD ? 'la' : 'el') + ' de ' + loI.nom + ' (' + unit(loI.util) + ').';
      title = hiI.nom + ' produce el kg a ' + unit(hiI.costo) + ' y deja ' + unit(hiI.util) + ' de ' + res + ', ' + ratio + ' veces más que ' + loI.nom;
    } else if (okI.length) {
      var neg = okI.filter(function (i) { return i.util <= 0; });
      var posI = okI.filter(function (i) { return i.util > 0; });
      var parts = okI.map(function (i) { return i.nom + ': costo ' + unit(i.costo) + ' y ' + res + ' ' + unit(i.util) + ' por kg'; });
      noteC = parts.join(' · ') + '.';
      if (posI.length && neg.length) title = posI[0].nom + ' deja ' + unit(posI[0].util) + ' de ' + res + ' por kg; ' + neg[0].nom + ' produce con ' + (neg[0].util < 0 ? 'una pérdida de ' + unit(-neg[0].util) + ' por kg' : 'margen nulo');
      else if (posI.length) title = posI[0].nom + ' produce el kg a ' + unit(posI[0].costo) + ' y deja ' + unit(posI[0].util) + ' de ' + res + (okI.length < 2 ? ' (' + (posI[0] === R0 ? T0.nom : R0.nom) + ': sin datos suficientes de kg)' : '');
      else title = 'La producción de carne no cubre su costo: ' + okI.map(function (i) { return i.nom + ' ' + unit(i.util) + ' por kg'; }).join(' y ');
    } else title = 'Producción de carne: sin datos suficientes de kg producidos';
    // panel Terminación a corral
    var tk = CA.term || {}, tAct = act('term'), td = tAct.det || {};
    var items = [];
    if (has(tk.gdp)) items.push([fmt(tk.gdp, 3) + ' kg/día', 'ganancia diaria de peso' + (has(tk.gdpCorrales) && has(tk.corrales) ? ' (promedio de ' + fmt(tk.gdpCorrales) + ' de ' + fmt(tk.corrales) + ' corrales)' : '')]);
    if (has(tk.conv)) items.push([fmt(tk.conv, 1) + ' kg MS', 'de materia seca por kg ganado (conversión)']);
    if (has(tk.costoKgMS)) items.push([unit(tk.costoKgMS), 'costo del alimento por kg de materia seca']);
    var alimKg = T0.ok ? num(td.alim) / num(tk.kg) : null;
    items.push([T0.ok ? unit(alimKg) : 's/d', T0.ok ? 'de alimentación por kg producido' : 'alimentación por kg producido: sin datos suficientes de kg']);
    var tkh = items.map(function (it) {
      return '<div style="display:flex;align-items:baseline;gap:12px;padding:8px 0;border-bottom:1px solid ' + GR + ';"><div class="big" style="font-size:20px;width:150px;flex:none;white-space:nowrap;">' + it[0] + '</div><div style="font-size:12px;color:' + INK + ';">' + it[1] + '</div></div>';
    }).join('');
    var callout = (T0.ok && T0.costo > 0) ? '<div class="callout" style="margin-top:auto;">En Terminación la alimentación (' + unit(alimKg) + '/kg) representa cerca del <b>' + fmt(alimKg / T0.costo * 100, 0) + '%</b> del costo por kg producido (' + unit(T0.costo) + ').</div>' : '';
    if (C0) noteC += ' Cría: ' + fmt(C0.kg) + ' kg producidos (terneros, vaquillonas y descarte) a ' + unit(C0.costo) + ' por kg; kilos estimados con pesos de referencia donde no hay pesada.';
    var body = '<div class="row"><div class="col" style="width:330px;gap:' + (C0 ? 10 : 14) + 'px;">' + (C0 ? kcard(C0) : '') + kcard(R0) + kcard(T0) + '</div>' +
      '<div class="col" style="width:470px;"><div class="lbl">Costo y ' + res + ' por kg producido · ' + (USD ? 'U$S/kg' : '$/kg') + '</div>' + ch + '<div class="note">' + noteC + '</div></div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Terminación a corral</div><div style="border-top:1.5px solid ' + DG + ';">' + tkh + '</div>' + callout + '</div></div>';
    addPage('Producción de carne', title, body);
  })();

  // =================================================================== 9. HACIENDA
  (function () {
    var steps = [{ label: 'Existencia\ninicial', v: H.eiCab, kind: 'abs', color: DG, txt: fmt(H.eiCab) },
      { label: 'Nacimientos', v: num(H.nac), kind: 'delta', color: OL, txt: '+' + fmt(H.nac) },
      { label: 'Ventas', v: -num(H.ventasCab), kind: 'delta', color: TC2, txt: fmt(-num(H.ventasCab)) },
      { label: 'Muertes', v: -num(H.mortCab), kind: 'delta', color: TC2, txt: fmt(-num(H.mortCab)) }];
    var otros = num(H.efCab) - (num(H.eiCab) + num(H.nac) - num(H.ventasCab) - num(H.mortCab));
    if (otros !== 0) steps.push({ label: 'Otros\nmovimientos', v: otros, kind: 'delta', color: otros > 0 ? OL2 : TC2, txt: sgn(otros, fmt(otros)) });
    steps.push({ label: 'Existencia\nfinal', v: H.efCab, kind: 'abs', color: TC, labelColor: TC, txt: fmt(H.efCab) });
    var n = steps.length;
    var wf = waterfall(steps, 560, 400, 30, 330, n > 5 ? 66 : 76, 5);
    function hbars(list, maxw, x0, rowh, color, fs) {
      var mx = Math.max.apply(null, list.map(function (z) { return num(z[1]); }).concat([1])), b = '';
      list.forEach(function (z, k) {
        var y = k * rowh, w = Math.max(num(z[1]) / mx * maxw, 1.5);
        b += t(0, y + rowh * 0.58, esc(z[0]), fs, INK);
        b += r(x0, y + 3, w, rowh - 9, color);
        b += t(x0 + w + 6, y + rowh * 0.62, fmt(z[1]), fs, INK, 'start', 700);
      });
      return svg(400, list.length * rowh, b);
    }
    var sCat = (H.stockCat || []).slice(0, 9), vCat = (H.ventasCat || []).slice(0, 7);
    var stRow = sCat.length > 7 ? 21 : 25, vRow = vCat.length > 5 ? 19 : 22;
    var ch2 = hbars(sCat, 250, 90, stRow, DG2, 12);
    var ch3 = hbars(vCat, 130, 200, vRow, TC, 11.5);
    var porAct = 'Por actividad: ' + ACTS.map(function (a) { return a[1] + ' ' + fmt(act(a[0]).efCab); }).join(' · ');
    var vtas = 'Ventas en ' + (USD ? 'U$S' : '$') + ': ' + ACTS.map(function (a) { var v = (act(a[0]).det || {}).ingVentas; return a[1] + ' ' + (USD ? fmt(v) : fmt(num(v) / 1e6, 1) + ' M'); }).join(' · ');
    var valAct = ACTS.map(function (a) {
      var x = act(a[0]), d = num(x.efVal) - num(x.eiVal);
      var extra = (a[0] === 'recria' && d < 0 && (num(act('cria').cesRecCab) || num(act('term').cesRecCab))) ? '; entregó ' + fmt(act('cria').cesRecCab) + ' vientres y ' + fmt(act('term').cesRecCab) + ' novillitos' : '';
      return a[1] + ' ' + bigS(d) + ' (' + sgn(d, pctOf(d, x.eiVal)) + extra + ')';
    }).join(' · ');
    var note = (num(H.cesiones) > 0 ? 'Las cesiones entre actividades (' + fmt(H.cesiones) + ' recibidas = ' + fmt(H.cesiones) + ' enviadas) se compensan y no cambian el total. ' : '') +
      (otros !== 0 ? 'Otros movimientos: compras, ajustes y diferencias de conteo. ' : '') +
      'Valor de la existencia: <b>' + big(H.eiVal) + ' → ' + big(H.efVal) + '</b> (' + bigS(valDelta) + ', ' + sgn(valDelta, pct(valPct)) + '). Por actividad: ' + valAct + '.';
    var body = '<div class="row"><div class="col" style="width:580px;"><div class="lbl">Conciliación de cabezas · campaña ' + campNom + '</div>' + wf +
      '<div class="note" style="margin-top:auto;">' + note + '</div></div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Stock ' + (enCurso ? 'actual' : 'final') + ' por categoría · ' + fmt(H.efCab) + ' cab</div>' + ch2 +
      '<div style="font-size:11.5px;color:' + MU + ';margin-top:6px;">' + porAct + '</div>' +
      '<div class="lbl" style="margin-top:20px;">Ventas · ' + fmt(H.ventasCab) + ' cab · ' + fmt(H.ventasKg) + ' kg · ' + big(H.ventasVal) + '</div>' + ch3 +
      '<div style="font-size:11.5px;color:' + MU + ';margin-top:6px;">' + vtas + '</div></div></div>';
    var title;
    if (valDelta >= 0 && cabDelta >= 0) title = 'La hacienda se capitaliza: ' + bigS(valDelta) + ' (' + sgn(valDelta, pct(valPct)) + ') y ' + sgn(cabDelta, fmt(cabDelta)) + ' cabezas (' + sgn(cabDelta, pct(cabPct)) + '), hasta ' + fmt(H.efCab);
    else if (cabDelta >= 0) title = 'La existencia crece ' + fmt(cabDelta) + ' cabezas (' + sgn(cabDelta, pct(cabPct)) + ') pero su valor baja ' + big(-valDelta) + ' (' + pct(valPct) + ')';
    else title = 'La existencia baja ' + fmt(-cabDelta) + ' cabezas (' + pct(cabPct) + ') hasta ' + fmt(H.efCab) + '; su valor varía ' + bigS(valDelta) + ' (' + sgn(valDelta, pct(valPct)) + ')';
    addPage('Hacienda', title, body);
  })();

  // =================================================================== 10. REPRODUCCIÓN
  (function () {
    var fun = [['Vientres entorados', R.entoradas, '', DG], ['Preñadas', R.prenadas, pct(R.prenezPct) + ' de preñez', DG2], ['Paridas', R.paridas, pct(R.paricionPct) + ' de parición', OL],
      ['Nacidos vivos', R.vivos, '', OL2], ['Terneros al pie' + (enCurso ? ' hoy' : ''), R.alPie, pctOf(R.alPie, R.prenadas) + ' de las preñadas', TC]];
    var mx = Math.max(num(R.entoradas), 1), b = '';
    fun.forEach(function (f, k) {
      var y = k * 70, w = Math.max(num(f[1]) / mx * 330, 2);
      b += t(0, y + 31, f[0], 13, INK, 'start', 600);
      b += r(150, y + 8, w, 40, f[3]);
      if (w > 60) b += t(150 + w - 10, y + 34, fmt(f[1]), 15, f[3] === OL2 ? INK : '#fff', 'end', 700);
      else b += t(150 + w + 8, y + 34, fmt(f[1]), 15, INK, 'start', 700);
      if (f[2]) b += t(150 + w + (w > 60 ? 10 : 60), y + 33, f[2], 12, k === 4 ? TC : MU, 'start', 600);
    });
    var ch = svg(640, 360, b);
    var pr = [['Parieron', R.paridas], ['Abortaron', R.abortos], ['Murieron', R.muertas], ['Salieron sin parir (venta, descarte, sanidad)', R.salieron]];
    if (num(R.faltan) > 0) pr.push(['Faltan parir', R.faltan]);
    if (num(R.dif) !== 0) pr.push(['Diferencia', R.dif]);
    var prt = '<table class="t" style="font-size:12px;"><tr><th>Destino de las ' + fmt(R.prenadas) + ' preñadas</th><th>Cab</th></tr>' +
      pr.map(function (p) { return '<tr><td>' + p[0] + '</td><td>' + fmt(p[1]) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Total preñadas</td><td>' + fmt(R.prenadas) + '</td></tr></table>';
    var note = (num(R.mg) > 0 ? 'Paridas incluye ' + fmt(R.mg) + ' madres de guacho. ' : '') +
      'Nacidos muertos: ' + fmt(R.nacMuertos) + ' (' + pctOf(R.nacMuertos, num(R.vivos) + num(R.nacMuertos)) + '). Terneros muertos después de nacer: ' + fmt(R.muertosPost) + ' (' + pctOf(R.muertosPost, R.vivos) + ' de los vivos)' +
      (num(R.depred) > 0 ? ', ' + fmt(R.depred) + ' por depredación y ' + fmt(R.otras) + ' por otras causas.' : '.') + (enCurso && destY ? ' El destete se hace en ' + destY + '.' : '');
    var body = '<div class="row"><div class="col" style="width:640px;"><div class="lbl">Del entore al ternero · entore ' + esc(entoreY) + '</div>' + ch +
      '<div class="note" style="margin-top:auto;">' + note + '</div></div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Inseminación (IATF)</div><div style="display:flex;gap:14px;">' +
      '<div class="card" style="flex:1;padding:14px 16px;"><div class="big" style="font-size:30px;">' + pct(R.iatfPct) + '</div><div style="font-size:11.5px;color:' + MU + ';margin-top:4px;">preñez de IATF<br/>' + fmt(R.iatfPren) + ' de ' + fmt(R.iatfIns) + ' inseminadas</div></div>' +
      '<div class="card" style="flex:1;padding:14px 16px;"><div class="big" style="font-size:30px;">' + pct(R.toroPct) + '</div><div style="font-size:11.5px;color:' + MU + ';margin-top:4px;">preñez con toro<br/>(repaso)</div></div></div>' +
      '<div style="margin-top:24px;">' + prt + '</div></div></div>';
    var title = pct(R.prenezPct) + ' de preñez y ' + pct(R.paricionPct) + ' de parición: ' + (enCurso ? 'hoy hay ' : 'quedaron ') + fmt(R.alPie) + ' terneros al pie';
    addPage('Reproducción', title, body);
  })();

  // =================================================================== 11. PÉRDIDAS Y SANIDAD
  (function () {
    var P = (D.perdidas || []).slice();
    var den = function (p) { return num(p.vivos) + num(p.nm); };
    var worst = P.slice().sort(function (a, b) { return num(b.pct) - num(a.pct); })[0];
    var T = { vivos: 0, nm: 0, dep: 0, otras: 0, tot: 0 };
    P.forEach(function (p) { ['vivos', 'nm', 'dep', 'otras', 'tot'].forEach(function (k) { T[k] += num(p[k]); }); });
    var totPct = (T.vivos + T.nm) ? T.tot / (T.vivos + T.nm) * 100 : 0;
    var anyDep = T.dep > 0;
    var fs = P.length > 7 ? 11.5 : 12.5;
    var tb = '<table class="t" style="font-size:' + fs + 'px;"><tr><th>Rodeo de madres</th><th>Nacidos vivos</th><th>Nacidos muertos</th>' + (anyDep ? '<th>Depredación</th>' : '') + '<th>Otras causas</th><th>Pérdida</th><th>%</th></tr>';
    P.forEach(function (p) {
      var hl = worst && p === worst ? ' class="hl"' : '';
      var dep = num(p.dep) >= 10 ? '<b style="color:' + TC + ';">' + fmt(p.dep) + '</b>' : fmt(p.dep);
      tb += '<tr' + hl + (P.length > 7 ? ' style="line-height:1"' : '') + '><td>' + esc(p.rodeo) + '</td><td>' + fmt(p.vivos) + '</td><td>' + fmt(p.nm) + '</td>' + (anyDep ? '<td>' + dep + '</td>' : '') + '<td>' + fmt(p.otras) + '</td><td>' + fmt(p.tot) + '</td><td>' + pct(p.pct) + '</td></tr>';
    });
    tb += '<tr class="tot"><td>Total</td><td>' + fmt(T.vivos) + '</td><td>' + fmt(T.nm) + '</td>' + (anyDep ? '<td>' + fmt(T.dep) + '</td>' : '') + '<td>' + fmt(T.otras) + '</td><td>' + fmt(T.tot) + '</td><td>' + pct(totPct) + '</td></tr></table>';
    // gráfico
    var order = P.slice().sort(function (a, b) { return num(b.pct) - num(a.pct); }).slice(0, 8);
    var mxp = Math.max.apply(null, order.map(function (p) { return num(p.pct); }).concat([1]));
    var sc = 230 / mxp, rowh = order.length > 6 ? 32 : 40, b = '';
    order.forEach(function (p, k) {
      var y = k * rowh, isW = p === worst, short = String(p.rodeo).replace(/\s*\(.*?\)\s*/g, '');
      if (short.length > 20) short = short.slice(0, 19) + '…';
      var w = num(p.pct) * sc, dShare = num(p.tot) ? num(p.dep) / num(p.tot) : 0, wd = w * dShare;
      b += t(0, y + 20, esc(short), 12, INK, 'start', isW ? 600 : 400);
      b += r(140, y + 6, w - wd, 20, GY);
      if (wd > 0) b += r(140 + w - wd, y + 6, wd, 20, TC);
      if (isW && wd > 40 && w - wd > 34) {
        b += t(140 + w - wd - 6, y + 20.5, pct(den(p) ? (num(p.tot) - num(p.dep)) / den(p) * 100 : 0), 10.5, '#fff', 'end', 600);
        b += t(140 + w - wd + 8, y + 20.5, 'depred.', 10.5, '#fff', 'start', 600);
      }
      b += t(140 + w + 6, y + 21, pct(p.pct), 12, isW ? TC : INK, 'start', 700);
    });
    var ch = svg(430, Math.max(order.length * rowh, 40), b);
    var sinDep = '';
    if (worst && num(worst.dep) > 0) {
      var rest = num(worst.tot) - num(worst.dep);
      sinDep = 'Sin la depredación, ' + esc(String(worst.rodeo).replace(/\s*\(.*?\)\s*/g, '')) + ' habría perdido ' + pctOf(rest, den(worst)) + ' (' + fmt(rest) + ' de ' + fmt(den(worst)) + '); el promedio general es ' + pct(totPct) + '.';
    }
    var c = SAN.cria || {};
    var crDet = [[c.terneros, 'terneros', 'ternero'], [c.vacas, 'vacas', 'vaca'], [c.vaquillonas, 'vaquillonas', 'vaquillona'], [c.vacasVenta, 'vacas de descarte', 'vaca de descarte'], [c.toros, 'toros', 'toro'], [c.otros, 'otros', 'otro']]
      .filter(function (z) { return num(z[0]) > 0; }).map(function (z) { return fmt(z[0]) + ' ' + (num(z[0]) === 1 ? z[2] : z[1]); }).join(', ');
    var crT = num(c.terneros) + num(c.vacas) + num(c.vaquillonas) + num(c.vacasVenta) + num(c.toros) + num(c.otros);
    var san = [[fmt(SAN.muertes), 'muertes en la campaña', 'Cría ' + fmt(crT) + (crDet ? ' (' + crDet + ')' : '') + ' · Recría ' + fmt(SAN.recria) + ' · Terminación ' + fmt(SAN.term)],
      [fmt(SAN.nacMuertos), 'nacidos muertos', 'adicionales a las ' + fmt(SAN.muertes) + ' muertes'],
      [fmt(SAN.abortos), 'abortos', 'sobre ' + fmt(R.prenadas) + ' preñadas (' + pctOf(SAN.abortos, R.prenadas) + ')']];
    var sn = san.map(function (s) { return '<div style="flex:1;display:flex;gap:12px;align-items:flex-start;"><div class="big" style="font-size:30px;line-height:1;">' + s[0] + '</div><div><div style="font-size:12.5px;font-weight:600;">' + s[1] + '</div><div style="font-size:11px;color:' + MU + ';line-height:1.4;">' + s[2] + '</div></div></div>'; }).join('');
    var body = '<div class="col" style="height:100%;"><div class="row" style="height:auto;"><div class="col" style="width:640px;"><div class="lbl">Pérdida de terneros por rodeo de madres</div>' + tb +
      '<div class="note" style="margin-top:8px;">Pérdida = nacidos muertos + terneros muertos después de nacer (' + (anyDep ? 'depredación y otras causas' : 'todas las causas') + '). % sobre el total de nacimientos del rodeo.</div></div>' +
      '<div class="col" style="flex:1;"><div class="lbl">% de pérdida por rodeo</div>' + ch + '<div class="note" style="margin-top:10px;">' + sinDep + '</div></div></div>' +
      '<div style="margin-top:auto;border-top:1.5px solid ' + DG + ';padding-top:12px;"><div class="lbl" style="margin-bottom:8px;">Sanidad</div><div style="display:flex;gap:28px;">' + sn + '</div></div></div>';
    var title;
    if (!worst) title = 'Pérdidas de terneros: sin datos por rodeo';
    else if (num(worst.dep) > 0) title = 'La depredación explica ' + fmt(worst.dep) + ' de las ' + fmt(worst.tot) + ' pérdidas en ' + esc(String(worst.rodeo).replace(/\s*\(.*?\)\s*/g, '')) + ', el rodeo con mayor pérdida (' + pct(worst.pct) + ')';
    else title = esc(String(worst.rodeo).replace(/\s*\(.*?\)\s*/g, '')) + ' es el rodeo con mayor pérdida de terneros (' + pct(worst.pct) + ', frente a ' + pct(totPct) + ' en total)';
    addPage('Pérdidas de terneros y sanidad', title, body);
  })();

  // =================================================================== 12. PRÓXIMA CAMPAÑA (opcional)
  if (D.next) (function () {
    var N = D.next, rows = (N.porRodeo || []).map(function (p) { return [esc(p.rodeo), p.prenadas, p.tactadas, false]; });
    rows.push(['Total tactado', N.prenadasIatf, N.tactadas, true]);
    var rowh = rows.length > 4 ? Math.max(Math.floor(230 / rows.length), 36) : 62, sc = 3.8, b = '';
    rows.forEach(function (rw, k) {
      var y = k * rowh, p = num(rw[2]) ? num(rw[1]) / num(rw[2]) * 100 : 0;
      b += t(0, y + 22, rw[0], 13, INK, 'start', rw[3] ? 700 : 500);
      b += t(0, y + 38, fmt(rw[1]) + ' de ' + fmt(rw[2]) + ' tactadas', 11, MU);
      b += r(150, y + 8, 100 * sc, 28, SD);
      b += r(150, y + 8, p * sc, 28, rw[3] ? DG : OL);
      b += t(150 + Math.max(p * sc, 50) - 8, y + 27, pct(rw[3] && has(N.pctIatf) ? N.pctIatf : p), 13, '#fff', 'end', 700);
    });
    var hb = rows.length * rowh;
    if (has(R.iatfPct)) {
      var xr = 150 + num(R.iatfPct) * sc;
      b += ln(xr, 0, xr, hb - 10, TC, 1.5, '4,3');
      b += t(xr, hb + 8, 'Campaña ' + campNom + ': ' + pct(R.iatfPct), 11, TC, 'middle', 600);
    }
    var ch = svg(560, hb + 20, b);
    var entN = (function () { var y = parseInt(N.nombre, 10); return isFinite(y) ? String(y - 1) : ''; })();
    var cards = [[fmt(N.inseminadas), 'vientres inseminados (IATF) en el entore ' + entN, DG], [fmt(N.tactadas), 'ya tactados · ' + fmt(N.prenadasIatf) + ' preñadas de IATF', OL]];
    if (num(N.sinTacto) > 0) cards.push([fmt(N.sinTacto), 'inseminados aún sin tacto', GD]);
    var ch3 = cards.map(function (c) { return '<div class="card" style="border-top:3px solid ' + c[2] + ';"><div class="big" style="font-size:40px;">' + c[0] + '</div><div style="font-size:12.5px;color:' + MU + ';">' + c[1] + '</div></div>'; }).join('');
    var d = has(R.iatfPct) && has(N.pctIatf) ? num(N.pctIatf) - num(R.iatfPct) : null;
    var comp = d === null ? '' : Math.abs(d) <= 3 ? 'en línea con el ' + pct(R.iatfPct) + ' de la campaña anterior' : (d > 0 ? 'por encima del ' : 'por debajo del ') + pct(R.iatfPct) + ' de la campaña anterior';
    var compT = d === null ? '' : Math.abs(d) <= 3 ? ', en línea con el año anterior' : (d > 0 ? ', por encima del año anterior (' + pct(R.iatfPct) + ')' : ', por debajo del año anterior (' + pct(R.iatfPct) + ')');
    var callout = '<b>Lectura preliminar.</b> Los primeros ' + fmt(N.tactadas) + ' tactos dan ' + pct(N.pctIatf) + ' de preñez de IATF' + (comp ? ', ' + comp : '') + '. ' +
      (num(N.sinTacto) > 0 ? 'Faltan tactos y el servicio con toro' : 'Falta el resultado del servicio con toro') + ', por lo que la preñez final del entore ' + entN + ' se conocerá más adelante.';
    var body = '<div class="row"><div class="col" style="width:330px;gap:14px;">' + ch3 + '</div>' +
      '<div class="col" style="flex:1;"><div class="lbl">Preñez de IATF en los tactos realizados</div>' + ch + '<div class="callout" style="margin-top:auto;">' + callout + '</div></div></div>';
    addPage('Próxima campaña ' + esc(N.nombre) + ' · entore ' + entN + ' en curso', 'Primeros tactos del entore ' + entN + ': ' + pct(N.pctIatf) + ' de preñez de IATF' + compT, body);
  })();

  // =================================================================== 13. NOTAS Y CRITERIOS
  (function () {
    var notas = [];
    if (enCurso) notas.push(['Resultado parcial', 'La campaña va del ' + dmy(camp.inicio) + ' al ' + dmy(camp.fin) + '; las cifras son al ' + dmy(D.corte) + '.' +
      (corte ? ' Sueldos cargados hasta ' + MESES[(corte.m + 10) % 12] + ' ' + (corte.m === 1 ? corte.y - 1 : corte.y) + ' (' + MESES[corte.m - 1] + ' se paga a fin de mes).' : '') +
      (destY ? ' El destete de los ' + fmt(R.alPie) + ' terneros se hace en ' + destY + '.' : '')]);
    else notas.push(['Resultado final', 'Campaña cerrada: del ' + dmy(camp.inicio) + ' al ' + dmy(camp.fin) + '. Las cifras son finales.']);
    if (USD) notas.push(['Valores en dólares', 'Cada importe al dólar de su fecha: existencia inicial al del inicio de campaña' + (has(D.dolarIni) ? ' (' + dmy(camp.inicio) + ': $' + fmt(D.dolarIni) + ')' : '') + ', existencia final al del corte' + (has(D.dolarCorte) ? ' (' + dmy(D.corte) + ': $' + fmt(D.dolarCorte) + ')' : '') + '; ventas, compras, consumos y sueldos al dólar de su día. Cabezas, kg e índices productivos son los mismos que en pesos.']);
    notas.push(['Valorización de la hacienda', 'La existencia final está valorizada a precios de mercado' + (corte ? ' de ' + MESES[corte.m - 1] + ' ' + corte.y : '') + '. La utilidad incluye la diferencia de valor de la hacienda entre el inicio y el corte, no solo ventas.']);
    if (D.tenencia) notas.push(['Productivo y tenencia', 'Resultado por tenencia: la existencia inicial valorizada al precio del corte menos su valor al precio de inicio (lo que se ganó o perdió por la variación de precio de la hacienda que ya estaba). Resultado productivo = utilidad − tenencia. Compras y cesiones de la campaña no entran: se registran a su precio del día.' + (USD ? ' En dólares, la existencia inicial a precio del corte va al dólar del corte.' : '')]);
    if (CA.cria && has(CA.cria.kg)) { var PR = CA.cria.ref || {}; notas.push(['Kilos de Cría', 'En Cría casi no hay pesadas: se usa la pesada si existe, si no el peso con que los animales entraron al rodeo y, si tampoco, pesos de referencia: vaca ' + fmt(PR.vaca || 450) + ' kg, toro ' + fmt(PR.toro || 750) + ' kg, torito ' + fmt(PR.torito || 450) + ' kg, vaquillona ' + fmt(PR.vaquillona1 || 250) + ' kg (1 año) o ' + fmt(PR.vaquillona2 || 380) + ' kg (2 años o más), ternero al pie ' + fmt(PR.ternNac || 35) + ' kg + ' + fmt(PR.ternGdp || 0.8, 1) + ' kg por día de vida.']); }
    var it = cons.internasDet || {};
    notas.push(['Transferencias internas', 'Cesiones Cría→Recría (' + big(it.criaRec) + '), Recría→Terminación (' + big(it.recTerm) + ') y reposición de vientres Recría→Cría (' + big(it.repos) + '): total ' + big(cons.internas) + '. Se registran a valor de mercado y se cancelan en el consolidado.']);
    if (USD) notas.push(['Lectura en pesos', 'En pesos el margen consolidado es ' + pct(cons.margenPctOtra) + '. La diferencia con el ' + pct(cons.margenPct) + ' en dólares refleja el efecto de la devaluación sobre la hacienda.']);
    else notas.push(['Lectura en dólares', 'Cada importe al dólar de su fecha' + (has(D.dolarCorte) ? ' (dólar al ' + dmy(D.corte) + ': $' + fmt(D.dolarCorte) + ')' : '') + '. Es una referencia: en dólares el margen consolidado es ' + pct(cons.margenPctOtra) + '; la diferencia con el margen en pesos refleja el efecto de la devaluación sobre la hacienda.']);
    notas.push(['Fuente', 'App de gestión de Agroganadera Los Médanos' + (D.version ? ' (' + esc(D.version) + ')' : '') + ', números al ' + dmy(D.corte) + '.']);
    var nt = notas.map(function (n, i) {
      return '<div style="display:flex;gap:16px;padding:12px 0;border-bottom:1px solid ' + GR + ';"><div class="lora" style="font-size:18px;color:' + GD + ';width:24px;flex:none;">' + (i + 1) + '</div>' +
        '<div style="width:230px;flex:none;font-weight:700;color:' + DG + ';font-size:13.5px;">' + n[0] + '</div><div style="font-size:13px;line-height:1.5;">' + n[1] + '</div></div>';
    }).join('');
    var title = USD ? 'Cómo leer estos números: valores en dólares, resultado ' + parcial + ' y hacienda a valor de mercado' : 'Cómo leer estos números: resultado ' + parcial + ', hacienda a valor de mercado y transferencias internas';
    addPage('Notas y criterios', title, '<div style="border-top:1.5px solid ' + DG + ';">' + nt + '</div>');
  })();

  return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Informe al Directorio — Campaña ' + campNom + (USD ? ' (U$S)' : '') + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Lora:wght@500;600&display=swap" rel="stylesheet">' +
    '<style>' + CSS + '</style></head><body>' + render() + '</body></html>';
}


// v325 -- "Descargar PDF" del Reporte Directorio: arma el Informe al Directorio (mismo diseño
// que el PDF que se hizo a mano el 06/12/2026) con la campaña, la fecha de corte y la moneda
// elegidas. Se imprime desde un iframe oculto: en el diálogo, "Guardar como PDF".
async function descargarInformeDirectorioPdf325_() {
  try {
    const tabPrev = S.mbTab; S.mbTab = 'reporte'; S._informeDirData = null;
    try { buildMargenBruto(); } finally { S.mbTab = tabPrev; }
    const D = S._informeDirData;
    if (!D) { toast('No se pudieron armar los datos del informe — revisá la pestaña Control', 'err'); return; }
    const html = buildInformeDirectorioHtml_(D);
    let fr = document.getElementById('informe-dir-frame'); if (fr) fr.remove();
    fr = document.createElement('iframe'); fr.id = 'informe-dir-frame';
    fr.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;border:0;opacity:0;pointer-events:none;z-index:-1;';
    document.body.appendChild(fr);
    const w = fr.contentWindow, doc = w.document;
    doc.open(); doc.write(html); doc.close();
    try { doc.title = 'Informe_Directorio_Los_Medanos_' + String(D.camp.nombre || '').replace('/', '-') + (D.moneda === 'USD' ? '_USD' : '') + '_' + D.corte; } catch (e) {}
    toast('Preparando el informe… en la ventana de impresión elegí "Guardar como PDF"', 'ok');
    await new Promise(r => setTimeout(r, 400));
    try { await doc.fonts.ready; } catch (e) {}
    await Promise.all(Array.from(doc.images || []).map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 4000); })));
    w.focus(); w.print();
  } catch (e) { console.error(e); toast('Error al armar el PDF: ' + e.message, 'err'); }
}
