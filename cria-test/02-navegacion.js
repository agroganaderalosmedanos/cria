
const NAV = [
  { section: 'Cría', icon: 'ti-cow', defaultPage: 'dashboard', items: [
    { k: 'dashboard',            icon: 'ti-chart-bar',   label: 'Dashboard' },
    { k: 'dashboard_costos',     icon: 'ti-leaf',        label: 'Alimentación y Veterinaria' },
    { k: 'cesiones_cria',        icon: 'ti-arrow-right', label: 'Cesiones' },
    { k: 'indices_reproduccion', icon: 'ti-activity',    label: 'Índices de reproducción' },
    { k: 'costo_iatf',           icon: 'ti-needle',      label: 'Costo IATF' },
    { k: 'estado_vientres',       icon: 'ti-heartbeat',   label: 'Estado de Vientres' },
    { k: 'servicios',            icon: 'ti-heart',       label: 'Servicios' },
    { k: 'tactos',               icon: 'ti-stethoscope', label: 'Tactos' },
    { k: 'abortos',              icon: 'ti-ban',         label: 'Abortos' },
    { k: 'pariciones',           icon: 'ti-baby',        label: 'Pariciones' },
    { k: 'curva_nacimientos',    icon: 'ti-chart-line',  label: 'Curva de Nacimientos' },
    { k: 'mortandad_analisis',   icon: 'ti-skull',       label: 'Análisis de Mortandad' },
    { k: 'destetes',             icon: 'ti-checklist',   label: 'Destetes' },
  ]},
  { section: 'Recría', icon: 'ti-arrow-up-circle', defaultPage: 'recria_dashboard', items: [
    { k: 'recria_dashboard', icon: 'ti-chart-bar',  label: 'Dashboard' },
    { k: 'recria_dashboard_costos', icon: 'ti-coin', label: 'Costos' },
    { k: 'cesiones_recria',  icon: 'ti-arrow-right', label: 'Cesiones' },
  ]},
  { section: 'Terminación', icon: 'ti-meat', defaultPage: 'engorde', items: [
    { k: 'engorde',              icon: 'ti-chart-bar',      label: 'Dashboard' },
    { k: 'engorde_pesadas',      icon: 'ti-scale',          label: 'Pesadas' },
    { k: 'engorde_costos',       icon: 'ti-coin',           label: 'Costos' },
    { k: 'engorde_comparacion',  icon: 'ti-arrows-diff',    label: 'Comparación' },
    { k: 'engorde_proyeccion',   icon: 'ti-calendar-event', label: 'Proyección de salidas' },
    { k: 'engorde_cierre',       icon: 'ti-telescope',      label: 'Proyección de costos' },
    { k: 'engorde_historial',    icon: 'ti-history',        label: 'Historial de lotes' },
  ]},
  { section: 'Margen Bruto Ganadero', icon: 'ti-report-analytics', defaultPage: 'margenbruto', items: [
    { k: 'margenbruto', icon: 'ti-chart-pie', label: 'Margen Bruto' },
    { k: 'ia',          icon: 'ti-sparkles',  label: 'Análisis IA' },
  ]},
  { section: 'Acciones Comunes', icon: 'ti-folders', defaultPage: 'stock_hacienda', items: [
    { k: 'stock_hacienda',       icon: 'ti-list',            label: 'Stock de Hacienda' },
    { k: 'movimientos',          icon: 'ti-transfer',        label: 'Movimientos de Hacienda' },
    { k: 'compras_hacienda',     icon: 'ti-shopping-cart',   label: 'Compras de Hacienda' },
    { k: 'ventas',               icon: 'ti-cash',            label: 'Ventas de Hacienda' },
    { k: 'insumos',              icon: 'ti-leaf',            label: 'Insumos y Veterinaria' },
    { k: 'insumos_precios',      icon: 'ti-calendar-dollar', label: 'Insumos — Precios del mes' },
    { k: 'superficie_actividad', icon: 'ti-map-2',           label: 'Hectáreas por actividad y EV' },
    { k: 'pesadas',              icon: 'ti-scale',           label: 'Pesadas' },
    { k: 'sueldos',              icon: 'ti-user-dollar',     label: 'Sueldos' },
    { k: 'mortandad',            icon: 'ti-skull',           label: 'Mortandad' },
    { k: 'cotizacion',           icon: 'ti-currency-dollar', label: 'Cotización U$S' },
    { k: 'precios_valorizacion', icon: 'ti-tag',             label: 'Hacienda — Precios del mes' },
    { k: 'importar_fielddata',   icon: 'ti-file-import',     label: 'Importar Fielddata' },
    { k: 'importar_facturas',    icon: 'ti-file-invoice',    label: 'Importar facturas veterinaria' },
  ]},
  { section: 'Configuración', icon: 'ti-settings', defaultPage: 'config', items: [
    { k: 'config',   icon: 'ti-adjustments', label: 'Configuración' },
    { k: 'abm',      icon: 'ti-database',    label: 'ABM' },
    { k: 'campanas', icon: 'ti-calendar',    label: 'Campañas' },
  ]},
];

