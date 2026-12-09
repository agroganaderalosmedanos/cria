function buildEngordeDashboard_(rodeosEng, fm) {
  // v315 -- la EI de Terminación se recalcula en cada render (como Cría y Recría).
  // Antes quedaba guardada en memoria desde el primer render, aunque los datos
  // (movimientos, cierres) todavía no hubieran terminado de cargar.
  _memoEiTerminacionCampana_ = {};
  if (!rodeosEng.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay corrales de Engorde. Creá rodeos con actividad "Engorde" en la hoja Rodeos.</div></div>';
  const moneda = S.engordeMoneda || 'ARS';

  // Antes esta lista se armaba escaneando el texto libre "campana" de Ventas
  // y Compras de Hacienda — una campaña sin ninguna Venta ni Compra cargada
  // en Terminación (por más que exista en el catálogo real y tenga Cesiones
  // o Movimientos) directamente no aparecía en el desplegable. Ahora se lee
  // del catálogo real de Campañas, igual que ya hacen Cría y Recría — así
  // TODAS las campañas creadas aparecen, tengan o no Ventas/Compras todavía.
  const campanas = [...new Set(
    (S.cache.campanas||[]).map(c=>c.nombre).filter(Boolean).filter(esCampanaValida_)
  )].sort((a,b)=>b.localeCompare(a));
  const campSelec = S._dashEngCampana || (campanas.includes(campActivaNombre314_()) ? campActivaNombre314_() : campanas[0]) || ''; // v314 -- por defecto la activa
  const campSelecField = S._dashEngCampo || '';
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];

  let h = '';

  // ── Selectores campaña + campo ──────────────────────────────────────
  h += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
      ${campanas.length
        ? `<select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:140px"
            onchange="S._dashEngCampana=this.value;render()">
            ${campanas.map(c=>`<option value="${c}" ${c===campSelec?'selected':''}>${c}${campEsActivaNombre314_(c)?' (activa)':''}</option>`).join('')}
          </select>`
        : '<span style="font-size:13px;color:var(--text3)">Sin campañas</span>'
      }
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campo:</label>
      <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:160px"
        onchange="S._dashEngCampo=this.value;render()">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}" ${String(c.campo_id)===String(campSelecField)?'selected':''}>${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Fecha de corte:</label>
      <input type="date" value="${S._corteEng||today()}" style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
        onchange="S._corteEng=this.value;render()">
      ${(S._corteEng||today())!==today()?`<button class="btn btn-ghost btn-sm" onclick="S._corteEng=null;render()" title="Volver a hoy">↺ Hoy</button>`:''}
    </div>
    <button class="btn btn-secondary btn-sm" onclick="exportarAuditoriaEngordeExcel_()" title="Descarga en Excel lo que se ve en esta pantalla, con la campaña, el campo y la fecha de corte elegidos">📊 Exportar a Excel</button>
  </div>`;

  // ── CÁLCULOS ECONÓMICOS ─────────────────────────────────────────────
  const rodeosEngFilt = campSelecField
    ? rodeosEng.filter(r => String(r.campo_id) === String(campSelecField))
    : rodeosEng;
  const rodeosEngIds = new Set(rodeosEngFilt.map(r=>String(r.rodeo_id)));

  // Fecha de corte: por defecto hoy. Ver nota en buildDashboard() (Cría).
  const corteEng = S._corteEng || today();
  // A partir de acá, dentro de ESTE dashboard puntual, fm() convierte a la cotización
  // de la fecha de corte en vez de la de hoy — no afecta a otras pestañas de Terminación
  // (Costos, Comparación, Proyección), que reciben su propio `fm` (today()) sin tocar.
  fm = p => fmonACorte_(p, moneda, corteEng);
  const stockACorteEng = stockPorRodeoACorte_(corteEng);

  // Puente entre el selector de campaña de Terminación (texto suelto "campana",
  // el mismo sistema viejo que usan Compras Hacienda/Ventas) y el catálogo real
  // de Campañas que usan los Movimientos (campana_id + fechas de inicio/fin) —
  // Movimientos NUNCA tuvo el campo de texto "campana". Se resuelve ACÁ ARRIBA
  // (antes de ventasEng) porque ese mismo agujero también afectaba a Ventas —
  // antes solo se filtraba por fecha de corte, nunca por campaña, contaminando
  // "Ventas de hacienda" del resumen y "Conciliación de Existencia" con el
  // histórico completo sin importar qué campaña estuviera seleccionada arriba.
  const campanaCatalogEng_ = (S.cache.campanas||[]).find(c => c.nombre === campSelec);
  const esCampanaActivaEng_ = !!(campanaCatalogEng_ && (campanaCatalogEng_.activa===true || String(campanaCatalogEng_.activa).toUpperCase()==='TRUE'));
  const campanaIdEngActual_ = campanaCatalogEng_ ? campanaCatalogEng_.campana_id : null;
  const filtroCampanaEng_ = (fecha, campanaId) => {
    // Si no se puede resolver la campaña elegida contra el catálogo real (caso
    // borde: nombres que no coinciden entre los dos sistemas), se cae al
    // comportamiento viejo — sin filtrar por campaña — en vez de mostrar todo
    // vacío por un simple desajuste de texto.
    if (!campanaCatalogEng_) return (fecha||'') <= corteEng;
    if (esCampanaActivaEng_ && (fecha||'') > corteEng) return false;
    return campanaEfectiva_(fecha, campanaId) === String(campanaCatalogEng_.campana_id);
  };

  // Ventas engorde campaña — cotización DEL DÍA DE CADA VENTA, no la del corte
  // (antes esta pantalla en particular se había quedado sin migrar, mientras
  // Costos, las tarjetas del Dashboard y el Excel de auditoría sí ya usaban
  // este criterio — por eso esta pantalla no coincidía con esas otras). Y
  // ahora también filtrada por campaña, no solo por fecha de corte.
  const ventasEng = (S.cache.ventas||[]).filter(v => rodeosEngIds.has(String(v.rodeo_id)) && filtroCampanaEng_(v.fecha_salida, v.campana_id));
  const totalVentas = ventasEng.reduce((s,v)=>{
    const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, moneda);
  },0);
  // Versión SIEMPRE EN ARS, para S._resultEng (que lee Margen Bruto Ganadero) —
  // mismo motivo que en Cría/Recría: lo de arriba se convierte a `moneda`
  // (lo que tenga elegido ESTE dashboard), pero lo que se guarda en
  // S._resultEng tiene que ser previsible sin importar eso.
  const totalVentasARS = ventasEng.reduce((s,v)=>s+(Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0),0);

  // Existencia Final (EF) — AHORA por campaña recursiva, mismo tratamiento
  // completo que Recría: valorizada al precio del cierre si la campaña ya
  // cerró, o al de la fecha de corte si es la activa; con peso de ingreso
  // como respaldo cuando falta pesada propia, y aviso visible si no hay
  // ningún dato de peso. Antes esto SIEMPRE era "el stock de HOY" sin
  // importar la campaña elegida — por eso "Stock inicial" de 2026/2027 daba
  // $0 (no había Saldo Inicial nuevo cargado) mientras el EF de 2025/2026 no
  // se veía reflejado como la EI heredada de la campaña siguiente.
  const pesadas = S.cache.pesadas || [];
  const fechaValorEFTerm_ = (esCampanaActivaEng_ || !campanaCatalogEng_) ? corteEng : (campanaCatalogEng_.fecha_fin || corteEng);
  let stockValEngARS = 0;
  const stockDetalleRows = [];
  if (campanaIdEngActual_) {
    const efPorRodeoTerm_ = efTerminacionCampanaStockPorRodeo_(campanaIdEngActual_);
    rodeosEngFilt.forEach(r => {
      const stock = Math.max(0, efPorRodeoTerm_[String(r.rodeo_id)]||0);
      if (!stock) return;
      const val = valorizarRodeoAFecha_(r, stock, fechaValorEFTerm_);
      stockValEngARS += val;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, fechaValorEFTerm_) || pesoIngresoRodeoAFecha_(r.rodeo_id, fechaValorEFTerm_).peso;
      stockDetalleRows.push({ rodeo: r, stock, pesoP, metodo: metodoValorizacionAFecha_(r, fechaValorEFTerm_), val });
    });
  } else {
    // Sin campaña resuelta: cae al cálculo viejo (stock de hoy) para no
    // romper la pantalla.
    rodeosEngFilt.forEach(r => {
      const stock = Math.max(0, stockACorteEng[String(r.rodeo_id)]||0);
      if (!stock) return;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, corteEng);
      const val = valorizarRodeo_(r, stock, pesoP);
      stockValEngARS += val;
      stockDetalleRows.push({ rodeo: r, stock, pesoP, metodo: metodoValorizacionAFecha_(r, corteEng), val });
    });
  }
  const stockValEng = convertirAMoneda_(stockValEngARS, fechaValorEFTerm_, moneda);

  let totalIngresos = totalVentas + stockValEng;
  let totalIngresosARS = totalVentasARS + stockValEngARS;

  // Stock inicial / Cesiones recibidas de Recría — mismo puente de campaña
  // ya resuelto arriba (filtroCampanaEng_).
  const movs = (S.cache.movimientos || []).filter(m => filtroCampanaEng_(m.fecha, m.campana_id));
  const saldosIni = movs.filter(m => m.tipo==='Saldo inicial' && rodeosEngIds.has(String(m.rodeo_destino_id)));
  // Traslados reales a corrales de engorde — esta es ahora la ÚNICA fuente de verdad
  // para el costo de cesiones recibidas (antes del fix, "Cesiones Recría→Terminación"
  // guardaba solo en egresos_recria SIN mover stock real; ahora también genera el
  // Traslado correspondiente en Movimientos, que es lo que efectivamente mueve el stock).
  // Se EXCLUYE explícitamente el caso de origen también dentro de rodeosEngIds: un
  // traslado entre dos corrales de la MISMA Terminación (ej: cerrar un corral y
  // consolidar en otro) es un movimiento interno que no debería contarse como una
  // "cesión recibida" externa — antes se sumaba como costo de todos modos, inflando
  // los egresos totales de la actividad por un simple movimiento entre corrales
  // propios. Mismo criterio que ya usa clasificarTrasladosActividad_ para cabezas.
  const cesionesRecTrasla = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && rodeosEngIds.has(String(m.rodeo_destino_id)) && !rodeosEngIds.has(String(m.rodeo_origen_id)));
  // Registros legacy en egresos_recria que NO tienen su Traslado correspondiente todavía
  // (cesiones cargadas ANTES de este fix, cuando el módulo no generaba el movimiento real).
  // Se identifican por no tener match de fecha+cantidad+rodeo en ningún Traslado — evita
  // sumar dos veces las cesiones nuevas, que sí están en ambos lados.
  // OJO — bug encontrado: antes egresosRecRaw solo filtraba por fecha de corte,
  // sin campaña. Como cesionesRecTrasla (de arriba) SÍ quedó bien acotado a la
  // campaña elegida, cualquier cesión de OTRA campaña dejaba de encontrar su
  // Traslado real acá (porque ese Traslado ya no estaba en el set filtrado) y
  // se colaba como si fuera "legacy sin traslado" — sumándose igual, sin
  // importar la campaña. Ahora se filtra con el mismo criterio.
  const egresosRecRaw = (S.cache.egresos_recria || []).filter(e => filtroCampanaEng_(e.fecha, e.campana_id));
  const cesionesRec = egresosRecRaw.filter(e => {
    if (e.destino !== 'Engorde' || !rodeosEngIds.has(String(e.rodeo_destino_id||''))) return false;
    const tieneTrasladoReal = cesionesRecTrasla.some(m =>
      String(m.fecha) === String(e.fecha) &&
      String(m.rodeo_origen_id) === String(e.rodeo_id) &&
      String(m.rodeo_destino_id) === String(e.rodeo_destino_id) &&
      Number(m.cantidad) === Number(e.cant_animales)
    );
    return !tieneTrasladoReal;
  });

  // Existencia Inicial (EI) — heredada del cierre de la campaña anterior
  // (valorizada a SU fecha_fin, fija) + Saldos Iniciales propios de esta
  // campaña (cada uno a su propia fecha). Antes "Stock inicial" solo sumaba
  // los Saldo Inicial propios, perdiendo por completo lo heredado — por eso
  // una campaña sin altas nuevas (como 2026/2027, que solo recibe cesiones y
  // traslados) mostraba $0 en vez del valor real de lo que tenía al arrancar.
  const campAnteriorTerm_ = campanaIdEngActual_ ? campanaAnteriorA_(campanaIdEngActual_) : null;
  const heredadoStockTerm_ = campAnteriorTerm_ ? efTerminacionCampanaStockPorRodeo_(campAnteriorTerm_.campana_id) : {};
  const eiHeredadoDetalleTerm_ = [];
  let eiHeredadoARSTerm_ = 0;
  if (campAnteriorTerm_) {
    rodeosEngFilt.forEach(r => {
      const cant = heredadoStockTerm_[String(r.rodeo_id)]||0;
      if (!cant) return;
      const val = valorizarRodeoAFecha_(r, cant, campAnteriorTerm_.fecha_fin);
      eiHeredadoARSTerm_ += val;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, campAnteriorTerm_.fecha_fin) || pesoIngresoRodeoAFecha_(r.rodeo_id, campAnteriorTerm_.fecha_fin).peso;
      eiHeredadoDetalleTerm_.push({ rodeo: r, cant, pesoP, metodo: metodoValorizacionAFecha_(r, campAnteriorTerm_.fecha_fin), valConv: convertirAMoneda_(val, campAnteriorTerm_.fecha_fin, moneda) });
    });
  }
  const propiosEITerm_ = campanaIdEngActual_ ? eiTerminacionCampana_(campanaIdEngActual_).propios : [];
  // Cotización DEL DÍA DE CADA Saldo inicial propio; lo heredado ya viene
  // valorizado a la fecha de cierre de la campaña anterior (fija).
  const totalSaldoIni = convertirAMoneda_(eiHeredadoARSTerm_, campAnteriorTerm_ ? campAnteriorTerm_.fecha_fin : corteEng, moneda)
    + propiosEITerm_.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);
  const totalSaldoIniARS = eiHeredadoARSTerm_ + propiosEITerm_.reduce((s,m)=>s+valorMovimientoEntrada_(m).total,0);
  // Traslados INTERNOS entre corrales de la MISMA Terminación (los que arriba
  // se excluyen de "cesionesRecTrasla" porque se cancelan solos en el agregado).
  // Antes esto quedaba totalmente invisible en el Dashboard — no aparecía como
  // ingreso ni como egreso en ningún lado, mientras que en Comparación sí se
  // veían por separado ("Cesión enviada" / "Cesión interna recibida"), lo cual
  // generaba la sensación de que los números no coincidían aunque en realidad
  // sí cerraban (solo que acá estaban ocultos). Se muestran acá como una línea
  // igual en Ingresos y en Egresos — no cambian el margen (se cancelan entre
  // sí), pero ahora se ven, en vez de desaparecer sin explicación.
  const cesionesInternas = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && rodeosEngIds.has(String(m.rodeo_destino_id)) && rodeosEngIds.has(String(m.rodeo_origen_id)));
  const totalCesionInterna = cesionesInternas.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else {
      const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoO = pesadasO[0] ? Number(pesadasO[0].peso_prom_kg)||0 : 0;
      importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesoO);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, moneda);
  },0);
  const totalCesionInternaARS = cesionesInternas.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    if (precioCabeza > 0) return s + cant*precioCabeza;
    if (precioKg && peso) return s + cant*peso*precioKg;
    const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const pesoO = pesadasO[0] ? Number(pesadasO[0].peso_prom_kg)||0 : 0;
    return s + valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesoO);
  },0);
  // Se suma a los dos lados por igual — no cambia el margen (se cancela sola
  // más abajo, sumándola también a totalEgresos), pero ahora aparece explícita
  // en vez de estar oculta.
  // v320 -- la cesión entre corrales ya NO entra en el Dashboard (solo en el análisis de corrales)
  // Egresos legacy (sin Traslado real) + Traslados reales (incluye los nuevos generados
  // por el formulario de Cesiones Recría→Terminación, y los traslados directos legacy)
  // — cotización DEL DÍA DE CADA CESIÓN, no la del corte.
  const totalCesiones = cesionesRec.reduce((s,e)=>{
    const cantE = Number(e.cant_animales)||0;
    const precioCabezaE = Number(e.precio_cabeza_cesion)||0;
    const importeARS = precioCabezaE > 0 ? cantE*precioCabezaE : cantE*(Number(e.peso_prom_kg)||0)*(Number(e.precio_kg_cesion)||0);
    return s + convertirAMoneda_(importeARS, e.fecha, moneda);
  },0) + cesionesRecTrasla.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else {
      const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoO = pesadasO[0] ? Number(pesadasO[0].peso_prom_kg)||0 : 0;
      importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesoO);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, moneda);
  },0);

  const totalCesionesARS = cesionesRec.reduce((s,e)=>{
    const cantE = Number(e.cant_animales)||0;
    const precioCabezaE = Number(e.precio_cabeza_cesion)||0;
    return s + (precioCabezaE > 0 ? cantE*precioCabezaE : cantE*(Number(e.peso_prom_kg)||0)*(Number(e.precio_kg_cesion)||0));
  },0) + cesionesRecTrasla.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    if (precioCabeza > 0) return s + cant*precioCabeza;
    if (precioKg && peso) return s + cant*peso*precioKg;
    const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const pesoO = pesadasO[0] ? Number(pesadasO[0].peso_prom_kg)||0 : 0;
    return s + valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesoO);
  },0);

  // Compras campaña — cotización DEL DÍA DE CADA COMPRA.
  const comprasEng = comprasHacGetAll_().filter(c=>c.campana===campSelec&&(!campSelecField||String(c.campo_id)===String(campSelecField))&&(c.fecha||'')<=corteEng);
  const totalCompras = comprasEng.reduce((s,c)=>s+convertirAMoneda_(Number(c.importe_total)||0, c.fecha, moneda),0);
  const totalComprasARS = comprasEng.reduce((s,c)=>s+(Number(c.importe_total)||0),0);

  // Insumos: precalcular costo promedio por producto una sola vez
  const comprasInsumos = S.cache.compras_insumos || [];
  const productosAll   = (S.catalogs && S.catalogs.productos) || (S.cache.productos || []);
  const prodPorId      = Object.fromEntries(productosAll.map(p=>[String(p.producto_id),p]));
  const costoProm      = {};
  comprasInsumos.forEach(c => {
    const pid = String(c.producto_id);
    if (!costoProm[pid]) costoProm[pid] = { cant: 0, costo: 0 };
    costoProm[pid].cant  += Number(c.cantidad)    || 0;
    costoProm[pid].costo += (Number(c.precio_unitario) || 0) * (Number(c.cantidad) || 0);
  });
  // Consumos — cotización DEL DÍA DE CADA CONSUMO. Cada renglón de detalle
  // también queda pre-convertido (mismo criterio que Cría/Recría, para que la
  // tabla de detalle línea por línea coincida con el total de arriba). Antes
  // solo filtraba por fecha de corte, sin campaña — mismo agujero que ya
  // encontramos en Cesiones/Ventas/Stock inicial.
  const consumos = (S.cache.consumos_insumos||[]).filter(c=>rodeosEngIds.has(String(c.rodeo_id)) && filtroCampanaEng_(c.fecha, c.campana_id));
  let totalAlim=0, totalVeter=0, totalOtros=0;
  let totalAlimARS=0, totalVeterARS=0, totalOtrosARS=0;
  const detalleAlimEng=[], detalleVetEng=[], detalleOtrosEng=[];
  const resumenAlimentos = {}; // pid -> {nombre, unidad, cantidad, costo} — para el resumen de alimentos consumidos
  consumos.forEach(c => {
    const pid = String(c.producto_id);
    const precioU = egPrecioVigenteProducto_(pid, c.fecha);
    const importeARS = (Number(c.cantidad)||0) * precioU;
    const importe = convertirAMoneda_(importeARS, c.fecha, moneda);
    const cat = (prodPorId[pid]?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const row = {fecha:c.fecha, prod:prodPorId[pid]?.nombre||'—', cant:Number(c.cantidad)||0, rodeo:rodeoNombre(c.rodeo_id), costo:importe};
    if (cat.includes('veterin')||cat.includes('sanid')) { totalVeter+=importe; totalVeterARS+=importeARS; detalleVetEng.push(row); }
    else                                                { // v314 -- todo lo que no es veterinaria es Alimentación (como Cría y Recría; antes había "Otros insumos")
      totalAlim+=importe;  totalAlimARS+=importeARS;  detalleAlimEng.push(row);
      if (!resumenAlimentos[pid]) resumenAlimentos[pid] = { nombre: prodPorId[pid]?.nombre||'Producto '+pid, unidad: prodPorId[pid]?.unidad||'', cantidad: 0, costo: 0 };
      resumenAlimentos[pid].cantidad += Number(c.cantidad)||0;
      resumenAlimentos[pid].costo    += importe;
    }
  });

  // Sueldos (filtrado por campo si corresponde, y por el RANGO real de la
  // campaña — piso y techo, mismo bug ya corregido en Cría/Recría: antes solo
  // tenía techo, sin piso, así que sumaba TODOS los sueldos desde el
  // principio de los tiempos hasta el corte, sin importar la campaña elegida)
  // — convertido a la cotización DEL PERÍODO de cada sueldo, no la del corte.
  const fechaDesdeSueldosEng_ = campanaCatalogEng_ && campanaCatalogEng_.fecha_inicio ? campanaCatalogEng_.fecha_inicio : '0000-01-01';
  const fechaHastaSueldosEng_ = (esCampanaActivaEng_ || !campanaCatalogEng_) ? corteEng : (campanaCatalogEng_.fecha_fin || corteEng);
  const totalSueldosEng = sueldoTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  , moneda);
  const totalSueldosEng_hv = honorariosTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  , moneda); // v275
  const totalSueldosEngARS = sueldoTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  );
  const totalSueldosEngARS_hv = honorariosTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  ); // v275

  const totalEgresos = totalSaldoIni + totalCesiones + totalCompras + totalAlim + totalVeter + totalOtros + totalSueldosEng + totalSueldosEng_hv;
  const margen = totalIngresos - totalEgresos;
  // Versión SIEMPRE EN ARS, para S._resultEng.
  const totalEgresosARS = totalSaldoIniARS + totalCesionesARS + totalComprasARS + totalAlimARS + totalVeterARS + totalOtrosARS + totalSueldosEngARS + totalSueldosEngARS_hv;
  const margenARS = totalIngresosARS - totalEgresosARS;

  // ── Totales SIEMPRE EN U$S, convertidos POR TRANSACCIÓN — mismo motivo que
  // en Cría y Recría (ver comentario en el S._resultCria de Cría): para que
  // Margen Bruto Ganadero sume estos valores directo en modo U$S, en vez de
  // convertir el agregado en pesos con una sola cotización. El Dashboard de
  // Terminación en sí sigue mostrando todo con la cotización del corte (no se
  // migró la pantalla), pero Margen Bruto necesita esta versión más precisa.
  const totalVentasUSD = ventasEng.reduce((s,v)=>{
    const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, 'USD');
  },0);
  // "Stock valorizado" es un ítem de BALANCE — se convierte una sola vez a la
  // cotización del corte, igual que el resto de las actividades.
  const stockValEngUSD = convertirAMoneda_(stockDetalleRows.reduce((s,r)=>s+r.val,0), corteEng, 'USD');
  const totalCesionInternaUSD = cesionesInternas.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else {
      const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesadasO[0]?Number(pesadasO[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  },0);
  const totalIngresosUSD = totalVentasUSD + stockValEngUSD;
  const totalSaldoIniUSD = saldosIni.reduce((s,m)=>s+convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, 'USD'),0);
  const totalCesionesUSD = cesionesRec.reduce((s,e)=>{
    const cantE = Number(e.cant_animales)||0;
    const precioCabezaE = Number(e.precio_cabeza_cesion)||0;
    const importeARS = precioCabezaE > 0 ? cantE*precioCabezaE : cantE*(Number(e.peso_prom_kg)||0)*(Number(e.precio_kg_cesion)||0);
    return s + convertirAMoneda_(importeARS, e.fecha, 'USD');
  },0) + cesionesRecTrasla.reduce((s,m)=>{
    const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    const cant = Number(m.cantidad)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    const peso = Number(m.peso_prom_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else {
      const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesadasO[0]?Number(pesadasO[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  },0);
  const totalComprasUSD = comprasEng.reduce((s,c)=>s+convertirAMoneda_(Number(c.importe_total)||0, c.fecha, 'USD'),0);
  let totalAlimUSD=0, totalVeterUSD=0, totalOtrosUSD=0;
  consumos.forEach(c => {
    const pid = String(c.producto_id);
    const importeARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(pid, c.fecha);
    const importeUSD = convertirAMoneda_(importeARS, c.fecha, 'USD');
    const cat = (prodPorId[pid]?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if (cat.includes('veterin')||cat.includes('sanid')) totalVeterUSD+=importeUSD;
    else totalAlimUSD+=importeUSD; // v314
  });
  const totalSueldosEngUSD = sueldoTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  , 'USD');
  const totalSueldosEngUSD_hv = honorariosTotalActividad_('engorde', s =>
    (!campSelecField || String(s.campo_id)===String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng_.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaHastaSueldosEng_.slice(0,7)
  , 'USD'); // v275
  const totalEgresosUSD = totalSaldoIniUSD + totalCesionesUSD + totalComprasUSD + totalAlimUSD + totalVeterUSD + totalOtrosUSD + totalSueldosEngUSD + totalSueldosEngUSD_hv;
  const margenUSD = totalIngresosUSD - totalEgresosUSD;

  // Cabezas de EI y EF — AHORA por campaña recursiva (EI = EF de la campaña
  // anterior), igual que Cría y Recría. Antes, eiCabEng solo sumaba los Saldo
  // Inicial cargados DENTRO de esta campaña (sin heredar nada de la anterior,
  // el mismo enfoque "plano" que ya habíamos descartado para Cría/Recría) y
  // efCabEng era directamente el stock de HOY (stockDetalleRows), sin importar
  // qué campaña estuviera seleccionada — por eso la Conciliación de más abajo
  // nunca cerraba para una campaña cerrada: comparaba "lo que pasó en esta
  // campaña" contra "todo el stock actual, incluida la campaña siguiente".
  // Si no se puede resolver la campaña contra el catálogo real, se cae al
  // cálculo viejo (mejor eso que romper la pantalla).
  const eiCabEng = campanaIdEngActual_
    ? Array.from(rodeosEngIds).reduce((s,rid) => s + (eiTerminacionCampana_(campanaIdEngActual_).stockPorRodeo[rid]||0), 0)
    : saldosIni.reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  const efCabEng = campanaIdEngActual_
    ? Array.from(rodeosEngIds).reduce((s,rid) => s + Math.max(0, efTerminacionCampanaStockPorRodeo_(campanaIdEngActual_)[rid]||0), 0)
    : stockDetalleRows.reduce((s,r) => s+(Number(r.stock)||0), 0);

  const clasEng = clasificarTrasladosActividad_(rodeosEngIds, movs);
  const ventasCabEng = ventasEng.reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  const mortCabEng = (S.cache.mortandad||[]).filter(m => rodeosEngIds.has(String(m.rodeo_id)) && filtroCampanaEng_(m.fecha, m.campana_id)).reduce((s,m) => s + (Number(m.cantidad)||1), 0);

  // Guardar resultados para Resultados Económicos — SIEMPRE EN ARS.
  S._resultEng = {
    ing: totalIngresosARS, eg: totalEgresosARS, margen: margenARS,
    ingUSD: totalIngresosUSD, egUSD: totalEgresosUSD, margenUSD,
    ingVentas: totalVentasARS, ef: stockValEngARS,
    ei: totalSaldoIniARS, egCesiones: totalCesionesARS, egCompras: totalComprasARS,
    egAlim: totalAlimARS, egVet: totalVeterARS, egOtros: totalOtrosARS, egSueldos: totalSueldosEngARS, egHonVet: totalSueldosEngARS_hv,
    eiCab: eiCabEng, efCab: efCabEng, nacCab: 0, nacImp: 0,
    comprasCab: clasEng.compras, cesRecCab: clasEng.cesionesRecibidas, cesEnvCab: clasEng.cesionesEnviadas,
    ventasCab: ventasCabEng, mortCab: mortCabEng,
  };
  const margenColor = margen>=0 ? 'var(--green)' : 'var(--red)';
  const margenBg    = margen>=0 ? 'var(--green-bg)' : 'rgba(220,50,50,0.08)';

  // ── RENDER ECONÓMICO ────────────────────────────────────────────────
  const campoLabel = campSelecField ? ' · ' + campoNombre(campSelecField) : '';

  // v314 -- Dashboard de Terminación como el de Cría y Recría (Crist, 05/12/2026)
  h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
    <!-- INGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--green-text)">📈 Ingresos — ${campSelec}${campoLabel}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-ventas')" title="Ver el detalle">
          <div><div style="font-weight:600">💰 Ventas de hacienda</div><div style="font-size:11px;color:var(--text3)">${ventasEng.length} venta${ventasEng.length===1?'':'s'} · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(totalVentas,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;" class="dash-linea" onclick="dashAbrirDetalle_('tm-ef')" title="Ver el detalle">
          <div><div style="font-weight:600">📦 Existencia Final (EF)</div><div style="font-size:11px;color:var(--text3)">${stockDetalleRows.length} corrales · ${fn(stockDetalleRows.reduce((a,r)=>a+r.stock,0))} cab. · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(stockValEng, moneda)}</div>
        </div>
        ${false&&totalCesionInterna>0?`        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--border);border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-cesint')" title="Ver el detalle">
          <div><div style="font-weight:600">🔄 Cesión interna (entre corrales propios)</div><div style="font-size:11px;color:var(--text3)">${cesionesInternas.length} traslados — se cancela con el mismo monto en Egresos · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(totalCesionInterna,moneda)}</div>
        </div>`:''}
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--green-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL INGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--green)">${fnMoneda_(totalIngresos,moneda)}</div>
        </div>
      </div>
    </div>
    <!-- EGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--clay-text)">📉 Egresos — ${campSelec}${campoLabel}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-ei')" title="Ver el detalle">
          <div><div style="font-weight:600">🐄 Existencia Inicial (EI)</div><div style="font-size:11px;color:var(--text3)">${fn(eiCabEng)} cab. · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSaldoIni,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-cesrec')" title="Ver el detalle">
          <div><div style="font-weight:600">🔄 Cesiones de Recría</div><div style="font-size:11px;color:var(--text3)">${cesionesRec.length + cesionesRecTrasla.length} cesiones desde Recría · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalCesiones,moneda)}</div>
        </div>
        ${false&&totalCesionInterna>0?`        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-cesint')" title="Ver el detalle">
          <div><div style="font-weight:600">🔄 Cesión interna recibida (de otro corral propio)</div><div style="font-size:11px;color:var(--text3)">mismo monto que "Cesión interna" de Ingresos · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalCesionInterna,moneda)}</div>
        </div>`:''}
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('tm-compras')" title="Ver el detalle">
          <div><div style="font-weight:600">🛒 Compras de hacienda</div><div style="font-size:11px;color:var(--text3)">${comprasEng.length} compras campaña · ver detalle ▾</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalCompras,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="tmIrCostos314_('Alimentación')" title="Ver el detalle">
          <div><div style="font-weight:600">🌾 Alimentación</div><div style="font-size:11px;color:var(--text3)">${consumos.length - detalleVetEng.length} consumos · abrir pantalla ↗</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${totalAlim>0?fnMoneda_(totalAlim,moneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="tmIrCostos314_('Veterinaria')" title="Ver el detalle">
          <div><div style="font-weight:600">💉 Veterinaria</div><div style="font-size:11px;color:var(--text3)">${detalleVetEng.length} consumos · abrir pantalla ↗</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${totalVeter>0?fnMoneda_(totalVeter,moneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="S._sdTab='sueldos';goto('sueldos')" title="Ver el detalle">
          <div><div style="font-weight:600">👤 Sueldos Terminación</div><div style="font-size:11px;color:var(--text3)">× % Terminación de cada campo · abrir Sueldos ↗</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSueldosEng,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;" class="dash-linea" onclick="S._sdTab='honorarios';goto('sueldos')" title="Ver el detalle">
          <div><div style="font-weight:600">🩺 Honorarios veterinarios</div><div style="font-size:11px;color:var(--text3)">facturas del veterinario, parte de Terminación · abrir Sueldos ↗</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSueldosEng_hv,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--clay-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL EGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--clay)">${fnMoneda_(totalEgresos,moneda)}</div>
        </div>
      </div>
    </div>
  </div>`;

  // Margen
  h += `<div style="background:${margenBg};border-radius:10px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
    <div>
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${margenColor}">Margen Bruto — Terminación ${campSelec}${campoLabel}</div>
      <div style="font-size:11px;color:var(--text2);margin-top:3px">Ingresos − Egresos</div>
    </div>
    <div style="font-size:32px;font-weight:800;color:${margenColor}">${margen>=0?'':'-'}${fnMoneda_(Math.abs(margen),moneda)}</div>
  </div>`;
  // v328 -- productivo + tenencia (Crist, 07/12/2026)
  try {
    const t333 = tenencia328_(heredadoStockTerm_, rodeosEngFilt, campAnteriorTerm_ ? campAnteriorTerm_.fecha_fin : null, propiosEITerm_, fechaValorEFTerm_, moneda);
    h += htmlTenencia328_(margen, t333, moneda, 'Terminación');
    S._ten333T = t333.ten;
  } catch (e) { console.warn('tenencia Terminación', e); }

  // ── RESUMEN DE ALIMENTOS CONSUMIDOS EN EL PERÍODO ────────────────────
  // Agrupa los consumos de categoría "Alimentación" por producto (mismo
  // conjunto de registros que arma el total de "🌾 Alimentación" de arriba),
  // mostrando la cantidad total consumida en la unidad propia de cada insumo
  // (ej: 340 fardos de alfalfa, 1.200 kg de maíz, 45 días de silo, etc.).
  // v316 -- KILOS PRODUCIDOS EN LA CAMPAÑA (Crist, 05/12/2026), mismo balance que Recría:
  // salidas (ventas) + EF − EI − entradas (cesiones de Recría, compras). Los traslados
  // entre corrales propios no cuentan. Peso: el cargado; si falta, la última pesada a esa fecha.
  const kgTm = { ventas: 0, ef: 0, ei: 0, cesRec: 0, compras: 0, faltan: [] };
  ventasEng.forEach(v => { const kg = Number(v.peso_campo_kg) || 0; if (kg) kgTm.ventas += kg; else kgTm.faltan.push('Venta ' + rodeoNombre(v.rodeo_id) + ' ' + fd(v.fecha_salida) + ' (' + fn(v.cant_animales) + ' cab.)'); });
  stockDetalleRows.forEach(r => { if (r.pesoP) kgTm.ef += r.stock * r.pesoP; else kgTm.faltan.push('EF ' + r.rodeo.nombre + ' (' + fn(r.stock) + ' cab.)'); });
  eiHeredadoDetalleTerm_.forEach(r => { if (r.pesoP) kgTm.ei += r.cant * r.pesoP; else kgTm.faltan.push('EI ' + r.rodeo.nombre + ' (' + fn(r.cant) + ' cab.)'); });
  propiosEITerm_.forEach(m => { const c = Number(m.cantidad) || 0, pz = Number(m.peso_prom_kg) || ultimaPesadaACorte_(m.rodeo_destino_id, m.fecha); if (pz) kgTm.ei += c * pz; else kgTm.faltan.push('Saldo inicial ' + rodeoNombre(m.rodeo_destino_id) + ' (' + fn(c) + ' cab.)'); });
  cesionesRecTrasla.forEach(m => { const c = Number(m.cantidad) || 0, pz = valorTrasladoTm314_(m, rodeos).peso; if (pz) kgTm.cesRec += c * pz; else kgTm.faltan.push('Cesión ' + rodeoNombre(m.rodeo_destino_id) + ' ' + fd(m.fecha) + ' (' + fn(c) + ' cab.)'); });
  cesionesRec.forEach(e => { const c = Number(e.cant_animales) || 0, pz = Number(e.peso_prom_kg) || 0; if (pz) kgTm.cesRec += c * pz; else kgTm.faltan.push('Cesión ' + rodeoNombre(e.rodeo_destino_id) + ' ' + fd(e.fecha) + ' (' + fn(c) + ' cab.)'); });
  comprasEng.forEach(c => { const n = Number(c.cantidad) || 0, pz = c.rodeo_id ? ultimaPesadaACorte_(c.rodeo_id, c.fecha) || pesoIngresoRodeoAFecha_(c.rodeo_id, c.fecha).peso : 0; if (pz) kgTm.compras += n * pz; else kgTm.faltan.push('Compra ' + fd(c.fecha) + ' (' + fn(n) + ' cab.)'); });
  const kgProdTm = kgTm.ventas + kgTm.ef - kgTm.ei - kgTm.cesRec - kgTm.compras;
  const costoProdTm = totalAlim + totalVeter + totalSueldosEng + totalSueldosEng_hv;
  const cabPromTm = (stockDetalleRows.reduce((a, r) => a + r.stock, 0) + eiCabEng) / 2;
  try { if (!campSelecField) { S._kgProd320 = S._kgProd320 || {}; S._kgProd320['terminacion|' + campSelec + '|' + corteEng] = kgProdTm; } } catch (e) {} // v320
  h += `<div class="panel">
    <div class="panel-title">📊 Producción de la campaña ${campSelec}${campoLabel}</div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-icon">⚖</div><div class="kpi-label">Kg producidos</div><div class="kpi-val">${fn(Math.round(kgProdTm))} kg</div><div class="kpi-sub">${cabPromTm > 0 ? fn(kgProdTm / cabPromTm, 0) + ' kg por cab. promedio' : ''}</div></div>
      ${kgProdTm > 0 ? `<div class="kpi"><div class="kpi-icon">💲</div><div class="kpi-label">Costo / kg producido</div><div class="kpi-val">${fnMoneda_(costoProdTm / kgProdTm, moneda)}</div><div class="kpi-sub">alimentación + veterinaria + sueldos + honorarios</div></div>
      <div class="kpi"><div class="kpi-icon">🌾</div><div class="kpi-label">Alimentación / kg producido</div><div class="kpi-val">${fnMoneda_(totalAlim / kgProdTm, moneda)}</div></div>
      <div class="kpi"><div class="kpi-icon">${margen >= 0 ? '📈' : '📉'}</div><div class="kpi-label">Margen / kg producido</div><div class="kpi-val ${margen >= 0 ? 'kpi-pos' : 'kpi-neg'}">${fnMoneda_(margen / kgProdTm, moneda)}</div></div>` : ''}
    </div>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--text2)">▸ Cómo se calculan los kilos${kgTm.faltan.length ? ` <span style="color:var(--red);font-weight:600">· ⚠ ${kgTm.faltan.length} sin peso (no suman)</span>` : ''}</summary>
      <div class="tw" style="margin-top:6px"><table class="dt"><tbody>
        <tr><td>+ Ventas (kg campo)</td><td class="tr">${fn(Math.round(kgTm.ventas))} kg</td></tr>
        <tr><td>+ Existencia final</td><td class="tr">${fn(Math.round(kgTm.ef))} kg</td></tr>
        <tr><td>− Existencia inicial</td><td class="tr">${fn(Math.round(kgTm.ei))} kg</td></tr>
        <tr><td>− Cesiones de Recría</td><td class="tr">${fn(Math.round(kgTm.cesRec))} kg</td></tr>
        ${kgTm.compras ? `<tr><td>− Compras</td><td class="tr">${fn(Math.round(kgTm.compras))} kg</td></tr>` : ''}
        <tr style="background:var(--bg2);font-weight:800"><td>= Kg producidos</td><td class="tr">${fn(Math.round(kgProdTm))} kg</td></tr>
      </tbody></table></div>
      <div style="font-size:11px;color:var(--text3);margin-top:4px">Peso de cada línea: el cargado; si falta, la última pesada del corral a esa fecha. Los traslados entre corrales propios no cuentan. Los muertos no suman kilos.</div>
      ${kgTm.faltan.length ? `<div style="font-size:12px;color:var(--red);margin-top:6px">Sin peso: ${kgTm.faltan.join(' · ')}</div>` : ''}
    </details>
  </div>`;
  try { h += htmlPorHa333_({ act: 'terminacion', campanaId: campanaIdEngActual_, campoId: campSelecField, corte: corteEng, margen, ten: S._ten333T, costo: costoProdTm, kg: kgProdTm, moneda, rodeos: rodeosEngFilt }); /* v344 -- kg/ha también en Terminación */ } catch (e) { console.warn('por ha Terminación', e); } // v333

  // v314 -- "Alimentos consumidos" se sacó: está en 💲 Costos (ver por Producto)

  // ── EXISTENCIA INICIAL ─────────────────────────────────────────────
  // Heredada del cierre de la campaña anterior + Saldos Iniciales propios de
  // esta campaña — mismo desglose de dos tablas que ya usan Cría y Recría.
  if (eiHeredadoDetalleTerm_.length || propiosEITerm_.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-ei')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📥 Existencia Inicial (EI) — por corral · ${fn(eiCabEng)} cab. · ${fnMoneda_(totalSaldoIni,moneda)}</span></summary>`; // v314
    if (eiHeredadoDetalleTerm_.length) {
      h += `<p class="helper-text">Heredada del cierre de la campaña anterior (calculada, no es un Movimiento cargado) — valorizada al precio vigente al ${fd(campAnteriorTerm_.fecha_fin)}:</p>
        <div class="tw"><table class="dt"><thead><tr>
          <th>Rodeo</th><th>Campo</th><th>Categoría</th>
          <th class="tc">Cabezas</th><th class="tr">Peso prom.</th><th class="tr">Método</th><th class="tr">Valor</th>
        </tr></thead><tbody>`;
      let totCabHer=0, totValHer=0;
      eiHeredadoDetalleTerm_.forEach(row => {
        totCabHer += row.cant; totValHer += row.valConv;
        h += `<tr>
          <td><strong>${row.rodeo.nombre}</strong></td>
          <td>${campoNombre(row.rodeo.campo_id)}</td>
          <td>${row.rodeo.categoria||'—'}</td>
          <td class="tc">${fn(row.cant)}</td>
          <td class="tr">${row.pesoP?fn(row.pesoP)+' kg':'—'}</td>
          <td class="tr" style="font-size:11px;color:${row.metodo.startsWith('⚠')?'var(--gold-text,#a67c00)':'var(--text3)'}">${row.metodo}</td>
          <td class="tr"><strong>${fnMoneda_(row.valConv,moneda)}</strong></td>
        </tr>`;
      });
      h += `<tr class="total-row"><td colspan="3"><strong>Total heredado</strong></td>
        <td class="tc"><strong>${fn(totCabHer)}</strong></td><td></td><td></td>
        <td class="tr"><strong>${fnMoneda_(totValHer,moneda)}</strong></td></tr>`;
      h += `</tbody></table></div>`;
    }
    if (propiosEITerm_.length) {
      h += `<p class="helper-text" style="margin-top:${eiHeredadoDetalleTerm_.length?'14px':'0'}">Saldos Iniciales cargados directamente en esta campaña:</p>
        <div class="tw"><table class="dt"><thead><tr>
          <th>Rodeo</th><th>Campo</th><th>Categoría</th>
          <th class="tc">Cabezas</th><th class="tr">Precio</th><th class="tr">Valor</th>
        </tr></thead><tbody>`;
      let totCabIni=0, totValIni=0;
      propiosEITerm_.forEach(m => {
        const rod = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_destino_id));
        const cant = Number(m.cantidad)||0;
        const { total, precioLabel } = valorMovimientoEntrada_(m);
        const totalConv = convertirAMoneda_(total, m.fecha, moneda);
        totCabIni += cant; totValIni += totalConv;
        h += `<tr>
          <td>${rod?.nombre||'—'}</td>
          <td>${campoNombre(rod?.campo_id)}</td>
          <td>${rod?.categoria||'—'}</td>
          <td class="tc">${fn(cant)}</td>
          <td class="tr">${precioLabel || '<span style="color:var(--gold-text);font-size:11px">⚠ sin precio</span>'}</td>
          <td class="tr"><strong>${total?fnMoneda_(totalConv,moneda):'—'}</strong></td>
        </tr>`;
      });
      h += `<tr class="total-row"><td colspan="3"><strong>Total propio</strong></td>
        <td class="tc"><strong>${fn(totCabIni)}</strong></td><td></td>
        <td class="tr"><strong>${fnMoneda_(totValIni,moneda)}</strong></td></tr>`;
      h += `</tbody></table></div>`;
    }
    h += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-weight:800">
      <span>TOTAL EI</span><span>${fnMoneda_(totalSaldoIni,moneda)}</span>
    </div></details>`;
  }

  // ── EXISTENCIA FINAL ───────────────────────────────────────────────
  if (stockDetalleRows.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-ef')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📦 Existencia Final (EF) — por corral · ${fn(stockDetalleRows.reduce((a,r)=>a+r.stock,0))} cab. · ${fnMoneda_(stockValEng, moneda)}</span></summary>
      <p class="helper-text">Valorizada al ${esCampanaActivaEng_?'precio vigente a la fecha de corte ('+fd(fechaValorEFTerm_)+')':'precio vigente al cierre de la campaña ('+fd(fechaValorEFTerm_)+')'}.</p>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Rodeo</th><th>Campo</th><th>Categoría</th>
        <th class="tc">Stock</th><th class="tr">Peso prom.</th>
        <th class="tr">Método</th><th class="tr">Valor</th>
      </tr></thead><tbody>`;
    stockDetalleRows.forEach(row => {
      h += `<tr>
        <td><strong>${row.rodeo.nombre}</strong></td>
        <td>${campoNombre(row.rodeo.campo_id)}</td>
        <td>${row.rodeo.categoria||'—'}</td>
        <td class="tc">${fn(row.stock)}</td>
        <td class="tr">${row.pesoP ? fn(row.pesoP)+' kg' : '—'}</td>
        <td class="tr" style="font-size:11px;color:${row.metodo.startsWith('⚠')?'var(--gold-text,#a67c00)':'var(--text3)'}">${row.metodo}</td>
        <td class="tr"><strong>${fm(row.val)}</strong></td>
      </tr>`;
    });
    h += `<tr class="total-row"><td colspan="3"><strong>Total</strong></td>
      <td class="tc"><strong>${fn(stockDetalleRows.reduce((s,r)=>s+r.stock,0))} cab.</strong></td>
      <td></td><td></td><td class="tr"><strong>${fnMoneda_(stockValEng, moneda)}</strong></td></tr>`;
    h += '</tbody></table></div></details>';
  }
  h += buildDetallesHaciendaTm314_({ cesionesRec, cesionesRecTrasla, cesionesInternas, comprasEng, ventasEng, rodeos, moneda, totalCesiones, totalCesionInterna, totalCompras, totalVentas }); // v314

  // ── Conciliación de Existencia (cabezas) — control cruzado EI/EF ────────
  // v314 -- se sacó el panel de conciliación total (Crist). La de por corral
  // queda solo como alarma: aparece cuando las cabezas no cierran.

  // ── Conciliación POR CORRAL — para encontrar en qué corral puntual está el
  // desvío cuando el total no cierra. A diferencia del panel de arriba (que
  // excluye traslados internos entre corrales de Terminación porque se cancelan
  // solos en el agregado), acá SÍ se cuentan — un traslado interno es una
  // entrada real para el corral que recibe y una salida real para el que envía,
  // aunque no afecte el total de la actividad.
  if (efCabEng !== eiCabEng + clasEng.compras + clasEng.cesionesRecibidas - clasEng.cesionesEnviadas - ventasCabEng - mortCabEng) {
    const eiPorRodeoEngCampana_ = campanaIdEngActual_ ? eiTerminacionCampana_(campanaIdEngActual_).stockPorRodeo : {};
    const efPorRodeoEngCampana_ = campanaIdEngActual_ ? efTerminacionCampanaStockPorRodeo_(campanaIdEngActual_) : {};
    const filasPorCorral = rodeosEngFilt.map(r => {
      const rid = String(r.rodeo_id);
      // EI = heredado de la campaña anterior + Saldo Inicial propio de esta
      // campaña para ESTE corral puntual — antes solo miraba el Saldo Inicial
      // propio, perdiendo lo heredado (mismo bug que en el total de arriba).
      const eiR = campanaIdEngActual_ ? (eiPorRodeoEngCampana_[rid]||0) : saldosIni.filter(m => String(m.rodeo_destino_id) === rid).reduce((s,m) => s+(Number(m.cantidad)||0), 0);
      const entradasR = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_destino_id) === rid).reduce((s,m) => s+(Number(m.cantidad)||0), 0);
      const salidasR = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id) === rid).reduce((s,m) => s+(Number(m.cantidad)||0), 0);
      const ventasR = ventasEng.filter(v => String(v.rodeo_id) === rid).reduce((s,v) => s+(Number(v.cant_animales)||0), 0);
      const mortR = (S.cache.mortandad||[]).filter(m => String(m.rodeo_id) === rid && filtroCampanaEng_(m.fecha, m.campana_id)).reduce((s,m) => s+(Number(m.cantidad)||1), 0);
      const efCalcR = eiR + entradasR - salidasR - ventasR - mortR;
      // EF real = stock calculado recursivamente al cierre de ESTA campaña —
      // antes usaba el stock de HOY (stockACorteEng), que para una campaña
      // cerrada ya incluye todo lo que pasó en la campaña siguiente.
      const efRealR = campanaIdEngActual_ ? Math.max(0, efPorRodeoEngCampana_[rid]||0) : Math.max(0, stockACorteEng[rid]||0);
      return { nombre: r.nombre, eiR, entradasR, salidasR, ventasR, mortR, efCalcR, efRealR, diff: efRealR - efCalcR };
    }).filter(f => f.eiR || f.entradasR || f.salidasR || f.ventasR || f.mortR || f.efRealR)
      .sort((a,b) => Math.abs(b.diff) - Math.abs(a.diff));
    h += `<div class="panel" style="border:1px solid var(--border2)">
      <div class="panel-title">🔎 Conciliación por corral — para encontrar el desvío</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Corral</th><th class="tc">EI</th><th class="tc">+ Entradas</th><th class="tc">− Salidas</th>
        <th class="tc">− Ventas</th><th class="tc">− Mort.</th><th class="tc">= EF calc.</th>
        <th class="tc">EF real</th><th class="tc">Diferencia</th>
      </tr></thead><tbody>`;
    filasPorCorral.forEach(f => {
      const ok = f.diff === 0;
      h += `<tr ${ok?'':'style="background:rgba(220,50,50,0.06)"'}>
        <td><strong>${f.nombre}</strong></td>
        <td class="tc">${fn(f.eiR,0)}</td>
        <td class="tc">${fn(f.entradasR,0)}</td>
        <td class="tc">${fn(f.salidasR,0)}</td>
        <td class="tc">${fn(f.ventasR,0)}</td>
        <td class="tc">${fn(f.mortR,0)}</td>
        <td class="tc">${fn(f.efCalcR,0)}</td>
        <td class="tc">${fn(f.efRealR,0)}</td>
        <td class="tc" style="font-weight:700;color:${ok?'var(--green-text)':'var(--red-text)'}">${f.diff>0?'+':''}${fn(f.diff,0)}</td>
      </tr>`;
    });
    h += '</tbody></table></div></div>';
  }

  // NOTA: las tablas de detalle línea por línea de Alimentación/Veterinaria/
  // Otros insumos (un renglón por cada consumo cargado) se movieron a la
  // pestaña "Costos" — acá en el Dashboard quedan solo los totales (arriba,
  // en Egresos) y el resumen agrupado por producto ("🌾 Alimentos consumidos").
  // Antes esta tabla completa se mostraba acá y quedaba larguísima con mucho
  // movimiento cargado.

  // buildEngordeDashboard_ retorna acá — el resto (KPIs, tarjetas, mortandad)
  // se renderiza en el bloque page==='engorde' en el orden correcto:
  // EI → EF → Cesiones → Ventas → KPIs productivos → Tarjetas por corral → Mortandad
  return h;
}

