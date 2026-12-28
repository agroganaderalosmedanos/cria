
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

  // v346 -- pantalla más compacta: entraba más ancha que la pantalla y la columna
  // fija de ✎/✕ tapaba "Liquidar" y el Importe (ver estilos .ventas-compacta)
  let h = `<div class="ventas-compacta"><div style="font-size:12px;color:var(--text3);margin:-4px 0 10px">Cría, Recría y Terminación — registrá la salida y completá la liquidación cuando llegue del frigorífico.</div>`;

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
      <div class="fg"><label>Tipo de venta</label>
        <select id="ve-tipo" onchange="try{localStorage.setItem('gan_lm_ve_tipo',this.value)}catch(e){}; actualizarTipoVenta_()">
          <option value="en_pie" ${(() => { try { return localStorage.getItem('gan_lm_ve_tipo') === 'frigorifico' ? '' : 'selected'; } catch (e) { return 'selected'; } })()}>En pie — precio por kg vivo</option>
          <option value="frigorifico" ${(() => { try { return localStorage.getItem('gan_lm_ve_tipo') === 'frigorifico' ? 'selected' : ''; } catch (e) { return ''; } })()}>Frigorífico — precio por kg de carne</option>
        </select>
      </div>
      <div class="fg"><label>Kg vivos salidos del campo <span class="opt">(opcional)</span></label><input type="number" id="ve-peso" placeholder="Ej: 12650" min="0" oninput="actualizarImporteVenta_()"></div>
      <div class="fg ve-en-pie"><label>Precio pactado $/kg vivo <span class="opt">(opcional)</span></label><input type="number" id="ve-precio" placeholder="Ej: 2850" min="0" oninput="actualizarImporteVenta_()"></div>
      <div class="fg ve-frigo" style="display:none"><label>Precio pactado $/kg de carne</label><input type="number" id="ve-precio-carne" placeholder="Ej: 8300" min="0" oninput="actualizarImporteVenta_()"></div>
      <div class="fg ve-frigo" style="display:none"><label>Rinde estimado % <span class="opt" id="ve-rinde-origen"></span></label><input type="number" id="ve-rinde" placeholder="Ej: 58" min="0" max="100" step="0.1" oninput="actualizarImporteVenta_()"></div>
      <div class="fg" id="ve-importe-preview" style="display:none"><label id="ve-importe-label">Importe estimado</label><div id="ve-importe-val" style="font-size:17px;font-weight:700;padding:8px 0;color:var(--green-text)"></div></div>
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
      { key: 'precio_pactado', label: '$/kg pactado', render: (v, row) => ventaEsFrigorifico_(row) && Number(row.precio_proporcional_kg) > 0 ? '$ ' + fn(row.precio_proporcional_kg) + '/kg carne' : (v ? fn(v) : '—') },
      { key: 'rinde_pct', label: 'Rinde est.', render: (v, row) => ventaEsFrigorifico_(row) && Number(v) > 0 ? fn(v, 1) + ' %' : '—' },
      { key: 'peso_campo_kg', label: 'Importe provisorio', render: (v, row) => { const imp = (Number(row.precio_pactado) || 0) * (Number(row.peso_campo_kg) || Number(row.cant_animales) || 0); return imp ? '<span style="color:#b5651d;font-weight:700">⏳ $ ' + fn(Math.round(imp)) + '</span>' : '<span style="color:var(--red-text)">sin precio: cuenta $0</span>'; } },
      { key: 'venta_id', label: 'Acción', render: (v, row) => `<div style="display:flex;flex-direction:column;gap:4px;align-items:stretch"><button class="btn btn-secondary" style="font-size:11px;padding:2px 8px" onclick="abrirEstimarVenta345_('${v}')" title="Precio por kg de carne + rinde estimado">⏳ Estimar</button><button class="btn btn-primary" style="font-size:11px;padding:2px 8px" onclick="abrirLiquidacion_('${v}')">💰 Liquidar</button></div>` },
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
    { key: 'precio_proporcional_kg', label: '$/kg carne pactado', render: v => Number(v) > 0 ? fn(v) : '—' }, // v345 -- histórico
    { key: 'nro_liquidacion', label: 'N° liq.', render: v => v ? String(v) : '—' }, // v347
    { key: 'bonif_total', label: 'Bonif. calidad', render: (v, row) => Number(v) > 0 ? '$ ' + fn(Math.round(v)) + (Number(row.bonif_kg) > 0 ? '<div style="font-size:10px;color:var(--text3)">$ ' + fn(row.bonif_kg, 2) + '/kg ' + (row.bonif_base === 'vivo' ? 'vivo' : 'carne') + '</div>' : '') + (row.nro_ajuste ? '<div style="font-size:10px;color:var(--text3)">Aj. ' + row.nro_ajuste + '</div>' : '') : '—' }, // v348, v349 N° ajuste
    { key: 'rinde_pct', label: 'Rinde', render: v => Number(v) > 0 ? fn(v, 1) + ' %' : '—' },
    { key: 'importe_liq', label: 'Importe', render: v => v ? '$ ' + fn(v) : '—' },
    { key: 'venta_id', label: 'Liquidación', render: v => `<button class="btn btn-secondary" style="font-size:11px;padding:2px 8px" onclick="abrirLiquidacion_('${v}')" title="Corregir N° de liquidación, kg, precio y bonificación">💰 Corregir</button>` }, // v349
  ], 'ventas', 'venta_id');

  // Modal de liquidación (oculto)
  h += `<div id="modal-liquidacion" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;align-items:center;justify-content:center">
    <div style="background:var(--bg);border-radius:12px;padding:24px;max-width:520px;width:90%;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
      <div id="liq-titulo" style="font-weight:700;font-size:16px;margin-bottom:16px">💰 Completar liquidación</div>
      <div id="liq-info" style="font-size:12px;color:var(--text2);margin:-8px 0 12px"></div>
      <div class="fgrid">
        <div class="fg"><label>N° de liquidación</label><input type="text" id="liq-nro" placeholder="Ej: 0003-00012345"></div>
        <div class="fg"><label>Tipo</label>
          <select id="liq-tipo">
            <option value="frigorifico">Por kg de carne (con rinde)</option>
            <option value="en_pie">Por kg vivo (sin rinde: vacas, en pie)</option>
          </select>
        </div>
        <div class="fg"><label id="liq-kg-label">Kg liquidados</label><input type="number" id="liq-kg" placeholder="Ej: 18744" min="0" oninput="calcLiqPreview_()"></div>
        <div class="fg"><label id="liq-precio-label">Precio $/kg liquidado</label><input type="number" id="liq-precio" placeholder="Ej: 4931" min="0" step="0.01" oninput="calcLiqPreview_()"></div>
        <div class="fg"><label>Importe de la hacienda $ <span class="opt">(kg × precio, se puede corregir)</span></label><input type="number" id="liq-importe" placeholder="Se calcula solo" oninput="this.dataset.tocado='1'; calcLiqPreview_()"></div>
        <div class="fg" id="liq-kgc-wrap"><label>Kg de carne <span class="opt">(del romaneo)</span></label><input type="number" id="liq-kgc" placeholder="Ej: 10797" min="0" step="0.01" oninput="calcLiqPreview_()"></div>
        <div class="fg" id="liq-rinde-wrap"><label>Rinde real % <span class="opt" id="liq-rinde-nota">(kg carne ÷ kg vivos, se calcula solo)</span></label><input type="number" id="liq-rinde" placeholder="Ej: 57.6" min="0" max="100" step="0.01" oninput="this.dataset.tocado='1'; calcLiqPreview_()"></div>
        <div class="fg" id="liq-pc-wrap"><label>Precio pactado $/kg de carne <span class="opt">(el de la salida, para comparar)</span></label><input type="number" id="liq-pc" placeholder="Ej: 8050" min="0" step="0.01" oninput="calcLiqPreview_()"></div>
      </div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin:6px 0 4px">Bonificación por calidad <span style="font-weight:400">(ajuste aparte, según el romaneo de calidad)</span></div>
      <div class="fgrid">
        <div class="fg"><label>N° de ajuste</label><input type="text" id="liq-nro-ajuste" placeholder="Ej: 0001-00012144"></div>
        <div class="fg"><label>$ por kg</label><input type="number" id="liq-bonif-kg" placeholder="Ej: 500" min="0" step="0.01" oninput="S._liqBonifUlt='kg'; calcLiqPreview_()"></div>
        <div class="fg"><label>Sobre</label><select id="liq-bonif-base" onchange="calcLiqPreview_()"><option value="carne">kg de carne</option><option value="vivo">kg vivos</option></select></div>
        <div class="fg"><label>Total $</label><input type="number" id="liq-bonif-total" placeholder="Ej: 5432588" min="0" step="0.01" oninput="S._liqBonifUlt='total'; calcLiqPreview_()"></div>
      </div>
      <div id="liq-preview" style="font-size:14px;font-weight:600;color:var(--green-text);margin:8px 0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
        <button class="btn btn-secondary" onclick="cerrarLiquidacion_()">Cancelar</button>
        <button class="btn btn-primary" id="liq-save">✓ Guardar liquidación</button>
      </div>
    </div>
  </div>`;

  h += '</div>'; // v346 -- fin .ventas-compacta
  return h;
}

