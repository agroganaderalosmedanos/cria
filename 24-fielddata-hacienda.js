
// ══════════════════════════════════════════════════════════════════════
// v268 -- HACIENDA: CRUCE  ·  v269 -- GRABACIÓN
// ══════════════════════════════════════════════════════════════════════
// Lee del export unificado de Fielddata los nacimientos, muertes, abortos,
// ventas y recategorizaciones, y los cruza contra Pariciones, Mortandad,
// Abortos, Ventas y Movimientos (traslados) del sistema. Los cambios de lote
// no son stock: se ignoran.
// - v269: fecha de corte 23/10/2026. Hasta el 22/10 el sistema ya coincide
//   con el recuento físico de Nacho (Crist, 07/11/2026): el objetivo es
//   llegar al stock de Fielddata grabando solo lo posterior.
// - Rodeo: sale de la columna Rodeo de Fielddata; si viene vacía, de la
//   categoría (y del lote, si es un ternero: en El Clavo Chico los
//   nacimientos no traen rodeo). Se confirma una vez por campo y se guarda
//   (equivalencia tipo 'hac_rodeo').
// - Nacido muerto = Nacimiento + Muerte del mismo día y rodeo, misma cantidad,
//   con "muert" en la nota del nacimiento -> una Parición con nacidos muertos
//   (mellizos si la nota lo dice).
// - Muerte de ternero -> Mortandad en "Terneros (<rodeo madre>)". Las
//   mortandades [pid:...] (nacidos muertos de una Parición) no se cruzan.
// - Muerte de vaca/vaquillona: se indica si ya había parido (como en Mortandad).
// - Recategorización -> Traslado en bloque desde el rodeo de origen; el destino
//   lo elige Crist (Fielddata no lo trae). Si sale de vacas a otra categoría,
//   pide el motivo (como en Movimientos). Entre actividades distintas es una
//   cesión: no se graba desde acá (va a Cesiones, con su precio).
// - Venta -> Venta real SIN precio (el precio sale de la liquidación).
// - Aborto: no se graba desde acá (en Abortos se decide si va a Vacas Venta).
// - Los traslados [abid:...] (por aborto) no se cruzan.
const FD_HAC_MOVS_ = { nacimiento: 1, muerte: 1, aborto: 1, venta: 1, recategorizacion: 1, traslado: 1, destete: 1 }; // v276 -- traslado y destete (formato Movimientos Ganaderos)
const FD_HAC_CLASE_LABEL_ = { paricion: 'Nacimiento', nacido_muerto: 'Nacido muerto', muerte_ternero: 'Muerte de ternero', muerte: 'Muerte', aborto: 'Aborto', venta: 'Venta', recat: 'Recategorización', traslado_campo: 'Traslado entre campos', destete: 'Destete' };
const FD_HAC_MOTIVOS_ = [
  ['parió', 'Parió, y el ternero sigue vivo'],
  ['parió — madre de guacho', 'Parió, madre de un guacho'],
  ['parió — ternero muerto', 'Parió, ternero muerto'],
  ['posible aborto no detectado', 'Posible aborto no detectado / error de tacto'],
  ['vacía', 'Vacías (nunca estuvieron preñadas)'],
  ['sanidad / descarte', 'Sanidad / descarte (sin parir)'],
];

function fdHacKey_(campoId, f) {
  const r = fdNorm_(f.rodeo);
  if (r) return 'hac|' + campoId + '|r:' + r;
  const c = fdNorm_(f.catAnimal);
  return 'hac|' + campoId + '|c:' + c + (/terner/.test(c) ? '|l:' + fdNorm_(f.lote) : '');
}
function fdHacKeyTexto_(f) {
  if (String(f.rodeo || '').trim()) return String(f.rodeo).trim();
  const c = String(f.catAnimal || '').trim() || '(sin categoría)';
  return '(sin rodeo) ' + c + (/terner/.test(fdNorm_(c)) ? ' — ' + (f.lote || 'sin lote') : '');
}
function fdHacRodeo_(id) { return rodeosTodos().find(r => String(r.rodeo_id) === String(id)) || null; }
function fdHacRodeoTerneros_(madreId) {
  const m = fdHacRodeo_(madreId);
  if (!m) return null;
  return rodeosTodos().find(r => r.nombre === 'Terneros (' + m.nombre + ')' && String(r.campo_id) === String(m.campo_id)) || null;
}
function fdHacCampoDeRodeo_(id) { const r = fdHacRodeo_(id); return r ? String(r.campo_id) : ''; }
function fdHacEsVaca_(r) { return !!r && ['vaca', 'vaquillona'].includes(String(r.categoria || '').toLowerCase().trim()); }

