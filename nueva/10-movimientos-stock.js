
function actividadPorCategoria_(categoria) {
  const c = String(categoria || '').trim().toLowerCase();
  const mapa = {
    'vaca': 'Cría',
    'vacas': 'Cría',
    'vaca venta': 'Venta',
    'vacas venta': 'Venta',
    'vaquillona': 'Cría',
    'vaquillonas': 'Cría',
    'vaquillona próximo servicio': 'Recría',
    'vaquillonas próximo servicio': 'Recría',
    'vaquillona venta': 'Venta',
    'vaquillonas venta': 'Venta',
    'vaquillona para venta': 'Venta',
    'vaquillonas para venta': 'Venta',
    'novillito': 'Recría',
    'novillitos': 'Recría',
    'vaquilloncita': 'Recría',
    'vaquilloncitas': 'Recría',
    'ternero': 'Recría',
    'terneros': 'Recría',
    'ternera': 'Recría',
    'terneras': 'Recría',
    'novillo': 'Engorde',
    'novillos': 'Engorde',
  };
  return mapa[c] || 'Otra';
}

function buildStockTable_(stockList, campoFiltro, categoriaFiltro) {
  let filtrado = campoFiltro ? stockList.filter(s => String(s.campo_id) === String(campoFiltro)) : stockList;
  if (categoriaFiltro) filtrado = filtrado.filter(s => s.categoria === categoriaFiltro);
  if (!stockList.length) {
    return `<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando stock…</div></div>`;
  }
  const incluirCorralesPorCategoria = !categoriaFiltro || categoriaFiltro === 'engorde (Corrales)';
  const corralesDisponible = S.corralesStock && typeof S.corralesStock === 'object' && incluirCorralesPorCategoria;
  const corralesPorCampo = corralesDisponible ? corralesStockPorCampoNombre_() : {};
  const nombreCampoFiltro = campoFiltro ? campoNombre(campoFiltro) : null;
  const corralesEnEsteFiltro = corralesDisponible
    ? (campoFiltro ? (corralesPorCampo[nombreCampoFiltro] || 0) : Object.values(corralesPorCampo).reduce((s, x) => s + x, 0))
    : 0;
  const corralesFilas = corralesDisponible
    ? Object.entries(S.corralesStock)
        .map(([cid, stock]) => ({
          nombre: `Corral ${cid} (Corrales)`,
          campo: CORRAL_CAMPO_NOMBRE_[cid] || 'Sin campo asignado',
          categoria: 'engorde (Corrales)',
          stock,
        }))
        .filter(c => !campoFiltro || c.campo === nombreCampoFiltro)
    : [];

  const totalGeneral = filtrado.reduce((s, x) => s + (Number(x.stock) || 0), 0) + corralesEnEsteFiltro;
  const porCategoria = {};
  filtrado.forEach(s => { porCategoria[s.categoria] = (porCategoria[s.categoria] || 0) + (Number(s.stock) || 0); });
  const porCampo = {};
  filtrado.forEach(s => {
    const nombreCampo = campoNombre(s.campo_id);
    porCampo[nombreCampo] = (porCampo[nombreCampo] || 0) + (Number(s.stock) || 0);
  });
  if (!campoFiltro && corralesDisponible) {
    Object.entries(corralesPorCampo).forEach(([campo, tot]) => {
      porCampo[campo] = (porCampo[campo] || 0) + tot;
    });
  }
  const ordenActividad = ['Cría', 'Recría', 'Engorde', 'Venta', 'Otra'];
  const porActividad = {};
  filtrado.forEach(s => {
    const act = actividadPorCategoria_(s.categoria);
    porActividad[act] = (porActividad[act] || 0) + (Number(s.stock) || 0);
  });
  if (corralesDisponible) {
    porActividad['Engorde'] = (porActividad['Engorde'] || 0) + corralesEnEsteFiltro;
  }
  const porActividadOrdenado = ordenActividad.filter(a => porActividad[a]);
  const notaCorrales = !incluirCorralesPorCategoria ? '' : (S.corralesStock === undefined
    ? '<div style="font-size:12.5px;color:var(--text2);margin-bottom:8px">Cargando stock de Corrales…</div>'
    : (S.corralesStock === null
      ? '<div style="font-size:12.5px;color:var(--clay-text);margin-bottom:8px">⚠ No se pudo traer el stock de Corrales en este momento.</div>'
      : (corralesDisponible ? `<div style="font-size:12.5px;color:var(--text2);margin-bottom:8px">El total y Engorde incluyen ${fn(corralesEnEsteFiltro)} animales de Corrales (dato en vivo)${campoFiltro ? ' en este campo' : ''}.</div>` : '')));

  let h = `<div style="margin-bottom:16px">
    ${notaCorrales}
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
      <div style="background:var(--green-bg);color:var(--green-text);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:700;white-space:nowrap">
        ⛭ Total: ${fn(totalGeneral)}
      </div>
      ${porActividadOrdenado.map(act => `
        <div style="background:var(--gold-bg, var(--bg2));color:var(--gold-text, var(--text2));border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:700;white-space:nowrap">
          ${act}: <strong>${fn(porActividad[act])}</strong>
        </div>
      `).join('')}
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
      ${Object.entries(porCategoria).filter(([cat, tot]) => tot).map(([cat, tot]) => `
        <div style="background:var(--bg2);color:var(--text2);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:600;white-space:nowrap">
          ${cat}: <strong style="color:var(--text)">${fn(tot)}</strong>
        </div>
      `).join('')}
    </div>
    ${!campoFiltro ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
      ${Object.entries(porCampo).filter(([campo, tot]) => tot).map(([campo, tot]) => `
        <div style="background:var(--bg2);color:var(--text2);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:600;white-space:nowrap">
          📍 ${campo}: <strong style="color:var(--text)">${fn(tot)}</strong>
        </div>
      `).join('')}
    </div>` : ''}
    ${corralesFilas.filter(c => c.stock).length ? `<div style="display:flex;flex-wrap:wrap;gap:8px">
      ${corralesFilas.filter(c => c.stock).map(c => `
        <div style="background:var(--gold-bg);color:var(--gold-text);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:600;white-space:nowrap">
          🐂 ${c.nombre}: <strong>${fn(c.stock)}</strong>
        </div>
      `).join('')}
    </div>` : ''}
  </div>`;
  let filasStock = [
    ...filtrado.filter(s => (Number(s.stock) || 0) !== 0).map(s => ({ nombre: s.nombre, campo: campoNombre(s.campo_id), categoria: s.categoria, stock: Number(s.stock) || 0, esCorral: false })),
    ...corralesFilas.filter(c => (Number(c.stock) || 0) !== 0).map(c => ({ nombre: c.nombre, campo: c.campo, categoria: c.categoria, stock: Number(c.stock) || 0, esCorral: true })),
  ];
  const filasStockCero = filtrado.filter(s => (Number(s.stock) || 0) === 0).map(s => ({ nombre: s.nombre, campo: campoNombre(s.campo_id), categoria: s.categoria, stock: 0, esCorral: false }));

  if (!S.sort) S.sort = {};
  const sortStateStock = S.sort.stockRodeos || { key: 'stock', dir: 'desc' };
  filasStock = [...filasStock].sort((a, b) => {
    let va = a[sortStateStock.key], vb = b[sortStateStock.key];
    if (va == null) va = ''; if (vb == null) vb = '';
    const na = Number(va), nb = Number(vb);
    const numeric = va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb);
    const cmp = numeric ? (na - nb) : String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' });
    return sortStateStock.dir === 'asc' ? cmp : -cmp;
  });
  const colsStock = [{ key: 'nombre', label: 'Rodeo' }, { key: 'campo', label: 'Campo' }, { key: 'categoria', label: 'Categoría' }, { key: 'stock', label: 'Stock' }];
  h += `<div class="tw"><table class="dt"><thead><tr>`;
  colsStock.forEach(c => {
    const activo = sortStateStock.key === c.key;
    const flecha = activo ? (sortStateStock.dir === 'asc' ? ' ▲' : ' ▼') : '';
    h += `<th class="sortable-th${c.key === 'stock' ? ' tc' : ''}" style="cursor:pointer;user-select:none" onclick="sortStockRodeos('${c.key}')" title="Ordenar por ${c.label}">${c.label}${flecha}</th>`;
  });
  h += `</tr></thead><tbody>`;
  filasStock.forEach(s => {
    h += `<tr><td><strong>${s.nombre}</strong></td><td style="color:var(--text2)">${s.campo}</td>
      <td><span class="pill ${s.esCorral ? 'pill-gold' : 'pill-gray'}">${s.categoria}</span></td>
      <td class="tc"><strong style="color:var(--green-text)">${fn(s.stock)}</strong></td></tr>`;
  });
  if (filasStockCero.length) {
    h += `<tr><td colspan="4" style="padding:8px 12px;background:var(--bg2);font-size:12px;color:var(--text3);font-weight:600;border-top:1px solid var(--border)">
      Rodeos sin stock actual (${filasStockCero.length})
    </td></tr>`;
    filasStockCero.sort((a,b) => a.categoria.localeCompare(b.categoria,'es')).forEach(s => {
      h += `<tr style="opacity:.5"><td>${s.nombre}</td><td style="color:var(--text2)">${s.campo}</td>
        <td><span class="pill pill-gray">${s.categoria}</span></td>
        <td class="tc" style="color:var(--text3)">0</td></tr>`;
    });
  }
  h += `</tbody></table></div>`;
  return h;
}
window.sortStockRodeos = function(key) {
  if (!S.sort) S.sort = {};
  const current = S.sort.stockRodeos;
  if (current && current.key === key) { current.dir = current.dir === 'asc' ? 'desc' : 'asc'; }
  else { S.sort.stockRodeos = { key, dir: 'asc' }; }
  window.renderStockFiltrado ? window.renderStockFiltrado() : render();
};
window.renderStockFiltrado = function() {
  const el = document.getElementById('mv-stock-tabla');
  const campoEl = document.getElementById('mv-stock-filtro-campo');
  const catEl = document.getElementById('mv-stock-filtro-categoria');
  const campoId = campoEl ? campoEl.value : '';
  const categoria = catEl ? catEl.value : '';
  if (el) el.innerHTML = buildStockTable_(S.stock || [], campoId, categoria);
};

function buildMovimientos() {
  const items = S.cache.movimientos || [];
  const rodeosTodosL = rodeosTodosConActividad_();
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const stockList = S.stock || [];

  let h = `<div class="panel">
    <div class="panel-title">Registrar movimiento</div>
    <div class="fgrid">
      <div class="fg" style="min-width:300px"><label>Tipo de movimiento</label>
        <div class="radio-group" id="mv-tipo-group">
          <div class="radio-pill selected" data-tipo="Saldo inicial">Saldo inicial</div>
          <div class="radio-pill" data-tipo="Traslado en bloque">Traslado en bloque</div>
          <div class="radio-pill" data-tipo="Traslado individual">Traslado individual</div>
        </div>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="mv-fecha" value="${today()}" onchange="document.getElementById('mv-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="mv-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
    </div>
    <div class="fgrid">
      <div class="fg" id="mv-campo-origen-wrap" style="display:none"><label>Campo origen</label>
        <select id="mv-campo-origen" onchange="document.getElementById('mv-origen').innerHTML = rodeoOptionsHtml(rodeosPorCampo(this.value)); mvActualizarVisibilidadPrecio_()">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg" id="mv-origen-wrap" style="display:none"><label>Rodeo origen</label>
        <select id="mv-origen" onchange="mvActualizarVisibilidadPrecio_()">${rodeoOptionsHtml(rodeosPorCampo(campos[0]?.campo_id))}</select>
      </div>
      <div class="fg" id="mv-campo-destino-wrap"><label>Campo destino</label>
        <select id="mv-campo-destino" onchange="actualizarRodeosDestino_()">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label id="mv-destino-label">Rodeo destino</label>
        <select id="mv-destino" onchange="mostrarNuevoRodeoDestino_(); mvActualizarVisibilidadPrecio_()">${rodeoOptionsHtml(rodeosPorCampo(campos[0]?.campo_id))}
          <option value="__nuevo__">➕ Crear rodeo nuevo...</option>
        </select>
      </div>
    </div>
    <div class="fgrid" id="mv-nuevo-rodeo-wrap" style="display:none;background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:12px;margin-top:4px">
      <div style="font-weight:600;font-size:13px;margin-bottom:8px;width:100%">Nuevo rodeo destino</div>
      <div class="fg"><label>Nombre del rodeo</label><input type="text" id="mv-nr-nombre" placeholder="Ej: Vaquillonas 2026"></div>
      <div class="fg"><label>Categoría</label>
        <select id="mv-nr-categoria">
          ${[...new Set(((S.catalogs && S.catalogs.rodeos) || []).map(r => r.categoria).filter(Boolean))].sort().map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Actividad</label>
        <select id="mv-nr-actividad">
          <option value="Cría">Cría</option>
          <option value="Recría">Recría</option>
          <option value="Engorde">Terminación</option>
        </select>
      </div>
    </div>
    <div class="fgrid" style="margin-top:8px">
      <div class="fg" id="mv-caravana-wrap" style="display:none"><label>Caravana</label><input type="text" id="mv-caravana" placeholder="Ej: 982000..."></div>
      <div class="fg" id="mv-cantidad-wrap"><label>Cantidad</label><input type="number" id="mv-cantidad" placeholder="Ej: 50" min="1"></div>
      <div class="fg" id="mv-peso-wrap" style="display:none">
        <label>Peso prom. de ingreso (kg) <span class="opt">— opcional</span></label>
        <input type="number" id="mv-peso-ingreso" placeholder="Ej: 350" min="0" step="1" oninput="mvActualizarPreviewCosto_()">
      </div>
      <div class="fg" id="mv-precio-wrap" style="display:none">
        <label id="mv-precio-label">Costo de ingreso <span class="opt">— opcional</span></label>
        <div class="radio-group" id="mv-precio-modo-group" style="margin-bottom:6px">
          <div class="radio-pill selected" data-modo="cabeza">$ por cabeza</div>
          <div class="radio-pill" data-modo="kg">$ por kg</div>
        </div>
        <input type="number" id="mv-precio-cabeza" placeholder="Ej: 900000" min="0" step="1000" oninput="mvActualizarPreviewCosto_()">
        <input type="number" id="mv-precio-kg" placeholder="Ej: 2800" min="0" step="10" style="display:none" oninput="mvActualizarPreviewCosto_()">
        <div style="font-size:11px;color:var(--text3);margin-top:3px" id="mv-precio-hint">Se usa para valorizar el stock inicial de la campaña</div>
        <div id="mv-costo-preview" style="display:none;font-size:13px;font-weight:700;color:var(--green-text);margin-top:6px"></div>
      </div>
      <div class="fg" id="mv-motivo-wrap" style="display:none;min-width:300px"><label>Motivo de la salida de las vacas <span class="opt">(obligatorio)</span></label>
        <select id="mv-motivo">
          <option value="">— Elegí el motivo —</option>
          <option value="parió">Parió, y el ternero sigue vivo</option>
          <option value="parió — madre de guacho">Parió, madre de un guacho (ternero sin madre)</option>
          <option value="parió — ternero muerto">Parió, ternero muerto</option>
          <option value="posible aborto no detectado">Posible aborto no detectado / error de tacto</option>
          <option value="vacía">Vacías (nunca estuvieron preñadas)</option>
          <option value="sanidad / descarte">Sanidad / descarte (sin parir)</option>
        </select>
        <div style="font-size:11px;color:var(--text3);margin-top:3px">Si abortó y está cargado en Abortos, usá el botón de Abortos (genera este traslado solo).</div>
      </div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="mv-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="mv-save" style="margin-top:6px">Registrar movimiento</button>
  </div>`;

  // Tabs: Historial | Libro de Movimientos
  h += `<div style="display:flex;gap:0;border-bottom:2px solid var(--border);margin-bottom:16px;margin-top:8px">
    <button class="mv-tab-btn active" data-tab="historial" onclick="mvSwitchTab_('historial')" style="padding:9px 22px;border:none;background:none;font-weight:700;font-size:13.5px;color:var(--green);border-bottom:2.5px solid var(--green);margin-bottom:-2px;cursor:pointer">Historial</button>
    <button class="mv-tab-btn" data-tab="libro" onclick="mvSwitchTab_('libro')" style="padding:9px 22px;border:none;background:none;font-weight:600;font-size:13.5px;color:var(--text2);border-bottom:2.5px solid transparent;margin-bottom:-2px;cursor:pointer">📖 Libro de Movimientos</button>
  </div>

  <div id="mv-tab-historial">
    <div class="fgrid" style="margin-bottom:10px;max-width:480px">
      <div class="fg"><label>Filtrar por campo</label>
        <select id="mv-hist-filtro-campo" onchange="document.getElementById('mv-hist-filtro-rodeo').innerHTML = '<option value=\\'\\'>Todos los rodeos</option>' + rodeoOptionsHtml(rodeosConActividadPorCampo_(this.value)); renderHistorialFiltrado()">
          <option value="">Todos los campos</option>
          ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Filtrar por rodeo</label>
        <select id="mv-hist-filtro-rodeo" onchange="renderHistorialFiltrado()">
          <option value="">Todos los rodeos</option>
          ${rodeosTodosL.map(r => `<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
        </select>
      </div>
    </div>
    <button class="btn btn-secondary btn-sm" id="mv-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('movimientos', 'Movimientos', 'mv-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>
    <button class="btn btn-secondary btn-sm" onclick="window.mvBuscarIdsDuplicados_()" style="margin-bottom:10px;margin-left:8px;font-size:12px">🔍 Buscar IDs duplicados</button>
    <button class="btn btn-secondary btn-sm" onclick="window.mvBuscarPreciosTrasladoInterno_()" style="margin-bottom:10px;margin-left:8px;font-size:12px">🧹 Revisar precios en traslados internos</button>
    <div id="mv-duplicados-resultado" style="margin-bottom:10px"></div>
    <div id="mv-precios-internos-resultado" style="margin-bottom:10px"></div>
    <div id="mv-historial-tabla">${buildMovimientosHistorial_(items, S.cache.ventas || [], S.corralesVentas || [], '', '')}</div>
  </div>

  <div id="mv-tab-libro" style="display:none">
    <div class="panel" style="margin-bottom:14px;background:var(--bg2);border:1px solid var(--border)">
      <div style="font-size:13px;font-weight:600;color:var(--text2);margin-bottom:10px">Filtros del Libro</div>
      <div class="fgrid" style="max-width:680px">
        <div class="fg"><label>Rodeo</label>
          <select id="mv-libro-rodeo" onchange="renderLibroMovimientos_()">
            <option value="">Todos los rodeos</option>
            ${rodeosTodosL.map(r => `<option value="${r.rodeo_id}">${r.nombre} (${campoNombre(r.campo_id)})</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Campo</label>
          <select id="mv-libro-campo" onchange="mvLibroFiltrarCampo_(); renderLibroMovimientos_()">
            <option value="">Todos los campos</option>
            ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Fecha desde</label>
          <input type="date" id="mv-libro-desde" onchange="renderLibroMovimientos_()">
        </div>
        <div class="fg"><label>Fecha hasta</label>
          <input type="date" id="mv-libro-hasta" value="${today()}" onchange="renderLibroMovimientos_()">
        </div>
      </div>
    </div>
    <div id="mv-libro-tabla"></div>
  </div>`;

  return h;
}
function buildMovimientosHistorial_(movimientos, ventas, corralesVentas, campoId, rodeoId, soloPendientesParam) {
  let movsF = movimientos;
  if (campoId) movsF = movsF.filter(m => String(m.campo_origen_id) === String(campoId) || String(m.campo_destino_id) === String(campoId));
  if (rodeoId) movsF = movsF.filter(m => String(m.rodeo_origen_id) === String(rodeoId) || String(m.rodeo_destino_id) === String(rodeoId));

  let ventasF = ventas || [];
  if (campoId) ventasF = ventasF.filter(v => String(v.campo_id) === String(campoId));
  if (rodeoId) ventasF = ventasF.filter(v => String(v.rodeo_id) === String(rodeoId));

  // Ventas/bajas cargadas en la app de Corrales (novillos en engorde) — no tienen rodeo de Cría, así que se excluyen si hay filtro de rodeo
  const norm_ = s => String(s || '').trim().toLowerCase();
  let corralesF = corralesVentas || [];
  const nombreCampoSeleccionado = campoId ? norm_(campoNombre(campoId)) : '';
  if (rodeoId) corralesF = [];
  else if (campoId) corralesF = corralesF.filter(v => norm_(CORRAL_CAMPO_NOMBRE_[String(v.cid)]) === nombreCampoSeleccionado);

  const rodeosPorId_ = Object.fromEntries(rodeosTodos().map(r=>[String(r.rodeo_id),r]));
  // Normalizamos las 3 fuentes a una misma forma de fila, así se pueden ordenar todas juntas por cualquier columna
  let filas = [
    ...movsF.map(m => {
      const tieneCosto = (Number(m.precio_cabeza) || 0) > 0 || ((Number(m.precio_kg) || 0) > 0 && (Number(m.peso_prom_kg) || 0) > 0);
      const esEntrada = m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento' || m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual';
      // Solo marcar "sin costo" si el traslado cruza entre actividades distintas
      // (Cría→Recría, Recría→Terminación) — los traslados internos dentro de la misma
      // actividad no necesitan precio porque no afectan el Margen Bruto de ninguna actividad.
      const esCesionInterActividad = (() => {
        if (m.tipo === 'Nacimiento') return false; // v22: un nacimiento nunca "se compra", nunca necesita precio
        if (m.tipo === 'Saldo inicial') return !esAltaPorParicion_(m); // saldo inicial necesita precio, salvo que sea un nacimiento viejo (pre-v22)
        const or = rodeosPorId_[String(m.rodeo_origen_id)];
        const de = rodeosPorId_[String(m.rodeo_destino_id)];
        if (!or || !de) return false;
        return normAct_(or.actividad) !== normAct_(de.actividad);
      })();
      return {
        fecha: m.fecha || '',
        _campanaNombre: campanaNombreGenerico_(m.fecha, m.campana_id),
        tipoLabel: m.tipo, tipoClass: m.tipo === 'Saldo inicial' ? 'pill-gold' : m.tipo === 'Nacimiento' ? 'pill-green' : m.tipo === 'Traslado individual' ? 'pill-clay' : 'pill-green',
        caravana: m.caravana || '—',
        campoOrigen: m.campo_origen_id ? campoNombre(m.campo_origen_id) : '—',
        rodeoOrigen: m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—',
        campoDestino: campoNombre(m.campo_destino_id), rodeoDestino: rodeoNombre(m.rodeo_destino_id),
        cantidad: Number(m.cantidad) || 0, obs: m.observaciones || '—',
        precio_cabeza: Number(m.precio_cabeza) || 0,
        precio_kg: Number(m.precio_kg) || 0,
        peso_prom_kg: Number(m.peso_prom_kg) || 0,
        sinCosto: esEntrada && !tieneCosto && esCesionInterActividad,
        entity: 'movimientos', idCol: 'movimiento_id', id: m.movimiento_id, editable: true,
      };
    }),
    ...ventasF.map(v => ({
      fecha: v.fecha_salida || '',
      _campanaNombre: campanaNombreGenerico_(v.fecha_salida, v.campana_id),
      tipoLabel: 'Venta', tipoClass: 'pill-red',
      caravana: '—',
      campoOrigen: v.campo_id ? campoNombre(v.campo_id) : '—', rodeoOrigen: v.rodeo_id ? rodeoNombre(v.rodeo_id) : '—',
      campoDestino: '—', rodeoDestino: '—',
      cantidad: Number(v.cant_animales) || 0, obs: v.comprador ? 'Venta a ' + v.comprador : (v.observaciones || '—'),
      precio_cabeza: 0, precio_kg: 0, peso_prom_kg: 0, sinCosto: false,
      entity: 'ventas', idCol: 'venta_id', id: v.venta_id, editable: true,
    })),
    ...corralesF.map(v => {
      const esBaja = !!v.baja;
      return {
        fecha: v.fecha || '',
        _campanaNombre: '—',
        tipoLabel: (esBaja ? 'Baja' : 'Venta') + ' (Corrales)', tipoClass: esBaja ? 'pill-clay' : 'pill-red',
        caravana: '—',
        campoOrigen: CORRAL_CAMPO_NOMBRE_[String(v.cid)] || 'Sin campo asignado', rodeoOrigen: 'Corral ' + v.cid,
        campoDestino: '—', rodeoDestino: '—',
        cantidad: Number(v.cant) || 0, obs: esBaja ? 'Baja registrada en Corrales' : (v.precio ? `Venta en Corrales — $${fn(v.precio)}/kg` : 'Venta en Corrales'),
        precio_cabeza: 0, precio_kg: 0, peso_prom_kg: 0, sinCosto: false,
        entity: null, idCol: null, id: null, editable: false,
      };
    }),
  ];

  if (!filas.length) {
    return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Todavía no hay registros. Cargá el primero arriba.</div></div>';
  }

  if (!S.sort) S.sort = {};
  const sortState = S.sort.historialMov || { key: 'fecha', dir: 'desc' };
  filas = [...filas].sort((a, b) => {
    let va = a[sortState.key], vb = b[sortState.key];
    if (va == null) va = ''; if (vb == null) vb = '';
    const na = Number(va), nb = Number(vb);
    const numeric = va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb);
    const cmp = numeric ? (na - nb) : String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' });
    return sortState.dir === 'asc' ? cmp : -cmp;
  });

  const cols = [
    { key: 'fecha', label: 'Fecha' }, { key: '_campanaNombre', label: 'Campaña' }, { key: 'tipoLabel', label: 'Tipo' }, { key: 'caravana', label: 'Caravana' },
    { key: 'campoOrigen', label: 'Campo origen' }, { key: 'rodeoOrigen', label: 'Rodeo origen' },
    { key: 'campoDestino', label: 'Campo destino' }, { key: 'rodeoDestino', label: 'Rodeo destino' },
    { key: 'cantidad', label: 'Cant.' }, { key: 'peso_prom_kg', label: 'Peso (kg)' }, { key: 'costoMostrar', label: 'Costo ingreso' }, { key: 'obs', label: 'Obs.' },
  ];

  const pendientes = filas.filter(f => f.sinCosto).length;
  let h = `<div class="section-label">Historial <span class="count-badge" style="margin-left:6px">${filas.length}</span></div>`;
  if (pendientes > 0) {
    h += `<div style="display:flex;align-items:center;gap:10px;background:var(--gold-bg);border:1px solid var(--border2);border-radius:8px;padding:9px 14px;margin-bottom:10px;font-size:13px;color:var(--gold-text);font-weight:600">
      ⚠ ${pendientes} movimiento${pendientes!==1?'s':''} de entrada sin costo cargado (resaltados abajo) — tocá ✎ para completar peso y precio.
      <label style="display:flex;align-items:center;gap:5px;margin-left:auto;font-weight:500;cursor:pointer">
        <input type="checkbox" id="mv-hist-solo-pendientes" onchange="window.renderHistorialFiltrado ? window.renderHistorialFiltrado() : render()"> Ver solo pendientes
      </label>
    </div>`;
  }

  const soloPendientes = soloPendientesParam || false;
  const filasVista = soloPendientes ? filas.filter(f => f.sinCosto) : filas;

  h += `<div class="tw"><table class="dt"><thead><tr>`;
  cols.forEach(c => {
    const activo = sortState.key === c.key;
    const flecha = activo ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '';
    const claseSticky = c.key === '_campanaNombre' ? ' col-campana-sticky' : '';
    h += `<th class="sortable-th${claseSticky}" onclick="sortHistorialMov('${c.key}')" style="cursor:pointer;user-select:none" title="Ordenar por ${c.label}">${c.label}${flecha}</th>`;
  });
  h += '<th class="col-actions-sticky"></th></tr></thead><tbody>';

  filasVista.forEach(f => {
    const costoTxt = f.precio_kg > 0 && f.peso_prom_kg > 0
      ? `$ ${fn(f.precio_kg)}/kg`
      : f.precio_cabeza > 0
        ? `$ ${fn(f.precio_cabeza)}/cab.`
        : (f.sinCosto
            ? (f.tipoLabel === 'Saldo inicial'
                ? '<span style="color:var(--clay-text);font-weight:700">⚠ Sin precio de compra</span>'
                : '<span style="color:var(--gold-text);font-weight:700">⚠ Sin valorizar — usar precio del mes ✎</span>')
            : '—');
    const trStyle = f.sinCosto ? ' style="background:rgba(200,150,40,0.07)"' : '';
    h += `<tr${trStyle}>
      <td>${fd(f.fecha)}</td>
      <td class="col-campana-sticky">${f._campanaNombre.startsWith && f._campanaNombre.startsWith('⚠') ? `<span style="color:var(--clay-text)">${f._campanaNombre}</span>` : (f._campanaNombre.includes && f._campanaNombre.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${f._campanaNombre}</span>` : f._campanaNombre)}</td>
      <td><span class="pill ${f.tipoClass}">${f.tipoLabel}</span></td>
      <td>${f.caravana}</td>
      <td>${f.campoOrigen}</td>
      <td>${f.rodeoOrigen}</td>
      <td>${f.campoDestino}</td>
      <td>${f.rodeoDestino}</td>
      <td class="tc">${fn(f.cantidad)}</td>
      <td class="tc">${f.peso_prom_kg ? fn(f.peso_prom_kg) : '—'}</td>
      <td class="tr">${costoTxt}</td>
      <td>${f.obs}</td>
      <td class="col-actions-sticky">${f.editable ? `<div class="row-actions">
        <button class="icon-btn" data-edit="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Editar">✎</button>
        <button class="icon-btn danger" data-del="${f.id}" data-entity="${f.entity}" data-idcol="${f.idCol}" title="Eliminar">✕</button>
      </div>` : ''}</td>
    </tr>`;
  });
  h += '</tbody></table></div>';
  return h;
}
// Auditoría de solo lectura: busca movimiento_id repetidos en Movimientos.
// Encontrado a raíz de un caso real — al hacer clic en el ✎ de una fila se
// abría el modal de OTRA fila distinta. Causa: dos (o más) Movimientos con
// el MISMO id (ya había pasado antes, ver ids 153-156 en sesiones previas,
// por una condición de carrera al guardar dos cosas casi al mismo tiempo,
// resuelta con LockService — pero un duplicado viejo de antes de ese arreglo
// puede seguir dando vueltas). openEditModal busca "el primer registro cuyo
// id coincida" — si hay dos con el mismo id, siempre abre el primero de la
// lista, sin importar en qué fila de la tabla se haya clickeado. Esta
// auditoría no corrige nada sola (cambiar un id a mano es una operación
// delicada) — solo muestra cuáles están duplicados para poder corregirlos
// directamente en la hoja de Sheets.
// Traslados entre rodeos de la MISMA actividad (recategorización interna
// dentro de Cría, Recría o Terminación) con un precio cargado — ese precio
// no lo lee ningún cálculo del sistema (las cesiones solo miran precio
// cuando origen y destino son de actividades DISTINTAS), así que es un dato
// muerto que solo puede confundir a quien mire el registro más adelante.
// Detección de solo lectura primero; recién con la confirmación del usuario
// se ponen en 0 — nunca en automático sin que se vea la lista antes.
window.mvBuscarPreciosTrasladoInterno_ = async function() {
  const el = document.getElementById('mv-precios-internos-resultado');
  if (!el) return;
  el.innerHTML = '<p class="helper-text">Buscando...</p>';
  try {
    await loadEntity('movimientos', true);
    const movs = S.cache.movimientos || [];
    const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
    const rodeosMap = Object.fromEntries(rodeos.map(r => [String(r.rodeo_id), r]));
    const encontrados = movs.filter(m => {
      if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
      const precioCargado = (Number(m.precio_cabeza)||0) > 0 || (Number(m.precio_kg)||0) > 0;
      if (!precioCargado) return false;
      const origen = rodeosMap[String(m.rodeo_origen_id)];
      const destino = rodeosMap[String(m.rodeo_destino_id)];
      return origen && destino && normAct_(origen.actividad) === normAct_(destino.actividad);
    });
    if (!encontrados.length) {
      el.innerHTML = '<div class="helper-text" style="color:var(--green-text)">✓ No hay traslados internos con precio cargado.</div>';
      return;
    }
    let h = `<div class="panel" style="border:2px solid var(--gold,#a67c00);background:rgba(200,150,40,0.05)">
      <div class="panel-title" style="color:var(--gold-text,#92400e)">🧹 ${encontrados.length} traslado${encontrados.length>1?'s':''} interno${encontrados.length>1?'s':''} con precio cargado</div>
      <div style="font-size:12.5px;color:var(--text2);margin-bottom:12px">Origen y destino son de la misma actividad — este precio no lo usa ningún cálculo del sistema. Podés dejarlo así (es inofensivo) o ponerlo en 0 para más prolijidad.</div>
      <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo origen</th><th>Rodeo destino</th><th class="tc">Cant.</th><th class="tr">Precio cabeza</th><th class="tr">Precio kg</th><th></th></tr></thead><tbody>`;
    encontrados.forEach(m => {
      h += `<tr id="mv-pi-row-${m.movimiento_id}">
        <td>${fd(m.fecha)}</td><td>${rodeoNombre(m.rodeo_origen_id)}</td><td>${rodeoNombre(m.rodeo_destino_id)}</td>
        <td class="tc">${fn(m.cantidad)}</td>
        <td class="tr">${Number(m.precio_cabeza)>0?'$ '+fn(m.precio_cabeza):'—'}</td>
        <td class="tr">${Number(m.precio_kg)>0?'$ '+fn(m.precio_kg):'—'}</td>
        <td><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="window.mvLimpiarPrecioUno_('${m.movimiento_id}')">Poner en 0</button></td>
      </tr>`;
    });
    h += `</tbody></table></div>
      <button class="btn btn-secondary btn-sm" style="margin-top:10px" onclick="window.mvLimpiarPrecioTodos_(${JSON.stringify(encontrados.map(m=>m.movimiento_id))})">🧹 Poner los ${encontrados.length} en 0</button>
    </div>`;
    el.innerHTML = h;
  } catch (err) {
    el.innerHTML = `<div class="helper-text" style="color:var(--red-text)">Error al buscar: ${err.message}</div>`;
  }
};
window.mvLimpiarPrecioUno_ = async function(movimientoId) {
  try {
    await apiCall('update', { body: { entity: 'movimientos', id: movimientoId, data: { precio_cabeza: 0, precio_kg: 0 } } });
    invalidateCache('movimientos');
    const row = document.getElementById('mv-pi-row-' + movimientoId);
    if (row) row.remove();
    toast('Precio puesto en 0', 'ok');
  } catch (err) { toast(err.message, 'err'); }
};
window.mvLimpiarPrecioTodos_ = async function(ids) {
  if (!confirm('¿Poner en 0 el precio de ' + ids.length + ' traslados internos? Esta acción no se puede deshacer desde acá (quedaría en el Log de todos modos).')) return;
  let ok = 0, fail = 0;
  for (const id of ids) {
    try {
      await apiCall('update', { body: { entity: 'movimientos', id, data: { precio_cabeza: 0, precio_kg: 0 } } });
      ok++;
    } catch (err) { fail++; }
  }
  invalidateCache('movimientos');
  toast(`${ok} traslados actualizados${fail?', '+fail+' fallaron':''}`, fail ? 'err' : 'ok');
  await loadEntity('movimientos', true);
  window.mvBuscarPreciosTrasladoInterno_();
};
window.mvBuscarIdsDuplicados_ = async function() {
  const el = document.getElementById('mv-duplicados-resultado');
  if (!el) return;
  el.innerHTML = '<p class="helper-text">Buscando...</p>';
  try {
    // Se pide fresco (no la caché en memoria) para descartar de entrada que
    // sea un tema de datos viejos en el navegador, no una duplicación real.
    await loadEntity('movimientos', true);
    const movs = S.cache.movimientos || [];
    const porId = {};
    movs.forEach(m => {
      const id = String(m.movimiento_id);
      (porId[id] || (porId[id] = [])).push(m);
    });
    const duplicados = Object.keys(porId).filter(id => porId[id].length > 1);
    if (!duplicados.length) {
      el.innerHTML = '<div class="helper-text" style="color:var(--green-text)">✓ No se encontraron IDs duplicados en Movimientos.</div>';
      return;
    }
    let h = `<div class="panel" style="border:2px solid var(--red);background:rgba(220,50,50,0.05)">
      <div class="panel-title" style="color:var(--red-text)">⚠ ${duplicados.length} ID${duplicados.length>1?'s':''} de Movimiento duplicado${duplicados.length>1?'s':''}</div>
      <div style="font-size:12.5px;color:var(--text2);margin-bottom:12px">Esto hace que al tocar el ✎ de cualquiera de las filas con el mismo ID se abra siempre LA MISMA (la primera que encuentra el sistema), sin importar cuál clickeaste. Para corregirlo: en la hoja "Movimientos" de Sheets, buscá uno de los dos IDs repetidos (columna A) y cambialo por un número que no esté usado por ningún otro Movimiento — no hace falta tocar nada más de esa fila, ningún otro lugar del sistema apunta al movimiento_id.</div>`;
    duplicados.forEach(id => {
      h += `<div style="margin:10px 0 4px;font-weight:700">ID ${id} — aparece ${porId[id].length} veces</div>
        <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Tipo</th><th>Rodeo origen</th><th>Rodeo destino</th><th class="tc">Cant.</th><th>Obs.</th></tr></thead><tbody>`;
      porId[id].forEach(m => {
        h += `<tr><td>${fd(m.fecha)}</td><td>${m.tipo||'—'}</td><td>${m.rodeo_origen_id?rodeoNombre(m.rodeo_origen_id):'—'}</td><td>${m.rodeo_destino_id?rodeoNombre(m.rodeo_destino_id):'—'}</td><td class="tc">${fn(m.cantidad)}</td><td>${m.observaciones||'—'}</td></tr>`;
      });
      h += `</tbody></table></div>`;
    });
    h += `</div>`;
    el.innerHTML = h;
  } catch (err) {
    el.innerHTML = `<div class="helper-text" style="color:var(--red-text)">Error al buscar: ${err.message}</div>`;
  }
};
window.sortHistorialMov = function(key) {
  if (!S.sort) S.sort = {};
  const current = S.sort.historialMov;
  if (current && current.key === key) {
    current.dir = current.dir === 'asc' ? 'desc' : 'asc';
  } else {
    S.sort.historialMov = { key, dir: 'asc' };
  }
  window.renderHistorialFiltrado ? window.renderHistorialFiltrado() : render();
};
window.renderHistorialFiltrado = function() {
  const campoId = document.getElementById('mv-hist-filtro-campo')?.value || '';
  const rodeoId = document.getElementById('mv-hist-filtro-rodeo')?.value || '';
  // Leer el estado del checkbox ANTES de reemplazar el HTML — al reconstruir innerHTML
  // el checkbox se destruye y recrea desmarcado, así que hay que capturarlo primero.
  const soloPendientes = document.getElementById('mv-hist-solo-pendientes')?.checked || false;
  const el = document.getElementById('mv-historial-tabla');
  if (el) {
    el.innerHTML = buildMovimientosHistorial_(S.cache.movimientos || [], S.cache.ventas || [], S.corralesVentas || [], campoId, rodeoId, soloPendientes);
    // Restaurar el estado del checkbox después de reconstruir el HTML
    const cb = document.getElementById('mv-hist-solo-pendientes');
    if (cb) cb.checked = soloPendientes;
    attachTableDeleteEvents('movimientos', 'movimiento_id');
    attachTableDeleteEvents('ventas', 'venta_id');
  }
};
// ─── TABS MOVIMIENTOS ───────────────────────────────────────
window.mvSwitchTab_ = function(tab) {
  document.getElementById('mv-tab-historial').style.display = tab === 'historial' ? '' : 'none';
  document.getElementById('mv-tab-libro').style.display    = tab === 'libro'     ? '' : 'none';
  document.querySelectorAll('.mv-tab-btn').forEach(function(b) {
    const active = b.dataset.tab === tab;
    b.style.fontWeight  = active ? '700' : '600';
    b.style.color       = active ? 'var(--green)' : 'var(--text2)';
    b.style.borderBottom= active ? '2.5px solid var(--green)' : '2.5px solid transparent';
  });
  if (tab === 'libro') renderLibroMovimientos_();
};

window.mvLibroFiltrarCampo_ = function() {
  const campoId = document.getElementById('mv-libro-campo')?.value || '';
  const sel = document.getElementById('mv-libro-rodeo');
  if (!sel) return;
  const lista = campoId ? rodeosConActividadPorCampo_(campoId) : rodeosTodosConActividad_();
  const campos_ = (S.catalogs && S.catalogs.campos) || [];
  sel.innerHTML = '<option value="">Todos los rodeos</option>' +
    lista.map(function(r){ return '<option value="'+r.rodeo_id+'">'+r.nombre+' ('+campoNombre(r.campo_id)+')</option>'; }).join('');
};

window.renderLibroMovimientos_ = function() {
  const rodeoId = document.getElementById('mv-libro-rodeo')?.value || '';
  const campoId = document.getElementById('mv-libro-campo')?.value || '';
  const desde   = document.getElementById('mv-libro-desde')?.value || '';
  const hasta   = document.getElementById('mv-libro-hasta')?.value || '';
  const el = document.getElementById('mv-libro-tabla');
  if (el) el.innerHTML = buildLibroMovimientos_(rodeoId, campoId, desde, hasta);
};

function buildLibroMovimientos_(rodeoId, campoId, desde, hasta) {
  const movs   = S.cache.movimientos || [];
  const ventas = S.cache.ventas      || [];
  const pariciones = S.cache.pariciones || [];
  const mortandad  = S.cache.mortandad  || [];
  const destetes   = S.cache.destetes   || [];

  // Helper: el campo de un rodeo SIEMPRE se toma del catálogo (fuente de verdad).
  // El campo_id suelto guardado en cada registro (venta, movimiento, etc.) puede estar
  // desincronizado por errores de carga — por eso no se usa como prioridad, solo como fallback
  // si el rodeo no está en catálogo (rodeo eliminado, por ejemplo).
  function campoDe_(rodeoCatId, campoMovId) {
    const cat = (S.catalogs && S.catalogs.rodeos || []).find(function(r){ return String(r.rodeo_id) === String(rodeoCatId); });
    if (cat && cat.campo_id) return cat.campo_id;
    return campoMovId || null;
  }

  // Construir líneas unificadas
  var lineas = [];

  // Saldos iniciales → siempre son ENTRADA al rodeo destino
  movs.forEach(function(m) {
    if (m.tipo === 'Saldo inicial') {
      lineas.push({
        fecha: m.fecha || '',
        tipo: 'Saldo inicial',
        pill: 'pill-gold',
        desc: 'Saldo inicial',
        rodeo: m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
        campo: campoNombre(campoDe_(m.rodeo_destino_id, m.campo_destino_id)),
        rodeo_id: m.rodeo_destino_id,
        campo_id: campoDe_(m.rodeo_destino_id, m.campo_destino_id),
        entrada: Number(m.cantidad) || 0,
        salida: 0,
        obs: m.observaciones || '',
      });
    } else if (m.tipo === 'Nacimiento') {
      // v22: mismo tratamiento que Saldo inicial (entrada al rodeo destino),
      // con su propia etiqueta — antes esto llegaba acá como 'Saldo inicial'
      // con el tag [pid:...] en observaciones; ahora es su propio tipo.
      lineas.push({
        fecha: m.fecha || '',
        tipo: 'Nacimiento',
        pill: 'pill-green',
        desc: 'Nacimiento',
        rodeo: m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
        campo: campoNombre(campoDe_(m.rodeo_destino_id, m.campo_destino_id)),
        rodeo_id: m.rodeo_destino_id,
        campo_id: campoDe_(m.rodeo_destino_id, m.campo_destino_id),
        entrada: Number(m.cantidad) || 0,
        salida: 0,
        obs: m.observaciones || '',
      });
    } else if (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') {
      const campoOrigenId  = campoDe_(m.rodeo_origen_id,  m.campo_origen_id);
      const campoDestinoId = campoDe_(m.rodeo_destino_id, m.campo_destino_id);
      // Línea de SALIDA para el origen
      lineas.push({
        fecha: m.fecha || '',
        tipo: m.tipo,
        pill: 'pill-clay',
        desc: 'Traslado → ' + (m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—'),
        rodeo: m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—',
        campo: campoOrigenId ? campoNombre(campoOrigenId) : '—',
        rodeo_id: m.rodeo_origen_id,
        campo_id: campoOrigenId,
        entrada: 0,
        salida: Number(m.cantidad) || 0,
        obs: m.observaciones || '',
      });
      // Línea de ENTRADA para el destino
      lineas.push({
        fecha: m.fecha || '',
        tipo: m.tipo,
        pill: 'pill-green',
        desc: 'Traslado ← ' + (m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—'),
        rodeo: m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
        campo: campoDestinoId ? campoNombre(campoDestinoId) : '—',
        rodeo_id: m.rodeo_destino_id,
        campo_id: campoDestinoId,
        entrada: Number(m.cantidad) || 0,
        salida: 0,
        obs: m.observaciones || '',
      });
    }
  });

  ventas.forEach(function(v) {
    lineas.push({
      fecha: v.fecha_salida || '',
      tipo: 'Venta',
      pill: 'pill-red',
      desc: v.comprador ? 'Venta a ' + v.comprador : 'Venta',
      rodeo: v.rodeo_id ? rodeoNombre(v.rodeo_id) : '—',
      campo: campoNombre(campoDe_(v.rodeo_id, v.campo_id)),
      rodeo_id: v.rodeo_id,
      campo_id: campoDe_(v.rodeo_id, v.campo_id),
      entrada: 0,
      salida: Number(v.cant_animales) || 0,
      obs: v.observaciones || '',
    });
  });

  pariciones.forEach(function(p) {
    if (!p.nacidos_vivos) return;
    // OJO — bug encontrado por el usuario: esta línea usaba p.rodeo_id (el
    // rodeo de la MADRE, ej. "Vacas Rodeo 1") como si los terneros hubieran
    // entrado ahí — pero físicamente entran al rodeo de TERNEROS. Encima, el
    // Saldo inicial real (creado automáticamente por el backend al registrar
    // la parición, tag [pid:<id>]) YA aparece correctamente en el rodeo de
    // terneros más abajo (bloque de movs.forEach) — así que esta línea
    // duplicaba el ingreso Y lo mostraba en el rodeo equivocado. Ahora: si ya
    // existe el Movimiento real vinculado, no se agrega nada acá (ya está
    // cubierto); solo se muestra esta línea de respaldo para pariciones viejas
    // sin ese movimiento (cargadas antes de que existiera la automatización),
    // y en ese caso apuntando al rodeo de TERNEROS correcto, no al de la madre.
    var rodeoMadre = (S.catalogs && S.catalogs.rodeos || []).find(function(r){ return String(r.rodeo_id) === String(p.rodeo_id); });
    var nombreTerneros = rodeoMadre ? ('Terneros (' + rodeoMadre.nombre + ')') : null;
    var rodeoTerneros = (nombreTerneros && rodeoMadre) ? (S.catalogs && S.catalogs.rodeos || []).find(function(r){ return r.nombre === nombreTerneros && String(r.campo_id) === String(rodeoMadre.campo_id); }) : null;
    var ternRodeoId = rodeoTerneros ? rodeoTerneros.rodeo_id : p.rodeo_id;
    var tieneMovReal = movs.some(function(m){
      if (m.tipo !== 'Saldo inicial' && m.tipo !== 'Nacimiento') return false;
      // Coincidencia por tag (caso normal, pariciones cargadas con la
      // automatización ya activa).
      if (String(m.observaciones||'').indexOf('[pid:'+p.paricion_id+']') !== -1) return true;
      // Sin tag: puede ser un Saldo inicial viejo cargado antes de que existiera
      // el tag — se considera "ya cubierto" si coincide en rodeo de terneros,
      // fecha y cantidad exacta con esta parición. Evita duplicar el ingreso
      // (antes esto generaba una segunda línea "sin Movimiento vinculado" para
      // nacimientos que en realidad SÍ tenían su Saldo inicial, solo que sin tag).
      if (rodeoTerneros && String(m.rodeo_destino_id) === String(rodeoTerneros.rodeo_id) &&
          String(m.fecha) === String(p.fecha) && Number(m.cantidad) === Number(p.nacidos_vivos)) return true;
      return false;
    });
    if (tieneMovReal) return;
    // Si no se encuentra el rodeo de terneros correspondiente, NO hay que
    // sumarle esta entrada a la madre (eso era el bug original que ya
    // habíamos corregido antes — no queremos reintroducirlo por la puerta de
    // atrás). Se muestra igual, para que quede visible que hay algo para
    // revisar, pero con entrada:0 — no afecta el saldo de NINGÚN rodeo hasta
    // que se identifique bien a dónde corresponden estos nacimientos.
    lineas.push({
      fecha: p.fecha || '',
      tipo: 'Parición',
      pill: 'pill-gold',
      desc: rodeoTerneros ? 'Nacimientos (sin Movimiento vinculado — revisar)' : 'Nacimientos — rodeo de terneros no encontrado, revisar manualmente',
      rodeo: rodeoTerneros ? rodeoNombre(ternRodeoId) : ('Terneros (' + (rodeoMadre?rodeoMadre.nombre:'?') + ') — no encontrado'),
      campo: campoNombre(campoDe_(ternRodeoId, p.campo_id || null)),
      rodeo_id: rodeoTerneros ? ternRodeoId : null,
      campo_id: campoDe_(ternRodeoId, p.campo_id || null),
      entrada: rodeoTerneros ? (Number(p.nacidos_vivos) || 0) : 0,
      salida: 0,
      obs: rodeoTerneros ? '' : `${p.nacidos_vivos||0} nacidos vivos sin rodeo de destino identificado`,
    });
  });

  mortandad.forEach(function(m) {
    // Nacido muerto (parto) queda registrado en Mortandad bajo el rodeo de la
    // MADRE (el ternero nunca llegó a tener su propio rodeo) — pero no le
    // resta ninguna cabeza a la madre, que sigue viva. Se muestra igual para
    // que quede el registro visible en el libro, pero sin afectar el saldo.
    var esNacidoMuerto = esMortandadPorParicion_(m);
    lineas.push({
      fecha: m.fecha || '',
      tipo: 'Mortandad',
      pill: 'pill-clay',
      desc: esNacidoMuerto ? 'Nacido muerto (no resta al rodeo madre)' : 'Mortandad',
      rodeo: m.rodeo_id ? rodeoNombre(m.rodeo_id) : '—',
      campo: campoNombre(campoDe_(m.rodeo_id, m.campo_id || null)),
      rodeo_id: m.rodeo_id,
      campo_id: campoDe_(m.rodeo_id, m.campo_id || null),
      entrada: 0,
      salida: esNacidoMuerto ? 0 : (Number(m.cantidad) || 0),
      obs: m.observacion || m.observaciones || '',
    });
  });

  destetes.forEach(function(d) {
    lineas.push({
      fecha: d.fecha || '',
      tipo: 'Destete',
      pill: 'pill-clay',
      desc: 'Destete',
      rodeo: d.rodeo_id ? rodeoNombre(d.rodeo_id) : '—',
      campo: campoNombre(campoDe_(d.rodeo_id, d.campo_id || null)),
      rodeo_id: d.rodeo_id,
      campo_id: campoDe_(d.rodeo_id, d.campo_id || null),
      entrada: 0,
      salida: Number(d.cantidad) || 0,
      obs: '',
    });
  });

  // Filtrar
  if (rodeoId) lineas = lineas.filter(function(l){ return String(l.rodeo_id) === String(rodeoId); });
  else if (campoId) lineas = lineas.filter(function(l){ return String(l.campo_id) === String(campoId); });
  if (desde) lineas = lineas.filter(function(l){ return l.fecha >= desde; });
  if (hasta) lineas = lineas.filter(function(l){ return l.fecha <= hasta; });

  // Ordenar cronológico
  lineas.sort(function(a,b){ return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; });

  if (!lineas.length) {
    return '<div class="empty-state"><span class="ico">📖</span><div class="msg">Sin movimientos para los filtros seleccionados.</div></div>';
  }

  // Calcular saldo acumulado
  var saldo = 0;
  var totEntradas = 0, totSalidas = 0;
  var filas = lineas.map(function(l) {
    saldo += l.entrada - l.salida;
    totEntradas += l.entrada;
    totSalidas  += l.salida;
    return Object.assign({}, l, { saldo: saldo });
  });

  var rodeoLabel = rodeoId ? rodeoNombre(rodeoId) : (campoId ? campoNombre(campoId) : 'Todos los rodeos');
  var resumen = `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
    <div style="background:var(--green-bg);color:var(--green-text);border-radius:9px;padding:8px 16px;font-size:14px;font-weight:700">
      Entradas: ${fn(totEntradas)}
    </div>
    <div style="background:var(--red-bg);color:var(--red-text);border-radius:9px;padding:8px 16px;font-size:14px;font-weight:700">
      Salidas: ${fn(totSalidas)}
    </div>
    <div style="background:var(--gold-bg);color:var(--gold-text);border-radius:9px;padding:8px 16px;font-size:14px;font-weight:700">
      Saldo final: ${fn(saldo)}
    </div>
  </div>`;

  var h = `<div class="section-label">📖 Libro — ${rodeoLabel} <span class="count-badge" style="margin-left:6px">${filas.length}</span></div>
  ${resumen}
  <div class="tw"><table class="dt"><thead><tr>
    <th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Rodeo</th><th>Campo</th>
    <th class="tc" style="color:var(--green-text)">Entradas</th>
    <th class="tc" style="color:var(--red-text)">Salidas</th>
    <th class="tc" style="font-weight:700">Saldo</th>
    <th>Obs.</th>
  </tr></thead><tbody>`;

  filas.forEach(function(f) {
    var saldoColor = f.saldo < 0 ? 'var(--red-text)' : f.saldo === 0 ? 'var(--text3)' : 'var(--green-text)';
    h += `<tr>
      <td>${fd(f.fecha)}</td>
      <td><span class="pill ${f.pill}">${f.tipo}</span></td>
      <td>${f.desc}</td>
      <td><strong>${f.rodeo}</strong></td>
      <td style="color:var(--text2)">${f.campo}</td>
      <td class="tc" style="color:var(--green-text)">${f.entrada ? '<strong>+'+fn(f.entrada)+'</strong>' : ''}</td>
      <td class="tc" style="color:var(--red-text)">${f.salida ? '<strong>−'+fn(f.salida)+'</strong>' : ''}</td>
      <td class="tc" style="font-weight:700;color:${saldoColor}">${fn(f.saldo)}</td>
      <td style="color:var(--text2);font-size:12px">${f.obs || ''}</td>
    </tr>`;
  });

  h += '</tbody></table></div>';
  return h;
}

async function loadStock() {
  S.stock = await apiCall('stock');
}
async function loadStockProductos() {
  S.stockProductos = await apiCall('stockProductos');
}
async function loadCorralesStock() {
  // Corrales ya no existe — la cotización se trae directo de dolarapi.com
  S.corralesStock = {};
  S.corralesVentas = [];
  await loadTipoCambio();
}

async function loadTipoCambio() {
  // Si ya tenemos cotización de hoy, no volvemos a buscar
  const hoy = today();
  const yaHoy = (S.corralesTipoCambio || []).find(t => t.fecha === hoy);
  if (yaHoy) return;
  try {
    const res = await fetch('https://dolarapi.com/v1/dolares/oficial', { cache: 'no-store' });
    if (!res.ok) throw new Error('Sin respuesta');
    const data = await res.json();
    const valor = data.venta || data.promedio || null;
    if (!valor) throw new Error('Sin valor');
    // Agregamos la cotización de hoy a la lista (mantenemos historial para cálculos anteriores)
    const lista = (S.corralesTipoCambio || []).filter(t => t.fecha !== hoy);
    lista.push({ fecha: hoy, valor: Number(valor) });
    S.corralesTipoCambio = lista;
  } catch (err) {
    // Si falla, dejamos lo que había (puede haber cotizaciones anteriores)
    if (!S.corralesTipoCambio) S.corralesTipoCambio = [];
  }
}
// Busca la cotización BNA vigente a una fecha (la última cargada en Corrales con fecha <= fecha dada)
function tipoCambioVigente_(fecha) {
  // Unificar: Sheets (catalogs.tipo_cambio) + corralesStock
  const deCatalogs = (S.catalogs && S.catalogs.tipo_cambio || []).map(t => ({ fecha: t.fecha, valor: Number(t.valor) }));
  const deCorral   = (S.corralesTipoCambio || []);
  // Merge, Sheets tiene prioridad
  const todas = [...deCatalogs];
  deCorral.forEach(t => { if (!todas.find(x => x.fecha === t.fecha)) todas.push(t); });
  const validas = todas.filter(t => t.fecha && Number(t.valor) > 0).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (!validas.length) return null;
  const anteriores = validas.filter(t => String(t.fecha) <= String(fecha));
  if (anteriores.length) return anteriores[anteriores.length - 1];
  // OJO: antes, si la fecha pedida era ANTERIOR a la primera cotización cargada
  // en el sistema (típico de un Saldo inicial viejo, o de sueldos de hace mucho),
  // esto devolvía null — y convertirAMoneda_() ante eso devolvía el importe SIN
  // CONVERTIR (pesos crudos), pero la pantalla igual lo mostraba con la etiqueta
  // "U$D", como si esos pesos fueran dólares. Resultado: "Stock inicial" y
  // "Sueldos" mostraban números astronómicos e inconsistentes con el resto del
  // reporte (Ventas, Cesiones sí convertían bien porque son más recientes).
  // Ahora, si no hay ninguna cotización tan atrás, se usa la más antigua
  // disponible como mejor aproximación — sigue sin ser perfecto, pero nunca deja
  // pesos crudos disfrazados de dólares.
  return validas[0];
}
// Mapeo de cada corral al campo donde está físicamente ubicado.
// Si se agrega un corral nuevo, avisar para sumarlo acá.
const CORRAL_CAMPO_NOMBRE_ = { '1': 'El Cencerro', '2': 'El Misterio', '3': 'El Misterio' };

function corralesStockPorCampoNombre_() {
  const out = {};
  if (S.corralesStock && typeof S.corralesStock === 'object') {
    Object.entries(S.corralesStock).forEach(([cid, stock]) => {
      const campo = CORRAL_CAMPO_NOMBRE_[cid] || 'Corral sin campo asignado';
      out[campo] = (out[campo] || 0) + stock;
    });
  }
  return out;
}
window.actualizarRodeosDestino_ = function() {
  const campoId = document.getElementById('mv-campo-destino')?.value;
  const sel = document.getElementById('mv-destino');
  if (!sel) return;
  sel.innerHTML = rodeoOptionsHtml(rodeosPorCampo(campoId)) + '<option value="__nuevo__">➕ Crear rodeo nuevo...</option>';
  mostrarNuevoRodeoDestino_();
};

window.mostrarNuevoRodeoDestino_ = function() {
  const val = document.getElementById('mv-destino')?.value;
  const wrap = document.getElementById('mv-nuevo-rodeo-wrap');
  if (wrap) wrap.style.display = val === '__nuevo__' ? 'flex' : 'none';
  mvActualizarVisibilidadPrecio_();
};

// Traslado entre dos rodeos de la MISMA actividad (ej. Recría→Recría, como
// una reclasificación interna de categoría) no debería llevar precio/costo
// — esos animales ya tenían su valor desde que entraron a esa actividad, y
// cargar un precio acá registra un costo de ingreso que nunca existió. El
// campo de precio/costo solo tiene sentido cuando el traslado cruza de una
// actividad a otra (Cría↔Recría, Recría↔Terminación) — eso sí es una cesión
// real con valor. El peso de ingreso, en cambio, se deja visible siempre:
// no genera ningún costo fantasma, y sirve como respaldo para valorizar más
// adelante si ese rodeo todavía no tiene pesada propia (ver
// pesoIngresoRodeoAFecha_), sea traslado interno o cesión entre actividades.
// v241: cuando salen VACAS de un rodeo de cría hacia un destino que no es de vacas (Venta, descarte…), hay que
// decir el motivo con una lista — así la cuenta de Estado de Vientres no tiene que adivinar leyendo texto libre.
window.mvActualizarMotivo_ = function() {
  const wrap = document.getElementById('mv-motivo-wrap'); if (!wrap) return;
  const tipoSel = document.querySelector('#mv-tipo-group .selected');
  const tipo = tipoSel ? tipoSel.dataset.tipo : 'Saldo inicial';
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const o = rodeos.find(r => String(r.rodeo_id) === String(document.getElementById('mv-origen')?.value));
  const d = rodeos.find(r => String(r.rodeo_id) === String(document.getElementById('mv-destino')?.value));
  const esVaca = (r) => r && ['vaca','vaquillona'].includes(String(r.categoria||'').toLowerCase());
  const mostrar = tipo !== 'Saldo inicial' && esVaca(o) && !esVaca(d);
  wrap.style.display = mostrar ? '' : 'none';
  if (!mostrar) { const sel = document.getElementById('mv-motivo'); if (sel) sel.value = ''; }
};
window.mvActualizarVisibilidadPrecio_ = function() {
  window.mvActualizarMotivo_();
  const precioWrap = document.getElementById('mv-precio-wrap');
  if (!precioWrap) return;
  const tipoSel = document.querySelector('#mv-tipo-group .selected');
  const tipo = tipoSel ? tipoSel.dataset.tipo : 'Saldo inicial';
  if (tipo === 'Saldo inicial') {
    // Saldo inicial no tiene "origen" — es un alta real, el precio siempre
    // tiene sentido acá (es el costo con el que entró ese stock al sistema).
    precioWrap.style.display = 'flex';
    return;
  }
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const origenId = document.getElementById('mv-origen')?.value;
  const destinoId = document.getElementById('mv-destino')?.value;
  const origen = rodeos.find(r => String(r.rodeo_id) === String(origenId));
  const destino = rodeos.find(r => String(r.rodeo_id) === String(destinoId));
  const mismaActividad = origen && destino && destinoId !== '__nuevo__' && normAct_(origen.actividad) === normAct_(destino.actividad);
  precioWrap.style.display = mismaActividad ? 'none' : 'flex';
  if (mismaActividad) {
    // Limpiar cualquier valor que haya quedado cargado antes de cambiar de
    // rodeo, para no guardar un precio de un traslado que ya no corresponde.
    const cabezaInput = document.getElementById('mv-precio-cabeza');
    const kgInput = document.getElementById('mv-precio-kg');
    if (cabezaInput) cabezaInput.value = '';
    if (kgInput) kgInput.value = '';
    const preview = document.getElementById('mv-costo-preview');
    if (preview) preview.style.display = 'none';
  }
};

function attachMovimientosEvents() {
  // Pre-cargar entidades para el Libro de Movimientos
  const entidadesLibro = ['pariciones', 'mortandad', 'destetes', 'ventas'];
  entidadesLibro.forEach(function(e) {
    if (!S.cache[e] || !S.cache[e].length) loadEntity(e, true).catch(function(){});
  });

  function applyTipoUI(tipo) {
    const esSaldoInicial = tipo === 'Saldo inicial';
    const esIndividual = tipo === 'Traslado individual';
    const esBloque = tipo === 'Traslado en bloque';
    document.getElementById('mv-campo-origen-wrap').style.display = (esIndividual || esBloque) ? 'flex' : 'none';
    document.getElementById('mv-origen-wrap').style.display = (esIndividual || esBloque) ? 'flex' : 'none';
    document.getElementById('mv-caravana-wrap').style.display = esIndividual ? 'flex' : 'none';
    document.getElementById('mv-cantidad-wrap').style.display = esIndividual ? 'none' : 'flex';
    // El precio se muestra para Saldo inicial siempre, y para Traslados solo
    // cuando origen y destino son de ACTIVIDADES DISTINTAS (cesión real entre
    // Cría/Recría/Terminación) — un traslado dentro de la misma actividad no
    // debería cargar costo, esos animales ya tenían valor desde antes.
    document.getElementById('mv-peso-wrap').style.display = 'flex';
    mvActualizarVisibilidadPrecio_();
    document.getElementById('mv-precio-label').innerHTML = esSaldoInicial
      ? 'Costo de ingreso <span class="opt">— opcional</span>'
      : 'Costo de ingreso <span class="opt">— opcional, solo si este traslado representa una compra</span>';
    document.getElementById('mv-precio-hint').textContent = esSaldoInicial
      ? 'Se usa para valorizar el stock inicial de la campaña'
      : 'Completalo solo si este traslado representa un ingreso de costo. Si los animales ya tenían costo en el rodeo de origen, dejalo vacío.';
    document.getElementById('mv-destino-label').textContent = esSaldoInicial ? 'Rodeo' : 'Rodeo destino';
  }
  document.querySelectorAll('#mv-precio-modo-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#mv-precio-modo-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
    const esKg = p.dataset.modo === 'kg';
    document.getElementById('mv-precio-cabeza').style.display = esKg ? 'none' : '';
    document.getElementById('mv-precio-kg').style.display = esKg ? '' : 'none';
    mvActualizarPreviewCosto_();
  });
  window.mvActualizarPreviewCosto_ = function() {
    const cant = Number(document.getElementById('mv-cantidad')?.value) || 0;
    const peso = Number(document.getElementById('mv-peso-ingreso')?.value) || 0;
    const modo = document.querySelector('#mv-precio-modo-group .selected')?.dataset.modo || 'cabeza';
    const preview = document.getElementById('mv-costo-preview');
    if (!preview) return;
    let total = 0;
    if (modo === 'kg') {
      const pKg = Number(document.getElementById('mv-precio-kg')?.value) || 0;
      total = cant * peso * pKg;
    } else {
      const pCab = Number(document.getElementById('mv-precio-cabeza')?.value) || 0;
      total = cant * pCab;
    }
    if (total > 0) { preview.style.display = 'block'; preview.textContent = '💰 Costo total estimado: $ ' + fn(total); }
    else preview.style.display = 'none';
  };
  document.querySelectorAll('#mv-tipo-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#mv-tipo-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
    applyTipoUI(p.dataset.tipo);
    window.mvActualizarMotivo_();
  });
  const save = document.getElementById('mv-save');
  if (save) save.onclick = async () => {
    const tipo = document.querySelector('#mv-tipo-group .selected').dataset.tipo;
    const esIndividual = tipo === 'Traslado individual';
    const esSaldoInicial = tipo === 'Saldo inicial';
    let rodeoDestinoId = document.getElementById('mv-destino').value;
    const campoDest = document.getElementById('mv-campo-destino').value;

    // Si eligió "crear rodeo nuevo", crearlo primero
    if (rodeoDestinoId === '__nuevo__') {
      const nombre = document.getElementById('mv-nr-nombre').value.trim();
      const categoria = document.getElementById('mv-nr-categoria').value;
      // OJO: antes esto se adivinaba mirando la actividad de "el primer rodeo que
      // aparezca" en el mismo campo — pero un campo puede tener rodeos de más de
      // una actividad a la vez (ej. Recría y Terminación conviviendo en el mismo
      // campo), y adivinar mal creaba un rodeo con la actividad equivocada, sin
      // ningún aviso. Ahora se elige explícitamente en el formulario.
      const actividad = document.getElementById('mv-nr-actividad')?.value || 'Cría';
      if (!nombre) { toast('Escribí el nombre del rodeo nuevo.', 'err'); return; }
      try {
        const resp = await apiCall('create', { body: { entity: 'rodeos', data: {
          nombre, campo_id: campoDest, categoria, activo: true, actividad,
        }}});
        await loadCatalogs();
        await loadStock();
        const nuevos = (S.catalogs && S.catalogs.rodeos) || [];
        const creado = nuevos.find(r => r.nombre === nombre && String(r.campo_id) === String(campoDest));
        if (!creado) { toast('Error al crear el rodeo.', 'err'); return; }
        rodeoDestinoId = String(creado.rodeo_id);
        toast('Rodeo "' + nombre + '" creado.', 'ok');
      } catch (err) { toast('Error al crear rodeo: ' + err.message, 'err'); return; }
    }

    const modoPrecio = document.querySelector('#mv-precio-modo-group .selected')?.dataset.modo || 'cabeza';
    const data = {
      tipo,
      caravana: esIndividual ? document.getElementById('mv-caravana').value.trim() : '',
      fecha: document.getElementById('mv-fecha').value,
      campo_origen_id: !esSaldoInicial ? document.getElementById('mv-campo-origen').value : '',
      campo_destino_id: campoDest,
      rodeo_origen_id: !esSaldoInicial ? document.getElementById('mv-origen').value : '',
      rodeo_destino_id: rodeoDestinoId,
      cantidad: esIndividual ? 1 : (Number(document.getElementById('mv-cantidad').value) || 0),
      peso_prom_kg: Number(document.getElementById('mv-peso-ingreso').value) || 0,
      precio_cabeza: modoPrecio === 'cabeza' ? (Number(document.getElementById('mv-precio-cabeza').value) || 0) : 0,
      precio_kg: modoPrecio === 'kg' ? (Number(document.getElementById('mv-precio-kg').value) || 0) : 0,
      observaciones: document.getElementById('mv-obs').value.trim(),
      campana_id: document.getElementById('mv-campana-id')?.value || '',
    };
    {
      const motivoWrap = document.getElementById('mv-motivo-wrap');
      const motivo = document.getElementById('mv-motivo')?.value || '';
      if (motivoWrap && motivoWrap.style.display !== 'none') {
        if (!motivo) { toast('Elegí el motivo de la salida de las vacas.', 'err'); return; }
        data.observaciones = motivo + (data.observaciones ? ' — ' + data.observaciones : '');
      }
    }
    if (!data.fecha || !data.rodeo_destino_id) { toast('Completá fecha y rodeo destino.', 'err'); return; }
    if (esIndividual && !data.caravana) { toast('Ingresá la caravana del animal.', 'err'); return; }
    if (!esIndividual && !data.cantidad) { toast('Ingresá la cantidad.', 'err'); return; }
    if (!esSaldoInicial && data.rodeo_origen_id === data.rodeo_destino_id) { toast('El rodeo de origen y destino no pueden ser el mismo.', 'err'); return; }
    // Validación de coherencia campo-rodeo (solo para rodeos existentes, el nuevo ya fue validado arriba)
    if (!esSaldoInicial) {
      const rodeoOrigObj = rodeosTodos().find(r => String(r.rodeo_id) === String(data.rodeo_origen_id));
      if (!rodeoOrigObj || String(rodeoOrigObj.campo_id) !== String(data.campo_origen_id)) {
        toast('El rodeo origen no corresponde al campo elegido. Volvé a seleccionar el campo y esperá que se actualice la lista de rodeos.', 'err');
        return;
      }
    }
    save.disabled = true;
    try {
      // v342 -- un solo viaje: graba y trae movimientos y stock
      if (await crearEnLote_('movimientos', data, ['movimientos', 'stock'])) { toast('Movimiento registrado', 'ok'); render(); return; }
      await apiCall('create', { body: { entity: 'movimientos', data } });
      invalidateCache('movimientos');
      toast('Movimiento registrado', 'ok');
      await loadEntity('movimientos', true);
      S.stock = null;
      await loadStock();
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('movimientos', 'movimiento_id');
  attachTableDeleteEvents('ventas', 'venta_id');
  // Inicializar la UI según el tipo por defecto (Saldo inicial) — antes no se
  // llamaba nunca al cargar la pantalla por primera vez, solo al hacer click
  // en un tipo, así que el campo de precio podía quedar mal mostrado hasta
  // que el usuario tocara algo.
  applyTipoUI('Saldo inicial');
}
