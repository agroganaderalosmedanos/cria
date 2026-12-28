// Las cuentas y controles de siempre (backend v41 de Google), sin cambios, corriendo
// en el navegador sobre los datos traídos de la base. La conexión está en 00-datos.js.
window.MotorGan = function (SpreadsheetApp, CacheService, LockService, Session, Utilities, ContentService, Logger, PropertiesService, UrlFetchApp) {
/**
 * =====================================================================
 * GANADERÍA LOS MÉDANOS — API BACKEND (Apps Script Web App)
 * =====================================================================
 */

// Versión de este backend — se puede consultar con ?action=version, para
// confirmar rápido si lo que está desplegado es esta versión o una vieja
// (el mismo problema que llevó al bug de nacidos_vivos=0 creando movimiento
// igual: el Apps Script desplegado no tenía la corrección más reciente).
const BACKEND_VERSION = 'Gs_campanas_25_v41';

// ── CONFIG ────────────────────────────────────────────────────────────────
const API_TOKEN = 'local';

// ── ENTRY POINTS ─────────────────────────────────────────────────────────
function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  try {
    const params = e.parameter || {};
    const token = params.token || '';
    if (token !== API_TOKEN) {
      return jsonResponse({ ok: false, error: 'Token inválido' }, 401);
    }

    const action = params.action || '';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    let body = {};
    if (e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (err) { body = {}; }
    }

    const router = {
      'catalog':   () => getCatalogs(ss),
      'version':   () => ({ version: BACKEND_VERSION }),
      'initBundle': () => getInitBundle(ss),
      'list':      () => listEntity(ss, params.entity, params),
      'create':    () => createEntity(ss, body.entity, body.data, body.usuario),
      'update':    () => updateEntity(ss, body.entity, body.id, body.data, body.usuario),
      'delete':    () => deleteEntity(ss, body.entity, body.id, body.usuario),
      'kpis':      () => getKpis(ss, params),
      'dashboard': () => getDashboard(ss),
      'stock':     () => getStockTodos(ss),
      'stockProductos': () => getStockProductos_(ss),
      'margenBruto': () => getMargenBrutoCria(ss, params),
      'resumenRecria': () => getResumenRecria(ss, params),
      'ia':        () => { throw new Error('El asistente todavía no está conectado a la base nueva. Todo lo demás funciona.'); },
      'registrarParicion': () => registrarParicionConTerneros(ss, body.data, body.usuario),
      'auditarHuerfanosParicion': () => auditarHuerfanosParicion_(ss),
      'saveConfigCorral': () => saveConfigCorral_(ss, body.rodeo_id, body.data, body.usuario),
      'marcarCampanaActiva': () => marcarCampanaActiva_(ss, body.campana_id, body.usuario),
      'confirmarCampanasPorFecha': () => confirmarCampanasPorFecha_(ss, body.entity, body.usuario),
      // v29 -- Importador de Fielddata (primera version: rollos). Graba en lote
      // por los mismos caminos de siempre (createEntity) y deja la huella.
      'importarFielddata': () => importarFielddata_(ss, body, body.usuario),
      // v35 -- LOTE: varias grabaciones + los datos frescos que la app necesita
      // despues, en UN solo viaje (antes eran 2 a 30 viajes seguidos).
      'lote': () => ejecutarLote_(ss, body, body.usuario),
    };

    if (!router[action]) {
      return jsonResponse({ ok: false, error: 'Acción desconocida: ' + action }, 400);
    }
    const result = router[action]();
    return jsonResponse({ ok: true, data: result });

  } catch (err) {
    // Nota: antes se devolvía también err.stack (la traza interna del error) al
    // navegador. Se quita porque expone detalles internos del script a cualquiera
    // que llame a la API; el mensaje de error alcanza para mostrar al usuario.
    return jsonResponse({ ok: false, error: err.message }, 500);
  }
}

function jsonResponse(obj, code) {
  const out = ContentService.createTextOutput(JSON.stringify(obj));
  out.setMimeType(ContentService.MimeType.JSON);
  return out;
}

// ── PARICIÓN CON CREACIÓN AUTOMÁTICA DE RODEO DE TERNEROS ───────────────
function registrarParicionConTerneros(ss, data, usuario) {
  if (!data || !data.rodeo_id || !data.fecha) throw new Error('Faltan datos de parición');
  const nacidosVivos = Number(data.nacidos_vivos) || 0;
  const nacidosMuertos = Number(data.nacidos_muertos) || 0;

  // 1. Crear la parición
  const parResult = createEntity(ss, 'pariciones', {
    fecha: data.fecha,
    rodeo_id: data.rodeo_id,
    nacidos_vivos: nacidosVivos,
    nacidos_muertos: nacidosMuertos,
    observacion: data.observacion || '',
    campana_id: data.campana_id || '',
    mellizos: Number(data.mellizos) || 0,
  }, usuario);

  // 2. Buscar rodeo de madres — hace falta tanto para el movimiento de los
  // vivos como para la mortandad de los nacidos muertos, así que se busca
  // una sola vez acá, antes de cualquier salida temprana.
  const rodeos = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad']);
  const rodeoMadre = rodeos.find(r => String(r.rodeo_id) === String(data.rodeo_id));
  if (!rodeoMadre) throw new Error('No se encontró el rodeo de madres');

  // 2b. Nacidos muertos → se registran automáticamente en Mortandad, en el
  // rodeo de la MADRE (esas cabezas nunca llegan a existir en un rodeo de
  // terneros propio, así que no corresponde crear ningún Movimiento de stock
  // para ellas — solo el registro sanitario). Se etiqueta con el mismo tag
  // [pid:<id>] que el movimiento de los vivos, para poder borrarla en cascada
  // si más adelante se borra la Parición.
  let mortandadResult = null;
  if (nacidosMuertos > 0) {
    mortandadResult = createEntity(ss, 'mortandad', {
      fecha: data.fecha,
      rodeo_id: data.rodeo_id,
      caravana_ternero: '',
      cantidad: nacidosMuertos,
      observacion: 'Nacido muerto — parición ' + rodeoMadre.nombre + ' [pid:' + parResult.id + ']',
      campana_id: data.campana_id || '',
    }, usuario);
  }

  if (nacidosVivos === 0) return { paricion: parResult, rodeo_terneros: null, movimiento: null, mortandad: mortandadResult };

  // 3. Buscar o crear rodeo de terneros
  const nombreTerneros = 'Terneros (' + rodeoMadre.nombre + ')';
  let rodeoTerneros = rodeos.find(r =>
    r.nombre === nombreTerneros &&
    String(r.campo_id) === String(rodeoMadre.campo_id) &&
    normAct_(r.actividad) === 'cria' &&
    r.categoria === 'ternero'
  );

  let rodeoTernerosResult = null;
  if (!rodeoTerneros) {
    // Crear el rodeo de terneros
    rodeoTernerosResult = createEntity(ss, 'rodeos', {
      nombre: nombreTerneros,
      campo_id: rodeoMadre.campo_id,
      categoria: 'ternero',
      actividad: 'Cría',
      activo: 'TRUE',
    }, usuario);
    rodeoTerneros = { rodeo_id: rodeoTernerosResult.id };
  }

  // 4. Crear movimiento de alta para los terneros nacidos.
  // v22: tipo 'Nacimiento' propio (antes: 'Saldo inicial' + tag [pid:...] en
  // observaciones). Se mantiene el tag TAMBIEN en 'Nacimiento' -- sigue
  // haciendo falta para identificar a QUE Paricion puntual corresponde este
  // movimiento (un mismo rodeo de terneros puede recibir nacimientos de
  // varias Pariciones a lo largo del tiempo), tanto para la cascada de
  // editar/borrar la Paricion como para auditarHuerfanosParicion_. Las
  // Pariciones viejas (anteriores a v22) siguen con tipo 'Saldo inicial' --
  // no se migran -- asi que todo el sistema (backend y frontend) tiene que
  // reconocer los dos patrones. Ver esAltaPorParicion_() en el frontend.
  const movResult = createEntity(ss, 'movimientos', {
    tipo: 'Nacimiento',
    fecha: data.fecha,
    campo_destino_id: rodeoMadre.campo_id,
    rodeo_destino_id: rodeoTerneros.rodeo_id,
    cantidad: nacidosVivos,
    precio_cabeza: 0,
    observaciones: 'Nacimiento — parición ' + rodeoMadre.nombre + ' [pid:' + parResult.id + ']',
    peso_prom_kg: '',
    campana_id: data.campana_id || '',
  }, usuario);

  grabarLog_(ss, usuario, 'cria', 'paricion_con_terneros',
    'Parición ' + rodeoMadre.nombre + ' — ' + nacidosVivos + ' vivos → rodeo ' + nombreTerneros + (nacidosMuertos > 0 ? ' — ' + nacidosMuertos + ' muertos → Mortandad' : ''));

  return {
    paricion: parResult,
    rodeo_terneros: { id: rodeoTerneros.rodeo_id, nombre: nombreTerneros, creado: !!rodeoTernerosResult },
    movimiento: movResult,
    mortandad: mortandadResult,
  };
}