function buildEngordeProductivoYCorreles_(rodeosEngFilt, fm, corte) {
  corte = corte || today();
  const moneda = S.engordeMoneda || 'ARS';
  const stockACorteCard = stockPorRodeoACorte_(corte);
  const fn_ = (v,d=0) => fn(v,d);
  let totAn=0, totKgI=0, totKgV=0, totKgStk=0, totKgG=0;
  const gdps=[];

  rodeosEngFilt.forEach(r => {
    const rid = r.rodeo_id;
    totAn    += Math.max(0, stockACorteCard[String(rid)]||0);
    totKgI   += egKgIngresados_(rid);
    totKgV   += egKgVend_(rid);
    totKgStk += egKgStockEstimado_(rid, corte, Math.max(0, stockACorteCard[String(rid)]||0));
    totKgG   += egKgGanadosHastaPesada_(rid, corte, Math.max(0, stockACorteCard[String(rid)]||0));
    const gdp = egGanDiaria_(rid);
    if (gdp) gdps.push(gdp);
  });
  const gdpProm = gdps.length ? gdps.reduce((s,v)=>s+v,0)/gdps.length : null;

  let h = `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
    <div style="background:var(--bg2);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);letter-spacing:.05em">Animales en stock</div>
      <div style="font-size:18px;font-weight:700">${fn(totAn)}</div>
    </div>
    <div style="background:var(--green-bg);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--green-text);letter-spacing:.05em">Kg ingresados</div>
      <div style="font-size:18px;font-weight:700;color:var(--green)">${fn(totKgI)}</div>
    </div>
    <div style="background:var(--gold-bg);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--gold-text);letter-spacing:.05em">Kg vendidos</div>
      <div style="font-size:18px;font-weight:700;color:var(--gold)">${fn(totKgV)}</div>
    </div>
    <div style="background:var(--clay-bg);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--clay-text);letter-spacing:.05em">Kg en stock</div>
      <div style="font-size:18px;font-weight:700;color:var(--clay)">${fn(totKgStk)}</div>
    </div>
    <div style="background:var(--blue-bg);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--blue-text);letter-spacing:.05em">Kg ganados</div>
      <div style="font-size:18px;font-weight:700;color:var(--blue)">${fn(totKgG)}</div>
    </div>
    <div style="background:var(--bg2);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);letter-spacing:.05em">GDP promedio</div>
      <div style="font-size:18px;font-weight:700">${gdpProm ? fn(gdpProm,3)+' kg/día' : '—'}</div>
    </div>
  </div>`;

  // Tarjetas por corral
  h += '<div class="section-label">Detalle por corral</div>';
  h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin-bottom:20px">';
  rodeosEngFilt.forEach(r => {
    const rid = r.rodeo_id;
    const stock   = Math.max(0, stockACorteCard[String(rid)]||0);
    const kgI     = egKgIngresados_(rid);
    const kgV     = egKgVend_(rid);
    const kgStk   = egKgStockEstimado_(rid, corte, stock);
    const kgG     = egKgGanadosHastaPesada_(rid, corte, stock);
    const gdp     = egGanDiaria_(rid);
    const gpdIntervalos = egGpdIntervalos_(rid);
    const gpdUltimoBajo = gpdIntervalos.length && gpdIntervalos[gpdIntervalos.length - 1].bajo;
    // Antes esto calculaba Alimentación/Veterinaria con un PROMEDIO GLOBAL de
    // todas las compras históricas (sin fecha de corte) — un método distinto al
    // que usan Costos y Comparación (egCostoAlim_, precio vigente a la fecha de
    // cada consumo + respeta el corte). Por eso esta tarjeta y Comparación podían
    // mostrar números distintos para el mismo corral. Ahora usan la misma función.
    const costoTotalAlimVet = egCostoAlim_(rid, corte);
    const costoVet = egCostoAlim_(rid, corte, 'Veterinaria');
    const costoAlim = costoTotalAlimVet - costoVet;
    const ingVentas = egIngVentas_(rid);
    const pesoUltimaCard = egPesadas_(rid).filter(p=>(p.fecha||'')<=corte).slice(-1)[0]?.peso_prom_kg || 0;
    const ivStk     = convertirAMoneda_(valorizarRodeo_(r, stock, pesoUltimaCard), corte, moneda);
    // Antes faltaban acá los dos lados de una cesión interna entre corrales:
    // el costo de entrada (cc, lo que este corral pagó por lo que recibió —
    // sea de otro corral o de Recría) y la cesión enviada (cesEnv, lo que este
    // corral "cobra" cuando manda animales a otro corral, ej. al cerrarlo).
    // Sin esto, "Resultado" solo restaba alimentación/veterinaria — ignoraba
    // el costo de entrada por completo y no reflejaba nada de las cesiones.
    const cc        = egCostoCompra_(rid);
    const cesEnv    = egIngresoCesionEnviada_(rid, corte).total;
    const resultado = ingVentas + ivStk + cesEnv - costoAlim - costoVet - cc;
    const dias      = egDiasEngorde_(rid);
    const ultimaPes = egUltimaPesada_(rid);
    const convMS_   = egConversionMS_(rid, ultimaPes?.fecha, kgG);

    h += `<div style="background:var(--bg);border:1px solid var(--border2);border-radius:12px;padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div>
          <div style="font-weight:700;font-size:15px">${r.nombre}</div>
          <div style="font-size:12px;color:var(--text3)">${campoNombre(r.campo_id)} · ${dias ? dias+' días' : 'sin entrada'}</div>
        </div>
        <div style="font-size:22px;font-weight:800;color:var(--blue);text-align:right">
          ${fn(stock)}
          <div style="font-size:10px;font-weight:400;color:var(--text3)">animales</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:12px">
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Última pesada</div>
        <div style="text-align:right;font-weight:600">${ultimaPes ? fn(ultimaPes.peso)+' kg' : '—'}</div>
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">GDP</div>
        <div style="text-align:right;font-weight:600;color:${gpdUltimoBajo?'var(--red-text)':'var(--green)'}" ${gpdUltimoBajo?'title="La GPD entre las dos últimas pesadas bajó respecto al intervalo anterior — ver Pesadas por corral"':''}>${gdp ? fn(gdp,3)+' kg/día' : '—'}${gpdUltimoBajo?' ⚠':''}</div>
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Kg ganados</div>
        <div style="text-align:right;font-weight:600">${fn(kgG)}</div>
        ${convMS_.conv?`<div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Conversión (MS)</div>
        <div style="text-align:right;font-weight:600;color:var(--gold)">${fn(convMS_.conv,1)} : 1${convMS_.hayAlimSinMS?' ⚠':''}</div>`
        :(convMS_.motivoSinDato && convMS_.motivoSinDato.includes('% de materia seca')?`<div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Conversión (MS)</div>
        <div style="text-align:right;font-weight:600;color:var(--text3)" title="${convMS_.motivoSinDato}">⚠ falta % MS</div>`:'')}
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Costo entrada</div>
        <div style="text-align:right;font-weight:600">${cc>0?fnMoneda_(cc,moneda):'—'}</div>
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Costo alim.</div>
        <div style="text-align:right;font-weight:600">${fnMoneda_(costoAlim,moneda)}</div>
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Costo vet.</div>
        <div style="text-align:right;font-weight:600;color:var(--blue)">${fnMoneda_(costoVet,moneda)}</div>
        <div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Ingreso ventas</div>
        <div style="text-align:right;font-weight:600">${fnMoneda_(ingVentas,moneda)}</div>
        ${cesEnv>0?`<div style="color:var(--text2);text-transform:uppercase;font-size:10px;font-weight:700;letter-spacing:.04em">Cesión enviada</div>
        <div style="text-align:right;font-weight:600;color:var(--green)">${fnMoneda_(cesEnv,moneda)}</div>`:''}
      </div>
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2)">Resultado</div>
        <div style="font-size:16px;font-weight:800;color:${resultado>=0?'var(--green)':'var(--red)'}">${fnMoneda_(resultado,moneda)}</div>
      </div>
      <div style="font-size:10px;color:var(--text3);margin-top:4px">
        Ingresados: ${fn(kgI+stock)} cab. &nbsp;·&nbsp; Kg ingr.: ${fn(kgI)} &nbsp;·&nbsp; Kg stock: ${fn(kgStk)}
      </div>
    </div>`;
  });
  h += '</div>';
  return h;
}

