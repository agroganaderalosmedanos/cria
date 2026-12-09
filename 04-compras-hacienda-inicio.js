
// ══════════════════════════════════════════════════════════════════════
// COMPRAS DE HACIENDA
// ══════════════════════════════════════════════════════════════════════
// Persistencia local (igual que sueldos — hasta tener hoja en Sheets)
function comprasHacGetAll_() {
  return S.cache.compras_hacienda || [];
}

// Devuelve la campaña a precargar por defecto en el formulario de Compras de Hacienda.
// Misma prioridad que en Ventas: primero la marcada como activa, después fallback por fecha.
function ultimaCampanaCompras_() {
  const activa = campanaActivaGet_();
  if (activa) return activa.nombre || '';
  const conCampana = comprasHacGetAll_().filter(c => c.campana);
  if (!conCampana.length) return '';
  const ordenadas = conCampana.slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  return ordenadas[0].campana || '';
}

function buildComprasHacienda() {
  const compras  = comprasHacGetAll_().sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  const campos   = (S.catalogs && S.catalogs.campos) || [];
  const rodeos   = (S.catalogs && S.catalogs.rodeos) || [];
  const campanas = [...new Set([
    ...compras.map(c => c.campana),
    ...((S.cache.ventas||[]).map(v => v.campana))
  ].filter(Boolean).filter(esCampanaValida_))].sort((a,b) => b.localeCompare(a));
  const categorias = [...new Set([
    ...compras.map(c => c.categoria).filter(Boolean),
    'Vaca','Toro','Torito','Ternero','Ternera','Vaquillona','Novillito','Novillo','Vaca venta'
  ])].sort();

  const totalCabezas = compras.reduce((s,c)=>s+(Number(c.cantidad)||0),0);
  const totalImporte = compras.reduce((s,c)=>s+(Number(c.importe_total)||0),0);

  let h = `<div class="page-header">
    <div class="page-title">🛒 Compras de Hacienda</div>
    <div class="page-sub">Incorporación de animales al establecimiento</div>
  </div>`;

  // KPIs por categoría
  const porCat = {};
  compras.forEach(c => {
    const cat = (c.categoria||'Sin categoría');
    if (!porCat[cat]) porCat[cat] = { cabezas: 0, importe: 0 };
    porCat[cat].cabezas  += Number(c.cantidad) || 0;
    porCat[cat].importe  += Number(c.importe_total) || 0;
  });
  const bgsCat = ['var(--green-bg)','var(--gold-bg)','var(--clay-bg)','var(--blue-bg)','var(--bg2)'];
  const txtCat = ['var(--green-text)','var(--gold-text)','var(--clay-text)','var(--blue-text)','var(--text2)'];

  h += `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px">
    <div style="background:var(--bg2);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);letter-spacing:.05em">Total compras</div>
      <div style="font-size:18px;font-weight:700">$ ${fn(totalImporte)}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">${fn(totalCabezas)} cabezas · ${compras.length} registros</div>
    </div>
    ${Object.entries(porCat).sort((a,b)=>b[1].cabezas-a[1].cabezas).map(([cat,v],i)=>`
    <div style="background:${bgsCat[i%bgsCat.length]};border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:${txtCat[i%txtCat.length]};letter-spacing:.05em">${cat}</div>
      <div style="font-size:18px;font-weight:700;color:${txtCat[i%txtCat.length]}">$ ${fn(v.importe)}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">${fn(v.cabezas)} cabezas</div>
    </div>`).join('')}
  </div>`;

  // ── Formulario ──
  const editando = S._compraEditando || null;
  h += `<div class="panel" id="ch-form-panel">
    <div class="panel-title">${editando ? '✏️ Editar compra' : '➕ Registrar compra'}</div>
    <div class="fgrid">
      <div class="fg">
        <label>Fecha</label>
        <input type="date" id="ch-fecha" value="${editando ? (editando.fecha||today()) : today()}" onchange="document.getElementById('ch-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)">
      </div>
      <div class="fg">
        <label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="ch-campana-id">${svCampanaOptionsHtml_(editando ? editando.fecha : today(), editando ? editando.campana_id : null)}</select>
      </div>
      <div class="fg">
        <label>Campo</label>
        <select id="ch-campo" onchange="window.chActualizarRodeos_()">
          ${campos.map(c=>`<option value="${c.campo_id}" ${editando && String(c.campo_id)===String(editando.campo_id)?'selected':''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg">
        <label>Categoría</label>
        <select id="ch-categoria-sel" onchange="window.chCatChange_()">
          <option value="">— Seleccioná —</option>
          ${categorias.map(c=>`<option value="${c}" ${editando && editando.categoria===c?'selected':''}>${c}</option>`).join('')}
          <option value="__otro__">Otra categoría…</option>
        </select>
        <input type="text" id="ch-categoria-txt" placeholder="Escribí la categoría" style="display:none;margin-top:6px" value="${editando ? (editando.categoria||'') : ''}">
        <input type="hidden" id="ch-categoria" value="${editando ? (editando.categoria||'') : ''}">
      </div>
      <div class="fg">
        <label>Rodeo destino <span class="opt">(opcional)</span></label>
        <select id="ch-rodeo" onchange="window.chActualizarRodeos_()">
          <option value="">— Sin asignar —</option>
          ${rodeos.filter(r=>String(r.campo_id)===String(editando ? editando.campo_id : campos[0]?.campo_id)).map(r=>`<option value="${r.rodeo_id}" ${editando && String(r.rodeo_id)===String(editando.rodeo_id)?'selected':''}>${r.nombre}</option>`).join('')}
          <option value="__nuevo__">➕ Crear rodeo nuevo…</option>
        </select>
      </div>
      <div class="fg">
        <label>Cantidad (cabezas)</label>
        <input type="number" id="ch-cantidad" placeholder="Ej: 50" min="1" value="${editando ? (editando.cantidad||'') : ''}" oninput="window.chCalcImporte_()">
      </div>
      <div class="fg">
        <label>Precio por cabeza ($)</label>
        <input type="number" id="ch-precio" placeholder="Ej: 850000" min="0" step="1000" value="${editando ? (editando.precio_cabeza||'') : ''}" oninput="window.chCalcImporte_()">
      </div>
      <div class="fg">
        <label>Importe total</label>
        <div id="ch-importe-preview" style="font-size:18px;font-weight:700;padding:8px 0;color:var(--green-text)">${editando && editando.importe_total ? '$ '+fn(editando.importe_total) : '—'}</div>
      </div>
      <div class="fg">
        <label>Vendedor / Procedencia</label>
        <input type="text" id="ch-vendedor" placeholder="Nombre del vendedor" value="${editando ? (editando.vendedor||'') : ''}">
      </div>
      <div class="fg" style="flex:2">
        <label>Observación</label>
        <input type="text" id="ch-obs" placeholder="Raza, condición corporal, preñez, etc." value="${editando ? (editando.observacion||'') : ''}">
      </div>
    </div>
    <!-- Nuevo rodeo -->
    <div id="ch-nuevo-rodeo-wrap" style="display:none;background:var(--bg2);border-radius:8px;padding:12px;margin-top:8px">
      <div style="font-size:13px;font-weight:600;margin-bottom:8px">Nuevo rodeo destino</div>
      <div class="fgrid">
        <div class="fg"><label>Nombre</label><input type="text" id="ch-nr-nombre" placeholder="Ej: Vacas 2026"></div>
        <div class="fg"><label>Categoría del rodeo</label>
          <select id="ch-nr-categoria">
            ${[...new Set(rodeos.map(r=>r.categoria).filter(Boolean))].sort().map(c=>`<option value="${c}">${c}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Actividad</label>
          <select id="ch-nr-actividad">
            <option value="Cría">Cría</option>
            <option value="Recría">Recría</option>
            <option value="Engorde">Engorde</option>
          </select>
        </div>
      </div>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="btn btn-primary" id="ch-guardar-btn" onclick="this.disabled=true;this.textContent='⏳ Guardando…';window.compraHacGuardar_()">
        ${editando ? '✏️ Guardar cambios' : '💾 Registrar compra'}
      </button>
      ${editando ? `<button class="btn btn-secondary" onclick="S._compraEditando=null;render()">Cancelar</button>` : ''}
      <span id="ch-msg" style="font-size:13px;color:var(--green)"></span>
    </div>
  </div>`;

  // ── Historial ──
  h += `<div class="panel">
    <div class="panel-title">📋 Historial de compras</div>`;

  if (!compras.length) {
    h += '<div class="empty-state"><span class="ico">🛒</span><div class="msg">No hay compras registradas aún.</div></div>';
  } else {
    const porCampana = {};
    compras.forEach(c => {
      const k = c.campana || 'Sin campaña';
      if (!porCampana[k]) porCampana[k] = [];
      porCampana[k].push(c);
    });
    Object.entries(porCampana).sort((a,b)=>b[0].localeCompare(a[0])).forEach(([camp, items]) => {
      const totCamp = items.reduce((s,c)=>s+(Number(c.importe_total)||0),0);
      h += `<div style="margin-bottom:6px;font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.04em;display:flex;justify-content:space-between;align-items:center;padding:8px 4px 4px">
        <span>📅 Campaña ${camp}</span>
        <span style="color:var(--clay-text)">$ ${fn(totCamp)}</span>
      </div>`;
      h += `<div class="tw" style="margin-bottom:16px"><table class="dt"><thead><tr>
        <th>Fecha</th><th>Categoría</th><th>Campo</th><th>Rodeo destino</th>
        <th class="tc">Cant.</th><th class="tr">Precio/cab.</th><th class="tr">Total</th>
        <th>Vendedor</th><th>Obs.</th><th></th>
      </tr></thead><tbody>`;
      items.forEach(c => {
        const rodeoNom = c.rodeo_id ? (rodeos.find(r=>String(r.rodeo_id)===String(c.rodeo_id))?.nombre || '—') : '—';
        h += `<tr>
          <td>${fd(c.fecha)}</td>
          <td><span class="pill pill-green">${c.categoria||'—'}</span></td>
          <td>${campos.find(f=>String(f.campo_id)===String(c.campo_id))?.nombre||'—'}</td>
          <td>${rodeoNom}</td>
          <td class="tc"><strong>${fn(c.cantidad)}</strong></td>
          <td class="tr">$ ${fn(c.precio_cabeza)}</td>
          <td class="tr"><strong>$ ${fn(c.importe_total)}</strong></td>
          <td>${c.vendedor||'—'}</td>
          <td style="font-size:12px;color:var(--text3)">${c.observacion||'—'}</td>
          <td style="display:flex;gap:4px">
            <button class="btn btn-secondary btn-sm" onclick="window.compraHacEditar_('${c.compra_id}')" title="Editar">✎</button>
            <button class="btn btn-danger btn-sm" onclick="window.compraHacEliminar_('${c.compra_id}')" title="Eliminar">🗑</button>
          </td>
        </tr>`;
      });
      h += '</tbody></table></div>';
    });
  }
  h += '</div>';
  return h;
}

// Mantiene sincronizado el Movimiento de stock vinculado a una Compra de Hacienda.
// Antes, "Compras de Hacienda" solo quedaba como un registro económico ($) — la
// cantidad comprada nunca sumaba al stock/EF de ningún rodeo porque no existía
// ningún Movimiento asociado. Se identifica el vínculo con el tag [cid:<compra_id>]
// en observaciones, mismo patrón que ya usa el sistema para Pariciones ([pid:...]).
// Se registra como 'Traslado en bloque' SIN rodeo de origen (entrada real desde
// afuera del sistema) — así el stock lo toma exactamente igual que un Saldo inicial
// o una cesión, en todos los cálculos existentes (dashboards, Stock Hacienda, etc.).
async function sincronizarMovimientoCompra_(compraId, c) {
  if (!compraId) return;
  const tag = '[cid:' + compraId + ']';
  await loadEntity('movimientos', true);
  const existente = (S.cache.movimientos || []).find(m => String(m.observaciones || '').indexOf(tag) !== -1);

  if (!c.rodeo_id) {
    // Sin rodeo asignado no hay dónde sumar el stock — si había un vínculo de una
    // edición anterior (se le sacó el rodeo), se borra para no dejar stock fantasma.
    if (existente) {
      try { await apiCall('delete', { body: { entity: 'movimientos', id: existente.movimiento_id } }); } catch (e) {}
    }
    return;
  }

  const rodeo = ((S.catalogs && S.catalogs.rodeos) || []).find(r => String(r.rodeo_id) === String(c.rodeo_id));
  const movData = {
    tipo: 'Traslado en bloque',
    fecha: c.fecha,
    rodeo_origen_id: '',
    campo_origen_id: '',
    rodeo_destino_id: c.rodeo_id,
    campo_destino_id: rodeo ? rodeo.campo_id : (c.campo_id || ''),
    cantidad: c.cantidad,
    precio_cabeza: c.precio_cabeza,
    observaciones: 'Compra de hacienda' + (c.vendedor ? ' — ' + c.vendedor : '') + ' ' + tag,
  };
  try {
    if (existente) {
      await apiCall('update', { body: { entity: 'movimientos', id: existente.movimiento_id, data: movData } });
    } else {
      await apiCall('create', { body: { entity: 'movimientos', data: movData } });
    }
  } catch (err) {
    toast('La compra se guardó, pero no se pudo sincronizar el movimiento de stock: ' + err.message, 'err');
  }
}

function attachComprasHaciendaEvents() {

  window.chCatChange_ = function() {
    const sel = document.getElementById('ch-categoria-sel');
    const txt = document.getElementById('ch-categoria-txt');
    const hid = document.getElementById('ch-categoria');
    if (!sel) return;
    if (sel.value === '__otro__') {
      if (txt) txt.style.display = 'block';
      if (txt) txt.oninput = () => { if(hid) hid.value = txt.value; };
      if (hid) hid.value = '';
    } else {
      if (txt) txt.style.display = 'none';
      if (hid) hid.value = sel.value;
    }
  };
  // Init on load
  setTimeout(() => window.chCatChange_ && window.chCatChange_(), 50);

  window.chCalcImporte_ = function() {
    const cant   = Number(document.getElementById('ch-cantidad')?.value) || 0;
    const precio = Number(document.getElementById('ch-precio')?.value) || 0;
    const el = document.getElementById('ch-importe-preview');
    if (el) el.textContent = (cant && precio) ? '$ ' + fn(cant * precio) : '—';
  };

  window.chActualizarRodeos_ = function() {
    const campo_id = document.getElementById('ch-campo')?.value || '';
    const rSelect  = document.getElementById('ch-rodeo');
    const wrap     = document.getElementById('ch-nuevo-rodeo-wrap');

    // Re-poblar rodeos filtrados por campo
    if (rSelect) {
      const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
      const filtrados = rodeos.filter(r => String(r.campo_id) === String(campo_id));
      const prevVal = rSelect.value;
      rSelect.innerHTML =
        '<option value="">— Sin asignar —</option>' +
        filtrados.map(r => `<option value="${r.rodeo_id}" ${String(r.rodeo_id)===prevVal?'selected':''}>${r.nombre}</option>`).join('') +
        '<option value="__nuevo__">➕ Crear rodeo nuevo…</option>';
    }

    // Mostrar/ocultar form nuevo rodeo
    const val = document.getElementById('ch-rodeo')?.value;
    if (wrap) wrap.style.display = val === '__nuevo__' ? 'flex' : 'none';
  };

  window.compraHacGuardar_ = async function() {
    const fecha     = document.getElementById('ch-fecha')?.value || '';
    const campanaId = document.getElementById('ch-campana-id')?.value || '';
    const campanaObj = (S.cache.campanas||[]).find(c => String(c.campana_id) === String(campanaId));
    const campana   = campanaObj ? campanaObj.nombre : '';
    const campo_id  = document.getElementById('ch-campo')?.value || '';
    const categoria = (document.getElementById('ch-categoria')?.value || '').trim();
    const cantidad  = Number(document.getElementById('ch-cantidad')?.value) || 0;
    const precio    = Number(document.getElementById('ch-precio')?.value) || 0;
    const vendedor  = document.getElementById('ch-vendedor')?.value.trim() || '';
    const obs       = document.getElementById('ch-obs')?.value.trim() || '';
    const msg       = document.getElementById('ch-msg');
    const btn       = document.getElementById('ch-guardar-btn');

    const resetBtn = () => { if(btn) { btn.disabled=false; btn.textContent = S._compraEditando ? '✏️ Guardar cambios' : '💾 Registrar compra'; } };

    if (!fecha)     { resetBtn(); if(msg) msg.textContent='⚠ Ingresá la fecha.'; return; }
    if (!campanaId) { resetBtn(); if(msg) msg.textContent='⚠ Elegí la campaña.'; return; }
    if (!categoria) { resetBtn(); if(msg) msg.textContent='⚠ Ingresá la categoría.'; return; }
    if (!cantidad)  { resetBtn(); if(msg) msg.textContent='⚠ Ingresá la cantidad.'; return; }
    if (!precio)    { resetBtn(); if(msg) msg.textContent='⚠ Ingresá el precio por cabeza.'; return; }

    // Crear rodeo nuevo si corresponde
    let rodeo_id = document.getElementById('ch-rodeo')?.value || '';
    if (rodeo_id === '__nuevo__') {
      const nombre   = document.getElementById('ch-nr-nombre')?.value.trim() || '';
      const catRodeo = document.getElementById('ch-nr-categoria')?.value || '';
      const activ    = document.getElementById('ch-nr-actividad')?.value || 'Cría';
      if (!nombre) { resetBtn(); toast('Ingresá el nombre del rodeo nuevo.', 'err'); return; }
      try {
        await apiCall('create', { body: { entity: 'rodeos', data: { nombre, campo_id, categoria: catRodeo, activo: true, actividad: activ } } });
        await loadCatalogs();
        const nuevos = (S.catalogs && S.catalogs.rodeos) || [];
        const creado = nuevos.find(r => r.nombre === nombre && String(r.campo_id) === String(campo_id));
        rodeo_id = creado ? String(creado.rodeo_id) : '';
        toast('Rodeo "' + nombre + '" creado.', 'ok');
      } catch(err) { resetBtn(); toast('Error al crear rodeo: ' + err.message, 'err'); return; }
    }

    const data = {
      fecha, campana, campana_id: campanaId, campo_id, categoria, rodeo_id,
      cantidad, precio_cabeza: precio,
      importe_total: cantidad * precio,
      vendedor, observacion: obs, fecha_carga: today(),
    };

    try {
      const editando = S._compraEditando;
      let compraId;
      if (editando) {
        await apiCall('update', { body: { entity: 'compras_hacienda', id: editando.compra_id, data: { ...editando, ...data } } });
        compraId = editando.compra_id;
        S._compraEditando = null;
        toast('Compra actualizada', 'ok');
      } else {
        const result = await apiCall('create', { body: { entity: 'compras_hacienda', data } });
        compraId = result && result.id;
        toast('Compra registrada — ' + fn(cantidad) + ' ' + categoria + ' · $ ' + fn(cantidad*precio), 'ok');
      }
      await sincronizarMovimientoCompra_(compraId, { fecha, rodeo_id, campo_id, cantidad, precio_cabeza: precio, vendedor });
      invalidateCache('compras_hacienda');
      invalidateCache('movimientos');
      await loadEntity('compras_hacienda', true);
      await loadEntity('movimientos', true);
      S.stock = null; await loadStock();
      S.dashboard = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.margenBruto = null;
      if(msg) { msg.textContent='✅ Guardado'; setTimeout(()=>{ if(msg) msg.textContent=''; }, 2500); }
      render();
    } catch(err) {
      resetBtn();
      toast('Error: '+err.message, 'err');
    }
  };

  window.compraHacEditar_ = function(compra_id) {
    const c = comprasHacGetAll_().find(x => String(x.compra_id) === String(compra_id));
    if (!c) { toast('No se encontró el registro.', 'err'); return; }
    S._compraEditando = c;
    render();
    setTimeout(() => {
      const panel = document.getElementById('ch-form-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('ch-cantidad')?.focus();
    }, 100);
  };

  window.compraHacEliminar_ = async function(compra_id) {
    if (!confirm('¿Eliminar esta compra? También se borra el movimiento de stock vinculado, si existe.')) return;
    try {
      await loadEntity('movimientos', true);
      const tag = '[cid:' + compra_id + ']';
      const vinculado = (S.cache.movimientos || []).find(m => String(m.observaciones || '').indexOf(tag) !== -1);
      if (vinculado) {
        try { await apiCall('delete', { body: { entity: 'movimientos', id: vinculado.movimiento_id } }); } catch (e) {}
      }
      await apiCall('delete', { body: { entity: 'compras_hacienda', id: compra_id } });
      invalidateCache('compras_hacienda');
      invalidateCache('movimientos');
      await loadEntity('compras_hacienda', true);
      await loadEntity('movimientos', true);
      S.stock = null; await loadStock();
      S.dashboard = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.margenBruto = null;
      toast('Registro eliminado', 'ok');
      render();
    } catch(err) { toast('Error: '+err.message, 'err'); }
  };
}

// ── Helper: KPI de sueldos para cada actividad ────────────────────────
// actividad: 'cria' | 'recria' | 'engorde'
function buildSueldoKpiPanel_(actividad) {
  const sueldos = sueldosGetAll_();
  const mesActual = today().slice(0, 7);
  const anio = today().slice(0, 4);

  const importeMes = sueldoTotalActividad_(actividad, s => String(s.periodo).slice(0,7) === mesActual);
  const sueldosAnio = sueldos.filter(s => String(s.periodo).slice(0,4) === anio);
  const totalAnio = sueldoTotalActividad_(actividad, s => String(s.periodo).slice(0,4) === anio);
  const pctMes = null; // ya no hay un único % — es por campo

  const labels = { cria: '🐄 Cría', recria: '🐃 Recría', engorde: '🥩 Engorde' };
  const colors = { cria: 'var(--green)', recria: 'var(--gold)', engorde: 'var(--clay)' };
  const bgColors = { cria: 'var(--green-bg)', recria: 'var(--gold-bg)', engorde: 'var(--clay-bg)' };

  const color = colors[actividad];
  const bg    = bgColors[actividad];
  const label = labels[actividad];

  return `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
    <div style="background:${bg};border-radius:10px;padding:12px 20px;display:flex;align-items:center;gap:16px;flex:1;min-width:240px">
      <div style="font-size:28px">👤</div>
      <div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${color};margin-bottom:2px">Sueldos imputados — ${label}</div>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap">
          <div>
            <div style="font-size:10px;color:var(--text2)">Mes actual (${mesActual})</div>
            <div style="font-size:20px;font-weight:800;color:${color}">${importeMes ? '$ ' + fn(importeMes) : '—'}</div>
            ${pctMes !== null ? `<div style="font-size:11px;color:var(--text3)">${pctMes}% del total</div>` : ''}
          </div>
          <div style="width:1px;background:var(--border);align-self:stretch;margin:2px 0"></div>
          <div>
            <div style="font-size:10px;color:var(--text2)">Acumulado ${anio}</div>
            <div style="font-size:20px;font-weight:800;color:${color}">${totalAnio ? '$ ' + fn(totalAnio) : '—'}</div>
            <div style="font-size:11px;color:var(--text3)">${sueldosAnio.length} ${sueldosAnio.length === 1 ? 'mes' : 'meses'}</div>
          </div>
        </div>
      </div>
      <div style="margin-left:auto">
        <button class="btn btn-sm btn-ghost" onclick="goto('sueldos')" style="font-size:11px;white-space:nowrap">Ver detalle →</button>
      </div>
    </div>
  </div>`;
}

// Convierte un importe en ARS a la moneda seleccionada usando cotización de esa fecha
function convertirAMoneda_(importe, fecha, moneda) {
  if (!importe || moneda !== 'USD') return Number(importe) || 0;
  const tc = tipoCambioVigente_(fecha);
  const val = tc ? Number(tc.valor || tc) : null;
  if (!val || val <= 0) return Number(importe) || 0; // sin cotización, devuelve pesos
  return (Number(importe) || 0) / val;
}
// Formatea un valor ya convertido
function fmConv_(importe, fecha, moneda) {
  const val = convertirAMoneda_(importe, fecha, moneda);
  return (moneda === 'USD' ? 'U$S ' : '$ ') + fn(Math.round(val), 0);
}

function buildHome() {
  return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:calc(100vh - 120px);gap:20px;text-align:center">' +
    '<img src="https://agroganaderalosmedanos.github.io/isologo.png" style="width:100px;opacity:0.85">' +
    '<div>' +
    '<div style="font-size:11px;font-weight:600;color:var(--text3);letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px">Agroganadera</div>' +
    '<div style="font-family:var(--serif);font-size:30px;font-weight:700;color:var(--text);line-height:1.1">Los Médanos</div>' +
    '<div style="font-size:14px;color:var(--text2);margin-top:8px">Sistema de gestión del ciclo ganadero completo</div>' +
    '</div></div>';
}
