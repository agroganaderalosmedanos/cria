// Nombre de versión del archivo entregado — se muestra en el pie del Reporte
// Directorio para poder identificar, al comparar dos informes viejos, con qué
// versión del sistema se generó cada uno (la lógica de cálculo puede cambiar
// entre versiones aunque los datos de Sheets sean los mismos).
const APP_VERSION = 'index_consolidado_4_6_155_353';

window.S = {
  apiUrl: localStorage.getItem('cria_api_url') || 'https://script.google.com/macros/s/AKfycbz-ahGdifI9FykD0r6hz47fjPZ6H5TwKWMOsCfW5f_M41oXneTffMk7CKz0svOgezSD_w/exec',
  apiToken: localStorage.getItem('cria_api_token') || 'LosMedanos2026Cria',
  page: 'home',
  sidebarOpen: false,
  loading: false,
  syncStatus: 'idle',
  catalogs: null,
  selectedRodeoId: null,
  selectedCampoId: null,
  dashboard: null,
  stock: null,
  corralesStock: undefined,
  cache: {},
  modal: null,
};
const S = window.S;

function save() {
  localStorage.setItem('cria_api_url', S.apiUrl);
  localStorage.setItem('cria_api_token', S.apiToken);
}

function apiConfigured() { return !!(S.apiUrl && S.apiToken); }

async function apiCall(action, opts = {}) {
  if (!apiConfigured()) throw new Error('API no configurada');
  const t0Api_ = Date.now(); // v338 -- medición de tiempos (ver tiemposApp())
  const etiquetaApi_ = action + (opts.params && opts.params.entity ? ' ' + opts.params.entity : '') + (opts.body && opts.body.entity ? ' ' + opts.body.entity : '') + (opts.body && opts.body.ops ? ' ' + opts.body.ops.length + ' op' : '');
  S.syncStatus = 'busy';
  renderSyncDot();
  try {
    let url = S.apiUrl + '?action=' + action + '&token=' + encodeURIComponent(S.apiToken);
    if (opts.params) {
      Object.entries(opts.params).forEach(([k, v]) => { url += '&' + k + '=' + encodeURIComponent(v); });
    }
    const fetchOpts = { method: opts.body ? 'POST' : 'GET' };
    if (opts.body) {
      // Inyectar usuario de sesión automáticamente en todos los POST
      const session = window.__lmSession || {};
      const bodyConUsuario = { ...opts.body, usuario: session.usuario || 'sistema' };
      fetchOpts.body = JSON.stringify(bodyConUsuario);
      fetchOpts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    }
    const res = await fetch(url, fetchOpts);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Error desconocido');
    // v313 -- aviso: se tocó un dato de una campaña cerrada
    try {
      if ((action === 'create' || action === 'update') && opts.body && opts.body.data && opts.body.entity !== 'cierres_campana') {
        const d = opts.body.data;
        const cc = campanaCerradaDeFecha_(d.fecha || d.fecha_salida || '', d.campana_id || '');
        if (cc) setTimeout(() => toast('⚠ Ese dato es de la campaña ' + cc.nombre + ', que está CERRADA: no cambia su cierre. Si es una corrección, reabrila en Campañas y volvé a cerrarla.', 'err'), 1200);
      }
    } catch (e) {}
    S.syncStatus = 'ok';
    renderSyncDot();
    registrarTiempo_(etiquetaApi_, t0Api_, true);
    return json.data;
  } catch (err) {
    S.syncStatus = 'bad';
    renderSyncDot();
    registrarTiempo_(etiquetaApi_, t0Api_, false);
    throw err;
  }
}

// v338 -- MEDICIÓN DE TIEMPOS. Cada viaje a Apps Script queda anotado (qué se
// pidió y cuántos segundos tardó). En la consola: tiemposApp() muestra los
// últimos 60. No cambia nada del funcionamiento.
function registrarTiempo_(etiqueta, t0, ok) {
  try {
    if (!S._tiempos) S._tiempos = [];
    S._tiempos.push({ hora: new Date().toTimeString().slice(0, 8), pedido: etiqueta, segundos: Math.round((Date.now() - t0) / 100) / 10, ok: ok });
    if (S._tiempos.length > 300) S._tiempos.splice(0, S._tiempos.length - 300);
  } catch (e) {}
}
window.tiemposApp = function () { console.table((S._tiempos || []).slice(-60)); return 'Viajes anotados: ' + (S._tiempos || []).length; };

// v338 -- LOTE (backend v35). Antes, guardar algo eran varios viajes SEGUIDOS a
// Apps Script (grabar, y después volver a pedir la lista, el stock, etc.), y
// cada viaje cuesta 1 a 3 segundos fijos. Con "lote" se graba y se reciben los
// datos frescos en UN solo viaje. ops = [{ op:'create'|'update'|'delete'|
// 'importarFielddata', entity, id, data, body, grupo }]; refrescar = lo que hay
// que traer de nuevo ('consumos_insumos', 'stockProductos', 'stock',
// 'dashboard', 'catalog', ...).
// Si el backend todavía no tiene "lote" (anterior a v35) devuelve null y quien
// llama sigue por el camino de siempre. Un error de red NO cae al camino viejo
// (no se sabe si se grabó: se avisa, igual que antes).
async function apiLote_(ops, refrescar) {
  if (S._sinLote) return null;
  let r;
  try {
    r = await apiCall('lote', { body: { ops: ops, refrescar: refrescar || [] } });
  } catch (e) {
    if (/Acci[oó]n desconocida: lote/.test(String(e && e.message || ''))) { S._sinLote = true; S.syncStatus = 'ok'; renderSyncDot(); return null; }
    throw e;
  }
  // Mismo aviso que apiCall cuando se toca un dato de una campaña cerrada
  try {
    const avisadas = {};
    ops.forEach(op => {
      if ((op.op !== 'create' && op.op !== 'update') || !op.data || op.entity === 'cierres_campana') return;
      const d = op.data;
      const cc = campanaCerradaDeFecha_(d.fecha || d.fecha_salida || '', d.campana_id || '');
      if (cc && !avisadas[cc.nombre]) { avisadas[cc.nombre] = true; setTimeout(() => toast('⚠ Ese dato es de la campaña ' + cc.nombre + ', que está CERRADA: no cambia su cierre. Si es una corrección, reabrila en Campañas y volvé a cerrarla.', 'err'), 1200); }
    });
  } catch (e) {}
  await aplicarRefrescos_((r && r.datos) || {}, refrescar || []);
  return r;
}
// v345 -- VENTAS A FRIGORÍFICO PROVISORIAS (Crist, 09/12/2026). El frigorífico
// paga por kg de CARNE; en la salida se cargan los kg VIVOS (los que usa el
// cálculo de kg producidos), el precio por kg de carne pactado y un rinde
// estimado. Mientras no llega la liquidación, el ingreso es
//   kg vivos × rinde estimado × precio kg carne
// y se guarda como precio_pactado (= precio equivalente por kg vivo), así que
// TODOS los cálculos de la app lo toman sin cambiar ninguna fórmula. Se marca
// en naranja como "provisoria". Columnas de la hoja Ventas:
//   tipo_liquidacion = 'frigorifico' · precio_proporcional_kg = $/kg carne
//   pactado (queda guardado para control e histórico) · rinde_pct = rinde
//   estimado (la liquidación lo reemplaza por el real) · estado = 'provisoria'
function ventaProvisoria_(v) {
  return !!v && !(Number(v.importe_liq) > 0) && !String(v.estado || '').includes('liquidado') && Number(v.precio_pactado) > 0;
}
function ventaEsFrigorifico_(v) { return !!v && String(v.tipo_liquidacion || '') === 'frigorifico'; }
// Atributo de estilo para una fila de venta en las tablas de detalle
function estiloFilaVenta_(v) {
  if (ventaProvisoria_(v)) return ' style="background:rgba(230,140,30,0.13)" title="Provisoria: falta la liquidación"';
  if (!(Number(v && v.importe_liq) > 0)) return ' style="background:rgba(200,150,40,0.04)"';
  return '';
}
function badgeVentaProv_(v) {
  if (!ventaProvisoria_(v)) return '';
  const det = ventaEsFrigorifico_(v) && Number(v.precio_proporcional_kg) > 0 ? ' · carne $ ' + fn(v.precio_proporcional_kg) + '/kg × rinde ' + fn(v.rinde_pct, 1) + '%' : '';
  return ' <span style="font-size:10px;font-weight:700;color:#b5651d;white-space:nowrap" title="Ingreso provisorio hasta la liquidación' + det + '">⏳ provisoria</span>';
}
// Último rinde REAL (de una venta liquidada a frigorífico) de un comprador
function ultimoRindeComprador_(comprador) {
  const c = String(comprador || '').trim().toLowerCase();
  if (!c) return null;
  const l = (S.cache.ventas || []).filter(v => String(v.comprador || '').trim().toLowerCase() === c && String(v.estado || '').includes('liquidado') && Number(v.rinde_pct) > 0)
    .sort((a, b) => String(b.fecha_salida || '').localeCompare(String(a.fecha_salida || '')));
  return l.length ? Number(l[0].rinde_pct) : null;
}

// v343 -- Número de versión del backend (ej. 36), pedido una sola vez. Lo usan
// las pantallas que necesitan algo que solo existe desde cierta versión (el
// número de un registro recién creado DENTRO de un texto, v36): con un
// backend más viejo siguen por el camino de siempre.
function backendVersion_() {
  if (!S._backendVersionP) {
    S._backendVersionP = apiCall('version')
      .then(r => { const m = /v(\d+)\s*$/.exec(String(r && r.version || '')); return m ? Number(m[1]) : 0; })
      .catch(() => { S._backendVersionP = null; return 0; });
  }
  return S._backendVersionP;
}

// v342 -- Crear UN registro y traer lo indicado en un solo viaje. Devuelve
// true si se hizo por lote; false si el backend no tiene "lote" (quien llama
// sigue con su camino de siempre). Si el backend rechaza el dato (ej. stock
// insuficiente), tira el error con su mensaje, igual que apiCall.
async function crearEnLote_(entity, data, refrescar) {
  const lote = await apiLote_([{ op: 'create', entity: entity, data: data }], refrescar);
  if (!lote) return false;
  const r = lote.resultados && lote.resultados[0];
  if (!r || !r.ok) throw new Error((r && r.error) || 'No se pudo grabar.');
  return true;
}
// Pone en memoria lo que devolvió el lote. Si algo no vino (error al leerlo),
// se pide por el camino de siempre.
async function aplicarRefrescos_(datos, pedidos) {
  const faltan = [];
  pedidos.forEach(k => {
    const v = datos[k];
    if (v === undefined || (v && !Array.isArray(v) && v.__error)) { faltan.push(k); return; }
    if (k === 'stockProductos') S.stockProductos = v;
    else if (k === 'stock') S.stock = v;
    else if (k === 'dashboard') S.dashboard = v;
    else if (k === 'catalog') aplicarCatalogos_(v);
    else { invalidateCache(k); S.cache[k] = v; }
  });
  if (!faltan.length) return;
  await Promise.all(faltan.map(k => (
    k === 'stockProductos' ? loadStockProductos() :
    k === 'stock' ? loadStock() :
    k === 'dashboard' ? loadDashboard() :
    k === 'catalog' ? loadCatalogs() :
    (invalidateCache(k), loadEntity(k, true))
  ).catch(e => console.warn('Refresco ' + k + ':', e))));
}

function renderSyncDot() {
  const el = document.getElementById('sync-dot');
  if (!el) return;
  el.className = 'sync-dot ' + (S.syncStatus === 'busy' ? 'busy' : S.syncStatus === 'bad' ? 'bad' : 'ok');
}