// Detecta Movimientos (Saldo inicial) y Mortandad etiquetados con [pid:<id>]
// cuya Parición de origen YA NO EXISTE — es decir, quedaron huérfanos porque
// se borró la Parición sin que la cascada de deleteEntity los haya borrado
// también (por ejemplo, si se borraron con una versión del backend anterior
// a que esta cascada existiera, o por algún fallo transitorio que antes
// quedaba en silencio — ver el fix de logging en deleteEntity más arriba).
// Se usa desde la app para poder revisarlos y borrarlos a mano en un solo
// lugar, en vez de tener que descubrirlos uno por uno al notar un descuadre
// de stock.
function auditarHuerfanosParicion_(ss) {
  const pariciones = sheetToObjects_(ss, 'Pariciones', ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion']);
  const idsExistentes = new Set(pariciones.map(p => String(p.paricion_id)));
  const tagRegex = /\[pid:(\d+)\]/;

  const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const movimientosHuerfanos = movs
    .filter(m => m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento') // v22: acepta los dos patrones
    .map(m => ({ m, match: tagRegex.exec(String(m.observaciones || '')) }))
    .filter(x => x.match && !idsExistentes.has(x.match[1]))
    .map(x => ({
      tipo: 'movimiento', id: x.m.movimiento_id, paricion_id: x.match[1],
      fecha: x.m.fecha, rodeo_destino_id: x.m.rodeo_destino_id, cantidad: x.m.cantidad,
      observaciones: x.m.observaciones,
    }));

  const mortandades = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
  const mortandadHuerfana = mortandades
    .map(m => ({ m, match: tagRegex.exec(String(m.observacion || '')) }))
    .filter(x => x.match && !idsExistentes.has(x.match[1]))
    .map(x => ({
      tipo: 'mortandad', id: x.m.mortandad_id, paricion_id: x.match[1],
      fecha: x.m.fecha, rodeo_id: x.m.rodeo_id, cantidad: x.m.cantidad,
      observacion: x.m.observacion,
    }));

  return {
    movimientos: movimientosHuerfanos,
    mortandad: mortandadHuerfana,
    total: movimientosHuerfanos.length + mortandadHuerfana.length,
  };
}


// v23 -- MIGRACION DE UNA SOLA VEZ, no forma parte de la API (no esta en el
// router, nadie la llama desde la app). Se corre A MANO, una vez, desde el
// editor de Apps Script (arriba, elegir esta funcion en el desplegable y
// apretar Ejecutar), despues de subir v22/v23 y confirmar que las Pariciones
// nuevas ya crean el Movimiento con tipo 'Nacimiento'.
//
// Que hace: busca todos los Movimientos con tipo 'Saldo inicial' que en
// realidad son altas por Paricion (el tag [pid:...] en observaciones, o el
// texto fijo viejo 'Nacimiento -- paricion' para Pariciones cargadas antes
// de que el tag existiera) y les cambia el tipo a 'Nacimiento'. No toca
// ningun otro dato (misma fecha, cantidad, rodeo, observaciones) -- es
// puramente para que el Libro de Movimientos muestre la misma etiqueta en
// las Pariciones viejas y las nuevas. No cambia ningun calculo:
// esAltaPorParicion_() en el frontend ya reconocia los dos patrones por
// igual antes de esta migracion, asi que Stock/EI/EF/Margen no se mueven.
//
// Segura de correr mas de una vez: la segunda vez no encuentra nada para
// cambiar (ya quedaron en 'Nacimiento') y no hace nada.
function migrarNacimientosATipoPropio_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Movimientos');
  if (!sheet) { Logger.log('No se encontro la hoja Movimientos'); return; }
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const tipoIdx = headers.indexOf('tipo');
  const obsIdx = headers.indexOf('observaciones');
  if (tipoIdx === -1 || obsIdx === -1) { Logger.log('Faltan columnas tipo/observaciones en Movimientos'); return; }

  const tagRegex = /\[pid:\d+\]/;
  const textoFijoRegex = /^Nacimiento\s*\u2014\s*parici[o\u00f3]n/i;
  let cambiados = 0;

  for (let i = 1; i < values.length; i++) {
    const tipo = values[i][tipoIdx];
    const obs = String(values[i][obsIdx] || '');
    if (tipo === 'Saldo inicial' && (tagRegex.test(obs) || textoFijoRegex.test(obs))) {
      sheet.getRange(i + 1, tipoIdx + 1).setValue('Nacimiento');
      cambiados++;
    }
  }
  invalidarCacheHoja_('Movimientos');
  Logger.log('Migracion completa -- Movimientos actualizados a tipo Nacimiento: ' + cambiados);
}

// ── LOGIN ─────────────────────────────────────────────────────────────────
// ── LOG DE CAMBIOS ────────────────────────────────────────────────────────
function grabarLog_(ss, usuario, app, accion, detalle) {
  try {
    const sheet = ss.getSheetByName('Log');
    if (!sheet) return;
    const id = sheet.getLastRow(); // ID incremental
    const fecha = Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow([id, fecha, usuario || 'sistema', app || 'cria', accion, detalle]);
  } catch (e) {
    // El log nunca debe romper la operación principal
  }
}

// ── DEFINICIÓN DE ENTIDADES ──────────────────────────────────────────────
const ENTITIES = {
  servicios: {
    sheet: 'Servicios',
    cols: ['servicio_id','tipo','rodeo_id','campo_id','fecha_inicio','fecha_fin','identificacion_toro','cantidad','observacion','campana_id'],
    idCol: 'servicio_id',
  },
  toros_rodeo: {
    sheet: 'Toros por Rodeo',
    cols: ['id', 'servicio_id', 'caravana_toro', 'fecha_entrada', 'fecha_salida', 'observacion'],
    idCol: 'id',
  },
  // v19: se agrega 'campana_id' — mismo criterio que Mortandad (v15),
  // Pariciones (v16) y Abortos (v17). Tactos no dispara ningún registro
  // vinculado, así que no hace falta ninguna cascada.
  tactos: {
    sheet: 'Tactos',
    cols: ['tacto_id', 'fecha', 'rodeo_id', 'tipo_tacto', 'total_tacteadas', 'prenadas', 'vacias', 'observacion', 'campana_id'],
    idCol: 'tacto_id',
  },
  // v17: se agrega 'campana_id' — mismo criterio que Mortandad (v15) y
  // Pariciones (v16). Abortos no dispara ningún registro vinculado (a
  // diferencia de Pariciones), así que no hace falta ninguna cascada.
  abortos: {
    sheet: 'Abortos',
    cols: ['aborto_id', 'fecha', 'rodeo_id', 'caravana_vaca', 'observacion', 'campana_id'],
    idCol: 'aborto_id',
  },
  // v16: se agrega 'campana_id' — mismo criterio que Mortandad en v15. Se
  // propaga automáticamente al Movimiento y a la Mortandad que se crean
  // junto con la Parición (ver registrarParicionConTerneros y el bloque de
  // sincronización en updateEntity), para que los tres registros vinculados
  // queden siempre en la misma campaña, sin depender de que coincida por
  // fecha en cada uno por separado.
  pariciones: {
    sheet: 'Pariciones',
    // v28: 'mellizos' = cantidad de VACAS que tuvieron mellizos en esta parición (cada una aporta 2 terneros
    // a nacidos_vivos/nacidos_muertos pero es 1 sola vaca). Va al final: columna H de la hoja Pariciones.
    cols: ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion', 'campana_id', 'mellizos'],
    idCol: 'paricion_id',
  },
  // v20: se agrega 'campana_id' — mismo criterio que Mortandad (v15),
  // Pariciones (v16), Abortos (v17) y Tactos (v19, descartado). Destetes SÍ
  // dispara un Movimiento vinculado (Traslado a Recría) cuando se tilda
  // "Trasladar a Recría" — a diferencia de Pariciones/Abortos, ese traslado
  // hoy no lleva ningún tag identificador, así que no hay cascada de edición
  // para él todavía (queda pendiente, no se resuelve en esta versión).
  destetes: {
    sheet: 'Destetes',
    cols: ['destete_id', 'fecha', 'rodeo_id', 'machos', 'hembras', 'total', 'peso_prom_kg', 'observacion', 'campana_id'],
    idCol: 'destete_id',
  },
  // v15: se agrega 'campana_id' — antes Mortandad era la única entidad de
  // negocio sin forma de asignar campaña explícitamente (a diferencia de
  // Ventas/Movimientos/Compras Hacienda/Consumos Insumos/Egresos Recría, que
  // ya la tenían). Sin esta columna, el Dashboard no tenía forma de acotar
  // Mortandad a una campaña específica — solo podía filtrar por fecha de
  // corte, lo que mezclaba muertes de campañas distintas en cualquier
  // conciliación de una campaña ya cerrada. Los registros viejos sin este
  // campo cargado siguen funcionando: el frontend calcula la campaña por
  // fecha como respaldo (mismo criterio que ya usa para Ventas/Movimientos
  // sin campana_id cargado a mano).
  mortandad: {
    sheet: 'Mortandad',
    // v28: 'causa' (lista de causas de muerte de terneros) y 'ya_habia_parido' (Sí/No: para muertes de VACAS que
    // ya habían parido, así no se restan dos veces). Van al final: columnas H e I de la hoja Mortandad.
    cols: ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion', 'campana_id', 'causa', 'ya_habia_parido'],
    idCol: 'mortandad_id',
  },
  ventas: {
    sheet: 'Ventas',
    cols: ['venta_id', 'fecha_salida', 'rodeo_id', 'campo_id', 'comprador', 'tipo_venta', 'cant_animales',
           'peso_campo_kg', 'precio_pactado', 'observaciones', 'estado', 'kg_vivos_frigorifico',
           'rinde_pct', 'precio_proporcional_kg', 'tipo_liquidacion', 'kg_liquidados', 'precio_liq', 'importe_liq', 'campana', 'campana_id',
           'nro_liquidacion', // v37 -- al final: las filas viejas siguen igual
           'bonif_kg', 'bonif_base', 'bonif_total', // v38 -- bonificación por calidad de la liquidación ($/kg, 'carne'|'vivo', $ total)
           'nro_ajuste'], // v39 -- N° del comprobante de ajuste por calidad (llega aparte de la liquidación)
    idCol: 'venta_id',
  },
  productos: {
    sheet: 'Productos',
    // materia_seca_pct: % de materia seca del alimento (ej: maíz 88, silo 35).
    // Es opcional y solo tiene sentido para alimentos cuya cantidad se carga en kg.
    // Habilita el KPI de conversión alimenticia (kg MS consumidos / kg vivo ganado).
    cols: ['producto_id', 'nombre', 'categoria', 'unidad', 'activo', 'por_campo', 'materia_seca_pct',
           'produccion_propia'], // v41 -- TRUE: lo producen (rollos, maíz, silo, pasturas) y se valoriza con Precios del mes; sus ingresos sin precio no son "pendiente de factura"
    idCol: 'producto_id',
  },
  compras_insumos: {
    sheet: 'Compras Insumos',
    cols: ['compra_id', 'fecha', 'producto_id', 'cantidad', 'precio_unitario', 'proveedor', 'observaciones', 'campo_id',
           'nro_factura'], // v40 -- N° de factura de la compra (al final: las filas viejas siguen igual)
    idCol: 'compra_id',
  },
  consumos_insumos: {
    sheet: 'Consumos Insumos',
    cols: ['consumo_id', 'fecha', 'producto_id', 'campo_id', 'rodeo_id', 'cantidad', 'observaciones', 'campana', 'campana_id'],
    idCol: 'consumo_id',
  },
  // v24 -- Traslado de un insumo (ej. rollos) de un campo a otro. Resta del
  // campo_origen_id y suma en campo_destino_id -- ver getStockProducto_,
  // getStockProductoCampo_ y getStockProductos_ mas abajo, que ya lo
  // contemplan. Requiere la hoja 'Traslados Insumos' creada en la planilla
  // con estos mismos encabezados.
  traslados_insumos: {
    sheet: 'Traslados Insumos',
    cols: ['traslado_id', 'fecha', 'producto_id', 'cantidad', 'campo_origen_id', 'campo_destino_id', 'observaciones', 'campana_id'],
    idCol: 'traslado_id',
  },
  // v25 -- Ajuste de stock de un insumo, en mas o en menos (cantidad puede
  // ser negativa), SIN costo y sin atribuirlo a ningun rodeo -- para corregir
  // conteos, mermas, etc. sin distorsionar ni una Compra (que le mete un
  // precio que no corresponde) ni un Consumo (que lo carga como gasto de un
  // rodeo que nunca lo uso). Requiere la hoja 'Ajustes Insumos' creada en la
  // planilla con estos mismos encabezados.
  ajustes_insumos: {
    sheet: 'Ajustes Insumos',
    cols: ['ajuste_id', 'fecha', 'producto_id', 'cantidad', 'campo_id', 'observaciones', 'campana_id'],
    idCol: 'ajuste_id',
  },
  rodeos: {
    sheet: 'Rodeos',
    cols: ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad'],
    idCol: 'rodeo_id',
  },
  campos: {
    sheet: 'Campos',
    // superficie_ha: hectáreas del campo. Opcional (queda vacío si no se carga),
    // habilita el KPI de Margen Bruto por hectárea en Cría y Recría.
    cols: ['campo_id', 'nombre', 'tipo', 'superficie_ha'],
    idCol: 'campo_id',
  },
  compradores: {
    sheet: 'Compradores',
    cols: ['comprador_id', 'nombre', 'tipo'],
    idCol: 'comprador_id',
  },
  movimientos: {
    sheet: 'Movimientos',
    cols: ['movimiento_id', 'tipo', 'caravana', 'fecha', 'campo_origen_id', 'campo_destino_id', 'rodeo_origen_id', 'rodeo_destino_id', 'cantidad', 'precio_cabeza', 'precio_kg', 'observaciones', 'peso_prom_kg', 'campana_id'],
    idCol: 'movimiento_id',
  },
  // Configuración por corral de Terminación — antes vivía en localStorage del navegador
  // (se perdía al limpiar caché o cambiar de dispositivo). Ahora persiste en Sheets,
  // una fila por rodeo_id, con upsert (si ya existe la fila del corral, se actualiza).
  config_corral: {
    sheet: 'Config Corral',
    cols: ['config_id', 'rodeo_id', 'kg_ingreso', 'precio_compra', 'precio_stock', 'peso_objetivo', 'precio_proyectado', 'precio_stock_es_kg', 'fecha_inicio', 'stock_inicial'],
    idCol: 'config_id',
  },
  // Lotes cerrados de Terminación (Historial) — antes vivían en localStorage del
  // navegador, así que no se veían al entrar desde otra PC o si se limpiaba el
  // caché. Ahora persisten en Sheets, igual que Config Corral.
  engorde_lotes: {
    sheet: 'Engorde Lotes',
    // kg_ms_consumidos / conversion_ms / costo_kg_ms: se completan al cerrar el
    // lote con el mismo cálculo de conversión alimenticia que se ve en vivo en
    // la ficha del corral — quedan congelados como registro histórico. Opcionales:
    // quedan vacíos en lotes cerrados antes de esta actualización.
    cols: ['lote_id', 'rodeo_id', 'nombre', 'fecha_apertura', 'fecha_cierre', 'animales', 'kg_ganados', 'gan_diaria', 'costo_alim', 'costo_compra', 'ing_ventas', 'kg_ms_consumidos', 'conversion_ms', 'costo_kg_ms'],
    idCol: 'lote_id',
  },
  tipo_cambio: {
    sheet: 'Tipo Cambio',
    cols: ['tc_id', 'fecha', 'valor', 'fuente'],
    idCol: 'tc_id',
  },
  sueldos: {
    sheet: 'Sueldos',
    // v31 -- 'concepto' (columna K): vacío o "Sueldos" = sueldo; "Honorarios
    // veterinarios" = factura del veterinario (el frontend la muestra aparte).
    cols: ['sueldo_id', 'periodo', 'campo_id', 'monto', 'observacion', 'fecha_carga', 'dist_cria', 'dist_recria', 'dist_engorde', 'dist_estructura', 'concepto'],
    idCol: 'sueldo_id',
  },
  sueldos_dist: {
    sheet: 'Sueldos Distribución',
    cols: ['dist_id', 'campo_id', 'cria', 'recria', 'engorde', 'estructura'],
    idCol: 'dist_id',
  },
  compras_hacienda: {
    sheet: 'Compras Hacienda',
    cols: ['compra_id', 'fecha', 'campana', 'campo_id', 'categoria', 'rodeo_id', 'cantidad', 'precio_cabeza', 'importe_total', 'vendedor', 'observacion', 'fecha_carga', 'campana_id'],
    idCol: 'compra_id',
  },
  precios_valorizacion: {
    sheet: 'Precios Valorización',
    cols: ['precio_id', 'fecha', 'vaca', 'toro', 'torito', 'ternero', 'ternera', 'vaquillona', 'vaquillona_venta', 'novillito', 'novillo', 'vaca_venta', 'ternero_cab', 'ternera_cab', 'vaquillona_cab', 'vaquillona_venta_cab', 'novillito_cab', 'novillo_cab', 'vaca_venta_cab'],
    idCol: 'precio_id',
  },
  precios_internos: {
    sheet: 'Precios Internos',
    cols: ['precio_id', 'fecha_desde', 'precio_ars_kg', 'precio_usd_kg', 'observacion'],
    idCol: 'precio_id',
  },
  pesadas: {
    sheet: 'Pesadas Rodeo',
    cols: ['pesada_id', 'fecha', 'rodeo_id', 'campo_id', 'cantidad', 'peso_prom_kg', 'observacion'],
    idCol: 'pesada_id',
  },
  rodeo_productos: {
    sheet: 'Rodeo_Productos',
    cols: ['rp_id', 'rodeo_id', 'producto_id', 'activo', 'fecha_baja'],
    idCol: 'rp_id',
  },
  campanas: {
    sheet: 'Campañas',
    cols: ['campana_id', 'nombre', 'fecha_inicio', 'fecha_fin', 'descripcion', 'activa'],
    idCol: 'campana_id',
  },
  // v29 -- Importador de Fielddata. Las dos hojas se crean solas la primera
  // vez que se usan (ver asegurarHojaEntidad_), no hace falta crearlas a mano.
  // Equivalencias: texto de Fielddata -> id del sistema. tipo 'rodeo_nota' =
  // nota de un consumo de insumos (ej. "Novillos corral") -> rodeo_id, por campo.
  // OJO: las columnas de fecha NO empiezan con 'fecha' a proposito, porque
  // validarFechasEntrada_ exige formato AAAA-MM-DD en esas y aca se guarda
  // fecha y hora.
  fielddata_equivalencias: {
    sheet: 'Fielddata Equivalencias',
    cols: ['equiv_id', 'tipo', 'campo_id', 'texto', 'destino_id', 'actualizado_el'],
    idCol: 'equiv_id',
  },
  // Huella: una fila por cada fila de Fielddata ya resuelta (grabada,
  // descartada o que ya estaba cargada en el sistema), para no volver a
  // ofrecerla cuando se suben archivos que se superponen.
  fielddata_importados: {
    sheet: 'Fielddata Importados',
    cols: ['imp_id', 'huella', 'campo_id', 'fecha', 'rubro', 'estado', 'entidad', 'registro_id', 'detalle', 'cargado_el'],
    idCol: 'imp_id',
  },
  egresos_recria: {
    sheet: 'Egresos Recría',
    cols: ['egreso_id', 'fecha', 'rodeo_id', 'campo_id', 'destino', 'cant_animales', 'peso_prom_kg', 'observaciones', 'precio_kg_cesion', 'rodeo_destino_id', 'precio_cabeza_cesion', 'campana_id'],
    idCol: 'egreso_id',
  },
  // v33 -- Cierre de campaña: una fila por campaña y actividad (cria / recria /
  // terminacion) con la existencia final guardada rodeo por rodeo (columna
  // "detalle", JSON). La hoja se crea sola la primera vez que se cierra.
  cierres_campana: {
    sheet: 'Cierres Campaña',
    cols: ['cierre_id', 'campana_id', 'actividad', 'fecha_cierre', 'mes_precios', 'cab_total', 'valor_total', 'detalle', 'cerrado_el', 'observaciones'],
    idCol: 'cierre_id',
    autoCrear: true,
  },
  // v34 -- Hectáreas de cada actividad (cria / recria / terminacion) en cada
  // campo y campaña, para los resultados por hectárea y la carga animal.
  // La hoja se crea sola la primera vez que se guarda.
  superficie_actividad: {
    sheet: 'Superficie Actividad',
    cols: ['sup_id', 'campana_id', 'campo_id', 'actividad', 'hectareas', 'observacion'],
    idCol: 'sup_id',
    autoCrear: true,
  },
  // v34 -- Coeficientes de Equivalente Vaca (EV) por categoría, editables.
  ev_coeficientes: {
    sheet: 'Coeficientes EV',
    cols: ['ev_id', 'categoria', 'coef', 'observacion'],
    idCol: 'ev_id',
    autoCrear: true,
  },
};

// ── CRUD GENÉRICO ────────────────────────────────────────────────────────
// Caché de lecturas de hoja DENTRO de una misma ejecución del request.
// getDataRange().getValues() es la operación más cara de Apps Script (I/O real contra
// Sheets). Sin este caché, una sola operación de guardado puede leer la misma hoja
// completa 2-3 veces (una para validar stock, otra para calcular el ID nuevo, etc.).
// Se limpia automáticamente en cada invocación de doGet/doPost porque _sheetReadCache_
// es una variable de módulo que se reinicia con cada ejecución fresca del script.
var _sheetReadCache_ = {};
function getSheetData_(ss, sheetName) {
  if (_sheetReadCache_[sheetName]) return _sheetReadCache_[sheetName];
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Hoja no encontrada: ' + sheetName);
  const range = sheet.getDataRange();
  const values = range.getValues();
  const result = { sheet, values };
  _sheetReadCache_[sheetName] = result;
  return result;
}
// Invalida el caché de una hoja puntual después de escribir en ella (appendRow,
// setValue, deleteRow), para que una lectura posterior dentro del mismo request
// no devuelva datos desactualizados.
const HOJAS_CATALOGO_ = new Set(['Rodeos', 'Campos', 'Compradores', 'Productos', 'Sueldos Distribución', 'Tipo Cambio', 'Precios Valorización', 'Rodeo_Productos']);
function invalidarCacheHoja_(sheetName) {
  delete _sheetReadCache_[sheetName];
  const prefix = sheetName + '::';
  Object.keys(_objReadCache_).forEach(k => { if (k.indexOf(prefix) === 0) delete _objReadCache_[k]; });
  // Si se tocó una hoja que forma parte de getCatalogs(), invalidar también el
  // caché de 30 segundos — para que una edición se vea reflejada al instante,
  // en vez de esperar a que venza el caché.
  if (HOJAS_CATALOGO_.has(sheetName)) {
    try { CacheService.getScriptCache().remove('catalogs_v1'); } catch (err) { /* nada que hacer si falla */ }
  }
}

// ── FECHAS ────────────────────────────────────────────────────────────────
// Todo el sistema compara fechas como texto 'AAAA-MM-DD' (ej: '2026-07-06').
// Si en la planilla queda una fecha tipeada a mano como TEXTO en otro formato
// (ej: '15/3/2025'), esos registros desaparecían de los filtros y cálculos EN
// SILENCIO — ni error ni aviso. Esta función normaliza los formatos comunes
// (D/M/AAAA y AAAA/M/D, con / o -) al formato del sistema; lo que ya está bien
// pasa intacto, y lo irreconocible se devuelve tal cual (no rompe nada).
function normFechaISO_(v) {
  if (typeof v !== 'string') return v;
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; // ya está en el formato del sistema
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/); // D/M/AAAA (formato argentino)
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/); // AAAA/M/D sin ceros
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return v;
}

// Valida y normaliza los campos de fecha de un registro ANTES de guardarlo.
// Si llega una fecha en un formato que no se puede interpretar, se rechaza el
// guardado con un mensaje claro — mejor un error visible al cargar que un
// registro que después no aparece en ningún cálculo.
function validarFechasEntrada_(data) {
  Object.keys(data || {}).forEach(k => {
    if (k !== 'fecha' && k.indexOf('fecha_') !== 0) return;
    const v = data[k];
    if (v === undefined || v === null || v === '' || typeof v !== 'string') return;
    const norm = normFechaISO_(v);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(norm)) {
      throw new Error('La fecha "' + v + '" del campo ' + k + ' no tiene un formato válido. Usá AAAA-MM-DD, por ejemplo: 2026-07-06.');
    }
    data[k] = norm;
  });
}

function rowToObject_(headers, row) {
  const obj = {};
  headers.forEach((h, i) => {
    let v = row[i];
    if (v instanceof Date) {
      v = Utilities.formatDate(v, 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd');
    } else if (h === 'fecha' || h.indexOf('fecha_') === 0) {
      // Fechas tipeadas como texto en otro formato: se normalizan al leer, así
      // los registros que antes quedaban invisibles vuelven a contar.
      v = normFechaISO_(v);
    }
    obj[h] = v;
  });
  return obj;
}

function listEntity(ss, entityName, params) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);
  // OJO: si la hoja todavía no existe en la planilla (ej. una entidad nueva que el
  // usuario todavía no creó, como "Engorde Lotes"), esto NO debe tirar un error
  // fatal — eso rompería TODA la carga inicial de la app (que pide varias
  // entidades juntas), y el navegador lo termina mostrando como si fuera un
  // bloqueo de CORS, sin ninguna pista real de qué pasó. Se devuelve lista
  // vacía en su lugar, igual que hace sheetToObjects_ para el mismo caso.
  if (!ss.getSheetByName(def.sheet)) return [];
  const { values } = getSheetData_(ss, def.sheet);
  const rows = values.slice(1).filter(r => r.some(c => c !== '' && c !== null));
  let result = rows.map(r => rowToObject_(def.cols, r));

  if (params.rodeo_id) {
    result = result.filter(r => String(r.rodeo_id) === String(params.rodeo_id));
  }
  const fechaCol = def.cols.find(h => h === 'fecha' || h === 'fecha_inicio' || h === 'fecha_salida' || h === 'fecha_desde');
  if (fechaCol) {
    result.sort((a, b) => String(b[fechaCol]).localeCompare(String(a[fechaCol])));
  }
  return result;
}

