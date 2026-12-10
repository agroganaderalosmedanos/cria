

// ── Precios de valorización por actividad (localStorage) ──────────────
// Retorna los precios vigentes a una fecha dada (YYYY-MM-DD o YYYY-MM)
// Si no se pasa fecha, usa el registro más reciente
function preciosValGet_(fecha) {
  const lista = ((S.catalogs && S.catalogs.precios_valorizacion) || [])
    .filter(p => p.fecha)
    .sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!lista.length) return {};
  let row;
  if (fecha) {
    const f = String(fecha).slice(0,7);
    row = lista.find(p => String(p.fecha).slice(0,7) <= f) || lista[0];
  } else {
    row = lista[0];
  }
  return {
    vaca:                  Number(row.vaca)                  || 0,
    toro:                  Number(row.toro)                  || 0,
    torito:                Number(row.torito)                || 0,
    ternero:               Number(row.ternero)               || 0,
    ternera:               Number(row.ternera)               || 0,
    vaquillona:            Number(row.vaquillona)            || 0,
    vaquillona_venta:      Number(row.vaquillona_venta)      || 0,
    novillito:             Number(row.novillito)             || 0,
    novillo:               Number(row.novillo)               || 0,
    vaca_venta:            Number(row.vaca_venta)            || 0,
    ternero_cab:           Number(row.ternero_cab)           || 0,
    ternera_cab:           Number(row.ternera_cab)           || 0,
    vaquillona_cab:        Number(row.vaquillona_cab)        || 0,
    vaquillona_venta_cab:  Number(row.vaquillona_venta_cab)  || 0,
    novillito_cab:         Number(row.novillito_cab)         || 0,
    novillo_cab:           Number(row.novillo_cab)           || 0,
    vaca_venta_cab:        Number(row.vaca_venta_cab)        || 0,
    _fecha: row.fecha,
  };
}

// Verifica si hay precios para un período dado, retorna null si no hay
function preciosValParaPeriodo_(periodo) {
  const lista = ((S.catalogs && S.catalogs.precios_valorizacion) || [])
    .filter(p => p.fecha)
    .sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!lista.length) return null;
  const f = String(periodo).slice(0,7);
  return lista.find(p => String(p.fecha).slice(0,7) <= f) || null;
}

function campanaActivaGet_() {
  return (S.cache.campanas || []).find(c => esPorCampo_(c.activa)) || null;
}