function toast(msg, type) {
  type = type || 'ok';
  const zone = document.getElementById('toast-zone');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  zone.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

// v322 -- fecha LOCAL (Argentina). Antes usaba la hora UTC: desde las 21:00 la app
// tomaba la fecha de MAÑANA (fecha de corte, fechas por defecto al cargar registros).
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

// Calcula el stock de TODOS los rodeos a una fecha de corte específica (≤ corte),
// replicando en el frontend la misma lógica que el backend usa en getStockRodeoAFecha_/
// getStockTodos. Se usa para que los dashboards individuales puedan mostrar el margen
// "como si fuera" una fecha pasada, sin que datos cargados después (ej. una venta de
// mitad de mes que todavía no cerró el período) contaminen el resultado.
function stockPorRodeoACorte_(corte) {
  const movs = S.cache.movimientos || [];
  const ventas = S.cache.ventas || [];
  const mortandad = S.cache.mortandad || [];
  const stockMap = {};
  movs.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    const fechaOk = (m.fecha || '') <= corte;
    if (m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento') {
      // El saldo inicial (y el nacimiento) respetan su propia fecha, igual que el backend.
      if (fechaOk) stockMap[String(m.rodeo_destino_id)] = (stockMap[String(m.rodeo_destino_id)] || 0) + cant;
      return;
    }
    if (!fechaOk) return;
    if (m.rodeo_destino_id) stockMap[String(m.rodeo_destino_id)] = (stockMap[String(m.rodeo_destino_id)] || 0) + cant;
    if (m.rodeo_origen_id)  stockMap[String(m.rodeo_origen_id)]  = (stockMap[String(m.rodeo_origen_id)]  || 0) - cant;
  });
  ventas.forEach(v => {
    if ((v.fecha_salida || '') <= corte) {
      stockMap[String(v.rodeo_id)] = (stockMap[String(v.rodeo_id)] || 0) - (Number(v.cant_animales) || 0);
    }
  });
  mortandad.forEach(m => {
    if ((m.fecha || '') <= corte && !esMortandadPorParicion_(m)) {
      stockMap[String(m.rodeo_id)] = (stockMap[String(m.rodeo_id)] || 0) - (Number(m.cantidad) || 1);
    }
  });
  return stockMap;
}
// Detecta si un registro de Mortandad corresponde a un TERNERO NACIDO MUERTO
// (el backend lo crea automáticamente al cargar "nacidos_muertos" en una
// Parición, etiquetado con el mismo [pid:<id>] que usa esAltaPorParicion_).
// OJO — bug encontrado por el usuario: el backend registra esta mortandad en
// el rodeo de la MADRE (ej. "Vacas Rodeo 3"), porque el ternero nunca llegó a
// tener su propio rodeo — pero eso hacía que el sistema le restara una cabeza
// al stock de VACAS como si una vaca hubiera muerto, cuando en realidad la
// vaca sigue viva y fue el ternero el que nació muerto. Esta función permite
// excluir estos registros del cálculo de stock de la madre en todos lados
// (ver stockPorRodeoACorte_), y reclasificarlos como mortandad de "terneros"
// en vez de "vaca" en los reportes por categoría.
function esMortandadPorParicion_(m) {
  if (!m) return false;
  const obs = String(m.observacion || '');
  return /\[pid:\d+\]/.test(obs) && /^Nacido muerto/i.test(obs);
}
// ══════════════════════════════════════════════════════════════════════
// v320 -- CAUSA DE MORTANDAD y RESUMEN DE MUERTES DE CRÍA (Crist, 06/12/2026)
// La causa sale del campo "causa" (combo en ✎ de Mortandad) o, si está vacío,
// de la nota: primero "CAUSA: <palabra>" (como se le pidió a Nacho en
// Fielddata) y si no, por palabras sueltas (puma, comido, parto, diarrea…).
// Los registros "Nacido muerto … [pid:]" NO son muertes: el ternero nunca
// estuvo en el stock y la madre sigue viva; se cuentan como nacidos muertos
// desde Pariciones.
// ══════════════════════════════════════════════════════════════════════
// v320 -- usa la MISMA lista de causas que ya tenía la app (CAUSAS_MORT_, combo
// de ✎ Mortandad y Excel de Pérdidas reproductivas). Orden: 1) campo Causa;
// 2) nota con "CAUSA: <palabra>" (lo que se le pidió a Nacho en Fielddata);
// 3) clasificarCausaMortandad_ sobre la nota.
const CAUSA_PREDADOR_ = 'Predador (puma, ataque, peludo)';
function causaDesdePalabra_(x) {
  const t = String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!t) return '';
  if (/^(puma|predador|depred|ataque|zorro|perro|peludo|carancho)/.test(t)) return CAUSA_PREDADOR_;
  if (/^part/.test(t)) return 'Parto distócico (de patas, lánguido, parteo)';
  if (/^(diarr|neumo|respir|enferm)/.test(t)) return 'Enfermedad (diarrea, neumonía, otras)';
  if (/^empast/.test(t)) return 'Empaste';
  if (/^mellizo/.test(t)) return 'Mellizos';
  if (/^(guacho|abandon)/.test(t)) return 'Guacho / abandono';
  if (/^manejo/.test(t)) return 'Manejo (tuberculina, castración)';
  if (/^frio/.test(t)) return 'Frío';
  if (/^malforma/.test(t)) return 'Malformación congénita';
  if (/^accid/.test(t)) return 'Accidente';
  if (/^debil/.test(t)) return 'Débil / madre flaca';
  if (/^bicher/.test(t)) return 'Bichera';
  if (/^(sin causa|otra)/.test(t)) return 'Sin causa / sin dato';
  return '';
}
function causaMortandad_(m) {
  if (!m) return 'Sin causa / sin dato';
  const reg = String(m.causa || '').trim();
  if (reg && CAUSAS_MORT_.includes(reg)) return reg;
  if (reg) { const k = causaDesdePalabra_(reg); if (k) return k; }
  const t = String(m.observacion || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mm = t.match(/causa\s*:\s*([a-z ]+)/);
  if (mm) { const k = causaDesdePalabra_(mm[1]); if (k) return k; }
  if (/comid[oa]s? por/.test(t)) return CAUSA_PREDADOR_; // "comido por el puma / los bichos / el peludo"
  if (/empast/.test(t)) return 'Empaste';
  return clasificarCausaMortandad_(m.observacion);
}
function esDepredacionMort_(m) { return causaMortandad_(m) === CAUSA_PREDADOR_; }

// Resumen de muertes de Cría de una campaña (mismo filtro de campaña y corte
// que calcMargenCriaCampana_). Lo usan el Dashboard de Cría, el Margen Bruto
// (Reporte, Resultado económico, Resultados productivos) y el Excel.
function mortandadCriaCampana_(campanaId, corte) {
  const corteC = corte || today();
  const camp = (S.cache.campanas || []).find(c => String(c.campana_id) === String(campanaId));
  const activa = !!(camp && (camp.activa === true || String(camp.activa).toUpperCase() === 'TRUE'));
  const enCamp = (fecha, cid) => (!activa || String(fecha || '') <= corteC) && campanaEfectiva_(fecha, cid) === String(campanaId);
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const rPorId = Object.fromEntries(rodeos.map(r => [String(r.rodeo_id), r]));
  const cria = r => r && normAct_(r.actividad) === 'cria';
  const madres = {}; // nombre de rodeo madre -> fila
  const fila = nombre => (madres[nombre] = madres[nombre] || { madre: nombre, vivos: 0, nacMuertos: 0, depred: 0, otras: 0 });
  (S.cache.pariciones || []).forEach(p => {
    const r = rPorId[String(p.rodeo_id)];
    if (!cria(r) || !enCamp(p.fecha, p.campana_id)) return;
    const f = fila(r.nombre);
    f.vivos += Number(p.nacidos_vivos) || 0;
    f.nacMuertos += Number(p.nacidos_muertos) || 0;
  });
  const muertes = { terneros: 0, vacas: 0, vaquillonas: 0, vacasVenta: 0, toros: 0, otros: 0 };
  const causas = {}; let otrosTerneros = { depred: 0, otras: 0 };
  const adultosPorRodeo = { vacas: {}, vaquillonas: {}, vacasVenta: {}, toros: {}, otros: {} }; // v322 -- detalle de "¿de dónde salen las N muertes?"
  const sumaR = (k, nom, n) => { adultosPorRodeo[k][nom] = (adultosPorRodeo[k][nom] || 0) + n; };
  (S.cache.mortandad || []).forEach(m => {
    const r = rPorId[String(m.rodeo_id)];
    if (!cria(r) || !enCamp(m.fecha, m.campana_id) || esMortandadPorParicion_(m)) return;
    const n = Number(m.cantidad) || 1;
    const cat = String(r.categoria || '').toLowerCase().trim();
    const causa = causaMortandad_(m);
    causas[causa] = (causas[causa] || 0) + n;
    if (cat === 'ternero' || cat === 'ternera') {
      muertes.terneros += n;
      const mt = String(r.nombre || '').match(/^Terner[oa]s?\s*\((.+)\)\s*$/i);
      const dep = causa === CAUSA_PREDADOR_;
      if (mt && !/guacho/i.test(r.nombre)) { const f = fila(mt[1].trim()); if (dep) f.depred += n; else f.otras += n; }
      else { if (dep) otrosTerneros.depred += n; else otrosTerneros.otras += n; }
    } else if (cat === 'vaca') { muertes.vacas += n; sumaR('vacas', r.nombre, n); }
    else if (cat === 'vaquillona') { muertes.vaquillonas += n; sumaR('vaquillonas', r.nombre, n); }
    else if (cat.indexOf('venta') >= 0) { muertes.vacasVenta += n; sumaR('vacasVenta', r.nombre, n); }
    else if (cat === 'toro' || cat === 'torito') { muertes.toros += n; sumaR('toros', r.nombre, n); }
    else { muertes.otros += n; sumaR('otros', r.nombre, n); }
  });
  const filas = Object.values(madres).filter(f => f.vivos || f.nacMuertos || f.depred || f.otras).sort((a, b) => b.vivos - a.vivos);
  const sum = k => filas.reduce((s, f) => s + f[k], 0);
  const tot = { vivos: sum('vivos'), nacMuertos: sum('nacMuertos'), depred: sum('depred') + otrosTerneros.depred, otras: sum('otras') + otrosTerneros.otras };
  tot.perdida = tot.nacMuertos + tot.depred + tot.otras;
  const totalMuertes = muertes.terneros + muertes.vacas + muertes.vaquillonas + muertes.vacasVenta + muertes.toros + muertes.otros;
  return { filas, otrosTerneros, tot, muertes, totalMuertes, causas, adultosPorRodeo };
}
// Cuadro "Nacidos y muertes de terneros" por rodeo de madres (+ muertes de adultos)
function htmlCuadroMortTerneros_(res, opts) {
  opts = opts || {};
  if (!res || (!res.tot.vivos && !res.totalMuertes && !res.tot.nacMuertos)) return '<div style="font-size:12px;color:var(--text3)">Sin pariciones ni muertes en la campaña.</div>';
  const pct = (a, b) => b > 0 ? (a / b * 100).toFixed(1).replace('.', ',') + '%' : '—';
  const td = 'padding:4px 8px;text-align:right';
  // v322 -- "¿De dónde salen las N muertes?" (Crist, 06/12/2026)
  const Md = res.muertes, AR = res.adultosPorRodeo || {};
  const detR = k => Object.entries(AR[k] || {}).sort((a, b) => b[1] - a[1]).map(([nom, n]) => `${fn(n)} ${nom}`).join(' · ');
  let h = `<div style="font-size:13px;font-weight:700;margin-bottom:4px">💀 ¿De dónde salen las ${fn(res.totalMuertes)} muertes de Cría?</div>
  <table class="dt" style="font-size:12.5px;margin-bottom:14px"><thead><tr><th>Qué</th><th class="tr">Cabezas</th><th>Detalle</th></tr></thead><tbody>
    <tr><td>Terneros al pie</td><td style="${td};font-weight:700">${fn(Md.terneros)}</td><td>${fn(res.tot.depred)} por depredación + ${fn(res.tot.otras)} por otras causas (cuadro de abajo)</td></tr>
    ${Md.vacas ? `<tr><td>Vacas de cría</td><td style="${td};font-weight:700">${fn(Md.vacas)}</td><td>${detR('vacas')}</td></tr>` : ''}
    ${Md.vaquillonas ? `<tr><td>Vaquillonas</td><td style="${td};font-weight:700">${fn(Md.vaquillonas)}</td><td>${detR('vaquillonas')}</td></tr>` : ''}
    ${Md.vacasVenta ? `<tr><td>Vacas venta</td><td style="${td};font-weight:700">${fn(Md.vacasVenta)}</td><td>${detR('vacasVenta')}</td></tr>` : ''}
    ${Md.toros ? `<tr><td>Toros</td><td style="${td};font-weight:700">${fn(Md.toros)}</td><td>${detR('toros')}</td></tr>` : ''}
    ${Md.otros ? `<tr><td>Otros</td><td style="${td};font-weight:700">${fn(Md.otros)}</td><td>${detR('otros')}</td></tr>` : ''}
    <tr style="font-weight:800;background:var(--bg2)"><td>Total muertes</td><td style="${td}">${fn(res.totalMuertes)}</td><td style="font-weight:400">+ ${fn(res.tot.nacMuertos)} nacidos muertos aparte (nunca estuvieron en el stock)</td></tr>
  </tbody></table>
  <div style="font-size:13px;font-weight:700;margin-bottom:4px">🐣 Nacidos y muertes de terneros por rodeo de madres</div>`;
  h += `<table class="dt" style="font-size:12.5px"><thead><tr><th>Rodeo de madres</th><th class="tr">Nacidos vivos</th><th class="tr">Nacidos muertos</th><th class="tr">Muertos por depredación</th><th class="tr">Muertos otras causas</th><th class="tr">Pérdida total</th><th class="tr">% s/ nacidos</th></tr></thead><tbody>`;
  res.filas.forEach(f => {
    const per = f.nacMuertos + f.depred + f.otras;
    h += `<tr><td>${f.madre}</td><td style="${td}">${fn(f.vivos)}</td><td style="${td}">${fn(f.nacMuertos)}</td><td style="${td}">${fn(f.depred)}</td><td style="${td}">${fn(f.otras)}</td><td style="${td};font-weight:600">${fn(per)}</td><td style="${td}">${pct(per, f.vivos + f.nacMuertos)}</td></tr>`;
  });
  const ot = res.otrosTerneros;
  if (ot.depred || ot.otras) h += `<tr><td style="color:var(--text2)">Otros terneros (guachos / sin madre)</td><td style="${td}">—</td><td style="${td}">—</td><td style="${td}">${fn(ot.depred)}</td><td style="${td}">${fn(ot.otras)}</td><td style="${td};font-weight:600">${fn(ot.depred + ot.otras)}</td><td style="${td}">—</td></tr>`;
  const T = res.tot;
  h += `<tr style="font-weight:800;background:var(--bg2)"><td>Total</td><td style="${td}">${fn(T.vivos)}</td><td style="${td}">${fn(T.nacMuertos)} <span style="font-weight:400;font-size:11px">(${pct(T.nacMuertos, T.vivos + T.nacMuertos)})</span></td><td style="${td}">${fn(T.depred)}</td><td style="${td}">${fn(T.otras)}</td><td style="${td}">${fn(T.perdida)}</td><td style="${td}">${pct(T.perdida, T.vivos + T.nacMuertos)}</td></tr>`;
  h += `</tbody></table>`;
  const M = res.muertes;
  const partes = [];
  if (M.terneros) partes.push(`${fn(M.terneros)} terneros`);
  if (M.vacas) partes.push(`${fn(M.vacas)} vaca${M.vacas === 1 ? '' : 's'}`);
  if (M.vaquillonas) partes.push(`${fn(M.vaquillonas)} vaquillona${M.vaquillonas === 1 ? '' : 's'}`);
  if (M.vacasVenta) partes.push(`${fn(M.vacasVenta)} vaca${M.vacasVenta === 1 ? '' : 's'} venta`);
  if (M.toros) partes.push(`${fn(M.toros)} toro${M.toros === 1 ? '' : 's'}`);
  if (M.otros) partes.push(`${fn(M.otros)} otros`);
  h += `<div style="font-size:12px;color:var(--text2);margin-top:6px">💀 <b>${fn(res.totalMuertes)}</b> muertes en Cría${partes.length ? ': ' + partes.join(' · ') : ''} — más <b>${fn(T.nacMuertos)}</b> nacidos muertos (no estuvieron en el stock).</div>`;
  const cs = Object.entries(res.causas).sort((a, b) => b[1] - a[1]);
  if (cs.length) h += `<div style="font-size:11.5px;color:var(--text3);margin-top:3px">Por causa: ${cs.map(([c, n]) => c + ' ' + fn(n)).join(' · ')}. La causa sale del campo Causa de Mortandad o, si está vacío, de la nota.</div>`;
  if (T.vivos) h += `<div style="font-size:11.5px;color:var(--text3);margin-top:2px">Mortandad de terneros: ${fn(T.nacMuertos + T.depred + T.otras)} = ${fn(T.nacMuertos)} nacidos muertos + ${fn(T.depred + T.otras)} muertos después de nacer (${pct(T.depred + T.otras, T.vivos)} de los vivos).</div>`;
  return h;
}
// Detecta si un Traslado de salida de un rodeo de vacas/vaquillonas NO debe
// restar de "preñadas pendientes de parir". Cuatro casos confirmados por el
// usuario:
// 1. Ya está vinculado a un Aborto formal ([abid:...]) — se cuenta en
//    "Abortos", contarlo también acá lo restaría dos veces.
// 2. Ya está vinculado a una Parición ([pid:...]) — la vaca ya parió (cría
//    viva o muerta) y se cuenta en "Parieron"; si además se trasladó
//    después (ej. descarte post-parto), no hay que restarla de nuevo.
// 3. La observación dice explícitamente "vacía(s)" o "ternero muerto" (sin
//    tag, cargado a mano antes de que existiera el tag automático) — mismo
//    criterio que el caso 1/2 pero detectado por texto en vez de tag, igual
//    que ya se hace con abortos sueltos (abortosCompletos_).
// 4. El Traslado tiene la MISMA caravana que un Aborto formal de ese mismo
//    rodeo, registrado en una fecha igual o anterior — sin tag y sin texto
//    ("Vacas Plantel", caravana H564: abortó el 14/06, se trasladó a Venta
//    el 16/06, observación vacía). Se cruza por caravana+rodeo porque es lo
//    único que los liga.
// Compartida entre vacasPendientesDeParir_ y calcularVacasReproductivas_
// para que las dos SIEMPRE den el mismo número — antes cada una tenía su
// propia lógica y se desincronizaban.
function indiceAbortosPorCaravana_() {
  const idx = {}; // "rodeo_id|CARAVANA" -> fecha de aborto más reciente
  (S.cache.abortos || []).forEach(a => {
    const car = String(a.caravana_vaca || '').trim().toUpperCase();
    if (!car) return;
    const key = String(a.rodeo_id) + '|' + car;
    if (!idx[key] || String(a.fecha) > idx[key]) idx[key] = a.fecha;
  });
  return idx;
}
function trasladoNoRestaPrenadas_(m, idxAbortosCaravana) {
  if (!m) return false;
  const obs = String(m.observaciones || '');
  if (/\[abid:\d+\]/.test(obs)) return true;
  if (/\[pid:\d+\]/.test(obs)) return true;
  if (/vac[ií]a/i.test(obs)) return true;
  if (/terneros?\s*muert[oa]s?/i.test(obs)) return true;
  // v239: "parió" (sin mencionar guacho) = la vaca ya parió y su parición SÍ está cargada
  // (cuenta en "Parieron"): restarla también de las preñadas la descuenta dos veces.
  // Si dice "guacho", el nacimiento NO está en Pariciones (el guacho se cargó como saldo
  // inicial aparte), así que esa vaca sigue restando de las preñadas.
  if (/pari[óo](?![a-záéíóúñ])/i.test(obs) && !/guach/i.test(obs)) return true;
  if (idxAbortosCaravana && m.caravana) {
    const key = String(m.rodeo_origen_id) + '|' + String(m.caravana).trim().toUpperCase();
    const fechaAborto = idxAbortosCaravana[key];
    if (fechaAborto && String(m.fecha) >= String(fechaAborto)) return true;
  }
  return false;
}
// Último peso promedio registrado de un rodeo, respetando la fecha de corte
// (no usa pesadas posteriores al corte, para no adelantar información).
// ═══════════════════════════════════════════════════════════════════════
// v313 -- CIERRE DE CAMPAÑA (Crist, 05/12/2026). Al cerrar una campaña se guarda
// (hoja "Cierres Campaña", una fila por actividad) la existencia final rodeo por
// rodeo: cabezas, kg promedio, valor y método. Desde ahí, la EF de esa campaña y
// la EI de la siguiente se leen del cierre guardado y NO se recalculan con
// precios, pesadas o movimientos cargados después. "Reabrir" borra el cierre.
// ═══════════════════════════════════════════════════════════════════════
let _cierreIgnorar_ = null;              // campaña a ignorar (para comparar el cierre contra el cálculo de hoy)
let _memoCierreSrc_ = null, _memoCierreMap_ = null;
function cierreMapa_() {
  const src = S.cache.cierres_campana || [];
  if (_memoCierreSrc_ === src && _memoCierreMap_) return _memoCierreMap_;
  const map = {};
  src.forEach(f => {
    let det = {};
    try { det = JSON.parse(f.detalle || '{}'); } catch (e) { det = {}; }
    const k = String(f.campana_id);
    (map[k] = map[k] || {})[String(f.actividad)] = { fila: f, rodeos: det.rodeos || {} };
  });
  _memoCierreSrc_ = src; _memoCierreMap_ = map;
  return map;
}
function campanaCerrada_(campId) {
  if (_cierreIgnorar_ && String(_cierreIgnorar_) === String(campId)) return false;
  const m = cierreMapa_()[String(campId)];
  return !!(m && Object.keys(m).length);
}
function cierreStockPorRodeo_(campId, act) {
  if (!campanaCerrada_(campId)) return null;
  const m = cierreMapa_()[String(campId)];
  if (!m[act]) return null;
  const out = {};
  Object.entries(m[act].rodeos).forEach(([rid, x]) => { out[rid] = Number(x.cab) || 0; });
  return out;
}
function cierreRodeoAFecha_(rodeoId, fecha) {
  const f = String(fecha || '').slice(0, 10);
  if (!f) return null;
  const camp = (S.cache.campanas || []).find(c => String(c.fecha_fin || '').slice(0, 10) === f && campanaCerrada_(c.campana_id));
  if (!camp) return null;
  const m = cierreMapa_()[String(camp.campana_id)];
  for (const act of Object.keys(m)) {
    const x = m[act].rodeos[String(rodeoId)];
    if (x) return Object.assign({ campNombre: camp.nombre }, x);
  }
  return null;
}
// campaña cerrada a la que pertenece una fecha (o un campana_id)
function campanaCerradaDeFecha_(fecha, campanaId) {
  const cid = campanaId ? String(campanaId) : (fecha ? campanaEfectiva_(fecha, '') : '');
  if (!cid || !campanaCerrada_(cid)) return null;
  return (S.cache.campanas || []).find(c => String(c.campana_id) === cid) || null;
}
function ultimaPesadaACorte_(rodeoId, corte) {
  const ci313 = cierreRodeoAFecha_(rodeoId, corte); // v313 -- peso guardado en el cierre
  if (ci313 && Number(ci313.peso) > 0) return Number(ci313.peso);
  const pesadasR = (S.cache.pesadas || [])
    .filter(p => String(p.rodeo_id) === String(rodeoId) && (p.fecha || '') <= corte)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return pesadasR[0] ? Number(pesadasR[0].peso_prom_kg) || 0 : 0;
}
// Compara por_campo de forma robusta: acepta true, "true", "TRUE", "True", 1, "1"
function esPorCampo_(v) {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') return v.toLowerCase() === 'true' || v === '1';
  return false;
}

// v301 -- fecha 'AAAA-MM-DD' → 'may 2026' (textos de los dashboards)
// v314 -- "(activa)" al lado de la campaña activa en los combos de campaña
function campEsActivaNombre314_(nombre) {
  const c = (S.cache.campanas || []).find(x => x.nombre === nombre);
  return !!(c && (c.activa === true || String(c.activa).toUpperCase() === 'TRUE'));
}
function campActivaNombre314_() {
  const c = (S.cache.campanas || []).find(x => x.activa === true || String(x.activa).toUpperCase() === 'TRUE');
  return c ? c.nombre : '';
}
function fdMes301_(f) {
  const m = String(f || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return '—';
  return ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][Number(m[2]) - 1] + ' ' + m[1];
}
// v301 -- Dashboard de Cría: una línea de Ingresos/Egresos abre su detalle (abajo, plegable) y baja hasta él
function dashAbrirDetalle_(k) {
  S._dashDetAb = S._dashDetAb || {};
  S._dashDetAb[k] = true;
  render();
  setTimeout(() => { const el = document.getElementById('det-' + k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
}
// v301 -- atributos de un detalle plegable del Dashboard (recuerda si quedó abierto entre renders)
function dashDetAttrs_(k) {
  const ab = !!(S._dashDetAb && S._dashDetAb[k]);
  return `id="det-${k}" ${ab ? 'open' : ''} ontoggle="(S._dashDetAb=S._dashDetAb||{})['${k}']=this.open"`;
}
// v301 -- abre la pantalla de Alimentación / Veterinaria (pestaña Costos) en la actividad indicada
// v310 -- desde el Dashboard de Recría: abre su pestaña Costos (Alimentación / Veterinaria)
function rcIrCostos310_(tipo) {
  S._ciTipo = tipo || 'Alimentación';
  S._ciAbiertos = {};
  goto('recria_dashboard_costos');
}
function dashIrCostos_(tipo, act) {
  S._ciTipo = tipo || 'Alimentación';
  return ciIrActividad320_(act || 'cria'); // v320
}
function fd(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) return parts[2] + '/' + parts[1] + '/' + parts[0];
  return dateStr;
}
function fn(n, dec) {
  dec = dec || 0;
  if (n === null || n === undefined || isNaN(n)) return '—';
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: dec, minimumFractionDigits: dec });
}
function pct(n) { return n === null || n === undefined ? '—' : fn(n, 1) + '%'; }
function gid() { return 'tmp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function rodeoNombre(rodeoId) {
  const r = (S.catalogs && S.catalogs.rodeos || []).find(x => String(x.rodeo_id) === String(rodeoId));
  return r ? r.nombre : '—';
}
function campoNombre(campoId) {
  const c = (S.catalogs && S.catalogs.campos || []).find(x => String(x.campo_id) === String(campoId));
  return c ? c.nombre : '—';
}
function rodeosCriaActivos() {
  return (S.catalogs && S.catalogs.rodeos || []).filter(r => (r.categoria === 'vaca' || r.categoria === 'vaquillona'));
}
function rodeosConServicio() {
  const servicios = S.cache.servicios || [];
  const idsConServicio = new Set(servicios.map(s => String(s.rodeo_id)));
  return rodeosCriaActivos().filter(r => idsConServicio.has(String(r.rodeo_id)));
}

function rodeosCriaPorCampo(campoId) {
  return rodeosCriaActivos().filter(r => String(r.campo_id) === String(campoId));
}

function rodeosConServicioPorCampo(campoId) {
  return rodeosConServicio().filter(r => String(r.campo_id) === String(campoId));
}

function rodeosConPrenadas() {
  const tactos = S.cache.tactos || [];
  const idsConPrenadas = new Set(tactos.filter(t => Number(t.prenadas) > 0).map(t => String(t.rodeo_id)));
  return rodeosCriaActivos().filter(r => idsConPrenadas.has(String(r.rodeo_id)));
}

function rodeosConPrenadasPorCampo(campoId) {
  return rodeosConPrenadas().filter(r => String(r.campo_id) === String(campoId));
}
// Cantidad de terneros nacidos vivos en un rodeo (suma de Pariciones), menos los que
// ya se destetaron antes — da el "stock de terneros disponibles para destetar".
// Se usa para alertar si se intenta destetar un rodeo sin nacimientos cargados,
// o más terneros de los que realmente nacieron (probable falta de carga de Pariciones).
function ternerosDisponiblesParaDestete_(rodeoId) {
  const pariciones = (S.cache.pariciones || []).filter(p => String(p.rodeo_id) === String(rodeoId));
  const nacidos = pariciones.reduce((s, p) => s + (Number(p.nacidos_vivos) || 0), 0);
  const destetesYa = (S.cache.destetes || []).filter(d => String(d.rodeo_id) === String(rodeoId));
  const yaDestetados = destetesYa.reduce((s, d) => s + (Number(d.total) || 0), 0);
  return { nacidos, yaDestetados, disponibles: Math.max(0, nacidos - yaDestetados) };
}
// Vacas preñadas (según Tactos) que todavía no parieron, para un rodeo puntual.
// Es una aproximación (igual que el índice de parición general): se asume ~1 cría
// por vaca preñada, y se cuenta "ya parió" como nacidos_vivos + nacidos_muertos
// (la vaca dio a luz, sea el resultado vivo o muerto). Sirve para saber cuántas
// vacas de ese rodeo faltarían parir todavía — no reemplaza un control por caravana.
// Categorías de rodeo que participan del ciclo reproductivo (tacto/parición/
// aborto) — no solo "vaca": las vaquillonas también se sirven, tactean y
// paren (su primera cría), así que cualquier auditoría de preñadas/pendientes
// tiene que incluirlas o va a faltar un rodeo entero, como pasó con
// "Vaquillonas 2024".
function esCategoriaReproductora_(categoria) {
  const c = (categoria || '').toLowerCase();
  return c === 'vaca' || c === 'vaquillona';
}
// Calcula el consolidado reproductivo de vacas/vaquillonas entoradas —
// preñadas (ajustadas por movimientos entre rodeos + ventas/traslados
// externos), paridas, abortadas, muertas y pendientes de parir, rodeo por
// rodeo y el total. FUNCIÓN COMPARTIDA: la usan tanto el Dashboard de Cría
// como el Excel de auditoría reproductiva — antes cada uno tenía su propia
// copia de esta cuenta, y como una se actualizaba y la otra no, terminaban
// dando números distintos sin que hubiera forma simple de saber cuál mirar.
// v298 -- SELECTOR DE CAMPAÑA POR PANTALLA (historiales de Cría). Filtra solo
// lo que se muestra; no cambia ninguna cuenta. La elección vale solo para esa
// pantalla. Si se llega desde el Dashboard, propone la campaña del Dashboard;
// si no, por datos: Servicios/Tactos → la más nueva con servicios;
// Abortos/Pariciones/Destetes/Curva → la más nueva con pariciones.
function histCampanasOrden_() {
  return (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')));
}
// v301 -- nombre de una campaña por id
function campanaNombreDe_(id) {
  const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(id));
  return c ? c.nombre : '—';
}
function histCampanaDefault_(p) {
  if (p === 'cesiones') { // v301 -- Cesiones: la campaña activa
    const a = (S.cache.campanas || []).find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
    return a ? String(a.campana_id) : '';
  }
  const ids = (p === 'servicios' || p === 'tactos')
    ? new Set((S.cache.servicios || []).map(x => campanaEfectiva_(x.fecha_inicio, x.campana_id)))
    : new Set((S.cache.pariciones || []).map(x => campanaEfectiva_(x.fecha, x.campana_id)));
  const c = histCampanasOrden_().find(x => ids.has(String(x.campana_id)));
  return c ? String(c.campana_id) : '';
}
function histCampanaSel_(p) {
  S._campHist = S._campHist || {};
  if (S._campHist[p] !== undefined) return S._campHist[p];
  // v301 -- la campaña del Dashboard se propone SOLO en la pantalla a la que se
  // entró directo desde el Dashboard (antes quedaba "pegada" al seguir navegando)
  if (S._campHistDesdeDash && S._campHistDesdeDash.page === S.page) return String(S._campHistDesdeDash.camp);
  return histCampanaDefault_(p);
}
function histCampanaDe_(p, x) {
  if (p === 'servicios') return campanaEfectiva_(x.fecha_inicio, x.campana_id);
  if (p === 'tactos') return tactoCampanaId_(x);
  return campanaEfectiva_(x.fecha, x.campana_id);
}
function histEnCampana_(p, x) { const c = histCampanaSel_(p); return !c || histCampanaDe_(p, x) === String(c); }
function histCampanaBarHtml_(p, texto) {
  const sel = histCampanaSel_(p);
  return `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 12px">
    <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
    <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:130px"
      onchange="S._campHist=S._campHist||{};S._campHist['${p}']=this.value;render()">
      <option value="" ${sel === '' ? 'selected' : ''}>Todas</option>
      ${histCampanasOrden_().map(c => `<option value="${c.campana_id}" ${String(c.campana_id) === String(sel) ? 'selected' : ''}>${c.nombre}${campEsActivaNombre314_(c.nombre) ? ' (activa)' : ''}</option>`).join('')}
    </select>
    <span style="font-size:11.5px;color:var(--text3)">${texto || 'Filtra el historial de esta pantalla.'}</span>
  </div>`;
}
// v294 -- ESTADO DE VIENTRES POR CAMPAÑA. Antes la cuenta tomaba el último
// Tacto final del rodeo y TODAS sus pariciones, sin mirar la campaña: cuando
// entraran los tactos finales 2027/2028 (antes de terminar el destete
// 2026/2027) se mezclaban las dos campañas. Ahora todo se acota a una campaña:
//  · Tactos: los de la campaña (tactoCampanaId_). Sin Tacto final, las
//    preñadas del Tacto IATF cuentan como mínimo (aviso "solo tacto IATF").
//  · Rodeos: los que tienen Servicio o Tacto en la campaña.
//  · Pariciones: las de la campaña (campana_id, o por fecha si falta).
//  · Abortos y mortandad: campana_id si lo tienen; si no, desde el tacto
//    hasta el primer tacto de una campaña POSTERIOR en ese rodeo.
//  · Traslados y ventas: desde el tacto hasta ese mismo límite.
function evCampanaDefault_() {
  const conTF = new Set((S.cache.tactos || []).filter(t => t.tipo_tacto === 'Tacto final').map(t => tactoCampanaId_(t)).filter(Boolean));
  const orden = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')));
  const c = orden.find(x => conTF.has(String(x.campana_id)));
  return c ? String(c.campana_id) : evCampanaConPariciones_();
}
// Campaña más nueva con pariciones (para Destetes y lo que sigue a la parición).
function evCampanaConPariciones_() {
  const conP = new Set((S.cache.pariciones || []).map(p => campanaEfectiva_(p.fecha, p.campana_id)).filter(Boolean));
  const orden = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')));
  const c = orden.find(x => conP.has(String(x.campana_id))) || orden.find(x => x.activa === true || String(x.activa).toUpperCase() === 'TRUE') || orden[0];
  return c ? String(c.campana_id) : '';
}
function evContexto_(campId) {
  campId = String(campId || evCampanaDefault_());
  const cs = S.cache.campanas || [];
  const camp = cs.find(c => String(c.campana_id) === campId) || null;
  const ini = camp ? String(camp.fecha_inicio || '') : '';
  const posteriores = new Set(cs.filter(c => ini && String(c.fecha_inicio || '') > ini).map(c => String(c.campana_id)));
  const tactos = (S.cache.tactos || []).filter(t => tactoCampanaId_(t) === campId);
  const limite = {};
  (S.cache.tactos || []).forEach(t => {
    if (!t.fecha || !posteriores.has(tactoCampanaId_(t))) return;
    const rid = String(t.rodeo_id);
    if (!limite[rid] || String(t.fecha) < limite[rid]) limite[rid] = String(t.fecha);
  });
  const rodeosIds = new Set();
  (S.cache.servicios || []).forEach(sv => { if (campanaEfectiva_(sv.fecha_inicio, sv.campana_id) === campId) rodeosIds.add(String(sv.rodeo_id)); });
  tactos.forEach(t => rodeosIds.add(String(t.rodeo_id)));
  return {
    campId, camp, tactos, limite, rodeosIds,
    pariciones: (S.cache.pariciones || []).filter(p => campanaEfectiva_(p.fecha, p.campana_id) === campId),
    // ¿la fecha cae antes del primer tacto de una campaña posterior en ese rodeo?
    antesDelLimite: (rid, f) => { const l = limite[String(rid)]; return !l || String(f || '') < l; },
    // abortos / mortandad: campana_id manda; si no tiene, por ventana
    esDeLaCampana: (x, rid) => x.campana_id ? String(x.campana_id) === campId : (() => { const l = limite[String(rid)]; return !l || String(x.fecha || '') < l; })(),
  };
}
// Base del tacto de un rodeo en la campaña: último Tacto final; si no hay,
// los Tactos IATF (suma de preñadas, como mínimo).
function evTactoBase_(ctx, rodeoId, corte) {
  const ts = ctx.tactos.filter(t => String(t.rodeo_id) === String(rodeoId) && (!corte || (t.fecha || '') <= corte))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const tfs = ts.filter(t => t.tipo_tacto === 'Tacto final');
  if (tfs.length) { const u = tfs[tfs.length - 1]; return { prenadas: Number(u.prenadas) || 0, total: Number(u.total_tacteadas) || 0, fecha: u.fecha, sinTactoFinal: false, soloIatf: false, hay: true }; }
  const ti = ts.filter(t => t.tipo_tacto === 'Tacto IATF');
  if (ti.length) return { prenadas: ti.reduce((a, t) => a + (Number(t.prenadas) || 0), 0), total: ti.reduce((a, t) => a + (Number(t.total_tacteadas) || 0), 0), fecha: ti[ti.length - 1].fecha, sinTactoFinal: false, soloIatf: true, hay: true };
  return { prenadas: 0, total: 0, fecha: null, sinTactoFinal: true, soloIatf: false, hay: false };
}
function calcularVacasReproductivas_(campoFiltro, corte, campId) {
  corte = corte || today();
  const ctx = evContexto_(campId);
  const rodeos = rodeosCriaActivos().filter(r => ctx.rodeosIds.has(String(r.rodeo_id))).filter(r => !campoFiltro || String(r.campo_id)===String(campoFiltro));
  if (!rodeos.length) return { filas: [], totales: null };

  // Las vacas movidas entre rodeos de categoría vaca/vaquillona DESPUÉS del
  // tacto son, en la operatoria real, específicamente las que ya se sabe que
  // están preñadas — nunca se traslada una muestra al azar del rodeo. Por
  // eso NO se aplica ninguna tasa de preñez (ni siquiera la del rodeo de
  // origen): se toma el 100% exacto de la cantidad movida. Es el MISMO
  // criterio que ya usa vacasPendientesDeParir_ — antes esta función tenía su
  // propia cuenta con tasa, y las dos podían dar números distintos para el
  // mismo rodeo si el origen no estaba 100% preñado (rechazado explícitamente:
  // "nunca apliques el porcentaje de preñez, eso es solo informativo").
  // Solo se consideran movimientos posteriores a la fecha del tacto del
  // origen (los anteriores ya están reflejados en ese mismo tacto).
  const infoTactoBase = {}; // rodeo_id -> {prenadas, total, fecha, sinTactoFinal, soloIatf}
  rodeos.forEach(r => { infoTactoBase[String(r.rodeo_id)] = evTactoBase_(ctx, r.rodeo_id, corte); });
  // Preñadas que SALEN/ENTRAN de cada rodeo por Traslado, después del tacto
  // final de origen. Regla confirmada: una vaca preñada que SALE del rodeo
  // — por el motivo que sea (enferma, sanidad, venta) — YA NO VA A PARIR ACÁ,
  // así que resta del origen, sin importar a qué rodeo va. EXCEPCIONES (ver
  // trasladoNoRestaPrenadas_): si la vaca era VACÍA (nunca fue preñada), si
  // ya está contada en "Abortos" ([abid:...]), o si ya está contada en
  // "Parieron" ([pid:...] o "ternero muerto" en el texto) — en esos casos no
  // se resta de nuevo acá. Solo se SUMA como pendiente en el rodeo de
  // DESTINO cuando ese destino TAMBIÉN es un rodeo de vacas/vaquillonas (ahí
  // sigue siendo preñada y va a parir, solo que en otro lado); si el destino
  // es Venta/Descarte/Enfermas, la cabeza entra a ESE rodeo pero no se vuelve
  // a sumar como "pendiente de parir" en ningún lado.
  const idsVaca = new Set(rodeos.map(r=>String(r.rodeo_id)));
  const exportadasPorRodeo = {}; // rodeo_id -> total preñadas exportadas
  const exportadasDetallePorRodeo = {}; // rodeo_id -> [{cantidad, aNombre, fecha, fechaTacto}]
  const importadasPorRodeo = {}; // rodeo_id -> [{cantidad, deNombre, fecha}]
  const madresGuachoPorRodeo = {}; // rodeo_id -> vacas que PARIERON (su ternero quedó como guacho) y salieron a venta: se restan de preñadas pero SÍ parieron
  const idxAbortosCaravana = indiceAbortosPorCaravana_();
  (S.cache.movimientos||[]).filter(m=>(m.fecha||'')<=corte).forEach(m => {
    if (m.tipo!=='Traslado en bloque' && m.tipo!=='Traslado individual') return;
    if (trasladoNoRestaPrenadas_(m, idxAbortosCaravana)) return; // vacía, ya contada en Abortos, o ya contada en Parieron
    const origId = String(m.rodeo_origen_id), destId = String(m.rodeo_destino_id);
    if (!idsVaca.has(origId)) return; // el origen tiene que ser un rodeo de vacas con tacto para saber que ya era preñada confirmada
    const infoOrig = infoTactoBase[origId];
    if (!infoOrig || infoOrig.sinTactoFinal) return;
    if (infoOrig.fecha && String(m.fecha) < String(infoOrig.fecha)) return; // movimiento anterior al tacto: ya contemplado en ese tacto
    if (!ctx.antesDelLimite(origId, m.fecha)) return; // v294: ya es de la campaña siguiente
    const cant = Number(m.cantidad)||0;
    if (cant <= 0) return;
    exportadasPorRodeo[origId] = (exportadasPorRodeo[origId]||0) + cant;
    if (!idsVaca.has(destId) && clasePerdidaTraslado_(m.observaciones) === 'Madre de guacho') madresGuachoPorRodeo[origId] = (madresGuachoPorRodeo[origId]||0) + cant;
    if (!exportadasDetallePorRodeo[origId]) exportadasDetallePorRodeo[origId] = [];
    const destNombre = (rodeos.find(r=>String(r.rodeo_id)===destId)||{}).nombre || rodeoNombre(destId);
    exportadasDetallePorRodeo[origId].push({ cantidad: cant, aNombre: destNombre, fecha: m.fecha, fechaTacto: infoOrig.fecha });
    if (idsVaca.has(destId)) {
      if (!importadasPorRodeo[destId]) importadasPorRodeo[destId] = [];
      const origNombre = (rodeos.find(r=>String(r.rodeo_id)===origId)||{}).nombre || rodeoNombre(origId);
      importadasPorRodeo[destId].push({ cantidad: cant, deNombre: origNombre, fecha: m.fecha, fechaTacto: infoOrig.fecha });
    }
  });

  // Control de stock: cabezas que SALIERON físicamente del rodeo después del
  // tacto pero que el panel no resta de "preñadas" porque ya están contadas en
  // Abortos o en Parieron ([abid], [pid], "ternero muerto", caravana de aborto).
  // Las "vacías" no entran: nunca estuvieron en las preñadas del tacto.
  const noRestadasPorRodeo = {};
  (S.cache.movimientos||[]).filter(m=>(m.fecha||'')<=corte).forEach(m => {
    if (m.tipo!=='Traslado en bloque' && m.tipo!=='Traslado individual') return;
    if (!trasladoNoRestaPrenadas_(m, idxAbortosCaravana)) return;
    if (/vac[ií]a/i.test(String(m.observaciones||'')) && !/\[(abid|pid):\d+\]/.test(String(m.observaciones||''))) return;
    const origId = String(m.rodeo_origen_id);
    if (!idsVaca.has(origId)) return;
    const infoOrig = infoTactoBase[origId];
    if (!infoOrig || infoOrig.sinTactoFinal) return;
    if (infoOrig.fecha && String(m.fecha) < String(infoOrig.fecha)) return;
    if (!ctx.antesDelLimite(origId, m.fecha)) return; // v294
    const cant = Number(m.cantidad)||0;
    if (cant <= 0) return;
    noRestadasPorRodeo[origId] = (noRestadasPorRodeo[origId]||0) + cant;
  });

  // Ventas directas (tabla Ventas, no Movimientos) de vacas preñadas post-tacto
  // — mismo criterio: SIEMPRE restan del origen (ya no van a parir acá), no
  // se les aplica ninguna tasa. Se acumulan en el MISMO exportadasPorRodeo que
  // los traslados, para que la resta sea una sola cuenta consistente.
  // "Trasladadas fuera, no vaca" y "Vendidas" se calculan además por separado
  // (cabezas) solo para mostrarlas desglosadas en la tarjeta/Excel.
  const salidasExternasPorRodeo = {}; // rodeo_id -> { ventas, trasladoNoVaca, cabezas } (informativo, cabezas)
  rodeos.forEach(r => {
    const rid = String(r.rodeo_id);
    const info = infoTactoBase[rid];
    if (info.sinTactoFinal) return;
    const fechaTacto = info.fecha;
    const cantVendida = (S.cache.ventas||[]).filter(v=>String(v.rodeo_id)===rid && (v.fecha_salida||'')<=corte && (!fechaTacto||String(v.fecha_salida)>=String(fechaTacto)) && ctx.antesDelLimite(rid, v.fecha_salida))
      .reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
    const cantTrasladoNoVaca = (S.cache.movimientos||[]).filter(m=>(m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id)===rid && !idsVaca.has(String(m.rodeo_destino_id)) && (m.fecha||'')<=corte && (!fechaTacto||String(m.fecha)>=String(fechaTacto)) && ctx.antesDelLimite(rid, m.fecha) && !trasladoNoRestaPrenadas_(m, idxAbortosCaravana))
      .reduce((s,m)=>s+(Number(m.cantidad)||0),0);
    if (cantVendida > 0) {
      exportadasPorRodeo[rid] = (exportadasPorRodeo[rid]||0) + cantVendida;
      if (!exportadasDetallePorRodeo[rid]) exportadasDetallePorRodeo[rid] = [];
      exportadasDetallePorRodeo[rid].push({ cantidad: cantVendida, aNombre: 'Venta directa', fecha: fechaTacto, fechaTacto });
    }
    if (cantVendida>0 || cantTrasladoNoVaca>0) {
      // OJO — bug real encontrado y corregido: "total" quedaba hardcodeado en
      // 0 (un resabio de una versión anterior), así que pendientesAjustado
      // (que resta salidasExternas.total) nunca restaba las descartadas de
      // verdad — esas cabezas quedaban "de más" adentro de Pendientes, y
      // ADEMÁS se sumaban aparte en el balde de Descartadas. Resultado: la
      // suma de verificación (Paridas+Pendientes+Abortadas+Muertas+
      // Descartadas) daba más que el total de Preñadas, contando esas
      // cabezas dos veces.
      salidasExternasPorRodeo[rid] = { ventas: cantVendida, trasladoNoVaca: cantTrasladoNoVaca, total: cantVendida+cantTrasladoNoVaca, cabezas: cantVendida+cantTrasladoNoVaca };
    }
  });

  const stockACorte = stockPorRodeoACorte_(corte);
  const totales = { prenadas:0, paridas:0, abortadas:0, muertas:0, pendientes:0, nacidosVivos:0, nacidosMuertos:0, ternerosAlPie:0, ternerosMuertosPostParto:0, rodeosSinTactoFinal:0, rodeosExcluidos:0, entoradas:0, descartadas:0, mellizos:0, ternerosParidos:0, madresGuacho:0 };
  const filas = [];
  rodeos.forEach(r => {
    const rid = String(r.rodeo_id);
    const res = vacasPendientesDeParir_(r.rodeo_id, ctx, corte);
    const stockActual = Math.max(0, stockACorte[rid]||0);
    const exportadas = exportadasPorRodeo[rid] || 0;
    const exportadasDetalle = exportadasDetallePorRodeo[rid] || [];
    const importadas = importadasPorRodeo[rid] || [];
    const totalImportadas = importadas.reduce((s,x)=>s+x.cantidad,0);
    const salidasExternas = salidasExternasPorRodeo[rid] || { ventas:0, trasladoNoVaca:0, total:0, cabezas:0 };
    // Preñadas AJUSTADAS por movimientos entre rodeos — esta es la que se usa
    // para el total consolidado y para "Para parir", no la cruda del tacto.
    const prenadasAjustadas = Math.max(0, res.prenadas - exportadas + totalImportadas);
    // OJO — bug real encontrado y corregido (Vacas Rodeo 5, campaña 2026):
    // "pendientesAjustado" restaba salidasExternas.total ACÁ, pero esa misma
    // cantidad (ventas directas + traslados a destino no-vaca) YA está restada
    // arriba, dentro de "exportadas" (que entra en prenadasAjustadas): el bucle
    // de Traslados (más arriba) suma a exportadasPorRodeo TODO traslado que
    // sale del rodeo sin importar el destino, y el bloque de ventas directas
    // también suma cantVendida a exportadasPorRodeo (no solo a salidasExternas).
    // Resultado: esas cabezas se restaban dos veces, y "Para parir" podía
    // quedar en 0 cuando en realidad faltaban cabezas por parir (caso real:
    // 216 preñadas - 13 trasladadas a "Vacas Venta" - 1 aborto - 2 muertas -
    // 196 parieron = 4 para parir, pero el sistema mostraba 0 porque esas
    // mismas 13 se restaban una segunda vez acá). "salidasExternas" sigue
    // existiendo solo para el desglose informativo (ventas vs. traslado-no-
    // vaca) y para el total de "Descartadas" — no se debe volver a restar aquí.
    const pendientesAjustado = res.sinTactoFinal ? 0 : Math.max(0, prenadasAjustadas - res.abortos - res.muertas - res.yaParieron);
    // Control de stock: las vacas que deberían estar físicamente en el rodeo
    // según las cuentas del panel vs. el stock real de Movimientos.
    const pendientesRaw = res.sinTactoFinal ? null : (prenadasAjustadas - res.abortos - res.muertas - res.yaParieron);
    const stockEsperado = prenadasAjustadas - res.muertas - (res.muertasYaParieron||0) - (noRestadasPorRodeo[rid]||0);
    const difStock = res.sinTactoFinal ? null : (stockActual - stockEsperado);
    // "Sin stock" = vaciado por traslado — sus preñadas ya viajaron a otro
    // rodeo (restadas arriba como "exportadas"), así que no debe aportar nada
    // más al total: se excluye directamente en vez de sumar 0 preñadas ajustadas
    // (que ya daría 0 de todos modos, pero así queda explícito y visible).
    const sinStock = !res.sinTactoFinal && stockActual === 0;
    // Cruce de verificación de "Parieron": del lado de la MADRE, "Parieron"
    // sale de sumar nacidos_vivos+nacidos_muertos de Pariciones (res.yaParieron).
    // Del lado del TERNERO, se puede reconstruir el mismo número sumando lo
    // que hoy se puede verificar en el rodeo de Terneros — Terneros al pie
    // (stock actual) + Terneros muertos (post-parto, en SU propio rodeo) +
    // Vendidos + Cedidos — más los Nacidos muertos (que nunca tuvieron
    // rodeo de terneros propio, quedan solo en la Parición). Si las dos
    // cuentas no dan igual, hay algo mal cargado en algún punto de la cadena
    // (ej: Vaquillonas 2024 tenía una Parición faltante — ver conversación).
    const nombreTernerosVerif = 'Terneros (' + r.nombre + ')';
    const rodeoTernerosVerif = (S.catalogs?.rodeos||[]).find(rt => rt.nombre === nombreTernerosVerif && String(rt.campo_id)===String(r.campo_id));
    let ternerosAlPie = null, ternerosMuertosPostParto = null, ternerosVendidos = null, ternerosCedidos = null, verifTotal = null, verifDiff = null;
    if (rodeoTernerosVerif) {
      const ternId = String(rodeoTernerosVerif.rodeo_id);
      // v302 -- los terneros del rodeo son de la campaña en que NACIERON. Si la
      // campaña elegida todavía no tiene partos (ej. 2027/2028 en diciembre),
      // los terneros al pie y sus muertes son de la campaña anterior: no van acá
      // (antes la proyección de 2027/2028 sumaba los 207 terneros de 2026/2027).
      const campIdT = ctx.campId || campId;
      const enCampT = (f, cid) => !campIdT || campanaEfectiva_(f, cid) === String(campIdT);
      const hayPartos = (res.ternerosParidos || 0) > 0;
      ternerosAlPie = hayPartos ? Math.max(0, stockACorte[ternId]||0) : 0;
      ternerosMuertosPostParto = (S.cache.mortandad||[]).filter(m=>String(m.rodeo_id)===ternId && (m.fecha||'')<=corte && enCampT(m.fecha, m.campana_id)).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
      ternerosVendidos = (S.cache.ventas||[]).filter(v=>String(v.rodeo_id)===ternId && (v.fecha_salida||'')<=corte && enCampT(v.fecha_salida, v.campana_id)).reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
      ternerosCedidos = (S.cache.movimientos||[]).filter(m=>(m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id)===ternId && (m.fecha||'')<=corte && enCampT(m.fecha, m.campana_id)).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      verifTotal = ternerosAlPie + ternerosMuertosPostParto + ternerosVendidos + ternerosCedidos + res.nacidosMuertos;
      verifDiff = res.ternerosParidos - verifTotal; // se compara en TERNEROS (los mellizos cuentan 2)
    }
    filas.push({
      nombre: r.nombre, campo: campoNombre(r.campo_id), campoId: r.campo_id, categoria: r.categoria, rodeoId: r.rodeo_id, madresGuacho: madresGuachoPorRodeo[rid] || 0, ...res,
      stockActual, sinStock, exportadas, exportadasDetalle, importadas, totalImportadas, salidasExternas,
      prenadasAjustadas, pendientesAjustado, pendientesRaw, stockEsperado, difStock,
      rodeoTernerosNombre: rodeoTernerosVerif ? rodeoTernerosVerif.nombre : null,
      ternerosAlPie, ternerosMuertosPostParto, ternerosVendidos, ternerosCedidos, verifTotal, verifDiff,
    });
    // Los nacidos vivos ya ocurrieron, independientemente de si el rodeo
    // madre después se vació por traslado — se suman siempre.
    totales.nacidosVivos += res.nacidosVivos;
    if (res.sinTactoFinal) { totales.rodeosSinTactoFinal++; return; }
    if (sinStock) totales.rodeosExcluidos++;
    // OJO — bug real encontrado y corregido: antes, un rodeo "sin stock"
    // (vaciado por traslado o por venta total) se excluía COMPLETO del total,
    // incluida su cuota de "Entoradas". Pero sus preñadas NO desaparecen: si
    // se vació por traslado a otro rodeo de vacas, esas preñadas ya se suman
    // en el rodeo DESTINO vía "importadas" (que si sigue incluido en el
    // total); si se vació por venta, quedan en "Descartadas". En los dos
    // casos, las preñadas de este rodeo YA están contadas en algún lado del
    // total — pero si además excluíamos sus Entoradas, esas cabezas quedaban
    // sin denominador, y el total de Preñadas terminaba siendo MAYOR que el
    // de Entoradas (Índice de Preñez > 100%, matemáticamente imposible).
    // La cuenta cierra sola si TODOS los rodeos con Tacto final aportan a
    // TODOS los totales por igual, sin excepción por "sin stock": un rodeo
    // completamente vaciado por traslado ya aporta 0 a Preñadas acá (porque
    // exportadas canceló sus preñadas), así que incluirlo no duplica nada —
    // pero si no lo incluimos, sus Entoradas se pierden igual.
    totales.entoradas += (infoTactoBase[rid]?.total) || 0;
    totales.descartadas += salidasExternas.cabezas || 0;
    totales.prenadas += prenadasAjustadas;
    totales.paridas += res.yaParieron;
    totales.madresGuacho += madresGuachoPorRodeo[rid] || 0;
    totales.mellizos += res.mellizos || 0;
    totales.ternerosParidos += res.ternerosParidos || 0;
    totales.abortadas += res.abortos;
    totales.muertas += res.muertas;
    totales.pendientes += pendientesAjustado;
    totales.nacidosMuertos += res.nacidosMuertos || 0;
    totales.ternerosAlPie += ternerosAlPie || 0;
    totales.ternerosMuertosPostParto += ternerosMuertosPostParto || 0;
  });
  // v300 -- Proyección = terneros al pie HOY (incluye guachos) + las que faltan parir
  // (antes: nacidos vivos + pendientes, que no restaba los muertos ni sumaba guachos y confundía).
  totales.guachosAlPie = filas.filter(f => !f.sinTactoFinal).reduce((a, f) => a + Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0), 0);
  totales.terneroProyectado = totales.ternerosAlPie + totales.guachosAlPie + totales.pendientes;
  totales.rodeosSoloIatf = filas.filter(f => f.soloIatf).length;
  return { filas, totales, campId: ctx.campId, campNombre: ctx.camp ? ctx.camp.nombre : '' };
}