// ── v276 -- Formato "Movimientos Ganaderos" ─────────────────────────────
// Las recategorizaciones vienen de a pares: una fila −N con la categoría de
// origen y otra +N con la de destino (misma fecha, potrero, rodeo y
// cantidad). Se deja la fila −N (igual que traía el export unificado, así
// las huellas ya grabadas siguen sirviendo) con la categoría destino anotada.
function fdHacPrepararFilas_(filasIn) {
  const filas = filasIn.map(f => Object.assign({}, f));
  const usados = new Set();
  const grupos = {};
  filas.filter(f => f.formato === 'mov_ganaderos' && fdNorm_(f.movimiento) === 'recategorizacion').forEach(f => {
    const k = [f.fecha, fdNorm_(f.lote), fdNorm_(f.rodeo), f.cabezas].join('|');
    (grupos[k] = grupos[k] || []).push(f);
  });
  Object.values(grupos).forEach(g => {
    const menos = g.filter(f => f.signo < 0), mas = g.filter(f => f.signo > 0);
    menos.forEach(m => {
      let j = mas.findIndex(p => !usados.has(p) && p.peso === m.peso && fdNorm_(p.nota) === fdNorm_(m.nota));
      if (j < 0) j = mas.findIndex(p => !usados.has(p));
      if (j < 0) return;
      const p = mas[j]; usados.add(p);
      m.destTipo = p.catAnimal; m.destPeso = p.peso;
    });
    mas.forEach(p => { if (!usados.has(p)) p.recatSoloMas = true; });
  });
  return filas.filter(f => !usados.has(f));
}
// Equivalencia de rodeo de una fila (se crea la primera vez que aparece).
function fdHacEquivAsegurar_(st, equivG, campoId, f, key) {
  if (st.equiv[key]) return;
  const g = equivG[key];
  const texto = key.split('|').slice(2).join('|');
  if (g) { st.equiv[key] = { campo_id: String(campoId), texto, notaOriginal: fdHacKeyTexto_(f), rodeo_id: g, origen: 'guardado', confirmado: true, hac: true }; return; }
  const esTernSinRodeo = !fdNorm_(f.rodeo) && /terner/.test(fdNorm_(f.catAnimal));
  let sug = esTernSinRodeo ? '' : fdSugerirRodeo_(campoId, f.rodeo || f.catAnimal);
  // Destete sin rodeo: se sugiere desde la nota ("rodeo 1", "vq 2023") el rodeo de las madres
  if (esTernSinRodeo && fdNorm_(f.movimiento) === 'destete') {
    sug = fdSugerirRodeo_(campoId, f.nota);
    const r = sug ? fdHacRodeo_(sug) : null;
    if (r && /^Terneros \(/.test(r.nombre)) { const m = rodeosPorCampo(campoId).find(x => 'Terneros (' + x.nombre + ')' === r.nombre); sug = m ? String(m.rodeo_id) : ''; }
    else if (r && !fdHacEsVaca_(r)) sug = '';
  }
  st.equiv[key] = { campo_id: String(campoId), texto, notaOriginal: fdHacKeyTexto_(f), rodeo_id: sug, origen: 'sugerido', confirmado: false, hac: true };
}
// Destetes: la fila "Destete +N Terneros/as" va con las recategorizaciones
// Terneros/as -> Terneros (machos) y Terneros/as -> Terneras (hembras) del
// mismo campo, del mismo día o hasta 3 días después; de ahí salen machos,
// hembras y el peso de cada uno. Si no están, se lee la nota ("119 terneras 169 kg").
function fdHacArmarDestetes_(fuentes, usadosF) {
  const items = [];
  const esM = t => /^terneros?$/.test(fdNorm_(t)), esH = t => /^terneras?$/.test(fdNorm_(t));
  const recatTern = fuentes.filter(f => f.mov === 'recategorizacion' && fdNorm_(f.catFd) === 'ternero a' && (esM(f.destTipo) || esH(f.destTipo)));
  fuentes.filter(f => f.mov === 'destete' && !usadosF.has(f)).sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(d => {
    usadosF.add(d);
    const it = { clase: 'destete', fecha: d.fecha, campo_id: d.campo_id, cab: d.cab, peso: d.peso, equivKey: d.equivKey, fuentes: [d], machos: 0, hembras: 0, pesoM: 0, pesoH: 0, sexoDe: '' };
    const cands = recatTern.filter(r => !usadosF.has(r) && r.campo_id === d.campo_id && fdDias_(r.fecha, d.fecha) >= 0 && fdDias_(r.fecha, d.fecha) <= 3);
    const fechas = [...new Set(cands.map(r => r.fecha))].sort();
    const fOk = fechas.find(fe => cands.filter(r => r.fecha === fe).reduce((a, r) => a + r.cab, 0) === d.cab);
    const prom = rs => { const n = rs.reduce((a, r) => a + r.cab, 0); const kg = rs.reduce((a, r) => a + r.cab * (r.peso || r.destPeso || 0), 0); return n && kg ? Math.round(kg / n * 10) / 10 : 0; };
    if (fOk) {
      const rs = cands.filter(r => r.fecha === fOk);
      rs.forEach(r => { usadosF.add(r); it.fuentes.push(r); });
      const m = rs.filter(r => esM(r.destTipo)), h = rs.filter(r => esH(r.destTipo));
      it.machos = m.reduce((a, r) => a + r.cab, 0); it.hembras = h.reduce((a, r) => a + r.cab, 0);
      it.pesoM = prom(m); it.pesoH = prom(h); it.sexoDe = 'recategorizaciones de Fielddata';
    } else {
      const n = String(d.nota || '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
      const mm = /(\d+)\s*terneros?(?![\/a-z])\s*(?:de\s*)?(\d+(?:\.\d+)?)?/.exec(n);
      const mh = /(\d+)\s*terneras?(?![\/a-z])\s*(?:de\s*)?(\d+(?:\.\d+)?)?/.exec(n);
      const M = mm ? Number(mm[1]) : 0, H = mh ? Number(mh[1]) : 0;
      if ((M || H) && M + H === d.cab) {
        it.machos = M; it.hembras = H; it.pesoM = mm && mm[2] ? Number(mm[2]) : 0; it.pesoH = mh && mh[2] ? Number(mh[2]) : 0; it.sexoDe = 'la nota de Fielddata';
      }
    }
    items.push(it);
  });
  return items;
}
// Traslados entre campos: la salida (−N) está en el archivo de un campo y la
// entrada (+N) en el del otro: misma cantidad, hasta 2 días de diferencia.
function fdHacArmarTraslados_(fuentes, usadosF, camposCargados) {
  const items = [];
  const tr = fuentes.filter(f => f.mov === 'traslado' && !usadosF.has(f));
  const sal = tr.filter(f => f.signo < 0).sort((a, b) => a.fecha.localeCompare(b.fecha)), ent = tr.filter(f => f.signo > 0);
  const usE = new Set();
  sal.forEach(o => {
    let mejor = null, md = 99;
    ent.forEach(e => {
      if (usE.has(e) || e.campo_id === o.campo_id || e.cab !== o.cab) return;
      const dd = Math.abs(fdDias_(e.fecha, o.fecha));
      if (dd <= FD_TOLERANCIA_DIAS_YA_CARGADO_ && dd < md) { mejor = e; md = dd; }
    });
    usadosF.add(o);
    const it = { clase: 'traslado_campo', fecha: o.fecha, campo_id: o.campo_id, cab: o.cab, peso: o.peso || (mejor ? mejor.peso : 0), equivKey: o.equivKey, fuentes: [o] };
    if (mejor) {
      usE.add(mejor); usadosF.add(mejor); it.fuentes.push(mejor);
      it.equivKeyDest = mejor.equivKey; it.campoDestino = mejor.campo_id;
      if (md) it.aviso = 'La entrada en ' + fdCampoNombre_(mejor.campo_id) + ' está el ' + fd(mejor.fecha) + '.';
    } else {
      const otro = fdCampoEnTexto_(o.nota, o.campo_id);
      it.revisarTxt = otro && !camposCargados.has(otro)
        ? 'Falta subir el archivo de ' + fdCampoNombre_(otro) + ' para cerrar el traslado.'
        : 'No encuentro la entrada de ' + o.cab + ' en otro campo (±' + FD_TOLERANCIA_DIAS_YA_CARGADO_ + ' días). Si salieron del sistema, cargalo a mano.';
    }
    items.push(it);
  });
  ent.forEach(e => {
    if (usE.has(e)) return;
    usadosF.add(e);
    const otro = fdCampoEnTexto_(e.nota, e.campo_id);
    items.push({ clase: 'traslado_campo', fecha: e.fecha, campo_id: e.campo_id, cab: e.cab, peso: e.peso, equivKey: e.equivKey, fuentes: [e], entradaSola: true,
      revisarTxt: otro && !camposCargados.has(otro)
        ? 'Falta subir el archivo de ' + fdCampoNombre_(otro) + ' para cerrar el traslado.'
        : 'Entrada de ' + e.cab + ' sin salida en otro campo (±' + FD_TOLERANCIA_DIAS_YA_CARGADO_ + ' días). Si es una compra, cargala en Compras de hacienda.' });
  });
  return items;
}
// Precio de la tabla "Precios de Valorización" del mes de la fecha, por categoría.
function fdPrecioMes_(categoria, fecha) {
  const cat = fdNorm_(categoria);
  const p = preciosValGet_(fecha);
  const kgK = { ternero: 'ternero', terneros: 'ternero', ternera: 'ternera', terneras: 'ternera', vaquillona: 'vaquillona', 'vaquillona venta': 'vaquillona_venta', novillito: 'novillito', novillo: 'novillo', 'vaca venta': 'vaca_venta' }[cat];
  const cabK = { vaca: 'vaca', toro: 'toro', torito: 'torito', vaquillona: 'vaquillona_cab', 'vaquillona venta': 'vaquillona_venta_cab' }[cat];
  return { kg: kgK ? (Number(p[kgK]) || 0) : 0, cab: cabK ? (Number(p[cabK]) || 0) : 0, mes: p._fecha ? String(p._fecha).slice(0, 7) : '' };
}
// Recategorización o traslado entre actividades distintas = cesión: pide peso y precio.
function fdHacCesionFalta_(it, r, d, o) {
  const a1 = normAct_(r.actividad), a2 = normAct_(d.actividad);
  it.cesion = a1 !== a2 ? { de: r.actividad || '—', a: d.actividad || '—', recriaTerm: a1 === 'recria' && a2 === 'engorde' } : null;
  if (!it.cesion) return { falta: '', texto: '' };
  if (o.tipoPrecio !== 'cab' && o.tipoPrecio !== 'kg') { const pm = fdPrecioMes_(r.categoria, it.fecha); o.tipoPrecio = pm.cab && !pm.kg ? 'cab' : 'kg'; }
  if (o.peso === undefined) o.peso = it.peso || '';
  const peso = Number(o.peso) || 0, precio = Number(o.precio) || 0;
  let falta = '';
  if (!precio) falta = 'Cargá el precio de la cesión ' + it.cesion.de + ' → ' + it.cesion.a + ' (o "Precio del mes").';
  else if (o.tipoPrecio === 'kg' && !peso) falta = 'Con precio por kg hace falta el peso promedio.';
  const total = o.tipoPrecio === 'kg' ? it.cab * peso * precio : it.cab * precio;
  return { falta, texto: precio ? '(' + it.cesion.de + ' → ' + it.cesion.a + ', ' + (o.tipoPrecio === 'kg' ? fn(peso) + ' kg × $ ' + fn(precio) + '/kg' : '$ ' + fn(precio) + '/cab') + ' = $ ' + fn(Math.round(total)) + (it.cesion.recriaTerm ? ', con su egreso de Recría' : '') + ')' : '' };
}
// Destete: machos y hembras, el rodeo de Recría de cada uno, el peso y el precio $/kg.
function fdHacDesteteFalta_(it, r, t, o) {
  if (o.machos === undefined) { o.machos = it.machos || ''; o.hembras = it.hembras || ''; o.pesoM = it.pesoM || it.peso || ''; o.pesoH = it.pesoH || it.peso || ''; }
  // Rodeo de Recría usado la última vez para los terneros de estas madres
  const eqG = k => { const e = (S.cache.fielddata_equivalencias || []).find(x => x.tipo === 'hac_rodeo' && String(x.campo_id) === String(it.campo_id) && String(x.texto) === k); return e && fdHacRodeo_(e.destino_id) ? String(e.destino_id) : ''; };
  if (o.destM === undefined) o.destM = eqG('dest:m:' + r.rodeo_id);
  if (o.destH === undefined) o.destH = eqG('dest:h:' + r.rodeo_id);
  const M = Number(o.machos) || 0, H = Number(o.hembras) || 0;
  let falta = '';
  if (!M && !H) falta = 'Cargá cuántos machos y cuántas hembras se destetaron.';
  else if (M + H !== it.cab) falta = 'Machos + hembras (' + (M + H) + ') no da el total del destete (' + it.cab + ').';
  let total = 0;
  const partes = [];
  [['M', 'machos', M], ['H', 'hembras', H]].forEach(([s, lab, n]) => {
    if (!n) return;
    const dest = o['dest' + s] ? fdHacRodeo_(o['dest' + s]) : null, peso = Number(o['peso' + s]) || 0, precio = Number(o['precio' + s]) || 0;
    if (!falta && !dest) falta = 'Elegí el rodeo de Recría de los ' + lab + '.';
    else if (!falta && !peso) falta = 'Falta el peso de los ' + lab + '.';
    else if (!falta && !precio) falta = 'Falta el precio $/kg de los ' + lab + ' ("Precio del mes").';
    total += n * peso * precio;
    partes.push(n + ' ' + lab + (dest ? ' → ' + dest.nombre + (String(dest.campo_id) !== String(r.campo_id) ? ' (' + fdCampoNombre_(dest.campo_id) + ')' : '') : '') + (peso ? ', ' + fn(peso, 1) + ' kg' : '') + (precio ? ' × $ ' + fn(precio) + '/kg' : ''));
  });
  const stockT = fdStockRodeo_(t.rodeo_id);
  it.avisoStock = stockT < M + H ? 'Hoy "' + t.nombre + '" tiene ' + fn(stockT) + ' terneros: revisá que estén cargadas todas las pariciones (si no alcanza, el sistema no deja grabar el traslado).' : '';
  return { falta, texto: 'Destete de ' + r.nombre + ' (salen de ' + t.nombre + '): ' + partes.join('; ') + (total ? '. Cesión Cría → Recría $ ' + fn(Math.round(total)) : '') + '. Quedan dos registros de destete (machos y hembras), cada uno con su traslado y su precio.' };
}

function fdAnalizarHacienda_() {
  const st = S.fd;
  st.error = '';
  st.desde = fdDesdeValido_('hacienda', st.desde);
  st.hacOpts = st.hacOpts || {};
  const desde = st.desde;
  const huellaEstado = {};
  (S.cache.fielddata_importados || []).forEach(h => { huellaEstado[String(h.huella)] = h; });
  const equivG = {};
  (S.cache.fielddata_equivalencias || []).filter(e => e.tipo === 'hac_rodeo').forEach(e => { equivG['hac|' + e.campo_id + '|' + e.texto] = String(e.destino_id); });

  // 1. Filas fuente
  const fuentes = [];
  const camposCargados = new Set();
  const sinFormato = [];
  st.hacCambiosLote = 0;
  st.archivos.forEach(a => {
    if (!a.campo_id) return;
    // v276 -- el archivo puede traer varias hojas: se usan solo las filas de hacienda
    const filasH = a.filas.filter(f => fdNorm_(f.area) === 'movimientos de hacienda');
    if (!filasH.length) { sinFormato.push(a.nombre); return; }
    camposCargados.add(String(a.campo_id));
    const ocurr = {};
    fdHacPrepararFilas_(filasH).forEach(f => {
      const mov = fdNorm_(f.movimiento);
      if (!f.fecha || f.fecha < desde) return;
      if (mov === 'cambio de lote') { st.hacCambiosLote++; return; }
      if (!FD_HAC_MOVS_[mov]) return;
      const cab = Number(f.cabezas) || 0;
      if (!cab) return;
      const key = fdHacKey_(a.campo_id, f);
      const base = ['fdh', a.campo_id, f.fecha, mov, fdNorm_(f.rodeo), fdNorm_(f.catAnimal), cab, fdNorm_(f.nota), fdNorm_(f.lote)].join('|')
        + (mov === 'traslado' ? '|' + (f.signo < 0 ? 'sale' : 'entra') : '') + (f.recatSoloMas ? '|mas' : '');
      ocurr[base] = (ocurr[base] || 0) + 1;
      fuentes.push({ huella: base + '|' + ocurr[base], campo_id: String(a.campo_id), fecha: f.fecha, mov, cab, peso: Number(f.peso) || 0,
        rodeoFd: f.rodeo, catFd: f.catAnimal, lote: f.lote, nota: f.nota, equivKey: key, signo: f.signo || 1,
        destTipo: f.destTipo || '', destPeso: f.destPeso || 0, recatSoloMas: !!f.recatSoloMas });
      fdHacEquivAsegurar_(st, equivG, a.campo_id, f, key);
    });
  });
  if (sinFormato.length && !camposCargados.size) st.error = 'Los archivos no traen movimientos de hacienda (hace falta la hoja "Movimientos Ganaderos").';
  st.hacSinHoja = sinFormato; // v276 -- se avisa en la sección

  // 2. Items: nacidos muertos (Nacimiento + Muerte) y el resto
  const items = [];
  const usadosF = new Set();
  const nacs = fuentes.filter(f => f.mov === 'nacimiento');
  const muertes = fuentes.filter(f => f.mov === 'muerte' && /terner/.test(fdNorm_(f.catFd)));
  nacs.forEach(n => {
    const m = muertes.find(m => !usadosF.has(m) && m.campo_id === n.campo_id && m.fecha === n.fecha && m.equivKey === n.equivKey && m.cab === n.cab
      && /muert/.test(fdNorm_(n.nota))); // la nota del NACIMIENTO dice muerto (si solo lo dice la muerte, puede ser un ternero de días)
    if (!m) return;
    usadosF.add(n); usadosF.add(m);
    const notas = fdNorm_(n.nota) + ' ' + fdNorm_(m.nota);
    items.push({ clase: 'nacido_muerto', fecha: n.fecha, campo_id: n.campo_id, cab: n.cab, peso: 0, equivKey: n.equivKey, fuentes: [n, m],
      mellizos: /mellizo/.test(notas) && n.cab >= 2 ? Math.floor(n.cab / 2) : 0 });
  });
  // v276 -- Destetes (con las recategorizaciones Terneros/as -> Terneros / Terneras
  // que los acompañan) y traslados entre campos (salida en un archivo, entrada en otro)
  fdHacArmarDestetes_(fuentes, usadosF).forEach(it => items.push(it));
  fdHacArmarTraslados_(fuentes, usadosF, camposCargados).forEach(it => items.push(it));
  fuentes.forEach(f => {
    if (usadosF.has(f)) return;
    const clase = f.mov === 'nacimiento' ? 'paricion' : f.mov === 'muerte' ? (/terner/.test(fdNorm_(f.catFd)) ? 'muerte_ternero' : 'muerte')
      : f.mov === 'aborto' ? 'aborto' : f.mov === 'venta' ? 'venta' : 'recat';
    const it = { clase, fecha: f.fecha, campo_id: f.campo_id, cab: f.cab, peso: f.peso, equivKey: f.equivKey, fuentes: [f] };
    if (clase === 'recat') {
      it.destTipo = f.destTipo; it.destKey = f.destTipo ? 'hac|' + f.campo_id + '|d:' + fdNorm_(f.destTipo) : '';
      if (f.recatSoloMas) it.revisarTxt = 'Recategorización de +' + f.cab + ' ' + f.catFd + ' sin la fila de salida (−) correspondiente. Revisala en Fielddata.';
    }
    items.push(it);
  });

  // 3. Registros del sistema (de los campos de los archivos subidos). Se
  // miran desde 3 días antes del corte (fechas corridas); "algo cerca" y
  // "solo en el sistema", solo desde el corte.
  const enCampos = id => camposCargados.has(fdHacCampoDeRodeo_(id));
  const minFecha = d => String(d || '') >= desde || fdDias_(desde, String(d || '1900-01-01')) <= FD_TOLERANCIA_DIAS_CASI_IGUAL_;
  const sis = { pariciones: [], mortandad: [], abortos: [], ventas: [], movimientos: [], destetes: [] };
  // v276 -- Destetes del sistema (por rodeo madre y fecha; un destete puede estar en dos registros: machos y hembras)
  const deG = {};
  (S.cache.destetes || []).forEach(d => { if (!enCampos(d.rodeo_id) || !minFecha(d.fecha)) return; const k = d.rodeo_id + '|' + d.fecha; (deG[k] = deG[k] || { ent: 'destetes', ids: [], fecha: String(d.fecha || ''), rodeo: String(d.rodeo_id), qty: 0 }); deG[k].ids.push(String(d.destete_id)); deG[k].qty += Number(d.total) || 0; });
  Object.values(deG).forEach(g => { g.id = g.ids.join(','); g.desc = 'Destete ' + g.qty; sis.destetes.push(g); });
  (S.cache.pariciones || []).forEach(p => { if (enCampos(p.rodeo_id) && minFecha(p.fecha)) sis.pariciones.push({ ent: 'pariciones', id: String(p.paricion_id), fecha: String(p.fecha || ''), rodeo: String(p.rodeo_id), qty: (Number(p.nacidos_vivos) || 0) + (Number(p.nacidos_muertos) || 0),
    desc: 'Parición ' + (Number(p.nacidos_vivos) || 0) + ' vivos' + (Number(p.nacidos_muertos) ? ' / ' + p.nacidos_muertos + ' muertos' : '') }); });
  (S.cache.mortandad || []).forEach(m => { if (/\[pid:\d+\]/.test(String(m.observacion || ''))) return; if (enCampos(m.rodeo_id) && minFecha(m.fecha)) sis.mortandad.push({ ent: 'mortandad', id: String(m.mortandad_id), fecha: String(m.fecha || ''), rodeo: String(m.rodeo_id), qty: Number(m.cantidad) || 1,
    desc: 'Mortandad ' + (Number(m.cantidad) || 1) + (m.causa ? ' (' + m.causa + ')' : '') }); });
  const abG = {};
  (S.cache.abortos || []).forEach(a => { if (!enCampos(a.rodeo_id) || !minFecha(a.fecha)) return; const k = a.rodeo_id + '|' + a.fecha; (abG[k] = abG[k] || { ent: 'abortos', ids: [], fecha: String(a.fecha || ''), rodeo: String(a.rodeo_id), qty: 0 }); abG[k].ids.push(String(a.aborto_id)); abG[k].qty++; });
  Object.values(abG).forEach(g => { g.id = g.ids.join(','); g.desc = 'Aborto' + (g.qty > 1 ? 's ' + g.qty : ''); sis.abortos.push(g); });
  (S.cache.ventas || []).forEach(v => { if (enCampos(v.rodeo_id) && minFecha(v.fecha_salida)) sis.ventas.push({ ent: 'ventas', id: String(v.venta_id), fecha: String(v.fecha_salida || ''), rodeo: String(v.rodeo_id), qty: Number(v.cant_animales) || 0,
    desc: 'Venta ' + (Number(v.cant_animales) || 0) + (v.comprador ? ' a ' + v.comprador : '') }); });
  (S.cache.movimientos || []).forEach(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return;
    if (/\[abid:\d+\]/.test(String(m.observaciones || ''))) return;
    if (/\[deid:\d+\]/.test(String(m.observaciones || ''))) return; // v276 -- van con su Destete
    if (enCampos(m.rodeo_origen_id) && minFecha(m.fecha)) sis.movimientos.push({ ent: 'movimientos', id: String(m.movimiento_id), fecha: String(m.fecha || ''), rodeo: String(m.rodeo_origen_id), qty: Number(m.cantidad) || 0,
      desc: 'Traslado ' + (Number(m.cantidad) || 0) + ' → ' + fdRodeoNombre_(m.rodeo_destino_id) });
  });
  const entDeClase = { paricion: 'pariciones', nacido_muerto: 'pariciones', muerte_ternero: 'mortandad', muerte: 'mortandad', aborto: 'abortos', venta: 'ventas', recat: 'movimientos', traslado_campo: 'movimientos', destete: 'destetes' };
  const usados = new Set();
  const rid = it => { const e = st.equiv[it.equivKey]; return e && e.rodeo_id ? String(e.rodeo_id) : ''; };
  const rodeosOk = it => {
    const r = rid(it); if (!r) return [];
    if (it.clase === 'muerte_ternero') { const t = fdHacRodeoTerneros_(r); return t ? [String(t.rodeo_id), r] : [r]; }
    return [r];
  };
  const descSis = s => fd(s.fecha) + ' ' + s.desc + ' en ' + fdRodeoNombre_(s.rodeo);

  // 4. Estado
  items.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const porResolver = [];
  items.forEach(it => {
    it.huellas = it.fuentes.map(f => f.huella);
    it.id = it.huellas.join('##');
    it.nota = it.fuentes.map(f => f.nota || '—').join(' / ');
    it.entidad = entDeClase[it.clase];
    const h = it.huellas.map(x => huellaEstado[x]).find(Boolean);
    if (h) {
      it.estado = h.estado === 'grabado' ? 'importado' : (h.estado === 'ya_cargado' ? 'ya_cargado' : 'descartado');
      it.motivo = h.estado === 'grabado' ? 'Grabado por el importador' + (h.registro_id ? ' (id ' + h.registro_id + ')' : '') + '.' : (h.estado === 'ya_cargado' ? 'Ya estaba en el sistema.' : 'Descartado.');
      it.conHuella = true;
      if (h.registro_id) String(h.registro_id).split(',').forEach(x => usados.add(it.entidad + '|' + x));
      return;
    }
    porResolver.push(it);
  });
  // v277 -- Lo que quedó "Ya cargado" o grabado en una importación anterior sin
  // registro_id (o con un id que ya no está) igual tiene que usar el registro del
  // sistema que le corresponde, para no aparecer en "Solo en el sistema".
  items.filter(it => it.conHuella && it.estado !== 'descartado').forEach(it => {
    const ids = [];
    it.huellas.forEach(x => { const h = huellaEstado[x]; if (h && h.registro_id) String(h.registro_id).split(',').forEach(y => ids.push(String(y).trim())); });
    if (ids.some(y => (sis[it.entidad] || []).some(s => s.id === y || String(s.id).split(',').includes(y)))) return;
    const ok = rodeosOk(it);
    let mejor = null, mejorSc = -99;
    (sis[it.entidad] || []).forEach(s => {
      if (usados.has(s.ent + '|' + s.id) || s.qty !== it.cab) return;
      const d = Math.abs(fdDias_(s.fecha, it.fecha));
      if (d > FD_TOLERANCIA_DIAS_CASI_IGUAL_) return;
      const mismoRodeo = ok.includes(s.rodeo);
      if (!mismoRodeo && fdHacCampoDeRodeo_(s.rodeo) !== it.campo_id) return;
      const sc = (mismoRodeo ? 10 : 0) - d;
      if (sc > mejorSc) { mejor = s; mejorSc = sc; }
    });
    if (mejor) usados.add(mejor.ent + '|' + mejor.id);
  });
  const lista = it => sis[it.entidad].filter(s => !usados.has(s.ent + '|' + s.id));
  // A. Igual: misma fecha, rodeo y cabezas
  porResolver.forEach(it => {
    const ok = rodeosOk(it); if (!ok.length) return;
    const s = lista(it).find(s => s.fecha === it.fecha && ok.includes(s.rodeo) && s.qty === it.cab);
    if (!s) return;
    usados.add(s.ent + '|' + s.id);
    it.estado = 'ya_cargado'; it.registroId = s.id; it.motivo = 'En el sistema: ' + descSis(s) + '.';
  });
  // B. Casi igual: mismas cabezas, hasta 3 días, mismo rodeo o mismo campo
  porResolver.filter(it => !it.estado).forEach(it => {
    const ok = rodeosOk(it);
    let mejor = null, mejorSc = -99;
    lista(it).forEach(s => {
      if (s.qty !== it.cab) return;
      const d = Math.abs(fdDias_(s.fecha, it.fecha));
      if (d > FD_TOLERANCIA_DIAS_CASI_IGUAL_) return;
      const mismoRodeo = ok.includes(s.rodeo);
      if (!mismoRodeo && fdHacCampoDeRodeo_(s.rodeo) !== it.campo_id) return;
      const sc = (mismoRodeo ? 10 : 0) - d;
      if (sc > mejorSc) { mejor = s; mejorSc = sc; }
    });
    if (!mejor) return;
    usados.add(mejor.ent + '|' + mejor.id);
    const d = Math.abs(fdDias_(mejor.fecha, it.fecha));
    const difs = [];
    if (d) difs.push(d + (d === 1 ? ' día' : ' días') + ' de diferencia');
    if (!ok.length) difs.push('falta confirmar el rodeo');
    else if (!ok.includes(mejor.rodeo)) difs.push('distinto rodeo (Fielddata: ' + fdRodeoNombre_(ok[0]) + ')');
    it.estado = 'posible_dup'; it.registroId = mejor.id;
    it.motivo = '¿Ya cargado? En el sistema: ' + descSis(mejor) + (difs.length ? ' — ' + difs.join(', ') : '') + '.';
  });
  // C. Algo cerca del mismo rodeo (o campo) sin cruzar, desde el corte, ±15 días
  porResolver.filter(it => !it.estado).forEach(it => {
    const ok = rodeosOk(it);
    const cerca = lista(it).filter(s => s.fecha >= desde && (ok.length ? ok.includes(s.rodeo) : fdHacCampoDeRodeo_(s.rodeo) === it.campo_id)
      && Math.abs(fdDias_(s.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_CERCA_)
      .sort((a, b) => Math.abs(fdDias_(a.fecha, it.fecha)) - Math.abs(fdDias_(b.fecha, it.fecha)));
    if (!cerca.length) return;
    it.estado = 'posible_dup'; it.registroId = '';
    it.motivo = '¿Cargado con otra fecha o cantidad? El sistema tiene sin cruzar: ' + cerca.slice(0, 4).map(descSis).join('; ') + (cerca.length > 4 ? ' y ' + (cerca.length - 4) + ' más' : '') + '.';
  });
  // 5. Lo que queda (y las "¿Ya cargado?"): qué se grabaría y qué falta
  porResolver.filter(it => !it.estado || it.estado === 'posible_dup').forEach(it => {
    const dup = it.estado === 'posible_dup';
    const e = st.equiv[it.equivKey];
    const o = st.hacOpts[it.id] || (st.hacOpts[it.id] = {});
    const r = e && e.rodeo_id ? fdHacRodeo_(e.rodeo_id) : null;
    let falta = '', bloqueo = '', texto = '';
    if (!r) falta = 'Falta el rodeo (panel 2).';
    else if (!e.confirmado) falta = 'Falta confirmar el rodeo (panel 2).';
    if (!campanaDeFecha_(it.fecha)) bloqueo = 'La fecha no cae en ninguna campaña del catálogo.';
    if (it.revisarTxt) bloqueo = bloqueo || it.revisarTxt; // v276
    if (r) {
      if (it.clase === 'paricion') texto = 'Parición en ' + r.nombre + ': ' + it.cab + ' vivos.';
      else if (it.clase === 'nacido_muerto') texto = 'Parición en ' + r.nombre + ': ' + it.cab + ' nacido(s) muerto(s)' + (it.mellizos ? ', ' + it.mellizos + ' vaca(s) con mellizos' : '') + '.';
      else if (it.clase === 'muerte_ternero') { const t = fdHacRodeoTerneros_(r.rodeo_id); if (!t) bloqueo = bloqueo || 'No encuentro el rodeo "Terneros (' + r.nombre + ')" en ' + fdCampoNombre_(it.campo_id) + '.'; else texto = 'Mortandad en ' + t.nombre + '.'; }
      else if (it.clase === 'muerte') { texto = 'Mortandad en ' + r.nombre + '.'; it.pideParido = fdHacEsVaca_(r); if (it.pideParido && !o.parido) falta = falta || 'Indicá si ya había parido.'; }
      else if (it.clase === 'aborto') bloqueo = bloqueo || 'Los abortos no se graban desde acá: cargalo en Abortos (ahí decidís si va a Vacas Venta). Después volvé a Analizar.';
      else if (it.clase === 'venta') texto = 'Venta de ' + r.nombre + ', sin precio (sale de la liquidación).';
      else if (it.clase === 'recat') {
        it.pideDestino = true;
        if (it.revisarTxt) bloqueo = bloqueo || it.revisarTxt;
        // v276 -- el formato nuevo trae la categoría destino: se propone el rodeo usado la última vez para esa categoría
        if (!o.destino && o.destino !== '') {
          const eqD = it.destKey && equivG[it.destKey];
          const vv = eqD ? fdHacRodeo_(eqD) : (fdHacEsVaca_(r) && (!it.destTipo || /venta/.test(fdNorm_(it.destTipo))) ? rodeosPorCampo(it.campo_id).find(x => ['vaca venta', 'vacas venta'].includes(fdNorm_(x.categoria))) : null);
          o.destino = vv ? String(vv.rodeo_id) : (it.destTipo ? fdSugerirRodeo_(it.campo_id, it.destTipo) : '');
        }
        const d = o.destino ? fdHacRodeo_(o.destino) : null;
        it.pideMotivo = fdHacEsVaca_(r) && !!d && !fdHacEsVaca_(d);
        if (it.pideMotivo && !o.motivo) o.motivo = /no presentan|sin terner/.test(fdNorm_(it.nota)) ? 'posible aborto no detectado' : '';
        if (!d) falta = falta || 'Elegí el rodeo destino' + (it.destTipo ? ' (en Fielddata: ' + it.destTipo + ').' : ' (Fielddata no lo trae).');
        else if (String(d.rodeo_id) === String(r.rodeo_id)) falta = falta || 'El destino es el mismo rodeo: no hay nada que grabar (descartala).';
        else {
          if (it.pideMotivo && !o.motivo) falta = falta || 'Elegí el motivo de la salida de las vacas.';
          const ces = fdHacCesionFalta_(it, r, d, o);
          falta = falta || ces.falta;
          texto = (it.cesion ? 'Cesión ' : 'Traslado ') + r.nombre + ' → ' + d.nombre + (ces.texto ? ' ' + ces.texto : '') + '.';
        }
      }
      else if (it.clase === 'traslado_campo') {
        if (it.revisarTxt) bloqueo = bloqueo || it.revisarTxt;
        else {
          const eD = st.equiv[it.equivKeyDest];
          const d = eD && eD.rodeo_id ? fdHacRodeo_(eD.rodeo_id) : null;
          // Terneros trasladados después de un destete: en el sistema el destete ya los dejó en su rodeo de Recría
          const deAntes = items.find(x => x.clase === 'destete' && x.campo_id === it.campo_id && fdDias_(it.fecha, x.fecha) >= 0 && fdDias_(it.fecha, x.fecha) <= 30);
          if (deAntes && /^terner[oa]s?$/.test(fdNorm_(it.fuentes[0].catFd))) it.aviso = [it.aviso, 'Puede ser el traslado de los terneros del destete del ' + fd(deAntes.fecha) + ': en el sistema el destete ya los deja en su rodeo de Recría (aunque sea de otro campo). Si es así, descartalo.'].filter(Boolean).join(' ');
          if (!d) falta = falta || 'Falta el rodeo de llegada en ' + fdCampoNombre_(it.campoDestino) + ' (panel 2).';
          else if (!eD.confirmado) falta = falta || 'Falta confirmar el rodeo de llegada (panel 2).';
          else if (String(d.rodeo_id) === String(r.rodeo_id)) falta = falta || 'Salida y llegada son el mismo rodeo: no hay nada que grabar (descartala).';
          else {
            const ces = fdHacCesionFalta_(it, r, d, o);
            falta = falta || ces.falta;
            texto = (it.cesion ? 'Cesión ' : 'Traslado ') + r.nombre + ' (' + fdCampoNombre_(r.campo_id) + ') → ' + d.nombre + ' (' + fdCampoNombre_(d.campo_id) + ')' + (ces.texto ? ' ' + ces.texto : '') + '.';
          }
        }
      }
      else if (it.clase === 'destete') {
        const t = fdHacRodeoTerneros_(r.rodeo_id);
        if (!fdHacEsVaca_(r)) falta = falta || 'El rodeo de un destete es el de las MADRES (panel 2).';
        else if (!t) bloqueo = bloqueo || 'No encuentro el rodeo "Terneros (' + r.nombre + ')" en ' + fdCampoNombre_(r.campo_id) + '.';
        else {
          const de = fdHacDesteteFalta_(it, r, t, o);
          falta = falta || de.falta;
          texto = de.texto;
        }
      }
    }
    it.grabable = !falta && !bloqueo;
    const avisos = [it.aviso, it.avisoStock].filter(Boolean).join(' '); // v276
    if (dup) { if (bloqueo || falta) it.motivo += ' ' + (bloqueo || falta); return; }
    if (bloqueo) { it.estado = 'revisar'; it.motivo = bloqueo; return; }
    if (falta) { it.estado = 'pendiente'; it.motivo = falta + (texto ? ' Se grabaría: ' + texto : '') + (avisos ? ' ⚠ ' + avisos : ''); return; }
    it.estado = 'nuevo'; it.motivo = 'Se graba: ' + texto + (avisos ? ' ⚠ ' + avisos : '');
  });
  // 6. Solo en el sistema (desde la fecha de corte)
  st.hacSolo = [];
  Object.keys(sis).forEach(k => sis[k].forEach(s => { if (!usados.has(s.ent + '|' + s.id) && s.fecha >= desde) st.hacSolo.push(s); }));
  st.hacSolo.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const prevSel = st.sel || {};
  st.sel = {};
  items.forEach(it => {
    if (it.estado === 'nuevo') st.sel[it.id] = prevSel[it.id] !== undefined ? prevSel[it.id] : true;
    else if (prevSel[it.id] && ['pendiente', 'revisar', 'posible_dup'].includes(it.estado)) st.sel[it.id] = true;
  });
  st.items = items;
}

// v276 -- Controles de cada fila de hacienda: destino de la recategorización,
// motivo, si ya había parido, datos de la cesión y del destete.
function fdHacRodeoActivo_(r) { return String(r.activo == null ? 'TRUE' : r.activo).toUpperCase() !== 'FALSE'; }
function fdHacExtrasHtml_(it, e, o) {
  const id = fdEsc_(it.id);
  const r = e && e.rodeo_id ? fdHacRodeo_(e.rodeo_id) : null;
  const inp = (k, ph, w) => `<input type="number" step="any" min="0" class="fd-hac-in" data-id="${id}" data-k="${k}" value="${fdEsc_(o[k] == null ? '' : o[k])}" placeholder="${ph}" style="width:${w || 78}px;padding:3px 5px">`;
  let x = '';
  if (it.pideDestino) {
    x += `<div style="margin-top:4px">→ <select class="fd-hac-dest" data-id="${id}"><option value="">— Destino${it.destTipo ? ' (' + fdEsc_(it.destTipo) + ')' : ''} —</option>${rodeosPorCampo(it.campo_id).filter(z => (!r || String(z.rodeo_id) !== String(r.rodeo_id)) && (fdHacRodeoActivo_(z) || String(z.rodeo_id) === String(o.destino))).map(z => `<option value="${z.rodeo_id}" ${String(z.rodeo_id) === String(o.destino) ? 'selected' : ''}>${fdEsc_(z.nombre)}</option>`).join('')}</select></div>`;
    if (it.pideMotivo) x += `<div style="margin-top:4px"><select class="fd-hac-mot" data-id="${id}"><option value="">— Motivo —</option>${FD_HAC_MOTIVOS_.map(m => `<option value="${fdEsc_(m[0])}" ${o.motivo === m[0] ? 'selected' : ''}>${fdEsc_(m[1])}</option>`).join('')}</select></div>`;
  }
  if (it.pideParido) x += `<div style="margin-top:4px"><select class="fd-hac-par" data-id="${id}"><option value="">— ¿Ya había parido? —</option><option value="no" ${o.parido === 'no' ? 'selected' : ''}>No (preñada / sin parir)</option><option value="Sí" ${o.parido === 'Sí' ? 'selected' : ''}>Sí, ya había parido</option></select></div>`;
  if (it.cesion) {
    x += `<div style="margin-top:6px;padding:6px 8px;border:1px dashed var(--border);border-radius:6px;font-size:12px">
      <div style="font-weight:600;margin-bottom:4px">Cesión ${fdEsc_(it.cesion.de)} → ${fdEsc_(it.cesion.a)}</div>
      ${inp('peso', 'kg prom.')} kg &nbsp;<select class="fd-hac-sel" data-id="${id}" data-k="tipoPrecio"><option value="kg" ${o.tipoPrecio !== 'cab' ? 'selected' : ''}>$/kg</option><option value="cab" ${o.tipoPrecio === 'cab' ? 'selected' : ''}>$/cabeza</option></select> ${inp('precio', 'precio', 90)}
      <button type="button" class="btn btn-ghost btn-sm fd-hac-pmes" data-id="${id}" style="font-size:11px;padding:2px 7px">💲 Precio del mes</button></div>`;
  }
  if (it.clase === 'destete' && r && fdHacEsVaca_(r)) {
    const recrias = rodeosTodos().filter(z => normAct_(z.actividad) === 'recria' && (fdHacRodeoActivo_(z) || String(z.rodeo_id) === String(o.destM) || String(z.rodeo_id) === String(o.destH)))
      .sort((a, b) => fdCampoNombre_(a.campo_id).localeCompare(fdCampoNombre_(b.campo_id)) || String(a.nombre).localeCompare(String(b.nombre)));
    const sel = k => `<select class="fd-hac-sel" data-id="${id}" data-k="${k}" style="max-width:190px"><option value="">— Rodeo de Recría —</option>${recrias.map(z => `<option value="${z.rodeo_id}" ${String(z.rodeo_id) === String(o[k]) ? 'selected' : ''}>${fdEsc_(z.nombre)} — ${fdEsc_(fdCampoNombre_(z.campo_id))}</option>`).join('')}</select>`;
    x += `<div style="margin-top:6px;padding:6px 8px;border:1px dashed var(--border);border-radius:6px;font-size:12px;line-height:2">
      <div><b>Machos</b> ${inp('machos', 'cab.', 60)} · ${inp('pesoM', 'kg', 60)} kg → ${sel('destM')} · $/kg ${inp('precioM', '$/kg', 80)}</div>
      <div><b>Hembras</b> ${inp('hembras', 'cab.', 60)} · ${inp('pesoH', 'kg', 60)} kg → ${sel('destH')} · $/kg ${inp('precioH', '$/kg', 80)}</div>
      <button type="button" class="btn btn-ghost btn-sm fd-hac-pmes" data-id="${id}" style="font-size:11px;padding:2px 7px">💲 Precio del mes (ternero / ternera)</button>
      ${it.sexoDe ? `<span style="color:var(--text3);font-size:11px"> Machos, hembras y pesos según ${fdEsc_(it.sexoDe)}.</span>` : ''}</div>`;
  }
  return x;
}
// Botón "Precio del mes": toma la tabla Precios de Valorización del mes del movimiento.
function fdHacPrecioMesClick_(itemId) {
  const st = S.fd;
  const it = (st.items || []).find(x => x.id === itemId); if (!it) return;
  const o = st.hacOpts[itemId] || (st.hacOpts[itemId] = {});
  const e = st.equiv[it.equivKey];
  const r = e && e.rodeo_id ? fdHacRodeo_(e.rodeo_id) : null;
  if (it.clase === 'destete') {
    const m = fdPrecioMes_('ternero', it.fecha), h = fdPrecioMes_('ternera', it.fecha);
    if (!m.kg && !h.kg) { toast('No hay precio de ternero / ternera en Precios de Valorización para ' + fd(it.fecha) + '.', 'err'); return; }
    if (m.kg) o.precioM = m.kg; if (h.kg) o.precioH = h.kg;
    toast('Precio de Valorización de ' + (m.mes || h.mes) + (String(m.mes || h.mes) !== it.fecha.slice(0, 7) ? ' (no hay del ' + it.fecha.slice(5, 7) + '/' + it.fecha.slice(0, 4) + ': es el último anterior)' : '') + '. Revisalo antes de grabar.', 'ok');
  } else {
    if (!r) return;
    const pm = fdPrecioMes_(r.categoria, it.fecha);
    const v = o.tipoPrecio === 'cab' ? pm.cab : pm.kg;
    if (!v) { toast('No hay precio ' + (o.tipoPrecio === 'cab' ? 'por cabeza' : 'por kg') + ' para "' + (r.categoria || '—') + '" en Precios de Valorización para ' + fd(it.fecha) + '.', 'err'); return; }
    o.precio = v;
    toast('Precio de Valorización de ' + pm.mes + (pm.mes !== it.fecha.slice(0, 7) ? ' (no hay del mes: es el último anterior)' : '') + '. Revisalo antes de grabar.', 'ok');
  }
  fdAnalizarTodo_(); render();
}

function fdBuildHacienda_(st) {
  let h = '';
  // 2. Rodeos: con qué movimientos se usa cada uno
  const usos = {};
  st.items.filter(it => !it.conHuella && !['ya_cargado', 'descartado', 'importado'].includes(it.estado)).forEach(it => { [it.equivKey, it.equivKeyDest].filter(Boolean).forEach(k => { (usos[k] = usos[k] || []).push(it); }); });
  const keys = Object.keys(usos).filter(k => st.equiv[k]).sort((a, b) => {
    const ea = st.equiv[a], eb = st.equiv[b];
    return (ea.confirmado === eb.confirmado ? 0 : ea.confirmado ? 1 : -1) || fdCampoNombre_(ea.campo_id).localeCompare(fdCampoNombre_(eb.campo_id)) || ea.notaOriginal.localeCompare(eb.notaOriginal);
  });
  const sinConfirmar = keys.filter(k => !st.equiv[k].confirmado).length;
  const sugeridas = keys.filter(k => !st.equiv[k].confirmado && st.equiv[k].rodeo_id).length;
  st.equivVisibles = keys; // v276 -- "Confirmar los sugeridos" solo toca los de esta sección
  if (keys.length) h += `<div class="panel"><div class="panel-title">2. Rodeo del sistema según Fielddata <span class="pill ${sinConfirmar ? 'pill-gold' : 'pill-green'}">${sinConfirmar ? sinConfirmar + ' sin confirmar' : 'todos confirmados'}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Cada rodeo (o categoría, cuando Fielddata no trae rodeo) se confirma una vez por campo y queda guardado para las próximas veces. En los terneros es el rodeo de la madre. Las filas confirmadas pasan al final de la tabla.</p>
    ${sugeridas ? `<button class="btn btn-secondary btn-sm" id="fd-confirmar-sugeridas" style="margin-bottom:8px">Confirmar los ${sugeridas} sugeridos</button>` : ''}
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th>Campo</th><th>En Fielddata</th><th>Movimientos</th><th>Rodeo del sistema</th><th>Estado</th><th></th></tr></thead><tbody>` +
    keys.map(k => {
      const e = st.equiv[k];
      const us = usos[k];
      const movs = us.slice(0, 4).map(it => FD_HAC_CLASE_LABEL_[it.clase] + ' ' + fn(it.cab) + ' — ' + fd(it.fecha).slice(0, 5)).join('<br>') + (us.length > 4 ? '<br>y ' + (us.length - 4) + ' más' : '');
      const opts = rodeosPorCampo(e.campo_id).map(r => `<option value="${r.rodeo_id}" ${String(r.rodeo_id) === String(e.rodeo_id) ? 'selected' : ''}>${fdEsc_(r.nombre)}</option>`).join('');
      const estado = e.confirmado ? `<span class="pill pill-green">${e.origen === 'guardado' ? 'Guardado' : 'Confirmado'}</span>` : (e.rodeo_id ? '<span class="pill pill-gold">Sugerido</span>' : '<span class="pill pill-red">Sin asignar</span>');
      return `<tr><td>${fdEsc_(fdCampoNombre_(e.campo_id))}</td><td style="white-space:normal">${fdEsc_(e.notaOriginal)}</td><td style="font-size:12px;white-space:nowrap">${movs}</td>
        <td><select class="fd-equiv-sel" data-k="${fdEsc_(k)}"><option value="">— Elegí —</option>${opts}</select></td><td>${estado}</td>
        <td>${!e.confirmado && e.rodeo_id ? `<button class="btn btn-secondary btn-sm fd-equiv-ok" data-k="${fdEsc_(k)}">Confirmar</button>` : ''}</td></tr>`;
    }).join('') + `</tbody></table></div></div>`;
  // 3. Movimientos
  const cuenta = {};
  st.items.forEach(it => { cuenta[it.estado] = (cuenta[it.estado] || 0) + 1; });
  const filtros = { pendientes: 'Para resolver (nuevos, ¿ya cargado?, falta algo, no se graba desde acá)', todos: 'Todos', nuevo: 'Nuevos', posible_dup: '¿Ya cargado?', pendiente: 'Falta algo', revisar: 'No se graba desde acá', ya_cargado: 'Ya cargados', importado: 'Importados', descartado: 'Descartados' };
  if (!filtros[st.filtro]) st.filtro = 'pendientes';
  const visibles = st.items.filter(it => st.filtro === 'todos' ? true : st.filtro === 'pendientes' ? ['nuevo', 'pendiente', 'revisar', 'posible_dup'].includes(it.estado) : it.estado === st.filtro);
  const porClase = {};
  st.items.forEach(it => { porClase[it.clase] = (porClase[it.clase] || 0) + it.cab; });
  const selGrabar = st.items.filter(it => st.sel[it.id] && it.estado === 'nuevo').length;
  const selDescartar = st.items.filter(it => st.sel[it.id] && ['nuevo', 'pendiente', 'revisar'].includes(it.estado)).length;
  const selDupYa = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup').length;
  const selDupNuevo = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup' && it.grabable).length;
  const yaSinHuella = st.items.filter(it => it.estado === 'ya_cargado' && !it.conHuella && it.registroId).length;
  const pill = e => e === 'pendiente' ? '<span class="pill pill-gold">Falta algo</span>' : e === 'revisar' ? '<span class="pill pill-red">No se graba acá</span>' : e === 'posible_dup' ? '<span class="pill pill-red">¿Ya cargado?</span>' : fdEstadoPill_(e);
  h += `<div class="panel"><div class="panel-title">3. Movimientos de hacienda</div>
    <div style="font-size:12.5px;color:var(--text2);margin-bottom:8px">Desde el ${fd(st.desde)}. Cabezas en Fielddata: ${Object.keys(FD_HAC_CLASE_LABEL_).filter(k => porClase[k]).map(k => FD_HAC_CLASE_LABEL_[k] + ' ' + fn(porClase[k])).join(' · ') || '—'}${st.hacCambiosLote ? ' · ' + st.hacCambiosLote + ' cambios de lote ignorados (no son stock)' : ''}.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${['nuevo', 'posible_dup', 'pendiente', 'revisar', 'ya_cargado', 'importado', 'descartado'].map(e => cuenta[e] ? pill(e).replace('</span>', ': ' + cuenta[e] + '</span>') : '').join('')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <select id="fd-filtro">${Object.keys(filtros).map(k => `<option value="${k}" ${st.filtro === k ? 'selected' : ''}>${filtros[k]}</option>`).join('')}</select>
      <button class="btn btn-primary" id="fd-grabar" ${selGrabar && !st.grabando ? '' : 'disabled'}>${st.grabando ? 'Grabando…' : 'Grabar seleccionados (' + selGrabar + ')'}</button>
      <button class="btn btn-secondary" id="fd-descartar" ${selDescartar && !st.grabando ? '' : 'disabled'}>Descartar seleccionados (${selDescartar})</button>
      ${cuenta.posible_dup ? `<button class="btn btn-secondary" id="fd-dup-ya" ${selDupYa && !st.grabando ? '' : 'disabled'}>Ya cargado (${selDupYa})</button><button class="btn btn-secondary" id="fd-dup-nuevo" ${selDupNuevo && !st.grabando ? '' : 'disabled'}>Grabar como nuevo (${selDupNuevo})</button>` : ''}
    </div>
    ${yaSinHuella ? `<p style="font-size:12px;color:var(--text3);margin:0 0 8px">Al grabar, los ${yaSinHuella} "Ya cargado" quedan anotados para no volver a ofrecerlos.</p>` : ''}
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th class="tc"><input type="checkbox" id="fd-sel-todos"></th><th>Estado</th><th>Fecha</th><th>Campo</th><th>Movimiento</th><th>Rodeo</th><th class="tc">Cabezas</th><th class="tc">Kg</th><th>Nota en Fielddata</th><th>Observación</th></tr></thead><tbody>` +
    (visibles.length ? visibles.map(it => {
      const e = st.equiv[it.equivKey];
      const o = (st.hacOpts && st.hacOpts[it.id]) || {};
      const sel = ['nuevo', 'pendiente', 'revisar', 'posible_dup'].includes(it.estado);
      const extra = sel ? fdHacExtrasHtml_(it, e, o) : '';
      return `<tr><td class="tc">${sel ? `<input type="checkbox" class="fd-sel" data-id="${fdEsc_(it.id)}" ${st.sel[it.id] ? 'checked' : ''}>` : ''}</td>
        <td>${pill(it.estado)}</td><td>${fd(it.fecha)}</td><td>${fdEsc_(fdCampoNombre_(it.campo_id))}</td><td>${FD_HAC_CLASE_LABEL_[it.clase]}</td>
        <td>${e && e.rodeo_id ? fdEsc_(fdRodeoNombre_(e.rodeo_id)) : '<i>' + fdEsc_(e ? e.notaOriginal : '—') + '</i>'}${it.clase === 'traslado_campo' && it.equivKeyDest ? ' → ' + (st.equiv[it.equivKeyDest] && st.equiv[it.equivKeyDest].rodeo_id ? fdEsc_(fdRodeoNombre_(st.equiv[it.equivKeyDest].rodeo_id)) + ' (' + fdEsc_(fdCampoNombre_(it.campoDestino)) + ')' : '<i>' + fdEsc_(fdCampoNombre_(it.campoDestino)) + ': ' + fdEsc_(st.equiv[it.equivKeyDest] ? st.equiv[it.equivKeyDest].notaOriginal : '') + '</i>') : ''}${extra}</td><td class="tc">${fn(it.cab)}</td><td class="tc">${it.peso ? fn(it.peso) : '—'}</td>
        <td style="white-space:normal;max-width:240px">${fdEsc_(it.nota)}</td>
        <td style="white-space:normal;min-width:240px;max-width:340px;font-size:12px;color:var(--text2)">${fdEsc_(it.motivo || '')}</td></tr>`;
    }).join('') : `<tr><td colspan="10" style="color:var(--text3)">No hay filas con este filtro.</td></tr>`) + `</tbody></table></div></div>`;
  // 4. Solo en el sistema
  const solo = st.hacSolo || [];
  h += `<div class="panel"><div class="panel-title">4. Solo en el sistema <span class="pill ${solo.length ? 'pill-gold' : 'pill-green'}">${solo.length ? solo.length + ' registros' : 'ninguno'}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Pariciones, mortandad, abortos, ventas y traslados del sistema, desde el ${fd(st.desde)} y en los campos de los archivos, que no coinciden con ninguna fila de Fielddata. No se cambia nada desde acá. Los traslados incluyen todos (también cesiones, destetes o pasajes entre campos).</p>` +
    (solo.length ? `<div style="overflow-x:auto"><table class="dt"><thead><tr><th>Fecha</th><th>Campo</th><th>Registro</th><th>Rodeo</th><th class="tc">Cabezas</th><th class="tc">Id</th></tr></thead><tbody>` +
      solo.map(s => `<tr><td>${fd(s.fecha)}</td><td>${fdEsc_(fdCampoNombre_(fdHacCampoDeRodeo_(s.rodeo)))}</td><td>${fdEsc_(s.desc)}</td><td>${fdEsc_(fdRodeoNombre_(s.rodeo))}</td><td class="tc">${fn(s.qty)}</td><td class="tc">${fdEsc_(s.id)}</td></tr>`).join('') +
      `</tbody></table></div>` : '') + `</div>`;
  return h;
}

// v269 -- Grabación de hacienda. Cada registro se crea por el mismo camino que
// la pantalla correspondiente (registrarParicion, create mortandad / ventas /
// movimientos) y después se anota la huella. Si la huella fallara, el
// registro igual se reconoce en el próximo Analizar como "Ya cargado"
// (misma fecha, rodeo y cabezas), así que no se duplica.
async function fdHacMarcar_(base, estado, entity, registroId) {
  const marca = Object.assign({}, base, { accion: 'marcar', estado, entity, registro_id: registroId || '' });
  let res = await apiCall('importarFielddata', { body: { items: [marca], equivalencias: [] } });
  const r0 = res && res.resultados && res.resultados[0];
  if (estado === 'grabado' && r0 && !r0.ok && !r0.omitido) {
    res = await apiCall('importarFielddata', { body: { items: [Object.assign(marca, { estado: 'ya_cargado' })], equivalencias: [] } });
  }
  const r1 = res && res.resultados && res.resultados[0];
  if (r1 && !r1.ok && !r1.omitido) throw new Error(r1.error || 'no se pudo anotar la huella');
}

async function fdGrabarHacienda_(modo) {
  const st = S.fd;
  const sel = st.items.filter(it => st.sel[it.id] && (
    modo === 'grabar' ? it.estado === 'nuevo'
    : modo === 'dup_nuevo' ? (it.estado === 'posible_dup' && it.grabable)
    : modo === 'dup_ya' ? it.estado === 'posible_dup'
    : ['nuevo', 'pendiente', 'revisar'].includes(it.estado)));
  if (!sel.length) return;
  const esGrabar = modo === 'grabar' || modo === 'dup_nuevo';
  const resumen = {};
  sel.forEach(it => { resumen[FD_HAC_CLASE_LABEL_[it.clase]] = (resumen[FD_HAC_CLASE_LABEL_[it.clase]] || 0) + 1; });
  const msg = modo === 'dup_ya'
    ? '¿Marcar ' + sel.length + ' filas como ya cargadas? No se graba nada en el sistema; quedan anotadas para no volver a ofrecerlas.'
    : modo === 'descartar'
    ? '¿Descartar ' + sel.length + ' filas? No se graba nada en el sistema; solo quedan anotadas para no volver a ofrecerlas.'
    : '¿Grabar ' + sel.length + ' movimientos de hacienda' + (modo === 'dup_nuevo' ? ' como NUEVOS (el sistema tiene algo parecido cerca)' : '') + '? (' + Object.keys(resumen).map(k => k + ': ' + resumen[k]).join(', ') + '). Esto cambia el stock de hacienda.';
  if (!confirm(msg)) return;
  const base = it => ({ huellas: it.huellas, campo_id: it.campo_id, fecha: it.fecha, rubro: 'hacienda',
    detalle: FD_HAC_CLASE_LABEL_[it.clase] + ' ' + fdCampoNombre_(it.campo_id) + ' ' + it.cab + ' — ' + it.nota });
  st.grabando = true; st.log = []; render();
  let ok = 0, err = 0;
  try {
    if (!esGrabar) {
      const items = sel.map(it => Object.assign(base(it), { accion: 'marcar', estado: modo === 'dup_ya' ? 'ya_cargado' : 'descartado', entity: it.entidad, registro_id: modo === 'dup_ya' ? (it.registroId || '') : '' }));
      for (let i = 0; i < items.length; i += FD_LOTE_GRABAR_) {
        const lote = items.slice(i, i + FD_LOTE_GRABAR_);
        const res = await apiCall('importarFielddata', { body: { items: lote, equivalencias: [] } });
        (res.resultados || []).forEach((r, j) => { if (!r.ok && !r.omitido) { err++; st.log.push({ ok: false, txt: fd(lote[j].fecha) + ' — ' + lote[j].detalle + ': ' + r.error }); } });
      }
      st.log.unshift({ ok: !err, txt: (modo === 'dup_ya' ? 'Marcadas como ya cargadas: ' : 'Descartadas: ') + (items.length - err) + (err ? ' · con error: ' + err : '') });
      toast(modo === 'dup_ya' ? 'Filas marcadas como ya cargadas' : 'Filas descartadas', err ? 'err' : 'ok');
      return;
    }
    // Pariciones primero (dan de alta terneros), después traslados, mortandad y ventas
    const rango = { paricion: 0, nacido_muerto: 0, destete: 0.5, traslado_campo: 1, recat: 1, muerte_ternero: 2, muerte: 2, venta: 3 };
    const orden = sel.slice().sort((a, b) => (rango[a.clase] - rango[b.clase]) || a.fecha.localeCompare(b.fecha));
    const eqExtra = []; // v276 -- rodeos destino recordados (recategorizaciones, destetes)
    for (const it of orden) {
      const e = st.equiv[it.equivKey];
      const o = st.hacOpts[it.id] || {};
      const r = fdHacRodeo_(e.rodeo_id);
      const camp = campanaDeFecha_(it.fecha);
      const campId = camp ? camp.campana_id : '';
      const obs = 'Fielddata: ' + it.nota;
      try {
        let entity = it.entidad, id = '';
        if (it.clase === 'paricion' || it.clase === 'nacido_muerto') {
          const res = await apiCall('registrarParicion', { body: { data: { fecha: it.fecha, campana_id: campId, rodeo_id: String(r.rodeo_id),
            nacidos_vivos: it.clase === 'paricion' ? it.cab : 0, nacidos_muertos: it.clase === 'nacido_muerto' ? it.cab : 0, mellizos: it.mellizos || 0, observacion: obs } } });
          id = res && (res.paricion_id || res.id) || '';
        } else if (it.clase === 'muerte_ternero' || it.clase === 'muerte') {
          const rm = it.clase === 'muerte_ternero' ? fdHacRodeoTerneros_(r.rodeo_id) : r;
          const res = await apiCall('create', { body: { entity: 'mortandad', data: { fecha: it.fecha, campana_id: campId, rodeo_id: String(rm.rodeo_id), caravana_ternero: '',
            cantidad: it.cab, observacion: obs, causa: (function(){ const mm = String(obs||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/causa\s*:\s*([a-z ]+)/); return mm ? (causaDesdePalabra_(mm[1]) || '') : ''; })() /* v320 -- CAUSA: de Fielddata */, ya_habia_parido: o.parido === 'Sí' ? 'Sí' : '' } } });
          id = res && res.id || '';
        } else if (it.clase === 'recat' || it.clase === 'traslado_campo') {
          // v276 -- entre actividades distintas es una cesión: lleva peso y precio
          // (y, de Recría a Terminación, también su egreso de Recría).
          const d = it.clase === 'recat' ? fdHacRodeo_(o.destino) : fdHacRodeo_(st.equiv[it.equivKeyDest].rodeo_id);
          const ces = it.cesion;
          const peso = ces ? (Number(o.peso) || 0) : (it.peso || 0);
          const pKg = ces && o.tipoPrecio !== 'cab' ? (Number(o.precio) || 0) : 0, pCab = ces && o.tipoPrecio === 'cab' ? (Number(o.precio) || 0) : 0;
          const txt = (ces ? 'Cesión ' + ces.de + ' → ' + ces.a + ' — ' : '') + (it.clase === 'recat' ? 'Recategorización ' : 'Traslado entre campos ') + obs;
          const res = await apiCall('create', { body: { entity: 'movimientos', data: { tipo: 'Traslado en bloque', caravana: '', fecha: it.fecha,
            campo_origen_id: String(r.campo_id), campo_destino_id: String(d.campo_id), rodeo_origen_id: String(r.rodeo_id), rodeo_destino_id: String(d.rodeo_id),
            cantidad: it.cab, peso_prom_kg: peso, precio_cabeza: pCab, precio_kg: pKg,
            observaciones: (it.pideMotivo && o.motivo ? o.motivo + ' — ' : '') + txt, campana_id: campId } } });
          id = res && res.id || '';
          if (ces && ces.recriaTerm) {
            try {
              const eg = await apiCall('create', { body: { entity: 'egresos_recria', data: { fecha: it.fecha, rodeo_id: String(r.rodeo_id), campo_id: String(r.campo_id),
                destino: 'Engorde', rodeo_destino_id: String(d.rodeo_id), cant_animales: it.cab, peso_prom_kg: peso,
                precio_kg_cesion: pKg || '', precio_cabeza_cesion: pCab || '', observaciones: txt, campana_id: campId } } });
              if (eg && eg.id) id = id + ',' + 'eg' + eg.id;
            } catch (e5) { st.log.push({ ok: false, txt: fd(it.fecha) + ' — el traslado se grabó, pero no el egreso de Recría (' + e5.message + '). Cargalo desde Cesiones → "Regularizar".' }); }
          }
          if (it.clase === 'recat' && it.destKey) eqExtra.push({ tipo: 'hac_rodeo', campo_id: it.campo_id, texto: it.destKey.split('|').slice(2).join('|'), destino_id: String(d.rodeo_id) });
        } else if (it.clase === 'destete') {
          // v276 -- Dos destetes (machos y hembras), cada uno con su traslado
          // [deid:] desde "Terneros (<madres>)" al rodeo de Recría y su precio $/kg:
          // así la cesión Cría → Recría queda bien valorizada para cada sexo.
          const t = fdHacRodeoTerneros_(r.rodeo_id);
          const creados = [];
          try {
            for (const [sx, lab] of [['M', 'machos'], ['H', 'hembras']]) {
              const n = Number(sx === 'M' ? o.machos : o.hembras) || 0;
              if (!n) continue;
              const dest = fdHacRodeo_(o['dest' + sx]);
              const peso = Number(o['peso' + sx]) || 0, precio = Number(o['precio' + sx]) || 0;
              const de = await apiCall('create', { body: { entity: 'destetes', data: { fecha: it.fecha, campana_id: campId, rodeo_id: String(r.rodeo_id),
                machos: sx === 'M' ? n : 0, hembras: sx === 'H' ? n : 0, total: n, peso_prom_kg: peso, observacion: obs + ' — ' + lab } } });
              const deId = de && de.id;
              creados.push(['destetes', deId]);
              const mv = await apiCall('create', { body: { entity: 'movimientos', data: { tipo: 'Traslado en bloque', caravana: '', fecha: it.fecha,
                campo_origen_id: String(t.campo_id), campo_destino_id: String(dest.campo_id), rodeo_origen_id: String(t.rodeo_id), rodeo_destino_id: String(dest.rodeo_id),
                cantidad: n, peso_prom_kg: peso, precio_kg: precio, precio_cabeza: 0, campana_id: campId,
                observaciones: '[deid:' + deId + '] Traslado por destete — ' + n + ' terneros (' + (sx === 'M' ? n + ' machos, 0 hembras' : '0 machos, ' + n + ' hembras') + ') — Fielddata' } } });
              creados.push(['movimientos', mv && mv.id]);
              eqExtra.push({ tipo: 'hac_rodeo', campo_id: it.campo_id, texto: 'dest:' + sx.toLowerCase() + ':' + r.rodeo_id, destino_id: String(dest.rodeo_id) });
            }
          } catch (e6) {
            // Si algo falla, se borra lo grabado de este destete (así no queda a medias)
            for (const [ent, cid] of creados.slice().reverse()) { if (cid) { try { await apiCall('delete', { body: { entity: ent, id: cid } }); } catch (e7) { st.log.push({ ok: false, txt: 'No se pudo deshacer ' + ent + ' id ' + cid + ': revisalo a mano.' }); } } }
            throw e6;
          }
          entity = 'destetes';
          id = creados.filter(c => c[0] === 'destetes').map(c => c[1]).join(',');
        } else if (it.clase === 'venta') {
          const comp = /comprador:\s*([^.]+)/i.exec(it.nota);
          const res = await apiCall('create', { body: { entity: 'ventas', data: { fecha_salida: it.fecha, rodeo_id: String(r.rodeo_id), campo_id: String(r.campo_id),
            comprador: comp ? comp[1].trim() : '', tipo_venta: 'Venta real', cant_animales: it.cab, peso_campo_kg: it.peso || '', precio_pactado: '',
            observaciones: obs, campana_id: campId, campana: camp ? camp.nombre : '' } } });
          id = res && res.id || '';
        } else continue;
        ok++;
        try { await fdHacMarcar_(base(it), 'grabado', entity, id); }
        catch (e2) { st.log.push({ ok: false, txt: fd(it.fecha) + ' — ' + FD_HAC_CLASE_LABEL_[it.clase] + ' grabado, pero no se anotó la huella (' + e2.message + '). En el próximo Analizar debería aparecer como Ya cargado.' }); }
      } catch (e1) {
        err++;
        st.log.push({ ok: false, txt: fd(it.fecha) + ' — ' + FD_HAC_CLASE_LABEL_[it.clase] + ' ' + fdCampoNombre_(it.campo_id) + ' ' + it.cab + ': ' + e1.message });
      }
    }
    // Los "Ya cargado" quedan en la huella
    const marcas = st.items.filter(it => it.estado === 'ya_cargado' && !it.conHuella && it.registroId)
      .map(it => Object.assign(base(it), { accion: 'marcar', estado: 'ya_cargado', entity: it.entidad, registro_id: it.registroId, detalle: 'Ya estaba en el sistema — ' + it.nota }));
    for (let i = 0; i < marcas.length; i += FD_LOTE_GRABAR_) {
      try { await apiCall('importarFielddata', { body: { items: marcas.slice(i, i + FD_LOTE_GRABAR_), equivalencias: [] } }); }
      catch (e3) { st.log.push({ ok: false, txt: 'No se pudieron anotar los "Ya cargado" (' + e3.message + '). No cambia nada: se vuelven a reconocer solos.' }); }
    }
    // Equivalencias de rodeo confirmadas (aparte: si fallan, no afectan lo grabado)
    const eqs = Object.values(st.equiv).filter(e => e.hac && e.confirmado && e.rodeo_id && e.origen !== 'guardado')
      .map(e => ({ tipo: 'hac_rodeo', campo_id: e.campo_id, texto: e.texto, destino_id: e.rodeo_id })).concat(eqExtra);
    if (eqs.length) {
      try { await apiCall('importarFielddata', { body: { items: [], equivalencias: eqs } }); }
      catch (e4) { st.log.push({ ok: false, txt: 'No se pudieron guardar los rodeos confirmados (' + e4.message + '). La próxima vez hay que confirmarlos de nuevo.' }); }
    }
    st.log.unshift({ ok: !err, txt: 'Grabados: ' + ok + (err ? ' · con error: ' + err : '') });
    toast('Importación de hacienda: ' + ok + ' grabados' + (err ? ', ' + err + ' con error' : ''), err ? 'err' : 'ok');
  } catch (e) {
    st.log.unshift({ ok: false, txt: 'Se cortó la grabación: ' + e.message + '. Volvé a Analizar: lo grabado aparece como Ya cargado.' });
    toast(e.message, 'err');
  } finally {
    st.grabando = false;
    ['pariciones', 'mortandad', 'ventas', 'movimientos', 'destetes', 'egresos_recria'].forEach(x => invalidateCache(x));
    S.stock = null; S.dashboard = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
    await fdRecargarDatos_();
    await Promise.all([loadCatalogs().catch(() => {}), loadStock().catch(() => {})]);
    fdSincronizarEquivGuardadas_(); // v276
    fdAnalizarTodo_();
    render();
  }
}
