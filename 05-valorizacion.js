

// ── EXISTENCIA INICIAL RECURSIVA (Cría) ──────────────────────────────────
// Reemplaza el enfoque anterior (un botón que CREABA un Movimiento "Saldo
// inicial" falso al cerrar una campaña). El usuario señaló, con razón, el
// problema de fondo de esa idea: "Saldo inicial" tiene que significar una
// sola cosa — el alta real de un rodeo, cargada una única vez — no un
// artefacto contable que además queda "congelado" si después se corrige
// algo en la campaña anterior (ej. una mortandad que se había omitido).
//
// La solución de raíz: la Existencia Inicial de una campaña NUNCA se
// guarda — se CALCULA, siempre, como la Existencia Final de la campaña
// anterior (que a su vez depende de LA ANTERIOR A ESA, recursivamente,
// hasta llegar a la primera campaña cargada en el sistema — ahí, y solo
// ahí, "Existencia Inicial" son los Saldos Iniciales reales tageados a
// ella). Ventajas: (1) el Libro de Movimientos queda 100% real — cero
// registros artificiales, trazabilidad completa; (2) si mañana se corrige
// un dato en una campaña vieja, TODAS las campañas posteriores heredan la
// corrección automáticamente, sin tocar nada a mano ni volver a "cerrar".
//
// eiCriaCampana_(campanaId): punto de partida de una campaña = EF de la
// anterior (recursivo) + cualquier Saldo Inicial REAL tageado directo a
// esta campaña (en la práctica, esto último solo debería ser distinto de
// cero en la primera campaña del sistema, o si se incorpora un rodeo nuevo
// con su propia alta real en una campaña posterior — casos genuinos, no
// parches).
// efCriaCampanaStockPorRodeo_(campanaId): EI de esa campaña + todo lo que
// pasó DENTRO de ella (traslados, ventas, mortandad — ya scopeados por
// campaña en el resto del Dashboard).
// Memoizadas dentro de un mismo render() para no recorrer la cadena entera
// una vez por cada término que las necesita (EI en cabezas, EI en $, EF por
// rodeo, etc.) — se reinicia al principio de cada buildDashboard().
let _memoEiCriaCampana_ = {};
function eiCriaCampana_(campanaId) {
  if (!campanaId) return { stockPorRodeo: {}, propios: [] };
  if (_memoEiCriaCampana_[campanaId]) return _memoEiCriaCampana_[campanaId];
  const campanasOrdenadas = (S.cache.campanas || []).slice().sort((a,b)=>String(a.fecha_inicio||'').localeCompare(String(b.fecha_inicio||'')));
  const idx = campanasOrdenadas.findIndex(c => String(c.campana_id) === String(campanaId));
  const anterior = idx > 0 ? campanasOrdenadas[idx-1] : null;
  const base = anterior ? efCriaCampanaStockPorRodeo_(anterior.campana_id) : {};

  const propios = (S.cache.movimientos || []).filter(m =>
    m.tipo === 'Saldo inicial' && !esAltaPorParicion_(m) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId)
  );
  const stockPorRodeo = Object.assign({}, base);
  propios.forEach(m => {
    stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + (Number(m.cantidad)||0);
  });

  const resultado = { stockPorRodeo, propios };
  _memoEiCriaCampana_[campanaId] = resultado;
  return resultado;
}
function efCriaCampanaStockPorRodeo_(campanaId) {
  const ci313 = cierreStockPorRodeo_(campanaId, 'cria'); if (ci313) return ci313; // v313
  const ei = eiCriaCampana_(campanaId);
  const stockPorRodeo = Object.assign({}, ei.stockPorRodeo);
  // OJO — mismo bug real detectado y corregido acá que en buildDashboard:
  // "m.tipo !== 'Saldo inicial'" excluía TAMBIÉN a los nacimientos por
  // Parición (que también son tipo 'Saldo inicial', tag [pid:...]) — esos NO
  // están en eiCriaCampana_ (van aparte, como "Nacimientos"), así que
  // quedaban sin sumar en ningún lado. Ahora se incluyen los Traslados Y los
  // Saldo Inicial que sean alta por Parición; se excluyen solo los Saldo
  // Inicial NO-parición (esos ya están en eiCriaCampana_ más arriba).
  const movsC = (S.cache.movimientos || []).filter(m =>
    (m.tipo !== 'Saldo inicial' || esAltaPorParicion_(m)) && campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId)
  );
  movsC.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (m.rodeo_destino_id) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    if (m.rodeo_origen_id) stockPorRodeo[String(m.rodeo_origen_id)] = (stockPorRodeo[String(m.rodeo_origen_id)]||0) - cant;
  });
  const ventasC = (S.cache.ventas || []).filter(v => campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campanaId));
  ventasC.forEach(v => { stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  const mortandadC = (S.cache.mortandad || []).filter(m => campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId));
  mortandadC.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });
  return stockPorRodeo;
}
// Campaña inmediatamente anterior a la dada (por fecha_inicio), o null si es
// la primera cargada en el sistema.
function campanaAnteriorA_(campanaId) {
  const campanasOrdenadas = (S.cache.campanas || []).slice().sort((a,b)=>String(a.fecha_inicio||'').localeCompare(String(b.fecha_inicio||'')));
  const idx = campanasOrdenadas.findIndex(c => String(c.campana_id) === String(campanaId));
  return idx > 0 ? campanasOrdenadas[idx-1] : null;
}
// Valoriza (a precios de HOY, mismo criterio ya establecido para "Stock
// valorizado actual" — un ítem de BALANCE que se revisa a precio corriente)
// un mapa {rodeo_id: stock} para un conjunto de rodeos.
function valorizarStockPorRodeoHoy_(stockPorRodeo, rodeosFiltro, pesadasArr) {
  let total = 0;
  rodeosFiltro.forEach(r => {
    const stock = Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0);
    if (!stock) return;
    const pesadasR = pesadasArr.filter(p=>String(p.rodeo_id)===String(r.rodeo_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const pesoP = pesadasR[0] ? Number(pesadasR[0].peso_prom_kg)||0 : 0;
    total += valorizarRodeo_(r, stock, pesoP);
  });
  return total;
}
// Mismo cálculo que valorizarRodeo_, pero con precio y pesada VIGENTES A UNA
// FECHA dada en vez de "hoy" — no modifica valorizarRodeo_ (usada en muchos
// otros lados con la convención de precio corriente) para no arriesgar nada
// ahí; esta es una función aparte, aislada, solo para este uso puntual.
// Peso "de ingreso" de un rodeo a una fecha dada — cuando el rodeo todavía
// no tiene ninguna pesada propia (recién nacido/recién trasladado), el
// sistema SÍ tiene un dato real de peso: el que se cargó en el Movimiento
// que lo trajo (destete pesado, o cesión con peso_prom_kg cargado). Se usa
// el promedio ponderado por cantidad de todas las entradas (Saldo inicial o
// Traslado) con fecha <= la que se está valorizando y peso_prom_kg > 0.
// Devuelve también la fecha de la entrada más reciente usada, para poder
// avisar "sin pesada propia, peso de ingreso del <fecha>" en los reportes.
function pesoIngresoRodeoAFecha_(rodeoId, fecha) {
  const entradas = (S.cache.movimientos || []).filter(m =>
    (m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento' || m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') &&
    String(m.rodeo_destino_id) === String(rodeoId) &&
    (m.fecha || '') <= fecha &&
    Number(m.peso_prom_kg) > 0
  );
  if (!entradas.length) return { peso: 0, fecha: null };
  let sumPeso = 0, sumCant = 0, fechaMasReciente = null;
  entradas.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    sumPeso += cant * Number(m.peso_prom_kg);
    sumCant += cant;
    if (!fechaMasReciente || String(m.fecha) > String(fechaMasReciente)) fechaMasReciente = m.fecha;
  });
  return { peso: sumCant ? sumPeso / sumCant : 0, fecha: fechaMasReciente };
}
// "Vaquillona" (sin "venta" en el nombre) es el único caso ambiguo: en un
// rodeo de CRÍA es plantel completo (se valoriza por cabeza, como vaca/toro/
// torito); en un rodeo de RECRÍA todavía se está engordando (se valoriza por
// kg, como ternero/novillito/novillo). El resto de CATS_POR_CABEZA_ (vaca,
// toro, torito, vaquillona venta madre) no depende de la actividad: esas
// categorías no existen del lado de Recría/Terminación en la práctica.
function esPorCabezaSegunActividad_(cat, rodeo) {
  if (CATS_POR_CABEZA_.includes(cat)) return true;
  if (cat === 'vaquillona' && normAct_(rodeo.actividad) === 'cria') return true;
  return false;
}
function valorizarRodeoAFecha_(rodeo, stock, fecha, fechaPrecio, sinValorCierre) {
  const cant = Number(stock) || 0;
  if (!cant) return 0;
  const ci313 = sinValorCierre ? null : cierreRodeoAFecha_(rodeo.rodeo_id, fecha); // v313 -- campaña cerrada: valor guardado (v328: salvo que se pida otro precio)
  if (ci313 && Number(ci313.cab) > 0) return cant * (Number(ci313.valor) || 0) / Number(ci313.cab);
  const p = preciosValGet_(fechaPrecio || fecha); // v313 -- al cerrar se elige el mes de precios
  const cat = (rodeo.categoria || '').toLowerCase().trim();
  if (esPorCabezaSegunActividad_(cat, rodeo)) {
    const precio = cat === 'toro' ? (p.toro||0) : cat === 'torito' ? (p.torito||0)
      : cat === 'vaquillona venta madre' ? (p.vaquillona_venta_cab||0)
      : cat === 'vaquillona' ? (p.vaquillona_cab||0)
      : (p.vaca||0);
    return cant * precio;
  }
  let pesoP = ultimaPesadaACorte_(rodeo.rodeo_id, fecha);
  if (!pesoP) pesoP = pesoIngresoRodeoAFecha_(rodeo.rodeo_id, fecha).peso;
  const precioPorKg = cat === 'ternero' ? (p.ternero||0) : cat === 'ternera' ? (p.ternera||0)
    : cat === 'vaquillona' ? (p.vaquillona||0) : cat === 'vaquillona venta' ? (p.vaquillona_venta||0)
    : cat === 'novillito' ? (p.novillito||0) : cat === 'novillo' ? (p.novillo||0)
    : cat === 'vaca venta' ? (p.vaca_venta||0) : 0;
  if (pesoP && precioPorKg) return cant * pesoP * precioPorKg;
  // Sin pesada propia NI peso de ingreso: preferible mostrar $0 (salta a la
  // vista que falta un dato) antes que un precio "por cabeza" escondido, sin
  // campo visible en la pantalla de Precios, que podría quedar viejo sin que
  // nadie lo note. Única excepción: "vaquillona" cae al precio de plantel de
  // Cría (vaquillona_cab) — ese SÍ es un campo visible arriba, no está oculto.
  if (cat === 'vaquillona') return cant * (p.vaquillona_cab||0);
  return 0;
}
// EI heredada: se valoriza al precio VIGENTE AL CIERRE de la campaña
// anterior (fecha fija), no al de hoy — mismo espíritu que un Saldo Inicial
// genuino, que se fija una vez con el precio de su propia fecha y no se
// revaloriza cada vez que se lo mira. Distinto, a propósito, del criterio de
// "Stock valorizado actual" (EF), que sí es a precio corriente porque
// representa lo que valen HOY los animales que quedan en stock.
function valorizarStockPorRodeoAFecha_(stockPorRodeo, rodeosFiltro, fecha) {
  let total = 0;
  rodeosFiltro.forEach(r => {
    const stock = Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0);
    if (!stock) return;
    total += valorizarRodeoAFecha_(r, stock, fecha);
  });
  return total;
}
// ═══════════════════════════════════════════════════════════════════════
// v328 -- RESULTADO POR TENENCIA (Crist, 07/12/2026)
// Tenencia = lo que se ganó o perdió solo por TENER la hacienda mientras cambiaba su
// precio: la existencia inicial (mismas cabezas y kilos) valorizada al precio del
// corte, menos la misma existencia a su precio de inicio. Resultado productivo =
// margen bruto − tenencia (= EI y EF valorizadas al mismo precio, el del corte).
// Compras y cesiones de la campaña no entran (se registran a su precio del día).
// En U$S: la EI a precio del corte se pasa al dólar del corte.
// ═══════════════════════════════════════════════════════════════════════
function valorConPeso328_(rodeo, cant, peso, fechaPrecio) {
  cant = Number(cant) || 0; if (!cant) return 0;
  const p = preciosValGet_(fechaPrecio);
  const cat = (rodeo.categoria || '').toLowerCase().trim();
  if (esPorCabezaSegunActividad_(cat, rodeo)) {
    const precio = cat === 'toro' ? (p.toro||0) : cat === 'torito' ? (p.torito||0)
      : cat === 'vaquillona venta madre' ? (p.vaquillona_venta_cab||0)
      : cat === 'vaquillona' ? (p.vaquillona_cab||0) : (p.vaca||0);
    return cant * precio;
  }
  const precioPorKg = cat === 'ternero' ? (p.ternero||0) : cat === 'ternera' ? (p.ternera||0)
    : cat === 'vaquillona' ? (p.vaquillona||0) : cat === 'vaquillona venta' ? (p.vaquillona_venta||0)
    : cat === 'novillito' ? (p.novillito||0) : cat === 'novillo' ? (p.novillo||0)
    : cat === 'vaca venta' ? (p.vaca_venta||0) : 0;
  if (peso && precioPorKg) return cant * peso * precioPorKg;
  if (cat === 'vaquillona') return cant * (p.vaquillona_cab||0);
  return 0;
}
function catTenencia328_(cat) {
  const c = String(cat || '').toLowerCase().trim();
  return c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Sin categoría';
}
// heredado: {rodeo_id: cab} del cierre de la campaña anterior (fechaEI = su fecha_fin);
// propios: Movimientos 'Saldo inicial' (no nacimientos) cargados en la campaña.
function tenencia328_(heredado, rodeosArr, fechaEI, propios, fechaCorte, moneda) {
  const porId = Object.fromEntries((rodeosArr || []).map(r => [String(r.rodeo_id), r]));
  const filas = {};
  let ini = 0, cor = 0;
  const add = (r, cab, vIni, vCor) => {
    const k = catTenencia328_(r.categoria);
    const f = filas[k] || (filas[k] = { cat: k, cab: 0, ini: 0, cor: 0 });
    f.cab += cab; f.ini += vIni; f.cor += vCor; ini += vIni; cor += vCor;
  };
  if (fechaEI) (rodeosArr || []).forEach(r => {
    const cab = Math.max(0, Number((heredado || {})[String(r.rodeo_id)]) || 0);
    if (!cab) return;
    const vIni = convertirAMoneda_(valorizarRodeoAFecha_(r, cab, fechaEI), fechaEI, moneda);
    const vCor = convertirAMoneda_(valorizarRodeoAFecha_(r, cab, fechaEI, fechaCorte, true), fechaCorte, moneda);
    add(r, cab, vIni, vCor);
  });
  (propios || []).forEach(m => {
    const r = porId[String(m.rodeo_destino_id)]; if (!r) return;
    const cab = Number(m.cantidad) || 0; if (!cab) return;
    const peso = Number(m.peso_prom_kg) || ultimaPesadaACorte_(r.rodeo_id, m.fecha || '') || pesoIngresoRodeoAFecha_(r.rodeo_id, m.fecha || '').peso;
    const vIni = convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda);
    const vCor = convertirAMoneda_(valorConPeso328_(r, cab, peso, fechaCorte), fechaCorte, moneda);
    add(r, cab, vIni, vCor);
  });
  const lista = Object.values(filas).sort((a, b) => Math.abs(b.cor - b.ini) - Math.abs(a.cor - a.ini));
  return { ini, cor, ten: cor - ini, filas: lista, fechaEI, fechaCorte, moneda };
}
// Cuadro "¿De dónde sale el margen?" -- igual en los tres dashboards y en el Margen Bruto.
function htmlTenencia328_(margen, t, moneda, titulo) {
  if (!t) return '';
  const fm = v => (v < 0 ? '-' : '') + fnMoneda_(Math.abs(v), moneda);
  const prod = margen - t.ten;
  const col = v => v >= 0 ? 'var(--green-text,var(--green))' : 'var(--red)';
  const fIni = t.fechaEI ? fd(t.fechaEI) : 'el inicio';
  let h = `<div class="panel" style="margin-bottom:16px">
    <div class="panel-title">⚖ ¿De dónde sale el margen?${titulo ? ' — ' + titulo : ''}</div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Resultado productivo</div><div class="kpi-val" style="color:${col(prod)}">${fm(prod)}</div><div class="kpi-sub">lo que generó el trabajo: kilos, terneros, cabezas</div></div>
      <div class="kpi"><div class="kpi-label">Resultado por tenencia</div><div class="kpi-val" style="color:${col(t.ten)}">${fm(t.ten)}</div><div class="kpi-sub">por tener la hacienda mientras cambiaba su precio</div></div>
      <div class="kpi"><div class="kpi-label">Margen bruto</div><div class="kpi-val" style="color:${col(margen)}">${fm(margen)}</div><div class="kpi-sub">productivo + tenencia</div></div>
    </div>
    <div style="font-size:12px;color:var(--text2);margin-top:8px;line-height:1.5">ℹ <strong>Resultado por tenencia</strong>: la existencia inicial (las mismas cabezas y kilos) valorizada al precio del corte (${fd(t.fechaCorte)}) menos su valor al precio de inicio (${fIni}). Es lo que se ganó o perdió solo por tener la hacienda mientras cambiaba su precio. <strong>Resultado productivo</strong> = margen bruto − tenencia; es lo mismo que valorizar la existencia inicial y la final al mismo precio, el del corte, así queda solo lo que cambió en cabezas y kilos.${moneda === 'USD' ? ' En U$S la existencia inicial a precio del corte se pasa al dólar del corte; si la hacienda subió menos que el dólar, la tenencia da negativa.' : ''} Las compras y cesiones de la campaña no entran: se registran a su precio del día.</div>`;
  if (t.filas.length) {
    h += `<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--text2)">▸ Tenencia por categoría</summary>
      <div class="tw" style="margin-top:6px"><table class="dt"><thead><tr><th>Categoría</th><th class="tc">Cab. EI</th><th class="tr">EI a precio de inicio</th><th class="tr">EI a precio del corte</th><th class="tr">Tenencia</th></tr></thead><tbody>`;
    t.filas.forEach(f => { h += `<tr><td>${f.cat}</td><td class="tc">${fn(f.cab)}</td><td class="tr">${fnMoneda_(f.ini, moneda)}</td><td class="tr">${fnMoneda_(f.cor, moneda)}</td><td class="tr" style="color:${col(f.cor - f.ini)}"><strong>${fm(f.cor - f.ini)}</strong></td></tr>`; });
    h += `<tr style="background:var(--bg2);font-weight:800"><td>Total</td><td class="tc">${fn(t.filas.reduce((a, f) => a + f.cab, 0))}</td><td class="tr">${fnMoneda_(t.ini, moneda)}</td><td class="tr">${fnMoneda_(t.cor, moneda)}</td><td class="tr" style="color:${col(t.ten)}">${fm(t.ten)}</td></tr>`;
    h += `</tbody></table></div></details>`;
  }
  return h + `</div>`;
}
// ═══════════════════════════════════════════════════════════════════════
// v328 -- KILOS PRODUCIDOS EN CRÍA (Crist, 07/12/2026). Mismo balance que Recría:
// ventas + cesiones (destete) + EF − EI − reposición recibida − compras.
// En Cría casi nadie se pesa: si el rodeo tiene pesada a esa fecha se usa; si no,
// pesos de referencia (PESOS_REF_CRIA328_). Ternero al pie: 35 kg + 0,8 kg/día.
// ═══════════════════════════════════════════════════════════════════════
const PESOS_REF_CRIA328_ = { vaca: 450, 'vaca venta': 450, toro: 750, torito: 450, vaquillona1: 250, vaquillona2: 380, ternNac: 35, ternGdp: 0.8 };
function pesoCria328_(rodeo, fecha) {
  const R = PESOS_REF_CRIA328_;
  const pz = ultimaPesadaACorte_(rodeo.rodeo_id, fecha);
  if (pz) return { peso: pz, fuente: 'pesada' };
  const cat = String(rodeo.categoria || '').toLowerCase().trim();
  if (cat === 'ternero' || cat === 'ternera') {
    const nac = (S.cache.movimientos || []).filter(m => esAltaPorParicion_(m) && String(m.rodeo_destino_id) === String(rodeo.rodeo_id) && (m.fecha || '') <= fecha);
    let sc = 0, sd = 0;
    nac.forEach(m => { const c = Number(m.cantidad) || 0; sc += c; sd += c * Math.max(0, (new Date(fecha) - new Date(m.fecha)) / 86400000); });
    if (sc) return { peso: R.ternNac + R.ternGdp * (sd / sc), fuente: 'ref' };
    const pi = pesoIngresoRodeoAFecha_(rodeo.rodeo_id, fecha).peso;
    if (pi) return { peso: pi, fuente: 'ingreso' };
    return { peso: 0, fuente: 'falta' };
  }
  const pIng = pesoIngresoRodeoAFecha_(rodeo.rodeo_id, fecha).peso; // peso real con que entró al rodeo
  if (pIng) return { peso: pIng, fuente: 'ingreso' };
  if (cat === 'vaquillona' || cat === 'vaquillona venta madre') {
    const y = String(rodeo.nombre || '').match(/20(\d\d)/); // nacidas en primavera de ese año (≈ 1/9)
    const edad = y ? (new Date(fecha) - new Date((2000 + Number(y[1])) + '-09-01')) / (365.25 * 86400000) : 2;
    return { peso: edad >= 2 ? R.vaquillona2 : R.vaquillona1, fuente: 'ref' };
  }
  if (R[cat]) return { peso: R[cat], fuente: 'ref' };
  return { peso: 0, fuente: 'falta' };
}
function kgCria328_(campanaId, corte, campoId) {
  const campObj = (S.cache.campanas || []).find(c => String(c.campana_id) === String(campanaId));
  if (!campObj) return null;
  const activa = campObj.activa === true || String(campObj.activa).toUpperCase() === 'TRUE';
  const fCorte = !activa && campObj.fecha_fin ? campObj.fecha_fin : (corte || today());
  const rodeos = ((S.catalogs && S.catalogs.rodeos) || []).filter(r => normAct_(r.actividad) === 'cria' && (!campoId || String(r.campo_id) === String(campoId)));
  const ids = new Set(rodeos.map(r => String(r.rodeo_id)));
  const porId = Object.fromEntries(((S.catalogs && S.catalogs.rodeos) || []).map(r => [String(r.rodeo_id), r]));
  const enCamp = (f, c) => (!activa || (f || '') <= fCorte) && campanaEfectiva_(f, c) === String(campanaId);
  const movs = (S.cache.movimientos || []).filter(m => enCamp(m.fecha, m.campana_id));
  const ventas = (S.cache.ventas || []).filter(v => enCamp(v.fecha_salida, v.campana_id) && ids.has(String(v.rodeo_id)));
  const mort = (S.cache.mortandad || []).filter(m => enCamp(m.fecha, m.campana_id));
  const ant = campanaAnteriorA_(campanaId);
  const her = ant ? efCriaCampanaStockPorRodeo_(ant.campana_id) : {};
  const saldos = movs.filter(m => m.tipo === 'Saldo inicial' && !esAltaPorParicion_(m) && ids.has(String(m.rodeo_destino_id)));
  const stock = Object.assign({}, eiCriaCampana_(campanaId).stockPorRodeo);
  movs.forEach(m => {
    const c = Number(m.cantidad) || 0;
    if (esAltaPorParicion_(m)) stock[String(m.rodeo_destino_id)] = (stock[String(m.rodeo_destino_id)] || 0) + c;
    else if (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') {
      if (m.rodeo_origen_id) stock[String(m.rodeo_origen_id)] = (stock[String(m.rodeo_origen_id)] || 0) - c;
      if (m.rodeo_destino_id) stock[String(m.rodeo_destino_id)] = (stock[String(m.rodeo_destino_id)] || 0) + c;
    }
  });
  (S.cache.ventas || []).filter(v => enCamp(v.fecha_salida, v.campana_id)).forEach(v => { stock[String(v.rodeo_id)] = (stock[String(v.rodeo_id)] || 0) - (Number(v.cant_animales) || 0); });
  mort.forEach(m => { if (esMortandadPorParicion_(m)) return; stock[String(m.rodeo_id)] = (stock[String(m.rodeo_id)] || 0) - (Number(m.cantidad) || 1); });
  const k = { ef: 0, ei: 0, ventas: 0, cesEnv: 0, repos: 0, compras: 0, faltan: [], cabPesada: 0, cabRef: 0, usados: {} };
  const pesoEI = {};
  const usar = (r, cab, f, lado) => {
    const p = pesoCria328_(r, f);
    // un animal adulto no pierde kilos por cambiar de fecha: si en la EF el rodeo no tiene pesada
    // y la referencia da menos que el peso con que se lo tomó en la EI, se usa el de la EI
    if (lado === 'EF' && p.fuente !== 'pesada' && pesoEI[r.rodeo_id] > p.peso && !/^terner/.test(String(r.categoria || '').toLowerCase())) { p.peso = pesoEI[r.rodeo_id]; p.fuente = 'ei'; }
    if (lado === 'EI') pesoEI[r.rodeo_id] = p.peso;
    if (!p.peso) { k.faltan.push(lado + ' ' + r.nombre + ' (' + fn(cab) + ' cab.)'); return 0; }
    if (p.fuente === 'pesada') k.cabPesada += cab; else k.cabRef += cab;
    if (lado === 'EF' && p.fuente !== 'pesada') k.usados[r.nombre] = Math.round(p.peso);
    return cab * p.peso;
  };
  rodeos.forEach(r => {
    const cEI = Math.max(0, her[String(r.rodeo_id)] || 0); if (cEI && ant) k.ei += usar(r, cEI, ant.fecha_fin, 'EI');
    const cEF = Math.max(0, stock[String(r.rodeo_id)] || 0); if (cEF) k.ef += usar(r, cEF, fCorte, 'EF');
  });
  saldos.forEach(m => { const r = porId[String(m.rodeo_destino_id)]; const c = Number(m.cantidad) || 0; k.ei += Number(m.peso_prom_kg) ? c * Number(m.peso_prom_kg) : (r ? usar(r, c, m.fecha, 'Saldo inicial') : 0); });
  ventas.forEach(v => { const kg = Number(v.peso_campo_kg) || 0; if (kg) k.ventas += kg; else { const r = porId[String(v.rodeo_id)]; if (r) k.ventas += usar(r, Number(v.cant_animales) || 0, v.fecha_salida, 'Venta'); } });
  const esTr = m => m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual';
  movs.filter(m => esTr(m) && ids.has(String(m.rodeo_origen_id)) && !ids.has(String(m.rodeo_destino_id))).forEach(m => {
    const r = porId[String(m.rodeo_origen_id)]; const c = Number(m.cantidad) || 0;
    k.cesEnv += Number(m.peso_prom_kg) ? c * Number(m.peso_prom_kg) : (r ? usar(r, c, m.fecha, 'Cesión') : 0);
  });
  movs.filter(m => esTr(m) && ids.has(String(m.rodeo_destino_id)) && !ids.has(String(m.rodeo_origen_id))).forEach(m => {
    const r = porId[String(m.rodeo_destino_id)]; const c = Number(m.cantidad) || 0;
    k.repos += Number(m.peso_prom_kg) ? c * Number(m.peso_prom_kg) : (r ? usar(r, c, m.fecha, 'Recibidos') : 0);
  });
  k.kg = k.ventas + k.cesEnv + k.ef - k.ei - k.repos - k.compras;
  k.fCorte = fCorte;
  return k;
}
function htmlKgCria328_(k, costoProd, margen, moneda, ha) {
  if (!k) return '';
  const R = PESOS_REF_CRIA328_;
  const costoKg = k.kg > 0 ? costoProd / k.kg : null, margenKg = k.kg > 0 ? margen / k.kg : null, kgHa = ha > 0 ? k.kg / ha : null;
  const usados = Object.entries(k.usados);
  return `<div class="panel">
    <div class="panel-title">📊 Producción de la campaña — kilos producidos en Cría</div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-icon">⚖</div><div class="kpi-label">Kg producidos</div><div class="kpi-val">${fn(Math.round(k.kg))} kg</div><div class="kpi-sub">con pesos de referencia donde no hay pesada</div></div>
      ${kgHa !== null ? `<div class="kpi"><div class="kpi-icon">🌾</div><div class="kpi-label">Kg producidos / ha</div><div class="kpi-val">${fn(kgHa, 0)} kg</div></div>` : ''}
      ${costoKg !== null ? `<div class="kpi"><div class="kpi-icon">💲</div><div class="kpi-label">Costo / kg producido</div><div class="kpi-val">${fnMoneda_(costoKg, moneda)}</div><div class="kpi-sub">alimentación + veterinaria + sueldos + honorarios</div></div>` : ''}
      ${margenKg !== null ? `<div class="kpi"><div class="kpi-icon">${margenKg >= 0 ? '📈' : '📉'}</div><div class="kpi-label">Margen / kg producido</div><div class="kpi-val ${margenKg >= 0 ? 'kpi-pos' : 'kpi-neg'}">${fnMoneda_(margenKg, moneda)}</div></div>` : ''}
    </div>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--text2)">▸ Cómo se calculan los kilos y qué pesos se usaron${k.faltan.length ? ` <span style="color:var(--red);font-weight:600">· ⚠ ${k.faltan.length} sin peso (no suman)</span>` : ''}</summary>
      <div class="tw" style="margin-top:6px"><table class="dt"><tbody>
        <tr><td>+ Ventas (kg campo)</td><td class="tr">${fn(Math.round(k.ventas))} kg</td></tr>
        <tr><td>+ Cesiones a Recría y Terminación (destete)</td><td class="tr">${fn(Math.round(k.cesEnv))} kg</td></tr>
        <tr><td>+ Existencia final</td><td class="tr">${fn(Math.round(k.ef))} kg</td></tr>
        <tr><td>− Existencia inicial</td><td class="tr">${fn(Math.round(k.ei))} kg</td></tr>
        <tr><td>− Recibidos de otras actividades (reposición)</td><td class="tr">${fn(Math.round(k.repos))} kg</td></tr>
        <tr style="background:var(--bg2);font-weight:800"><td>= Kg producidos</td><td class="tr">${fn(Math.round(k.kg))} kg</td></tr>
      </tbody></table></div>
      <div style="font-size:12px;color:var(--text2);margin-top:8px"><strong>Pesos de referencia usados (animales sin pesada)</strong></div>
      <div class="tw"><table class="dt"><tbody>
        <tr><td>Vaca / vaca venta</td><td class="tr">${R.vaca} kg</td></tr>
        <tr><td>Toro</td><td class="tr">${R.toro} kg</td></tr>
        <tr><td>Torito</td><td class="tr">${R.torito} kg</td></tr>
        <tr><td>Vaquillona de 1 año</td><td class="tr">${R.vaquillona1} kg</td></tr>
        <tr><td>Vaquillona de 2 años o más</td><td class="tr">${R.vaquillona2} kg</td></tr>
        <tr><td>Ternero al pie</td><td class="tr">${R.ternNac} kg al nacer + ${String(R.ternGdp).replace('.', ',')} kg por día de vida</td></tr>
      </tbody></table></div>
      <div style="font-size:11px;color:var(--text3);margin-top:4px">Orden: 1) la última pesada del rodeo a esa fecha; 2) el peso con que los animales entraron al rodeo (destete o cesión pesada); 3) el peso de referencia. Un rodeo adulto sin pesada no baja del peso con que se lo tomó en la existencia inicial. Edad de la vaquillona: por el año que figura en el nombre del rodeo (nacidas en primavera; 2 años o más → peso adulto). Edad del ternero: promedio de las fechas de nacimiento del rodeo. Cabezas con pesada: ${fn(k.cabPesada)} · con peso de referencia: ${fn(k.cabRef)}. Los muertos no suman kilos.${usados.length ? ' Peso usado en la existencia final (rodeos sin pesada): ' + usados.map(([n, p]) => n + ' ' + fn(p) + ' kg').join(' · ') + '.' : ''}</div>
      ${k.faltan.length ? `<div style="font-size:12px;color:var(--red);margin-top:6px">Sin peso: ${k.faltan.join(' · ')}</div>` : ''}
    </details>
  </div>`;
}
// Mismo criterio que metodoValorizacion_, pero mirando el precio vigente A
// UNA FECHA dada (no siempre "hoy") — para que la etiqueta ("por kg"/"por
// cabeza") que se muestra coincida con el precio que realmente se usó en el
// cálculo cuando ese cálculo es a fecha fija (EF de una campaña cerrada, EI
// heredada), no con el precio de hoy. Distingue además "por kg (pesada
// propia)" de "por kg (peso de ingreso)" — este último es el caso en que el
// rodeo no tiene pesada propia todavía y se usó el peso con el que entró
// (destete/cesión) como estimación: el precio puede reflejar una ganancia o
// pérdida real por variación de precio, pero NO refleja el engorde propio
// del rodeo desde que entró, porque el sistema no tiene ese dato todavía.
function metodoValorizacionAFecha_(rodeo, fecha, fechaPrecio) {
  const ci313 = cierreRodeoAFecha_(rodeo.rodeo_id, fecha); // v313
  if (ci313) return '🔒 cierre ' + ci313.campNombre + (ci313.metodo ? ' — ' + String(ci313.metodo).replace(/^⚠ /, '') : '');
  const p = preciosValGet_(fechaPrecio || fecha);
  const cat = (rodeo.categoria || '').toLowerCase().trim();
  if (esPorCabezaSegunActividad_(cat, rodeo)) return 'por cabeza';
  const kgPropio = ultimaPesadaACorte_(rodeo.rodeo_id, fecha);
  const precioPorKg = cat === 'ternero' ? p.ternero : cat === 'ternera' ? p.ternera
    : cat === 'vaquillona' ? p.vaquillona : cat === 'vaquillona venta' ? p.vaquillona_venta
    : cat === 'novillito' ? p.novillito : cat === 'novillo' ? p.novillo
    : cat === 'vaca venta' ? p.vaca_venta : 0;
  // "vaquillona" es la única categoría de este grupo con un respaldo visible
  // (vaquillona_cab, campo de Cría) — el resto ya no tiene ningún respaldo
  // oculto: si falta el dato, se prefiere mostrar $0 antes que un número que
  // no se puede auditar desde la pantalla de Precios.
  if (!precioPorKg) return cat === 'vaquillona' ? 'por cabeza (falta $/kg de Recría)' : '⚠ SIN PRECIO ($/kg no cargado)';
  if (kgPropio) return 'por kg (pesada propia)';
  const ingreso = pesoIngresoRodeoAFecha_(rodeo.rodeo_id, fecha);
  if (ingreso.peso) return '⚠ por kg (peso de ingreso ' + fd(ingreso.fecha) + ' — sin pesada propia, no refleja engorde)';
  return cat === 'vaquillona' ? 'por cabeza (sin pesada ni peso de ingreso)' : '⚠ SIN PRECIO (sin pesada ni peso de ingreso)';
}