function vacasPendientesDeParir_(rodeoId, ctx, corte) {
  ctx = ctx || evContexto_(); // v294

  // OJO — antes esto sumaba TODOS los registros de Tacto del rodeo, sin
  // importar el tipo. Como se puede cargar un "Tacto IATF" y después un
  // "Tacto final" para el mismo rodeo (el final ya incluye el total, no se
  // suma aparte del IATF), sumarlos duplicaba las preñadas si ambos estaban
  // cargados. Ahora se usa SOLO el "Tacto final" más reciente del rodeo — que
  // es la fuente correcta del total de preñadas, tal como se carga en el
  // formulario ("en el tacto final, el total de preñadas").
  // v294: tactos y pariciones de la campaña (ctx); sin Tacto final, el IATF cuenta como mínimo
  const base = evTactoBase_(ctx, rodeoId, corte);
  const prenadas = base.prenadas;

  const pariciones = ctx.pariciones.filter(p => String(p.rodeo_id) === String(rodeoId));
  const nacidosVivos = pariciones.reduce((s, p) => s + (Number(p.nacidos_vivos) || 0), 0);
  const nacidosMuertos = pariciones.reduce((s, p) => s + (Number(p.nacidos_muertos) || 0), 0);
  // v241: "Parieron" cuenta VACAS, no terneros. Un parto de mellizos aporta 2 terneros pero es 1 sola vaca:
  // el campo 'mellizos' de la Parición dice cuántas vacas tuvieron mellizos y se descuentan acá.
  const ternerosParidos = nacidosVivos + nacidosMuertos;
  const mellizos = pariciones.reduce((s, p) => s + Math.max(0, Math.floor(Number(p.mellizos) || 0)), 0);
  const yaParieron = Math.max(0, ternerosParidos - mellizos);

  const fechaTacto = base.fecha;

  // Preñadas que salen/entran del rodeo por Traslado, DESPUÉS del tacto final
  // usado arriba. Regla confirmada: una vaca preñada que SALE del rodeo —
  // por el motivo que sea (vacía, abortada, enferma, parió muerta, sanidad,
  // venta) — YA NO VA A PARIR ACÁ, así que siempre resta del origen, sin
  // importar a qué rodeo va. Solo se SUMA como pendiente en el rodeo de
  // DESTINO cuando ese destino también es un rodeo de vacas/vaquillonas
  // (ahí sigue siendo preñada y va a parir, solo que en otro lado); si el
  // destino es Venta/Descarte/Enfermas, la cabeza entra a ESE rodeo pero no
  // se vuelve a sumar como "pendiente de parir" en ningún lado.
  const idsVacaVaqAviso = new Set(
    (S.catalogs?.rodeos || []).filter(r => r.categoria === 'vaca' || r.categoria === 'vaquillona').map(r => String(r.rodeo_id))
  );
  let importadas = 0, exportadas = 0;
  const idxAbortosCaravanaAviso = indiceAbortosPorCaravana_();
  (S.cache.movimientos || []).forEach(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return;
    if (fechaTacto && String(m.fecha) < String(fechaTacto)) return;
    if (!ctx.antesDelLimite(rodeoId, m.fecha)) return; // v294: ya es de la campaña siguiente
    if (trasladoNoRestaPrenadas_(m, idxAbortosCaravanaAviso)) return; // vacía, ya contada en Abortos, o ya contada en Parieron
    const cant = Number(m.cantidad) || 0;
    if (cant <= 0) return;
    if (String(m.rodeo_origen_id) === String(rodeoId)) exportadas += cant;
    if (String(m.rodeo_destino_id) === String(rodeoId) && idsVacaVaqAviso.has(String(m.rodeo_origen_id))) importadas += cant;
  });
  // Ventas directas (tabla Ventas, no Movimientos) — mismo criterio: SIEMPRE
  // restan del origen, sin importar el motivo. Sin esto, esta función podía
  // volver a divergir de calcularVacasReproductivas_ (que sí las cuenta).
  const ventasDirectas = (S.cache.ventas || []).filter(v =>
    String(v.rodeo_id) === String(rodeoId) && (!fechaTacto || String(v.fecha_salida) >= String(fechaTacto)) && ctx.antesDelLimite(rodeoId, v.fecha_salida)
  ).reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  exportadas += ventasDirectas;
  const prenadasAjustadas = prenadas + importadas - exportadas;

  // Vacas abortadas: no van a parir, hay que descontarlas del total de
  // preñadas igual que las que ya parieron. Solo se cuentan las que abortaron
  // DESPUÉS de la fecha del tacto final (las de antes ya no deberían estar
  // contadas como "preñadas" en ese tacto, si el tacto se hizo correctamente).
  const abortos = (S.cache.abortos || []).filter(a =>
    String(a.rodeo_id) === String(rodeoId) && (!fechaTacto || String(a.fecha) >= String(fechaTacto)) && ctx.esDeLaCampana(a, rodeoId)
  ).length;

  // Vacas muertas del rodeo (después del tacto final) — antes NO se restaban,
  // así que una vaca preñada que murió seguía contando como "pendiente de
  // parir" para siempre. Mismo criterio de fecha que abortos. Se excluye
  // explícitamente la mortandad de "nacido muerto" (parto) — esa NO es una
  // vaca muerta, es un ternero que nació muerto; queda registrada bajo el
  // rodeo de la madre solo porque el ternero nunca tuvo rodeo propio, no
  // porque la vaca haya muerto.
  // v241: una vaca que murió DESPUÉS de parir (casilla "ya había parido" en Mortandad) ya está contada en
  // "Parieron": no se resta otra vez como muerta (se informa aparte en muertasYaParieron).
  const mortVacas = (S.cache.mortandad || []).filter(m =>
    String(m.rodeo_id) === String(rodeoId) && (!fechaTacto || String(m.fecha) >= String(fechaTacto)) && !esMortandadPorParicion_(m) && ctx.esDeLaCampana(m, rodeoId)
  );
  const muertasYaParieron = mortVacas.filter(m => String(m.ya_habia_parido || '') === 'Sí').reduce((s,m) => s + (Number(m.cantidad)||1), 0);
  const muertas = mortVacas.filter(m => String(m.ya_habia_parido || '') !== 'Sí').reduce((s,m) => s + (Number(m.cantidad)||1), 0);

  const pendientes = Math.max(0, prenadasAjustadas - abortos - muertas - yaParieron);
  return { fecha: fechaTacto, prenadas, importadas, exportadas, prenadasAjustadas, yaParieron, ternerosParidos, mellizos, nacidosVivos, nacidosMuertos, abortos, muertas, muertasYaParieron, pendientes, sinTactoFinal: base.sinTactoFinal, soloIatf: base.soloIatf };
}
function rodeosTodos() {
  return (S.catalogs && S.catalogs.rodeos || []);
}
// Categorías que NUNCA deberían estar en un corral de Terminación/Engorde,
// aunque la columna "actividad" del catálogo esté mal cargada como "Engorde".
// Esto es una red de seguridad ante errores de carga en la planilla — la corrección
// real es arreglar la columna "actividad" del rodeo en la pestaña Rodeos del Sheet.
const CATS_NO_ENGORDE_ = ['ternero', 'ternera', 'vaca', 'vaca venta', 'toro', 'vaquillona', 'vaquillona proximo servicio', 'vaquilloncita'];
function normAct_(s) { return String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }

// Un movimiento "Saldo inicial" puede ser carga real de stock inicial, o puede
// haber sido creado automáticamente por registrarParicionConTerneros() para dar
// de alta los terneros nacidos. Ambos suman al stock de la misma forma — la
// diferencia es solo de ETIQUETA para que los reportes de Existencia (EI/EF)
// muestren "Nacimientos" como línea aparte en vez de esconderlos dentro del EI,
// que es lo que confundía la lectura del informe para quien no conoce el sistema.
// Se identifican por el tag '[pid:<id>]' que ese registro siempre graba en
// observaciones (el mismo que usa el backend para el borrado en cascada).
// Un movimiento "Saldo inicial" puede ser carga real de stock inicial, o puede
// haber sido creado automáticamente por registrarParicionConTerneros() para dar
// de alta los terneros nacidos. Ambos suman al stock de la misma forma — la
// diferencia es solo de ETIQUETA para que los reportes de Existencia (EI/EF)
// muestren "Nacimientos" como línea aparte en vez de esconderlos dentro del EI,
// que es lo que confundía la lectura del informe para quien no conoce el sistema.
// Se identifican de dos formas: el tag '[pid:<id>]' que graba desde hace poco
// (el mismo que usa el backend para el borrado en cascada), o — para Pariciones
// cargadas ANTES de que ese tag existiera — el texto fijo "Nacimiento — parición"
// que registrarParicionConTerneros() siempre puso al principio de observaciones.
// Formatea un importe que YA está convertido a la moneda correcta (no vuelve
// a dividir por ninguna cotización) — se usa junto con funciones que hacen la
// conversión POR TRANSACCIÓN internamente (ver convertirAMoneda_ más abajo),
// para no reintroducir el bug de doble conversión que ya se corrigió en otro
// lado del sistema.
function fnMoneda_(v, moneda) {
  return (moneda === 'USD' ? 'U$D ' : '$ ') + fn(Math.round(v||0));
}
function esAltaPorParicion_(m) {
  if (!m) return false;
  // v22 (backend): las Pariciones nuevas crean el Movimiento con tipo
  // 'Nacimiento' propio, en vez de 'Saldo inicial' + tag en observaciones.
  // El tipo ya lo dice todo — no hace falta mirar el texto.
  if (m.tipo === 'Nacimiento') return true;
  // Pariciones viejas (anteriores a v22): siguen siendo 'Saldo inicial'
  // con el tag [pid:...] o el texto fijo — se detectan igual que siempre,
  // sin migrar ni tocar ese dato histórico.
  if (m.tipo !== 'Saldo inicial') return false;
  const obs = String(m.observaciones || '');
  return /\[pid:\d+\]/.test(obs) || /^Nacimiento\s*—\s*parici[oó]n/i.test(obs);
}