function createEntity(ss, entityName, data, usuario) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);
  validarFechasEntrada_(data);

  if (entityName === 'movimientos' && data.caravana && !data.cantidad) {
    data.cantidad = 1;
  }

  // Validaciones de negocio
  if (entityName === 'movimientos' && data.tipo !== 'Saldo inicial' && data.rodeo_origen_id) {
    const stockOrigen = getStockRodeoAFecha_(ss, data.rodeo_origen_id, data.fecha || todayStr_());
    if (Number(data.cantidad) > stockOrigen) {
      throw new Error('El rodeo de origen tenía ' + stockOrigen + ' animales al ' + (data.fecha || '') + '. No se pueden mover ' + data.cantidad + '.');
    }
  }
  if (entityName === 'tactos' && data.rodeo_id) {
    if (!rodeoTuvoServicio_(ss, data.rodeo_id)) {
      throw new Error('Este rodeo no tiene ningún Servicio registrado. Cargá el servicio antes de tactar.');
    }
    const stock = getStockRodeoAFecha_(ss, data.rodeo_id, data.fecha || todayStr_());
    if (Number(data.total_tacteadas) > stock) {
      throw new Error('El rodeo tenía ' + stock + ' animales al ' + (data.fecha || '') + '. No se pueden tactar ' + data.total_tacteadas + '.');
    }
  }
  if (entityName === 'abortos' && data.rodeo_id) {
    if (!rodeoTuvoServicio_(ss, data.rodeo_id)) {
      throw new Error('Este rodeo no tiene ningún Servicio registrado. No puede haber abortos sin servicio previo.');
    }
  }
  if (entityName === 'ventas' && data.rodeo_id) {
    const stock = getStockRodeoAFecha_(ss, data.rodeo_id, data.fecha_salida || todayStr_());
    if (Number(data.cant_animales) > stock) {
      throw new Error('El rodeo tenía ' + stock + ' animales al ' + (data.fecha_salida || '') + '. No se pueden vender ' + data.cant_animales + '.');
    }
  }
  if (entityName === 'destetes') {
    if (!data.peso_prom_kg || Number(data.peso_prom_kg) <= 0) {
      throw new Error('El peso promedio es obligatorio: se usa para calcular la cesión interna a Recría.');
    }
  }
  if (entityName === 'consumos_insumos' && data.producto_id) {
    if (productoEsPorCampo_(ss, data.producto_id)) {
      if (!data.campo_id) throw new Error('Este producto se guarda por separado en cada campo — falta indicar el campo.');
      const stock = getStockProductoCampo_(ss, data.producto_id, data.campo_id);
      if (Number(data.cantidad) > stock) {
        throw new Error('Stock disponible en ese campo: ' + stock + '. No se puede registrar un consumo de ' + data.cantidad + '.');
      }
    } else {
      const stock = getStockProducto_(ss, data.producto_id);
      if (Number(data.cantidad) > stock) {
        throw new Error('Stock disponible: ' + stock + '. No se puede registrar un consumo de ' + data.cantidad + '.');
      }
    }
  }
  // v24 -- Traslado de insumos entre campos: no dejar mover mas de lo que
  // hay disponible en el campo de origen, ni trasladar a si mismo.
  if (entityName === 'traslados_insumos' && data.producto_id) {
    if (!data.campo_origen_id || !data.campo_destino_id) {
      throw new Error('Falta indicar el campo de origen y el de destino.');
    }
    if (String(data.campo_origen_id) === String(data.campo_destino_id)) {
      throw new Error('El campo de origen y el de destino no pueden ser el mismo.');
    }
    const stockOrigenInsumo = getStockProductoCampo_(ss, data.producto_id, data.campo_origen_id);
    if (Number(data.cantidad) > stockOrigenInsumo) {
      throw new Error('Stock disponible en el campo de origen: ' + stockOrigenInsumo + '. No se pueden trasladar ' + data.cantidad + '.');
    }
  }
  // v25 -- Ajuste de stock (+/-): exige justificacion (para que quede
  // registrado el motivo de la correccion) y el campo si el producto es
  // por campo -- mismo criterio que Compras. No valida stock disponible
  // porque un ajuste puede ser justamente para corregir un stock que el
  // sistema tenia mal calculado.
  if (entityName === 'ajustes_insumos' && data.producto_id) {
    if (!Number(data.cantidad)) {
      throw new Error('La cantidad del ajuste no puede ser 0.');
    }
    if (!data.observaciones) {
      throw new Error('Un ajuste de stock necesita una observación que explique el motivo.');
    }
    if (productoEsPorCampo_(ss, data.producto_id) && !data.campo_id) {
      throw new Error('Este producto se guarda por separado en cada campo — falta indicar a cuál corresponde el ajuste.');
    }
  }
  if (entityName === 'compras_insumos' && data.producto_id) {
    // Si la compra tiene cantidad > 0, es una compra real que suma stock a un campo
    // específico — ahí sí hace falta indicar cuál. Pero si cantidad es 0 (el caso del
    // botón "Actualizar precio" de la pantalla de Insumos, que solo deja registrado
    // el precio vigente desde una fecha, sin mover stock de ningún campo), exigir el
    // campo no tiene sentido: el precio vigente se busca sin distinguir por campo.
    if (productoEsPorCampo_(ss, data.producto_id) && !data.campo_id && Number(data.cantidad) > 0) {
      throw new Error('Este producto se guarda por separado en cada campo — falta indicar a qué campo entra esta compra.');
    }
  }
  if (entityName === 'pariciones' && data.rodeo_id) {
    // v30 -- Se cuentan VACAS, no terneros (una vaca con mellizos es 1 parto),
    // y el mensaje muestra la cuenta completa para poder ver de dónde sale.
    const det = getPrenadasDetalle_(ss, data.rodeo_id, data.fecha);
    const prenadas = det.disponibles;
    const cuenta = ' (tacto ' + det.tacto + (det.fechaTacto ? ' del ' + det.fechaTacto : '') + (det.importadas ? ' + entraron ' + det.importadas : '') + (det.exportadas ? ' − salieron ' + det.exportadas : '') + ' − ya parieron ' + det.paridas + (det.abortos ? ' − abortos ' + det.abortos : '') + ' = ' + prenadas + ')';
    if (!det.tieneTacto) {
      throw new Error('Este rodeo no tiene preñadas confirmadas por tacto. Cargá el tacto antes de registrar la parición.');
    }
    if (prenadas <= 0) {
      throw new Error('Este rodeo no tiene preñadas pendientes de parir' + cuenta + '.');
    }
    const partosParicion = (Number(data.nacidos_vivos) || 0) + (Number(data.nacidos_muertos) || 0) - (Number(data.mellizos) || 0);
    if (partosParicion > prenadas) {
      throw new Error('El rodeo tiene ' + prenadas + ' preñadas pendientes de parir' + cuenta + '. No pueden parir ' + partosParicion + ' vacas.');
    }
  }

  // v33 -- hojas que se crean solas la primera vez (ej. "Cierres Campaña")
  if (def.autoCrear && !ss.getSheetByName(def.sheet)) {
    const nueva = ss.insertSheet(def.sheet);
    nueva.getRange(1, 1, 1, def.cols.length).setValues([def.cols]);
    nueva.getRange('E:E').setNumberFormat('@'); // mes_precios como texto (AAAA-MM)
  }
  const sheet = ss.getSheetByName(def.sheet);
  if (!sheet) throw new Error('Hoja no encontrada: ' + def.sheet);

  // BLOQUEO ANTI-DUPLICADOS (LockService): si dos personas guardaban al mismo
  // tiempo, ambas ejecuciones podían leer el mismo "máximo ID" y crear dos filas
  // con el mismo número — y después, al editar o borrar por ID, se tocaba la fila
  // equivocada. Con el lock, los guardados entran de a uno: la segunda ejecución
  // espera (hasta 10 segundos) a que la primera termine de grabar.
  // Dentro del bloqueo se relee SIEMPRE la columna del ID directo de la hoja (sin
  // usar el caché de este request), porque el caché no ve lo que otra ejecución
  // simultánea acaba de agregar — que es justamente el caso que el lock resuelve.
  // Se lee solo la columna del ID (no toda la hoja), así que sigue siendo liviano.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let newId;
  try {
    let maxId = 0;
    const lastRow = sheet.getLastRow();
    if (lastRow >= 1) {
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      completarEncabezados_(sheet, headers, def); // v37
      const idColIdx2 = headers.indexOf(def.idCol);
      if (idColIdx2 >= 0 && lastRow >= 2) {
        const idVals = sheet.getRange(2, idColIdx2 + 1, lastRow - 1, 1).getValues();
        idVals.forEach(r => {
          const v = Number(r[0]);
          if (!isNaN(v) && v > maxId) maxId = v;
        });
      }
    }
    newId = maxId + 1;
    const row = def.cols.map(c => {
      if (c === def.idCol) return newId;
      return data[c] !== undefined ? data[c] : '';
    });
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  invalidarCacheHoja_(def.sheet);

  // Log
  grabarLog_(ss, usuario, 'cria', 'crear', entityName + ' id=' + newId + ' | ' + JSON.stringify(data));

  return { id: newId, entity: entityName };
}

// v37 -- Si el sistema tiene una columna nueva al final (ej. nro_liquidacion en
// Ventas) y la planilla todavía no tiene su título, se escribe el título en la
// fila 1. Solo agrega títulos que faltan AL FINAL; no toca ni mueve nada.
function completarEncabezados_(sheet, headers, def) {
  try {
    const n = (headers || []).filter((h, i) => i < def.cols.length).length;
    if (n >= def.cols.length) return;
    const faltan = def.cols.slice(n);
    if (faltan.every(c => c)) sheet.getRange(1, n + 1, 1, faltan.length).setValues([faltan]);
  } catch (e) { /* no frena la grabación */ }
}

function updateEntity(ss, entityName, id, data, usuario) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);
  validarFechasEntrada_(data);

  if (entityName === 'destetes' && data.peso_prom_kg !== undefined) {
    if (!data.peso_prom_kg || Number(data.peso_prom_kg) <= 0) {
      throw new Error('El peso promedio es obligatorio: se usa para calcular la cesión interna a Recría.');
    }
  }

  // Al editar una Parición (fecha, rodeo_id, nacidos_vivos o nacidos_muertos),
  // hay que sincronizar el Movimiento (Saldo inicial, nacidos vivos) y la
  // Mortandad (nacidos muertos) que se crearon junto con ella — el mismo
  // problema que ya se había resuelto para el BORRADO (ver deleteEntity) pero
  // que nunca se contempló para la EDICIÓN: hasta ahora, updateEntity no tenía
  // ningún caso especial para 'pariciones', así que cambiar la fecha o la
  // cantidad de una parición dejaba el Movimiento/Mortandad vinculados con los
  // datos viejos para siempre — la causa del descuadre reportado por el
  // usuario. Se ubican por el mismo tag [pid:<id>] que ya usa deleteEntity.
  // Igual que en deleteEntity: si algo de esto falla, se deja registrado en el
  // Log pero NO se bloquea el guardado de la Parición — mejor guardar el dato
  // correcto y dejar evidencia del desajuste, que perder la edición.
  if (entityName === 'pariciones') {
    try {
      const paricionesSync = sheetToObjects_(ss, 'Pariciones', ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion', 'campana_id']);
      const actualPar = paricionesSync.find(p => String(p.paricion_id) === String(id));
      if (!actualPar) throw new Error('No se encontró la Parición con id ' + id);
      const fechaFinal = data.fecha !== undefined ? data.fecha : actualPar.fecha;
      const rodeoIdFinal = data.rodeo_id !== undefined ? data.rodeo_id : actualPar.rodeo_id;
      const nacidosVivosFinal = data.nacidos_vivos !== undefined ? (Number(data.nacidos_vivos) || 0) : (Number(actualPar.nacidos_vivos) || 0);
      const nacidosMuertosFinal = data.nacidos_muertos !== undefined ? (Number(data.nacidos_muertos) || 0) : (Number(actualPar.nacidos_muertos) || 0);
      // v16: si se edita la campaña de la Parición, el Movimiento y la
      // Mortandad vinculados tienen que quedar con la MISMA campaña — si no,
      // la Parición diría una campaña pero la Conciliación de Existencia
      // (que lee la campaña del Movimiento/Mortandad, no de la Parición)
      // seguiría usando la vieja.
      const campanaIdFinal = data.campana_id !== undefined ? data.campana_id : actualPar.campana_id;
      const tagBuscado = '[pid:' + id + ']';
      const rodeosSync = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad']);
      const rodeoMadreSync = rodeosSync.find(r => String(r.rodeo_id) === String(rodeoIdFinal));

      // ── Mortandad (nacidos muertos) ──
      try {
        const mortandadesSync = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
        const mortVinculada = mortandadesSync.find(m => String(m.observacion || '').indexOf(tagBuscado) !== -1);
        if (nacidosMuertosFinal > 0 && rodeoMadreSync) {
          if (mortVinculada) {
            updateEntity(ss, 'mortandad', mortVinculada.mortandad_id, { fecha: fechaFinal, rodeo_id: rodeoIdFinal, cantidad: nacidosMuertosFinal, campana_id: campanaIdFinal }, usuario);
          } else {
            createEntity(ss, 'mortandad', {
              fecha: fechaFinal, rodeo_id: rodeoIdFinal, caravana_ternero: '', cantidad: nacidosMuertosFinal,
              observacion: 'Nacido muerto — parición ' + rodeoMadreSync.nombre + ' ' + tagBuscado,
              campana_id: campanaIdFinal,
            }, usuario);
          }
        } else if (mortVinculada) {
          // nacidos_muertos bajó a 0 en la edición: ya no corresponde el registro.
          deleteEntity(ss, 'mortandad', mortVinculada.mortandad_id, usuario);
        }
      } catch (err) {
        grabarLog_(ss, usuario, 'cria', 'error_cascada_paricion',
          'No se pudo sincronizar Mortandad al editar la parición id=' + id + ': ' + err.message);
      }

      // ── Movimiento (nacidos vivos, Saldo inicial en rodeo de Terneros) ──
      try {
        const movsSync = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
        // v22: el movimiento vinculado puede ser tipo 'Saldo inicial' (Pariciones
        // viejas, antes de v22) o 'Nacimiento' (Pariciones nuevas) -- se acepta
        // cualquiera de los dos, se identifica por el tag, no por el tipo.
        const movVinculado = movsSync.find(m => (m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento') && String(m.observaciones || '').indexOf(tagBuscado) !== -1);
        if (nacidosVivosFinal > 0 && rodeoMadreSync) {
          const nombreTerneros = 'Terneros (' + rodeoMadreSync.nombre + ')';
          let rodeoTerneros = rodeosSync.find(r =>
            r.nombre === nombreTerneros && String(r.campo_id) === String(rodeoMadreSync.campo_id) &&
            normAct_(r.actividad) === 'cria' && r.categoria === 'ternero'
          );
          if (!rodeoTerneros) {
            const nuevoRodeo = createEntity(ss, 'rodeos', {
              nombre: nombreTerneros, campo_id: rodeoMadreSync.campo_id, categoria: 'ternero', actividad: 'Cría', activo: 'TRUE',
            }, usuario);
            rodeoTerneros = { rodeo_id: nuevoRodeo.id };
          }
          if (movVinculado) {
            // Se actualiza también rodeo_destino_id, por si cambió el rodeo de
            // madres (poco común, pero si pasa, los terneros tienen que moverse
            // al rodeo de terneros del nuevo rodeo madre, no quedar en el viejo).
            updateEntity(ss, 'movimientos', movVinculado.movimiento_id, {
              fecha: fechaFinal, campo_destino_id: rodeoMadreSync.campo_id, rodeo_destino_id: rodeoTerneros.rodeo_id, cantidad: nacidosVivosFinal, campana_id: campanaIdFinal,
            }, usuario);
          } else {
            createEntity(ss, 'movimientos', {
              tipo: 'Nacimiento', fecha: fechaFinal, campo_destino_id: rodeoMadreSync.campo_id, rodeo_destino_id: rodeoTerneros.rodeo_id,
              cantidad: nacidosVivosFinal, precio_cabeza: 0, observaciones: 'Nacimiento — parición ' + rodeoMadreSync.nombre + ' ' + tagBuscado, peso_prom_kg: '',
              campana_id: campanaIdFinal,
            }, usuario);
          }
        } else if (movVinculado) {
          // nacidos_vivos bajó a 0 en la edición: ya no corresponde el movimiento.
          deleteEntity(ss, 'movimientos', movVinculado.movimiento_id, usuario);
        }
      } catch (err) {
        grabarLog_(ss, usuario, 'cria', 'error_cascada_paricion',
          'No se pudo sincronizar Movimiento al editar la parición id=' + id + ': ' + err.message);
      }
    } catch (err) {
      grabarLog_(ss, usuario, 'cria', 'error_cascada_paricion',
        'Error general sincronizando la parición id=' + id + ': ' + err.message);
    }
  }

  // Validaciones de stock — se excluye el propio registro que se está editando
  // del cálculo, para no comparar contra sí mismo.
  // OPTIMIZACIÓN: si solo se están editando campos que no afectan el stock
  // (precio_cabeza, precio_kg, peso_prom_kg, observaciones, campana, etc.),
  // salteamos la validación por completo — ahorra 1-3 seg de lectura de Sheets.
  // FIX v14: 'campana_id' faltaba en los dos sets — Movimientos ni siquiera tiene
  // columna 'campana' (solo 'campana_id'; el 'campana' que estaba acá era un resto
  // copiado del patrón de Ventas y no correspondía a ninguna columna real), y Ventas
  // sí tiene ambas ('campana' el nombre, 'campana_id' el id) pero solo 'campana'
  // estaba en el set. Resultado: al editar SOLO la campaña de una Venta o un
  // Movimiento (típicamente para corregir una mal imputada), 'campana_id' hacía que
  // soloMetadata diera false, disparando la validación completa de stock como si se
  // estuviera cambiando la cantidad — y esa validación podía rechazar el guardado
  // con un error de stock insuficiente, aunque la cantidad no se había tocado.
  const CAMPOS_NO_AFECTAN_STOCK_MOV = new Set(['precio_cabeza','precio_kg','peso_prom_kg','observaciones','campana_id']);
  // v37 -- los datos de la liquidación tampoco cambian el stock (antes cada liquidación volvía a controlar stock)
  const CAMPOS_NO_AFECTAN_STOCK_VTA = new Set(['precio_pactado','peso_campo_kg','importe_liq','comprador','observaciones','campana','campana_id','tipo_venta',
    'estado','kg_vivos_frigorifico','rinde_pct','precio_proporcional_kg','tipo_liquidacion','kg_liquidados','precio_liq','nro_liquidacion',
    'bonif_kg','bonif_base','bonif_total','nro_ajuste']); // v38, v39

  if (entityName === 'movimientos') {
    const soloMetadata = Object.keys(data).every(k => CAMPOS_NO_AFECTAN_STOCK_MOV.has(k));
    if (!soloMetadata) {
      const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
      const actual = movs.find(m => String(m.movimiento_id) === String(id));
      const tipoFinal = data.tipo !== undefined ? data.tipo : (actual ? actual.tipo : null);
      const rodeoOrigenFinal = data.rodeo_origen_id !== undefined ? data.rodeo_origen_id : (actual ? actual.rodeo_origen_id : null);
      const fechaFinal = data.fecha !== undefined ? data.fecha : (actual ? actual.fecha : todayStr_());
      if (tipoFinal !== 'Saldo inicial' && rodeoOrigenFinal) {
        const cantFinal = data.cantidad !== undefined ? data.cantidad : (actual ? actual.cantidad : 0);
        const stockOrigen = getStockRodeoAFecha_(ss, rodeoOrigenFinal, fechaFinal, 'movimientos', id);
        if (Number(cantFinal) > stockOrigen) {
          throw new Error('El rodeo de origen tenía ' + stockOrigen + ' animales al ' + fechaFinal + ' (sin contar este movimiento). No se pueden mover ' + cantFinal + '.');
        }
      }
    }
  }
  if (entityName === 'ventas') {
    const soloMetadata = Object.keys(data).every(k => CAMPOS_NO_AFECTAN_STOCK_VTA.has(k));
    if (!soloMetadata) {
      const ventas = sheetToObjects_(ss, 'Ventas', VENTAS_COLS);
      const actual = ventas.find(v => String(v.venta_id) === String(id));
      const rodeoFinal = data.rodeo_id !== undefined ? data.rodeo_id : (actual ? actual.rodeo_id : null);
      const fechaFinal = data.fecha_salida !== undefined ? data.fecha_salida : (actual ? actual.fecha_salida : todayStr_());
      if (rodeoFinal) {
        const cantFinal = data.cant_animales !== undefined ? data.cant_animales : (actual ? actual.cant_animales : 0);
        const stock = getStockRodeoAFecha_(ss, rodeoFinal, fechaFinal, 'ventas', id);
        if (Number(cantFinal) > stock) {
          throw new Error('El rodeo tenía ' + stock + ' animales al ' + fechaFinal + ' (sin contar esta venta). No se pueden vender ' + cantFinal + '.');
        }
      }
    }
  }

  const { sheet, values } = getSheetData_(ss, def.sheet);
  const headers = values[0];
  const idColIdx = headers.indexOf(def.idCol);
  if (idColIdx === -1) throw new Error('Columna ID no encontrada: ' + def.idCol);
  completarEncabezados_(sheet, headers, def); // v37

  // v27: mismo resguardo que deleteEntity — si el id está repetido, editar "por
  // id" modificaría la primera fila que coincida, no necesariamente la elegida.
  const filasConEseIdUpd = [];
  for (let k = 1; k < values.length; k++) {
    if (String(values[k][idColIdx]) === String(id)) filasConEseIdUpd.push(k + 1);
  }
  if (filasConEseIdUpd.length > 1) {
    throw new Error('El id ' + id + ' está REPETIDO en la hoja ' + def.sheet + ' (filas ' + filasConEseIdUpd.join(', ') +
      '). No se editó nada para no modificar otra fila por error. Corregí los ids repetidos (función revisarIdsDuplicados) y volvé a intentar.');
  }
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][idColIdx]) === String(id)) {
      // OPTIMIZACIÓN: antes se hacía un sheet.getRange(...).setValue(...) POR CADA
      // campo modificado — si editabas 4 campos, eran 4 llamadas a Sheets. Ahora se
      // arma la fila completa a partir de lo ya leído (values[i], que además ya está
      // en caché) y se escribe TODA la fila en una sola llamada a setValues(). Mismo
      // resultado, pero un solo viaje a Sheets en vez de uno por columna.
      const filaActualizada = values[i].slice(0, def.cols.length);
      // Si la hoja física tiene MENOS columnas que la definición (ej: se agregó
      // una columna nueva al sistema y la planilla todavía no la tiene), se
      // completa la fila con vacíos — sin esto, setValues fallaría por ancho.
      while (filaActualizada.length < def.cols.length) filaActualizada.push('');
      def.cols.forEach((c, colIdx) => {
        if (c === def.idCol) return;
        if (data[c] !== undefined) filaActualizada[colIdx] = data[c];
      });
      sheet.getRange(i + 1, 1, 1, def.cols.length).setValues([filaActualizada]);
      invalidarCacheHoja_(def.sheet);
      grabarLog_(ss, usuario, 'cria', 'editar', entityName + ' id=' + id + ' | ' + JSON.stringify(data));
      return { id, entity: entityName, updated: true };
    }
  }
  throw new Error('No se encontró ' + entityName + ' con id ' + id);
}

