

function attachTableDeleteEvents(entity, idCol) {
  document.querySelectorAll('[data-del][data-entity="' + entity + '"]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('¿Eliminar este registro?')) return;
      try {
        // v338 -- UN solo viaje (backend v35): borra y trae de vuelta todo lo que
        // antes se pedía uno atrás del otro. Abortos sigue por el camino de
        // siempre (primero hay que buscar y borrar su traslado vinculado).
        if (entity !== 'abortos') {
          const ENTIDADES_AFECTAN_DASHBOARD_L = ['servicios', 'tactos', 'pariciones', 'destetes', 'abortos', 'mortandad'];
          const refr = [entity];
          if (ENTIDADES_AFECTAN_DASHBOARD_L.includes(entity)) refr.push('dashboard');
          if (entity === 'pariciones') refr.push('movimientos');
          if (entity === 'movimientos' || entity === 'ventas' || entity === 'mortandad' || entity === 'pariciones') refr.push('stock');
          if (entity === 'compras_insumos' || entity === 'consumos_insumos' || entity === 'productos') refr.push('stockProductos');
          if (entity === 'productos' || entity === 'campos' || entity === 'rodeos' || entity === 'compradores') refr.push('catalog');
          const lote = await apiLote_([{ op: 'delete', entity, id: btn.dataset.del }], refr);
          if (lote) {
            const res0 = lote.resultados && lote.resultados[0];
            if (!res0 || !res0.ok) throw new Error((res0 && res0.error) || 'No se pudo eliminar.');
            toast('Registro eliminado', 'ok');
            if (entity === 'precios_internos' || entity === 'destetes' || entity === 'ventas') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
            render();
            return;
          }
        }
        await apiCall('delete', { body: { entity, id: btn.dataset.del } });
        invalidateCache(entity);
        toast('Registro eliminado', 'ok');
        await loadEntity(entity, true);
        const ENTIDADES_AFECTAN_DASHBOARD_ = ['servicios', 'tactos', 'pariciones', 'destetes', 'abortos', 'mortandad'];
        if (ENTIDADES_AFECTAN_DASHBOARD_.includes(entity)) { await loadDashboard(); }
        if (entity === 'movimientos' || entity === 'ventas' || entity === 'mortandad') { S.stock = null; await loadStock(); }
        if (entity === 'pariciones') {
          // El backend borra en cascada el Movimiento (Saldo inicial) asociado a
          // los terneros nacidos de esta parición — hay que refrescar movimientos
          // y stock acá también, para que no quede desactualizado en el navegador.
          invalidateCache('movimientos');
          await loadEntity('movimientos', true);
          S.stock = null; await loadStock();
        }
        if (entity === 'abortos') {
          // A diferencia de Pariciones (que tiene su propio endpoint de backend
          // "registrarParicion" con cascada incluida), el traslado a Vacas Venta de
          // un aborto se crea desde el frontend — así que la cascada de borrado
          // también se resuelve acá: buscamos el Movimiento con el tag [abid:<id>]
          // de este aborto y lo borramos, para no dejarlo huérfano.
          if (!S.cache.movimientos) { try { await loadEntity('movimientos'); } catch(e) {} }
          const movLigado = (S.cache.movimientos||[]).find(m => (m.observaciones||'').includes(`[abid:${btn.dataset.del}]`));
          if (movLigado) {
            try {
              await apiCall('delete', { body: { entity: 'movimientos', id: movLigado.movimiento_id } });
              toast('Traslado a Vacas Venta vinculado también eliminado', 'ok');
            } catch(e) { toast('No se pudo borrar el traslado vinculado — revisalo manualmente en Movimientos.', 'err'); }
          }
          invalidateCache('movimientos');
          await loadEntity('movimientos', true);
          S.stock = null; await loadStock();
        }
        if (entity === 'compras_insumos' || entity === 'consumos_insumos') { S.stockProductos = null; await loadStockProductos(); }
        if (entity === 'precios_internos' || entity === 'destetes' || entity === 'ventas') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
        if (entity === 'productos') { await loadCatalogs(); S.stockProductos = null; await loadStockProductos(); }
        if (entity === 'campos' || entity === 'rodeos' || entity === 'compradores') { await loadCatalogs(); }
        render();
      } catch (err) { toast(err.message, 'err'); }
    };
  });
  document.querySelectorAll('[data-edit][data-entity="' + entity + '"]').forEach(btn => {
    btn.onclick = () => openEditModal(entity, idCol, btn.dataset.edit);
  });
}