// Valida que un valor del campo "campaña" tenga forma real de campaña
// ("2025/2026"), no un texto suelto cargado por error en ese campo (ej: una
// nota que debería haber ido en "observación"). Los selectores de campaña
// arman su lista juntando los valores ÚNICOS que aparecen en Ventas/Compras/
// Consumos — sin este filtro, cualquier texto cargado ahí por error aparece
// como si fuera una campaña más, ensuciando el desplegable para siempre hasta
// que alguien lo note y corrija el registro de origen a mano.
function esCampanaValida_(c) {
  return /^\d{4}\/\d{4}$/.test(String(c||'').trim());
}

// Clasifica los Traslados que entran/salen de un conjunto de rodeos (una actividad)
// en tres baldes: Compras (sin rodeo de origen — entrada real desde afuera del
// sistema), Cesiones recibidas (origen es un rodeo que NO pertenece a esta
// actividad) y Cesiones enviadas (destino no pertenece a esta actividad). Un
// Traslado entre dos rodeos DE LA MISMA actividad es un movimiento interno — se
// cancela solo (resta de un lado, suma del otro, ambos dentro del mismo total) y
// no debe contarse en ninguno de los tres baldes.
function clasificarTrasladosActividad_(rodeoIdsSet, movs) {
  let compras = 0, cesionesRecibidas = 0, cesionesEnviadas = 0;
  movs.forEach(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return;
    const cant = Number(m.cantidad) || 0;
    const destinoAqui = rodeoIdsSet.has(String(m.rodeo_destino_id));
    const origenAqui = rodeoIdsSet.has(String(m.rodeo_origen_id));
    if (destinoAqui && !origenAqui) {
      if (!m.rodeo_origen_id) compras += cant;
      else cesionesRecibidas += cant;
    }
    if (origenAqui && !destinoAqui) {
      cesionesEnviadas += cant;
    }
  });
  return { compras, cesionesRecibidas, cesionesEnviadas };
}

