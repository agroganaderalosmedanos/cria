
function productoOptionsHtml(productosList) {
  if (!productosList.length) return '<option value="">Sin productos cargados — creá uno con "+ nuevo producto"</option>';
  return productosList.map(p => `<option value="${p.producto_id}">${p.nombre} (${p.unidad || 'sin unidad'})</option>`).join('');
}
function productoFiltroOptionsHtml_(productosList) {
  // v301 -- activos primero (alfabético) y los inactivos al final, marcados
  const act = p => p.activo === true || String(p.activo).toUpperCase() === 'TRUE' || p.activo === undefined || p.activo === '';
  const ord = arr => arr.slice().sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }));
  const activos = ord(productosList.filter(act)), inactivos = ord(productosList.filter(p => !act(p)));
  return '<option value="">Todos los productos</option>' + activos.map(p => `<option value="${p.producto_id}">${p.nombre}</option>`).join('') +
    (inactivos.length ? `<optgroup label="Inactivos">${inactivos.map(p => `<option value="${p.producto_id}">${p.nombre}</option>`).join('')}</optgroup>` : '');
}

function buildInsumos() {
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const stockProductos = S.stockProductos || [];
  const compras = S.cache.compras_insumos || [];
  const consumos = S.cache.consumos_insumos || [];

  let h = `<div class="panel">
    <div class="panel-title">Registrar movimiento de insumos</div>
    <div class="fgrid">
      <div class="fg" style="min-width:280px"><label>Tipo</label>
        <div class="radio-group" id="in-tipo-group">
          <div class="radio-pill" data-tipo="Compra">Compra (entra stock)</div>
          <div class="radio-pill selected" data-tipo="Consumo">Consumo (sale stock)</div>
          <div class="radio-pill" data-tipo="Traslado">Traslado (entre campos)</div>
          <div class="radio-pill" data-tipo="Ajuste">Ajuste (+/-, sin costo)</div>
        </div>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="in-fecha" value="${today()}" onchange="const c=document.getElementById('in-campana-id'); if(c) c.innerHTML = svCampanaOptionsHtml_(this.value)"></div>
    </div>
    <div class="fgrid">
      <div class="fg" style="min-width:240px"><label>Producto <a href="javascript:void(0)" onclick="toggleNuevoProducto()" style="font-size:11px;margin-left:8px;font-weight:600">+ Nuevo producto</a></label>
        <select id="in-producto" onchange="actualizarCampoCompraInsumo_(); S._insKProd=this.value; insKardexRender351_()">${productoOptionsHtml(productos.filter(p => p.activo === true || String(p.activo).toUpperCase() === 'TRUE'))}</select>
      </div>
      <div class="fg"><label id="in-cantidad-label">Cantidad</label><input type="number" id="in-cantidad" placeholder="Ej: 500" min="0.01" step="0.01" oninput="inActualizarTotalCompra_()"></div>
      <div class="fg" id="in-costo-wrap">
        <label>Precio unitario</label>
        <input type="number" id="in-costo" placeholder="Ej: 300" min="0" step="0.01" oninput="inActualizarTotalCompra_()">
        <div id="in-costo-total-preview" style="font-size:12px;color:var(--green-text);margin-top:3px;font-weight:600"></div>
      </div>
      <div class="fg" id="in-proveedor-wrap"><label>Proveedor <span class="opt">(opcional)</span></label><input type="text" id="in-proveedor" placeholder="Nombre del proveedor"></div>
      <div class="fg" id="in-factura-wrap"><label>N° de factura <span class="opt">(opcional)</span></label><input type="text" id="in-nro-factura" placeholder="Ej: 0005-00000782"></div>
      <div class="fg" id="in-compra-campo-wrap" style="display:none"><label>Campo <span class="opt">(este producto se guarda por separado en cada campo)</span></label>
        <select id="in-compra-campo">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="in-campo-wrap" style="display:none"><label>Campo</label>
        <select id="in-campo" onchange="document.getElementById('in-rodeo').innerHTML = rodeoOptionsAgrupadoHtml_(rodeosConStockPorCampo_(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="in-rodeo-wrap" style="display:none"><label>Rodeo</label>
        <select id="in-rodeo">${rodeoOptionsAgrupadoHtml_(rodeosConStockTodosCampos_())}</select>
      </div>
      <div class="fg" id="in-traslado-origen-wrap" style="display:none"><label>Campo origen</label>
        <select id="in-traslado-origen">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="in-traslado-destino-wrap" style="display:none"><label>Campo destino</label>
        <select id="in-traslado-destino">${campos.map((c,i) => `<option value="${c.campo_id}" ${i===1?'selected':''}>${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="in-ajuste-campo-wrap" style="display:none"><label>Campo <span class="opt">(este producto se guarda por separado en cada campo)</span></label>
        <select id="in-ajuste-campo">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="in-campana-wrap" style="display:none;min-width:220px"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="in-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg" style="min-width:220px"><label id="in-obs-label">Observación</label><input type="text" id="in-obs" placeholder="Opcional"></div>
      <div class="fg" id="in-iatf-wrap" style="min-width:150px;justify-content:flex-end"><label style="display:flex;align-items:center;gap:6px;font-weight:600;cursor:pointer"><input type="checkbox" id="in-iatf" style="width:auto"> Es de IATF</label><span class="opt" style="font-size:11px">suma al Costo IATF</span></div>
    </div>
    <div id="in-nuevo-producto-panel" style="display:none;background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:12px;margin-top:4px;margin-bottom:10px">
      <div style="font-weight:600;font-size:13px;margin-bottom:8px">Nuevo producto</div>
      <div class="fgrid">
        <div class="fg"><label>Nombre</label><input type="text" id="np-nombre" placeholder="Ej: Núcleo proteico"></div>
        <div class="fg"><label>Categoría</label>
          <select id="np-categoria"><option value="Alimentación">Alimentación</option><option value="Veterinaria">Veterinaria</option></select>
        </div>
        <div class="fg"><label>Unidad</label><input type="text" id="np-unidad" placeholder="Ej: kg, litros, frascos, dosis"></div>
        <div class="fg"><label>Materia seca (%) <span style="font-weight:400;color:var(--text2);font-size:11px">— opcional, solo alimentos en kg</span></label><input type="number" id="np-ms" min="0" max="100" step="0.1" placeholder="Ej: 88 (maíz), 35 (silo)"></div>
      </div>
      <label style="display:flex;align-items:center;gap:7px;font-size:13px;margin-top:6px;cursor:pointer">
        <input type="checkbox" id="np-por-campo" style="width:auto">
        Se guarda por separado en cada campo (ej: rollos, silo) — si no, queda en un solo pozo de stock común
      </label>
      <label style="display:flex;align-items:center;gap:7px;font-size:13px;margin-top:4px;cursor:pointer">
        <input type="checkbox" id="np-produccion" style="width:auto">
        Producción propia (rollos, maíz, silo, pasturas): se valoriza con Precios del mes, no espera factura
      </label>
      <button class="btn btn-secondary" id="np-save" style="margin-top:10px">Crear y usar</button>
    </div>
    <button class="btn btn-primary" id="in-save" style="margin-top:6px">Registrar</button>
  </div>`;

  // v351 -- Insumos en 2 pestañas (Crist, 09/12/2026): Cargar (formulario +
  // movimientos del producto elegido, nunca todos juntos) y Stock (stock de cada
  // insumo + su planilla de entradas y salidas). Productos pasó a Configuración;
  // los precios por mes siguen en "Insumos — Precios del mes".
  const tab351 = S._insTab || 'cargar';
  const tabs351 = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
    ${[['cargar', '✏️ Cargar'], ['stock', '📦 Stock'], ['recuento', '🧮 Recuento físico']].map(([k, l]) => `<button class="btn ${tab351 === k ? 'btn-primary' : 'btn-secondary'}" onclick="S._insTab='${k}';render()">${l}</button>`).join('')}
    <span style="margin-left:auto;font-size:12px;color:var(--text3);align-self:center">Productos: Configuración › ABM · Precios por mes: <a href="javascript:void(0)" onclick="goto('insumos_precios')">Insumos — Precios del mes</a></span>
  </div>`;
  if (tab351 === 'cargar') {
    h = tabs351 + h + `<div class="panel"><div id="ins-kardex">${insKardex351_(insKardexProd351_(), 'cargar')}</div></div>`;
    return h;
  }
  if (tab351 === 'recuento') return tabs351 + insRecuento353_(); // v353
  h = tabs351;
  // v301 -- Aviso "sin precio": SOLO los productos cuyos consumos se valorizan
  // en $ 0 (ninguna compra con precio). Ya no lista cada compra en 0 de un
  // producto que tiene precio por otra factura, ni las cosechas de maíz
  // (Crist, 05/12/2026).
  {
    const conPrecio = new Set(compras.filter(c => Number(c.precio_unitario) > 0).map(c => String(c.producto_id)));
    const usados = {};
    consumos.forEach(c => {
      const pid = String(c.producto_id);
      if (conPrecio.has(pid)) return;
      const u = usados[pid] || (usados[pid] = { n: 0, cant: 0, primero: c.fecha, ultimo: c.fecha });
      u.n++; u.cant += Number(c.cantidad) || 0;
      if (String(c.fecha) < String(u.primero)) u.primero = c.fecha;
      if (String(c.fecha) > String(u.ultimo)) u.ultimo = c.fecha;
    });
    const pids = Object.keys(usados);
    if (pids.length) {
      const pm = {}; productos.forEach(p => { pm[String(p.producto_id)] = p; });
      h += `<div class="panel" style="border-color:var(--gold)"><div class="panel-title">⚠ Productos sin precio <span class="pill pill-gold">${pids.length}</span></div>
        <p style="font-size:12.5px;color:var(--text2);margin:0 0 8px">Se usaron y no tienen ninguna compra con precio: sus consumos suman $ 0 al margen. Cargá el precio en una de sus compras (✎ en el historial) o importá la factura.</p>
        <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7">${pids.sort((x, y) => String((pm[x] || {}).nombre || '').localeCompare(String((pm[y] || {}).nombre || ''), 'es')).map(pid => { const u = usados[pid], pr = pm[pid] || {}; return `<li><strong>${pr.nombre || 'Producto ' + pid}</strong> — ${fn(u.n)} consumo${u.n === 1 ? '' : 's'}, ${fn(u.cant, u.cant % 1 ? 2 : 0)} ${pr.unidad || ''} usados (${fd(u.primero)}${u.ultimo !== u.primero ? ' a ' + fd(u.ultimo) : ''})</li>`; }).join('')}</ul></div>`;
    }
  }
  // v352 -- Compras cargadas con precio y "PENDIENTE" en el N° de factura (falta la factura definitiva)
  {
    const pm = {}; productos.forEach(p => { pm[String(p.producto_id)] = p; });
    const facPend = compras.filter(c => Number(c.cantidad) > 0 && (/pend/i.test(String(c.nro_factura || '')) || /^Factura\s+pend/i.test(String(c.observaciones || ''))))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    if (facPend.length) {
      h += `<div class="panel" style="border-color:var(--gold)"><div class="panel-title">🧾 Compras con factura PENDIENTE <span class="pill pill-gold">${facPend.length}</span></div>
        <p style="font-size:12.5px;color:var(--text2);margin:0 0 8px">Tienen precio pero falta el N° de factura. Cuando llegue, tocá ✎ y poné el número (y el precio si cambió). <b>No la importes</b> con el importador de facturas: duplicaría el stock.</p>
        <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Producto</th><th class="tr">Cantidad</th><th class="tr">Precio</th><th>Proveedor</th><th></th></tr></thead><tbody>
        ${facPend.map(c => { const p = pm[String(c.producto_id)] || {}; return `<tr><td>${fd(c.fecha)}</td><td><strong>${p.nombre || '—'}</strong></td><td class="tr">${fn(Number(c.cantidad) || 0)} ${p.unidad || ''}</td><td class="tr">$ ${fn(Number(c.precio_unitario) || 0, 2)}</td><td>${c.proveedor || '—'}</td><td><div class="row-actions"><button class="icon-btn" data-edit="${c.compra_id}" data-entity="compras_insumos" data-idcol="compra_id" title="Poner el N° de factura">✎</button></div></td></tr>`; }).join('')}
        </tbody></table></div></div>`;
    }
  }
  h += `<div class="panel">
    <div class="panel-title" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Stock de insumos al
      <input type="date" id="in-stock-fecha" value="${S.insStockFecha || today()}" style="font-size:13px;padding:4px 8px;font-weight:400" onchange="S.insStockFecha=this.value; render()">
      <select id="in-stock-cat" style="font-size:13px;padding:4px 8px;font-weight:400" onchange="S.insStockCat=this.value; S.insStockProd=''; render()">
        <option value="">Todas las categorías</option>
        ${[...new Set(productos.map(p => p.categoria).filter(Boolean))].map(c => `<option value="${c}" ${S.insStockCat === c ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
      <select id="in-stock-prod" style="font-size:13px;padding:4px 8px;font-weight:400;max-width:260px" onchange="S.insStockProd=this.value; S._insStockVer=this.value; render()">
        <option value="">Todos los productos</option>
        ${productos.filter(p => (!S.insStockCat || p.categoria === S.insStockCat)).slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')).map(p => `<option value="${p.producto_id}" ${String(S.insStockProd) === String(p.producto_id) ? 'selected' : ''}>${p.nombre}${p.activo === true || String(p.activo).toUpperCase() === 'TRUE' ? '' : ' (inactivo)'}</option>`).join('')}
      </select>
      <button class="btn btn-secondary btn-sm" onclick="exportarInsumosExcel_()" style="margin-left:auto">⬇ Excel de todos los movimientos</button>
    </div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:8px">Elegí un producto arriba, o tocá <b>Ver movimientos</b> en uno, para ver su planilla de entradas y salidas.</div>
    <div id="in-stock-fecha-tabla">${buildStockInsumosAFecha_(S.insStockFecha || today(), S.insStockCat || '')}</div>
  </div>`;
  return h;
}

function buildInsumosHistorial_(compras, consumos, productoFiltro, categoriaFiltro, desde, hasta, campoFiltro, rodeoFiltro, traslados, ajustes) {
  const productosMap = {};
  ((S.catalogs && S.catalogs.productos) || []).forEach(p => { productosMap[p.producto_id] = p; });

  let comprasF = compras || [];
  let consumosF = consumos || [];
  let trasladosF = traslados || [];
  let ajustesF = ajustes || [];
  if (productoFiltro) {
    comprasF = comprasF.filter(c => String(c.producto_id) === String(productoFiltro));
    consumosF = consumosF.filter(c => String(c.producto_id) === String(productoFiltro));
    trasladosF = trasladosF.filter(t => String(t.producto_id) === String(productoFiltro));
    ajustesF = ajustesF.filter(a => String(a.producto_id) === String(productoFiltro));
  }
  if (categoriaFiltro) {
    comprasF = comprasF.filter(c => (productosMap[c.producto_id] || {}).categoria === categoriaFiltro);
    consumosF = consumosF.filter(c => (productosMap[c.producto_id] || {}).categoria === categoriaFiltro);
    trasladosF = trasladosF.filter(t => (productosMap[t.producto_id] || {}).categoria === categoriaFiltro);
    ajustesF = ajustesF.filter(a => (productosMap[a.producto_id] || {}).categoria === categoriaFiltro);
  }
  if (campoFiltro) {
    comprasF = comprasF.filter(c => String(c.campo_id || '') === String(campoFiltro));
    consumosF = consumosF.filter(c => String(c.campo_id || '') === String(campoFiltro));
    trasladosF = trasladosF.filter(t => String(t.campo_origen_id || '') === String(campoFiltro) || String(t.campo_destino_id || '') === String(campoFiltro));
    ajustesF = ajustesF.filter(a => String(a.campo_id || '') === String(campoFiltro));
  }
  if (rodeoFiltro) {
    // Las compras, traslados y ajustes no tienen rodeo, solo los consumos
    consumosF = consumosF.filter(c => String(c.rodeo_id || '') === String(rodeoFiltro));
    comprasF = []; // si filtrás por rodeo, no tiene sentido mostrar compras que son por campo
    trasladosF = [];
    ajustesF = [];
  }
  if (desde) { comprasF = comprasF.filter(c => String(c.fecha || '') >= desde); consumosF = consumosF.filter(c => String(c.fecha || '') >= desde); trasladosF = trasladosF.filter(t => String(t.fecha || '') >= desde); ajustesF = ajustesF.filter(a => String(a.fecha || '') >= desde); }
  if (hasta) { comprasF = comprasF.filter(c => String(c.fecha || '') <= hasta); consumosF = consumosF.filter(c => String(c.fecha || '') <= hasta); trasladosF = trasladosF.filter(t => String(t.fecha || '') <= hasta); ajustesF = ajustesF.filter(a => String(a.fecha || '') <= hasta); }

  let filas = [
    ...comprasF.map(c => {
      const p = productosMap[c.producto_id] || {};
      // Un registro con cantidad 0 no es una compra real — es solo un cambio de
      // precio vigente desde una fecha (lo carga el botón "Actualizar" de la
      // pantalla de Precios). Se etiqueta distinto para no confundirlo con una
      // compra de verdad.
      const esSoloPrecio = !(Number(c.cantidad) > 0);
      const detalle = esSoloPrecio
        ? 'Precio actualizado a $ ' + fn(Number(c.precio_unitario)||0) + ' desde esta fecha'
        : [!(Number(c.precio_unitario) > 0) ? '⚠ FALTA PRECIO' : '', c.precio_unitario ? 'P.Unit: $ ' + fn(c.precio_unitario) + (c.cantidad ? ' × ' + fn(c.cantidad) + ' = $ ' + fn((Number(c.precio_unitario)||0)*(Number(c.cantidad)||0)) : '') : '', c.proveedor ? 'Prov: ' + c.proveedor : '', c.observaciones || ''].filter(Boolean).join(' — ') || '—';
      return {
        fecha: c.fecha || '',
        tipoLabel: esSoloPrecio ? 'Cambio de precio' : 'Compra',
        tipoClass: esSoloPrecio ? 'pill-gold' : 'pill-green',
        producto: p.nombre || '(producto eliminado)', campo: '—', rodeo: '—',
        cantidad: Number(c.cantidad) || 0, unidad: p.unidad || '', detalle,
        entity: 'compras_insumos', idCol: 'compra_id', id: c.compra_id,
      };
    }),
    ...consumosF.map(c => {
      const p = productosMap[c.producto_id] || {};
      const detalle = (c.campana ? '<span class="pill pill-gold" style="margin-right:6px">' + c.campana + '</span>' : '') + (c.observaciones || (c.campana ? '' : '—'));
      return {
        fecha: c.fecha || '', tipoLabel: 'Consumo', tipoClass: 'pill-clay',
        producto: p.nombre || '(producto eliminado)',
        campo: c.campo_id ? campoNombre(c.campo_id) : '—', rodeo: c.rodeo_id ? rodeoNombre(c.rodeo_id) : '—',
        cantidad: Number(c.cantidad) || 0, unidad: p.unidad || '', detalle: detalle || '—',
        entity: 'consumos_insumos', idCol: 'consumo_id', id: c.consumo_id,
      };
    }),
    ...trasladosF.map(t => {
      const p = productosMap[t.producto_id] || {};
      return {
        fecha: t.fecha || '', tipoLabel: 'Traslado', tipoClass: 'pill-blue',
        producto: p.nombre || '(producto eliminado)',
        campo: (t.campo_origen_id ? campoNombre(t.campo_origen_id) : '—') + ' → ' + (t.campo_destino_id ? campoNombre(t.campo_destino_id) : '—'),
        rodeo: '—',
        cantidad: Number(t.cantidad) || 0, unidad: p.unidad || '', detalle: t.observaciones || '—',
        entity: 'traslados_insumos', idCol: 'traslado_id', id: t.traslado_id,
      };
    }),
    ...ajustesF.map(a => {
      const p = productosMap[a.producto_id] || {};
      const cant = Number(a.cantidad) || 0;
      return {
        fecha: a.fecha || '', tipoLabel: 'Ajuste', tipoClass: cant >= 0 ? 'pill-green' : 'pill-clay',
        producto: p.nombre || '(producto eliminado)',
        campo: a.campo_id ? campoNombre(a.campo_id) : '—', rodeo: '—',
        cantidad: cant, unidad: p.unidad || '', detalle: a.observaciones || '—',
        entity: 'ajustes_insumos', idCol: 'ajuste_id', id: a.ajuste_id,
      };
    }),
  ];

  if (!filas.length) {
    const todaviaCargando = S.cache.compras_insumos === undefined || S.cache.consumos_insumos === undefined;
    if (todaviaCargando) {
      return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando datos…</div></div>';
    }
    return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Todavía no hay registros. Cargá el primero arriba.</div></div>';
  }

  if (!S.sort) S.sort = {};
  const sortState = S.sort.historialInsumos || { key: 'fecha', dir: 'desc' };
  filas = [...filas].sort((a, b) => {
    let va = a[sortState.key], vb = b[sortState.key];
    if (va == null) va = ''; if (vb == null) vb = '';
    const na = Number(va), nb = Number(vb);
    const numeric = va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb);
    const cmp = numeric ? (na - nb) : String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' });
    return sortState.dir === 'asc' ? cmp : -cmp;
  });

  const cols = [
    { key: 'fecha', label: 'Fecha' }, { key: 'tipoLabel', label: 'Tipo' }, { key: 'producto', label: 'Producto' },
    { key: 'campo', label: 'Campo' }, { key: 'rodeo', label: 'Rodeo' }, { key: 'cantidad', label: 'Cantidad' }, { key: 'detalle', label: 'Detalle' },
  ];
  let h = `<div class="section-label">Historial <span class="count-badge" style="margin-left:6px">${filas.length}</span></div>
  <div class="tw"><table class="dt"><thead><tr>`;
  cols.forEach(c => {
    const activo = sortState.key === c.key;
    const flecha = activo ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '';
    h += `<th class="sortable-th" onclick="sortHistorialInsumos('${c.key}')" style="cursor:pointer;user-select:none" title="Ordenar por ${c.label}">${c.label}${flecha}</th>`;
  });
  h += '<th class="col-actions-sticky"></th></tr></thead><tbody>';
  filas.forEach(f => {
    h += `<tr>
      <td>${fd(f.fecha)}</td>
      <td><span class="pill ${f.tipoClass}">${f.tipoLabel}</span></td>
      <td>${f.producto}</td>
      <td>${f.campo}</td>
      <td>${f.rodeo}</td>
      <td>${fn(f.cantidad)} ${f.unidad}</td>
      <td>${f.detalle}</td>
      <td class="col-actions-sticky"><div class="row-actions">
        <button class="icon-btn" data-edit="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Editar">✎</button>
        <button class="icon-btn danger" data-del="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Eliminar">✕</button>
      </div></td>
    </tr>`;
  });
  h += '</tbody></table></div>';
  return h;
}

// ══════════════════════════════════════════════════════════════════════
// v260 — STOCK DE INSUMOS A UNA FECHA + EXCEL DE MOVIMIENTOS
// ══════════════════════════════════════════════════════════════════════
// Misma lógica que getStockProductos_ del backend (compras + ajustes suman,
// consumos restan, traslados mueven entre campos sin cambiar el total),
// pero contando solo los movimientos con fecha <= la fecha elegida.
function insStockAFecha_(fecha) {
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const res = {};
  productos.forEach(p => { res[String(p.producto_id)] = { total: 0, porCampo: {} }; });
  const sumar = (pid, cid, cant, alTotal) => {
    const r = res[String(pid)]; if (!r) return;
    if (alTotal) r.total += cant;
    if (cid) r.porCampo[String(cid)] = (r.porCampo[String(cid)] || 0) + cant;
  };
  const ok = f => !fecha || String(f || '') <= fecha;
  (S.cache.compras_insumos || []).forEach(c => { if (ok(c.fecha)) sumar(c.producto_id, c.campo_id, Number(c.cantidad) || 0, true); });
  (S.cache.consumos_insumos || []).forEach(c => { if (ok(c.fecha)) sumar(c.producto_id, c.campo_id, -(Number(c.cantidad) || 0), true); });
  (S.cache.traslados_insumos || []).forEach(t => {
    if (!ok(t.fecha)) return;
    const cant = Number(t.cantidad) || 0;
    sumar(t.producto_id, t.campo_origen_id, -cant, false);
    sumar(t.producto_id, t.campo_destino_id, cant, false);
  });
  (S.cache.ajustes_insumos || []).forEach(a => { if (ok(a.fecha)) sumar(a.producto_id, a.campo_id, Number(a.cantidad) || 0, true); });
  return res;
}

function buildStockInsumosAFecha_(fecha, categoria) {
  if (S.cache.compras_insumos === undefined || S.cache.consumos_insumos === undefined) {
    return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando datos…</div></div>';
  }
  const productos = ((S.catalogs && S.catalogs.productos) || []).filter(p => (!categoria || p.categoria === categoria) && (!S.insStockProd || String(p.producto_id) === String(S.insStockProd))); // v353 -- combo Producto
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const st = insStockAFecha_(fecha);
  // Control: a la fecha de hoy (o después) tiene que dar igual que el stock
  // que calcula el backend. Si no da, se avisa en vez de mostrar otro número.
  const controlar = fecha >= today() && (S.stockProductos || []).length;
  const backend = {}; (S.stockProductos || []).forEach(p => { backend[String(p.producto_id)] = p; });
  let difieren = 0;
  const filas = productos.map(p => {
    const pid = String(p.producto_id), r = st[pid] || { total: 0, porCampo: {} };
    const pc = esPorCampo_(p.por_campo);
    const total = pc ? Object.values(r.porCampo).reduce((a, b) => a + b, 0) : r.total;
    let dif = false;
    if (controlar && backend[pid]) {
      const b = backend[pid];
      if (pc) dif = campos.some(c => Math.abs(((b.stock_por_campo || {})[c.campo_id] || 0) - (r.porCampo[String(c.campo_id)] || 0)) > 0.001);
      else dif = Math.abs((Number(b.stock) || 0) - r.total) > 0.001;
    }
    if (dif) difieren++;
    return { p, pc, total, porCampo: r.porCampo, dif };
  }).filter(f => S.insStockProd || f.total !== 0 || Object.values(f.porCampo).some(v => v !== 0) || String(f.p.activo).toUpperCase() === 'TRUE' || f.p.activo === true);
  if (!filas.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay productos para mostrar.</div></div>';
  const n = v => (v ? fn(v) : '—');
  let h = '';
  if (difieren) h += `<div style="font-size:12px;color:var(--red);margin-bottom:8px">⚠ ${difieren} producto(s) no coinciden con el stock actual del sistema (posible movimiento con fecha futura). Revisalos en el historial.</div>`;
  h += `<div class="tw"><table class="dt"><thead><tr><th>Producto</th><th>Categoría</th><th class="tr">Total</th>${campos.map(c => `<th class="tr">${c.nombre}</th>`).join('')}<th>Unidad</th><th></th></tr></thead><tbody>`;
  filas.forEach(f => {
    const pend352 = insPendientes352_(f.p.producto_id).reduce((a, c) => a + (Number(c.cantidad) || 0), 0);
    h += `<tr${f.dif ? ' style="background:var(--red-bg,#fdecea)"' : ''}><td><strong>${f.p.nombre}</strong>${f.pc ? ' <span class="pill pill-gold" style="font-size:10px">por campo</span>' : ''}${pend352 > 0 ? ` <span class="pill pill-gold" style="font-size:11px;font-weight:700" title="Ingresos sin precio: se completan con la factura">⏳ Pendiente de factura: ${fn(pend352, pend352 % 1 ? 2 : 0)} ${f.p.unidad || ''}</span>` : ''}</td>
      <td style="font-size:12px;color:var(--text2)">${f.p.categoria || '—'}</td>
      <td class="tr"><strong>${fn(f.total)}</strong></td>
      ${campos.map(c => `<td class="tr">${f.pc ? n(f.porCampo[String(c.campo_id)] || 0) : '<span style="color:var(--text3)">común</span>'}</td>`).join('')}
      <td style="font-size:12px;color:var(--text2)">${f.p.unidad || ''}</td>
      <td class="tr"><a href="javascript:void(0)" style="font-weight:600;white-space:nowrap" onclick="S._insStockVer=(String(S._insStockVer)==='${f.p.producto_id}'?'':'${f.p.producto_id}');render()">${String(S._insStockVer) === String(f.p.producto_id) ? 'Ocultar' : 'Ver movimientos'}</a></td></tr>`;
    if (String(S._insStockVer) === String(f.p.producto_id)) h += `<tr><td colspan="${campos.length + 5}" style="background:var(--bg2);padding:12px 14px"><div id="ins-kardex">${insKardex351_(f.p.producto_id, 'stock')}</div></td></tr>`;
  });
  h += '</tbody></table></div>';
  return h;
}
window.renderStockInsumosAFecha_ = function () {
  const el = document.getElementById('in-stock-fecha-tabla');
  if (el) el.innerHTML = buildStockInsumosAFecha_(S.insStockFecha || today(), S.insStockCat || '');
};

// Excel: hoja "Stock" (a la fecha "Hasta" del historial, o a la fecha del
// panel de stock, o a hoy) + hoja "Movimientos" con el saldo corrido de cada
// insumo (por campo si el producto se guarda por campo). Respeta los filtros
// del historial: categoría, producto, campo, rodeo, desde y hasta.
window.exportarInsumosExcel_ = async function () {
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
    const v = id => (document.getElementById(id) || {}).value || '';
    const fCat = v('in-hist-filtro-categoria'), fProd = v('in-hist-filtro-producto'), fRodeo = v('in-hist-filtro-rodeo');
    let fCampo = v('in-hist-filtro-campo');
    if (fCampo && !((S.catalogs && S.catalogs.campos) || []).some(c => String(c.campo_id) === String(fCampo))) fCampo = '';
    const desde = v('in-hist-desde'), hasta = v('in-hist-hasta');
    const fechaStock = hasta || S.insStockFecha || today();
    const campos = (S.catalogs && S.catalogs.campos) || [];
    const productos = ((S.catalogs && S.catalogs.productos) || []).filter(p => (!fCat || p.categoria === fCat) && (!fProd || String(p.producto_id) === String(fProd)));
    const prodMap = {}; productos.forEach(p => { prodMap[String(p.producto_id)] = p; });
    // Fecha como número de serie de Excel (evita el corrimiento de un día por zona horaria)
    const aFecha = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86400000 : (s || ''); };
    const hdrStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, name: 'Arial', sz: 10 }, fill: { fgColor: { rgb: '3F5A2A' } }, alignment: { vertical: 'center', wrapText: true } };
    const base = { font: { name: 'Arial', sz: 10 } };
    const numFmt = '#,##0;-#,##0;"-"';

    // ── Hoja Stock
    const st = insStockAFecha_(fechaStock);
    const aoaS = [['Stock de insumos al ' + fd(fechaStock)], [], ['Producto', 'Categoría', 'Unidad', 'Por campo', 'Total', ...campos.map(c => c.nombre)]];
    productos.forEach(p => {
      const r = st[String(p.producto_id)] || { total: 0, porCampo: {} };
      const pc = esPorCampo_(p.por_campo);
      const total = pc ? Object.values(r.porCampo).reduce((a, b) => a + b, 0) : r.total;
      if (!total && !Object.values(r.porCampo).some(x => x) && !(String(p.activo).toUpperCase() === 'TRUE' || p.activo === true)) return;
      aoaS.push([p.nombre, p.categoria || '', p.unidad || '', pc ? 'Sí' : 'Común', total, ...campos.map(c => pc ? (r.porCampo[String(c.campo_id)] || 0) : '')]);
    });
    const wsS = X.utils.aoa_to_sheet(aoaS);

    // ── Hoja Movimientos (con saldo corrido por producto y, si es por campo, por campo)
    const movs = [];
    const add = (pid, cuentaCampo, m) => { if (prodMap[String(pid)]) movs.push(Object.assign({ pid: String(pid), cuenta: cuentaCampo }, m)); };
    (S.cache.compras_insumos || []).forEach(c => {
      if (!(Number(c.cantidad) > 0)) return; // los "cambio de precio" no mueven stock
      const pc = prodMap[String(c.producto_id)] && esPorCampo_(prodMap[String(c.producto_id)].por_campo);
      add(c.producto_id, pc ? String(c.campo_id || '') : '', { fecha: c.fecha, tipo: 'Compra', campo: c.campo_id, rodeo: '', entrada: Number(c.cantidad) || 0, salida: 0,
        detalle: [c.precio_unitario ? 'P.Unit $ ' + fn(c.precio_unitario) : '', c.proveedor ? 'Prov: ' + c.proveedor : '', c.observaciones || ''].filter(Boolean).join(' — ') });
    });
    (S.cache.consumos_insumos || []).forEach(c => {
      const pc = prodMap[String(c.producto_id)] && esPorCampo_(prodMap[String(c.producto_id)].por_campo);
      add(c.producto_id, pc ? String(c.campo_id || '') : '', { fecha: c.fecha, tipo: 'Consumo', campo: c.campo_id, rodeo: c.rodeo_id, entrada: 0, salida: Number(c.cantidad) || 0, detalle: c.observaciones || '' });
    });
    (S.cache.traslados_insumos || []).forEach(t => {
      const p = prodMap[String(t.producto_id)];
      if (!p || !esPorCampo_(p.por_campo)) return; // en un producto común el traslado no cambia el stock
      const cant = Number(t.cantidad) || 0;
      add(t.producto_id, String(t.campo_origen_id || ''), { fecha: t.fecha, tipo: 'Traslado (sale)', campo: t.campo_origen_id, rodeo: '', entrada: 0, salida: cant, detalle: 'Hacia ' + campoNombre(t.campo_destino_id) + (t.observaciones ? ' — ' + t.observaciones : '') });
      add(t.producto_id, String(t.campo_destino_id || ''), { fecha: t.fecha, tipo: 'Traslado (entra)', campo: t.campo_destino_id, rodeo: '', entrada: cant, salida: 0, detalle: 'Desde ' + campoNombre(t.campo_origen_id) + (t.observaciones ? ' — ' + t.observaciones : '') });
    });
    (S.cache.ajustes_insumos || []).forEach(a => {
      const pc = prodMap[String(a.producto_id)] && esPorCampo_(prodMap[String(a.producto_id)].por_campo);
      const cant = Number(a.cantidad) || 0;
      add(a.producto_id, pc ? String(a.campo_id || '') : '', { fecha: a.fecha, tipo: 'Ajuste', campo: a.campo_id, rodeo: '', entrada: cant > 0 ? cant : 0, salida: cant < 0 ? -cant : 0, detalle: a.observaciones || '' });
    });
    // Saldo corrido por cuenta (producto + campo), sobre TODOS los movimientos;
    // después se filtra lo que se muestra.
    movs.sort((a, b) => a.pid.localeCompare(b.pid) || a.cuenta.localeCompare(b.cuenta) || String(a.fecha).localeCompare(String(b.fecha)) || (b.entrada - a.entrada));
    const saldo = {};
    movs.forEach(m => { const k = m.pid + '|' + m.cuenta; saldo[k] = (saldo[k] || 0) + m.entrada - m.salida; m.saldo = saldo[k]; });
    const vis = movs.filter(m => (!desde || String(m.fecha) >= desde) && (!hasta || String(m.fecha) <= hasta)
      && (!fCampo || String(m.campo || '') === String(fCampo)) && (!fRodeo || String(m.rodeo || '') === String(fRodeo)));
    const conSaldo = !fRodeo; // con filtro de rodeo el saldo no tiene sentido (es un pedazo de la cuenta)
    vis.sort((a, b) => (prodMap[a.pid].nombre || '').localeCompare(prodMap[b.pid].nombre || '', 'es') || (a.cuenta ? campoNombre(a.cuenta) : '').localeCompare(b.cuenta ? campoNombre(b.cuenta) : '', 'es') || String(a.fecha).localeCompare(String(b.fecha)));
    const aoaM = [['Movimientos de insumos' + (desde || hasta ? ' — ' + (desde ? 'desde ' + fd(desde) : '') + (hasta ? ' hasta ' + fd(hasta) : '') : '')], [],
      ['Producto', 'Unidad', 'Stock de', 'Fecha', 'Tipo', 'Campo', 'Rodeo', 'Entrada', 'Salida', conSaldo ? 'Saldo' : 'Saldo (no aplica con filtro de rodeo)', 'Detalle']];
    vis.forEach(m => {
      const p = prodMap[m.pid];
      aoaM.push([p.nombre, p.unidad || '', m.cuenta ? campoNombre(m.cuenta) : 'Común', aFecha(m.fecha), m.tipo,
        m.campo ? campoNombre(m.campo) : '', m.rodeo ? rodeoNombre(m.rodeo) : '', m.entrada || '', m.salida || '', conSaldo ? m.saldo : '', m.detalle || '']);
    });
    const wsM = X.utils.aoa_to_sheet(aoaM);

    // Formato
    const estilar = (ws, hdrRow, numCols, dateCols) => {
      const rng = X.utils.decode_range(ws['!ref']);
      for (let R = 0; R <= rng.e.r; R++) for (let C = 0; C <= rng.e.c; C++) {
        const ref = X.utils.encode_cell({ r: R, c: C }); const cell = ws[ref]; if (!cell) continue;
        if (R === 0) { cell.s = { font: { bold: true, name: 'Arial', sz: 13 } }; continue; }
        if (R === hdrRow) { cell.s = hdrStyle; continue; }
        cell.s = base;
        if (numCols.includes(C) && typeof cell.v === 'number') cell.z = Number.isInteger(cell.v) ? numFmt : '#,##0.00;-#,##0.00;"-"';
        if (dateCols.includes(C) && typeof cell.v === 'number') cell.z = 'dd/mm/yyyy';
      }
      ws['!freeze'] = { xSplit: 0, ySplit: hdrRow + 1 };
      ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: hdrRow, c: 0 }, e: { r: rng.e.r, c: rng.e.c } }) };
    };
    estilar(wsS, 2, [4, ...campos.map((c, i) => 5 + i)], []);
    wsS['!cols'] = [{ wch: 30 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, ...campos.map(() => ({ wch: 14 }))];
    estilar(wsM, 2, [7, 8, 9], [3]);
    wsM['!cols'] = [{ wch: 28 }, { wch: 9 }, { wch: 15 }, { wch: 11 }, { wch: 15 }, { wch: 15 }, { wch: 26 }, { wch: 10 }, { wch: 10 }, { wch: 11 }, { wch: 50 }];

    const wb = X.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(X, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla
    X.utils.book_append_sheet(wb, wsS, 'Stock');
    X.utils.book_append_sheet(wb, wsM, 'Movimientos');
    const nombreProd = fProd && prodMap[String(fProd)] ? '_' + prodMap[String(fProd)].nombre.replace(/[^A-Za-z0-9]+/g, '_') : '';
    xlFormatoMiles326_(wb); X.writeFile(wb, 'Insumos' + nombreProd + '_' + fechaStock + '.xlsx');
    toast('Excel generado', 'ok');
  } catch (e) {
    toast('No se pudo generar el Excel: ' + e.message, 'err');
  }
};

window.sortHistorialInsumos = function(key) {
  if (!S.sort) S.sort = {};
  const current = S.sort.historialInsumos;
  if (current && current.key === key) { current.dir = current.dir === 'asc' ? 'desc' : 'asc'; }
  else { S.sort.historialInsumos = { key, dir: 'asc' }; }
  window.renderInsumosHistorialFiltrado ? window.renderInsumosHistorialFiltrado() : render();
};
function buildStockSeleccionado_(productoFiltro, campoFiltro) {
  if (!productoFiltro) return '';
  const row = (S.stockProductos || []).find(p => String(p.producto_id) === String(productoFiltro));
  if (!row) return '';
  const colores = row.categoria === 'Veterinaria' ? ['var(--blue-bg)', 'var(--blue-text)']
    : row.categoria === 'Reproducción' ? ['var(--gold-bg)', 'var(--gold-text)']
    : ['var(--green-bg)', 'var(--green-text)'];
  let stockLabel;
  if (esPorCampo_(row.por_campo)) {
    if (campoFiltro && row.stock_por_campo) {
      const cant = row.stock_por_campo[campoFiltro] || 0;
      stockLabel = `${fn(cant)} ${row.unidad || ''} en ${campoNombre(campoFiltro)}`;
    } else {
      // Mostrar todos los campos
      const partes = Object.entries(row.stock_por_campo || {}).map(([cid, cant]) => `${campoNombre(cid)}: ${fn(cant)}`).join(' · ');
      stockLabel = (partes || '0') + ' ' + (row.unidad || '');
    }
  } else {
    stockLabel = `${fn(row.stock)} ${row.unidad || ''}`;
  }
  return `<div style="background:${colores[0]};color:${colores[1]};border-radius:9px;padding:10px 16px;font-size:16px;font-weight:700;display:inline-block;margin-bottom:12px">Stock actual de ${row.nombre}: ${stockLabel}</div>`;
}
function buildInsumosKardex_(compras, consumos, productoId, desde, hasta, campoFiltro, traslados, ajustes) {
  const p = ((S.catalogs && S.catalogs.productos) || []).find(x => String(x.producto_id) === String(productoId));
  if (!p) return '';
  const porCampo = esPorCampo_(p.por_campo);

  let comprasP = (compras || []).filter(c => String(c.producto_id) === String(productoId));
  let consumosP = (consumos || []).filter(c => String(c.producto_id) === String(productoId));
  // Los traslados solo importan para el saldo corrido cuando estás mirando UN
  // campo puntual (ahí sí mueven la aguja: entra al destino, sale del
  // origen). Mirando "todos los campos" juntos, un traslado no cambia nada
  // (el mismo insumo, en otro lugar) — se excluyen del todo en ese caso para
  // no ensuciar el saldo corrido con movimientos que se cancelan solos.
  let trasladosP = (porCampo && campoFiltro) ? (traslados || []).filter(t => String(t.producto_id) === String(productoId)) : [];
  // Los ajustes SÍ cambian el total (a diferencia de los traslados) — se
  // incluyen siempre, filtrados por campo si corresponde.
  let ajustesP = (ajustes || []).filter(a => String(a.producto_id) === String(productoId));

  // Si el producto es por campo y hay filtro de campo, restringir ambas listas
  if (porCampo && campoFiltro) {
    comprasP = comprasP.filter(c => String(c.campo_id) === String(campoFiltro));
    consumosP = consumosP.filter(c => String(c.campo_id) === String(campoFiltro));
    trasladosP = trasladosP.filter(t => String(t.campo_origen_id) === String(campoFiltro) || String(t.campo_destino_id) === String(campoFiltro));
    ajustesP = ajustesP.filter(a => String(a.campo_id) === String(campoFiltro));
  }

  // Saldo inicial: resultado de todo lo anterior a la fecha "Desde" (si no hay fecha "Desde", arranca en 0 desde el principio de todo)
  let saldoInicial = 0;
  if (desde) {
    comprasP.forEach(c => { if (String(c.fecha || '') < desde) saldoInicial += Number(c.cantidad) || 0; });
    consumosP.forEach(c => { if (String(c.fecha || '') < desde) saldoInicial -= Number(c.cantidad) || 0; });
    trasladosP.forEach(t => {
      if (String(t.fecha || '') >= desde) return;
      if (String(t.campo_destino_id) === String(campoFiltro)) saldoInicial += Number(t.cantidad) || 0;
      if (String(t.campo_origen_id) === String(campoFiltro)) saldoInicial -= Number(t.cantidad) || 0;
    });
    ajustesP.forEach(a => { if (String(a.fecha || '') < desde) saldoInicial += Number(a.cantidad) || 0; });
  }

  let movs = [
    ...comprasP.map(c => ({
      fecha: c.fecha || '', tipoLabel: 'Compra', tipoClass: 'pill-green', entrada: Number(c.cantidad) || 0, salida: 0,
      detalle: [Number(c.cantidad) > 0 && !(Number(c.precio_unitario) > 0) ? '⚠ FALTA PRECIO' : '', c.precio_unitario ? 'P.Unit: $ ' + fn(c.precio_unitario) + (c.cantidad ? ' × ' + fn(c.cantidad) + ' = $ ' + fn((Number(c.precio_unitario)||0)*(Number(c.cantidad)||0)) : '') : '', c.proveedor ? 'Prov: ' + c.proveedor : '', c.observaciones || ''].filter(Boolean).join(' — ') || '—',
      entity: 'compras_insumos', idCol: 'compra_id', id: c.compra_id,
    })),
    ...consumosP.map(c => ({
      fecha: c.fecha || '', tipoLabel: 'Consumo', tipoClass: 'pill-clay', entrada: 0, salida: Number(c.cantidad) || 0,
      detalle: [c.campo_id ? campoNombre(c.campo_id) : '', c.rodeo_id ? rodeoNombre(c.rodeo_id) : '', c.observaciones || ''].filter(Boolean).join(' — ') || '—',
      entity: 'consumos_insumos', idCol: 'consumo_id', id: c.consumo_id,
    })),
    ...trasladosP.map(t => {
      const esEntrada = String(t.campo_destino_id) === String(campoFiltro);
      return {
        fecha: t.fecha || '', tipoLabel: 'Traslado', tipoClass: 'pill-blue',
        entrada: esEntrada ? (Number(t.cantidad) || 0) : 0, salida: esEntrada ? 0 : (Number(t.cantidad) || 0),
        detalle: (esEntrada ? 'Desde ' + campoNombre(t.campo_origen_id) : 'Hacia ' + campoNombre(t.campo_destino_id)) + (t.observaciones ? ' — ' + t.observaciones : ''),
        entity: 'traslados_insumos', idCol: 'traslado_id', id: t.traslado_id,
      };
    }),
    ...ajustesP.map(a => {
      const cant = Number(a.cantidad) || 0;
      return {
        fecha: a.fecha || '', tipoLabel: 'Ajuste', tipoClass: cant >= 0 ? 'pill-green' : 'pill-clay',
        entrada: cant >= 0 ? cant : 0, salida: cant < 0 ? -cant : 0,
        detalle: a.observaciones || '—',
        entity: 'ajustes_insumos', idCol: 'ajuste_id', id: a.ajuste_id,
      };
    }),
  ];
  if (desde) movs = movs.filter(m => String(m.fecha) >= desde);
  if (hasta) movs = movs.filter(m => String(m.fecha) <= hasta);
  movs.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))); // ascendente: el saldo corrido solo tiene sentido en orden cronológico

  let saldo = saldoInicial;
  const filas = movs.map(m => { saldo += m.entrada - m.salida; return { ...m, saldoCorrido: saldo }; });
  const saldoFinal = saldo;

  // v260 -- El saldo final se muestra también arriba, para no tener que bajar
  // hasta el final de la tabla.
  let h = `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:10px 16px;font-size:14px;font-weight:600">
      Saldo inicial${desde ? ' al ' + fd(desde) : ''}: <strong>${fn(saldoInicial)} ${p.unidad || ''}</strong>
    </div>
    <div style="background:var(--green-bg);color:var(--green-text);border-radius:9px;padding:10px 16px;font-size:14px;font-weight:700">
      Saldo ${hasta ? 'al ' + fd(hasta) : 'actual'}${porCampo && campoFiltro ? ' en ' + campoNombre(campoFiltro) : ''}: ${fn(saldoFinal)} ${p.unidad || ''}
    </div>
  </div>`;

  if (!filas.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay movimientos de este producto en el rango elegido.</div></div>';
    return h;
  }

  h += `<div class="tw"><table class="dt"><thead><tr>
    <th>Fecha</th><th>Tipo</th><th>Detalle</th><th class="tc">Entrada</th><th class="tc">Salida</th><th class="tc">Saldo</th><th></th>
  </tr></thead><tbody>`;
  filas.forEach(f => {
    h += `<tr>
      <td>${fd(f.fecha)}</td>
      <td><span class="pill ${f.tipoClass}">${f.tipoLabel}</span></td>
      <td>${f.detalle}</td>
      <td class="tc">${f.entrada ? fn(f.entrada) : '—'}</td>
      <td class="tc">${f.salida ? fn(f.salida) : '—'}</td>
      <td class="tc"><strong>${fn(f.saldoCorrido)}</strong></td>
      <td><div class="row-actions">
        <button class="icon-btn" data-edit="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Editar">✎</button>
        <button class="icon-btn danger" data-del="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Eliminar">✕</button>
      </div></td>
    </tr>`;
  });
  h += `</tbody></table></div>
  <div style="background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:10px 16px;font-size:14px;font-weight:600;margin-top:10px">
    Saldo final${hasta ? ' al ' + fd(hasta) : ''}: <strong>${fn(saldoFinal)} ${p.unidad || ''}</strong>
  </div>`;
  return h;
}
window.actualizarFiltroCampoHistorial_ = function() {
  const productoId = document.getElementById('in-hist-filtro-producto')?.value || '';
  const wrap = document.getElementById('in-hist-campo-wrap');
  if (!wrap) return;
  const producto = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
  wrap.style.display = (productoId && producto && esPorCampo_(producto.por_campo)) ? 'flex' : 'none';
  if (wrap.style.display === 'none') {
    const sel = document.getElementById('in-hist-filtro-campo');
    if (sel) sel.value = '';
  }
};

window.renderInsumosHistorialFiltrado = function() {
  const productoFiltro   = document.getElementById('in-hist-filtro-producto')?.value || '';
  const categoriaFiltro  = document.getElementById('in-hist-filtro-categoria')?.value || '';
  let campoFiltro = document.getElementById('in-hist-filtro-campo')?.value || '';
  // Blindaje: si el valor del selector de Campo no corresponde a ningún campo_id
  // real (por ejemplo, si el navegador mostró/guardó un valor corrompido en vez
  // del esperado), no lo uses como filtro — de lo contrario, comparar contra un
  // valor imposible vacía la tabla entera en silencio, sin ningún aviso.
  if (campoFiltro && !((S.catalogs && S.catalogs.campos) || []).some(c => String(c.campo_id) === String(campoFiltro))) {
    campoFiltro = '';
  }
  const rodeoFiltro      = document.getElementById('in-hist-filtro-rodeo')?.value || '';
  const desde = document.getElementById('in-hist-desde')?.value || '';
  const hasta = document.getElementById('in-hist-hasta')?.value || '';
  // La caja de "Stock actual de [producto]" se sacó — usaba una fuente de datos
  // (S.stockProductos) que no siempre coincidía con el stock real mostrado más
  // arriba en la pantalla, y generaba confusión. El stock general ya se ve bien
  // en el bloque "Stock actual de insumos" de arriba, sin necesidad de este duplicado.
  const el = document.getElementById('in-historial-tabla');
  if (el) {
    if (productoFiltro) {
      el.innerHTML = buildInsumosKardex_(S.cache.compras_insumos || [], S.cache.consumos_insumos || [], productoFiltro, desde, hasta, campoFiltro, S.cache.traslados_insumos || [], S.cache.ajustes_insumos || []);
    } else {
      el.innerHTML = buildInsumosHistorial_(S.cache.compras_insumos || [], S.cache.consumos_insumos || [], productoFiltro, categoriaFiltro, desde, hasta, campoFiltro, rodeoFiltro, S.cache.traslados_insumos || [], S.cache.ajustes_insumos || []);
    }
    attachTableDeleteEvents('compras_insumos', 'compra_id');
    attachTableDeleteEvents('consumos_insumos', 'consumo_id');
    attachTableDeleteEvents('traslados_insumos', 'traslado_id');
    attachTableDeleteEvents('ajustes_insumos', 'ajuste_id');
  }
};
window.toggleNuevoProducto = function() {
  const panel = document.getElementById('in-nuevo-producto-panel');
  if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
};

window.actualizarCampoCompraInsumo_ = function() {
  const tipoSel = document.querySelector('#in-tipo-group .radio-pill.selected');
  const tipoActual = tipoSel ? tipoSel.dataset.tipo : 'Compra';
  const esCompra = tipoActual === 'Compra';
  const esTraslado = tipoActual === 'Traslado';
  const esAjuste = tipoActual === 'Ajuste';
  const productoId = document.getElementById('in-producto')?.value;
  const producto = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
  const esPorCampo = producto && esPorCampo_(producto.por_campo);

  // Compras: campo solo si el producto es por campo
  const compraWrap = document.getElementById('in-compra-campo-wrap');
  if (compraWrap) compraWrap.style.display = (esCompra && esPorCampo) ? 'flex' : 'none';

  // Traslado tiene sus propios dos campos (origen/destino, siempre visibles
  // para ese tipo) — no toca "Campo" ni "Rodeo", que son de Consumo.
  if (esTraslado) {
    const kwT = document.getElementById('in-campo-wrap');
    if (kwT) kwT.style.display = 'none';
    return;
  }

  // Ajuste: campo propio, solo si el producto es por campo (si es de pozo
  // común, el ajuste es directo al total, sin elegir campo).
  if (esAjuste) {
    const kwA = document.getElementById('in-campo-wrap');
    if (kwA) kwA.style.display = 'none';
    const aw = document.getElementById('in-ajuste-campo-wrap');
    if (aw) aw.style.display = esPorCampo ? 'flex' : 'none';
    return;
  }

  // Consumos: campo solo si el producto es por campo (el rodeo siempre aparece)
  const kw = document.getElementById('in-campo-wrap');
  if (kw && !esCompra) kw.style.display = esPorCampo ? 'flex' : 'none';

  // Repoblar el select de Rodeo según corresponda: si el producto es "por
  // campo", solo los lotes del campo elegido; si es de pozo común, TODOS los
  // lotes con stock de TODOS los campos (antes quedaba fijado en el primer
  // campo del catálogo porque el select de Campo, oculto para estos
  // productos, nunca disparaba la actualización).
  if (!esCompra) {
    const ri = document.getElementById('in-rodeo');
    if (ri) {
      // v301 -- producto por campo → rodeos del campo elegido; producto de stock
      // común con el campo en el nombre (ej. "Pastura El Cencerro") → solo los
      // rodeos de ese campo; el resto → todos, agrupados por campo.
      if (esPorCampo) {
        const campoId = document.getElementById('in-campo')?.value || (((S.catalogs && S.catalogs.campos) || [])[0]?.campo_id);
        ri.innerHTML = rodeoOptionsAgrupadoHtml_(rodeosConStockPorCampo_(campoId));
      } else {
        const campoNom = campoDelNombreProducto_(producto);
        ri.innerHTML = rodeoOptionsAgrupadoHtml_(campoNom ? rodeosConStockPorCampo_(campoNom) : rodeosConStockTodosCampos_());
      }
    }
  }
};

window.inActualizarTotalCompra_ = function() {
  const cant = Number(document.getElementById('in-cantidad')?.value) || 0;
  const precio = Number(document.getElementById('in-costo')?.value) || 0;
  const preview = document.getElementById('in-costo-total-preview');
  if (preview) {
    if (cant > 0 && precio > 0) {
      preview.textContent = '💰 Total: $ ' + fn(cant * precio);
    } else {
      preview.textContent = '';
    }
  }
};

function attachInsumosEvents() {
  // Autocorrección del selector de Campo del historial: después de una extensa
  // investigación (probado en 3 navegadores y 2 PCs distintas) no se encontró
  // la causa exacta de por qué a veces este selector termina con una opción
  // corrompida (texto tipo "${r.nombre}" en vez de un nombre real de campo).
  // Como no se pudo hallar el origen, se detecta y se repara acá directamente:
  // si alguna opción no corresponde a un campo_id real, se reconstruye toda la
  // lista de opciones desde el catálogo, que siempre está limpio.
  (function repararSelectorCampoHistorial_() {
    const sel = document.getElementById('in-hist-filtro-campo');
    if (!sel) return;
    const camposReales = (S.catalogs && S.catalogs.campos) || [];
    const idsValidos = new Set(camposReales.map(c => String(c.campo_id)));
    const opciones = [...sel.options];
    const hayOpcionRota = opciones.some(o => o.value !== '' && !idsValidos.has(o.value));
    if (hayOpcionRota) {
      const valorPrevio = idsValidos.has(sel.value) ? sel.value : '';
      sel.innerHTML = '<option value="">Todos los campos</option>' +
        camposReales.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('');
      sel.value = valorPrevio;
    }
  })();

  function applyInsumoTipoUI(tipo) {
    const esCompra = tipo === 'Compra';
    const esTraslado = tipo === 'Traslado';
    const esAjuste = tipo === 'Ajuste';
    const cw = document.getElementById('in-costo-wrap'), pw = document.getElementById('in-proveedor-wrap');
    const kw = document.getElementById('in-campo-wrap'), rw = document.getElementById('in-rodeo-wrap');
    const cnw = document.getElementById('in-campana-wrap');
    const tow = document.getElementById('in-traslado-origen-wrap'), tdw = document.getElementById('in-traslado-destino-wrap');
    const aw = document.getElementById('in-ajuste-campo-wrap');
    const cantInput = document.getElementById('in-cantidad'), cantLabel = document.getElementById('in-cantidad-label');
    const obsLabel = document.getElementById('in-obs-label'), obsInput = document.getElementById('in-obs');
    if (!cw || !pw || !rw) return;
    cw.style.display = esCompra ? 'flex' : 'none';
    pw.style.display = esCompra ? 'flex' : 'none';
    const fw = document.getElementById('in-factura-wrap'); if (fw) fw.style.display = esCompra ? 'flex' : 'none'; // v351
    // in-campo-wrap: lo maneja actualizarCampoCompraInsumo_ según producto
    if (kw && (esCompra || esTraslado || esAjuste)) kw.style.display = 'none'; // cada uno de estos 3 tiene su propio campo (o ninguno)
    rw.style.display = (esCompra || esTraslado || esAjuste) ? 'none' : 'flex'; // ninguno de estos tres es de un rodeo
    if (cnw) cnw.style.display = esCompra ? 'none' : 'flex';
    if (tow) tow.style.display = esTraslado ? 'flex' : 'none';
    if (tdw) tdw.style.display = esTraslado ? 'flex' : 'none';
    if (aw) aw.style.display = 'none'; // lo termina de decidir actualizarCampoCompraInsumo_ según el producto elegido
    const iw = document.getElementById('in-iatf-wrap'); if (iw) { iw.style.display = (esCompra || esTraslado || esAjuste) ? 'none' : 'flex'; const ic = document.getElementById('in-iatf'); if (ic && iw.style.display === 'none') ic.checked = false; } // v301
    // Ajuste: la cantidad puede ser negativa (para restar stock), y la
    // observación pasa a ser obligatoria (para dejar registrado el motivo).
    if (cantInput) { cantInput.min = esAjuste ? '' : '0.01'; cantInput.placeholder = esAjuste ? 'Ej: -20 (resta) ó 20 (suma)' : 'Ej: 500'; }
    if (cantLabel) cantLabel.textContent = esAjuste ? 'Cantidad (+ suma, - resta)' : 'Cantidad';
    if (obsLabel) obsLabel.textContent = esAjuste ? 'Observación (obligatoria — explicá el motivo)' : 'Observación';
    if (obsInput) obsInput.placeholder = esAjuste ? 'Ej: conteo físico, se encontraron 20 rollos menos' : 'Opcional';
    if (!esTraslado) actualizarCampoCompraInsumo_();
  }
  document.querySelectorAll('#in-tipo-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#in-tipo-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
    applyInsumoTipoUI(p.dataset.tipo);
  });
  // v351 -- el formulario arranca con el último producto elegido (el de "Movimientos de…")
  { const selP = document.getElementById('in-producto'); const kp = insKardexProd351_(); if (selP && kp && [...selP.options].some(o => String(o.value) === String(kp))) selP.value = kp; }
  applyInsumoTipoUI('Consumo'); // default es Consumo — mostrar campo/rodeo desde el inicio

  const npSave = document.getElementById('np-save');
  if (npSave) npSave.onclick = async () => {
    const nombre = document.getElementById('np-nombre').value.trim();
    const categoria = document.getElementById('np-categoria').value;
    const unidad = document.getElementById('np-unidad').value.trim();
    const porCampo = document.getElementById('np-por-campo').checked;
    const msPct = document.getElementById('np-ms') ? document.getElementById('np-ms').value.trim() : '';
    if (!nombre || !unidad) { toast('Completá nombre y unidad del producto.', 'err'); return; }
    if (msPct !== '' && (Number(msPct) <= 0 || Number(msPct) > 100)) { toast('La materia seca debe ser un porcentaje entre 0 y 100.', 'err'); return; }
    npSave.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'productos', data: { nombre, categoria, unidad, activo: true, por_campo: porCampo, materia_seca_pct: msPct, produccion_propia: !!(document.getElementById('np-produccion') || {}).checked } } });
      await loadCatalogs();
      const sel = document.getElementById('in-producto');
      if (sel) {
        sel.innerHTML = productoOptionsHtml(S.catalogs.productos || []);
        const nuevo = (S.catalogs.productos || []).find(p => p.nombre === nombre);
        if (nuevo) { sel.value = nuevo.producto_id; S._insKProd = nuevo.producto_id; }
      }
      insKardexRender351_();
      actualizarCampoCompraInsumo_();
      document.getElementById('np-nombre').value = '';
      document.getElementById('np-unidad').value = '';
      if (document.getElementById('np-ms')) document.getElementById('np-ms').value = '';
      document.getElementById('np-por-campo').checked = false;
      document.getElementById('in-nuevo-producto-panel').style.display = 'none';
      toast('Producto creado: ' + nombre, 'ok');
    } catch (err) { toast(err.message, 'err'); } finally { npSave.disabled = false; }
  };

  const save = document.getElementById('in-save');
  if (save) save.onclick = async () => {
    const tipo = document.querySelector('#in-tipo-group .selected').dataset.tipo;
    const esCompra = tipo === 'Compra';
    const esTraslado = tipo === 'Traslado';
    const esAjuste = tipo === 'Ajuste';
    const productoId = document.getElementById('in-producto').value;
    if (!productoId) { toast('Creá o seleccioná un producto primero.', 'err'); return; }
    const cantidad = Number(document.getElementById('in-cantidad').value) || 0;
    const fecha = document.getElementById('in-fecha').value;
    if (!fecha || !cantidad) { toast('Completá fecha y cantidad.', 'err'); return; }
    save.disabled = true;
    let opGuardar = null;
    try {
      if (esCompra) {
        const producto = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
        const esPorCampo = producto && esPorCampo_(producto.por_campo);
        const campoCompraId = document.getElementById('in-compra-campo')?.value;
        if (esPorCampo && !campoCompraId) { toast('Este producto se guarda por separado en cada campo — elegí a cuál entra esta compra.', 'err'); save.disabled = false; return; }
        const data = {
          fecha, producto_id: productoId, cantidad,
          precio_unitario: Number(document.getElementById('in-costo').value) || '',
          proveedor: document.getElementById('in-proveedor').value.trim(),
          observaciones: document.getElementById('in-obs').value.trim(),
          campo_id: esPorCampo ? campoCompraId : '',
        };
        // v351 -- N° de factura: columna propia desde el backend v40; antes, va en la observación
        const nroFac = (document.getElementById('in-nro-factura')?.value || '').trim();
        if (nroFac) {
          if ((await backendVersion_()) >= 40) data.nro_factura = nroFac;
          else data.observaciones = ('Factura ' + nroFac + (data.observaciones ? ' · ' + data.observaciones : '')).trim();
        }
        opGuardar = { entity: 'compras_insumos', data };
      } else if (esTraslado) {
        const producto = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
        if (!producto || !esPorCampo_(producto.por_campo)) {
          toast('Este producto no se guarda por separado en cada campo — un traslado entre campos no tiene sentido para él.', 'err');
          save.disabled = false; return;
        }
        const campoOrigenId = document.getElementById('in-traslado-origen')?.value;
        const campoDestinoId = document.getElementById('in-traslado-destino')?.value;
        if (!campoOrigenId || !campoDestinoId) { toast('Elegí el campo de origen y el de destino.', 'err'); save.disabled = false; return; }
        if (campoOrigenId === campoDestinoId) { toast('El campo de origen y el de destino no pueden ser el mismo.', 'err'); save.disabled = false; return; }
        const data = {
          fecha, producto_id: productoId, cantidad,
          campo_origen_id: campoOrigenId, campo_destino_id: campoDestinoId,
          observaciones: document.getElementById('in-obs').value.trim(),
        };
        opGuardar = { entity: 'traslados_insumos', data };
      } else if (esAjuste) {
        const producto = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
        const esPorCampo = producto && esPorCampo_(producto.por_campo);
        const campoAjusteId = document.getElementById('in-ajuste-campo')?.value;
        if (esPorCampo && !campoAjusteId) { toast('Este producto se guarda por separado en cada campo — elegí a cuál corresponde el ajuste.', 'err'); save.disabled = false; return; }
        const obsAjuste = document.getElementById('in-obs').value.trim();
        if (!obsAjuste) { toast('Un ajuste necesita una observación que explique el motivo.', 'err'); save.disabled = false; return; }
        const data = {
          fecha, producto_id: productoId, cantidad, // cantidad ya viene con signo (+/-)
          campo_id: esPorCampo ? campoAjusteId : '',
          observaciones: obsAjuste,
        };
        opGuardar = { entity: 'ajustes_insumos', data };
      } else {
        const rodeoId = document.getElementById('in-rodeo').value;
        if (!rodeoId) { toast('Seleccioná el rodeo que consume.', 'err'); save.disabled = false; return; }
        // Validar que el producto no esté inactivo para este rodeo a la fecha del consumo
        if (!egEsProductoActivo_(rodeoId, productoId, fecha)) {
          const rp = egRodeoProductosTodos_().find(x => String(x.rodeo_id) === String(rodeoId) && String(x.producto_id) === String(productoId));
          const prod = (S.catalogs?.productos || []).find(p => String(p.producto_id) === String(productoId));
          toast(`"${prod?.nombre || 'Este insumo'}" está inactivo para este rodeo desde ${rp?.fecha_baja || 'una fecha anterior'}.`, 'err');
          save.disabled = false;
          return;
        }
        const campanaIdSelC = document.getElementById('in-campana-id')?.value || '';
        if (!campanaIdSelC) { toast('Elegí la campaña del consumo.', 'err'); save.disabled = false; return; }
        const campanaObjSelC = (S.cache.campanas||[]).find(c => String(c.campana_id) === String(campanaIdSelC));
        // v301 -- producto de stock común: el campo es el del RODEO (antes quedaba el
        // primer campo del combo oculto, ej. Sorgo El Misterio grabado en El Cencerro).
        const prodSelC = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
        const rodeoSelC = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(rodeoId));
        const campoConsumoC = (prodSelC && esPorCampo_(prodSelC.por_campo)) ? document.getElementById('in-campo').value : (rodeoSelC ? rodeoSelC.campo_id : document.getElementById('in-campo').value);
        const obsC = document.getElementById('in-obs').value.trim() + (document.getElementById('in-iatf')?.checked ? ' [iatf]' : '');
        const data = {
          fecha, producto_id: productoId,
          campo_id: campoConsumoC, rodeo_id: rodeoId,
          cantidad, observaciones: obsC.trim(),
          campana_id: campanaIdSelC,
          campana: campanaObjSelC ? campanaObjSelC.nombre : '',
        };
        opGuardar = { entity: 'consumos_insumos', data };
      }
      // v338 -- UN solo viaje: graba y trae el stock de insumos y la lista
      // actualizada (antes eran 3 viajes seguidos). Si el backend es anterior
      // a v35, apiLote_ devuelve null y se sigue por el camino de siempre.
      const entidadGuardada = opGuardar.entity;
      // v352 -- PENDIENTES DE FACTURA (Crist, 09/12/2026): el producto llega, se usa
      // y la factura viene después (fin de mes, a 30 días). Consumo mayor al stock →
      // se ofrece grabar el faltante como compra SIN precio ("Pendiente de factura")
      // con la fecha del consumo. La factura (importada o cargada a mano) le pone el
      // precio sin cambiar la fecha: el consumo pasa a valer el precio de la factura.
      // Compra a mano con precio → si el producto tiene pendientes, se completan
      // primero y al stock entra solo la diferencia (no duplica).
      const opsPrev = [], opsPost = [];
      let pendienteCreado = false, absorbidos = 0, cantAbs = 0;
      const prodG = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(productoId));
      const uG = (prodG && prodG.unidad) || '';
      if (entidadGuardada === 'consumos_insumos') {
        const sp = (S.stockProductos || []).find(x => String(x.producto_id) === String(productoId));
        const pc = prodG && esPorCampo_(prodG.por_campo);
        const disp = sp ? (pc ? Number((sp.stock_por_campo || {})[opGuardar.data.campo_id]) || 0 : Number(sp.stock) || 0) : 0;
        if (cantidad > disp + 1e-9 && !insEsProduccion352_(prodG)) { // producción propia: falta cargar la cosecha/confección, no una factura → lo frena el backend
          const falta = Math.round((cantidad - Math.max(0, disp)) * 10000) / 10000;
          if (!confirm('Stock disponible de ' + (prodG ? prodG.nombre : 'este producto') + (pc ? ' en ' + campoNombre(opGuardar.data.campo_id) : '') + ': ' + fn(disp, disp % 1 ? 2 : 0) + ' ' + uG + '.\n\nFaltan ' + fn(falta, falta % 1 ? 2 : 0) + ' ' + uG + '. ¿Grabar igual el consumo y dejar esos ' + fn(falta, falta % 1 ? 2 : 0) + ' ' + uG + ' como PENDIENTE DE FACTURA?\n\n(Se graba un ingreso sin precio con la fecha del consumo; cuando cargues o importes la factura toma su precio. No se duplica.)')) { save.disabled = false; return; }
          opsPrev.push({ op: 'create', entity: 'compras_insumos', data: { fecha, producto_id: productoId, cantidad: falta, precio_unitario: '', proveedor: '', observaciones: 'Pendiente de factura — FALTA PRECIO (completar con la factura)', campo_id: pc ? opGuardar.data.campo_id : '' } });
          pendienteCreado = true;
        }
      }
      if (entidadGuardada === 'compras_insumos' && Number(opGuardar.data.precio_unitario) > 0) {
        const pend = insPendientes352_(productoId, opGuardar.data.campo_id);
        const totP = pend.reduce((a, c) => a + (Number(c.cantidad) || 0), 0);
        if (pend.length && confirm((prodG ? prodG.nombre : 'Este producto') + ' tiene ' + fn(totP, totP % 1 ? 2 : 0) + ' ' + uG + ' PENDIENTES DE FACTURA (' + pend.map(c => fd(c.fecha) + ': ' + fn(c.cantidad)).join(', ') + ').\n\n¿Esta compra es su factura? Les pongo el precio ($ ' + fn(opGuardar.data.precio_unitario, 2) + ') sin cambiarles la fecha y al stock entra solo la diferencia.\n\nAceptar = sí, completar los pendientes. Cancelar = no, es otra compra.')) {
          let resta = cantidad;
          const fac = opGuardar.data.nro_factura || ((opGuardar.data.observaciones || '').match(/^Factura (\S+)/) || [])[1] || '';
          const nota = ' · Precio de la factura' + (opGuardar.data.proveedor ? ' ' + opGuardar.data.proveedor : '') + (fac ? ' ' + fac : '') + ' (' + fd(fecha) + ')';
          for (const c of pend) {
            if (resta <= 1e-9) break;
            const q = Number(c.cantidad) || 0;
            const obsBase = String(c.observaciones || '').replace(/\s*—?\s*FALTA PRECIO \(completar con la factura\)/i, '');
            const datosPrecio = { precio_unitario: opGuardar.data.precio_unitario, proveedor: opGuardar.data.proveedor || c.proveedor || '' };
            if (opGuardar.data.nro_factura) datosPrecio.nro_factura = opGuardar.data.nro_factura;
            if (q <= resta + 1e-9) {
              opsPrev.push({ op: 'update', entity: 'compras_insumos', id: c.compra_id, data: Object.assign({}, datosPrecio, { observaciones: (obsBase + nota).trim() }) });
              resta -= q; cantAbs += q;
            } else {
              // la factura cubre parte del pendiente: esa parte toma el precio, el resto sigue pendiente
              opsPrev.push({ op: 'update', entity: 'compras_insumos', id: c.compra_id, data: Object.assign({}, datosPrecio, { cantidad: Math.round(resta * 10000) / 10000, observaciones: (obsBase + nota).trim() }) });
              opsPrev.push({ op: 'create', entity: 'compras_insumos', data: { fecha: c.fecha, producto_id: c.producto_id, cantidad: Math.round((q - resta) * 10000) / 10000, precio_unitario: '', proveedor: '', observaciones: 'Pendiente de factura (resto) — FALTA PRECIO (completar con la factura)', campo_id: c.campo_id || '' } });
              cantAbs += resta; resta = 0;
            }
            absorbidos++;
          }
          opGuardar.data.cantidad = Math.round(resta * 10000) / 10000;
        }
      }
      // Lo que queda de la compra (si la factura solo completó pendientes, no se graba compra vacía)
      const grabarPrincipal = !(entidadGuardada === 'compras_insumos' && absorbidos && !(Number(opGuardar.data.cantidad) > 0));
      const opsTodas = [...opsPrev, ...(grabarPrincipal ? [{ op: 'create', entity: entidadGuardada, data: opGuardar.data }] : []), ...opsPost];
      const refrL = [entidadGuardada, 'stockProductos']; if (opsPrev.length && entidadGuardada !== 'compras_insumos') refrL.push('compras_insumos');
      const lote = await apiLote_(opsTodas, refrL);
      if (lote) {
        const res = lote.resultados || [];
        const malo = res.findIndex(x => !x || !x.ok);
        if (malo >= 0) {
          // consumo rechazado después de crear el pendiente: se borra el pendiente para no dejarlo suelto
          if (pendienteCreado && res[0] && res[0].ok && res[0].data && res[0].data.id != null) { try { await apiCall('delete', { body: { entity: 'compras_insumos', id: res[0].data.id } }); invalidateCache('compras_insumos'); await loadEntity('compras_insumos', true); } catch (e) {} }
          throw new Error((res[malo] && res[malo].error) || 'No se pudo grabar.');
        }
      } else {
        let idPend = null;
        for (const op of opsTodas) {
          try {
            if (op.op === 'create') { const rr = await apiCall('create', { body: { entity: op.entity, data: op.data } }); if (pendienteCreado && idPend === null && op.entity === 'compras_insumos') idPend = rr && rr.id; }
            else await apiCall('update', { body: { entity: op.entity, id: op.id, data: op.data } });
          } catch (e) {
            if (idPend != null) { try { await apiCall('delete', { body: { entity: 'compras_insumos', id: idPend } }); } catch (e2) {} }
            throw e;
          }
        }
        invalidateCache(entidadGuardada); invalidateCache('compras_insumos');
        await loadEntity('compras_insumos', true);
      }
      if (pendienteCreado) setTimeout(() => toast('Quedó pendiente de factura: cuando cargues o importes la factura toma su precio.', 'ok'), 1200);
      if (absorbidos) setTimeout(() => toast('La factura completó ' + absorbidos + ' pendiente(s) (' + fn(cantAbs) + ' ' + uG + ')' + (grabarPrincipal ? '; entraron ' + fn(opGuardar.data.cantidad) + ' ' + uG + ' más al stock.' : '; no entró stock nuevo.'), 'ok'), 1200);
      if (entidadGuardada === 'consumos_insumos') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
      if (!lote) {
        S.stockProductos = null;
        await loadStockProductos();
      }
      S._insKProd = productoId; // v351 -- la planilla de abajo sigue mostrando este producto
      const nombreTipo = esCompra ? 'Compra' : esTraslado ? 'Traslado' : esAjuste ? 'Ajuste' : 'Consumo';
      toast(nombreTipo + ' registrado', 'ok');
      if (!lote) await loadEntity(entidadGuardada, true);
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };

  attachTableDeleteEvents('compras_insumos', 'compra_id');
  attachTableDeleteEvents('consumos_insumos', 'consumo_id');
  attachTableDeleteEvents('traslados_insumos', 'traslado_id');
  attachTableDeleteEvents('ajustes_insumos', 'ajuste_id');
  attachTableDeleteEvents('productos', 'producto_id');

  // Botones "Actualizar precio" del panel Precios Vigentes
  document.querySelectorAll('.pv-guardar').forEach(btn => {
    btn.onclick = async () => {
      const pid = btn.dataset.pid;
      const nombre = btn.dataset.nombre || 'producto';
      const precio = Number(document.querySelector(`.pv-nuevo-precio[data-pid="${pid}"]`)?.value) || 0;
      const fecha = document.querySelector(`.pv-nueva-fecha[data-pid="${pid}"]`)?.value;
      if (!precio || precio <= 0) { toast('Ingresá el nuevo precio unitario.', 'err'); return; }
      if (!fecha) { toast('Ingresá la fecha desde la que rige este precio.', 'err'); return; }
      // Si ya existe un registro de precio con fecha MÁS RECIENTE que la que estás
      // por cargar, avisar antes de guardar — porque el sistema siempre usa el precio
      // de la fecha más nueva, así que este precio nuevo (más viejo) no va a aparecer
      // como "vigente" aunque se guarde bien. Esto es justo lo que confunde: el
      // registro se crea, pero no se ve reflejado porque uno más reciente le gana.
      const comprasExistentes = (S.cache.compras_insumos||[])
        .filter(c => String(c.producto_id)===String(pid) && Number(c.precio_unitario)>0)
        .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const masReciente = comprasExistentes[0];
      if (masReciente && String(masReciente.fecha) > String(fecha)) {
        const ok = confirm(
          `Ya hay un precio cargado para "${nombre}" con fecha ${fd(masReciente.fecha)} ($ ${fn(Number(masReciente.precio_unitario))}), que es MÁS RECIENTE que ${fd(fecha)}.\n\n` +
          `El sistema siempre usa el precio de la fecha más nueva — así que este precio que estás por cargar (con fecha anterior) NO va a mostrarse como el vigente, aunque se guarde igual.\n\n` +
          `¿Igual querés guardarlo? (Sirve para completar el historial, pero no cambia el precio que se usa hoy.)`
        );
        if (!ok) return;
      }
      btn.disabled = true; btn.textContent = '⏳...';
      try {
        // v331 -- si ese día ya hay una valorización del producto, se REEMPLAZA (antes se sumaba otra y quedaban repetidas)
        const mismaFecha331 = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(pid) && String(c.fecha) === String(fecha) && !(Number(c.cantidad) > 0));
        if (mismaFecha331.length) {
          await apiCall('update', { body: { entity: 'compras_insumos', id: mismaFecha331[0].compra_id, data: { ...mismaFecha331[0], precio_unitario: precio } } });
          for (const c of mismaFecha331.slice(1)) await apiCall('delete', { body: { entity: 'compras_insumos', id: c.compra_id } });
        } else
        // Registra una compra de 1 unidad con el nuevo precio — sirve como registro de precio vigente
        // sin afectar el stock significativamente (cantidad = 0.001 para no distorsionar inventario)
        await apiCall('create', { body: { entity: 'compras_insumos', data: {
          fecha,
          producto_id: pid,
          cantidad: 0,
          precio_unitario: precio,
          proveedor: '',
          observaciones: 'Actualización de precio vigente',
          campo_id: '',
        }}});
        invalidateCache('compras_insumos');
        await loadStockProductos();
        await loadEntity('compras_insumos', true);
        toast('✓ Precio de "' + nombre + '" actualizado a $ ' + fn(precio) + ' desde ' + fd(fecha), 'ok');
        render();
      } catch(err) {
        btn.disabled = false; btn.textContent = '✓ Actualizar';
        toast(err.message, 'err');
      }
    };
  });
}

// ═══════════════════════════════════════════════════════════════════════
// v330 -- INSUMOS — PRECIOS DEL MES (Crist, 07/12/2026)
// Se elige el producto y la campaña; se ven los 12 meses con los precios guardados
// (valorizaciones y compras), el consumo y el costo de cada mes, y se carga o corrige
// el precio de cada mes en la misma pantalla. Para productos en kg se puede cargar
// por tonelada: se guarda siempre $/kg. Un precio de valorización por mes (día 1):
// si se carga otro, reemplaza al anterior. Avisa meses sin precio, dos precios el
// mismo día y precios que parecen por tonelada (> $10.000/kg).
// ═══════════════════════════════════════════════════════════════════════
const IP330_UMBRAL_KG_ = 10000;
const IP332_MIN_KG_ = 5; // v332 -- menos de $5/kg: seguramente se cargó $/kg con la opción "por tonelada"
function ip330EsKg_(p) { return /^\s*(kg|kilo)/i.test(String((p && p.unidad) || '')); }
function ip330EsValuacion_(c) { return !(Number(c.cantidad) > 0); }
function ip330Meses_(camp) {
  const out = []; if (!camp || !camp.fecha_inicio) return out;
  let y = Number(camp.fecha_inicio.slice(0, 4)), m = Number(camp.fecha_inicio.slice(5, 7));
  const fin = (camp.fecha_fin || '').slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const ym = y + '-' + String(m).padStart(2, '0');
    out.push(ym); if (ym >= fin) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}
function ip330FinMes_(ym) { const [y, m] = ym.split('-').map(Number); return ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0'); }
function ip330NombreMes_(ym) { const n = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']; return n[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }
function ip330Factor_() { const p = ip330Producto_(); return (p && ip330EsKg_(p) && (S._ipUnidad || 'kg') === 'tn') ? 1000 : 1; }
function ip330Producto_() { return ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(S._ipProd)); }
function ip330Datos_() {
  const p = ip330Producto_(); if (!p) return null;
  const pid = String(p.producto_id);
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)));
  const camp = camps.find(c => String(c.campana_id) === String(S._ipCamp)) || camps.find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE') || camps[0];
  const recs = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === pid && Number(c.precio_unitario) > 0);
  const cons = (S.cache.consumos_insumos || []).filter(c => String(c.producto_id) === pid);
  const esKg = ip330EsKg_(p);
  const filas = ip330Meses_(camp).map(ym => {
    const enMes = recs.filter(c => String(c.fecha || '').slice(0, 7) === ym).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || (Number(a.compra_id) || 0) - (Number(b.compra_id) || 0));
    const usado = {}; enMes.forEach(c => { usado[c.fecha] = c.compra_id; }); // v331 -- el último cargado de cada día es el que se usa
    enMes.forEach(c => { c._ipUsado = String(usado[c.fecha]) === String(c.compra_id); });
    const consMes = cons.filter(c => String(c.fecha || '').slice(0, 7) === ym);
    let cant = 0, costo = 0;
    consMes.forEach(c => { const q = Number(c.cantidad) || 0; cant += q; costo += q * egPrecioVigenteProducto_(pid, c.fecha); });
    const vigIni = egPrecioVigenteProducto_(pid, ym + '-01');
    const porFecha = {}; enMes.forEach(c => { porFecha[c.fecha] = (porFecha[c.fecha] || 0) + 1; });
    const dup = Object.values(porFecha).some(n => n > 1);
    const sosp = esKg && enMes.some(c => c._ipUsado && Number(c.precio_unitario) > IP330_UMBRAL_KG_);
    const bajo = esKg && enMes.some(c => c._ipUsado && Number(c.precio_unitario) < IP332_MIN_KG_);
    const vigSosp = esKg && !enMes.length && vigIni > IP330_UMBRAL_KG_;
    const sinPrecio = !enMes.length && !vigIni;
    return { ym, enMes, cant, costo, vigIni, dup, sosp: sosp || vigSosp, bajo, sinPrecio, nCons: consMes.length };
  });
  return { p, pid, camp, camps, filas, esKg, recs };
}
function buildInsumosPrecios330_() {
  const prods = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.activo === true || String(p.activo).toUpperCase() === 'TRUE')
    .slice().sort((a, b) => (String(a.categoria) + a.nombre).localeCompare(String(b.categoria) + b.nombre));
  if (!S._ipProd && prods.length) { const mz = prods.find(p => /ma[ií]z/i.test(p.nombre)); S._ipProd = (mz || prods[0]).producto_id; }
  const D = ip330Datos_();
  let h = `<div class="panel"><div class="panel-title">📅 Insumos — Precios del mes</div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:10px">Elegí el producto y la campaña: ves el precio guardado de cada mes, cuánto se consumió y cuánto costó. Cargá o corregí el precio de cada mes acá mismo. El costo de cada consumo usa el último precio cargado <strong>antes o en</strong> su fecha.</div>
    <div class="fgrid">
      <div class="fg" style="min-width:240px"><label>Producto</label><select onchange="S._ipProd=this.value;render()">${(() => { let o = '', cat = null; prods.forEach(p => { if (p.categoria !== cat) { if (cat !== null) o += '</optgroup>'; cat = p.categoria; o += `<optgroup label="${cat || 'Sin categoría'}">`; } o += `<option value="${p.producto_id}" ${String(p.producto_id) === String(S._ipProd) ? 'selected' : ''}>${p.nombre} (${p.unidad || 'unidad'})</option>`; }); return o + (cat !== null ? '</optgroup>' : ''); })()}</select></div>
      <div class="fg"><label>Campaña</label><select onchange="S._ipCamp=this.value;render()">${D ? D.camps.map(c => `<option value="${c.campana_id}" ${String(c.campana_id) === String(D.camp && D.camp.campana_id) ? 'selected' : ''}>${c.nombre}</option>`).join('') : ''}</select></div>
      ${D && D.esKg ? `<div class="fg"><label>Cargar el precio</label><div class="radio-group"><div class="radio-pill ${(S._ipUnidad || 'kg') === 'kg' ? 'selected' : ''}" onclick="S._ipUnidad='kg';render()">por kg</div><div class="radio-pill ${(S._ipUnidad || 'kg') === 'tn' ? 'selected' : ''}" onclick="S._ipUnidad='tn';render()">por tonelada</div></div></div>` : ''}
    </div>`;
  if (!D) return h + '<div class="empty-state"><div class="msg">No hay productos cargados.</div></div></div>';
  const u = D.p.unidad || 'unidad', F = ip330Factor_();
  const uIn = F === 1000 ? 'tonelada' : u;
  const fP = v => '$ ' + fn(v, v < 100 && v % 1 ? 2 : (v % 1 ? 2 : 0));
  const nBajo = D.filas.filter(f => f.bajo).length, nSosp = D.filas.filter(f => f.sosp).length, nDup = D.filas.filter(f => f.dup).length;
  const nSin = D.filas.filter(f => f.sinPrecio && f.ym <= today().slice(0, 7)).length;
  if (nSosp || nDup || nSin || nBajo) {
    h += `<div style="background:var(--red-bg,#fdecea);border:1px solid var(--red);border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:13px">
      ${nSosp ? `<div>⚠ <strong>${nSosp} ${nSosp === 1 ? 'mes tiene' : 'meses tienen'} un precio de más de $ ${fn(IP330_UMBRAL_KG_)} por kg</strong>: parece cargado por tonelada. <button class="btn btn-primary btn-sm" onclick="ip330DividirSospechosos_()">Corregir: dividir por 1.000</button></div>` : ''}
      ${nBajo ? `<div style="margin-top:4px">⚠ <strong>${nBajo} ${nBajo === 1 ? 'mes tiene' : 'meses tienen'} un precio de menos de $ ${IP332_MIN_KG_} por kg</strong>: parece que se escribió el precio por kg con la opción "por tonelada" elegida. Volvé a cargarlo eligiendo "por kg" (se reemplaza).</div>` : ''}
      ${nDup ? `<div style="margin-top:4px">⚠ <strong>${nDup} ${nDup === 1 ? 'mes tiene' : 'meses tienen'} dos precios el mismo día</strong>: el sistema puede tomar cualquiera de los dos. Se usa el último cargado (los demás aparecen tachados). <button class="btn btn-secondary btn-sm" onclick="ip330LimpiarRepetidos_()">Borrar las valorizaciones tachadas</button></div>` : ''}
      ${nSin ? `<div style="margin-top:4px">⚠ <strong>${nSin} ${nSin === 1 ? 'mes' : 'meses'} sin ningún precio</strong> hasta hoy.</div>` : ''}
    </div>`;
  }
  h += `<div class="tw"><table class="dt"><thead><tr>
    <th>Mes</th><th>Precios guardados en el mes ($/${u})</th><th class="tr">Vigente el día 1</th>${F === 1000 ? '<th class="tr">Equivale ($/tn)</th>' : ''}
    <th>Nuevo precio del mes ($/${uIn})</th><th class="tr">Consumo del mes</th><th class="tr">Costo del mes</th><th>Estado</th></tr></thead><tbody>`;
  D.filas.forEach(f => {
    const regs = f.enMes.map(c => {
      const val = ip330EsValuacion_(c), mal = D.esKg && Number(c.precio_unitario) > IP330_UMBRAL_KG_;
      return `<div style="white-space:nowrap;${!c._ipUsado ? 'text-decoration:line-through;color:var(--text3);' : ''}${mal && c._ipUsado ? 'color:var(--red);font-weight:700' : ''}" title="${c._ipUsado ? 'Este es el precio que se usa' : 'No se usa: ese mismo día hay otro cargado después'}">${fd(c.fecha).slice(0, 5)} · ${fP(Number(c.precio_unitario))} <span style="font-size:11px;color:var(--text3);font-weight:400">${val ? 'valorización' : 'compra ' + fn(Number(c.cantidad)) + ' ' + u}</span>
        <a href="javascript:void(0)" title="Editar precio" onclick="ip330Editar_('${c.compra_id}')">✎</a>${val ? ` <a href="javascript:void(0)" title="Borrar" onclick="ip330Borrar_('${c.compra_id}')">🗑</a>` : ''}</div>`;
    }).join('') || '<span style="color:var(--text3)">—</span>';
    const est = f.bajo ? '<span style="color:var(--red);font-weight:700">⚠ precio muy bajo (¿cargaste $/kg con "por tonelada"?)</span>' : f.sosp ? '<span style="color:var(--red);font-weight:700">⚠ parece por tonelada</span>'
      : f.dup ? '<span style="color:var(--red);font-weight:700">⚠ 2 precios el mismo día</span>'
      : f.sinPrecio ? (f.ym <= today().slice(0, 7) ? '<span style="color:var(--gold-text,#a67c00);font-weight:700">falta cargar</span>' : '<span style="color:var(--text3)">—</span>')
      : f.enMes.length ? '<span style="color:var(--green-text)">✓</span>' : '<span style="color:var(--text3)">sigue el anterior</span>';
    h += `<tr${f.sosp || f.dup || f.bajo ? ' style="background:var(--red-bg,#fdecea)"' : ''}>
      <td style="font-weight:600;white-space:nowrap">${ip330NombreMes_(f.ym)}</td>
      <td>${regs}</td>
      <td class="tr">${f.vigIni ? fP(f.vigIni) : '—'}</td>${F === 1000 ? `<td class="tr">${f.vigIni ? '$ ' + fn(f.vigIni * 1000) : '—'}</td>` : ''}
      <td><input type="number" class="ip330-in" data-ym="${f.ym}" step="0.01" min="0" style="width:130px;text-align:right" placeholder="${f.vigIni ? fn(f.vigIni * F, F === 1 ? 2 : 0) : ''}" oninput="ip330Prev_(this)"><div class="ip330-prev" style="font-size:11px;color:var(--green-text)"></div></td>
      <td class="tr">${f.cant ? fn(f.cant) + ' ' + u : '—'}</td>
      <td class="tr" ${D.esKg && f.cant && f.costo / f.cant > IP330_UMBRAL_KG_ ? 'style="color:var(--red);font-weight:700"' : ''}>${f.cant ? '$ ' + fn(f.costo) : '—'}</td>
      <td>${est}</td></tr>`;
  });
  const tC = D.filas.reduce((a, f) => a + f.cant, 0), tK = D.filas.reduce((a, f) => a + f.costo, 0);
  h += `<tr style="background:var(--bg2);font-weight:800"><td>Total campaña</td><td></td><td></td>${F === 1000 ? '<td></td>' : ''}<td></td><td class="tr">${fn(tC)} ${u}</td><td class="tr">$ ${fn(tK)}</td><td>${tC ? '$ ' + fn(tK / tC, 2) + '/' + u + ' prom.' : ''}</td></tr>`;
  h += `</tbody></table></div>
    <div style="display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap">
      <button class="btn btn-primary" id="ip330-guardar" onclick="ip330Guardar_()">💾 Guardar los precios cargados</button>
      <span style="font-size:12px;color:var(--text3)">Se guarda el precio con fecha día 1 del mes${F === 1000 ? ', convertido a $/kg (÷ 1.000)' : ''}. Si el mes ya tiene una valorización, se reemplaza; las compras del mes no se tocan (sus precios se corrigen con ✎).</span>
    </div></div>`;
  return h;
}
function ip330Prev_(inp) {
  const d = inp.parentElement.querySelector('.ip330-prev'); if (!d) return;
  const v = Number(inp.value), F = ip330Factor_(), p = ip330Producto_();
  if (!(v > 0)) { d.textContent = ''; return; }
  const g = v / F;
  d.style.color = p && ip330EsKg_(p) && g > IP330_UMBRAL_KG_ ? 'var(--red)' : 'var(--green-text)';
  d.textContent = F === 1000 ? 'se guarda $ ' + fn(g, 2) + '/kg' : (p && ip330EsKg_(p) && g > IP330_UMBRAL_KG_ ? '⚠ ¿es por tonelada? $ ' + fn(g / 1000, 2) + '/kg' : '');
}
async function ip330Refrescar_() {
  invalidateCache('compras_insumos'); await loadEntity('compras_insumos', true);
  S.stockProductos = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
  render();
}
async function ip330Guardar_() {
  const D = ip330Datos_(); if (!D) return;
  const F = ip330Factor_();
  const items = [...document.querySelectorAll('.ip330-in')].map(i => ({ ym: i.dataset.ym, v: Number(i.value) })).filter(x => x.v > 0);
  if (!items.length) { toast('No cargaste ningún precio.', 'err'); return; }
  const raros = items.filter(x => D.esKg && x.v / F > IP330_UMBRAL_KG_);
  const bajos = items.filter(x => D.esKg && x.v / F < IP332_MIN_KG_);
  if (bajos.length && !confirm(`${bajos.length} precio(s) quedarían en menos de $ ${IP332_MIN_KG_} por kg (por ejemplo ${ip330NombreMes_(bajos[0].ym)}: $ ${fn(bajos[0].v / F, 3)}/kg).\n\n¿Los escribiste por kg con la opción "por tonelada" elegida? Si es así, cancelá y elegí "por kg".`)) return;
  if (raros.length && !confirm(`${raros.length} precio(s) quedarían en más de $ ${fn(IP330_UMBRAL_KG_)} por kg (por ejemplo ${ip330NombreMes_(raros[0].ym)}: $ ${fn(raros[0].v / F)}/kg).\n\n¿Seguro que no están cargados por tonelada? Si son por tonelada, cancelá y elegí "por tonelada".`)) return;
  const btn = document.getElementById('ip330-guardar'); if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }
  try {
    for (const x of items) {
      const precio = Math.round(x.v / F * 10000) / 10000;
      const vals = D.recs.filter(c => String(c.fecha || '').slice(0, 7) === x.ym && ip330EsValuacion_(c)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      if (vals.length) {
        await apiCall('update', { body: { entity: 'compras_insumos', id: vals[0].compra_id, data: { ...vals[0], fecha: x.ym + '-01', precio_unitario: precio, cantidad: 0, observaciones: 'Actualización de precio vigente (Precios del mes)' } } });
        for (const c of vals.slice(1)) await apiCall('delete', { body: { entity: 'compras_insumos', id: c.compra_id } });
      } else {
        await apiCall('create', { body: { entity: 'compras_insumos', data: { fecha: x.ym + '-01', producto_id: D.pid, cantidad: 0, precio_unitario: precio, proveedor: '', observaciones: 'Actualización de precio vigente (Precios del mes)', campo_id: '' } } });
      }
    }
    toast('✓ ' + items.length + ' precio(s) guardado(s)', 'ok');
    await ip330Refrescar_();
  } catch (err) { toast(err.message, 'err'); if (btn) { btn.disabled = false; btn.textContent = '💾 Guardar los precios cargados'; } }
}
async function ip330Editar_(id) {
  const c = (S.cache.compras_insumos || []).find(x => String(x.compra_id) === String(id)); if (!c) return;
  const p = ip330Producto_(), F = ip330Factor_();
  const uIn = F === 1000 ? 'tonelada' : ((p && p.unidad) || 'unidad');
  const r = prompt(`Precio del ${fd(c.fecha)} (${ip330EsValuacion_(c) ? 'valorización' : 'compra de ' + fn(Number(c.cantidad)) + ' ' + ((p && p.unidad) || '')}).\n\nNuevo precio por ${uIn}:`, String(Math.round(Number(c.precio_unitario) * F * 100) / 100));
  if (r === null) return;
  const v = Number(String(r).replace(/\./g, '').replace(',', '.'));
  if (!(v > 0)) { toast('Precio inválido.', 'err'); return; }
  const precio = Math.round(v / F * 10000) / 10000;
  if (p && ip330EsKg_(p) && precio > IP330_UMBRAL_KG_ && !confirm(`Quedaría en $ ${fn(precio)} por kg. ¿Seguro?`)) return;
  try { await apiCall('update', { body: { entity: 'compras_insumos', id: c.compra_id, data: { ...c, precio_unitario: precio } } }); toast('✓ Precio corregido', 'ok'); await ip330Refrescar_(); }
  catch (err) { toast(err.message, 'err'); }
}
async function ip330Borrar_(id) {
  const c = (S.cache.compras_insumos || []).find(x => String(x.compra_id) === String(id)); if (!c) return;
  if (!ip330EsValuacion_(c)) { toast('Las compras no se borran desde acá (solo se corrige su precio).', 'err'); return; }
  if (!confirm(`¿Borrar la valorización del ${fd(c.fecha)} de $ ${fn(Number(c.precio_unitario), 2)}?`)) return;
  try { await apiCall('delete', { body: { entity: 'compras_insumos', id: c.compra_id } }); toast('✓ Borrada', 'ok'); await ip330Refrescar_(); }
  catch (err) { toast(err.message, 'err'); }
}
async function ip330LimpiarRepetidos_() { // v331
  const D = ip330Datos_(); if (!D) return;
  const lst = []; D.filas.forEach(f => f.enMes.forEach(c => { if (!c._ipUsado && ip330EsValuacion_(c)) lst.push(c); }));
  if (!lst.length) { toast('No hay valorizaciones repetidas para borrar (las compras no se borran).', 'err'); return; }
  if (!confirm(`Se van a borrar ${lst.length} valorización(es) de "${D.p.nombre}" que no se usan porque ese mismo día hay otra cargada después:\n\n` + lst.map(c => fd(c.fecha) + ': $ ' + fn(Number(c.precio_unitario), 2)).join('\n') + '\n\n¿Continuar?')) return;
  try { for (const c of lst) await apiCall('delete', { body: { entity: 'compras_insumos', id: c.compra_id } }); toast('✓ ' + lst.length + ' borrada(s)', 'ok'); await ip330Refrescar_(); }
  catch (err) { toast(err.message, 'err'); }
}
async function ip330DividirSospechosos_() {
  const p = ip330Producto_(); if (!p || !ip330EsKg_(p)) return;
  const lst = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(p.producto_id) && Number(c.precio_unitario) > IP330_UMBRAL_KG_);
  if (!lst.length) return;
  if (!confirm(`Se van a dividir por 1.000 ${lst.length} precio(s) de "${p.nombre}" (de todas las fechas), por ejemplo ${fd(lst[0].fecha)}: $ ${fn(Number(lst[0].precio_unitario))} → $ ${fn(Number(lst[0].precio_unitario) / 1000, 2)}/kg.\n\n¿Continuar?`)) return;
  try {
    for (const c of lst) await apiCall('update', { body: { entity: 'compras_insumos', id: c.compra_id, data: { ...c, precio_unitario: Math.round(Number(c.precio_unitario) / 1000 * 10000) / 10000 } } });
    toast('✓ ' + lst.length + ' precio(s) corregido(s)', 'ok'); await ip330Refrescar_();
  } catch (err) { toast(err.message, 'err'); }
}

// ═══════════════════════════════════════════════════════════════════════
// v351 -- MOVIMIENTOS DE UN PRODUCTO (Crist, 09/12/2026)
// Entradas, salidas y saldo de UN producto (nunca todos juntos), con el $ de
// cada consumo y el costo por actividad. Para que coincida con los dashboards:
// - período por defecto = la campaña, y los consumos se asignan por su campaña
//   (campanaEfectiva_), igual que Alimentación y Veterinaria;
// - el $ de cada consumo sale de egPrecioVigenteProducto_, el mismo precio que
//   usan los dashboards (precio vigente a la fecha del consumo).
// ═══════════════════════════════════════════════════════════════════════
function insKardexProd351_() {
  const prods = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.activo === true || String(p.activo).toUpperCase() === 'TRUE');
  if (S._insKProd && prods.some(p => String(p.producto_id) === String(S._insKProd))) return S._insKProd;
  const pr = prods.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))[0];
  return pr ? pr.producto_id : '';
}
function insKardexCtx351_() {
  const k = S._insK || (S._insK = {});
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')));
  if (!k.periodo) { const act = (typeof campanaActivaGet_ === 'function' && campanaActivaGet_()) || camps[0]; k.periodo = act ? String(act.campana_id) : 'fechas'; }
  const camp = k.periodo === 'fechas' ? null : camps.find(c => String(c.campana_id) === String(k.periodo)) || null;
  if (!camp && k.periodo !== 'fechas') k.periodo = 'fechas';
  const desde = camp ? String(camp.fecha_inicio || '') : (k.desde || '');
  const hastaC = camp ? String(camp.fecha_fin || '') : (k.hasta || '');
  const hasta = camp ? (hastaC && hastaC < today() ? hastaC : today()) : hastaC;
  return { k, camps, camp, desde, hasta, campo: k.campo || '' };
}
window.insKardexSet351_ = function (campo, valor) {
  const k = S._insK || (S._insK = {});
  k[campo] = valor;
  insKardexRender351_();
};
window.insKardexRender351_ = function () {
  const el = document.getElementById('ins-kardex');
  if (!el) return;
  const enStock = (S._insTab || 'cargar') === 'stock';
  el.innerHTML = insKardex351_(enStock ? S._insStockVer : insKardexProd351_(), enStock ? 'stock' : 'cargar');
  ['compras_insumos:compra_id', 'consumos_insumos:consumo_id', 'traslados_insumos:traslado_id', 'ajustes_insumos:ajuste_id'].forEach(x => { const [e, i] = x.split(':'); attachTableDeleteEvents(e, i); });
};
function insFactura351_(c) {
  if (c.nro_factura) return String(c.nro_factura);
  const m = /Factura\s+(?:.*?\s)?(\d{1,5}-\d{3,8})/i.exec(String(c.observaciones || '')) || /(?:fac(?:tura)?\.?\s*(?:n[°º]?\s*)?)(\d{1,5}-\d{3,8})/i.exec(String(c.observaciones || ''));
  return m ? m[1] : '';
}
function insKardex351_(productoId, donde) {
  const p = ((S.catalogs && S.catalogs.productos) || []).find(x => String(x.producto_id) === String(productoId));
  if (!p) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Elegí un producto arriba para ver sus movimientos.</div></div>';
  if (S.cache.consumos_insumos === undefined || S.cache.compras_insumos === undefined) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando datos…</div></div>';
  const { k, camps, camp, desde, hasta, campo } = insKardexCtx351_();
  const pid = String(productoId), porCampo = esPorCampo_(p.por_campo), u = p.unidad || '';
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosPorId = Object.fromEntries(((S.catalogs && S.catalogs.rodeos) || []).map(r => [String(r.rodeo_id), r]));
  const mio = x => String(x.producto_id) === pid;
  let compras = (S.cache.compras_insumos || []).filter(mio);
  let consumos = (S.cache.consumos_insumos || []).filter(mio);
  let traslados = (porCampo && campo) ? (S.cache.traslados_insumos || []).filter(mio) : [];
  let ajustes = (S.cache.ajustes_insumos || []).filter(mio);
  // Campo: en productos por campo filtra todo (con traslados); en stock común solo
  // tiene sentido para los consumos (el stock es uno solo) → se muestran solo esos.
  const soloConsumos = !!campo && !porCampo;
  if (campo) {
    consumos = consumos.filter(c => String(c.campo_id) === String(campo));
    if (porCampo) {
      compras = compras.filter(c => String(c.campo_id) === String(campo));
      ajustes = ajustes.filter(a => String(a.campo_id) === String(campo));
      traslados = traslados.filter(t => String(t.campo_origen_id) === String(campo) || String(t.campo_destino_id) === String(campo));
    } else { compras = []; ajustes = []; }
  }
  const esPrecio = c => !(Number(c.cantidad) > 0); // valorización de precio (cantidad 0): no mueve stock
  const enRango = f => (!desde || String(f) >= desde) && (!hasta || String(f) <= hasta);
  // Saldo inicial
  let saldoIni = 0;
  if (desde && !soloConsumos) {
    compras.forEach(c => { if (String(c.fecha) < desde) saldoIni += Number(c.cantidad) || 0; });
    consumos.forEach(c => { if (String(c.fecha) < desde) saldoIni -= Number(c.cantidad) || 0; });
    ajustes.forEach(a => { if (String(a.fecha) < desde) saldoIni += Number(a.cantidad) || 0; });
    traslados.forEach(t => { if (String(t.fecha) >= desde) return; const q = Number(t.cantidad) || 0; if (String(t.campo_destino_id) === String(campo)) saldoIni += q; if (String(t.campo_origen_id) === String(campo)) saldoIni -= q; });
  }
  const campNom = id => { const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(id)); return c ? c.nombre : ''; };
  const movs = [];
  compras.filter(c => enRango(c.fecha) && !esPrecio(c)).forEach(c => {
    const fac = insFactura351_(c), pu = Number(c.precio_unitario) || 0;
    const prod352 = insEsProduccion352_(p);
    const tipoC = pu > 0 ? 'Compra' : (prod352 ? 'Producción' : 'Pendiente de factura');
    movs.push({ fecha: c.fecha, tipo: tipoC, cls: tipoC === 'Pendiente de factura' ? 'pill-gold' : 'pill-green', ent: Number(c.cantidad) || 0, sal: 0,
      det: [fac ? 'Fac. ' + fac : '', c.proveedor || '', porCampo && c.campo_id ? campoNombre(c.campo_id) : '', tipoC === 'Pendiente de factura' ? 'sin precio: lo completa la factura' : (tipoC === 'Producción' ? String(c.observaciones || '').replace(/\s*—?\s*⚠?\s*FALTA PRECIO.*$/i, '') || 'se valoriza con Precios del mes' : ''), !fac && tipoC === 'Compra' ? insObsCorta352_(c.observaciones) : '', pu > 0 ? '$ ' + fn(pu, pu % 1 ? 2 : 0) + ' por ' + (u || 'unidad') : ''].filter(Boolean).join(' · ') || '—',
      obs: String(c.observaciones || ''),
      pesos: pu > 0 ? pu * (Number(c.cantidad) || 0) : 0, entity: 'compras_insumos', idCol: 'compra_id', id: c.compra_id });
  });
  // Costo por actividad: TODOS los consumos de la campaña (aunque la fecha caiga
  // fuera del período), como el dashboard. Con período por fechas, los del rango.
  const porAct = { cria: 0, recria: 0, engorde: 0, otra: 0 };
  let fueraRango = 0, sinPrecio = 0;
  consumos.forEach(c => {
    const cant = Number(c.cantidad) || 0, precio = egPrecioVigenteProducto_(c.producto_id, c.fecha), costo = cant * precio;
    const campC = campanaEfectiva_(c.fecha, c.campana_id);
    const deLaCamp = camp ? campC === String(camp.campana_id) : enRango(c.fecha);
    if (deLaCamp) {
      const r = rodeosPorId[String(c.rodeo_id)];
      const act = r ? ciActDeRodeo_(r) : 'otra';
      porAct[porAct[act] !== undefined ? act : 'otra'] += costo;
      if (!enRango(c.fecha)) fueraRango++;
      if (!(precio > 0)) sinPrecio++;
    }
    if (!enRango(c.fecha)) return;
    const otraCamp = camp && campC && campC !== String(camp.campana_id) ? campNom(campC) : '';
    movs.push({ fecha: c.fecha, tipo: 'Consumo', cls: 'pill-clay', ent: 0, sal: cant,
      det: [porCampo || !campo ? (c.campo_id ? campoNombre(c.campo_id) : '') : '', c.rodeo_id ? rodeoNombre(c.rodeo_id) : '', insObsCorta352_(String(c.observaciones || '').replace(/\s*\[(iatf|editado)\]/gi, m => /iatf/i.test(m) ? ' · IATF' : '')), otraCamp ? '<span class="pill pill-gold" style="font-size:10px">campaña ' + otraCamp + '</span>' : ''].filter(Boolean).join(' · ') || '—',
      obs: String(c.observaciones || ''), pesos: costo, sinPrecio: !(precio > 0), entity: 'consumos_insumos', idCol: 'consumo_id', id: c.consumo_id });
  });
  traslados.filter(t => enRango(t.fecha)).forEach(t => {
    const entra = String(t.campo_destino_id) === String(campo);
    movs.push({ fecha: t.fecha, tipo: 'Traslado', cls: 'pill-blue', ent: entra ? Number(t.cantidad) || 0 : 0, sal: entra ? 0 : Number(t.cantidad) || 0,
      det: (entra ? 'Desde ' + campoNombre(t.campo_origen_id) : 'Hacia ' + campoNombre(t.campo_destino_id)) + (t.observaciones ? ' · ' + t.observaciones : ''), pesos: 0, entity: 'traslados_insumos', idCol: 'traslado_id', id: t.traslado_id });
  });
  ajustes.filter(a => enRango(a.fecha)).forEach(a => {
    const q = Number(a.cantidad) || 0;
    movs.push({ fecha: a.fecha, tipo: 'Ajuste', cls: q >= 0 ? 'pill-green' : 'pill-clay', ent: q > 0 ? q : 0, sal: q < 0 ? -q : 0, det: a.observaciones || '—', pesos: 0, entity: 'ajustes_insumos', idCol: 'ajuste_id', id: a.ajuste_id });
  });
  const orden = { Compra: 0, 'Pendiente de factura': 0, 'Producción': 0, Ajuste: 1, Traslado: 2, Consumo: 3 };
  movs.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || orden[a.tipo] - orden[b.tipo]);
  let saldo = saldoIni, entT = 0, salT = 0, costoCons = 0;
  movs.forEach(m => { saldo += m.ent - m.sal; m.saldo = saldo; entT += m.ent; salT += m.sal; if (m.tipo === 'Consumo') costoCons += m.pesos; });
  const pv = egPrecioVigenteProducto_(pid, today());
  const nomCampo = campo ? campoNombre(campo) : '';
  const sel = (v, x) => String(v) === String(x) ? 'selected' : '';
  let h = `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px">
    <div class="panel-title" style="margin:0">Movimientos de ${p.nombre}${nomCampo ? ' — ' + nomCampo : ''}</div>
    <span style="font-size:12px;color:var(--text3)">${u}${porCampo ? ' · se guarda por campo' : ' · stock común'} · precio vigente hoy: ${pv > 0 ? '$ ' + fn(pv, pv % 1 ? 2 : 0) + ' por ' + (u || 'unidad') : '<span style="color:var(--red)">sin precio</span>'} · <a href="javascript:void(0)" onclick="S._ipProd='${pid}';goto('insumos_precios')">ver precios por mes</a></span>
  </div>
  <div class="fgrid" style="margin-bottom:10px">
    <div class="fg" style="min-width:240px"><label>Período</label><select onchange="insKardexSet351_('periodo', this.value)">
      ${camps.map(c => `<option value="${c.campana_id}" ${sel(k.periodo, c.campana_id)}>Campaña ${c.nombre}${esPorCampo_(c.activa) ? ' (activa)' : ''}</option>`).join('')}
      <option value="fechas" ${sel(k.periodo, 'fechas')}>Entre fechas…</option></select></div>
    ${k.periodo === 'fechas' ? `<div class="fg"><label>Desde</label><input type="date" value="${k.desde || ''}" onchange="insKardexSet351_('desde', this.value)"></div>
    <div class="fg"><label>Hasta</label><input type="date" value="${k.hasta || ''}" onchange="insKardexSet351_('hasta', this.value)"></div>` : `<div class="fg"><label>Fechas</label><div style="font-size:13px;padding:8px 0">${fd(desde)} al ${fd(hasta)}</div></div>`}
    <div class="fg"><label>Campo</label><select onchange="insKardexSet351_('campo', this.value)"><option value="">Todos los campos</option>${campos.map(c => `<option value="${c.campo_id}" ${sel(campo, c.campo_id)}>${c.nombre}</option>`).join('')}</select></div>
  </div>`;
  const kpi = (l, v, st) => `<div class="kpi"${st ? ' style="' + st + '"' : ''}><div class="kpi-label">${l}</div><div class="kpi-val" style="font-size:18px">${v}</div></div>`;
  const q = v => fn(v, v % 1 ? 2 : 0) + ' ' + u;
  h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:10px">
    ${soloConsumos ? '' : kpi('Saldo al ' + fd(desde || (movs[0] && movs[0].fecha) || today()), q(saldoIni))}
    ${soloConsumos ? '' : kpi('Entradas', '+ ' + q(entT))}
    ${kpi(soloConsumos ? 'Consumido en ' + nomCampo : 'Salidas', '− ' + q(salT))}
    ${soloConsumos ? '' : kpi('Saldo al ' + fd(hasta || today()), q(saldo), 'background:var(--green-bg)')}
    ${kpi('Costo de lo consumido', '$ ' + fn(Math.round(costoCons)), 'background:var(--clay-bg)')}
  </div>`;
  if (soloConsumos) h += `<div style="font-size:12px;color:var(--text3);margin-bottom:8px">${p.nombre} es de stock común (un solo stock para todos los campos): con un campo elegido se ven solo los consumos de ese campo, sin saldo.</div>`;
  const actTxt = [['cria', 'Cría'], ['recria', 'Recría'], ['engorde', 'Terminación']].map(([a, l]) => `<span class="pill pill-green" style="font-size:12px">${l} $ ${fn(Math.round(porAct[a]))}</span>`).join(' ');
  h += `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;margin-bottom:10px">
    <b>Costo por actividad${camp ? ' (campaña ' + camp.nombre + ')' : ''}:</b> ${actTxt}${porAct.otra ? ` <span class="pill pill-gold" style="font-size:12px">Sin actividad $ ${fn(Math.round(porAct.otra))}</span>` : ''}
    <span style="font-size:11.5px;color:var(--text3)">mismo precio y misma campaña que el dashboard de cada actividad${fueraRango ? ' · incluye ' + fueraRango + ' consumo(s) de esta campaña con fecha fuera del período' : ''}</span>
    ${sinPrecio ? `<span style="font-size:12px;color:var(--red);font-weight:600">⚠ ${sinPrecio} consumo(s) sin precio: cuentan $ 0</span>` : ''}
  </div>`;
  if (!movs.length) return h + `<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay movimientos de ${p.nombre} en este período.</div></div>`;
  h += `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Movimiento</th><th class="tr">Entrada</th><th class="tr">Salida</th>${soloConsumos ? '' : '<th class="tr">Saldo</th>'}<th class="tr">$</th><th>Detalle</th><th></th></tr></thead><tbody>`;
  movs.slice().reverse().forEach(m => {
    h += `<tr><td style="white-space:nowrap">${fd(m.fecha)}</td><td><span class="pill ${m.cls}" style="white-space:nowrap">${m.tipo}</span></td>
      <td class="tr" style="white-space:nowrap">${m.ent ? fn(m.ent, m.ent % 1 ? 2 : 0) : '—'}</td><td class="tr" style="white-space:nowrap">${m.sal ? fn(m.sal, m.sal % 1 ? 2 : 0) : '—'}</td>
      ${soloConsumos ? '' : `<td class="tr" style="white-space:nowrap"><strong>${fn(m.saldo, m.saldo % 1 ? 2 : 0)}</strong></td>`}
      <td class="tr" style="white-space:nowrap">${m.pesos ? '$ ' + fn(Math.round(m.pesos)) : (m.sinPrecio ? '<span style="color:var(--red)">sin precio</span>' : '—')}</td>
      <td style="font-size:12.5px;white-space:normal;min-width:220px;max-width:480px" title="${String(m.obs || '').replace(/"/g, '&quot;')}">${m.det}</td>
      <td><div class="row-actions"><button class="icon-btn" data-edit="${m.id}" data-entity="${m.entity}" data-idcol="${m.idCol}" title="Corregir">✎</button><button class="icon-btn danger" data-del="${m.id}" data-entity="${m.entity}" data-idcol="${m.idCol}" title="Eliminar">✕</button></div></td></tr>`;
  });
  h += `</tbody></table></div><div style="font-size:11.5px;color:var(--text3);margin-top:6px">Lo más nuevo arriba. El saldo de cada fila es el stock después de ese movimiento.</div>`;
  return h;
}

// v352 -- Pendientes de factura de un producto: compras con cantidad y SIN precio
// (las graba Cargar cuando el consumo supera el stock, y el importador de
// Fielddata con "⚠ Falta precio"). Las más viejas primero.
function insEsProduccion352_(p) { return !!p && (p.produccion_propia === true || String(p.produccion_propia).toUpperCase() === 'TRUE'); }
function insPendientes352_(productoId, campoId) {
  const p = ((S.catalogs && S.catalogs.productos) || []).find(x => String(x.producto_id) === String(productoId));
  if (insEsProduccion352_(p)) return []; // producción propia (rollos, maíz, silo, pasturas): sus ingresos sin precio no esperan factura
  const pc = p && esPorCampo_(p.por_campo);
  return (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(productoId) && Number(c.cantidad) > 0 && !(Number(c.precio_unitario) > 0)
    && (!pc || !campoId || String(c.campo_id) === String(campoId)))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || (Number(a.compra_id) || 0) - (Number(b.compra_id) || 0));
}

// v352 -- observación acortada para la planilla (la completa queda al pasar el mouse)
function insObsCorta352_(t) {
  t = String(t || '').replace(/^Fielddata tratamiento:\s*/i, '').replace(/\s+/g, ' ').trim();
  return t.length > 110 ? t.slice(0, 107) + '…' : t;
}

// ═══════════════════════════════════════════════════════════════════════
// v353 -- RECUENTO FÍSICO Y CONTROL DE STOCK (Crist, 09/12/2026)
// 1) se elige categoría y fecha; 2) se baja la planilla para contar (Excel);
// 3) se tipea lo contado: la app muestra stock del sistema a esa fecha, la
// diferencia y su valor; 4) "Grabar ajustes" crea todos los Ajustes juntos
// (fecha del recuento, observación "Recuento físico"). Cada producto muestra
// su último recuento, para controlar cuánto se desvía.
// ═══════════════════════════════════════════════════════════════════════
function insRecuentoFilas353_() {
  const R = S._rec || (S._rec = { cat: 'Veterinaria', fecha: today(), contado: {} });
  const prods = ((S.catalogs && S.catalogs.productos) || []).filter(p => (!R.cat || p.categoria === R.cat));
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const st = insStockAFecha_(R.fecha);
  const filas = [];
  prods.forEach(p => {
    const pid = String(p.producto_id), activo = p.activo === true || String(p.activo).toUpperCase() === 'TRUE';
    const r = st[pid] || { total: 0, porCampo: {} };
    if (esPorCampo_(p.por_campo)) {
      campos.forEach(c => { const sis = r.porCampo[String(c.campo_id)] || 0; if (activo || Math.abs(sis) > 1e-9) filas.push({ p, key: pid + '|' + c.campo_id, campoId: String(c.campo_id), sis }); });
    } else if (activo || Math.abs(r.total) > 1e-9) filas.push({ p, key: pid + '|', campoId: '', sis: r.total });
  });
  filas.sort((a, b) => String(a.p.nombre).localeCompare(String(b.p.nombre), 'es') || String(a.campoId).localeCompare(String(b.campoId)));
  // último recuento de cada producto (ajustes con "Recuento físico")
  const ult = {};
  (S.cache.ajustes_insumos || []).filter(a => /recuento f[ií]sico/i.test(String(a.observaciones || ''))).forEach(a => {
    const k = String(a.producto_id) + '|' + (a.campo_id ? String(a.campo_id) : '');
    if (!ult[k] || String(a.fecha) > String(ult[k].fecha)) ult[k] = a;
  });
  filas.forEach(f => {
    const v = R.contado[f.key];
    f.contado = v === undefined || v === '' ? null : Number(v);
    f.dif = f.contado === null ? null : Math.round((f.contado - f.sis) * 10000) / 10000;
    f.precio = egPrecioVigenteProducto_(f.p.producto_id, R.fecha);
    f.ult = ult[f.key] || ult[String(f.p.producto_id) + '|'] || null;
  });
  return { R, filas };
}
window.insRecSet353_ = function (k, v) {
  const R = S._rec || (S._rec = { cat: 'Veterinaria', fecha: today(), contado: {} });
  if (k === 'cat' || k === 'fecha') { R[k] = v; render(); return; }
  R.contado[k] = v;
  // actualizar solo la fila (sin redibujar toda la pantalla, para no perder el foco)
  const { filas } = insRecuentoFilas353_();
  const f = filas.find(x => x.key === k);
  const el = document.getElementById('rec-dif-' + k.replace(/[^\w]/g, '_'));
  if (el && f) el.innerHTML = insRecDifHtml353_(f);
  const tot = document.getElementById('rec-resumen');
  if (tot) tot.innerHTML = insRecResumen353_(filas);
};
function insRecDifHtml353_(f) {
  if (f.dif === null) return '<span style="color:var(--text3)">—</span>';
  const u = f.p.unidad || '';
  if (Math.abs(f.dif) < 1e-9) return '<span style="color:var(--green-text);font-weight:700">✓ coincide</span>';
  const val = f.precio > 0 ? ' <span style="color:var(--text3);font-weight:400">($ ' + fn(Math.round(Math.abs(f.dif) * f.precio)) + ')</span>' : '';
  return `<span style="color:${f.dif < 0 ? 'var(--red)' : 'var(--green-text)'};font-weight:700">${f.dif > 0 ? '+' : '−'} ${fn(Math.abs(f.dif), Math.abs(f.dif) % 1 ? 2 : 0)} ${u}</span>${val}`;
}
function insRecResumen353_(filas) {
  const cont = filas.filter(f => f.contado !== null), difs = cont.filter(f => Math.abs(f.dif) > 1e-9);
  const falt = difs.filter(f => f.dif < 0).reduce((a, f) => a + (-f.dif) * (f.precio || 0), 0);
  const sobr = difs.filter(f => f.dif > 0).reduce((a, f) => a + f.dif * (f.precio || 0), 0);
  return `Contados: <b>${cont.length}</b> de ${filas.length} · con diferencia: <b>${difs.length}</b> · faltante valorizado: <b style="color:var(--red)">$ ${fn(Math.round(falt))}</b> · sobrante: <b style="color:var(--green-text)">$ ${fn(Math.round(sobr))}</b>`;
}
function insRecuento353_() {
  if (S.cache.compras_insumos === undefined || S.cache.consumos_insumos === undefined) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando datos…</div></div>';
  const { R, filas } = insRecuentoFilas353_();
  const cats = [...new Set(((S.catalogs && S.catalogs.productos) || []).map(p => p.categoria).filter(Boolean))];
  let h = `<div class="panel">
    <div class="panel-title">🧮 Recuento físico</div>
    <ol style="font-size:13px;color:var(--text2);margin:0 0 10px;padding-left:18px;line-height:1.6">
      <li>Antes de contar, cargá o importá todos los consumos hasta la fecha del recuento (si no, la diferencia sale mal).</li>
      <li>Bajá la planilla y contá (cc, frascos, dosis: en la <b>unidad</b> de cada producto).</li>
      <li>Tipeá lo contado al lado de cada producto. Dejá vacío lo que no contaste: no se toca.</li>
      <li><b>Grabar ajustes</b> crea un Ajuste por cada diferencia, con la fecha del recuento.</li>
    </ol>
    <div class="fgrid">
      <div class="fg"><label>Categoría</label><select onchange="insRecSet353_('cat', this.value)"><option value="">Todas</option>${cats.map(c => `<option ${R.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="fg"><label>Fecha del recuento</label><input type="date" value="${R.fecha}" onchange="insRecSet353_('fecha', this.value)"></div>
      <div class="fg" style="justify-content:flex-end"><label>&nbsp;</label><button class="btn btn-secondary" onclick="insRecExcel353_()">⬇ Planilla para contar (Excel)</button></div>
    </div>
  </div>
  <div class="panel">
    <div id="rec-resumen" style="font-size:13px;margin-bottom:10px">${insRecResumen353_(filas)}</div>
    <div class="tw"><table class="dt"><thead><tr><th>Producto</th><th>Campo</th><th class="tr">Stock según sistema al ${fd(R.fecha)}</th><th style="min-width:130px">Contado</th><th>Diferencia</th><th>Último recuento</th></tr></thead><tbody>`;
  filas.forEach(f => {
    const u = f.p.unidad || '', k = f.key, idk = k.replace(/[^\w]/g, '_');
    const ultTxt = f.ult ? fd(f.ult.fecha) + ' · ' + (Number(f.ult.cantidad) > 0 ? '+' : '−') + ' ' + fn(Math.abs(Number(f.ult.cantidad) || 0)) + ' ' + u : '<span style="color:var(--text3)">nunca</span>';
    h += `<tr><td><strong>${f.p.nombre}</strong> <span style="font-size:11px;color:var(--text3)">${u}</span></td><td style="font-size:12px">${f.campoId ? campoNombre(f.campoId) : 'común'}</td>
      <td class="tr">${fn(f.sis, f.sis % 1 ? 2 : 0)} ${u}</td>
      <td><input type="number" step="any" min="0" value="${f.contado === null ? '' : f.contado}" placeholder="contado" style="width:110px;padding:4px 6px" oninput="insRecSet353_('${k}', this.value)"></td>
      <td id="rec-dif-${idk}">${insRecDifHtml353_(f)}</td><td style="font-size:12px">${ultTxt}</td></tr>`;
  });
  h += `</tbody></table></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap">
      <button class="btn btn-secondary" onclick="if(confirm('¿Borrar todo lo tipeado?')){S._rec.contado={};render()}">Limpiar</button>
      <button class="btn btn-primary" id="rec-grabar" onclick="insRecGrabar353_()">✓ Grabar ajustes</button>
    </div>
  </div>`;
  return h;
}
window.insRecGrabar353_ = async function () {
  const { R, filas } = insRecuentoFilas353_();
  const difs = filas.filter(f => f.contado !== null && Math.abs(f.dif) > 1e-9);
  if (!difs.length) { toast(filas.some(f => f.contado !== null) ? 'Todo lo contado coincide con el sistema: no hay ajustes para grabar.' : 'No tipeaste ningún contado.', 'ok'); return; }
  const lista = difs.slice(0, 15).map(f => '• ' + f.p.nombre + (f.campoId ? ' (' + campoNombre(f.campoId) + ')' : '') + ': ' + (f.dif > 0 ? '+' : '−') + fn(Math.abs(f.dif), Math.abs(f.dif) % 1 ? 2 : 0) + ' ' + (f.p.unidad || '')).join('\n');
  if (!confirm('Se van a grabar ' + difs.length + ' ajustes con fecha ' + fd(R.fecha) + ':\n\n' + lista + (difs.length > 15 ? '\n… y ' + (difs.length - 15) + ' más' : '') + '\n\n¿Grabar?')) return;
  const b = document.getElementById('rec-grabar'); if (b) b.disabled = true;
  const camp = typeof campanaDeFecha_ === 'function' ? campanaDeFecha_(R.fecha) : null;
  const ops = difs.map(f => ({ op: 'create', entity: 'ajustes_insumos', data: {
    fecha: R.fecha, producto_id: f.p.producto_id, cantidad: f.dif, campo_id: f.campoId || '',
    observaciones: 'Recuento físico ' + fd(R.fecha) + ' (sistema ' + fn(f.sis, f.sis % 1 ? 2 : 0) + ', contado ' + fn(f.contado, f.contado % 1 ? 2 : 0) + ' ' + (f.p.unidad || '') + ')',
    campana_id: camp ? String(camp.campana_id) : '' } }));
  try {
    const lote = await apiLote_(ops, ['ajustes_insumos', 'stockProductos']);
    let ok = 0, mal = [];
    if (lote) (lote.resultados || []).forEach((x, i) => { if (x && x.ok) ok++; else mal.push(difs[i].p.nombre + ': ' + ((x && x.error) || 'sin respuesta')); });
    else { for (let i = 0; i < ops.length; i++) { try { await apiCall('create', { body: { entity: 'ajustes_insumos', data: ops[i].data } }); ok++; } catch (e) { mal.push(difs[i].p.nombre + ': ' + e.message); } } invalidateCache('ajustes_insumos'); await loadEntity('ajustes_insumos', true); S.stockProductos = null; await loadStockProductos(); }
    if (lote && ok + mal.length < ops.length) { await loadEntity('ajustes_insumos', true); }
    if (mal.length) toast('Se grabaron ' + ok + ' ajustes. No se grabaron: ' + mal.join(' · ') + '. Fijate en la planilla del producto antes de reintentar.', 'err');
    else toast('Recuento grabado: ' + ok + ' ajustes al ' + fd(R.fecha) + '.', 'ok');
    // lo ya ajustado se limpia (ahora el sistema coincide)
    difs.forEach(f => { delete R.contado[f.key]; });
    render();
  } catch (err) { toast(err.message, 'err'); if (b) b.disabled = false; }
};
window.insRecExcel353_ = async function () {
  try {
    if (!window.XLSX || !window.__xlsxStyleLoaded) {
      await new Promise((resolve, reject) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js'; sc.onload = () => { window.__xlsxStyleLoaded = true; resolve(); }; sc.onerror = () => reject(new Error('No se pudo cargar la librería de Excel')); document.head.appendChild(sc); });
    }
    const X = window.XLSX;
    const { R, filas } = insRecuentoFilas353_();
    const aoa = [['Recuento físico de insumos' + (R.cat ? ' — ' + R.cat : '')], ['Fecha del recuento: ' + fd(R.fecha) + '   ·   Contar en la unidad indicada'], [],
      ['Producto', 'Campo', 'Unidad', 'Contado', 'Observación']];
    filas.forEach(f => aoa.push([f.p.nombre, f.campoId ? campoNombre(f.campoId) : 'común', f.p.unidad || '', '', '']));
    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 34 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 36 }];
    const borde = { top: { style: 'thin', color: { rgb: '999999' } }, bottom: { style: 'thin', color: { rgb: '999999' } }, left: { style: 'thin', color: { rgb: '999999' } }, right: { style: 'thin', color: { rgb: '999999' } } };
    for (let rI = 3; rI < aoa.length; rI++) for (let c = 0; c < 5; c++) { const ref = X.utils.encode_cell({ r: rI, c }); if (!ws[ref]) ws[ref] = { t: 's', v: '' }; ws[ref].s = Object.assign({ border: borde }, rI === 3 ? { font: { bold: true }, fill: { fgColor: { rgb: 'EFEAE0' } } } : {}); }
    if (ws.A1) ws.A1.s = { font: { bold: true, sz: 14 } };
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Recuento');
    X.writeFile(wb, 'Recuento_' + (R.cat || 'insumos') + '_' + R.fecha + '.xlsx');
  } catch (e) { toast(e.message, 'err'); }
};