function attachVentasEvents() {
  // v345 -- Frigorífico: precio por kg de carne + rinde estimado
  window.actualizarTipoVenta_ = function() {
    const frigo = document.getElementById('ve-tipo')?.value === 'frigorifico';
    document.querySelectorAll('.ve-frigo').forEach(e => { e.style.display = frigo ? '' : 'none'; });
    document.querySelectorAll('.ve-en-pie').forEach(e => { e.style.display = frigo ? 'none' : ''; });
    if (frigo) window.proponerRindeVenta_();
    window.actualizarImporteVenta_();
  };
  window.proponerRindeVenta_ = function() {
    const rEl = document.getElementById('ve-rinde'), oEl = document.getElementById('ve-rinde-origen');
    if (!rEl || rEl.dataset.tocado === '1') return;
    const r = ultimoRindeComprador_(document.getElementById('ve-comprador')?.value);
    rEl.value = r ? r : '';
    if (oEl) oEl.textContent = r ? '(último real de este comprador)' : '';
  };
  window.actualizarImporteVenta_ = function() {
    const peso = Number(document.getElementById('ve-peso')?.value) || 0;
    const frigo = document.getElementById('ve-tipo')?.value === 'frigorifico';
    const wrap = document.getElementById('ve-importe-preview');
    const val = document.getElementById('ve-importe-val');
    if (!wrap || !val) return;
    if (frigo) {
      const pc = Number(document.getElementById('ve-precio-carne')?.value) || 0, ri = Number(document.getElementById('ve-rinde')?.value) || 0;
      if (peso && pc && ri) {
        wrap.style.display = 'flex'; document.getElementById('ve-importe-label').textContent = 'Importe provisorio';
        val.innerHTML = '<span style="color:#b5651d">⏳ $ ' + fn(Math.round(peso * ri / 100 * pc)) + '</span><div style="font-size:11px;font-weight:400;color:var(--text3)">' + fn(peso) + ' kg vivos × ' + fn(ri, 1) + '% = ' + fn(Math.round(peso * ri / 100)) + ' kg carne × $ ' + fn(pc) + '</div>';
      } else wrap.style.display = 'none';
      return;
    }
    const precio = Number(document.getElementById('ve-precio')?.value) || 0;
    document.getElementById('ve-importe-label').textContent = 'Importe estimado';
    if (peso && precio) { wrap.style.display = 'flex'; val.textContent = '$ ' + fn(peso * precio); }
    else wrap.style.display = 'none';
  };
  try {
    const rEl = document.getElementById('ve-rinde'); if (rEl) rEl.addEventListener('input', () => { rEl.dataset.tocado = '1'; });
    const cEl = document.getElementById('ve-comprador'); if (cEl) cEl.addEventListener('change', () => { if (document.getElementById('ve-tipo')?.value === 'frigorifico') { window.proponerRindeVenta_(); window.actualizarImporteVenta_(); } });
    window.actualizarTipoVenta_();
  } catch (e) {}

  // v347 -- LIQUIDACIÓN (Crist, 09/12/2026): el frigorífico pacta precio por kg de
  // CARNE, pero la liquidación viene por kg VIVOS (balanza del frigorífico) con
  // el precio convertido. Se cargan: N° de liquidación, kg vivos liquidados,
  // precio $/kg vivo e importe (kg × precio). El rinde real sale solo:
  // kg de carne = importe ÷ precio de carne pactado; rinde = kg carne ÷ kg vivos.
  window.abrirLiquidacion_ = function(id) {
    S._liquidandoId = id;
    const modal = document.getElementById('modal-liquidacion');
    if (modal) modal.style.display = 'flex';
    const ventaL = (S.cache.ventas || []).find(v => String(v.venta_id) === String(id)) || {};
    S._liqVenta = ventaL;
    ['liq-nro', 'liq-kg', 'liq-precio', 'liq-importe', 'liq-rinde', 'liq-kgc', 'liq-nro-ajuste', 'liq-bonif-kg', 'liq-bonif-total'].forEach(k => { const e = document.getElementById(k); if (e) { e.value = ''; delete e.dataset.tocado; } });
    S._liqBonifUlt = null; const bb = document.getElementById('liq-bonif-base'); if (bb) bb.value = 'carne';
    if (ventaL.nro_liquidacion) document.getElementById('liq-nro').value = ventaL.nro_liquidacion;
    let pc = Number(ventaL.precio_proporcional_kg) || 0;
    // v349 -- CORREGIR una liquidación ya cargada: se precargan sus datos.
    const yaLiq = String(ventaL.estado || '').toLowerCase() === 'liquidado';
    document.getElementById('liq-titulo').textContent = yaLiq ? '💰 Corregir liquidación' : '💰 Completar liquidación';
    if (yaLiq) {
      const g = k => document.getElementById(k);
      const kgL = Number(ventaL.kg_vivos_frigorifico) || Number(ventaL.kg_liquidados) || 0;
      const prL = Number(ventaL.precio_liq) || 0;
      const bon = Number(ventaL.bonif_total) || 0;
      const impHac = (Number(ventaL.importe_liq) || 0) - bon;
      if (kgL) g('liq-kg').value = kgL;
      // Liquidaciones viejas guardaban en precio_liq el precio por kg de CARNE (no cierra kg vivos × precio):
      // en ese caso no se precarga como precio por kg vivo y se usa como precio pactado si falta.
      if (kgL && prL && Math.abs(kgL * prL - impHac) <= Math.max(1, impHac * 0.005)) g('liq-precio').value = prL;
      else if (prL && !pc && ventaEsFrigorifico_(ventaL)) pc = prL;
      // importe corregido a mano (difiere unos pesos de kg × precio): se respeta; si no, se recalcula solo
      if (impHac > 0 && Number(g('liq-precio').value) && Math.abs(kgL * Number(g('liq-precio').value) - impHac) > 1) { g('liq-importe').value = Math.round(impHac * 100) / 100; g('liq-importe').dataset.tocado = '1'; }
      if (kgL && Number(ventaL.rinde_pct) > 0 && ventaEsFrigorifico_(ventaL)) g('liq-kgc').value = Math.round(kgL * Number(ventaL.rinde_pct) / 100);
      if (ventaL.nro_ajuste) g('liq-nro-ajuste').value = ventaL.nro_ajuste;
      if (bon) {
        g('liq-bonif-total').value = bon; S._liqBonifUlt = 'total';
        if (ventaL.bonif_base === 'vivo') g('liq-bonif-base').value = 'vivo';
      }
    }
    document.getElementById('liq-pc').value = pc || '';
    document.getElementById('liq-info').innerHTML = rodeoNombre(ventaL.rodeo_id) + ' · ' + fd(ventaL.fecha_salida) + ' · ' + fn(ventaL.cant_animales) + ' cab.' +
      (Number(ventaL.peso_campo_kg) > 0 ? ' · ' + fn(ventaL.peso_campo_kg) + ' kg vivos salidos del campo' : '') +
      (pc ? '<br>Precio pactado: <b>$ ' + fn(pc) + ' por kg de carne</b>' + (Number(ventaL.rinde_pct) > 0 ? ' · rinde estimado ' + fn(ventaL.rinde_pct, 1) + '%' : '') : '');
    const ajustarTipo_ = () => {
      const esFrigo = document.getElementById('liq-tipo').value === 'frigorifico';
      document.getElementById('liq-rinde-wrap').style.display = esFrigo ? 'flex' : 'none';
      document.getElementById('liq-pc-wrap').style.display = esFrigo ? 'flex' : 'none';
      document.getElementById('liq-kgc-wrap').style.display = esFrigo ? 'flex' : 'none';
      // v349 -- venta por kg vivo: no hay kg de carne, la bonificación va sobre kg vivos
      const bb2 = document.getElementById('liq-bonif-base');
      if (bb2) { bb2.querySelector('option[value="carne"]').disabled = !esFrigo; if (!esFrigo) bb2.value = 'vivo'; }
      document.getElementById('liq-kg-label').textContent = esFrigo ? 'Kg vivos liquidados (balanza del frigorífico)' : 'Kg liquidados';
      document.getElementById('liq-precio-label').textContent = esFrigo ? 'Precio $/kg vivo (el de la liquidación)' : 'Precio $/kg liquidado';
      const nota = document.getElementById('liq-rinde-nota');
      if (nota) nota.textContent = esFrigo ? '(kg carne ÷ kg vivos, se calcula solo)' : '(cargalo de la liquidación)';
    };
    document.getElementById('liq-tipo').value = ventaEsFrigorifico_(ventaL) || pc ? 'frigorifico' : (ventaL.tipo_liquidacion === 'en_pie' ? 'en_pie' : 'frigorifico');
    document.getElementById('liq-tipo').onchange = () => { ajustarTipo_(); calcLiqPreview_(); };
    ajustarTipo_();
    calcLiqPreview_();
    document.getElementById('liq-save').onclick = guardarLiquidacion_;
  };

  // v345 -- Estimar una venta ya cargada (frigorífico): precio por kg de carne + rinde
  window.abrirEstimarVenta345_ = function(id) {
    const v = (S.cache.ventas || []).find(x => String(x.venta_id) === String(id));
    if (!v) { toast('Venta no encontrada.', 'err'); return; }
    if (!(Number(v.peso_campo_kg) > 0)) { toast('Esta venta no tiene kg vivos salidos del campo: cargalos primero con el lápiz ✎.', 'err'); return; }
    let m = document.getElementById('modal-estimar345');
    if (m) m.remove();
    const rProp = Number(v.rinde_pct) > 0 ? Number(v.rinde_pct) : (ultimoRindeComprador_(v.comprador) || '');
    m = document.createElement('div');
    m.id = 'modal-estimar345';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;display:flex;align-items:center;justify-content:center';
    m.innerHTML = `<div style="background:var(--bg);border-radius:12px;padding:24px;max-width:480px;width:90%;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
      <div style="font-weight:700;font-size:16px;margin-bottom:6px">⏳ Ingreso provisorio — venta a frigorífico</div>
      <div style="font-size:12px;color:var(--text2);margin-bottom:12px">${rodeoNombre(v.rodeo_id)} · ${fd(v.fecha_salida)} · ${fn(v.cant_animales)} cab. · <b>${fn(v.peso_campo_kg)} kg vivos</b>${v.comprador ? ' · ' + v.comprador : ''}</div>
      <div class="fgrid">
        <div class="fg"><label>Precio pactado $/kg de carne</label><input type="number" id="est-precio" min="0" value="${Number(v.precio_proporcional_kg) > 0 ? v.precio_proporcional_kg : ''}"></div>
        <div class="fg"><label>Rinde estimado % <span class="opt">${Number(v.rinde_pct) > 0 ? '' : (rProp ? '(último real de este comprador)' : '')}</span></label><input type="number" id="est-rinde" min="0" max="100" step="0.1" value="${rProp}"></div>
      </div>
      <div id="est-prev" style="font-size:14px;font-weight:600;color:#b5651d;margin:8px 0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
        <button class="btn btn-secondary" onclick="document.getElementById('modal-estimar345').remove()">Cancelar</button>
        <button class="btn btn-primary" id="est-save">✓ Guardar</button>
      </div></div>`;
    document.body.appendChild(m);
    const prev = () => {
      const pc = Number(document.getElementById('est-precio').value) || 0, ri = Number(document.getElementById('est-rinde').value) || 0;
      document.getElementById('est-prev').textContent = pc && ri ? '⏳ ' + fn(v.peso_campo_kg) + ' kg vivos × ' + fn(ri, 1) + '% × $ ' + fn(pc) + ' = $ ' + fn(Math.round(Number(v.peso_campo_kg) * ri / 100 * pc)) : '';
    };
    document.getElementById('est-precio').oninput = prev; document.getElementById('est-rinde').oninput = prev; prev();
    document.getElementById('est-save').onclick = async () => {
      const pc = Number(document.getElementById('est-precio').value) || 0, ri = Number(document.getElementById('est-rinde').value) || 0;
      if (!pc || !(ri > 0 && ri <= 100)) { toast('Completá el precio por kg de carne y el rinde estimado.', 'err'); return; }
      const data = { tipo_liquidacion: 'frigorifico', precio_proporcional_kg: pc, rinde_pct: ri, precio_pactado: Math.round(pc * ri / 100 * 100) / 100, estado: 'provisoria' };
      const btn = document.getElementById('est-save'); btn.disabled = true;
      try {
        const lote = await apiLote_([{ op: 'update', entity: 'ventas', id: v.venta_id, data }], ['ventas']);
        if (lote) { const r0 = lote.resultados && lote.resultados[0]; if (!r0 || !r0.ok) throw new Error((r0 && r0.error) || 'No se pudo guardar.'); }
        else { await apiCall('update', { body: { entity: 'ventas', id: v.venta_id, data } }); invalidateCache('ventas'); await loadEntity('ventas', true); }
        S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
        m.remove();
        toast('Ingreso provisorio cargado — $ ' + fn(Math.round(Number(v.peso_campo_kg) * ri / 100 * pc)), 'ok');
        render();
      } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
    };
  };

  window.cerrarLiquidacion_ = function() {
    const modal = document.getElementById('modal-liquidacion');
    if (modal) modal.style.display = 'none';
    S._liquidandoId = null;
  };

  // v348 -- + bonificación por calidad: el importe TOTAL (lo que suma en el margen)
  // es hacienda + bonificación; el rinde y el precio por kg salen SIN la bonificación.
  window.calcLiqPreview_ = function() {
    const g = id => document.getElementById(id);
    const kg = Number(g('liq-kg')?.value) || 0;
    const precio = Number(g('liq-precio')?.value) || 0;
    const prev = g('liq-preview'), impEl = g('liq-importe'), rEl = g('liq-rinde');
    const esFrigo = g('liq-tipo')?.value === 'frigorifico';
    const pc = Number(g('liq-pc')?.value) || 0; // v349 -- editable en la ventana
    if (impEl && impEl.dataset.tocado !== '1') impEl.value = kg && precio ? Math.round(kg * precio * 100) / 100 : '';
    const imp = Number(impEl && impEl.value) || 0;
    const lineas = [];
    if (kg && precio) lineas.push(fn(kg) + ' kg × $ ' + fn(precio, 2) + '/kg = $ ' + fn(Math.round(kg * precio)));
    // kg de carne: por el precio de carne pactado, o por el rinde cargado a mano
    // v349 -- kg de carne: los del ROMANEO (lo correcto); si no están, por el precio pactado o por el rinde a mano
    let kgCarne = null;
    const kgcIn = Number(g('liq-kgc')?.value) || 0;
    if (esFrigo && kgcIn && kg) {
      kgCarne = kgcIn;
      if (rEl) { rEl.value = Math.round(kgCarne / kg * 10000) / 100; delete rEl.dataset.tocado; }
      const pBase = imp ? imp / kgCarne : 0;
      lineas.push(fn(kgCarne) + ' kg de carne ÷ ' + fn(kg) + ' kg vivos → rinde ' + fn(kgCarne / kg * 100, 2) + '%');
      if (pBase) lineas.push('Precio base: $ ' + fn(pBase, 2) + ' por kg de carne' + (pc ? (Math.abs(pBase - pc) <= Math.max(1, pc * 0.002) ? ' ✓ igual al pactado' : ' <span style="color:var(--red-text)">⚠ pactado $ ' + fn(pc, 2) + '</span>') : ''));
    } else if (esFrigo && pc && imp && kg) {
      kgCarne = imp / pc;
      if (rEl && rEl.dataset.tocado !== '1') rEl.value = Math.round(kgCarne / kg * 10000) / 100;
      lineas.push('= ' + fn(Math.round(kgCarne)) + ' kg de carne a $ ' + fn(pc) + ' → rinde ' + fn(kgCarne / kg * 100, 2) + '% <span style="color:var(--text3);font-weight:400">(cargá los kg de carne del romaneo para el rinde exacto)</span>');
    } else if (esFrigo && kg && Number(rEl && rEl.value) > 0) kgCarne = kg * Number(rEl.value) / 100;
    // bonificación
    const base = g('liq-bonif-base')?.value === 'vivo' ? kg : kgCarne;
    const bKgEl = g('liq-bonif-kg'), bTotEl = g('liq-bonif-total');
    if (base > 0) {
      if (S._liqBonifUlt === 'kg') bTotEl.value = Number(bKgEl.value) > 0 ? Math.round(Number(bKgEl.value) * base * 100) / 100 : '';
      else if (S._liqBonifUlt === 'total') bKgEl.value = Number(bTotEl.value) > 0 ? Math.round(Number(bTotEl.value) / base * 100) / 100 : '';
    }
    const bonif = Number(bTotEl && bTotEl.value) || 0;
    if (bonif) lineas.push('+ bonificación $ ' + fn(Math.round(bonif)) + (Number(bKgEl.value) > 0 ? ' ($ ' + fn(bKgEl.value, 2) + ' por kg ' + (g('liq-bonif-base').value === 'vivo' ? 'vivo' : 'de carne') + ')' : '') + (imp ? ' · ' + fn(bonif / imp * 100, 2) + '% sobre la hacienda' : ''));
    if (imp || bonif) lineas.push('IMPORTE TOTAL: $ ' + fn(Math.round(imp + bonif)));
    if (prev) prev.innerHTML = lineas.join('<br>');
  };

  window.guardarLiquidacion_ = async function() {
    const id = S._liquidandoId;
    if (!id) return;
    const tipo = document.getElementById('liq-tipo').value;
    const kg = Number(document.getElementById('liq-kg').value) || 0;
    const rinde = Number(document.getElementById('liq-rinde')?.value) || 0;
    const precio = Number(document.getElementById('liq-precio').value) || 0;
    const importe = Number(document.getElementById('liq-importe').value) || Math.round(kg * precio * 100) / 100;
    const nro = String(document.getElementById('liq-nro')?.value || '').trim();
    const nroAj = String(document.getElementById('liq-nro-ajuste')?.value || '').trim(); // v349
    const kgcIn = Number(document.getElementById('liq-kgc')?.value) || 0; // v349 -- kg de carne del romaneo
    const bonifTotal = Math.round((Number(document.getElementById('liq-bonif-total')?.value) || 0) * 100) / 100; // v348
    const bonifKg = Number(document.getElementById('liq-bonif-kg')?.value) || 0;
    const bonifBase = document.getElementById('liq-bonif-base')?.value === 'vivo' ? 'vivo' : 'carne';
    if (!kg || !precio) { toast('Completá kg y precio de liquidación.', 'err'); return; }
    const venta = (S.cache.ventas || []).find(v => String(v.venta_id) === String(id));
    if (!venta) { toast('Venta no encontrada.', 'err'); return; }
    // v347 -- N° de liquidación: avisar si ya está en otra venta
    if (nro) {
      const otra = (S.cache.ventas || []).find(v => String(v.venta_id) !== String(id) && String(v.nro_liquidacion || '').trim().toLowerCase() === nro.toLowerCase());
      if (otra && !confirm('⚠ La liquidación N° ' + nro + ' ya está cargada en otra venta (' + fd(otra.fecha_salida) + ', ' + rodeoNombre(otra.rodeo_id) + ', ' + fn(otra.cant_animales) + ' cab.).\n\n¿Grabar igual?')) return;
    }
    if (nroAj) {
      const otraA = (S.cache.ventas || []).find(v => String(v.venta_id) !== String(id) && String(v.nro_ajuste || '').trim().toLowerCase() === nroAj.toLowerCase());
      if (otraA && !confirm('⚠ El ajuste N° ' + nroAj + ' ya está cargado en otra venta (' + fd(otraA.fecha_salida) + ', ' + rodeoNombre(otraA.rodeo_id) + ').\n\n¿Grabar igual?')) return;
    }
    // v345 -- se mandan SOLO los datos de la liquidación (antes iba la venta
    // entera, y el backend volvía a validar stock sin necesidad) y en un viaje.
    // v348 -- importe_liq = hacienda + bonificación (es lo que suma en todos los márgenes)
    const data = { tipo_liquidacion: tipo, kg_liquidados: kg, rinde_pct: tipo === 'frigorifico' ? rinde : (Number(venta.rinde_pct) || ''), precio_liq: precio, importe_liq: Math.round((importe + bonifTotal) * 100) / 100, estado: 'liquidado' };
    if (tipo === 'frigorifico') data.kg_vivos_frigorifico = kg; // v347 -- kg vivos de la balanza del frigorífico
    if (tipo === 'frigorifico' && kgcIn) data.rinde_pct = Math.round(kgcIn / kg * 1000000) / 10000; // v349 -- rinde exacto del romaneo (4 decimales: kg carne = kg vivos × rinde)
    const pcNuevo = Number(document.getElementById('liq-pc')?.value) || 0; // v349
    if (tipo === 'frigorifico' && pcNuevo && pcNuevo !== (Number(venta.precio_proporcional_kg) || 0)) data.precio_proporcional_kg = pcNuevo;
    // v347 -- el N° de liquidación necesita backend v37 (columna nueva)
    const bv = await backendVersion_();
    if (nro && bv >= 37) data.nro_liquidacion = nro;
    else if (nro) setTimeout(() => toast('Ojo: el N° de liquidación no se guardó porque el backend es anterior a v37. El resto de la liquidación sí.', 'err'), 1500);
    if (bv >= 39) data.nro_ajuste = bonifTotal ? nroAj : '';
    else if (nroAj) setTimeout(() => toast('Ojo: el N° de ajuste no se guardó porque el backend es anterior a v39.', 'err'), 3500);
    if (bv >= 38) { data.bonif_total = bonifTotal || ''; data.bonif_kg = bonifTotal ? bonifKg : ''; data.bonif_base = bonifTotal ? bonifBase : ''; }
    else if (bonifTotal) setTimeout(() => toast('Ojo: la bonificación ($ ' + fn(bonifTotal) + ') quedó sumada en el importe, pero su detalle no se guardó porque el backend es anterior a v38.', 'err'), 2500);
    try {
      document.getElementById('liq-save').disabled = true;
      const loteL = await apiLote_([{ op: 'update', entity: 'ventas', id, data }], ['ventas']);
      if (loteL) {
        const r0 = loteL.resultados && loteL.resultados[0];
        if (!r0 || !r0.ok) throw new Error((r0 && r0.error) || 'No se pudo guardar la liquidación.');
        S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
        cerrarLiquidacion_();
        toast('Liquidación' + (nro ? ' N° ' + nro : '') + ' registrada — $ ' + fn(Math.round(importe + bonifTotal)) + (bonifTotal ? ' (con bonificación $ ' + fn(Math.round(bonifTotal)) + ')' : '') + (tipo === 'frigorifico' && rinde ? ' · rinde ' + fn(rinde, 2) + '%' : ''), 'ok');
        render();
        return;
      }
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
      tipo_liquidacion: document.getElementById('ve-tipo')?.value === 'frigorifico' ? 'frigorifico' : 'en_pie', // v345
      observaciones: document.getElementById('ve-obs').value.trim(),
      campana_id: campanaIdSel,
      campana: campanaObjSel ? campanaObjSel.nombre : '', // texto histórico, derivado automáticamente — ya no se tipea a mano
    };
    if (!data.fecha_salida || !data.rodeo_id || !data.cant_animales) { toast('Completá fecha, rodeo y cantidad.', 'err'); return; }
    if (!data.campana_id) { toast('Elegí la campaña antes de registrar.', 'err'); return; }
    // v345 -- Frigorífico: precio por kg de carne + rinde estimado → precio equivalente por kg vivo
    if (data.tipo_liquidacion === 'frigorifico') {
      const pc = Number(document.getElementById('ve-precio-carne')?.value) || 0, ri = Number(document.getElementById('ve-rinde')?.value) || 0;
      if (pc && !(ri > 0 && ri <= 100)) { toast('Cargá el rinde estimado (%) para calcular el ingreso provisorio.', 'err'); return; }
      if (pc && !peso) { toast('Cargá los kg vivos salidos del campo para calcular el ingreso provisorio.', 'err'); return; }
      data.precio_proporcional_kg = pc || '';
      data.rinde_pct = pc ? ri : '';
      data.precio_pactado = pc ? Math.round(pc * ri / 100 * 100) / 100 : '';
      data.estado = pc ? 'provisoria' : '';
    }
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