// Panel de conciliación de Existencia en cabezas: EI + Compras + Cesiones
// recibidas + Nacimientos − Cesiones enviadas − Ventas − Mortandad = EF.
// Muestra el cálculo término a término y lo compara contra el EF real (el que
// sale de sumar el stock rodeo por rodeo) — si no coincide, lo marca en rojo
// para que salte a la vista en vez de quedar escondido.
function buildConciliacionCabezas_(titulo, t, efReal) {
  const efCalc = (t.ei||0) + (t.compras||0) + (t.cesionesRecibidas||0) + (t.nacimientos||0)
               - (t.cesionesEnviadas||0) - (t.ventas||0) - (t.mortandad||0);
  const diff = Math.round((efReal||0) - efCalc);
  const ok = diff === 0;
  const filas = [
    { label: 'Existencia inicial (EI)', val: t.ei||0, signo: '' },
    { label: '+ Compras', val: t.compras||0, signo: '+' },
    { label: '+ Cesiones recibidas', val: t.cesionesRecibidas||0, signo: '+' },
    { label: '+ Nacimientos', val: t.nacimientos||0, signo: '+' },
    { label: '− Cesiones enviadas', val: t.cesionesEnviadas||0, signo: '−' },
    { label: '− Ventas', val: t.ventas||0, signo: '−' },
    { label: '− Mortandad', val: t.mortandad||0, signo: '−' },
  ].filter(f => f.val !== 0 || f.signo === '');
  let h = `<div class="panel" style="border:1px solid var(--border2)">
    <div class="panel-title">🧮 ${titulo} — Conciliación de Existencia (cabezas)</div>
    <table class="dt"><tbody>
      ${filas.map(f => `<tr><td>${f.label}</td><td class="tr">${fn(f.val)}</td></tr>` + ((f.label === '+ Cesiones recibidas' && t.cesionesDetalle && t.cesionesDetalle.length) ? t.cesionesDetalle.map(([l, n]) => `<tr style="color:var(--text3);font-size:12px"><td style="padding-left:28px">${l}</td><td class="tr">${fn(n)}</td></tr>`).join('') : '')).join('')}
      <tr style="background:var(--bg2);font-weight:800"><td>= EF calculado</td><td class="tr">${fn(efCalc)}</td></tr>
      <tr><td>EF real (stock por rodeo)</td><td class="tr">${fn(efReal||0)}</td></tr>
    </tbody></table>
    ${t.cesionesDetalle && t.cesionesDetalle.length ? `<div style="font-size:11.5px;color:var(--text3);margin-top:4px">ℹ Las cesiones entre actividades suman y restan lo mismo: cada animal que una actividad cede lo recibe otra (${t.cesionesDetalle.map(([l, n]) => fn(n) + ' ' + l).join(' + ')} = ${fn(t.cesionesDetalle.reduce((a, x) => a + x[1], 0))}).</div>` : ''}
    ${ok
      ? `<div style="font-size:12.5px;color:var(--green-text);font-weight:600;margin-top:6px">✓ Cierra — el calculado coincide con el real.</div>`
      : `<div style="font-size:12.5px;color:var(--red-text);font-weight:700;margin-top:6px">⚠ No cierra — diferencia de ${fn(Math.abs(diff))} cabezas (${diff>0?'el real tiene más':'el real tiene menos'} de lo que explican estos términos). Puede haber un movimiento mal clasificado o un rodeo excluido de este cálculo.</div>`
    }
  </div>`;
  return h;
}

