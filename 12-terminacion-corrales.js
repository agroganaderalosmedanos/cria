
function buildEngordePesadasPage() {
  const rodeosEng = rodeosEngordeValidos_();
  const rodeoOpts = rodeosEng.map(r => `<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('');
  const todasPes = (S.cache.pesadas || [])
    .filter(p => rodeosEng.some(r => String(r.rodeo_id) === String(p.rodeo_id)))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  let h = '<div class="page-header"><div class="page-title">Pesadas — Engorde</div><div class="page-sub">Pesadas por corral de engorde</div></div>';
  h += `<div class="panel">
    <div class="panel-title">Registrar pesada</div>
    <div class="fgrid">
      <div class="fg"><label>Fecha</label><input type="date" id="egp-fecha" value="${today()}"></div>
      <div class="fg"><label>Corral</label><select id="egp-rodeo">${rodeoOpts}</select></div>
      <div class="fg"><label>Cantidad</label><input type="number" id="egp-cantidad" placeholder="Ej: 185" min="1"></div>
      <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="egp-peso" placeholder="Ej: 480" min="0" step="0.1"></div>
      <div class="fg"><label>Observación</label><input type="text" id="egp-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="egp-save" style="margin-top:6px">Registrar pesada</button>
  </div>`;

  // ── Alerta: corrales donde la GPD entre las dos últimas pesadas bajó
  // respecto al intervalo anterior (la eficiencia de engorde viene cayendo).
  const alertasGpd = egCorralesGpdEnBaja_(rodeosEng);
  if (alertasGpd.length) {
    h += `<div class="panel" style="border:1px solid var(--red);background:var(--red-bg)">
      <div class="panel-title" style="color:var(--red-text)">⚠ Caída de eficiencia (GPD) entre pesadas</div>
      <div style="font-size:12.5px;color:var(--red-text);margin-bottom:8px">En estos corrales la ganancia diaria de peso del último intervalo entre pesadas es <strong>menor</strong> que en el intervalo anterior:</div>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--red-text)">
        ${alertasGpd.map(a => `<li style="margin-bottom:3px"><strong>${a.nombre}</strong> (${a.campo}) — bajó a <strong>${fn(a.gpd,3)} kg/día</strong> (antes: ${fn(a.gpdAnterior,3)} kg/día) al ${fd(a.fecha)}</li>`).join('')}
      </ul>
    </div>`;
  }

  h += '<div class="section-label">Historial de pesadas por corral</div>';
  rodeosEng.forEach(r => {
    const pes = todasPes.filter(p => String(p.rodeo_id) === String(r.rodeo_id));
    if (!pes.length) return;
    // Mapa pesada_id → datos del intervalo que esa pesada cierra, para mostrar
    // la GPD contra la pesada anterior y resaltar si bajó respecto al intervalo previo.
    const intervalos = egGpdIntervalos_(r.rodeo_id);
    const gpdPorPesadaId = Object.fromEntries(intervalos.map(it => [String(it.pesada_id), it]));
    const bajaUltima = intervalos.length && intervalos[intervalos.length - 1].bajo;
    h += `<div style="font-weight:600;font-size:13px;margin:12px 0 6px;display:flex;align-items:center;gap:8px">
      ${r.nombre} <span style="color:var(--muted);font-weight:400">${campoNombre(r.campo_id)}</span>
      ${bajaUltima ? '<span class="pill pill-red" title="La GPD entre las dos últimas pesadas bajó respecto al intervalo anterior">⚠ GPD en baja</span>' : ''}
    </div>`;
    h += buildEntityTable(pes, [
      { key: 'fecha', label: 'Fecha', render: v => fd(v) },
      { key: 'cantidad', label: 'Cant.', render: v => fn(v) },
      { key: 'peso_prom_kg', label: 'Peso prom. (kg)', render: v => fn(v) },
      { key: 'pesada_id', label: 'GPD vs. pesada ant.', render: id => {
          const it = gpdPorPesadaId[String(id)];
          if (!it || it.gpd == null) return '<span style="color:var(--text3)">—</span>';
          const txt = fn(it.gpd, 3) + ' kg/día';
          if (it.bajo) return `<span style="color:var(--red-text);font-weight:700" title="Bajó respecto al intervalo anterior (${fn(it.gpdAnterior,3)} kg/día)">⚠ ${txt}</span>`;
          return `<span style="color:var(--green-text)">${txt}</span>`;
        } },
      { key: 'observacion', label: 'Obs.', render: v => v || '—' },
    ], 'pesadas', 'pesada_id');
  });
  if (!todasPes.length) h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay pesadas registradas.</div></div>';
  return h;
}

function attachEngordePesadasEvents() {
  const save = document.getElementById('egp-save');
  if (save) save.onclick = async () => {
    const fecha = document.getElementById('egp-fecha').value;
    const rodeoId = document.getElementById('egp-rodeo').value;
    const cantidad = Number(document.getElementById('egp-cantidad').value) || 0;
    const peso = Number(document.getElementById('egp-peso').value) || 0;
    if (!fecha || !rodeoId || !cantidad || !peso) { toast('Completá todos los campos.', 'err'); return; }
    const rodeo = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId));
    save.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'pesadas', data: {
        fecha, rodeo_id: rodeoId, campo_id: rodeo?.campo_id || '',
        cantidad, peso_prom_kg: peso, observacion: document.getElementById('egp-obs').value.trim(),
      }}});
      invalidateCache('pesadas'); await loadEntity('pesadas', true);
      toast('Pesada registrada — ' + fn(peso) + ' kg prom.', 'ok'); render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('pesadas', 'pesada_id');
}

window.egCambiarCorral = function(val) { egSetCorralId(val); window.render(); };

function attachEngordeEvents() {
  // Selector de corral: ahora usa onchange inline en el <select> (ver buildEngorde()),
  // no depende de este listener por separado.
  // Config corral (Costos)
  const cfgSave = document.getElementById('eg-cfg-save');
  if (cfgSave) cfgSave.onclick = async () => {
    const rid = cfgSave.dataset.rodeo;
    cfgSave.disabled = true;
    await egSaveConfig_(rid, {
      kgIngreso: document.getElementById('eg-cfg-kg')?.value||'',
      precioCompra: document.getElementById('eg-cfg-precio')?.value||'',
      precioStock: document.getElementById('eg-cfg-stock')?.value||'',
    });
    cfgSave.disabled = false;
    toast('Configuración guardada','ok'); render();
  };

  // Pesada desde Dashboard
  const peSave = document.getElementById('eg-pe-save');
  if (peSave) peSave.onclick = async () => {
    const fecha = document.getElementById('eg-pe-fecha').value;
    const rodeoId = document.getElementById('eg-pe-rodeo').value;
    const cantidad = Number(document.getElementById('eg-pe-cantidad').value)||0;
    const peso = Number(document.getElementById('eg-pe-peso').value)||0;
    if (!fecha||!rodeoId||!cantidad||!peso) { toast('Completá todos los campos.','err'); return; }
    const rodeo = rodeosTodos().find(r=>String(r.rodeo_id)===String(rodeoId));
    peSave.disabled = true;
    try {
      await apiCall('create', { body: { entity:'pesadas', data:{ fecha, rodeo_id:rodeoId, campo_id:rodeo?.campo_id||'', cantidad, peso_prom_kg:peso, observacion:document.getElementById('eg-pe-obs').value.trim() }}});
      invalidateCache('pesadas'); await loadEntity('pesadas',true);
      toast('Pesada registrada — '+fn(peso)+' kg prom.','ok'); render();
    } catch(err) { toast(err.message,'err'); } finally { peSave.disabled=false; }
  };

  // Proyección — guardar peso objetivo y precio
  document.querySelectorAll('[id^="eg-proj-save-"]').forEach(btn => {
    btn.onclick = async () => {
      const rid = btn.dataset.rodeo;
      btn.disabled = true;
      await egSaveConfig_(rid, {
        pesoObjetivo: document.getElementById('eg-proj-peso-'+rid)?.value||'',
        precioProyectado: document.getElementById('eg-proj-precio-'+rid)?.value||'',
      });
      btn.disabled = false;
      toast('Guardado','ok'); render();
    };
  });

  // Cerrar lote (historial) — ahora se guarda en Sheets (entidad engorde_lotes)
  document.querySelectorAll('[id^="eg-cerrar-"]').forEach(btn => {
    btn.onclick = async () => {
      const rid = btn.dataset.rodeo;
      const r = rodeosTodos().find(x=>String(x.rodeo_id)===String(rid));
      if (!r) return;
      const fi = egFechaIngreso_(rid);
      const kgG = egKgGanadosHastaPesada_(rid);
      const gd = egGanDiaria_(rid);
      const convMS_ = egConversionMS_(rid, null, kgG); // sin corte de fecha: todo el historial de consumo del corral
      // Cesión interna enviada a otro corral (si este corral se cerró trasladando
      // sus animales a otro corral de Terminación en vez de vendiéndolos) — sin
      // esto, un corral que cierra por traslado interno mostraba costo de entrada
      // sin ningún ingreso que lo compense, dando una utilidad falsa negativa.
      // OJO: se fuerza 'ARS' en todo lo que se guarda acá — el registro de
      // Historial no debe depender de qué moneda estaba elegida en pantalla en
      // el momento puntual de tocar "Guardar"; queda en pesos crudos siempre,
      // y cada pantalla que lo lea después decide cómo mostrarlo.
      const cesEnvHist = egIngresoCesionEnviada_(rid, null, 'ARS');
      btn.disabled = true; btn.textContent = '⏳ Guardando...';
      try {
        await apiCall('create', { body: { entity: 'engorde_lotes', data: {
          rodeo_id: rid, nombre: r.nombre,
          fecha_apertura: fi||today(), fecha_cierre: today(),
          animales: egCantIngresada_(rid), kg_ganados: kgG, gan_diaria: gd||'',
          costo_alim: egCostoAlim_(rid, null, null, 'ARS'), costo_compra: egCostoCompra_(rid, false, 'ARS'),
          ing_ventas: egIngVentas_(rid, 'ARS'), ing_ces_enviada: cesEnvHist.total||'',
          kg_ms_consumidos: convMS_.kgMS||'', conversion_ms: convMS_.conv||'', costo_kg_ms: convMS_.costoKgMS||'',
        }}});
        invalidateCache('engorde_lotes');
        await loadEntity('engorde_lotes', true);
        toast('Lote guardado en historial','ok'); render();
      } catch(err) {
        btn.disabled = false; btn.textContent = '📋 Guardar en historial';
        toast('Error al guardar: ' + err.message, 'err');
      }
    };
  });

  // Eliminar lote
  document.querySelectorAll('[data-del-lote]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.delLote;
      if (!confirm('¿Eliminar este lote del historial?')) return;
      btn.disabled = true;
      try {
        await apiCall('delete', { body: { entity: 'engorde_lotes', id } });
        invalidateCache('engorde_lotes');
        await loadEntity('engorde_lotes', true);
        toast('Lote eliminado','ok'); render();
      } catch(err) {
        btn.disabled = false;
        toast('Error al eliminar: ' + err.message, 'err');
      }
    };
  });

  attachTableDeleteEvents('pesadas','pesada_id');
}

// ── ENGORDE — funciones auxiliares ───────────────────────────────────────
function egGetCorralId() {
  return S.engordeCorralId || '';
}
function egSetCorralId(val) {
  S.engordeCorralId = val;
}
// Configuración por corral — persiste en Sheets (entidad config_corral), una fila por rodeo_id.
// Se cachea en S.cache.config_corral igual que cualquier otra entidad (loadEntity).
// Fallback de lectura a localStorage SOLO para datos viejos cargados antes de esta migración
// (así no se "pierden" configuraciones ya guardadas mientras el usuario no las vuelve a tocar).
function egConfig_(rodeoId) {
  const fila = (S.cache.config_corral || []).find(c => String(c.rodeo_id) === String(rodeoId));
  if (fila) {
    return {
      kgIngreso: fila.kg_ingreso || '',
      precioCompra: fila.precio_compra || '',
      precioStock: fila.precio_stock || '',
      pesoObjetivo: fila.peso_objetivo || '',
      precioProyectado: fila.precio_proyectado || '',
      precioStockEsKg: fila.precio_stock_es_kg || '',
      fechaInicio: fila.fecha_inicio || '',
      stockInicial: fila.stock_inicial || '',
    };
  }
  // Fallback legacy a localStorage (datos previos a la migración a Sheets)
  try { return JSON.parse(localStorage.getItem('eg_cfg') || '{}')[rodeoId] || {}; } catch(e) { return {}; }
}
// Devuelve lista de { producto_id, fecha_baja } de productos inactivos para un corral
// Lee rodeo_productos de S.cache o catalogs (lo que esté disponible)
function egRodeoProductosTodos_() {
  return S.cache.rodeo_productos || (S.catalogs && S.catalogs.rodeo_productos) || [];
}
function egProductosInactivos_(rodeoId) {
  return egRodeoProductosTodos_()
    .filter(x => String(x.rodeo_id) === String(rodeoId) && String(x.activo).toUpperCase() !== 'TRUE');
}
// Devuelve true si el producto está activo para ese corral en la fecha indicada
function egEsProductoActivo_(rodeoId, productoId, fecha) {
  const todos = egRodeoProductosTodos_();
  const reg = todos.find(x => String(x.rodeo_id) === String(rodeoId) && String(x.producto_id) === String(productoId));
  if (!reg) return true; // no registrado → activo por defecto
  if (String(reg.activo).toUpperCase() === 'TRUE') return true; // marcado activo
  if (!reg.fecha_baja) return false; // inactivo sin fecha → siempre inactivo
  return String(fecha || today()) < String(reg.fecha_baja); // activo solo antes de la fecha de baja
}
// Guarda la configuración del corral en Sheets (asíncrono). Hace merge: solo pisa los
// campos que vienen en cfg, deja el resto como estaba. Actualiza el caché local optimistamente
// para que la UI refleje el cambio sin esperar el round-trip, y revierte si falla.
async function egSaveConfig_(rodeoId, cfg) {
  const dataApi = {};
  if (cfg.kgIngreso !== undefined) dataApi.kg_ingreso = cfg.kgIngreso;
  if (cfg.precioCompra !== undefined) dataApi.precio_compra = cfg.precioCompra;
  if (cfg.precioStock !== undefined) dataApi.precio_stock = cfg.precioStock;
  if (cfg.pesoObjetivo !== undefined) dataApi.peso_objetivo = cfg.pesoObjetivo;
  if (cfg.precioProyectado !== undefined) dataApi.precio_proyectado = cfg.precioProyectado;
  if (cfg.precioStockEsKg !== undefined) dataApi.precio_stock_es_kg = cfg.precioStockEsKg;
  if (cfg.fechaInicio !== undefined) dataApi.fecha_inicio = cfg.fechaInicio;
  if (cfg.stockInicial !== undefined) dataApi.stock_inicial = cfg.stockInicial;

  // Actualización optimista del caché local
  if (!S.cache.config_corral) S.cache.config_corral = [];
  let fila = S.cache.config_corral.find(c => String(c.rodeo_id) === String(rodeoId));
  if (fila) Object.assign(fila, dataApi);
  else S.cache.config_corral.push(Object.assign({ rodeo_id: rodeoId }, dataApi));

  try {
    await apiCall('saveConfigCorral', { body: { rodeo_id: rodeoId, data: dataApi } });
  } catch (e) {
    toast('No se pudo guardar en el servidor: ' + e.message, 'err');
    await loadEntity('config_corral', true); // revertir al estado real del servidor
  }
}
// Lotes cerrados de Terminación (Historial) — ahora persisten en Sheets (entidad
// engorde_lotes), ya no en localStorage del navegador. Se mapea de las columnas
// snake_case de la hoja al mismo shape camelCase que ya usaba el resto del código,
// para no tener que tocar buildEngordeHistorial_ ni el resto de las pantallas.
function egLotes_() {
  return (S.cache.engorde_lotes || []).map(l => ({
    id: l.lote_id, rodeoId: String(l.rodeo_id), nombre: l.nombre,
    fechaApertura: l.fecha_apertura, fechaCierre: l.fecha_cierre,
    animales: Number(l.animales)||0, kgGanados: Number(l.kg_ganados)||0,
    ganDiaria: (l.gan_diaria!==''&&l.gan_diaria!==undefined&&l.gan_diaria!==null) ? Number(l.gan_diaria) : null,
    costoAlim: Number(l.costo_alim)||0, costoCompra: Number(l.costo_compra)||0,
    ingVentas: Number(l.ing_ventas)||0, ingCesEnviada: Number(l.ing_ces_enviada)||0,
    // Lotes cerrados antes de esta actualización no tienen estos tres campos —
    // quedan en null y la tabla los muestra como "—" en vez de 0 (que sería engañoso).
    conversionMS: (l.conversion_ms!==''&&l.conversion_ms!==undefined&&l.conversion_ms!==null) ? Number(l.conversion_ms) : null,
    costoKgMS: (l.costo_kg_ms!==''&&l.costo_kg_ms!==undefined&&l.costo_kg_ms!==null) ? Number(l.costo_kg_ms) : null,
  }));
}

// Migración única: si hay configuraciones de corral guardadas en localStorage (eg_cfg)
// de antes de que esto pasara a vivir en Sheets, las sube al servidor automáticamente
// la primera vez que se detectan, así no se pierden por limpiar caché o cambiar de equipo.
// Se marca con una bandera en localStorage para no repetir la migración en cada carga.
async function migrarConfigCorralLegacy_() {
  try {
    if (localStorage.getItem('eg_cfg_migrado')) return;
    const legacy = JSON.parse(localStorage.getItem('eg_cfg') || '{}');
    const rodeoIds = Object.keys(legacy || {});
    if (!rodeoIds.length) { localStorage.setItem('eg_cfg_migrado', '1'); return; }

    const yaEnSheets = new Set((S.cache.config_corral || []).map(c => String(c.rodeo_id)));
    let migrados = 0;
    for (const rid of rodeoIds) {
      if (yaEnSheets.has(String(rid))) continue; // ya migrado antes, no pisar
      const cfg = legacy[rid] || {};
      const tieneAlgo = cfg.kgIngreso || cfg.precioCompra || cfg.precioStock || cfg.pesoObjetivo || cfg.precioProyectado;
      if (!tieneAlgo) continue;
      await egSaveConfig_(rid, cfg);
      migrados++;
    }
    localStorage.setItem('eg_cfg_migrado', '1');
    if (migrados > 0) {
      toast('✓ Se recuperaron ' + migrados + ' configuración(es) de corral guardadas localmente y se subieron a la planilla.', 'ok');
      render();
    }
  } catch (e) { /* silencioso — no bloquea la carga de la app */ }
}

function egStock_(rodeoId) {
  const row = (S.stock || []).find(r => String(r.rodeo_id) === String(rodeoId));
  return row ? (row.stock || 0) : 0;
}
function egPesadas_(rodeoId) {
  return (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(rodeoId))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
}
function egVentas_(rodeoId) {
  return (S.cache.ventas || []).filter(v => String(v.rodeo_id) === String(rodeoId));
}
function egConsumos_(rodeoId, hastaFecha) {
  const todos = (S.cache.consumos_insumos || []).filter(c => String(c.rodeo_id) === String(rodeoId));
  return hastaFecha ? todos.filter(c => String(c.fecha) <= hastaFecha) : todos;
}

// Conversión alimenticia (materia seca) de un corral, hasta una fecha de corte.
// Función única reutilizada en la ficha de Costos, las tarjetas del Dashboard
// general y el cierre de lote del Historial — así los tres lugares muestran
// siempre el mismo número, calculado de la misma forma.
// kgProducidos: kg vivo ganado en el mismo corte (ej. egKgGanadosHastaPesada_).
function egConversionMS_(rodeoId, hastaFecha, kgProducidos) {
  const productos = (S.catalogs && S.catalogs.productos) || (S.cache.productos || []);
  const prodPorId = Object.fromEntries(productos.map(p => [String(p.producto_id), p]));
  // Admite coma decimal (formato argentino, ej: "88,5") además de punto — si se
  // guardó con coma, Number() directo da NaN y silenciosamente lo trataba como 0.
  const numMS_ = v => Number(String(v == null ? '' : v).trim().replace(',', '.')) || 0;
  let kgMS = 0, costoTotal = 0, hayAlimSinMS = false, huboConsumos = false;
  egConsumos_(rodeoId, hastaFecha).forEach(c => {
    const p = prodPorId[String(c.producto_id)];
    if (p && p.categoria === 'Veterinaria') return;
    huboConsumos = true;
    const ms = p ? numMS_(p.materia_seca_pct) : 0;
    const cant = Number(c.cantidad) || 0;
    // Costo real de ESTE consumo (kg tal cual × precio vigente a su fecha) — se
    // suma siempre, sea o no que el producto tenga % de MS cargado.
    costoTotal += cant * egPrecioVigenteProducto_(c.producto_id, c.fecha);
    if (ms > 0) kgMS += cant * ms / 100;
    else hayAlimSinMS = true;
  });
  const conv = (kgProducidos > 0 && kgMS > 0) ? kgMS / kgProducidos : null;
  // El costo por kg de MS solo es válido si TODO el alimento tenía su % de MS
  // cargado — si falta alguno, costoTotal incluye kg que kgMS no está contando,
  // y el cociente quedaría inflado sin ningún aviso.
  const costoKgMS = (kgMS > 0 && !hayAlimSinMS) ? costoTotal / kgMS : null;
  // Diagnóstico legible cuando NO se puede mostrar la conversión — para que la
  // tarjeta explique la causa en vez de desaparecer sin avisar nada.
  let motivoSinDato = null;
  if (!huboConsumos) motivoSinDato = 'Este corral todavía no tiene consumos de alimento registrados.';
  else if (kgMS === 0) motivoSinDato = 'Ningún alimento consumido por este corral tiene % de materia seca cargado en Productos.';
  else if (!(kgProducidos > 0)) motivoSinDato = 'Todavía no hay kg ganados registrados (falta una segunda pesada).';
  return { kgMS, costoTotal, conv, costoKgMS, hayAlimSinMS, motivoSinDato };
}
// Devuelve el precio unitario vigente de un producto a una fecha dada —
// es el precio_unitario de la última compra registrada ANTES o EN esa fecha.
// Si no hay compras previas, usa el precio promedio histórico como fallback.
function egPrecioVigenteProducto_(productoId, fecha) {
  const compras = (S.cache.compras_insumos || [])
    .filter(c => String(c.producto_id) === String(productoId) && (Number(c.precio_unitario) || 0) > 0)
    // v331 -- dos precios el mismo día: gana el ÚLTIMO cargado (compra_id mayor), no uno al azar
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (Number(b.compra_id) || 0) - (Number(a.compra_id) || 0));
  if (!compras.length) return 0;
  // Precio vigente = última compra anterior o igual a la fecha del consumo
  const vigente = fecha
    ? compras.find(c => String(c.fecha) <= String(fecha))
    : compras[0];
  return vigente ? Number(vigente.precio_unitario) || 0 : Number(compras[compras.length-1].precio_unitario) || 0;
}

function egCostoPromProducto_(productoId) {
  // Mantener compatibilidad — usa precio promedio ponderado por cantidad
  const compras = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(productoId));
  const cant = compras.reduce((s, c) => s + (Number(c.cantidad) || 0), 0);
  const costo = compras.reduce((s, c) => s + (Number(c.precio_unitario) || 0) * (Number(c.cantidad) || 0), 0);
  return cant > 0 ? costo / cant : 0;
}
function egCostoAlim_(rodeoId, hastaFecha, categoria, monedaOverride) {
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const moneda = monedaOverride || S.engordeMoneda || 'ARS';
  // Cotización DEL DÍA DE CADA CONSUMO, no la de hoy — un kilo de maíz
  // consumido hace 4 meses costó una cantidad de dólares específica ESE día,
  // no lo que indica la cotización actual. Sumar primero en pesos y convertir
  // recién al final con la cotización de hoy mezclaría meses distintos a un
  // tipo de cambio que no corresponde a ninguno de ellos.
  return egConsumos_(rodeoId, hastaFecha).reduce((s, c) => {
    if (categoria) {
      const prod = productos.find(p => String(p.producto_id) === String(c.producto_id));
      if (!prod || prod.categoria !== categoria) return s;
    }
    // Usar precio vigente a la fecha del consumo (no promedio global)
    const importeARS = (Number(c.cantidad) || 0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
    return s + convertirAMoneda_(importeARS, c.fecha, moneda);
  }, 0);
}
function egKgVend_(rodeoId) {
  return egVentas_(rodeoId).reduce((s, v) => s + (Number(v.peso_campo_kg) || 0), 0);
}
function egIngVentas_(rodeoId, monedaOverride) {
  const moneda = monedaOverride || S.engordeMoneda || 'ARS';
  // Cotización del día DE CADA VENTA — la plata de una venta de hace 3 meses
  // valía otra cantidad de dólares ese día, no la de hoy.
  return egVentas_(rodeoId).reduce((s, v) => {
    const importeARS = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || 0)) || 0;
    return s + convertirAMoneda_(importeARS, v.fecha_salida, moneda);
  }, 0);
}
function egFechaIngreso_(rodeoId) {
  // Preferimos "Saldo inicial" para la fecha de ingreso (no distorsiona la GDP).
  // Si el corral no tiene Saldo inicial (ej: ingresó por traslado directo desde otro
  // rodeo, sin un Saldo inicial separado), usamos la fecha del primer Traslado recibido.
  const movs = (S.cache.movimientos || [])
    .filter(m => String(m.rodeo_destino_id) === String(rodeoId) && m.tipo === 'Saldo inicial')
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (movs.length) return movs[0].fecha;
  // Fallback 1: cualquier movimiento de entrada (traslado o saldo inicial) al rodeo
  const todos = (S.cache.movimientos || [])
    .filter(m => String(m.rodeo_destino_id) === String(rodeoId))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (todos.length) return todos[0].fecha;
  // Fallback 2: Fecha de inicio cargada manualmente en el ABM de Corrales
  // (corrales que ya venían funcionando antes de empezar a usar el sistema,
  // sin movimiento histórico cargado todavía).
  const cfg = egConfig_(rodeoId);
  return cfg.fechaInicio || null;
}
function egKgIngreso_(rodeoId, ignorarOverride) {
  // Prioridad 1: ABM de Corrales (Config Corral) — el usuario lo controla explícitamente
  // y puede corregir datos incorrectos del movimiento de entrada.
  // ignorarOverride=true se usa SOLO para mostrar el valor "real" del movimiento como
  // referencia en la propia ABM (sino el texto "Movimiento: X" quedaba mostrando el
  // valor ya pisado por la excepción manual, en vez del dato crudo real).
  const cfg = egConfig_(rodeoId);
  if (!ignorarOverride && Number(cfg.kgIngreso) > 0) return Number(cfg.kgIngreso);

  // Prioridad 2: peso_prom_kg del movimiento de entrada (Saldo inicial o Traslado)
  const movs = (S.cache.movimientos || [])
    .filter(m => String(m.rodeo_destino_id) === String(rodeoId) && m.tipo === 'Saldo inicial')
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const movEntrada = movs.length ? movs[0] : (S.cache.movimientos || [])
    .filter(m => String(m.rodeo_destino_id) === String(rodeoId))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))[0];
  if (movEntrada && Number(movEntrada.peso_prom_kg) > 0) return Number(movEntrada.peso_prom_kg);

  // Prioridad 3: parseo de "XXX kg" en las observaciones
  if (movEntrada) {
    const match = String(movEntrada.observaciones || '').match(/(\d+)\s*kg/);
    if (match) return Number(match[1]);
  }
  return 0;
}
function egCantIngresada_(rodeoId) {
  const movs = S.cache.movimientos || [];
  // Animales ingresados al corral = Saldo inicial + Traslados recibidos
  // (un corral de Terminación puede recibir animales directamente por traslado,
  // sin pasar por un Saldo inicial separado).
  const saldos = movs.filter(m => String(m.rodeo_destino_id) === String(rodeoId) && m.tipo === 'Saldo inicial')
    .reduce((s, m) => s + (Number(m.cantidad) || 0), 0);
  const traslados = movs.filter(m => String(m.rodeo_destino_id) === String(rodeoId) && (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual'))
    .reduce((s, m) => s + (Number(m.cantidad) || 0), 0);
  const totalMovs = saldos + traslados;
  if (totalMovs > 0) return totalMovs;
  // Fallback: Stock inicial cargado manualmente en el ABM de Corrales, para corrales
  // sin movimiento histórico cargado todavía. Es solo referencial — el stock REAL
  // del sistema (S.stock) sigue calculándose exclusivamente desde movimientos.
  const cfg = egConfig_(rodeoId);
  return Number(cfg.stockInicial) || 0;
}
function egKgIngresados_(rodeoId) {
  // ANTES: cantidad total × UN SOLO peso (el de la primera entrada) — si un
  // corral recibe más de un lote a pesos distintos (ej: 189 cab. a 336 kg de
  // Recría + 18 cab. a 565 kg de otro corral), esto aplicaba el peso del primer
  // lote a TODAS las cabezas, inflando o desinflando "Kg ingresados" según el
  // caso. Ahora suma cantidad×peso de CADA movimiento de entrada por separado;
  // la excepción manual de la ABM (Kg prom. de ingreso) queda como corrección
  // puntual SOLO para los movimientos que no traigan su propio peso, en vez de
  // pisar el total entero.
  const movs = S.cache.movimientos || [];
  const entradas = movs.filter(m => String(m.rodeo_destino_id) === String(rodeoId) &&
    (m.tipo === 'Saldo inicial' || m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual'));
  if (entradas.length) {
    const cfg = egConfig_(rodeoId);
    const kgOverride = Number(cfg.kgIngreso) || 0;
    return entradas.reduce((s, m) => {
      const peso = Number(m.peso_prom_kg) || kgOverride;
      return s + (Number(m.cantidad)||0) * peso;
    }, 0);
  }
  // Fallback: corral sin movimientos, cargado a mano en la ABM (altas previas al sistema)
  const cfg = egConfig_(rodeoId);
  return (Number(cfg.stockInicial)||0) * (Number(cfg.kgIngreso)||0);
}
function egCostoCompra_(rodeoId, ignorarOverride, monedaOverride, hastaFecha) {
  // hastaFecha es OPCIONAL — si no se pasa, se comporta exactamente igual que
  // antes (todo el historial, sin filtrar). Se agrega para poder acotarla al
  // mismo corte que ya usa egIngresoCesionEnviada_() — antes, "Cesión interna
  // recibida" (acá) y "Cesión enviada" (la contracara, en el otro corral) no
  // tenían el mismo tope de fecha, así que un traslado posterior al corte
  // podía sumar de un lado y no del otro para el MISMO movimiento.
  const movs = (S.cache.movimientos || []).filter(m => !hastaFecha || (m.fecha||'') <= hastaFecha);
  const rodeosTodosMap = Object.fromEntries(rodeosTodos().map(r=>[String(r.rodeo_id),r]));
  const moneda = monedaOverride || S.engordeMoneda || 'ARS';
  // OJO — cotización DEL DÍA DE CADA MOVIMIENTO, no la de hoy: un Saldo inicial
  // cargado hace 7 meses representó una cantidad de dólares específica ESE día,
  // no lo que indica la cotización actual. (Nota histórica: antes esta función
  // devolvía ARS crudo y dejaba que fm()/egFmon_() convirtiera UNA sola vez con
  // la cotización de HOY al mostrar — eso arregló el bug de doble conversión,
  // pero mezclaba meses distintos a un tipo de cambio que no correspondía a
  // ninguno. Ahora se convierte cada movimiento con SU PROPIA fecha, y se suma
  // ya en la moneda final — las pantallas que muestran este resultado deben
  // usar fnMoneda_(), NO fm()/egFmon_(), para no volver a convertir de más.)

  // Prioridad 0: ABM de Corrales tiene precio de entrada → úsalo para TODOS los
  // movimientos de entrada de este corral (reemplaza el precio del movimiento).
  // ignorarOverride=true se usa SOLO para mostrar el valor "real" del movimiento
  // como referencia en la propia ABM.
  const cfg = egConfig_(rodeoId);
  if (!ignorarOverride && Number(cfg.precioCompra) > 0) {
    const cantTotal = egCantIngresada_(rodeoId);
    const precioABM = Number(cfg.precioCompra);
    // Sin una fecha propia (es un valor manual, no un movimiento), se usa la
    // fecha de ingreso del corral como mejor referencia disponible.
    const fechaRef = egFechaIngreso_(rodeoId) || today();
    return convertirAMoneda_(cantTotal * precioABM, fechaRef, moneda);
  }

  function costoExplicito_(m) {
    const cant = Number(m.cantidad) || 0;
    const peso = Number(m.peso_prom_kg) || 0;
    const pKg = Number(m.precio_kg) || 0;
    const pCab = Number(m.precio_cabeza) || 0;
    if (pKg > 0 && peso > 0) return cant * peso * pKg;
    if (pCab > 0) return cant * pCab;
    return 0;
  }

  // Saldo inicial × precio (cabeza o kg)
  const saldos = movs.filter(m=>m.tipo==='Saldo inicial'&&String(m.rodeo_destino_id)===String(rodeoId));
  const costoSaldo = saldos.reduce((s,m)=>s+convertirAMoneda_(costoExplicito_(m), m.fecha, moneda),0);

  // Traslados recibidos: si el traslado trae precio cargado manualmente (cabeza o kg)
  // (ej: el origen ya no tiene su propio Saldo inicial, o el traslado representa
  // una compra que ingresa directo al corral), se usa ese costo explícito.
  // Si no tiene precio cargado, se valoriza automáticamente según la cesión interna
  // (categoría + peso del rodeo de origen al momento del traslado).
  const cesiones = movs.filter(m=>(m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual')&&String(m.rodeo_destino_id)===String(rodeoId));
  const costoCesion = cesiones.reduce((s,m)=>{
    const cant = Number(m.cantidad)||0;
    const explicito = costoExplicito_(m);
    let costoARS;
    if (explicito > 0) {
      costoARS = explicito;
    } else {
      const rodeoO = rodeosTodosMap[String(m.rodeo_origen_id)];
      const pesO = (S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoO = pesO[0]?Number(pesO[0].peso_prom_kg)||0:0;
      costoARS = valorizarRodeo_(rodeoO||{categoria:'novillo'},cant,pesoO);
    }
    return s + convertirAMoneda_(costoARS, m.fecha, moneda);
  },0);

  return costoSaldo + costoCesion;
}
// Desglosa el costo de entrada de egCostoCompra_ en dos orígenes distintos:
// "externo" (Saldo inicial + cesiones que vienen de Recría/Cría/compra directa —
// lo que el Dashboard cuenta como "Stock inicial + Cesiones de Recría") e
// "interno" (cesiones recibidas de OTRO corral de Terminación — lo que el
// Dashboard excluye porque se cancela con la "Cesión enviada" del corral que
// las mandó). El TOTAL sigue siendo exactamente el mismo que egCostoCompra_();
// esto solo lo separa para que Comparación/Excel puedan reconciliar directo
// contra el Dashboard sin tener que restar "Cesión enviada" a mano — antes,
// "Costo de compra" mezclaba las dos cosas en una sola columna sin avisar.
function egCostoCompraDesglose_(rodeoId, ignorarOverride, monedaOverride, hastaFecha) {
  const total = egCostoCompra_(rodeoId, ignorarOverride, monedaOverride, hastaFecha);
  const cfg = egConfig_(rodeoId);
  if (!ignorarOverride && Number(cfg.precioCompra) > 0) {
    // Con excepción manual activa no hay forma de saber qué parte del total
    // "manual" corresponde a cada origen — se muestra todo como externo,
    // ya que la excepción reemplaza al detalle real de todos modos.
    return { externo: total, interno: 0 };
  }
  const movs = (S.cache.movimientos || []).filter(m => !hastaFecha || (m.fecha||'') <= hastaFecha);
  const rodeosTodosMap = Object.fromEntries(rodeosTodos().map(r=>[String(r.rodeo_id),r]));
  const rodeosEngIds = new Set(rodeosEngordeValidos_().map(r => String(r.rodeo_id)));
  const moneda = monedaOverride || S.engordeMoneda || 'ARS';
  function costoExplicito_(m) {
    const cant = Number(m.cantidad) || 0;
    const peso = Number(m.peso_prom_kg) || 0;
    const pKg = Number(m.precio_kg) || 0;
    const pCab = Number(m.precio_cabeza) || 0;
    if (pKg > 0 && peso > 0) return cant * peso * pKg;
    if (pCab > 0) return cant * pCab;
    return 0;
  }
  const saldos = movs.filter(m=>m.tipo==='Saldo inicial'&&String(m.rodeo_destino_id)===String(rodeoId));
  const costoSaldo = saldos.reduce((s,m)=>s+convertirAMoneda_(costoExplicito_(m), m.fecha, moneda),0); // Saldo inicial siempre es "externo"
  const cesiones = movs.filter(m=>(m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual')&&String(m.rodeo_destino_id)===String(rodeoId));
  let interno = 0, externoCesiones = 0;
  cesiones.forEach(m => {
    const cant = Number(m.cantidad)||0;
    const explicito = costoExplicito_(m);
    let costoMov;
    if (explicito > 0) {
      costoMov = explicito;
    } else {
      const rodeoO = rodeosTodosMap[String(m.rodeo_origen_id)];
      const pesO = (S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const pesoO = pesO[0]?Number(pesO[0].peso_prom_kg)||0:0;
      costoMov = valorizarRodeo_(rodeoO||{categoria:'novillo'},cant,pesoO);
    }
    costoMov = convertirAMoneda_(costoMov, m.fecha, moneda);
    if (rodeosEngIds.has(String(m.rodeo_origen_id))) interno += costoMov;
    else externoCesiones += costoMov;
  });
  return { externo: costoSaldo + externoCesiones, interno };
}
// Contracara de egCostoCompra_: cuando un corral de Terminación ENVÍA animales a
// OTRO corral de Terminación (ej: para cerrar un corral y consolidar en otro), el
// costo de entrada que ya se reconoce en el corral destino no tenía ningún ingreso
// espejo en el corral de origen — su ficha mostraba solo la baja de stock, sin
// ninguna renta que compense los costos que ese corral acumuló (alimentación,
// sanidad, sueldo prorrateado). Esto usa el MISMO dato del traslado (peso_prom_kg
// × precio_kg, o precio_cabeza, o — si no se cargó precio — la auto-valorización
// por categoría/peso, igual que egCostoCompra_) para reconocerlo como "Cesión
// interna enviada" en el panel de Ingresos del corral de origen.
// OJO: esto es solo para la FICHA INDIVIDUAL de un corral — no se usa en los
// consolidados (Dashboard / "todos los corrales" / Margen Bruto), porque ahí el
// movimiento ya se cancela solo (ver el filtro !rodeosEngIds.has(origen) agregado
// en buildEngordeDashboard_ y en el resumen "todos los corrales" de esta función).
function egIngresoCesionEnviada_(rodeoId, hastaFecha, monedaOverride) {
  // Cotización DEL DÍA DE CADA TRASLADO — igual que egCostoCompra_. Se puede
  // forzar 'ARS' con monedaOverride para el guardado en Historial, que debe
  // quedar en pesos crudos sin importar qué moneda esté elegida en pantalla
  // en el momento de guardar (si no, el valor guardado dependería de un
  // detalle de la UI al momento de tocar el botón, no de la operación en sí).
  const moneda = monedaOverride || S.engordeMoneda || 'ARS';
  const movs = (S.cache.movimientos || []).filter(m =>
    (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') &&
    String(m.rodeo_origen_id) === String(rodeoId) &&
    (!hastaFecha || (m.fecha||'') <= hastaFecha)
  );
  const rodeosEngIds = new Set(rodeosEngordeValidos_().map(r => String(r.rodeo_id)));
  const r = rodeosTodos().find(rr => String(rr.rodeo_id) === String(rodeoId));
  const enviados = movs.filter(m => rodeosEngIds.has(String(m.rodeo_destino_id)) && String(m.rodeo_destino_id) !== String(rodeoId));
  let total = 0, cant = 0, kg = 0;
  enviados.forEach(m => {
    const c = Number(m.cantidad) || 0;
    const peso = Number(m.peso_prom_kg) || 0;
    const pKg = Number(m.precio_kg) || 0;
    const pCab = Number(m.precio_cabeza) || 0;
    let importeARS;
    if (pKg > 0 && peso > 0) importeARS = c * peso * pKg;
    else if (pCab > 0) importeARS = c * pCab;
    else {
      // Sin precio cargado: auto-valorizar con el peso propio de ESTE corral
      // (origen) a la fecha del traslado — mismo criterio que usa egCostoCompra_
      // del lado del corral que recibe.
      const pesO = (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(rodeoId) && String(p.fecha) <= String(m.fecha)).sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
      const pesoO = pesO[0] ? Number(pesO[0].peso_prom_kg) || 0 : 0;
      importeARS = valorizarRodeo_(r || {categoria:'novillo'}, c, pesoO);
      if (pesoO) kg += c * pesoO;
    }
    if (peso) kg += c * peso;
    cant += c;
    total += convertirAMoneda_(importeARS, m.fecha, moneda);
  });
  return { total, cant, kg };
}
function egKgStockEstimado_(rodeoId, corte, stockOverride) {
  const stk = stockOverride !== undefined ? stockOverride
    : (corte ? Math.max(0, (stockPorRodeoACorte_(corte)[String(rodeoId)]||0)) : egStock_(rodeoId));
  if (!stk) return 0;
  const pes = corte ? egPesadas_(rodeoId).filter(p=>(p.fecha||'')<=corte) : egPesadas_(rodeoId);
  if (!pes.length) {
    const kgIng = egKgIngreso_(rodeoId);
    return kgIng ? stk * kgIng : 0;
  }
  const ultimaPesada = pes[pes.length-1];
  // ANTES: stock total × peso de la ÚLTIMA pesada, sin importar si esa pesada
  // es anterior a una cesión recibida más tarde. Si corral 2 recibió 18 cab. a
  // 565 kg DESPUÉS de la última pesada (que solo vio a las 189 originales a
  // 336 kg), aplicarles el promedio de esa pesada vieja a las 18 nuevas está
  // mal — todavía no las pesaron juntas, así que se quedan a su peso de
  // ingreso hasta la próxima pesada que sí las incluya.
  const movs = S.cache.movimientos || [];
  const entradasPosterioresAPesada = movs.filter(m =>
    String(m.rodeo_destino_id) === String(rodeoId) &&
    (m.tipo === 'Saldo inicial' || m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') &&
    (m.fecha||'') > ultimaPesada.fecha && (!corte || (m.fecha||'') <= corte)
  );
  if (!entradasPosterioresAPesada.length) {
    // Caso normal: todo el stock actual ya fue visto en la última pesada.
    return stk * Number(ultimaPesada.peso_prom_kg);
  }
  const cantNueva = Math.min(stk, entradasPosterioresAPesada.reduce((s,m)=>s+(Number(m.cantidad)||0),0));
  // Cálculo: kg de las entradas nuevas a su propio peso de ingreso (topeado al
  // stock actual, por si hubo ventas/mortandad de esas mismas cabezas nuevas
  // antes de esta foto), más el resto del stock (los que ya estaban antes de
  // la última pesada) al peso de esa pesada.
  const cantEntradasNuevasTotal = entradasPosterioresAPesada.reduce((s,m)=>s+(Number(m.cantidad)||0),0);
  const kgEntradasNuevas = entradasPosterioresAPesada.reduce((s,m)=>s+(Number(m.cantidad)||0)*(Number(m.peso_prom_kg)||0),0);
  const kgNuevasAjustado = cantEntradasNuevasTotal>0 ? kgEntradasNuevas * (cantNueva / cantEntradasNuevasTotal) : 0;
  const stkAntiguo = Math.max(0, stk - cantNueva);
  return stkAntiguo * Number(ultimaPesada.peso_prom_kg) + kgNuevasAjustado;
}
function egKgGanadosHastaPesada_(rodeoId, corte, stockOverride) {
  const pes = corte ? egPesadas_(rodeoId).filter(p=>(p.fecha||'')<=corte) : egPesadas_(rodeoId);
  if (!pes.length) return 0;
  const ultima = pes[pes.length-1];
  const fechaLimite = corte || today();
  // OJO — dos bugs corregidos acá:
  // 1) Ventas y cesiones YA tienen su propio peso conocido al momento de salir
  //    (no dependen de ninguna pesada) — antes esto solo contaba las que pasaron
  //    HASTA LA FECHA DE LA ÚLTIMA PESADA, mientras que las columnas "Kg
  //    vendidos"/"Kg cedidos" del resto del reporte muestran el total hasta el
  //    CORTE. Si hubo ventas o cesiones después de la última pesada cargada,
  //    "Kg ganados" las ignoraba y el número no cerraba contra esas columnas.
  // 2) "kg en stock" usaba la cantidad que tenía el corral EN EL MOMENTO DE LA
  //    PESADA (ultima.cantidad) — si después de esa pesada salieron animales por
  //    venta o cesión, esa cantidad vieja ya no es el stock actual, y sumar el
  //    peso de esos animales DOS VECES (una acá con la cantidad vieja, otra en
  //    kgVendHP/kgCedidoHP) inflaba el total. Ahora usa el stock ACTUAL (al
  //    corte), no el de la pesada.
  const kgVendHP = egVentas_(rodeoId)
    .filter(v => String(v.fecha_salida) <= String(fechaLimite))
    .reduce((s, v) => s + (Number(v.peso_campo_kg) || 0), 0);
  const kgCedidoHP = egIngresoCesionEnviada_(rodeoId, fechaLimite).kg;
  const stockActual = stockOverride !== undefined ? stockOverride
    : Math.max(0, (corte ? (stockPorRodeoACorte_(corte)[String(rodeoId)]||0) : egStock_(rodeoId)));
  const kgStockPesada = stockActual * Number(ultima.peso_prom_kg);
  const kgIng = egKgIngresados_(rodeoId);
  return Math.max(0, kgVendHP + kgCedidoHP + kgStockPesada - kgIng);
}
function egGanDiaria_(rodeoId) {
  const fi = egFechaIngreso_(rodeoId);
  const kgIng = egKgIngreso_(rodeoId);
  if (!fi || !kgIng) return null;
  const fiDate = new Date(fi);

  // GPD ponderada por "animal-día": cada lote que salió (venta o cesión a otro
  // corral) ganó peso SOLO mientras estuvo en ESTE corral — desde el ingreso
  // hasta el día que se fue, con SU PROPIO peso de salida. Antes se usaba un
  // único punto final (la última pesada o la última venta) para todo el
  // corral, lo cual está mal si hubo ventas en varias tandas en fechas
  // distintas: cada tanda ganó kilos durante una cantidad de días distinta,
  // no todas hasta la fecha de la última venta.
  let sumKgGanado = 0, sumAnimalDias = 0;

  egVentas_(rodeoId)
    .filter(v => Number(v.peso_campo_kg) > 0 && Number(v.cant_animales) > 0)
    .forEach(v => {
      const cant = Number(v.cant_animales);
      const pesoProm = Number(v.peso_campo_kg) / cant;
      const dias = Math.round((new Date(v.fecha_salida) - fiDate) / 86400000);
      if (dias > 0) {
        sumKgGanado += cant * (pesoProm - kgIng);
        sumAnimalDias += cant * dias;
      }
    });

  // Cesión enviada a otro corral de Terminación: mismo criterio que una venta
  // — esos kilos se ganaron EN ESTE corral hasta el día que salieron, aunque
  // hayan salido por traslado interno en vez de venta (ver egIngresoCesionEnviada_).
  const rodeosEngIds = new Set(rodeosEngordeValidos_().map(r => String(r.rodeo_id)));
  (S.cache.movimientos || [])
    .filter(m => (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') &&
      String(m.rodeo_origen_id) === String(rodeoId) &&
      rodeosEngIds.has(String(m.rodeo_destino_id)))
    .forEach(m => {
      const cant = Number(m.cantidad) || 0;
      const peso = Number(m.peso_prom_kg) || 0;
      if (cant > 0 && peso > 0) {
        const dias = Math.round((new Date(m.fecha) - fiDate) / 86400000);
        if (dias > 0) {
          sumKgGanado += cant * (peso - kgIng);
          sumAnimalDias += cant * dias;
        }
      }
    });

  // Lo que TODAVÍA está en el corral (si queda stock) se pesa a la última
  // pesada disponible, y cuenta como "animal-días" hasta esa fecha.
  const stockActual = egStock_(rodeoId);
  if (stockActual > 0) {
    const pes = egPesadas_(rodeoId);
    if (pes.length) {
      const ultima = pes[pes.length - 1];
      const dias = Math.round((new Date(ultima.fecha) - fiDate) / 86400000);
      if (dias > 0) {
        sumKgGanado += stockActual * (Number(ultima.peso_prom_kg) - kgIng);
        sumAnimalDias += stockActual * dias;
      }
    }
  }

  return sumAnimalDias > 0 ? sumKgGanado / sumAnimalDias : null;
}
// Calcula la GPD (Ganancia de Peso Diaria) de CADA intervalo entre dos pesadas
// consecutivas de un corral — a diferencia de egGanDiaria_() (que da un único
// promedio desde el ingreso hasta la última pesada), esto permite ver pesada a
// pesada si la eficiencia de engorde se mantiene, mejora o cae.
// Devuelve un array ordenado cronológicamente. Cada intervalo trae:
//   pesada_id   → id de la pesada que CIERRA el intervalo (la más nueva de las dos)
//   fechaDesde/fechaHasta, dias, pesoDesde/pesoHasta, gpd
//   gpdAnterior → GPD del intervalo previo (null si es el primer intervalo)
//   bajo        → true si este intervalo tiene GPD menor al intervalo anterior
//                 (alerta: la eficiencia de engorde disminuyó entre estas pesadas)
function egGpdIntervalos_(rodeoId) {
  const pes = egPesadas_(rodeoId); // ya viene ordenado asc por fecha
  const intervalos = [];
  for (let i = 1; i < pes.length; i++) {
    const prev = pes[i - 1], cur = pes[i];
    const dias = Math.round((new Date(cur.fecha) - new Date(prev.fecha)) / 86400000);
    const pesoDesde = Number(prev.peso_prom_kg) || 0;
    const pesoHasta = Number(cur.peso_prom_kg) || 0;
    const gpd = dias > 0 ? (pesoHasta - pesoDesde) / dias : null;
    intervalos.push({
      pesada_id: cur.pesada_id, fechaDesde: prev.fecha, fechaHasta: cur.fecha,
      dias, pesoDesde, pesoHasta, gpd, gpdAnterior: null, bajo: false,
    });
  }
  // Compara cada intervalo contra el anterior para detectar caída de eficiencia
  for (let i = 1; i < intervalos.length; i++) {
    const gpdAnterior = intervalos[i - 1].gpd;
    intervalos[i].gpdAnterior = gpdAnterior;
    intervalos[i].bajo = (gpdAnterior != null && intervalos[i].gpd != null && intervalos[i].gpd < gpdAnterior);
  }
  return intervalos;
}
// Lista, para un conjunto de corrales, aquellos cuyo ÚLTIMO intervalo entre
// pesadas muestra una GPD menor a la del intervalo anterior — es decir, la
// eficiencia de engorde viene cayendo en las últimas dos pesadas cargadas.
function egCorralesGpdEnBaja_(rodeosEng) {
  const out = [];
  rodeosEng.forEach(r => {
    const intervalos = egGpdIntervalos_(r.rodeo_id);
    const ultimo = intervalos[intervalos.length - 1];
    if (ultimo && ultimo.bajo) {
      out.push({
        rodeo_id: r.rodeo_id, nombre: r.nombre, campo: campoNombre(r.campo_id),
        gpd: ultimo.gpd, gpdAnterior: ultimo.gpdAnterior, fecha: ultimo.fechaHasta,
      });
    }
  });
  return out;
}
function egFmon_(pesos, moneda) {
  if (moneda === 'USD') {
    const tc = tipoCambioVigente_(today());
    const val = tc ? Number(tc.valor || tc) : null;
    if (val && val > 0) return 'U$S ' + fn(Math.round(pesos / val), 0);
  }
  return '$ ' + fn(Math.round(pesos), 0);
}
// Formatea un monto en pesos usando la cotización del dólar VIGENTE A LA FECHA DE CORTE,
// no la de hoy. Se usa específicamente para el Stock valorizado (EF) — es lo único que
// se valúa "al cierre del período", así que su conversión a USD debe tomar la cotización
// de esa fecha de cierre. Todo lo demás (consumos, EI/altas de hacienda) ya se convierte
// con la cotización de su propia fecha de movimiento vía convertirAMoneda_(importe, fecha,
// moneda) en el cálculo — acá solo se resuelve el mismo criterio para el display de la EF.
function fmonACorte_(pesos, moneda, corte) {
  if (moneda === 'USD') {
    const tc = tipoCambioVigente_(corte);
    const val = tc ? Number(tc.valor || tc) : null;
    if (val && val > 0) return 'U$S ' + fn(Math.round(pesos / val), 0);
  }
  return '$ ' + fn(Math.round(pesos), 0);
}
function egPct_(a, b) { if (!b) return '—'; return (a / b * 100).toFixed(1) + '%'; }

// ── ENGORDE — construcción principal ─────────────────────────────────────
function buildEngorde() {
  const page = S.page;
  _memoEiTerminacionCampana_ = {}; // v315
  const rodeosEng = rodeosEngordeValidos_();
  const moneda = S.engordeMoneda || 'ARS';
  const fm = p => egFmon_(p, moneda);

  // Tabs de navegación
  const tabs = [
    { k: 'engorde', label: '📊 Dashboard' },
    { k: 'engorde_costos', label: '💲 Costos' },
    { k: 'engorde_comparacion', label: '⚖ Comparación' },
    { k: 'engorde_proyeccion', label: '📅 Proyección de Salidas' },
    { k: 'engorde_cierre', label: '🔮 Proyección de Costos' },
    { k: 'engorde_historial', label: '📋 Historial' },
  ];

  let h = `<div class="page-header">
    <div class="page-title">Resultado Económico Terminación</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      ${tabs.map(t => `<button class="radio-pill${page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.label}</button>`).join('')}
      <button onclick="S.engordeMoneda=S.engordeMoneda==='USD'?'ARS':'USD';render()"
        style="margin-left:auto;padding:6px 14px;border-radius:20px;border:none;cursor:pointer;font-size:13px;font-weight:600;background:var(--blue);color:#fff;display:flex;align-items:center;gap:6px">
        💵 ${moneda==='USD'?'Ver en ARS':'Ver en U$S'}
      </button>
    </div>
  </div>`;

  // Selector de Campaña + Campo (Costos) — MISMO estado que usa el Dashboard
  // (S._dashEngCampana / S._dashEngCampo), no una copia aparte: cambiás uno
  // y el otro queda sincronizado apenas cambiás de pestaña.
  if (page === 'engorde_costos') {
    const campanasCostosSel_ = [...new Set(
      (S.cache.campanas||[]).map(c=>c.nombre).filter(Boolean).filter(esCampanaValida_)
    )].sort((a,b)=>b.localeCompare(a));
    const campSelecCostosSel_ = S._dashEngCampana || (campanasCostosSel_.includes(campActivaNombre314_()) ? campActivaNombre314_() : campanasCostosSel_[0]) || ''; // v314
    const camposCostosSel_ = (S.catalogs && S.catalogs.campos) || [];
    h += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
        ${campanasCostosSel_.length
          ? `<select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:140px"
              onchange="S._dashEngCampana=this.value;render()">
              ${campanasCostosSel_.map(c=>`<option value="${c}" ${c===campSelecCostosSel_?'selected':''}>${c}${campEsActivaNombre314_(c)?' (activa)':''}</option>`).join('')}
            </select>`
          : '<span style="font-size:13px;color:var(--text3)">Sin campañas</span>'
        }
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-size:13px;font-weight:600;white-space:nowrap">Campo:</label>
        <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:160px"
          onchange="S._dashEngCampo=this.value;render()">
          <option value="">Todos los campos</option>
          ${camposCostosSel_.map(c=>`<option value="${c.campo_id}" ${String(c.campo_id)===String(S._dashEngCampo||'')?'selected':''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
    </div>`;
  }

  // Selector de corral (Proyección de Salidas y Proyección de Costos siguen
  // siendo por corral puntual — Costos ya no, desde que pasó a compartir el
  // mismo resumen por campaña que Dashboard; ver buildEngordeDashboard_).
  if (page === 'engorde_proyeccion' || page === 'engorde_cierre') {
    const campos = (S.catalogs && S.catalogs.campos) || [];
    h += `<div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-size:13px;font-weight:600;white-space:nowrap">Campo:</label>
        <select onchange="S._engCampoFiltro=this.value;egSetCorralId('');render()"
          style="padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);font-size:13px">
          <option value="">Todos los campos</option>
          ${campos.map(c=>`<option value="${c.campo_id}" ${String(S._engCampoFiltro||'')===String(c.campo_id)?'selected':''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-size:13px;font-weight:600;white-space:nowrap">Corral:</label>
        <select id="eg-selector-corral" data-action="cambiar-corral"
          onchange="egCambiarCorral(this.value)"
          style="padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);font-size:13px">
          <option value="">— Todos los corrales —</option>
          ${(() => {
            const corteSel = S._corteEng || today();
            const stockSel = stockPorRodeoACorte_(corteSel);
            let disponibles = rodeosEng.filter(r=>!S._engCampoFiltro||String(r.campo_id)===String(S._engCampoFiltro));
            // Un corral cerrado (stock 0) no tiene nada que proyectar, así que
            // se oculta acá (Proyección de Salidas / Proyección de Costos).
            disponibles = disponibles.filter(r=>(stockSel[String(r.rodeo_id)]||0) > 0);
            // Si el corral seleccionado quedó afuera (se vendió del todo, y estamos
            // en una pantalla que sí lo excluye), volvemos a "Todos los corrales".
            if (egGetCorralId() && !disponibles.some(r=>String(r.rodeo_id)===String(egGetCorralId()))) {
              egSetCorralId('');
            }
            return disponibles.map(r=>{
              const cerrado = (stockSel[String(r.rodeo_id)]||0) === 0;
              return `<option value="${r.rodeo_id}" ${String(r.rodeo_id)===String(egGetCorralId())?'selected':''}>${r.nombre} (${campoNombre(r.campo_id)})${cerrado?' — cerrado':''}</option>`;
            }).join('');
          })()}
        </select>
      </div>
    </div>`;
  }

  // v314 -- Costos de Terminación = pantalla de Alimentación y Veterinaria (la de Cría y Recría)
  if (page === 'engorde_costos') {
    const nomsC = (S.cache.campanas || []).map(c => c.nombre).filter(Boolean).filter(esCampanaValida_).sort((a, b) => b.localeCompare(a));
    const campNomC = S._dashEngCampana || (nomsC.includes(campActivaNombre314_()) ? campActivaNombre314_() : nomsC[0]) || '';
    const campObjC = (S.cache.campanas || []).find(c => c.nombre === campNomC);
    if (!campObjC) return h + '<div class="empty-state"><span class="ico">◌</span><div class="msg">Elegí una campaña.</div></div>';
    const campoC = S._dashEngCampo || '';
    const idsC = new Set(rodeosEng.filter(r => !campoC || String(r.campo_id) === String(campoC)).map(r => String(r.rodeo_id)));
    const activaC = campObjC.activa === true || String(campObjC.activa).toUpperCase() === 'TRUE';
    return h + buildCostosInsumos301_({ campSelec: campObjC.campana_id, campSelecObj: campObjC, esActiva: activaC, corte: S._corteEng || today(), campoSel: campoC, moneda, actFija: 'engorde', rodeosSet: idsC });
  }
  if (page === 'engorde') h += buildEngordeDashboard_(rodeosEng, fm);
  // engorde_costos ya no llama a buildEngordeDashboard_ — mostraba el mismo
  // panel de Ingresos/Egresos/Margen que Dashboard, redundante ahí. Costos
  // arma su propio selector (Campaña + Campo) y contenido más abajo, en el
  // bloque compartido if (page === 'engorde' || page === 'engorde_costos').
  else if (page === 'engorde_comparacion') h += buildEngordeComparacion_(rodeosEng, fm);
  else if (page === 'engorde_proyeccion') h += buildEngordeProyeccion_(egGetCorralId(), fm);
  else if (page === 'engorde_cierre') h += buildEngordeCierre_(egGetCorralId(), fm);
  else if (page === 'engorde_historial') h += buildEngordeHistorial_(rodeosEng, fm);

  // Formulario pesada y historial de pesadas → MOVIDOS a la pestaña Pesadas
  // (no se muestran en el Dashboard de Terminación)

  if (page === 'engorde' || page === 'engorde_costos') {
    const rodeosAllEng = (S.catalogs&&S.catalogs.rodeos)||[];
    const rodeosAllMap_ = Object.fromEntries(rodeosAllEng.map(r=>[String(r.rodeo_id),r]));
    // Mismo puente campaña-texto → catálogo real que se usa en
    // buildEngordeDashboard_ — esta tabla de detalle vive en una función
    // DISTINTA (buildEngorde, no buildEngordeDashboard_), así que antes no
    // tenía ningún filtro de campaña propio (ni siquiera de fecha de corte):
    // mostraba TODO el histórico siempre, sin importar qué campaña estuviera
    // elegida en el Dashboard de arriba.
    const corteEngDet_ = S._corteEng || today();
    // Misma fuente que buildEngordeDashboard_ (catálogo real de Campañas, no
    // texto libre de Ventas/Compras) — así el "puente" de acá abajo nunca
    // puede elegir una campaña por defecto distinta a la que muestra el
    // Dashboard cuando todavía no se tocó el selector.
    const campanasDet_ = [...new Set(
      (S.cache.campanas||[]).map(c=>c.nombre).filter(Boolean).filter(esCampanaValida_)
    )].sort((a,b)=>b.localeCompare(a));
    const campSelecDet_ = S._dashEngCampana || (campanasDet_.includes(campActivaNombre314_()) ? campActivaNombre314_() : campanasDet_[0]) || ''; // v314
    const campanaCatalogDet_ = (S.cache.campanas||[]).find(c => c.nombre === campSelecDet_);
    const esCampanaActivaDet_ = !!(campanaCatalogDet_ && (campanaCatalogDet_.activa===true || String(campanaCatalogDet_.activa).toUpperCase()==='TRUE'));
    const filtroCampanaDet_ = (fecha, campanaId) => {
      if (!campanaCatalogDet_) return (fecha||'') <= corteEngDet_;
      if (esCampanaActivaDet_ && (fecha||'') > corteEngDet_) return false;
      return campanaEfectiva_(fecha, campanaId) === String(campanaCatalogDet_.campana_id);
    };
    const movsAll = (S.cache.movimientos||[]).filter(m => filtroCampanaDet_(m.fecha, m.campana_id));
    const pesadasAll = S.cache.pesadas||[];

    // ── Detalle Cesiones recibidas de Recría ──────────────────────────────
    // Combina traslados reales + egresos_recria legacy (sin traslado real)
    const egresosRecAll = (S.cache.egresos_recria||[]).filter(e=>e.destino==='Engorde'&&rodeosEng.some(r=>String(r.rodeo_id)===String(e.rodeo_destino_id))&&filtroCampanaDet_(e.fecha, e.campana_id));
    // OJO — bug encontrado: antes solo chequeaba que el DESTINO fuera un
    // corral de Terminación, sin chequear el ORIGEN — así que cualquier
    // traslado interno de Terminación (corral→corral) se colaba acá como si
    // fuera una cesión recibida de Recría. Ahora exige además que el rodeo de
    // origen sea de actividad Recría, igual criterio que ya se usa en el
    // resto de las cesiones entre actividades.
    const cesionesRecTrasla_ = movsAll.filter(m=>{
      if (m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
      if (!rodeosEng.some(r=>String(r.rodeo_id)===String(m.rodeo_destino_id))) return false;
      const origen = rodeosAllMap_[String(m.rodeo_origen_id)];
      return origen && normAct_(origen.actividad)==='recria';
    });
    const cesionesRecLegacy_ = egresosRecAll.filter(e=>!cesionesRecTrasla_.some(m=>
      String(m.fecha)===String(e.fecha)&&String(m.rodeo_origen_id)===String(e.rodeo_id)&&
      String(m.rodeo_destino_id)===String(e.rodeo_destino_id)&&Number(m.cantidad)===Number(e.cant_animales)
    ));

    const todasCesRec = [
      ...cesionesRecTrasla_.map(m=>({
        fecha: m.fecha,
        origen: rodeoNombre(m.rodeo_origen_id),
        destino: rodeoNombre(m.rodeo_destino_id),
        cant: Number(m.cantidad)||0,
        peso: Number(m.peso_prom_kg)||(()=>{
          const pp=pesadasAll.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
          return pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        })(),
        precioKg: Number(m.precio_kg)||0,
        precioCabeza: Number(m.precio_cabeza)||0,
      })),
      ...cesionesRecLegacy_.map(e=>({
        fecha: e.fecha,
        origen: rodeoNombre(e.rodeo_id),
        destino: rodeoNombre(e.rodeo_destino_id),
        cant: Number(e.cant_animales)||0,
        peso: Number(e.peso_prom_kg)||0,
        precioKg: Number(e.precio_kg_cesion)||0,
        precioCabeza: Number(e.precio_cabeza_cesion)||0,
      })),
    ].sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));

    if (page === 'engorde_costos' && todasCesRec.length) {
      h += `<div class="panel"><div class="panel-title">⬇ Cesiones recibidas de Recría — detalle</div>
        <div class="tw"><table class="dt"><thead><tr>
          <th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th>
          <th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">Precio</th><th class="tr">Total</th>
        </tr></thead><tbody>`;
      let totCesRec=0;
      todasCesRec.forEach(c=>{
        const esPorCabeza = c.precioCabeza > 0;
        const total = esPorCabeza ? c.cant*c.precioCabeza : c.cant*c.peso*c.precioKg;
        const precioMostrar = esPorCabeza ? c.precioCabeza : c.precioKg;
        totCesRec+=total;
        h += `<tr${!precioMostrar?' style="background:rgba(200,150,40,0.06)"':''}>
          <td>${fd(c.fecha)}</td><td><strong>${c.origen}</strong></td><td>${c.destino}</td>
          <td class="tc">${fn(c.cant)}</td>
          <td class="tc">${c.peso?fn(c.peso)+' kg':'—'}</td>
          <td class="tr">${precioMostrar?'$ '+fn(precioMostrar)+(esPorCabeza?'/cab.':'/kg'):'<span style="color:var(--gold-text);font-size:11px">⚠ sin precio</span>'}</td>
          <td class="tr"><strong>${total?fm(total):'—'}</strong></td>
        </tr>`;
      });
      h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL cesiones recibidas</td>
        <td class="tr" style="color:var(--clay-text);font-size:15px">${fm(totCesRec)}</td></tr>`;
      h += `</tbody></table></div></div>`;
    }

    // ── Detalle Ventas ────────────────────────────────────────────────────
    // Mismo problema que las Cesiones: sin filtro de campaña ni de fecha,
    // traía siempre TODAS las ventas históricas de Terminación.
    const ventasEng = (S.cache.ventas||[]).filter(v=>rodeosEng.some(r=>String(r.rodeo_id)===String(v.rodeo_id))&&filtroCampanaDet_(v.fecha_salida, v.campana_id))
      .sort((a,b)=>String(a.fecha_salida||'').localeCompare(String(b.fecha_salida||'')));
    if (page === 'engorde_costos') {
      if (ventasEng.length) {
        h += `<div class="panel"><div class="panel-title">💰 Ventas — detalle</div>
          <div class="tw"><table class="dt"><thead><tr>
            <th>Fecha</th><th>Corral</th><th class="tc">Cab.</th>
            <th class="tr">Kg campo</th><th class="tr">Precio pactado</th><th class="tr">Importe liq.</th><th class="tr">Total</th>
          </tr></thead><tbody>`;
        let totVent=0;
        ventasEng.forEach(v=>{
          const cant=Number(v.cant_animales)||0, kg=Number(v.peso_campo_kg)||0;
          const pPact=Number(v.precio_pactado)||0, imLiq=Number(v.importe_liq)||0;
          const total=imLiq||(pPact*kg)||0;
          totVent+=total;
          h += `<tr${!imLiq?' style="background:rgba(200,150,40,0.04)"':''}>
            <td>${fd(v.fecha_salida)}</td><td><strong>${rodeoNombre(v.rodeo_id)}</strong></td>
            <td class="tc">${fn(cant)}</td>
            <td class="tr">${kg?fn(kg)+' kg':'—'}</td>
            <td class="tr">${pPact?'$ '+fn(pPact)+'/kg':'—'}</td>
            <td class="tr">${imLiq?fm(imLiq):'<span style="color:var(--gold-text);font-size:11px">pendiente</span>'}</td>
            <td class="tr"><strong>${total?fm(total):'—'}</strong></td>
          </tr>`;
        });
        h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL ventas</td>
          <td class="tr" style="color:var(--green-text);font-size:15px">${fm(totVent)}</td></tr>`;
        h += `</tbody></table></div></div>`;
      }
    } else if (page === 'engorde_resumen_viejo') { // v314 -- los resúmenes por producto se sacaron del Dashboard (están en Costos)
      // ── Resumen de Ventas por categoría de corral — reemplaza el detalle
      // línea por línea (que se movió a Costos), mismo patrón que Cría/Recría.
      if (ventasEng.length) {
        const porCategoriaVentaEng = {};
        ventasEng.forEach(v => {
          const rodeo = rodeosAllMap_[String(v.rodeo_id)];
          const cat = rodeo?.categoria || 'sin categoría';
          const kg = Number(v.peso_campo_kg)||0;
          const total = Number(v.importe_liq) || (Number(v.precio_pactado)*kg) || 0;
          if (!porCategoriaVentaEng[cat]) porCategoriaVentaEng[cat] = { cant: 0, cab: 0, kg: 0, total: 0 };
          porCategoriaVentaEng[cat].cant += 1;
          porCategoriaVentaEng[cat].cab += Number(v.cant_animales) || 0;
          porCategoriaVentaEng[cat].kg += kg;
          porCategoriaVentaEng[cat].total += total;
        });
        let totCabVentaEng=0, totKgVentaEng=0, totValVentaEng=0;
        h += `<div class="panel">
          <div class="panel-title">💰 Ventas — resumen por categoría</div>
          <div class="tw"><table class="dt"><thead><tr>
            <th>Categoría</th><th class="tc">Ventas</th><th class="tc">Cab.</th><th class="tr">Kg campo</th><th class="tr">Total</th>
          </tr></thead><tbody>`;
        Object.keys(porCategoriaVentaEng).sort().forEach(cat => {
          const d = porCategoriaVentaEng[cat];
          totCabVentaEng += d.cab; totKgVentaEng += d.kg; totValVentaEng += d.total;
          const catLabel = cat.charAt(0).toUpperCase() + cat.slice(1);
          h += `<tr><td><strong>${catLabel}</strong></td><td class="tc">${fn(d.cant)}</td><td class="tc">${fn(d.cab)}</td>
            <td class="tr">${d.kg?fn(d.kg)+' kg':'—'}</td><td class="tr"><strong>${fm(d.total)}</strong></td></tr>`;
        });
        h += `<tr style="background:var(--bg2);font-weight:800">
          <td class="tr">TOTAL ventas</td><td class="tc">${fn(ventasEng.length)}</td><td class="tc">${fn(totCabVentaEng)}</td>
          <td class="tr">${totKgVentaEng?fn(totKgVentaEng)+' kg':'—'}</td>
          <td class="tr" style="color:var(--green-text);font-size:15px">${fm(totValVentaEng)}</td>
        </tr>`;
        h += `</tbody></table></div>
          <div style="font-size:11px;color:var(--text3);margin-top:6px;padding:0 4px 4px">Detalle fecha por fecha en <a href="javascript:void(0)" onclick="goto('engorde_costos')">💲 Costos</a>.</div>
        </div>`;
      }
    }

    // 5) Detalle por corral + KPIs productivos — SACADO DE ACÁ. Convivía mal
    // con el Margen Bruto por campaña de más arriba: esta sección muestra la
    // vida COMPLETA de cada corral (desde que entró hasta hoy, sin límite de
    // campaña), mientras que el panel de arriba ya es un período contable
    // puntual — dos preguntas distintas que, mostradas juntas en la misma
    // pantalla, generaban confusión ("¿por qué la suma de los corrales no me
    // da el mismo Margen Bruto?"). Se mudó a la pestaña "Comparación", que es
    // su lugar natural. rodeosEngFiltLocal/corteEngLocal quedan igual, se
    // siguen usando más abajo para Mortandad.
    const _campFiltro = S._dashEngCampo || '';
    const rodeosEngFiltLocal = _campFiltro ? rodeosEng.filter(r=>String(r.campo_id)===String(_campFiltro)) : rodeosEng;
    const corteEngLocal = S._corteEng || today();

    // 6) Detalle de insumos consumidos (Alimentación/Veterinaria) — antes vivía
    // en una función vieja (scopeada por fecha de corte, ya eliminada por dead
    // code); se movió acá con el resto del detalle de Costos, ahora scopeado
    // por CAMPAÑA (misma fuente que el resto de esta pantalla) para que no
    // vuelva a desincronizarse con el resumen de arriba.
    const rodeosEngIdsLocal = new Set(rodeosEngFiltLocal.map(r=>String(r.rodeo_id)));
    if (page === 'engorde_costos') {
      const productosAllC = (S.catalogs && S.catalogs.productos) || (S.cache.productos || []);
      const prodPorIdC = Object.fromEntries(productosAllC.map(p=>[String(p.producto_id),p]));
      const consumosC = (S.cache.consumos_insumos||[]).filter(c => rodeosEngIdsLocal.has(String(c.rodeo_id)) && filtroCampanaDet_(c.fecha, c.campana_id));
      const detalleAlimC=[], detalleVetC=[];
      consumosC.forEach(c => {
        const pid = String(c.producto_id);
        const importe = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(pid, c.fecha);
        const row = {fecha:c.fecha, prod:prodPorIdC[pid]?.nombre||'—', unidad:prodPorIdC[pid]?.unidad||'', cant:Number(c.cantidad)||0, rodeo:rodeoNombre(c.rodeo_id), costo:importe};
        if (prodPorIdC[pid]?.categoria === 'Veterinaria') detalleVetC.push(row);
        else detalleAlimC.push(row);
      });
      // ── Resumen por producto — Maíz X kg, Concentrado X kg, etc. ────────
      // Agrupa el mismo detalle de abajo por producto, sumando cantidad
      // (en la unidad propia de cada insumo) y costo — para tener de un
      // vistazo cuánto se gastó en cada cosa, sin bajar al detalle.
      const buildResumenInsumoEng_ = (filas, titulo, icono) => {
        if (!filas.length) return '';
        const porProd = {};
        filas.forEach(d => {
          if (!porProd[d.prod]) porProd[d.prod] = { cant: 0, costo: 0, unidad: d.unidad };
          porProd[d.prod].cant += d.cant;
          porProd[d.prod].costo += d.costo;
        });
        let tot = 0;
        let t = `<div class="panel"><div class="panel-title">${icono} ${titulo} — resumen por producto</div>
          <div class="tw"><table class="dt"><thead><tr>
            <th>Producto</th><th class="tc">Cantidad</th><th class="tr">Costo</th>
          </tr></thead><tbody>`;
        Object.keys(porProd).sort((a,b)=>porProd[b].costo-porProd[a].costo).forEach(prod => {
          const d = porProd[prod];
          tot += d.costo;
          t += `<tr><td>${prod}</td><td class="tc">${fn(d.cant)} ${d.unidad||''}</td><td class="tr"><strong>${fm(d.costo)}</strong></td></tr>`;
        });
        t += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2" class="tr">TOTAL</td>
          <td class="tr" style="color:var(--clay-text);font-size:15px">${fm(tot)}</td></tr>`;
        t += `</tbody></table></div></div>`;
        return t;
      };
      h += buildResumenInsumoEng_(detalleAlimC, 'Alimentación e insumos', '🌾');
      h += buildResumenInsumoEng_(detalleVetC, 'Veterinaria', '💉');
      h += buildDetalleInsumosFiltrable_(detalleAlimC, '🌾 Alimentación — detalle', fm, true, 'engorde-costos-alim');
      h += buildDetalleInsumosFiltrable_(detalleVetC,  '💉 Veterinaria — detalle', fm, true, 'engorde-costos-vet');
    }

    // 7) Mortandad — al final (solo Dashboard, no se repite en Costos)
    const mortandadEngFilt = (S.cache.mortandad || []).filter(m => rodeosEngIdsLocal.has(String(m.rodeo_id)) && filtroCampanaDet_(m.fecha, m.campana_id));
    const mortEngTotal = mortandadEngFilt.reduce((s, m) => s + (Number(m.cantidad) || 1), 0);
    if (page === 'engorde' && mortEngTotal > 0) { // v314 -- una sola línea, como Cría y Recría
      const porRodTm = {};
      mortandadEngFilt.forEach(m => { const k = rodeoNombre(m.rodeo_id); porRodTm[k] = (porRodTm[k] || 0) + (Number(m.cantidad) || 1); });
      h += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 16px;background:var(--bg2);border-radius:8px;margin-bottom:16px;flex-wrap:wrap;gap:8px">
        <div style="font-size:13px;color:var(--text2)">💀 <strong>${fn(mortEngTotal)}</strong> muerte${mortEngTotal===1?'':'s'} en Terminación
          <span style="font-size:12px;color:var(--text3)">(${Object.entries(porRodTm).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+fn(v)).join(' · ')})</span>
          <span style="font-size:11px;color:var(--text3);margin-left:6px">— ya restadas del stock al cierre</span>
        </div>
        <button class="btn btn-ghost btn-sm" onclick="goto('mortandad')">☠ Ver en Mortandad</button>
      </div>`;
    }
    if (false) { // v314 -- panel rojo viejo de mortandad
      const mortEngPorRodeo = {};
      mortandadEngFilt.forEach(m => { mortEngPorRodeo[m.rodeo_id] = (mortEngPorRodeo[m.rodeo_id] || 0) + (Number(m.cantidad) || 1); });
      h += `<div class="panel" style="border:2px solid var(--red);background:rgba(200,50,50,0.06);margin-bottom:16px">
        <div class="panel-title" style="color:var(--red)">💀 Mortandad en Terminación</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px">`;
      Object.entries(mortEngPorRodeo).forEach(([rid,cant])=>{
        const r = rodeosEngFiltLocal.find(x=>String(x.rodeo_id)===String(rid));
        h += `<div style="background:rgba(200,50,50,0.15);border-radius:8px;padding:10px 16px;border:1px solid var(--red)">
          <div style="font-size:11px;font-weight:700;color:var(--red);text-transform:uppercase">${r?.nombre||'Rodeo '+rid}</div>
          <div style="font-size:26px;font-weight:800;color:var(--red)">${cant} <span style="font-size:13px">baja${cant>1?'s':''}</span></div>
        </div>`;
      });
      h += `<div style="background:rgba(200,50,50,0.25);border-radius:8px;padding:10px 16px;border:2px solid var(--red)">
        <div style="font-size:11px;font-weight:700;color:var(--red);text-transform:uppercase">Total</div>
        <div style="font-size:30px;font-weight:800;color:var(--red)">${mortEngTotal} <span style="font-size:13px">bajas</span></div>
      </div></div>
        <div style="font-size:12px;color:var(--red)">⚠ La mortandad no se contabiliza como egreso — su impacto está reflejado en el menor stock al cierre.</div>
      </div>`;
    }
  }

  return h;
}

function egUltimaPesada_(rodeoId) {
  const pesadas = (S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(rodeoId)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  if (!pesadas.length) return null;
  return { peso: Number(pesadas[0].peso_prom_kg)||0, fecha: pesadas[0].fecha };
}
function egDiasEngorde_(rodeoId) {
  const movs = (S.cache.movimientos||[]).filter(m=>m.tipo==='Saldo inicial'&&String(m.rodeo_destino_id)===String(rodeoId));
  if (!movs.length) return null;
  const fechaEntrada = movs.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)))[0].fecha;
  if (!fechaEntrada) return null;
  return Math.floor((new Date(today()) - new Date(fechaEntrada)) / 86400000);
}