// Tabla de detalle de insumos consumidos, reusable desde el resumen "todos los
// corrales" y desde la ficha individual de Costos. Antes cada pantalla tenía
// su propia tabla fija (sin filtro, orden fijo por fecha, y la ficha
// individual directamente NO TENÍA ninguna tabla de detalle — solo mostraba
// Ingresos/Egresos, sin el desglose línea por línea de qué se compró/consumió).
// Acá se agrega: filtro por producto (para ver, por ejemplo, solo "Maíz") y
// encabezados clickeables para ordenar por cualquier columna.
function buildDetalleInsumosFiltrable_(filas, titulo, fm, mostrarCorral, idSuffix) {
  if (!filas.length) return '';
  const idBase = (titulo + '_' + (idSuffix||'')).replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
  const productos = [...new Set(filas.map(f=>f.prod))].sort((a,b)=>a.localeCompare(b));
  const filtroKey = '_costosProdFiltro_' + idBase;
  const sortColKey = '_costosSortCol_' + idBase;
  const sortDirKey = '_costosSortDir_' + idBase;
  const filtro = S[filtroKey] || '';
  const sortCol = S[sortColKey] || 'fecha';
  const sortDir = S[sortDirKey] || 'asc';
  const filasFiltradas = filtro ? filas.filter(f=>f.prod===filtro) : filas;
  const sorted = filasFiltradas.slice().sort((a,b)=>{
    const va=a[sortCol], vb=b[sortCol];
    let c;
    if (typeof va === 'string') c = String(va).localeCompare(String(vb));
    else c = (Number(va)||0) - (Number(vb)||0);
    return sortDir==='asc' ? c : -c;
  });
  const cols = [
    {key:'fecha', label:'Fecha'},
    {key:'prod', label:'Producto'},
    ...(mostrarCorral ? [{key:'rodeo', label:'Corral'}] : []),
    {key:'cant', label:'Cantidad', cls:'tc'},
    {key:'costo', label:'Costo', cls:'tr'},
  ];
  const flecha = (key) => sortCol===key ? (sortDir==='asc'?' ▲':' ▼') : '';
  let t = `<div class="panel">
    <div class="panel-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <span>${titulo}</span>
      <select onchange="S['${filtroKey}']=this.value;render()" style="font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid var(--border);background:var(--bg)">
        <option value="">Todos los productos</option>
        ${productos.map(p=>`<option value="${p}" ${p===filtro?'selected':''}>${p}</option>`).join('')}
      </select>
    </div>
    <div class="tw"><table class="dt"><thead><tr>
      ${cols.map(c=>`<th class="${c.cls||''}" style="cursor:pointer;user-select:none" title="Ordenar por ${c.label}" onclick="S['${sortDirKey}']=(S['${sortColKey}']==='${c.key}'&&S['${sortDirKey}']==='asc')?'desc':'asc';S['${sortColKey}']='${c.key}';render()">${c.label}${flecha(c.key)}</th>`).join('')}
    </tr></thead><tbody>`;
  let tot=0, totCant=0;
  sorted.forEach(d=>{
    tot+=d.costo; totCant+=d.cant;
    t+=`<tr><td>${fd(d.fecha)}</td><td>${d.prod}</td>${mostrarCorral?`<td>${d.rodeo}</td>`:''}
      <td class="tc">${fn(d.cant)}</td><td class="tr"><strong>${fm(d.costo)}</strong></td></tr>`;
  });
  const colspanLabel = mostrarCorral ? 3 : 2;
  t += `<tr style="background:var(--bg2);font-weight:800"><td colspan="${colspanLabel}" class="tr">TOTAL${filtro?' ('+filtro+')':''}</td>
    <td class="tc">${fn(totCant)}</td>
    <td class="tr" style="color:var(--clay-text);font-size:15px">${fm(tot)}</td></tr>`;
  return t + '</tbody></table></div></div>';
}
// Calcula el detalle económico/productivo completo de UN corral, a una fecha
// de corte dada. Extraído de buildEngordeComparacion_ para poder reusarlo
// también en el detalle expandible de Historial (ver buildEngordeHistorial_)
// sin duplicar la lógica — así los dos lugares quedan siempre sincronizados:
// si se corrige un dato viejo (precio, pesada, etc.), el detalle de un lote
// ya archivado se recalcula solo la próxima vez que se despliega, en vez de
// quedar congelado con el valor del día que se guardó.
function calcDetalleCorralEng_(r, corteComp, rodeosEngTodos) {
  const rid = r.rodeo_id;
  const stockACorteComp = stockPorRodeoACorte_(corteComp);
  const stk = Math.max(0, stockACorteComp[String(rid)]||0);
  const cantIng = egCantIngresada_(rid);
  const kgI = egKgIngresados_(rid);
  const kgV = egKgVend_(rid);
  // Kg cedidos a otro corral (traslado interno) — se separan de "Kg vendidos"
  // porque no es lo mismo, aunque ambos sean kilos que dejaron este corral.
  const kgCedido = egIngresoCesionEnviada_(rid, corteComp).kg;
  const kgG = egKgGanadosHastaPesada_(rid, corteComp, stk);
  const kgStk = egKgStockEstimado_(rid, corteComp, stk);
  // OJO — se fuerza 'ARS' acá: se usa fm() (conversión única a la cotización
  // del corte) para mostrar estos valores — todavía no está migrada a
  // conversión por transacción como Dashboard/Costos.
  const ca = egCostoAlim_(rid, corteComp, null, 'ARS');
  const cc = egCostoCompra_(rid, false, 'ARS', corteComp);
  const ccDesg = egCostoCompraDesglose_(rid, false, 'ARS', corteComp);
  const iv = (S.cache.ventas||[]).filter(v=>String(v.rodeo_id)===String(rid)&&(v.fecha_salida||'')<=corteComp)
    .reduce((s,v)=>s+(Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||0))||0),0);
  const fi = egFechaIngreso_(rid);
  const pes = egPesadas_(rid).filter(p=>(p.fecha||'')<=corteComp);
  const ultima = pes.length ? pes[pes.length-1] : null;
  const gd = egGanDiaria_(rid);
  const kgIng = egKgIngreso_(rid);
  const caXkg = kgG > 0 ? (egCostoAlim_(rid, ultima?.fecha, null, 'ARS') - egCostoAlim_(rid, ultima?.fecha, 'Veterinaria', 'ARS')) / kgG : null;
  const ccXkg = kgG > 0 ? cc / kgG : null;
  const pesoUltimaC = ultima ? Number(ultima.peso_prom_kg)||0 : 0;
  const ivStock = valorizarRodeo_(r, stk, pesoUltimaC);
  // Cesión enviada a otro corral (ej: se cerró consolidando en otro) — sin
  // esto, un corral cerrado por traslado interno mostraba pérdida falsa.
  const cesEnv = egIngresoCesionEnviada_(rid, corteComp, 'ARS').total;
  const sueldoEngCampo = sueldoTotalActividad_('engorde', s =>
    String(s.campo_id) === String(r.campo_id) &&
    String(s.periodo).slice(0,7) <= String(corteComp).slice(0,7)
  );
  const corralesMismoCampo = rodeosEngTodos.filter(rr => String(rr.campo_id) === String(r.campo_id));
  const totalAnimCampo = corralesMismoCampo.reduce((s, rr) => s + egCantIngresada_(rr.rodeo_id), 0);
  const sueldoProrr = totalAnimCampo > 0 ? sueldoEngCampo * (cantIng / totalAnimCampo) : 0;
  const util = iv + ivStock + cesEnv - ca - cc - sueldoProrr;
  const dias = (fi && ultima) ? Math.round((new Date(ultima.fecha)-new Date(fi))/86400000) : null;
  const cerrado = stk === 0;
  return { r, rid, stk, cantIng, kgI, kgV, kgCedido, kgG, kgStk, ca, cc, ccExterno: ccDesg.externo, ccInterno: ccDesg.interno, sueldoProrr, iv, ivStock, cesEnv, util, gd, caXkg, ccXkg, dias, fi, kgIng, ultima, cerrado };
}

