
// ── RECRÍA ────────────────────────────────────────────────────────────────
function buildRecriaDashboard() {
  // page distingue 'recria_dashboard' (resumen) de 'recria_dashboard_costos'
  // (detalle) — mismo patrón que buildDashboard() (Cría) y buildEngorde().
  const page = S.page;
  const rodeos    = (S.resumenRecria && S.resumenRecria.rodeos) || [];
  const campos    = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const rodeosPorId = Object.fromEntries(rodeosAll.map(r=>[String(r.rodeo_id),r]));
  const fm = v => '$ ' + fn(Math.round(v||0));

  const campSelec  = S.rcDashCampo || '';
  const moneda     = S.rcDashMoneda || 'ARS';

  // Fecha de corte: por defecto hoy. Ver nota en buildDashboard() (Cría) — evita que
  // datos cargados con fecha posterior contaminen el resultado del período analizado.
  const corteRecria = S._corteRecria || today();
  const fmM = v => fmonACorte_(v, moneda, corteRecria);
  const stockACorteRecria = stockPorRodeoACorte_(corteRecria);

  // Mortandad
  const mortandad = (S.cache.mortandad||[]).filter(m => (m.fecha||'') <= corteRecria);
  const rodeosFiltBase = rodeos.filter(r => !campSelec || String(r.campo_id) === String(campSelec));
  const rodeosIdsFilt  = new Set(rodeosFiltBase.map(r=>String(r.rodeo_id)));
  const mortFilt = mortandad.filter(m=>rodeosIdsFilt.has(String(m.rodeo_id)));
  const mortTotal = mortFilt.reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const mortPorRodeo = {};
  mortFilt.forEach(m=>{ const rid=String(m.rodeo_id); mortPorRodeo[rid]=(mortPorRodeo[rid]||0)+(Number(m.cantidad)||1); });

  let h = `<div class="page-header">
    <div class="page-title">Dashboard Recría</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      <button class="radio-pill${S.page==='recria_dashboard'?' selected':''}" onclick="goto('recria_dashboard')">📊 Dashboard</button>
      <button class="radio-pill${S.page==='recria_dashboard_costos'?' selected':''}" onclick="goto('recria_dashboard_costos')">💲 Costos</button>
      <button class="radio-pill" onclick="goto('cesiones_cria')">⬇ Cesiones de Cría</button>
      <button class="radio-pill" onclick="goto('cesiones_recria')">⬆ Cesiones a Terminación</button>
      <button onclick="S.rcDashMoneda=S.rcDashMoneda==='USD'?'ARS':'USD';render()"
        style="margin-left:auto;padding:6px 14px;border-radius:20px;border:none;cursor:pointer;font-size:13px;font-weight:600;background:var(--blue);color:#fff">
        💵 ${moneda==='USD'?'Ver en ARS':'Ver en U$S'}
      </button>
    </div>
  </div>`;

  // Filtros
  h += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600">Campo:</label>
      <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
        onchange="S.rcDashCampo=this.value;render()">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}" ${campSelec==c.campo_id?'selected':''}>${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Fecha de corte:</label>
      <input type="date" value="${corteRecria}" style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
        onchange="S._corteRecria=this.value;render()">
      ${corteRecria!==today()?`<button class="btn btn-ghost btn-sm" onclick="S._corteRecria=null;render()" title="Volver a hoy">↺ Hoy</button>`:''}
    </div>
    <button class="btn btn-secondary btn-sm" onclick="${page === 'recria_dashboard_costos' ? 'exportarCostosInsumos301_()' : 'exportarAuditoriaRecriaExcel_()'}" title="Descarga en Excel lo que se ve en esta pantalla, con la campaña, el campo y la fecha de corte elegidos">📊 Exportar a Excel</button>
  </div>`;

  // ── CAMPAÑA (Existencia recursiva) ───────────────────────────────────────
  // Selector de Campaña propio de esta sección — independiente del filtro de
  // "Campo" de arriba. Mismo criterio que Cría: si la campaña elegida es la
  // activa, respeta la fecha de corte de arriba; si ya cerró, se muestra
  // completa siempre (no tiene sentido "cortarla" a mitad de camino).
  // _memoEiRecriaCampana_ se resetea acá (una vez por render) para no
  // arrastrar resultados calculados con datos de un render anterior.
  _memoEiRecriaCampana_ = {};
  const campanasCatRec = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  const campanaActivaRec = campanasCatRec.find(c => c.activa===true || String(c.activa).toUpperCase()==='TRUE');
  const campSelecCampanaRec = S.rcDashCampana || (campanaActivaRec ? campanaActivaRec.campana_id : (campanasCatRec[0]?.campana_id || ''));
  const campSelecCampanaObjRec = campanasCatRec.find(c => String(c.campana_id) === String(campSelecCampanaRec));
  const esCampanaActivaRecria = !!(campSelecCampanaObjRec && (campSelecCampanaObjRec.activa===true || String(campSelecCampanaObjRec.activa).toUpperCase()==='TRUE'));

  h += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:-8px">
    <label style="font-size:13px;font-weight:600">Campaña (Existencia):</label>
    <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
      onchange="S.rcDashCampana=this.value;render()">
      ${campanasCatRec.map(c=>`<option value="${c.campana_id}" ${String(campSelecCampanaRec)===String(c.campana_id)?'selected':''}>${c.nombre}${(c.activa===true||String(c.activa).toUpperCase()==='TRUE')?' (activa)':''}</option>`).join('')}
    </select>
  </div>`;


  // Rodeos de Recría para esta sección — TODOS, incluyendo inactivos (un
  // rodeo pudo tener stock en una campaña vieja y no debe desaparecer de su
  // propia historia), filtrados por Campo si el filtro de arriba está puesto.
  const rodeosRecCampanaSet = new Set(
    rodeosAll.filter(r => normAct_(r.actividad)==='recria' && (!campSelec || String(r.campo_id)===String(campSelec)))
      .map(r=>String(r.rodeo_id))
  );

  const movsCampanaRec = (S.cache.movimientos||[]).filter(m =>
    (!esCampanaActivaRecria || (m.fecha||'') <= corteRecria) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campSelecCampanaRec) &&
    (rodeosRecCampanaSet.has(String(m.rodeo_destino_id)) || rodeosRecCampanaSet.has(String(m.rodeo_origen_id)))
  );
  const ventasCampanaRec = (S.cache.ventas||[]).filter(v =>
    (!esCampanaActivaRecria || (v.fecha_salida||'') <= corteRecria) &&
    campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campSelecCampanaRec) &&
    rodeosRecCampanaSet.has(String(v.rodeo_id))
  );
  const mortandadCampanaRec = (S.cache.mortandad||[]).filter(m =>
    (!esCampanaActivaRecria || (m.fecha||'') <= corteRecria) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campSelecCampanaRec) &&
    rodeosRecCampanaSet.has(String(m.rodeo_id))
  );

  // EI heredado (recursivo) — mismo mecanismo que eiCriaCampana_.
  const eiStockPorRodeoRec = eiRecriaCampana_(campSelecCampanaRec).stockPorRodeo;

  // EF "real" — EI + lo que pasó DENTRO de la campaña, rodeo por rodeo — con
  // los mismos datos ya scopeados por campaña de arriba. Se calcula acá (en
  // vez de llamar directo a efRecriaCampanaStockPorRodeo_) para que sirva de
  // segunda vía de cálculo independiente y cruce contra los términos
  // clasificados (compras/cesiones/ventas/mortandad) de abajo — si ambos
  // caminos no coinciden, algo está mal clasificado. Mismo criterio que ya
  // usa Cría con stockDetalleRows / efCabCria.
  const stockPorRodeoCampanaRec = Object.assign({}, eiStockPorRodeoRec);
  movsCampanaRec.forEach(m => {
    if (m.tipo === 'Saldo inicial') return; // ya contado en el EI de arriba
    const cant = Number(m.cantidad)||0;
    if (rodeosRecCampanaSet.has(String(m.rodeo_destino_id))) stockPorRodeoCampanaRec[String(m.rodeo_destino_id)] = (stockPorRodeoCampanaRec[String(m.rodeo_destino_id)]||0) + cant;
    if (rodeosRecCampanaSet.has(String(m.rodeo_origen_id))) stockPorRodeoCampanaRec[String(m.rodeo_origen_id)] = (stockPorRodeoCampanaRec[String(m.rodeo_origen_id)]||0) - cant;
  });
  ventasCampanaRec.forEach(v => { stockPorRodeoCampanaRec[String(v.rodeo_id)] = (stockPorRodeoCampanaRec[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  mortandadCampanaRec.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeoCampanaRec[String(m.rodeo_id)] = (stockPorRodeoCampanaRec[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });

  const eiCabRecriaCampana = Array.from(rodeosRecCampanaSet).reduce((s,rid) => s + (eiStockPorRodeoRec[rid]||0), 0);
  const efCabRecriaCampanaReal = Array.from(rodeosRecCampanaSet).reduce((s,rid) => s + Math.max(0, stockPorRodeoCampanaRec[rid]||0), 0);
  const clasRecCampana = clasificarTrasladosActividad_(rodeosRecCampanaSet, movsCampanaRec);
  const ventasCabRecriaCampana = ventasCampanaRec.reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
  const mortCabRecriaCampana = mortandadCampanaRec.reduce((s,m)=>s+(Number(m.cantidad)||1),0);

  // ── CALCULAR INGRESOS Y EGRESOS ───────────────────────────────────────
  // Todos los rodeos de Recría (incluyendo inactivos/sin stock) para no perder histórico
  const todosRodeosRecria = rodeosAll.filter(r=>normAct_(r.actividad)==='recria'&&
    (!campSelec||String(r.campo_id)===String(campSelec)));
  const todosRodeosRecriaIds = new Set(todosRodeosRecria.map(r=>String(r.rodeo_id)));

  const ventas     = (S.cache.ventas||[]).filter(v=>todosRodeosRecriaIds.has(String(v.rodeo_id)) && (v.fecha_salida||'') <= corteRecria);
  const consumos   = (S.cache.consumos_insumos||[]).filter(c=>todosRodeosRecriaIds.has(String(c.rodeo_id)) && (c.fecha||'') <= corteRecria);
  const movs       = (S.cache.movimientos||[]).filter(m => (m.fecha||'') <= corteRecria);
  const egresos    = (S.cache.egresos_recria||[]).filter(e=>todosRodeosRecriaIds.has(String(e.rodeo_id)) && (e.fecha||'') <= corteRecria);
  const precios    = (S.cache.precios_internos||[]).slice().sort((a,b)=>String(b.fecha_desde||'').localeCompare(String(a.fecha_desde||'')));
  const productos  = (S.catalogs&&S.catalogs.productos)||[];

  function precioInternoEn(fecha) {
    const v = precios.filter(p=>p.fecha_desde<=fecha);
    return v.length ? v[0] : null;
  }

  // INGRESOS
  // 1. Ventas directas de Recría
  // Cotización DEL DÍA DE CADA VENTA, no la de hoy — mismo criterio ya aplicado
  // en Cría y Terminación (ver comentarios en egCostoCompra_/totalVentas de Cría).
  let ingVentas = 0;
  const detalleVentas = [];
  ventas.forEach(v=>{
    const imp = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    ingVentas += convertirAMoneda_(imp, v.fecha_salida, moneda);
    detalleVentas.push({ fecha: v.fecha_salida, rodeo: rodeoNombre(v.rodeo_id), cant: Number(v.cant_animales)||0, importe: imp });
  });

  // 2. Cesiones a Terminación (egresos con destino Engorde, con precio_kg_cesion)
  // Mismo respaldo de 3 niveles que ya usa "Cesión desde Cría" más abajo — antes
  // acá, si faltaba precio_kg_cesion, el ingreso daba directamente $0 en vez de
  // estimarlo. En la práctica el formulario de cesiones exige el precio, así que
  // esto raramente se activa, pero cubre el caso de cesiones cargadas a mano por
  // Movimientos (que no obliga precio).
  let ingCesionEng = 0;
  const detalleCesEng = [];
  egresos.filter(e=>e.destino==='Engorde').forEach(e=>{
    const cant=Number(e.cant_animales)||0;
    let peso=Number(e.peso_prom_kg)||0;
    const precioKg=Number(e.precio_kg_cesion)||0;
    let imp=0;
    if (precioKg&&peso) {
      imp = cant*peso*precioKg;
    } else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      imp = cant*peso*precioKg;
    } else {
      const origen = rodeosTodos().find(r=>String(r.rodeo_id)===String(e.rodeo_id));
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      imp = valorizarRodeo_(origen||{categoria:'novillito'}, cant, peso);
    }
    const kgTot = cant*peso;
    // Cotización DEL DÍA DE LA CESIÓN, no la de hoy.
    ingCesionEng += convertirAMoneda_(imp, e.fecha, moneda);
    detalleCesEng.push({ fecha: e.fecha, rodeo: rodeoNombre(e.rodeo_id), cant, kg: kgTot, importe: imp, sinPrecio: !precioKg });
  });

  // 2b. Reposición a Cría — espejo de "Cesión desde Cría": acá el animal
  // viaja al revés (Recría → Cría). Ingreso para Recría. Se identifica por
  // actividad de los rodeos, no por tag. Mapa de rodeos local (rodeosAllMap_
  // con guión bajo) para no chocar con la declaración de rodeosAllMap más
  // abajo, que se usa recién en la sección de Egresos.
  const rodeosAllMap_ = Object.fromEntries((S.catalogs&&S.catalogs.rodeos||[]).map(r=>[String(r.rodeo_id),r]));
  let ingReposicionACria = 0;
  movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap_[String(m.rodeo_origen_id)];
    const de = rodeosAllMap_[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='recria'&&de&&normAct_(de.actividad)==='cria'&&todosRodeosRecriaIds.has(String(m.rodeo_origen_id));
  }).forEach(m=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let total=0, pesoUsado=peso;
    if (precioCabeza>0) { total=cant*precioCabeza; }
    else if (precioKg&&peso) { total=cant*peso*precioKg; }
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=cant*pesoUsado*precioKg;
    } else {
      const or=rodeosAllMap_[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=valorizarRodeo_(or||{categoria:'vaquillona'},cant,pesoUsado);
    }
    ingReposicionACria += convertirAMoneda_(total, m.fecha, moneda);
  });

  // 3. Stock valorizado a la fecha de corte
  let stockValRecriaARS = 0;
  const stockDetalleRec_ = [];
  todosRodeosRecria.forEach(r=>{
    const stock = Math.max(0, stockACorteRecria[String(r.rodeo_id)]||0);
    if (!stock) return;
    const pesoP = ultimaPesadaACorte_(r.rodeo_id, corteRecria);
    const val = valorizarRodeo_(rodeosAll.find(x=>String(x.rodeo_id)===String(r.rodeo_id))||r, stock, pesoP);
    stockValRecriaARS += val;
    stockDetalleRec_.push({nombre:r.nombre, stock, pesoP, val});
  });
  // "Stock valorizado" es un ítem de BALANCE — se convierte una sola vez a la
  // cotización del corte, a diferencia de los ítems de FLUJO de arriba/abajo.
  const stockValRecria = convertirAMoneda_(stockValRecriaARS, corteRecria, moneda);

  const totalIngresos = ingVentas + ingCesionEng + ingReposicionACria + stockValRecria;

  // EGRESOS
  // 1. Cesión desde Cría — traslados de Cría a rodeos de Recría con precio/kg
  let egCesionCria = 0;
  const detalleCesCria = [];
  const rodeosAllMap = Object.fromEntries((S.catalogs&&S.catalogs.rodeos||[]).map(r=>[String(r.rodeo_id),r]));
  movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap[String(m.rodeo_origen_id)];
    const de = rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&(normAct_(or.actividad)==='cria'||normAct_(or.actividad)==='cria')&&de&&normAct_(de.actividad)==='recria'&&todosRodeosRecriaIds.has(String(m.rodeo_destino_id));
  }).forEach(m=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let total=0, pesoUsado=peso;
    if (precioCabeza>0) { total=cant*precioCabeza; }
    else if (precioKg&&peso) { total=cant*peso*precioKg; }
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=cant*pesoUsado*precioKg;
    } else {
      const or=rodeosAllMap[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=valorizarRodeo_(or||{},cant,pesoUsado);
    }
    egCesionCria += convertirAMoneda_(total, m.fecha, moneda);
    detalleCesCria.push({ fecha: m.fecha, rodeo: rodeoNombre(m.rodeo_destino_id), total: cant, kg: cant*(pesoUsado||0), importe: total });
  });

  // 2. Compra externa (movimientos hacia rodeos de recría con precio)
  let egCompraExterna = 0;
  movs.filter(m=>rodeosIdsFilt.has(String(m.rodeo_destino_id))&&m.tipo!=='Saldo inicial'&&m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual').forEach(m=>{
    const importeARS = (Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0);
    egCompraExterna += convertirAMoneda_(importeARS, m.fecha, moneda);
  });

  // 3. Alimentación y veterinaria
  // Cotización DEL DÍA DE CADA CONSUMO, no la de hoy.
  let egAlim = 0, egVet = 0;
  const detalleAlim = [], detalleVet = [];
  consumos.forEach(c=>{
    const prod = productos.find(p=>String(p.producto_id)===String(c.producto_id));
    const costoARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
    const costo = convertirAMoneda_(costoARS, c.fecha, moneda);
    if (prod&&prod.categoria==='Veterinaria') {
      egVet += costo;
      detalleVet.push({fecha:c.fecha,prod:prod.nombre,cant:Number(c.cantidad)||0,rodeo:rodeoNombre(c.rodeo_id),costo});
    } else {
      egAlim += costo;
      detalleAlim.push({fecha:c.fecha,prod:prod?.nombre||'—',cant:Number(c.cantidad)||0,rodeo:rodeoNombre(c.rodeo_id),costo});
    }
  });

  // 4. Sueldos prorrateados a Recría — antes este cálculo solo miraba dist_recria
  // cargado a mano en cada sueldo, ignorando la distribución base por campo cuando
  // no había override, y sumaba TODOS los campos y TODOS los meses sin filtrar
  // (mismo bug que tenía Cría, más este otro: no usaba el fallback a distEfectiva_).
  const egSueldos = sueldoTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  , moneda);
  const egSueldos_hv = honorariosTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  , moneda); // v275

  // 5. Stock inicial (EI) — saldos iniciales de rodeos de Recría
  // Cotización DEL DÍA DE CADA Saldo inicial, no la de hoy.
  const egEI = movs
    .filter(m => m.tipo==='Saldo inicial' && todosRodeosRecriaIds.has(String(m.rodeo_destino_id)))
    .reduce((s,m) => s+convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);

  const totalEgresos  = egEI + egCesionCria + egCompraExterna + egAlim + egVet + egSueldos + egSueldos_hv;
  const margen = totalIngresos - totalEgresos;

  // ── Totales SIEMPRE EN ARS, para S._resultRecria (lee Margen Bruto Ganadero) ──
  // Mismo motivo que en Cría: los de arriba se convierten a la moneda que tenga
  // elegida ESTE dashboard (S.rcDashMoneda) — Margen Bruto necesita algo
  // previsible sin importar qué esté mirando el usuario en este momento.
  const ingVentasARS = ventas.reduce((s,v)=> s + (Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0), 0);
  const ingCesionEngARS = egresos.filter(e=>e.destino==='Engorde').reduce((s,e)=>{
    const cant=Number(e.cant_animales)||0; let peso=Number(e.peso_prom_kg)||0;
    const precioKg=Number(e.precio_kg_cesion)||0;
    if (precioKg&&peso) return s + cant*peso*precioKg;
    const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
    if (precioKg) return s + cant*peso*precioKg;
    const origen = rodeosTodos().find(r=>String(r.rodeo_id)===String(e.rodeo_id));
    return s + valorizarRodeo_(origen||{categoria:'novillito'}, cant, peso);
  }, 0);
  const ingReposicionACriaARS = movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap_[String(m.rodeo_origen_id)];
    const de = rodeosAllMap_[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='recria'&&de&&normAct_(de.actividad)==='cria'&&todosRodeosRecriaIds.has(String(m.rodeo_origen_id));
  }).reduce((s,m)=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    if (precioCabeza>0) return s + cant*precioCabeza;
    if (precioKg&&peso) return s + cant*peso*precioKg;
    if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return s + cant*(pp[0]?Number(pp[0].peso_prom_kg)||0:0)*precioKg;
    }
    const or=rodeosAllMap_[String(m.rodeo_origen_id)];
    const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    return s + valorizarRodeo_(or||{categoria:'vaquillona'},cant,pp[0]?Number(pp[0].peso_prom_kg)||0:0);
  }, 0);
  const totalIngresosARS = ingVentasARS + ingCesionEngARS + ingReposicionACriaARS + stockValRecriaARS;
  const egCesionCriaARS = movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap[String(m.rodeo_origen_id)];
    const de = rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&todosRodeosRecriaIds.has(String(m.rodeo_destino_id));
  }).reduce((s,m)=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    if (precioCabeza>0) return s + cant*precioCabeza;
    if (precioKg&&peso) return s + cant*peso*precioKg;
    if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return s + cant*(pp[0]?Number(pp[0].peso_prom_kg)||0:0)*precioKg;
    }
    const or=rodeosAllMap[String(m.rodeo_origen_id)];
    const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    return s + valorizarRodeo_(or||{},cant,pp[0]?Number(pp[0].peso_prom_kg)||0:0);
  }, 0);
  const egCompraExternaARS = movs.filter(m=>rodeosIdsFilt.has(String(m.rodeo_destino_id))&&m.tipo!=='Saldo inicial'&&m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual')
    .reduce((s,m)=>s+(Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0), 0);
  let egAlimARS = 0, egVetARS = 0;
  consumos.forEach(c=>{
    const prod = productos.find(p=>String(p.producto_id)===String(c.producto_id));
    const costoARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
    if (prod&&prod.categoria==='Veterinaria') egVetARS += costoARS; else egAlimARS += costoARS;
  });
  const egSueldosARS = sueldoTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  );
  const egSueldosARS_hv = honorariosTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  ); // v275 // sin moneda → siempre ARS
  const egEIARS = movs
    .filter(m => m.tipo==='Saldo inicial' && todosRodeosRecriaIds.has(String(m.rodeo_destino_id)))
    .reduce((s,m) => s+valorMovimientoEntrada_(m).total, 0);
  const totalEgresosARS = egEIARS + egCesionCriaARS + egCompraExternaARS + egAlimARS + egVetARS + egSueldosARS + egSueldosARS_hv;
  const margenARS = totalIngresosARS - totalEgresosARS;

  // ── Totales SIEMPRE EN U$S, convertidos POR TRANSACCIÓN — mismo motivo que
  // en Cría (ver comentario ahí): para que Margen Bruto Ganadero sume estos
  // valores directo en modo U$S, en vez de convertir el agregado en pesos con
  // una sola cotización (lo cual no da lo mismo que convertir cada movimiento
  // a su propia fecha, si la cotización se movió durante la campaña).
  const ingVentasUSD = ventas.reduce((s,v)=>{
    const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, 'USD');
  }, 0);
  const ingCesionEngUSD = egresos.filter(e=>e.destino==='Engorde').reduce((s,e)=>{
    const cant=Number(e.cant_animales)||0; let peso=Number(e.peso_prom_kg)||0;
    const precioKg=Number(e.precio_kg_cesion)||0;
    let importeARS;
    if (precioKg&&peso) importeARS = cant*peso*precioKg;
    else {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      if (precioKg) importeARS = cant*peso*precioKg;
      else {
        const origen = rodeosTodos().find(r=>String(r.rodeo_id)===String(e.rodeo_id));
        importeARS = valorizarRodeo_(origen||{categoria:'novillito'}, cant, peso);
      }
    }
    return s + convertirAMoneda_(importeARS, e.fecha, 'USD');
  }, 0);
  const stockValRecriaUSD = convertirAMoneda_(stockValRecriaARS, corteRecria, 'USD');
  const ingReposicionACriaUSD = movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap_[String(m.rodeo_origen_id)];
    const de = rodeosAllMap_[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='recria'&&de&&normAct_(de.actividad)==='cria'&&todosRodeosRecriaIds.has(String(m.rodeo_origen_id));
  }).reduce((s,m)=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let importeARS;
    if (precioCabeza>0) importeARS = cant*precioCabeza;
    else if (precioKg&&peso) importeARS = cant*peso*precioKg;
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = cant*(pp[0]?Number(pp[0].peso_prom_kg)||0:0)*precioKg;
    } else {
      const or=rodeosAllMap_[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(or||{categoria:'vaquillona'},cant,pp[0]?Number(pp[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  }, 0);
  const totalIngresosUSD = ingVentasUSD + ingCesionEngUSD + ingReposicionACriaUSD + stockValRecriaUSD;
  const egCesionCriaUSD = movs.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap[String(m.rodeo_origen_id)];
    const de = rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&todosRodeosRecriaIds.has(String(m.rodeo_destino_id));
  }).reduce((s,m)=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let importeARS;
    if (precioCabeza>0) importeARS = cant*precioCabeza;
    else if (precioKg&&peso) importeARS = cant*peso*precioKg;
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = cant*(pp[0]?Number(pp[0].peso_prom_kg)||0:0)*precioKg;
    } else {
      const or=rodeosAllMap[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      importeARS = valorizarRodeo_(or||{},cant,pp[0]?Number(pp[0].peso_prom_kg)||0:0);
    }
    return s + convertirAMoneda_(importeARS, m.fecha, 'USD');
  }, 0);
  const egCompraExternaUSD = movs.filter(m=>rodeosIdsFilt.has(String(m.rodeo_destino_id))&&m.tipo!=='Saldo inicial'&&m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual')
    .reduce((s,m)=>s+convertirAMoneda_((Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0), m.fecha, 'USD'), 0);
  let egAlimUSD = 0, egVetUSD = 0;
  consumos.forEach(c=>{
    const prod = productos.find(p=>String(p.producto_id)===String(c.producto_id));
    const costoARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
    const costoUSD = convertirAMoneda_(costoARS, c.fecha, 'USD');
    if (prod&&prod.categoria==='Veterinaria') egVetUSD += costoUSD; else egAlimUSD += costoUSD;
  });
  const egSueldosUSD = sueldoTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  , 'USD');
  const egSueldosUSD_hv = honorariosTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) <= corteRecria.slice(0,7)
  , 'USD'); // v275
  const egEIUSD = movs
    .filter(m => m.tipo==='Saldo inicial' && todosRodeosRecriaIds.has(String(m.rodeo_destino_id)))
    .reduce((s,m) => s+convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, 'USD'), 0);
  const totalEgresosUSD = egEIUSD + egCesionCriaUSD + egCompraExternaUSD + egAlimUSD + egVetUSD + egSueldosUSD + egSueldosUSD_hv;
  const margenUSD = totalIngresosUSD - totalEgresosUSD;

  // ── MARGEN BRUTO POR HECTÁREA ────────────────────────────────────────────
  // Misma lógica que en Cría: si hay un campo elegido, usa sus hectáreas; si
  // está en "todos los campos", suma las hectáreas de los campos que tienen
  // rodeos de Recría (histórico, no solo con stock hoy).
  const campoPorIdRec_ = Object.fromEntries(campos.map(c => [String(c.campo_id), c]));
  let haRecria = 0, camposRecriaSinHa = false;
  if (campSelec) {
    const ha = Number(campoPorIdRec_[String(campSelec)]?.superficie_ha) || 0;
    if (ha > 0) haRecria = ha; else camposRecriaSinHa = true;
  } else {
    const campoIdsRecria_ = [...new Set(todosRodeosRecria.map(r => String(r.campo_id)).filter(Boolean))];
    campoIdsRecria_.forEach(cid => {
      const ha = Number(campoPorIdRec_[cid]?.superficie_ha) || 0;
      if (ha > 0) haRecria += ha; else camposRecriaSinHa = true;
    });
  }
  { const h333 = haActividad333_(campSelecCampanaRec, 'recria', campSelec); if (h333.cargado) { haRecria = h333.ha; camposRecriaSinHa = false; } else if ((S.cache.superficie_actividad || []).length) { haRecria = 0; camposRecriaSinHa = true; } } // v333
  const margenPorHaRecria = haRecria > 0 ? margen / haRecria : null;

  // Cabezas de EI (saldos iniciales) y EF (stock final) — para el Reporte Directorio.
  const eiCabRecria = movs
    .filter(m => m.tipo==='Saldo inicial' && todosRodeosRecriaIds.has(String(m.rodeo_destino_id)))
    .reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  const efCabRecria = stockDetalleRec_.reduce((s,r) => s+(Number(r.stock)||0), 0);

  const clasRec = clasificarTrasladosActividad_(todosRodeosRecriaIds, movs);
  const ventasCabRecria = ventas.reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  const mortCabRecria = mortandad.filter(m => todosRodeosRecriaIds.has(String(m.rodeo_id))).reduce((s,m) => s + (Number(m.cantidad)||1), 0);

  // Guardar resultados para Resultados Económicos — SIEMPRE EN ARS (ver
  // comentario en totalIngresosARS más arriba).
  S._resultRecria = {
    ing: totalIngresosARS, eg: totalEgresosARS, margen: margenARS,
    ingUSD: totalIngresosUSD, egUSD: totalEgresosUSD, margenUSD,
    ingVentas: ingVentasARS, ingCesEng: ingCesionEngARS, ingReposicionACria: ingReposicionACriaARS, ef: stockValRecriaARS,
    ei: egEIARS, egCesionCria: egCesionCriaARS, egCompraExt: egCompraExternaARS, egAlim: egAlimARS, egVet: egVetARS, egSueldos: egSueldosARS, egHonVet: egSueldosARS_hv,
    eiCab: eiCabRecria, efCab: efCabRecria, nacCab: 0, nacImp: 0,
    comprasCab: clasRec.compras, cesRecCab: clasRec.cesionesRecibidas, cesEnvCab: clasRec.cesionesEnviadas,
    ventasCab: ventasCabRecria, mortCab: mortCabRecria,
  };
  const mc = margen>=0?'var(--green)':'var(--red)';
  const mb = margen>=0?'var(--green-bg)':'rgba(220,50,50,0.08)';

  // KPIs producción
  const pesadas = (S.cache.pesadas||[]).filter(p=>rodeosIdsFilt.has(String(p.rodeo_id)));
  let kgGanadoTotal = 0, cabezasConPesada = 0;
  rodeosIdsFilt.forEach(rid=>{
    const pesR = pesadas.filter(p=>String(p.rodeo_id)===String(rid)).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
    if (pesR.length>=2) {
      const cab = Number(pesR[pesR.length-1].cantidad)||0;
      kgGanadoTotal += cab*((Number(pesR[pesR.length-1].peso_prom_kg)||0)-(Number(pesR[0].peso_prom_kg)||0));
      cabezasConPesada += cab;
    }
  });
  const costoPorKg  = kgGanadoTotal>0 ? totalEgresos/kgGanadoTotal : null;
  const margenPorKg = kgGanadoTotal>0 ? margen/kgGanadoTotal : null;

  // ── MARGEN BRUTO RECRÍA — POR CAMPAÑA (arriba, mismo lugar/formato que
  // antes tenía el panel histórico) ────────────────────────────────────────
  // Mismo esquema que Cría: Ingresos = Ventas + Cesión a Terminación + EF
  // valorizado. Egresos = EI valorizado + Cesión desde Cría + Alimentación +
  // Veterinaria + Sueldos. OJO: esto NO reemplaza el cálculo de arriba
  // (ingVentas, egEI, egCesionCria, egSueldos, totalIngresosARS, etc.) — ese
  // sigue calculándose igual que siempre porque alimenta S._resultRecria,
  // que lee el reporte consolidado "Margen Bruto Ganadero" (acumulado a la
  // fecha de corte, no por campaña). Acá solo se reemplaza qué se MUESTRA en
  // este dashboard por el desglose por campaña.
  const fechaValorEFRec = !esCampanaActivaRecria && campSelecCampanaObjRec && campSelecCampanaObjRec.fecha_fin
    ? campSelecCampanaObjRec.fecha_fin : corteRecria;
  const rodeosRecCampanaArr = rodeosAll.filter(r => normAct_(r.actividad)==='recria' && (!campSelec || String(r.campo_id)===String(campSelec)));

  // 1. Ventas — reusa ventasCampanaRec, ya scopeado por campaña.
  let ingVentasCampanaRec = 0;
  ventasCampanaRec.forEach(v => {
    const imp = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
    ingVentasCampanaRec += convertirAMoneda_(imp, v.fecha_salida, moneda);
  });

  // 2. Cesión a Terminación — Egresos Recría con destino Engorde, scopeados
  // por campaña (mismo cálculo de 3 niveles que ya usa el panel viejo).
  const egresosCampanaRec = (S.cache.egresos_recria||[]).filter(e =>
    (!esCampanaActivaRecria || (e.fecha||'') <= corteRecria) &&
    campanaEfectiva_(e.fecha, e.campana_id) === String(campSelecCampanaRec) &&
    rodeosRecCampanaSet.has(String(e.rodeo_id))
  );
  let ingCesionEngCampanaRec = 0;
  egresosCampanaRec.filter(e=>e.destino==='Engorde').forEach(e=>{
    const cant=Number(e.cant_animales)||0;
    let peso=Number(e.peso_prom_kg)||0;
    const precioKg=Number(e.precio_kg_cesion)||0;
    const precioCabeza=Number(e.precio_cabeza_cesion)||0;
    let imp=0;
    if (precioCabeza>0) {
      imp = cant*precioCabeza;
    } else if (precioKg&&peso) {
      imp = cant*peso*precioKg;
    } else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      imp = cant*peso*precioKg;
    } else {
      const origen = rodeosAllMap[String(e.rodeo_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      imp = valorizarRodeo_(origen||{categoria:'novillito'}, cant, peso);
    }
    ingCesionEngCampanaRec += convertirAMoneda_(imp, e.fecha, moneda);
  });

  // 2b. Reposición a Cría — el espejo de "Cesión desde Cría": acá el animal
  // viaja al revés (Recría → Cría), típicamente vaquillonas que se inseminan
  // y vuelven al plantel de cría. Es un INGRESO para Recría (el animal sale,
  // "se cobra" lo mismo que le va a costar a Cría recibirlo) — simétrico al
  // egreso "Cesiones (Reposición de Vientres)" que se agregó del lado de
  // Cría. Se identifica por ACTIVIDAD de los rodeos (no por el tag
  // [erid:...], porque no todos los traslados de este tipo lo tienen).
  const reposicionACriaCampanaRec = movsCampanaRec.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap[String(m.rodeo_origen_id)];
    const de = rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='recria'&&de&&normAct_(de.actividad)==='cria'&&rodeosRecCampanaSet.has(String(m.rodeo_origen_id));
  });
  let ingReposicionACriaCampanaRec = 0;
  reposicionACriaCampanaRec.forEach(m=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let total=0, pesoUsado=peso;
    if (precioCabeza>0) { total=cant*precioCabeza; }
    else if (precioKg&&peso) { total=cant*peso*precioKg; }
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=cant*pesoUsado*precioKg;
    } else {
      const or=rodeosAllMap[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=valorizarRodeo_(or||{categoria:'vaquillona'},cant,pesoUsado);
    }
    ingReposicionACriaCampanaRec += convertirAMoneda_(total, m.fecha, moneda);
  });

  // 3. EF valorizado — usa el stock por rodeo ya calculado (stockPorRodeoCampanaRec,
  // cabezas), valorizado a fechaValorEFRec. Se guarda el detalle por rodeo
  // para la tabla de abajo.
  let stockValRecriaCampanaARS = 0;
  const efDetalleCampanaRec = [];
  rodeosRecCampanaArr.forEach(r=>{
    const stock = Math.max(0, stockPorRodeoCampanaRec[String(r.rodeo_id)]||0);
    if (!stock) return;
    const val = valorizarRodeoAFecha_(r, stock, fechaValorEFRec);
    stockValRecriaCampanaARS += val;
    const pesoP = ultimaPesadaACorte_(r.rodeo_id, fechaValorEFRec) || pesoIngresoRodeoAFecha_(r.rodeo_id, fechaValorEFRec).peso;
    efDetalleCampanaRec.push({ rodeo: r, stock, pesoP, metodo: metodoValorizacionAFecha_(r, fechaValorEFRec), valConv: convertirAMoneda_(val, fechaValorEFRec, moneda) });
  });
  const stockValRecriaCampana = convertirAMoneda_(stockValRecriaCampanaARS, fechaValorEFRec, moneda);

  const totalIngresosCampanaRec = ingVentasCampanaRec + ingCesionEngCampanaRec + ingReposicionACriaCampanaRec + stockValRecriaCampana;

  // 4. EI valorizado — heredado de la campaña anterior a SU fecha_fin (fija),
  // + saldos propios de esta campaña, cada uno a su propia fecha. Mismo
  // desglose que usa Cría (eiHeredadoARS + saldosIniciales), guardado acá
  // también para la tabla de detalle de abajo.
  const campAnteriorObjRec = campanaAnteriorA_(campSelecCampanaRec);
  const heredadoStockPorRodeoRec = campAnteriorObjRec ? efRecriaCampanaStockPorRodeo_(campAnteriorObjRec.campana_id) : {};
  const propiosEIRec = eiRecriaCampana_(campSelecCampanaRec).propios;
  const eiHeredadoDetalleRec = [];
  let eiHeredadoARSRec = 0;
  if (campAnteriorObjRec) {
    rodeosRecCampanaArr.forEach(r => {
      const cant = heredadoStockPorRodeoRec[String(r.rodeo_id)]||0;
      if (!cant) return;
      const val = valorizarRodeoAFecha_(r, cant, campAnteriorObjRec.fecha_fin);
      eiHeredadoARSRec += val;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, campAnteriorObjRec.fecha_fin) || pesoIngresoRodeoAFecha_(r.rodeo_id, campAnteriorObjRec.fecha_fin).peso;
      eiHeredadoDetalleRec.push({ rodeo: r, cant, pesoP, metodo: metodoValorizacionAFecha_(r, campAnteriorObjRec.fecha_fin), valConv: convertirAMoneda_(val, campAnteriorObjRec.fecha_fin, moneda) });
    });
  }
  const totalEICampanaRec = convertirAMoneda_(eiHeredadoARSRec, campAnteriorObjRec ? campAnteriorObjRec.fecha_fin : corteRecria, moneda)
    + propiosEIRec.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);

  // 5. Cesión desde Cría (egreso) — mismo cálculo de 3 niveles que el panel
  // viejo, sobre movsCampanaRec (ya scopeado por campaña).
  let egCesionCriaCampanaRec = 0;
  movsCampanaRec.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosAllMap[String(m.rodeo_origen_id)];
    const de = rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&rodeosRecCampanaSet.has(String(m.rodeo_destino_id));
  }).forEach(m=>{
    const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
    const precioCabeza=Number(m.precio_cabeza)||0;
    const precioKg=Number(m.precio_kg)||0;
    let total=0, pesoUsado=peso;
    if (precioCabeza>0) { total=cant*precioCabeza; }
    else if (precioKg&&peso) { total=cant*peso*precioKg; }
    else if (precioKg&&!peso) {
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=cant*pesoUsado*precioKg;
    } else {
      const or=rodeosAllMap[String(m.rodeo_origen_id)];
      const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
      total=valorizarRodeo_(or||{},cant,pesoUsado);
    }
    egCesionCriaCampanaRec += convertirAMoneda_(total, m.fecha, moneda);
  });

  // 6. Alimentación y Veterinaria — Consumos Insumos scopeados por campaña.
  const consumosCampanaRec = (S.cache.consumos_insumos||[]).filter(c =>
    (!esCampanaActivaRecria || (c.fecha||'') <= corteRecria) &&
    campanaEfectiva_(c.fecha, c.campana_id) === String(campSelecCampanaRec) &&
    rodeosRecCampanaSet.has(String(c.rodeo_id))
  );
  let egAlimCampanaRec = 0, egVetCampanaRec = 0;
  const detalleAlimCampanaRec = [], detalleVetCampanaRec = [];
  consumosCampanaRec.forEach(c=>{
    const prod = productos.find(p=>String(p.producto_id)===String(c.producto_id));
    const costoARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
    const costo = convertirAMoneda_(costoARS, c.fecha, moneda);
    const fila = { fecha: c.fecha, prod: prod?.nombre||'—', rodeo: rodeoNombre(c.rodeo_id), cant: Number(c.cantidad)||0, costo };
    if (ciEsVet_(prod)) { egVetCampanaRec += costo; detalleVetCampanaRec.push(fila); } // v310 -- mismo criterio que la pantalla de Costos
    else { egAlimCampanaRec += costo; detalleAlimCampanaRec.push(fila); }
  });

  // 7. Sueldos — acotados por el rango REAL de la campaña (piso Y techo).
  const fechaDesdeSueldosRec = campSelecCampanaObjRec && campSelecCampanaObjRec.fecha_inicio ? campSelecCampanaObjRec.fecha_inicio : '0000-01-01';
  const egSueldosCampanaRec = sueldoTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosRec.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValorEFRec.slice(0,7)
  , moneda);
  const egSueldosCampanaRec_hv = honorariosTotalActividad_('recria', s =>
    (!campSelec || String(s.campo_id) === String(campSelec)) &&
    String(s.periodo).slice(0,7) >= fechaDesdeSueldosRec.slice(0,7) &&
    String(s.periodo).slice(0,7) <= fechaValorEFRec.slice(0,7)
  , moneda); // v275

  const totalEgresosCampanaRec = totalEICampanaRec + egCesionCriaCampanaRec + egAlimCampanaRec + egVetCampanaRec + egSueldosCampanaRec + egSueldosCampanaRec_hv;
  const margenCampanaRec = totalIngresosCampanaRec - totalEgresosCampanaRec;

  // Todo este bloque (Campaña, Ingresos/Egresos, Margen, EF, EI, KPIs,
  // Conciliación) es el "resumen" del Dashboard — en Costos no se repite,
  // ahí va solo el detalle línea por línea. Nada de lo calculado más arriba
  // se recalcula acá (S._resultRecria ya quedó asignado antes), así que
  // saltear este bloque en Costos no afecta ningún total.
  // v310 -- Costos de Recría = pantalla de Alimentación y Veterinaria (la misma de Cría),
  // con la campaña, el campo y la fecha de corte de este Dashboard y los mismos rodeos.
  if (page === 'recria_dashboard_costos') {
    return h + buildCostosInsumos301_({ campSelec: campSelecCampanaRec, campSelecObj: campSelecCampanaObjRec, esActiva: esCampanaActivaRecria, corte: corteRecria, campoSel: campSelec, moneda, actFija: 'recria', rodeosSet: rodeosRecCampanaSet });
  }
  // v310 -- Dashboard de Recría como el de Cría (Crist, 05/12/2026): cada línea de
  // Ingresos/Egresos se toca; EF, EI, cesiones, reposición y ventas abren su detalle
  // abajo (plegable); Alimentación y Veterinaria abren su pantalla; Sueldos y
  // Honorarios, la pantalla Sueldos. Se sacaron el diagnóstico, la conciliación de
  // cabezas, el KPI de sueldos y los resúmenes por producto (están en Costos).
  h += `<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Campaña: <strong>${campSelecCampanaObjRec?campSelecCampanaObjRec.nombre:'—'}</strong>${esCampanaActivaRecria?' (activa — EF a la fecha de corte)':' (cerrada — EF fijo al '+fd(campSelecCampanaObjRec?.fecha_fin)+')'}</div>`;
  // v310 -- cesiones recibidas de Cría (para el texto de la línea y el detalle de abajo)
  const cesRecCria310 = movsCampanaRec.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or=rodeosAllMap[String(m.rodeo_origen_id)];
    const de=rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&rodeosRecCampanaSet.has(String(m.rodeo_destino_id));
  });
  const nEnvTerm310 = egresosCampanaRec.filter(e=>e.destino==='Engorde').length;
  const efCab310 = efDetalleCampanaRec.reduce((s,r)=>s+r.stock,0);
  const eiCab310 = eiHeredadoDetalleRec.reduce((s,r)=>s+r.cant,0) + propiosEIRec.reduce((s,m)=>s+(Number(m.cantidad)||0),0);
  // v310 -- resumen de ventas por categoría (va adentro del detalle de Ventas, como Cría)
  let resumenVentasCatRc310_ = '';
  if (ventasCampanaRec.length) {
    const porCatRc = {};
    ventasCampanaRec.forEach(v => {
      const cat = rodeosAllMap[String(v.rodeo_id)]?.categoria || 'sin categoría';
      const total = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || Number(v.cant_animales))) || 0;
      if (!porCatRc[cat]) porCatRc[cat] = { cant: 0, cab: 0, kg: 0, total: 0 };
      porCatRc[cat].cant += 1; porCatRc[cat].cab += Number(v.cant_animales) || 0;
      porCatRc[cat].kg += Number(v.peso_campo_kg) || 0; porCatRc[cat].total += convertirAMoneda_(total, v.fecha_salida, moneda);
    });
    const tC = Object.values(porCatRc).reduce((a, d) => ({ cant: a.cant + d.cant, cab: a.cab + d.cab, kg: a.kg + d.kg, total: a.total + d.total }), { cant: 0, cab: 0, kg: 0, total: 0 });
    resumenVentasCatRc310_ = `<div class="tw"><table class="dt"><thead><tr><th>Categoría</th><th class="tc">Ventas</th><th class="tc">Cab.</th><th class="tr">Kg campo</th><th class="tr">Total</th></tr></thead><tbody>` +
      Object.keys(porCatRc).sort().map(cat => { const d = porCatRc[cat]; return `<tr><td><strong>${cat.charAt(0).toUpperCase() + cat.slice(1)}</strong></td><td class="tc">${fn(d.cant)}</td><td class="tc">${fn(d.cab)}</td><td class="tr">${d.kg ? fn(d.kg) + ' kg' : '—'}</td><td class="tr"><strong>${fnMoneda_(d.total, moneda)}</strong></td></tr>`; }).join('') +
      `<tr style="background:var(--bg2);font-weight:800"><td class="tr">TOTAL</td><td class="tc">${fn(tC.cant)}</td><td class="tc">${fn(tC.cab)}</td><td class="tr">${tC.kg ? fn(tC.kg) + ' kg' : '—'}</td><td class="tr">${fnMoneda_(tC.total, moneda)}</td></tr>` +
      `</tbody></table></div>`;
  }
  h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
    <!-- INGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--green-text)">📈 Ingresos — Campaña ${campSelecCampanaObjRec?campSelecCampanaObjRec.nombre:''}${campSelec?' · '+campoNombre(campSelec):''}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('rc-ventas')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">💵 Ventas directas</div>
            <div style="font-size:11px;color:var(--text3)">${ventasCampanaRec.length} venta${ventasCampanaRec.length===1?'':'s'} · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(ingVentasCampanaRec,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('rc-cesenv')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">➡ Cesión a Terminación</div>
            <div style="font-size:11px;color:var(--text3)">${nEnvTerm310} egreso${nEnvTerm310===1?'':'s'} a Terminación · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(ingCesionEngCampanaRec,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('rc-repos')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🐮 Reposición a Cría</div>
            <div style="font-size:11px;color:var(--text3)">${reposicionACriaCampanaRec.length} traslado${reposicionACriaCampanaRec.length===1?'':'s'} a rodeos de Cría · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${ingReposicionACriaCampanaRec>0?fnMoneda_(ingReposicionACriaCampanaRec,moneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;" class="dash-linea" onclick="dashAbrirDetalle_('rc-ef')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">📦 Existencia Final (EF)</div>
            <div style="font-size:11px;color:var(--text3)">${efDetalleCampanaRec.length} rodeos · ${fn(efCab310)} cab. · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--green)">${fnMoneda_(stockValRecriaCampana,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--green-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL INGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--green)">${fnMoneda_(totalIngresosCampanaRec,moneda)}</div>
        </div>
      </div>
    </div>
    <!-- EGRESOS -->
    <div class="panel" style="margin-bottom:0">
      <div class="panel-title" style="color:var(--clay-text)">📉 Egresos — Campaña ${campSelecCampanaObjRec?campSelecCampanaObjRec.nombre:''}${campSelec?' · '+campoNombre(campSelec):''}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('rc-ei')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">📦 Existencia Inicial (EI)</div>
            <div style="font-size:11px;color:var(--text3)">${fn(eiCab310)} cab. · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(totalEICampanaRec,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="dashAbrirDetalle_('rc-cesrec')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">⬅ Cesión desde Cría</div>
            <div style="font-size:11px;color:var(--text3)">${cesRecCria310.length} traslado${cesRecCria310.length===1?'':'s'} desde Cría · ver detalle ▾</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(egCesionCriaCampanaRec,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="rcIrCostos310_('Alimentación')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🌿 Alimentación</div>
            <div style="font-size:11px;color:var(--text3)">${detalleAlimCampanaRec.length} consumos · abrir pantalla ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${egAlimCampanaRec>0?fnMoneda_(egAlimCampanaRec,moneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="rcIrCostos310_('Veterinaria')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">💉 Veterinaria</div>
            <div style="font-size:11px;color:var(--text3)">${detalleVetCampanaRec.length} consumos · abrir pantalla ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${egVetCampanaRec>0?fnMoneda_(egVetCampanaRec,moneda):'—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)" class="dash-linea" onclick="S._sdTab='sueldos';goto('sueldos')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">👷 Sueldos</div>
            <div style="font-size:11px;color:var(--text3)">sueldos de ${fdMes301_(fechaDesdeSueldosRec)} a ${fdMes301_(fechaValorEFRec)} × % Recría de cada campo · abrir Sueldos ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(egSueldosCampanaRec,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;" class="dash-linea" onclick="S._sdTab='honorarios';goto('sueldos')" title="Ver el detalle">
          <div>
            <div style="font-weight:600">🩺 Honorarios veterinarios</div>
            <div style="font-size:11px;color:var(--text3)">facturas del veterinario, parte de Recría · abrir Sueldos ↗</div>
          </div>
          <div style="font-size:18px;font-weight:700;color:var(--clay)">${fnMoneda_(egSueldosCampanaRec_hv,moneda)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--clay-bg);border-radius:8px;margin-top:4px">
          <div style="font-weight:700;font-size:14px">TOTAL EGRESOS</div>
          <div style="font-size:28px;font-weight:800;color:var(--clay)">${fnMoneda_(totalEgresosCampanaRec,moneda)}</div>
        </div>
      </div>
    </div>
  </div>`;
  // Margen
  h += `<div class="panel" style="background:${margenCampanaRec>=0?'var(--green-bg)':'rgba(220,50,50,0.08)'};border:2px solid ${margenCampanaRec>=0?'var(--green)':'var(--red)'};margin-bottom:16px">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <div>
        <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${margenCampanaRec>=0?'var(--green)':'var(--red)'}">Margen bruto Recría — ${campSelecCampanaObjRec?campSelecCampanaObjRec.nombre:''}</div>
      </div>
      <div style="font-size:32px;font-weight:800;color:${margenCampanaRec>=0?'var(--green)':'var(--red)'}">${margenCampanaRec>=0?'':'-'}${fnMoneda_(Math.abs(margenCampanaRec),moneda)}</div>
    </div>
  </div>`;
  // v328 -- productivo + tenencia (Crist, 07/12/2026)
  try {
    const t333 = tenencia328_(heredadoStockPorRodeoRec, rodeosRecCampanaArr, campAnteriorObjRec ? campAnteriorObjRec.fecha_fin : null, propiosEIRec, fechaValorEFRec, moneda);
    h += htmlTenencia328_(margenCampanaRec, t333, moneda, 'Recría');
    S._ten333R = t333.ten;
  } catch (e) { console.warn('tenencia Recría', e); }

  // v311 -- KILOS PRODUCIDOS EN LA CAMPAÑA (Crist, 05/12/2026: "hacelo por campaña").
  // Balance de kilos: lo que salió (ventas, cesiones a Terminación, reposición a
  // Cría) + lo que quedó (EF) − lo que había (EI) − lo que entró (cesiones de Cría).
  // Los traslados entre rodeos de Recría no cuentan (quedan adentro). Los muertos
  // no suman kilos. Peso de cada línea: el cargado; si falta, la última pesada del
  // rodeo a esa fecha. Lo que no tiene ningún peso se avisa y no suma.
  const kgRc311 = { ef: 0, ventas: 0, cesEnv: 0, repos: 0, ei: 0, cesRec: 0, faltan: [] };
  const pesoMov311_ = (m, rodeoPesada) => Number(m.peso_prom_kg) || ultimaPesadaACorte_(rodeoPesada, m.fecha || '9999-12-31');
  efDetalleCampanaRec.forEach(r => { if (r.pesoP) kgRc311.ef += r.stock * r.pesoP; else kgRc311.faltan.push('EF ' + r.rodeo.nombre + ' (' + fn(r.stock) + ' cab.)'); });
  eiHeredadoDetalleRec.forEach(r => { if (r.pesoP) kgRc311.ei += r.cant * r.pesoP; else kgRc311.faltan.push('EI ' + r.rodeo.nombre + ' (' + fn(r.cant) + ' cab.)'); });
  propiosEIRec.forEach(m => { const pz = pesoMov311_(m, m.rodeo_destino_id); const c = Number(m.cantidad) || 0; if (pz) kgRc311.ei += c * pz; else kgRc311.faltan.push('Saldo inicial ' + rodeoNombre(m.rodeo_destino_id) + ' ' + fd(m.fecha) + ' (' + fn(c) + ' cab.)'); });
  ventasCampanaRec.forEach(v => { const kg = Number(v.peso_campo_kg) || 0; if (kg) kgRc311.ventas += kg; else kgRc311.faltan.push('Venta ' + rodeoNombre(v.rodeo_id) + ' ' + fd(v.fecha_salida) + ' (' + fn(v.cant_animales) + ' cab.)'); });
  egresosCampanaRec.filter(e => e.destino === 'Engorde').forEach(e => { const c = Number(e.cant_animales) || 0, pz = Number(e.peso_prom_kg) || 0; if (pz) kgRc311.cesEnv += c * pz; else kgRc311.faltan.push('Cesión a Terminación ' + rodeoNombre(e.rodeo_id) + ' ' + fd(e.fecha) + ' (' + fn(c) + ' cab.)'); });
  reposicionACriaCampanaRec.forEach(m => { const c = Number(m.cantidad) || 0, pz = pesoMov311_(m, m.rodeo_origen_id); if (pz) kgRc311.repos += c * pz; else kgRc311.faltan.push('Reposición ' + rodeoNombre(m.rodeo_origen_id) + ' ' + fd(m.fecha) + ' (' + fn(c) + ' cab.)'); });
  cesRecCria310.forEach(m => { const c = Number(m.cantidad) || 0, pz = pesoMov311_(m, m.rodeo_origen_id); if (pz) kgRc311.cesRec += c * pz; else kgRc311.faltan.push('Cesión de Cría ' + rodeoNombre(m.rodeo_destino_id) + ' ' + fd(m.fecha) + ' (' + fn(c) + ' cab.)'); });
  const kgProdRc311 = kgRc311.ventas + kgRc311.cesEnv + kgRc311.repos + kgRc311.ef - kgRc311.ei - kgRc311.cesRec;
  // Costo por kg = solo los costos de producción de la campaña (alimentación, veterinaria,
  // sueldos y honorarios); la hacienda (EI y cesiones recibidas) ya está restada en los kilos.
  const costoProdRc311 = egAlimCampanaRec + egVetCampanaRec + egSueldosCampanaRec + egSueldosCampanaRec_hv;
  const costoKgRc311 = kgProdRc311 > 0 ? costoProdRc311 / kgProdRc311 : null;
  const margenKgRc311 = kgProdRc311 > 0 ? margenCampanaRec / kgProdRc311 : null;
  const cabPromRc311 = (efCab310 + eiCab310) / 2;
  try { S._kgProd320 = S._kgProd320 || {}; S._kgProd320['recria|' + (campSelecCampanaObjRec ? campSelecCampanaObjRec.nombre : '') + '|' + corteRecria] = kgProdRc311; } catch (e) {} // v320 -- para Costos del Margen Bruto
  const kgHaRc311 = haRecria > 0 ? kgProdRc311 / haRecria : null;
  let porHa333R = ''; try { porHa333R = htmlPorHa333_({ act: 'recria', campanaId: campSelecCampanaRec, campoId: campSelec, corte: corteRecria, margen: margenCampanaRec, ten: S._ten333R, costo: costoProdRc311, kg: kgProdRc311, moneda, rodeos: rodeosRecCampanaArr }); } catch (e) { console.warn('por ha Recría', e); } // v333
  // v310 -- margen por ha de la CAMPAÑA elegida y en la moneda elegida (antes usaba el margen histórico en $)
  const margenPorHaRc310 = haRecria > 0 ? margenCampanaRec / haRecria : null;
  const mcRc310 = margenCampanaRec >= 0 ? 'var(--green)' : 'var(--red)';
  if (margenPorHaRc310 !== null || camposRecriaSinHa) {
    h += `<div class="panel" style="background:var(--bg2);margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text2)">Margen Bruto / ha — Recría</div>
          <div style="font-size:11px;color:var(--text3);margin-top:3px">${campSelec?campoNombre(campSelec):'Todos los campos con Recría'} · ${fn(haRecria,0)} ha${camposRecriaSinHa?' · ⚠ hay campos sin hectáreas cargadas, no entran en la suma':''}</div>
        </div>
        <div style="font-size:24px;font-weight:800;color:${mcRc310}">${margenPorHaRc310!==null?(margenPorHaRc310>=0?'':'-')+fnMoneda_(Math.abs(margenPorHaRc310),moneda):'—'}</div>
      </div>
    </div>`;
  }
  h += `<div class="panel">
    <div class="panel-title">📊 Producción de la campaña ${campSelecCampanaObjRec?campSelecCampanaObjRec.nombre:''}</div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-icon">⚖</div><div class="kpi-label">Kg producidos</div><div class="kpi-val">${fn(Math.round(kgProdRc311))} kg</div><div class="kpi-sub">${cabPromRc311>0?fn(kgProdRc311/cabPromRc311,0)+' kg por cab. promedio':''}</div></div>
      ${kgHaRc311!==null?`<div class="kpi"><div class="kpi-icon">🌾</div><div class="kpi-label">Kg producidos / ha</div><div class="kpi-val">${fn(kgHaRc311,0)} kg</div></div>`:''}
      ${costoKgRc311!==null?`<div class="kpi"><div class="kpi-icon">💲</div><div class="kpi-label">Costo / kg producido</div><div class="kpi-val">${fnMoneda_(costoKgRc311,moneda)}</div><div class="kpi-sub">alimentación + veterinaria + sueldos + honorarios</div></div>`:''}
      ${margenKgRc311!==null?`<div class="kpi"><div class="kpi-icon">${margenKgRc311>=0?'📈':'📉'}</div><div class="kpi-label">Margen / kg producido</div><div class="kpi-val ${margenKgRc311>=0?'kpi-pos':'kpi-neg'}">${fnMoneda_(margenKgRc311,moneda)}</div></div>`:''}
    </div>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:var(--text2)">▸ Cómo se calculan los kilos${kgRc311.faltan.length?` <span style="color:var(--red);font-weight:600">· ⚠ ${kgRc311.faltan.length} sin peso (no suman)</span>`:''}</summary>
      <div class="tw" style="margin-top:6px"><table class="dt"><tbody>
        <tr><td>+ Ventas (kg campo)</td><td class="tr">${fn(Math.round(kgRc311.ventas))} kg</td></tr>
        <tr><td>+ Cesiones a Terminación</td><td class="tr">${fn(Math.round(kgRc311.cesEnv))} kg</td></tr>
        <tr><td>+ Reposición a Cría</td><td class="tr">${fn(Math.round(kgRc311.repos))} kg</td></tr>
        <tr><td>+ Existencia final</td><td class="tr">${fn(Math.round(kgRc311.ef))} kg</td></tr>
        <tr><td>− Existencia inicial</td><td class="tr">${fn(Math.round(kgRc311.ei))} kg</td></tr>
        <tr><td>− Cesiones recibidas de Cría</td><td class="tr">${fn(Math.round(kgRc311.cesRec))} kg</td></tr>
        <tr style="background:var(--bg2);font-weight:800"><td>= Kg producidos</td><td class="tr">${fn(Math.round(kgProdRc311))} kg</td></tr>
      </tbody></table></div>
      <div style="font-size:11px;color:var(--text3);margin-top:4px">Peso de cada línea: el cargado; si falta, la última pesada del rodeo a esa fecha. Los muertos no suman kilos. Los traslados entre rodeos de Recría no cuentan.</div>
      ${kgRc311.faltan.length?`<div style="font-size:12px;color:var(--red);margin-top:6px">Sin peso: ${kgRc311.faltan.join(' · ')}</div>`:''}
    </details>
  </div>`;
  h += porHa333R; // v333

  // ── Detalle EF (Existencia Final valorizada) — por campaña ──────────────
  if (efDetalleCampanaRec.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-ef')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📦 Existencia Final (EF) — por rodeo · ${fn(efDetalleCampanaRec.reduce((s,r)=>s+r.stock,0))} cab. · ${fnMoneda_(stockValRecriaCampana,moneda)}</span></summary>
      <p class="helper-text">Valorizada al ${esCampanaActivaRecria?'precio vigente a la fecha de corte ('+fd(fechaValorEFRec)+')':'precio vigente al cierre de la campaña ('+fd(fechaValorEFRec)+')'}.</p>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Rodeo</th><th class="tc">Cantidad</th><th class="tr">Peso prom.</th><th class="tr">Método</th><th class="tr">Precio unit. ($/cab.)</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    efDetalleCampanaRec.forEach(r=>{
      const unit = r.stock ? r.valConv / r.stock : 0;
      h += `<tr><td><strong>${r.rodeo.nombre}</strong></td>
        <td class="tc">${fn(r.stock)}</td>
        <td class="tr">${r.pesoP?fn(r.pesoP)+' kg':'—'}</td>
        <td class="tr" style="font-size:11px;color:${r.metodo.startsWith('⚠')?'var(--gold-text,#a67c00)':'var(--text3)'}">${r.metodo}</td>
        <td class="tr">${fnMoneda_(unit,moneda)}</td>
        <td class="tr"><strong>${fnMoneda_(r.valConv,moneda)}</strong></td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td class="tr">TOTAL EF</td>
      <td class="tc">${fn(efDetalleCampanaRec.reduce((s,r)=>s+r.stock,0))} cab.</td><td class="tr"></td><td class="tr"></td><td class="tr"></td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(stockValRecriaCampana,moneda)}</td></tr>`;
    h += `</tbody></table></div></details>`; // v310
  }

  // ── Detalle EI (Existencia Inicial valorizada) — por campaña ────────────
  // Mismo criterio de dos tablas que ya usa Cría: heredado de la campaña
  // anterior (calculado, valorizado al cierre de esa campaña) + Saldos
  // Iniciales reales cargados directamente en esta campaña (si los hay),
  // cada uno valorizado a su propia fecha.
  if (eiHeredadoDetalleRec.length || propiosEIRec.length) {
    const totEICabRc310 = eiHeredadoDetalleRec.reduce((s,r)=>s+r.cant,0) + propiosEIRec.reduce((s,m)=>s+(Number(m.cantidad)||0),0);
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-ei')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>📦 Existencia Inicial (EI) — por rodeo · ${fn(totEICabRc310)} cab. · ${fnMoneda_(totalEICampanaRec,moneda)}</span></summary>`; // v310
    if (eiHeredadoDetalleRec.length) {
      h += `<p class="helper-text">Heredada del cierre de la campaña anterior (calculada, no es un Movimiento cargado) — valorizada al precio vigente al ${fd(campAnteriorObjRec.fecha_fin)}:</p>
      <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th class="tc">Cantidad</th><th class="tr">Peso prom.</th><th class="tr">Método</th><th class="tr">Precio unit. ($/cab.)</th><th class="tr">Total</th></tr></thead><tbody>`;
      eiHeredadoDetalleRec.forEach(r => {
        const unit = r.cant ? r.valConv / r.cant : 0;
        h += `<tr><td><strong>${r.rodeo.nombre}</strong></td><td class="tc">${fn(r.cant)}</td><td class="tr">${r.pesoP?fn(r.pesoP)+' kg':'—'}</td><td class="tr" style="font-size:11px;color:${r.metodo.startsWith('⚠')?'var(--gold-text,#a67c00)':'var(--text3)'}">${r.metodo}</td><td class="tr">${fnMoneda_(unit,moneda)}</td><td class="tr">${fnMoneda_(r.valConv,moneda)}</td></tr>`;
      });
      h += `<tr style="background:var(--bg2);font-weight:800"><td class="tr">TOTAL heredado</td>
        <td class="tc">${fn(eiHeredadoDetalleRec.reduce((s,r)=>s+r.cant,0))} cab.</td><td class="tr"></td><td class="tr"></td><td class="tr"></td>
        <td class="tr">${fnMoneda_(eiHeredadoDetalleRec.reduce((s,r)=>s+r.valConv,0),moneda)}</td></tr>`;
      h += `</tbody></table></div>`;
    }
    if (propiosEIRec.length) {
      h += `<p class="helper-text" style="margin-top:${eiHeredadoDetalleRec.length?'14px':'0'}">Saldos Iniciales cargados directamente en esta campaña:</p>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo</th><th class="tc">Cabezas</th><th class="tr">Precio</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
      let totPropiosCab = 0, totPropiosVal = 0;
      propiosEIRec.forEach(m => {
        const cant = Number(m.cantidad)||0;
        const { total, precioLabel } = valorMovimientoEntrada_(m);
        const totalConv = convertirAMoneda_(total, m.fecha, moneda);
        totPropiosCab += cant; totPropiosVal += totalConv;
        const rodeo = rodeosAllMap[String(m.rodeo_destino_id)];
        h += `<tr>
          <td>${fd(m.fecha)}</td>
          <td><strong>${rodeo?.nombre||'—'}</strong></td>
          <td class="tc">${fn(cant)}</td>
          <td class="tr">${precioLabel || '<span style="color:var(--clay-text);font-size:11px">⚠ sin precio</span>'}</td>
          <td class="tr"><strong>${total ? fnMoneda_(totalConv,moneda) : '—'}</strong></td>
        </tr>`;
      });
      h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2" class="tr">TOTAL Saldos Iniciales</td>
        <td class="tc">${fn(totPropiosCab)} cab.</td><td class="tr"></td>
        <td class="tr">${fnMoneda_(totPropiosVal,moneda)}</td></tr>`;
      h += `</tbody></table></div>`;
    }
    const totEICampanaCab = eiHeredadoDetalleRec.reduce((s,r)=>s+r.cant,0) + propiosEIRec.reduce((s,m)=>s+(Number(m.cantidad)||0),0);
    h += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-weight:800">
      <span>TOTAL EI — ${fn(totEICampanaCab)} cab.</span><span>${fnMoneda_(totalEICampanaRec,moneda)}</span>
    </div></details>`; // v310
  }

  // ── Detalle Cesiones recibidas de Cría — SCOPEADO POR CAMPAÑA (usa
  // movsCampanaRec, ya filtrado por campanaEfectiva_ === campaña elegida,
  // en vez de "movs" que solo filtraba por fecha de corte) ────────────────
  const cesRecCria = movsCampanaRec.filter(m=>{
    if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or=rodeosAllMap[String(m.rodeo_origen_id)];
    const de=rodeosAllMap[String(m.rodeo_destino_id)];
    return or&&(normAct_(or.actividad)==='cria'||normAct_(or.actividad)==='cria')&&de&&normAct_(de.actividad)==='recria'&&rodeosRecCampanaSet.has(String(m.rodeo_destino_id));
  });
  if (cesRecCria.length) {
    const pesadasAll = S.cache.pesadas||[];
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-cesrec')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>⬇ Cesiones recibidas de Cría · ${fn(cesRecCria.length)} · ${fnMoneda_(egCesionCriaCampanaRec,moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('cesiones_cria')">Corregir en Cesiones de Cría ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
        <th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">Precio</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    let totCesRec=0;
    cesRecCria.forEach(m=>{
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
      const precioCabeza=Number(m.precio_cabeza)||0;
      const precioKg=Number(m.precio_kg)||0;
      let pesoUsado=peso, total=0, esPorCabeza=precioCabeza>0;
      if (precioCabeza>0) { total=cant*precioCabeza; }
      else if (precioKg&&peso) { total=cant*peso*precioKg; }
      else if (precioKg&&!peso) {
        const pp=pesadasAll.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        total=cant*pesoUsado*precioKg;
      } else {
        const or=rodeosAllMap[String(m.rodeo_origen_id)];
        const pp=pesadasAll.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        total=valorizarRodeo_(or||{},cant,pesoUsado);
      }
      totCesRec+=convertirAMoneda_(total, m.fecha, moneda);
      const precioMostrar = precioCabeza || precioKg;
      h += `<tr${!precioMostrar?' style="background:rgba(200,150,40,0.06)"':''}>
        <td>${fd(m.fecha)}</td><td><strong>${rodeoNombre(m.rodeo_origen_id)}</strong></td><td>${rodeoNombre(m.rodeo_destino_id)}</td>
        <td class="tc">${fn(cant)}</td>
        <td class="tc">${pesoUsado?fn(pesoUsado)+' kg'+(peso?'':' <span style="font-size:10px;color:var(--text3)">(pesada)</span>'):'—'}</td>
        <td class="tr">${precioMostrar?'$ '+fn(precioMostrar)+(esPorCabeza?'/cab.':'/kg'):'<span style="color:var(--gold-text);font-size:11px">⚠ valor del mes</span>'}</td>
        <td class="tr"><strong>${fnMoneda_(convertirAMoneda_(total, m.fecha, moneda),moneda)}</strong></td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL cesiones recibidas</td>
      <td class="tr" style="color:var(--clay-text);font-size:15px">${fnMoneda_(totCesRec,moneda)}</td></tr>`;
    h += `</tbody></table></div></details>`; // v310
  }

  // ── Detalle Cesiones enviadas a Terminación — SCOPEADO POR CAMPAÑA ──────
  if (egresosCampanaRec.filter(e=>e.destino==='Engorde').length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-cesenv')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>⬆ Cesiones a Terminación · ${fn(egresosCampanaRec.filter(e=>e.destino==='Engorde').length)} · ${fnMoneda_(ingCesionEngCampanaRec,moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('cesiones_recria')">Corregir en Cesiones a Terminación ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
        <th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">$/kg</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    let totCesEnv=0;
    egresosCampanaRec.filter(e=>e.destino==='Engorde').forEach(e=>{
      const cant=Number(e.cant_animales)||0, peso=Number(e.peso_prom_kg)||0, precioKg=Number(e.precio_kg_cesion)||0;
      const total=cant*peso*precioKg;
      const totalConv = convertirAMoneda_(total, e.fecha, moneda);
      totCesEnv+=totalConv;
      h += `<tr${!precioKg?' style="background:rgba(200,150,40,0.06)"':''}>
        <td>${fd(e.fecha)}</td><td><strong>${rodeoNombre(e.rodeo_id)}</strong></td><td>${rodeoNombre(e.rodeo_destino_id)}</td>
        <td class="tc">${fn(cant)}</td>
        <td class="tc">${peso?fn(peso)+' kg':'—'}</td>
        <td class="tr">${precioKg?'$ '+fn(precioKg):'<span style="color:var(--gold-text);font-size:11px">⚠ sin precio</span>'}</td>
        <td class="tr"><strong>${total?fnMoneda_(totalConv,moneda):'—'}</strong></td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL cesiones enviadas</td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(totCesEnv,moneda)}</td></tr>`;
    h += `</tbody></table></div></details>`; // v310
  }

  // ── Detalle Reposición a Cría — SCOPEADO POR CAMPAÑA (espejo de "Cesiones
  // (Reposición de Vientres)" del lado de Cría) ────────────────────────────
  if (reposicionACriaCampanaRec.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-repos')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>🐮 Reposición a Cría · ${fn(reposicionACriaCampanaRec.length)} · ${fnMoneda_(ingReposicionACriaCampanaRec,moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('movimientos')">Corregir en Movimientos de Hacienda ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
        <th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">Precio</th><th class="tr">Total</th>
      </tr></thead><tbody>`;
    let totReposCampana = 0;
    reposicionACriaCampanaRec.forEach(m=>{
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
      const precioCabeza=Number(m.precio_cabeza)||0;
      const precioKg=Number(m.precio_kg)||0;
      let total=0, pesoUsado=peso, esPorCabeza=precioCabeza>0;
      if (precioCabeza>0) { total=cant*precioCabeza; }
      else if (precioKg&&peso) { total=cant*peso*precioKg; }
      else if (precioKg&&!peso) {
        const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        total=cant*pesoUsado*precioKg;
      } else {
        const or=rodeosAllMap[String(m.rodeo_origen_id)];
        const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        pesoUsado=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        total=valorizarRodeo_(or||{categoria:'vaquillona'},cant,pesoUsado);
      }
      const totalConv = convertirAMoneda_(total, m.fecha, moneda);
      totReposCampana += totalConv;
      const precioMostrar = precioCabeza || precioKg;
      h += `<tr${!precioMostrar?' style="background:rgba(200,150,40,0.06)"':''}>
        <td>${fd(m.fecha)}</td><td><strong>${rodeoNombre(m.rodeo_origen_id)}</strong></td><td>${rodeoNombre(m.rodeo_destino_id)}</td>
        <td class="tc">${fn(cant)}</td>
        <td class="tc">${pesoUsado?fn(pesoUsado)+' kg':'—'}</td>
        <td class="tr">${precioMostrar?'$ '+fn(precioMostrar)+(esPorCabeza?'/cab.':'/kg'):'<span style="color:var(--gold-text);font-size:11px">⚠ valor del mes</span>'}</td>
        <td class="tr"><strong>${fnMoneda_(totalConv,moneda)}</strong></td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL Reposición a Cría</td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(totReposCampana,moneda)}</td></tr>`;
    h += `</tbody></table></div></details>`; // v310
  }

  // ── Detalle Ventas — SCOPEADO POR CAMPAÑA ────────────────────────────────
  if (ventasCampanaRec.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('rc-ventas')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>💰 Ventas · ${fn(ventasCampanaRec.length)} ventas · ${fnMoneda_(ingVentasCampanaRec,moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px">✎ en cada venta para corregirla acá, o <a href="javascript:void(0)" onclick="goto('ventas')">ir a Ventas ↗</a></div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:4px 0">Resumen por categoría</div>${resumenVentasCatRc310_}
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:12px 0 4px">Venta por venta</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo</th><th class="tc">Cab.</th>
        <th class="tr">Kg campo</th><th class="tr">Precio pactado</th><th class="tr">Importe liq.</th><th class="tr">Precio ($/cab.)</th><th class="tr">Total</th><th></th>
      </tr></thead><tbody>`;
    let totVent=0;
    ventasCampanaRec.slice().sort((a,b)=>String(a.fecha_salida||'').localeCompare(String(b.fecha_salida||''))).forEach(v=>{
      const cant=Number(v.cant_animales)||0, kg=Number(v.peso_campo_kg)||0;
      const pPact=Number(v.precio_pactado)||0, imLiq=Number(v.importe_liq)||0;
      const total=imLiq||(pPact*kg)||0;
      const totalConv = convertirAMoneda_(total, v.fecha_salida, moneda);
      const imLiqConv = convertirAMoneda_(imLiq, v.fecha_salida, moneda);
      const precioCab = cant ? totalConv / cant : 0;
      totVent+=totalConv;
      h += `<tr${!imLiq?' style="background:rgba(200,150,40,0.04)"':''}>
        <td>${fd(v.fecha_salida)}</td><td><strong>${rodeoNombre(v.rodeo_id)}</strong></td>
        <td class="tc">${fn(cant)}</td>
        <td class="tr">${kg?fn(kg)+' kg':'—'}</td>
        <td class="tr">${pPact?'$ '+fn(pPact)+'/kg':'—'}</td>
        <td class="tr">${imLiq?fnMoneda_(imLiqConv,moneda):'<span style="color:var(--gold-text);font-size:11px">pendiente</span>'}</td>
        <td class="tr">${precioCab?fnMoneda_(precioCab,moneda):'—'}</td>
        <td class="tr"><strong>${total?fnMoneda_(totalConv,moneda):'—'}</strong></td>
        <td class="tc"><button class="btn btn-ghost btn-sm" title="Editar esta venta" onclick="openEditModal('ventas','venta_id','${v.venta_id}')">✎</button></td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL ventas</td><td class="tr"></td>
      <td class="tr" style="color:var(--green-text);font-size:15px">${fnMoneda_(totVent,moneda)}</td><td></td></tr>`;
    h += `</tbody></table></div></details>`; // v310
  }

  // v310 -- mortandad de la campaña elegida (antes: toda la historia hasta la fecha de corte)
  const mortRc310 = mortandadCampanaRec.reduce((s, m) => s + (Number(m.cantidad) || 1), 0);
  if (mortRc310 > 0) {
    const porRodRc = {};
    mortandadCampanaRec.forEach(m => { const k = rodeoNombre(m.rodeo_id); porRodRc[k] = (porRodRc[k] || 0) + (Number(m.cantidad) || 1); });
    h += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 16px;background:var(--bg2);border-radius:8px;margin-bottom:16px;flex-wrap:wrap;gap:8px">
      <div style="font-size:13px;color:var(--text2)">💀 <strong>${fn(mortRc310)}</strong> muerte${mortRc310===1?'':'s'} en Recría
        <span style="font-size:12px;color:var(--text3)">(${Object.entries(porRodRc).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+fn(v)).join(' · ')})</span>
        <span style="font-size:11px;color:var(--text3);margin-left:6px">— ya restadas del stock al cierre</span>
      </div>
      <button class="btn btn-ghost btn-sm" onclick="goto('mortandad')">☠ Ver en Mortandad</button>
    </div>`;
  }

  return h;
}

function attachRecriaDashboardEvents() {
  // Filtros usan onchange inline
}

function buildCesionesCria() {
  const rodeos    = (S.catalogs && S.catalogs.rodeos) || [];
  const campos    = (S.catalogs && S.catalogs.campos) || [];
  const movs      = S.cache.movimientos || [];
  const pesadas   = S.cache.pesadas || [];
  const rodeosPorId = Object.fromEntries(rodeos.map(r=>[String(r.rodeo_id),r]));

  // Rodeos de Cría categoria ternero/ternera como origen
  const rodeosCria = rodeos.filter(r=>normAct_(r.actividad)==='cria'&&(r.activo===true||String(r.activo).toUpperCase()==='TRUE')&&
    (r.categoria==='ternero'||r.categoria==='ternera'));
  // Rodeos de Recría como destino
  const rodeosRec  = rodeos.filter(r=>normAct_(r.actividad)==='recria'&&(r.activo===true||String(r.activo).toUpperCase()==='TRUE'));

  // Cesiones existentes — traslados de Cría a Recría con precio cargado.
  // Se excluyen los traslados a un rodeo cuya categoría contenga "venta"
  // (ej. "Vaquillonas Venta") — esos son staging previo a una venta real,
  // no una cesión entre etapas de producción, aunque el rodeo destino sea
  // de actividad Recría. Mismo criterio ya usado para "Vacas Venta" en Cría.
  const cesiones = movs.filter(m=>{
    if (m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
    const or = rodeosPorId[String(m.rodeo_origen_id)];
    const de = rodeosPorId[String(m.rodeo_destino_id)];
    if (!or || !de) return false;
    if (normAct_(or.actividad)!=='cria') return false;
    if (normAct_(de.actividad)!=='recria') return false;
    if (String(de.categoria||'').toLowerCase().includes('venta')) return false;
    return true;
  }).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));

  let h = `<div class="page-header">
    <div class="page-title">Cesiones — Cría a Recría</div>
    <div class="page-sub">Registrá el traspaso de animales de Cría a Recría con precio de cesión $/kg</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      <button class="radio-pill" onclick="goto('recria_dashboard')">📊 Dashboard</button>
      <button class="radio-pill" onclick="goto('recria_dashboard_costos')">💲 Costos</button>
      <button class="radio-pill selected" onclick="goto('cesiones_cria')">⬇ Cesiones de Cría</button>
      <button class="radio-pill" onclick="goto('cesiones_recria')">⬆ Cesiones a Terminación</button>
    </div>
  </div>`;

  h += `<div class="panel">
    <div class="panel-title">➕ Nueva cesión</div>
    <div class="fgrid">
      <div class="fg"><label>Fecha</label><input type="date" id="ces-c-fecha" value="${today()}" onchange="document.getElementById('ces-c-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="ces-c-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo origen (Cría)</label>
        <select id="ces-c-origen">
          <option value="">— Seleccioná —</option>
          ${rodeosCria.map(r=>`<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Rodeo destino (Recría)</label>
        <select id="ces-c-destino">
          <option value="">— Seleccioná —</option>
          ${rodeosRec.map(r=>`<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Categoría</label>
        <select id="ces-c-cat">
          <option value="ternero">Ternero</option>
          <option value="ternera">Ternera</option>
        </select>
      </div>
      <div class="fg"><label>Cantidad</label><input type="number" id="ces-c-cant" min="1" placeholder="Ej: 150" oninput="cesCriaCalcTotal_()"></div>
      <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="ces-c-peso" min="0" step="0.1" placeholder="Ej: 180" oninput="cesCriaCalcTotal_()"></div>
      <div class="fg" style="min-width:180px"><label>Precio cesión por</label>
        <div class="radio-group" id="ces-c-tipoprecio-group">
          <div class="radio-pill selected" data-tipoprecio="kg">$/kg</div>
          <div class="radio-pill" data-tipoprecio="cabeza">$/cabeza</div>
        </div>
      </div>
      <div class="fg"><label id="ces-c-precio-label">Precio ($/kg)</label>
        <input type="number" id="ces-c-precio" min="0" step="1" placeholder="Ej: 2500" oninput="cesCriaCalcTotal_()">
        <button type="button" class="btn btn-ghost btn-sm" id="ces-c-usar-precio-mes" style="margin-top:4px;font-size:11px;padding:3px 8px">💲 Usar precio del mes</button>
      </div>
      <div class="fg"><label>Total estimado</label><div id="ces-c-total" style="font-size:15px;font-weight:700;color:var(--green);padding:9px 0">—</div></div>
      <div class="fg" style="min-width:200px"><label>Observaciones</label><input type="text" id="ces-c-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="ces-c-save" style="margin-top:8px">💾 Registrar cesión</button>
  </div>`;

  // Traslados sin precio (valorización pendiente)
  const sinPrecio = cesiones.filter(m => !Number(m.precio_kg) && !Number(m.precio_cabeza));
  if (sinPrecio.length) {
    h += `<div class="panel" style="border:2px solid var(--gold);background:var(--gold-bg);margin-bottom:16px">
      <div class="panel-title" style="color:var(--gold-text)">⚠ ${sinPrecio.length} cesión${sinPrecio.length>1?'es':''} Cría→Recría sin precio $/kg</div>
      <div style="font-size:12.5px;color:var(--text2);margin-bottom:10px">El Margen Bruto las valoriza automáticamente con el precio del mes. Podés fijar el precio real acá:</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Origen</th><th>Destino</th><th class="tc">Cant.</th><th class="tc">Peso</th><th>Precio $/kg</th>
      </tr></thead><tbody>`;
    sinPrecio.forEach(m => {
      const or = rodeosPorId[String(m.rodeo_origen_id)];
      const de = rodeosPorId[String(m.rodeo_destino_id)];
      const p = preciosValGet_(m.fecha);
      const cat = (or?.categoria||'ternero').toLowerCase();
      const mapaKg = {ternero:'ternero',ternera:'ternera',vaquillona:'vaquillona','vaquillona venta':'vaquillona_venta',novillito:'novillito',novillo:'novillo'};
      const sugerido = p[mapaKg[cat]]||0;
      h += `<tr>
        <td>${fd(m.fecha)}</td>
        <td>${or?.nombre||'—'}</td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc">${fn(m.cantidad)}</td>
        <td class="tc">${m.peso_prom_kg?fn(m.peso_prom_kg)+' kg':'—'}</td>
        <td>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="number" class="ces-c-precio-rapido" data-mov-id="${m.movimiento_id}" value="${sugerido||''}" placeholder="$/kg" style="width:90px;font-size:12px;padding:3px 6px">
            <button class="btn btn-primary btn-sm ces-c-fijar-precio" data-mov-id="${m.movimiento_id}" style="font-size:11px;padding:4px 10px">✓ Fijar</button>
          </div>
        </td>
      </tr>`;
    });
    h += `</tbody></table></div>
      <button class="btn btn-secondary" id="ces-c-fijar-todos" style="margin-top:8px;font-size:12px">✓ Fijar todos con precio sugerido</button>
    </div>`;
  }

  // Historial
  h += `<div class="section-label">Historial de cesiones Cría → Recría</div>`;
  h += histCampanaBarHtml_('cesiones'); // v301
  if (!cesiones.length) {
    h += `<div class="empty-state"><span class="ico">◌</span><div class="msg">Sin cesiones registradas aún.</div></div>`;
  } else {
    // Ordenamiento por columna (clic en el encabezado) — mismo patrón que ya
    // usa la auditoría de huérfanos. Se ordena sobre valores YA calculados
    // (peso con fallback a la última pesada, total = cant×peso×precio), no
    // sobre el campo crudo del movimiento, para que el orden tenga sentido.
    const cesionesConDatos = cesiones.filter(m => histEnCampana_('cesiones', m)).map(m => { // v301 -- filtro de campaña
      const or = rodeosPorId[String(m.rodeo_origen_id)];
      const de = rodeosPorId[String(m.rodeo_destino_id)];
      const cant = Number(m.cantidad)||0;
      const pesR = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const peso = Number(m.peso_prom_kg)||Number(pesR[0]?.peso_prom_kg)||0;
      // OJO — antes esto tomaba precio_kg O precio_cabeza indistintamente y
      // SIEMPRE mostraba/calculaba como si fuera $/kg (multiplicando por
      // peso incluso cuando el precio cargado era por cabeza) — un traslado
      // con $1.600.000/cabeza terminaba mostrando un total absurdo de
      // miles de millones. Ahora se distinguen los dos casos.
      const precioKg = Number(m.precio_kg)||0;
      const precioCabeza = Number(m.precio_cabeza)||0;
      const esPorCabeza = !precioKg && precioCabeza > 0;
      const precioMostrar = esPorCabeza ? precioCabeza : precioKg;
      const total = esPorCabeza ? cant*precioCabeza : cant*peso*precioKg;
      return { m, or, de, cant, peso, precioKg: precioMostrar, esPorCabeza, total };
    });
    const sortColC = S._cesCriaSortCol || 'fecha';
    const sortDirC = S._cesCriaSortDir || 'desc';
    const valorSortC = (row, col) => {
      if (col==='fecha') return row.m.fecha||'';
      if (col==='origen') return row.or?.nombre||'';
      if (col==='destino') return row.de?.nombre||'';
      if (col==='cant') return row.cant;
      if (col==='peso') return row.peso;
      if (col==='precio') return row.precioKg;
      if (col==='total') return row.total;
      if (col==='campana') return campanaNombreDe_(campanaEfectiva_(row.m.fecha, row.m.campana_id));
      return '';
    };
    cesionesConDatos.sort((a,b) => {
      const va = valorSortC(a,sortColC), vb = valorSortC(b,sortColC);
      const cmp = typeof va === 'number' ? va-vb : String(va).localeCompare(String(vb),'es',{sensitivity:'base'});
      return sortDirC==='asc' ? cmp : -cmp;
    });
    const thSortC = (col,label) => {
      const activo = sortColC===col;
      const flecha = activo ? (sortDirC==='asc'?' ▲':' ▼') : '';
      return `<th style="cursor:pointer;user-select:none" title="Ordenar por ${label}" onclick="S._cesCriaSortDir=(S._cesCriaSortCol==='${col}'&&S._cesCriaSortDir==='asc')?'desc':'asc';S._cesCriaSortCol='${col}';render()">${label}${flecha}</th>`;
    };
    h += `<div class="tw"><table class="dt"><thead><tr>
      ${thSortC('fecha','Fecha')}${thSortC('campana','Campaña')}${thSortC('origen','Origen')}${thSortC('destino','Destino')}
      <th class="tc" style="cursor:pointer;user-select:none" onclick="S._cesCriaSortDir=(S._cesCriaSortCol==='cant'&&S._cesCriaSortDir==='asc')?'desc':'asc';S._cesCriaSortCol='cant';render()">Cant.${sortColC==='cant'?(sortDirC==='asc'?' ▲':' ▼'):''}</th>
      <th class="tc" style="cursor:pointer;user-select:none" onclick="S._cesCriaSortDir=(S._cesCriaSortCol==='peso'&&S._cesCriaSortDir==='asc')?'desc':'asc';S._cesCriaSortCol='peso';render()">Peso prom.${sortColC==='peso'?(sortDirC==='asc'?' ▲':' ▼'):''}</th>
      <th class="tc" style="cursor:pointer;user-select:none" onclick="S._cesCriaSortDir=(S._cesCriaSortCol==='precio'&&S._cesCriaSortDir==='asc')?'desc':'asc';S._cesCriaSortCol='precio';render()">Precio $/kg${sortColC==='precio'?(sortDirC==='asc'?' ▲':' ▼'):''}</th>
      <th class="tc" style="cursor:pointer;user-select:none" onclick="S._cesCriaSortDir=(S._cesCriaSortCol==='total'&&S._cesCriaSortDir==='asc')?'desc':'asc';S._cesCriaSortCol='total';render()">Total${sortColC==='total'?(sortDirC==='asc'?' ▲':' ▼'):''}</th>
      <th></th>
    </tr></thead><tbody>`;
    cesionesConDatos.forEach(({m, or, de, cant, peso, precioKg, esPorCabeza, total})=>{
      h += `<tr>
        <td>${fd(m.fecha)}</td>
        <td>${campanaNombreDe_(campanaEfectiva_(m.fecha, m.campana_id))}${m.campana_id ? '' : ' <span style="font-size:10px;color:var(--text3)">(por fecha)</span>'}</td>
        <td>${or?.nombre||'—'}</td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc"><strong>${fn(cant)}</strong></td>
        <td class="tc">${peso?fn(peso)+' kg':'—'}</td>
        <td class="tc">${precioKg?'$ '+fn(precioKg)+(esPorCabeza?'/cabeza':'/kg'):'<span class="pill pill-clay">sin precio</span>'}</td>
        <td class="tc"><strong>${total?'$ '+fn(Math.round(total)):'—'}</strong></td>
        <td><div class="row-actions">
          <button class="icon-btn ces-c-edit" data-id="${m.movimiento_id}"
            data-cant="${cant}" data-peso="${peso}" data-precio="${precioKg}"
            data-fecha="${m.fecha}" data-origen="${or?.nombre||'—'}" data-destino="${de?.nombre||'—'}"
            title="Editar">✎</button>
          <button class="icon-btn danger" data-del="${m.movimiento_id}" data-entity="movimientos" data-idcol="movimiento_id" title="Eliminar">✕</button>
        </div></td>
      </tr>`;
    });
    if (!cesionesConDatos.length) h += `<tr><td colspan="9" style="color:var(--text3)">No hay cesiones en la campaña elegida.</td></tr>`;
    h += `</tbody></table></div>`;
  }
  return h;
}

function cesCriaCalcTotal_() {
  const cant  = Number(document.getElementById('ces-c-cant')?.value)||0;
  const peso  = Number(document.getElementById('ces-c-peso')?.value)||0;
  const precio= Number(document.getElementById('ces-c-precio')?.value)||0;
  const tipoPrecio = document.querySelector('#ces-c-tipoprecio-group .selected')?.dataset.tipoprecio || 'kg';
  const el = document.getElementById('ces-c-total');
  let total = null;
  if (tipoPrecio === 'kg' && cant && peso && precio) total = cant*peso*precio;
  else if (tipoPrecio === 'cabeza' && cant && precio) total = cant*precio;
  if (el) el.textContent = total !== null ? '$ '+fn(Math.round(total)) : '—';
}

function attachCesionesCriaEvents() {
  document.querySelectorAll('#ces-c-tipoprecio-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#ces-c-tipoprecio-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
    const lbl = document.getElementById('ces-c-precio-label');
    if (lbl) lbl.textContent = p.dataset.tipoprecio === 'kg' ? 'Precio ($/kg)' : 'Precio ($/cabeza)';
    cesCriaCalcTotal_();
  });
  // Edición de cesiones Cría→Recría (son Traslados en movimientos)
  document.querySelectorAll('.ces-c-edit').forEach(btn => {
    btn.onclick = () => {
      const movId = btn.dataset.id;
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center';
      overlay.innerHTML = `<div style="background:var(--bg);border-radius:12px;padding:24px;min-width:340px;max-width:480px;box-shadow:0 8px 32px rgba(0,0,0,0.2)">
        <div style="font-weight:700;font-size:16px;margin-bottom:16px">✎ Editar cesión Cría → Recría</div>
        <div style="font-size:12px;color:var(--text3);margin-bottom:14px">${btn.dataset.fecha ? fd(btn.dataset.fecha) : ''} · ${btn.dataset.origen||'—'} → ${btn.dataset.destino||'—'}</div>
        <div class="fgrid">
          <div class="fg"><label>Fecha</label><input type="date" id="ces-c-edit-fecha" value="${btn.dataset.fecha||''}"></div>
          <div class="fg"><label>Cantidad</label><input type="number" id="ces-c-edit-cant" value="${btn.dataset.cant||''}" min="1" step="1"></div>
          <div class="fg"><label>Peso prom. (kg)</label><input type="number" id="ces-c-edit-peso" value="${btn.dataset.peso||''}" min="0" step="1"></div>
          <div class="fg"><label>Precio $/kg</label><input type="number" id="ces-c-edit-precio" value="${btn.dataset.precio||''}" min="0" step="1"></div>
        </div>
        <div id="ces-c-edit-total" style="font-size:13px;color:var(--green-text);font-weight:600;margin:8px 0"></div>
        <div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end">
          <button class="btn btn-secondary" id="ces-c-edit-cancel">Cancelar</button>
          <button class="btn btn-primary" id="ces-c-edit-save">💾 Guardar</button>
        </div>
      </div>`;
      document.body.appendChild(overlay);

      const upd = () => {
        const c=Number(document.getElementById('ces-c-edit-cant')?.value)||0;
        const p=Number(document.getElementById('ces-c-edit-peso')?.value)||0;
        const pr=Number(document.getElementById('ces-c-edit-precio')?.value)||0;
        const el=document.getElementById('ces-c-edit-total');
        if(el) el.textContent = c&&p&&pr ? '💰 Total: $ '+fn(Math.round(c*p*pr)) : '';
      };
      ['ces-c-edit-cant','ces-c-edit-peso','ces-c-edit-precio'].forEach(id=>
        document.getElementById(id)?.addEventListener('input', upd));
      upd();

      document.getElementById('ces-c-edit-cancel').onclick = () => overlay.remove();
      document.getElementById('ces-c-edit-save').onclick = async () => {
        const fecha  = document.getElementById('ces-c-edit-fecha').value;
        const cant   = Number(document.getElementById('ces-c-edit-cant').value)||0;
        const peso   = Number(document.getElementById('ces-c-edit-peso').value)||0;
        const precio = Number(document.getElementById('ces-c-edit-precio').value)||0;
        if (!cant) { toast('La cantidad es obligatoria.','err'); return; }
        if (!fecha) { toast('La fecha es obligatoria.','err'); return; }
        const sb = document.getElementById('ces-c-edit-save');
        sb.disabled=true; sb.textContent='⏳...';
        try {
          await apiCall('update', { body: { entity: 'movimientos', id: movId, data: {
            fecha, cantidad: cant, peso_prom_kg: peso, precio_kg: precio, precio_cabeza: precio,
          }}});
          invalidateCache('movimientos');
          await loadEntity('movimientos', true);
          S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
          toast('✓ Cesión actualizada', 'ok');
          overlay.remove();
          render();
        } catch(err) { sb.disabled=false; sb.textContent='💾 Guardar'; toast(err.message,'err'); }
      };
    };
  });

  attachTableDeleteEvents('movimientos', 'movimiento_id');

  document.getElementById('ces-c-cant')?.addEventListener('input', cesCriaCalcTotal_);
  document.getElementById('ces-c-peso')?.addEventListener('input', cesCriaCalcTotal_);

  const btnPrecioMes = document.getElementById('ces-c-usar-precio-mes');
  if (btnPrecioMes) btnPrecioMes.onclick = () => {
    const cat = document.getElementById('ces-c-cat')?.value || '';
    const fecha = document.getElementById('ces-c-fecha')?.value;
    const p = preciosValGet_(fecha);
    const mapaKg = { ternero: 'ternero', ternera: 'ternera' };
    const valor = p[mapaKg[cat]] || 0;
    if (!valor) { toast('No hay precio por kg cargado para "' + cat + '" en Precios de Valorización para esa fecha.', 'err'); return; }
    document.getElementById('ces-c-precio').value = valor;
    toast('Precio cargado desde Valorización de Stock — revisalo antes de guardar', 'ok');
    cesCriaCalcTotal_();
  };

  const btn = document.getElementById('ces-c-save');
  if (!btn) return;
  btn.onclick = async () => {
    const fecha   = document.getElementById('ces-c-fecha').value;
    const origen  = document.getElementById('ces-c-origen').value;
    const destino = document.getElementById('ces-c-destino').value;
    const cant    = Number(document.getElementById('ces-c-cant').value)||0;
    const peso    = Number(document.getElementById('ces-c-peso').value)||0;
    const precio  = Number(document.getElementById('ces-c-precio').value)||0;
    const tipoPrecio = document.querySelector('#ces-c-tipoprecio-group .selected')?.dataset.tipoprecio || 'kg';
    const obs     = document.getElementById('ces-c-obs').value.trim();
    if (!fecha||!origen||!destino||!cant) { toast('Completá fecha, rodeos y cantidad.', 'err'); return; }
    if (!precio) { toast('Ingresá el precio de cesión.', 'err'); return; }
    if (tipoPrecio === 'kg' && !peso) { toast('Con precio por kg, también necesito el peso promedio.', 'err'); return; }
    const campanaIdCesC = document.getElementById('ces-c-campana-id')?.value || '';
    if (!campanaIdCesC) { toast('Elegí la campaña de la cesión.', 'err'); return; }
    btn.disabled = true; btn.textContent = '⏳ Guardando...';
    try {
      await apiCall('create', { body: { entity: 'movimientos', data: {
        tipo: 'Traslado en bloque',
        fecha,
        rodeo_origen_id: origen,
        rodeo_destino_id: destino,
        campo_origen_id: (S.catalogs?.rodeos||[]).find(r=>String(r.rodeo_id)===String(origen))?.campo_id||'',
        campo_destino_id: (S.catalogs?.rodeos||[]).find(r=>String(r.rodeo_id)===String(destino))?.campo_id||'',
        cantidad: cant,
        peso_prom_kg: peso,
        precio_kg: tipoPrecio === 'kg' ? precio : 0,
        precio_cabeza: tipoPrecio === 'cabeza' ? precio : 0,
        observaciones: obs || 'Cesión Cría → Recría',
        campana_id: campanaIdCesC,
      }}});
      invalidateCache('movimientos');
      await loadEntity('movimientos', true);
      toast('Cesión registrada — '+fn(cant)+' animales · $ '+fn(precio)+(tipoPrecio==='kg'?'/kg':'/cabeza'), 'ok');
      render();
    } catch(err) { toast(err.message, 'err'); }
    finally { btn.disabled=false; btn.textContent='💾 Registrar cesión'; }
  };

  // Fijar precio rápido en cesiones Cría→Recría sin precio
  async function fijarPrecioCesionCria_(movId, precio) {
    if (!precio||precio<=0) { toast('Ingresá un precio $/kg.','err'); return; }
    await apiCall('update', { body: { entity: 'movimientos', id: movId, data: { precio_kg: precio, precio_cabeza: 0 } } });
    invalidateCache('movimientos');
    await loadEntity('movimientos', true);
    S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
  }
  document.querySelectorAll('.ces-c-fijar-precio').forEach(b => {
    b.onclick = async () => {
      const movId = b.dataset.movId;
      const precio = Number(document.querySelector('.ces-c-precio-rapido[data-mov-id="'+movId+'"]')?.value)||0;
      b.disabled=true; b.textContent='⏳...';
      try { await fijarPrecioCesionCria_(movId, precio); toast('Precio fijado','ok'); render(); }
      catch(e) { toast(e.message,'err'); b.disabled=false; b.textContent='✓ Fijar'; }
    };
  });
  const btnFijarTodos = document.getElementById('ces-c-fijar-todos');
  if (btnFijarTodos) btnFijarTodos.onclick = async () => {
    const btns = document.querySelectorAll('.ces-c-fijar-precio');
    btnFijarTodos.disabled=true; btnFijarTodos.textContent='⏳...';
    let ok=0, err=0;
    for (const b of btns) {
      const movId = b.dataset.movId;
      const precio = Number(document.querySelector('.ces-c-precio-rapido[data-mov-id="'+movId+'"]')?.value)||0;
      try { await fijarPrecioCesionCria_(movId, precio); ok++; } catch(e) { err++; }
    }
    toast('✓ '+ok+' actualizados'+(err?', '+err+' con error':''), ok>0?'ok':'err');
    render();
  };
}

function buildCesionesRecria() {
  const rodeos    = (S.catalogs && S.catalogs.rodeos) || [];
  const campos    = (S.catalogs && S.catalogs.campos) || [];
  const rodeosRec = rodeos.filter(r=>normAct_(r.actividad)==='recria'&&(r.activo===true||String(r.activo).toUpperCase()==='TRUE'));
  const rodeosEng = rodeosEngordeValidos_().filter(r=>r.activo===true||String(r.activo).toUpperCase()==='TRUE');
  const egresos   = (S.cache.egresos_recria||[])
    .filter(e=>e.destino==='Engorde')
    .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  const rodeosRecIds = new Set(rodeosRec.map(r=>String(r.rodeo_id)));
  const rodeosPorId  = Object.fromEntries(rodeos.map(r=>[String(r.rodeo_id),r]));

  let h = `<div class="page-header">
    <div class="page-title">Cesiones — Recría a Terminación</div>
    <div class="page-sub">Registrá el traspaso de animales de Recría a Terminación con precio de cesión $/kg</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      <button class="radio-pill" onclick="goto('recria_dashboard')">📊 Dashboard</button>
      <button class="radio-pill" onclick="goto('recria_dashboard_costos')">💲 Costos</button>
      <button class="radio-pill" onclick="goto('cesiones_cria')">⬇ Cesiones de Cría</button>
      <button class="radio-pill selected" onclick="goto('cesiones_recria')">⬆ Cesiones a Terminación</button>
    </div>
  </div>`;

  h += `<div class="panel">
    <div class="panel-title">➕ Nueva cesión</div>
    <div class="fgrid">
      <div class="fg"><label>Fecha</label><input type="date" id="ces-r-fecha" value="${today()}" onchange="document.getElementById('ces-r-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="ces-r-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo origen (Recría)</label>
        <select id="ces-r-origen">
          <option value="">— Seleccioná —</option>
          ${rodeosRec.map(r=>`<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Rodeo destino (Terminación)</label>
        <select id="ces-r-destino">
          <option value="">— Seleccioná —</option>
          ${rodeosEng.map(r=>`<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Cantidad</label><input type="number" id="ces-r-cant" min="1" placeholder="Ej: 120" oninput="cesRecriaCalcTotal_()"></div>
      <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="ces-r-peso" min="0" step="0.1" placeholder="Ej: 250" oninput="cesRecriaCalcTotal_()"></div>
      <div class="fg"><label>Precio cesión ($/kg)</label>
        <input type="number" id="ces-r-precio" min="0" step="1" placeholder="Ej: 3500" oninput="cesRecriaCalcTotal_()">
        <button type="button" class="btn btn-ghost btn-sm" id="ces-r-usar-precio-mes" style="margin-top:4px;font-size:11px;padding:3px 8px">💲 Usar precio del mes</button>
      </div>
      <div class="fg"><label>Total estimado</label><div id="ces-r-total" style="font-size:15px;font-weight:700;color:var(--green);padding:9px 0">—</div></div>
      <div class="fg" style="min-width:200px"><label>Observaciones</label><input type="text" id="ces-r-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="ces-r-save" style="margin-top:8px">💾 Registrar cesión</button>
  </div>`;

  // Detectar traslados Recría→Engorde que no tienen su registro en egresos_recria
  // Usa TODOS los rodeos del catálogo (incluyendo inactivos) para no perder traslados
  // de rodeos que ya vaciaron su stock y quedaron inactivos.
  const rodeosPorIdTodos = Object.fromEntries(rodeos.map(r=>[String(r.rodeo_id),r]));
  const movsTodos = S.cache.movimientos || [];
  const trasladosHuerfanos = movsTodos.filter(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
    const or = rodeosPorIdTodos[String(m.rodeo_origen_id)];
    const de = rodeosPorIdTodos[String(m.rodeo_destino_id)];
    if (!or || !de) return false;
    const normAct = s => String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if (normAct(or.actividad) !== 'recria') return false;
    const actDe = normAct(de.actividad);
    if (actDe !== 'engorde' && actDe !== 'terminacion') return false;
    // Verificar que no tenga ya su registro en egresos_recria
    return !(S.cache.egresos_recria||[]).some(e =>
      String(e.rodeo_id) === String(m.rodeo_origen_id) &&
      String(e.rodeo_destino_id) === String(m.rodeo_destino_id) &&
      String(e.fecha) === String(m.fecha) &&
      Number(e.cant_animales) === Number(m.cantidad)
    );
  });

  if (trasladosHuerfanos.length) {
    h += `<div class="panel" style="border:2px solid var(--gold);background:var(--gold-bg);margin-bottom:16px">
      <div class="panel-title" style="color:var(--gold-text)">⚠ ${trasladosHuerfanos.length} traslado${trasladosHuerfanos.length>1?'s':''} Recría→Terminación sin registro de cesión</div>
      <div style="font-size:12.5px;color:var(--text2);margin-bottom:10px">Estos traslados mueven el stock correctamente, pero no tienen su registro contable de cesión (sin precio/kg). El Margen Bruto los incluye con valorización automática del mes. Podés regularizarlos acá para fijar el precio real.</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th><th class="tc">Cant.</th><th class="tc">Peso</th><th></th>
      </tr></thead><tbody>`;
    trasladosHuerfanos.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))).forEach(m => {
      const or = rodeosPorIdTodos[String(m.rodeo_origen_id)];
      const de = rodeosPorIdTodos[String(m.rodeo_destino_id)];
      const p = preciosValGet_(m.fecha);
      const cat = (or?.categoria||'novillo').toLowerCase();
      const mapaKg = {ternero:'ternero',ternera:'ternera',vaquillona:'vaquillona','vaquillona venta':'vaquillona_venta',novillito:'novillito',novillo:'novillo','vaca venta':'vaca_venta'};
      const precioSugerido = Number(m.precio_kg)||p[mapaKg[cat]]||0;
      h += `<tr>
        <td>${fd(m.fecha)}</td>
        <td>${or?.nombre||'—'}</td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc">${fn(m.cantidad)}</td>
        <td class="tc">${m.peso_prom_kg?fn(m.peso_prom_kg)+' kg':'—'}</td>
        <td>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="number" class="ces-huerfano-precio" data-mov-id="${m.movimiento_id}" placeholder="$/kg" value="${precioSugerido||''}" style="width:90px;font-size:12px;padding:3px 6px">
            <button class="btn btn-primary btn-sm ces-regularizar" data-mov-id="${m.movimiento_id}" style="font-size:11px;padding:4px 10px">✓ Regularizar</button>
          </div>
        </td>
      </tr>`;
    });
    h += `</tbody></table></div>
      <button class="btn btn-secondary" id="ces-regularizar-todos" style="margin-top:8px;font-size:12px">✓ Regularizar todos con precio sugerido</button>
    </div>`;
  }

  h += `<div class="section-label">Historial de cesiones Recría → Terminación</div>`;
  if (!egresos.length) {
    h += `<div class="empty-state"><span class="ico">◌</span><div class="msg">Sin cesiones registradas aún.</div></div>`;
  } else {
    const egresosConDatos = egresos.map(e => {
      const cant    = Number(e.cant_animales)||0;
      const peso    = Number(e.peso_prom_kg)||0;
      const precio  = Number(e.precio_kg_cesion)||0;
      const total   = cant*peso*precio;
      const or      = rodeosPorId[String(e.rodeo_id)];
      const de      = rodeosPorId[String(e.rodeo_destino_id)];
      return { e, or, de, cant, peso, precio, total };
    });
    const sortColR = S._cesRecriaSortCol || 'fecha';
    const sortDirR = S._cesRecriaSortDir || 'desc';
    const valorSortR = (row, col) => {
      if (col==='fecha') return row.e.fecha||'';
      if (col==='origen') return row.or?.nombre||'';
      if (col==='destino') return row.de?.nombre||'';
      if (col==='cant') return row.cant;
      if (col==='peso') return row.peso;
      if (col==='precio') return row.precio;
      if (col==='total') return row.total;
      return '';
    };
    egresosConDatos.sort((a,b) => {
      const va = valorSortR(a,sortColR), vb = valorSortR(b,sortColR);
      const cmp = typeof va === 'number' ? va-vb : String(va).localeCompare(String(vb),'es',{sensitivity:'base'});
      return sortDirR==='asc' ? cmp : -cmp;
    });
    const thSortR = (col,label,tc) => {
      const activo = sortColR===col;
      const flecha = activo ? (sortDirR==='asc'?' ▲':' ▼') : '';
      return `<th${tc?' class="tc"':''} style="cursor:pointer;user-select:none" title="Ordenar por ${label}" onclick="S._cesRecriaSortDir=(S._cesRecriaSortCol==='${col}'&&S._cesRecriaSortDir==='asc')?'desc':'asc';S._cesRecriaSortCol='${col}';render()">${label}${flecha}</th>`;
    };
    h += `<div class="tw"><table class="dt"><thead><tr>
      ${thSortR('fecha','Fecha')}${thSortR('origen','Rodeo origen')}${thSortR('destino','Rodeo destino')}${thSortR('cant','Cant.',true)}
      ${thSortR('peso','Peso prom.',true)}${thSortR('precio','Precio $/kg',true)}${thSortR('total','Total',true)}<th></th>
    </tr></thead><tbody>`;
    egresosConDatos.forEach(({e, or, de, cant, peso, precio, total})=>{
      h += `<tr>
        <td>${fd(e.fecha)}</td>
        <td>${or?.nombre||'—'}</td>
        <td>${de?.nombre||'—'}</td>
        <td class="tc"><strong>${fn(cant)}</strong></td>
        <td class="tc">${peso?fn(peso)+' kg':'—'}</td>
        <td class="tc">${precio?'$ '+fn(precio)+'/kg':'<span class="pill pill-clay">sin precio</span>'}</td>
        <td class="tc"><strong>${total?'$ '+fn(Math.round(total)):'—'}</strong></td>
        <td><div class="row-actions">
          <button class="icon-btn ces-r-edit" data-id="${e.egreso_id}" title="Editar">✎</button>
          <button class="icon-btn danger" data-del="${e.egreso_id}" data-entity="egresos_recria" data-idcol="egreso_id" title="Eliminar">✕</button>
        </div></td>
      </tr>`;
    });
    h += `</tbody></table></div>`;
  }
  return h;
}

function cesRecriaCalcTotal_() {
  const cant  = Number(document.getElementById('ces-r-cant')?.value)||0;
  const peso  = Number(document.getElementById('ces-r-peso')?.value)||0;
  const precio= Number(document.getElementById('ces-r-precio')?.value)||0;
  const el = document.getElementById('ces-r-total');
  if (el) el.textContent = (cant&&peso&&precio) ? '$ '+fn(Math.round(cant*peso*precio)) : '—';
}

function attachCesionesRecriaEvents() {
  const btnPrecioMes = document.getElementById('ces-r-usar-precio-mes');
  if (btnPrecioMes) btnPrecioMes.onclick = () => {
    const origenId = document.getElementById('ces-r-origen')?.value;
    const fecha = document.getElementById('ces-r-fecha')?.value;
    const rodeoOrigen = rodeosTodos().find(r => String(r.rodeo_id) === String(origenId));
    if (!rodeoOrigen) { toast('Elegí primero el rodeo origen.', 'err'); return; }
    const cat = (rodeoOrigen.categoria || '').toLowerCase().trim();
    const p = preciosValGet_(fecha);
    const mapaKg = { ternero:'ternero', ternera:'ternera', vaquillona:'vaquillona', 'vaquillona venta':'vaquillona_venta', novillito:'novillito', novillo:'novillo', 'vaca venta':'vaca_venta' };
    const valor = p[mapaKg[cat]] || 0;
    if (!valor) { toast('No hay precio por kg cargado para "' + (rodeoOrigen.categoria||'—') + '" en Precios de Valorización para esa fecha.', 'err'); return; }
    document.getElementById('ces-r-precio').value = valor;
    toast('Precio cargado desde Valorización de Stock — revisalo antes de guardar', 'ok');
    cesRecriaCalcTotal_();
  };

  // Handler de edición — va ANTES del early return para que siempre se ejecute
  attachTableDeleteEvents('egresos_recria', 'egreso_id');
  document.querySelectorAll('.ces-r-edit').forEach(editBtn => {
    editBtn.onclick = () => {
      const egresoId = editBtn.dataset.id;
      const egreso = (S.cache.egresos_recria||[]).find(e=>String(e.egreso_id)===String(egresoId));
      if (!egreso) { toast('No se encontró la cesión.','err'); return; }
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center';
      overlay.innerHTML = `<div style="background:var(--bg);border-radius:12px;padding:24px;min-width:340px;max-width:480px;box-shadow:0 8px 32px rgba(0,0,0,0.2)">
        <div style="font-weight:700;font-size:16px;margin-bottom:16px">✎ Editar cesión Recría → Terminación</div>
        <div style="font-size:12px;color:var(--text3);margin-bottom:14px">
          ${fd(egreso.fecha)} · ${rodeoNombre(egreso.rodeo_id)} → ${rodeoNombre(egreso.rodeo_destino_id)}
        </div>
        <div class="fgrid">
          <div class="fg"><label>Fecha</label><input type="date" id="ces-r-edit-fecha" value="${egreso.fecha||''}"></div>
          <div class="fg"><label>Cantidad</label><input type="number" id="ces-r-edit-cant" value="${egreso.cant_animales||''}" min="1" step="1"></div>
          <div class="fg"><label>Peso prom. (kg)</label><input type="number" id="ces-r-edit-peso" value="${egreso.peso_prom_kg||''}" min="0" step="1"></div>
          <div class="fg"><label>Precio $/kg</label><input type="number" id="ces-r-edit-precio" value="${egreso.precio_kg_cesion||''}" min="0" step="1"></div>
        </div>
        <div id="ces-r-edit-total" style="font-size:13px;color:var(--green-text);font-weight:600;margin:8px 0"></div>
        <div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end">
          <button class="btn btn-secondary" id="ces-r-edit-cancel">Cancelar</button>
          <button class="btn btn-primary" id="ces-r-edit-save">💾 Guardar</button>
        </div>
      </div>`;
      document.body.appendChild(overlay);
      const upd = () => {
        const c=Number(document.getElementById('ces-r-edit-cant')?.value)||0;
        const p=Number(document.getElementById('ces-r-edit-peso')?.value)||0;
        const pr=Number(document.getElementById('ces-r-edit-precio')?.value)||0;
        const el=document.getElementById('ces-r-edit-total');
        if(el) el.textContent = c&&p&&pr ? '💰 Total: $ '+fn(Math.round(c*p*pr)) : '';
      };
      ['ces-r-edit-cant','ces-r-edit-peso','ces-r-edit-precio'].forEach(id=>
        document.getElementById(id)?.addEventListener('input', upd));
      upd();
      document.getElementById('ces-r-edit-cancel').onclick = () => overlay.remove();
      document.getElementById('ces-r-edit-save').onclick = async () => {
        const fecha  = document.getElementById('ces-r-edit-fecha').value;
        const cant   = Number(document.getElementById('ces-r-edit-cant').value)||0;
        const peso   = Number(document.getElementById('ces-r-edit-peso').value)||0;
        const precio = Number(document.getElementById('ces-r-edit-precio').value)||0;
        if (!cant) { toast('La cantidad es obligatoria.','err'); return; }
        if (!fecha) { toast('La fecha es obligatoria.','err'); return; }
        const sb = document.getElementById('ces-r-edit-save');
        sb.disabled=true; sb.textContent='⏳...';
        try {
          // Buscamos el Movimiento vinculado ANTES de cambiar la fecha del egreso —
          // el match es por fecha+rodeos+cantidad tal como estaban guardados.
          const movCorresp = (S.cache.movimientos||[]).find(m=>
            (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') &&
            String(m.rodeo_origen_id)===String(egreso.rodeo_id) &&
            String(m.rodeo_destino_id)===String(egreso.rodeo_destino_id) &&
            String(m.fecha)===String(egreso.fecha)
          );
          await apiCall('update', { body: { entity: 'egresos_recria', id: egresoId, data: {
            fecha, cant_animales: cant, peso_prom_kg: peso, precio_kg_cesion: precio,
          }}});
          if (movCorresp) {
            await apiCall('update', { body: { entity: 'movimientos', id: movCorresp.movimiento_id, data: {
              fecha, cantidad: cant, peso_prom_kg: peso, precio_kg: precio,
            }}});
            invalidateCache('movimientos');
            await loadEntity('movimientos', true);
            S.stock = null; await loadStock();
          }
          invalidateCache('egresos_recria');
          await loadEntity('egresos_recria', true);
          S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
          toast('✓ Cesión actualizada', 'ok');
          overlay.remove();
          render();
        } catch(err) { sb.disabled=false; sb.textContent='💾 Guardar'; toast(err.message,'err'); }
      };
    };
  });

  const btn = document.getElementById('ces-r-save');
  if (!btn) return;
  btn.onclick = async () => {
    const fecha   = document.getElementById('ces-r-fecha').value;
    const origen  = document.getElementById('ces-r-origen').value;
    const destino = document.getElementById('ces-r-destino').value;
    const cant    = Number(document.getElementById('ces-r-cant').value)||0;
    const peso    = Number(document.getElementById('ces-r-peso').value)||0;
    const precio  = Number(document.getElementById('ces-r-precio').value)||0;
    const obs     = document.getElementById('ces-r-obs').value.trim();
    if (!fecha||!origen||!cant) { toast('Completá fecha, rodeo y cantidad.', 'err'); return; }
    if (!destino) { toast('Elegí el rodeo destino de Terminación — sin esto el animal no se mueve de stock.', 'err'); return; }
    if (!precio) { toast('Ingresá el precio de cesión ($/kg).', 'err'); return; }
    const campanaIdCesR = document.getElementById('ces-r-campana-id')?.value || '';
    if (!campanaIdCesR) { toast('Elegí la campaña de la cesión.', 'err'); return; }

    // Validación de stock: no permitir ceder más animales de los que realmente hay
    // en el rodeo de Recría origen a esa fecha (mismo criterio que en Movimientos/Ventas).
    const rodeoOrigen = rodeosTodos().find(r=>String(r.rodeo_id)===String(origen));
    const rodeoDestino = rodeosTodos().find(r=>String(r.rodeo_id)===String(destino));
    const stockOrigen = (S.stock || []).find(s => String(s.rodeo_id) === String(origen));
    const disponible = stockOrigen ? Number(stockOrigen.stock) || 0 : 0;
    if (cant > disponible) {
      const continuar = confirm('⚠ El rodeo de origen tiene ' + disponible + ' animales en stock actual, pero estás cediendo ' + cant + '.\n\n¿Seguro que querés continuar igual?');
      if (!continuar) return;
    }

    btn.disabled=true; btn.textContent='⏳ Guardando...';
    try {
      await apiCall('create', { body: { entity: 'movimientos', data: {
        tipo: 'Traslado en bloque',
        fecha,
        rodeo_origen_id: origen,
        rodeo_destino_id: destino,
        campo_origen_id: rodeoOrigen?.campo_id || '',
        campo_destino_id: rodeoDestino?.campo_id || '',
        cantidad: cant,
        peso_prom_kg: peso,
        precio_kg: precio,
        observaciones: obs || 'Cesión Recría → Terminación',
        campana_id: campanaIdCesR,
      }}});
      invalidateCache('movimientos');
      await loadEntity('movimientos', true);
      S.stock = null; await loadStock();

      await apiCall('create', { body: { entity: 'egresos_recria', data: {
        fecha,
        rodeo_id: origen,
        campo_id: rodeoOrigen?.campo_id||'',
        destino: 'Engorde',
        rodeo_destino_id: destino,
        cant_animales: cant,
        peso_prom_kg: peso,
        precio_kg_cesion: precio,
        observaciones: obs||'Cesión Recría → Terminación',
        campana_id: campanaIdCesR,
      }}}); 
      invalidateCache('egresos_recria');
      await loadEntity('egresos_recria', true);
      S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;

      toast('✓ Cesión registrada y trasladada — '+fn(cant)+' animales · $ '+fn(precio)+'/kg', 'ok');
      render();
    } catch(err) { toast(err.message, 'err'); }
    finally { btn.disabled=false; btn.textContent='💾 Registrar cesión'; }
  };

  // Handler para regularizar traslados huérfanos individualmente
  async function regularizarTraslado_(movId, precio) {
    const movs = S.cache.movimientos || [];
    const m = movs.find(x => String(x.movimiento_id) === String(movId));
    if (!m) { toast('No se encontró el traslado.', 'err'); return; }
    if (!precio || precio <= 0) { toast('Ingresá un precio $/kg antes de regularizar.', 'err'); return; }
    const rodeoOr = rodeosTodos().find(r => String(r.rodeo_id) === String(m.rodeo_origen_id));
    await apiCall('create', { body: { entity: 'egresos_recria', data: {
      fecha: m.fecha,
      rodeo_id: m.rodeo_origen_id,
      campo_id: rodeoOr?.campo_id || '',
      destino: 'Engorde',
      rodeo_destino_id: m.rodeo_destino_id,
      cant_animales: Number(m.cantidad) || 0,
      peso_prom_kg: Number(m.peso_prom_kg) || 0,
      precio_kg_cesion: precio,
      observaciones: 'Regularización de traslado existente',
    }}});
    invalidateCache('egresos_recria');
    await loadEntity('egresos_recria', true);
    S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
  }

  document.querySelectorAll('.ces-regularizar').forEach(b => {
    b.onclick = async () => {
      const movId = b.dataset.movId;
      const precio = Number(document.querySelector('.ces-huerfano-precio[data-mov-id="'+movId+'"]')?.value) || 0;
      b.disabled = true; b.textContent = '⏳...';
      try {
        await regularizarTraslado_(movId, precio);
        toast('Traslado regularizado', 'ok');
        render();
      } catch(err) { toast(err.message, 'err'); b.disabled=false; b.textContent='✓ Regularizar'; }
    };
  });

  const btnTodos = document.getElementById('ces-regularizar-todos');
  if (btnTodos) btnTodos.onclick = async () => {
    const btns = document.querySelectorAll('.ces-regularizar');
    btnTodos.disabled = true; btnTodos.textContent = '⏳ Regularizando...';
    let ok = 0, err = 0;
    for (const b of btns) {
      const movId = b.dataset.movId;
      const precio = Number(document.querySelector('.ces-huerfano-precio[data-mov-id="'+movId+'"]')?.value) || 0;
      try { await regularizarTraslado_(movId, precio); ok++; }
      catch(e) { err++; }
    }
    toast('✓ ' + ok + ' regularizados' + (err ? ', ' + err + ' con error' : ''), ok>0?'ok':'err');
    render();
  };
}

function buildRecria() {
  const rodeos = (S.resumenRecria && S.resumenRecria.rodeos) || [];
  const pesadas = S.cache.pesadas || [];
  const ventasR = S.cache.ventas || [];
  const egresosR = S.cache.egresos_recria || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const rodeosRecria = rodeosAll.filter(r => normAct_(r.actividad)==='recria');
  const rodeosCriaTodas = rodeosAll.filter(r => normAct_(r.actividad)==='cria');

  let h = '<div class="page-header"><div class="page-title">Recría</div><div class="page-sub">Pesadas, movimientos, ventas y egresos de animales en recría</div></div>';
  h += buildSueldoKpiPanel_('recria');

  // ── Tarjetas resumen por rodeo
  h += '<div class="section-label">Rodeos en Recría</div>';
  if (!rodeos.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay rodeos con actividad "Recría". Completá la columna "actividad" en la hoja Rodeos de Sheets.</div></div>';
  } else {
    h += '<div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:20px">';
    rodeos.forEach(r => {
      const up = r.ultima_pesada;
      h += `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:14px 18px;min-width:200px">
        <div style="font-weight:700;font-size:15px;margin-bottom:2px">${r.nombre}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:8px">${r.campo_nombre || ''}</div>
        <div style="font-size:22px;font-weight:800;color:var(--gold-text)">${fn(r.stock)} <span style="font-size:13px;font-weight:500">animales</span></div>
        ${up ? `<div style="font-size:12px;color:var(--muted);margin-top:4px">Última pesada: <strong>${fn(up.peso_prom_kg)} kg</strong> (${fd(up.fecha)})</div>` : '<div style="font-size:12px;color:var(--muted);margin-top:4px">Sin pesadas registradas</div>'}
      </div>`;
    });
    h += '</div>';
  }

  // ── Formulario de registro
  const campoOpts = campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('');
  const rodeoOpts = rodeosRecria.map(r => `<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('');

  h += `<div class="section-label">Registrar</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    ${['pesada','venta','egreso'].map(t =>
      `<button class="radio-pill${S.recriaTab === t ? ' selected' : ''}" data-rtab="${t}">${t === 'pesada' ? '⚖ Pesada' : t === 'venta' ? '$ Venta' : '→ Egreso'}</button>`
    ).join('')}
  </div>`;

  // Tab Pesada
  h += `<div id="rc-tab-pesada" style="display:${(!S.recriaTab || S.recriaTab === 'pesada') ? 'block' : 'none'}">
  <div class="panel"><div class="fgrid">
    <div class="fg"><label>Fecha</label><input type="date" id="rc-pe-fecha" value="${today()}"></div>
    <div class="fg"><label>Rodeo</label><select id="rc-pe-rodeo">${rodeoOpts}</select></div>
    <div class="fg"><label>Cantidad pesada</label><input type="number" id="rc-pe-cantidad" placeholder="Ej: 45" min="1"></div>
    <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="rc-pe-peso" placeholder="Ej: 185" min="0" step="0.1"></div>
    <div class="fg"><label>Observación</label><input type="text" id="rc-pe-obs" placeholder="Opcional"></div>
  </div>
  <button class="btn btn-primary" id="rc-pe-save" style="margin-top:6px">Registrar pesada</button>
  </div></div>`;

  // Tab Venta
  h += `<div id="rc-tab-venta" style="display:${S.recriaTab === 'venta' ? 'block' : 'none'}">
  <div class="panel"><div class="fgrid">
    <div class="fg"><label>Fecha</label><input type="date" id="rc-ve-fecha" value="${today()}"></div>
    <div class="fg"><label>Rodeo</label><select id="rc-ve-rodeo">${rodeoOpts}</select></div>
    <div class="fg"><label>Comprador</label><input type="text" id="rc-ve-comprador" placeholder="Nombre del comprador" list="rc-compradores-list">
      <datalist id="rc-compradores-list">${((S.catalogs && S.catalogs.compradores) || []).map(c => `<option value="${c.nombre}">`).join('')}</datalist></div>
    <div class="fg"><label>Cantidad</label><input type="number" id="rc-ve-cantidad" placeholder="Ej: 15" min="1"></div>
    <div class="fg"><label>Peso total (kg)</label><input type="number" id="rc-ve-peso" placeholder="Ej: 3200" min="0" oninput="actualizarImporteRecria_()"></div>
    <div class="fg"><label>Precio por kg</label><input type="number" id="rc-ve-precio" placeholder="Ej: 2900" min="0" oninput="actualizarImporteRecria_()"></div>
    <div class="fg" id="rc-ve-importe-preview" style="display:none"><label>Importe total</label><div id="rc-ve-importe-val" style="font-size:17px;font-weight:700;padding:8px 0;color:var(--green-text)"></div></div>
    <div class="fg"><label>Observación</label><input type="text" id="rc-ve-obs" placeholder="Opcional"></div>
  </div>
  <button class="btn btn-primary" id="rc-ve-save" style="margin-top:6px">Registrar venta</button>
  </div></div>`;

  // Tab Egreso
  h += `<div id="rc-tab-egreso" style="display:${S.recriaTab === 'egreso' ? 'block' : 'none'}">
  <div class="panel"><div class="fgrid">
    <div class="fg"><label>Fecha</label><input type="date" id="rc-eg-fecha" value="${today()}"></div>
    <div class="fg"><label>Rodeo de origen</label><select id="rc-eg-rodeo">${rodeoOpts}</select></div>
    <div class="fg"><label>Destino</label>
      <select id="rc-eg-destino" onchange="document.getElementById('rc-eg-rodeo-destino-wrap').style.display = this.value==='Reposición' ? 'flex' : 'none'">
        <option value="Engorde">Engorde (Corrales)</option>
        <option value="Reposición">Reposición de vientres (vuelve a Cría)</option>
      </select></div>
    <div class="fg" id="rc-eg-rodeo-destino-wrap" style="display:none">
      <label>Rodeo de Cría destino</label>
      <select id="rc-eg-rodeo-destino">
        <option value="">— Elegí un rodeo —</option>
        ${rodeosCriaTodas.map(r => `<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Cantidad</label><input type="number" id="rc-eg-cantidad" placeholder="Ej: 30" min="1"></div>
    <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="rc-eg-peso" placeholder="Ej: 280" min="0" step="0.1"></div>
    <div class="fg"><label>Observación</label><input type="text" id="rc-eg-obs" placeholder="Opcional"></div>
  </div>
  <button class="btn btn-primary" id="rc-eg-save" style="margin-top:6px">Registrar egreso</button>
  </div></div>`;

  // ── Historial de pesadas
  h += '<div class="section-label">Historial de pesadas</div>';
  const pesSorted = [...pesadas].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!pesSorted.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay pesadas registradas.</div></div>';
  } else {
    h += buildEntityTable(pesSorted, [
      { key: 'fecha', label: 'Fecha', render: v => fd(v) },
      { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
      { key: 'cantidad', label: 'Cant.', render: v => fn(v) },
      { key: 'peso_prom_kg', label: 'Peso prom. (kg)', render: v => fn(v) },
      { key: 'observacion', label: 'Obs.', render: v => v || '—' },
    ], 'pesadas', 'pesada_id');
  }

  // ── Historial de ventas Recría
  h += '<div class="section-label">Ventas de Recría</div>';
  const ventSorted = [...ventasR].sort((a, b) => String(b.fecha_salida).localeCompare(String(a.fecha_salida)));
  if (!ventSorted.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay ventas registradas.</div></div>';
  } else {
    h += buildEntityTable(ventSorted, [
      { key: 'fecha_salida', label: 'Fecha', render: v => fd(v) },
      { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
      { key: 'comprador', label: 'Comprador', render: v => v || '—' },
      { key: 'cant_animales', label: 'Cant.', render: v => fn(v) },
      { key: 'peso_campo_kg', label: 'Peso (kg)', render: v => v ? fn(v) : '—' },
      { key: 'precio_pactado', label: '$/kg', render: v => v ? fn(v) : '—' },
      { key: 'importe_total', label: 'Importe', render: v => v ? '$ ' + fn(v) : '—' },
    ], 'ventas', 'venta_id');
  }

  // ── Historial de egresos
  h += '<div class="section-label">Egresos (a Engorde o Reposición)</div>';
  const egrSorted = [...egresosR].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!egrSorted.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay egresos registrados.</div></div>';
  } else {
    h += buildEntityTable(egrSorted, [
      { key: 'fecha', label: 'Fecha', render: v => fd(v) },
      { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
      { key: 'destino', label: 'Destino', render: v => v === 'Engorde' ? '<span class="pill pill-blue">Engorde</span>' : '<span class="pill pill-gold">Reposición</span>' },
      { key: 'cant_animales', label: 'Cant.', render: v => fn(v) },
      { key: 'peso_prom_kg', label: 'Peso prom. (kg)', render: v => v ? fn(v) : '—' },
      { key: 'observaciones', label: 'Obs.', render: v => v || '—' },
    ], 'egresos_recria', 'egreso_id');
  }

  return h;
}

function attachRecriaEvents() {
  // Tabs
  document.querySelectorAll('[data-rtab]').forEach(btn => {
    btn.onclick = () => {
      S.recriaTab = btn.dataset.rtab;
      document.querySelectorAll('[data-rtab]').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      ['pesada','venta','egreso'].forEach(t => {
        const el = document.getElementById('rc-tab-' + t);
        if (el) el.style.display = S.recriaTab === t ? 'block' : 'none';
      });
    };
  });

  // Preview importe venta
  window.actualizarImporteRecria_ = function() {
    const peso = Number(document.getElementById('rc-ve-peso')?.value) || 0;
    const precio = Number(document.getElementById('rc-ve-precio')?.value) || 0;
    const wrap = document.getElementById('rc-ve-importe-preview');
    const val = document.getElementById('rc-ve-importe-val');
    if (!wrap || !val) return;
    if (peso && precio) { wrap.style.display = 'flex'; val.textContent = '$ ' + fn(peso * precio); }
    else wrap.style.display = 'none';
  };

  // Guardar pesada
  const peSave = document.getElementById('rc-pe-save');
  if (peSave) peSave.onclick = async () => {
    const fecha = document.getElementById('rc-pe-fecha').value;
    const rodeoId = document.getElementById('rc-pe-rodeo').value;
    const cantidad = Number(document.getElementById('rc-pe-cantidad').value) || 0;
    const peso = Number(document.getElementById('rc-pe-peso').value) || 0;
    if (!fecha || !rodeoId || !cantidad || !peso) { toast('Completá fecha, rodeo, cantidad y peso.', 'err'); return; }
    const rodeo = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(rodeoId));
    peSave.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'pesadas', data: {
        fecha, rodeo_id: rodeoId, campo_id: rodeo?.campo_id || '',
        cantidad, peso_prom_kg: peso, observacion: document.getElementById('rc-pe-obs').value.trim(),
      }}});
      invalidateCache('pesadas'); S.resumenRecria = null;
      await loadEntity('pesadas', true);
      S.resumenRecria = await apiCall('resumenRecria');
      toast('Pesada registrada — ' + fn(peso) + ' kg prom.', 'ok');
      render();
    } catch (err) { toast(err.message, 'err'); } finally { peSave.disabled = false; }
  };

  // Guardar venta
  const veSave = document.getElementById('rc-ve-save');
  if (veSave) veSave.onclick = async () => {
    const fecha = document.getElementById('rc-ve-fecha').value;
    const rodeoId = document.getElementById('rc-ve-rodeo').value;
    const cantidad = Number(document.getElementById('rc-ve-cantidad').value) || 0;
    const peso = Number(document.getElementById('rc-ve-peso').value) || '';
    const precio = Number(document.getElementById('rc-ve-precio').value) || '';
    const importe = (peso && precio) ? peso * precio : '';
    if (!fecha || !rodeoId || !cantidad) { toast('Completá fecha, rodeo y cantidad.', 'err'); return; }
    const rodeo = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(rodeoId));
    veSave.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'ventas', data: {
        fecha_salida: fecha, rodeo_id: rodeoId, campo_id: rodeo?.campo_id || '',
        comprador: document.getElementById('rc-ve-comprador').value.trim(),
        cant_animales: cantidad, peso_campo_kg: peso, precio_pactado: precio, importe_total: importe,
        observaciones: document.getElementById('rc-ve-obs').value.trim(),
      }}});
      invalidateCache('ventas'); S.resumenRecria = null;
      await loadEntity('ventas', true);
      S.resumenRecria = await apiCall('resumenRecria');
      toast('Venta registrada — ' + cantidad + ' animales', 'ok');
      render();
    } catch (err) { toast(err.message, 'err'); } finally { veSave.disabled = false; }
  };

  // Guardar egreso
  const egSave = document.getElementById('rc-eg-save');
  if (egSave) egSave.onclick = async () => {
    const fecha = document.getElementById('rc-eg-fecha').value;
    const rodeoId = document.getElementById('rc-eg-rodeo').value;
    const destino = document.getElementById('rc-eg-destino').value;
    const rodeoDestinoCria = document.getElementById('rc-eg-rodeo-destino')?.value || '';
    const cantidad = Number(document.getElementById('rc-eg-cantidad').value) || 0;
    const peso = Number(document.getElementById('rc-eg-peso').value) || '';
    if (!fecha || !rodeoId || !cantidad) { toast('Completá fecha, rodeo y cantidad.', 'err'); return; }
    if (destino === 'Reposición' && !rodeoDestinoCria) { toast('Elegí a qué rodeo de Cría vuelven estos animales.', 'err'); return; }
    const rodeo = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(rodeoId));
    egSave.disabled = true;
    try {
      const result = await apiCall('create', { body: { entity: 'egresos_recria', data: {
        fecha, rodeo_id: rodeoId, campo_id: rodeo?.campo_id || '',
        destino, rodeo_destino_id: destino === 'Reposición' ? rodeoDestinoCria : '',
        cant_animales: cantidad, peso_prom_kg: peso,
        observaciones: document.getElementById('rc-eg-obs').value.trim(),
      }}});
      // La Reposición de vientres antes solo quedaba anotada acá, sin mover el
      // stock real — ahora también genera el Traslado correspondiente en
      // Movimientos, que es lo que efectivamente saca el animal de Recría y lo
      // suma como "Cesión recibida" en el rodeo de Cría elegido.
      if (destino === 'Reposición' && rodeoDestinoCria) {
        const rodeoDest = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(rodeoDestinoCria));
        const egresoId = result && result.id;
        await apiCall('create', { body: { entity: 'movimientos', data: {
          tipo: 'Traslado en bloque',
          fecha,
          rodeo_origen_id: rodeoId,
          campo_origen_id: rodeo?.campo_id || '',
          rodeo_destino_id: rodeoDestinoCria,
          campo_destino_id: rodeoDest?.campo_id || '',
          cantidad,
          peso_prom_kg: peso,
          observaciones: 'Reposición de vientres — vuelve a Cría' + (egresoId ? ' [erid:' + egresoId + ']' : ''),
        }}});
        invalidateCache('movimientos');
        await loadEntity('movimientos', true);
        S.stock = null; await loadStock();
        S.dashboard = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.margenBruto = null;
      }
      invalidateCache('egresos_recria'); S.resumenRecria = null;
      await loadEntity('egresos_recria', true);
      S.resumenRecria = await apiCall('resumenRecria');
      toast('Egreso registrado — ' + cantidad + ' animales a ' + destino, 'ok');
      render();
    } catch (err) { toast(err.message, 'err'); } finally { egSave.disabled = false; }
  };

  attachTableDeleteEvents('pesadas', 'pesada_id');
  attachTableDeleteEvents('ventas', 'venta_id');
}
