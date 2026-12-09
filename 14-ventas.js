
function actividadDeRodeo_(rodeoId) {
  const r = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId));
  return r ? (r.actividad || 'Cría') : 'Cría';
}

// Devuelve la campaña a precargar por defecto en el formulario de Ventas.
// Prioridad: la campaña marcada explícitamente como "activa" en la pestaña Campañas
// (criterio confiable, decidido por el usuario). Si todavía no hay ninguna marcada,
// cae como fallback a la última usada por fecha — mejor que dejarlo vacío siempre.
function ultimaCampanaVentas_() {
  const activa = campanaActivaGet_();
  if (activa) return activa.nombre || '';
  const ventasConCampana = (S.cache.ventas || []).filter(v => v.campana);
  if (!ventasConCampana.length) return '';
  const ordenadas = ventasConCampana.slice().sort((a, b) => String(b.fecha_salida || '').localeCompare(String(a.fecha_salida || '')));
  return ordenadas[0].campana || '';
}

function buildVentas() {
  const items = S.cache.ventas || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const compradores = (S.catalogs && S.catalogs.compradores) || [];
  const rodeosAptos = rodeosPorCampo(campos[0]?.campo_id);

  // Separar por estado
  const pendientes = items.filter(v => !v.importe_liq && !v.estado?.includes('liquidado'));
  const liquidadas = items.filter(v => v.importe_liq || v.estado?.includes('liquidado'));
  // Nombre de campaña real para mostrar en la tabla — SIEMPRE deriva del
  // campana_id guardado (fuente de verdad), no del texto viejo. Si falta
  // (registro viejo sin campana_id todavía), cae al texto viejo, y si
  // tampoco hay texto, se propone por fecha (mismo criterio que el resto).
  const conCampanaNombre_ = v => {
    let nombre = null;
    if (v.campana_id) {
      const c = (S.cache.campanas||[]).find(x => String(x.campana_id) === String(v.campana_id));
      nombre = c ? c.nombre : null;
    }
    if (!nombre && v.campana) nombre = v.campana + ' (sin confirmar)';
    if (!nombre) {
      const c = campanaDeFecha_(v.fecha_salida);
      nombre = c ? c.nombre + ' (sin confirmar)' : null;
    }
    return { ...v, _campanaNombre: nombre };
  };

  let h = `<div class="page-header"><div class="page-title">Ventas</div>
    <div class="page-sub">Cría, Recría y Engorde — registrá la salida y completá la liquidación cuando llegue del frigorífico</div></div>`;

  h += `<div class="panel">
    <div class="panel-title">Registrar salida</div>
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="ve-campo" onchange="document.getElementById('ve-rodeo').innerHTML = rodeoOptionsHtml(rodeosPorCampo(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="ve-rodeo">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="ve-fecha" value="${today()}" onchange="document.getElementById('ve-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Comprador</label>
        <input type="text" id="ve-comprador" placeholder="Nombre del comprador" list="ve-compradores-list">
        <datalist id="ve-compradores-list">${compradores.map(c => `<option value="${c.nombre}">`).join('')}</datalist>
      </div>
      <div class="fg"><label>Cantidad</label><input type="number" id="ve-cantidad" placeholder="Ej: 46" min="1"></div>
      <div class="fg"><label>Peso total en campo (kg) <span class="opt">(opcional)</span></label><input type="number" id="ve-peso" placeholder="Ej: 12650" min="0" oninput="actualizarImporteVenta_()"></div>
      <div class="fg"><label>Precio pactado $/kg <span class="opt">(opcional)</span></label><input type="number" id="ve-precio" placeholder="Ej: 2850" min="0" oninput="actualizarImporteVenta_()"></div>
      <div class="fg" id="ve-importe-preview" style="display:none"><label>Importe estimado</label><div id="ve-importe-val" style="font-size:17px;font-weight:700;padding:8px 0;color:var(--green-text)"></div></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="ve-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="ve-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="ve-save" style="margin-top:6px">Registrar salida</button>
  </div>`;

  // Pendientes de liquidación
  if (pendientes.length) {
    h += `<div class="section-label" style="color:var(--clay-text)">⏳ Pendientes de liquidación</div>`;
    h += buildEntityTable(pendientes.map(conCampanaNombre_), [
      { key: 'fecha_salida', label: 'Fecha', render: v => fd(v) },
      { key: '_campanaNombre', label: 'Campaña', render: v => v ? `<span class="pill pill-gold">${v}</span>` : '—' },
      { key: 'rodeo_id', label: 'Rodeo', render: v => `${rodeoNombre(v)} <span class="pill pill-gold" style="font-size:10px">${actividadDeRodeo_(v)}</span>` },
      { key: 'comprador', label: 'Comprador', render: v => v || '—' },
      { key: 'cant_animales', label: 'Cant.', render: v => fn(v) },
      { key: 'peso_campo_kg', label: 'Kg campo', render: v => v ? fn(v) : '—' },
      { key: 'precio_pactado', label: '$/kg pactado', render: v => v ? fn(v) : '—' },
      { key: 'venta_id', label: 'Acción', render: (v, row) => `<button class="btn btn-primary" style="font-size:11px;padding:3px 10px" onclick="abrirLiquidacion_('${v}')">💰 Liquidar</button>` },
    ], 'ventas', 'venta_id', { ocultarBotones: true });
  }

  // Historial liquidadas
  h += `<div class="section-label">Historial de ventas</div>`;
  h += `<button class="btn btn-secondary btn-sm" id="ve-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('ventas', 'Ventas', 've-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>`;
  h += buildEntityTable(liquidadas.map(conCampanaNombre_), [
    { key: 'fecha_salida', label: 'Fecha', render: v => fd(v) },
    { key: '_campanaNombre', label: 'Campaña', render: v => v ? `<span class="pill pill-gold">${v}</span>` : '—' },
    { key: 'rodeo_id', label: 'Rodeo', render: v => `${rodeoNombre(v)} <span class="pill pill-gold" style="font-size:10px">${actividadDeRodeo_(v)}</span>` },
    { key: 'comprador', label: 'Comprador', render: v => v || '—' },
    { key: 'cant_animales', label: 'Cant.', render: v => fn(v) },
    { key: 'peso_campo_kg', label: 'Kg campo', render: v => v ? fn(v) : '—' },
    { key: 'kg_liquidados', label: 'Kg liq.', render: v => v ? fn(v) : '—' },
    { key: 'precio_liq', label: '$/kg liq.', render: v => v ? fn(v) : '—' },
    { key: 'importe_liq', label: 'Importe', render: v => v ? '$ ' + fn(v) : '—' },
  ], 'ventas', 'venta_id');

  // Modal de liquidación (oculto)
  h += `<div id="modal-liquidacion" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;align-items:center;justify-content:center">
    <div style="background:var(--bg);border-radius:12px;padding:24px;max-width:520px;width:90%;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
      <div style="font-weight:700;font-size:16px;margin-bottom:16px">💰 Completar liquidación</div>
      <div class="fgrid">
        <div class="fg"><label>Tipo</label>
          <select id="liq-tipo">
            <option value="frigorifico">Frigorífico (con rinde)</option>
            <option value="en_pie">En pie / directa</option>
          </select>
        </div>
        <div class="fg"><label>Kg liquidados</label><input type="number" id="liq-kg" placeholder="Ej: 16800" min="0" oninput="calcLiqPreview_()"></div>
        <div class="fg" id="liq-rinde-wrap"><label>Rinde %</label><input type="number" id="liq-rinde" placeholder="Ej: 56" min="0" max="100" step="0.1"></div>
        <div class="fg"><label>Precio $/kg liquidado</label><input type="number" id="liq-precio" placeholder="Ej: 4800" min="0" oninput="calcLiqPreview_()"></div>
        <div class="fg"><label>Importe total $</label><input type="number" id="liq-importe" placeholder="Se calcula solo"></div>
      </div>
      <div id="liq-preview" style="font-size:14px;font-weight:600;color:var(--green-text);margin:8px 0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
        <button class="btn btn-secondary" onclick="cerrarLiquidacion_()">Cancelar</button>
        <button class="btn btn-primary" id="liq-save">✓ Guardar liquidación</button>
      </div>
    </div>
  </div>`;

  return h;
}