// v318 -- Exportar a Excel la Comparación de corrales (el botón existía pero la función no)
window.exportarComparacionEngordeExcel_ = async function () {
  try {
    const d = S._cmpExport318;
    if (!d || !d.filas.length) { toast('Abrí la Comparación antes de exportar', 'err'); return; }
    if (!window.XLSX || !window.__xlsxStyleLoaded) {
      await new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
        sc.onload = () => { window.__xlsxStyleLoaded = true; resolve(); };
        sc.onerror = () => reject(new Error('No se pudo cargar la librería de Excel'));
        document.head.appendChild(sc);
      });
    }
    const X = window.XLSX;
    const aoa = [['Comparación de corrales — Terminación — campaña ' + d.campana + ' — corte ' + fd(d.corte)], [], d.cab].concat(d.filas);
    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 44 }].concat(d.cab.slice(1).map(() => ({ wch: 26 })));
    if (ws.A1) ws.A1.s = { font: { bold: true, sz: 13 } };
    d.cab.forEach((_, i) => { const c = X.utils.encode_cell({ r: 2, c: i }); if (ws[c]) ws[c].s = { font: { bold: true }, fill: { fgColor: { rgb: 'EFE9DD' } } }; });
    d.filas.forEach((f, i) => {
      const rr = i + 3;
      if (f.length === 1) { const c = X.utils.encode_cell({ r: rr, c: 0 }); if (ws[c]) ws[c].s = { font: { bold: true }, fill: { fgColor: { rgb: 'F3F0EA' } } }; }
      f.forEach((v, j) => { if (j && typeof v === 'number') { const c = X.utils.encode_cell({ r: rr, c: j }); if (ws[c]) ws[c].z = Math.abs(v) >= 1000 || Number.isInteger(v) ? '#,##0' : '#,##0.000'; } });
    });
    const wb = X.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(X, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla
    X.utils.book_append_sheet(wb, ws, 'Comparación');
    xlFormatoMiles326_(wb); X.writeFile(wb, 'Comparacion_corrales_' + String(d.campana).replace('/', '-') + '.xlsx');
  } catch (err) { toast(err.message, 'err'); }
};
function buildEngordeComparacion_(rodeosEngTodos, fm) {
  if (!rodeosEngTodos.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay corrales de Engorde.</div></div>';
  const moneda = S.engordeMoneda || 'ARS';
  // Fecha de corte: comparte S._corteEng con el Dashboard y Costos, para que las tres
  // pantallas muestren lo mismo. Alimentación y Stock ya respetan esta fecha.
  // OJO — límite conocido: "Costo de compra" todavía NO filtra por corte (sigue usando
  // todo el historial). En la práctica casi nunca importa porque el costo de entrada es
  // un evento único que ya pasó — pero si un corral tuvo VARIAS cesiones/traslados de
  // entrada en fechas distintas, algunas después del corte, ese total podría incluir
  // entradas que todavía "no deberían contar" a esa fecha. Es un caso poco común, pero
  // te lo dejo anotado — arreglarlo bien requiere tocar egCostoCompra_(), que se usa
  // en 6 pantallas distintas, así que preferí no apurarlo sin revisarlas todas.
  const corteComp = S._corteEng || today();
  const stockACorteComp = stockPorRodeoACorte_(corteComp);
  // Se excluyen los corrales que YA tienen su lote guardado en Historial
  // (egLotes_) — ese es justamente el archivo permanente para lo cerrado;
  // sin esto, Comparación se iba a ir llenando de columnas para siempre a
  // medida que se acumulan corrales cerrados a lo largo de los meses. Un
  // corral en stock 0 que TODAVÍA no se guardó en Historial sigue apareciendo
  // acá (para no perderlo de vista antes de archivarlo).
  const rodeoIdsEnHistorial_ = new Set(egLotes_().map(l => l.rodeoId));
  // v317 -- (Crist, 05/12/2026) los corrales TERMINADOS en la campaña elegida también
  // se muestran, con su fecha de cierre y los días que estuvieron (los de campañas
  // anteriores siguen solo en Historial, para que la tabla no crezca para siempre).
  const nomsCmp = (S.cache.campanas || []).map(c => c.nombre).filter(Boolean).filter(esCampanaValida_).sort((a, b) => b.localeCompare(a));
  const campNomCmp = S._dashEngCampana || (nomsCmp.includes(campActivaNombre314_()) ? campActivaNombre314_() : nomsCmp[0]) || '';
  const campObjCmp = (S.cache.campanas || []).find(c => c.nombre === campNomCmp);
  const desdeCmp = campObjCmp && campObjCmp.fecha_inicio ? String(campObjCmp.fecha_inicio).slice(0, 10) : '';
  const lotePorRodeo317_ = {};
  egLotes_().forEach(l => { const fc = String(l.fechaCierre || '').slice(0, 10); if (!lotePorRodeo317_[l.rodeoId] || fc > String(lotePorRodeo317_[l.rodeoId].fechaCierre || '')) lotePorRodeo317_[l.rodeoId] = l; });
  const terminadoEnCamp317_ = rid => { const l = lotePorRodeo317_[String(rid)]; return !!(l && desdeCmp && String(l.fechaCierre || '').slice(0, 10) >= desdeCmp); };
  const conMov319_ = rodeosEngTodos.filter(r => egCantIngresada_(r.rodeo_id) > 0);
  const porDefecto319_ = conMov319_.filter(r => !rodeoIdsEnHistorial_.has(String(r.rodeo_id)) || terminadoEnCamp317_(r.rodeo_id));
  // v319 -- se puede elegir qué corrales comparar (ej. sumar un corral de otra campaña
  // del Historial para compararlo con sus "hermanos"); por defecto, los de la campaña
  const sel319_ = S._cmpSel319 ? new Set(S._cmpSel319) : new Set(porDefecto319_.map(r => String(r.rodeo_id)));
  const rodeosEng = conMov319_.filter(r => sel319_.has(String(r.rodeo_id)));
  const chips319_ = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:12px">
    <span style="font-size:13px;font-weight:600">Corrales a comparar:</span>
    ${conMov319_.slice().sort((a, b) => String(egFechaIngreso_(a.rodeo_id) || '').localeCompare(String(egFechaIngreso_(b.rodeo_id) || ''))).map(r => { const on = sel319_.has(String(r.rodeo_id)); return `<button class="radio-pill${on ? ' selected' : ''}" style="font-size:12px" onclick="window.cmpToggle319_('${r.rodeo_id}')">${on ? '✓ ' : '+ '}${r.nombre}${rodeoIdsEnHistorial_.has(String(r.rodeo_id)) ? ' <span style=\'font-size:10px;opacity:.7\'>(terminado)</span>' : ''}</button>`; }).join('')}
    ${S._cmpSel319 ? `<button class="btn btn-ghost btn-sm" onclick="S._cmpSel319=null;render()">↺ Los de la campaña ${campNomCmp}</button>` : `<span style="font-size:11px;color:var(--text3)">(por defecto: los que tuvieron hacienda en ${campNomCmp}; tocá para sumar o sacar)</span>`}
  </div>`;
  window.cmpToggle319_ = function (rid) {
    const cur = S._cmpSel319 ? S._cmpSel319.slice() : Array.from(sel319_);
    const i = cur.indexOf(String(rid)); if (i >= 0) cur.splice(i, 1); else cur.push(String(rid));
    S._cmpSel319 = cur; render();
  };
  if (!rodeosEng.length) return chips319_ + '<div class="empty-state"><span class="ico">◌</span><div class="msg">Elegí al menos un corral para comparar.</div></div>';
  const rows = rodeosEng.map(r => {
    const d = calcDetalleCorralEng_(r, corteComp, rodeosEngTodos);
    const l = rodeoIdsEnHistorial_.has(String(r.rodeo_id)) ? lotePorRodeo317_[String(r.rodeo_id)] : null;
    d.fechaCierre317 = l ? String(l.fechaCierre || '').slice(0, 10) : '';
    const ini = String(d.fi || (l && l.fechaApertura) || '').slice(0, 10);
    const fin = d.fechaCierre317 || corteComp;
    d.diasCorral317 = ini ? Math.round((new Date(fin + 'T00:00:00') - new Date(ini + 'T00:00:00')) / 86400000) : null;
    return d;
  }).sort((a, b) => String(a.fi || '').localeCompare(String(b.fi || '')));

  const best = (fn, low=false) => { const vs=rows.map(fn).filter(v=>v!==null&&v>0); if(!vs.length)return null; return low?Math.min(...vs):Math.max(...vs); };
  const tag = (v, b, low=false) => (v!==null&&b!==null&&v===b)?` style="color:var(--green);font-weight:700"`:'' ;
  const bGd = best(r=>r.gd); const bKgG=best(r=>r.kgG); const bCaXkg=best(r=>r.caXkg,true);
  // Utilidad puede ser negativa (corral que da pérdida) — a diferencia de GDP/Kg ganados,
  // acá "mejor" significa "el número más alto" sea positivo o negativo, así que el cálculo
  // del mejor NO puede filtrar los valores ≤0 como hace best() para el resto.
  const bUtil = rows.map(r=>r.util).filter(v=>v!==null).length ? Math.max(...rows.map(r=>r.util).filter(v=>v!==null)) : null;

  let h = chips319_ + '<div class="tw"><table class="dt"><thead><tr><th>Indicador</th>' + rows.map(r=>`<th class="tc">${r.r.nombre}${r.cerrado?' <span style="font-size:10px;font-weight:600;color:var(--text3)">(cerrado)</span>':''}</th>`).join('') + '</tr></thead><tbody>';
  // v318 -- lo mismo que se muestra queda guardado para el Excel (S._cmpExport318)
  const exp318 = [];
  const expMon318 = v => (moneda === 'USD' ? convertirAMoneda_(v, corteComp, 'USD') : v);
  const expPush318 = (lbl, fn, fmt, soloPos) => exp318.push([lbl.replace(/<[^>]+>/g, '')].concat(rows.map(r => { const v = fn(r); if (v === null || v === undefined || (soloPos && !(v > 0))) return ''; if (fmt === fm) return Math.round(expMon318(v)); if (typeof v === 'number') return Math.round(v * 1000) / 1000; return String(v); })));
  const row = (lbl, fn, fmt) => (expPush318(lbl, fn, fmt), '') + `<tr><td>${lbl}</td>${rows.map(r=>{const v=fn(r);return`<td class="tc">${v!==null&&v!==undefined?fmt(v):'—'}</td>`;}).join('')}</tr>`;
  const rowTag = (lbl, fn, fmt, best, low=false) => (expPush318(lbl, fn, fmt, true), '') + `<tr><td>${lbl}</td>${rows.map(r=>{const v=fn(r);return`<td class="tc"${tag(v,best,low)}>${v!==null&&v>0?fmt(v):'—'}</td>`;}).join('')}</tr>`;
  // Variante para valores que pueden ser negativos (ej. Utilidad) — antes rowTag()
  // ocultaba cualquier valor ≤0 mostrando "—", así que un corral en pérdida real
  // (Utilidad negativa) no mostraba el número, ni siquiera en rojo.
  const rowTagSigned = (lbl, fn, fmt, best) => (expPush318(lbl, fn, fmt), '') + `<tr><td>${lbl}</td>${rows.map(r=>{const v=fn(r);
    const esNeg = v!==null && v<0;
    const style = esNeg ? ' style="color:var(--red);font-weight:700"' : tag(v,best);
    return `<td class="tc"${style}>${v!==null?(esNeg?'−'+fmt(Math.abs(v)):fmt(v)):'—'}</td>`;
  }).join('')}</tr>`;

  exp318.push(['STOCK Y MOVIMIENTO']);
  h += `<tr class="total-row"><td colspan="${rows.length+1}"><strong>📦 Stock y movimiento</strong></td></tr>`;
  h += row('Animales ingresados', r=>r.cantIng, v=>fn(v,0));
  h += row('Fecha de ingreso', r=>r.fi ? fd(r.fi) : null, v=>v);
  exp318.push(['Fecha de cierre'].concat(rows.map(r => r.fechaCierre317 ? fd(r.fechaCierre317) : 'en curso')));
  exp318.push(['Días en corral'].concat(rows.map(r => r.diasCorral317 !== null ? r.diasCorral317 : '')));
  h += `<tr><td>Fecha de cierre</td>${rows.map(r => `<td class="tc">${r.fechaCierre317 ? '<strong>' + fd(r.fechaCierre317) + '</strong>' : '<span style="color:var(--text3)">en curso</span>'}</td>`).join('')}</tr>`; // v317
  h += `<tr><td>Días en corral</td>${rows.map(r => `<td class="tc">${r.diasCorral317 !== null ? fn(r.diasCorral317) + ' días' + (r.fechaCierre317 ? '' : ' <span style="font-size:11px;color:var(--text3)">(hasta hoy)</span>') : '—'}</td>`).join('')}</tr>`;
  h += row('Stock actual', r=>r.stk, v=>fn(v,0)+' cab.');
  h += row('Días hasta última pesada', r=>r.dias, v=>v+' días');
  h += row('Kg prom. entrada', r=>r.kgIng, v=>fn(v,0)+' kg');
  h += row('Kg prom. última pesada', r=>r.ultima?Number(r.ultima.peso_prom_kg):null, v=>fn(v,0)+' kg');
  exp318.push(['KILOS']);
  h += `<tr class="total-row"><td colspan="${rows.length+1}"><strong>⚖️ Kilos</strong></td></tr>`;
  h += row('Kg ingresados', r=>r.kgI, v=>fn(v,0)+' kg');
  h += row('Kg vendidos', r=>r.kgV, v=>fn(v,0)+' kg');
  h += row('Kg cedidos (a otro corral)', r=>r.kgCedido>0?r.kgCedido:null, v=>fn(v,0)+' kg');
  h += row('Kg en stock', r=>r.kgStk, v=>fn(v,0)+' kg');
  h += rowTag('Kg ganados (última pesada)', r=>r.kgG, v=>fn(v,0)+' kg', bKgG);
  h += rowTag('GDP', r=>r.gd, v=>fn(v,3)+' kg/día', bGd);
  exp318.push(['COSTOS' + (moneda === 'USD' ? ' (U$S)' : ' ($)')]);
  h += `<tr class="total-row"><td colspan="${rows.length+1}"><strong>💲 Costos</strong></td></tr>`;
  h += row('Cesión/compra externa (Recría o compra directa)', r=>r.ccExterno, fm);
  h += row('Cesión interna recibida (de otro corral)', r=>r.ccInterno>0?r.ccInterno:null, fm);
  h += row('Costo alimentación (hasta el corte)', r=>r.ca, fm);
  h += row('Sueldos (prorrateado por campo)', r=>r.sueldoProrr>0?r.sueldoProrr:null, fm);
  h += row('Costo total', r=>r.ca+r.cc+r.sueldoProrr, fm);
  h += rowTag('Alim. / kg ganado (hasta última pesada)', r=>r.caXkg, fm, bCaXkg, true);
  exp318.push(['RESULTADOS' + (moneda === 'USD' ? ' (U$S)' : ' ($)')]);
  h += `<tr class="total-row"><td colspan="${rows.length+1}"><strong>💰 Resultados</strong></td></tr>`;
  h += row('Ingreso ventas', r=>r.iv, fm);
  h += row('Stock valorizado', r=>r.ivStock>0?r.ivStock:null, fm);
  h += row('Cesión enviada (a otro corral)', r=>r.cesEnv>0?r.cesEnv:null, fm);
  h += row('(–) Costo total', r=>r.ca+r.cc+r.sueldoProrr, v=>'−'+fm(v));
  h += rowTagSigned('Utilidad', r=>r.util, fm, bUtil);
  // v319 -- indicadores relativos: corrales de distinto tamaño y duración se comparan por cabeza, por día y por kg
  exp318.push(['COMPARABLES' + (moneda === 'USD' ? ' (U$S)' : ' ($)')]);
  h += `<tr class="total-row"><td colspan="${rows.length+1}"><strong>⚖ Para comparar corrales de distinto tamaño y duración</strong></td></tr>`;
  const bUcab = rows.map(r => r.cantIng ? r.util / r.cantIng : null).filter(v => v !== null);
  const bUcabDia = rows.map(r => r.cantIng && r.diasCorral317 ? r.util / r.cantIng / r.diasCorral317 : null).filter(v => v !== null);
  const bMkg = rows.map(r => r.kgG > 0 ? r.util / r.kgG : null).filter(v => v !== null);
  const bCkg = rows.map(r => r.kgG > 0 ? (r.ca + r.sueldoProrr) / r.kgG : null).filter(v => v !== null && v > 0);
  h += rowTagSigned('Utilidad por cabeza ingresada', r => r.cantIng ? r.util / r.cantIng : null, fm, bUcab.length ? Math.max(...bUcab) : null);
  h += rowTagSigned('Utilidad por cabeza por día', r => r.cantIng && r.diasCorral317 ? r.util / r.cantIng / r.diasCorral317 : null, fm, bUcabDia.length ? Math.max(...bUcabDia) : null);
  h += rowTagSigned('Margen por kg ganado', r => r.kgG > 0 ? r.util / r.kgG : null, fm, bMkg.length ? Math.max(...bMkg) : null);
  h += rowTag('Costo (alim. + vet. + sueldos) por kg ganado', r => r.kgG > 0 ? (r.ca + r.sueldoProrr) / r.kgG : null, fm, bCkg.length ? Math.min(...bCkg) : null, true);
  h += '</tbody></table></div>';
  h += `<div style="font-size:11.5px;color:var(--text2);margin-top:8px;padding:8px 12px;background:var(--bg2);border-radius:8px">ℹ Cada corral se mide de punta a punta (toda su vida), aunque haya empezado en otra campaña. Por eso la suma de las utilidades (${fm(rows.reduce((s, r) => s + (r.util || 0), 0))}) no es el margen del Dashboard de Terminación, que mide solo lo que pasó dentro de la campaña.</div>`; // v319
  S._cmpExport318 = { cab: ['Indicador'].concat(rows.map(r => r.r.nombre + (r.fechaCierre317 ? ' (terminado)' : ''))), filas: exp318, corte: corteComp, campana: campNomCmp };
  h += `<div style="font-size:11px;color:var(--muted);margin-top:6px">💡 La suma de "Cesión/compra externa" de todos los corrales debe coincidir con "Stock inicial + Cesiones de Recría" del Dashboard. La "Cesión interna recibida" y la "Cesión enviada" son las dos caras de un mismo traslado entre corrales propios — sus totales deben ser iguales entre sí (se cancelan solas en el Dashboard, por eso ahí no aparecen). Mismo criterio en kilos: "Kg cedidos" de un corral debe ser igual a los "Kg ingresados" que ese mismo traslado le sumó al corral que lo recibió.</div>`;
  h += `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap;gap:8px">
    <div style="font-size:11px;color:var(--muted)">Los valores en <span style="color:var(--green);font-weight:700">verde</span> indican el mejor resultado del indicador entre corrales. Los valores en <span style="color:var(--red);font-weight:700">rojo</span> son pérdida.</div>
  </div>`;
  // v327 -- "Exportar a Excel" arriba, como en todas las pantallas
  return `<div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn btn-secondary btn-sm" onclick="exportarComparacionEngordeExcel_()" title="Descarga en Excel lo que se ve en esta pantalla">📊 Exportar a Excel</button></div>` + h;
}

// ═══════════════════════════════════════════════════════════════════════
// v319 -- PROYECCIONES DE TERMINACIÓN (Crist, 05/12/2026). Antes la fecha de
// salida se contaba desde la ÚLTIMA PESADA ("en 15 días" con una fecha ya
// pasada) y Proyección de Costos usaba el precio promedio de todas las compras
// y solo los productos "activos" del corral (el acumulado no coincidía con la
// Comparación). Ahora:
//  · peso de HOY estimado = última pesada + ganancia diaria × días desde la pesada;
//  · días que faltan contados desde hoy; si ya llegó, se dice desde cuándo (aprox.);
//  · lo ya gastado sale de calcDetalleCorralEng_ (MISMO número que la Comparación:
//    precio del día de cada consumo, todos los productos);
//  · lo que falta se proyecta con el consumo de los últimos 30 días de los
//    productos activos del corral, al último precio de compra; remedios aparte.
// ═══════════════════════════════════════════════════════════════════════
function egProyeccion319_(rid, pesoObj, corte) {
  const hoy = corte || today();
  const pes = egPesadas_(rid).filter(p => (p.fecha || '') <= hoy);
  const ultima = pes.length ? pes[pes.length - 1] : null;
  const gd = egGanDiaria_(rid);
  const r = { ultima, gd, kgPesada: ultima ? Number(ultima.peso_prom_kg) || 0 : null, fechaPesada: ultima ? String(ultima.fecha).slice(0, 10) : null, kgHoy: null, yaAlcanzo: false, fechaAlcanzo: null, diasRest: null, fechaSalida: null };
  if (!ultima || !r.kgPesada) return r;
  const diasDesdePesada = Math.max(0, Math.round((new Date(hoy + 'T00:00:00') - new Date(r.fechaPesada + 'T00:00:00')) / 86400000));
  r.kgHoy = r.kgPesada + (gd && gd > 0 ? gd * diasDesdePesada : 0);
  if (r.kgHoy >= pesoObj) {
    r.yaAlcanzo = true; r.diasRest = 0;
    if (gd && gd > 0 && r.kgPesada < pesoObj) {
      const d = new Date(r.fechaPesada + 'T00:00:00'); d.setDate(d.getDate() + Math.ceil((pesoObj - r.kgPesada) / gd));
      r.fechaAlcanzo = d.toISOString().slice(0, 10);
    } else r.fechaAlcanzo = r.fechaPesada;
    return r;
  }
  if (gd && gd > 0) {
    r.diasRest = Math.ceil((pesoObj - r.kgHoy) / gd);
    const d = new Date(hoy + 'T00:00:00'); d.setDate(d.getDate() + r.diasRest);
    r.fechaSalida = d.toISOString().slice(0, 10);
  }
  return r;
}
// Consumo de los últimos 30 días por producto (solo productos activos del corral),
// separado en alimento / veterinaria, proyectado a N días al último precio.
function egInsumosProyeccion319_(rid, dias, corte) {
  const hoy = corte || today();
  const d30 = new Date(hoy + 'T00:00:00'); d30.setDate(d30.getDate() - 30);
  const f30 = d30.toISOString().slice(0, 10);
  const prods = (S.catalogs && S.catalogs.productos) || [];
  const porProd = {};
  egConsumos_(rid, hoy).forEach(c => {
    const pid = String(c.producto_id);
    const prod = prods.find(p => String(p.producto_id) === pid) || {};
    const q = porProd[pid] || (porProd[pid] = { pid, nombre: prod.nombre || ('Producto ' + pid), unidad: prod.unidad || '', esVet: ciEsVet_(prod), acum: 0, cant30: 0, activo: egEsProductoActivo_(rid, pid, hoy) });
    const cant = Number(c.cantidad) || 0;
    q.acum += cant * egPrecioVigenteProducto_(pid, c.fecha);
    if ((c.fecha || '') >= f30) q.cant30 += cant;
  });
  const filas = Object.values(porProd).map(q => {
    q.diaria = q.activo ? q.cant30 / 30 : 0;
    q.precio = egPrecioVigenteProducto_(q.pid, hoy);
    q.cantProy = Math.round(q.diaria * (dias || 0) * 100) / 100;
    q.costoProy = q.cantProy * q.precio;
    return q;
  }).sort((a, b) => (a.esVet - b.esVet) || (b.acum - a.acum));
  return filas;
}
function egPrecioVentaProy319_(r, cfg, kg) {
  const p = Number(cfg.precioProyectado || 0) || Number(cfg.precioStock || 0);
  if (p > 0) return { porKg: p, origen: 'precio estimado del corral' };
  const v = kg > 0 ? valorizarRodeo_(r, 1, kg) / kg : 0;
  return { porKg: v, origen: 'precio del mes de la categoría' };
}

function buildEngordeProyeccion_(rodeoId, fm) {
  const corteProy = S._corteEng || today();
  const stockProy = stockPorRodeoACorte_(corteProy);
  const rodeosEng = rodeosEngordeValidos_().filter(r => (stockProy[String(r.rodeo_id)] || 0) > 0);
  let h = '';
  (rodeoId ? [rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId))] : rodeosEng).filter(Boolean).forEach(r => {
    const rid = r.rodeo_id;
    const cfg = egConfig_(rid);
    const stk = Math.max(0, stockProy[String(rid)] || 0);
    const fi = egFechaIngreso_(rid);
    const dias = fi ? Math.round((new Date(corteProy + 'T00:00:00') - new Date(String(fi).slice(0, 10) + 'T00:00:00')) / 86400000) : null;
    const pesoObj = Number(cfg.pesoObjetivo || 520);
    const precioP = Number(cfg.precioProyectado || 0);
    const p = egProyeccion319_(rid, pesoObj, corteProy);
    const border = p.yaAlcanzo ? 'var(--green)' : (p.fechaSalida ? 'var(--blue-text)' : 'var(--border)');
    h += `<div class="panel" style="border-left:4px solid ${border};margin-bottom:12px">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <div><div style="font-weight:700;font-size:15px">${r.nombre}</div><div style="font-size:12px;color:var(--muted)">${fn(stk, 0)} animales${dias !== null ? ' · ' + dias + ' días en corral' : ''}</div></div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px">
          <label>Peso objetivo (kg):</label>
          <input type="number" id="eg-proj-peso-${rid}" value="${pesoObj}" min="1" step="1" style="width:80px;padding:4px 8px;border:1px solid var(--border);border-radius:6px">
          <label>Precio estimado $/kg:</label>
          <input type="number" id="eg-proj-precio-${rid}" value="${precioP || ''}" placeholder="$ / kg" min="0" step="1" style="width:100px;padding:4px 8px;border:1px solid var(--border);border-radius:6px">
          <button class="btn btn-secondary" id="eg-proj-save-${rid}" data-rodeo="${rid}" style="padding:4px 12px;font-size:12px">✓</button>
        </div>
      </div>`;
    if (!p.ultima) {
      h += `<div class="empty-state">Sin pesadas. Registrá al menos una para calcular la proyección.</div></div>`;
      return;
    }
    const pesoTxt = `<div class="kpi"><div class="kpi-icon">⚖️</div><div class="kpi-label">Peso estimado hoy</div><div class="kpi-val">${fn(p.kgHoy, 0)} kg</div><div class="kpi-sub">última pesada ${fn(p.kgPesada, 0)} kg el ${fd(p.fechaPesada)}${p.gd ? ' + ' + fn(p.gd, 3) + ' kg/día' : ''}</div></div>`;
    if (p.yaAlcanzo) {
      const kgV = stk * p.kgHoy;
      h += `<div style="background:var(--green-bg);border-radius:8px;padding:12px;margin-bottom:10px"><div style="font-weight:700;color:var(--green-text)">✅ Ya alcanzó el peso objetivo de ${fn(pesoObj, 0)} kg${p.fechaAlcanzo ? ' — aprox. desde el ' + fd(p.fechaAlcanzo) : ''}</div>
        <div style="font-size:12px;color:var(--green-text);margin-top:2px">Listo para vender. Conviene pesar para confirmar.</div></div>
      <div class="kpi-grid">${pesoTxt}
        <div class="kpi"><div class="kpi-icon">🐄</div><div class="kpi-label">Kg totales a vender (hoy)</div><div class="kpi-val">${fn(kgV, 0)} kg</div><div class="kpi-sub">${fn(stk, 0)} × ${fn(p.kgHoy, 0)} kg</div></div>
        ${precioP > 0 ? `<div class="kpi"><div class="kpi-icon">💵</div><div class="kpi-label">Ingreso proyectado</div><div class="kpi-val kpi-pos">${fm(kgV * precioP)}</div></div>` : ''}
      </div>`;
    } else if (p.fechaSalida) {
      h += `<div class="kpi-grid">
        <div class="kpi"><div class="kpi-icon">📅</div><div class="kpi-label">Fecha estimada de salida</div><div class="kpi-val kpi-pos" style="font-size:18px">${fd(p.fechaSalida)}</div><div class="kpi-sub">en ${p.diasRest} días (desde hoy)</div></div>
        ${pesoTxt}
        <div class="kpi"><div class="kpi-icon">🎯</div><div class="kpi-label">Falta para el objetivo</div><div class="kpi-val">${fn(pesoObj - p.kgHoy, 0)} kg</div><div class="kpi-sub">por animal, hasta ${fn(pesoObj, 0)} kg</div></div>
        <div class="kpi"><div class="kpi-icon">🐄</div><div class="kpi-label">Kg totales al vender</div><div class="kpi-val">${fn(stk * pesoObj, 0)} kg</div></div>
        ${precioP > 0 ? `<div class="kpi"><div class="kpi-icon">💵</div><div class="kpi-label">Ingreso proyectado</div><div class="kpi-val kpi-pos">${fm(stk * pesoObj * precioP)}</div></div>` : ''}
      </div>`;
      h += buildProyeccionInsumos_(rid, p.diasRest, fm);
    } else {
      h += `<div class="kpi-grid">${pesoTxt}</div><div class="empty-state">No se puede proyectar la fecha: falta la ganancia diaria (hace falta una pesada después del ingreso).</div>`;
    }
    h += '</div>';
  });
  return h || '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay corrales con hacienda.</div></div>';
}