async function goto(page) {
  // v298 -- si se sale del Dashboard de Cría, las pantallas proponen su campaña
  if (S.page === 'dashboard' || S.page === 'dashboard_costos') {
    const cA = (S.cache.campanas || []).find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
    S._campHistDesdeDash = { camp: S._dashCampana || (cA ? cA.campana_id : ''), page }; // v301 -- vale solo para esta pantalla
    S._campHist = {};
  } else if (page !== S.page) {
    S._campHistDesdeDash = null; // v301 -- al pasar a otra pantalla deja de proponer la del Dashboard
  }
  S.page = page;
  S.sidebarOpen = false;
  render(); // render inmediato para que el ítem del menú se ponga activo
  const entityMap = { servicios: 'servicios', tactos: 'tactos', abortos: 'abortos', pariciones: 'pariciones', mortandad: 'mortandad', destetes: 'destetes', movimientos: 'movimientos', ventas: 'ventas', insumos: 'consumos_insumos', sueldos: 'sueldos', compras_hacienda: 'compras_hacienda' };
  if (entityMap[page] && !S.cache[entityMap[page]]) {
    S.loading = true; render();
    try { await loadEntity(entityMap[page]); } catch (err) { toast(err.message, 'err'); }
    S.loading = false;
  }
  // Tactos, Abortos y Pariciones necesitan la caché de Servicios para filtrar rodeos con servicio registrado
  if ((page === 'tactos' || page === 'abortos' || page === 'pariciones') && !S.cache.servicios) {
    try { await loadEntity('servicios'); } catch (err) { /* silencioso */ }
  }
  // v298 -- el selector de campaña propone la más nueva con pariciones
  if (['abortos','destetes','curva_nacimientos'].includes(page) && !S.cache.pariciones) {
    try { await loadEntity('pariciones'); render(); } catch (err) { /* silencioso */ }
  }
  // Estas pantallas necesitan el catálogo de Campañas para el selector de
  // "Campaña" en sus formularios de carga (propuesta por fecha, editable).
  // Normalmente ya está cargado por el paquete inicial (initBundle), esto es
  // solo una red de seguridad para el caso de entrar a la página antes de que
  // ese paquete termine.
  if ((page === 'servicios' || page === 'ventas' || page === 'movimientos' || page === 'cesiones_cria' || page === 'cesiones_recria' || page === 'compras_hacienda' || page === 'insumos' || page === 'dashboard' || page === 'dashboard_costos' || page === 'recria_dashboard' || page === 'recria_dashboard_costos' || page === 'engorde' || page === 'engorde_costos' || page === 'engorde_comparacion' || page === 'engorde_proyeccion' || page === 'engorde_cierre' || page === 'engorde_historial' || page === 'tactos') && !S.cache.campanas) {
    try { await loadEntity('campanas'); } catch (err) { /* silencioso */ }
  }
  // Destetes necesita la caché de Tactos para filtrar rodeos con vacas preñadas confirmadas.
  // Pariciones también la necesita ahora, para el aviso de "cuántas vacas faltan parir".
  if ((page === 'destetes' || page === 'pariciones') && !S.cache.tactos) {
    try { await loadEntity('tactos'); } catch (err) { /* silencioso */ }
  }
  // Si el Resumen fue invalidado por un registro reciente (Pariciones/Destetes/Mortandad/Abortos),
  // se recarga automáticamente al volver a visitarlo.
  if (page === 'dashboard' || page === 'dashboard_costos') {
    const t = setTimeout(() => { if (!S.dashboard) { S.dashboardError = 'La conexión tardó demasiado.'; render(); } }, 15000);
    const loads = [];
    if (!S.cache.movimientos)      loads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.ventas)           loads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.consumos_insumos) loads.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.compras_hacienda) loads.push(loadEntity('compras_hacienda').catch(()=>{}));
    if (!S.cache.sueldos)          loads.push(loadEntity('sueldos').catch(()=>{}));
    if (!S.cache.pesadas)          loads.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.rodeo_productos)  loads.push(loadEntity('rodeo_productos').catch(()=>{}));
    if (!S.cache.productos)        loads.push(loadEntity('productos').catch(()=>{}));
    if (!S.cache.mortandad)        loads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)          loads.push(loadEntity('abortos').catch(()=>{}));
    // OJO — faltaban estos dos: el panel "Vacas — resumen de la campaña" (al
    // final del Dashboard) necesita Tactos y Pariciones para calcular
    // Preñadas/Pendientes por rodeo. Sin ellos, si el usuario entraba directo
    // al Dashboard sin haber visitado antes Tactos o Pariciones en esa misma
    // sesión, el cálculo corría con esos datos vacíos — mostrando "Sin Tacto
    // final cargado" en TODOS los rodeos, aunque sí estuviera cargado.
    if (!S.cache.tactos)           loads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones)       loads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.servicios)        loads.push(loadEntity('servicios').catch(()=>{}));
    Promise.all(loads).then(() => { clearTimeout(t); render(); }).catch(err => { clearTimeout(t); render(); });
  }
  if (page === 'costo_iatf') {
    // v286 -- honorarios/gastos (hoja Sueldos), servicios y tactos de la campaña
    const ciLoads = [
      loadEntity('sueldos', true).catch(()=>{}),
      loadEntity('servicios', true).catch(()=>{}),
      loadEntity('tactos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}), // v301 -- pajuelas, pack y remedios de IATF
      loadEntity('compras_insumos', true).catch(()=>{}),
    ];
    if (!S.cache.campanas) ciLoads.push(loadEntity('campanas').catch(()=>{}));
    S.loading = true; render(); await Promise.all(ciLoads); S.loading = false;
  }
  if (page === 'mortandad_analisis') {
    const maLoads = [];
    if (!S.cache.pariciones)  maLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.mortandad)   maLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)     maLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.movimientos) maLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.campanas)    maLoads.push(loadEntity('campanas').catch(()=>{}));
    // v321 -- "No van a nacer" y Estado de Vientres usan Tactos, Servicios y Ventas: antes no se cargaban y daba 0
    if (!S.cache.tactos)      maLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.servicios)   maLoads.push(loadEntity('servicios').catch(()=>{}));
    if (!S.cache.ventas)      maLoads.push(loadEntity('ventas').catch(()=>{}));
    if (maLoads.length) { S.loading = true; render(); await Promise.all(maLoads); S.loading = false; }
  }
  if (page === 'indices_reproduccion') {
    // Antes esta pantalla pedía su propio snapshot aparte (S.indicesData, vía
    // apiCall('dashboard')) — un cálculo plano, siempre "a hoy", sin ninguna
    // noción de campaña. Ahora se calcula en el frontend a partir de estos
    // datos crudos, filtrados por la campaña elegida (ver
    // datosReproduccionCampana_ / calcKpisReproduccionJS_), así queda
    // consistente con el resto del sistema y permite comparar una campaña
    // contra otra.
    const irLoads = [];
    if (!S.cache.tactos)     irLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones) irLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.destetes)   irLoads.push(loadEntity('destetes').catch(()=>{}));
    if (!S.cache.abortos)    irLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.mortandad)  irLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.servicios)  irLoads.push(loadEntity('servicios').catch(()=>{}));
    if (!S.cache.campanas)   irLoads.push(loadEntity('campanas').catch(()=>{}));
    if (irLoads.length) { S.loading = true; render(); await Promise.all(irLoads); S.loading = false; }
  }
  if (page === 'estado_vientres') {
    // Mismos datos que necesitaba el panel "Vacas — resumen de la campaña" cuando
    // vivía en el Dashboard: Tactos y Pariciones para Preñadas/Pendientes, más
    // Movimientos/Ventas (redistribución de preñez entre rodeos) y Mortandad/
    // Abortos (bajas). Servicios se usa para el mismo filtro "rodeos con servicio
    // registrado" que usan Tactos/Abortos/Pariciones.
    const evLoads = [];
    if (!S.cache.movimientos) evLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.ventas)      evLoads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.tactos)      evLoads.push(loadEntity('tactos').catch(()=>{}));
    if (!S.cache.pariciones)  evLoads.push(loadEntity('pariciones').catch(()=>{}));
    if (!S.cache.mortandad)   evLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.abortos)     evLoads.push(loadEntity('abortos').catch(()=>{}));
    if (!S.cache.servicios)   evLoads.push(loadEntity('servicios').catch(()=>{}));
    if (evLoads.length) { S.loading = true; render(); await Promise.all(evLoads); S.loading = false; }
  }
  if (page === 'importar_fielddata') {
    // v257 -- El importador cruza contra Consumos/Traslados de insumos, la
    // huella y las equivalencias guardadas. Se recargan siempre (force) para
    // no comparar contra datos viejos de la sesion.
    const fdLoads = [
      loadEntity('compras_insumos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}),
      loadEntity('traslados_insumos', true).catch(()=>{}),
      loadEntity('ajustes_insumos', true).catch(()=>{ S.cache.ajustes_insumos = []; }), // v284 -- stock a la fecha en Tratamientos
      loadEntity('servicios', true).catch(()=>{}), // v301 -- ventana de IATF (dispositivo → inseminación) en Tratamientos
      loadEntity('fielddata_importados', true).catch(()=>{ S.cache.fielddata_importados = []; }),
      loadEntity('fielddata_equivalencias', true).catch(()=>{ S.cache.fielddata_equivalencias = []; }),
    ];
    if (!S.cache.campanas) fdLoads.push(loadEntity('campanas').catch(()=>{}));
    if (!S.stock) fdLoads.push(loadStock().catch(()=>{}));
    S.loading = true; render(); await Promise.all(fdLoads); S.loading = false;
  }
  if (page === 'importar_facturas') {
    // v278 -- Para saber si una factura ya se importó (huella) y cruzar con las compras.
    const fvLoads = [
      loadEntity('compras_insumos', true).catch(()=>{}),
      loadEntity('consumos_insumos', true).catch(()=>{}),
      loadEntity('ajustes_insumos', true).catch(()=>{ S.cache.ajustes_insumos = []; }),
      loadEntity('fielddata_importados', true).catch(()=>{ S.cache.fielddata_importados = []; }),
      loadEntity('fielddata_equivalencias', true).catch(()=>{ S.cache.fielddata_equivalencias = []; }),
    ];
    S.loading = true; render(); await Promise.all(fvLoads); S.loading = false;
  }
  if (page === 'movimientos') {
    // Cargar todo en paralelo para evitar múltiples re-renders
    const movPromises = [];
    if (!S.stock) movPromises.push(loadStock().catch(() => {}));
    if (!S.cache.ventas) movPromises.push(loadEntity('ventas').catch(() => {}));
    if (S.corralesStock === undefined) movPromises.push(loadCorralesStock().catch(() => {}));
    if (movPromises.length) await Promise.all(movPromises);
  }
  if ((page === 'stock_hacienda' || page === 'insumos') && !S.stock) {
    try {
      await loadStock();
      // Re-renderizar stock actual una vez cargado
      if (page === 'stock_hacienda') {
        const el = document.getElementById('sh-stock-actual');
        if (el) el.innerHTML = buildStockTable_(S.stock || [], '', '');
        // Repoblar categorías en los selects
        const catSel = document.getElementById('sh-stock-cat');
        if (catSel && (S.stock||[]).length) {
          const cats = [...new Set((S.stock||[]).map(s=>s.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
          catSel.innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c=>`<option value="${c}">${c}</option>`).join('');
        }
      }
    } catch (err) { /* silencioso */ }
  }
  if (['superficie_actividad', 'dashboard', 'dashboard_costos', 'recria_dashboard', 'recria_dashboard_costos', 'margenbruto'].includes(page) || page.startsWith('engorde')) { // v333
    for (const e of ['superficie_actividad', 'ev_coeficientes', 'campanas']) { if (!S.cache[e]) { try { await loadEntity(e); } catch (err) { S.cache[e] = S.cache[e] || []; } } }
  }
  if (page === 'insumos_precios') { // v330
    for (const e of ['campanas', 'compras_insumos', 'consumos_insumos']) { if (!S.cache[e]) { try { await loadEntity(e); } catch (err) { /* silencioso */ } } }
    if (!(S.catalogs && S.catalogs.productos && S.catalogs.productos.length)) { try { await loadCatalogs(); } catch (err) { /* silencioso */ } }
  }
  if (page === 'insumos' && !S.cache.compras_insumos) {
    try { await loadEntity('compras_insumos'); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos' && !S.cache.productos) {
    try { await loadEntity('productos'); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos') {
    // Siempre refrescar catálogo al entrar a Insumos para que por_campo esté actualizado
    try { await loadCatalogs(); } catch (err) { /* silencioso */ }
  }
  if (page === 'insumos' && !S.stockProductos) {
    try { await loadStockProductos(); } catch (err) { toast(err.message, 'err'); }
  }
  if (page.startsWith('engorde')) {
    // Cargar todo en paralelo
    const engPromises = [];
    if (!S.stock)                    engPromises.push(loadStock().catch(()=>{}));
    if (!S.cache.pesadas)            engPromises.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.ventas)             engPromises.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.consumos_insumos)   engPromises.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.compras_insumos)    engPromises.push(loadEntity('compras_insumos').catch(()=>{}));
    if (!S.cache.movimientos)        engPromises.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.sueldos)            engPromises.push(loadEntity('sueldos').catch(()=>{}));
    if (engPromises.length) await Promise.all(engPromises);
    // Intentar cargar cotización desde localStorage si no vino de la API
    if (!S.corralesTipoCambio || !S.corralesTipoCambio.length) {
      try {
        const cached = JSON.parse(localStorage.getItem('lm_tipo_cambio') || 'null');
        if (cached && cached.length) S.corralesTipoCambio = cached;
      } catch(e) {}
    }
    if (S.corralesTipoCambio === undefined) { try { await loadCorralesStock(); } catch (err) { /* silencioso */ } }
    // Inicializar corral seleccionado con el primero de Engorde que tenga animales
    if (!egGetCorralId()) {
      const rEng = rodeosEngordeValidos_();
      if (rEng.length) egSetCorralId(String(rEng[0].rodeo_id));
    }
  }
  if (page === 'cesiones_cria' || page === 'cesiones_recria') {
    if (!S.cache.movimientos)     { try { await loadEntity('movimientos'); } catch(e){} }
    if (!S.cache.egresos_recria)  { try { await loadEntity('egresos_recria'); } catch(e){} }
    if (!S.cache.pesadas)         { try { await loadEntity('pesadas'); } catch(e){} }
    if (!S.resumenRecria)         { try { S.resumenRecria = await apiCall('resumenRecria'); } catch(e){} }
  }
  if (page === 'recria_dashboard' || page === 'recria_dashboard_costos') {
    const recLoads = [];
    if (!S.resumenRecria)           recLoads.push(apiCall('resumenRecria').then(d=>{ S.resumenRecria=d; }).catch(()=>{}));
    if (!S.cache.pesadas)           recLoads.push(loadEntity('pesadas').catch(()=>{}));
    if (!S.cache.ventas)            recLoads.push(loadEntity('ventas').catch(()=>{}));
    if (!S.cache.egresos_recria)    recLoads.push(loadEntity('egresos_recria').catch(()=>{}));
    if (!S.cache.consumos_insumos)  recLoads.push(loadEntity('consumos_insumos').catch(()=>{}));
    if (!S.cache.destetes)          recLoads.push(loadEntity('destetes').catch(()=>{}));
    if (!S.cache.movimientos)       recLoads.push(loadEntity('movimientos').catch(()=>{}));
    if (!S.cache.mortandad)         recLoads.push(loadEntity('mortandad').catch(()=>{}));
    if (!S.cache.sueldos)           recLoads.push(loadEntity('sueldos').catch(()=>{}));
    if (!S.cache.precios_internos)  recLoads.push(loadEntity('precios_internos').catch(()=>{}));
    if (recLoads.length) await Promise.all(recLoads);
  }
  if (page === 'margenbruto') {
    if (!S.cache.precios_internos)   { try { await loadEntity('precios_internos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.campanas)           { try { await loadEntity('campanas'); } catch (err) { /* silencioso */ } }
    if (!S.resumenRecria)            { try { S.resumenRecria = await apiCall('resumenRecria'); } catch (err) { /* silencioso */ } }
    if (!S.cache.ventas)             { try { await loadEntity('ventas'); } catch (err) { /* silencioso */ } }
    if (!S.cache.egresos_recria)     { try { await loadEntity('egresos_recria'); } catch (err) { /* silencioso */ } }
    if (!S.cache.consumos_insumos)   { try { await loadEntity('consumos_insumos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.destetes)           { try { await loadEntity('destetes'); } catch (err) { /* silencioso */ } }
    if (!S.cache.movimientos)        { try { await loadEntity('movimientos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.sueldos)            { try { await loadEntity('sueldos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.mortandad)          { try { await loadEntity('mortandad'); } catch (err) { /* silencioso */ } }
    if (!S.cache.abortos)            { try { await loadEntity('abortos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.tactos)             { try { await loadEntity('tactos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.servicios)          { try { await loadEntity('servicios'); } catch (err) { /* silencioso */ } }
    if (!S.cache.pesadas)            { try { await loadEntity('pesadas'); } catch (err) { /* silencioso */ } }
    // OJO — bug corregido acá: a esta pantalla le faltaban tres entidades que
    // SÍ carga cada Dashboard individual (Cría en particular) antes de calcular
    // sus totales — compras_hacienda (sin esto, "Compras de hacienda" da $0),
    // productos (sin esto, egPrecioVigenteProducto_ no encuentra precio y
    // "Alimentación" también da $0) y rodeo_productos. Si el usuario entraba
    // directo a Margen Bruto sin haber visitado antes cada Dashboard individual
    // en esa misma sesión (con esos caches ya tibios de esa visita), el cálculo
    // "silencioso" que hace esta pantalla corría con datos incompletos —
    // subestimando Egresos de las tres actividades por igual.
    if (!S.cache.compras_hacienda)   { try { await loadEntity('compras_hacienda'); } catch (err) { /* silencioso */ } }
    // v270 -- el Control (y el costo de insumos) usan las compras de insumos; el Control mira también Pariciones
    if (!S.cache.compras_insumos)    { try { await loadEntity('compras_insumos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.pariciones)         { try { await loadEntity('pariciones'); } catch (err) { /* silencioso */ } }
    if (!S.cache.fielddata_importados) { try { await loadEntity('fielddata_importados'); } catch (err) { S.cache.fielddata_importados = []; } } // v271 -- "Está bien así" del Control
    if (!S.cache.productos)          { try { await loadEntity('productos'); } catch (err) { /* silencioso */ } }
    if (!S.cache.rodeo_productos)    { try { await loadEntity('rodeo_productos'); } catch (err) { /* silencioso */ } }
    if (!S.stock)                    { try { await loadStock(); } catch (err) { /* silencioso */ } }
    if (!S.dashboard)                { try { await loadDashboard(); } catch (err) { /* silencioso */ } }
    if (S.corralesTipoCambio === undefined) {
      try { await loadCorralesStock(); } catch (err) { /* silencioso */ }
    }
    if (!S.margenBruto) {
      if (!S.margenBrutoPeriodo) S.margenBrutoPeriodo = periodoPreset_('anio');
      try { await calcularMargenBruto_(); } catch (err) { toast(err.message, 'err'); }
    }
    S._mbCargaIntentada = true; // v320
  }
  render();
}

function render() {
  const root = document.getElementById('root');

  if (S._loading) {
    root.innerHTML = `
    <div style="min-height:100vh;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px">
      <img src="https://agroganaderalosmedanos.github.io/isologo.png" style="width:90px;animation:lm-pulse 1.5s ease-in-out infinite">
      <div style="text-align:center">
        <div style="font-family:var(--serif);font-size:26px;font-weight:700;color:var(--text);margin-bottom:6px">Agroganadera Los Médanos</div>
        <div style="font-size:14px;color:var(--text2)">${S._loadingMsg||'Cargando…'}</div>
      </div>
      <div style="display:flex;gap:8px">
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite 0s"></div>
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite .2s"></div>
        <div style="width:8px;height:8px;border-radius:50%;background:var(--green);animation:lm-bounce 1.2s ease-in-out infinite .4s"></div>
      </div>
    </div>
    <style>
      @keyframes lm-pulse{0%,100%{opacity:.7}50%{opacity:1}}
      @keyframes lm-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
    </style>`;
    return;
  }

  if (S.page === 'setup') {
    root.innerHTML = buildSetup();
    attachSetupEvents();
    return;
  }
  // Guardar scroll del sidebar antes de reconstruir
  const sidebarNav = document.querySelector('.sidebar-nav');
  const savedScroll = sidebarNav ? sidebarNav.scrollTop : 0;

  root.innerHTML = buildShell();
  attachShellEvents();

  // Restaurar scroll del sidebar
  const newSidebarNav = document.querySelector('.sidebar-nav');
  if (newSidebarNav && savedScroll > 0) {
    newSidebarNav.scrollTop = savedScroll;
  }
}

// Exponer funciones clave en window para que los onclick inline puedan acceder
setTimeout(() => { window.goto = goto; window.render = render; }, 0);

function buildShell() {
  // Determinar sección activa
  const activeSection = NAV.find(sec => sec.items.some(it => it.k === S.page));
  // Secciones expandidas: la activa + las que el usuario haya expandido manualmente
  if (!S._expandedSections) S._expandedSections = {};
  if (!S.hasOwnProperty('_manuallyClosed')) S._manuallyClosed = null;
  // Auto-expandir la sección activa solo si ninguna está abierta Y el usuario no la cerró
  const anyOpen = Object.values(S._expandedSections).some(Boolean);
  if (activeSection && !anyOpen && S._manuallyClosed !== activeSection.defaultPage) {
    S._expandedSections = { [activeSection.defaultPage]: true };
  }

  const navHtml = NAV.map(sec => {
    const isActive   = sec === activeSection;
    const isExpanded = !!S._expandedSections[sec.defaultPage];
    return `
    <button class="nav-section-btn${isActive ? ' active-sec' : ''}"
      onclick="
        const wasOpen = !!(window.S._expandedSections || {})['${sec.defaultPage}'];
        window.S._expandedSections = {};
        if (wasOpen) {
          window.S._manuallyClosed = '${sec.defaultPage}';
          render();
        } else {
          window.S._manuallyClosed = null;
          window.S._expandedSections['${sec.defaultPage}'] = true;
          goto('${sec.defaultPage}');
        }
      ">
      <span style="font-size:15px">${{'Cría':'🐄','Recría':'🌱','Terminación':'🏭','Margen Bruto Ganadero':'📊','Acciones Comunes':'📁','Configuración':'⚙️'}[sec.section]||''}</span>
      <span>${sec.section}</span>
      <i class="ti ${isExpanded ? 'ti-chevron-down' : 'ti-chevron-right'}" style="margin-left:auto;font-size:12px;opacity:.6" aria-hidden="true"></i>
    </button>
    ${isExpanded ? sec.items.map(it => `
      <button class="nav-item ${S.page === it.k ? 'active' : ''}" data-nav="${it.k}" style="padding-left:32px;font-size:12.5px;color:rgba(255,255,255,.75)">
        <i class="ti ${it.icon} nav-icon" style="font-size:13px;opacity:.7" aria-hidden="true"></i>${it.label}
      </button>
    `).join('') : ''}
  `;}).join('');

  return `
  <div class="app-shell">
    <div class="sidebar ${S.sidebarOpen ? 'open' : ''}">
      <div class="sidebar-brand">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <img src="https://agroganaderalosmedanos.github.io/isologo.png" style="width:42px;">
          <div>
            <div style="font-size:9.5px;font-weight:600;color:rgba(255,255,255,0.5);letter-spacing:.10em;text-transform:uppercase">Agroganadera</div>
            <div style="font-family:var(--serif);font-size:15px;font-weight:700;color:#fff;line-height:1.15">Los Médanos</div>
          </div>
        </div>
        <div class="farm-sub" style="font-size:10.5px;color:rgba(255,255,255,0.45);margin-bottom:10px">Gestión de cría</div>
        <a href="https://agroganaderalosmedanos.github.io/" class="btn-inicio-sidebar" title="Volver al inicio">← Inicio</a>
        <br><button class="btn-logout-sidebar" onclick="loginClear()">⎋ Cerrar sesión</button>
      </div>
      <div class="sidebar-nav">${navHtml}</div>
      <div class="sidebar-footer">
        <span class="sync-dot ${S.syncStatus === 'busy' ? 'busy' : S.syncStatus === 'bad' ? 'bad' : 'ok'}" id="sync-dot"></span>
        ${S.syncStatus === 'bad' ? 'Sin conexión' : 'Conectado a Sheets'}
      </div>
    </div>
    <div class="main">
      <div class="topbar">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="mobile-menu-btn" id="btn-menu">☰</button>
          <div>
            ${S.page !== 'home' && pageTitle(S.page) ? `<h1>${pageTitle(S.page)}</h1>` : ''}
            ${S.page !== 'home' ? `<div class="topbar-sub">${pageSubtitle(S.page)}</div>` : ''}
          </div>
        </div>
      </div>
      <div class="content" id="content"${S.page === 'importar_fielddata' ? ' style="max-width:none"' : ''}>${buildPage(S.page)}</div>
    </div>
  </div>
  `;
}

function pageTitle(p) {
  const titles = {
    dashboard: 'Resultados Económicos Cría', dashboard_costos: 'Alimentación y Veterinaria', indices_reproduccion: 'Índices de Reproducción', costo_iatf: 'Costo IATF', estado_vientres: 'Estado de Vientres', precios_valorizacion: 'Precios para Valorización de Stock', servicios: 'Servicios', tactos: 'Tactos',
    abortos: 'Abortos', pariciones: 'Pariciones', mortandad: 'Mortandad',
    home: '', recria_dashboard: 'Dashboard Recría', recria_dashboard_costos: 'Dashboard Recría', campanas: 'Campañas', cesiones_cria: 'Cesiones — Cría a Recría', cesiones_recria: 'Cesiones — Recría a Terminación', destetes: 'Destetes', movimientos: 'Movimientos de Hacienda', ventas: 'Ventas de Hacienda', stock_hacienda: 'Stock de Hacienda', compras_hacienda: 'Compras de Hacienda', insumos: 'Insumos', margenbruto: 'Margen Bruto Ganadero', config: 'Configuración', abm: 'ABM — Catálogos', precios_valorizacion: 'Hacienda — Precios del mes', cotizacion: 'Cotización U$S', sueldos: 'Sueldos', pesadas: 'Pesadas', engorde: 'Resultado Económico Terminación', engorde_costos: 'Resultado Económico Terminación', engorde_comparacion: 'Resultado Económico Terminación', engorde_proyeccion: 'Resultado Económico Terminación', engorde_cierre: 'Resultado Económico Terminación', engorde_historial: 'Resultado Económico Terminación', engorde_pesadas: 'Pesadas — Engorde', importar_fielddata: 'Importar Fielddata', importar_facturas: 'Importar facturas veterinaria', insumos_precios: 'Insumos — Precios del mes', superficie_actividad: 'Hectáreas por actividad y EV',
  };
  return titles[p] || p;
}
function pageSubtitle(p) {
  const subs = {
    dashboard: 'Ingresos, egresos y margen por campaña', precios_valorizacion: 'Un registro por mes — el sistema usa el más reciente al generar informes', indices_reproduccion: 'Índices de preñez, parición y destete por rodeo', costo_iatf: 'Lo que costó la IATF de la campaña: productos y honorarios marcados como IATF',
    estado_vientres: 'Preñadas, paridas, abortadas, muertas y pendientes de parir por rodeo',
    servicios: 'IATF y servicio con toros a campo',
    tactos: 'Resultado de tacto por rodeo',
    abortos: 'Registro de gestaciones interrumpidas',
    pariciones: 'Conteo de nacimientos por rodeo',
    mortandad: 'Mortandad de terneros entre nacimiento y destete',
    destetes: 'Terneros destetados, caravaneados al plantel',
    movimientos: 'Transferencias de animales entre rodeos y saldo inicial',
    ventas: 'Registro de ventas y baja de stock',
    insumos: 'Compras y consumos de alimentación y veterinaria',
    margenbruto: 'Resultado económico consolidado de las tres actividades',
    config: 'Conexión con la planilla de datos',
    importar_fielddata: 'Cruce de los exports de Fielddata contra el sistema — insumos (rollos, sales, concentrado, calostro, rumex) y hacienda',
    importar_facturas: 'Facturas PDF de veterinaria — medicamentos al stock con su precio y control de compras',
  };
  return subs[p] || '';
}

function buildPage(page) {
  if (S.loading) return '<div class="loader"><div class="spinner"></div>Cargando datos…</div>';
  switch (page) {
    case 'home':       return buildHome();
    case 'dashboard':
    case 'dashboard_costos': return buildDashboard();
    case 'servicios':  return buildServicios();
    case 'tactos':     return buildTactos();
    case 'abortos':    return buildAbortos();
    case 'pariciones': return buildPariciones();
    case 'curva_nacimientos': return buildCurvaNacimientos();
    case 'mortandad_analisis': return buildMortandadAnalisis();
    case 'mortandad':  return buildMortandad();
    case 'destetes':   return buildDestetes();
    case 'movimientos': return buildMovimientos();
    case 'ventas':      return buildVentas();
    case 'insumos':     return buildInsumos();
    case 'insumos_precios': return buildInsumosPrecios330_();
    case 'superficie_actividad': return buildSuperficie333_();
    case 'margenbruto': return buildMargenBruto();
    case 'recria_dashboard':
    case 'recria_dashboard_costos':  return buildRecriaDashboard();
    case 'cesiones_cria':     return buildCesionesCria();
    case 'cesiones_recria':   return buildCesionesRecria();
    case 'engorde':
    case 'engorde_costos':
    case 'engorde_comparacion':
    case 'engorde_proyeccion':
    case 'engorde_cierre':
    case 'engorde_historial': return buildEngorde();
    case 'engorde_pesadas':   return buildEngordePesadasPage();
    case 'engorde_alim':    return buildEngordeAlim();
    case 'sueldos':          return buildSueldos();
    case 'indices_reproduccion': return buildIndicesReproduccion();
    case 'costo_iatf': return buildCostoIatf();
    case 'estado_vientres': return buildEstadoVientres();
    case 'compras_hacienda':     return buildComprasHacienda();
    case 'precios_valorizacion':  return buildPreciosValPage();
    case 'ia':           return buildIA();
    case 'stock_hacienda': return buildStockHacienda();
    case 'pesadas':      return buildPesadas();
    case 'cotizacion':  return buildCotizacion();
    case 'config':     return buildConfig();
    case 'abm':
      if (S.abmTab === 'corrales' && !S.cache.config_corral) {
        loadEntity('config_corral', true).catch(()=>{ S.cache.config_corral = []; }).then(render);
      }
      return buildABM();
    case 'campanas':    return buildCampanas();
    case 'importar_fielddata': return buildImportarFielddata();
    case 'importar_facturas': return buildImportarFacturas();
    default: return '';
  }
}

function buildSetup() {
  return `
  <div class="setup-wrap">
    <div style="text-align:center;margin-bottom:24px">
      <div style="font-size:28px;margin-bottom:8px">⛭</div>
      <div style="font-family:var(--serif);font-size:22px;font-weight:600">Los Médanos</div>
      <div style="font-size:13px;color:var(--text2);margin-top:2px">Configuración inicial — gestión de cría</div>
    </div>
    <div class="panel">
      <div class="panel-title">Conectar con la planilla de datos</div>
      <p style="font-size:12.5px;color:var(--text2);margin-bottom:16px;line-height:1.6">
        Pegá la URL de la API (Apps Script Web App) y el token de acceso. Estos datos quedan guardados solo en este navegador.
      </p>
      <div class="fgrid" style="flex-direction:column">
        <div class="fg">
          <label>URL de la API <span class="opt">(termina en /exec)</span></label>
          <input type="text" id="su-url" placeholder="https://script.google.com/macros/s/.../exec" value="${S.apiUrl}">
        </div>
        <div class="fg">
          <label>Token de acceso</label>
          <input type="password" id="su-token" placeholder="Token configurado en el script" value="${S.apiToken}">
        </div>
      </div>
      <div id="su-status" style="margin-top:10px;font-size:12.5px"></div>
      <button class="btn btn-primary" id="su-save" style="margin-top:14px;width:100%;justify-content:center">Conectar</button>
    </div>
  </div>`;
}
function attachSetupEvents() {
  document.getElementById('su-save').onclick = async () => {
    const url = document.getElementById('su-url').value.trim();
    const token = document.getElementById('su-token').value.trim();
    const statusEl = document.getElementById('su-status');
    if (!url || !token) { statusEl.textContent = 'Completá ambos campos.'; statusEl.style.color = 'var(--red)'; return; }
    S.apiUrl = url; S.apiToken = token;
    statusEl.textContent = 'Probando conexión…'; statusEl.style.color = 'var(--text2)';
    try {
      await loadCatalogs();
      save();
      toast('Conectado correctamente', 'ok');
      S.page = 'dashboard';
      await loadDashboard();
      render();
    } catch (err) {
      statusEl.textContent = 'Error: ' + err.message; statusEl.style.color = 'var(--red)';
    }
  };
}

function attachShellEvents() {
  document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    // Scroll active nav item into view after navigation
    goto(b.dataset.nav).then(() => {
      const active = document.querySelector('.nav-item.active');
      if (active) active.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  });
  const menuBtn = document.getElementById('btn-menu');
  if (menuBtn) menuBtn.onclick = () => { S.sidebarOpen = !S.sidebarOpen; render(); };
  attachPageEvents(S.page);
}

function attachPageEvents(page) {
  const fns = {
    dashboard: attachDashboardEvents, dashboard_costos: attachDashboardEvents, servicios: attachServiciosEvents, tactos: attachTactosEvents,
    abortos: attachAbortosEvents, pariciones: attachParicionesEvents, mortandad: attachMortandadEvents,
    destetes: attachDestetesEvents, movimientos: attachMovimientosEvents, ventas: attachVentasEvents, insumos: attachInsumosEvents, recria_dashboard: attachRecriaDashboardEvents, recria_dashboard_costos: attachRecriaDashboardEvents, cesiones_cria: attachCesionesCriaEvents, cesiones_recria: attachCesionesRecriaEvents, engorde: attachEngordeEvents, engorde_pesadas: attachEngordePesadasEvents, engorde_costos: attachEngordeEvents, engorde_comparacion: attachEngordeEvents, engorde_proyeccion: attachEngordeEvents, engorde_cierre: attachEngordeEvents, engorde_historial: attachEngordeEvents, margenbruto: attachMargenBrutoEvents, ia: attachIAEvents, stock_hacienda: attachStockHaciendaEvents, pesadas: attachPesadasEvents, cotizacion: attachCotizacionEvents, config: attachConfigEvents, abm: attachABMEvents, campanas: attachCampanasEvents, sueldos: attachSueldosEvents, indices_reproduccion: attachIndicesReproduccionEvents, costo_iatf: attachCostoIatfEvents, compras_hacienda: attachComprasHaciendaEvents, precios_valorizacion: attachPreciosValEvents, importar_fielddata: attachImportarFielddataEvents, importar_facturas: attachImportarFacturasEvents,
  };
  if (fns[page]) fns[page]();
}