// v314 -- Terminación: abre la pestaña Costos (Alimentación / Veterinaria)
function tmIrCostos314_(tipo) {
  S._ciTipo = tipo || 'Alimentación';
  S._ciAbiertos = {};
  goto('engorde_costos');
}
// v314 -- valor de un traslado de hacienda (mismo criterio que los totales del Dashboard de Terminación)
function valorTrasladoTm314_(m, rodeos) {
  const cant = Number(m.cantidad) || 0, pc = Number(m.precio_cabeza) || 0, pk = Number(m.precio_kg) || 0, peso = Number(m.peso_prom_kg) || 0;
  if (pc > 0) return { total: cant * pc, peso, precio: '$ ' + fn(pc) + '/cab.' };
  if (pk && peso) return { total: cant * peso * pk, peso, precio: '$ ' + fn(pk) + '/kg' };
  const pz = (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(m.rodeo_origen_id) && String(p.fecha) <= String(m.fecha)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const pesoO = pz[0] ? Number(pz[0].peso_prom_kg) || 0 : 0;
  const ro = rodeos.find(r => String(r.rodeo_id) === String(m.rodeo_origen_id));
  return { total: valorizarRodeo_(ro || { categoria: 'novillo' }, cant, pesoO), peso: pesoO, precio: '⚠ valor del mes' };
}
function buildDetallesHaciendaTm314_(d) {
  const { cesionesRec, cesionesRecTrasla, cesionesInternas, comprasEng, ventasEng, rodeos, moneda } = d;
  const fmm = (v, f) => fnMoneda_(convertirAMoneda_(v, f, moneda), moneda);
  let h = '';
  // Cesiones de Recría
  if (cesionesRec.length || cesionesRecTrasla.length) {
    const filas = cesionesRecTrasla.map(m => { const v = valorTrasladoTm314_(m, rodeos); return { fecha: m.fecha, or: rodeoNombre(m.rodeo_origen_id), de: rodeoNombre(m.rodeo_destino_id), cant: Number(m.cantidad) || 0, peso: v.peso, precio: v.precio, total: v.total }; })
      .concat(cesionesRec.map(e => { const c = Number(e.cant_animales) || 0, pc = Number(e.precio_cabeza_cesion) || 0, pk = Number(e.precio_kg_cesion) || 0, pz = Number(e.peso_prom_kg) || 0;
        return { fecha: e.fecha, or: rodeoNombre(e.rodeo_id), de: rodeoNombre(e.rodeo_destino_id), cant: c, peso: pz, precio: pc > 0 ? '$ ' + fn(pc) + '/cab.' : (pk ? '$ ' + fn(pk) + '/kg' : '⚠ sin precio'), total: pc > 0 ? c * pc : c * pz * pk }; }))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-cesrec')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>⬇ Cesiones de Recría · ${fn(filas.length)} · ${fnMoneda_(d.totalCesiones, moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('cesiones_recria')">Corregir en Cesiones a Terminación ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo origen</th><th>Corral destino</th><th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">Precio</th><th class="tr">Total</th></tr></thead><tbody>
      ${filas.map(f => `<tr><td>${fd(f.fecha)}</td><td><strong>${f.or}</strong></td><td>${f.de}</td><td class="tc">${fn(f.cant)}</td><td class="tc">${f.peso ? fn(f.peso) + ' kg' : '—'}</td><td class="tr">${f.precio}</td><td class="tr"><strong>${fmm(f.total, f.fecha)}</strong></td></tr>`).join('')}
      <tr style="background:var(--bg2);font-weight:800"><td colspan="6" class="tr">TOTAL cesiones de Recría</td><td class="tr">${fnMoneda_(d.totalCesiones, moneda)}</td></tr>
      </tbody></table></div></details>`;
  }
  // Cesión interna
  if (false && cesionesInternas.length && d.totalCesionInterna > 0) { // v320 -- fuera del Dashboard
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-cesint')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>🔄 Cesión interna entre corrales · ${fn(cesionesInternas.length)} · ${fnMoneda_(d.totalCesionInterna, moneda)}</span></summary>
      <div style="font-size:12px;color:var(--text3);margin:2px 0 8px">Está en Ingresos y en Egresos por el mismo monto: no cambia el margen.</div>
      <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Corral origen</th><th>Corral destino</th><th class="tc">Cab.</th><th class="tc">Kg prom.</th><th class="tr">Precio</th><th class="tr">Total</th></tr></thead><tbody>
      ${cesionesInternas.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).map(m => { const v = valorTrasladoTm314_(m, rodeos); return `<tr><td>${fd(m.fecha)}</td><td><strong>${rodeoNombre(m.rodeo_origen_id)}</strong></td><td>${rodeoNombre(m.rodeo_destino_id)}</td><td class="tc">${fn(m.cantidad)}</td><td class="tc">${v.peso ? fn(v.peso) + ' kg' : '—'}</td><td class="tr">${v.precio}</td><td class="tr"><strong>${fmm(v.total, m.fecha)}</strong></td></tr>`; }).join('')}
      </tbody></table></div></details>`;
  }
  // Compras
  if (comprasEng.length) {
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-compras')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>🛒 Compras de hacienda · ${fn(comprasEng.length)} · ${fnMoneda_(d.totalCompras, moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px"><a href="javascript:void(0)" onclick="goto('compras_hacienda')">Corregir en Compras de Hacienda ↗</a></div>
      <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Categoría</th><th>Rodeo destino</th><th class="tc">Cab.</th><th class="tr">Precio/cab.</th><th class="tr">Total</th><th>Vendedor</th></tr></thead><tbody>
      ${comprasEng.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).map(c => `<tr><td>${fd(c.fecha)}</td><td>${c.categoria || '—'}</td><td>${c.rodeo_id ? rodeoNombre(c.rodeo_id) : '—'}</td><td class="tc">${fn(c.cantidad)}</td><td class="tr">$ ${fn(c.precio_cabeza)}</td><td class="tr"><strong>${fmm(Number(c.importe_total) || 0, c.fecha)}</strong></td><td>${c.vendedor || '—'}</td></tr>`).join('')}
      </tbody></table></div></details>`;
  }
  // Ventas (resumen por categoría + venta por venta con ✎)
  if (ventasEng.length) {
    const porCat = {};
    ventasEng.forEach(v => {
      const cat = (rodeos.find(r => String(r.rodeo_id) === String(v.rodeo_id)) || {}).categoria || 'sin categoría';
      const tot = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || Number(v.cant_animales))) || 0;
      const q = porCat[cat] || (porCat[cat] = { n: 0, cab: 0, kg: 0, total: 0 });
      q.n++; q.cab += Number(v.cant_animales) || 0; q.kg += Number(v.peso_campo_kg) || 0; q.total += convertirAMoneda_(tot, v.fecha_salida, moneda);
    });
    h += `<details class="panel dash-det" ${dashDetAttrs_('tm-ventas')}>
      <summary class="panel-title"><span><span class="dd-flecha">▸</span>💰 Ventas · ${fn(ventasEng.length)} ventas · ${fnMoneda_(d.totalVentas, moneda)}</span></summary>
      <div style="font-size:12px;margin:2px 0 8px">✎ en cada venta para corregirla acá, o <a href="javascript:void(0)" onclick="goto('ventas')">ir a Ventas ↗</a></div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:4px 0">Resumen por categoría</div>
      <div class="tw"><table class="dt"><thead><tr><th>Categoría</th><th class="tc">Ventas</th><th class="tc">Cab.</th><th class="tr">Kg campo</th><th class="tr">Total</th></tr></thead><tbody>
      ${Object.keys(porCat).sort().map(k => { const q = porCat[k]; return `<tr><td><strong>${k.charAt(0).toUpperCase() + k.slice(1)}</strong></td><td class="tc">${fn(q.n)}</td><td class="tc">${fn(q.cab)}</td><td class="tr">${q.kg ? fn(q.kg) + ' kg' : '—'}</td><td class="tr"><strong>${fnMoneda_(q.total, moneda)}</strong></td></tr>`; }).join('')}
      </tbody></table></div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:12px 0 4px">Venta por venta</div>
      <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Corral</th><th class="tc">Cab.</th><th class="tr">Kg campo</th><th class="tr">Precio pactado</th><th class="tr">Importe liq.</th><th class="tr">Precio ($/cab.)</th><th class="tr">Total</th><th></th></tr></thead><tbody>
      ${ventasEng.slice().sort((a, b) => String(a.fecha_salida || '').localeCompare(String(b.fecha_salida || ''))).map(v => {
        const cant = Number(v.cant_animales) || 0, kg = Number(v.peso_campo_kg) || 0, pp = Number(v.precio_pactado) || 0, il = Number(v.importe_liq) || 0;
        const tot = il || (pp * (kg || cant)) || 0, totC = convertirAMoneda_(tot, v.fecha_salida, moneda);
        return `<tr${!il ? ' style="background:rgba(200,150,40,0.04)"' : ''}><td>${fd(v.fecha_salida)}</td><td><strong>${rodeoNombre(v.rodeo_id)}</strong></td><td class="tc">${fn(cant)}</td><td class="tr">${kg ? fn(kg) + ' kg' : '—'}</td><td class="tr">${pp ? '$ ' + fn(pp) + '/kg' : '—'}</td><td class="tr">${il ? fmm(il, v.fecha_salida) : '<span style="color:var(--gold-text);font-size:11px">pendiente</span>'}</td><td class="tr">${cant && tot ? fnMoneda_(totC / cant, moneda) : '—'}</td><td class="tr"><strong>${tot ? fnMoneda_(totC, moneda) : '—'}</strong></td><td class="tc"><button class="btn btn-ghost btn-sm" title="Editar esta venta" onclick="openEditModal('ventas','venta_id','${v.venta_id}')">✎</button></td></tr>`;
      }).join('')}
      <tr style="background:var(--bg2);font-weight:800"><td colspan="7" class="tr">TOTAL ventas</td><td class="tr">${fnMoneda_(d.totalVentas, moneda)}</td><td></td></tr>
      </tbody></table></div></details>`;
  }
  return h;
}