function buildProyeccionInsumos_(rodeoId, diasRestantes, fm) {
  const filas = egInsumosProyeccion319_(rodeoId, diasRestantes).filter(q => !q.esVet && q.activo && q.cantProy > 0);
  if (!filas.length) return `<div style="font-size:12px;color:var(--text3);margin-top:8px">Sin consumos de alimento en los últimos 30 días para proyectar.</div>`;
  let h = `<div class="section-label" style="margin-top:14px">🌿 Alimento necesario para llegar al peso objetivo (${diasRestantes} días)</div>
    <div class="tw"><table class="dt"><thead><tr><th>Alimento</th><th class="tc">Consumo diario<br><span style="font-weight:400;font-size:10px">(prom. últimos 30 días)</span></th><th class="tc">Cantidad necesaria</th><th class="tc">Precio (última compra)</th><th class="tc">Costo proyectado</th></tr></thead><tbody>`;
  let tot = 0;
  filas.forEach(q => { tot += q.costoProy; h += `<tr><td><span class="pill pill-green" style="font-size:11px">${q.nombre}</span></td><td class="tc">${fn(q.diaria, 1)} ${q.unidad}/día</td><td class="tc" style="color:var(--gold-text);font-weight:600">${fn(q.cantProy, 0)} ${q.unidad}</td><td class="tc">${fm(q.precio)}/${q.unidad || 'u.'}</td><td class="tc"><strong>${fm(q.costoProy)}</strong></td></tr>`; });
  h += `<tr style="background:var(--bg2);font-weight:700"><td>Total</td><td></td><td></td><td></td><td class="tc">${fm(tot)}</td></tr></tbody></table></div>
    <div style="background:var(--gold-bg);border-radius:8px;padding:10px 14px;font-size:12px;color:var(--gold-text);margin-top:8px">📦 <strong>Stock a acopiar:</strong> ${filas.map(q => fn(q.cantProy, 0) + ' ' + q.unidad + ' de ' + q.nombre).join(' · ')}</div>`;
  return h;
}