// Upsert de configuración por corral: si ya existe una fila para ese rodeo_id,
// la actualiza (mergeando solo los campos enviados, sin pisar los que no vinieron).
// Si no existe, crea una fila nueva. Garantiza una única fila por corral.
function saveConfigCorral_(ss, rodeoId, data, usuario) {
  if (!rodeoId) throw new Error('Falta rodeo_id para guardar la configuración del corral.');
  const def = ENTITIES.config_corral;
  const sheet = ss.getSheetByName(def.sheet);
  if (!sheet) throw new Error('Hoja no encontrada: ' + def.sheet + '. Creala con los encabezados: ' + def.cols.join(', '));

  const { values } = getSheetData_(ss, def.sheet);
  const headers = values[0];
  const rodeoColIdx = headers.indexOf('rodeo_id');
  const idColIdx = headers.indexOf(def.idCol);

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][rodeoColIdx]) === String(rodeoId)) {
      // Ya existe: actualizar solo los campos enviados (merge, no pisa el resto).
      // OPTIMIZACIÓN: mismo patrón que updateEntity — antes se hacía un setValue
      // POR CADA campo enviado (un viaje a Sheets por campo). Ahora se arma la
      // fila completa a partir de lo ya leído y se escribe TODA la fila en una
      // sola llamada a setValues(). Mismo resultado, un solo viaje a Sheets.
      const filaActualizada = values[i].slice(0, def.cols.length);
      while (filaActualizada.length < def.cols.length) filaActualizada.push('');
      def.cols.forEach((c, colIdx) => {
        if (c === def.idCol || c === 'rodeo_id') return;
        if (data[c] !== undefined) filaActualizada[colIdx] = data[c];
      });
      sheet.getRange(i + 1, 1, 1, def.cols.length).setValues([filaActualizada]);
      invalidarCacheHoja_(def.sheet);
      grabarLog_(ss, usuario, 'cria', 'editar', 'config_corral rodeo_id=' + rodeoId + ' | ' + JSON.stringify(data));
      return { rodeo_id: rodeoId, entity: 'config_corral', updated: true };
    }
  }

  // No existe: crear fila nueva
  let maxId = 0;
  if (idColIdx >= 0) {
    values.slice(1).forEach(r => { const v = Number(r[idColIdx]); if (!isNaN(v) && v > maxId) maxId = v; });
  }
  const newId = maxId + 1;
  const row = def.cols.map(c => {
    if (c === def.idCol) return newId;
    if (c === 'rodeo_id') return rodeoId;
    return data[c] !== undefined ? data[c] : '';
  });
  sheet.appendRow(row);
  invalidarCacheHoja_(def.sheet);
  grabarLog_(ss, usuario, 'cria', 'crear', 'config_corral rodeo_id=' + rodeoId + ' | ' + JSON.stringify(data));
  return { rodeo_id: rodeoId, entity: 'config_corral', created: true };
}

// Marca una campaña como activa y desmarca todas las demás — garantiza que solo
// haya UNA campaña activa a la vez, que es la que se usa para precargar el campo
// "Campaña" en Ventas y Compras de Hacienda.
function marcarCampanaActiva_(ss, campanaId, usuario) {
  if (!campanaId) throw new Error('Falta el id de la campaña.');
  const def = ENTITIES.campanas;
  const sheet = ss.getSheetByName(def.sheet);
  if (!sheet) throw new Error('Hoja no encontrada: ' + def.sheet);

  const { values } = getSheetData_(ss, def.sheet);
  const headers = values[0];
  const idColIdx = headers.indexOf(def.idCol);
  const activaColIdx = headers.indexOf('activa');
  if (activaColIdx === -1) throw new Error('Falta la columna "activa" en la hoja Campañas.');

  // OPTIMIZACIÓN: antes se hacía un setValue POR CADA campaña (un viaje a Sheets
  // por fila). Ahora se arma la columna "activa" completa en memoria y se escribe
  // en UNA sola llamada a setValues(). Además, ahora se valida que la campaña
  // exista ANTES de escribir — antes, si el id no existía, ya se habían pisado
  // todas las filas con FALSE y recién después saltaba el error.
  let encontrada = false;
  const nuevaColumnaActiva = [];
  for (let i = 1; i < values.length; i++) {
    const filaVacia = !values[i].some(c => c !== '' && c !== null);
    if (filaVacia) {
      // Fila en blanco en el medio de la hoja: se deja tal cual, sin escribirle nada.
      nuevaColumnaActiva.push([values[i][activaColIdx]]);
      continue;
    }
    const esEsta = String(values[i][idColIdx]) === String(campanaId);
    nuevaColumnaActiva.push([esEsta ? 'TRUE' : 'FALSE']);
    if (esEsta) encontrada = true;
  }
  if (!encontrada) throw new Error('No se encontró la campaña con id ' + campanaId);
  if (nuevaColumnaActiva.length) {
    sheet.getRange(2, activaColIdx + 1, nuevaColumnaActiva.length, 1).setValues(nuevaColumnaActiva);
  }

  invalidarCacheHoja_(def.sheet);
  grabarLog_(ss, usuario, 'cria', 'editar', 'campana_activa id=' + campanaId);
  return { campana_id: campanaId, activada: true };
}

// Qué columna de fecha usa cada entidad para proponer la campaña por fecha —
// la mayoría usa 'fecha', pero Ventas usa 'fecha_salida'. Solo entidades que
// ya tienen columna campana_id en su definición (ver ENTITIES más arriba).
const FECHA_COL_POR_ENTIDAD_CAMPANA_ = {
  movimientos: 'fecha', ventas: 'fecha_salida', mortandad: 'fecha', pariciones: 'fecha',
  abortos: 'fecha', tactos: 'fecha', destetes: 'fecha', consumos_insumos: 'fecha', compras_hacienda: 'fecha', egresos_recria: 'fecha',
};

// Confirma en bloque la campaña de TODOS los registros de una entidad que
// TODAVÍA NO la tienen cargada, proponiéndola por fecha contra el catálogo
// de Campañas — el mismo criterio que ya usa cada formulario para "proponer"
// la campaña al elegir la fecha, pero acá se calcula y escribe para todos los
// registros existentes en UNA sola operación de Sheets, en vez de una edición
// manual por registro (que con miles de registros se vuelve impracticable).
//
// Reglas de seguridad, para que este botón nunca pueda arruinar algo ya
// cargado a mano:
// - NUNCA toca un registro que YA tenga campana_id cargado, sea cual sea su
//   valor — ni para "corregirlo". Si algo quedó mal, se corrige a mano como
//   cualquier otra edición, igual que hoy.
// - Si la fecha de un registro no cae dentro de NINGUNA campaña del catálogo
//   (fuera del rango fecha_inicio/fecha_fin de todas las campañas cargadas),
//   ese registro se deja SIN TOCAR — no se inventa ninguna campaña. Se cuenta
//   aparte en el resultado para poder revisarlo (puede ser una fecha mal
//   tipeada, o que falte cargar una campaña vieja en el catálogo).
// - Es repetible sin riesgo: correrlo dos veces seguidas no cambia nada la
//   segunda vez, porque ya no quedan registros con campana_id vacío.
function confirmarCampanasPorFecha_(ss, entityName, usuario) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);
  const fechaCol = FECHA_COL_POR_ENTIDAD_CAMPANA_[entityName];
  if (!fechaCol) throw new Error('Esta entidad no tiene configurado un campo de fecha para confirmar campaña: ' + entityName);
  if (def.cols.indexOf('campana_id') === -1) throw new Error('Esta entidad todavía no tiene columna de campaña: ' + entityName);

  const sheet = ss.getSheetByName(def.sheet);
  if (!sheet) throw new Error('Hoja no encontrada: ' + def.sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { entity: entityName, total: 0, confirmadas: 0, yaTenian: 0, sinCampanaCoincidente: 0 };

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idxCampana = headers.indexOf('campana_id');
  const idxFecha = headers.indexOf(fechaCol);
  if (idxCampana === -1) throw new Error('La hoja "' + def.sheet + '" todavía no tiene la columna campana_id — agregala primero (encabezado exacto: campana_id).');
  if (idxFecha === -1) throw new Error('La hoja "' + def.sheet + '" no tiene la columna de fecha esperada: ' + fechaCol);

  const campanas = sheetToObjects_(ss, 'Campañas', ['campana_id', 'nombre', 'fecha_inicio', 'fecha_fin', 'descripcion', 'activa']);
  const campanaDeFecha_ = (fecha) => {
    const f = normFechaISO_(String(fecha || ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return null;
    return campanas.find(c => {
      if (!c.fecha_inicio) return false;
      if (f < String(c.fecha_inicio)) return false;
      if (c.fecha_fin && f > String(c.fecha_fin)) return false;
      return true;
    }) || null;
  };

  const numRows = lastRow - 1;
  const values = sheet.getRange(2, 1, numRows, sheet.getLastColumn()).getValues();
  const nuevaColumnaCampana = [];
  let confirmadas = 0, yaTenian = 0, sinCampanaCoincidente = 0, filasVacias = 0;
  values.forEach(row => {
    const filaVacia = !row.some(c => c !== '' && c !== null);
    if (filaVacia) { nuevaColumnaCampana.push([row[idxCampana]]); filasVacias++; return; }
    const campanaActual = row[idxCampana];
    if (campanaActual !== '' && campanaActual !== null && campanaActual !== undefined) {
      nuevaColumnaCampana.push([campanaActual]);
      yaTenian++;
      return;
    }
    const camp = campanaDeFecha_(row[idxFecha]);
    if (camp) {
      nuevaColumnaCampana.push([camp.campana_id]);
      confirmadas++;
    } else {
      nuevaColumnaCampana.push([campanaActual]); // se deja vacío tal cual — no se inventa nada
      sinCampanaCoincidente++;
    }
  });

  if (nuevaColumnaCampana.length) {
    sheet.getRange(2, idxCampana + 1, nuevaColumnaCampana.length, 1).setValues(nuevaColumnaCampana);
  }
  invalidarCacheHoja_(def.sheet);
  grabarLog_(ss, usuario, 'cria', 'confirmar_campanas_bloque',
    entityName + ' — confirmadas: ' + confirmadas + ', ya tenían: ' + yaTenian + ', sin campaña coincidente: ' + sinCampanaCoincidente);

  return {
    entity: entityName,
    total: numRows - filasVacias,
    confirmadas: confirmadas,
    yaTenian: yaTenian,
    sinCampanaCoincidente: sinCampanaCoincidente,
  };
}

function deleteEntity(ss, entityName, id, usuario) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);

  // Al borrar una Parición, también hay que borrar:
  // (a) el Movimiento (Saldo inicial) de los terneros nacidos VIVOS, y
  // (b) el registro de Mortandad de los nacidos MUERTOS (si los hubo) —
  // ambos se crean automáticamente junto con la parición y están tageados
  // con el mismo [pid:<id>], así que se buscan y borran igual.
  // No hay una columna que vincule directamente la parición con estos
  // registros, así que se busca por el tag en observaciones/observacion.
  // Si por algún motivo no se encuentra coincidencia, se sigue borrando la
  // parición igual — mejor no borrar de más algo que quizás no corresponda.
  if (entityName === 'pariciones') {
    const tagBuscado = '[pid:' + id + ']';
    // OJO — antes, si esto fallaba (por el motivo que fuera: la hoja bloqueada
    // por otra edición simultánea, un error transitorio de Sheets, etc.), el
    // catch lo tragaba en silencio sin dejar ningún rastro — la parición se
    // borraba igual, pero el Movimiento/Mortandad vinculado quedaba huérfano
    // sin que nadie se enterara hasta notar el descuadre en el stock, mucho
    // después. Ahora, si falla, queda registrado en el Log con el motivo —
    // sigue sin bloquear el borrado de la parición (eso está bien, no hay que
    // impedirlo), pero al menos deja evidencia de que algo no se borró.
    try {
      const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
      // v22: acepta 'Saldo inicial' (Pariciones viejas) o 'Nacimiento' (nuevas).
      const movCoincide = movs.find(m =>
        (m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento') &&
        String(m.observaciones || '').indexOf(tagBuscado) !== -1
      );
      if (movCoincide) {
        deleteEntity(ss, 'movimientos', movCoincide.movimiento_id, usuario);
      }
    } catch (err) {
      grabarLog_(ss, usuario, 'cria', 'error_cascada_paricion',
        'No se pudo borrar el Movimiento vinculado a la parición id=' + id + ' (tag ' + tagBuscado + '): ' + err.message);
    }
    try {
      const mortandades = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
      const mortCoincide = mortandades.find(m => String(m.observacion || '').indexOf(tagBuscado) !== -1);
      if (mortCoincide) {
        deleteEntity(ss, 'mortandad', mortCoincide.mortandad_id, usuario);
      }
    } catch (err) {
      grabarLog_(ss, usuario, 'cria', 'error_cascada_paricion',
        'No se pudo borrar la Mortandad vinculada a la parición id=' + id + ' (tag ' + tagBuscado + '): ' + err.message);
    }
  }

  const sheet = ss.getSheetByName(def.sheet);
  if (!sheet) throw new Error('Hoja no encontrada: ' + def.sheet);

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('No se encontró ' + entityName + ' con id ' + id);

  // OPTIMIZACIÓN: para ubicar la fila a borrar solo hace falta la columna del ID,
  // no toda la hoja. getSheetData_/getDataRange() trae TODAS las columnas y filas
  // (en Movimientos o Ventas eso es bastante), aunque acá se use solo una columna
  // para comparar el id. Leemos nada más los encabezados (para ubicar la columna
  // por nombre, igual que antes) y esa única columna de valores.
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idColIdx = headers.indexOf(def.idCol);
  if (idColIdx === -1) throw new Error('Columna ID no encontrada: ' + def.idCol);

  const idValues = sheet.getRange(2, idColIdx + 1, lastRow - 1, 1).getValues();
  // v27: si el MISMO id aparece en más de una fila, borrar "por id" elimina la
  // primera que encuentre — que puede no ser la que se eligió en pantalla (caso
  // real: 3 filas con movimiento_id=54; cada borrado se llevó una fila distinta
  // y, de paso, dos movimientos que nadie quería borrar). Ahora se frena con un
  // error claro antes de tocar nada.
  const filasConEseId = [];
  for (let k = 0; k < idValues.length; k++) {
    if (String(idValues[k][0]) === String(id)) filasConEseId.push(k + 2);
  }
  if (filasConEseId.length > 1) {
    throw new Error('El id ' + id + ' está REPETIDO en la hoja ' + def.sheet + ' (filas ' + filasConEseId.join(', ') +
      '). No se borró nada para no eliminar otra fila por error. Corregí los ids repetidos (función revisarIdsDuplicados) y volvé a intentar.');
  }
  for (let i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      invalidarCacheHoja_(def.sheet);
      grabarLog_(ss, usuario, 'cria', 'eliminar', entityName + ' id=' + id);
      return { id, entity: entityName, deleted: true };
    }
  }
  throw new Error('No se encontró ' + entityName + ' con id ' + id);
}