// ── EDICIÓN GENÉRICA DE REGISTROS ───────────────────────────────────────
// Construye un modal de edición a partir del item crudo en S.cache[entity],
// infiriendo el tipo de campo por el nombre/valor de la clave.
function fieldInputType_(key, value) {
  if (key.includes('fecha')) return 'date';
  if (key === 'rodeo_id' || key === 'rodeo_origen_id' || key === 'rodeo_destino_id') return 'rodeo';
  if (key === 'campo_id' || key === 'campo_origen_id' || key === 'campo_destino_id') return 'campo';
  if (key === 'producto_id') return 'producto';
  if (key === 'campana_id') return 'campana';
  if (key === 'activo' || key === 'por_campo' || key === 'produccion_propia') return 'boolean';
  if (key === 'tipo' || key === 'tipo_tacto' || key === 'tipo_venta' || key === 'estado') return 'text';
  if (typeof value === 'number' || (!isNaN(value) && value !== '' && value !== null)) return 'number';
  return 'text';
}
function openEditModal(entity, idCol, id) {
  // Buscar en cache o en catalogs (para campos, rodeos, compradores)
  const catalogMap = { campos: 'campos', rodeos: 'rodeos', compradores: 'compradores' };
  const items = S.cache[entity] || (S.catalogs && catalogMap[entity] ? S.catalogs[catalogMap[entity]] : []) || [];
  const item = items.find(i => String(i[idCol]) === String(id));
  if (!item) { toast('No se encontró el registro.', 'err'); return; }
  // Asegurarse que precio_cabeza, precio_kg y peso_prom_kg siempre estén disponibles
  // para editar, incluso en movimientos viejos cargados antes de habilitar estos campos.
  if (entity === 'productos') {
    // Productos cargados antes de habilitar la materia seca: mostrar el campo igual.
    if (item.materia_seca_pct === undefined) item.materia_seca_pct = '';
  }
  if (entity === 'campos') {
    // Campos cargados antes de habilitar las hectáreas: mostrar el campo igual.
    if (item.superficie_ha === undefined) item.superficie_ha = '';
  }
  if (entity === 'compras_insumos') {
    // Registros viejos, o cargados desde el botón "Actualizar" de Precios, pueden
    // no traer alguna de estas claves en el objeto crudo — sin esto, el campo
    // directamente no aparecía en el modal (no es que estuviera vacío, faltaba entero).
    if (!('precio_unitario' in item)) item.precio_unitario = 0;
    if (!('cantidad' in item))        item.cantidad = 0;
    if (!('proveedor' in item))       item.proveedor = '';
    if (!('observaciones' in item))   item.observaciones = '';
  }
  if (entity === 'consumos_insumos') {
    if (!('cantidad' in item))        item.cantidad = 0;
    if (!('observaciones' in item))   item.observaciones = '';
  }
  if (entity === 'movimientos') {
    if (!('precio_cabeza' in item)) item.precio_cabeza = 0;
    if (!('precio_kg' in item)) item.precio_kg = 0;
    if (!('peso_prom_kg' in item)) item.peso_prom_kg = 0;
  }
  // Las 6 entidades que ahora imputan a una Campaña — si el objeto en caché
  // no trae la clave (registro cargado antes de agregar la columna, o caché
  // vieja del navegador sin refrescar), el campo directamente no aparecía en
  // el modal — no es que faltara el selector, faltaba el campo entero.
  // Mortandad (v15), Pariciones (v16), Abortos (v17) y Destetes (v20) nunca
  // tuvieron un campo de texto libre 'campana' como las otras cinco, así que
  // solo necesitan este default — no entran en ocultarCampanaTexto porque no
  // hay nada viejo que ocultarles.
  if (['ventas','movimientos','consumos_insumos','compras_hacienda','egresos_recria','mortandad','pariciones','abortos','destetes'].includes(entity)) {
    if (!('campana_id' in item)) item.campana_id = '';
  }
  if (entity === 'ventas' && !('nro_liquidacion' in item)) item.nro_liquidacion = '';
  if (entity === 'productos' && !('produccion_propia' in item)) item.produccion_propia = ''; // v352 -- tilde Producción propia
  if (entity === 'compras_insumos' && !('nro_factura' in item)) item.nro_factura = ''; // v352 // v349 -- que se vea aunque esté vacío
  if (entity === 'pariciones' && (!('mellizos' in item) || item.mellizos === '' || isNaN(Number(item.mellizos)))) item.mellizos = 0;
  if (entity === 'mortandad') { if (!('causa' in item)) item.causa = ''; if (!('ya_habia_parido' in item)) item.ya_habia_parido = ''; }
  const ocultarCampanaTexto = ['ventas','movimientos','consumos_insumos','compras_hacienda','egresos_recria'].includes(entity);
  const keys = Object.keys(item).filter(k => k !== idCol && !(ocultarCampanaTexto && k === 'campana'));
  const rodeosL = rodeosTodos();
  const camposL = (S.catalogs && S.catalogs.campos) || [];
  const productosL = (S.catalogs && S.catalogs.productos) || [];

  // Etiquetas amigables para el modal de edición
  const FIELD_LABELS_ = {
    tipo: 'Tipo', caravana: 'Caravana', fecha: 'Fecha', fecha_salida: 'Fecha salida',
    campo_origen_id: 'Campo origen', campo_destino_id: 'Campo destino',
    rodeo_origen_id: 'Rodeo origen', rodeo_destino_id: 'Rodeo destino',
    cantidad: 'Cantidad', observaciones: 'Observación', observacion: 'Observación', precio_cabeza: '💲 Precio por cabeza ($)',
    precio_kg: '💲 Precio por kg ($)', peso_prom_kg: '⚖️ Peso prom. de ingreso (kg)',
    cant_animales: 'Cantidad animales', comprador: 'Comprador', peso_campo_kg: 'Kg campo',
    precio_pactado: '$/kg pactado', nro_liquidacion: 'N° de liquidación', precio_proporcional_kg: '$/kg carne pactado', kg_vivos_frigorifico: 'Kg vivos frigorífico', precio_liq: '$/kg liquidado (vivo)', importe_liq: 'Importe liquidado total $', bonif_total: 'Bonif. calidad total $', bonif_kg: 'Bonif. $/kg', bonif_base: 'Bonif. sobre', nro_ajuste: 'N° de ajuste (bonif.)', produccion_propia: 'Producción propia (se valoriza con Precios del mes)', nro_factura: 'N° de factura', campana: 'Campaña', campana_id: 'Campaña', estado: 'Estado',
    materia_seca_pct: 'Materia seca (%) — opcional, para conversión alimenticia', por_campo: 'Por campo', activo: 'Activo',
    superficie_ha: 'Hectáreas — opcional, para Margen Bruto/ha', nombre: 'Nombre', mellizos: 'Vacas con mellizos',
    precio_unitario: '💲 Precio unitario ($)', proveedor: 'Proveedor', producto_id: 'Producto',
  };

  let fieldsHtml = '';
  // Para Saldo inicial, los campos de origen no se usan en ningún cálculo del sistema
  // (siempre se ignoran). Ocultarlos evita confusión — sino parece que el saldo inicial
  // "viene de" otro rodeo, cuando en realidad es un ingreso directo sin origen.
  const ocultarOrigenSaldoInicial = entity === 'movimientos' && item.tipo === 'Saldo inicial';
  // Traslado entre rodeos de la MISMA actividad (recategorización interna
  // dentro de Cría, Recría o Terminación) sin precio ya cargado: ocultar los
  // campos de precio, mismo criterio que en el formulario de "Registrar
  // movimiento" — evita cargar un costo de ingreso que nunca existió. Si YA
  // hay un valor cargado (de antes de este cambio, o de un error), se sigue
  // mostrando igual para poder verlo y corregirlo/borrarlo.
  let mismaActividadSinPrecio = false;
  if (entity === 'movimientos' && !ocultarOrigenSaldoInicial) {
    const rodeosCatalogo = (S.catalogs && S.catalogs.rodeos) || [];
    const origenR = rodeosCatalogo.find(r => String(r.rodeo_id) === String(item.rodeo_origen_id));
    const destinoR = rodeosCatalogo.find(r => String(r.rodeo_id) === String(item.rodeo_destino_id));
    const precioYaCargado = (Number(item.precio_cabeza)||0) > 0 || (Number(item.precio_kg)||0) > 0;
    mismaActividadSinPrecio = !!(origenR && destinoR && normAct_(origenR.actividad) === normAct_(destinoR.actividad) && !precioYaCargado);
  }
  const camposAOcultar = ocultarOrigenSaldoInicial ? ['campo_origen_id', 'rodeo_origen_id']
    : mismaActividadSinPrecio ? ['precio_cabeza', 'precio_kg'] : [];
  keys.forEach(k => {
    if (camposAOcultar.includes(k)) return;
    const type = (entity === 'pariciones' && k === 'mellizos') ? 'number' : fieldInputType_(k, item[k]);
    const fid = 'edit-' + k;
    const labelText = FIELD_LABELS_[k] || k;
    if (entity === 'mortandad' && k === 'causa') {
      fieldsHtml += `<div class="fg"><label>Causa (terneros)</label>
        <select id="${fid}"><option value="">— Sin dato —</option>${CAUSAS_MORT_.filter(c => c !== 'Sin causa / sin dato').map(c => `<option value="${c}" ${String(item[k])===c?'selected':''}>${c}</option>`).join('')}</select></div>`;
    } else if (entity === 'mortandad' && k === 'ya_habia_parido') {
      fieldsHtml += `<div class="fg"><label>¿Era una vaca que ya había parido?</label>
        <select id="${fid}"><option value="" ${!item[k]?'selected':''}>No / no aplica</option><option value="Sí" ${String(item[k])==='Sí'?'selected':''}>Sí, ya había parido</option></select></div>`;
    } else if (entity === 'movimientos' && k === 'tipo') {
      // v319 -- Tipo de movimiento: lista cerrada (antes se tipeaba y "nacimiento" en minúscula no se reconocía)
      const tiposM = ['Saldo inicial', 'Nacimiento', 'Traslado en bloque', 'Traslado individual'];
      const actualT = String(item[k] || '');
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}">${tiposM.map(t => `<option value="${t}" ${actualT === t ? 'selected' : ''}>${t}</option>`).join('')}${actualT && !tiposM.includes(actualT) ? `<option value="${actualT.replace(/"/g, '&quot;')}" selected>${actualT} (actual)</option>` : ''}</select></div>`;
    } else if (entity === 'productos' && k === 'categoria') {
      // v301 -- categoría de producto: lista cerrada (antes texto libre → "Reproducción" no sumaba a Veterinaria)
      const cats = ['Alimentación', 'Veterinaria'];
      const actual = String(item[k] || '');
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}">${cats.map(c => `<option value="${c}" ${actual===c?'selected':''}>${c}</option>`).join('')}${actual && !cats.includes(actual) ? `<option value="${actual.replace(/"/g,'&quot;')}" selected>${actual} (revisar)</option>` : ''}</select></div>`;
    } else if (type === 'rodeo') {
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}">${rodeoOptionsAgrupadoHtml_(rodeosL, item[k])}</select></div>`;
    } else if (type === 'campo') {
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}"><option value="">—</option>${camposL.map(c => `<option value="${c.campo_id}" ${String(c.campo_id)===String(item[k])?'selected':''}>${c.nombre}</option>`).join('')}</select></div>`;
    } else if (type === 'producto') {
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}">${productosL.map(p => `<option value="${p.producto_id}" ${String(p.producto_id)===String(item[k])?'selected':''}>${p.nombre}</option>`).join('')}</select></div>`;
    } else if (type === 'campana') {
      const campanasL = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}"><option value="">— Sin campaña —</option>${campanasL.map(c => `<option value="${c.campana_id}" ${String(c.campana_id)===String(item[k])?'selected':''}>${c.nombre}${campEsActivaNombre314_(c.nombre)?' (activa)':(!c.fecha_fin?' (en curso)':'')}</option>`).join('')}</select></div>`;
    } else if (type === 'boolean') {
      const esTrue = esPorCampo_(item[k]);
      fieldsHtml += `<div class="fg"><label>${labelText}</label>
        <select id="${fid}"><option value="true" ${esTrue?'selected':''}>Sí</option><option value="false" ${!esTrue?'selected':''}>No</option></select></div>`;
    } else if (type === 'date') {
      fieldsHtml += `<div class="fg"><label>${labelText}</label><input type="date" id="${fid}" value="${item[k]||''}"></div>`;
    } else if (type === 'number') {
      fieldsHtml += `<div class="fg"><label>${labelText}</label><input type="number" id="${fid}" ${k==='mellizos'?'min="0" step="1"':''} value="${item[k]!=null?item[k]:''}"></div>`;
    } else {
      fieldsHtml += `<div class="fg"><label>${labelText}</label><input type="text" id="${fid}" value="${(item[k]!=null?item[k]:'').toString().replace(/"/g,'&quot;')}"></div>`;
    }
  });

  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="edit-modal-overlay">
      <div class="modal">
        <div class="modal-header"><h3>Editar registro</h3><button class="modal-close" id="edit-modal-close">✕</button></div>
        <div class="modal-body">
          <div class="fgrid">${fieldsHtml}</div>
          ${entity === 'movimientos' && ('precio_cabeza' in item) && ('precio_kg' in item) && !mismaActividadSinPrecio ? `
          <div id="edit-modal-precio-hint" style="margin-top:8px;padding:8px 10px;background:#fef3c7;border-radius:6px;font-size:11px;color:#92400e">
            ⚠ Cargá <strong>uno solo</strong> de los dos precios (por cabeza <em>o</em> por kg) — el que dejes en 0 se ignora. El campo que no vas a usar se pone gris solo.
          </div>` : ''}
          ${entity === 'movimientos' && (item.tipo === 'Saldo inicial' || item.tipo === 'Traslado en bloque' || item.tipo === 'Traslado individual') && !mismaActividadSinPrecio ? `
          <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--border)">
            <button type="button" class="btn btn-ghost btn-sm" id="edit-modal-usar-precio-mes" style="font-size:12px;padding:4px 10px">💲 Completar precio desde Valorización de Stock</button>
            <span style="font-size:11px;color:var(--text3);margin-left:8px">${item.tipo === 'Saldo inicial' ? 'Usa el precio del mes de la fecha del saldo inicial según la categoría del rodeo' : 'Para traslados internos sin precio real de compra — usa el precio de mercado del mes'}</span>
          </div>` : ''}
          ${mismaActividadSinPrecio ? `
          <div style="margin-top:8px;padding:8px 10px;background:var(--bg2);border-radius:6px;font-size:11px;color:var(--text3)">
            ℹ Este traslado es dentro de la misma actividad — no lleva costo de ingreso (esos animales ya tenían valor desde antes). Si en realidad cruza de actividad, revisá el rodeo de origen/destino.
          </div>` : ''}
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" id="edit-modal-cancel">Cancelar</button>
          <button class="btn btn-primary" id="edit-modal-save">Guardar cambios</button>
        </div>
      </div>
    </div>`);

  const closeModal = () => document.getElementById('edit-modal-overlay')?.remove();
  document.getElementById('edit-modal-close').onclick = closeModal;
  document.getElementById('edit-modal-cancel').onclick = closeModal;

  // Bloqueo mutuo entre "Precio por cabeza" y "Precio por kg": cargar uno de los
  // dos deja el otro gris y en 0, para que no quede ambigüedad de cuál está "en
  // uso" al mirar el registro después (era justo lo que generó el corral con el
  // precio equivocado — un valor viejo en el campo que no correspondía).
  const elCab = document.getElementById('edit-precio_cabeza');
  const elKg  = document.getElementById('edit-precio_kg');
  if (elCab && elKg) {
    const sync = (changed) => {
      if (changed === 'cab' && Number(elCab.value) > 0) {
        elKg.value = ''; elKg.disabled = true; elCab.disabled = false;
      } else if (changed === 'kg' && Number(elKg.value) > 0) {
        elCab.value = ''; elCab.disabled = true; elKg.disabled = false;
      } else {
        elKg.disabled = false; elCab.disabled = false;
      }
    };
    elCab.oninput = () => sync('cab');
    elKg.oninput = () => sync('kg');
    // Estado inicial según lo que ya tenga cargado el registro
    if (Number(item.precio_cabeza) > 0) elKg.disabled = true;
    else if (Number(item.precio_kg) > 0) elCab.disabled = true;
  }

  // Botón "Usar precio del mes" en modal de edición de Traslados
  const btnPrecioModal = document.getElementById('edit-modal-usar-precio-mes');
  if (btnPrecioModal) {
    btnPrecioModal.onclick = () => {
      const fecha = document.getElementById('edit-fecha')?.value || item.fecha;
      const rodeoDestinoId = document.getElementById('edit-rodeo_destino_id')?.value || item.rodeo_destino_id;
      const rodeo = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoDestinoId));
      if (!rodeo) { toast('No se pudo identificar el rodeo destino.', 'err'); return; }
      const cat = (rodeo.categoria || '').toLowerCase().trim();
      const p = preciosValGet_(fecha);
      const mapaKg  = { ternero:'ternero', ternera:'ternera', vaquillona:'vaquillona', 'vaquillona venta':'vaquillona_venta', novillito:'novillito', novillo:'novillo', 'vaca venta':'vaca_venta' };
      const mapaCab = { vaca:'vaca', toro:'toro', torito:'torito', ternero:'ternero_cab', ternera:'ternera_cab', vaquillona:'vaquillona_cab', 'vaquillona venta':'vaquillona_venta_cab', novillito:'novillito_cab', novillo:'novillo_cab', 'vaca venta':'vaca_venta_cab' };
      const precioKgEl  = document.getElementById('edit-precio_kg');
      const precioCabEl = document.getElementById('edit-precio_cabeza');

      if (item.tipo === 'Saldo inicial') {
        // Saldo inicial → priorizar $/cabeza
        const valorCab = p[mapaCab[cat]] || 0;
        const valorKg  = p[mapaKg[cat]]  || 0;
        if (valorCab > 0 && precioCabEl) {
          precioCabEl.value = valorCab;
          if (precioKgEl) precioKgEl.value = 0;
          toast('Precio/cabeza cargado: ' + fn(valorCab) + ' (' + cat + ' — ' + fd(fecha) + ')', 'ok');
        } else if (valorKg > 0) {
          // Categorías que solo tienen $/kg → estimamos $/cabeza con el peso si está disponible
          const peso = Number(document.getElementById('edit-peso_prom_kg')?.value) || 0;
          if (peso > 0 && precioCabEl) {
            precioCabEl.value = Math.round(valorKg * peso);
            if (precioKgEl) precioKgEl.value = 0;
            toast('Precio/cabeza estimado: ' + fn(valorKg) + ' $/kg × ' + fn(peso) + ' kg = ' + fn(Math.round(valorKg*peso)) + ' — verificalo', 'ok');
          } else if (precioKgEl) {
            precioKgEl.value = valorKg;
            if (precioCabEl) precioCabEl.value = 0;
            toast('Cargado ' + fn(valorKg) + ' $/kg — si preferís $/cabeza, ingresá el peso primero y volvé a tocar el botón', 'ok');
          }
        } else {
          toast('No hay precio cargado para "' + (rodeo.categoria||'—') + '" en Precios de Valorización para esa fecha.', 'err');
        }
      } else {
        // Traslados → priorizar $/kg
        const valorKg  = p[mapaKg[cat]]  || 0;
        const valorCab = p[mapaCab[cat]] || 0;
        if (valorKg > 0 && precioKgEl) {
          precioKgEl.value = valorKg;
          if (precioCabEl) precioCabEl.value = 0;
          toast('Precio/kg cargado: ' + fn(valorKg) + ' (' + cat + ' — ' + fd(fecha) + ')', 'ok');
        } else if (valorCab > 0 && precioCabEl) {
          precioCabEl.value = valorCab;
          if (precioKgEl) precioKgEl.value = 0;
          toast('Precio/cabeza cargado: ' + fn(valorCab) + ' (' + cat + ' — ' + fd(fecha) + ')', 'ok');
        } else {
          toast('No hay precio cargado para "' + (rodeo.categoria||'—') + '" en Precios de Valorización para esa fecha.', 'err');
        }
      }
    };
  }
  document.getElementById('edit-modal-save').onclick = async () => {
    const data = {};
    keys.forEach(k => {
      const el = document.getElementById('edit-' + k);
      if (!el) return;
      const type = fieldInputType_(k, item[k]);
      if (type === 'boolean') { data[k] = el.value === 'true'; return; }
      data[k] = el.tagName === 'SELECT' ? el.value : (el.type === 'number' ? Number(el.value) : el.value.trim());
    });
    if (entity === 'pariciones') {
      const mz = Number(document.getElementById('edit-mellizos').value);
      const vv = Number(document.getElementById('edit-nacidos_vivos').value) || 0;
      const mm = Number(document.getElementById('edit-nacidos_muertos').value) || 0;
      if (isNaN(mz) || mz < 0 || !Number.isInteger(mz)) { toast('"Vacas con mellizos" tiene que ser 0 (parto normal) o un número entero positivo (1, 2…).', 'err'); return; }
      if (mz > 0 && vv + mm < mz * 2) { toast('Cada vaca con mellizos aporta 2 terneros: con ' + mz + ' vaca(s) con mellizos tienen que ser al menos ' + (mz * 2) + ' terneros entre vivos y muertos.', 'err'); return; }
    }
    // Si es Saldo inicial, limpiar explícitamente los campos de origen (no se editaron
    // porque están ocultos, pero pueden tener un valor sobrante de antes — se borra
    // para que la planilla no quede con un dato confuso e inerte).
    camposAOcultar.forEach(k => { data[k] = ''; });
    // RENDIMIENTO + CORRECCIÓN — antes "data" siempre traía TODOS los campos del
    // formulario, hubieran cambiado o no (el loop de arriba los lee todos). Eso
    // hacía que cualquier chequeo del tipo "data.fecha !== undefined" diera
    // SIEMPRE verdadero, aunque no se hubiera tocado la fecha — el sistema
    // creía que TODO cambió en cada guardado. Consecuencias reales que ya
    // vimos: la validación de stock de Ventas/Movimientos se disparaba en
    // cualquier edición (aunque solo se tocara el precio o la campaña), y en
    // Abortos la sincronización del Movimiento vinculado se ejecutaba siempre,
    // sin importar si de verdad cambió algo relevante para él. Acá se compara
    // cada valor nuevo contra el que el registro YA tenía guardado (no contra
    // "está definido"), y se saca de "data" lo que no cambió — así "data" queda
    // con SOLO los campos realmente modificados, y todo el código de más abajo
    // (que ya está bien escrito revisando "data.algo !== undefined") empieza a
    // funcionar como se pensó, sin tener que tocar esa lógica.
    Object.keys(data).forEach(k => {
      const valorNuevo = data[k] === undefined || data[k] === null ? '' : data[k];
      const valorViejo = item[k] === undefined || item[k] === null ? '' : item[k];
      if (String(valorNuevo) === String(valorViejo)) delete data[k];
    });
    // v350 -- Un insumo corregido a mano queda marcado "[editado]": el importador
    // de Fielddata nunca le propone cambios (no pisa las correcciones de la app).
    if (['consumos_insumos', 'compras_insumos', 'traslados_insumos'].includes(entity) && Object.keys(data).length && ('observaciones' in item)) {
      const obsBase = String(data.observaciones !== undefined ? data.observaciones : (item.observaciones || ''));
      if (!/\[editado\]/.test(obsBase)) data.observaciones = (obsBase ? obsBase + ' ' : '') + '[editado]';
    }
    const saveBtn = document.getElementById('edit-modal-save');
    saveBtn.disabled = true;
    try {
      // v338 -- UN solo viaje (backend v35): graba el cambio y trae de vuelta lo
      // mismo que antes se pedía aparte. Abortos sigue por el camino de siempre
      // (tiene que actualizar primero su traslado vinculado).
      if (entity !== 'abortos') {
        const ENTIDADES_AFECTAN_DASHBOARD_L = ['servicios', 'tactos', 'pariciones', 'destetes', 'abortos', 'mortandad'];
        const refr = [entity];
        if (entity === 'pariciones') refr.push('movimientos', 'mortandad');
        if (entity === 'pariciones' || entity === 'movimientos') refr.push('stock');
        if (ENTIDADES_AFECTAN_DASHBOARD_L.includes(entity)) refr.push('dashboard');
        if (entity === 'compras_insumos' || entity === 'consumos_insumos' || entity === 'traslados_insumos' || entity === 'ajustes_insumos' || entity === 'productos') refr.push('stockProductos');
        if (entity === 'productos' || entity === 'campos' || entity === 'rodeos' || entity === 'compradores') refr.push('catalog');
        // v352 -- si la respuesta de Google se pierde o viene sin el motivo, se vuelve a
        // leer el registro: si el cambio quedó, se confirma (antes salía "No se pudo
        // guardar" y al volver a cargarlo se duplicaba); si no quedó, se avisa claro.
        const confirmarEdicion352_ = async (detalle) => {
          console.error('[v352] Edición sin respuesta clara', { entity, id, data, detalle });
          try {
            await loadEntity(entity, true);
            const lista = S.cache[entity] || (entity === 'productos' ? (S.catalogs && S.catalogs.productos) : []) || [];
            const reg = lista.find(x => String(x[idCol]) === String(id));
            const igual = (a, b) => String(a == null ? '' : a).trim().toLowerCase() === String(b == null ? '' : b).trim().toLowerCase() || (Number(a) === Number(b) && String(a).trim() !== '' && String(b).trim() !== '');
            return !!reg && Object.keys(data).every(k => igual(reg[k], data[k]));
          } catch (e) { return false; }
        };
        let lote = null;
        try {
          lote = await apiLote_([{ op: 'update', entity, id, data }], refr.filter((k, i) => refr.indexOf(k) === i));
        } catch (errL) {
          if (/fetch|network|json|token|unexpected|failed|timeout/i.test(String(errL && errL.message || '')) && await confirmarEdicion352_(String(errL && errL.message))) {
            toast('Registro actualizado (confirmado)', 'ok'); S.stockProductos = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; closeModal(); render(); return;
          }
          if (!/stock|campaña|obligatori|repetido|no se encontr/i.test(String(errL && errL.message || ''))) throw new Error('No se grabó (' + (errL && errL.message || 'sin respuesta de Google') + '). Revisá y probá de nuevo.');
          throw errL;
        }
        if (lote) {
          const res0 = lote.resultados && lote.resultados[0];
          if (!res0 || (!res0.ok && !res0.error)) {
            if (await confirmarEdicion352_(lote)) { toast('Registro actualizado (confirmado)', 'ok'); S.stockProductos = null; closeModal(); render(); return; }
            throw new Error('No se grabó: Google no respondió bien. Probá de nuevo en unos segundos.');
          }
          if (!res0.ok) throw new Error(res0.error);
          toast('Registro actualizado', 'ok');
          if (entity === 'movimientos') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
          if (entity === 'precios_internos' || entity === 'destetes' || entity === 'ventas') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
          closeModal();
          render();
          return;
        }
      }
      await apiCall('update', { body: { entity, id, data } });
      invalidateCache(entity);
      // OJO — bug encontrado por el usuario: editar un Aborto (por ejemplo,
      // corregir el rodeo o la fecha) no actualizaba el Movimiento vinculado
      // (el Traslado por aborto, tag [abid:<id>]) — quedaba con los datos
      // VIEJOS, mostrando una "baja por aborto" en un rodeo o fecha que ya no
      // corresponde al aborto real. Ahora, si se edita el rodeo, la fecha o
      // la campaña de un aborto, se busca el Movimiento vinculado y se
      // actualiza también (campana_id agregado en v17, mismo motivo).
      // Esto queda SECUENCIAL (no se puede paralelizar con lo de abajo) porque
      // primero hay que encontrar el Movimiento vinculado y escribirle el
      // cambio, antes de poder refrescarlo.
      if (entity === 'abortos' && (data.rodeo_id !== undefined || data.fecha !== undefined || data.campana_id !== undefined)) {
        try {
          if (!S.cache.movimientos) await loadEntity('movimientos');
          const movLigado = (S.cache.movimientos||[]).find(m => (m.observaciones||'').includes(`[abid:${id}]`));
          if (movLigado) {
            // Armar el paquete SOLO con lo que de verdad cambió en el Aborto —
            // antes siempre mandaba campo_origen_id (aunque no hubiera cambiado
            // el rodeo), lo que hacía que el backend disparara la validación de
            // stock del Movimiento en cualquier edición, incluso al confirmar
            // solo la campaña.
            const movData = { campana_id: data.campana_id };
            if (data.fecha !== undefined) movData.fecha = data.fecha;
            if (data.rodeo_id !== undefined) {
              const rodeoNuevo = (S.catalogs.rodeos||[]).find(r => String(r.rodeo_id)===String(data.rodeo_id));
              movData.rodeo_origen_id = data.rodeo_id;
              if (rodeoNuevo) movData.campo_origen_id = rodeoNuevo.campo_id;
            }
            await apiCall('update', { body: { entity: 'movimientos', id: movLigado.movimiento_id, data: movData } });
            invalidateCache('movimientos');
            toast('Traslado vinculado también actualizado', 'ok');
          }
        } catch(e) { toast('El aborto se guardó, pero no se pudo actualizar el traslado vinculado — revisalo manualmente en Movimientos.', 'err'); }
      }
      toast('Registro actualizado', 'ok');
      // OJO — RENDIMIENTO: antes, todo lo de acá abajo se esperaba UNO ATRÁS DEL
      // OTRO (recargar Movimientos, después Mortandad, después Stock, después la
      // propia entidad, después el Dashboard...) — cada uno un viaje de ida y
      // vuelta a Apps Script, aunque NINGUNO dependa del resultado de otro. Con
      // muchos registros para editar seguidos, esa espera acumulada se sentía
      // como que el sistema estaba "trabado" entre guardado y guardado. Ahora se
      // disparan todos juntos y se esperan en paralelo — el tiempo total pasa a
      // ser el del más lento de todos, no la suma de todos. Cada lectura tiene
      // su propio .catch para no perder el aviso puntual si UNA falla, sin que
      // eso frene ni oculte el resultado de las demás.
      const ENTIDADES_AFECTAN_DASHBOARD_ = ['servicios', 'tactos', 'pariciones', 'destetes', 'abortos', 'mortandad'];
      const lecturasRefresco_ = [
        loadEntity(entity, true).catch(() => { toast('El registro se guardó, pero no se pudo refrescar su lista — probá recargar la página.', 'err'); }),
      ];
      if (entity === 'pariciones') {
        // El backend ya sincronizó Movimiento/Mortandad vinculados al guardar la
        // Parición (ver comentario histórico más abajo) — acá solo hace falta
        // traer esas dos cachés frescas para que "Buscar huérfanos" no compare
        // contra datos viejos en memoria.
        lecturasRefresco_.push(
          loadEntity('movimientos', true).catch(() => { toast('La parición se guardó, pero no se pudo refrescar Movimientos — revisalo manualmente si "Buscar huérfanos" marca algo raro.', 'err'); }),
          loadEntity('mortandad', true).catch(() => { toast('La parición se guardó, pero no se pudo refrescar Mortandad — revisalo manualmente si "Buscar huérfanos" marca algo raro.', 'err'); }),
        );
      }
      if (entity === 'abortos') {
        lecturasRefresco_.push(loadEntity('movimientos', true).catch(() => {}));
      }
      if (entity === 'pariciones' || entity === 'abortos' || entity === 'movimientos') {
        S.stock = null;
        lecturasRefresco_.push(loadStock().catch(() => { toast('El registro se guardó, pero no se pudo refrescar el Stock.', 'err'); }));
      }
      if (ENTIDADES_AFECTAN_DASHBOARD_.includes(entity)) {
        lecturasRefresco_.push(loadDashboard().catch(() => { toast('El registro se guardó, pero no se pudo refrescar el Dashboard.', 'err'); }));
      }
      if (entity === 'compras_insumos' || entity === 'consumos_insumos' || entity === 'traslados_insumos' || entity === 'ajustes_insumos' || entity === 'productos') {
        S.stockProductos = null;
        lecturasRefresco_.push(loadStockProductos().catch(() => {}));
      }
      if (entity === 'productos' || entity === 'campos' || entity === 'rodeos' || entity === 'compradores') {
        lecturasRefresco_.push(loadCatalogs().catch(() => {}));
      }
      await Promise.all(lecturasRefresco_);
      // Flags de recálculo — no piden nada a la red, solo obligan a que la
      // próxima vez que se muestre ese panel se recalcule con los datos nuevos.
      if (entity === 'movimientos') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
      if (entity === 'precios_internos' || entity === 'destetes' || entity === 'ventas') { S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; }
      closeModal();
      render();
    } catch (err) { toast(err.message, 'err'); saveBtn.disabled = false; }
  };
}