// Deriva a qué campaña pertenece una fecha, contra el catálogo REAL de
// Campañas (fecha_inicio/fecha_fin) — evita tener que agregar un campo
// "campana" a mano en Pariciones/Mortandad/Abortos/Destetes y volver a
// tipear cada registro: al ya existir el rango de fechas de cada campaña,
// cualquier registro (viejo o nuevo) se puede clasificar por su propia
// fecha, sin tocarlo. Una campaña sin fecha_fin se toma como "en curso"
// (cubre desde su inicio hasta hoy).
// Campaña que corresponde a un Tacto (o cualquier evento posterior a un
// Servicio): se toma del Servicio más reciente de ESE rodeo con fecha_inicio
// anterior o igual a la fecha del evento — no se recalcula por separado, para
// que Tactos/Pariciones queden siempre en la MISMA campaña que su Servicio,
// aunque las fechas de las campañas del catálogo tengan algún hueco o se
// hayan ajustado después.
function campanaDeServicioRodeo_(rodeoId, fechaEvento) {
  const servicios = (S.cache.servicios || [])
    .filter(s => String(s.rodeo_id) === String(rodeoId) && s.campana_id && (!fechaEvento || String(s.fecha_inicio) <= String(fechaEvento)))
    .sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)));
  if (!servicios.length) return null;
  const camp = (S.cache.campanas || []).find(c => String(c.campana_id) === String(servicios[0].campana_id));
  return camp || null;
}
function campanaDeFecha_(fecha) {
  if (!fecha) return null;
  const campanas = S.cache.campanas || [];
  const f = String(fecha);
  return campanas.find(c => {
    if (!c.fecha_inicio) return false;
    if (f < String(c.fecha_inicio)) return false;
    if (c.fecha_fin && f > String(c.fecha_fin)) return false;
    return true;
  }) || null;
}
// Promovida a función global (antes vivía SOLO dentro de buildDashboard) para
// que las funciones recursivas de EI/EF por campaña (eiCriaCampana_,
// efCriaCampanaStockPorRodeo_) puedan usarla también — no depende de nada
// más que campanaDeFecha_, así que sacarla de ahí no cambia ningún
// comportamiento existente, solo la hace reutilizable.
// OJO — registros viejos (cargados antes de que existiera el selector de
// campaña) no tienen campana_id guardado todavía. Si se los excluyera
// directo, desaparecerían de golpe. Por eso, cuando falta el campana_id, se
// usa la campaña que corresponde por FECHA como respaldo.
function campanaEfectiva_(fecha, campanaIdGuardado) {
  if (campanaIdGuardado) return String(campanaIdGuardado);
  const c = campanaDeFecha_(fecha);
  return c ? String(c.campana_id) : '';
}
// Nombre de campaña para mostrar en tablas que arman sus celdas a mano (no
// pasan por buildEntityTable), como el Libro de Movimientos — que mezcla
// Movimientos, Ventas y Corrales en una sola tabla. Mismo criterio que las
// funciones conCampanaNombre_X de Mortandad/Pariciones/Abortos/Ventas: si
// hay campana_id cargado se usa ese (fuente de verdad); si no, se propone
// por fecha, marcado "(sin confirmar)".
function campanaNombreGenerico_(fecha, campanaId) {
  if (campanaId) {
    const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(campanaId));
    return c ? c.nombre : '⚠ Campaña inválida';
  }
  const c = campanaDeFecha_(fecha);
  return c ? c.nombre + ' (sin confirmar)' : '⚠ Sin campaña';
}
// Confirmación masiva de campañas por fecha — llama a la acción de backend
// que calcula y escribe, en una sola pasada, la campaña de TODOS los
// registros de una entidad que todavía no la tienen cargada. Nunca toca un
// registro que ya tenga campaña puesta. Se usa desde un botón en cada
// pantalla (Movimientos, Ventas, Mortandad, Pariciones, Abortos).
async function confirmarCampanasBloque_(entity, entityLabel, btnId) {
  if (!confirm(`¿Confirmar la campaña (según la fecha de cada registro) de TODOS los ${entityLabel} que todavía no la tienen cargada?\n\nNo se toca ningún registro que ya tenga campaña puesta — esto es seguro de correr aunque ya hayas confirmado algunos a mano.`)) return;
  const btn = document.getElementById(btnId);
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Confirmando...'; }
  try {
    const r = await apiCall('confirmarCampanasPorFecha', { body: { entity } });
    let msg = `${r.confirmadas} confirmadas por fecha`;
    if (r.yaTenian) msg += `, ${r.yaTenian} ya tenían campaña`;
    if (r.sinCampanaCoincidente) msg += `, ⚠ ${r.sinCampanaCoincidente} sin ninguna campaña que coincida con su fecha (revisar el catálogo de Campañas o esas fechas puntuales)`;
    toast(msg, r.sinCampanaCoincidente ? 'err' : 'ok');
    invalidateCache(entity);
    await loadEntity(entity, true);
    S.dashboard = null; S._resultCria = null;
    if (entity === 'movimientos' || entity === 'ventas') { S.stock = null; await loadStock(); }
    render();
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Confirmar campañas por fecha (masivo)'; }
  }
}
// Opciones del selector de Campaña para el formulario de Servicios — propone
// la campaña que corresponde a la fecha (según el catálogo de Campañas),
// pero queda seleccionable/editable por si el usuario necesita asignarla a
// otra (ej: un caso límite, o mientras se termina de cargar la campaña
// siguiente en el catálogo).
function svCampanaOptionsHtml_(fecha, campanaIdForzada) {
  const campanas = (S.cache.campanas || []).slice().sort((a,b) => String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  if (!campanas.length) return '<option value="">— No hay campañas cargadas —</option>';
  const idSeleccionado = campanaIdForzada ? String(campanaIdForzada) : (() => { const p = campanaDeFecha_(fecha); return p ? String(p.campana_id) : null; })();
  return campanas.map(c => `<option value="${c.campana_id}" ${idSeleccionado===String(c.campana_id) ? 'selected' : ''}>${c.nombre}${!c.fecha_fin ? ' (en curso)' : ''}</option>`).join('');
}

// Igual que svCampanaOptionsHtml_, pero pensado para Tacto: la campaña que le
// corresponde a un Tacto NO es necesariamente la que contiene su fecha por
// calendario — un Tacto IATF de diciembre corresponde a la campaña que recién
// arranca en mayo siguiente (los terneros de ese servicio nacen en ESA
// campaña), no a la que está en curso en diciembre. Por eso acá se propone
// primero la campaña del SERVICIO vinculado a ese rodeo (que ya tiene su
// campaña confirmada de antes) — mismo criterio que ya usaba
// campanaDeServicioRodeo_() para la columna informativa del historial — y
// solo si no hay ningún Servicio, se cae al criterio por fecha de siempre.
function tcCampanaOptionsHtml_(rodeoId, fecha, campanaIdForzada) {
  const campanas = (S.cache.campanas || []).slice().sort((a,b) => String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  if (!campanas.length) return '<option value="">— No hay campañas cargadas —</option>';
  let idSeleccionado = campanaIdForzada ? String(campanaIdForzada) : null;
  if (!idSeleccionado) {
    const porServicio = campanaDeServicioRodeo_(rodeoId, fecha);
    if (porServicio) idSeleccionado = String(porServicio.campana_id);
  }
  if (!idSeleccionado) {
    const porFecha = campanaDeFecha_(fecha);
    if (porFecha) idSeleccionado = String(porFecha.campana_id);
  }
  return campanas.map(c => `<option value="${c.campana_id}" ${idSeleccionado===String(c.campana_id) ? 'selected' : ''}>${c.nombre}${!c.fecha_fin ? ' (en curso)' : ''}</option>`).join('');
}

// Diagnóstico de cobertura: cuántos registros de Pariciones/Mortandad/Abortos
// tienen una fecha que no cae en NINGUNA campaña definida en el catálogo.
// Esta es la respuesta real a "qué registros históricos hay que arreglar" —
// no hay que tocar los registros, hay que completar el catálogo de Campañas
// (fecha_inicio/fecha_fin) para que cubra todo el historial sin huecos.
function diagnosticoCoberturaCampanas_() {
  const pariciones = S.cache.pariciones || [];
  const mortandad = S.cache.mortandad || [];
  const abortos = S.cache.abortos || [];
  const sinCampana = [];
  pariciones.forEach(p => { if (p.fecha && !campanaDeFecha_(p.fecha)) sinCampana.push({ tipo: 'Parición', fecha: p.fecha }); });
  mortandad.forEach(m => { if (m.fecha && !campanaDeFecha_(m.fecha)) sinCampana.push({ tipo: 'Mortandad', fecha: m.fecha }); });
  abortos.forEach(a => { if (a.fecha && !campanaDeFecha_(a.fecha)) sinCampana.push({ tipo: 'Aborto', fecha: a.fecha }); });
  if (!sinCampana.length) return null;
  const fechas = sinCampana.map(r => r.fecha).sort();
  const porTipo = {};
  sinCampana.forEach(r => { porTipo[r.tipo] = (porTipo[r.tipo] || 0) + 1; });
  return { cantidad: sinCampana.length, desde: fechas[0], hasta: fechas[fechas.length - 1], porTipo };
}

function buildCampanas() {
  const campanas = (S.cache.campanas || []).slice().sort((a,b)=>String(b.nombre||'').localeCompare(String(a.nombre||'')));
  const activa = campanaActivaGet_();
  let h = `<div class="page-header">
    <div class="page-title">📅 Campañas</div>
    <div class="page-sub">Definí las campañas ganaderas para organizar los gastos por período</div>
  </div>`;

  h += `<div class="panel" style="border:2px solid ${activa ? 'var(--green)' : 'var(--clay)'};background:${activa ? 'var(--green-bg)' : 'rgba(200,150,40,0.08)'};margin-bottom:16px">
    <div class="panel-title" style="color:${activa ? 'var(--green-text)' : 'var(--clay-text)'}">⭐ Campaña activa</div>
    ${activa
      ? `<div style="font-size:22px;font-weight:800;color:var(--green-text)">${activa.nombre}</div>
         <div style="font-size:12px;color:var(--text2);margin-top:4px">Esta es la campaña que se precarga automáticamente al cargar Ventas y Compras de Hacienda. Cambiala solo cuando arranque un nuevo ciclo comercial.</div>`
      : `<div style="font-size:14px;color:var(--clay-text)">No hay ninguna campaña marcada como activa todavía. Marcá una abajo para que se precargue automáticamente en Ventas y Compras de Hacienda.</div>`
    }
  </div>`;

  h += `<div class="panel">
    <div class="panel-title">➕ Nueva campaña</div>
    <div class="fgrid">
      <div class="fg"><label>Nombre</label><input type="text" id="camp-nombre" placeholder="Ej: 2025/2026"></div>
      <div class="fg"><label>Fecha inicio</label><input type="date" id="camp-inicio"></div>
      <div class="fg"><label>Fecha fin</label><input type="date" id="camp-fin"></div>
      <div class="fg"><label>Descripción</label><input type="text" id="camp-desc" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="camp-save" style="margin-top:8px">➕ Agregar campaña</button>
  </div>`;

  if (!campanas.length) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">Todavía no hay campañas. Cargá la primera arriba.</div></div>';
    return h;
  }

  h += `<div class="section-label">Historial <span class="count-badge" style="margin-left:6px">${campanas.length}</span></div>
  <div class="tw"><table class="dt"><thead><tr>
    <th>Nombre</th><th>Fecha inicio</th><th>Fecha fin</th><th>Descripción</th><th>Activa</th><th>Cierre</th><th></th>
  </tr></thead><tbody>`;
  campanas.forEach(c => {
    const esActiva = esPorCampo_(c.activa);
    h += `<tr${esActiva ? ' style="background:var(--green-bg)"' : ''}>
      <td><strong>${c.nombre}</strong></td>
      <td>${fd(c.fecha_inicio)}</td>
      <td>${fd(c.fecha_fin)}</td>
      <td>${c.descripcion || '—'}</td>
      <td>${esActiva
        ? '<span class="pill pill-green">⭐ Activa</span>'
        : `<button class="btn btn-secondary" data-marcar-activa="${c.campana_id}" style="font-size:11px;padding:4px 10px">Marcar activa</button>`}</td>
      <td>${cierreCeldaCampana313_(c)}</td>
      <td><div class="row-actions">
        <button class="icon-btn" data-edit="${c.campana_id}" data-entity="campanas" data-idcol="campana_id" title="Editar">✎</button>
        <button class="icon-btn danger" data-del="${c.campana_id}" data-entity="campanas" data-idcol="campana_id" title="Eliminar">✕</button>
      </div></td>
    </tr>`;
  });
  h += `</tbody></table></div>`;
  h += buildPanelCierre313_();
  return h;
}

// ── v313 -- Cierre de campaña: celda de la tabla, vista previa y guardado ──
function cierreCeldaCampana313_(c) {
  if (campanaCerrada_(c.campana_id)) {
    const m = cierreMapa_()[String(c.campana_id)];
    const f0 = Object.values(m)[0].fila;
    return `<span class="pill pill-gray" title="Existencia final guardada">🔒 Cerrada ${fd(String(f0.fecha_cierre || '').slice(0, 10))} · precios ${String(f0.mes_precios || '').slice(0, 7)}</span>
      <button class="btn btn-ghost btn-sm" onclick="S._cierrePanel={camp:'${c.campana_id}',modo:'ver'};render()">Ver</button>
      <button class="btn btn-ghost btn-sm" onclick="window.reabrirCampana313_('${c.campana_id}')">🔓 Reabrir</button>`;
  }
  const fin = String(c.fecha_fin || '').slice(0, 10);
  if (!fin || fin >= today()) return '<span style="font-size:11px;color:var(--text3)">en curso</span>';
  return `<button class="btn btn-secondary btn-sm" onclick="S._cierrePanel={camp:'${c.campana_id}',modo:'cerrar',mes:'${fin.slice(0, 7)}'};render()">🔒 Cerrar campaña</button>`;
}
const ACT_CIERRE_313 = [['cria', 'Cría'], ['recria', 'Recría'], ['terminacion', 'Terminación']];
function rodeosActCierre313_(act) {
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  if (act === 'cria') return rodeos.filter(r => normAct_(r.actividad) === 'cria');
  const ids = act === 'recria' ? rodeosRecriaIds_() : rodeosTerminacionIds_();
  return rodeos.filter(r => ids.has(String(r.rodeo_id)));
}
// Calcula la EF de la campaña para las 3 actividades (lo que se va a guardar)
function calcularCierre313_(campId, mesPrecios) {
  const camp = (S.cache.campanas || []).find(c => String(c.campana_id) === String(campId));
  if (!camp) return null;
  const fin = String(camp.fecha_fin || '').slice(0, 10);
  const fPrecio = mesPrecios ? mesPrecios + '-01' : fin;
  _memoEiCriaCampana_ = {}; _memoEiRecriaCampana_ = {}; _memoEiTerminacionCampana_ = {};
  const fnStock = { cria: efCriaCampanaStockPorRodeo_, recria: efRecriaCampanaStockPorRodeo_, terminacion: efTerminacionCampanaStockPorRodeo_ };
  const res = {};
  ACT_CIERRE_313.forEach(([act]) => {
    const stock = fnStock[act](campId);
    const rodeos = {};
    let cab = 0, valor = 0;
    rodeosActCierre313_(act).forEach(r => {
      const rid = String(r.rodeo_id);
      const st = Number(stock[rid]) || 0;
      if (!st) return;
      const pos = Math.max(0, st);
      const v = valorizarRodeoAFecha_(r, pos, fin, fPrecio);
      const peso = ultimaPesadaACorte_(rid, fin) || pesoIngresoRodeoAFecha_(rid, fin).peso || 0;
      rodeos[rid] = { cab: st, peso: Math.round(peso * 10) / 10, valor: Math.round(v), metodo: metodoValorizacionAFecha_(r, fin, fPrecio), nombre: r.nombre };
      cab += pos; valor += v;
    });
    res[act] = { rodeos, cab, valor: Math.round(valor) };
  });
  _memoEiCriaCampana_ = {}; _memoEiRecriaCampana_ = {}; _memoEiTerminacionCampana_ = {};
  return { camp, fin, mesPrecios, res };
}
function buildPanelCierre313_() {
  const pc = S._cierrePanel;
  if (!pc) return '';
  const camp = (S.cache.campanas || []).find(c => String(c.campana_id) === String(pc.camp));
  if (!camp) return '';
  const cerrar = pc.modo === 'cerrar';
  let datos, cambios = [];
  if (cerrar) {
    datos = calcularCierre313_(pc.camp, pc.mes).res;
  } else {
    const m = cierreMapa_()[String(pc.camp)] || {};
    datos = {};
    ACT_CIERRE_313.forEach(([act]) => { if (m[act]) datos[act] = { rodeos: m[act].rodeos, cab: Number(m[act].fila.cab_total) || 0, valor: Number(m[act].fila.valor_total) || 0 }; });
    // ¿cambió algo de esa campaña después del cierre? (cabezas recalculadas hoy vs guardadas)
    _cierreIgnorar_ = pc.camp;
    try {
      const hoy = calcularCierre313_(pc.camp, '').res;
      ACT_CIERRE_313.forEach(([act, nom]) => {
        const g = (datos[act] || {}).rodeos || {}, h2 = (hoy[act] || {}).rodeos || {};
        new Set(Object.keys(g).concat(Object.keys(h2))).forEach(rid => {
          const a = Number((g[rid] || {}).cab) || 0, b = Number((h2[rid] || {}).cab) || 0;
          if (a !== b) cambios.push(nom + ' · ' + ((g[rid] || h2[rid] || {}).nombre || rodeoNombre(rid)) + ': cierre ' + fn(a) + ' cab., hoy ' + fn(b));
        });
      });
    } finally { _cierreIgnorar_ = null; _memoEiCriaCampana_ = {}; _memoEiRecriaCampana_ = {}; _memoEiTerminacionCampana_ = {}; }
  }
  let h = `<div class="panel" style="margin-top:16px;border:2px solid var(--blue)">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div class="panel-title" style="margin:0">${cerrar ? '🔒 Cerrar campaña' : '🔒 Cierre guardado'} ${camp.nombre} — existencia final al ${fd(String(camp.fecha_fin || '').slice(0, 10))}</div>
      <button class="btn btn-ghost btn-sm" onclick="S._cierrePanel=null;render()">✕ Cerrar panel</button>
    </div>`;
  if (cerrar) {
    h += `<div style="display:flex;align-items:center;gap:8px;margin:10px 0;flex-wrap:wrap">
      <label style="font-size:13px;font-weight:600">Precios del mes:</label>
      <input type="month" value="${pc.mes || ''}" onchange="S._cierrePanel.mes=this.value;render()" style="font-size:13px;padding:5px 8px;border-radius:8px;border:1px solid var(--border)">
      <span style="font-size:12px;color:var(--text3)">Cabezas y pesos al ${fd(String(camp.fecha_fin || '').slice(0, 10))}; precios de "Hacienda — Precios del mes" de ese mes. Revisá los números antes de confirmar.</span>
    </div>`;
  } else if (cambios.length) {
    h += `<div style="background:rgba(220,50,50,0.07);border:1px solid var(--red);border-radius:8px;padding:8px 12px;margin:10px 0;font-size:12.5px;color:var(--red)">⚠ Después del cierre se cargaron o corrigieron datos de esta campaña. El cierre NO cambió; si son correcciones, reabrila y volvé a cerrarla:<br>${cambios.join('<br>')}</div>`;
  } else {
    h += `<div style="font-size:12px;color:var(--green-text);margin:8px 0">✓ Los datos de la campaña coinciden con el cierre guardado.</div>`;
  }
  ACT_CIERRE_313.forEach(([act, nom]) => {
    const d = datos[act];
    if (!d) return;
    const filas = Object.entries(d.rodeos).filter(([, x]) => Number(x.cab)).sort((a, b) => (b[1].valor || 0) - (a[1].valor || 0));
    h += `<details class="dash-det" style="margin-top:8px"><summary class="panel-title" style="font-size:14px"><span><span class="dd-flecha">▸</span>${nom} · ${fn(d.cab)} cab. · $ ${fn(d.valor)}</span></summary>
      <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th class="tc">Cab.</th><th class="tr">Kg prom.</th><th>Método</th><th class="tr">$/cab.</th><th class="tr">Total</th></tr></thead><tbody>
      ${filas.map(([rid, x]) => `<tr><td><strong>${x.nombre || rodeoNombre(rid)}</strong></td><td class="tc">${fn(x.cab)}</td><td class="tr">${x.peso ? fn(x.peso) + ' kg' : '—'}</td><td style="font-size:11px;color:var(--text3)">${x.metodo || ''}</td><td class="tr">$ ${fn(Number(x.cab) > 0 ? x.valor / x.cab : 0)}</td><td class="tr"><strong>$ ${fn(x.valor)}</strong></td></tr>`).join('')}
      </tbody></table></div></details>`;
  });
  if (cerrar) {
    const sinPrecio = ACT_CIERRE_313.some(([act]) => Object.values((datos[act] || {}).rodeos || {}).some(x => Number(x.cab) > 0 && !(x.valor > 0)));
    h += `${sinPrecio ? '<div style="font-size:12.5px;color:var(--red);margin-top:10px">⚠ Hay rodeos valorizados en $ 0 (falta precio o peso). Corregilo antes de cerrar.</div>' : ''}
      <button class="btn btn-primary" style="margin-top:12px" onclick="window.guardarCierre313_('${camp.campana_id}')">🔒 Confirmar cierre de ${camp.nombre}</button>`;
  }
  return h + '</div>';
}
window.guardarCierre313_ = async function (campId) {
  const pc = S._cierrePanel || {};
  if (!pc.mes) { toast('Elegí el mes de precios', 'err'); return; }
  if (campanaCerrada_(campId)) { toast('Esa campaña ya está cerrada', 'err'); return; }
  const c = calcularCierre313_(campId, pc.mes);
  if (!c) return;
  if (!confirm('¿Cerrar la campaña ' + c.camp.nombre + ' con precios de ' + pc.mes + '? La existencia final queda guardada y ya no se recalcula (se puede reabrir).')) return;
  try {
    const ahora = new Date().toISOString().slice(0, 19).replace('T', ' ');
    for (const [act] of ACT_CIERRE_313) {
      const d = c.res[act];
      await apiCall('create', { body: { entity: 'cierres_campana', data: {
        campana_id: campId, actividad: act, fecha_cierre: today(), mes_precios: pc.mes,
        cab_total: d.cab, valor_total: d.valor, detalle: JSON.stringify({ rodeos: d.rodeos }), cerrado_el: ahora,
      } } });
    }
    await loadEntity('cierres_campana', true);
    S._cierrePanel = { camp: campId, modo: 'ver' };
    S.dashboard = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.margenBruto = null;
    toast('Campaña ' + c.camp.nombre + ' cerrada', 'ok');
    render();
  } catch (err) { toast(err.message, 'err'); }
};
window.reabrirCampana313_ = async function (campId) {
  const camp = (S.cache.campanas || []).find(c => String(c.campana_id) === String(campId));
  if (!confirm('¿Reabrir la campaña ' + (camp ? camp.nombre : '') + '? Se borra el cierre guardado y su existencia final (y la inicial de la campaña siguiente) se vuelve a calcular con los datos y precios actuales. Después la podés volver a cerrar.')) return;
  try {
    const filas = (S.cache.cierres_campana || []).filter(f => String(f.campana_id) === String(campId));
    for (const f of filas) await apiCall('delete', { body: { entity: 'cierres_campana', id: f.cierre_id } });
    await loadEntity('cierres_campana', true);
    S._cierrePanel = null;
    S.dashboard = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; S.margenBruto = null;
    toast('Campaña reabierta', 'ok');
    render();
  } catch (err) { toast(err.message, 'err'); }
};

function attachCampanasEvents() {
  const btn = document.getElementById('camp-save');
  if (!btn) return;
  btn.onclick = async () => {
    const nombre = document.getElementById('camp-nombre').value.trim();
    const inicio = document.getElementById('camp-inicio').value;
    const fin    = document.getElementById('camp-fin').value;
    const desc   = document.getElementById('camp-desc').value.trim();
    if (!nombre) { toast('Ingresá el nombre de la campaña', 'err'); return; }
    btn.disabled = true; btn.textContent = '⏳ Guardando...';
    try {
      await apiCall('create', { body: { entity: 'campanas', data: { nombre, fecha_inicio: inicio, fecha_fin: fin, descripcion: desc } } });
      invalidateCache('campanas');
      await loadEntity('campanas', true);
      toast('Campaña agregada', 'ok');
      render();
    } catch(err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; btn.textContent = '➕ Agregar campaña'; }
  };
  attachTableDeleteEvents('campanas', 'campana_id');

  document.querySelectorAll('[data-marcar-activa]').forEach(b => {
    b.onclick = async () => {
      const campanaId = b.dataset.marcarActiva;
      b.disabled = true;
      b.textContent = '⏳...';
      try {
        await apiCall('marcarCampanaActiva', { body: { campana_id: campanaId } });
        invalidateCache('campanas');
        await loadEntity('campanas', true);
        toast('Campaña activa actualizada', 'ok');
        render();
      } catch (err) {
        b.disabled = false;
        b.textContent = 'Marcar activa';
        toast(err.message, 'err');
      }
    };
  });
}

function buildConfig() {
  return `
  <div class="panel">
    <div class="panel-title">Conexión con la planilla</div>
    <div class="fgrid">
      <div class="fg"><label>URL de la API</label><input type="text" id="cf-url" value="${S.apiUrl}"></div>
      <div class="fg"><label>Token de acceso</label><input type="password" id="cf-token" value="${S.apiToken}"></div>
    </div>
    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn btn-primary" id="cf-save">Guardar y reconectar</button>
      <button class="btn btn-secondary" id="cf-test">Probar conexión</button>
    </div>
    <div id="cf-status" style="margin-top:10px;font-size:12.5px"></div>
  </div>
  <div class="panel">
    <div class="panel-title">Estado de catálogos</div>
    <p class="helper-text">Rodeos: ${(S.catalogs && S.catalogs.rodeos || []).length} · Campos: ${(S.catalogs && S.catalogs.campos || []).length} · Compradores: ${(S.catalogs && S.catalogs.compradores || []).length}</p>
  </div>
  `;
}

function buildABM() {
  const tab = S.abmTab || 'campos';
  const tabs = [
    { k: 'campos',      label: '🏡 Campos' },
    { k: 'rodeos',      label: '🐄 Rodeos' },
    { k: 'compradores', label: '🤝 Compradores' },
    { k: 'corrales',    label: '🏭 Corrales (Terminación)' },
    { k: 'productos',   label: '🧪 Productos (insumos)' }, // v351 -- antes estaba en Insumos
  ];
  let h = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">`;
  tabs.forEach(t => {
    h += `<button class="btn ${tab===t.k?'btn-primary':'btn-secondary'}" onclick="S.abmTab='${t.k}';render()">${t.label}</button>`;
  });
  h += `</div>`;
  if (tab === 'productos') return h + buildABMProductos351_();

  if (tab === 'campos') {
    const campos = (S.catalogs && S.catalogs.campos) || [];
    h += `<div class="panel">
      <div class="panel-title">Nuevo campo</div>
      <div class="fgrid">
        <div class="fg"><label>Nombre</label><input type="text" id="cf-campo-nombre" placeholder="Ej: El Misterio"></div>
        <div class="fg"><label>Tipo</label>
          <select id="cf-campo-tipo">
            <option value="ganadero">Ganadero</option>
            <option value="propio">Propio</option>
            <option value="arrendado">Arrendado</option>
            <option value="otro">Otro</option>
          </select>
        </div>
        <div class="fg"><label>Hectáreas <span style="font-weight:400;color:var(--text2);font-size:11px">— opcional, habilita el Margen Bruto/ha</span></label><input type="number" id="cf-campo-ha" min="0" step="0.1" placeholder="Ej: 850"></div>
      </div>
      <button class="btn btn-primary" id="cf-campo-save" style="margin-top:8px">➕ Agregar campo</button>
    </div>`;
    h += buildEntityTable(campos, [
      { key: 'nombre', label: 'Nombre' },
      { key: 'tipo',   label: 'Tipo' },
      { key: 'superficie_ha', label: 'Hectáreas', render: v => (v !== '' && v != null && Number(v) > 0) ? fn(Number(v),0) + ' ha' : '—' },
    ], 'campos', 'campo_id');
  }

  if (tab === 'rodeos') {
    const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
    const campos  = (S.catalogs && S.catalogs.campos) || [];
    const cats = ['vaca','vaquillona','ternera','toro','torito','novillito','novillo','ternero','vaquilloncita','vaquillona proximo servicio','vaquillona venta madre'];
    h += `<div class="panel">
      <div class="panel-title">Nuevo rodeo / corral</div>
      <div class="fgrid">
        <div class="fg"><label>Nombre</label><input type="text" id="cf-rodeo-nombre" placeholder="Ej: Vacas 2026"></div>
        <div class="fg"><label>Campo</label>
          <select id="cf-rodeo-campo">
            ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Categoría</label>
          <select id="cf-rodeo-cat">
            ${cats.map(c => `<option value="${c}">${c.charAt(0).toUpperCase()+c.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Actividad</label>
          <select id="cf-rodeo-act">
            <option value="Cría">Cría</option>
            <option value="Recría">Recría</option>
            <option value="Engorde">Engorde</option>
          </select>
        </div>
      </div>
      <button class="btn btn-primary" id="cf-rodeo-save" style="margin-top:8px">➕ Agregar rodeo</button>
    </div>`;
    h += buildEntityTable(rodeos.map(r => ({...r, campo_nombre: (campos.find(c=>String(c.campo_id)===String(r.campo_id))?.nombre||r.campo_id)})), [
      { key: 'nombre',       label: 'Nombre' },
      { key: 'campo_nombre', label: 'Campo' },
      { key: 'categoria',    label: 'Categoría' },
      { key: 'actividad',    label: 'Actividad' },
      { key: 'activo',       label: 'Activo', render: v => String(v).toUpperCase()==='TRUE'||v===true ? '✅' : '❌' },
    ], 'rodeos', 'rodeo_id');
  }

  if (tab === 'compradores') {
    const compradores = (S.catalogs && S.catalogs.compradores) || [];
    h += `<div class="panel">
      <div class="panel-title">Nuevo comprador</div>
      <div class="fgrid">
        <div class="fg"><label>Nombre</label><input type="text" id="cf-comp-nombre" placeholder="Ej: Frigorífico X"></div>
        <div class="fg"><label>Tipo</label>
          <select id="cf-comp-tipo">
            <option value="Frigorífico">Frigorífico</option>
            <option value="Particular">Particular</option>
            <option value="Consignatario">Consignatario</option>
            <option value="Otro">Otro</option>
          </select>
        </div>
      </div>
      <button class="btn btn-primary" id="cf-comp-save" style="margin-top:8px">➕ Agregar comprador</button>
    </div>`;
    h += buildEntityTable(compradores, [
      { key: 'nombre', label: 'Nombre' },
      { key: 'tipo',   label: 'Tipo' },
    ], 'compradores', 'comprador_id');
  }

  if (tab === 'corrales') {
    h += buildABMCorrales_();
  }

  return h;
}

function buildABMCorrales_() {
  const corrales = rodeosEngordeValidos_();
  const campos = (S.catalogs && S.catalogs.campos) || [];

  let h = `<div class="panel">
    <div class="panel-title">➕ Nuevo corral de Terminación</div>
    <div class="fgrid">
      <div class="fg"><label>Nombre</label><input type="text" id="cf-corral-nombre" placeholder="Ej: Novillos Corral 3"></div>
      <div class="fg"><label>Campo</label>
        <select id="cf-corral-campo">
          ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Categoría</label>
        <select id="cf-corral-cat">
          <option value="novillo">Novillo</option>
          <option value="novillito">Novillito</option>
          <option value="vaquillona venta">Vaquillona venta</option>
          <option value="vaca venta">Vaca venta</option>
        </select>
      </div>
    </div>
    <button class="btn btn-primary" id="cf-corral-save" style="margin-top:8px">➕ Crear corral</button>
  </div>`;

  if (!corrales.length) {
    h += '<div class="empty-state"><span class="ico">🏭</span><div class="msg">Todavía no hay corrales de Terminación. Creá el primero arriba.</div></div>';
    return h;
  }

  h += `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:12.5px;color:var(--text2)">
    <strong>👉 Uso normal: no hace falta tocar nada acá.</strong> El orden es: 1) creás el corral arriba (una vez) → 2) cargás el Traslado o Saldo inicial real en <strong>Movimientos</strong>, con cantidad/peso/precio. Listo. Los campos grises (🔒) de abajo se completan solos con eso.<br><br>
    Esta pantalla es solo para <strong>casos excepcionales</strong>: un corral viejo sin movimiento cargado, o para fijar "Peso objetivo" y "$/kg estimado de venta" (que no vienen de ningún movimiento). Si tocás un campo gris y le ponés un valor manual, ese valor pasa a mandar en TODOS los cálculos del corral (Dashboard, Costos, Comparación, Proyecciones) — aunque después corrijas el movimiento real, este valor manual lo sigue tapando hasta que lo vacíes acá.<br><br>
    <strong>Si el dato está mal, la regla es: corregilo en Movimientos, no acá</strong> — y si ya habías cargado una excepción manual antes, no te olvides de venir a vaciarla después de corregir el movimiento.
  </div>`;

  // Tabla de parámetros por corral
  corrales.forEach(r => {
    const rid = r.rodeo_id;
    const cfg = egConfig_(rid);
    const stock = egStock_(rid);
    const campoNom = campos.find(c => String(c.campo_id) === String(r.campo_id))?.nombre || '—';

    // Valores del movimiento de entrada (para mostrar como referencia) — se piden
    // ignorando cualquier excepción manual ya activa (ignorarOverride=true), sino
    // esta misma referencia quedaba mostrando el valor ya pisado por la excepción
    // en vez del dato real del movimiento — que es justo lo que pasó con Corral 1:
    // decía "Movimiento: $ 4.800/cab." cuando en realidad ese $4.800 YA era la
    // excepción manual, no el movimiento (que después se corrigió a $1.600.000).
    const fechaMov = egFechaIngreso_(rid);
    const cantMov  = egCantIngresada_(rid);
    const kgMov    = egKgIngreso_(rid, true);
    const costoMov = egCostoCompra_(rid, true, 'ARS');
    const precioCabMov = cantMov > 0 ? costoMov / cantMov : 0;

    // Si alguno de los 3 campos con excepción manual (stockInicial/kgIngreso/
    // precioCompra) tiene un valor cargado Y distinto al del movimiento real, se
    // marca acá arriba — para que se note de un vistazo sin tener que leer cada
    // campo, que es justo lo que pasó con Corral 1 (la excepción de $4.800 quedó
    // invisible entre el resto de los campos, todos grises y correctos).
    const tieneExcepcion =
      (cfg.stockInicial && Number(cfg.stockInicial) !== Number(cantMov)) ||
      (cfg.kgIngreso && Number(cfg.kgIngreso) !== Number(kgMov)) ||
      (cfg.precioCompra && Math.round(Number(cfg.precioCompra)) !== Math.round(precioCabMov));

    h += `<div class="panel" data-corral-row="${rid}" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div>
          <div style="font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px">${r.nombre}${tieneExcepcion?'<span style="font-size:10px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 7px">⚠ excepción manual activa</span>':''}</div>
          <div style="font-size:12px;color:var(--text3)">${campoNom} · Stock actual: <strong>${fn(stock)}</strong> cab.</div>
        </div>
        <button class="btn btn-primary abm-corral-save" data-rid="${rid}" style="font-size:11px;padding:5px 14px">💾 Guardar</button>
      </div>
      <div class="fgrid" style="gap:10px">

        <div class="fg"><label style="font-size:11px">Fecha de inicio</label>
          <div style="display:flex;align-items:center;gap:4px">
            <input type="date" class="abm-corral-input" data-rid="${rid}" data-field="fechaInicio" data-ref="${fechaMov||''}"
              value="${cfg.fechaInicio||fechaMov||''}" ${(!cfg.fechaInicio && fechaMov)?'disabled':''} style="font-size:13px;padding:4px 6px">
            ${(!cfg.fechaInicio && fechaMov)?`<button type="button" class="abm-corral-unlock" data-field="fechaInicio" title="Cargar una fecha manual distinta a la del movimiento" style="font-size:11px;padding:3px 7px;cursor:pointer;border:1px solid var(--border);border-radius:4px;background:var(--bg2)">✏️</button>`:''}
          </div>
          ${fechaMov?`<div style="font-size:10px;color:var(--text3);margin-top:2px">Movimiento: ${fd(fechaMov)}${(!cfg.fechaInicio)?' (en uso)':''}</div>`:''}
          ${(cfg.fechaInicio && fechaMov && cfg.fechaInicio!==fechaMov)?`<div style="font-size:10px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 6px;margin-top:3px;display:flex;align-items:center;gap:6px">⚠ Reemplaza al movimiento (${fd(fechaMov)}) <button type="button" class="abm-corral-revert" data-rid="${rid}" data-field="fechaInicio" title="Volver a usar el valor del movimiento" style="font-size:10px;padding:2px 6px;cursor:pointer;border:1px solid #92400e;border-radius:4px;background:#fff;color:#92400e">↺ usar movimiento</button></div>`:''}
        </div>

        <div class="fg"><label style="font-size:11px">Cantidad ingresada</label>
          <div style="display:flex;align-items:center;gap:4px">
            <input type="number" class="abm-corral-input" data-rid="${rid}" data-field="stockInicial" data-ref="${cantMov||''}"
              value="${cfg.stockInicial||''}" placeholder="${cantMov||'—'}" ${(!cfg.stockInicial && cantMov)?'disabled':''} style="font-size:13px;padding:4px 6px;width:90px">
            ${(!cfg.stockInicial && cantMov)?`<button type="button" class="abm-corral-unlock" data-field="stockInicial" title="Cargar una cantidad manual distinta a la del movimiento" style="font-size:11px;padding:3px 7px;cursor:pointer;border:1px solid var(--border);border-radius:4px;background:var(--bg2)">✏️</button>`:''}
          </div>
          ${cantMov?`<div style="font-size:10px;color:var(--text3);margin-top:2px">Movimiento: ${fn(cantMov)} cab.${(!cfg.stockInicial)?' (en uso)':''}</div>`:''}
          ${(cfg.stockInicial && cantMov && Number(cfg.stockInicial)!==Number(cantMov))?`<div style="font-size:10px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 6px;margin-top:3px;display:flex;align-items:center;gap:6px">⚠ Reemplaza al movimiento (${fn(cantMov)} cab.) <button type="button" class="abm-corral-revert" data-rid="${rid}" data-field="stockInicial" title="Volver a usar el valor del movimiento" style="font-size:10px;padding:2px 6px;cursor:pointer;border:1px solid #92400e;border-radius:4px;background:#fff;color:#92400e">↺ usar movimiento</button></div>`:''}
        </div>

        <div class="fg"><label style="font-size:11px">Kg prom. de ingreso</label>
          <div style="display:flex;align-items:center;gap:4px">
            <input type="number" class="abm-corral-input" data-rid="${rid}" data-field="kgIngreso" data-ref="${kgMov||''}"
              value="${cfg.kgIngreso||''}" placeholder="${kgMov||'—'}" ${(!cfg.kgIngreso && kgMov)?'disabled':''} style="font-size:13px;padding:4px 6px;width:90px">
            ${(!cfg.kgIngreso && kgMov)?`<button type="button" class="abm-corral-unlock" data-field="kgIngreso" title="Cargar un peso manual distinto al del movimiento" style="font-size:11px;padding:3px 7px;cursor:pointer;border:1px solid var(--border);border-radius:4px;background:var(--bg2)">✏️</button>`:''}
          </div>
          ${kgMov?`<div style="font-size:10px;color:var(--text3);margin-top:2px">Movimiento: ${fn(kgMov)} kg${(!cfg.kgIngreso)?' (en uso)':''}</div>`:''}
          ${(cfg.kgIngreso && kgMov && Number(cfg.kgIngreso)!==Number(kgMov))?`<div style="font-size:10px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 6px;margin-top:3px;display:flex;align-items:center;gap:6px">⚠ Reemplaza al movimiento (${fn(kgMov)} kg) <button type="button" class="abm-corral-revert" data-rid="${rid}" data-field="kgIngreso" title="Volver a usar el valor del movimiento" style="font-size:10px;padding:2px 6px;cursor:pointer;border:1px solid #92400e;border-radius:4px;background:#fff;color:#92400e">↺ usar movimiento</button></div>`:''}
        </div>

        <div class="fg"><label style="font-size:11px">Precio entrada ($/cab.)</label>
          <div style="display:flex;align-items:center;gap:4px">
            <input type="number" class="abm-corral-input" data-rid="${rid}" data-field="precioCompra" data-ref="${precioCabMov?Math.round(precioCabMov):''}"
              value="${cfg.precioCompra||''}" placeholder="${precioCabMov?fn(Math.round(precioCabMov)):'—'}" ${(!cfg.precioCompra && precioCabMov)?'disabled':''} style="font-size:13px;padding:4px 6px;width:110px">
            ${(!cfg.precioCompra && precioCabMov)?`<button type="button" class="abm-corral-unlock" data-field="precioCompra" title="Cargar un precio manual distinto al del movimiento" style="font-size:11px;padding:3px 7px;cursor:pointer;border:1px solid var(--border);border-radius:4px;background:var(--bg2)">✏️</button>`:''}
          </div>
          ${precioCabMov?`<div style="font-size:10px;color:var(--text3);margin-top:2px">Movimiento: $ ${fn(Math.round(precioCabMov))}/cab.${(!cfg.precioCompra)?' (en uso)':''}</div>`:''}
          ${(cfg.precioCompra && precioCabMov && Math.round(Number(cfg.precioCompra))!==Math.round(precioCabMov))?`<div style="font-size:10px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 6px;margin-top:3px;display:flex;align-items:center;gap:6px">⚠ Reemplaza al movimiento ($ ${fn(Math.round(precioCabMov))}/cab.) <button type="button" class="abm-corral-revert" data-rid="${rid}" data-field="precioCompra" title="Volver a usar el valor del movimiento" style="font-size:10px;padding:2px 6px;cursor:pointer;border:1px solid #92400e;border-radius:4px;background:#fff;color:#92400e">↺ usar movimiento</button></div>`:''}
        </div>

        <div class="fg"><label style="font-size:11px">Peso objetivo (kg)</label>
          <input type="number" class="abm-corral-input" data-rid="${rid}" data-field="pesoObjetivo"
            value="${cfg.pesoObjetivo||''}" placeholder="Ej: 480" style="font-size:13px;padding:4px 6px;width:90px">
        </div>

        <div class="fg"><label style="font-size:11px">$/kg estimado de venta <span style="font-size:10px;color:var(--text3)">(tu hipótesis)</span></label>
          <input type="number" class="abm-corral-input" data-rid="${rid}" data-field="precioProyectado"
            value="${cfg.precioProyectado||''}" placeholder="Ej: 3500" style="font-size:13px;padding:4px 6px;width:110px">
        </div>

      </div>
    </div>`;
  });

  return h;
}

function attachABMCorralesEvents_() {
  // Botón "↺ usar movimiento": limpia UN campo puntual y guarda al toque, sin
  // tener que seleccionar y borrar texto a mano — justo la fricción que generó
  // que Corral 1 y Corral 2 quedaran con excepciones manuales desactualizadas
  // sin que nadie se diera cuenta hasta comparar contra el Dashboard.
  document.querySelectorAll('.abm-corral-revert').forEach(btn => {
    btn.onclick = async () => {
      const rid = btn.dataset.rid, field = btn.dataset.field;
      btn.disabled = true; btn.textContent = '⏳';
      await egSaveConfig_(rid, { [field]: '' });
      toast('Vuelto a usar el valor del movimiento', 'ok');
      render();
    };
  });

  const btnNuevo = document.getElementById('cf-corral-save');
  if (btnNuevo) btnNuevo.onclick = async () => {
    const nombre = document.getElementById('cf-corral-nombre').value.trim();
    const campo_id = document.getElementById('cf-corral-campo').value;
    const categoria = document.getElementById('cf-corral-cat').value;
    if (!nombre) { toast('Ingresá el nombre del corral', 'err'); return; }
    btnNuevo.disabled = true;
    btnNuevo.textContent = '⏳ Creando…';
    try {
      await apiCall('create', { body: { entity: 'rodeos', data: { nombre, campo_id, categoria, actividad: 'Engorde', activo: 'TRUE' } } });
      await loadCatalogs();
      toast('Corral creado — ahora cargá su Saldo inicial en Movimientos de Hacienda', 'ok');
      render();
    } catch (err) {
      btnNuevo.disabled = false;
      btnNuevo.textContent = '➕ Crear corral';
      toast(err.message, 'err');
    }
  };

  document.querySelectorAll('.abm-corral-save').forEach(btn => {
    btn.onclick = async () => {
      const rid = btn.dataset.rid;
      const row = document.querySelector(`[data-corral-row="${rid}"]`);
      if (!row) return;
      const cfg = {};
      const FIELD_LABELS_CORRAL_ = { fechaInicio: 'Fecha de inicio', stockInicial: 'Cantidad ingresada', kgIngreso: 'Kg prom. de ingreso', precioCompra: 'Precio entrada' };
      const divergencias = [];
      row.querySelectorAll('.abm-corral-input').forEach(inp => {
        cfg[inp.dataset.field] = inp.value;
        const ref = inp.dataset.ref;
        // Si el campo tiene un valor Y ese valor difiere del que trae el movimiento/cesión
        // (data-ref), es una excepción manual activa — se avisa antes de guardar.
        if (inp.value && ref && String(inp.value) !== String(ref)) {
          const refTxt = inp.type === 'date' ? fd(ref) : (inp.dataset.field==='precioCompra' ? '$ '+fn(ref) : fn(ref));
          divergencias.push(`• ${FIELD_LABELS_CORRAL_[inp.dataset.field] || inp.dataset.field}: vas a guardar "${inp.value}" en vez de "${refTxt}" (el valor del movimiento/cesión)`);
        }
      });
      if (divergencias.length) {
        const ok = confirm(
          `Estás por guardar valores manuales que reemplazan a los del movimiento/cesión:\n\n` +
          divergencias.join('\n') +
          `\n\nA partir de ahora, el sistema va a usar estos valores manuales en TODOS los cálculos de este corral (Dashboard, Costos, Comparación, Proyecciones), y no los del movimiento.\n\n¿Confirmás que querés guardar así?`
        );
        if (!ok) return;
      }
      btn.disabled = true;
      btn.textContent = 'Guardando...';
      await egSaveConfig_(rid, cfg);
      btn.disabled = false;
      btn.textContent = '✓ Guardado';
      setTimeout(() => { btn.textContent = '💾 Guardar'; }, 1500);
      toast('Configuración del corral actualizada', 'ok');
    };
  });
}
// POR CABEZA: vaca, toro, torito
// POR KG:     vaca venta, ternero, ternera, vaquillona, vaquillona venta, novillito, novillo
const CATS_POR_CABEZA_ = ['vaca', 'toro', 'torito', 'vaquillona venta madre'];
const CATS_POR_KG_     = ['vaca venta', 'ternero', 'ternera', 'vaquillona', 'vaquillona venta', 'novillito', 'novillo'];

// Devuelve el valor de un rodeo dado su stock y última pesada
function valorizarRodeo_(rodeo, stock, pesadaProm) {
  const p = preciosValGet_();
  const cat = (rodeo.categoria || '').toLowerCase().trim();
  const cant = Number(stock) || 0;
  if (!cant) return 0;
  if (esPorCabezaSegunActividad_(cat, rodeo)) {
    const precio = cat === 'toro'   ? (p.toro   || 0)
                 : cat === 'torito' ? (p.torito || 0)
                 : cat === 'vaquillona venta madre' ? (p.vaquillona_venta_cab || 0)
                 : cat === 'vaquillona' ? (p.vaquillona_cab || 0)
                 : (p.vaca || 0);
    return cant * precio;
  }
  // precio por kg
  const kg = Number(pesadaProm) || 0;
  const precioPorKg = cat === 'ternero'          ? (p.ternero          || 0)
                    : cat === 'ternera'          ? (p.ternera          || 0)
                    : cat === 'vaquillona'       ? (p.vaquillona       || 0)
                    : cat === 'vaquillona venta' ? (p.vaquillona_venta || 0)
                    : cat === 'novillito'        ? (p.novillito        || 0)
                    : cat === 'novillo'          ? (p.novillo          || 0)
                    : cat === 'vaca venta'       ? (p.vaca_venta       || 0)
                    : 0;
  if (kg && precioPorKg) return cant * kg * precioPorKg;

  // Sin pesada y sin peso de ingreso: $0 visible en vez de un precio "por
  // cabeza" oculto (sin campo en pantalla) que podría quedar viejo sin que
  // nadie lo note. Única excepción: "vaquillona" cae al precio de plantel de
  // Cría (vaquillona_cab), que sí es un campo visible.
  if (cat === 'vaquillona') return cant * (p.vaquillona_cab || 0);
  return 0;
}

// Retorna el método de valorización usado para mostrar en tabla
function metodoValorizacion_(rodeo, pesadaProm) {
  const p = preciosValGet_();
  const cat = (rodeo.categoria || '').toLowerCase().trim();
  if (esPorCabezaSegunActividad_(cat, rodeo)) return 'por cabeza';
  const kg = Number(pesadaProm) || 0;
  const precioPorKg = cat === 'ternero' ? p.ternero : cat === 'ternera' ? p.ternera
    : cat === 'vaquillona' ? p.vaquillona : cat === 'vaquillona venta' ? p.vaquillona_venta
    : cat === 'novillito' ? p.novillito : cat === 'novillo' ? p.novillo
    : cat === 'vaca venta' ? p.vaca_venta : 0;
  if (kg && precioPorKg) return 'por kg';
  return cat === 'vaquillona' ? 'por cabeza (sin pesada)' : '⚠ SIN PRECIO (sin pesada)';
}

function buildPreciosValPage() {
  const lista = ((S.catalogs && S.catalogs.precios_valorizacion) || [])
    .filter(p => p.fecha)
    .sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  const vigente = lista[0] || null;
  const mesActual = today().slice(0,7);
  const hayMesActual = lista.some(p => String(p.fecha).slice(0,7) === mesActual);

  let h = `<div class="page-header">
    <div class="page-title">💲 Precios para Valorización de Stock</div>
    <div class="page-sub">Un registro por mes — el sistema usa el más reciente al generar informes</div>
  </div>`;

  if (!hayMesActual) {
    h += `<div style="background:var(--gold-bg);border:1px solid var(--gold);border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;gap:10px;align-items:center">
      <span style="font-size:20px">⚠️</span>
      <div>
        <div style="font-weight:600;color:var(--gold-text)">Sin precios para ${mesActual}</div>
        <div style="font-size:12px;color:var(--text2);margin-top:2px">
          ${vigente ? 'Se usarán los precios de ' + String(vigente.fecha).slice(0,7) + ' hasta que cargues los de este mes.' : 'No hay precios cargados. Cargá los precios para poder generar informes valorizados.'}
        </div>
      </div>
    </div>`;
  }

  h += buildPreciosValPanel_();

  // Precio de transferencia interno (cesiones Cría → Recría)
  const preciosInt = (S.cache.precios_internos||[]).slice().sort((a,b)=>String(b.fecha_desde||'').localeCompare(String(a.fecha_desde||'')));
  h += `<div class="panel" style="margin-top:8px">
    <div class="panel-title">🔁 Precio de transferencia interno ($/kg vivo)</div>
    <p class="helper-text" style="margin-bottom:14px">Valor del kg vivo usado para valorizar la cesión de terneros destetados hacia Recría. Cada destete usa el precio vigente a su fecha — cargá uno nuevo cuando cambie, no edites los anteriores.</p>
    <div class="fgrid">
      <div class="fg"><label>Vigente desde</label><input type="date" id="pi-fecha" value="${today()}" onchange="actualizarPreviewUsd_()"></div>
      <div class="fg"><label>Precio $/kg (ARS)</label><input type="number" id="pi-ars" placeholder="Ej: 6800" min="0" step="0.01" oninput="actualizarPreviewUsd_()"></div>
      <div class="fg"><label>Equivalente U$D/kg</label><div id="pi-usd-preview" style="font-size:15px;font-weight:600;padding:9px 0;color:var(--text2)">—</div></div>
      <div class="fg"><label>Observación</label><input type="text" id="pi-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="pi-save" style="margin-top:6px">Guardar precio</button>
  </div>`;
  h += '<div class="section-label">Historial de precios internos</div>';
  h += buildEntityTable(preciosInt, [
    { key: 'fecha_desde', label: 'Vigente desde', render: v => fd(v) },
    { key: 'precio_ars_kg', label: '$/kg ARS', render: v => v ? '$ ' + fn(v, 2) : '—' },
    { key: 'precio_usd_kg', label: 'U$D/kg', render: v => v ? 'U$D ' + fn(v, 2) : '—' },
    { key: 'observacion', label: 'Observación', render: v => v || '—' },
  ], 'precios_internos', 'precio_id');

  // Historial
  if (lista.length > 0) {
    h += `<div class="panel">
      <div class="panel-title">📋 Historial de precios</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Período</th>
        <th class="tr">🐄 Vaca</th><th class="tr">🐂 Toro</th><th class="tr">🐃 Torito</th>
        <th class="tr">🐄 Vaq. Cría ($/cab)</th>
        <th class="tr">Ternero</th><th class="tr">Ternera</th>
        <th class="tr">Vaq. Recría ($/kg)</th><th class="tr">Vaq. venta</th>
        <th class="tr">Novillito</th><th class="tr">Novillo</th><th class="tr">Vaca venta</th>
        <th></th>
      </tr></thead><tbody>`;
    lista.forEach((p, i) => {
      const esMesActual = String(p.fecha).slice(0,7) === mesActual;
      h += `<tr ${esMesActual ? 'style="background:var(--green-bg)"' : ''}>
        <td><strong>${String(p.fecha).slice(0,7)}</strong>${esMesActual ? ' <span style="font-size:10px;background:var(--green);color:#fff;padding:1px 6px;border-radius:20px">VIGENTE</span>' : i===0&&!esMesActual?' <span style="font-size:10px;background:var(--gold-bg);color:var(--gold-text);padding:1px 6px;border-radius:20px">MÁS RECIENTE</span>':''}</td>
        <td class="tr">${p.vaca ? '$ '+fn(p.vaca) : '—'}</td>
        <td class="tr">${p.toro ? '$ '+fn(p.toro) : '—'}</td>
        <td class="tr">${p.torito ? '$ '+fn(p.torito) : '—'}</td>
        <td class="tr">${p.vaquillona_cab ? '$ '+fn(p.vaquillona_cab) : '—'}</td>
        <td class="tr">${p.ternero ? '$ '+fn(p.ternero) : '—'}</td>
        <td class="tr">${p.ternera ? '$ '+fn(p.ternera) : '—'}</td>
        <td class="tr">${p.vaquillona ? '$ '+fn(p.vaquillona) : '—'}</td>
        <td class="tr">${p.vaquillona_venta ? '$ '+fn(p.vaquillona_venta) : '—'}</td>
        <td class="tr">${p.novillito ? '$ '+fn(p.novillito) : '—'}</td>
        <td class="tr">${p.novillo ? '$ '+fn(p.novillo) : '—'}</td>
        <td class="tr">${p.vaca_venta ? '$ '+fn(p.vaca_venta) : '—'}</td>
        <td style="display:flex;gap:4px">
          <button class="btn btn-secondary btn-sm" onclick="window.preciosValEditar_('${p.precio_id}')" title="Editar">✎</button>
          <button class="btn btn-danger btn-sm" onclick="window.preciosValEliminar_('${p.precio_id}')" title="Eliminar">🗑</button>
        </td>
      </tr>`;
    });
    h += '</tbody></table></div></div>';
  }
  return h;
}

function buildPreciosValPanel_() {
  const mesActual = today().slice(0,7);
  const p = preciosValGet_() || {};

  function field(id, label, val, ph, step) {
    return `<div class="fg"><label>${label}</label><input type="number" id="${id}" value="${val||''}" placeholder="${ph}" min="0" step="${step||100}"></div>`;
  }

  return `<div class="panel">
    <div class="panel-title">➕ Cargar precios del mes</div>
    <div style="margin-bottom:14px">
      <label>Período</label>
      <input type="month" id="pv-fecha" value="${mesActual}" style="max-width:180px;display:block;margin-top:4px">
      <div style="font-size:11px;color:var(--text3);margin-top:4px">Los campos se precargan con los valores más recientes — modificá lo que cambió.</div>
    </div>

    <div style="margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--green-text);letter-spacing:.04em;margin-bottom:8px">🐄 Por cabeza (Cría)</div>
      <div class="fgrid">
        ${field('pv-vaca',   '🐄 Vaca reproductora ($/cab)',  p.vaca,   'Ej: 900000',  1000)}
        ${field('pv-toro',   '🐂 Toro ($/cab)',               p.toro,   'Ej: 2500000', 1000)}
        ${field('pv-torito', '🐃 Torito ($/cab)',             p.torito, 'Ej: 1800000', 1000)}
        ${field('pv-vaquillona-cab', '🐄 Vaquillona — plantel de Cría ($/cab)', p.vaquillona_cab, 'Ej: 1800000', 1000)}
      </div>
      <div style="font-size:11px;color:var(--text3);margin-top:6px">Este mismo precio también se usa como respaldo en Recría, si un rodeo de vaquillonas no tiene pesada cargada.</div>
    </div>

    <div style="margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--clay-text);letter-spacing:.04em;margin-bottom:8px">⚖️ Por kg vivo (Recría / Terminación)</div>
      <div style="font-size:11px;color:var(--text3);margin-bottom:8px">Si un rodeo no tiene pesada cargada, se usa la última pesada disponible (aunque sea de mitad de período); si no tiene ninguna, se usa el peso de ingreso.</div>
      <div class="fgrid">
        ${[
          ['ternero',          'pv-ternero',          '🐮 Ternero macho'],
          ['ternera',          'pv-ternera',          '🐮 Ternera hembra'],
          ['vaquillona_venta', 'pv-vaquillona-venta', '🐄 Vaquillona venta'],
          ['novillito',        'pv-novillito',        '🐂 Novillito'],
          ['novillo',          'pv-novillo',          '🥩 Novillo'],
          ['vaca_venta',       'pv-vaca-venta',       '🐄 Vaca venta'],
        ].map(([key,idKg,label])=>`
          <div class="fg"><label>${label} ($/kg)</label><input type="number" id="${idKg}" value="${p[key]||''}" placeholder="Ej: 3200" min="0" step="10"></div>
        `).join('')}
        <div class="fg"><label>🐄 Vaquillona — en engorde, Recría ($/kg)</label><input type="number" id="pv-vaquillona" value="${p.vaquillona||''}" placeholder="Ej: 3200" min="0" step="10"></div>
      </div>
    </div>

    <div style="margin-bottom:16px;padding:10px 12px;background:var(--bg2);border-radius:8px;font-size:11.5px;color:var(--text2)">
      🐄 <strong>Vaquillona venta madre</strong> (reposición con destino conocido) se valoriza siempre por cabeza, con el mismo precio de "Vaquillona venta ($/cab sin pesada)" de arriba — no tiene un campo propio.
    </div>

    <div style="display:flex;gap:8px;align-items:center;margin-top:4px">
      <button class="btn btn-primary btn-sm" id="pv-guardar-btn" onclick="this.disabled=true;this.textContent='⏳ Guardando…';window.preciosValGuardar_()">💾 Guardar precios del mes</button>
      <span id="pv-msg" style="font-size:13px;color:var(--green)"></span>
    </div>
  </div>`;
}

function attachPreciosValEvents() {
  window.preciosValGuardar_ = async function() {
    const g = id => Number(document.getElementById(id)?.value) || 0;
    const fecha = document.getElementById('pv-fecha')?.value || today().slice(0,7);
    const btn = document.getElementById('pv-guardar-btn');
    const msg = document.getElementById('pv-msg');
    const resetBtn = () => { if(btn) { btn.disabled=false; btn.textContent='💾 Guardar precios del mes'; } };
    // Estos 6 campos de respaldo ($/cab para categorías que van por kg) ya no
    // se muestran en el formulario — casi nunca hace falta tocarlos, y tenerlos
    // a la vista confundía. Pero el dato sigue existiendo por dentro (para el
    // caso raro de un rodeo sin pesada NI peso de ingreso): se hereda del
    // registro vigente a la fecha que se está guardando, en vez de mandarse en
    // 0 — así guardar un mes nuevo nunca borra en silencio el respaldo viejo.
    const vigenteOculto = preciosValGet_(fecha + '-01') || {};
    const gOculto = key => Number(vigenteOculto[key]) || 0;
    const data = {
      fecha: fecha + '-01',
      vaca: g('pv-vaca'), toro: g('pv-toro'), torito: g('pv-torito'),
      ternero: g('pv-ternero'), ternera: g('pv-ternera'),
      vaquillona: g('pv-vaquillona'), vaquillona_venta: g('pv-vaquillona-venta'),
      novillito: g('pv-novillito'), novillo: g('pv-novillo'), vaca_venta: g('pv-vaca-venta'),
      vaquillona_cab: g('pv-vaquillona-cab'),
      ternero_cab: gOculto('ternero_cab'), ternera_cab: gOculto('ternera_cab'),
      vaquillona_venta_cab: gOculto('vaquillona_venta_cab'),
      novillito_cab: gOculto('novillito_cab'), novillo_cab: gOculto('novillo_cab'),
      vaca_venta_cab: gOculto('vaca_venta_cab'),
    };
    try {
      const lista = (S.catalogs && S.catalogs.precios_valorizacion) || [];
      const existing = lista.find(p => String(p.fecha).slice(0,7) === String(fecha).slice(0,7));
      if (existing) {
        await apiCall('update', { body: { entity: 'precios_valorizacion', id: existing.precio_id, data: { ...existing, ...data } } });
        toast('Precios de ' + fecha + ' actualizados', 'ok');
      } else {
        await apiCall('create', { body: { entity: 'precios_valorizacion', data } });
        toast('Precios de ' + fecha + ' guardados', 'ok');
      }
      await loadCatalogs();
      resetBtn();
      if(msg) { msg.textContent = '✅ Guardado'; setTimeout(()=>{ if(msg) msg.textContent=''; }, 2500); }
      render();
    } catch(err) { resetBtn(); toast('Error: '+err.message, 'err'); }
  };

  window.preciosValEditar_ = function(precio_id) {
    const lista = (S.catalogs && S.catalogs.precios_valorizacion) || [];
    const p = lista.find(x => String(x.precio_id) === String(precio_id));
    if (!p) return;
    // Cargar valores en el formulario
    const fecha = String(p.fecha).slice(0,7);
    const set = (id, val) => { const el = document.getElementById(id); if(el) el.value = val || ''; };
    set('pv-fecha',            fecha);
    set('pv-vaca',             p.vaca);
    set('pv-toro',             p.toro);
    set('pv-torito',           p.torito);
    set('pv-ternero',          p.ternero);
    set('pv-ternera',          p.ternera);
    set('pv-vaquillona',       p.vaquillona);
    set('pv-vaquillona-venta', p.vaquillona_venta);
    set('pv-novillito',        p.novillito);
    set('pv-novillo',          p.novillo);
    set('pv-vaca-venta',           p.vaca_venta);
    set('pv-ternero-cab',          p.ternero_cab);
    set('pv-ternera-cab',          p.ternera_cab);
    set('pv-vaquillona-cab',       p.vaquillona_cab);
    set('pv-vaquillona-venta-cab', p.vaquillona_venta_cab);
    set('pv-novillito-cab',        p.novillito_cab);
    set('pv-novillo-cab',          p.novillo_cab);
    set('pv-vaca-venta-cab',       p.vaca_venta_cab);
    // Scroll al formulario
    const panel = document.querySelector('.panel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const btn = document.getElementById('pv-guardar-btn');
    if (btn) btn.textContent = '✏️ Actualizar precios de ' + fecha;
    toast('Editando precios de ' + fecha, 'ok');
  };

  window.preciosValEliminar_ = async function(precio_id) {
    if (!confirm('¿Eliminar este registro de precios?')) return;
    try {
      await apiCall('delete', { body: { entity: 'precios_valorizacion', id: precio_id } });
      await loadCatalogs();
      toast('Registro eliminado', 'ok');
      render();
    } catch(err) { toast('Error: '+err.message, 'err'); }
  };
}

function attachConfigEvents() {
  document.getElementById('cf-save').onclick = async () => {
    S.apiUrl = document.getElementById('cf-url').value.trim();
    S.apiToken = document.getElementById('cf-token').value.trim();
    save();
    const statusEl = document.getElementById('cf-status');
    statusEl.textContent = 'Reconectando…';
    try {
      await loadCatalogs(); await loadDashboard();
      S.cache = {};
      statusEl.textContent = 'Conectado correctamente.'; statusEl.style.color = 'var(--green)';
      render();
    } catch (err) { statusEl.textContent = 'Error: ' + err.message; statusEl.style.color = 'var(--red)'; }
  };
  document.getElementById('cf-test').onclick = async () => {
    const statusEl = document.getElementById('cf-status');
    statusEl.textContent = 'Probando…';
    try { await apiCall('catalog'); statusEl.textContent = 'Conexión exitosa.'; statusEl.style.color = 'var(--green)'; }
    catch (err) { statusEl.textContent = 'Error: ' + err.message; statusEl.style.color = 'var(--red)'; }
  };
}

function attachABMEvents() {
  const tab = S.abmTab || 'campos';
  if (tab === 'productos') { attachABMProductos351_(); return; }
  function disableBtn(btn, label) { btn.disabled = true; btn.style.opacity = '0.4'; btn.style.cursor = 'wait'; btn.textContent = '⏳ Guardando…'; }
  function enableBtn(btn, label) { btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; btn.textContent = label; }

  if (tab === 'campos') {
    const btn = document.getElementById('cf-campo-save');
    if (btn) btn.onclick = async () => {
      const nombre = document.getElementById('cf-campo-nombre').value.trim();
      const tipo   = document.getElementById('cf-campo-tipo').value;
      const ha     = document.getElementById('cf-campo-ha') ? document.getElementById('cf-campo-ha').value.trim() : '';
      if (!nombre) { toast('Ingresá el nombre del campo', 'err'); return; }
      if (ha !== '' && Number(ha) <= 0) { toast('Las hectáreas deben ser un número mayor a 0.', 'err'); return; }
      disableBtn(btn);
      try {
        await apiCall('create', { body: { entity: 'campos', data: { nombre, tipo, superficie_ha: ha } } });
        await loadCatalogs(); toast('Campo agregado', 'ok'); render();
      } catch (err) { enableBtn(btn, '➕ Agregar campo'); toast(err.message, 'err'); }
    };
    attachTableDeleteEvents('campos', 'campo_id');
  }

  if (tab === 'rodeos') {
    const btn = document.getElementById('cf-rodeo-save');
    if (btn) btn.onclick = async () => {
      const nombre    = document.getElementById('cf-rodeo-nombre').value.trim();
      const campo_id  = document.getElementById('cf-rodeo-campo').value;
      const categoria = document.getElementById('cf-rodeo-cat').value;
      const actividad = document.getElementById('cf-rodeo-act').value;
      if (!nombre) { toast('Ingresá el nombre del rodeo', 'err'); return; }
      disableBtn(btn);
      try {
        await apiCall('create', { body: { entity: 'rodeos', data: { nombre, campo_id, categoria, actividad, activo: 'TRUE' } } });
        await loadCatalogs(); toast('Rodeo agregado', 'ok'); render();
      } catch (err) { enableBtn(btn, '➕ Agregar rodeo'); toast(err.message, 'err'); }
    };
    attachTableDeleteEvents('rodeos', 'rodeo_id');
  }

  if (tab === 'compradores') {
    const btn = document.getElementById('cf-comp-save');
    if (btn) btn.onclick = async () => {
      const nombre = document.getElementById('cf-comp-nombre').value.trim();
      const tipo   = document.getElementById('cf-comp-tipo').value;
      if (!nombre) { toast('Ingresá el nombre del comprador', 'err'); return; }
      disableBtn(btn);
      try {
        await apiCall('create', { body: { entity: 'compradores', data: { nombre, tipo } } });
        await loadCatalogs(); toast('Comprador agregado', 'ok'); render();
      } catch (err) { enableBtn(btn, '➕ Agregar comprador'); toast(err.message, 'err'); }
    };
    attachTableDeleteEvents('compradores', 'comprador_id');
  }

  if (tab === 'corrales') {
    attachABMCorralesEvents_();
  }
}

function buildEntityTable(items, cols, entity, idCol) {
  if (!items.length) {
    return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Todavía no hay registros. Cargá el primero arriba.</div></div>';
  }
  if (!S.sort) S.sort = {};
  const sortState = S.sort[entity];
  let sortedItems = items;
  if (sortState) {
    sortedItems = [...items].sort((a, b) => {
      let va = a[sortState.key], vb = b[sortState.key];
      if (va == null) va = '';
      if (vb == null) vb = '';
      const na = Number(va), nb = Number(vb);
      const numeric = va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb);
      const cmp = numeric ? (na - nb) : String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' });
      return sortState.dir === 'asc' ? cmp : -cmp;
    });
  }
  let h = `<div class="section-label">Historial <span class="count-badge" style="margin-left:6px">${items.length}</span></div>
  <div class="tw"><table class="dt"><thead><tr>`;
  cols.forEach(c => {
    const activo = sortState && sortState.key === c.key;
    const flecha = activo ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '';
    h += `<th class="sortable-th" onclick="sortEntityTable('${entity}','${c.key}')" style="cursor:pointer;user-select:none" title="Ordenar por ${c.label}">${c.label}${flecha}</th>`;
  });
  h += '<th class="col-actions-sticky"></th></tr></thead><tbody>';
  sortedItems.forEach(item => {
    h += '<tr>';
    cols.forEach(c => h += `<td>${c.render ? c.render(item[c.key], item) : (item[c.key] != null ? item[c.key] : '—')}</td>`); // v345 -- render recibe también la fila
    h += `<td class="col-actions-sticky"><div class="row-actions">
      <button class="icon-btn" data-edit="${item[idCol]}" data-entity="${entity}" data-idcol="${idCol}" title="Editar">✎</button>
      <button class="icon-btn danger" data-del="${item[idCol]}" data-entity="${entity}" data-idcol="${idCol}" title="Eliminar">✕</button>
    </div></td>`;
    h += '</tr>';
  });
  h += '</tbody></table></div>';
  return h;
}

function sortEntityTable(entity, key) {
  if (!S.sort) S.sort = {};
  const current = S.sort[entity];
  if (current && current.key === key) {
    current.dir = current.dir === 'asc' ? 'desc' : 'asc';
  } else {
    S.sort[entity] = { key, dir: 'asc' };
  }
  render();
}


// ═══════════════════════════════════════════════════════════════════════
// v351 -- CONFIGURACIÓN › PRODUCTOS (antes al pie de Insumos). Se crean una vez
// (nombre, categoría, unidad, materia seca, por campo) y se editan acá.
// ═══════════════════════════════════════════════════════════════════════
function buildABMProductos351_() {
  if (!S.cache.productos) {
    if (!S._abmProdCargando) { S._abmProdCargando = true; Promise.all([loadEntity('productos'), S.stockProductos ? null : loadStockProductos()].map(x => Promise.resolve(x).catch(() => {}))).then(() => { S._abmProdCargando = false; render(); }); }
    return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando productos…</div></div>';
  }
  const verInact = !!S._abmProdInact;
  const stockMap = {}; (S.stockProductos || []).forEach(p => { stockMap[String(p.producto_id)] = p; });
  const activo = p => p.activo === true || String(p.activo).toUpperCase() === 'TRUE';
  const lista = (S.cache.productos || []).filter(p => verInact || activo(p))
    .slice().sort((a, b) => (activo(b) - activo(a)) || String(a.categoria || '').localeCompare(String(b.categoria || ''), 'es') || String(a.nombre).localeCompare(String(b.nombre), 'es'))
    .map(p => {
      const sp = stockMap[String(p.producto_id)];
      let st = '—';
      if (sp) st = sp.por_campo && sp.stock_por_campo ? Object.entries(sp.stock_por_campo).map(([cid, c]) => campoNombre(cid) + ': ' + Number(c).toLocaleString('es-AR')).join(' / ') : (sp.stock != null ? Number(sp.stock).toLocaleString('es-AR') + ' ' + (p.unidad || '') : '—');
      return Object.assign({}, p, { _stock: st });
    });
  let h = `<div class="panel">
    <div class="panel-title">Nuevo producto</div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:8px">Para marcar uno que ya existe como <b>producción propia</b> (rollos, maíz, silo, pasturas), tocá ✎ en la lista de abajo. Se crea una vez y se usa en Insumos, en los importadores y en las facturas. También se puede crear desde Insumos › Cargar (+ Nuevo producto).</div>
    <div class="fgrid">
      <div class="fg"><label>Nombre</label><input type="text" id="abm-np-nombre" placeholder="Ej: Núcleo proteico"></div>
      <div class="fg"><label>Categoría</label><select id="abm-np-categoria"><option value="Alimentación">Alimentación</option><option value="Veterinaria">Veterinaria</option></select></div>
      <div class="fg"><label>Unidad</label><input type="text" id="abm-np-unidad" placeholder="Ej: kg, cc, dosis, rollos, ha"></div>
      <div class="fg"><label>Materia seca (%) <span class="opt">— opcional, alimentos en kg</span></label><input type="number" id="abm-np-ms" min="0" max="100" step="0.1" placeholder="Ej: 88"></div>
    </div>
    <label style="display:flex;align-items:center;gap:7px;font-size:13px;margin-top:6px;cursor:pointer"><input type="checkbox" id="abm-np-por-campo" style="width:auto"> Se guarda por separado en cada campo (ej: rollos, silo); si no, un solo stock común</label>
    <label style="display:flex;align-items:center;gap:7px;font-size:13px;margin-top:4px;cursor:pointer"><input type="checkbox" id="abm-np-produccion" style="width:auto"> Producción propia (rollos, maíz, silo, pasturas): se valoriza con Precios del mes, no espera factura</label>
    <button class="btn btn-primary" id="abm-np-save" style="margin-top:10px">➕ Crear producto</button>
  </div>
  <div class="panel"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px">
    <div class="panel-title" style="margin:0">Productos creados <span class="count-badge">${lista.length}</span></div>
    <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer"><input type="checkbox" style="width:auto" ${verInact ? 'checked' : ''} onchange="S._abmProdInact=this.checked;render()"> Mostrar inactivos</label>
  </div>`;
  h += buildEntityTable(lista, [
    { key: 'nombre', label: 'Nombre' },
    { key: 'categoria', label: 'Categoría' },
    { key: 'unidad', label: 'Unidad' },
    { key: 'materia_seca_pct', label: 'MS %', render: v => (v !== '' && v != null && Number(v) > 0) ? fn(Number(v), 0) + ' %' : '—' },
    { key: 'por_campo', label: 'Stock', render: v => esPorCampo_(v) ? '<span class="pill pill-gold">Por campo</span>' : '<span class="pill pill-green">Común</span>' },
    { key: 'produccion_propia', label: 'Origen', render: v => (v === true || String(v).toUpperCase() === 'TRUE') ? '<span class="pill pill-blue">Producción propia</span>' : '<span style="color:var(--text3)">Se compra</span>' },
    { key: '_stock', label: 'Stock actual', render: v => `<span style="font-weight:600">${v}</span>` },
    { key: 'activo', label: 'Activo', render: v => String(v).toUpperCase() === 'TRUE' || v === true ? 'Sí' : '<span style="color:var(--text3)">No</span>' },
  ], 'productos', 'producto_id');
  return h + '</div>';
}
function attachABMProductos351_() {
  attachTableDeleteEvents('productos', 'producto_id');
  const b = document.getElementById('abm-np-save');
  if (!b) return;
  b.onclick = async () => {
    const g = id => document.getElementById(id);
    const nombre = g('abm-np-nombre').value.trim(), unidad = g('abm-np-unidad').value.trim(), ms = g('abm-np-ms').value.trim();
    if (!nombre || !unidad) { toast('Completá nombre y unidad del producto.', 'err'); return; }
    if (ms !== '' && (Number(ms) <= 0 || Number(ms) > 100)) { toast('La materia seca debe ser un porcentaje entre 0 y 100.', 'err'); return; }
    if ((S.cache.productos || []).some(p => String(p.nombre).trim().toLowerCase() === nombre.toLowerCase()) && !confirm('Ya hay un producto llamado "' + nombre + '". ¿Crear otro igual?')) return;
    b.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'productos', data: { nombre, categoria: g('abm-np-categoria').value, unidad, activo: true, por_campo: g('abm-np-por-campo').checked, materia_seca_pct: ms, produccion_propia: g('abm-np-produccion').checked } } });
      await Promise.all([loadCatalogs(), loadEntity('productos', true)]);
      toast('Producto creado: ' + nombre, 'ok');
      render();
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  };
}