function attachVentasEvents() {
  window.actualizarImporteVenta_ = function() {
    const peso = Number(document.getElementById('ve-peso')?.value) || 0;
    const precio = Number(document.getElementById('ve-precio')?.value) || 0;
    const wrap = document.getElementById('ve-importe-preview');
    const val = document.getElementById('ve-importe-val');
    if (!wrap || !val) return;
    if (peso && precio) { wrap.style.display = 'flex'; val.textContent = '$ ' + fn(peso * precio); }
    else wrap.style.display = 'none';
  };

  window.abrirLiquidacion_ = function(id) {
    S._liquidandoId = id;
    const modal = document.getElementById('modal-liquidacion');
    if (modal) modal.style.display = 'flex';
    document.getElementById('liq-tipo').onchange = () => {
      const esFrigo = document.getElementById('liq-tipo').value === 'frigorifico';
      document.getElementById('liq-rinde-wrap').style.display = esFrigo ? 'flex' : 'none';
    };
    calcLiqPreview_();
    document.getElementById('liq-save').onclick = guardarLiquidacion_;
  };

  window.cerrarLiquidacion_ = function() {
    const modal = document.getElementById('modal-liquidacion');
    if (modal) modal.style.display = 'none';
    S._liquidandoId = null;
  };

  window.calcLiqPreview_ = function() {
    const kg = Number(document.getElementById('liq-kg')?.value) || 0;
    const precio = Number(document.getElementById('liq-precio')?.value) || 0;
    const prev = document.getElementById('liq-preview');
    const impEl = document.getElementById('liq-importe');
    if (kg && precio) {
      const imp = Math.round(kg * precio);
      if (impEl && !impEl.value) impEl.value = imp;
      if (prev) prev.textContent = fn(kg) + ' kg × $ ' + fn(precio) + '/kg = $ ' + fn(imp);
    }
  };

  window.guardarLiquidacion_ = async function() {
    const id = S._liquidandoId;
    if (!id) return;
    const tipo = document.getElementById('liq-tipo').value;
    const kg = Number(document.getElementById('liq-kg').value) || 0;
    const rinde = Number(document.getElementById('liq-rinde')?.value) || 0;
    const precio = Number(document.getElementById('liq-precio').value) || 0;
    const importe = Number(document.getElementById('liq-importe').value) || (kg * precio);
    if (!kg || !precio) { toast('Completá kg y precio de liquidación.', 'err'); return; }
    const venta = (S.cache.ventas || []).find(v => String(v.venta_id) === String(id));
    if (!venta) { toast('Venta no encontrada.', 'err'); return; }
    const data = { ...venta, tipo_liquidacion: tipo, kg_liquidados: kg, rinde_pct: rinde, precio_liq: precio, importe_liq: importe, estado: 'liquidado' };
    try {
      document.getElementById('liq-save').disabled = true;
      await apiCall('update', { body: { entity: 'ventas', id, data } });
      invalidateCache('ventas'); S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
      await loadEntity('ventas', true);
      cerrarLiquidacion_();
      toast('Liquidación registrada — $ ' + fn(importe), 'ok');
      render();
    } catch (err) { toast(err.message, 'err'); document.getElementById('liq-save').disabled = false; }
  };

  const save = document.getElementById('ve-save');
  if (save) save.onclick = async () => {
    const peso = Number(document.getElementById('ve-peso').value) || '';
    const precio = Number(document.getElementById('ve-precio').value) || '';
    const rodeoIdSel = document.getElementById('ve-rodeo').value;
    // El campo SIEMPRE se deriva del rodeo seleccionado (catálogo), nunca del select de campo —
    // así se evita guardar una venta con campo_id desincronizado del rodeo real.
    const rodeoObj = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoIdSel));
    const campanaIdSel = document.getElementById('ve-campana-id')?.value || '';
    const campanaObjSel = (S.cache.campanas||[]).find(c => String(c.campana_id) === String(campanaIdSel));
    const data = {
      fecha_salida: document.getElementById('ve-fecha').value,
      rodeo_id: rodeoIdSel,
      campo_id: rodeoObj ? rodeoObj.campo_id : document.getElementById('ve-campo').value,
      comprador: document.getElementById('ve-comprador').value.trim(),
      tipo_venta: 'Venta real',
      cant_animales: Number(document.getElementById('ve-cantidad').value) || 0,
      peso_campo_kg: peso,
      precio_pactado: precio,
      observaciones: document.getElementById('ve-obs').value.trim(),
      campana_id: campanaIdSel,
      campana: campanaObjSel ? campanaObjSel.nombre : '', // texto histórico, derivado automáticamente — ya no se tipea a mano
    };
    if (!data.fecha_salida || !data.rodeo_id || !data.cant_animales) { toast('Completá fecha, rodeo y cantidad.', 'err'); return; }
    if (!data.campana_id) { toast('Elegí la campaña antes de registrar.', 'err'); return; }
    save.disabled = true;
    try {
      // v342 -- un solo viaje: graba y trae la lista de ventas
      const enLote = await crearEnLote_('ventas', data, ['ventas']);
      if (!enLote) await apiCall('create', { body: { entity: 'ventas', data } });
      if (!enLote) invalidateCache('ventas');
      S.stock = null; S.dashboard = null; S._resultCria = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
      toast('Venta registrada — ' + data.cant_animales + ' animales', 'ok');
      if (!enLote) await loadEntity('ventas', true);
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('ventas', 'venta_id');
}