// Cálculo completo de un corral para Proyección de Costos (también lo usa el consolidado)
function egCierreCorral319_(r, corte, rodeosEngTodos) {
  const rid = r.rodeo_id;
  const cfg = egConfig_(rid);
  const stk = Math.max(0, stockPorRodeoACorte_(corte)[String(rid)] || 0); // mismo stock que la Comparación
  const pesoObj = Number(cfg.pesoObjetivo || 520);
  const p = egProyeccion319_(rid, pesoObj, corte);
  const d = calcDetalleCorralEng_(r, corte, rodeosEngTodos);   // ya gastado = mismo número que la Comparación
  const dias = p.diasRest;                                        // 0 si ya llegó, null si no se puede proyectar
  const ins = egInsumosProyeccion319_(rid, dias || 0, corte);
  const alimProy = ins.filter(q => !q.esVet).reduce((s, q) => s + q.costoProy, 0);
  const vetProy = ins.filter(q => q.esVet).reduce((s, q) => s + q.costoProy, 0);
  const fi = egFechaIngreso_(rid);
  const diasHechos = fi ? Math.max(1, Math.round((new Date(corte + 'T00:00:00') - new Date(String(fi).slice(0, 10) + 'T00:00:00')) / 86400000)) : 1;
  const sueldoProy = dias ? d.sueldoProrr / diasHechos * dias : 0;
  const kgSalida = p.yaAlcanzo ? (p.kgHoy || pesoObj) : pesoObj;
  const pv = egPrecioVentaProy319_(r, cfg, kgSalida);
  const ivStockProy = stk * kgSalida * pv.porKg;
  const costoYa = d.cc + d.ca + d.sueldoProrr;
  const costoFalta = alimProy + vetProy + sueldoProy;
  const ingresos = d.iv + (d.cesEnv || 0) + ivStockProy;
  return { r, rid, cfg, stk, pesoObj, p, d, dias, ins, alimProy, vetProy, sueldoProy, kgSalida, pv, ivStockProy, costoYa, costoFalta, costoTotal: costoYa + costoFalta, ingresos, util: dias === null ? null : ingresos - costoYa - costoFalta };
}