// ── CATÁLOGOS ──────────────────────────────────────────────────────────────
// OPTIMIZACIÓN: antes, getCatalogs hacía 8 lecturas SEPARADAS a Sheets (una por hoja),
// cada una con su propio ida-y-vuelta interno — y esto se ejecuta en CADA carga de la
// app. Ahora, 6 de esas 8 hojas (las que no tienen ninguna columna de fecha) se
// piden juntas en UNA sola llamada al servicio avanzado de Sheets (Sheets API).
// Tipo Cambio y Precios Valorización quedan afuera del batching a propósito: con
// UNFORMATTED_VALUE el servicio avanzado devuelve las fechas como número de serie
// en vez de texto 'yyyy-MM-dd', y todo el sistema depende de que las fechas sean
// texto — así que esas dos siguen leyéndose como siempre, sin tocar su manejo de
// fechas. Si el servicio avanzado no está habilitado o falla por cualquier motivo,
// cae automáticamente al método original hoja por hoja — getCatalogs nunca debe
// romperse por esto.
function getCatalogs(ss) {
  // OPTIMIZACIÓN SEGURA: se cachea el resultado por 30 segundos usando CacheService
  // (un servicio base de Apps Script, siempre disponible, no requiere activar nada
  // — a diferencia del servicio avanzado de Sheets que causó el problema de antes).
  // Si dos personas entran a la app casi al mismo tiempo, o si recargás la página
  // varias veces seguidas, la segunda vez sale del caché al instante en vez de
  // volver a leer las 8 hojas. Si por cualquier motivo el caché falla (tamaño,
  // cuota), sigue funcionando igual, solo que sin el atajo.
  const CATALOGS_CACHE_KEY_ = 'catalogs_v1';
  const CATALOGS_CACHE_TTL_SEC_ = 30;
  try {
    const cached = CacheService.getScriptCache().get(CATALOGS_CACHE_KEY_);
    if (cached) return JSON.parse(cached);
  } catch (err) { /* si falla la lectura del caché, seguimos sin él */ }

  const specsBatch = [
    { key: 'rodeos',        sheet: 'Rodeos',                cols: ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad'] },
    { key: 'campos',        sheet: 'Campos',                cols: ['campo_id', 'nombre', 'tipo', 'superficie_ha'] },
    { key: 'compradores',   sheet: 'Compradores',           cols: ['comprador_id', 'nombre', 'tipo'] },
    { key: 'productos',     sheet: 'Productos',             cols: ['producto_id', 'nombre', 'categoria', 'unidad', 'activo', 'por_campo', 'materia_seca_pct', 'produccion_propia'] }, // v41
    { key: 'sueldos_dist',  sheet: 'Sueldos Distribución',  cols: ['dist_id', 'campo_id', 'cria', 'recria', 'engorde', 'estructura'] },
    { key: 'rodeo_productos', sheet: 'Rodeo_Productos',     cols: ['rp_id', 'rodeo_id', 'producto_id', 'activo', 'fecha_baja'] },
  ];

  let batched = null;
  // DESACTIVADO TEMPORALMENTE (emergencia): la app se quedó trabada en "Cargando
  // catálogos" justo después de activarse el servicio avanzado de Sheets por
  // primera vez. Aunque este bloque tiene try/catch, sospecho que el servicio
  // recién activado puede no estar bien conectado a un proyecto de Google Cloud
  // todavía, y la llamada podría quedar esperando en vez de fallar rápido (algo
  // que un try/catch no ataja si nunca llega a lanzar el error). Se fuerza acá
  // el método de siempre (hoja por hoja) hasta confirmar que el otro es seguro.
  /*
  try {
    if (typeof Sheets !== 'undefined' && Sheets.Spreadsheets && Sheets.Spreadsheets.Values) {
      const resp = Sheets.Spreadsheets.Values.batchGet(ss.getId(), {
        ranges: specsBatch.map(s => s.sheet),
        valueRenderOption: 'UNFORMATTED_VALUE',
      });
      batched = {};
      specsBatch.forEach((spec, i) => {
        const values = (resp.valueRanges[i] && resp.valueRanges[i].values) || [];
        batched[spec.key] = sheetValuesToObjects_(values, spec.cols);
      });
    }
  } catch (err) {
    batched = null; // cualquier problema -> fallback silencioso, no interrumpe la carga
  }
  */

  if (batched) {
    const resultadoBatched = Object.assign(batched, {
      tipo_cambio: sheetToObjects_(ss, 'Tipo Cambio', ['tc_id', 'fecha', 'valor', 'fuente']),
      precios_valorizacion: sheetToObjects_(ss, 'Precios Valorización', ['precio_id', 'fecha', 'vaca', 'toro', 'torito', 'ternero', 'ternera', 'vaquillona', 'vaquillona_venta', 'novillito', 'novillo', 'vaca_venta', 'ternero_cab', 'ternera_cab', 'vaquillona_cab', 'vaquillona_venta_cab', 'novillito_cab', 'novillo_cab', 'vaca_venta_cab']),
    });
    try {
      CacheService.getScriptCache().put(CATALOGS_CACHE_KEY_, JSON.stringify(resultadoBatched), CATALOGS_CACHE_TTL_SEC_);
    } catch (err) { /* si el resultado no entra en el caché, no pasa nada */ }
    return resultadoBatched;
  }

  // Fallback: comportamiento original, hoja por hoja (idéntico a como estaba antes)
  const rodeos = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad']);
  // FIX: estas dos líneas se habían quedado con las columnas VIEJAS de antes de
  // agregar superficie_ha y materia_seca_pct — como este es el único camino que
  // corre de verdad hoy (el bloque de arriba con Sheets.Spreadsheets está
  // desactivado a propósito), S.catalogs.campos/productos en el navegador NUNCA
  // tenían esos dos campos, aunque la hoja y el resto del sistema sí los tuvieran
  // bien cargados. Por eso la Conversión (MS) y el Margen Bruto/ha no funcionaban
  // pese a que los datos estaban correctamente guardados en Productos y Campos.
  const campos = sheetToObjects_(ss, 'Campos', ['campo_id', 'nombre', 'tipo', 'superficie_ha']);
  const compradores = sheetToObjects_(ss, 'Compradores', ['comprador_id', 'nombre', 'tipo']);
  const productos = sheetToObjects_(ss, 'Productos', ['producto_id', 'nombre', 'categoria', 'unidad', 'activo', 'por_campo', 'materia_seca_pct', 'produccion_propia']); // v41
  const sueldos_dist = sheetToObjects_(ss, 'Sueldos Distribución', ['dist_id', 'campo_id', 'cria', 'recria', 'engorde', 'estructura']);
  const tipo_cambio = sheetToObjects_(ss, 'Tipo Cambio', ['tc_id', 'fecha', 'valor', 'fuente']);
  const precios_valorizacion = sheetToObjects_(ss, 'Precios Valorización', ['precio_id', 'fecha', 'vaca', 'toro', 'torito', 'ternero', 'ternera', 'vaquillona', 'vaquillona_venta', 'novillito', 'novillo', 'vaca_venta', 'ternero_cab', 'ternera_cab', 'vaquillona_cab', 'vaquillona_venta_cab', 'novillito_cab', 'novillo_cab', 'vaca_venta_cab']);
  const rodeo_productos = sheetToObjects_(ss, 'Rodeo_Productos', ['rp_id', 'rodeo_id', 'producto_id', 'activo', 'fecha_baja']);
  const resultadoCatalogs = { rodeos, campos, compradores, productos, sueldos_dist, precios_valorizacion, tipo_cambio, rodeo_productos };
  try {
    CacheService.getScriptCache().put(CATALOGS_CACHE_KEY_, JSON.stringify(resultadoCatalogs), CATALOGS_CACHE_TTL_SEC_);
  } catch (err) { /* si el resultado no entra en el caché (tamaño/cuota), no pasa nada */ }
  return resultadoCatalogs;
}

// OPTIMIZACIÓN: al entrar a la app, el frontend pedía 16 entidades sueltas (movimientos,
// ventas, consumos_insumos, compras_insumos, pesadas, sueldos, mortandad, abortos,
// destetes, pariciones, egresos_recria, precios_internos, campanas, rodeo_productos,
// config_corral, engorde_lotes) MÁS resumenRecria, todas EN PARALELO — Apps Script
// tiene un límite de ejecuciones simultáneas por script, así que buena parte de esos
// 17 pedidos terminaban haciendo fila en vez de correr todos a la vez, sumando varios
// segundos de más a la carga inicial. Acá se traen todas juntas, en una sola llamada.
// Cada entidad se envuelve en su propio try/catch — si una falla (ej. una hoja que
// todavía no existe), las demás igual se devuelven bien, sin que se caiga todo el bundle.
function getInitBundle(ss) {
  const ENTIDADES_INIT = [
    'movimientos', 'ventas', 'pesadas', 'sueldos',
    'mortandad', 'abortos', 'destetes', 'pariciones', 'egresos_recria', 'precios_internos',
    'campanas', 'rodeo_productos', 'config_corral', 'engorde_lotes',
    'cierres_campana', // v33
  ];
  const result = {};
  ENTIDADES_INIT.forEach(entityName => {
    try {
      result[entityName] = listEntity(ss, entityName, {});
    } catch (err) {
      result[entityName] = [];
    }
  });
  try {
    result.resumenRecria = getResumenRecria(ss, {});
  } catch (err) {
    result.resumenRecria = null;
  }
  return result;
}

// Convierte una matriz de valores traída por el servicio avanzado de Sheets en objetos,
// con el MISMO criterio posicional que rowToObject_ (cols[i] describe la columna i,
// sin mirar los encabezados reales de la hoja — igual que en todo el resto del sistema).
// A diferencia de rowToObject_, no hace falta manejar Date: con UNFORMATTED_VALUE estas
// 6 hojas (sin columnas de fecha) devuelven texto/número/booleano tal cual, igual que
// SpreadsheetApp. Tolera filas más cortas que el encabezado (el servicio avanzado recorta
// las celdas vacías del final de cada fila).
function sheetValuesToObjects_(values, cols) {
  if (!values || values.length < 2) return [];
  const rows = values.slice(1).filter(r => r.some(c => c !== '' && c !== null && c !== undefined));
  return rows.map(r => {
    const obj = {};
    cols.forEach((c, i) => { obj[c] = r[i] !== undefined ? r[i] : ''; });
    return obj;
  });
}

// Caché de OBJETOS ya mapeados (fila→objeto), además del caché de valores crudos.
// getStockRodeoAFecha_, updateEntity, getResumenRecria, getMargenBrutoCria, etc. suelen
// pedir la misma hoja con las mismas columnas varias veces dentro de un mismo request
// (ej. 2-3 validaciones de stock seguidas). Sin este caché, cada llamada vuelve a mapear
// TODAS las filas de nuevo aunque los valores crudos ya estén en _sheetReadCache_.
var _objReadCache_ = {};
function sheetToObjects_(ss, sheetName, headers) {
  const cacheKey = sheetName + '::' + headers.join(',');
  if (_objReadCache_[cacheKey]) return _objReadCache_[cacheKey];

  let values;
  if (_sheetReadCache_[sheetName]) {
    values = _sheetReadCache_[sheetName].values;
  } else {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return [];
    values = sheet.getDataRange().getValues();
    _sheetReadCache_[sheetName] = { sheet, values };
  }
  const rows = values.slice(1).filter(r => r.some(c => c !== '' && c !== null));
  const result = rows.map(r => rowToObject_(headers, r));
  _objReadCache_[cacheKey] = result;
  return result;
}

// ── KPIs ──────────────────────────────────────────────────────────────────
function getKpis(ss, params) {
  const datos = {
    tactos: sheetToObjects_(ss, 'Tactos', ['tacto_id', 'fecha', 'rodeo_id', 'tipo_tacto', 'total_tacteadas', 'prenadas', 'vacias', 'observacion']),
    pariciones: sheetToObjects_(ss, 'Pariciones', ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion']),
    destetes: sheetToObjects_(ss, 'Destetes', ['destete_id', 'fecha', 'rodeo_id', 'machos', 'hembras', 'total', 'peso_prom_kg', 'observacion']),
    abortos: sheetToObjects_(ss, 'Abortos', ['aborto_id', 'fecha', 'rodeo_id', 'caravana_vaca', 'observacion']),
    mortandad: sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']),
  };
  return calcKpisFromData_(datos, params.rodeo_id || null);
}

function calcKpisFromData_(datos, rodeoFiltro) {
  function porRodeo(arr) {
    return rodeoFiltro ? arr.filter(x => String(x.rodeo_id) === String(rodeoFiltro)) : arr;
  }
  const tactosF = porRodeo(datos.tactos);
  const tactoIatf = tactosF.filter(t => t.tipo_tacto === 'Tacto IATF');
  const tactoFinal = tactosF.filter(t => t.tipo_tacto === 'Tacto final');
  const totalTacteadasIatf = sum_(tactoIatf, 'total_tacteadas');
  const prenadasIatf = sum_(tactoIatf, 'prenadas');
  const totalTacteadasFinal = sum_(tactoFinal, 'total_tacteadas');
  const prenadasFinalTotal = sum_(tactoFinal, 'prenadas');
  const prenadasToro = Math.max(0, prenadasFinalTotal - prenadasIatf);
  const totalPrenadas = prenadasFinalTotal > 0 ? prenadasFinalTotal : prenadasIatf;
  const totalServiciadas = totalTacteadasFinal > 0 ? totalTacteadasFinal : totalTacteadasIatf;
  const pariF = porRodeo(datos.pariciones);
  const nacidosVivos = sum_(pariF, 'nacidos_vivos');
  const nacidosMuertos = sum_(pariF, 'nacidos_muertos');
  const destF = porRodeo(datos.destetes);
  const totalDestetados = sum_(destF, 'total');
  const abortosF = porRodeo(datos.abortos).length;
  const mortF = sum_(porRodeo(datos.mortandad), 'cantidad');
  const indicePrenez = totalServiciadas > 0 ? (totalPrenadas / totalServiciadas * 100) : null;
  const indicePrenezIatf = totalTacteadasIatf > 0 ? (prenadasIatf / totalTacteadasIatf * 100) : null;
  const indicePrenezToro = (totalTacteadasFinal - totalTacteadasIatf) > 0
    ? (prenadasToro / Math.max(1, totalTacteadasFinal - prenadasIatf) * 100) : null;
  const indiceParicion = totalPrenadas > 0 ? (nacidosVivos / totalPrenadas * 100) : null;
  const indiceDestete = nacidosVivos > 0 ? (totalDestetados / nacidosVivos * 100) : null;
  return {
    rodeo_id: rodeoFiltro,
    servicio: { total_serviciadas: totalServiciadas, prenadas_iatf: prenadasIatf, prenadas_toro: prenadasToro, total_prenadas: totalPrenadas, total_tacteadas_iatf: totalTacteadasIatf, total_tacteadas_toro: Math.max(0, totalTacteadasFinal - totalTacteadasIatf), indice_prenez: round1_(indicePrenez), indice_prenez_iatf: round1_(indicePrenezIatf), indice_prenez_toro: round1_(indicePrenezToro) },
    gestacion: { abortos: abortosF },
    paricion: { nacidos_vivos: nacidosVivos, nacidos_muertos: nacidosMuertos, indice_paricion: round1_(indiceParicion) },
    destete: { total_destetados: totalDestetados, mortandad_terneros: mortF, indice_destete: round1_(indiceDestete) },
  };
}

function sum_(arr, key) { return arr.reduce((s, x) => s + (Number(x[key]) || 0), 0); }
function round1_(n) { return n === null || n === undefined || isNaN(n) ? null : Math.round(n * 10) / 10; }

// ── DASHBOARD ─────────────────────────────────────────────────────────────
function getDashboard(ss) {
  const datos = {
    servicios: sheetToObjects_(ss, 'Servicios', ['servicio_id','tipo','rodeo_id','campo_id','fecha_inicio','fecha_fin','identificacion_toro','cantidad','observacion','campana_id']),
    tactos: sheetToObjects_(ss, 'Tactos', ['tacto_id', 'fecha', 'rodeo_id', 'tipo_tacto', 'total_tacteadas', 'prenadas', 'vacias', 'observacion']),
    pariciones: sheetToObjects_(ss, 'Pariciones', ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion']),
    destetes: sheetToObjects_(ss, 'Destetes', ['destete_id', 'fecha', 'rodeo_id', 'machos', 'hembras', 'total', 'peso_prom_kg', 'observacion']),
    abortos: sheetToObjects_(ss, 'Abortos', ['aborto_id', 'fecha', 'rodeo_id', 'caravana_vaca', 'observacion']),
    mortandad: sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']),
  };
  // Un rodeo solo aparece en el Resumen si tiene al menos un movimiento registrado
  // (servicio, tacto, parición, aborto, destete o mortandad). Si no tiene nada todavía
  // (ej. rodeos de venta que nunca entran en servicio), se oculta hasta que tenga actividad.
  const idsConActividad = new Set();
  ['servicios', 'tactos', 'pariciones', 'destetes', 'abortos', 'mortandad'].forEach(k => {
    datos[k].forEach(x => idsConActividad.add(String(x.rodeo_id)));
  });
  const rodeos = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad'])
    .filter(r => (r.categoria === 'vaca' || r.categoria === 'vaquillona') && idsConActividad.has(String(r.rodeo_id)));

  // OPTIMIZACIÓN: antes, calcKpisFromData_ recorría TODOS los registros de cada hoja
  // (tactos, pariciones, destetes, abortos, mortandad) por CADA rodeo — O(rodeos × registros).
  // Con muchas campañas cargadas esto se pone lento porque el historial solo crece.
  // Acá agrupamos cada hoja por rodeo_id una sola vez (O(registros)), así cada rodeo
  // consulta directamente su propio balde en vez de recorrer todo desde cero.
  const gruposPorTipo = {};
  Object.keys(datos).forEach(k => {
    const grupo = {};
    datos[k].forEach(x => {
      const rid = String(x.rodeo_id);
      (grupo[rid] || (grupo[rid] = [])).push(x);
    });
    gruposPorTipo[k] = grupo;
  });

  const porRodeo = rodeos.map(r => {
    const rid = String(r.rodeo_id);
    const datosRodeo = {};
    Object.keys(datos).forEach(k => { datosRodeo[k] = gruposPorTipo[k][rid] || []; });
    return { rodeo: r, kpis: calcKpisFromData_(datosRodeo, r.rodeo_id) };
  });
  const general = calcKpisFromData_(datos, null);
  return { rodeos: porRodeo, general };
}

// ── STOCK ─────────────────────────────────────────────────────────────────
// OJO — bug real encontrado y corregido: esta lista tenía la columna
// 'observaciones' en la posición equivocada (le faltaban 'precio_cabeza' y
// 'precio_kg' en el medio, que sí están en la hoja real — ver ENTITIES.
// movimientos.cols más abajo). Como consecuencia, todo el código que leía
// m.observaciones desde acá (la cascada de BORRADO de Pariciones, la nueva
// cascada de EDICIÓN, y la auditoría de huérfanos del backend) en realidad
// leía el valor de precio_cabeza — nunca iba a encontrar el tag [pid:...],
// así que la búsqueda siempre fallaba en silencio. Las funciones de stock
// (getStockRodeo_, getStockRodeoAFecha_, getStockTodos) no se veían afectadas
// porque solo leen campos que quedaban bien alineados de casualidad
// (cantidad, rodeo_origen_id, rodeo_destino_id, tipo, fecha) — pero cualquier
// código que necesitara 'observaciones' estaba roto desde antes de esta sesión.
const MOVIMIENTOS_COLS = ['movimiento_id', 'tipo', 'caravana', 'fecha', 'campo_origen_id', 'campo_destino_id', 'rodeo_origen_id', 'rodeo_destino_id', 'cantidad', 'precio_cabeza', 'precio_kg', 'observaciones', 'peso_prom_kg', 'campana_id'];
const VENTAS_COLS = ['venta_id', 'fecha_salida', 'rodeo_id', 'campo_id', 'comprador', 'tipo_venta', 'cant_animales',
  'peso_campo_kg', 'precio_pactado', 'observaciones', 'estado', 'kg_vivos_frigorifico',
  'rinde_pct', 'precio_proporcional_kg', 'tipo_liquidacion', 'kg_liquidados', 'precio_liq', 'importe_liq', 'campana', 'campana_id', 'nro_liquidacion',
  'bonif_kg', 'bonif_base', 'bonif_total', 'nro_ajuste']; // v38, v39 -- nro_ajuste (columna Y)

// Devuelve la fecha de hoy en formato 'YYYY-MM-DD' (zona horaria del script).
function todayStr_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd');
}

// v32 -- Un "Nacido muerto" de una Parición queda en Mortandad bajo el rodeo de
// la MADRE (el ternero nunca tuvo rodeo propio), pero la madre sigue viva: NO
// resta cabezas del rodeo. getStockTodos ya lo excluía; getStockRodeo_ y
// getStockRodeoAFecha_ no, y por eso la validación de Tactos/Ventas/Movimientos
// veía una vaca menos por cada nacido muerto (caso real 05/12/2026: Vaquillonas
// 2024 con 222 vaquillonas daba 221 y no dejaba cargar el tacto de 222).
function esNacidoMuertoMortandad_(m) {
  const obs = String(m && m.observacion || '');
  return /\[pid:\d+\]/.test(obs) && /^Nacido muerto/i.test(obs);
}
function getStockRodeo_(ss, rodeoId) {
  const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const ventas = sheetToObjects_(ss, 'Ventas', VENTAS_COLS);
  const mortandad = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
  let stock = 0;
  movs.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (String(m.rodeo_destino_id) === String(rodeoId)) stock += cant;
    if (String(m.rodeo_origen_id) === String(rodeoId) && m.tipo !== 'Saldo inicial') stock -= cant;
  });
  ventas.forEach(v => {
    if (String(v.rodeo_id) === String(rodeoId)) stock -= (Number(v.cant_animales) || 0);
  });
  mortandad.forEach(m => {
    if (esNacidoMuertoMortandad_(m)) return; // v32
    if (String(m.rodeo_id) === String(rodeoId)) stock -= (Number(m.cantidad) || 1);
  });
  return stock;
}

