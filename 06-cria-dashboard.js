
function buildDashboard() {
  // page distingue 'dashboard' (resumen, tamaño acotado) de 'dashboard_costos'
  // (detalle línea por línea que crece sin límite) — mismo patrón que ya usa
  // buildEngorde() para separar 'engorde' de 'engorde_costos'. Ningún cálculo
  // cambia entre una y otra: es solo qué bloques se imprimen al final.
  const page = S.page;
  // Mostrar loader mientras cargan los datos
  if (!S.cache.movimientos || !S.cache.ventas || !S.cache.campanas) {
    return '<div class="loader"><div class="spinner"></div>Cargando datos del dashboard…</div>';
  }
  // Se reinicia en cada render — si no, un render viejo podría quedar
  // memoizado con datos de S.cache que ya cambiaron (ej. después de editar
  // un Movimiento).
  _memoEiCriaCampana_ = {};
  const campos   = (S.catalogs && S.catalogs.campos) || [];
  const rodeos   = (S.catalogs && S.catalogs.rodeos) || [];
  // Fecha de corte: por defecto hoy. Todo lo que esté cargado con fecha posterior
  // (ej. una venta o un consumo de mitad de mes que no querés que "manche" todavía
  // el resultado del período que estás analizando) queda afuera del cálculo hasta
  // que muevas la fecha.
  const corteCria = S._corteCria || today();
  const productos= S.cache.productos || [];
  const sueldos  = sueldosGetAll_();
  const pesadas  = (S.cache.pesadas || []).filter(p => (p.fecha||'') <= corteCria);

  // Campañas disponibles — vienen del catálogo real de Campañas (mismo que ya
  // usan Servicios/Tactos/Ventas/Cesiones/Consumos/Compras al cargar cada
  // registro), no de un texto libre. Por default se abre en la campaña
  // marcada como "activa"; si no hay ninguna marcada, la más reciente.
  const campanasCat = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  const campanaActivaCria = campanasCat.find(c => c.activa===true || String(c.activa).toUpperCase()==='TRUE');
  const campSelec = S._dashCampana || (campanaActivaCria ? campanaActivaCria.campana_id : (campanasCat[0]?.campana_id || ''));
  const campSelecObj = campanasCat.find(c => String(c.campana_id) === String(campSelec));
  // Si la campaña elegida NO es la activa, ya está cerrada — no tiene sentido
  // "cortarla" a mitad de camino con una fecha, tiene que mostrar SIEMPRE el
  // total completo de esa campaña, sin importar dónde esté puesto el selector
  // de fecha de corte. El corte de fecha solo tiene sentido en la campaña EN
  // CURSO (para ver "cómo venimos hasta tal día"). Se calcula acá arriba (no
  // solo donde se usa para el panel de Estado reproductivo más abajo) porque
  // también hace falta para decidir si Ventas/Movimientos/Consumos/Compras/
  // Mortandad respetan el corte o no.
  const esCampanaActivaCria = !!(campSelecObj && (campSelecObj.activa===true || String(campSelecObj.activa).toUpperCase()==='TRUE'));
  const _criaMoneda = S.criaMoneda || 'ARS';
  const fmCria_ = p => fmonACorte_(p, _criaMoneda, corteCria);

  // Todo lo que antes se cortaba solo "hasta la fecha de corte" (acumulado
  // desde siempre) ahora ADEMÁS tiene que pertenecer a la campaña elegida
  // (campana_id guardado en cada registro) — así Ventas/Cesiones/Consumos
  // quedan acotados exactamente igual que Compras, en vez de mezclar todas
  // las campañas juntas. El corte de fecha se mantiene como límite superior
  // DENTRO de la campaña (para poder ver "cómo viene" a mitad de camino).
  //
  // OJO — registros viejos (cargados antes de que existiera este selector)
  // no tienen campana_id guardado todavía. Si se los excluyera directo,
  // desaparecerían del Dashboard de un día para el otro. Por eso, cuando
  // falta el campana_id, se usa la campaña que corresponde por FECHA como
  // respaldo — mismo criterio de "default por fecha, editable" que ya rige
  // en todos los formularios nuevos. (campanaEfectiva_ ahora es global, ver
  // su definición junto a campanaDeFecha_.)
  const movs     = (S.cache.movimientos || []).filter(m => (!esCampanaActivaCria || (m.fecha||'') <= corteCria) && campanaEfectiva_(m.fecha, m.campana_id)===String(campSelec));
  const ventas   = (S.cache.ventas || []).filter(v => (!esCampanaActivaCria || (v.fecha_salida||'') <= corteCria) && campanaEfectiva_(v.fecha_salida, v.campana_id)===String(campSelec));
  const consumos = (S.cache.consumos_insumos || []).filter(c => (!esCampanaActivaCria || (c.fecha||'') <= corteCria) && campanaEfectiva_(c.fecha, c.campana_id)===String(campSelec));
  const comprasH = comprasHacGetAll_().filter(c => (!esCampanaActivaCria || (c.fecha||'') <= corteCria) && campanaEfectiva_(c.fecha, c.campana_id)===String(campSelec));
  // v15: Mortandad ya tiene campana_id propio (antes no tenía forma de acotarse
  // a una campaña — solo se cortaba por fecha, mezclando muertes de campañas
  // distintas al mirar una campaña ya cerrada). Mismo criterio que el resto:
  // si el registro no tiene campana_id cargado (viejo, de antes de v15), se
  // usa la campaña que corresponde por fecha como respaldo. Y, como el resto,
  // el corte de fecha solo aplica si esta es la campaña activa.
  const mortandadCria = (S.cache.mortandad || []).filter(m => (!esCampanaActivaCria || (m.fecha||'') <= corteCria) && campanaEfectiva_(m.fecha, m.campana_id)===String(campSelec));

  const campSelecField = S._dashCampo || '';

  // Rodeos de Cría
  const rodeosCria = rodeos.filter(r => normAct_(r.actividad)==='cria');

  // ── Header con pestañas ─────────────────────────────────────────────
  const criaTabs = [
    { k: 'dashboard',            icon: '◈',  label: 'Dashboard' },
    { k: 'dashboard_costos',     icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'servicios',            icon: '⚭',  label: 'Servicios' },
    { k: 'tactos',               icon: '◔',  label: 'Tactos' },
    { k: 'abortos',              icon: '⊘',  label: 'Abortos' },
    { k: 'pariciones',           icon: '✦',  label: 'Pariciones' },
    { k: 'destetes',             icon: '⊞',  label: 'Destetes' },
  ];
  let h = `<div class="page-header">
    <div class="page-title">Cría</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      ${criaTabs.map(t => `<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}
      <button onclick="S.criaMoneda=S.criaMoneda==='USD'?'ARS':'USD';render()"
        style="margin-left:auto;padding:6px 14px;border-radius:20px;border:none;cursor:pointer;font-size:13px;font-weight:600;background:var(--blue);color:#fff;display:flex;align-items:center;gap:6px">
        💵 ${(S.criaMoneda||'ARS')==='USD'?'Ver en ARS':'Ver en U$S'}
      </button>
    </div>
  </div>`;

  // ── Selector de campaña ─────────────────────────────────────────────
  h += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
      ${campanasCat.length
        ? `<select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:140px"
            onchange="S._dashCampana=this.value;render()">
            ${campanasCat.map(c=>`<option value="${c.campana_id}" ${String(c.campana_id)===String(campSelec)?'selected':''}>${c.nombre}${campEsActivaNombre314_(c.nombre)?' (activa)':(!c.fecha_fin?' (en curso)':'')}</option>`).join('')}
          </select>`
        : '<span style="font-size:13px;color:var(--text3)">Sin campañas cargadas — creá una en el catálogo de Campañas</span>'
      }
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campo:</label>
      <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:160px"
        onchange="S._dashCampo=this.value;render()">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}" ${String(c.campo_id)===String(campSelecField)?'selected':''}>${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Fecha de corte:</label>
      <input type="date" value="${corteCria}" style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
        onchange="S._corteCria=this.value;render()">
      ${corteCria!==today()?`<button class="btn btn-ghost btn-sm" onclick="S._corteCria=null;render()" title="Volver a hoy">↺ Hoy</button>`:''}
    </div>
    <button class="btn btn-secondary btn-sm" onclick="${page === 'dashboard_costos' ? 'exportarCostosInsumos301_()' : 'exportarAuditoriaCriaExcel_()'}" title="Descarga en Excel lo que se ve en esta pantalla, con la campaña, el campo y la fecha de corte elegidos">📊 Exportar a Excel</button>
  </div>`;

  if (!campSelec) {
    h += `<div class="empty-state"><span class="ico">📊</span><div class="msg">Cargá al menos una Campaña en el catálogo de Campañas para ver el dashboard.</div></div>`;
    return h;
  }

  // v301 -- la pestaña Costos es ahora la pantalla de Alimentación y Veterinaria
  if (page === 'dashboard_costos') {
    return h + buildCostosInsumos301_({ campSelec, campSelecObj, esActiva: esCampanaActivaCria, corte: corteCria, campoSel: campSelecField, moneda: _criaMoneda });
  }

  // Selector de campo integrado arriba

  // Advertencia si faltan precios de valorización
  const precios = preciosValGet_();
  const haPrecios = Object.values(precios).some(v => v > 0);
  if (!haPrecios) {
    h += `<div style="background:var(--gold-bg);border:1px solid var(--gold);border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;gap:10px;align-items:center">
      <span style="font-size:20px">⚠️</span>
      <div>
        <div style="font-weight:600;color:var(--gold-text)">Sin precios de valorización</div>
        <div style="font-size:12px;color:var(--text2);margin-top:2px">Cargá los precios en <button class="btn btn-ghost btn-sm" onclick="goto('precios_valorizacion')" style="font-size:12px;padding:0 4px">💲 Precios de valorización</button> para ver el stock valorizado.</div>
      </div>
    </div>`;
  }

  // ── INGRESOS ────────────────────────────────────────────────────────
  // Filtrar rodeos de Cría por campo si hay selección
  const rodeosCriaFilt = campSelecField
    ? rodeosCria.filter(r => String(r.campo_id) === String(campSelecField))
    : rodeosCria;
  // 1. Ventas de la campaña (rodeos de Cría)
  const rodeosCriaIds = new Set(rodeosCriaFilt.map(r=>String(r.rodeo_id)));
  const ventasCria = ventas.filter(v => rodeosCriaIds.has(String(v.rodeo_id)));
  // Cotización DEL DÍA DE CADA VENTA, no la de hoy — mismo criterio aplicado en
  // Terminación (egIngVentas_/egCostoCompra_): una venta de hace 5 meses valía
  // una cantidad de dólares específica ESE día, no lo que indica la cotización
  // actual. Sumar en pesos y convertir el total al final con la cotización de
  // hoy mezclaría meses distintos a un tipo de cambio que no corresponde a
  // ninguno de ellos.
  const totalVentas = ventasCria.reduce((s,v) => {
    const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, _criaMoneda);
  }, 0);

  // 2. Cesiones a Recría/Engorde (movimientos de traslado desde rodeos Cría a Recría/Engorde)
  const rodeosPorId = Object.fromEntries(rodeos.map(r=>[String(r.rodeo_id),r]));
  const cesiones = movs.filter(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
    const origen  = rodeosPorId[String(m.rodeo_origen_id)];
    const destino = rodeosPorId[String(m.rodeo_destino_id)];
    return origen && normAct_(origen.actividad)==='cria' &&
           destino && (normAct_(destino.actividad)==='recria'||normAct_(destino.actividad)==='engorde'||normAct_(destino.actividad)==='terminacion');
  });
  // Valorizar cesiones — misma lógica que el panel de detalle para que coincidan
  // Prioridad: precio_kg → precio_cabeza (como $/kg en cesiones) → valorización del mes
  const totalCesiones = cesiones.reduce((s,m) => {
    const cant     = Number(m.cantidad)||0;
    const peso     = Number(m.peso_prom_kg)||0;
    const precioKg = Number(m.precio_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    let importeARS;
    if (precioCabeza > 0) {
      // Precio por cabeza: NUNCA se multiplica por peso — es la misma
      // regla que ya usamos en la pantalla de Cesiones.
      importeARS = cant * precioCabeza;
    } else if (precioKg && peso) {
      importeARS = cant * peso * precioKg;
    } else if (precioKg && !peso) {
      // Tiene precio pero no peso — buscar peso de última pesada del rodeo
      const pesadasRodeo = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoFallback = pesadasRodeo[0] ? Number(pesadasRodeo[0].peso_prom_kg)||0 : 0;
      importeARS = cant * pesoFallback * precioKg;
    } else {
      // Sin precio — valorizar con precios de stock del mes
      const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
      const cat = (rodeo?.categoria||'').toLowerCase().trim();
      const pesadasRodeo = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoP = pesadasRodeo[0] ? Number(pesadasRodeo[0].peso_prom_kg)||0 : 0;
      importeARS = valorizarRodeo_(rodeo||{categoria:cat}, cant, pesoP);
    }
    // Cotización DEL DÍA DE LA CESIÓN, no la de hoy.
    return s + convertirAMoneda_(importeARS, m.fecha, _criaMoneda);
  }, 0);

  // 2b. Reposición de Vientres — el espejo de "Cesiones a Recría/Engorde":
  // acá el animal viaja al revés (Recría → Cría), típicamente vaquillonas que
  // se inseminan y vuelven al plantel de cría. Es un EGRESO para Cría (entra
  // un animal, "cuesta" lo mismo que le costó salir a Recría) — simétrico al
  // ingreso "Reposición a Cría" del lado de Recría. Se identifica por
  // ACTIVIDAD de los rodeos (no por el tag [erid:...], porque no todos los
  // traslados de este tipo lo tienen — por ejemplo uno cargado a mano por
  // ABM+Movimientos en vez de por la pantalla de Egresos Recría).
  const reposicionVientres = movs.filter(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
    const origen  = rodeosPorId[String(m.rodeo_origen_id)];
    const destino = rodeosPorId[String(m.rodeo_destino_id)];
    return origen && normAct_(origen.actividad)==='recria' &&
           destino && normAct_(destino.actividad)==='cria' &&
           rodeosCriaIds.has(String(m.rodeo_destino_id));
  });
  // Misma valorización de 3 niveles que totalCesiones: precio_cabeza →
  // precio_kg → tabla de Precios Valorización por categoría (del rodeo de
  // ORIGEN, que es el que define qué eran esos animales antes de pasar a Cría).
  const totalReposicionVientres = reposicionVientres.reduce((s,m) => {
    const cant = Number(m.cantidad)||0;
    const peso = Number(m.peso_prom_kg)||0;
    const precioKg = Number(m.precio_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    let importeARS;
    if (precioCabeza > 0) {
      importeARS = cant * precioCabeza;
    } else if (precioKg && peso) {
      importeARS = cant * peso * precioKg;
    } else if (precioKg && !peso) {
      const pesadasRodeo = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoFallback = pesadasRodeo[0] ? Number(pesadasRodeo[0].peso_prom_kg)||0 : 0;
      importeARS = cant * pesoFallback * precioKg;
    } else {
      const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
      const pesadasRodeo = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoP = pesadasRodeo[0] ? Number(pesadasRodeo[0].peso_prom_kg)||0 : 0;
      importeARS = valorizarRodeo_(rodeo||{categoria:'vaquillona'}, cant, pesoP);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, _criaMoneda);
  }, 0);

  // 3. Stock valorizado actual (rodeos Cría)
  // Arranca con la Existencia Inicial HEREDADA (recursiva, ver
  // eiCriaCampana_/efCriaCampanaStockPorRodeo_ más arriba) en vez de {} —
  // así una campaña que no sea la primera del sistema ya no arranca de cero.
  // OJO — bug real encontrado y corregido: eiCriaCampana_(campSelec) YA
  // incluye los "Saldo inicial" genuinos tageados directo a esta misma
  // campaña (ver su propio filtro "propios" más arriba). Este loop de acá
  // abajo NO tiene que volver a sumar los Saldo Inicial NO-parición — si no,
  // un rodeo con Saldo Inicial real en esta campaña (típicamente solo pasa en
  // la primera campaña del sistema) quedaba contado DOS veces. PERO los
  // Saldo Inicial que SÍ son altas por Parición (nacimientos del período,
  // tag [pid:...]) quedan justo AFUERA de eiCriaCampana_ a propósito (van en
  // el renglón "Nacimientos" de la Conciliación, no en "EI") — así que esos
  // sí hay que sumarlos acá, o los terneros recién nacidos desaparecen del
  // stock (bug real detectado: "Terneros al pie" quedaba afuera de todos
  // lados a la vez).
  const stockPorRodeo = Object.assign({}, eiCriaCampana_(campSelec).stockPorRodeo);
  movs.forEach(m => {
    const cant = Number(m.cantidad)||0;
    // v22: esAltaPorParicion_ ya cubre 'Nacimiento' (nuevo) y 'Saldo inicial'
    // + tag (viejo) — se saca el "if (m.tipo==='Saldo inicial')" de afuera,
    // que antes tapaba a los nacimientos nuevos (fallan ese chequeo de tipo
    // antes de llegar siquiera a esAltaPorParicion_) y los dejaba sin sumar
    // al stock — el mismo bug de "Terneros al pie" que se arregló acá, pero
    // reintroducido si un Nacimiento nuevo no entra por este camino.
    if (esAltaPorParicion_(m)) {
      stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
      // Saldo inicial NO-parición: ya contado en eiCriaCampana_(campSelec) más arriba.
    } else if (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') {
      if (m.rodeo_origen_id)  stockPorRodeo[String(m.rodeo_origen_id)]  = (stockPorRodeo[String(m.rodeo_origen_id)] ||0) - cant;
      if (m.rodeo_destino_id) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    }
  });
  ventas.forEach(v => {
    stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0);
  });
  // Restar mortandad — igual que el backend getStockTodos, respetando la fecha de corte
  mortandadCria.forEach(m => {
    if (esMortandadPorParicion_(m)) return; // nacido muerto: la madre sigue viva
    stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1);
  });

  // Fecha de valorización de esta campaña: si NO es la campaña activa (ya
  // cerró), se valoriza SIEMPRE a su fecha_fin (fija, no cambia según cuándo
  // la consultes). Si SÍ es la activa, se valoriza a la fecha de consulta
  // (corte) — el precio vigente hoy o el último cargado antes.
  // OJO — bug real encontrado y corregido: antes se usaba "¿tiene fecha_fin
  // cargada?" para decidir esto, pero las campañas se cargan con las DOS
  // fechas desde el arranque (son períodos de calendario conocidos de
  // antemano, ej. 01/05/2026 a 30/04/2027) — así que la campaña activa
  // TAMBIÉN tiene fecha_fin cargada, y con ese criterio se la valorizaba
  // igual que si ya hubiese cerrado (a una fecha futura, ni siquiera
  // llegada). La señal correcta de "¿está cerrada?" es el flag "activa" del
  // catálogo de Campañas (esCampanaActivaCria), no la presencia de fecha_fin.
  const fechaValoracionCampSelec = !esCampanaActivaCria && campSelecObj && campSelecObj.fecha_fin ? campSelecObj.fecha_fin : corteCria;
  let stockValCriaARS = 0;
  const stockDetalleRows = [];
  rodeosCriaFilt.forEach(r => {
    const stock = Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0);
    if (!stock) return;
    const pesoP = ultimaPesadaACorte_(r.rodeo_id, fechaValoracionCampSelec);
    const val = valorizarRodeoAFecha_(r, stock, fechaValoracionCampSelec);
    stockValCriaARS += val;
    if (val > 0 || stock > 0) stockDetalleRows.push({ rodeo: r, stock, pesoP, val });
  });
  // "Stock valorizado" es un ítem de BALANCE — se convierte una sola vez, a
  // la cotización de la MISMA fecha de valorización (fija si la campaña ya
  // cerró, de corte si está en curso) — no siempre "hoy".
  const stockValCria = convertirAMoneda_(stockValCriaARS, fechaValoracionCampSelec, _criaMoneda);

  const totalIngresos = totalVentas + totalCesiones + stockValCria;

  // ── EGRESOS ─────────────────────────────────────────────────────────
  // 1. Stock inicial (saldos iniciales de rodeos Cría, filtrado por campo)
  // Se excluyen acá los "Saldo inicial" que en realidad son altas por Parición
  // (identificados por el tag [pid:...] en observaciones) — esos no son carga
  // inicial de stock, son nacimientos del período, y se muestran aparte más
  // abajo para que el Existencia (EI + Nacimientos − Ventas − Mortandad = EF)
  // cierre de forma intuitiva en los reportes.
  const saldosIniciales = movs.filter(m => {
    if (m.tipo !== 'Saldo inicial') return false;
    if (esAltaPorParicion_(m)) return false;
    if (!rodeosCriaIds.has(String(m.rodeo_destino_id))) return false;
    if (campSelecField && String(m.campo_destino_id) !== String(campSelecField)) return false;
    return true;
  });
  // Existencia Inicial HEREDADA de la campaña anterior (recursiva, ver
  // eiCriaCampana_/efCriaCampanaStockPorRodeo_ más arriba) — valorizada a
  // precios de HOY, mismo criterio que "Stock valorizado actual". Se suma a
  // los Saldos Iniciales REALES tageados directo a esta campaña (en la
  // práctica, solo distinto de cero en la primera campaña del sistema) para
  // armar el renglón "Stock inicial" completo, sin depender de haber creado
  // ningún Movimiento artificial.
  const campAnteriorObj = campanaAnteriorA_(campSelec);
  const eiHeredadoStockPorRodeo = campAnteriorObj ? efCriaCampanaStockPorRodeo_(campAnteriorObj.campana_id) : {};
  const eiHeredadoARS = campAnteriorObj ? valorizarStockPorRodeoAFecha_(eiHeredadoStockPorRodeo, rodeosCriaFilt, campAnteriorObj.fecha_fin) : 0;
  const totalSaldoInicial = convertirAMoneda_(eiHeredadoARS, campAnteriorObj ? campAnteriorObj.fecha_fin : corteCria, _criaMoneda) + saldosIniciales.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, _criaMoneda), 0);

  // Altas por Parición (nacimientos) del período — mismo universo de rodeos/campo
  // que saldosIniciales, pero solo los que tienen el tag [pid:...].
  const altasParicionCria = movs.filter(m => {
    if (!esAltaPorParicion_(m)) return false;
    if (!rodeosCriaIds.has(String(m.rodeo_destino_id))) return false;
    if (campSelecField && String(m.campo_destino_id) !== String(campSelecField)) return false;
    return true;
  });
  const nacCabCria = altasParicionCria.reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  // Valor de esos nacimientos — se valorizan igual que el stock (Precios de
  // Valorización del rodeo de terneros/as que los recibió), no a precio de
  // costo (que es 0, un ternero recién nacido no tiene "precio de compra").
  const nacImpCria = altasParicionCria.reduce((s,m) => {
    const rodeoDest = rodeosPorId[String(m.rodeo_destino_id)];
    if (!rodeoDest) return s;
    const pesadasDest = pesadas.filter(p=>String(p.rodeo_id)===String(rodeoDest.rodeo_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const pesoDest = pesadasDest[0] ? Number(pesadasDest[0].peso_prom_kg)||0 : 0;
    const importeARS = valorizarRodeo_(rodeoDest, Number(m.cantidad)||0, pesoDest);
    return s + convertirAMoneda_(importeARS, m.fecha, _criaMoneda);
  }, 0);

  // 2. Compras hacienda de la campaña (rodeos Cría)
  const comprasCria = comprasH.filter(c => (!campSelecField || String(c.campo_id)===String(campSelecField)));
  const totalCompras = comprasCria.reduce((s,c) => s + convertirAMoneda_(Number(c.importe_total)||0, c.fecha, _criaMoneda), 0);

  // 3. Insumos consumidos campaña (alimentación y veterinaria) en rodeos Cría
  const prodPorId = Object.fromEntries((productos||[]).map(p=>[String(p.producto_id),p]));
  // v301 -- el campo sale del RODEO (rodeosCriaIds ya está filtrado por campo); el campo_id del
  // consumo no es confiable en productos de stock común (ej. Sorgo El Misterio grabado en El Cencerro).
  const consumosCria = consumos.filter(c => rodeosCriaIds.has(String(c.rodeo_id)));
  let totalAlim = 0, totalVeter = 0, cantAlimCria = 0;
  const detalleVetCria = [];
  const detalleAlimCria = [];
  consumosCria.forEach(c => {
    const prod = prodPorId[String(c.producto_id)];
    const cat = (prod?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const costoARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
    // Cotización DEL DÍA DEL CONSUMO, no la de hoy.
    const costo = convertirAMoneda_(costoARS, c.fecha, _criaMoneda);
    if (cat.includes('veterin')||cat.includes('sanid')) {
      totalVeter += costo;
      detalleVetCria.push({fecha:c.fecha,prod:prod?.nombre||'—',cant:Number(c.cantidad)||0,rodeo:rodeoNombre(c.rodeo_id),costo});
    } else {
      totalAlim += costo;
      cantAlimCria++;
      detalleAlimCria.push({fecha:c.fecha,prod:prod?.nombre||'—',cant:Number(c.cantidad)||0,rodeo:rodeoNombre(c.rodeo_id),costo});
    }
  });

  // 4. Sueldos imputados a Cría (filtrado por campo si corresponde, y por el
  // RANGO de fechas de la campaña seleccionada).
  // OJO — bug real encontrado y corregido: el filtro tenía SOLO techo
  // (periodo <= corte), sin piso — sumaba TODOS los sueldos desde el
  // principio de los tiempos hasta el corte, sin importar la campaña. Como
  // Sueldos no tiene columna de campaña (ni la puede tener fácil — un sueldo
  // es mensual, no un evento con fecha puntual asignable a un solo registro
  // de otra entidad), se acota por el RANGO de fechas de la campaña elegida:
  // desde su fecha_inicio hasta su fecha_fin (si ya cerró) o hasta el corte
  // (si es la activa) — mismo criterio fechaValoracionCampSelec ya usado
  // para EF. Antes, dos campañas distintas con el mismo corte (ej. "hoy")
  // daban EXACTAMENTE el mismo total de Sueldos, porque ninguna acotaba el
  // arranque.
  const fechaDesdeSueldosCria = campSelecObj && campSelecObj.fecha_inicio ? campSelecObj.fecha_inicio : '0000-01-01';
  // v296 -- gastos veterinarios globales de las facturas (cargados en Sueldos,
  // sin rodeo): se suman al detalle de Veterinaria para que cierre con el total.
  gastosVetGetAll_().filter(sv => (!campSelecField || String(sv.campo_id) === String(campSelecField)) &&
    String(sv.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) && String(sv.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  ).forEach(sv => {
    const fGv = String(sv.periodo || '').length === 7 ? sv.periodo + '-01' : String(sv.periodo || '');
    detalleVetCria.push({ fecha: fGv, prod: 'Gasto veterinario global' + (sv.observacion ? ' — ' + fdEsc_(sv.observacion) : ''), cant: 1, rodeo: 'Cría (sin rodeo)', costo: convertirAMoneda_(Number(sv.monto) || 0, fGv, _criaMoneda) });
  });
  const totalSueldosCria = sueldoTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , _criaMoneda);
  const totalSueldosCria_hv = honorariosTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , _criaMoneda); // v275
  totalVeter += gastosVetTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , _criaMoneda); // v285 -- gastos de veterinaria de las facturas (globales de Cría)

  const totalEgresos = totalSaldoInicial + totalCompras + totalReposicionVientres + totalAlim + totalVeter + totalSueldosCria + totalSueldosCria_hv;
  const margen = totalIngresos - totalEgresos;

  // ── MARGEN BRUTO POR HECTÁREA ────────────────────────────────────────────
  // Hectáreas: si hay un campo elegido en el filtro, se usan las hectáreas de
  // ESE campo. Si el filtro está en "todos los campos", se suman las hectáreas
  // de todos los campos que tienen al menos un rodeo de Cría (aunque hoy no
  // tenga stock) — son las hectáreas dedicadas a esta actividad. Los campos sin
  // hectáreas cargadas quedan afuera de la suma y se avisa en pantalla.
  const camposTodos_ = (S.catalogs && S.catalogs.campos) || [];
  const campoPorId_ = Object.fromEntries(camposTodos_.map(c => [String(c.campo_id), c]));
  let haCria = 0, camposCriaSinHa = false;
  if (campSelecField) {
    const c = campoPorId_[String(campSelecField)];
    const ha = c ? Number(c.superficie_ha) || 0 : 0;
    if (ha > 0) haCria = ha; else camposCriaSinHa = true;
  } else {
    const campoIdsCria_ = [...new Set(rodeosCria.map(r => String(r.campo_id)).filter(Boolean))];
    campoIdsCria_.forEach(cid => {
      const ha = Number(campoPorId_[cid]?.superficie_ha) || 0;
      if (ha > 0) haCria += ha; else camposCriaSinHa = true;
    });
  }
  { const h333 = haActividad333_(campSelec, 'cria', campSelecField); if (h333.cargado) { haCria = h333.ha; camposCriaSinHa = false; } else if ((S.cache.superficie_actividad || []).length) { haCria = 0; camposCriaSinHa = true; } } // v333 -- hectáreas de Cría por campaña
  const margenPorHa = haCria > 0 ? margen / haCria : null;

  // Cabezas de EI (saldos iniciales) y EF (stock final) — para el Reporte Directorio,
  // que muestra la Existencia tanto en cabezas como en importe.
  const eiCabCria = rodeosCriaFilt.reduce((s,r) => s+(eiHeredadoStockPorRodeo[String(r.rodeo_id)]||0), 0) + saldosIniciales.reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  const efCabCria = stockDetalleRows.reduce((s,r) => s+(Number(r.stock)||0), 0);

  // Términos en cabezas para la Conciliación de Existencia (EI+Compras+Cesiones
  // recibidas+Nacimientos-Cesiones enviadas-Ventas-Mortandad=EF) — se calculan
  // acá para poder guardarlos y reutilizarlos también en el control consolidado
  // del Margen Bruto, sin recalcular todo de nuevo ahí.
  const clasCria = clasificarTrasladosActividad_(rodeosCriaIds, movs);
  const ventasCabCria = ventasCria.reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  const mortCabCria = mortandadCria.filter(m => rodeosCriaIds.has(String(m.rodeo_id)) && !esMortandadPorParicion_(m)).reduce((s,m) => s + (Number(m.cantidad)||1), 0);

  // ── Totales SIEMPRE EN ARS, para S._resultCria (que lee Margen Bruto Ganadero) ──
  // Los totales de arriba (totalVentas, totalCesiones, stockValCria...) se
  // convierten a la moneda que tenga elegida ESTE dashboard (S.criaMoneda) — pero
  // Margen Bruto Ganadero suma S._resultCria.ing + S._resultRecria.ing + S._resultEng.ing
  // como si fueran todos la misma moneda. Si cada dashboard tuviera una moneda
  // distinta elegida (uno en U$S, otro en ARS), esa suma mezclaría dólares con
  // pesos sin ningún aviso. Por eso acá se recalculan en ARS crudo, SIEMPRE,
  // para que lo que se guarda en S._resultCria sea previsible sin importar qué
  // esté mirando el usuario en pantalla en este momento.
  const totalVentasARS = ventasCria.reduce((s,v) => s + (Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0), 0);
  const totalCesionesARS = cesiones.reduce((s,m) => {
    const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    if (precioCabeza > 0) return s + cant*precioCabeza;
    const precioKg = Number(m.precio_kg)||0;
    if (precioKg && peso) return s + cant*peso*precioKg;
    if (precioKg && !peso) {
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return s + cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
    }
    const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
    const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    return s + valorizarRodeo_(rodeo||{categoria:(rodeo?.categoria||'').toLowerCase()}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
  }, 0);
  const totalIngresosARS = totalVentasARS + totalCesionesARS + stockValCriaARS;
  const totalSaldoInicialARS = eiHeredadoARS + saldosIniciales.reduce((s,m) => s + valorMovimientoEntrada_(m).total, 0);
  const nacImpCriaARS = altasParicionCria.reduce((s,m) => {
    const rodeoDest = rodeosPorId[String(m.rodeo_destino_id)];
    if (!rodeoDest) return s;
    const pd = pesadas.filter(p=>String(p.rodeo_id)===String(rodeoDest.rodeo_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    return s + valorizarRodeo_(rodeoDest, Number(m.cantidad)||0, pd[0]?Number(pd[0].peso_prom_kg)||0:0);
  }, 0);
  const totalComprasARS = comprasCria.reduce((s,c) => s+(Number(c.importe_total)||0), 0);
  const totalReposicionVientresARS = reposicionVientres.reduce((s,m) => {
    const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    if (precioCabeza > 0) return s + cant*precioCabeza;
    const precioKg = Number(m.precio_kg)||0;
    if (precioKg && peso) return s + cant*peso*precioKg;
    if (precioKg && !peso) {
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return s + cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
    }
    const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
    const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    return s + valorizarRodeo_(rodeo||{categoria:'vaquillona'}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
  }, 0);
  let totalAlimARS = 0, totalVeterARS = 0;
  consumosCria.forEach(c => {
    const prod = prodPorId[String(c.producto_id)];
    const cat = (prod?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const costoARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
    if (cat.includes('veterin')||cat.includes('sanid')) totalVeterARS += costoARS; else totalAlimARS += costoARS;
  });
  const totalSueldosCriaARS = sueldoTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  );
  const totalSueldosCriaARS_hv = honorariosTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  ); // v275 // sin moneda → siempre ARS
  totalVeterARS += gastosVetTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  ); // v285 -- gastos de veterinaria de las facturas (globales de Cría)
  const totalEgresosARS = totalSaldoInicialARS + totalComprasARS + totalReposicionVientresARS + totalAlimARS + totalVeterARS + totalSueldosCriaARS + totalSueldosCriaARS_hv;
  const margenARS = totalIngresosARS - totalEgresosARS;

  // ── Totales SIEMPRE EN U$S, convertidos POR TRANSACCIÓN (no con la cotización
  // del corte) — para que Margen Bruto Ganadero pueda sumar directamente estos
  // valores en modo U$S, en vez de convertir el TOTAL en pesos con una sola
  // cotización. Esas dos cuentas dan distinto si la cotización se movió durante
  // la campaña: convertir cada movimiento a su propia fecha y sumar NO es lo
  // mismo que sumar todo en pesos y convertir el total al final con la
  // cotización de hoy. Por eso el Dashboard de cada actividad (que sí convierte
  // por transacción) no coincidía en dólares con Margen Bruto Ganadero (que
  // convertía el agregado en pesos con una sola cotización), aunque en pesos
  // cerraban perfecto.
  const totalVentasUSD = ventasCria.reduce((s,v) => {
    const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, 'USD');
  }, 0);
  const totalCesionesUSD = cesiones.reduce((s,m) => {
    const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else if (precioKg && !peso) {
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
    } else {
      const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(rodeo||{categoria:(rodeo?.categoria||'').toLowerCase()}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  }, 0);
  // "Stock valorizado" es un ítem de BALANCE — se convierte una sola vez, a la
  // cotización del corte (igual que en el Dashboard), no por transacción.
  const stockValCriaUSD = convertirAMoneda_(stockValCriaARS, corteCria, 'USD');
  const totalIngresosUSD = totalVentasUSD + totalCesionesUSD + stockValCriaUSD;
  const totalSaldoInicialUSD = convertirAMoneda_(eiHeredadoARS, campAnteriorObj ? campAnteriorObj.fecha_fin : corteCria, 'USD') + saldosIniciales.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, 'USD'), 0);
  const totalComprasUSD = comprasCria.reduce((s,c) => s+convertirAMoneda_(Number(c.importe_total)||0, c.fecha, 'USD'), 0);
  const totalReposicionVientresUSD = reposicionVientres.reduce((s,m) => {
    const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
    const precioCabeza = Number(m.precio_cabeza)||0;
    const precioKg = Number(m.precio_kg)||0;
    let importeARS;
    if (precioCabeza > 0) importeARS = cant*precioCabeza;
    else if (precioKg && peso) importeARS = cant*peso*precioKg;
    else if (precioKg && !peso) {
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
    } else {
      const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
      const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(rodeo||{categoria:'vaquillona'}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  }, 0);
  let totalAlimUSD = 0, totalVeterUSD = 0;
  consumosCria.forEach(c => {
    const prod = prodPorId[String(c.producto_id)];
    const cat = (prod?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const costoARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
    const costoUSD = convertirAMoneda_(costoARS, c.fecha, 'USD');
    if (cat.includes('veterin')||cat.includes('sanid')) totalVeterUSD += costoUSD; else totalAlimUSD += costoUSD;
  });
  const totalSueldosCriaUSD = sueldoTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , 'USD');
  const totalSueldosCriaUSD_hv = honorariosTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , 'USD'); // v275
  totalVeterUSD += gastosVetTotalActividad_('cria', s =>
    (!campSelecField || String(s.campo_id) === String(campSelecField)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
  , 'USD'); // v285 -- gastos de veterinaria de las facturas (globales de Cría)
  const totalEgresosUSD = totalSaldoInicialUSD + totalComprasUSD + totalReposicionVientresUSD + totalAlimUSD + totalVeterUSD + totalSueldosCriaUSD + totalSueldosCriaUSD_hv;
  const margenUSD = totalIngresosUSD - totalEgresosUSD;

  // Guardar resultados para que Resultados Económicos los lea directamente —
  // SIEMPRE EN ARS (ver comentario en totalIngresosARS más arriba), no en la
  // moneda que tenga elegida este dashboard en particular. ingUSD/egUSD/
  // margenUSD quedan aparte, ya convertidos por transacción, para que Margen
  // Bruto Ganadero los use directo en modo U$S sin volver a convertir.
  S._resultCria = {
    ing: totalIngresosARS, eg: totalEgresosARS, margen: margenARS,
    ingUSD: totalIngresosUSD, egUSD: totalEgresosUSD, margenUSD,
    ingVentas: totalVentasARS, ingCesiones: totalCesionesARS, ef: stockValCriaARS,
    ei: totalSaldoInicialARS, compras: totalComprasARS, reposicionVientres: totalReposicionVientresARS, egAlim: totalAlimARS, egVet: totalVeterARS, egSueldos: totalSueldosCriaARS, egHonVet: totalSueldosCriaARS_hv,
    cantVentas: ventasCria.length,
    eiCab: eiCabCria, efCab: efCabCria, nacCab: nacCabCria, nacImp: nacImpCriaARS,
    comprasCab: clasCria.compras, cesRecCab: clasCria.cesionesRecibidas, cesEnvCab: clasCria.cesionesEnviadas,
    ventasCab: ventasCabCria, mortCab: mortCabCria,
  };
  // v295 -- lo que usa el Excel de auditoría de Cría para respetar la campaña
  // elegida y dar EXACTO lo mismo que este Dashboard.
  S._auditCria = { campId: String(campSelec), campNombre: campSelecObj ? campSelecObj.nombre : String(campSelec), campo: campSelecField, corte: corteCria,
    activa: esCampanaActivaCria, movs, ventasCria, cesiones, reposicionVientres, saldosIniciales, eiHeredadoStockPorRodeo,
    campAnteriorFin: campAnteriorObj ? campAnteriorObj.fecha_fin : '', stockPorRodeo, consumosCria, comprasCria, mortandadCria,
    rodeosCriaFilt, fechaValoracion: fechaValoracionCampSelec, pesadas };

  // ── KPIs reproductivos — Vacas Entoradas / Vacías / Preñadas / Índice de
  // Preñez, y la apertura de a dónde van esas preñadas (Paridas / Pendientes /
  // Abortadas / Muertas / Descartadas). Usa la misma calcularVacasReproductivas_
  // que "Estado de Vientres" y el Excel de auditoría, así los tres SIEMPRE dan
  // el mismo número. La cuenta cierra EXACTO porque Entoradas/Descartadas ahora
  // se suman con la misma regla de inclusión que Preñadas/Paridas/Abortadas/
  // Muertas (ver comentario en calcularVacasReproductivas_). "Terneros en
  // stock" es un panel APARTE a propósito — es un conteo físico de HOY, no una
  // apertura de la preñez, así que no tiene por qué cerrar con los números de
  // arriba (y de hecho puede incluir terneros de una campaña anterior si
  // todavía no se trasladaron/vendieron — ver charla pendiente sobre etiquetar
  // los rodeos de terneros por campaña).
  // OJO — este panel usa Servicios/Tactos (su propio sistema de campaña,
  // independiente del financiero) filtrado por Campo + fecha de corte de
  // HOY — no por la campaña elegida acá arriba. Si se muestra igual cuando
  // estás mirando el Margen Bruto de una campaña VIEJA, terminás viendo el
  // estado reproductivo de HOY al lado de la plata de otro período —
  // mezclando campañas sin ningún aviso. Por eso solo se muestra cuando la
  // campaña elegida es la ACTIVA; para campañas ya cerradas (o futuras), se
  // consulta el estado reproductivo de ESA campaña directamente en Estado de
  // Vientres/Tactos/Pariciones (que van a tener su propio selector de
  // Campaña — pendiente).
  // esCampanaActivaCria ya se calculó más arriba (hace falta también para
  // Ventas/Movimientos/Consumos/Compras/Mortandad, no solo para este panel).
  //
  // Todo este bloque (Estado reproductivo, Ingresos/Egresos, Margen, EF, EI)
  // es el "resumen" del Dashboard — en Costos no se repite, ahí va solo el
  // detalle línea por línea. Nada de lo calculado más arriba se recalcula
  // acá, así que saltear este bloque en Costos no afecta ningún total.
  if (page === 'dashboard') {
  if (!esCampanaActivaCria) {
    h += `<div class="panel">
      <div class="panel-title">🐮 Estado reproductivo</div>
      <div style="font-size:12.5px;color:var(--text2)">No se muestra acá porque "${campSelecObj?.nombre||campSelec}" no es la campaña activa — este panel usa datos de Servicios/Tactos de HOY, y mezclarlos con el Margen Bruto de una campaña distinta induciría a error. Consultá el estado reproductivo de esta campaña en <button class="btn btn-ghost btn-sm" onclick="goto('estado_vientres')" style="font-size:12px;padding:0 4px">🐮 Estado de Vientres</button>.</div>
    </div>`;
  } else {
  const { totales: totVacaDash, filas: filasVacaDash } = calcularVacasReproductivas_(campSelecField, corteCria, campSelec);
  if (totVacaDash) {
    // v247: 'Preñadas' = las del tacto (ajustadas solo por movimientos ENTRE rodeos de vacas). Las que salieron a venta/sanidad después del tacto
    // ya están en 'Descartadas'; si además se restaran acá, se contarían dos veces y 'Vacías' (entoradas − preñadas) las inflaba con vacas que SÍ estaban preñadas.
    const prenadasDash = totVacaDash.prenadas + (totVacaDash.descartadas || 0);
    const preñadasMayorQueEntoradas = prenadasDash > totVacaDash.entoradas;
    const vacias = Math.max(0, totVacaDash.entoradas - prenadasDash);
    const indicePrenez = totVacaDash.entoradas > 0 ? (prenadasDash / totVacaDash.entoradas * 100) : null;
    // v252: las madres de guacho (parieron, su ternero quedó como guacho y ellas se vendieron) son vacas PARIDAS, no descartadas.
    const mgDash = Math.min(totVacaDash.madresGuacho || 0, totVacaDash.descartadas || 0);
    const paridasDash = totVacaDash.paridas + mgDash;
    const descartadasDash = (totVacaDash.descartadas || 0) - mgDash;
    const sumaApertura = paridasDash + totVacaDash.pendientes + totVacaDash.abortadas + totVacaDash.muertas + descartadasDash;
    // Terneros vivos en stock HOY (al corte) — rodeos de categoría ternero/a de Cría.
    const stockTerneros = rodeosCriaFilt
      .filter(r => normAct_(r.categoria).includes('ternero'))
      .reduce((s,r) => s + Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0), 0);
    // v301 -- Dashboard compacto: 4 indicadores + la cuenta de las paridas a los
    // terneros al pie (misma cuenta que "Las cuentas detrás de los índices" de
    // Índices de Reproducción, para que nadie pregunte "¿dónde están los que faltan?").
    h += `<div class="panel">
      <div class="panel-title">🐮 Estado reproductivo — Campaña ${campSelecObj?.nombre || campSelec}${campSelecField ? ' · '+campoNombre(campSelecField) : ''}</div>
      ${preñadasMayorQueEntoradas ? `<div style="background:rgba(220,50,50,0.08);border:1px solid var(--red);border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:12.5px;color:var(--red);font-weight:600">⚠ Preñadas (${fn(prenadasDash)}) es mayor que Entoradas (${fn(totVacaDash.entoradas)}) — revisá en algún rodeo si el campo "Preñadas" del Tacto final quedó más alto que "Total tacteadas".</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">
        <div class="kpi"><div class="kpi-label">Vacas entoradas</div><div class="kpi-val">${fn(totVacaDash.entoradas)}</div></div>
        <div class="kpi"><div class="kpi-label">Vacas preñadas</div><div class="kpi-val kpi-pos">${fn(prenadasDash)}</div></div>
        <div class="kpi"><div class="kpi-label">Índice de preñez</div><div class="kpi-val" style="color:${preñadasMayorQueEntoradas?'var(--red)':'var(--green-text)'}">${indicePrenez!==null?fn(indicePrenez,1)+' %':'—'}</div></div>
        <div class="kpi"><div class="kpi-label">Vacas paridas</div><div class="kpi-val kpi-pos">${fn(paridasDash)}</div>${mgDash ? `<div style="font-size:11px;color:var(--text3);margin-top:2px">incl. ${fn(mgDash)} madres de guacho</div>` : ''}</div>
      </div>
      ${buildEscaleraTernerosDash_(filasVacaDash)}
      <div style="font-size:11px;color:var(--text3);margin-top:8px">Vacías, abortadas, muertas y pendientes de parir, rodeo por rodeo, en <button class="btn btn-ghost btn-sm" onclick="goto('estado_vientres')" style="font-size:11px;padding:0 4px">🐮 Estado de Vientres</button>.</div>
    </div>`;
  }
  } // cierre del else (campaña activa) agregado para ocultar el panel cuando no corresponde

  // ── RENDER ──────────────────────────────────────────────────────────
  // Panel ingresos/egresos
  h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">

    <!-- INGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--green-text)">📈 Ingresos — Campaña ${campSelecObj?.nombre || campSelec}${campSelecField ? ' · '+campoNombre(campSelecField) : ''}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('ventas')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">💰 Ventas de hacienda</div>
            <div style="font-size:11px;color:var(--text3)">${ventasCria.length} ventas liquidadas · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(totalVentas,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('cesiones')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🔄 Cesiones a Recría/Engorde</div>
            <div style="font-size:11px;color:var(--text3)">${cesiones.length} traslado${cesiones.length===1?'':'s'} valorizado${cesiones.length===1?'':'s'} · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(totalCesiones,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0" class="dash-linea" onclick="dashAbrirDetalle_('ef')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">📦 Stock final valorizado (EF)</div>
            <div style="font-size:11px;color:var(--text3)">${haPrecios ? (stockDetalleRows.length + ' rodeos · ' + fn(efCabCria) + ' cab. · ver detalle ▾') : '⚠ Sin precios configurados'}</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(stockValCria,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--green-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL INGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--green)">${fnMoneda_(totalIngresos,_criaMoneda)}</div>
        </div>
      </div>
    </div>

    <!-- EGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--clay-text)">📉 Egresos — Campaña ${campSelecObj?.nombre || campSelec}${campSelecField ? ' · '+campoNombre(campSelecField) : ''}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('ei')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🐄 Stock inicial (EI)</div>
            <div style="font-size:11px;color:var(--text3)">${fn(new Set(rodeosCriaFilt.filter(r => (eiHeredadoStockPorRodeo[String(r.rodeo_id)]||0) > 0).map(r => String(r.rodeo_id)).concat(saldosIniciales.map(m => String(m.rodeo_destino_id)))).size)} rodeos · ${fn(eiCabCria)} cab. · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSaldoInicial,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('compras')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🛒 Compras de hacienda</div>
            <div style="font-size:11px;color:var(--text3)">${comprasCria.length} compras campaña ${campSelecObj?.nombre || campSelec} · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalCompras,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('reposicion')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🐮 Cesiones (Reposición de Vientres desde Recría)</div>
            <div style="font-size:11px;color:var(--text3)">${reposicionVientres.length} traslado${reposicionVientres.length!==1?'s':''} campaña ${campSelecObj?.nombre || campSelec} · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${totalReposicionVientres>0?fnMoneda_(totalReposicionVientres,_criaMoneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashIrCostos_('Alimentación')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🌿 Alimentación</div>
            <div style="font-size:11px;color:var(--text3)">${cantAlimCria} consumos · abrir pantalla ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${totalAlim>0?fnMoneda_(totalAlim,_criaMoneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashIrCostos_('Veterinaria')" title="Ver el detalle">
          <div><div style="font-weight:600">💉 Veterinaria</div><div style="font-size:11px;color:var(--text3)">remedios, pajuelas y gastos · abrir pantalla ↗</div></div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${totalVeter>0?fnMoneda_(totalVeter,_criaMoneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="S._sdTab='sueldos';goto('sueldos')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">👤 Sueldos imputados a Cría</div>
            <div style="font-size:11px;color:var(--text3)">sueldos de ${fdMes301_(fechaDesdeSueldosCria)} a ${fdMes301_(fechaValoracionCampSelec)} × % Cría de cada campo · abrir Sueldos ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSueldosCria,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="S._sdTab='honorarios';goto('sueldos')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🩺 Honorarios veterinarios</div>
            <div style="font-size:11px;color:var(--text3)">facturas del veterinario, parte de Cría · abrir Sueldos ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalSueldosCria_hv,_criaMoneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--clay-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL EGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--clay)">${fnMoneda_(totalEgresos,_criaMoneda)}</div>
        </div>
      </div>
    </div>
  </div>`;

  // ── MARGEN ──────────────────────────────────────────────────────────
  const margenColor = margen >= 0 ? 'var(--green)' : 'var(--red)';
  const margenBg    = margen >= 0 ? 'var(--green-bg)' : 'rgba(220,50,50,0.08)';
  h += `<div style="background:${margenBg};border-radius:10px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
    <div>
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${margenColor}">Margen Bruto — Cría ${campSelecObj?.nombre || campSelec}</div>
      <div style="font-size:11px;color:var(--text2);margin-top:3px">Ingresos − Egresos (excluye insumos por configurar)</div>
    </div>
    <div style="font-size:32px;font-weight:800;color:${margenColor}">${margen>=0?'':'-'}${fnMoneda_(Math.abs(margen),_criaMoneda)}</div>
  </div>`;
  // v328 -- productivo + tenencia (Crist, 07/12/2026)
  try {
    const ten328 = tenencia328_(eiHeredadoStockPorRodeo, rodeosCriaFilt, campAnteriorObj ? campAnteriorObj.fecha_fin : null, saldosIniciales, fechaValoracionCampSelec, _criaMoneda);
    h += htmlTenencia328_(margen, ten328, _criaMoneda, 'Cría');
    S._ten333C = ten328.ten;
    S._tenCria328 = { margen, ten: ten328.ten, moneda: _criaMoneda };
  } catch (e) { console.warn('tenencia Cría', e); }

  if (margenPorHa !== null || camposCriaSinHa) {
    h += `<div style="background:var(--bg2);border-radius:10px;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
      <div>
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text2)">Margen Bruto / ha</div>
        <div style="font-size:11px;color:var(--text3);margin-top:3px">${campSelecField?campoNombre(campSelecField):'Todos los campos con Cría'} · ${fn(haCria,0)} ha${camposCriaSinHa?' · ⚠ hay campos sin hectáreas cargadas, no entran en la suma':''}</div>
      </div>
      <div style="font-size:24px;font-weight:800;color:${margenColor}">${margenPorHa!==null?(margenPorHa>=0?'':'-')+fnMoneda_(Math.abs(margenPorHa),_criaMoneda):'—'}</div>
    </div>`;
  }

  // v328 -- kilos producidos en Cría (pesos de referencia donde no hay pesada)
  try {
    const k328 = kgCria328_(campSelec, corteCria, campSelecField);
    h += htmlKgCria328_(k328, totalAlim + totalVeter + totalSueldosCria + totalSueldosCria_hv, margen, _criaMoneda, haCria);
    try { h += htmlPorHa333_({ act: 'cria', campanaId: campSelec, campoId: campSelecField, corte: corteCria, margen, ten: S._ten333C, costo: totalAlim + totalVeter + totalSueldosCria + totalSueldosCria_hv, kg: k328 ? k328.kg : null, moneda: _criaMoneda, rodeos: rodeosCriaFilt }); } catch (e) { console.warn('por ha Cría', e); } // v333
  } catch (e) { console.warn('kg Cría', e); }

  // ── Detalle stock valorizado (EF) ─────────────────────────────────────────
  if (stockDetalleRows.length) {
    h += `<div class="section-label" style="margin-top:8px">Detalles <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--text3)">— se abren con un click acá o desde la línea de arriba</span></div>`;
    h += `<details class="panel dash-det" ${dashDetAttrs_('ef')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📦 Stock final valorizado (EF) — por rodeo · ${fn(efCabCria)} cab. · ${fnMoneda_(stockValCria, _criaMoneda)}</span></summary>`;
    h += `
      <div class="tw"><table class="dt"><thead><tr>
        <th>Rodeo</th><th>Campo</th><th>Categoría</th>
        <th class="tc">Cantidad</th><th class="tr">Peso prom.</th>
        <th class="tr">Método</th><th class="tr">Precio unit. ($/cab.)</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    stockDetalleRows.forEach(row => {
      const metodo = metodoValorizacionAFecha_(row.rodeo, fechaValoracionCampSelec);
      const unit = row.stock ? row.val / row.stock : 0;
      h += `<tr>
        <td><strong>${row.rodeo.nombre}</strong></td>
        <td>${campoNombre(row.rodeo.campo_id)}</td>
        <td>${row.rodeo.categoria||'—'}</td>
        <td class="tc">${fn(row.stock)}</td>
        <td class="tr">${row.pesoP ? fn(row.pesoP)+' kg' : '—'}</td>
        <td class="tr" style="font-size:11px;color:var(--text3)">${metodo}</td>
        <td class="tr">${fmCria_(unit)}</td>
        <td class="tr"><strong>${fmCria_(row.val)}</strong></td>
      </tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="3" class="tr">TOTAL EF</td>
      <td class="tc">${fn(stockDetalleRows.reduce((s,r)=>s+r.stock,0))} cab.</td>
      <td colspan="3"></td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(stockValCria, _criaMoneda)}</td>
    </tr>`;
    h += '</tbody></table></div></details>';
  }

  // v301 -- la Conciliación de cabezas se sacó del Dashboard (Crist, 05/12/2026).
  const rodeosConEIHeredada = rodeosCriaFilt.filter(r => (eiHeredadoStockPorRodeo[String(r.rodeo_id)]||0) > 0);
  if (rodeosConEIHeredada.length || saldosIniciales.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('ei')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📋 Stock inicial (EI) — por rodeo · ${fn(eiCabCria)} cab. · ${fnMoneda_(totalSaldoInicial,_criaMoneda)}</span></summary>`;
    let totEICab = 0, totEIVal = 0;
    if (rodeosConEIHeredada.length) {
      // Heredado del cierre de la campaña anterior — CALCULADO en el momento
      // (ver eiCriaCampana_/efCriaCampanaStockPorRodeo_), no un Movimiento
      // cargado en Sheets. Valorizado al precio VIGENTE AL CIERRE de la
      // campaña anterior (fecha fija) — mismo criterio que un Saldo Inicial
      // genuino, que se fija una vez y no se revaloriza cada vez que se lo
      // mira. Distinto, a propósito, de "Stock valorizado actual" (EF), que
      // sí es a precio de hoy.
      h += `<p class="helper-text">Heredado del cierre de la campaña anterior (calculado, no es un Movimiento cargado) — valorizado al precio vigente al ${fd(campAnteriorObj.fecha_fin)}:</p>
      <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th class="tc">Cantidad</th><th class="tr">Peso prom.</th><th class="tr">Método</th><th class="tr">Precio unit. ($/cab.)</th><th class="tr">Total</th></tr></thead><tbody>`;
      rodeosConEIHeredada.forEach(r => {
        const cant = eiHeredadoStockPorRodeo[String(r.rodeo_id)]||0;
        const val = valorizarRodeoAFecha_(r, cant, campAnteriorObj.fecha_fin);
        const valConv = convertirAMoneda_(val, campAnteriorObj.fecha_fin, _criaMoneda);
        const unit = cant ? valConv / cant : 0;
        const pesoP = ultimaPesadaACorte_(r.rodeo_id, campAnteriorObj.fecha_fin) || pesoIngresoRodeoAFecha_(r.rodeo_id, campAnteriorObj.fecha_fin).peso;
        const metodo = metodoValorizacionAFecha_(r, campAnteriorObj.fecha_fin);
        totEICab += cant; totEIVal += valConv;
        h += `<tr><td><strong>${r.nombre}</strong></td><td class="tc">${fn(cant)}</td><td class="tr">${pesoP?fn(pesoP)+' kg':'—'}</td><td class="tr" style="font-size:11px;color:${metodo.startsWith('⚠')?'var(--gold-text,#a67c00)':'var(--text3)'}">${metodo}</td><td class="tr">${fnMoneda_(unit,_criaMoneda)}</td><td class="tr">${fnMoneda_(valConv,_criaMoneda)}</td></tr>`;
      });
      // v304 -- si es la única tabla, el TOTAL EI va adentro, alineado (como el EF)
      if (!saldosIniciales.length) h += `<tr style="background:var(--bg2);font-weight:800"><td class="tr">TOTAL EI</td><td class="tc">${fn(totEICab)} cab.</td><td colspan="3"></td><td class="tr" style="color:var(--clay-text);font-size:15px">${fnMoneda_(totEIVal,_criaMoneda)}</td></tr>`;
      h += `</tbody></table></div>`;
    }
    if (saldosIniciales.length) {
      h += `<p class="helper-text" style="margin-top:${rodeosConEIHeredada.length?'14px':'0'}">Saldos Iniciales cargados directamente en esta campaña:</p>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo</th><th class="tc">Cabezas</th>
        <th class="tr">Precio</th>${_criaMoneda==='USD'?'<th class="tr">Cotización</th>':''}<th class="tr">Total</th>
      </tr></thead><tbody>`;
      saldosIniciales.forEach(m => {
        const cant = Number(m.cantidad)||0;
        const { total, precioLabel } = valorMovimientoEntrada_(m);
        // Cotización DEL DÍA DE ESTE MOVIMIENTO, no la del corte — antes esta tabla
        // usaba fmCria_() (conversión única a la cotización de HOY) mientras que el
        // resumen de "Stock inicial" de arriba ya convertía cada Saldo inicial a la
        // cotización de su propia fecha — por eso no coincidían entre sí.
        const totalConv = convertirAMoneda_(total, m.fecha, _criaMoneda);
        totEICab += cant; totEIVal += totalConv;
        const rodeo = rodeosPorId[String(m.rodeo_destino_id)];
        const tcMov = _criaMoneda==='USD' ? tipoCambioVigente_(m.fecha) : null;
        h += `<tr>
          <td>${fd(m.fecha)}</td>
          <td><strong>${rodeo?.nombre||'—'}</strong></td>
          <td class="tc">${fn(cant)}</td>
          <td class="tr">${precioLabel || '<span style="color:var(--clay-text);font-size:11px">⚠ sin precio</span>'}</td>
          ${_criaMoneda==='USD'?`<td class="tr" style="font-size:11px;color:var(--text3)">${tcMov?'$ '+fn(Number(tcMov.valor||tcMov),2):'—'}</td>`:''}
          <td class="tr"><strong>${total ? fnMoneda_(totalConv,_criaMoneda) : '—'}</strong></td>
        </tr>`;
      });
      if (!rodeosConEIHeredada.length) h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2" class="tr">TOTAL EI</td><td class="tc">${fn(totEICab)} cab.</td><td></td>${_criaMoneda==='USD'?'<td></td>':''}<td class="tr" style="color:var(--clay-text);font-size:15px">${fnMoneda_(totEIVal,_criaMoneda)}</td></tr>`;
      h += `</tbody></table></div>`;
    }
    // Total combinado (solo cuando hay las dos tablas) — heredado + propios de esta campaña, con cabezas Y $
    // (antes esta tabla solo mostraba el total en $, sin cabezas).
    if (rodeosConEIHeredada.length && saldosIniciales.length) h += `<div class="tw"><table class="dt"><tbody><tr style="background:var(--bg2);font-weight:800">
      <td class="tr">TOTAL EI (heredado + saldos iniciales)</td>
      <td class="tc">${fn(totEICab)} cab.</td>
      <td class="tr" style="color:var(--clay-text);font-size:15px">${fnMoneda_(totEIVal,_criaMoneda)}</td>
    </tr></tbody></table></div>`;
    h += '</details>';
  }
  } // cierre if (page === 'dashboard') — fin del resumen, no se repite en Costos

  // ── Detalle (Cesiones, Ventas, Alimentación, Veterinaria) ──────────────
  // En el Dashboard va el resumen (tamaño acotado); el detalle línea por
  // línea (que crece sin límite con el correr de los meses) vive en la
  // pestaña "Costos". Ningún total cambia entre una y otra — es el mismo
  // dato ya calculado arriba, solo agrupado distinto. Mismo patrón que ya
  // usa Terminación para separar 'engorde' de 'engorde_costos'.
  if (page === 'dashboard') {
  // v301 -- estos detalles pasaron del viejo "Costos" al Dashboard, plegables.
  // Resumen de ventas por categoría de rodeo (va adentro del detalle de Ventas)
  let resumenVentasCatCria_ = '';
  if (ventasCria.length) {
    const porCat = {};
    ventasCria.forEach(v => {
      const cat = rodeosPorId[String(v.rodeo_id)]?.categoria || 'sin categoría';
      const total = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || Number(v.cant_animales))) || 0;
      if (!porCat[cat]) porCat[cat] = { cant: 0, cab: 0, kg: 0, total: 0 };
      porCat[cat].cant += 1; porCat[cat].cab += Number(v.cant_animales) || 0;
      porCat[cat].kg += Number(v.peso_campo_kg) || 0; porCat[cat].total += convertirAMoneda_(total, v.fecha_salida, _criaMoneda);
    });
    resumenVentasCatCria_ = `<div class="tw"><table class="dt"><thead><tr><th>Categoría</th><th class="tc">Ventas</th><th class="tc">Cab.</th><th class="tr">Kg campo</th><th class="tr">Total</th></tr></thead><tbody>` +
      Object.keys(porCat).sort().map(cat => { const d = porCat[cat]; return `<tr><td><strong>${cat.charAt(0).toUpperCase() + cat.slice(1)}</strong></td><td class="tc">${fn(d.cant)}</td><td class="tc">${fn(d.cab)}</td><td class="tr">${d.kg ? fn(d.kg) + ' kg' : '—'}</td><td class="tr"><strong>${fnMoneda_(d.total, _criaMoneda)}</strong></td></tr>`; }).join('') +
      `</tbody></table></div>`;
  }
  // ── Detalle Cesiones enviadas a Recría ─────────────────────────────────────────
  if (cesiones.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('cesiones')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>⬆ Cesiones a Recría · ${fnMoneda_(totalCesiones,_criaMoneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('cesiones_cria')">Corregir en Cesiones ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
        <th class="tc">Cab.</th><th class="tc">Kg prom.</th>
        <th class="tr">Precio</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    let totCes = 0;
    cesiones.forEach(m => {
      const cant = Number(m.cantidad)||0;
      const peso = Number(m.peso_prom_kg)||0;
      const precioCabeza = Number(m.precio_cabeza)||0;
      const precioKg = Number(m.precio_kg)||0;
      let total = 0, pesoUsado = peso, esPorCabeza = precioCabeza > 0;
      if (precioCabeza > 0) {
        total = cant * precioCabeza;
      } else if (precioKg && peso) {
        total = cant * peso * precioKg;
      } else if (precioKg && !peso) {
        // Precio pero sin peso — busca peso de última pesada antes de la fecha
        const pesadasR = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado = pesadasR[0] ? Number(pesadasR[0].peso_prom_kg)||0 : 0;
        total = cant * pesoUsado * precioKg;
      } else {
        const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
        const pesadasR = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado = pesadasR[0] ? Number(pesadasR[0].peso_prom_kg)||0 : 0;
        total = valorizarRodeo_(rodeo||{}, cant, pesoUsado);
      }
      totCes += convertirAMoneda_(total, m.fecha, _criaMoneda);
      const or = rodeosPorId[String(m.rodeo_origen_id)];
      const de = rodeosPorId[String(m.rodeo_destino_id)];
      const precioMostrar = precioCabeza || precioKg;
      const sinPrecio = !precioMostrar;
      h += `<tr${sinPrecio?' style="background:rgba(200,150,40,0.06)"':''}>
        <td>${fd(m.fecha)}</td>
        <td><strong>${or?.nombre||'—'}</strong></td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc">${fn(cant)}</td>
        <td class="tc">${pesoUsado?fn(pesoUsado)+' kg'+(peso?'':' <span style="font-size:10px;color:var(--text3)">(pesada)</span>'):'—'}</td>
        <td class="tr">${precioMostrar?'$ '+fn(precioMostrar)+(esPorCabeza?'/cab.':'/kg'):'<span style="color:var(--gold-text);font-size:11px">⚠ valor del mes</span>'}</td>
        <td class="tr"><strong>${fnMoneda_(convertirAMoneda_(total, m.fecha, _criaMoneda),_criaMoneda)}</strong></td>
      </tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="6" class="tr">TOTAL cesiones</td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(totCes,_criaMoneda)}</td>
    </tr>`;
    h += '</tbody></table></div></details>';
  }

  // ── Detalle Reposición de Vientres (Recría → Cría) — espejo de la de
  // arriba, pero en sentido contrario: acá Cría RECIBE animales de Recría. ──
  if (reposicionVientres.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('reposicion')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>🐮 Reposición de vientres desde Recría · ${fnMoneda_(totalReposicionVientres,_criaMoneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('movimientos')">Corregir en Movimientos de hacienda ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
        <th class="tc">Cab.</th><th class="tc">Kg prom.</th>
        <th class="tr">Precio</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    let totRepos = 0;
    reposicionVientres.forEach(m => {
      const cant = Number(m.cantidad)||0;
      const peso = Number(m.peso_prom_kg)||0;
      const precioCabeza = Number(m.precio_cabeza)||0;
      const precioKg = Number(m.precio_kg)||0;
      let total = 0, pesoUsado = peso, esPorCabeza = precioCabeza > 0;
      if (precioCabeza > 0) {
        total = cant * precioCabeza;
      } else if (precioKg && peso) {
        total = cant * peso * precioKg;
      } else if (precioKg && !peso) {
        const pesadasR = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado = pesadasR[0] ? Number(pesadasR[0].peso_prom_kg)||0 : 0;
        total = cant * pesoUsado * precioKg;
      } else {
        const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
        const pesadasR = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado = pesadasR[0] ? Number(pesadasR[0].peso_prom_kg)||0 : 0;
        total = valorizarRodeo_(rodeo||{categoria:'vaquillona'}, cant, pesoUsado);
      }
      totRepos += convertirAMoneda_(total, m.fecha, _criaMoneda);
      const or = rodeosPorId[String(m.rodeo_origen_id)];
      const de = rodeosPorId[String(m.rodeo_destino_id)];
      const precioMostrar = precioCabeza || precioKg;
      const sinPrecio = !precioMostrar;
      h += `<tr${sinPrecio?' style="background:rgba(200,150,40,0.06)"':''}>
        <td>${fd(m.fecha)}</td>
        <td><strong>${or?.nombre||'—'}</strong></td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc">${fn(cant)}</td>
        <td class="tc">${pesoUsado?fn(pesoUsado)+' kg'+(peso?'':' <span style="font-size:10px;color:var(--text3)">(pesada)</span>'):'—'}</td>
        <td class="tr">${precioMostrar?'$ '+fn(precioMostrar)+(esPorCabeza?'/cab.':'/kg'):'<span style="color:var(--gold-text);font-size:11px">⚠ valor del mes</span>'}</td>
        <td class="tr"><strong>${fnMoneda_(convertirAMoneda_(total, m.fecha, _criaMoneda),_criaMoneda)}</strong></td>
      </tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="6" class="tr">TOTAL Reposición de Vientres</td>
      <td class="tr" style="color:var(--clay-text);font-size:15px">${fnMoneda_(totRepos,_criaMoneda)}</td>
    </tr>`;
    h += '</tbody></table></div></details>';
  }

  // ── Detalle Ventas ─────────────────────────────────────────
  if (ventasCria.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('ventas')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>💰 Ventas · ${fn(ventasCria.length)} ventas · ${fnMoneda_(totalVentas,_criaMoneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px">✎ en cada venta para corregirla acá, o <a href="javascript:void(0)" onclick="goto('ventas')">ir a Ventas ↗</a></div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:4px 0">Resumen por categoría</div>${resumenVentasCatCria_}
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:12px 0 4px">Venta por venta</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo</th><th class="tc">Cab.</th>
        <th class="tr">Kg campo</th><th class="tr">Precio pactado</th>
        <th class="tr">Importe liq.</th><th class="tr">Precio ($/cab.)</th><th class="tr">Total</th><th></th>
      </tr></thead><tbody>`;
    let totVentas = 0;
    ventasCria.slice().sort((a,b)=>String(a.fecha_salida||'').localeCompare(String(b.fecha_salida||''))).forEach(v => {
      const cant = Number(v.cant_animales)||0;
      const kg = Number(v.peso_campo_kg)||0;
      const pPact = Number(v.precio_pactado)||0;
      const imLiq = Number(v.importe_liq)||0;
      const total = imLiq || (pPact * kg) || 0;
      const totalConv = convertirAMoneda_(total, v.fecha_salida, _criaMoneda);
      const imLiqConv = convertirAMoneda_(imLiq, v.fecha_salida, _criaMoneda);
      const precioCab = cant ? totalConv / cant : 0;
      totVentas += totalConv;
      const rodeo = rodeosPorId[String(v.rodeo_id)];
      const sinLiq = !imLiq;
      h += `<tr${sinLiq?' style="background:rgba(200,150,40,0.04)"':''}>
        <td>${fd(v.fecha_salida)}</td>
        <td><strong>${rodeo?.nombre||'—'}</strong></td>
        <td class="tc">${fn(cant)}</td>
        <td class="tr">${kg?fn(kg)+' kg':'—'}</td>
        <td class="tr">${pPact?'$ '+fn(pPact)+'/kg':'—'}</td>
        <td class="tr">${imLiq?fnMoneda_(imLiqConv,_criaMoneda):'<span style="color:var(--gold-text);font-size:11px">pendiente</span>'}</td>
        <td class="tr">${precioCab?fnMoneda_(precioCab,_criaMoneda):'—'}</td>
        <td class="tr"><strong>${total?fnMoneda_(totalConv,_criaMoneda):'—'}</strong></td>
        <td class="tc"><button class="btn btn-ghost btn-sm" title="Editar esta venta" onclick="openEditModal('ventas','venta_id','${v.venta_id}')">✎</button></td>
      </tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="6" class="tr">TOTAL ventas</td><td class="tr"></td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(totVentas,_criaMoneda)}</td><td></td>
    </tr>`;
    h += '</tbody></table></div></details>';
  }

  // ── v301 -- Detalle Compras de hacienda ──
  h += `<details class="panel dash-det" ${dashDetAttrs_('compras')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>🛒 Compras de hacienda · ${fn(comprasCria.length)} · ${fnMoneda_(totalCompras,_criaMoneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('compras_hacienda')">Corregir en Compras de hacienda ↗</a></div>`;
  if (comprasCria.length) {
    h += `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo</th><th>Categoría</th><th class="tc">Cab.</th><th class="tr">Precio/cab.</th><th class="tr">Total</th><th>Vendedor</th></tr></thead><tbody>`;
    comprasCria.slice().sort((a,b)=>String(a.fecha||'').localeCompare(String(b.fecha||''))).forEach(c => {
      h += `<tr><td>${fd(c.fecha)}</td><td><strong>${rodeoNombre(c.rodeo_id)}</strong></td><td>${c.categoria||'—'}</td><td class="tc">${fn(Number(c.cantidad)||0)}</td><td class="tr">${Number(c.precio_cabeza)?fnMoneda_(convertirAMoneda_(Number(c.precio_cabeza),c.fecha,_criaMoneda),_criaMoneda):'—'}</td><td class="tr"><strong>${fnMoneda_(convertirAMoneda_(Number(c.importe_total)||0,c.fecha,_criaMoneda),_criaMoneda)}</strong></td><td>${c.vendedor||'—'}</td></tr>`;
    });
    h += '</tbody></table></div>';
  } else {
    h += `<div style="font-size:12px;color:var(--text3)">No hay compras de hacienda de Cría en esta campaña.</div>`;
  }
  h += '</details>';

  } // v301 -- fin de los detalles del Dashboard (Alimentación y Veterinaria tienen su pantalla: pestaña Costos)

  // Mortandad y Abortos — en el Dashboard va solo el total con impacto en el
  // stock valorizado; el detalle por rodeo/registro vive en "Análisis de
  // Mortandad" (que además separa nacidos muertos de muertes reales, algo que
  // este resumen no hacía).
  // v302 -- solo los de la campaña elegida (antes sumaba toda la historia: en 2027/2028 mostraba 116 muertes)
  const enCampDash302_ = x => campanaEfectiva_(x.fecha, x.campana_id) === String(campSelec) && (!esCampanaActivaCria || (x.fecha || '') <= corteCria);
  const mortandadCriaFilt = (S.cache.mortandad || []).filter(m => rodeosCriaIds.has(String(m.rodeo_id)) && enCampDash302_(m) && !esMortandadPorParicion_(m)); // v320 -- nacido muerto no es una muerte
  const mortCriaTotal = mortandadCriaFilt.reduce((s, m) => s + (Number(m.cantidad) || 1), 0);
  const mortResDash320_ = mortandadCriaCampana_(campSelec, corteCria);
  const abortosCriaFilt2 = (S.cache.abortos || []).filter(a => rodeosCriaIds.has(String(a.rodeo_id)) && enCampDash302_(a));
  const abortosCriaTotal2 = abortosCriaFilt2.length;

  if (mortCriaTotal > 0 || abortosCriaTotal2 > 0) {
    h += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 16px;background:var(--bg2);border-radius:8px;margin-bottom:16px;flex-wrap:wrap;gap:8px">
      <div style="font-size:13px;color:var(--text2)">
        ${mortCriaTotal>0?`💀 <strong>${fn(mortCriaTotal)}</strong> muerte${mortCriaTotal===1?'':'s'} en Cría${mortResDash320_.tot.nacMuertos?` (+ ${fn(mortResDash320_.tot.nacMuertos)} nacidos muertos)`:''}`:''}${mortCriaTotal>0&&abortosCriaTotal2>0?' · ':''}${abortosCriaTotal2>0?`⊘ <strong>${fn(abortosCriaTotal2)}</strong> aborto${abortosCriaTotal2===1?'':'s'}`:''}
        <span style="font-size:11px;color:var(--text3);margin-left:6px">— ya restados del stock al cierre</span>
      </div>
      <button class="btn btn-ghost btn-sm" onclick="goto('mortandad_analisis')">☠ Ver detalle en Análisis de Mortandad</button>
    </div>`;
  }
  // v320 -- nacidos y muertes de terneros por rodeo de madres (con depredación)
  if (mortResDash320_.tot.vivos || mortResDash320_.totalMuertes) {
    h += `<details class="panel" style="margin-bottom:16px"><summary class="panel-title" style="cursor:pointer"><span class="dd-flecha">▸</span> 💀 ${fn(mortResDash320_.totalMuertes)} muertes en Cría (${fn(mortResDash320_.muertes.terneros)} terneros · ${fn(mortResDash320_.muertes.vacas)} vacas · otras ${fn(mortResDash320_.totalMuertes - mortResDash320_.muertes.terneros - mortResDash320_.muertes.vacas)}) + ${fn(mortResDash320_.tot.nacMuertos)} nacidos muertos — ver de dónde salen</summary>
      ${htmlCuadroMortTerneros_(mortResDash320_)}
    </details>`;
  }

  return h;
}

// ═══════════════════════════════════════════════════════════════════════
// v301 -- Pantalla "Alimentación y Veterinaria" (pestaña Costos de Cría).
// Reemplaza el detalle interminable de consumos que había abajo del Dashboard.
// Campaña, campo y fecha de corte = los mismos selectores del Dashboard
// (S._dashCampana, S._dashCampo, S._corteCria). Actividad elegible (Cría, Recría,
// Terminación). El CAMPO sale del RODEO (el del consumo no es confiable en los
// productos de stock común). Mismo valor que el Dashboard: cantidad × precio de la
// última compra con precio ≤ fecha del consumo (egPrecioVigenteProducto_), a la
// cotización del día del consumo. Veterinaria de Cría suma además los gastos
// veterinarios globales de las facturas (hoja Sueldos), igual que el Dashboard.
// ═══════════════════════════════════════════════════════════════════════
function ciActDeRodeo_(r) {
  const n = normAct_(r && r.actividad);
  if (n === 'engorde' || n === 'terminacion') return 'engorde';
  return n;
}
function ciEsVet_(prod) {
  const cat = String(prod && prod.categoria || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return cat.includes('veterin') || cat.includes('sanid');
}
// Tipo para los totales de arriba — se deduce solo (unidad y nombre del producto)
function ciTipoProducto_(prod, esVet) {
  const nom = String(prod && prod.nombre || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const uni = String(prod && prod.unidad || '').toLowerCase();
  if (esVet) {
    if (/semen|pajuela/.test(nom) || uni.indexOf('pajuela') === 0) return 'Pajuelas';
    return 'Remedios';
  }
  if (uni === 'ha') return 'Pastoreo';
  if (/rollo|silo/.test(nom)) return 'Rollos y silo';
  if (/maiz|grano|sorgo grano/.test(nom)) return 'Granos';
  return 'Sales, concentrados y otros';
}
function ciDatos_(p) {
  const { campSelec, esActiva, corte, campoSel, moneda, act, tipo, campSelecObj } = p;
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const rodeosPorId = Object.fromEntries(rodeos.map(r => [String(r.rodeo_id), r]));
  const prodPorId = Object.fromEntries(((S.cache.productos || (S.catalogs && S.catalogs.productos)) || []).map(x => [String(x.producto_id), x]));
  const filas = [];
  (S.cache.consumos_insumos || []).forEach(c => {
    if (esActiva && (c.fecha || '') > corte) return;
    if (campanaEfectiva_(c.fecha, c.campana_id) !== String(campSelec)) return;
    const r = rodeosPorId[String(c.rodeo_id)];
    if (!r) return;
    if (p.rodeosSet) { if (!p.rodeosSet.has(String(c.rodeo_id))) return; } // v310 -- mismos rodeos que el Dashboard que la abre
    else {
      if (ciActDeRodeo_(r) !== act) return;
      if (campoSel && String(r.campo_id) !== String(campoSel)) return;
    }
    const prod = prodPorId[String(c.producto_id)] || {};
    const esVet = ciEsVet_(prod);
    if ((tipo === 'Veterinaria') !== esVet) return;
    const precio = egPrecioVigenteProducto_(c.producto_id, c.fecha);
    const cant = Number(c.cantidad) || 0;
    filas.push({
      id: c.consumo_id, fecha: c.fecha, prodId: String(c.producto_id), prod: prod.nombre || ('Producto ' + c.producto_id),
      unidad: prod.unidad || '', tipoProd: ciTipoProducto_(prod, esVet), rodeo: r.nombre, campoId: String(r.campo_id),
      cant, precio, costo: convertirAMoneda_(cant * precio, c.fecha, moneda), sinPrecio: !(precio > 0),
      iatf: /\[iatf\]/i.test(String(c.observaciones || '')), obs: String(c.observaciones || ''),
    });
  });
  // Gastos veterinarios globales (facturas, sin rodeo) — solo Cría, como el Dashboard
  if (tipo === 'Veterinaria' && act === 'cria') {
    const desde = campSelecObj && campSelecObj.fecha_inicio ? campSelecObj.fecha_inicio : '0000-01-01';
    const hasta = !esActiva && campSelecObj && campSelecObj.fecha_fin ? campSelecObj.fecha_fin : corte;
    gastosVetGetAll_().filter(sv => (!campoSel || String(sv.campo_id) === String(campoSel)) &&
      String(sv.periodo).slice(0, 7) >= desde.slice(0, 7) && String(sv.periodo).slice(0, 7) <= hasta.slice(0, 7)
    ).forEach(sv => {
      const f = String(sv.periodo || '').length === 7 ? sv.periodo + '-01' : String(sv.periodo || '');
      const monto = Number(sv.monto) || 0;
      filas.push({
        id: null, sueldoId: sv.sueldo_id, fecha: f, prodId: 'gv', prod: 'Productos de las facturas (sin stock)', unidad: '',
        tipoProd: 'Productos de facturas', rodeo: 'Cría (sin rodeo)', campoId: String(sv.campo_id || ''),
        cant: 1, precio: monto, costo: convertirAMoneda_(monto, f, moneda), sinPrecio: false,
        iatf: esIatf_(sv), obs: obsSinTags_(sv), detalleGasto: obsSinTags_(sv),
      });
    });
  }
  return filas;
}
// v302 -- productos de veterinaria de las facturas (hoja Sueldos, concepto
// "Gastos veterinarios"): se marcan IATF o se eliminan desde la pantalla Veterinaria
window.gvIatf302_ = async function(id, chk) {
  const reg = (S.cache.sueldos || []).find(x => String(x.sueldo_id) === String(id));
  if (!reg) return;
  chk.disabled = true;
  try {
    await apiCall('update', { body: { entity: 'sueldos', id, data: { observacion: obsConTags_(reg, chk.checked) } } });
    invalidateCache('sueldos'); await loadEntity('sueldos', true);
    toast(chk.checked ? 'Marcado como IATF' : 'Ya no suma a IATF', 'ok');
  } catch (err) { toast('Error: ' + err.message, 'err'); }
  render();
};
window.gvEliminar302_ = async function(id) {
  if (!confirm('¿Eliminar este producto de la factura? Deja de sumar a Veterinaria.')) return;
  try {
    await apiCall('delete', { body: { entity: 'sueldos', id } });
    invalidateCache('sueldos'); await loadEntity('sueldos', true);
    S.margenBruto = null; S._resultCria = null;
    toast('Eliminado', 'ok');
  } catch (err) { toast('Error: ' + err.message, 'err'); }
  render();
};
// v302 -- Cerrar / reabrir la parición de una campaña (Estado de Vientres)
window.evCerrarParicion302_ = async function(btn) {
  const c = S._evCierre; if (!c || !c.rodeos.length) return;
  const fecha = (document.getElementById('ev-cierre-fecha') || {}).value || today();
  const total = c.rodeos.reduce((a, r) => a + r.n, 0);
  if (!confirm('Se van a cargar ' + total + ' abortos no detectados (' + c.rodeos.map(r => r.nombre + ' ' + r.n).join(', ') + ') con fecha ' + fd(fecha) + '. Las vacas no se mueven de rodeo. ¿Seguimos?')) return;
  btn.disabled = true;
  let ok = 0;
  try {
    for (const r of c.rodeos) for (let i = 0; i < r.n; i++) {
      await apiCall('create', { body: { entity: 'abortos', data: { fecha, rodeo_id: r.rodeo_id, caravana_vaca: '', observacion: 'Aborto no detectado — cierre de parición [cierre]', campana_id: c.camp } } });
      ok++;
    }
    toast('Parición cerrada: ' + ok + ' abortos no detectados cargados', 'ok');
  } catch (err) { toast('Se cargaron ' + ok + ' de ' + total + '. Error: ' + err.message, 'err'); }
  invalidateCache('abortos'); await loadEntity('abortos', true);
  S.dashboard = null; S._resultCria = null;
  render();
};
window.evReabrirParicion302_ = async function(a) {
  const camp = S._evCamp || evCampanaDefault_();
  const lista = (S.cache.abortos || []).filter(x => /\[cierre\]/.test(String(x.observacion || '')) && campanaEfectiva_(x.fecha, x.campana_id) === String(camp));
  if (!lista.length || !confirm('Se van a borrar los ' + lista.length + ' abortos cargados al cerrar la parición. ¿Seguimos?')) return;
  for (const x of lista) { try { await apiCall('delete', { body: { entity: 'abortos', id: x.aborto_id } }); } catch (err) { toast(err.message, 'err'); break; } }
  invalidateCache('abortos'); await loadEntity('abortos', true);
  S.dashboard = null; S._resultCria = null;
  render();
};
// v324 -- kg producidos de Recría y Terminación para el Margen Bruto (Costos, Excel y PDF):
// se calculan acá mismo con la campaña y la fecha de corte del Margen Bruto (antes había que
// abrir cada Dashboard). Usa el mismo balance de kilos del panel "Producción de la campaña".
function kgProducidosMB324_(campObj, corte) {
  if (!campObj) return { recria: null, terminacion: null };
  S._kgProd320 = S._kgProd320 || {};
  const kR = 'recria|' + campObj.nombre + '|' + corte, kT = 'terminacion|' + campObj.nombre + '|' + corte;
  if (S._kgProd320[kR] === undefined || S._kgProd320[kT] === undefined) {
    const sv = { page: S.page, rc: S.rcDashCampana, cr: S._corteRecria, ec: S._dashEngCampana, eo: S._dashEngCampo, ce: S._corteEng, rr: S._resultRecria, re: S._resultEng };
    try {
      S.page = 'margenbruto'; S.rcDashCampana = campObj.campana_id; S._corteRecria = corte;
      S._dashEngCampana = campObj.nombre; S._dashEngCampo = ''; S._corteEng = corte;
      try { buildRecriaDashboard(); } catch (e) { console.warn('kg Recría', e); }
      try { buildEngordeDashboard_(rodeosEngordeValidos_(), p => egFmon_(p, 'ARS')); } catch (e) { console.warn('kg Terminación', e); }
    } finally {
      S.page = sv.page; S.rcDashCampana = sv.rc; S._corteRecria = sv.cr; S._dashEngCampana = sv.ec; S._dashEngCampo = sv.eo; S._corteEng = sv.ce; S._resultRecria = sv.rr; S._resultEng = sv.re;
    }
  }
  let cria = null; try { const k = kgCria328_(campObj.campana_id, corte, ''); cria = k ? k.kg : null; } catch (e) { console.warn('kg Cría', e); } // v328
  return { cria, recria: S._kgProd320[kR], terminacion: S._kgProd320[kT] };
}
// Cabezas que pasaron por la actividad en la campaña = existencia final + vendidas + cedidas + muertas
// (= existencia inicial + nacimientos + compras + recibidas). Crist: el gasto es de lo que hay MÁS lo que se fue.
function cabezasManejadas324_(d) { return (Number(d && d.efCab) || 0) + (Number(d && d.ventasCab) || 0) + (Number(d && d.cesEnvCab) || 0) + (Number(d && d.mortCab) || 0); }
// v320 -- el combo de Actividad está en las tres pantallas (Cría, Recría y Terminación):
// cambiar de actividad abre la pantalla de esa actividad, con sus rodeos y su campaña.
function ciIrActividad320_(act) {
  S._ciAbiertos = {};
  if (act === 'recria') return goto('recria_dashboard_costos');
  if (act === 'engorde') return goto('engorde_costos');
  S._ciAct = 'cria';
  return goto('dashboard_costos');
}
function buildCostosInsumos301_(p) {
  const moneda = p.moneda;
  const tipo = S._ciTipo || 'Alimentación';
  const act = p.actFija || 'cria'; // v320 -- cada actividad abre su propia pantalla (combo → ciIrActividad320_)
  const ver = S._ciVer || 'producto';
  const ab = S._ciAbiertos || (S._ciAbiertos = {});
  const filas = ciDatos_(Object.assign({}, p, { tipo, act }));
  const total = filas.reduce((a, f) => a + f.costo, 0);
  const nomAct = { cria: 'Cría', recria: 'Recría', engorde: 'Terminación' }[act];
  const fm = v => fnMoneda_(v, moneda);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pill = (val, lbl, key) => `<button class="radio-pill${val === key ? ' selected' : ''}" onclick="${lbl}">`;
  let h = `<div class="panel">
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <div style="display:flex;gap:6px">
        ${['Alimentación', 'Veterinaria'].map(t => `<button class="radio-pill${tipo === t ? ' selected' : ''}" onclick="S._ciTipo='${t}';S._ciAbiertos={};render()">${t === 'Alimentación' ? '🌿' : '💉'} ${t}</button>`).join('')}
      </div>
      <div style="display:flex;align-items:center;gap:6px;margin-left:12px">
        <label style="font-size:13px;font-weight:600">Actividad:</label>
        <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)" onchange="ciIrActividad320_(this.value)">
          ${[['cria', 'Cría'], ['recria', 'Recría'], ['engorde', 'Terminación']].map(([k, l]) => `<option value="${k}" ${k === act ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
      ${p.actFija === 'engorde' ? `<button class="btn btn-secondary btn-sm" style="margin-left:auto" onclick="exportarCostosInsumos301_()">📊 Exportar a Excel</button>` : ''}
    </div>
  </div>`;
  // Totales por tipo
  const porTipo = {};
  filas.forEach(f => { porTipo[f.tipoProd] = (porTipo[f.tipoProd] || 0) + f.costo; });
  const sinPrecioN = filas.filter(f => f.sinPrecio).length;
  h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px">
    ${Object.keys(porTipo).sort((a, b) => porTipo[b] - porTipo[a]).map(k => `<div class="kpi"><div class="kpi-label">${k}</div><div class="kpi-val" style="font-size:20px">${fm(porTipo[k])}</div></div>`).join('')}
    <div class="kpi" style="background:var(--clay-bg)"><div class="kpi-label">Total ${tipo.toLowerCase()} ${nomAct}</div><div class="kpi-val" style="font-size:20px;color:var(--clay-text)">${fm(total)}</div></div>
  </div>`;
  if (sinPrecioN) h += `<div style="background:rgba(220,50,50,0.07);border:1px solid var(--red);border-radius:8px;padding:8px 12px;margin-bottom:12px;font-size:12.5px;color:var(--red)">⚠ ${fn(sinPrecioN)} consumo${sinPrecioN === 1 ? '' : 's'} sin ningún precio (suman $ 0) — marcados en rojo abajo.</div>`;
  // Ver por
  h += `<div class="panel"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
    <span style="font-size:13px;font-weight:600">Ver por:</span>
    ${[['producto', 'Producto'], ['campo', 'Campo'], ['mes', 'Mes']].map(([k, l]) => `<button class="radio-pill${ver === k ? ' selected' : ''}" onclick="S._ciVer='${k}';S._ciAbiertos={};render()">${l}</button>`).join('')}
    <span style="font-size:11px;color:var(--text3);margin-left:8px">Tocá una fila para ver los consumos y corregirlos (✎).</span>
  </div>`;
  if (!filas.length) {
    h += `<div style="font-size:13px;color:var(--text3);padding:12px 0">No hay consumos de ${tipo.toLowerCase()} de ${nomAct} en esta campaña${p.campoSel ? ' en ' + campoNombre(p.campoSel) : ''}.</div></div>`;
    return h;
  }
  const mesLbl = k => fdMes301_(k + '-01');
  const claveDe = f => ver === 'producto' ? f.prodId : ver === 'campo' ? f.campoId : String(f.fecha || '').slice(0, 7);
  const etiquetaDe = (k, ej) => ver === 'producto' ? ej.prod : ver === 'campo' ? (k ? campoNombre(k) : 'Sin campo') : mesLbl(k);
  const grupos = {};
  filas.forEach(f => { const k = claveDe(f); (grupos[k] || (grupos[k] = [])).push(f); });
  const claves = Object.keys(grupos).sort((a, b) => ver === 'mes' ? a.localeCompare(b) : (grupos[b].reduce((s, f) => s + f.costo, 0) - grupos[a].reduce((s, f) => s + f.costo, 0)));
  const filaConsumo = f => {
    const edit = f.id ? `<button class="icon-btn" title="Corregir este consumo (cantidad, rodeo, fecha, campaña)" onclick="event.stopPropagation();openEditModal('consumos_insumos','consumo_id','${f.id}')">✎</button>`
      : (f.sueldoId ? `<label title="Suma al Costo IATF" style="font-size:11px;display:inline-flex;gap:3px;align-items:center;cursor:pointer;margin-right:4px"><input type="checkbox" ${f.iatf ? 'checked' : ''} onclick="event.stopPropagation()" onchange="window.gvIatf302_('${f.sueldoId}', this)">IATF</label><button class="icon-btn" title="Corregir (importe, período, detalle)" onclick="event.stopPropagation();openEditModal('sueldos','sueldo_id','${f.sueldoId}')">✎</button><button class="icon-btn danger" title="Eliminar" onclick="event.stopPropagation();window.gvEliminar302_('${f.sueldoId}')">✕</button>` : ''); // v302 -- los productos de las facturas se corrigen acá
    return `<tr${f.sinPrecio ? ' style="background:rgba(220,50,50,0.06)"' : ''}>
      <td style="padding-left:28px">${fd(f.fecha)}</td>
      <td>${ver === 'producto' ? esc(f.rodeo) : esc(f.prod) + ' · ' + esc(f.rodeo)}${f.iatf ? ' <span class="pill pill-gray" style="font-size:10px">IATF</span>' : ''}${f.detalleGasto ? `<div style="font-size:11px;color:var(--text3)">${esc(f.detalleGasto)}</div>` : ''}</td>
      <td class="tr">${f.prodId === 'gv' ? '—' : fn(f.cant, f.cant % 1 ? 2 : 0) + ' ' + esc(f.unidad)}</td>
      <td class="tr">${f.sinPrecio ? '<span style="color:var(--red);font-weight:600">sin precio</span>' : (f.prodId === 'gv' ? '—' : fm(convertirAMoneda_(f.precio, f.fecha, moneda)))}</td>
      <td class="tr"><strong>${fm(f.costo)}</strong></td>
      <td class="tc" style="white-space:nowrap">${edit}</td>
    </tr>`;
  };
  h += `<div class="tw"><table class="dt"><thead><tr>
    <th>${ver === 'producto' ? 'Producto' : ver === 'campo' ? 'Campo' : 'Mes'}</th>
    <th>${ver === 'producto' ? 'Rodeo' : 'Producto · rodeo'}</th>
    <th class="tr">Cantidad</th><th class="tr">${ver === 'producto' ? 'Precio' : ''}</th><th class="tr">Costo</th><th></th>
  </tr></thead><tbody>`;
  claves.forEach(k => {
    const fs = grupos[k];
    const sub = fs.reduce((s, f) => s + f.costo, 0);
    const abierto = !!ab[k];
    const cantTot = fs.reduce((s, f) => s + f.cant, 0);
    const uni = fs[0].unidad;
    const sp = fs.some(f => f.sinPrecio);
    // precio "vigente" mostrado = el del último consumo (puede variar si hubo varias compras)
    const precios = [...new Set(fs.filter(f => f.prodId !== 'gv').map(f => Math.round(f.precio * 100) / 100))];
    h += `<tr style="cursor:pointer;background:var(--bg2)" onclick="(S._ciAbiertos=S._ciAbiertos||{})['${k}']=!S._ciAbiertos['${k}'];render()">
      <td><strong>${abierto ? '▾' : '▸'} ${esc(etiquetaDe(k, fs[0]))}</strong>${sp ? ' <span style="color:var(--red);font-size:11px">⚠ sin precio</span>' : ''}</td>
      <td style="font-size:12px;color:var(--text3)">${fs.length} ${fs[0].prodId === 'gv' ? 'gasto' + (fs.length === 1 ? '' : 's') : 'consumo' + (fs.length === 1 ? '' : 's')}</td>
      <td class="tr">${ver === 'producto' && fs[0].prodId !== 'gv' ? fn(cantTot, cantTot % 1 ? 2 : 0) + ' ' + esc(uni) : ''}</td>
      <td class="tr">${ver === 'producto' && precios.length === 1 && precios[0] > 0 ? fm(convertirAMoneda_(precios[0], fs[fs.length - 1].fecha, moneda)) : (ver === 'producto' && precios.length > 1 ? '<span style="font-size:11px;color:var(--text3)">varios</span>' : '')}</td>
      <td class="tr"><strong>${fm(sub)}</strong></td><td></td>
    </tr>`;
    if (abierto) {
      if (ver === 'campo') {
        // por campo → se despliega por producto
        const pp = {};
        fs.forEach(f => { const q = pp[f.prodId] || (pp[f.prodId] = { prod: f.prod, unidad: f.unidad, cant: 0, costo: 0, n: 0 }); q.cant += f.cant; q.costo += f.costo; q.n++; });
        Object.values(pp).sort((a, b) => b.costo - a.costo).forEach(q => {
          h += `<tr><td style="padding-left:28px">${esc(q.prod)}</td><td style="font-size:12px;color:var(--text3)">${q.n} consumo${q.n === 1 ? '' : 's'}</td><td class="tr">${q.prod.indexOf('Productos de las facturas') === 0 ? '—' : fn(q.cant, q.cant % 1 ? 2 : 0) + ' ' + esc(q.unidad)}</td><td></td><td class="tr">${fm(q.costo)}</td><td></td></tr>`;
        });
        h += `<tr><td colspan="6" style="padding-left:28px;font-size:11px;color:var(--text3)">Para corregir un consumo, mirá por Producto o por Mes.</td></tr>`;
      } else {
        fs.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(f => { h += filaConsumo(f); });
      }
    }
  });
  h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="4" class="tr">TOTAL ${tipo.toUpperCase()} ${nomAct.toUpperCase()}</td><td class="tr" style="color:var(--clay-text);font-size:15px">${fm(total)}</td><td></td></tr>`;
  h += `</tbody></table></div>
    <div style="font-size:11px;color:var(--text3);margin-top:8px">El precio de cada consumo es el de la última compra con precio hasta su fecha. Si el precio está mal, corregilo en la compra (Insumos → historial del producto → ✎), no con "Actualizar precio".</div>
  </div>`;
  S._ciUltimo = { filas, tipo, nomAct, moneda, campNombre: p.campSelecObj ? p.campSelecObj.nombre : '', campoNombre: p.campoSel ? campoNombre(p.campoSel) : 'Todos los campos' };
  return h;
}
window.exportarCostosInsumos301_ = async function () {
  try {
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
    const u = S._ciUltimo;
    if (!u || !u.filas.length) { toast('No hay consumos para exportar', 'err'); return; }
    const tit = u.tipo + ' ' + u.nomAct + ' — campaña ' + u.campNombre + ' — ' + u.campoNombre + (u.moneda === 'USD' ? ' (U$S)' : ' ($)');
    // Hoja 1: por producto
    const pp = {};
    u.filas.forEach(f => { const q = pp[f.prodId] || (pp[f.prodId] = { tipo: f.tipoProd, prod: f.prod, unidad: f.unidad, cant: 0, costo: 0 }); q.cant += f.cant; q.costo += f.costo; });
    const a1 = [[tit], [], ['Tipo', 'Producto', 'Cantidad', 'Unidad', 'Costo']];
    Object.values(pp).sort((a, b) => a.tipo.localeCompare(b.tipo) || b.costo - a.costo).forEach(q => a1.push([q.tipo, q.prod, Math.round(q.cant * 100) / 100, q.unidad, Math.round(q.costo)]));
    a1.push(['', 'TOTAL', '', '', Math.round(u.filas.reduce((s, f) => s + f.costo, 0))]);
    // Hoja 2: consumo por consumo
    const a2 = [[tit], [], ['Fecha', 'Producto', 'Tipo', 'Rodeo', 'Campo', 'Cantidad', 'Unidad', 'Precio unit.', 'Costo', 'IATF', 'Observación']];
    u.filas.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(f => a2.push([f.fecha, f.prod, f.tipoProd, f.rodeo, f.campoId ? campoNombre(f.campoId) : '', Math.round(f.cant * 100) / 100, f.unidad, f.sinPrecio ? 'SIN PRECIO' : Math.round(f.precio * 100) / 100, Math.round(f.costo), f.iatf ? 'Sí' : '', f.obs.replace(/\s*\[(iatf|camp:\d+)\]/ig, '')]));
    const wb = X.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(X, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla
    const ws1 = X.utils.aoa_to_sheet(a1); ws1['!cols'] = [{ wch: 26 }, { wch: 36 }, { wch: 12 }, { wch: 10 }, { wch: 16 }];
    const ws2 = X.utils.aoa_to_sheet(a2); ws2['!cols'] = [{ wch: 11 }, { wch: 30 }, { wch: 22 }, { wch: 26 }, { wch: 15 }, { wch: 10 }, { wch: 8 }, { wch: 12 }, { wch: 14 }, { wch: 6 }, { wch: 50 }];
    [ws1, ws2].forEach(ws => { if (ws.A1) ws.A1.s = { font: { bold: true, sz: 13 } }; });
    X.utils.book_append_sheet(wb, ws1, 'Por producto');
    X.utils.book_append_sheet(wb, ws2, 'Consumos');
    xlFormatoMiles326_(wb); X.writeFile(wb, (u.tipo === 'Alimentación' ? 'Alimentacion' : 'Veterinaria') + '_' + u.nomAct.replace('í', 'i') + '_' + String(u.campNombre).replace('/', '-') + '.xlsx');
  } catch (err) { toast(err.message, 'err'); }
};

function attachDashboardEvents() {
  document.querySelectorAll('[data-campo]').forEach(el => el.onclick = () => {
    S.selectedCampoId = el.dataset.campo || null;
    S.selectedRodeoId = null;
    render();
  });
  document.querySelectorAll('[data-rodeo]').forEach(el => el.onclick = () => {
    S.selectedRodeoId = el.dataset.rodeo || null;
    render();
  });
}