function buildEngordeCierre_(rodeoId, fm) {
  const corte = S._corteEng || today();
  const stockC = stockPorRodeoACorte_(corte);
  const todos = rodeosEngordeValidos_();
  const rodeosEng = todos.filter(r => (stockC[String(r.rodeo_id)] || 0) > 0);
  const campFiltro = S._engCampoFiltro || '';
  const filt = campFiltro ? rodeosEng.filter(r => String(r.campo_id) === String(campFiltro)) : rodeosEng;
  const lista = rodeoId ? [rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId))].filter(Boolean) : filt;
  if (!lista.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay corrales con hacienda.</div></div>';
  const calcs = lista.map(r => egCierreCorral319_(r, corte, todos));
  let h = '';
  calcs.forEach(c => {
    const { r, p, d } = c;
    const border = c.util === null ? 'var(--border)' : (c.util >= 0 ? 'var(--green)' : 'var(--red)');
    const salidaTxt = !p.ultima ? 'sin pesadas' : p.yaAlcanzo ? `ya alcanzó ${fn(c.pesoObj, 0)} kg${p.fechaAlcanzo ? ' (aprox. ' + fd(p.fechaAlcanzo) + ')' : ''} — salida inmediata` : p.fechaSalida ? `${fd(p.fechaSalida)} (en ${p.diasRest} días)` : 'sin ganancia diaria';
    h += `<div class="panel" style="border-left:4px solid ${border};margin-bottom:12px">
      <div style="font-weight:700;font-size:15px;margin-bottom:4px">${r.nombre}</div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:12px">${fn(c.stk, 0)} animales · peso estimado hoy ${p.kgHoy ? fn(p.kgHoy, 0) + ' kg' : '—'} · salida: <strong>${salidaTxt}</strong></div>`;
    if (c.dias === null) {
      h += `<div class="empty-state">No se puede proyectar: ${!p.ultima ? 'cargá una pesada' : 'falta la ganancia diaria (una pesada después del ingreso)'}.</div></div>`;
      return;
    }
    h += `<div class="kpi-grid" style="margin-bottom:8px">
        <div class="kpi"><div class="kpi-icon">🧾</div><div class="kpi-label">Ya gastado</div><div class="kpi-val">${fm(c.costoYa)}</div><div class="kpi-sub">entrada ${fm(d.cc)} · alim. y vet. ${fm(d.ca)} · sueldos ${fm(d.sueldoProrr)}</div></div>
        <div class="kpi"><div class="kpi-icon">🔮</div><div class="kpi-label">Falta gastar</div><div class="kpi-val">${fm(c.costoFalta)}</div><div class="kpi-sub">${c.dias} días · alim. ${fm(c.alimProy)}${c.vetProy ? ' · vet. ' + fm(c.vetProy) : ''} · sueldos ${fm(c.sueldoProy)}</div></div>
        <div class="kpi"><div class="kpi-icon">💲</div><div class="kpi-label">Costo total al cierre</div><div class="kpi-val">${fm(c.costoTotal)}</div></div>
        <div class="kpi"><div class="kpi-icon">💵</div><div class="kpi-label">Ingresos al cierre</div><div class="kpi-val">${fm(c.ingresos)}</div><div class="kpi-sub">ventas hechas ${fm(d.iv)}${d.cesEnv ? ' + cesión enviada ' + fm(d.cesEnv) : ''} + stock ${fn(c.stk, 0)} × ${fn(c.kgSalida, 0)} kg × ${fm(c.pv.porKg)} (${c.pv.origen})</div></div>
        <div class="kpi"><div class="kpi-icon">${c.util >= 0 ? '📈' : '📉'}</div><div class="kpi-label">Utilidad proyectada al cierre</div><div class="kpi-val ${c.util >= 0 ? 'kpi-pos' : 'kpi-neg'}">${fm(c.util)}</div><div class="kpi-sub">${c.stk + (d.cantIng || 0) ? fm(c.util / Math.max(1, d.cantIng)) + ' por cabeza ingresada' : ''}</div></div>
      </div>`;
    const tabla = (titulo, fs) => {
      if (!fs.length) return '';
      let t = `<div class="section-label" style="margin-top:14px">${titulo}</div><div class="tw"><table class="dt"><thead><tr><th>Producto</th><th class="tc">Ya gastado<br><span style="font-weight:400;font-size:10px">(precio del día de cada consumo)</span></th><th class="tc">Consumo diario<br><span style="font-weight:400;font-size:10px">(últimos 30 días)</span></th><th class="tc">Falta (cantidad)</th><th class="tc">Falta ($)</th><th class="tc">Total al cierre</th></tr></thead><tbody>`;
      let a = 0, b = 0;
      fs.forEach(q => { a += q.acum; b += q.costoProy; t += `<tr><td><span class="pill ${q.esVet ? 'pill-gray' : 'pill-green'}" style="font-size:11px">${q.nombre}</span>${!q.activo ? ' <span style="font-size:10px;color:var(--text3)">(dado de baja en el corral)</span>' : ''}</td><td class="tc">${fm(q.acum)}</td><td class="tc" style="color:var(--text2)">${q.diaria ? fn(q.diaria, 1) + ' ' + q.unidad + '/día' : '—'}</td><td class="tc" style="color:var(--gold-text);font-weight:600">${q.cantProy ? fn(q.cantProy, 0) + ' ' + q.unidad : '—'}</td><td class="tc" style="color:var(--gold-text);font-weight:600">${q.costoProy ? fm(q.costoProy) : '—'}</td><td class="tc"><strong>${fm(q.acum + q.costoProy)}</strong></td></tr>`; });
      return t + `<tr style="background:var(--bg2);font-weight:700"><td>Total</td><td class="tc">${fm(a)}</td><td></td><td></td><td class="tc" style="color:var(--gold-text)">${fm(b)}</td><td class="tc">${fm(a + b)}</td></tr></tbody></table></div>`;
    };
    h += tabla('🌿 Alimentación', c.ins.filter(q => !q.esVet));
    h += tabla('💉 Veterinaria', c.ins.filter(q => q.esVet));
    const acopio = c.ins.filter(q => !q.esVet && q.cantProy > 0);
    if (acopio.length) h += `<div style="background:var(--gold-bg);border-radius:8px;padding:10px 14px;font-size:12px;color:var(--gold-text);margin-top:8px">📦 <strong>Stock necesario hasta la salida:</strong> ${acopio.map(q => fn(q.cantProy, 0) + ' ' + q.unidad + ' de ' + q.nombre).join(' · ')}</div>`;
    h += '</div>';
  });
  if (!rodeoId && calcs.length > 1) {
    const ok = calcs.filter(c => c.util !== null);
    const S_ = k => ok.reduce((s, c) => s + (typeof k === 'function' ? k(c) : c[k]), 0);
    const totUtil = S_('util');
    const mc = totUtil >= 0 ? 'var(--green)' : 'var(--red)', mb = totUtil >= 0 ? 'var(--green-bg)' : 'rgba(220,50,50,0.08)';
    const insMap = {};
    ok.forEach(c => c.ins.filter(q => !q.esVet && q.cantProy > 0).forEach(q => { const m = insMap[q.pid] || (insMap[q.pid] = { nombre: q.nombre, unidad: q.unidad, cant: 0, costo: 0 }); m.cant += q.cantProy; m.costo += q.costoProy; }));
    const caja = (bg, lbl, v) => `<div style="background:${bg};border-radius:8px;padding:10px 16px"><div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2)">${lbl}</div><div style="font-size:18px;font-weight:800">${fm(v)}</div></div>`;
    h += `<div class="panel" style="border-top:2px solid var(--border2);margin-top:8px">
      <div class="panel-title">📊 Resumen consolidado — ${ok.length} corrales${ok.length < calcs.length ? ' (' + (calcs.length - ok.length) + ' sin proyección no suman)' : ''}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        ${caja('var(--clay-bg)', 'Ya gastado', S_('costoYa'))}
        ${caja('var(--gold-bg)', 'Falta gastar', S_('costoFalta'))}
        ${caja('var(--bg2)', 'Costo total al cierre', S_('costoTotal'))}
        ${caja('var(--green-bg)', 'Ingresos al cierre', S_('ingresos'))}
      </div>
      <div style="background:${mb};border-radius:10px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${mc}">Utilidad proyectada consolidada</div>
        <div style="font-size:28px;font-weight:800;color:${mc}">${fm(totUtil)}</div>
      </div>
      ${Object.keys(insMap).length ? `<div style="font-size:12px;color:var(--gold-text)">📦 <strong>Alimento necesario entre todos los corrales:</strong> ${Object.values(insMap).map(m => fn(m.cant, 0) + ' ' + m.unidad + ' de ' + m.nombre + ' (' + fm(m.costo) + ')').join(' · ')}</div>` : ''}
    </div>`;
  }
  return h;
}