// ── EXISTENCIA INICIAL RECURSIVA (Recría) ────────────────────────────────
// Mismo mecanismo que en Cría (ver eiCriaCampana_/efCriaCampanaStockPorRodeo_
// más arriba): la Existencia Inicial de una campaña para Recría NUNCA se
// guarda — se calcula siempre como la Existencia Final de la campaña
// anterior, recursivamente, hasta el primer Saldo Inicial real cargado.
// A diferencia de Cría, acá NO hace falta el caso especial de "alta por
// parición": ningún Movimiento tageado [pid:...] apunta jamás a un rodeo de
// actividad Recría (esos van siempre al rodeo "Terneros (Madre)", que es de
// Cría) — así que cualquier Movimiento tipo 'Saldo inicial' que apunte a un
// rodeo de Recría es sin ambigüedad un alta real (arranque del sistema, o
// incorporación de un rodeo nuevo) y va derecho a la Existencia Inicial.
// No se filtra por rodeo "activo": un rodeo que hoy está inactivo pudo tener
// stock en una campaña vieja, y no tiene que desaparecer de su propia
// historia — mismo criterio que ya usa el backend (getStockTodos_) y que
// usan eiCriaCampana_/efCriaCampanaStockPorRodeo_ para Cría.
function rodeosRecriaIds_() {
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  return new Set(rodeos.filter(r => normAct_(r.actividad) === 'recria').map(r => String(r.rodeo_id)));
}
let _memoEiRecriaCampana_ = {};
function eiRecriaCampana_(campanaId) {
  if (!campanaId) return { stockPorRodeo: {}, propios: [] };
  if (_memoEiRecriaCampana_[campanaId]) return _memoEiRecriaCampana_[campanaId];
  const anterior = campanaAnteriorA_(campanaId);
  const base = anterior ? efRecriaCampanaStockPorRodeo_(anterior.campana_id) : {};

  const rodeosRecIds = rodeosRecriaIds_();
  const propios = (S.cache.movimientos || []).filter(m =>
    m.tipo === 'Saldo inicial' && rodeosRecIds.has(String(m.rodeo_destino_id)) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId)
  );
  const stockPorRodeo = Object.assign({}, base);
  propios.forEach(m => {
    stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + (Number(m.cantidad)||0);
  });

  const resultado = { stockPorRodeo, propios };
  _memoEiRecriaCampana_[campanaId] = resultado;
  return resultado;
}
// efRecriaCampanaStockPorRodeo_(campanaId): EI de esa campaña + todo lo que
// pasó DENTRO de ella para rodeos de Recría — entradas por destete (Traslado
// en bloque, tag [deid:...]), traslados internos entre rodeos de Recría,
// salidas a Terminación (Traslado en bloque de la Cesión, ver
// buildCesionesRecria), Ventas directas, y Mortandad. Los Egresos Recría NO
// se usan acá a propósito: son el registro CONTABLE de la cesión a
// Terminación (precio, para el margen), pero el movimiento de STOCK real ya
// lo captura el Movimiento vinculado que se crea junto con cada cesión —
// usar los dos sumaría la salida dos veces.
function efRecriaCampanaStockPorRodeo_(campanaId) {
  const ci313 = cierreStockPorRodeo_(campanaId, 'recria'); if (ci313) return ci313; // v313
  const ei = eiRecriaCampana_(campanaId);
  const stockPorRodeo = Object.assign({}, ei.stockPorRodeo);
  const rodeosRecIds = rodeosRecriaIds_();

  const movsC = (S.cache.movimientos || []).filter(m =>
    m.tipo !== 'Saldo inicial' && campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId) &&
    (rodeosRecIds.has(String(m.rodeo_destino_id)) || rodeosRecIds.has(String(m.rodeo_origen_id)))
  );
  movsC.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (rodeosRecIds.has(String(m.rodeo_destino_id))) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    if (rodeosRecIds.has(String(m.rodeo_origen_id))) stockPorRodeo[String(m.rodeo_origen_id)] = (stockPorRodeo[String(m.rodeo_origen_id)]||0) - cant;
  });
  const ventasC = (S.cache.ventas || []).filter(v => rodeosRecIds.has(String(v.rodeo_id)) && campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campanaId));
  ventasC.forEach(v => { stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  const mortandadC = (S.cache.mortandad || []).filter(m => rodeosRecIds.has(String(m.rodeo_id)) && campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId));
  mortandadC.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });
  return stockPorRodeo;
}

