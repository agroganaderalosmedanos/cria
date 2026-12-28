// ============ CONEXIÓN CON LA BASE (Supabase) ============
// Reemplaza a Google Sheets. Trae los datos una vez, los tiene en memoria y
// después pide solo lo que cambió. Las cuentas las hace 00-motor.js.
window.GAN = (function () {
  const BASE_URL = 'https://ogklbhjvwtzdiwhgxedq.supabase.co';
  const ESQ = {"campos":{"hoja":"Campos","clave":"campo_id","cols":[["campo_id","bigint"],["nombre","text"],["tipo","text"],["superficie_ha","numeric"]]},"campanas":{"hoja":"Campañas","clave":"campana_id","cols":[["campana_id","bigint"],["nombre","text"],["fecha_inicio","date"],["fecha_fin","date"],["descripcion","text"],["activa","boolean"]]},"rodeos":{"hoja":"Rodeos","clave":"rodeo_id","cols":[["rodeo_id","bigint"],["nombre","text"],["campo_id","bigint"],["categoria","text"],["activo","boolean"],["actividad","text"]]},"compradores":{"hoja":"Compradores","clave":"comprador_id","cols":[["comprador_id","bigint"],["nombre","text"],["tipo","text"]]},"productos":{"hoja":"Productos","clave":"producto_id","cols":[["producto_id","bigint"],["nombre","text"],["categoria","text"],["unidad","text"],["activo","boolean"],["por_campo","boolean"],["materia_seca_pct","numeric"],["produccion_propia","boolean"]]},"servicios":{"hoja":"Servicios","clave":"servicio_id","cols":[["servicio_id","bigint"],["tipo","text"],["rodeo_id","bigint"],["campo_id","bigint"],["fecha_inicio","date"],["fecha_fin","date"],["identificacion_toro","text"],["cantidad","numeric"],["observacion","text"],["campana_id","bigint"]]},"toros_rodeo":{"hoja":"Toros por Rodeo","clave":"id","cols":[["id","bigint"],["servicio_id","bigint"],["caravana_toro","text"],["fecha_entrada","date"],["fecha_salida","date"],["observacion","text"]]},"tactos":{"hoja":"Tactos","clave":"tacto_id","cols":[["tacto_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["tipo_tacto","text"],["total_tacteadas","numeric"],["prenadas","numeric"],["vacias","numeric"],["observacion","text"],["campana_id","bigint"]]},"abortos":{"hoja":"Abortos","clave":"aborto_id","cols":[["aborto_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["caravana_vaca","text"],["observacion","text"],["campana_id","bigint"]]},"pariciones":{"hoja":"Pariciones","clave":"paricion_id","cols":[["paricion_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["nacidos_vivos","numeric"],["nacidos_muertos","numeric"],["observacion","text"],["campana_id","bigint"],["mellizos","numeric"]]},"destetes":{"hoja":"Destetes","clave":"destete_id","cols":[["destete_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["machos","numeric"],["hembras","numeric"],["total","numeric"],["peso_prom_kg","numeric"],["observacion","text"],["campana_id","bigint"]]},"mortandad":{"hoja":"Mortandad","clave":"mortandad_id","cols":[["mortandad_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["caravana_ternero","text"],["cantidad","numeric"],["observacion","text"],["campana_id","bigint"],["causa","text"],["ya_habia_parido","text"]]},"ventas":{"hoja":"Ventas","clave":"venta_id","cols":[["venta_id","bigint"],["fecha_salida","date"],["rodeo_id","bigint"],["campo_id","bigint"],["comprador","text"],["tipo_venta","text"],["cant_animales","numeric"],["peso_campo_kg","numeric"],["precio_pactado","numeric"],["observaciones","text"],["estado","text"],["kg_vivos_frigorifico","numeric"],["rinde_pct","numeric"],["precio_proporcional_kg","numeric"],["tipo_liquidacion","text"],["kg_liquidados","numeric"],["precio_liq","numeric"],["importe_liq","numeric"],["campana","text"],["campana_id","bigint"],["nro_liquidacion","text"],["bonif_kg","numeric"],["bonif_base","text"],["bonif_total","numeric"],["nro_ajuste","text"]]},"compras_insumos":{"hoja":"Compras Insumos","clave":"compra_id","cols":[["compra_id","bigint"],["fecha","date"],["producto_id","bigint"],["cantidad","numeric"],["precio_unitario","numeric"],["proveedor","text"],["observaciones","text"],["campo_id","bigint"],["nro_factura","text"]]},"consumos_insumos":{"hoja":"Consumos Insumos","clave":"consumo_id","cols":[["consumo_id","bigint"],["fecha","date"],["producto_id","bigint"],["campo_id","bigint"],["rodeo_id","bigint"],["cantidad","numeric"],["observaciones","text"],["campana","text"],["campana_id","bigint"]]},"traslados_insumos":{"hoja":"Traslados Insumos","clave":"traslado_id","cols":[["traslado_id","bigint"],["fecha","date"],["producto_id","bigint"],["cantidad","numeric"],["campo_origen_id","bigint"],["campo_destino_id","bigint"],["observaciones","text"],["campana_id","bigint"]]},"ajustes_insumos":{"hoja":"Ajustes Insumos","clave":"ajuste_id","cols":[["ajuste_id","bigint"],["fecha","date"],["producto_id","bigint"],["cantidad","numeric"],["campo_id","bigint"],["observaciones","text"],["campana_id","bigint"]]},"movimientos":{"hoja":"Movimientos","clave":"movimiento_id","cols":[["movimiento_id","bigint"],["tipo","text"],["caravana","text"],["fecha","date"],["campo_origen_id","bigint"],["campo_destino_id","bigint"],["rodeo_origen_id","bigint"],["rodeo_destino_id","bigint"],["cantidad","numeric"],["precio_cabeza","numeric"],["precio_kg","numeric"],["observaciones","text"],["peso_prom_kg","numeric"],["campana_id","bigint"]]},"config_corral":{"hoja":"Config Corral","clave":"config_id","cols":[["config_id","bigint"],["rodeo_id","bigint"],["kg_ingreso","numeric"],["precio_compra","numeric"],["precio_stock","numeric"],["peso_objetivo","numeric"],["precio_proyectado","numeric"],["precio_stock_es_kg","boolean"],["fecha_inicio","date"],["stock_inicial","numeric"]]},"engorde_lotes":{"hoja":"Engorde Lotes","clave":"lote_id","cols":[["lote_id","bigint"],["rodeo_id","bigint"],["nombre","text"],["fecha_apertura","date"],["fecha_cierre","date"],["animales","numeric"],["kg_ganados","numeric"],["gan_diaria","numeric"],["costo_alim","numeric"],["costo_compra","numeric"],["ing_ventas","numeric"],["kg_ms_consumidos","numeric"],["conversion_ms","numeric"],["costo_kg_ms","numeric"]]},"tipo_cambio":{"hoja":"Tipo Cambio","clave":"tc_id","cols":[["tc_id","bigint"],["fecha","date"],["valor","numeric"],["fuente","text"]]},"sueldos":{"hoja":"Sueldos","clave":"sueldo_id","cols":[["sueldo_id","bigint"],["periodo","date"],["campo_id","bigint"],["monto","numeric"],["observacion","text"],["fecha_carga","date"],["dist_cria","numeric"],["dist_recria","numeric"],["dist_engorde","numeric"],["dist_estructura","numeric"],["concepto","text"]]},"sueldos_dist":{"hoja":"Sueldos Distribución","clave":"dist_id","cols":[["dist_id","bigint"],["campo_id","bigint"],["cria","numeric"],["recria","numeric"],["engorde","numeric"],["estructura","numeric"]]},"compras_hacienda":{"hoja":"Compras Hacienda","clave":"compra_id","cols":[["compra_id","bigint"],["fecha","date"],["campana","text"],["campo_id","bigint"],["categoria","text"],["rodeo_id","bigint"],["cantidad","numeric"],["precio_cabeza","numeric"],["importe_total","numeric"],["vendedor","text"],["observacion","text"],["fecha_carga","date"],["campana_id","bigint"]]},"precios_valorizacion":{"hoja":"Precios Valorización","clave":"precio_id","cols":[["precio_id","bigint"],["fecha","date"],["vaca","numeric"],["toro","numeric"],["torito","numeric"],["ternero","numeric"],["ternera","numeric"],["vaquillona","numeric"],["vaquillona_venta","numeric"],["novillito","numeric"],["novillo","numeric"],["vaca_venta","numeric"],["ternero_cab","numeric"],["ternera_cab","numeric"],["vaquillona_cab","numeric"],["vaquillona_venta_cab","numeric"],["novillito_cab","numeric"],["novillo_cab","numeric"],["vaca_venta_cab","numeric"]]},"precios_internos":{"hoja":"Precios Internos","clave":"precio_id","cols":[["precio_id","bigint"],["fecha_desde","date"],["precio_ars_kg","numeric"],["precio_usd_kg","numeric"],["observacion","text"]]},"pesadas":{"hoja":"Pesadas Rodeo","clave":"pesada_id","cols":[["pesada_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["campo_id","bigint"],["cantidad","numeric"],["peso_prom_kg","numeric"],["observacion","text"]]},"rodeo_productos":{"hoja":"Rodeo_Productos","clave":"rp_id","cols":[["rp_id","bigint"],["rodeo_id","bigint"],["producto_id","bigint"],["activo","boolean"],["fecha_baja","date"]]},"fielddata_equivalencias":{"hoja":"Fielddata Equivalencias","clave":"equiv_id","cols":[["equiv_id","bigint"],["tipo","text"],["campo_id","bigint"],["texto","text"],["destino_id","bigint"],["actualizado_el","text"]]},"fielddata_importados":{"hoja":"Fielddata Importados","clave":"imp_id","cols":[["imp_id","bigint"],["huella","text"],["campo_id","bigint"],["fecha","date"],["rubro","text"],["estado","text"],["entidad","text"],["registro_id","bigint"],["detalle","text"],["cargado_el","text"]]},"egresos_recria":{"hoja":"Egresos Recría","clave":"egreso_id","cols":[["egreso_id","bigint"],["fecha","date"],["rodeo_id","bigint"],["campo_id","bigint"],["destino","text"],["cant_animales","numeric"],["peso_prom_kg","numeric"],["observaciones","text"],["precio_kg_cesion","numeric"],["rodeo_destino_id","bigint"],["precio_cabeza_cesion","numeric"],["campana_id","bigint"]]},"cierres_campana":{"hoja":"Cierres Campaña","clave":"cierre_id","cols":[["cierre_id","bigint"],["campana_id","bigint"],["actividad","text"],["fecha_cierre","date"],["mes_precios","text"],["cab_total","numeric"],["valor_total","numeric"],["detalle","text"],["cerrado_el","text"],["observaciones","text"]]},"superficie_actividad":{"hoja":"Superficie Actividad","clave":"sup_id","cols":[["sup_id","bigint"],["campana_id","bigint"],["campo_id","bigint"],["actividad","text"],["hectareas","numeric"],["observacion","text"]]},"ev_coeficientes":{"hoja":"Coeficientes EV","clave":"ev_id","cols":[["ev_id","bigint"],["categoria","text"],["coef","numeric"],["observacion","text"]]},"animales":{"hoja":"Animales","clave":"caravana","cols":[["caravana","text"],["raza","text"],["fecha_nacimiento","date"],["sexo","text"],["rodeo_id","bigint"],["campo_id","bigint"],["activo","boolean"]]}};
  const mem = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
  };
  // La clave pública de conexión es la misma de Sistema Agro; no alcanza para entrar.
  const mk = location.hash.match(/^#k=(sb_publishable_[\w-]+)$/);
  if (mk) { mem.set('agro_clave', mk[1]); history.replaceState(null, '', location.pathname + location.search); }
  const clave = () => mem.get('agro_clave') || '';
  let ses = null; try { ses = JSON.parse(mem.get('gan_ses') || 'null'); } catch (e) {}
  const espera = ms => new Promise(r => setTimeout(r, ms));

  class ErrRed extends Error {}
  async function pedir(ruta, o) {
    let r;
    try { r = await fetch(BASE_URL + ruta, o); } catch (e) { throw new ErrRed('No hay conexión con la base. Revisá internet.'); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (r.status >= 502 && r.status <= 504) throw new ErrRed('La base no respondió. Probá de nuevo.');
    return { r, j };
  }
  async function entrar(tipo, cuerpo) {
    const { r, j } = await pedir('/auth/v1/token?grant_type=' + tipo, { method: 'POST', headers: { apikey: clave(), 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (!r.ok) {
      const c = ((j && j.error_code) || '') + ' ' + ((j && (j.msg || j.message || j.error_description)) || '');
      if (/api.?key/i.test(c)) { mem.set('agro_clave', null); throw new Error('La clave de conexión no es correcta.'); }
      throw new Error(/credential/i.test(c) ? 'El mail o la contraseña no son correctos.' : 'No se pudo entrar. ' + c);
    }
    ses = { a: j.access_token, r: j.refresh_token, v: Date.now() + (j.expires_in - 60) * 1000 };
    mem.set('gan_ses', JSON.stringify(ses));
  }
  function salir() { ses = null; mem.set('gan_ses', null); location.reload(); }
  let renovando = null;
  async function api(ruta, cuerpo, extra) {
    if (!ses) throw new Error('Hay que entrar de nuevo.');
    if (Date.now() > ses.v) {
      if (!renovando) renovando = (async () => {
        try { const otra = JSON.parse(mem.get('gan_ses') || 'null'); if (otra && otra.v > Date.now()) { ses = otra; return; } } catch (e) {}
        await entrar('refresh_token', { refresh_token: ses.r });
      })().finally(() => { renovando = null; });
      try { await renovando; } catch (e) { if (e instanceof ErrRed) throw e; salir(); throw new Error('La sesión venció. Entrá de nuevo.'); }
    }
    const { r, j } = await pedir('/rest/v1/' + ruta, { method: cuerpo ? 'POST' : 'GET', headers: Object.assign({ apikey: clave(), Authorization: 'Bearer ' + ses.a, 'Content-Type': 'application/json' }, extra), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if (r.status === 401) { salir(); throw new Error('La sesión venció. Entrá de nuevo.'); }
    if (!r.ok) {
      if (j && j.code === 'PGRST202') throw new Error('Falta correr el Paso 32 en Supabase.');
      throw new Error((j && j.message) || 'La base no respondió bien.');
    }
    return j;
  }

  // ---------- los datos en memoria, con la forma de las hojas de antes ----------
  let empresa = null, persona = null, estado = null, version = -1, ultima = 0;
  const hojas = {};                       // por nombre de hoja
  const SOLO_DIA = { actualizado_el: 1, cargado_el: 1, cerrado_el: 1 };
  Object.keys(ESQ).forEach(t => { const e = ESQ[t]; hojas[e.hoja] = { t, cols: e.cols.map(c => c[0]), tipos: e.cols.map(c => c[1]), clave: e.cols.findIndex(c => c[0] === e.clave), filas: [] }; });
  let ops = [], logs = [], previas = null;

  // Un valor que se va a grabar, en el tipo de su columna. Vacío = ''
  function valor(v, tipo, col) {
    if (v === undefined || v === null || v === '') return '';
    const mal = q => { throw new Error('"' + v + '" no es ' + q + ' (' + col.replace(/_/g, ' ') + ').'); };
    if (tipo === 'text') return String(v);
    if (tipo === 'boolean') { if (typeof v === 'boolean') return v; const s = String(v).trim().toLowerCase(); return s === '' ? '' : /^(true|1|s[ií])$/.test(s) ? true : /^(false|0|no)$/.test(s) ? false : mal('un sí o un no'); }
    if (tipo === 'date') {
      if (v instanceof Date) return dia(v);
      const m = String(v).trim().match(/^(\d{4})-(\d{2})(?:-(\d{2}))?(?:[T ].*)?$/); if (!m) return mal('una fecha');
      const s = m[1] + '-' + m[2] + '-' + (m[3] || '01'), d = new Date(s + 'T00:00:00Z');
      return isNaN(d) || d.toISOString().slice(0, 10) !== s ? mal('una fecha') : s;
    }
    if (typeof v === 'boolean') return mal('un número');
    const s = String(v).trim(); if (s === '') return '';
    const n = typeof v === 'number' ? v : Number(s);
    if (!isFinite(n) || (tipo === 'bigint' && !Number.isInteger(n))) return mal('un número');
    return n;
  }
  const aObjeto = (h, f) => { const o = {}; h.cols.forEach((c, i) => { o[c] = f[i] === '' ? null : f[i]; }); return o; };
  const hoja = h => {
    const tocar = () => { if (previas && !previas.has(h)) { previas.set(h, h.filas); h.filas = h.filas.slice(); } };
    const leer = f => f.map((v, i) => SOLO_DIA[h.cols[i]] ? String(v).slice(0, 10) : v);
    const s = {
      getName: () => null, setFrozenRows: () => s,
      getLastRow: () => h.filas.length + 1, getLastColumn: () => h.cols.length,
      getDataRange: () => ({ getValues: () => [h.cols.slice()].concat(h.filas.map(leer)) }),
      getRange: (r, c, nr, nc) => {
        const g = { setNumberFormat: () => g, setFontWeight: () => g };
        if (typeof r === 'string') return g;
        nr = nr || 1; nc = nc || 1;
        g.getValues = () => { const o = []; for (let i = r; i < r + nr; i++) o.push((i === 1 ? h.cols : leer(h.filas[i - 2])).slice(c - 1, c - 1 + nc)); return o; };
        g.setValues = vs => {
          vs.forEach((nueva, k) => {
            const i = r + k; if (i === 1) return;           // los títulos los define el Paso 32
            const act = h.filas[i - 2]; if (!act) throw new Error('Fila inexistente.');
            const f = act.slice();
            nueva.forEach((v, x) => { const p = c - 1 + x; if (p < h.cols.length && !(SOLO_DIA[h.cols[p]] && v === String(act[p]).slice(0, 10))) f[p] = valor(v, h.tipos[p], h.cols[p]); });
            if (f.every((v, x) => v === act[x])) return;
            tocar(); h.filas[i - 2] = f; ops.push({ t: h.t, op: 'u', id: String(act[h.clave]), v: aObjeto(h, f) });
          });
          return g;
        };
        g.setValue = v => g.setValues([[v]]);
        return g;
      },
      appendRow: a => { const f = h.cols.map((c, i) => valor(a[i], h.tipos[i], c)); tocar(); h.filas.push(f); ops.push({ t: h.t, op: 'i', v: aObjeto(h, f) }); return s; },
      deleteRow: n => { tocar(); const f = h.filas.splice(n - 2, 1)[0]; ops.push({ t: h.t, op: 'd', id: String(f[h.clave]) }); },
    };
    return s;
  };
  const hojaLog = { getLastRow: () => 1, appendRow: a => { logs.push({ app: a[3], accion: a[4], detalle: a[5] }); } };
  const libro = { getSheetByName: n => n === 'Log' ? hojaLog : hojas[n] ? hoja(hojas[n]) : null, insertSheet: n => { throw new Error('No se pueden crear hojas nuevas: ' + n); }, getId: () => 'base' };
  const FMT = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const fechaHora = d => FMT.format(d), dia = d => fechaHora(d).slice(0, 10);
  const ZONA = 'America/Argentina/Buenos_Aires';
  const motor = window.MotorGan(
    { getActiveSpreadsheet: () => libro },
    { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
    { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    { getScriptTimeZone: () => ZONA },
    { formatDate: (d, z, f) => f === 'yyyy-MM-dd' ? dia(d) : fechaHora(d) },
    { createTextOutput: t => { const o = { t, setMimeType: () => o }; return o; }, MimeType: {} },
    { log: () => {} }, null, null);

  // ---------- traer lo que cambió ----------
  async function sincronizar(ya) {
    if (!ya && version >= 0 && Date.now() - ultima < 15000) return;
    const r = await api('rpc/gan_leer', { p_empresa: empresa.id, p_version: version });
    Object.keys(r.tablas).forEach(t => {
      const h = hojas[ESQ[t].hoja];
      h.filas = r.tablas[t].map(o => h.cols.map(c => o[c] === null || o[c] === undefined ? '' : o[c]));
    });
    version = r.version; delete r.tablas; estado = r; ultima = Date.now(); cartel();
  }
  const volver = () => { previas.forEach((f, h) => { h.filas = f; }); };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  let cola = Promise.resolve();
  const enCola = f => { const p = cola.then(f, f); cola = p.catch(() => {}); return p; };
  // Una acción de la pantalla. Si graba, va todo junto: se graba todo o nada.
  const ejecutar = (accion, params, cuerpo) => enCola(async () => {
    await sincronizar();
    for (let intento = 0; intento < 15; intento++) {
      ops = []; logs = []; previas = new Map();
      const r = JSON.parse(motor(accion, params, cuerpo).t);
      if (!r.ok) { volver(); return r; }
      if (!ops.length) return r;
      const envio = { p_empresa: empresa.id, p_version: version, p_clave: uuid(), p_ops: ops, p_log: logs };
      let g;
      try {
        try { g = await api('rpc/gan_grabar', envio); }
        catch (e) { if (!(e instanceof ErrRed)) throw e; await espera(1500); g = await api('rpc/gan_grabar', envio); } // misma clave: no duplica
      } catch (e) {
        volver(); ultima = 0;
        if (e instanceof ErrRed) throw new Error('Se cortó la conexión y no sé si quedó grabado. Cuando vuelva internet, fijate antes de cargarlo de nuevo.');
        throw e;
      }
      if (g.ok) { version = g.version; return r; }
      volver(); await espera(Math.random() * 80 * intento); await sincronizar(true); // otra persona grabó en el medio: se recalcula con lo nuevo
    }
    throw new Error('Hay otra persona grabando. Probá de nuevo en unos segundos.');
  });

  // ---------- la planilla: leerla, copiarla y bajar una copia ----------
  function cargarXLSX() {
    if (window.XLSX && window.__xlsxStyleLoaded) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js'; s.onload = () => { window.__xlsxStyleLoaded = true; ok(); }; s.onerror = () => mal(new Error('No se pudo cargar el lector de Excel. Revisá internet.')); document.head.appendChild(s); });
  }
  const serie = (n, hora) => { const s = new Date(Math.round((n - 25569) * 86400) * 1000).toISOString(); return hora ? s.slice(0, 19).replace('T', ' ') : s.slice(0, 10); };
  function leerPlanilla(XLSX, buf) {
    const wb = XLSX.read(buf, { type: 'array', cellNF: true, cellDates: false });
    const datos = {}, avisos = [], errores = [];
    const celdas = n => {
      const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return [];
      const R = XLSX.utils.decode_range(ws['!ref']), out = [];
      for (let r = 1; r <= R.e.r; r++) {
        const f = []; let hay = false;
        for (let c = 0; c <= R.e.c; c++) { const x = ws[XLSX.utils.encode_cell({ r, c })]; const v = x && x.t !== 'z' && x.t !== 'e' ? x.v : null; if (v !== null && v !== undefined && v !== '') hay = true; f.push({ v: v === undefined ? null : v, f: !!(x && x.t === 'n' && x.z && XLSX.SSF.is_date(String(x.z))) }); }
        if (hay) out.push({ n: r + 1, f });
      }
      return out;
    };
    Object.keys(ESQ).forEach(t => {
      const e = ESQ[t], vistos = {};
      if (!wb.Sheets[e.hoja] && !/^Coeficientes|^Cierres|^Superficie|^Fielddata/.test(e.hoja)) errores.push('Falta la hoja ' + e.hoja + '.');
      datos[t] = celdas(e.hoja).map(({ n, f }) => {
        const o = {};
        e.cols.forEach(([c, tipo], i) => {
          const x = f[i] || { v: null }; let v = x.v;
          if (v === null || v === '') { o[c] = o[c] === undefined ? null : o[c]; return; }
          const donde = e.hoja + ', fila ' + n + ', ' + c.replace(/_/g, ' ');
          try {
            if (tipo === 'date') v = typeof v === 'number' ? serie(v) : v;
            else if (tipo === 'text') v = typeof v === 'number' && x.f ? serie(v, SOLO_DIA[c]) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v;
            else if (tipo === 'numeric' && x.f) { const s = serie(v), nn = Number(s.slice(0, 4) + '.' + Number(s.slice(5, 7))); avisos.push(donde + ': la planilla lo había convertido en fecha; se copia como ' + nn.toLocaleString('es-AR') + '.'); v = nn; }
            else if (tipo === 'numeric' && t === 'movimientos' && c === 'precio_kg' && typeof v === 'string' && isNaN(Number(v))) { avisos.push(donde + ': decía «' + v + '», que es una observación corrida de columna; se copia en Observaciones.'); o.observaciones = v; o[c] = null; return; }
            const w = valor(v, tipo, c); o[c] = w === '' ? null : c === 'observaciones' && o[c] ? o[c] + ' · ' + w : w;
          } catch (err) { errores.push(donde + ': ' + err.message); }
        });
        const id = o[e.clave];
        if (id === null || id === undefined) errores.push(e.hoja + ', fila ' + n + ': falta el número.');
        else if (vistos[id]) errores.push(e.hoja + ', filas ' + vistos[id] + ' y ' + n + ': número ' + id + ' repetido.');
        vistos[id] = n; return o;
      });
    });
    const log = celdas('Log').map(({ f }) => { const g = i => f[i] && f[i].v !== null ? f[i].v : null; let d = g(1); d = typeof d === 'number' ? serie(d, true) : /^\d{4}-\d\d-\d\d/.test(String(d)) ? String(d).slice(0, 19) : null; const s = i => g(i) === null ? null : String(g(i)); return { fecha: d, usuario: s(2), app: s(3), accion: s(4), detalle: s(5) }; });
    return { datos, log, avisos, errores };
  }
  async function copiarPlanilla(archivo, paso) {
    paso('Leyendo la planilla…'); await cargarXLSX();
    const p = leerPlanilla(window.XLSX, new Uint8Array(await archivo.arrayBuffer()));
    if (p.errores.length) return { errores: p.errores };
    return enCola(async () => {
      paso('Copiando a la base…');
      const r = await api('rpc/gan_copiar_planilla', { p_empresa: empresa.id, p_datos: p.datos, p_log: p.log, p_archivo: archivo.name });
      paso('Controlando renglón por renglón…');
      version = -1; await sincronizar(true);
      const tabla = Object.keys(ESQ).map(t => {
        const h = hojas[ESQ[t].hoja], a = p.datos[t]; let mal = 0;
        a.forEach((o, i) => { const f = h.filas[i]; if (!f || h.cols.some((c, k) => (o[c] === null || o[c] === undefined ? '' : o[c]) !== f[k])) mal++; });
        return { hoja: ESQ[t].hoja, planilla: a.length, base: h.filas.length, mal: mal + Math.abs(a.length - h.filas.length) };
      });
      tabla.push({ hoja: 'Log', planilla: p.log.length, base: r.renglones.log, mal: Math.abs(p.log.length - r.renglones.log) });
      return { tabla, avisos: p.avisos };
    });
  }
  async function bajarCopia() {
    await cargarXLSX(); await enCola(() => sincronizar(true));
    const X = window.XLSX, wb = X.utils.book_new();
    Object.keys(ESQ).forEach(t => { const h = hojas[ESQ[t].hoja]; X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([h.cols].concat(h.filas.map(f => f.map(v => v === '' ? null : v)))), ESQ[t].hoja); });
    const log = []; for (let d = 0; ; d += 1000) { const p = await api('gan_log?select=id,fecha,usuario,app,accion,detalle&order=id&empresa_id=eq.' + empresa.id + '&offset=' + d + '&limit=1000'); log.push(...p); if (p.length < 1000) break; }
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['log_id', 'fecha', 'usuario', 'app', 'accion', 'detalle']].concat(log.map(l => [l.id, String(l.fecha).replace('T', ' ').slice(0, 19), l.usuario, l.app, l.accion, l.detalle === null ? null : String(l.detalle).slice(0, 32000)]))), 'Log');
    X.writeFile(wb, 'Ganaderia_copia_' + dia(new Date()) + '.xlsx');
    mem.set('gan_copia', dia(new Date()));
  }

  // ---------- entrar ----------
  async function abrir() {
    const emp = await api('empresas?select=id,nombre&order=id');
    for (const e of emp) {
      const p = await api('rpc/mis_permisos', { p_empresa: e.id });
      if (p && (p.duena || (p.p && p.p.gan))) { empresa = e; persona = { usuario: p.nombre, nombre: p.nombre, rol: p.duena ? 'admin' : 'usuario' }; break; }
    }
    if (!empresa) throw new Error('Tu usuario no tiene permiso para ver Ganadería.');
    await enCola(() => sincronizar(true));
    return persona;
  }
  function cartel() {
    let c = document.getElementById('gan-cartel');
    if (estado && estado.en_uso) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.id = 'gan-cartel'; c.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9000;background:#7d6428;color:#fff;font:600 13px Segoe UI,Calibri,sans-serif;padding:6px 14px;border-radius:16px;box-shadow:0 2px 8px rgba(0,0,0,.3);pointer-events:none;white-space:nowrap'; document.body.appendChild(c); }
    c.textContent = 'PRUEBA: lo que cargues acá no queda en tu app';
  }
  return { ejecutar, entrar, abrir, salir, clave, ponerClave: k => mem.set('agro_clave', k), haySesion: () => !!ses, copiarPlanilla, bajarCopia, leerPlanilla,
    estado: () => estado, ultimaCopia: () => mem.get('gan_copia'), empezarAUsar: async () => { await api('rpc/gan_empezar_a_usar', { p_empresa: empresa.id }); await enCola(() => sincronizar(true)); } };
})();