// Valoriza un movimiento de Saldo inicial (o cualquier movimiento de entrada) para
// mostrar el precio/total en los paneles de EI. Antes solo se miraba precio_cabeza,
// lo que hacía aparecer "sin precio" en rodeos que en realidad estaban cargados
// con precio_kg + peso_prom_kg (ej: terneros valorizados por kg a mano).
function valorMovimientoEntrada_(m, pesoOverride) {
  const cant = Number(m.cantidad) || 0;
  const precioCabeza = Number(m.precio_cabeza) || 0;
  const precioKg = Number(m.precio_kg) || 0;
  const peso = pesoOverride !== undefined ? (Number(pesoOverride) || 0) : (Number(m.peso_prom_kg) || 0);
  if (precioCabeza > 0) {
    return { total: cant * precioCabeza, precioLabel: '$ ' + fn(precioCabeza), metodo: 'por cabeza' };
  }
  if (precioKg > 0 && peso > 0) {
    return { total: cant * peso * precioKg, precioLabel: '$ ' + fn(precioKg) + '/kg (' + fn(peso) + ' kg)', metodo: 'por kg' };
  }
  return { total: 0, precioLabel: null, metodo: null };
}

function rodeosEngordeValidos_() {
  const norm_ = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return rodeosTodos().filter(r => {
    const act = norm_(r.actividad);
    if (act !== 'engorde' && act !== 'terminacion') return false;
    const cat = norm_(r.categoria);
    if (CATS_NO_ENGORDE_.some(c => norm_(c) === cat)) return false;
    return true;
  });
}
function rodeosPorCampo(campoId) {
  return rodeosTodos().filter(r => String(r.campo_id) === String(campoId));
}
function rodeoOptionsHtml(rodeosList) {
  if (!rodeosList.length) return '<option value="">Sin rodeos en este campo</option>';
  return rodeosList.map(r => `<option value="${r.rodeo_id}">${r.nombre}</option>`).join('');
}
// v301 -- igual, pero agrupado por campo (títulos con el nombre del campo) y
// alfabético dentro de cada uno. Si todos son del mismo campo, sin títulos.
function rodeoOptionsAgrupadoHtml_(rodeosList, selId) {
  if (!rodeosList.length) return '<option value="">Sin rodeos con animales</option>';
  const porCampo = {};
  rodeosList.forEach(r => { (porCampo[String(r.campo_id)] || (porCampo[String(r.campo_id)] = [])).push(r); });
  const opt = r => `<option value="${r.rodeo_id}" ${selId != null && String(r.rodeo_id) === String(selId) ? 'selected' : ''}>${r.nombre}</option>`;
  const ord = arr => arr.slice().sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }));
  const ids = Object.keys(porCampo);
  if (ids.length === 1) return ord(porCampo[ids[0]]).map(opt).join('');
  return ids.sort((a, b) => campoNombre(a).localeCompare(campoNombre(b), 'es')).map(cid => `<optgroup label="${campoNombre(cid)}">${ord(porCampo[cid]).map(opt).join('')}</optgroup>`).join('');
}
// v301 -- campo que figura en el NOMBRE de un producto de stock común (ej.
// "Pastura El Cencerro" → El Cencerro). Sin acentos ni mayúsculas. null si no hay.
function campoDelNombreProducto_(prod) {
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nom = norm(prod && prod.nombre);
  const campos = ((S.catalogs && S.catalogs.campos) || []).slice().sort((a, b) => String(b.nombre || '').length - String(a.nombre || '').length);
  const c = campos.find(x => x.nombre && nom.indexOf(norm(x.nombre)) !== -1);
  return c ? c.campo_id : null;
}
// Un rodeo se muestra en el buscador de Movimientos solo si tiene stock actual O algún movimiento/venta registrado.
// Si no tiene NINGUNA de las dos cosas, se oculta (las dos condiciones tienen que faltar juntas).
function rodeoTieneActividad_(rodeoId) {
  const stockRow = (S.stock || []).find(r => String(r.rodeo_id) === String(rodeoId));
  if (stockRow && Number(stockRow.stock) !== 0) return true;
  const tieneMov = (S.cache.movimientos || []).some(m => String(m.rodeo_origen_id) === String(rodeoId) || String(m.rodeo_destino_id) === String(rodeoId));
  if (tieneMov) return true;
  if ((S.cache.ventas || []).some(v => String(v.rodeo_id) === String(rodeoId))) return true;
  // Pesadas también cuentan como actividad: un corral puede tener pesadas cargadas
  // (ej: migradas desde otro sistema) sin tener todavía un movimiento de entrada.
  // Mostrarlo en los selectores ayuda a detectar ese hueco — sin esto, el corral
  // desaparece silenciosamente y parece que "no existe" en vez de "le falta el movimiento".
  return (S.cache.pesadas || []).some(p => String(p.rodeo_id) === String(rodeoId));
}
function rodeosTodosConActividad_() {
  return rodeosTodos().filter(r => rodeoTieneActividad_(r.rodeo_id));
}
function rodeosConActividadPorCampo_(campoId) {
  return rodeosPorCampo(campoId).filter(r => rodeoTieneActividad_(r.rodeo_id));
}
// Para registrar consumo de insumos: solo rodeos con animales AHORA (no tiene sentido cargar consumo en un rodeo vacío)
function rodeosConStockPorCampo_(campoId) {
  return rodeosPorCampo(campoId).filter(r => {
    const row = (S.stock || []).find(s => String(s.rodeo_id) === String(r.rodeo_id));
    return row && Number(row.stock) > 0;
  });
}
// Igual que rodeosConStockPorCampo_ pero sin filtrar por campo — se usa para
// productos de "pozo común" (por_campo=false), donde el consumo puede
// registrarse contra cualquier lote de cualquier campo, no solo el del
// primer campo del catálogo (que es lo que quedaba fijado antes por error).
function rodeosConStockTodosCampos_() {
  return rodeosTodos().filter(r => {
    const row = (S.stock || []).find(s => String(s.rodeo_id) === String(r.rodeo_id));
    return row && Number(row.stock) > 0;
  });
}