// ── EXISTENCIA INICIAL RECURSIVA (Terminación) ───────────────────────────
// Mismo mecanismo que Recría, aplicado a los corrales de Terminación/Engorde.
// Reusa rodeosEngordeValidos_() (ya excluye categorías que nunca deberían
// estar en un corral, ej. terneros) en vez de un normAct_ simple, para
// heredar esa misma protección acá. Tampoco hace falta el caso especial de
// parición — ningún [pid:...] apunta jamás a un corral de Terminación.
function rodeosTerminacionIds_() {
  return new Set(rodeosEngordeValidos_().map(r => String(r.rodeo_id)));
}
let _memoEiTerminacionCampana_ = {};
function eiTerminacionCampana_(campanaId) {
  if (!campanaId) return { stockPorRodeo: {}, propios: [] };
  if (_memoEiTerminacionCampana_[campanaId]) return _memoEiTerminacionCampana_[campanaId];
  const anterior = campanaAnteriorA_(campanaId);
  const base = anterior ? efTerminacionCampanaStockPorRodeo_(anterior.campana_id) : {};

  const rodeosIds = rodeosTerminacionIds_();
  const propios = (S.cache.movimientos || []).filter(m =>
    m.tipo === 'Saldo inicial' && rodeosIds.has(String(m.rodeo_destino_id)) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId)
  );
  const stockPorRodeo = Object.assign({}, base);
  propios.forEach(m => {
    stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + (Number(m.cantidad)||0);
  });

  const resultado = { stockPorRodeo, propios };
  _memoEiTerminacionCampana_[campanaId] = resultado;
  return resultado;
}
// efTerminacionCampanaStockPorRodeo_(campanaId): EI + Movimientos (cesión
// recibida de Recría, traslados internos entre corrales propios, que se
// cancelan solos al mirar la actividad en conjunto) + Ventas + Mortandad.
// Los Egresos Recría (destino Engorde) NO se usan acá — son el registro
// CONTABLE de la cesión (precio), pero el Movimiento vinculado ya mueve el
// stock real; usar los dos sumaría la entrada dos veces. Mismo criterio que
// ya usa Recría con Cesión desde Cría.
function efTerminacionCampanaStockPorRodeo_(campanaId) {
  const ci313 = cierreStockPorRodeo_(campanaId, 'terminacion'); if (ci313) return ci313; // v313
  const ei = eiTerminacionCampana_(campanaId);
  const stockPorRodeo = Object.assign({}, ei.stockPorRodeo);
  const rodeosIds = rodeosTerminacionIds_();

  const movsC = (S.cache.movimientos || []).filter(m =>
    m.tipo !== 'Saldo inicial' && campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId) &&
    (rodeosIds.has(String(m.rodeo_destino_id)) || rodeosIds.has(String(m.rodeo_origen_id)))
  );
  movsC.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (rodeosIds.has(String(m.rodeo_destino_id))) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    if (rodeosIds.has(String(m.rodeo_origen_id))) stockPorRodeo[String(m.rodeo_origen_id)] = (stockPorRodeo[String(m.rodeo_origen_id)]||0) - cant;
  });
  const ventasC = (S.cache.ventas || []).filter(v => rodeosIds.has(String(v.rodeo_id)) && campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campanaId));
  ventasC.forEach(v => { stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  const mortandadTC = (S.cache.mortandad || []).filter(m => rodeosIds.has(String(m.rodeo_id)) && campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId));
  mortandadTC.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });
  return stockPorRodeo;
}