// Calcula el stock de un rodeo a una fecha de corte específica (≤ fechaCorte),
// excluyendo opcionalmente un registro puntual (para no contarse a sí mismo al editar).
// Se usa en validaciones de negocio donde la operación a registrar tiene su propia fecha
// y no debe compararse contra el stock TOTAL/actual sino contra el stock vigente en ese momento.
function getStockRodeoAFecha_(ss, rodeoId, fechaCorte, excluirEntidad, excluirId) {
  const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const ventas = sheetToObjects_(ss, 'Ventas', VENTAS_COLS);
  const mortandad = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
  let stock = 0;
  movs.forEach(m => {
    if (excluirEntidad === 'movimientos' && String(m.movimiento_id) === String(excluirId)) return;
    const cant = Number(m.cantidad) || 0;
    const fechaOk = (m.fecha || '') <= fechaCorte;
    if (m.tipo === 'Saldo inicial') {
      // El saldo inicial respeta su propia fecha — si es posterior a la fecha de corte, no cuenta aún.
      if (String(m.rodeo_destino_id) === String(rodeoId) && fechaOk) stock += cant;
      return;
    }
    if (!fechaOk) return;
    if (String(m.rodeo_destino_id) === String(rodeoId)) stock += cant;
    if (String(m.rodeo_origen_id) === String(rodeoId)) stock -= cant;
  });
  ventas.forEach(v => {
    if (excluirEntidad === 'ventas' && String(v.venta_id) === String(excluirId)) return;
    if (String(v.rodeo_id) === String(rodeoId) && (v.fecha_salida || '') <= fechaCorte) {
      stock -= (Number(v.cant_animales) || 0);
    }
  });
  mortandad.forEach(m => {
    if (excluirEntidad === 'mortandad' && String(m.mortandad_id) === String(excluirId)) return;
    if (esNacidoMuertoMortandad_(m)) return; // v32 -- la madre sigue viva
    if (String(m.rodeo_id) === String(rodeoId) && (m.fecha || '') <= fechaCorte) {
      stock -= (Number(m.cantidad) || 1);
    }
  });
  return stock;
}

function getStockTodos(ss) {
  const rodeos = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad']);
  const movs = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const ventas = sheetToObjects_(ss, 'Ventas', VENTAS_COLS);
  const mortandad = sheetToObjects_(ss, 'Mortandad', ['mortandad_id', 'fecha', 'rodeo_id', 'caravana_ternero', 'cantidad', 'observacion']);
  const stockMap = {};
  rodeos.forEach(r => { stockMap[r.rodeo_id] = 0; });
  movs.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (stockMap[m.rodeo_destino_id] !== undefined) stockMap[m.rodeo_destino_id] += cant;
    if (m.tipo !== 'Saldo inicial' && stockMap[m.rodeo_origen_id] !== undefined) stockMap[m.rodeo_origen_id] -= cant;
  });
  ventas.forEach(v => {
    if (stockMap[v.rodeo_id] !== undefined) stockMap[v.rodeo_id] -= (Number(v.cant_animales) || 0);
  });
  // Nacido muerto (parto) queda registrado en Mortandad bajo el rodeo de la
  // MADRE (el ternero nunca tuvo rodeo propio) — pero no le resta cabezas a
  // la madre, que sigue viva. Se excluye del stock, igual que en el frontend.
  mortandad.forEach(m => {
    const esNacidoMuerto = /\[pid:\d+\]/.test(String(m.observacion||'')) && /^Nacido muerto/i.test(String(m.observacion||''));
    if (esNacidoMuerto) return;
    if (stockMap[m.rodeo_id] !== undefined) stockMap[m.rodeo_id] -= (Number(m.cantidad) || 1);
  });
  return rodeos.map(r => ({ rodeo_id: r.rodeo_id, nombre: r.nombre, campo_id: r.campo_id, categoria: r.categoria, actividad: r.actividad || 'Cría', stock: stockMap[r.rodeo_id] || 0 }));
}

function getStockProductos_(ss) {
  const productos = sheetToObjects_(ss, 'Productos', ['producto_id', 'nombre', 'categoria', 'unidad', 'activo', 'por_campo']);
  const compras = sheetToObjects_(ss, 'Compras Insumos', ['compra_id', 'fecha', 'producto_id', 'cantidad', 'costo_total', 'proveedor', 'observaciones', 'campo_id']);
  const consumos = sheetToObjects_(ss, 'Consumos Insumos', ['consumo_id', 'fecha', 'producto_id', 'campo_id', 'rodeo_id', 'cantidad', 'observaciones', 'campana', 'campana_id']);

  const stockGlobal = {};
  const stockPorCampo = {}; // producto_id -> { campo_id: cantidad }
  productos.forEach(p => { stockGlobal[p.producto_id] = 0; stockPorCampo[p.producto_id] = {}; });

  compras.forEach(c => {
    if (stockGlobal[c.producto_id] === undefined) return;
    stockGlobal[c.producto_id] += (Number(c.cantidad) || 0);
    if (c.campo_id) stockPorCampo[c.producto_id][c.campo_id] = (stockPorCampo[c.producto_id][c.campo_id] || 0) + (Number(c.cantidad) || 0);
  });
  consumos.forEach(c => {
    if (stockGlobal[c.producto_id] === undefined) return;
    stockGlobal[c.producto_id] -= (Number(c.cantidad) || 0);
    if (c.campo_id) stockPorCampo[c.producto_id][c.campo_id] = (stockPorCampo[c.producto_id][c.campo_id] || 0) - (Number(c.cantidad) || 0);
  });
  // v24 -- Traslados entre campos: resta del origen, suma en el destino. No
  // toca stockGlobal (el total del producto no cambia, solo en qué campo
  // está guardado). Si la hoja "Traslados Insumos" todavia no existe,
  // sheetToObjects_ devuelve [] y este forEach no hace nada -- no rompe nada.
  const traslados = sheetToObjects_(ss, 'Traslados Insumos', ['traslado_id', 'fecha', 'producto_id', 'cantidad', 'campo_origen_id', 'campo_destino_id', 'observaciones', 'campana_id']);
  traslados.forEach(t => {
    if (stockGlobal[t.producto_id] === undefined) return;
    const cant = Number(t.cantidad) || 0;
    if (t.campo_origen_id) stockPorCampo[t.producto_id][t.campo_origen_id] = (stockPorCampo[t.producto_id][t.campo_origen_id] || 0) - cant;
    if (t.campo_destino_id) stockPorCampo[t.producto_id][t.campo_destino_id] = (stockPorCampo[t.producto_id][t.campo_destino_id] || 0) + cant;
  });
  // v25 -- Ajustes: suma/resta directo (cantidad ya viene con signo) --
  // a diferencia de un Traslado, ESTE SI cambia el total global (es una
  // correccion real del stock, no un movimiento entre campos).
  const ajustes = sheetToObjects_(ss, 'Ajustes Insumos', ['ajuste_id', 'fecha', 'producto_id', 'cantidad', 'campo_id', 'observaciones', 'campana_id']);
  ajustes.forEach(a => {
    if (stockGlobal[a.producto_id] === undefined) return;
    const cant = Number(a.cantidad) || 0;
    stockGlobal[a.producto_id] += cant;
    if (a.campo_id) stockPorCampo[a.producto_id][a.campo_id] = (stockPorCampo[a.producto_id][a.campo_id] || 0) + cant;
  });

  return productos.map(p => {
    const porCampo = String(p.por_campo) === 'true' || p.por_campo === true;
    return {
      producto_id: p.producto_id, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad,
      por_campo: porCampo,
      stock: porCampo ? null : (stockGlobal[p.producto_id] || 0),
      stock_por_campo: porCampo ? stockPorCampo[p.producto_id] : null,
    };
  });
}
// OPTIMIZACIÓN: antes, tanto getStockProducto_ como getStockProductoCampo_ llamaban a
// getStockProductos_() completa — que recalcula el stock de TODOS los productos — para
// después quedarse con uno solo. Estas dos funciones se llaman en cada validación al
// registrar un consumo de insumos, así que recalculaban de más cada vez. Acá filtran
// directamente las compras/consumos del producto pedido antes de sumar — mismos datos
// de origen (ya cacheados por sheetToObjects_), sin recorrer ni acumular el resto.
function getStockProducto_(ss, productoId) {
  const compras = sheetToObjects_(ss, 'Compras Insumos', ['compra_id', 'fecha', 'producto_id', 'cantidad', 'costo_total', 'proveedor', 'observaciones', 'campo_id']);
  const consumos = sheetToObjects_(ss, 'Consumos Insumos', ['consumo_id', 'fecha', 'producto_id', 'campo_id', 'rodeo_id', 'cantidad', 'observaciones', 'campana', 'campana_id']);
  const ajustes = sheetToObjects_(ss, 'Ajustes Insumos', ['ajuste_id', 'fecha', 'producto_id', 'cantidad', 'campo_id', 'observaciones', 'campana_id']);
  let stock = 0;
  compras.forEach(c => { if (String(c.producto_id) === String(productoId)) stock += (Number(c.cantidad) || 0); });
  consumos.forEach(c => { if (String(c.producto_id) === String(productoId)) stock -= (Number(c.cantidad) || 0); });
  // v25 -- Ajustes: cantidad ya viene con signo (+ suma, - resta).
  ajustes.forEach(a => { if (String(a.producto_id) === String(productoId)) stock += (Number(a.cantidad) || 0); });
  return stock;
}
function getStockProductoCampo_(ss, productoId, campoId) {
  const compras = sheetToObjects_(ss, 'Compras Insumos', ['compra_id', 'fecha', 'producto_id', 'cantidad', 'costo_total', 'proveedor', 'observaciones', 'campo_id']);
  const consumos = sheetToObjects_(ss, 'Consumos Insumos', ['consumo_id', 'fecha', 'producto_id', 'campo_id', 'rodeo_id', 'cantidad', 'observaciones', 'campana', 'campana_id']);
  const traslados = sheetToObjects_(ss, 'Traslados Insumos', ['traslado_id', 'fecha', 'producto_id', 'cantidad', 'campo_origen_id', 'campo_destino_id', 'observaciones', 'campana_id']);
  const ajustes = sheetToObjects_(ss, 'Ajustes Insumos', ['ajuste_id', 'fecha', 'producto_id', 'cantidad', 'campo_id', 'observaciones', 'campana_id']);
  let stock = 0;
  compras.forEach(c => { if (String(c.producto_id) === String(productoId) && String(c.campo_id) === String(campoId)) stock += (Number(c.cantidad) || 0); });
  consumos.forEach(c => { if (String(c.producto_id) === String(productoId) && String(c.campo_id) === String(campoId)) stock -= (Number(c.cantidad) || 0); });
  // v24 -- Traslados entre campos: resta si este campo fue el origen, suma
  // si fue el destino.
  traslados.forEach(t => {
    if (String(t.producto_id) !== String(productoId)) return;
    const cant = Number(t.cantidad) || 0;
    if (String(t.campo_origen_id) === String(campoId)) stock -= cant;
    if (String(t.campo_destino_id) === String(campoId)) stock += cant;
  });
  // v25 -- Ajustes: cantidad ya viene con signo (+ suma, - resta).
  ajustes.forEach(a => { if (String(a.producto_id) === String(productoId) && String(a.campo_id) === String(campoId)) stock += (Number(a.cantidad) || 0); });
  return stock;
}
function productoEsPorCampo_(ss, productoId) {
  const productos = sheetToObjects_(ss, 'Productos', ['producto_id', 'nombre', 'categoria', 'unidad', 'activo', 'por_campo']);
  const p = productos.find(x => String(x.producto_id) === String(productoId));
  return p ? (String(p.por_campo) === 'true' || p.por_campo === true) : false;
}