async function loadCatalogs() {
  const cat = await apiCall('catalog');
  aplicarCatalogos_(cat);
  // v340 -- copia en esta compu para abrir la app al instante la próxima vez
  try { localStorage.setItem(CAT_LOCAL_KEY_, JSON.stringify({ guardado: Date.now(), data: cat })); } catch (e) { /* sin lugar: no pasa nada */ }
}
// v340 -- CATÁLOGOS GUARDADOS EN LA COMPU. Abrir la app esperaba ~6 segundos el
// pedido 'catalog' (rodeos, campos, productos, cotizaciones...) antes de mostrar
// nada. Ahora, si hay una copia guardada de la vez anterior, la app abre YA con
// esa copia y pide la fresca de fondo; cuando llega, si algo cambió, se
// recalculan los tableros. El Margen Bruto espera siempre la fresca.
const CAT_LOCAL_KEY_ = 'lm_catalogos_v1';
function catalogosGuardados_() {
  try { const c = JSON.parse(localStorage.getItem(CAT_LOCAL_KEY_) || 'null'); return c && c.data ? c.data : null; } catch (e) { return null; }
}
// v338 -- separado de loadCatalogs para poder usarlo con lo que devuelve un lote
function aplicarCatalogos_(cat) {
  S.catalogs = cat;
  // Se ordenan acá, una sola vez — así todos los combos de la app (Rodeo,
  // Campo, Comprador, Producto) salen alfabéticos en TODAS las pantallas,
  // sin tener que tocar cada selector por separado. localeCompare con 'es'
  // ordena bien los acentos (ej. "Ñandú" después de "Novillo", no antes).
  const ordenarPorNombre_ = arr => (arr || []).slice().sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }));
  if (S.catalogs) {
    if (S.catalogs.rodeos)      S.catalogs.rodeos      = ordenarPorNombre_(S.catalogs.rodeos);
    if (S.catalogs.campos)      S.catalogs.campos      = ordenarPorNombre_(S.catalogs.campos);
    if (S.catalogs.compradores) S.catalogs.compradores = ordenarPorNombre_(S.catalogs.compradores);
    if (S.catalogs.productos)   S.catalogs.productos   = ordenarPorNombre_(S.catalogs.productos);
  }
}
async function loadEntity(entity, force) {
  if (!force && S.cache[entity]) return S.cache[entity];
  const data = await apiCall('list', { params: { entity } });
  S.cache[entity] = data;
  return data;
}
async function loadDashboard() {
  S.dashboard = await apiCall('dashboard');
}
function invalidateCache(entity) { delete S.cache[entity]; if (['servicios','tactos','pariciones','destetes','abortos','mortandad'].includes(entity)) { S.indicesData = null; } }

async function autofetchCotizacion_() {
  // Buscar automáticamente si no tenemos cotización de hoy
  try {
    const hoy = today();
    const yaHoy = (S.catalogs && S.catalogs.tipo_cambio || []).find(t => t.fecha === hoy);
    if (!yaHoy) {
      const res = await fetch('https://dolarapi.com/v1/dolares/oficial', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const valor = data.venta || data.promedio || null;
      if (!valor) return;
      await apiCall('create', { body: { entity: 'tipo_cambio', data: { fecha: hoy, valor: Number(valor), fuente: 'BNA' } } });
      await loadCatalogs();
      toast('Cotización del día actualizada: $ ' + fn(valor, 2) + ' / U$S', 'ok');
      render();
    }
  } catch(e) { /* silencioso — no interrumpir el inicio */ }
  // v274 -- y completa los días que faltan (ver rellenarCotizacionesFaltantes_)
  rellenarCotizacionesFaltantes_();
}

// v274 -- COMPLETAR COTIZACIONES FALTANTES
// La cotización del día solo se trae cuando alguien abre la app: los días que
// nadie entró quedaban sin cotización, y el Margen Bruto en U$S usaba la de
// días o semanas antes (Crist, 07/11/2026). Ahora, al abrir la app, se buscan
// en argentinadatos.com (histórico del dólar oficial, mismo autor que
// dolarapi.com; valor = venta, igual que la del día) los días hábiles que
// faltan desde la primera cotización cargada (o el inicio de la primera
// campaña, si es anterior) hasta ayer, y se graban con fuente "BNA (histórico)".
// Corre en segundo plano, de a una, hasta 150 por vez (si quedan más, sigue la
// próxima vez que se abra la app). No toca las cotizaciones ya cargadas.
const TC_RELLENO_MAX_ = 150;
async function rellenarCotizacionesFaltantes_() {
  if (S._tcRellenando) return;
  S._tcRellenando = true;
  try {
    if (!S.cache.campanas) { try { await loadEntity('campanas'); } catch (e) { /* sigue con las cotizaciones cargadas */ } }
    const tcs = (S.catalogs && S.catalogs.tipo_cambio) || [];
    const normF = f => { const m = /^(\d{4})[-\/](\d{2})[-\/](\d{2})/.exec(String(f || '')); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; };
    const tienen = new Set(tcs.map(t => normF(t.fecha)).filter(Boolean));
    const iniciosCamp = ((S.cache && S.cache.campanas) || []).map(c => normF(c.fecha_inicio)).filter(Boolean);
    const desde = [...tienen, ...iniciosCamp].sort()[0];
    if (!desde) return;
    const hoy = today();
    const res = await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/oficial', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data)) return;
    const porFecha = {};
    data.forEach(x => {
      const f = normF(x && x.fecha); const v = Number(x && (x.venta || x.compra));
      if (f && v > 0 && f >= desde && f < hoy && !tienen.has(f)) porFecha[f] = v;
    });
    const faltan = Object.keys(porFecha).sort();
    if (!faltan.length) return;
    const lote = faltan.slice(0, TC_RELLENO_MAX_);
    toast('Completando ' + lote.length + ' cotizaciones del dólar que faltaban (en segundo plano)…', 'ok');
    let ok = 0;
    for (const f of lote) {
      try {
        await apiCall('create', { body: { entity: 'tipo_cambio', data: { fecha: f, valor: porFecha[f], fuente: 'BNA (histórico)' } } });
        ok++;
      } catch (e) { console.warn('Cotización ' + f + ':', e.message); break; }
    }
    if (ok) {
      await loadCatalogs();
      S.margenBruto = null;
      toast('✓ ' + ok + ' cotizaciones del dólar completadas' + (faltan.length > ok ? ' (faltan ' + (faltan.length - ok) + ': se completan la próxima vez que abras la app)' : ''), 'ok');
      render();
    }
  } catch (e) { console.warn('Completar cotizaciones:', e); }
  finally { S._tcRellenando = false; }
}

// v341 -- PRECARGA EN 4 PAQUETES CHICOS EN PARALELO. Antes era un solo pedido
// 'initBundle' (15 hojas + resumen de Recría, una atrás de la otra dentro de
// Apps Script) que tardaba ~8,5 segundos, y el Margen Bruto lo tenía que
// esperar. Con el backend v35 se piden las mismas hojas repartidas en 4 "lotes"
// de solo lectura (ops vacío) + el resumen de Recría aparte, todos a la vez.
// Se suman tactos, servicios, compras_hacienda, productos y
// fielddata_importados, que pide el Margen Bruto, para que esté listo al
// entrar. Sin v35, se usa initBundle como siempre.
const PRECARGA_GRUPOS_ = [
  ['movimientos'],
  ['ventas', 'pesadas', 'sueldos', 'mortandad'],
  ['abortos', 'destetes', 'pariciones', 'egresos_recria', 'precios_internos', 'campanas', 'rodeo_productos', 'config_corral', 'engorde_lotes', 'cierres_campana'],
  ['tactos', 'servicios', 'compras_hacienda', 'productos', 'fielddata_importados'],
];
async function precargaBundle_() {
  if (!S._sinLote) {
    try {
      const res = await Promise.all([
        ...PRECARGA_GRUPOS_.map(g => apiCall('lote', { body: { ops: [], refrescar: g } })),
        apiCall('resumenRecria').then(r => { S.resumenRecria = r; }).catch(() => {}),
      ]);
      PRECARGA_GRUPOS_.forEach((g, i) => {
        const datos = (res[i] && res[i].datos) || {};
        g.forEach(k => { const v = datos[k]; S.cache[k] = (Array.isArray(v) ? v : []); });
      });
      return;
    } catch (e) {
      if (!/Acci[oó]n desconocida: lote/.test(String(e && e.message || ''))) throw e;
      S._sinLote = true; S.syncStatus = 'ok'; renderSyncDot();
    }
  }
  const bundle = await apiCall('initBundle');
  Object.keys(bundle).forEach(k => {
    if (k === 'resumenRecria') { S.resumenRecria = bundle[k]; }
    else { S.cache[k] = bundle[k]; }
  });
}

async function init() {
  if (!apiConfigured()) { S.page = 'setup'; render(); return; }
  S._loading = true; S._loadingMsg = 'Conectando con la planilla…';
  render();
  try {
    S._loadingMsg = 'Cargando catálogos…';
    render();
    let catFresco = null; // v340
    const catLocal = catalogosGuardados_();
    if (catLocal) {
      aplicarCatalogos_(catLocal);
      const antes = JSON.stringify(catLocal);
      catFresco = loadCatalogs().then(() => {
        let cambio = true;
        try { cambio = JSON.stringify(JSON.parse(localStorage.getItem(CAT_LOCAL_KEY_)).data) !== antes; } catch (e) {}
        if (cambio) { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.indicesData = null; render(); }
        autofetchCotizacion_(); // después de la fresca: así no duplica la cotización del día
      }).catch(err => { toast('No se pudieron actualizar los catálogos: ' + err.message + ' (se usan los guardados)', 'err'); });
    } else {
      await loadCatalogs();
    }
    S._loading = false;
    if (!S.page || S.page === 'setup') S.page = 'home';
    render(); // app navegable de inmediato
    if (!catLocal) autofetchCotizacion_();
    backendVersion_(); // v343 -- se averigua de fondo, una vez
    // Precargar datos en paralelo sin bloquear la UI
    const precargaInicio_ = Promise.all([
      loadDashboard().catch(()=>{}),
      loadStock().catch(()=>{}),
      // compras_insumos y consumos_insumos van SUELTAS, fuera del paquete grande de
      // abajo — son las que necesita la pantalla de Insumos y Veterinaria, y si van
      // adentro del paquete de 14 entidades, Insumos queda esperando a que TODAS
      // las demás (incluidas movimientos y ventas, que pueden ser grandes) terminen
      // primero. Separadas acá, entran rápido por su cuenta.
      loadEntity('compras_insumos').catch(()=>{}),
      loadEntity('consumos_insumos').catch(()=>{}),
      loadEntity('traslados_insumos').catch(()=>{}),
      loadEntity('ajustes_insumos').catch(()=>{}),
      // OPTIMIZACIÓN: antes acá había 16 llamadas sueltas (movimientos, ventas,
      // consumos_insumos, compras_insumos, pesadas, sueldos, mortandad, abortos,
      // destetes, pariciones, egresos_recria, precios_internos, campanas,
      // rodeo_productos, config_corral, engorde_lotes) más resumenRecria, todas
      // disparadas EN PARALELO — Apps Script tiene un límite de ejecuciones
      // simultáneas, así que buena parte de esos pedidos se amontonaban haciendo
      // fila, sumando varios segundos de más a la carga inicial (confirmado con
      // las ejecuciones de Apps Script: varias llegaban con menos de 1 segundo
      // de diferencia entre sí). Ahora se traen las 14 restantes juntas, en una
      // sola llamada — sin incluir compras_insumos/consumos_insumos (ver arriba).
      precargaBundle_().then(() => migrarConfigCorralLegacy_()).catch(()=>{}), // v341
      loadCorralesStock().catch(()=>{}),
      catFresco, // v340 -- la precarga termina recién con los catálogos frescos
    ]).then(()=>{ render(); });
    S._precarga = precargaInicio_; // v339 -- para que una pantalla pueda esperarla en vez de pedir lo mismo de nuevo
  } catch (err) {
    S._loading = false;
    toast('Error al conectar: ' + err.message, 'err');
  }
}