function buildEngordeHistorial_(rodeosEng, fm) {
  const lotes = egLotes_().sort((a, b) => String(b.fechaCierre).localeCompare(String(a.fechaCierre)));
  // Detectar corrales en 0 que no tienen lote cerrado hoy
  const cerrados = rodeosEng.filter(r => {
    const stk = egStock_(r.rodeo_id);
    // OJO — bug encontrado: antes comparaba "l.fechaCierre === today()", así que
    // un lote archivado en cualquier fecha que NO fuera HOY (por ejemplo, ayer,
    // o hace dos meses) volvía a aparecer como "pendiente de guardar" cada vez
    // que se entraba a esta pantalla. Ahora se compara contra la fecha de
    // INGRESO del ciclo actual del corral: si ya existe un lote archivado que
    // arrancó en esa misma fecha, es el mismo ciclo ya guardado (sin importar
    // cuándo se guardó). Si el corral se reutiliza más adelante con una entrada
    // NUEVA (fecha de ingreso distinta), sí vuelve a proponerse guardar — es
    // correctamente un lote distinto.
    const fechaIngresoActual = egFechaIngreso_(r.rodeo_id);
    const yaGuardado = lotes.some(l => l.rodeoId===String(r.rodeo_id) && l.fechaApertura===fechaIngresoActual);
    return stk===0 && egCantIngresada_(r.rodeo_id)>0 && !yaGuardado;
  });
  let h = '';
  cerrados.forEach(r => {
    h += `<div style="background:var(--blue-bg);border-radius:8px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
      <div><div style="font-size:13px;font-weight:600;color:var(--blue-text)">${r.nombre} — lote completado</div>
      <div style="font-size:12px;color:var(--blue-text)">Stock en 0. Podés guardar este lote en el historial.</div></div>
      <button class="btn btn-primary" id="eg-cerrar-${r.rodeo_id}" data-rodeo="${r.rodeo_id}" style="font-size:12px;padding:6px 14px">📋 Guardar en historial</button>
    </div>`;
  });
  if (!lotes.length) {
    h += '<div class="empty-state"><span class="ico">📋</span><div class="msg">No hay lotes cerrados. Cuando un corral llegue a stock 0 podés guardarlo acá.</div></div>';
    return h;
  }
  h += '<div class="tw"><table class="dt"><thead><tr><th></th><th>Corral</th><th class="tc">Apertura</th><th class="tc">Cierre</th><th class="tc">Días</th><th class="tc">Animales</th><th class="tc">Kg ganados</th><th class="tc">GDP</th><th class="tc">Conversión (MS)</th><th class="tc">Costo alim.</th><th class="tc">Ingreso</th><th class="tc">Utilidad</th><th></th></tr></thead><tbody>';
  lotes.forEach(l => {
    const dias = Math.round((new Date(l.fechaCierre)-new Date(l.fechaApertura))/86400000);
    // Ingreso total del lote = ventas reales + cesión interna enviada a otro corral
    // (si el corral se cerró trasladando animales en vez de vendiéndolos). Antes
    // solo se contaba ing_ventas, dejando la utilidad falsamente negativa en los
    // corrales que se cierran por traslado interno.
    const ingTotalLote = l.ingVentas + (l.ingCesEnviada||0);
    // v319 -- utilidad COMPLETA y en vivo (la misma de la Comparación: ventas + cesión
    // enviada − entrada − alimentación − sueldos). La guardada al cerrar usaba una
    // fórmula vieja (sin sueldos ni cesión enviada); se muestra abajo como referencia.
    const rodeoLote319_ = rodeosTodos().find(r => String(r.rodeo_id) === l.rodeoId);
    const det319_ = rodeoLote319_ ? calcDetalleCorralEng_(rodeoLote319_, today(), rodeosEng) : null;
    const utilGuardada319_ = ingTotalLote - l.costoCompra - l.costoAlim;
    const util = det319_ ? det319_.util : utilGuardada319_;
    l._util319 = util; l._diasCab319 = det319_ && det319_.cantIng ? det319_.cantIng : (l.animales || 0);
    h += `<tr>
      <td><button class="btn-ghost btn-sm" style="font-size:12px" onclick="const d=document.getElementById('hist-det-${l.id}');d.style.display=d.style.display==='none'?'table-row':'none';this.textContent=d.style.display==='none'?'▶':'▼'">▶</button></td>
      <td><strong>${l.nombre}</strong></td>
      <td class="tc">${fd(l.fechaApertura)}</td>
      <td class="tc">${fd(l.fechaCierre)}</td>
      <td class="tc">${dias} días</td>
      <td class="tc">${fn(l.animales,0)} cab.</td>
      <td class="tc">${fn(l.kgGanados,0)} kg</td>
      <td class="tc">${l.ganDiaria?fn(l.ganDiaria,3)+' kg/día':'—'}</td>
      <td class="tc">${l.conversionMS?fn(l.conversionMS,1)+' : 1':'—'}</td>
      <td class="tc">${fm(l.costoAlim)}</td>
      <td class="tc">${fm(ingTotalLote)}${l.ingCesEnviada>0?`<div style="font-size:10px;color:var(--text3)">incl. ${fm(l.ingCesEnviada)} cesión interna</div>`:''}</td>
      <td class="tc" style="font-weight:700;color:${util>=0?'var(--green-text)':'var(--clay-text)'}">${fm(util)}${l._diasCab319 ? `<div style="font-size:10px;font-weight:400;color:var(--text3)">${fm(util / l._diasCab319)}/cab. · ${fm(util / l._diasCab319 / Math.max(1, dias))}/cab./día</div>` : ''}${det319_ && Math.abs(utilGuardada319_ - util) > 1 ? `<div style="font-size:10px;font-weight:400;color:var(--text3)" title="Calculada con la fórmula vieja, sin sueldos ni cesión enviada">al cierre: ${fm(utilGuardada319_)}</div>` : ''}</td>
      <td><button class="btn-del" data-del-lote="${l.id}">🗑</button></td>
    </tr>`;
    // Detalle expandible — calculado EN VIVO con calcDetalleCorralEng_ (los
    // mismos datos crudos que usa Comparación), no con las columnas
    // congeladas de la hoja Engorde Lotes. Así, si más adelante se corrige
    // algo viejo (un precio, una pesada, un costo mal cargado), el detalle
    // de un lote ya archivado se actualiza solo al desplegarlo — no queda
    // pegado al valor del día que se guardó en Historial.
    const rodeoLote = rodeosTodos().find(r => String(r.rodeo_id) === l.rodeoId);
    h += `<tr id="hist-det-${l.id}" style="display:none;background:var(--bg2)"><td colspan="13" style="padding:14px 16px">`;
    if (!rodeoLote) {
      h += `<div style="font-size:12px;color:var(--text3)">Este rodeo ya no existe en el catálogo de Rodeos — no se puede recalcular el detalle en vivo.</div>`;
    } else {
      const d = calcDetalleCorralEng_(rodeoLote, today(), rodeosEng);
      h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px 20px;font-size:12.5px">
        <div><span style="color:var(--text3)">Animales ingresados</span><br><strong>${fn(d.cantIng,0)} cab.</strong></div>
        <div><span style="color:var(--text3)">Kg ingresados</span><br><strong>${fn(d.kgI,0)} kg</strong></div>
        <div><span style="color:var(--text3)">Kg vendidos</span><br><strong>${fn(d.kgV,0)} kg</strong></div>
        ${d.kgCedido>0?`<div><span style="color:var(--text3)">Kg cedidos (a otro corral)</span><br><strong>${fn(d.kgCedido,0)} kg</strong></div>`:''}
        <div><span style="color:var(--text3)">Kg ganados</span><br><strong>${fn(d.kgG,0)} kg</strong></div>
        <div><span style="color:var(--text3)">Cesión/compra externa</span><br><strong>${fm(d.ccExterno)}</strong></div>
        ${d.ccInterno>0?`<div><span style="color:var(--text3)">Cesión interna recibida</span><br><strong>${fm(d.ccInterno)}</strong></div>`:''}
        <div><span style="color:var(--text3)">Costo alimentación</span><br><strong>${fm(d.ca)}</strong></div>
        <div><span style="color:var(--text3)">Sueldos (prorrateado)</span><br><strong>${fm(d.sueldoProrr)}</strong></div>
        <div><span style="color:var(--text3)">Ingreso ventas</span><br><strong>${fm(d.iv)}</strong></div>
        ${d.cesEnv>0?`<div><span style="color:var(--text3)">Cesión enviada (a otro corral)</span><br><strong>${fm(d.cesEnv)}</strong></div>`:''}
        <div><span style="color:var(--text3)">Alim. / kg ganado</span><br><strong>${d.caXkg!==null?fm(d.caXkg):'—'}</strong></div>
        <div><span style="color:var(--text3)">Utilidad (recalculada hoy)</span><br><strong style="color:${d.util>=0?'var(--green-text)':'var(--clay-text)'}">${fm(d.util)}</strong></div>
      </div>`;
    }
    h += `</td></tr>`;
  });
  h += '</tbody></table></div>';
  if (lotes.length>1) {
    const promGD = lotes.filter(l=>l.ganDiaria).reduce((s,l)=>s+l.ganDiaria,0)/lotes.filter(l=>l.ganDiaria).length;
    const promUtil = lotes.reduce((s,l)=>s+(l._util319 !== undefined ? l._util319 : (l.ingVentas+(l.ingCesEnviada||0)-l.costoCompra-l.costoAlim)),0)/lotes.length; // v319
    h += `<div class="section-label" style="margin-top:16px">Promedios históricos (${lotes.length} lotes)</div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-icon">📈</div><div class="kpi-label">GDP prom.</div><div class="kpi-val">${fn(promGD,3)} kg/día</div></div>
      <div class="kpi"><div class="kpi-icon">${promUtil>=0?'📈':'📉'}</div><div class="kpi-label">Utilidad prom./lote</div><div class="kpi-val ${promUtil>=0?'kpi-pos':'kpi-neg'}">${fm(promUtil)}</div></div>
    </div>`;
  }
  return h;
}