// ── VALIDACIONES ──────────────────────────────────────────────────────────
function rodeoTuvoServicio_(ss, rodeoId) {
  const servicios = sheetToObjects_(ss, 'Servicios', ['servicio_id','tipo','rodeo_id','campo_id','fecha_inicio','fecha_fin','identificacion_toro','cantidad','observacion']);
  return servicios.some(s => String(s.rodeo_id) === String(rodeoId));
}

function getPrenadasDetalle_(ss, rodeoId, fecha) {
  const corte = fecha || todayStr_();
  const tactos = sheetToObjects_(ss, 'Tactos', ['tacto_id', 'fecha', 'rodeo_id', 'tipo_tacto', 'total_tacteadas', 'prenadas', 'vacias', 'observacion']);
  const pariciones = sheetToObjects_(ss, 'Pariciones', ['paricion_id', 'fecha', 'rodeo_id', 'nacidos_vivos', 'nacidos_muertos', 'observacion', 'campana_id', 'mellizos']);
  const movimientos = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const rodeosCat = sheetToObjects_(ss, 'Rodeos', ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad']);
  const idsVacaVaq = new Set(
    rodeosCat.filter(r => r.categoria === 'vaca' || r.categoria === 'vaquillona').map(r => String(r.rodeo_id))
  );

  const tactosRodeo = tactos.filter(t => String(t.rodeo_id) === String(rodeoId) && String(t.fecha || '') <= String(corte));
  const tactoFinal = tactosRodeo.filter(t => t.tipo_tacto === 'Tacto final').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const tactoIatf = tactosRodeo.filter(t => t.tipo_tacto === 'Tacto IATF').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  // Se usa el ÚLTIMO tacto final (no la suma de todos) — un rodeo puede tener
  // varios tactos finales en distintas fechas (retactadas), y sumarlos
  // duplicaría preñadas. Si no hay tacto final, se usa la suma de los IATF
  // (igual que antes).
  const ultimoTactoFinal = tactoFinal.length ? tactoFinal[tactoFinal.length - 1] : null;
  const totalPrenadasTacto = ultimoTactoFinal ? (Number(ultimoTactoFinal.prenadas) || 0) : sum_(tactoIatf, 'prenadas');
  const fechaTactoBase = ultimoTactoFinal ? ultimoTactoFinal.fecha : (tactoIatf.length ? tactoIatf[tactoIatf.length - 1].fecha : null);

  // Preñadas que entraron o salieron de este rodeo por Traslado DESPUÉS de la
  // fecha del tacto usado arriba (los traslados anteriores a esa fecha ya
  // están reflejados en el propio tacto). Se toma el 100% de la cantidad
  // movida como preñada: en la operatoria real solo se trasladan animales ya
  // confirmados preñados por tacto, no una muestra al azar del rodeo — por
  // eso NO se aplica ninguna tasa de preñez, a diferencia de la estimación
  // que usa el panel informativo "Vacas — resumen de la campaña" en el
  // frontend (ese panel trabaja con datos históricos donde no siempre se
  // sabe qué se trasladó puntualmente; acá, para la validación de stock de
  // preñadas al cargar una Parición, se confía en la cantidad exacta cargada
  // en el Traslado).
  let importadas = 0, exportadas = 0;
  movimientos
    .filter(m => (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual'))
    .filter(m => idsVacaVaq.has(String(m.rodeo_origen_id)) && idsVacaVaq.has(String(m.rodeo_destino_id)))
    .filter(m => String(m.fecha || '') <= String(corte))
    .filter(m => !fechaTactoBase || String(m.fecha) >= String(fechaTactoBase))
    .forEach(m => {
      const cant = Number(m.cantidad) || 0;
      if (String(m.rodeo_destino_id) === String(rodeoId)) importadas += cant;
      if (String(m.rodeo_origen_id) === String(rodeoId)) exportadas += cant;
    });

  // v30 -- Antes se restaban TODAS las pariciones del rodeo (también las de
  // campañas anteriores al tacto) y se contaban terneros, no vacas: una vaca
  // con mellizos descontaba 2 preñadas. Ahora, igual que Estado de Vientres:
  // solo las pariciones desde el tacto, por vaca (terneros − vacas con
  // mellizos), y también los abortos desde el tacto (su traslado va a Vacas
  // Venta, que no es vaca/vaquillona, así que no se descontaba en ningún lado).
  const desdeTacto = x => !fechaTactoBase || String(x.fecha || '') >= String(fechaTactoBase);
  const pariRodeo = pariciones.filter(p => String(p.rodeo_id) === String(rodeoId) && desdeTacto(p));
  const paridas = pariRodeo.reduce((s, p) => s + Math.max(0, (Number(p.nacidos_vivos) || 0) + (Number(p.nacidos_muertos) || 0) - (Number(p.mellizos) || 0)), 0);
  const abortos = sheetToObjects_(ss, 'Abortos', ['aborto_id', 'fecha', 'rodeo_id', 'caravana_vaca', 'observacion'])
    .filter(a => String(a.rodeo_id) === String(rodeoId) && desdeTacto(a) && String(a.fecha || '') <= String(corte)).length;
  return {
    tieneTacto: !!fechaTactoBase || totalPrenadasTacto > 0,
    tacto: totalPrenadasTacto, fechaTacto: fechaTactoBase ? String(fechaTactoBase).slice(0, 10) : '',
    importadas, exportadas, paridas, abortos,
    disponibles: Math.max(0, totalPrenadasTacto + importadas - exportadas - paridas - abortos),
  };
}
function getPrenadasDisponibles_(ss, rodeoId, fecha) {
  return getPrenadasDetalle_(ss, rodeoId, fecha).disponibles;
}

// ── MARGEN BRUTO (CRÍA) ─────────────────────────────────────────────────────
// CAMBIO DE CRITERIO (decisión de negocio): los consumos de insumos se valorizan
// al PRECIO VIGENTE A LA FECHA DEL CONSUMO — la última compra con precio cargado
// anterior o igual a esa fecha. Es EXACTAMENTE el mismo criterio que ya usa el
// frontend (egPrecioVigenteProducto_), así el Margen Bruto de esta pantalla y los
// dashboards dejan de usar metodologías distintas.
// Nota: la función anterior (costoPromedioProductos_) además tenía un error — leía
// la columna de precio_unitario como si fuera un costo total y la dividía por las
// cantidades, con lo cual el costo de insumos quedaba muy subestimado.
function comprasPorProductoOrdenadas_(ss) {
  const compras = sheetToObjects_(ss, 'Compras Insumos', ['compra_id', 'fecha', 'producto_id', 'cantidad', 'precio_unitario', 'proveedor', 'observaciones', 'campo_id']);
  const porProd = {};
  compras.forEach(c => {
    if (!(Number(c.precio_unitario) > 0)) return; // ignorar filas sin precio
    (porProd[c.producto_id] || (porProd[c.producto_id] = [])).push(c);
  });
  Object.keys(porProd).forEach(pid => {
    porProd[pid].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))); // más nueva primero
  });
  return porProd;
}
function precioVigenteProducto_(porProd, productoId, fecha) {
  const lista = porProd[productoId];
  if (!lista || !lista.length) return 0;
  // Última compra anterior o igual a la fecha del consumo; si todas las compras
  // son posteriores, se usa la más vieja (igual que el frontend).
  const vigente = fecha ? lista.find(c => String(c.fecha) <= String(fecha)) : lista[0];
  return vigente ? (Number(vigente.precio_unitario) || 0) : (Number(lista[lista.length - 1].precio_unitario) || 0);
}

function precioInternoVigente_(precios, fecha) {
  const validos = precios
    .filter(p => p.fecha_desde && String(p.fecha_desde) <= String(fecha))
    .sort((a, b) => String(a.fecha_desde).localeCompare(String(b.fecha_desde)));
  return validos.length ? validos[validos.length - 1] : null;
}

// Fila vigente de "Precios Valorización" (por categoría) a una fecha dada —
// mismo criterio de "más reciente con fecha <= fecha buscada" que ya usa
// precioInternoVigente_, pero sobre la columna 'fecha' (no 'fecha_desde').
function precioValorizacionVigente_(preciosVal, fecha) {
  const validos = preciosVal
    .filter(p => p.fecha && String(p.fecha) <= String(fecha))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return validos.length ? validos[validos.length - 1] : null;
}

// Cotización vigente (Tipo Cambio) a una fecha dada — mismo criterio. Se usa
// para dar una referencia en USD de valores que se calculan en ARS, mismo
// patrón que convertirAMoneda_/tipoCambioVigente_ en el frontend.
function tipoCambioVigenteBackend_(tipoCambio, fecha) {
  const validos = tipoCambio
    .filter(t => t.fecha && String(t.fecha) <= String(fecha))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return validos.length ? validos[validos.length - 1] : null;
}

function round2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

function getMargenBrutoCria(ss, params) {
  const desde = params.desde || '0000-01-01';
  const hasta = params.hasta || '9999-12-31';
  const enRango = f => String(f) >= desde && String(f) <= hasta;

  // Ingresos — Ventas reales (excluye explícitamente cualquier futura transferencia interna registrada en Ventas)
  const ventas = sheetToObjects_(ss, 'Ventas', VENTAS_COLS).filter(v => enRango(v.fecha_salida) && v.tipo_venta !== 'Transferencia interna');
  const ingresoVentas = ventas.reduce((s, v) => {
    // Usar importe_total si está cargado; si no, precio_pactado × peso_campo_kg; si no hay peso, precio × cant (legacy)
    if (Number(v.importe_liq)) return s + Number(v.importe_liq);
    if (Number(v.precio_pactado) && Number(v.peso_campo_kg)) return s + Number(v.precio_pactado) * Number(v.peso_campo_kg);
    if (Number(v.precio_pactado) && Number(v.cant_animales)) return s + Number(v.precio_pactado) * Number(v.cant_animales);
    return s;
  }, 0);
  const ventasSinPrecio = ventas.filter(v => !v.precio_pactado && !v.importe_liq).length;
  const detalleVentas = ventas.map(v => {
    const importe = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || Number(v.cant_animales))) || 0;
    return {
      fecha: v.fecha_salida, rodeo_id: v.rodeo_id, comprador: v.comprador || '',
      cant_animales: Number(v.cant_animales) || 0, precio_pactado: Number(v.precio_pactado) || 0,
      peso_campo_kg: Number(v.peso_campo_kg) || 0,
      importe: round2_(importe),
    };
  }).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  // Ingresos — Cesión interna por destete. Este es el MISMO hecho económico
  // que Recría registra como "Cesión desde Cría" (el Movimiento "Traslado en
  // bloque" tageado [deid:<destete_id>] que se crea junto con el Destete, o
  // que después se le carga precio desde la pantalla "Cesiones — Cría a
  // Recría"). Antes, acá se valorizaba con la tabla "Precios Internos" (un
  // $/kg vivo genérico) SIN mirar nunca el precio que el usuario haya cargado
  // en esa cesión — con lo cual el ingreso de Cría casi nunca coincidía con
  // el egreso que Recría calcula para el MISMO traslado (que sí usa el precio
  // de la cesión). Ahora se usa el mismo criterio ya usado por el frontend en
  // los dos lados: precio de la cesión (precio_cabeza, o si no precio_kg,
  // cargados en el Movimiento) si está cargado; si no, se cae a la tabla
  // "Precios Valorización" por categoría — igual que hace Recría cuando falta
  // precio. "Precios Internos" queda descartada para este ítem.
  const destetes = sheetToObjects_(ss, 'Destetes', ['destete_id', 'fecha', 'rodeo_id', 'machos', 'hembras', 'total', 'peso_prom_kg', 'observacion']).filter(d => enRango(d.fecha));
  const movsParaCesionCria = sheetToObjects_(ss, 'Movimientos', MOVIMIENTOS_COLS);
  const preciosValorizacionCria = sheetToObjects_(ss, 'Precios Valorización', ['precio_id', 'fecha', 'vaca', 'toro', 'torito', 'ternero', 'ternera', 'vaquillona', 'vaquillona_venta', 'novillito', 'novillo', 'vaca_venta', 'ternero_cab', 'ternera_cab', 'vaquillona_cab', 'vaquillona_venta_cab', 'novillito_cab', 'novillo_cab', 'vaca_venta_cab']);
  const tipoCambioCria = sheetToObjects_(ss, 'Tipo Cambio', ['tc_id', 'fecha', 'valor', 'fuente']);
  let ingresoCesionArs = 0, ingresoCesionUsd = 0;
  const destetesSinPrecio = [];
  const detalleDestetes = [];
  destetes.forEach(d => {
    const cant = Number(d.total) || 0;
    // El Movimiento vinculado puede traer su propio peso_prom_kg (cargado al
    // fijar el precio de la cesión); si no lo tiene, se usa el del Destete.
    const movVinculado = movsParaCesionCria.find(m => String(m.observaciones || '').indexOf('[deid:' + d.destete_id + ']') !== -1);
    const pesoUsado = (movVinculado && Number(movVinculado.peso_prom_kg)) || (Number(d.peso_prom_kg) || 0);
    const precioCabeza = movVinculado ? (Number(movVinculado.precio_cabeza) || 0) : 0;
    const precioKg = movVinculado ? (Number(movVinculado.precio_kg) || 0) : 0;

    let valorArs = 0, criterio = '', sinPrecio = false;
    if (precioCabeza > 0) {
      // Precio por cabeza: nunca se multiplica por peso — misma regla que ya
      // usa la pantalla de Cesiones y el Dashboard de Cría en el frontend.
      valorArs = cant * precioCabeza;
      criterio = 'cesion_cabeza';
    } else if (precioKg > 0 && pesoUsado > 0) {
      valorArs = cant * pesoUsado * precioKg;
      criterio = 'cesion_kg';
    } else {
      // Sin precio cargado en la cesión — fallback a "Precios Valorización"
      // por categoría. El rodeo de terneros nacidos siempre es categoría
      // 'ternero' (así se crea en registrarParicionConTerneros), sin
      // distinguir machos/hembras dentro del lote — mismo criterio que ya
      // usa el frontend para este mismo fallback.
      const vigenteVal = precioValorizacionVigente_(preciosValorizacionCria, d.fecha);
      const precioTabla = vigenteVal ? (Number(vigenteVal.ternero) || 0) : 0;
      if (precioTabla > 0 && pesoUsado > 0) {
        valorArs = cant * pesoUsado * precioTabla;
        criterio = 'tabla_valorizacion';
      } else {
        sinPrecio = true;
      }
    }

    let valorUsd = 0;
    if (!sinPrecio) {
      ingresoCesionArs += valorArs;
      const tcVigente = tipoCambioVigenteBackend_(tipoCambioCria, d.fecha);
      valorUsd = tcVigente && Number(tcVigente.valor) ? valorArs / Number(tcVigente.valor) : 0;
      ingresoCesionUsd += valorUsd;
    }
    if (sinPrecio) destetesSinPrecio.push(d.destete_id);
    detalleDestetes.push({
      fecha: d.fecha, rodeo_id: d.rodeo_id, total: cant,
      peso_prom_kg: pesoUsado, kg_total: cant * pesoUsado,
      criterio_precio: criterio, valor_ars: round2_(valorArs),
      valor_usd: round2_(valorUsd),
      sin_precio: sinPrecio,
    });
  });
  detalleDestetes.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));


  // Egresos — Insumos consumidos, a precio vigente a la fecha de cada consumo
  // Los consumos con "campana" cargada (gastos ya devengados pero imputables a un servicio futuro,
  // ej. semen/sincronización para la próxima IATF) quedan AFUERA del período actual — se muestran aparte.
  const preciosPorProducto = comprasPorProductoOrdenadas_(ss);
  const productos = sheetToObjects_(ss, 'Productos', ['producto_id', 'nombre', 'categoria', 'unidad', 'activo']);
  const nombreProducto = {};
  productos.forEach(p => { nombreProducto[p.producto_id] = p.nombre; });
  const consumosTodos = sheetToObjects_(ss, 'Consumos Insumos', ['consumo_id', 'fecha', 'producto_id', 'campo_id', 'rodeo_id', 'cantidad', 'observaciones', 'campana', 'campana_id']);
  const consumos = consumosTodos.filter(c => enRango(c.fecha) && !c.campana);
  let egresoInsumos = 0;
  const porProducto = {};
  const detalleConsumos = [];
  consumos.forEach(c => {
    const costoUnit = precioVigenteProducto_(preciosPorProducto, c.producto_id, c.fecha);
    const costo = (Number(c.cantidad) || 0) * costoUnit;
    egresoInsumos += costo;
    const nombre = nombreProducto[c.producto_id] || ('Producto ' + c.producto_id);
    porProducto[nombre] = (porProducto[nombre] || 0) + costo;
    detalleConsumos.push({ fecha: c.fecha, producto: nombre, cantidad: Number(c.cantidad) || 0, costo_ars: round2_(costo) });
  });
  detalleConsumos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  // Costos diferidos: TODOS los consumos con campaña cargada, sin filtrar por período
  // (quedan "esperando" hasta que se imputen al margen del servicio al que corresponden).
  const diferidosPorCampana = {};
  consumosTodos.filter(c => c.campana).forEach(c => {
    const costoUnit = precioVigenteProducto_(preciosPorProducto, c.producto_id, c.fecha);
    const costo = (Number(c.cantidad) || 0) * costoUnit;
    const nombre = nombreProducto[c.producto_id] || ('Producto ' + c.producto_id);
    if (!diferidosPorCampana[c.campana]) diferidosPorCampana[c.campana] = { campana: c.campana, total: 0, cant_items: 0, detalle: [] };
    diferidosPorCampana[c.campana].total += costo;
    diferidosPorCampana[c.campana].cant_items += 1;
    diferidosPorCampana[c.campana].detalle.push({ fecha: c.fecha, producto: nombre, cantidad: Number(c.cantidad) || 0, costo: round2_(costo) });
  });
  const diferidos = Object.values(diferidosPorCampana)
    .map(d => ({ campana: d.campana, total: round2_(d.total), cant_items: d.cant_items, detalle: d.detalle.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))) }))
    .sort((a, b) => String(b.campana).localeCompare(String(a.campana)));

  const totalIngresos = ingresoVentas + ingresoCesionArs;
  const resultado = totalIngresos - egresoInsumos;

  return {
    periodo: { desde: params.desde || null, hasta: params.hasta || null },
    ingresos: {
      ventas: round2_(ingresoVentas),
      cant_ventas: ventas.length,
      cesion_destete_ars: round2_(ingresoCesionArs),
      cesion_destete_usd_ref: round2_(ingresoCesionUsd),
      cant_destetes: destetes.length,
      total: round2_(totalIngresos),
      ventas_sin_precio: ventasSinPrecio,
      destetes_sin_precio_interno: destetesSinPrecio,
      detalle_ventas: detalleVentas,
      detalle_destetes: detalleDestetes,
    },
    egresos: {
      insumos: round2_(egresoInsumos),
      detalle_por_producto: Object.keys(porProducto)
        .map(n => ({ producto: n, costo: round2_(porProducto[n]) }))
        .sort((a, b) => b.costo - a.costo),
      detalle_consumos: detalleConsumos,
      diferidos_proxima_campana: diferidos,
    },
    resultado: round2_(resultado),
  };
}

// ── ACTUALIZACIÓN AUTOMÁTICA DE COTIZACIÓN USD (dólar oficial, vía dolarapi.com) ──────────
// Se ejecuta una vez por día mediante un trigger de tiempo configurado a mano en Apps Script
// (Triggers → Agregar activador → actualizarTipoCambioDiario → Basado en tiempo → Diario).
const GITHUB_OWNER_ = 'agroganaderalosmedanos';
const GITHUB_REPO_CORRALES_ = 'corrales';

function normAct_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// ── RECRÍA ───────────────────────────────────────────────────────────────────
// Devuelve rodeos de Recría con su stock actual y última pesada
function getResumenRecria(ss, params) {
  const COLS_RODEOS = ['rodeo_id', 'nombre', 'campo_id', 'categoria', 'activo', 'actividad'];
  const rodeos = sheetToObjects_(ss, 'Rodeos', COLS_RODEOS)
    .filter(r => normAct_(r.actividad) === 'recria' && (r.activo === true || String(r.activo).toUpperCase() === 'TRUE'));

  const rodeosIds = new Set(rodeos.map(r => String(r.rodeo_id)));
  const campos = sheetToObjects_(ss, 'Campos', ['campo_id', 'nombre', 'tipo']);
  const campoNombreMap = {};
  campos.forEach(c => { campoNombreMap[c.campo_id] = c.nombre; });

  // Stock por rodeo (movimientos: entradas/salidas)
  const movs = sheetToObjects_(ss, 'Movimientos', ['movimiento_id', 'tipo', 'caravana', 'fecha',
    'campo_origen_id', 'campo_destino_id', 'rodeo_origen_id', 'rodeo_destino_id', 'cantidad', 'observaciones']);
  const destetes = sheetToObjects_(ss, 'Destetes', ['destete_id', 'fecha', 'rodeo_id', 'machos', 'hembras', 'total', 'peso_prom_kg', 'observacion']);
  const ventasR = sheetToObjects_(ss, 'Ventas', VENTAS_COLS).filter(v => {
    const rodeo = rodeos.find(r => String(r.rodeo_id) === String(v.rodeo_id));
    return rodeo && normAct_(rodeo.actividad) === 'recria';
  });
  const egresosR = sheetToObjects_(ss, 'Egresos Recría', ['egreso_id', 'fecha', 'rodeo_id', 'campo_id', 'destino', 'cant_animales', 'peso_prom_kg', 'observaciones', 'precio_kg_cesion', 'rodeo_destino_id', 'precio_cabeza_cesion', 'campana_id']);

  const stockMap = {};
  rodeos.forEach(r => { stockMap[r.rodeo_id] = 0; });

  // Entradas: destetes que van a un rodeo de Recría
  destetes.forEach(d => {
    if (rodeosIds.has(String(d.rodeo_id))) stockMap[d.rodeo_id] = (stockMap[d.rodeo_id] || 0) + (Number(d.total) || 0);
  });
  // Entradas/salidas por movimientos
  movs.forEach(m => {
    const cant = Number(m.cantidad) || 0;
    if (rodeosIds.has(String(m.rodeo_destino_id))) stockMap[m.rodeo_destino_id] = (stockMap[m.rodeo_destino_id] || 0) + cant;
    if (rodeosIds.has(String(m.rodeo_origen_id))) stockMap[m.rodeo_origen_id] = (stockMap[m.rodeo_origen_id] || 0) - cant;
  });
  // Salidas: ventas y egresos
  ventasR.forEach(v => { if (rodeosIds.has(String(v.rodeo_id))) stockMap[v.rodeo_id] = (stockMap[v.rodeo_id] || 0) - (Number(v.cant_animales) || 0); });
  egresosR.forEach(e => { if (rodeosIds.has(String(e.rodeo_id))) stockMap[e.rodeo_id] = (stockMap[e.rodeo_id] || 0) - (Number(e.cant_animales) || 0); });

  // Última pesada por rodeo
  const pesadas = sheetToObjects_(ss, 'Pesadas Rodeo', ['pesada_id', 'fecha', 'rodeo_id', 'campo_id', 'cantidad', 'peso_prom_kg', 'observacion']);
  const ultimaPesada = {};
  pesadas.forEach(p => {
    const prev = ultimaPesada[p.rodeo_id];
    if (!prev || String(p.fecha) > String(prev.fecha)) ultimaPesada[p.rodeo_id] = p;
  });

  const resumen = rodeos.map(r => ({
    rodeo_id: r.rodeo_id, nombre: r.nombre, campo_id: r.campo_id,
    campo_nombre: campoNombreMap[r.campo_id] || r.campo_id,
    categoria: r.categoria, stock: stockMap[r.rodeo_id] || 0,
    ultima_pesada: ultimaPesada[r.rodeo_id] ? {
      fecha: ultimaPesada[r.rodeo_id].fecha,
      peso_prom_kg: Number(ultimaPesada[r.rodeo_id].peso_prom_kg) || 0,
    } : null,
  }));

  return { rodeos: resumen };
}

// ── v26: AUDITORÍA DE IDs DUPLICADOS ─────────────────────────────────────
// Función de ejecución manual (sin guion bajo final, para que aparezca en el
// desplegable "Ejecutar" del editor de Apps Script). SOLO LEE: no modifica
// ninguna hoja de datos. Recorre las hojas de las entidades y busca filas que
// comparten el mismo ID (columna idCol). Si dos filas tienen el mismo ID,
// borrar o editar desde la app toca siempre la PRIMERA fila de la hoja con ese
// ID, que puede no ser la que se eligió en pantalla. Escribe el resultado en una
// hoja nueva llamada "Auditoría IDs" (la crea o la reemplaza) y lo deja también
// en el Registro de ejecución (Logger).
// ── v29: IMPORTADOR DE FIELDDATA ─────────────────────────────────────────
// Crea la hoja de una entidad con sus encabezados si todavia no existe. Solo
// se usa para las dos hojas del importador.
function asegurarHojaEntidad_(ss, entityName) {
  const def = ENTITIES[entityName];
  if (!def) throw new Error('Entidad desconocida: ' + entityName);
  let sheet = ss.getSheetByName(def.sheet);
  if (!sheet) {
    sheet = ss.insertSheet(def.sheet);
    sheet.appendRow(def.cols);
    sheet.getRange(1, 1, 1, def.cols.length).setFontWeight('bold');
    invalidarCacheHoja_(def.sheet);
  }
  return sheet;
}

// Entidades que el importador puede crear en esta version. Cualquier otra se
// rechaza, aunque el navegador la mande.
const FD_ENTIDADES_IMPORTABLES_ = new Set(['traslados_insumos', 'consumos_insumos']);
const FD_ESTADOS_SIN_GRABAR_ = new Set(['descartado', 'ya_cargado']);

// body.equivalencias: [{ tipo, campo_id, texto, destino_id }] -> se guardan
// (si ya existe tipo+campo+texto, se actualiza el destino).
// body.items: [{ accion: 'crear'|'marcar', entity, data, estado, huellas: [..],
//   campo_id, fecha, rubro, detalle, registro_id }]
// Se procesan EN ORDEN (el navegador manda primero los traslados y despues
// los consumos, para que la validacion de stock por campo no rechace un
// consumo cuyo traslado todavia no se grabo). Cada item es independiente: si
// uno falla (ej. stock insuficiente), se informa y se sigue con el resto.
// Si alguna huella del item ya esta registrada, el item se omite (asi un
// reintento despues de un corte no duplica nada).
function importarFielddata_(ss, body, usuario) {
  asegurarHojaEntidad_(ss, 'fielddata_equivalencias');
  asegurarHojaEntidad_(ss, 'fielddata_importados');
  const ahora = Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm:ss');

  // 1. Equivalencias
  const equivs = (body && body.equivalencias) || [];
  let equivGuardadas = 0;
  if (equivs.length) {
    const defE = ENTITIES.fielddata_equivalencias;
    const actuales = sheetToObjects_(ss, defE.sheet, defE.cols);
    equivs.forEach(e => {
      if (!e || !e.tipo || !e.texto || !e.destino_id) return;
      const ya = actuales.find(a => String(a.tipo) === String(e.tipo) && String(a.campo_id) === String(e.campo_id || '') && String(a.texto) === String(e.texto));
      if (ya) {
        if (String(ya.destino_id) !== String(e.destino_id)) {
          updateEntity(ss, 'fielddata_equivalencias', ya.equiv_id, { destino_id: e.destino_id, actualizado_el: ahora }, usuario);
          ya.destino_id = e.destino_id;
          equivGuardadas++;
        }
      } else {
        const r = createEntity(ss, 'fielddata_equivalencias', { tipo: e.tipo, campo_id: e.campo_id || '', texto: e.texto, destino_id: e.destino_id, actualizado_el: ahora }, usuario);
        actuales.push({ equiv_id: r.id, tipo: e.tipo, campo_id: e.campo_id || '', texto: e.texto, destino_id: e.destino_id });
        equivGuardadas++;
      }
    });
  }

  // 2. Items
  const defI = ENTITIES.fielddata_importados;
  const huellasExistentes = new Set(sheetToObjects_(ss, defI.sheet, defI.cols).map(r => String(r.huella)));
  const registrarHuellas_ = (it, estado, entidad, registroId) => {
    (it.huellas || []).forEach(h => {
      createEntity(ss, 'fielddata_importados', {
        huella: String(h), campo_id: it.campo_id || '', fecha: it.fecha || '', rubro: it.rubro || '',
        estado: estado, entidad: entidad || '', registro_id: registroId || '',
        detalle: String(it.detalle || '').slice(0, 300), cargado_el: ahora,
      }, usuario);
      huellasExistentes.add(String(h));
    });
  };

  const resultados = ((body && body.items) || []).map(it => {
    const huellas = ((it && it.huellas) || []).map(String).filter(Boolean);
    if (!huellas.length) return { ok: false, error: 'Falta la huella de la fila.' };
    if (huellas.some(h => huellasExistentes.has(h))) return { ok: true, omitido: true, motivo: 'Ya estaba registrada en Fielddata Importados.' };
    try {
      if (it.accion === 'crear') {
        if (!FD_ENTIDADES_IMPORTABLES_.has(it.entity)) return { ok: false, error: 'El importador no puede grabar en ' + it.entity + '.' };
        const r = createEntity(ss, it.entity, Object.assign({}, it.data || {}), usuario);
        registrarHuellas_(it, 'grabado', it.entity, r.id);
        return { ok: true, id: r.id, entity: it.entity };
      }
      if (it.accion === 'marcar') {
        if (!FD_ESTADOS_SIN_GRABAR_.has(it.estado)) return { ok: false, error: 'Estado no válido: ' + it.estado };
        registrarHuellas_(it, it.estado, it.entity || '', it.registro_id || '');
        return { ok: true, marcado: it.estado };
      }
      return { ok: false, error: 'Acción no válida: ' + it.accion };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  grabarLog_(ss, usuario, 'cria', 'importar_fielddata',
    'Items: ' + resultados.length + ' — grabados: ' + resultados.filter(r => r.ok && r.id).length +
    ', marcados: ' + resultados.filter(r => r.ok && r.marcado).length +
    ', omitidos: ' + resultados.filter(r => r.omitido).length +
    ', con error: ' + resultados.filter(r => !r.ok).length + ' — equivalencias: ' + equivGuardadas);

  return { resultados: resultados, equivalencias_guardadas: equivGuardadas };
}

// ── v35 -- LOTE ──────────────────────────────────────────────────────────
// Cada viaje de la app a Apps Script cuesta 1 a 3 segundos fijos, haga mucho o
// poco. Grabar un consumo eran 3 viajes seguidos (grabar, stock de insumos,
// lista de consumos) y una factura de veterinaria 2 o 3 viajes POR LINEA.
// Esta accion hace todo en un solo viaje:
//   body.ops: [{ op: 'create'|'update'|'delete'|'importarFielddata', entity, id, data, body, grupo }]
//     Se ejecutan en orden, por los MISMOS caminos de siempre (createEntity,
//     updateEntity, deleteEntity, importarFielddata_), con las mismas
//     validaciones. Un texto "$ref:N" en data/id/body se reemplaza por el id
//     que creo la operacion N (ej. producto nuevo -> su compra); "$refstr:N"
//     igual pero como texto; "{{ref:N}}" dentro de un texto (v36).
//     op 'registrarParicion' (v36): igual que la accion registrarParicion.
//     "grupo": si falla una operacion, las siguientes del mismo grupo no se
//     hacen (cada linea de factura es un grupo); los otros grupos siguen.
//   body.refrescar: ['consumos_insumos', 'stockProductos', 'stock', 'dashboard', 'catalog', ...]
//     Despues de grabar se devuelven esos datos FRESCOS (se vacian las
//     memorias de este viaje para que se lean de nuevo de la planilla, igual
//     que en un viaje nuevo).
// No cambia ninguna otra accion: si la app no usa "lote", todo sigue igual.
function ejecutarLote_(ss, body, usuario) {
  const ops = (body && body.ops) || [];
  const ids = [];
  const gruposFallidos = {};
  const resolver = v => {
    if (typeof v === 'string') {
      const m = /^\$ref(str)?:(\d+)$/.exec(v);
      if (!m) {
        // v36 -- "{{ref:N}}" DENTRO de un texto (ej. la observacion "[abid:{{ref:0}}] Traslado por aborto")
        if (v.indexOf('{{ref:') < 0) return v;
        return v.replace(/\{\{ref:(\d+)\}\}/g, (x, n) => {
          const idT = ids[Number(n)];
          if (idT === undefined || idT === null) throw new Error('Depende de una grabacion anterior que no se pudo hacer.');
          return String(idT);
        });
      }
      const id = ids[Number(m[2])];
      if (id === undefined || id === null) throw new Error('Depende de una grabacion anterior que no se pudo hacer.');
      return m[1] ? String(id) : id;
    }
    if (Array.isArray(v)) return v.map(resolver);
    if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { o[k] = resolver(v[k]); }); return o; }
    return v;
  };
  const resultados = ops.map((op, i) => {
    const g = (op && op.grupo !== undefined && op.grupo !== null && op.grupo !== '') ? String(op.grupo) : null;
    if (g !== null && gruposFallidos[g]) { ids[i] = null; return { ok: false, omitido: true, error: 'No se grabo porque fallo un paso anterior de la misma linea.' }; }
    try {
      let r;
      if (op.op === 'create') r = createEntity(ss, op.entity, resolver(op.data || {}), usuario);
      else if (op.op === 'update') r = updateEntity(ss, op.entity, resolver(op.id), resolver(op.data || {}), usuario);
      else if (op.op === 'delete') r = deleteEntity(ss, op.entity, resolver(op.id), usuario);
      else if (op.op === 'importarFielddata') r = importarFielddata_(ss, resolver(op.body || {}), usuario);
      else if (op.op === 'registrarParicion') r = registrarParicionConTerneros(ss, resolver(op.data || {}), usuario); // v36
      else throw new Error('Operacion no valida: ' + op.op);
      ids[i] = (r && r.id !== undefined) ? r.id : null;
      return { ok: true, data: r };
    } catch (err) {
      ids[i] = null;
      if (g !== null) gruposFallidos[g] = true;
      return { ok: false, error: err.message };
    }
  });
  // Lecturas frescas. v36 -- si en el lote solo hubo ALTAS (create), cada alta
  // ya borro de la memoria la hoja que escribio (invalidarCacheHoja_), asi que
  // las demas hojas leidas en este viaje (ej. Compras/Ajustes/Productos que se
  // leyeron para controlar el stock de un consumo) siguen siendo validas y no se
  // vuelven a leer. Si hubo ediciones, borrados, pariciones o Fielddata (que
  // pueden tocar otras hojas en cascada), se olvida todo, como en v35.
  const soloAltas = ops.every(op => op && op.op === 'create');
  if (!soloAltas) {
    _sheetReadCache_ = {};
    _objReadCache_ = {};
  }
  const datos = {};
  ((body && body.refrescar) || []).forEach(k => {
    try { datos[k] = refrescoLote_(ss, k); }
    catch (err) { datos[k] = { __error: err.message }; }
  });
  return { resultados: resultados, datos: datos };
}
function refrescoLote_(ss, k) {
  if (k === 'stockProductos') return getStockProductos_(ss);
  if (k === 'stock') return getStockTodos(ss);
  if (k === 'dashboard') return getDashboard(ss);
  if (k === 'catalog') return getCatalogs(ss);
  if (ENTITIES[k]) return listEntity(ss, k, {});
  throw new Error('No se puede refrescar: ' + k);
}

  return function (action, params, body) {
    _sheetReadCache_ = {}; _objReadCache_ = {};
    return handleRequest({ parameter: Object.assign({}, params, { token: 'local', action: action }), postData: { contents: JSON.stringify(body || {}) } });
  };
};
