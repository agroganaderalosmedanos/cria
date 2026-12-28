
// ═══════════════════════════════════════════════════════════════════════
// v333 -- HECTÁREAS POR ACTIVIDAD, RESULTADOS POR HECTÁREA Y CARGA ANIMAL
// (Crist, 07/12/2026). Hectáreas por campaña, campo y actividad (hoja
// "Superficie Actividad", backend v34). Coeficientes EV editables (hoja
// "Coeficientes EV"); si no hay nada guardado, valores de referencia.
// Ternero al pie = 0 EV (va incluido en la vaca hasta el destete).
// Carga animal = existencia media de la campaña (promedio de la existencia al
// inicio, al cierre de cada mes y al corte) / hectáreas.
// ═══════════════════════════════════════════════════════════════════════
const EV_DEF333_ = [
  ['vaca', 1.0], ['vaca venta', 1.0], ['toro', 1.3], ['torito', 0.5],
  ['vaquillona', 0.7], ['vaquillona venta', 0.7], ['vaquillona venta madre', 0.7],
  ['ternero al pie', 0], ['ternero', 0.4], ['ternera', 0.4],
  ['novillito', 0.6], ['novillo', 0.9], ['otra categoría', 0.6],
];
const ACTS333_ = [['cria', 'Cría'], ['recria', 'Recría'], ['terminacion', 'Terminación']];
function actNorm333_(a) { const x = normAct_(a); return x === 'engorde' ? 'terminacion' : x; }
function evTabla333_() {
  const t = {}; EV_DEF333_.forEach(([c, v]) => { t[c] = v; });
  (S.cache.ev_coeficientes || []).forEach(r => { const c = String(r.categoria || '').toLowerCase().trim(); if (c && r.coef !== '' && r.coef !== null && !isNaN(Number(r.coef))) t[c] = Number(r.coef); });
  return t;
}
// v335 -- "al pie" = rodeo de terneros de Cría con el rodeo de la madre entre paréntesis,
// ej. "Terneros (Vacas Rodeo 1)". Los guachos u otros rodeos de terneros llevan su EV.
function esTerneroAlPie335_(r) { return !!r && normAct_(r.actividad) === 'cria' && /^terner/i.test(String(r.categoria || '').trim()) && /\(.+\)/.test(String(r.nombre || '')); }
function evCoef333_(cat, act, rodeo) {
  const t = evTabla333_(); const c = String(cat || '').toLowerCase().trim();
  if (rodeo ? esTerneroAlPie335_(rodeo) : (act === 'cria' && /^terner/.test(c))) return t['ternero al pie'];
  return t[c] !== undefined ? t[c] : t['otra categoría'];
}
// { ha, cargado, porCampo: {campo_id: ha} }
function haActividad333_(campanaId, act, campoId) {
  const rows = (S.cache.superficie_actividad || []).filter(r => String(r.campana_id) === String(campanaId) && actNorm333_(r.actividad) === act && (!campoId || String(r.campo_id) === String(campoId)));
  const porCampo = {}; let ha = 0;
  rows.forEach(r => { const v = Number(r.hectareas) || 0; porCampo[String(r.campo_id)] = (porCampo[String(r.campo_id)] || 0) + v; ha += v; });
  return { ha, cargado: rows.length > 0 && ha > 0, porCampo };
}
function haTotal333_(campanaId) { return ACTS333_.reduce((a, [k]) => a + haActividad333_(campanaId, k).ha, 0); }
// Existencia media (cabezas y EV) de un grupo de rodeos entre el inicio de la campaña y el corte.
function cargaMedia333_(rodeos, act, fechaIni, corte) {
  if (!fechaIni || !corte || !(rodeos || []).length) return null;
  const fechas = [fechaIni];
  let y = Number(fechaIni.slice(0, 4)), m = Number(fechaIni.slice(5, 7));
  for (let i = 0; i < 24; i++) {
    const fin = y + '-' + String(m).padStart(2, '0') + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
    if (fin >= corte) break;
    if (fin > fechaIni) fechas.push(fin);
    m++; if (m > 12) { m = 1; y++; }
  }
  if (corte > fechaIni) fechas.push(corte);
  let sc = 0, se = 0, scSin = 0;
  fechas.forEach(f => {
    const st = stockPorRodeoACorte_(f);
    rodeos.forEach(r => {
      const c = Math.max(0, st[String(r.rodeo_id)] || 0); if (!c) return;
      const k = evCoef333_(r.categoria, act, r);
      sc += c; se += c * k;
      if (!esTerneroAlPie335_(r)) scSin += c;
    });
  });
  const n = fechas.length;
  return { cab: sc / n, ev: se / n, cabSinPie: scSin / n, n, desde: fechaIni, hasta: corte };
}
function fechaInicioCampana333_(campanaId) { const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(campanaId)); return c ? c.fecha_inicio : null; }
// Panel de cada dashboard
function htmlPorHa333_(o) {
  const H = haActividad333_(o.campanaId, o.act, o.campoId);
  const nomAct = (ACTS333_.find(a => a[0] === o.act) || [0, ''])[1];
  let h = `<div class="panel"><div class="panel-title">🗺 Resultados por hectárea y carga animal — ${nomAct}</div>`;
  if (!H.cargado) return h + `<div style="font-size:13px;color:var(--text2)">⚠ No hay hectáreas cargadas de ${nomAct} para esta campaña${o.campoId ? ' en este campo' : ''}. Cargalas en <button class="btn btn-ghost btn-sm" onclick="goto('superficie_actividad')">🗺 Hectáreas por actividad y EV</button>.</div></div>`;
  const ha = H.ha, mon = o.moneda;
  const fm = v => (v < 0 ? '-' : '') + fnMoneda_(Math.abs(v), mon);
  const C = cargaMedia333_(o.rodeos, o.act, fechaInicioCampana333_(o.campanaId), o.corte);
  const k = (l, v, sub, cls) => `<div class="kpi"><div class="kpi-label">${l}</div><div class="kpi-val ${cls || ''}">${v}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;
  h += `<div class="kpi-grid">
    ${k('Hectáreas', fn(ha) + ' ha', Object.keys(H.porCampo).length > 1 ? Object.entries(H.porCampo).map(([c, v]) => (((S.catalogs.campos || []).find(x => String(x.campo_id) === c) || {}).nombre || 'campo ' + c) + ' ' + fn(v)).join(' · ') : '')}
    ${k('Margen bruto / ha', fm(o.margen / ha), '', o.margen >= 0 ? 'kpi-pos' : 'kpi-neg')}
    ${o.ten !== null && o.ten !== undefined ? k('Productivo / ha', fm((o.margen - o.ten) / ha)) + k('Tenencia / ha', fm(o.ten / ha)) : ''}
    ${o.costo ? k('Costo directo / ha', fnMoneda_(o.costo / ha, mon), 'alimentación + veterinaria + sueldos + honorarios') : ''}
    ${o.kg ? k('Kg producidos / ha', fn(o.kg / ha, 0) + ' kg', o.act === 'terminacion' ? 'con alimento que viene de afuera' : '') : ''}
    ${C ? k('Cabezas / ha', fn((o.act === 'cria' ? C.cabSinPie : C.cab) / ha, 2) + ' cab/ha', o.act === 'cria' ? 'sin terneros al pie' : 'existencia media de la campaña') + k('Carga animal (EV / ha)', fn(C.ev / ha, 2) + ' EV/ha', 'equivalente vaca') : ''}
  </div>`;
  if (C) h += `<div style="font-size:11px;color:var(--text3);margin-top:6px">Carga animal con la existencia media de la campaña: promedio de ${C.n} fechas (inicio ${fd(C.desde)}, cierre de cada mes y corte ${fd(C.hasta)}) = ${fn(o.act === 'cria' ? C.cabSinPie : C.cab, 0)} cab. y ${fn(C.ev, 0)} EV.${o.act === 'cria' ? ' Ternero al pie = 0 EV (va incluido en la vaca).' : ''}${o.act === 'terminacion' ? ' En Terminación los kg/ha son altos porque los corrales comen alimento que viene de afuera.' : ''} Hectáreas y coeficientes EV en <a href="javascript:void(0)" onclick="goto('superficie_actividad')">Hectáreas por actividad y EV</a>.</div>`;
  return h + `</div>`;
}
// ── Pantalla de carga: hectáreas por campaña/campo/actividad + coeficientes EV
const SUP_DEFAULT333_ = { '2026/2027': { 'el cencerro': { cria: 641, terminacion: 23 }, 'el misterio': { cria: 63, recria: 564, terminacion: 37 } } };
function buildSuperficie333_() {
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)));
  if (!S._supCamp) { const ac = camps.find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE') || camps[0]; S._supCamp = ac ? ac.campana_id : ''; }
  const camp = camps.find(c => String(c.campana_id) === String(S._supCamp));
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rows = (S.cache.superficie_actividad || []).filter(r => String(r.campana_id) === String(S._supCamp));
  const hayGuardado = rows.length > 0;
  const def = camp ? SUP_DEFAULT333_[camp.nombre] : null;
  const val = (cid, act) => { const r = rows.find(x => String(x.campo_id) === String(cid) && actNorm333_(x.actividad) === act); if (r) return Number(r.hectareas) || ''; if (!hayGuardado && def) { const c = campos.find(x => String(x.campo_id) === String(cid)); const d = c ? def[String(c.nombre).toLowerCase().trim()] : null; return d && d[act] ? d[act] : ''; } return ''; };
  let h = `<div class="panel"><div class="panel-title">🗺 Hectáreas por actividad</div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:10px">Hectáreas que usa cada actividad en cada campo, por campaña (pueden cambiar de un año a otro). Se usan para los resultados por hectárea y la carga animal en los dashboards, el Margen Bruto y el Informe al Directorio.</div>
    <div class="fgrid"><div class="fg"><label>Campaña</label><select onchange="S._supCamp=this.value;render()">${camps.map(c => `<option value="${c.campana_id}" ${String(c.campana_id) === String(S._supCamp) ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div></div>
    ${!hayGuardado ? `<div style="font-size:12px;color:var(--gold-text,#a67c00);margin-bottom:8px">Esta campaña todavía no tiene hectáreas guardadas${def ? ': te propongo las que me pasaste, revisalas y tocá Guardar' : ''}.</div>` : ''}
    <div class="tw"><table class="dt"><thead><tr><th>Campo</th>${ACTS333_.map(a => `<th class="tc">${a[1]} (ha)</th>`).join('')}<th class="tc">Total</th></tr></thead><tbody>`;
  const tot = { cria: 0, recria: 0, terminacion: 0 };
  campos.forEach(c => {
    let t = 0;
    h += `<tr><td style="font-weight:600">${c.nombre}</td>${ACTS333_.map(([k]) => { const v = val(c.campo_id, k); t += Number(v) || 0; tot[k] += Number(v) || 0; return `<td class="tc"><input type="number" class="sup333-in" data-campo="${c.campo_id}" data-act="${k}" value="${v}" min="0" step="0.1" style="width:110px;text-align:right" oninput="sup333Tot_()"></td>`; }).join('')}<td class="tc" style="font-weight:700" data-sup-tot="${c.campo_id}">${fn(t)}</td></tr>`;
  });
  h += `<tr style="background:var(--bg2);font-weight:800"><td>Total</td>${ACTS333_.map(([k]) => `<td class="tc" data-sup-act="${k}">${fn(tot[k])}</td>`).join('')}<td class="tc" data-sup-all="1">${fn(tot.cria + tot.recria + tot.terminacion)}</td></tr></tbody></table></div>
    <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-primary" id="sup333-guardar" onclick="sup333Guardar_()">💾 Guardar hectáreas de ${camp ? camp.nombre : ''}</button>
    <button class="btn btn-secondary" onclick="sup333CopiarAnterior_()">Copiar de la campaña anterior</button></div></div>`;
  const T = evTabla333_();
  h += `<div class="panel"><div class="panel-title">🐄 Coeficientes de Equivalente Vaca (EV)</div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:10px">Se usan para la carga animal (EV/ha) y en el Excel de stock mensual. Valores de referencia por categoría: cambialos si tu asesor usa otros. El ternero al pie va en 0 porque está incluido en la vaca hasta el destete: son los rodeos de terneros de Cría con el rodeo de la madre entre paréntesis, por ejemplo "Terneros (Vacas Rodeo 1)". Los demás rodeos de terneros (guachos, etc.) usan el EV de ternero o ternera.</div>
    <div class="tw"><table class="dt"><thead><tr><th>Categoría</th><th class="tc">EV</th><th class="tc">Referencia</th></tr></thead><tbody>
    ${EV_DEF333_.map(([c, d]) => `<tr><td style="font-weight:600">${c.charAt(0).toUpperCase() + c.slice(1)}</td><td class="tc"><input type="number" class="ev333-in" data-cat="${c}" value="${T[c]}" min="0" step="0.05" style="width:90px;text-align:right"></td><td class="tc" style="color:var(--text3)">${String(d).replace('.', ',')}</td></tr>`).join('')}
    </tbody></table></div>
    <button class="btn btn-primary" id="ev333-guardar" style="margin-top:10px" onclick="ev333Guardar_()">💾 Guardar coeficientes EV</button></div>`;
  return h;
}
function sup333Tot_() {
  const tc = {}, ta = { cria: 0, recria: 0, terminacion: 0 };
  document.querySelectorAll('.sup333-in').forEach(i => { const v = Number(i.value) || 0; tc[i.dataset.campo] = (tc[i.dataset.campo] || 0) + v; ta[i.dataset.act] += v; });
  Object.entries(tc).forEach(([c, v]) => { const e = document.querySelector(`[data-sup-tot="${c}"]`); if (e) e.textContent = fn(v); });
  Object.entries(ta).forEach(([a, v]) => { const e = document.querySelector(`[data-sup-act="${a}"]`); if (e) e.textContent = fn(v); });
  const e = document.querySelector('[data-sup-all]'); if (e) e.textContent = fn(ta.cria + ta.recria + ta.terminacion);
}
async function sup333Recargar_(ent) { invalidateCache(ent); try { await loadEntity(ent, true); } catch (e) { } S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null; render(); }
async function sup333Guardar_() {
  const btn = document.getElementById('sup333-guardar'); if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }
  try {
    const rows = (S.cache.superficie_actividad || []).filter(r => String(r.campana_id) === String(S._supCamp));
    for (const i of document.querySelectorAll('.sup333-in')) {
      const v = Number(i.value) || 0, cid = i.dataset.campo, act = i.dataset.act;
      const ex = rows.filter(r => String(r.campo_id) === String(cid) && actNorm333_(r.actividad) === act);
      if (ex.length) {
        if (Number(ex[0].hectareas) !== v) await apiCall('update', { body: { entity: 'superficie_actividad', id: ex[0].sup_id, data: { ...ex[0], hectareas: v } } });
        for (const r of ex.slice(1)) await apiCall('delete', { body: { entity: 'superficie_actividad', id: r.sup_id } });
      } else if (v > 0) {
        await apiCall('create', { body: { entity: 'superficie_actividad', data: { campana_id: S._supCamp, campo_id: cid, actividad: act, hectareas: v, observacion: '' } } });
      }
    }
    toast('✓ Hectáreas guardadas', 'ok'); await sup333Recargar_('superficie_actividad');
  } catch (err) {
    toast(/desconocida/i.test(err.message) ? 'El servidor todavía no tiene la hoja de hectáreas: hay que publicar el backend v34.' : err.message, 'err');
    if (btn) { btn.disabled = false; btn.textContent = '💾 Guardar hectáreas'; }
  }
}
function sup333CopiarAnterior_() {
  const camps = (S.cache.campanas || []).slice().sort((a, b) => String(a.fecha_inicio).localeCompare(String(b.fecha_inicio)));
  const i = camps.findIndex(c => String(c.campana_id) === String(S._supCamp));
  const ant = i > 0 ? camps[i - 1] : null;
  if (!ant) { toast('No hay campaña anterior.', 'err'); return; }
  const rows = (S.cache.superficie_actividad || []).filter(r => String(r.campana_id) === String(ant.campana_id));
  if (!rows.length) { toast('La campaña ' + ant.nombre + ' no tiene hectáreas cargadas.', 'err'); return; }
  document.querySelectorAll('.sup333-in').forEach(inp => { const r = rows.find(x => String(x.campo_id) === inp.dataset.campo && actNorm333_(x.actividad) === inp.dataset.act); inp.value = r ? Number(r.hectareas) || '' : ''; });
  sup333Tot_(); toast('Copiadas de ' + ant.nombre + '. Revisalas y tocá Guardar.', 'ok');
}
async function ev333Guardar_() {
  const btn = document.getElementById('ev333-guardar'); if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }
  try {
    const rows = S.cache.ev_coeficientes || [];
    for (const i of document.querySelectorAll('.ev333-in')) {
      const c = i.dataset.cat, v = Number(i.value);
      if (i.value === '' || isNaN(v)) continue;
      const ex = rows.find(r => String(r.categoria || '').toLowerCase().trim() === c);
      if (ex) { if (Number(ex.coef) !== v) await apiCall('update', { body: { entity: 'ev_coeficientes', id: ex.ev_id, data: { ...ex, coef: v } } }); }
      else await apiCall('create', { body: { entity: 'ev_coeficientes', data: { categoria: c, coef: v, observacion: '' } } });
    }
    toast('✓ Coeficientes EV guardados', 'ok'); await sup333Recargar_('ev_coeficientes');
  } catch (err) {
    toast(/desconocida/i.test(err.message) ? 'El servidor todavía no tiene la hoja de coeficientes EV: hay que publicar el backend v34.' : err.message, 'err');
    if (btn) { btn.disabled = false; btn.textContent = '💾 Guardar coeficientes EV'; }
  }
}
// ── MARGEN BRUTO ──────────────────────────────────────────────────────────
function periodoPreset_(preset) {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const pad = n => String(n).padStart(2, '0');
  if (preset === 'mes') {
    return { desde: `${y}-${pad(hoy.getMonth() + 1)}-01`, hasta: today() };
  }
  if (preset === 'anio_pasado') {
    return { desde: `${y - 1}-01-01`, hasta: `${y - 1}-12-31` };
  }
  // 'anio' (default)
  return { desde: `${y}-01-01`, hasta: today() };
}

async function calcularMargenBruto_() {
  // v340 -- Antes se le pedía al backend un cálculo ('margenBruto', ~6 segundos)
  // cuyo resultado NO se usaba en ningún lado: la pantalla calcula todo en el
  // navegador (calcMargenCriaCampana_, calcMargenRecriaCampana_,
  // calcMargenTerminacionCampana_). S.margenBruto quedó solo como marca de
  // "ya se preparó esta pantalla"; se deja la marca sin hacer el viaje.
  const { desde, hasta } = S.margenBrutoPeriodo;
  S.margenBruto = { local: true, desde, hasta };
}

// Convierte ventas e insumos a dólares usando la cotización BNA vigente en la fecha de CADA línea
// (la cesión por destete ya viene resuelta en dólares desde el backend, con el precio interno guardado en su momento).
function vistaUsdMargenBruto_(mb) {
  let ventasUsd = 0, ventasSinCotizacion = 0;
  const detalleVentas = (mb.ingresos.detalle_ventas || []).map(v => {
    const tc = tipoCambioVigente_(v.fecha);
    const importeUsd = tc ? v.importe / Number(tc.valor) : null;
    const precioUsd = tc && v.cant_animales ? v.precio_pactado / Number(tc.valor) : null;
    if (importeUsd == null) ventasSinCotizacion++; else ventasUsd += importeUsd;
    return Object.assign({}, v, { importe_usd: importeUsd, precio_pactado_usd: precioUsd });
  });

  let cesionUsd = 0;
  (mb.ingresos.detalle_destetes || []).forEach(d => { cesionUsd += d.valor_usd || 0; });

  let insumosUsd = 0, consumosSinCotizacion = 0;
  const porProductoUsd = {};
  (mb.egresos.detalle_consumos || []).forEach(c => {
    const tc = tipoCambioVigente_(c.fecha);
    if (tc) {
      const usd = c.costo_ars / Number(tc.valor);
      insumosUsd += usd;
      porProductoUsd[c.producto] = (porProductoUsd[c.producto] || 0) + usd;
    } else {
      consumosSinCotizacion++;
    }
  });

  const totalIngresosUsd = ventasUsd + cesionUsd;
  return {
    ventas: ventasUsd, ventasSinCotizacion,
    cesion: cesionUsd,
    total: totalIngresosUsd,
    insumos: insumosUsd, consumosSinCotizacion,
    detalle_por_producto: Object.keys(porProductoUsd).map(n => ({ producto: n, costo: porProductoUsd[n] })).sort((a, b) => b.costo - a.costo),
    detalle_ventas: detalleVentas,
    resultado: totalIngresosUsd - insumosUsd,
  };
}

// Panel de verificación de valuación — reutilizable para Cría, Recría y Terminación.
// Muestra EI, Cesiones recibidas, Cesiones enviadas y EF con resumen y detalle expandible.
function buildVerificacionValuacion_(titulo, detalle, fmFn, idPrefix) {
  const { filasEI=[], filasEF=[], filesCes=[], filesCesRec=[], filesCesEnv=[] } = detalle || {};
  const cesEnv  = filesCes.length ? filesCes : (filesCesEnv.length ? filesCesEnv : []);
  const cesRec  = filesCesRec.length ? filesCesRec : [];

  function tablaFilas_(filas, cols) {
    if (!filas.length) return '<div style="color:var(--text3);font-size:12px;padding:6px">Sin registros</div>';
    let t = `<div class="tw" style="margin-top:6px"><table class="dt" style="font-size:12px"><thead><tr>${cols.map(c=>`<th>${c.label}</th>`).join('')}</tr></thead><tbody>`;
    let tot = 0;
    filas.forEach(f => {
      t += `<tr>${cols.map(c => {
        const v = f[c.key];
        if (c.key==='total') { tot+=Number(v)||0; return `<td class="tr"><strong>${fmFn(v)}</strong></td>`; }
        if (c.fmt==='num') return `<td class="tc">${fn(v||0)}</td>`;
        if (c.fmt==='$') return `<td class="tc">$ ${fn(v||0)}</td>`;
        if (c.fmt==='date') return `<td>${fd(v)}</td>`;
        return `<td>${v||'—'}</td>`;
      }).join('')}</tr>`;
    });
    t += `<tr style="background:var(--bg2);font-weight:700"><td colspan="${cols.length-1}">TOTAL</td><td class="tr">${fmFn(tot)}</td></tr>`;
    t += `</tbody></table></div>`;
    return t;
  }

  const colsEI   = [{key:'fecha',label:'Fecha',fmt:'date'},{key:'rodeo',label:'Rodeo'},{key:'cant',label:'Cabezas',fmt:'num'},{key:'precio',label:'Precio/cab',fmt:'$'},{key:'total',label:'Total'}];
  const colsEF   = [{key:'rodeo',label:'Rodeo'},{key:'cant',label:'Cabezas',fmt:'num'},{key:'precio',label:'Precio/cab est.',fmt:'$'},{key:'total',label:'Total'}];
  const colsCes  = [{key:'fecha',label:'Fecha',fmt:'date'},{key:'rodeo',label:'Rodeo origen'},{key:'destino',label:'Rodeo destino'},{key:'cant',label:'Cab.',fmt:'num'},{key:'peso',label:'Kg prom',fmt:'num'},{key:'precioKg',label:'$/kg',fmt:'$'},{key:'total',label:'Total'}];

  const totEI  = filasEI.reduce((s,f)=>s+f.total,0);
  const totEF  = filasEF.reduce((s,f)=>s+f.total,0);
  const totCEn = cesEnv.reduce((s,f)=>s+f.total,0);
  const totCRe = cesRec.reduce((s,f)=>s+f.total,0);

  let h = `<div class="panel" style="border:1px solid var(--border2)">
    <div class="panel-title" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center" onclick="document.getElementById('${idPrefix}-det').classList.toggle('hidden')">
      🔍 ${titulo} — Verificación de valuación
      <span style="font-size:12px;color:var(--text3)">▾ expandir / colapsar</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
      <div style="background:var(--bg2);border-radius:8px;padding:7px 14px;font-size:13px"><span style="color:var(--text3)">EI:</span> <strong>${fmFn(totEI)}</strong> <span style="color:var(--text3);font-size:11px">(${filasEI.length} reg.)</span></div>
      ${cesRec.length?`<div style="background:var(--bg2);border-radius:8px;padding:7px 14px;font-size:13px"><span style="color:var(--text3)">Ces. recibidas:</span> <strong>${fmFn(totCRe)}</strong> <span style="color:var(--text3);font-size:11px">(${cesRec.length} reg.)</span></div>`:''}
      ${cesEnv.length?`<div style="background:var(--bg2);border-radius:8px;padding:7px 14px;font-size:13px"><span style="color:var(--text3)">Ces. enviadas:</span> <strong>${fmFn(totCEn)}</strong> <span style="color:var(--text3);font-size:11px">(${cesEnv.length} reg.)</span></div>`:''}
      <div style="background:var(--bg2);border-radius:8px;padding:7px 14px;font-size:13px"><span style="color:var(--text3)">EF:</span> <strong>${fmFn(totEF)}</strong> <span style="color:var(--text3);font-size:11px">(${filasEF.length} rodeos)</span></div>
    </div>
    <div id="${idPrefix}-det" class="hidden">
      ${filasEI.length?`<div style="font-weight:600;font-size:12.5px;margin-top:8px">📋 Saldo inicial (EI)</div>${tablaFilas_(filasEI, colsEI)}`:''}
      ${cesRec.length?`<div style="font-weight:600;font-size:12.5px;margin-top:8px">⬇ Cesiones recibidas</div>${tablaFilas_(cesRec, colsCes)}`:''}
      ${cesEnv.length?`<div style="font-weight:600;font-size:12.5px;margin-top:8px">⬆ Cesiones enviadas</div>${tablaFilas_(cesEnv, colsCes)}`:''}
      ${filasEF.length?`<div style="font-weight:600;font-size:12.5px;margin-top:8px">📦 Stock final valorizado (EF)</div>${tablaFilas_(filasEF, colsEF)}`:''}
    </div>
  </div>`;
  return h;
}

// ─────────────────────────────────────────────────────────────────────────
// CÁLCULO DE MARGEN BRUTO POR CAMPAÑA — versiones "puras" para el consolidado
// ─────────────────────────────────────────────────────────────────────────
// Las tres funciones de acá abajo (calcMargenCriaCampana_/calcMargenRecriaCampana_/
// calcMargenTerminacionCampana_) son una COPIA FIEL de la lógica que ya vive y
// está probada adentro de buildDashboard() (Cría), buildRecriaDashboard() (bloque
// "MARGEN BRUTO RECRÍA — POR CAMPAÑA") y buildEngordeDashboard_() (Terminación) —
// misma fórmula, mismo criterio de valorización, mismos 3 niveles de precio en
// cesiones, etc. No se tocó ni una línea de esos tres dashboards: se agregaron
// estas funciones nuevas, separadas, para que el consolidado (buildMargenBruto)
// pueda pedir el margen de UNA campaña puntual sin depender de qué campaña
// tenga elegida cada dashboard en su propio selector (S._dashCampana,
// S.rcDashCampana, S._dashEngCampana) — que es justo lo que hacía que el
// consolidado no cerrara: cada actividad podía estar mostrando una campaña
// distinta sin ningún aviso.
// Reciben SIEMPRE un campana_id real (del catálogo de Campañas) y una fecha de
// corte — nunca un filtro de Campo (el consolidado siempre suma TODOS los
// campos de cada actividad). Devuelven el mismo shape de objeto que ya usan
// S._resultCria/_resultRecria/_resultEng, así el resto de buildMargenBruto
// (tablas de detalle, Excel, etc.) no necesita ningún cambio.

function calcMargenCriaCampana_(campanaId, corte) {
  _memoEiCriaCampana_ = {}; // v315
  const corteCria = corte || today();
  const campanasCat = S.cache.campanas || [];
  const campSelecObj = campanasCat.find(c => String(c.campana_id) === String(campanaId));
  const esCampanaActivaCria = !!(campSelecObj && (campSelecObj.activa===true || String(campSelecObj.activa).toUpperCase()==='TRUE'));
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  // v320 -- S.cache.productos puede no estar cargado todavía al abrir el Margen
  // Bruto: sin categoría, toda la Veterinaria caía en Alimentación. Se usa el catálogo.
  const productos = ((S.cache.productos && S.cache.productos.length) ? S.cache.productos : ((S.catalogs && S.catalogs.productos) || []));
  const pesadas = (S.cache.pesadas || []).filter(p => (p.fecha||'') <= corteCria);
  const rodeosPorId = Object.fromEntries(rodeos.map(r=>[String(r.rodeo_id),r]));
  const rodeosCria = rodeos.filter(r => normAct_(r.actividad)==='cria');
  const rodeosCriaIds = new Set(rodeosCria.map(r=>String(r.rodeo_id)));
  const prodPorId = Object.fromEntries((productos||[]).map(p=>[String(p.producto_id),p]));

  const movs     = (S.cache.movimientos || []).filter(m => (!esCampanaActivaCria || (m.fecha||'') <= corteCria) && campanaEfectiva_(m.fecha, m.campana_id)===String(campanaId));
  const ventas   = (S.cache.ventas || []).filter(v => (!esCampanaActivaCria || (v.fecha_salida||'') <= corteCria) && campanaEfectiva_(v.fecha_salida, v.campana_id)===String(campanaId));
  const consumos = (S.cache.consumos_insumos || []).filter(c => (!esCampanaActivaCria || (c.fecha||'') <= corteCria) && campanaEfectiva_(c.fecha, c.campana_id)===String(campanaId));
  const comprasH = comprasHacGetAll_().filter(c => (!esCampanaActivaCria || (c.fecha||'') <= corteCria) && campanaEfectiva_(c.fecha, c.campana_id)===String(campanaId));
  const mortandadCria = (S.cache.mortandad || []).filter(m => (!esCampanaActivaCria || (m.fecha||'') <= corteCria) && campanaEfectiva_(m.fecha, m.campana_id)===String(campanaId));

  const ventasCria = ventas.filter(v => rodeosCriaIds.has(String(v.rodeo_id)));
  const cesiones = movs.filter(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
    const origen  = rodeosPorId[String(m.rodeo_origen_id)];
    const destino = rodeosPorId[String(m.rodeo_destino_id)];
    return origen && normAct_(origen.actividad)==='cria' &&
           destino && (normAct_(destino.actividad)==='recria'||normAct_(destino.actividad)==='engorde'||normAct_(destino.actividad)==='terminacion');
  });
  const reposicionVientres = movs.filter(m => {
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') return false;
    const origen  = rodeosPorId[String(m.rodeo_origen_id)];
    const destino = rodeosPorId[String(m.rodeo_destino_id)];
    return origen && normAct_(origen.actividad)==='recria' &&
           destino && normAct_(destino.actividad)==='cria' &&
           rodeosCriaIds.has(String(m.rodeo_destino_id));
  });

  const stockPorRodeo = Object.assign({}, eiCriaCampana_(campanaId).stockPorRodeo);
  movs.forEach(m => {
    const cant = Number(m.cantidad)||0;
    // v22: esAltaPorParicion_ ya cubre 'Nacimiento' (nuevo) y 'Saldo inicial'
    // + tag (viejo) — se saca el "if (m.tipo==='Saldo inicial')" de afuera,
    // que antes tapaba a los nacimientos nuevos (fallan ese chequeo de tipo
    // antes de llegar siquiera a esAltaPorParicion_) y los dejaba sin sumar
    // al stock. Un 'Saldo inicial' real (no nacimiento) sigue sin sumar acá
    // — ya está contado en la EI heredada de más arriba — mismo resultado
    // que antes para ese caso.
    if (esAltaPorParicion_(m)) {
      stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    } else if (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') {
      if (m.rodeo_origen_id)  stockPorRodeo[String(m.rodeo_origen_id)]  = (stockPorRodeo[String(m.rodeo_origen_id)] ||0) - cant;
      if (m.rodeo_destino_id) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    }
  });
  ventas.forEach(v => { stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  mortandadCria.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });

  const fechaValoracionCampSelec = !esCampanaActivaCria && campSelecObj && campSelecObj.fecha_fin ? campSelecObj.fecha_fin : corteCria;
  let stockValCriaARS = 0;
  const stockDetalleRows = [];
  rodeosCria.forEach(r => {
    const stock = Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0);
    if (!stock) return;
    const val = valorizarRodeoAFecha_(r, stock, fechaValoracionCampSelec);
    stockValCriaARS += val;
    stockDetalleRows.push({ rodeo: r, stock, val });
  });

  const saldosIniciales = movs.filter(m => m.tipo === 'Saldo inicial' && !esAltaPorParicion_(m) && rodeosCriaIds.has(String(m.rodeo_destino_id)));
  const campAnteriorObj = campanaAnteriorA_(campanaId);
  const eiHeredadoStockPorRodeo = campAnteriorObj ? efCriaCampanaStockPorRodeo_(campAnteriorObj.campana_id) : {};
  const eiHeredadoARS = campAnteriorObj ? valorizarStockPorRodeoAFecha_(eiHeredadoStockPorRodeo, rodeosCria, campAnteriorObj.fecha_fin) : 0;

  const altasParicionCria = movs.filter(m => esAltaPorParicion_(m) && rodeosCriaIds.has(String(m.rodeo_destino_id)));
  const nacCabCria = altasParicionCria.reduce((s,m) => s+(Number(m.cantidad)||0), 0);

  const eiCabCria = rodeosCria.reduce((s,r) => s+(eiHeredadoStockPorRodeo[String(r.rodeo_id)]||0), 0) + saldosIniciales.reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  const efCabCria = stockDetalleRows.reduce((s,r) => s+(Number(r.stock)||0), 0);
  const clasCria = clasificarTrasladosActividad_(rodeosCriaIds, movs);
  const ventasCabCria = ventasCria.reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  const mortCabCria = mortandadCria.filter(m => rodeosCriaIds.has(String(m.rodeo_id)) && !esMortandadPorParicion_(m)).reduce((s,m) => s + (Number(m.cantidad)||1), 0);
  const fechaDesdeSueldosCria = campSelecObj && campSelecObj.fecha_inicio ? campSelecObj.fecha_inicio : '0000-01-01';

  function calcEnMoneda(moneda) {
    const totalVentas = ventasCria.reduce((s,v) => s + convertirAMoneda_(Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0, v.fecha_salida, moneda), 0);
    const totalCesiones = cesiones.reduce((s,m) => {
      const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
      const precioKg = Number(m.precio_kg)||0, precioCabeza = Number(m.precio_cabeza)||0;
      let importeARS;
      if (precioCabeza > 0) importeARS = cant * precioCabeza;
      else if (precioKg && peso) importeARS = cant * peso * precioKg;
      else if (precioKg && !peso) {
        const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        importeARS = cant * (pr[0]?Number(pr[0].peso_prom_kg)||0:0) * precioKg;
      } else {
        const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
        const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        importeARS = valorizarRodeo_(rodeo||{categoria:(rodeo?.categoria||'').toLowerCase()}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
      }
      return s + convertirAMoneda_(importeARS, m.fecha, moneda);
    }, 0);
    const totalReposicionVientres = reposicionVientres.reduce((s,m) => {
      const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
      const precioKg = Number(m.precio_kg)||0, precioCabeza = Number(m.precio_cabeza)||0;
      let importeARS;
      if (precioCabeza > 0) importeARS = cant * precioCabeza;
      else if (precioKg && peso) importeARS = cant * peso * precioKg;
      else if (precioKg && !peso) {
        const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        importeARS = cant * (pr[0]?Number(pr[0].peso_prom_kg)||0:0) * precioKg;
      } else {
        const rodeo = rodeosPorId[String(m.rodeo_origen_id)];
        const pr = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        importeARS = valorizarRodeo_(rodeo||{categoria:'vaquillona'}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
      }
      return s + convertirAMoneda_(importeARS, m.fecha, moneda);
    }, 0);
    const stockValCria = convertirAMoneda_(stockValCriaARS, fechaValoracionCampSelec, moneda);
    const totalIngresos = totalVentas + totalCesiones + stockValCria;

    const totalSaldoInicial = convertirAMoneda_(eiHeredadoARS, campAnteriorObj ? campAnteriorObj.fecha_fin : corteCria, moneda) + saldosIniciales.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);
    const nacImpCria = altasParicionCria.reduce((s,m) => {
      const rodeoDest = rodeosPorId[String(m.rodeo_destino_id)];
      if (!rodeoDest) return s;
      const pd = pesadas.filter(p=>String(p.rodeo_id)===String(rodeoDest.rodeo_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      const importeARS = valorizarRodeo_(rodeoDest, Number(m.cantidad)||0, pd[0]?Number(pd[0].peso_prom_kg)||0:0);
      return s + convertirAMoneda_(importeARS, m.fecha, moneda);
    }, 0);
    const totalCompras = comprasH.reduce((s,c) => s + convertirAMoneda_(Number(c.importe_total)||0, c.fecha, moneda), 0);
    let totalAlim = 0, totalVeter = 0;
    const consumosCria = consumos.filter(c => rodeosCriaIds.has(String(c.rodeo_id)));
    consumosCria.forEach(c => {
      const prod = prodPorId[String(c.producto_id)];
      const cat = (prod?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const costoARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
      const costo = convertirAMoneda_(costoARS, c.fecha, moneda);
      if (cat.includes('veterin')||cat.includes('sanid')) totalVeter += costo; else totalAlim += costo;
    });
    const totalSueldosCria = sueldoTotalActividad_('cria', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
    , moneda);
  const totalSueldosCria_hv = honorariosTotalActividad_('cria', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
    , moneda); // v275
  totalVeter += gastosVetTotalActividad_('cria', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldosCria.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaValoracionCampSelec.slice(0,7)
    , moneda); // v285 -- gastos de veterinaria de las facturas (globales de Cría)
    const totalEgresos = totalSaldoInicial + totalCompras + totalReposicionVientres + totalAlim + totalVeter + totalSueldosCria + totalSueldosCria_hv;
    return { ing: totalIngresos, eg: totalEgresos, margen: totalIngresos - totalEgresos, ingVentas: totalVentas, ingCesiones: totalCesiones, ef: stockValCria, ei: totalSaldoInicial, compras: totalCompras, reposicionVientres: totalReposicionVientres, egAlim: totalAlim, egVet: totalVeter, egSueldos: totalSueldosCria, egHonVet: totalSueldosCria_hv, nacImp: nacImpCria };
  }

  const ars = calcEnMoneda('ARS');
  const usd = calcEnMoneda('USD');
  // v328 -- resultado por tenencia y kilos producidos
  const tenA = tenencia328_(eiHeredadoStockPorRodeo, rodeosCria, campAnteriorObj ? campAnteriorObj.fecha_fin : null, saldosIniciales, fechaValoracionCampSelec, 'ARS');
  const tenU = tenencia328_(eiHeredadoStockPorRodeo, rodeosCria, campAnteriorObj ? campAnteriorObj.fecha_fin : null, saldosIniciales, fechaValoracionCampSelec, 'USD');
  usd.ten = tenU.ten;
  let kg328 = null; try { kg328 = kgCria328_(campanaId, corteCria, ''); } catch (e) { console.warn('kg Cría', e); }

  return {
    ten: tenA.ten, tenUSD: tenU.ten, tenDet: { ARS: tenA, USD: tenU }, kgCria: kg328,
    ing: ars.ing, eg: ars.eg, margen: ars.margen, ingUSD: usd.ing, egUSD: usd.eg, margenUSD: usd.margen,
    usd: usd, // v320 -- detalle en U$S (transferencias internas del consolidado)
    ingVentas: ars.ingVentas, ingCesiones: ars.ingCesiones, ef: ars.ef,
    ei: ars.ei, compras: ars.compras, reposicionVientres: ars.reposicionVientres, egAlim: ars.egAlim, egVet: ars.egVet, egSueldos: ars.egSueldos, egHonVet: ars.egHonVet,
    cantVentas: ventasCria.length,
    eiCab: eiCabCria, efCab: efCabCria, nacCab: nacCabCria, nacImp: ars.nacImp,
    comprasCab: clasCria.compras, cesRecCab: clasCria.cesionesRecibidas, cesEnvCab: clasCria.cesionesEnviadas,
    ventasCab: ventasCabCria, mortCab: mortCabCria,
  };
}

function calcMargenRecriaCampana_(campanaId, corte) {
  _memoEiRecriaCampana_ = {}; // v315
  const corteRecria = corte || today();
  const campanasCat = S.cache.campanas || [];
  const campSelecObj = campanasCat.find(c => String(c.campana_id) === String(campanaId));
  const esCampanaActivaRecria = !!(campSelecObj && (campSelecObj.activa===true || String(campSelecObj.activa).toUpperCase()==='TRUE'));
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const rodeosAllMap = Object.fromEntries(rodeosAll.map(r=>[String(r.rodeo_id),r]));
  const productos  = (S.catalogs&&S.catalogs.productos)||[];
  const rodeosRecArr = rodeosAll.filter(r => normAct_(r.actividad)==='recria');
  const rodeosRecSet = new Set(rodeosRecArr.map(r=>String(r.rodeo_id)));

  const movsCampana = (S.cache.movimientos||[]).filter(m =>
    (!esCampanaActivaRecria || (m.fecha||'') <= corteRecria) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId) &&
    (rodeosRecSet.has(String(m.rodeo_destino_id)) || rodeosRecSet.has(String(m.rodeo_origen_id)))
  );
  const ventasCampana = (S.cache.ventas||[]).filter(v =>
    (!esCampanaActivaRecria || (v.fecha_salida||'') <= corteRecria) &&
    campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campanaId) &&
    rodeosRecSet.has(String(v.rodeo_id))
  );
  const egresosCampana = (S.cache.egresos_recria||[]).filter(e =>
    (!esCampanaActivaRecria || (e.fecha||'') <= corteRecria) &&
    campanaEfectiva_(e.fecha, e.campana_id) === String(campanaId) &&
    rodeosRecSet.has(String(e.rodeo_id))
  );
  const consumosCampana = (S.cache.consumos_insumos||[]).filter(c =>
    (!esCampanaActivaRecria || (c.fecha||'') <= corteRecria) &&
    campanaEfectiva_(c.fecha, c.campana_id) === String(campanaId) &&
    rodeosRecSet.has(String(c.rodeo_id))
  );
  const mortandadCampana = (S.cache.mortandad||[]).filter(m =>
    (!esCampanaActivaRecria || (m.fecha||'') <= corteRecria) &&
    campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId) &&
    rodeosRecSet.has(String(m.rodeo_id))
  );

  const eiStockPorRodeo = eiRecriaCampana_(campanaId).stockPorRodeo;
  const stockPorRodeo = Object.assign({}, eiStockPorRodeo);
  movsCampana.forEach(m => {
    if (m.tipo === 'Saldo inicial') return;
    const cant = Number(m.cantidad)||0;
    if (rodeosRecSet.has(String(m.rodeo_destino_id))) stockPorRodeo[String(m.rodeo_destino_id)] = (stockPorRodeo[String(m.rodeo_destino_id)]||0) + cant;
    if (rodeosRecSet.has(String(m.rodeo_origen_id))) stockPorRodeo[String(m.rodeo_origen_id)] = (stockPorRodeo[String(m.rodeo_origen_id)]||0) - cant;
  });
  ventasCampana.forEach(v => { stockPorRodeo[String(v.rodeo_id)] = (stockPorRodeo[String(v.rodeo_id)]||0) - (Number(v.cant_animales)||0); });
  mortandadCampana.forEach(m => { if (esMortandadPorParicion_(m)) return; stockPorRodeo[String(m.rodeo_id)] = (stockPorRodeo[String(m.rodeo_id)]||0) - (Number(m.cantidad)||1); });

  const fechaValorEF = !esCampanaActivaRecria && campSelecObj && campSelecObj.fecha_fin ? campSelecObj.fecha_fin : corteRecria;
  const campAnteriorObj = campanaAnteriorA_(campanaId);
  const heredadoStockPorRodeo = campAnteriorObj ? efRecriaCampanaStockPorRodeo_(campAnteriorObj.campana_id) : {};
  const propiosEI = eiRecriaCampana_(campanaId).propios;
  let eiHeredadoARS = 0;
  if (campAnteriorObj) {
    rodeosRecArr.forEach(r => {
      const cant = heredadoStockPorRodeo[String(r.rodeo_id)]||0;
      if (!cant) return;
      eiHeredadoARS += valorizarRodeoAFecha_(r, cant, campAnteriorObj.fecha_fin);
    });
  }
  const fechaDesdeSueldos = campSelecObj && campSelecObj.fecha_inicio ? campSelecObj.fecha_inicio : '0000-01-01';
  const clasRec = clasificarTrasladosActividad_(rodeosRecSet, movsCampana);
  const ventasCab = ventasCampana.reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
  const mortCab = mortandadCampana.reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const eiCab = Array.from(rodeosRecSet).reduce((s,rid) => s + (eiStockPorRodeo[rid]||0), 0);
  const efCab = Array.from(rodeosRecSet).reduce((s,rid) => s + Math.max(0, stockPorRodeo[rid]||0), 0);

  function calcEnMoneda(moneda) {
    let ingVentas = 0;
    ventasCampana.forEach(v => {
      const imp = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
      ingVentas += convertirAMoneda_(imp, v.fecha_salida, moneda);
    });
    let ingCesionEng = 0;
    egresosCampana.filter(e=>e.destino==='Engorde').forEach(e=>{
      const cant=Number(e.cant_animales)||0; let peso=Number(e.peso_prom_kg)||0;
      const precioKg=Number(e.precio_kg_cesion)||0, precioCabeza=Number(e.precio_cabeza_cesion)||0;
      let imp=0;
      if (precioCabeza>0) imp = cant*precioCabeza;
      else if (precioKg&&peso) imp = cant*peso*precioKg;
      else if (precioKg&&!peso) {
        const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        imp = cant*peso*precioKg;
      } else {
        const origen = rodeosAllMap[String(e.rodeo_id)];
        const pp=(S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(e.rodeo_id)&&String(p.fecha)<=String(e.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        peso=pp[0]?Number(pp[0].peso_prom_kg)||0:0;
        imp = valorizarRodeo_(origen||{categoria:'novillito'}, cant, peso);
      }
      ingCesionEng += convertirAMoneda_(imp, e.fecha, moneda);
    });
    let ingReposicionACria = 0;
    movsCampana.filter(m=>{
      if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
      const or = rodeosAllMap[String(m.rodeo_origen_id)];
      const de = rodeosAllMap[String(m.rodeo_destino_id)];
      return or&&normAct_(or.actividad)==='recria'&&de&&normAct_(de.actividad)==='cria'&&rodeosRecSet.has(String(m.rodeo_origen_id));
    }).forEach(m=>{
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
      const precioCabeza=Number(m.precio_cabeza)||0, precioKg=Number(m.precio_kg)||0;
      let total=0, pesoUsado=peso;
      if (precioCabeza>0) total=cant*precioCabeza;
      else if (precioKg&&peso) total=cant*peso*precioKg;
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
      ingReposicionACria += convertirAMoneda_(total, m.fecha, moneda);
    });
    let stockValRecria = 0;
    rodeosRecArr.forEach(r=>{
      const stock = Math.max(0, stockPorRodeo[String(r.rodeo_id)]||0);
      if (!stock) return;
      stockValRecria += convertirAMoneda_(valorizarRodeoAFecha_(r, stock, fechaValorEF), fechaValorEF, moneda);
    });
    const totalIngresos = ingVentas + ingCesionEng + ingReposicionACria + stockValRecria;

    const totalEI = convertirAMoneda_(eiHeredadoARS, campAnteriorObj ? campAnteriorObj.fecha_fin : corteRecria, moneda)
      + propiosEI.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);
    let egCesionCria = 0;
    movsCampana.filter(m=>{
      if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
      const or = rodeosAllMap[String(m.rodeo_origen_id)];
      const de = rodeosAllMap[String(m.rodeo_destino_id)];
      return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&rodeosRecSet.has(String(m.rodeo_destino_id));
    }).forEach(m=>{
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0;
      const precioCabeza=Number(m.precio_cabeza)||0, precioKg=Number(m.precio_kg)||0;
      let total=0, pesoUsado=peso;
      if (precioCabeza>0) total=cant*precioCabeza;
      else if (precioKg&&peso) total=cant*peso*precioKg;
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
    });
    // Compra externa directa a un rodeo de Recría (Movimiento que no es Saldo
    // inicial ni Traslado — ej. una compra cargada a mano) — el panel "por
    // campaña" de Recría no tenía este término (a diferencia del acumulado
    // histórico viejo), así que quedaba afuera del margen. Se agrega acá.
    const egCompraExt = movsCampana.filter(m=>rodeosRecSet.has(String(m.rodeo_destino_id))&&m.tipo!=='Saldo inicial'&&m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual')
      .reduce((s,m)=>s+convertirAMoneda_((Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0), m.fecha, moneda), 0);
    let egAlim = 0, egVet = 0;
    consumosCampana.forEach(c=>{
      const prod = productos.find(p=>String(p.producto_id)===String(c.producto_id));
      const costoARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
      const costo = convertirAMoneda_(costoARS, c.fecha, moneda);
      if (prod&&prod.categoria==='Veterinaria') egVet += costo; else egAlim += costo;
    });
    const egSueldos = sueldoTotalActividad_('recria', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldos.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaValorEF.slice(0,7)
    , moneda);
  const egSueldos_hv = honorariosTotalActividad_('recria', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldos.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaValorEF.slice(0,7)
    , moneda); // v275
    const totalEgresos = totalEI + egCesionCria + egCompraExt + egAlim + egVet + egSueldos + egSueldos_hv;
    return { ing: totalIngresos, eg: totalEgresos, margen: totalIngresos - totalEgresos, ingVentas, ingCesEng: ingCesionEng, ingReposicionACria, ef: stockValRecria, ei: totalEI, egCesionCria, egCompraExt, egAlim, egVet, egSueldos, egHonVet: egSueldos_hv };
  }

  const ars = calcEnMoneda('ARS');
  const usd = calcEnMoneda('USD');
  const tenA = tenencia328_(heredadoStockPorRodeo, rodeosRecArr, campAnteriorObj ? campAnteriorObj.fecha_fin : null, propiosEI, fechaValorEF, 'ARS'); // v328
  const tenU = tenencia328_(heredadoStockPorRodeo, rodeosRecArr, campAnteriorObj ? campAnteriorObj.fecha_fin : null, propiosEI, fechaValorEF, 'USD');
  usd.ten = tenU.ten;

  return {
    ten: tenA.ten, tenUSD: tenU.ten, tenDet: { ARS: tenA, USD: tenU },
    ing: ars.ing, eg: ars.eg, margen: ars.margen, ingUSD: usd.ing, egUSD: usd.eg, margenUSD: usd.margen,
    usd: usd, // v320
    ingVentas: ars.ingVentas, ingCesEng: ars.ingCesEng, ingReposicionACria: ars.ingReposicionACria, ef: ars.ef,
    ei: ars.ei, egCesionCria: ars.egCesionCria, egCompraExt: ars.egCompraExt, egAlim: ars.egAlim, egVet: ars.egVet, egSueldos: ars.egSueldos, egHonVet: ars.egHonVet,
    eiCab: eiCab, efCab: efCab, nacCab: 0, nacImp: 0,
    comprasCab: clasRec.compras, cesRecCab: clasRec.cesionesRecibidas, cesEnvCab: clasRec.cesionesEnviadas,
    ventasCab: ventasCab, mortCab: mortCab,
  };
}

function calcMargenTerminacionCampana_(campanaId, corte) {
  _memoEiTerminacionCampana_ = {}; // v315
  const corteEng = corte || today();
  const campanasCat = S.cache.campanas || [];
  const campanaObj = campanasCat.find(c => String(c.campana_id) === String(campanaId));
  const esCampanaActivaEng = !!(campanaObj && (campanaObj.activa===true || String(campanaObj.activa).toUpperCase()==='TRUE'));
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const pesadas = S.cache.pesadas || [];
  const productosAll = (S.catalogs && S.catalogs.productos) || (S.cache.productos || []);
  const prodPorId = Object.fromEntries(productosAll.map(p=>[String(p.producto_id),p]));
  const rodeosEng = rodeosEngordeValidos_();
  const rodeosEngIds = new Set(rodeosEng.map(r=>String(r.rodeo_id)));

  // Filtro por campaña — igual que filtroCampanaEng_, pero recibiendo el
  // campana_id directo (acá no hace falta el puente por nombre que usa
  // buildEngordeDashboard_, porque ya partimos del catálogo real).
  const filtroCampana = (fecha, campanaIdGuardado) => {
    if (!campanaObj) return (fecha||'') <= corteEng;
    if (esCampanaActivaEng && (fecha||'') > corteEng) return false;
    return campanaEfectiva_(fecha, campanaIdGuardado) === String(campanaObj.campana_id);
  };

  const ventasEng = (S.cache.ventas||[]).filter(v => rodeosEngIds.has(String(v.rodeo_id)) && filtroCampana(v.fecha_salida, v.campana_id));
  const fechaValorEFTerm = (esCampanaActivaEng || !campanaObj) ? corteEng : (campanaObj.fecha_fin || corteEng);
  const stockDetalleRows = [];
  let stockValEngARS = 0;
  if (campanaObj) {
    const efPorRodeoTerm = efTerminacionCampanaStockPorRodeo_(campanaObj.campana_id);
    rodeosEng.forEach(r => {
      const stock = Math.max(0, efPorRodeoTerm[String(r.rodeo_id)]||0);
      if (!stock) return;
      const val = valorizarRodeoAFecha_(r, stock, fechaValorEFTerm);
      stockValEngARS += val;
      stockDetalleRows.push({ rodeo: r, stock, val });
    });
  } else {
    const stockACorteEng = stockPorRodeoACorte_(corteEng);
    rodeosEng.forEach(r => {
      const stock = Math.max(0, stockACorteEng[String(r.rodeo_id)]||0);
      if (!stock) return;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, corteEng);
      const val = valorizarRodeo_(r, stock, pesoP);
      stockValEngARS += val;
      stockDetalleRows.push({ rodeo: r, stock, val });
    });
  }

  const movs = (S.cache.movimientos || []).filter(m => filtroCampana(m.fecha, m.campana_id));
  const saldosIni = movs.filter(m => m.tipo==='Saldo inicial' && rodeosEngIds.has(String(m.rodeo_destino_id)));
  const cesionesRecTrasla = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && rodeosEngIds.has(String(m.rodeo_destino_id)) && !rodeosEngIds.has(String(m.rodeo_origen_id)));
  const egresosRecRaw = (S.cache.egresos_recria || []).filter(e => filtroCampana(e.fecha, e.campana_id));
  const cesionesRec = egresosRecRaw.filter(e => {
    if (e.destino !== 'Engorde' || !rodeosEngIds.has(String(e.rodeo_destino_id||''))) return false;
    const tieneTrasladoReal = cesionesRecTrasla.some(m =>
      String(m.fecha) === String(e.fecha) && String(m.rodeo_origen_id) === String(e.rodeo_id) &&
      String(m.rodeo_destino_id) === String(e.rodeo_destino_id) && Number(m.cantidad) === Number(e.cant_animales)
    );
    return !tieneTrasladoReal;
  });

  const campAnteriorTerm = campanaObj ? campanaAnteriorA_(campanaObj.campana_id) : null;
  const heredadoStockTerm = campAnteriorTerm ? efTerminacionCampanaStockPorRodeo_(campAnteriorTerm.campana_id) : {};
  let eiHeredadoARSTerm = 0;
  if (campAnteriorTerm) {
    rodeosEng.forEach(r => {
      const cant = heredadoStockTerm[String(r.rodeo_id)]||0;
      if (!cant) return;
      eiHeredadoARSTerm += valorizarRodeoAFecha_(r, cant, campAnteriorTerm.fecha_fin);
    });
  }
  const propiosEITerm = campanaObj ? eiTerminacionCampana_(campanaObj.campana_id).propios : [];
  const cesionesInternas = movs.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && rodeosEngIds.has(String(m.rodeo_destino_id)) && rodeosEngIds.has(String(m.rodeo_origen_id)));
  const comprasEng = comprasHacGetAll_().filter(c => filtroCampana(c.fecha, c.campana_id));
  const consumos = (S.cache.consumos_insumos||[]).filter(c=>rodeosEngIds.has(String(c.rodeo_id)) && filtroCampana(c.fecha, c.campana_id));
  const fechaDesdeSueldosEng = campanaObj && campanaObj.fecha_inicio ? campanaObj.fecha_inicio : '0000-01-01';
  const fechaHastaSueldosEng = fechaValorEFTerm;

  const eiCabEng = campanaObj
    ? Array.from(rodeosEngIds).reduce((s,rid) => s + (eiTerminacionCampana_(campanaObj.campana_id).stockPorRodeo[rid]||0), 0)
    : saldosIni.reduce((s,m) => s+(Number(m.cantidad)||0), 0);
  const efCabEng = campanaObj
    ? Array.from(rodeosEngIds).reduce((s,rid) => s + Math.max(0, efTerminacionCampanaStockPorRodeo_(campanaObj.campana_id)[rid]||0), 0)
    : stockDetalleRows.reduce((s,r) => s+(Number(r.stock)||0), 0);
  const clasEng = clasificarTrasladosActividad_(rodeosEngIds, movs);
  const ventasCabEng = ventasEng.reduce((s,v) => s + (Number(v.cant_animales)||0), 0);
  const mortCabEng = (S.cache.mortandad||[]).filter(m => rodeosEngIds.has(String(m.rodeo_id)) && filtroCampana(m.fecha, m.campana_id)).reduce((s,m) => s + (Number(m.cantidad)||1), 0);

  function calcEnMoneda(moneda) {
    const totalVentas = ventasEng.reduce((s,v)=>s+convertirAMoneda_(Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0, v.fecha_salida, moneda),0);
    const stockValEng = convertirAMoneda_(stockValEngARS, fechaValorEFTerm, moneda);
    let totalIngresos = totalVentas + stockValEng;

    const totalSaldoIni = convertirAMoneda_(eiHeredadoARSTerm, campAnteriorTerm ? campAnteriorTerm.fecha_fin : corteEng, moneda)
      + propiosEITerm.reduce((s,m) => s + convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, moneda), 0);

    const totalCesionInterna = cesionesInternas.reduce((s,m)=>{
      const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
      const cant = Number(m.cantidad)||0, peso = Number(m.peso_prom_kg)||0;
      const precioCabeza = Number(m.precio_cabeza)||0, precioKg = Number(m.precio_kg)||0;
      let importeARS;
      if (precioCabeza > 0) importeARS = cant*precioCabeza;
      else if (precioKg && peso) importeARS = cant*peso*precioKg;
      else {
        const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesadasO[0]?Number(pesadasO[0].peso_prom_kg)||0:0);
      }
      return s + convertirAMoneda_(importeARS, m.fecha, moneda);
    },0);
    // v320 -- regla de Crist: las cesiones ENTRE CORRALES de Terminación solo van en el
    // análisis de corrales, NO en el margen de Terminación ni en el consolidado.

    const totalCesiones = cesionesRec.reduce((s,e)=>{
      const cantE = Number(e.cant_animales)||0;
      const precioCabezaE = Number(e.precio_cabeza_cesion)||0;
      const importeARS = precioCabezaE > 0 ? cantE*precioCabezaE : cantE*(Number(e.peso_prom_kg)||0)*(Number(e.precio_kg_cesion)||0);
      return s + convertirAMoneda_(importeARS, e.fecha, moneda);
    },0) + cesionesRecTrasla.reduce((s,m)=>{
      const rodeoOrig = rodeos.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
      const cant = Number(m.cantidad)||0;
      const precioCabeza = Number(m.precio_cabeza)||0, precioKg = Number(m.precio_kg)||0, peso = Number(m.peso_prom_kg)||0;
      let importeARS;
      if (precioCabeza > 0) importeARS = cant*precioCabeza;
      else if (precioKg && peso) importeARS = cant*peso*precioKg;
      else {
        const pesadasO = pesadas.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        const pesoO = pesadasO[0] ? Number(pesadasO[0].peso_prom_kg)||0 : 0;
        importeARS = valorizarRodeo_(rodeoOrig||{categoria:'novillo'}, cant, pesoO);
      }
      return s + convertirAMoneda_(importeARS, m.fecha, moneda);
    },0);

    const totalCompras = comprasEng.reduce((s,c)=>s+convertirAMoneda_(Number(c.importe_total)||0, c.fecha, moneda),0);

    let totalAlim=0, totalVeter=0, totalOtros=0;
    consumos.forEach(c => {
      const pid = String(c.producto_id);
      const importeARS = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(pid, c.fecha);
      const importe = convertirAMoneda_(importeARS, c.fecha, moneda);
      const cat = (prodPorId[pid]?.categoria||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if (cat.includes('veterin')||cat.includes('sanid')) totalVeter+=importe;
      else if (cat.includes('aliment')) totalAlim+=importe;
      else totalOtros+=importe;
    });

    const totalSueldosEng = sueldoTotalActividad_('engorde', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaHastaSueldosEng.slice(0,7)
    , moneda);
  const totalSueldosEng_hv = honorariosTotalActividad_('engorde', s =>
      String(s.periodo).slice(0,7) >= fechaDesdeSueldosEng.slice(0,7) &&
      String(s.periodo).slice(0,7) <= fechaHastaSueldosEng.slice(0,7)
    , moneda); // v275

    const totalEgresos = totalSaldoIni + totalCesiones + totalCompras + totalAlim + totalVeter + totalOtros + totalSueldosEng + totalSueldosEng_hv;
    return { ing: totalIngresos, eg: totalEgresos, margen: totalIngresos - totalEgresos, ingVentas: totalVentas, ef: stockValEng, ei: totalSaldoIni, egCesiones: totalCesiones, egCompras: totalCompras, egAlim: totalAlim, egVet: totalVeter, egOtros: totalOtros, egSueldos: totalSueldosEng, egHonVet: totalSueldosEng_hv };
  }

  const ars = calcEnMoneda('ARS');
  const usd = calcEnMoneda('USD');
  const tenA = tenencia328_(heredadoStockTerm, rodeosEng, campAnteriorTerm ? campAnteriorTerm.fecha_fin : null, propiosEITerm, fechaValorEFTerm, 'ARS'); // v328
  const tenU = tenencia328_(heredadoStockTerm, rodeosEng, campAnteriorTerm ? campAnteriorTerm.fecha_fin : null, propiosEITerm, fechaValorEFTerm, 'USD');
  usd.ten = tenU.ten;

  return {
    ten: tenA.ten, tenUSD: tenU.ten, tenDet: { ARS: tenA, USD: tenU },
    ing: ars.ing, eg: ars.eg, margen: ars.margen, ingUSD: usd.ing, egUSD: usd.eg, margenUSD: usd.margen,
    usd: usd, // v320
    ingVentas: ars.ingVentas, ef: ars.ef,
    ei: ars.ei, egCesiones: ars.egCesiones, egCompras: ars.egCompras,
    egAlim: ars.egAlim, egVet: ars.egVet, egOtros: ars.egOtros, egSueldos: ars.egSueldos, egHonVet: ars.egHonVet,
    eiCab: eiCabEng, efCab: efCabEng, nacCab: 0, nacImp: 0,
    comprasCab: clasEng.compras, cesRecCab: clasEng.cesionesRecibidas, cesEnvCab: clasEng.cesionesEnviadas,
    ventasCab: ventasCabEng, mortCab: mortCabEng,
  };
}

// ══════════════════════════════════════════════════════════════════════
// v270 -- MARGEN BRUTO: CONTROL ANTES DE PRESENTAR
// ══════════════════════════════════════════════════════════════════════
// Junta en un solo lugar todo lo que deja incompleto el Margen Bruto de una
// campaña (Crist, 07/11/2026): lo que está sin campaña, lo que está sin
// valorizar (ventas, compras, cesiones, saldos iniciales, stock, insumos,
// sueldos, cotización) y lo que se valoriza con precios de 2 meses o más
// antes de la fecha que se valoriza. Mira exactamente lo mismo que usan
// calcMargenCriaCampana_ / RecriaCampana_ / TerminacionCampana_. No cambia
// ningún cálculo ni graba nada. Pastoreo: pendiente (falta definirlo con Nico).
const MB_CTRL_MESES_VIEJO_ = 2;   // precio/pesada con 2 meses o más -> aviso
const MB_CTRL_DIAS_TC_ = 7;       // cotización con más de 7 días -> aviso

function mbMeses_(desde, hasta) {
  const a = String(desde || '').slice(0, 7).split('-').map(Number), b = String(hasta || '').slice(0, 7).split('-').map(Number);
  if (!a[0] || !b[0]) return 0;
  return (b[0] * 12 + b[1]) - (a[0] * 12 + a[1]);
}
function mbMesNombre_(fecha) {
  const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const p = String(fecha || '').slice(0, 7).split('-');
  return p.length === 2 ? m[Number(p[1]) - 1] + ' ' + p[0] : '—';
}
// Fila de Precios de valorización que usa preciosValGet_(fecha) (mismo criterio).
function mbPrecioFila_(fecha) {
  const lista = ((S.catalogs && S.catalogs.precios_valorizacion) || []).filter(p => p.fecha).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  if (!lista.length) return null;
  if (!fecha) return lista[0];
  const f = String(fecha).slice(0, 7);
  return lista.find(p => String(p.fecha).slice(0, 7) <= f) || lista[0];
}
function mbUltimaPesada_(rodeoId, corte) {
  return (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(rodeoId) && (p.fecha || '') <= corte && Number(p.peso_prom_kg) > 0)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0] || null;
}
function mbActDeRodeo_(r, engIds) {
  if (!r) return '';
  if (engIds.has(String(r.rodeo_id))) return 'Terminación';
  const a = normAct_(r.actividad);
  return a === 'cria' ? 'Cría' : a === 'recria' ? 'Recría' : '';
}

// v345 -- Ventas provisorias (con precio pactado, sin liquidación) de la campaña, a la fecha de corte
function ventasProvisoriasMB345_(campanaId, corte, moneda) {
  const l = (S.cache.ventas || []).filter(v => ventaProvisoria_(v) && campanaEfectiva_(v.fecha_salida, v.campana_id) === String(campanaId) && String(v.fecha_salida || '') <= String(corte || '9999'));
  const importe = l.reduce((a, v) => a + convertirAMoneda_((Number(v.precio_pactado) || 0) * (Number(v.peso_campo_kg) || Number(v.cant_animales) || 0), v.fecha_salida, moneda || 'ARS'), 0);
  return { n: l.length, importe: importe, frigo: l.filter(ventaEsFrigorifico_).length };
}
function mbControlDatos_(campanaId, corte) {
  const campanas = S.cache.campanas || [];
  const camp = campanas.find(c => String(c.campana_id) === String(campanaId));
  if (!camp) return null;
  const activa = camp.activa === true || String(camp.activa).toUpperCase() === 'TRUE';
  const fechaValor = !activa && camp.fecha_fin ? String(camp.fecha_fin) : corte;
  const enCamp = (fecha, cid) => campanaEfectiva_(fecha, cid) === String(campanaId) && (!activa || String(fecha || '') <= corte);
  const rodeos = (S.catalogs && S.catalogs.rodeos) || [];
  const rPorId = Object.fromEntries(rodeos.map(r => [String(r.rodeo_id), r]));
  const engIds = new Set(rodeosEngordeValidos_().map(r => String(r.rodeo_id)));
  const act = id => mbActDeRodeo_(rPorId[String(id)], engIds);
  const rn = id => rPorId[String(id)] ? rPorId[String(id)].nombre : '(rodeo ' + id + ')';
  const productos = (S.catalogs && S.catalogs.productos) || S.cache.productos || [];
  const prodPorId = Object.fromEntries(productos.map(p => [String(p.producto_id), p]));
  const secciones = [];
  const sec = (k, titulo, ir, irLabel) => { const s = { k, titulo, ir, irLabel, filas: [], notas: [] }; secciones.push(s); return s; };
  const fila = (s, nivel, fecha, que, detalle, problema, okKey, extra) => s.filas.push(Object.assign({ nivel, fecha: fecha || '', que, detalle, problema, okKey: okKey || '' }, extra || {}));
  // v271 -- avisos marcados "Está bien así" (se guardan como huella 'mbok|...' en Fielddata Importados)
  const okMarcados = new Set((S.cache.fielddata_importados || []).map(h => String(h.huella)).filter(h => h.indexOf('mbok|') === 0));
  let okOcultos = 0;

  // 1. Campaña
  const sCamp = sec('campana', 'Campaña de los registros', 'campanas', 'Campañas');
  const entidades = [
    ['ventas', 'Venta', v => v.fecha_salida, v => rn(v.rodeo_id) + ' — ' + (v.cant_animales || 0) + ' cab.', 'ventas', 'venta_id'],
    ['compras_hacienda', 'Compra de hacienda', c => c.fecha, c => (c.cantidad || c.cant_animales || '') + ' cab. — $ ' + fn(Number(c.importe_total) || 0), 'compras_hacienda', 'compra_id'],
    ['movimientos', 'Movimiento', m => m.fecha, m => m.tipo + ' ' + (m.cantidad || 0) + ' — ' + (m.rodeo_origen_id ? rn(m.rodeo_origen_id) + ' → ' : '') + rn(m.rodeo_destino_id), 'movimientos', 'movimiento_id'],
    ['consumos_insumos', 'Consumo de insumo', c => c.fecha, c => (prodPorId[String(c.producto_id)] ? prodPorId[String(c.producto_id)].nombre : 'producto ' + c.producto_id) + ' ' + fn(Number(c.cantidad) || 0) + ' — ' + rn(c.rodeo_id), 'insumos', 'consumo_id'],
    ['egresos_recria', 'Egreso de Recría', e => e.fecha, e => rn(e.rodeo_id) + ' ' + (e.cant_animales || 0) + ' cab. → ' + (e.destino || ''), 'cesiones_recria', 'egreso_id'],
    ['mortandad', 'Mortandad', m => m.fecha, m => rn(m.rodeo_id) + ' ' + (m.cantidad || 1), 'mortandad', 'mortandad_id'],
    ['pariciones', 'Parición', p => p.fecha, p => rn(p.rodeo_id) + ' ' + (p.nacidos_vivos || 0) + ' vivos', 'pariciones', 'paricion_id'],
  ];
  const sinConfirmar = {};
  // Lo anterior a la primera campaña no entra en ningún margen y no se lista.
  const primerInicio = campanas.map(c => String(c.fecha_inicio || '')).filter(Boolean).sort()[0] || '';
  entidades.forEach(([ent, label, fFecha, fDet, , idKey]) => {
    (S.cache[ent] || []).forEach(x => {
      const fecha = String(fFecha(x) || '');
      const cid = x.campana_id ? String(x.campana_id) : '';
      // La clave incluye la campaña: si después se la cambia, el aviso vuelve a aparecer.
      const okKey = 'mbok|' + ent + '|' + x[idKey] + '|' + cid;
      if (cid && !campanas.some(c => String(c.campana_id) === cid)) { fila(sCamp, 'rojo', fecha, label, fDet(x), 'Campaña inválida (id ' + cid + '): no entra en ningún Margen Bruto.'); return; }
      if (!cid && fecha && fecha >= primerInicio && !campanaDeFecha_(fecha)) { fila(sCamp, 'rojo', fecha, label, fDet(x), 'Sin campaña: la fecha no cae en ninguna campaña del catálogo. No entra en ningún Margen Bruto.'); return; }
      const fechaEnEsta = fecha >= String(camp.fecha_inicio || '') && (!camp.fecha_fin || fecha <= String(camp.fecha_fin));
      if (cid && cid !== String(campanaId) && fechaEnEsta) { if (okMarcados.has(okKey)) { okOcultos++; return; } const o = campanas.find(c => String(c.campana_id) === cid); fila(sCamp, 'amarillo', fecha, label, fDet(x), 'La fecha es de ' + camp.nombre + ' pero está cargado en ' + (o ? o.nombre : cid) + '. Si es correcto, marcalo "Está bien así".', okKey); return; }
      if (cid === String(campanaId) && fecha && !fechaEnEsta) { if (okMarcados.has(okKey)) { okOcultos++; return; } fila(sCamp, 'amarillo', fecha, label, fDet(x), 'Está cargado en ' + camp.nombre + ' pero la fecha es de otra campaña. Si es correcto, marcalo "Está bien así".', okKey); return; }
      if (!cid && enCamp(fecha, '')) sinConfirmar[label] = (sinConfirmar[label] || 0) + 1;
    });
  });
  if (okOcultos) sCamp.notas.push(okOcultos + ' registro' + (okOcultos > 1 ? 's' : '') + ' con fecha y campaña distintas ya revisado' + (okOcultos > 1 ? 's' : '') + ' ("Está bien así"): no se muestran.');
  const nSinConf = Object.values(sinConfirmar).reduce((a, b) => a + b, 0);
  if (nSinConf) sCamp.notas.push('Sin campaña confirmada (se asignan a ' + camp.nombre + ' por la fecha, así que entran bien): ' + Object.keys(sinConfirmar).map(k => k + ' ' + sinConfirmar[k]).join(', ') + '. Se pueden confirmar con "Confirmar campañas por fecha" en cada pantalla.');

  // 2. Ventas y compras de hacienda
  const sVen = sec('ventas', 'Ventas y compras de hacienda', 'ventas', 'Ventas');
  (S.cache.ventas || []).filter(v => enCamp(v.fecha_salida, v.campana_id)).forEach(v => {
    const a = act(v.rodeo_id);
    const det = rn(v.rodeo_id) + ' — ' + (v.cant_animales || 0) + ' cab.' + (v.comprador ? ' — ' + v.comprador : '');
    if (!a) { fila(sVen, 'rojo', v.fecha_salida, 'Venta', det, 'El rodeo no es de Cría, Recría ni Terminación: la venta no entra en el margen.'); return; }
    const imp = Number(v.importe_liq) || (Number(v.precio_pactado) * (Number(v.peso_campo_kg) || Number(v.cant_animales))) || 0;
    if (!imp) fila(sVen, 'rojo', v.fecha_salida, 'Venta (' + a + ')', det, 'Sin valorizar: no tiene liquidación ni precio pactado. Cuenta $0.');
    else if (!Number(v.importe_liq) && ventaEsFrigorifico_(v) && Number(v.precio_proporcional_kg) > 0) fila(sVen, 'amarillo', v.fecha_salida, 'Venta provisoria (' + a + ')', det, '⏳ Frigorífico sin liquidar: ' + fn(v.peso_campo_kg) + ' kg vivos × rinde estimado ' + fn(v.rinde_pct, 1) + '% × $ ' + fn(v.precio_proporcional_kg) + '/kg carne = $ ' + fn(Math.round(imp)) + '. Al cargar la liquidación se reemplaza por el importe real.'); // v345
    else if (!Number(v.importe_liq)) fila(sVen, 'amarillo', v.fecha_salida, 'Venta (' + a + ')', det, 'Valorizada al precio pactado ($ ' + fn(imp) + '): falta cargar la liquidación.');
  });
  comprasHacGetAll_().filter(c => enCamp(c.fecha, c.campana_id)).forEach(c => {
    if (!(Number(c.importe_total) > 0)) fila(sVen, 'rojo', c.fecha, 'Compra de hacienda', (c.cantidad || c.cant_animales || '') + ' cab.' + (c.proveedor ? ' — ' + c.proveedor : ''), 'Sin importe: cuenta $0.');
  });

  // 3. Movimientos con valor: saldos iniciales, cesiones, compras directas
  const sMov = sec('cesiones', 'Cesiones, saldos iniciales y traslados entre actividades', 'cesiones_cria', 'Cesiones');
  const movs = (S.cache.movimientos || []).filter(m => enCamp(m.fecha, m.campana_id));
  const egresos = (S.cache.egresos_recria || []).filter(e => enCamp(e.fecha, e.campana_id));
  movs.forEach(m => {
    const det = (m.tipo === 'Saldo inicial' ? '' : rn(m.rodeo_origen_id) + ' → ') + rn(m.rodeo_destino_id) + ' — ' + (m.cantidad || 0) + ' cab.';
    if (m.tipo === 'Saldo inicial') {
      if (esAltaPorParicion_(m) || !act(m.rodeo_destino_id)) return;
      if (!valorMovimientoEntrada_(m).total) fila(sMov, 'rojo', m.fecha, 'Saldo inicial (' + act(m.rodeo_destino_id) + ')', det, 'Sin precio: entra al stock inicial con $0.');
      return;
    }
    if (m.tipo !== 'Traslado en bloque' && m.tipo !== 'Traslado individual') {
      if (act(m.rodeo_destino_id) === 'Recría' && !(Number(m.precio_cabeza) > 0)) fila(sMov, 'rojo', m.fecha, m.tipo + ' (Recría)', det, 'Ingreso a Recría sin precio por cabeza: cuenta $0.');
      return;
    }
    const ao = act(m.rodeo_origen_id), ad = act(m.rodeo_destino_id);
    if (!ao || !ad || ao === ad) return;
    const tipoCes = ao + ' → ' + ad;
    const cant = Number(m.cantidad) || 0, peso = Number(m.peso_prom_kg) || 0, pk = Number(m.precio_kg) || 0, pc = Number(m.precio_cabeza) || 0;
    if (pc > 0 || (pk > 0 && peso > 0)) { /* con precio propio */ }
    else if (pk > 0) {
      const pes = mbUltimaPesada_(m.rodeo_origen_id, m.fecha);
      if (!pes) fila(sMov, 'rojo', m.fecha, 'Cesión ' + tipoCes, det, 'Tiene $/kg pero no peso, y el rodeo de origen no tiene pesada anterior: cuenta $0.');
      else if (mbMeses_(pes.fecha, m.fecha) >= MB_CTRL_MESES_VIEJO_) fila(sMov, 'amarillo', m.fecha, 'Cesión ' + tipoCes, det, 'Sin peso: usa la pesada del ' + fd(pes.fecha) + ' (' + mbMeses_(pes.fecha, m.fecha) + ' meses antes).');
    } else {
      const pes = (S.cache.pesadas || []).filter(p => String(p.rodeo_id) === String(m.rodeo_origen_id) && Number(p.peso_prom_kg) > 0).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];
      const val = valorizarRodeo_(rPorId[String(m.rodeo_origen_id)] || {}, cant, pes ? Number(pes.peso_prom_kg) : 0);
      const fil = mbPrecioFila_();
      if (!val) fila(sMov, 'rojo', m.fecha, 'Cesión ' + tipoCes, det, 'Sin precio de cesión y no se puede valorizar automáticamente (falta pesada o precio de la categoría): cuenta $0.');
      else fila(sMov, 'amarillo', m.fecha, 'Cesión ' + tipoCes, det, 'Sin precio de cesión: se valoriza con la tabla vigente hoy (' + (fil ? mbMesNombre_(fil.fecha) : '—') + ')' + (pes ? ' y la pesada del ' + fd(pes.fecha) : '') + ', no con los valores de su fecha.');
    }
    // Recría -> Terminación por traslado sin su egreso: Recría no lo cuenta como ingreso
    if (ao === 'Recría' && ad === 'Terminación') {
      const tieneEgreso = egresos.some(e => e.destino === 'Engorde' && String(e.fecha) === String(m.fecha) && String(e.rodeo_id) === String(m.rodeo_origen_id)
        && String(e.rodeo_destino_id) === String(m.rodeo_destino_id) && Number(e.cant_animales) === cant);
      if (!tieneEgreso) fila(sMov, 'rojo', m.fecha, 'Cesión Recría → Terminación', det, 'Traslado sin su cesión registrada: Terminación lo cuenta como costo, pero Recría no lo cuenta como ingreso. Regularizalo en Cesiones Recría → Terminación.');
    }
  });
  egresos.filter(e => e.destino === 'Engorde').forEach(e => {
    if (!(Number(e.precio_cabeza_cesion) > 0) && !(Number(e.precio_kg_cesion) > 0)) fila(sMov, 'rojo', e.fecha, 'Cesión Recría → Terminación', rn(e.rodeo_id) + ' → ' + rn(e.rodeo_destino_id) + ' — ' + (e.cant_animales || 0) + ' cab.', 'Cesión registrada sin precio.');
    else if (Number(e.precio_kg_cesion) > 0 && !(Number(e.peso_prom_kg) > 0) && !mbUltimaPesada_(e.rodeo_id, e.fecha)) fila(sMov, 'rojo', e.fecha, 'Cesión Recría → Terminación', rn(e.rodeo_id) + ' — ' + (e.cant_animales || 0) + ' cab.', 'Sin peso ni pesada anterior del rodeo de origen: cuenta $0.');
  });

  // 4. Stock valorizado: existencia inicial (heredada) y final
  const sStock = sec('stock', 'Valorización del stock', 'precios_valorizacion', 'Precios del mes');
  const chequearStock = (stockPorRodeo, fecha, etiqueta) => {
    const fil = mbPrecioFila_(fecha);
    if (!fil) { sStock.notas.push(etiqueta + ': no hay ninguna tabla de Precios de valorización cargada.'); return; }
    const meses = mbMeses_(fil.fecha, fecha);
    if (meses >= MB_CTRL_MESES_VIEJO_) fila(sStock, 'amarillo', fecha, etiqueta, 'Tabla de Precios de valorización', 'Al ' + fd(fecha) + ' se usan los precios de ' + mbMesNombre_(fil.fecha) + ' (' + meses + ' meses antes). Cargá los de ' + mbMesNombre_(fecha) + '.');
    else if (meses < 0) fila(sStock, 'amarillo', fecha, etiqueta, 'Tabla de Precios de valorización', 'No hay precios de ' + mbMesNombre_(fecha) + ' ni anteriores: se usan los de ' + mbMesNombre_(fil.fecha) + ', posteriores.');
    Object.keys(stockPorRodeo).forEach(rid => {
      const r = rPorId[rid]; const stock = Math.max(0, Number(stockPorRodeo[rid]) || 0);
      const a = act(rid);
      if (!r || !stock || !a) return;
      const cat = String(r.categoria || '').toLowerCase().trim();
      const det = a + ' — ' + r.nombre + ' — ' + fn(stock) + ' cab.';
      const val = valorizarRodeoAFecha_(r, stock, fecha);
      if (!val) { fila(sStock, 'rojo', fecha, etiqueta, det, 'Cuenta $0: ' + metodoValorizacionAFecha_(r, fecha).replace(/^⚠\s*/, '') + '.'); return; }
      if (esPorCabezaSegunActividad_(cat, r)) return;
      // v273 -- "Queda así" por rodeo, fecha y dato usado: si entra una pesada
      // nueva o cambia el peso de ingreso, el aviso vuelve a aparecer.
      const avisoStock = (tag, texto) => {
        const okKey = 'mbok|stock|' + rid + '|' + String(fecha).slice(0, 10) + '|' + tag;
        if (okMarcados.has(okKey)) { stockOk++; return; }
        fila(sStock, 'amarillo', fecha, etiqueta, det, texto, okKey, { okLabel: 'Queda así' });
      };
      const pes = mbUltimaPesada_(rid, fecha);
      if (pes) { const mm = mbMeses_(pes.fecha, fecha); if (mm >= MB_CTRL_MESES_VIEJO_) avisoStock('pes:' + String(pes.fecha).slice(0, 10), 'Valorizado por kg con la pesada del ' + fd(pes.fecha) + ' (' + mm + ' meses antes): ' + fn(Number(pes.peso_prom_kg)) + ' kg.'); return; }
      const ing = pesoIngresoRodeoAFecha_(rid, fecha);
      if (ing.peso) avisoStock('ing:' + String(ing.fecha).slice(0, 10) + ':' + Math.round(ing.peso), 'Sin pesada propia: usa el peso de ingreso del ' + fd(ing.fecha) + ' (' + fn(Math.round(ing.peso)) + ' kg); no refleja el engorde.');
      else if (cat === 'vaquillona') avisoStock('vqcab', 'Sin pesada ni peso de ingreso: se valoriza por cabeza al precio de plantel de Cría.');
    });
  };
  let stockOk = 0;
  const efStock = activa ? stockPorRodeoACorte_(fechaValor) : Object.assign({}, efCriaCampanaStockPorRodeo_(campanaId), efRecriaCampanaStockPorRodeo_(campanaId), efTerminacionCampanaStockPorRodeo_(campanaId));
  chequearStock(efStock, fechaValor, 'Existencia final');
  const notaStockOk_ = () => { if (stockOk) sStock.notas.push(stockOk + ' aviso' + (stockOk > 1 ? 's' : '') + ' de pesada marcado' + (stockOk > 1 ? 's' : '') + ' "Queda así": no se muestra' + (stockOk > 1 ? 'n' : '') + '.'); };
  const ant = campanaAnteriorA_(campanaId);
  if (ant && ant.fecha_fin) {
    const eiStock = Object.assign({}, efCriaCampanaStockPorRodeo_(ant.campana_id), efRecriaCampanaStockPorRodeo_(ant.campana_id), efTerminacionCampanaStockPorRodeo_(ant.campana_id));
    chequearStock(eiStock, String(ant.fecha_fin), 'Existencia inicial (cierre ' + ant.nombre + ')');
  }
  notaStockOk_();

  // 5. Insumos
  const sIns = sec('insumos', 'Costo de insumos', 'insumos', 'Insumos');
  const porProd = {};
  (S.cache.consumos_insumos || []).filter(c => enCamp(c.fecha, c.campana_id)).forEach(c => {
    const pn = prodPorId[String(c.producto_id)] ? prodPorId[String(c.producto_id)].nombre : 'producto ' + c.producto_id;
    if (!act(c.rodeo_id)) { fila(sIns, 'rojo', c.fecha, 'Consumo', pn + ' ' + fn(Number(c.cantidad) || 0) + ' — ' + (c.rodeo_id ? rn(c.rodeo_id) : 'sin rodeo'), 'El rodeo no es de Cría, Recría ni Terminación: el consumo no entra en el margen.'); return; }
    const compras = (S.cache.compras_insumos || []).filter(x => String(x.producto_id) === String(c.producto_id) && Number(x.precio_unitario) > 0).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (Number(b.compra_id) || 0) - (Number(a.compra_id) || 0)); // v331
    const vig = compras.find(x => String(x.fecha) <= String(c.fecha));
    let tipo = '', ref = '';
    if (!compras.length) tipo = 'sin';
    else if (!vig) { tipo = 'posterior'; ref = compras[compras.length - 1].fecha; }
    // v272 -- "Precio viejo" vuelve como aviso (Crist, 07/11/2026): un insumo que
    // estuvo mucho en stock puede tener el precio desactualizado. Por cada
    // compra usada, se pregunta: actualizar el precio o dejarlo así ("Queda así"
    // se guarda por compra: si después entra otra compra, se vuelve a evaluar).
    else if (mbMeses_(vig.fecha, c.fecha) >= MB_CTRL_MESES_VIEJO_) { tipo = 'viejo'; ref = vig.fecha; }
    if (!tipo) return;
    const k = c.producto_id + '|' + tipo + (tipo === 'viejo' ? '|' + vig.compra_id : '');
    const g = porProd[k] || (porProd[k] = { pid: String(c.producto_id), pn, tipo, n: 0, cant: 0, desde: c.fecha, hasta: c.fecha, ref, maxMeses: 0,
      compraId: tipo === 'viejo' ? String(vig.compra_id) : '', precio: tipo === 'viejo' ? Number(vig.precio_unitario) || 0 : 0 });
    g.n++; g.cant += Number(c.cantidad) || 0;
    if (String(c.fecha) < g.desde) g.desde = c.fecha;
    if (String(c.fecha) > g.hasta) g.hasta = c.fecha;
    if (tipo === 'viejo') { const mm = mbMeses_(ref, c.fecha); if (mm > g.maxMeses) g.maxMeses = mm; }
    // (el grupo "viejo" solo junta los consumos que ya pasaron los 2 meses: su "desde" es la fecha sugerida)
  });
  let insOk = 0;
  Object.values(porProd).sort((a, b) => a.pn.localeCompare(b.pn)).forEach(g => {
    const det = g.pn + ' — ' + g.n + ' consumos (' + fn(g.cant) + '), del ' + fd(g.desde) + ' al ' + fd(g.hasta);
    if (g.tipo === 'sin') fila(sIns, 'rojo', g.desde, 'Insumo sin precio', det, 'No hay ninguna compra con precio: esos consumos cuentan $0.');
    else if (g.tipo === 'posterior') fila(sIns, 'amarillo', g.desde, 'Insumo', det, 'No hay compra con precio anterior al consumo: usa la del ' + fd(g.ref) + ', posterior.');
    else {
      const okKey = 'mbok|insumo|' + g.pid + '|' + g.compraId;
      if (okMarcados.has(okKey)) { insOk++; return; }
      fila(sIns, 'amarillo', g.desde, 'Insumo con precio viejo', det, 'Usa $ ' + fn(g.precio) + ' de la compra del ' + fd(g.ref) + ' (hasta ' + g.maxMeses + ' meses antes del consumo). ¿Actualizás el precio o queda así?', okKey,
        { okLabel: 'Queda así', actualizar: { pid: g.pid, nombre: g.pn, precio: g.precio, fechaSug: String(g.desde).slice(0, 10) } });
    }
  });
  if (insOk) sIns.notas.push(insOk + ' precio' + (insOk > 1 ? 's' : '') + ' viejo' + (insOk > 1 ? 's' : '') + ' marcado' + (insOk > 1 ? 's' : '') + ' "Queda así": no se muestra' + (insOk > 1 ? 'n' : '') + '.');
  const sinPrecioCompras = (S.cache.compras_insumos || []).filter(x => !(Number(x.precio_unitario) > 0) && Number(x.cantidad) > 0 && enCamp(x.fecha, x.campana_id));
  if (sinPrecioCompras.length) sIns.notas.push(sinPrecioCompras.length + ' compras de insumos de la campaña sin precio (por ejemplo, las que trae el importador de Fielddata). Mientras no tengan precio, el costo usa la compra anterior con precio.');
  sIns.notas.push('El costo de cada consumo es el precio de la última compra anterior a su fecha. Un precio nuevo vale para los consumos desde la fecha que elijas. Pastoreo: pendiente de definir.');

  // 6. Sueldos
  const sSue = sec('sueldos', 'Sueldos y honorarios veterinarios', 'sueldos', 'Sueldos');
  const sueldos = sueldosGetAll_();
  const mesDesde = String(camp.fecha_inicio || '').slice(0, 7), mesHasta = fechaValor.slice(0, 7);
  const meses = [];
  if (mesDesde) { let [y, m] = mesDesde.split('-').map(Number); for (let i = 0; i < 36; i++) { const k = y + '-' + String(m).padStart(2, '0'); if (k > mesHasta) break; meses.push(k); m++; if (m > 12) { m = 1; y++; } } }
  const enRango = sueldos.filter(s => String(s.periodo || '').slice(0, 7) >= mesDesde && String(s.periodo || '').slice(0, 7) <= mesHasta);
  const camposConSueldo = [...new Set(sueldos.filter(s => mbMeses_(String(s.periodo || '').slice(0, 7), mesHasta) <= 12).map(s => String(s.campo_id)))];
  camposConSueldo.forEach(cid => {
    const faltan = meses.filter(k => !enRango.some(s => String(s.campo_id) === cid && String(s.periodo || '').slice(0, 7) === k));
    const nombreC = (((S.catalogs && S.catalogs.campos) || []).find(c => String(c.campo_id) === cid) || {}).nombre || ('campo ' + cid);
    // v320 -- el sueldo de un mes se paga a fin de mes: no se avisa hasta el día 5 del mes siguiente
    const hoy320 = today(); let [yy320, mm320] = hoy320.slice(0, 7).split('-').map(Number);
    if (Number(hoy320.slice(8, 10)) <= 5) { mm320--; if (mm320 < 1) { mm320 = 12; yy320--; } }
    const mesExigible320 = yy320 + '-' + String(mm320).padStart(2, '0');
    const cerrados = faltan.filter(k => k < mesExigible320), enCurso = faltan.filter(k => k >= mesExigible320);
    if (cerrados.length) fila(sSue, 'rojo', cerrados[0] + '-01', 'Sueldos faltantes', nombreC, 'Sin sueldos cargados en: ' + cerrados.map(mbMesNombre_).join(', ') + '.');
    if (enCurso.length) sSue.notas.push(nombreC + ': ' + enCurso.map(mbMesNombre_).join(', ') + ' todavía sin cargar (se paga a fin de mes; avisa desde el día 5 del mes siguiente).');
  });
  // v275 -- Honorarios veterinarios: aviso por campo sin ninguna factura en la campaña
  const honEnRango = honorariosGetAll_().filter(s => String(s.periodo || '').slice(0, 7) >= mesDesde && String(s.periodo || '').slice(0, 7) <= mesHasta);
  camposConSueldo.forEach(cid => {
    if (honEnRango.some(s => String(s.campo_id) === cid || !s.campo_id)) return; // v281 -- las del importador de facturas no tienen campo
    const nombreC = (((S.catalogs && S.catalogs.campos) || []).find(c => String(c.campo_id) === cid) || {}).nombre || ('campo ' + cid);
    fila(sSue, 'amarillo', mesDesde + '-01', 'Honorarios veterinarios', nombreC, 'No hay ninguna factura del veterinario cargada en la campaña (desde ' + mbMesNombre_(mesDesde) + '). Si hubo, cargalas en Sueldos → Honorarios veterinarios.');
  });
  enRango.forEach(s => {
    const d = distEfectiva_(s);
    const tot = (d.cria || 0) + (d.recria || 0) + (d.engorde || 0) + (d.estructura || 0);
    const nombreC = (((S.catalogs && S.catalogs.campos) || []).find(c => String(c.campo_id) === String(s.campo_id)) || {}).nombre || ('campo ' + s.campo_id);
    if (!(Number(s.monto) > 0)) fila(sSue, 'rojo', String(s.periodo).slice(0, 7) + '-01', 'Sueldo sin monto', nombreC + ' — ' + mbMesNombre_(s.periodo), 'Monto $0.');
    else if (!((d.cria || 0) + (d.recria || 0) + (d.engorde || 0))) fila(sSue, 'rojo', String(s.periodo).slice(0, 7) + '-01', 'Sueldo sin distribución', nombreC + ' — ' + mbMesNombre_(s.periodo) + ' — $ ' + fn(Number(s.monto)), 'No se reparte a Cría, Recría ni Terminación: no entra en el margen. Cargá la distribución del campo.');
    else if (Math.round(tot) !== 100) fila(sSue, 'amarillo', String(s.periodo).slice(0, 7) + '-01', 'Distribución de sueldo', nombreC + ' — ' + mbMesNombre_(s.periodo), 'La distribución suma ' + fn(tot) + '% (no 100%).');
  });

  // 7. Cotización U$S (para la versión en dólares)
  const sTc = sec('tc', 'Cotización U$S (versión en dólares)', 'cotizacion', 'Cotización');
  const fechasTc = new Set([fechaValor]);
  (S.cache.ventas || []).filter(v => enCamp(v.fecha_salida, v.campana_id)).forEach(v => fechasTc.add(String(v.fecha_salida)));
  (S.cache.consumos_insumos || []).filter(c => enCamp(c.fecha, c.campana_id)).forEach(c => fechasTc.add(String(c.fecha)));
  movs.forEach(m => fechasTc.add(String(m.fecha)));
  meses.forEach(k => fechasTc.add(k + '-01'));
  let sinTc = 0; const viejas = {};
  [...fechasTc].filter(Boolean).forEach(f => {
    const tc = tipoCambioVigente_(f);
    if (!tc) { sinTc++; return; }
    const dias = fdDias_(f, String(tc.fecha));
    if (dias > MB_CTRL_DIAS_TC_ || dias < -MB_CTRL_DIAS_TC_) { const k = String(tc.fecha); (viejas[k] = viejas[k] || []).push(f); }
  });
  if (sinTc) fila(sTc, 'rojo', '', 'Sin cotización', sinTc + ' fechas', 'No hay ninguna cotización cargada: en dólares esos importes quedan en pesos.');
  Object.keys(viejas).sort().forEach(k => {
    const fs = viejas[k].sort();
    fila(sTc, 'amarillo', fs[0], 'Cotización vieja', fs.length + ' fechas, del ' + fd(fs[0]) + ' al ' + fd(fs[fs.length - 1]), 'Usan la cotización del ' + fd(k) + ' (más de ' + MB_CTRL_DIAS_TC_ + ' días de diferencia). Cargá las cotizaciones que faltan.');
  });

  secciones.forEach(s => s.filas.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'rojo' ? -1 : 1) || String(a.fecha).localeCompare(String(b.fecha))));
  const rojos = secciones.reduce((n, s) => n + s.filas.filter(f => f.nivel === 'rojo').length, 0);
  const amarillos = secciones.reduce((n, s) => n + s.filas.filter(f => f.nivel === 'amarillo').length, 0);
  return { camp, activa, fechaValor, secciones, rojos, amarillos };
}

// v271 -- "Está bien así": deja anotado que la diferencia entre fecha y campaña
// es correcta. Usa la misma tabla de marcas que el importador de Fielddata
// (accion 'marcar', estado 'ya_cargado', huella 'mbok|<entidad>|<id>|<campaña>').
async function mbMarcarOk_(btn) {
  const k = btn.dataset.k; if (!k || S._mbOkGrabando) return;
  const p = k.split('|');
  S._mbOkGrabando = true; btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const res = await apiCall('importarFielddata', { body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [k], campo_id: '', fecha: btn.dataset.fecha || '', rubro: 'control_mb',
      entity: p[1] || '', registro_id: p[2] || '', detalle: 'Control Margen Bruto — está bien así: ' + (btn.dataset.det || '') }], equivalencias: [] } });
    const r0 = res && res.resultados && res.resultados[0];
    if (r0 && !r0.ok && !r0.omitido) throw new Error(r0.error || 'no se pudo guardar');
    await loadEntity('fielddata_importados', true);
    toast('Anotado: no se vuelve a mostrar', 'ok');
  } catch (e) { toast(e.message, 'err'); }
  finally { S._mbOkGrabando = false; render(); }
}

// v272 -- Actualizar el precio de un insumo desde el Control: mismo registro que
// el botón "Actualizar precio" de Insumos (compra de cantidad 0 con el precio
// nuevo). Vale para los consumos desde la fecha elegida.
async function mbActualizarPrecio_(btn) {
  if (S._mbOkGrabando) return;
  const tr = btn.closest('tr');
  const precio = Number(tr && tr.querySelector('.mb-upd-precio') ? tr.querySelector('.mb-upd-precio').value : 0) || 0;
  const fecha = tr && tr.querySelector('.mb-upd-fecha') ? tr.querySelector('.mb-upd-fecha').value : '';
  const nombre = btn.dataset.nombre || 'producto', pid = btn.dataset.pid;
  if (!(precio > 0)) { toast('Ingresá el precio nuevo.', 'err'); return; }
  if (!fecha) { toast('Ingresá desde qué fecha rige.', 'err'); return; }
  const posterior = (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(pid) && Number(c.precio_unitario) > 0 && String(c.fecha) > String(fecha))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))[0];
  if (!confirm('"' + nombre + '": los consumos desde el ' + fd(fecha) + (posterior ? ' hasta el ' + fd(posterior.fecha) + ' (ahí rige la compra siguiente)' : '') + ' se van a valorizar a $ ' + fn(precio) + '. ¿Guardar?')) return;
  S._mbOkGrabando = true; btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    await apiCall('create', { body: { entity: 'compras_insumos', data: { fecha, producto_id: pid, cantidad: 0, precio_unitario: precio, proveedor: '',
      observaciones: 'Actualización de precio vigente (Control Margen Bruto)', campo_id: '' } } });
    invalidateCache('compras_insumos');
    await loadEntity('compras_insumos', true);
    try { await loadStockProductos(); } catch (e) { /* no bloquea */ }
    S.margenBruto = null;
    toast('✓ Precio de "' + nombre + '" actualizado a $ ' + fn(precio) + ' desde ' + fd(fecha), 'ok');
  } catch (e) { toast(e.message, 'err'); }
  finally { S._mbOkGrabando = false; render(); }
}

function buildMBControl_(campanaId, corte) {
  const d = mbControlDatos_(campanaId, corte);
  if (!d) return '<div class="empty-state"><span class="ico">🔎</span><div class="msg">Elegí una campaña.</div></div>';
  let h = `<div class="panel">
    <div class="panel-title">🔎 Control antes de presentar — ${fdEsc_(d.camp.nombre)} <span class="pill ${d.rojos ? 'pill-red' : 'pill-green'}">${d.rojos ? d.rojos + ' sin valorizar o fuera del margen' : 'nada sin valorizar'}</span> <span class="pill ${d.amarillos ? 'pill-gold' : 'pill-green'}">${d.amarillos ? d.amarillos + ' avisos' : 'sin avisos'}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0;line-height:1.55">Valoriza ${d.activa ? 'al corte del ' + fd(d.fechaValor) + ' (campaña en curso)' : 'al cierre de la campaña, ' + fd(d.fechaValor)}. <b style="color:var(--red)">Rojo</b>: cuenta $0 o no entra en el margen. <b style="color:var(--gold-text)">Amarillo</b>: entra, pero con un precio, pesada o cotización de ${MB_CTRL_MESES_VIEJO_} meses o más (cotización: más de ${MB_CTRL_DIAS_TC_} días), o falta confirmar algo. No cambia nada: corregí en la pantalla de cada sección y volvé acá.</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${d.secciones.map(s => { const r = s.filas.filter(f => f.nivel === 'rojo').length, a = s.filas.length - r; return `<span class="pill ${r ? 'pill-red' : a ? 'pill-gold' : 'pill-green'}">${fdEsc_(s.titulo)}: ${r || a ? (r ? r + ' rojo' + (r > 1 ? 's' : '') : '') + (r && a ? ' · ' : '') + (a ? a + ' aviso' + (a > 1 ? 's' : '') : '') : 'OK'}</span>`; }).join('')}</div>
  </div>`;
  d.secciones.forEach(s => {
    const r = s.filas.filter(f => f.nivel === 'rojo').length;
    h += `<div class="panel"><div class="panel-title">${fdEsc_(s.titulo)} <span class="pill ${r ? 'pill-red' : s.filas.length ? 'pill-gold' : 'pill-green'}">${s.filas.length ? s.filas.length : 'OK'}</span>
      <button class="btn btn-ghost btn-sm no-print" style="margin-left:auto;font-size:12px" onclick="goto('${s.ir}')">Ir a ${fdEsc_(s.irLabel)} →</button></div>`;
    s.notas.forEach(n => { h += `<p style="font-size:12.5px;color:var(--text2);margin:0 0 8px">ℹ ${fdEsc_(n)}</p>`; });
    if (!s.filas.length) { h += `<p style="font-size:12.5px;color:var(--green-text);margin:0">✓ Nada para corregir.</p></div>`; return; }
    const conOk = s.filas.some(f => f.okKey);
    const tabla = `<div style="overflow-x:auto"><table class="dt"><thead><tr><th></th><th>Fecha</th><th>Qué</th><th>Detalle</th><th>Problema</th>${conOk ? '<th class="no-print"></th>' : ''}</tr></thead><tbody>` +
      s.filas.map(f => `<tr><td>${f.nivel === 'rojo' ? '<span class="pill pill-red">$0</span>' : '<span class="pill pill-gold">Aviso</span>'}</td><td style="white-space:nowrap">${f.fecha ? fd(String(f.fecha).slice(0, 10)) : '—'}</td><td>${fdEsc_(f.que)}</td><td style="white-space:normal;max-width:300px">${fdEsc_(f.detalle)}</td><td style="white-space:normal;max-width:420px;font-size:12.5px">${fdEsc_(f.problema)}</td>${conOk ? `<td class="no-print" style="white-space:nowrap">${f.actualizar ? `<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px">$ <input type="number" class="mb-upd-precio" min="0" step="any" value="${f.actualizar.precio || ''}" style="width:96px">
          desde <input type="date" class="mb-upd-fecha" value="${fdEsc_(f.actualizar.fechaSug)}" style="width:130px">
          <button class="btn btn-primary btn-sm" data-pid="${fdEsc_(f.actualizar.pid)}" data-nombre="${fdEsc_(f.actualizar.nombre)}" onclick="mbActualizarPrecio_(this)" ${S._mbOkGrabando ? 'disabled' : ''}>Actualizar precio</button></div>` : ''}${f.okKey ? `<button class="btn btn-secondary btn-sm" data-k="${fdEsc_(f.okKey)}" data-fecha="${fdEsc_(String(f.fecha).slice(0, 10))}" data-det="${fdEsc_(f.que + ' — ' + f.detalle)}" onclick="mbMarcarOk_(this)" ${S._mbOkGrabando ? 'disabled' : ''}>${fdEsc_(f.okLabel || 'Está bien así')}</button>` : ''}</td>` : ''}</tr>`).join('') + `</tbody></table></div>`;
    h += s.filas.length > 25 ? `<details ${r ? 'open' : ''}><summary style="cursor:pointer;font-size:13px;margin-bottom:8px">${s.filas.length} filas — ver</summary>${tabla}</details>` : tabla;
    h += `</div>`;
  });
  return h;
}

function buildMargenBruto() {
  const tabMB   = S.mbTab   || 'reporte';
  const moneda  = S.margenBrutoMoneda || 'ARS';

  // Fecha de corte GLOBAL: se propaga a Cría, Recría y Terminación para que el
  // consolidado sea coherente — las tres actividades cierran a la misma fecha.
  // Solo importa cuando la campaña elegida abajo está EN CURSO: si ya cerró,
  // cada actividad se muestra siempre completa (mismo criterio que ya usan los
  // 3 dashboards individuales).
  const corteGlobal = S._corteGlobal || today();

  // ── Selector de Campaña — ÚNICO para las 3 actividades ──────────────────
  // Antes el consolidado no tenía selector propio: llamaba a buildDashboard(),
  // buildRecriaDashboard() y buildEngordeDashboard_() solo para leer lo que
  // cada uno hubiera dejado guardado en S._resultCria/_resultRecria/_resultEng
  // — es decir, dependía de que el usuario hubiera dejado la MISMA campaña
  // elegida a mano en las 3 pantallas por separado. Si no, el consolidado
  // sumaba campañas distintas sin ningún aviso (el origen del descuadre).
  // Ahora se elige UNA campaña acá y se le pide a cada actividad su margen
  // para ESA campaña puntual, con calcMargenCriaCampana_/RecriaCampana_/
  // TerminacionCampana_ (ver definición más arriba).
  const campanasCatMB = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  const campanaActivaMB = campanasCatMB.find(c => c.activa===true || String(c.activa).toUpperCase()==='TRUE');
  const campSelecMB = S._mbCampana || (campanaActivaMB ? campanaActivaMB.campana_id : (campanasCatMB[0]?.campana_id || ''));
  const campSelecObjMB = campanasCatMB.find(c => String(c.campana_id) === String(campSelecMB));

  function fmMB(v) {
    if (moneda==='USD') return 'U$D '+fn(convertirAMoneda_(v,corteGlobal,'USD'),2);
    return '$ '+fn(Math.round(v||0));
  }

  let h = `<div class="page-header no-print">
    <div class="page-title">📊 Margen Bruto Ganadero</div>
    <div class="page-sub">Resultado económico consolidado de las tres actividades</div>
  </div>`;

  const tabs = [{ k:'reporte', label:'📄 Reporte Directorio' }, { k:'resultado', label:'💰 Resultado económico' }, { k:'costos', label:'💲 Costos' }, { k:'productivo', label:'📋 Resultados productivos' }, { k:'control', label:'🔎 Control' }];
  h += `<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:center">`;
  tabs.forEach(t => { h += `<button class="btn ${tabMB===t.k?'btn-primary':'btn-secondary'}" onclick="S.mbTab='${t.k}';render()">${t.label}</button>`; });
  h += `<button class="no-print btn btn-secondary btn-sm" onclick="exportarAuditoriaMargenBrutoExcel_()" style="margin-left:auto" title="Descarga un Excel con las mismas 5 pestañas (Reporte, Resultado económico, Costos, Resultados productivos y Control), con la campaña, la fecha de corte y la moneda elegidas">📊 Exportar a Excel</button>
  <button class="no-print" onclick="S.margenBrutoMoneda=S.margenBrutoMoneda==='USD'?'ARS':'USD';render()"
    style="padding:6px 14px;border-radius:20px;border:none;cursor:pointer;font-size:13px;font-weight:600;background:var(--blue);color:#fff">
    💵 ${moneda==='USD'?'Ver en ARS':'Ver en U$S'}
  </button></div>`;

  // Filtros: Campaña (única, para las 3 actividades) + fecha de corte
  h += `<div class="panel no-print" style="padding:14px 16px;margin-bottom:16px">
    <div class="fgrid" style="margin:0;align-items:flex-end;gap:16px;flex-wrap:wrap;display:flex">
      <div class="fg" style="max-width:240px;min-width:0;flex:0 0 auto">
        <label>Campaña <span style="font-size:11px;color:var(--text3)">(Cría + Recría + Terminación)</span></label>
        ${campanasCatMB.length
          ? `<select style="max-width:240px" onchange="S._mbCampana=this.value;render()">
              ${campanasCatMB.map(c=>`<option value="${c.campana_id}" ${String(c.campana_id)===String(campSelecMB)?'selected':''}>${c.nombre}${campEsActivaNombre314_(c.nombre)?' (activa)':(!c.fecha_fin?' (en curso)':'')}</option>`).join('')}
            </select>`
          : '<span style="font-size:13px;color:var(--text3)">Sin campañas cargadas</span>'
        }
      </div>
      <div class="fg" style="max-width:220px;min-width:0;flex:0 0 auto">
        <label>Fecha de corte <span style="font-size:11px;color:var(--text3)">(solo aplica si la campaña está en curso)</span></label>
        <input type="date" id="mb-corte" value="${corteGlobal}" style="max-width:220px"
          onchange="S._corteGlobal=this.value;render()">
      </div>
      ${corteGlobal!==today()?`<div class="fg" style="flex:0 0 auto"><button class="btn btn-ghost btn-sm"
          onclick="S._corteGlobal=null;render()">↺ Volver a hoy</button></div>`:''}
    </div>
  </div>`;

  // v320 -- esperar TODO lo que usa el cálculo: antes se dibujaba con productos y
  // "Está bien así" sin cargar (Veterinaria de Cría caía en Alimentación y el
  // aviso decía 24 en vez de 4 hasta que se volvía a entrar).
  const _mbFaltan = ['movimientos','ventas','productos','fielddata_importados','compras_insumos','consumos_insumos','pariciones','sueldos','mortandad','abortos','campanas'].filter(k => !S.cache[k]);
  if (_mbFaltan.length && !S._mbCargaIntentada) {
    h += '<div class="empty-state"><span class="ico">◌</span><div class="msg">Cargando datos…</div></div>';
    return h;
  }

  if (!campSelecMB) {
    h += `<div class="empty-state"><span class="ico">📊</span><div class="msg">Cargá al menos una Campaña en el catálogo de Campañas para ver el Margen Bruto consolidado.</div></div>`;
    return h;
  }

  h += `<div style="font-size:12px;color:var(--text2);margin:-8px 0 16px">Campaña: <strong>${campSelecObjMB?campSelecObjMB.nombre:'—'}</strong>${(campSelecObjMB&&(campSelecObjMB.activa===true||String(campSelecObjMB.activa).toUpperCase()==='TRUE'))?' (en curso — hasta la fecha de corte)':' (cerrada — total completo)'}</div>`;

  // v270 -- Pestaña Control: lista lo que deja incompleto el margen (no calcula el margen).
  if (tabMB === 'control') { h += buildMBControl_(campSelecMB, corteGlobal); return h; }
  // v270 -- Aviso en las otras pestañas (no se imprime)
  try {
    const ctrlMB_ = mbControlDatos_(campSelecMB, corteGlobal);
    if (ctrlMB_ && (ctrlMB_.rojos || ctrlMB_.amarillos)) h += `<div class="no-print" style="background:${ctrlMB_.rojos ? 'rgba(220,50,50,0.08)' : 'rgba(200,150,40,0.1)'};border-radius:8px;padding:8px 14px;font-size:13px;margin:-6px 0 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <span>${ctrlMB_.rojos ? '⚠ <b>' + ctrlMB_.rojos + '</b> sin valorizar o fuera del margen' : ''}${ctrlMB_.rojos && ctrlMB_.amarillos ? ' · ' : ''}${ctrlMB_.amarillos ? '<b>' + ctrlMB_.amarillos + '</b> avisos de precios viejos o datos por confirmar' : ''}</span>
      <button class="btn btn-secondary btn-sm" onclick="S.mbTab='control';render()">🔎 Ver control</button></div>`;
  } catch (e) { console.warn('Control MB:', e); }

  // v345 -- aviso de ventas provisorias (sin liquidación todavía)
  try {
    const vp345 = ventasProvisoriasMB345_(campSelecMB, corteGlobal, 'ARS');
    if (vp345 && vp345.n) h += `<div class="no-print" style="background:rgba(230,140,30,0.12);border-radius:8px;padding:8px 14px;font-size:13px;margin:-6px 0 14px;color:#8a4b10">⏳ Incluye <b>$ ${fn(Math.round(vp345.importe))}</b> de ${vp345.n} venta${vp345.n > 1 ? 's' : ''} <b>provisoria${vp345.n > 1 ? 's' : ''}</b> (sin liquidación todavía${vp345.frigo ? ', con rinde estimado' : ''}). Cuando cargues la liquidación en Ventas se reemplaza por el importe real.</div>`;
  } catch (e) { console.warn('Ventas provisorias:', e); }

  // Calcular las 3 actividades para la campaña elegida — cada una con su
  // propia función "pura" (ver definición antes de buildMargenBruto), sin
  // depender de qué campaña tenga puesta cada dashboard individual.
  const resultCriaMB = calcMargenCriaCampana_(campSelecMB, corteGlobal);
  const resultRecMB  = calcMargenRecriaCampana_(campSelecMB, corteGlobal);
  const resultEngMB  = calcMargenTerminacionCampana_(campSelecMB, corteGlobal);

  const rCria = { ing: resultCriaMB.ing, eg: resultCriaMB.eg, margen: resultCriaMB.margen, ingUSD: resultCriaMB.ingUSD, egUSD: resultCriaMB.egUSD, margenUSD: resultCriaMB.margenUSD, detalle: resultCriaMB };
  const rRec  = { ing: resultRecMB.ing, eg: resultRecMB.eg, margen: resultRecMB.margen, ingUSD: resultRecMB.ingUSD, egUSD: resultRecMB.egUSD, margenUSD: resultRecMB.margenUSD, detalle: resultRecMB };
  const rEng  = { ing: resultEngMB.ing, eg: resultEngMB.eg, margen: resultEngMB.margen, ingUSD: resultEngMB.ingUSD, egUSD: resultEngMB.egUSD, margenUSD: resultEngMB.margenUSD, detalle: resultEngMB };

  const ingTotal = rCria.ing+rRec.ing+rEng.ing;
  const egTotal  = rCria.eg+rRec.eg+rEng.eg;
  const marTotal = rCria.margen+rRec.margen+rEng.margen;
  // Versión en U$S convertida POR TRANSACCIÓN (cada movimiento a la cotización
  // de SU PROPIO día, calculado en cada Dashboard) — NO es lo mismo que
  // convertir ingTotal/egTotal/marTotal (en ARS) con la cotización del corte
  // acá abajo (fmMB), porque la cotización se mueve durante la campaña. Antes
  // esta pantalla solo tenía la versión en ARS, y en modo U$S convertía el
  // agregado con una única cotización — daba un número distinto (y menos
  // preciso) que sumar los tres Dashboards individuales, cada uno ya en U$S.
  const ingTotalUSD = (rCria.ingUSD||0)+(rRec.ingUSD||0)+(rEng.ingUSD||0);
  const egTotalUSD  = (rCria.egUSD||0)+(rRec.egUSD||0)+(rEng.egUSD||0);
  const marTotalUSD = (rCria.margenUSD||0)+(rRec.margenUSD||0)+(rEng.margenUSD||0);
  // v320 -- TRANSFERENCIAS INTERNAS entre actividades (Crist, 06/12/2026): una
  // cesión es ingreso de la que manda y egreso de la que recibe, así que en el
  // consolidado se cancela. Cada actividad la sigue mostrando; el total
  // consolidado la resta a la vista (fila "− Transferencias internas").
  // Las cesiones ENTRE CORRALES de Terminación ya no entran en ningún margen.
  const _u320 = d => (d && d.usd) || {};
  const internasARS = (rCria.detalle.ingCesiones||0) + (rRec.detalle.ingCesEng||0) + (rRec.detalle.ingReposicionACria||0);
  const internasUSD = (_u320(rCria.detalle).ingCesiones||0) + (_u320(rRec.detalle).ingCesEng||0) + (_u320(rRec.detalle).ingReposicionACria||0);
  const ingCons = ingTotal - internasARS, egCons = egTotal - internasARS;
  const ingConsUSD = ingTotalUSD - internasUSD, egConsUSD = egTotalUSD - internasUSD;
  // % de margen en la moneda que se está mirando (en U$S cada importe va a su dólar)
  const pctMB320_ = (mARS, iARS, mUSD, iUSD) => moneda==='USD' ? (iUSD>0 ? mUSD/iUSD*100 : 0) : (iARS>0 ? mARS/iARS*100 : 0);
  const margenPctCons = pctMB320_(marTotal, ingCons, marTotalUSD, ingConsUSD);
  const notaUSD320_ = moneda==='USD' ? `<div style="font-size:11px;color:var(--text3);margin-top:6px">💵 Cada importe está convertido al dólar de SU fecha (ventas, compras, consumos y sueldos al de su día; la EI al del inicio de la campaña; la EF al de la fecha de corte). Por eso el % de margen en U$S es distinto del de pesos.</div>` : '';
  // Tabla de resultado por actividad + transferencias internas + consolidado (Reporte y Resultado económico)
  function tablaActs320_(lista, conPctTotal) {
    let t = `<table class="dt"><thead><tr><th>Actividad</th><th class="tc">Ingresos</th><th class="tc">Egresos</th><th class="tc">Utilidad</th><th class="tc">${conPctTotal?'% del total':'% Margen'}</th></tr></thead><tbody>`;
    lista.forEach((a,i) => {
      const colorA = a.margen>=0?'var(--green-text)':'var(--red-text)';
      const pctA = conPctTotal ? (marTotal!==0?(a.margen/Math.abs(marTotal)*100).toFixed(1)+'%':'—') : pctMB320_(a.margen,a.ing,a.margenUSD,a.ingUSD).toFixed(1)+'%';
      t += `<tr><td style="font-weight:600">${conPctTotal?(['🥇','🥈','🥉'][i]||'')+' ':''}${a.emoji} ${a.nombre}</td>
        <td class="tc">${fmMBTotal(a.ing,a.ingUSD)}</td><td class="tc">${fmMBTotal(a.eg,a.egUSD)}</td>
        <td class="tc" style="font-weight:700;color:${colorA}">${a.margen>=0?'':'-'}${fmMBTotal(Math.abs(a.margen),Math.abs(a.margenUSD))}</td>
        <td class="tc" style="color:${colorA}">${pctA}</td></tr>`;
    });
    t += `<tr style="color:var(--text2)"><td>Suma de las actividades</td><td class="tc">${fmMBTotal(ingTotal,ingTotalUSD)}</td><td class="tc">${fmMBTotal(egTotal,egTotalUSD)}</td><td class="tc">${fmMBTotal(marTotal,marTotalUSD)}</td><td></td></tr>
      <tr style="color:var(--text2)"><td>− Transferencias internas <span style="font-size:11px">(cesiones y reposición entre actividades)</span></td><td class="tc">−${fmMBTotal(internasARS,internasUSD)}</td><td class="tc">−${fmMBTotal(internasARS,internasUSD)}</td><td class="tc">—</td><td></td></tr>
      <tr style="background:var(--bg2);font-weight:800"><td>Total consolidado</td><td class="tc">${fmMBTotal(ingCons,ingConsUSD)}</td><td class="tc">${fmMBTotal(egCons,egConsUSD)}</td>
        <td class="tc" style="color:${mc}">${marTotal>=0?'':'-'}${fmMBTotal(Math.abs(marTotal),Math.abs(marTotalUSD))}</td><td class="tc" style="color:${mc}">${conPctTotal?'100%':margenPctCons.toFixed(1)+'%'}</td></tr>
    </tbody></table>
    <div style="font-size:11px;color:var(--text3);margin-top:6px">Lo que una actividad le cede a otra es ingreso de una y egreso de la otra: en el consolidado se cancela y no cambia la utilidad. Cada actividad lo sigue mostrando en su detalle.${conPctTotal?'':' % de margen del consolidado = utilidad / ingresos consolidados.'}</div>${notaUSD320_}`;
    return t;
  }
  // v328 -- ¿De dónde sale el margen? Resultado productivo + resultado por tenencia, por actividad.
  const tenMB328_ = d => moneda === 'USD' ? (Number(d && d.tenUSD) || 0) : (Number(d && d.ten) || 0);
  const tenActs328 = [
    { nombre: 'Cría', emoji: '🐄', m: rCria.margen, mU: rCria.margenUSD, t: tenMB328_(rCria.detalle) },
    { nombre: 'Recría', emoji: '🌱', m: rRec.margen, mU: rRec.margenUSD, t: tenMB328_(rRec.detalle) },
    { nombre: 'Terminación', emoji: '🏭', m: rEng.margen, mU: rEng.margenUSD, t: tenMB328_(rEng.detalle) },
  ];
  const tenTot328 = tenActs328.reduce((a, x) => a + x.t, 0);
  const fechaEIMB328_ = (() => { const an = campanaAnteriorA_(campSelecMB); return an && an.fecha_fin ? fd(an.fecha_fin) : 'el inicio de la campaña'; })();
  function tablaTenencia328_() {
    const fmS = v => (v < 0 ? '-' : '') + (moneda === 'USD' ? 'U$D ' : '$ ') + fn(Math.round(Math.abs(v)));
    const col = v => v >= 0 ? 'var(--green-text)' : 'var(--red-text)';
    let t = `<table class="dt"><thead><tr><th>Actividad</th><th class="tc">Resultado productivo</th><th class="tc">Resultado por tenencia</th><th class="tc">Margen bruto</th><th class="tc">% del margen por tenencia</th></tr></thead><tbody>`;
    const fila = (lbl, mg, tn, est) => {
      const pr = mg - tn;
      return `<tr${est ? ' style="background:var(--bg2);font-weight:800"' : ''}><td style="font-weight:600">${lbl}</td><td class="tc" style="color:${col(pr)}">${fmS(pr)}</td><td class="tc" style="color:${col(tn)}">${fmS(tn)}</td><td class="tc" style="font-weight:700;color:${col(mg)}">${fmS(mg)}</td><td class="tc">${mg !== 0 ? (tn / Math.abs(mg) * 100).toFixed(1) + '%' : '—'}</td></tr>`;
    };
    tenActs328.forEach(x => { t += fila(x.emoji + ' ' + x.nombre, moneda === 'USD' ? x.mU : x.m, x.t); });
    t += fila('Total consolidado', moneda === 'USD' ? marTotalUSD : marTotal, tenTot328, true);
    t += `</tbody></table>
      <div style="font-size:12px;color:var(--text2);margin-top:8px;line-height:1.5">ℹ <strong>Resultado por tenencia</strong>: lo que se ganó o perdió solo por tener la hacienda mientras cambiaba su precio. Es la existencia inicial (las mismas cabezas y kilos) valorizada al precio del corte (${fd(fechaStockGlobal_)}) menos su valor al precio de inicio (${fechaEIMB328_}). <strong>Resultado productivo</strong> = margen bruto − tenencia: lo que generó el trabajo (kilos, terneros, cabezas); es lo mismo que valorizar la existencia inicial y la final al mismo precio, el del corte.${moneda === 'USD' ? ' En U$S la existencia inicial a precio del corte se pasa al dólar del corte: si la hacienda subió menos que el dólar, la tenencia da negativa.' : ''} Las compras y cesiones de la campaña no entran (se registran a su precio del día); las transferencias internas no cambian estos números.</div>`;
    return t;
  }
  // v333 -- Resultados por hectárea y carga animal, por actividad y total.
  function datosPorHa333_() {
    const U = moneda === 'USD';
    const rods = { cria: rodeosTodos().filter(r => normAct_(r.actividad) === 'cria'), recria: rodeosTodos().filter(r => normAct_(r.actividad) === 'recria'), terminacion: rodeosEngordeValidos_() };
    let kg = {}; try { kg = kgProducidosMB324_(campSelecObjMB, corteGlobal) || {}; } catch (e) { }
    const fIni = fechaInicioCampana333_(campSelecMB);
    const lst = [['cria', 'Cría', rCria], ['recria', 'Recría', rRec], ['terminacion', 'Terminación', rEng]].map(([k, nom, r]) => {
      const d = r.detalle || {}, dd = U ? _u320(d) : d;
      const ha = haActividad333_(campSelecMB, k).ha;
      const mg = U ? r.margenUSD : r.margen, tn = U ? (Number(d.tenUSD) || 0) : (Number(d.ten) || 0);
      const costo = (Number(dd.egAlim) || 0) + (Number(dd.egVet) || 0) + (Number(dd.egSueldos) || 0) + (Number(dd.egHonVet) || 0);
      let C = null; try { C = cargaMedia333_(rods[k], k, fIni, fechaStockGlobal_); } catch (e) { }
      // v344 -- Terminación también muestra kg/ha (Crist, 09/12/2026)
      const kgAct = k === 'cria' ? kg.cria : k === 'recria' ? kg.recria : kg.terminacion;
      return { k, nom, ha, mg, tn, costo, kg: (kgAct === undefined ? null : kgAct), cab: C ? (k === 'cria' ? C.cabSinPie : C.cab) : null, ev: C ? C.ev : null };
    });
    const ha = lst.reduce((a, x) => a + x.ha, 0);
    const tot = { k: 'total', nom: 'Total consolidado', ha, mg: U ? marTotalUSD : marTotal, tn: lst.reduce((a, x) => a + x.tn, 0), costo: lst.reduce((a, x) => a + x.costo, 0),
      kg: lst.every(x => x.kg !== null && x.kg !== undefined) ? lst.reduce((a, x) => a + Number(x.kg), 0) : null, // v344
      cab: lst.every(x => x.cab !== null) ? lst.reduce((a, x) => a + x.cab, 0) : null, ev: lst.every(x => x.ev !== null) ? lst.reduce((a, x) => a + x.ev, 0) : null };
    return { lst, tot, faltan: lst.filter(x => !(x.ha > 0)).map(x => x.nom) };
  }
  function tablaPorHa333_() {
    const P = datosPorHa333_();
    if (!(P.tot.ha > 0)) return `<div style="font-size:13px;color:var(--text2)">⚠ No hay hectáreas cargadas para esta campaña. Cargalas en <button class="btn btn-ghost btn-sm" onclick="goto('superficie_actividad')">🗺 Hectáreas por actividad y EV</button>.</div>`;
    const fmS = v => (v < 0 ? '-' : '') + (moneda === 'USD' ? 'U$D ' : '$ ') + fn(Math.round(Math.abs(v)));
    const col = v => v >= 0 ? 'var(--green-text)' : 'var(--red-text)';
    const q = (v, ha) => ha > 0 && v !== null && v !== undefined ? v / ha : null;
    // v344 -- que entre en el recuadro: títulos en dos renglones, menos margen y,
    // si la pantalla es angosta, barra para correr la tabla (antes "Cab / ha"
    // quedaba afuera). Fila del total con el mismo fondo en todas las celdas.
    const TH = 'style="white-space:normal;padding:8px 8px;line-height:1.25"';
    const tdS = est => 'padding:9px 8px' + (est ? ';background:var(--bg2);font-weight:800' : '');
    let t = `<div style="overflow-x:auto"><table class="dt"><thead><tr><th ${TH}>Actividad</th><th class="tc" ${TH}>Hectáreas</th><th class="tc" ${TH}>Margen bruto / ha</th><th class="tc" ${TH}>Productivo / ha</th><th class="tc" ${TH}>Tenencia / ha</th><th class="tc" ${TH}>Costo directo / ha</th><th class="tc" ${TH}>Kg producidos / ha</th><th class="tc" ${TH}>Carga EV / ha</th><th class="tc" ${TH}>Cab / ha</th></tr></thead><tbody>`;
    [...P.lst, P.tot].forEach(x => {
      const est = x.k === 'total', S_ = tdS(est);
      const m = q(x.mg, x.ha), pr = q(x.mg - x.tn, x.ha), tn = q(x.tn, x.ha), co = q(x.costo, x.ha), kg = q(x.kg, x.ha), ev = q(x.ev, x.ha), cb = q(x.cab, x.ha);
      t += `<tr><td style="${S_};font-weight:${est ? 800 : 600}">${x.nom}</td><td class="tc" style="${S_}">${x.ha > 0 ? fn(x.ha) : '—'}</td>
        <td class="tc" style="${S_};font-weight:${est ? 800 : 700};color:${m !== null ? col(m) : ''}">${m !== null ? fmS(m) : '—'}</td><td class="tc" style="${S_}">${pr !== null ? fmS(pr) : '—'}</td><td class="tc" style="${S_}">${tn !== null ? fmS(tn) : '—'}</td><td class="tc" style="${S_}">${co !== null ? fmS(co) : '—'}</td>
        <td class="tc" style="${S_}">${kg !== null ? fn(kg, 0) + ' kg' : '—'}</td><td class="tc" style="${S_}">${ev !== null ? fn(ev, 2) : '—'}</td><td class="tc" style="${S_}">${cb !== null ? fn(cb, 2) : '—'}</td></tr>`;
    });
    t += `</tbody></table></div>
      <div style="font-size:12px;color:var(--text2);margin-top:8px;line-height:1.5">ℹ Hectáreas de cada actividad en cada campo para esta campaña (Hectáreas por actividad y EV). El total usa el margen consolidado sobre ${fn(P.tot.ha)} ha. Carga animal con la existencia media de la campaña (inicio, cierre de cada mes y corte); en Cría las cabezas no incluyen terneros al pie y el ternero al pie es 0 EV. En Terminación los kg/ha son altos porque los corrales comen alimento que viene de afuera (se dividen por las hectáreas de los corrales).${P.faltan.length ? ' <strong>Sin hectáreas:</strong> ' + P.faltan.join(', ') + '.' : ''}</div>`;
    return t;
  }
  // Formateador para los totales/subtotales principales: en modo U$S usa el
  // valor YA CONVERTIDO por transacción (vUSD) directo, sin volver a convertir
  // — a diferencia de fmMB(), que asume que el valor que recibe está en ARS y
  // lo convierte con la cotización del corte (correcto para el detalle línea
  // por línea, que todavía no está migrado a conversión por transacción).
  function fmMBTotal(vARS, vUSD) {
    if (moneda==='USD') return 'U$D '+fn(Math.round(vUSD||0));
    return '$ '+fn(Math.round(vARS||0));
  }
  const mc  = marTotal>=0?'var(--green)':'var(--red)';
  const mb2 = marTotal>=0?'var(--green-bg)':'rgba(220,50,50,0.08)';

  // Criterio de campaña ÚNICO para toda esta pantalla (las 3 pestañas que
  // comparten estas variables: Reporte Directorio, Resultado económico,
  // Resultados productivos). campSelecMB ya es un campana_id real, así que
  // se compara directo con campanaEfectiva_() — no hace falta ningún
  // "puente" de texto libre como el que sí necesitan los dashboards
  // individuales de Cría/Recría/Terminación.
  const esCampanaActivaMB_ = !!(campSelecObjMB && (campSelecObjMB.activa===true || String(campSelecObjMB.activa).toUpperCase()==='TRUE'));
  const filtroCampanaMB_ = (fecha, campanaId) => {
    if (esCampanaActivaMB_ && (fecha||'') > corteGlobal) return false;
    return campanaEfectiva_(fecha, campanaId) === String(campSelecMB);
  };
  // Fecha a la que se valoriza el STOCK (cabezas) de "Stock actual por
  // actividad y categoría" — si la campaña elegida ya cerró, el stock que
  // corresponde es el que había al cierre (fecha_fin), no el de hoy; si
  // está en curso, respeta corteGlobal (hoy, o lo que se haya tipeado en
  // "Fecha de corte"). Mismo criterio que ya usa cada calcMargenXCampana_
  // para valorizar su propia EF.
  const fechaStockGlobal_ = (!esCampanaActivaMB_ && campSelecObjMB && campSelecObjMB.fecha_fin) ? campSelecObjMB.fecha_fin : corteGlobal;

  // OJO — bug encontrado y corregido: mortandad/abortos se leían de
  // S.cache SIN ningún filtro de fecha ni campaña, así que sumaban TODO el
  // histórico desde que existe el sistema, sin importar qué campaña
  // estuviera elegida arriba — afectaba a las 3 pestañas por igual, porque
  // mortCria/mortRec/mortEng/mortTot/abortCria/abortRec/abortTot se calculan
  // acá una sola vez y las comparten las tres.
  const mortandad = (S.cache.mortandad||[]).filter(m => filtroCampanaMB_(m.fecha, m.campana_id) && !esMortandadPorParicion_(m)); // v320 -- nacido muerto no es una muerte
  const mortResMB320_ = mortandadCriaCampana_(campSelecMB, corteGlobal);
  const abortos   = (S.cache.abortos||[]).filter(a => filtroCampanaMB_(a.fecha, a.campana_id));
  const rodeosAll = (S.catalogs&&S.catalogs.rodeos)||[];
  const rodeosRec = new Set(((S.resumenRecria&&S.resumenRecria.rodeos)||[]).map(r=>String(r.rodeo_id)));
  const rodeosEng = new Set(rodeosEngordeValidos_().map(r=>String(r.rodeo_id)));
  const rodeosCriaMB_ = new Set(rodeosAll.filter(r=>normAct_(r.actividad)==='cria').map(r=>String(r.rodeo_id)));
  const mortCria  = mortandad.filter(m=>{ const r=rodeosAll.find(x=>String(x.rodeo_id)===String(m.rodeo_id)); return r&&normAct_(r.actividad)==='cria'; }).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const mortRec   = mortandad.filter(m=>rodeosRec.has(String(m.rodeo_id))).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const mortEng   = mortandad.filter(m=>rodeosEng.has(String(m.rodeo_id))).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const mortTot   = mortCria+mortRec+mortEng;
  const abortCria = abortos.filter(a=>{ const r=rodeosAll.find(x=>String(x.rodeo_id)===String(a.rodeo_id)); return r&&normAct_(r.actividad)==='cria'; }).length;
  const abortRec  = abortos.filter(a=>rodeosRec.has(String(a.rodeo_id))).length;
  const abortTot  = abortCria+abortRec;

  // ── CONVERSIÓN ALIMENTICIA (MS) PONDERADA — TODA LA TERMINACIÓN ────────────
  // Es un promedio PONDERADO por kg producidos de cada corral (suma de kg MS de
  // todos los corrales / suma de kg ganados de todos los corrales), no un promedio
  // simple de las conversiones individuales — así un corral grande no queda
  // subrepresentado frente a uno chico. Al mezclar corrales con raciones distintas
  // es un número de panorama general; para el detalle real de cada corral, la
  // ficha de Costos de Terminación sigue siendo la referencia.
  let kgMSTerm = 0, costoMSTerm = 0, kgGTerm = 0, hayAlimSinMSTerm = false;
  rodeosEngordeValidos_().forEach(r => {
    const kgG_r = egKgGanadosHastaPesada_(r.rodeo_id, corteGlobal);
    const cm_r = egConversionMS_(r.rodeo_id, corteGlobal, kgG_r);
    kgMSTerm += cm_r.kgMS; costoMSTerm += cm_r.costoTotal; kgGTerm += Math.max(0, kgG_r);
    if (cm_r.hayAlimSinMS) hayAlimSinMSTerm = true;
  });
  const convTermPonderada = (kgGTerm > 0 && kgMSTerm > 0) ? kgMSTerm / kgGTerm : null;
  const costoKgMSTermPonderado = (kgMSTerm > 0 && !hayAlimSinMSTerm) ? costoMSTerm / kgMSTerm : null;

  if (tabMB === 'reporte') {
    const acts = [
      { nombre: 'Cría',        ing: rCria.ing, eg: rCria.eg, margen: rCria.margen, ingUSD: rCria.ingUSD, egUSD: rCria.egUSD, margenUSD: rCria.margenUSD, color: 'var(--green)', colorHex: getComputedStyle(document.documentElement).getPropertyValue('--green').trim()||'#2f6b3f', emoji: '🐄' },
      { nombre: 'Recría',      ing: rRec.ing,  eg: rRec.eg,  margen: rRec.margen,  ingUSD: rRec.ingUSD, egUSD: rRec.egUSD, margenUSD: rRec.margenUSD, color: 'var(--gold)',  colorHex: getComputedStyle(document.documentElement).getPropertyValue('--gold').trim()||'#b8860b', emoji: '🌱' },
      { nombre: 'Terminación', ing: rEng.ing,  eg: rEng.eg,  margen: rEng.margen,  ingUSD: rEng.ingUSD, egUSD: rEng.egUSD, margenUSD: rEng.margenUSD, color: 'var(--clay)',  colorHex: getComputedStyle(document.documentElement).getPropertyValue('--clay').trim()||'#a8512f', emoji: '🏭' },
    ];
    const margenPct = margenPctCons; // v320 -- sobre ingresos consolidados y en la moneda elegida
    const uidCh = 'ch'+Math.random().toString(36).slice(2,8);

    // ── Gráfico de barras: Utilidad por actividad (flat, sin sombras) ──────
    const maxAbsMargen = Math.max(1, ...acts.map(a=>Math.abs(a.margen)));
    const barW = 120, barGap = 60, chartH = 180, baseY = 230, chartW = acts.length*(barW+barGap)+barGap;
    let barsSvg = `<svg viewBox="0 0 ${chartW} 290" style="width:100%;height:auto;max-width:480px">`;
    barsSvg += `<defs>`;
    acts.forEach((a,i)=>{
      barsSvg += `<linearGradient id="gradBar${uidCh}${i}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${a.colorHex}"/>
        <stop offset="100%" stop-color="${a.colorHex}" stop-opacity="0.78"/>
      </linearGradient>`;
    });
    barsSvg += `<linearGradient id="gradBarNeg${uidCh}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#b3261e"/>
        <stop offset="100%" stop-color="#8c1d17"/>
      </linearGradient>
    </defs>`;
    for (let g=1; g<=3; g++) {
      const gy = baseY - (chartH*g/3);
      barsSvg += `<line x1="0" y1="${gy}" x2="${chartW}" y2="${gy}" stroke="var(--border)" stroke-width="1"/>`;
    }
    barsSvg += `<line x1="0" y1="${baseY}" x2="${chartW}" y2="${baseY}" stroke="var(--border2)" stroke-width="1.5"/>`;
    acts.forEach((a,i)=>{
      const x = barGap + i*(barW+barGap);
      const h = Math.round(Math.abs(a.margen)/maxAbsMargen*chartH);
      const y = a.margen>=0 ? baseY-h : baseY;
      const fillUrl = a.margen>=0 ? `url(#gradBar${uidCh}${i})` : `url(#gradBarNeg${uidCh})`;
      // % de aporte a la ganancia TOTAL (no a los ingresos) — solo tiene sentido
      // mostrarlo cuando el consolidado dio ganancia; si el total es negativo o
      // cero, el % individual queda engañoso (puede superar 100% o invertirse).
      const pctAporte = marTotal>0 ? (a.margen/marTotal*100) : null;
      barsSvg += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(h,2)}" rx="6" fill="${fillUrl}" stroke="${a.margen>=0?a.colorHex:'#8c1d17'}" stroke-width="1"/>`;
      barsSvg += `<text x="${x+barW/2}" y="${a.margen>=0?(pctAporte!==null?y-24:y-11):(pctAporte!==null?y+h+41:y+h+24)}" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)">${a.margen>=0?'':'-'}${fmMBTotal(Math.abs(a.margen),Math.abs(a.margenUSD))}</text>`;
      if (pctAporte !== null) {
        barsSvg += `<text x="${x+barW/2}" y="${a.margen>=0?y-9:y+h+24}" text-anchor="middle" font-size="13" font-weight="800" fill="${a.colorHex}">${pctAporte.toFixed(0)}% de la ganancia</text>`;
      }
      barsSvg += `<text x="${x+barW/2}" y="${baseY+26}" text-anchor="middle" font-size="14" font-weight="600" fill="var(--text2)">${a.emoji} ${a.nombre}</text>`;
    });
    barsSvg += `</svg>`;

    // ── Gráfico de dona: participación de cada actividad en los ingresos ───
    const totalIngDona = acts.reduce((s,a)=>s+Math.max(a.ing,0),0) || 1;
    const cx=110, cy=110, rOut=95, rIn=58;
    const gapDeg = 3; // separación visual entre segmentos
    let anguloAcum = -90; // empezar arriba
    let donaSvg = `<svg viewBox="0 0 220 220" style="width:100%;height:auto;max-width:230px">`;
    donaSvg += `<defs>`;
    acts.forEach((a,i)=>{
      donaSvg += `<linearGradient id="gradDona${uidCh}${i}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${a.colorHex}"/>
        <stop offset="100%" stop-color="${a.colorHex}" stop-opacity="0.82"/>
      </linearGradient>`;
    });
    donaSvg += `</defs>`;
    const etiquetasDona = [];
    acts.forEach((a,i)=>{
      const frac = Math.max(a.ing,0)/totalIngDona;
      if (frac<=0) return;
      const anguloIni = anguloAcum + (frac*360>gapDeg ? gapDeg/2 : 0);
      const anguloFin = anguloAcum + frac*360 - (frac*360>gapDeg ? gapDeg/2 : 0);
      const anguloMed = (anguloIni+anguloFin)/2;
      anguloAcum += frac*360;
      const rad = g => g*Math.PI/180;
      const x1o=cx+rOut*Math.cos(rad(anguloIni)), y1o=cy+rOut*Math.sin(rad(anguloIni));
      const x2o=cx+rOut*Math.cos(rad(anguloFin)), y2o=cy+rOut*Math.sin(rad(anguloFin));
      const x1i=cx+rIn*Math.cos(rad(anguloFin)),  y1i=cy+rIn*Math.sin(rad(anguloFin));
      const x2i=cx+rIn*Math.cos(rad(anguloIni)),  y2i=cy+rIn*Math.sin(rad(anguloIni));
      const largeArc = (anguloFin-anguloIni)>180?1:0;
      donaSvg += `<path d="M${x1o},${y1o} A${rOut},${rOut} 0 ${largeArc} 1 ${x2o},${y2o} L${x1i},${y1i} A${rIn},${rIn} 0 ${largeArc} 0 ${x2i},${y2i} Z" fill="url(#gradDona${uidCh}${i})" stroke="#fff" stroke-width="1.5"/>`;
      if (frac>=0.08) {
        const rMid = (rOut+rIn)/2;
        const xL=cx+rMid*Math.cos(rad(anguloMed)), yL=cy+rMid*Math.sin(rad(anguloMed));
        etiquetasDona.push(`<text x="${xL}" y="${yL+4}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${Math.round(frac*100)}%</text>`);
      }
    });
    donaSvg += etiquetasDona.join('');
    donaSvg += `<circle cx="${cx}" cy="${cy}" r="${rIn-3}" fill="var(--bg)"/>`;
    donaSvg += `<text x="${cx}" y="${cy-6}" text-anchor="middle" font-size="12" fill="var(--text3)" font-weight="600">INGRESOS</text>`;
    donaSvg += `<text x="${cx}" y="${cy+16}" text-anchor="middle" font-size="15" fill="var(--text)" font-weight="800">${fmMBTotal(ingTotal,ingTotalUSD)}</text>`;
    donaSvg += `</svg>`;

    h += `<div class="print-cover" style="flex-direction:column;border-bottom:4px solid #2f6b3f;padding-bottom:22px;margin-bottom:26px;page-break-after:avoid">
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:14px">
        <img src="https://agroganaderalosmedanos.github.io/isologo.png" style="width:64px;height:64px;object-fit:contain">
        <div>
          <div style="font-family:'Aptos','Calibri','Segoe UI',-apple-system,sans-serif;font-size:26px;font-weight:800;letter-spacing:.01em;color:#1f2a17">AGROGANADERA LOS MÉDANOS</div>
          <div style="font-size:15px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#b8860b;margin-top:2px">Margen Bruto Ganadero</div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:#6b6357">
        <span>Informe consolidado · Cría · Recría · Terminación</span>
        <span>Resultado al <strong style="color:#2b261f">${fd(corteGlobal)}</strong> · Moneda: <strong style="color:#2b261f">${moneda}</strong></span>
      </div>
    </div>`;

    h += `<div class="no-print" style="background:linear-gradient(135deg,var(--sidebar-bg),#2d4020);border-radius:16px;padding:28px 32px;margin-bottom:20px;color:#f3efe6;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap">
      <div>
        <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:0.75;margin-bottom:6px">Informe ejecutivo · Agroganadera Los Médanos</div>
        <div style="font-size:22px;font-weight:800;margin-bottom:2px">Resultado consolidado al ${fd(corteGlobal)}</div>
        <div style="font-size:13px;opacity:0.8">Cría · Recría · Terminación</div>
      </div>
      <button class="btn no-print" onclick="descargarInformeDirectorioPdf325_()" title="Arma el Informe al Directorio (13 páginas) con esta campaña, fecha de corte y moneda. En la ventana de impresión elegí 'Guardar como PDF'."
        style="background:#fff;color:var(--sidebar-bg);border:none;border-radius:8px;padding:10px 18px;font-weight:700;font-size:13px;cursor:pointer;white-space:nowrap">
        📥 Descargar PDF${moneda==='USD'?' en U$S':''}
      </button>
    </div>`;

    h += `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:20px">
      <div class="panel" style="margin-bottom:0;text-align:center;padding:18px 12px">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text3);letter-spacing:.04em">Ingresos totales</div>
        <div style="font-size:22px;font-weight:800;color:var(--green-text);margin-top:6px">${fmMBTotal(ingCons,ingConsUSD)}</div>
        <div style="font-size:10px;color:var(--text3);margin-top:2px">sin transferencias internas</div>
      </div>
      <div class="panel" style="margin-bottom:0;text-align:center;padding:18px 12px">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text3);letter-spacing:.04em">Egresos totales</div>
        <div style="font-size:22px;font-weight:800;color:var(--clay-text);margin-top:6px">${fmMBTotal(egCons,egConsUSD)}</div>
        <div style="font-size:10px;color:var(--text3);margin-top:2px">sin transferencias internas</div>
      </div>
      <div class="panel" style="margin-bottom:0;text-align:center;padding:18px 12px;background:${mb2};border:2px solid ${mc}">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:${mc};letter-spacing:.04em">Utilidad total</div>
        <div style="font-size:22px;font-weight:800;color:${mc};margin-top:6px">${marTotal>=0?'':'-'}${fmMBTotal(Math.abs(marTotal),Math.abs(marTotalUSD))}</div>
      </div>
      <div class="panel" style="margin-bottom:0;text-align:center;padding:18px 12px">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text3);letter-spacing:.04em">Margen s/ ingresos</div>
        <div style="font-size:22px;font-weight:800;color:${mc};margin-top:6px">${margenPct.toFixed(1)}%</div>
      </div>
    </div>`;

    if (convTermPonderada !== null) {
      h += `<div class="panel" style="margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;background:var(--gold-bg)">
        <div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--gold-text);letter-spacing:.04em">🏭 Conversión alimenticia — Terminación (promedio ponderado, todos los corrales)</div>
          <div style="font-size:11px;color:var(--text3);margin-top:2px">${costoKgMSTermPonderado?'Costo del alimento: '+fmMB(costoKgMSTermPonderado)+' por kg de materia seca · kg de MS consumidos por kg ganado →':hayAlimSinMSTerm?'⚠ hay corrales con alimentos sin % MS cargado':''}</div>
        </div>
        <div style="font-size:24px;font-weight:800;color:var(--gold)">${fn(convTermPonderada,1)} : 1</div>
      </div>`;
    }

    h += `<div class="panel">
      <div class="panel-title">📋 Resumen por actividad</div>
      ${tablaActs320_(acts, false)}
    </div>`;
    h += `<div class="panel">
      <div class="panel-title">⚖ ¿De dónde sale el margen? Resultado productivo y por tenencia</div>
      ${tablaTenencia328_()}
    </div>`;
    try { h += `<div class="panel"><div class="panel-title">🗺 Resultados por hectárea y carga animal</div>${tablaPorHa333_()}</div>`; } catch (e) { console.warn('por ha MB', e); } // v333

    h += `<div style="display:grid;grid-template-columns:1.3fr 1fr;gap:16px;margin-bottom:20px;align-items:stretch">
      <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column">
        <div class="panel-title">📊 Utilidad por actividad</div>
        <table class="dt xl-only" style="display:none"><thead><tr><th>Actividad</th><th>Utilidad</th><th>% de la utilidad total</th></tr></thead><tbody>${acts.map(a=>`<tr><td>${a.emoji} ${a.nombre}</td><td>${a.margen>=0?'':'-'}${fmMBTotal(Math.abs(a.margen),Math.abs(a.margenUSD))}</td><td>${marTotal!==0?(a.margen/Math.abs(marTotal)*100).toFixed(1)+'%':'—'}</td></tr>`).join('')}</tbody></table>
        <div style="flex:1;display:flex;align-items:center;justify-content:center;padding-top:8px">${barsSvg}</div>
      </div>
      <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column">
        <div class="panel-title">🥧 Participación en ingresos</div>
        <table class="dt xl-only" style="display:none"><thead><tr><th>Actividad</th><th>Ingresos</th><th>% de los ingresos</th></tr></thead><tbody>${acts.map(a=>`<tr><td>${a.emoji} ${a.nombre}</td><td>${fmMBTotal(a.ing,a.ingUSD)}</td><td>${ingTotal>0?(Math.max(a.ing,0)/acts.reduce((x,b)=>x+Math.max(b.ing,0),0)*100).toFixed(1)+'%':'—'}</td></tr>`).join('')}</tbody></table>
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding-top:8px">
          ${donaSvg}
          <div style="display:flex;flex-direction:column;gap:6px;width:100%">
            ${acts.map(a=>{ const pct = ingTotal>0?(Math.max(a.ing,0)/totalIngDona*100):0; return `
            <div style="display:flex;align-items:center;gap:8px;font-size:12.5px">
              <span style="width:10px;height:10px;border-radius:3px;background:${a.colorHex};flex-shrink:0"></span>
              <span style="color:var(--text2);flex:1">${a.emoji} ${a.nombre}</span>
              <strong>${pct.toFixed(0)}%</strong>
            </div>`; }).join('')}
          </div>
        </div>
      </div>
    </div>`;

    // ── EXISTENCIAS (EI/EF consolidado — cabezas e importe) ────────────────
    // EI ya NO incluye los nacimientos del período (antes quedaban escondidos
    // adentro del "Saldo inicial" que se crea automáticamente al registrar una
    // Parición, lo que hacía que EI + Ventas + Mortandad no cerrara contra EF
    // para quien mira el informe desde afuera). Se muestran aparte, como una
    // línea propia, para que la cuenta cierre de forma intuitiva.
    const eiCabTotal = (rCria.detalle.eiCab||0) + (rRec.detalle.eiCab||0) + (rEng.detalle.eiCab||0);
    const efCabTotal = (rCria.detalle.efCab||0) + (rRec.detalle.efCab||0) + (rEng.detalle.efCab||0);
    const nacCabTotal = (rCria.detalle.nacCab||0) + (rRec.detalle.nacCab||0) + (rEng.detalle.nacCab||0);
    const nacImpTotal = (rCria.detalle.nacImp||0) + (rRec.detalle.nacImp||0) + (rEng.detalle.nacImp||0);
    const eiImpTotal = (rCria.detalle.ei||0) + (rRec.detalle.ei||0) + (rEng.detalle.ei||0);
    const efImpTotal = (rCria.detalle.ef||0) + (rRec.detalle.ef||0) + (rEng.detalle.ef||0);
    const deltaCab = efCabTotal - eiCabTotal;
    const deltaCabPct = eiCabTotal>0 ? (deltaCab/eiCabTotal*100) : null;
    const deltaImp = efImpTotal - eiImpTotal;
    const deltaColor = deltaCab>=0 ? 'var(--green-text)' : 'var(--red-text)';
    const uidChart = 'mb'+Math.random().toString(36).slice(2,8);

    const maxCab = Math.max(1, eiCabTotal, efCabTotal);
    const cbW=110, cbGap=70, cbH=170, cbBase=200, cbChartW = cbGap*3+cbW*2;
    const hEI = Math.round(eiCabTotal/maxCab*cbH), hEF = Math.round(efCabTotal/maxCab*cbH);
    const xEI = cbGap, xEF = cbGap*2+cbW;
    let existSvg = `<svg viewBox="0 0 ${cbChartW} 240" style="width:100%;height:auto;max-width:300px">
      <defs>
        <linearGradient id="gradEI${uidChart}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--gold)" stop-opacity="1"/><stop offset="100%" stop-color="var(--gold)" stop-opacity="0.55"/>
        </linearGradient>
        <linearGradient id="gradEF${uidChart}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--green)" stop-opacity="1"/><stop offset="100%" stop-color="var(--green)" stop-opacity="0.55"/>
        </linearGradient>
        <filter id="softShadowEx${uidChart}" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity="0.18"/>
        </filter>
      </defs>
      <line x1="0" y1="${cbBase}" x2="${cbChartW}" y2="${cbBase}" stroke="var(--border2)" stroke-width="1.5"/>
      <rect x="${xEI}" y="${cbBase-hEI}" width="${cbW}" height="${Math.max(hEI,2)}" rx="8" fill="url(#gradEI${uidChart})" filter="url(#softShadowEx${uidChart})"/>
      <text x="${xEI+cbW/2}" y="${cbBase-hEI-12}" text-anchor="middle" font-size="18" font-weight="800" fill="var(--text)">${fn(eiCabTotal)}</text>
      <text x="${xEI+cbW/2}" y="${cbBase+24}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--text2)">Existencia inicial</text>
      <rect x="${xEF}" y="${cbBase-hEF}" width="${cbW}" height="${Math.max(hEF,2)}" rx="8" fill="url(#gradEF${uidChart})" filter="url(#softShadowEx${uidChart})"/>
      <text x="${xEF+cbW/2}" y="${cbBase-hEF-12}" text-anchor="middle" font-size="18" font-weight="800" fill="var(--text)">${fn(efCabTotal)}</text>
      <text x="${xEF+cbW/2}" y="${cbBase+24}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--text2)">Existencia final</text>
    </svg>`;

    h += `<div style="display:grid;grid-template-columns:1fr 1.2fr;gap:16px;margin-bottom:20px;align-items:stretch">
      <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column">
        <div class="panel-title">🐄 Existencia — cabezas</div>
        <table class="dt xl-only" style="display:none"><tbody><tr><td>Existencia inicial</td><td>${fn(eiCabTotal)}</td></tr><tr><td>Existencia final</td><td>${fn(efCabTotal)}</td></tr><tr><td>Variación</td><td>${deltaCab>=0?'+':'−'}${fn(Math.abs(deltaCab))}</td><td>${deltaCabPct!==null?(deltaCabPct>=0?'+':'')+deltaCabPct.toFixed(1)+'%':''}</td></tr></tbody></table>
        <div style="flex:1;display:flex;align-items:center;justify-content:center;padding-top:4px">${existSvg}</div>
        <div style="text-align:center;font-size:13px;color:${deltaColor};font-weight:700;margin-top:4px">
          ${deltaCab>=0?'▲':'▼'} ${fn(Math.abs(deltaCab))} cabezas ${deltaCabPct!==null?`(${deltaCabPct>=0?'+':''}${deltaCabPct.toFixed(1)}%)`:''}
        </div>
      </div>
      <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:center">
        <div class="panel-title">💰 Existencia — importe</div>
        <table class="dt"><thead><tr><th></th><th class="tc">Cabezas</th><th class="tc">Importe</th></tr></thead><tbody>
          <tr><td style="font-weight:600">Existencia inicial (EI)</td><td class="tc">${fn(eiCabTotal)}</td><td class="tc">${fmMB(eiImpTotal)}</td></tr>
          <tr><td style="font-weight:600">Existencia final (EF)</td><td class="tc">${fn(efCabTotal)}</td><td class="tc">${fmMB(efImpTotal)}</td></tr>
          <tr style="background:var(--bg2);font-weight:800">
            <td>Variación</td>
            <td class="tc" style="color:${deltaColor}">${deltaCab>=0?'+':''}${fn(deltaCab)}</td>
            <td class="tc" style="color:${deltaColor}">${deltaImp>=0?'+':'−'}${fmMB(Math.abs(deltaImp))}</td>
          </tr>
        </tbody></table>
        <div style="font-size:11px;color:var(--text3);margin-top:6px">La variación de importe junta nacimientos, compras, ventas, muertes, cesiones y el cambio de precio de la hacienda. El movimiento de cabezas está en la conciliación de abajo.</div>
      </div>
    </div>`;

    // ── Conciliación de Existencia consolidada (cabezas) ────────────────────
    // Las cesiones entre Cría/Recría/Terminación deberían cancelarse entre sí acá
    // (lo que una envía, otra la recibe) — si no cancelan del todo, es señal de que
    // alguna cesión fue a parar a un rodeo que ninguna de las tres actividades
    // reconoce como propio.
    h += buildConciliacionCabezas_('Consolidado (Cría + Recría + Terminación)', {
      // v323 -- de dónde salen las cesiones (Crist: "¿no son más de 462?")
      cesionesDetalle: [
        ['de Cría a Recría', Number(rCria.detalle.cesEnvCab) || 0],
        ['de Recría a Terminación', Number(rEng.detalle.cesRecCab) || 0],
        ['reposición de vientres, de Recría a Cría', Number(rCria.detalle.cesRecCab) || 0],
      ].filter(x => x[1]),
      ei: eiCabTotal,
      compras: (rCria.detalle.comprasCab||0) + (rRec.detalle.comprasCab||0) + (rEng.detalle.comprasCab||0),
      cesionesRecibidas: (rCria.detalle.cesRecCab||0) + (rRec.detalle.cesRecCab||0) + (rEng.detalle.cesRecCab||0),
      nacimientos: nacCabTotal,
      cesionesEnviadas: (rCria.detalle.cesEnvCab||0) + (rRec.detalle.cesEnvCab||0) + (rEng.detalle.cesEnvCab||0),
      ventas: (rCria.detalle.ventasCab||0) + (rRec.detalle.ventasCab||0) + (rEng.detalle.ventasCab||0),
      mortandad: (rCria.detalle.mortCab||0) + (rRec.detalle.mortCab||0) + (rEng.detalle.mortCab||0),
    }, efCabTotal);


    // ── INDICADORES PRODUCTIVOS Y SANITARIOS ───────────────────────────────
    const pariciones = (S.cache.pariciones || []).filter(p => filtroCampanaMB_(p.fecha, p.campana_id)); // v320 -- solo la campaña elegida
    const pariVivosTot = pariciones.reduce((s,p)=>s+(Number(p.nacidos_vivos)||0),0);
    const pariMuertosTot = pariciones.reduce((s,p)=>s+(Number(p.nacidos_muertos)||0),0);

    const rodeosEngGDP = rodeosEngordeValidos_();
    const gdpsRep = [];
    rodeosEngGDP.forEach(r => { const g = egGanDiaria_(r.rodeo_id); if (g!==null && g!==undefined && !isNaN(g)) gdpsRep.push(g); });
    const gdpPromRep = gdpsRep.length ? gdpsRep.reduce((s,v)=>s+v,0)/gdpsRep.length : null;
    const efCabEng = rEng.detalle.efCab||0;

    const kpiGeneral = S.dashboard && S.dashboard.general;
    const indicePrenez = kpiGeneral && kpiGeneral.servicio ? kpiGeneral.servicio.indice_prenez : null;
    const totPrenadas = kpiGeneral && kpiGeneral.servicio ? (kpiGeneral.servicio.total_prenadas||0) : 0;

    function tarjetaInd_(icono, label, valor, sub, color) {
      return `<div style="background:var(--bg2);border-radius:8px;padding:10px 12px;flex:1;min-width:120px">
        <div style="font-size:15px;margin-bottom:2px">${icono}</div>
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text3);letter-spacing:.03em">${label}</div>
        <div style="font-size:16px;font-weight:800;margin-top:2px;color:${color||'var(--text)'}">${valor}</div>
        ${sub?`<div style="font-size:10px;color:var(--text3);margin-top:2px;line-height:1.4">${sub}</div>`:''}
      </div>`;
    }

    h += `<div class="panel">
      <div class="panel-title">🩺 Indicadores productivos y sanitarios</div>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px">
        ${tarjetaInd_('🐮','Índice de preñez', indicePrenez!==null&&indicePrenez!==undefined?indicePrenez+'%':'—', 'Global de servicio')}
        ${tarjetaInd_('✦','Pariciones (vivos)', fn(pariVivosTot), pariMuertosTot>0?`${fn(pariMuertosTot)} nacidos muertos`:'Sin nacidos muertos')}
        ${tarjetaInd_('💀','Mortandad', fn(mortTot)+' cab.',
            (mortTot>0?'Cría · Recría · Terminación':'Sin bajas registradas') +
            (mortResMB320_.tot.nacMuertos?`<br><span style="font-size:10px;opacity:.8">+ ${fn(mortResMB320_.tot.nacMuertos)} nacidos muertos (aparte)</span>`:'') +
            `<br><span style="font-size:10px;opacity:.8">sobre Exist. Final: ${fn(efCabTotal)} cab.</span>`,
            mortTot>0?'var(--red-text)':'var(--green-text)')}
        ${tarjetaInd_('⊘','Abortos', fn(abortTot),
            (abortTot>0?'Cría · Recría':'Sin abortos registrados') +
            (totPrenadas>0?`<br><span style="font-size:10px;opacity:.8">sobre ${fn(totPrenadas)} preñadas (vaca+vaquillona)</span>`:''),
            abortTot>0?'var(--clay-text)':'var(--green-text)')}
        ${tarjetaInd_('⚖','GDP Terminación', gdpPromRep!==null?fn(gdpPromRep,3)+' kg/día':'—', gdpPromRep!==null?`Promedio ${gdpsRep.length} de ${rodeosEngGDP.length} corrales${gdpsRep.length<rodeosEngGDP.length?' (resto sin pesadas suficientes)':''}`:'Sin pesadas suficientes')}
        ${tarjetaInd_('🏭','Existencia en Terminación', fn(efCabEng)+' cab.', 'Al '+fd(corteGlobal))}
      </div>
    </div>`;

    // ── VENTAS Y STOCK POR CATEGORÍA ─────────────────────────────────────────
    // Se reutiliza calcStockHacienda_ (misma lógica que Stock de Hacienda) solo
    // para obtener ventas y stock final agrupados por categoría. No se compara
    // ventas contra la Existencia Inicial: un animal puede cambiar de categoría
    // entre el inicio del período y el momento de la venta (ternero → novillito
    // → novillo), así que "% sobre EI" distorsiona — lo que sí es comparable es
    // la participación de cada categoría sobre el total vendido o sobre el
    // stock actual.
    let ventasCatRows = [];
    let stockCatRows = [];
    try {
      // v320 -- ventas SOLO de la campaña elegida (antes sumaba desde el 2000: 980 cab. contra 509 de la campaña)
      const dataCat = calcStockHacienda_((campSelecObjMB && campSelecObjMB.fecha_inicio) || '2000-01-01', fechaStockGlobal_, null, false);
      // Los rodeos "X venta" (ej. "Vaca venta") son un bucket logístico para
      // hacienda ya apartada para la venta — se agrupan con su categoría base.
      const CATSKNOWN = ['Toro','Vaca','Vaquillona','Vaquillona proximo servicio','Vaquilloncita','Novillito','Ternero','Ternera','Novillo'];
      const mergedCat = {};
      Object.values(dataCat.filas).forEach(f => {
        let key = String(f.categoria || '').trim();
        key = key.charAt(0).toUpperCase() + key.slice(1); // v320 -- 'torito' → 'Torito'
        const low = key.toLowerCase();
        if (low.indexOf('venta') !== -1) {
          const base = low.replace(/venta/g,'').trim();
          const match = CATSKNOWN.find(c => c.toLowerCase() === base);
          key = match || (base.charAt(0).toUpperCase()+base.slice(1));
        }
        if (!mergedCat[key]) mergedCat[key] = { categoria: key, ventas:0, sf:0 };
        mergedCat[key].ventas += f.ventas;
        mergedCat[key].sf += f.sf;
      });
      // v324 -- Ventas por categoría desde las VENTAS de la campaña (mismo filtro que la conciliación:
      // 509 cab. en 2026/2027). calcStockHacienda_ contaba como "venta" otras salidas (ej. 222 terneras).
      const rPorIdVC = Object.fromEntries(((S.catalogs && S.catalogs.rodeos) || []).map(r => [String(r.rodeo_id), r]));
      const vcAgr = {};
      (S.cache.ventas || []).filter(v => filtroCampanaMB_(v.fecha_salida, v.campana_id)).forEach(v => {
        const r = rPorIdVC[String(v.rodeo_id)] || {};
        let cat = String(r.categoria || 'Sin categoría').trim(); cat = cat.charAt(0).toUpperCase() + cat.slice(1);
        const act = normAct_(r.actividad); const actN = act === 'cria' ? 'Cría' : act === 'recria' ? 'Recría' : act === 'engorde' ? 'Terminación' : '';
        const k = cat + (actN ? ' (' + actN + ')' : '');
        if (!vcAgr[k]) vcAgr[k] = { categoria: k, ventas: 0, sf: 0 };
        vcAgr[k].ventas += Number(v.cant_animales) || 0;
      });
      ventasCatRows = Object.values(vcAgr).filter(f => f.ventas > 0).sort((a,b)=>b.ventas-a.ventas);
      stockCatRows = Object.values(mergedCat)
        .filter(f => f.sf > 0)
        .sort((a,b)=>b.sf-a.sf);
    } catch (err) { ventasCatRows = []; stockCatRows = []; }

    if (stockCatRows.length) {
      const totStockCat = stockCatRows.reduce((s,r)=>s+r.sf,0);
      h += `<div class="panel">
        <div class="panel-title">📦 Stock por categoría — al ${fd(fechaStockGlobal_)}</div>
        <table class="dt"><thead><tr><th>Categoría</th><th class="tc">Cabezas</th><th class="tc">% del stock total</th></tr></thead><tbody>
          ${stockCatRows.map(r=>`<tr>
            <td style="font-weight:600">${r.categoria}</td>
            <td class="tc">${fn(r.sf)}</td>
            <td class="tc">${(r.sf/totStockCat*100).toFixed(1)}%</td>
          </tr>`).join('')}
          <tr style="background:var(--bg2);font-weight:800">
            <td>Total</td>
            <td class="tc">${fn(totStockCat)}</td>
            <td class="tc">100.0%</td>
          </tr>
        </tbody></table>
      </div>`;
    }

    if (ventasCatRows.length) {
      const totVentasCat = ventasCatRows.reduce((s,r)=>s+r.ventas,0);
      h += `<div class="panel">
        <div class="panel-title">🐄 Ventas por categoría</div>
        <table class="dt"><thead><tr><th>Categoría</th><th class="tc">Cabezas vendidas</th><th class="tc">% del total vendido</th></tr></thead><tbody>
          ${ventasCatRows.map(r=>`<tr>
            <td style="font-weight:600">${r.categoria}</td>
            <td class="tc">${fn(r.ventas)}</td>
            <td class="tc">${(r.ventas/totVentasCat*100).toFixed(1)}%</td>
          </tr>`).join('')}
          <tr style="background:var(--bg2);font-weight:800">
            <td>Total</td>
            <td class="tc">${fn(totVentasCat)}</td>
            <td class="tc">100.0%</td>
          </tr>
        </tbody></table>
      </div>`;
    }

    // ── DETALLE DE INGRESOS Y EGRESOS POR ACTIVIDAD ─────────────────────────
    // Se agrega acá (además de en la pestaña "Resultado económico") para que
    // el Reporte Directorio impreso/PDF quede completo y permita rastrear
    // diferencias entre dos informes línea por línea, sin tener que cambiar
    // de pestaña y volver a imprimir.
    h += '<div class="section-label" style="margin-top:4px">💵 Detalle de Ingresos y Egresos por actividad</div>';
    h += buildDetalleIngresosEgresosPorActividad_();

    // ── ANÁLISIS ────────────────────────────────────────────────────────
    const actsOrdenadas = acts.slice().sort((a,b)=>b.margen-a.margen);
    const mejorAct = actsOrdenadas[0];
    const peorAct  = actsOrdenadas[actsOrdenadas.length-1];
    const tendenciaTxt = deltaCab>0
      ? `la existencia total de hacienda creció ${fn(deltaCab)} cabezas (${deltaCabPct!==null?deltaCabPct.toFixed(1):'—'}%) respecto del inicio del período`
      : deltaCab<0
        ? `la existencia total de hacienda se redujo en ${fn(Math.abs(deltaCab))} cabezas (${deltaCabPct!==null?Math.abs(deltaCabPct).toFixed(1):'—'}%) respecto del inicio del período`
        : `la existencia total de hacienda se mantuvo estable respecto del inicio del período`;
    const _mT = mortResMB320_.tot, _mM = mortResMB320_.muertes;
    const sanidadTxt = (mortTot>0||abortTot>0)
      ? `En materia sanitaria se registraron ${mortTot>0?fn(mortTot)+' muertes':''}${mortTot>0&&abortTot>0?' y ':''}${abortTot>0?fn(abortTot)+' abortos':''}${_mT.vivos?`. De los ${fn(_mT.vivos)} terneros nacidos vivos murieron ${fn(_mT.depred+_mT.otras)} (${(( _mT.depred+_mT.otras)/_mT.vivos*100).toFixed(1).replace('.',',')}%)${_mT.depred?`, ${fn(_mT.depred)} de ellos por depredación (puma y otros)`:''}, y hubo ${fn(_mT.nacMuertos)} nacidos muertos`:''}${_mM.vacas?`; murieron ${fn(_mM.vacas)} vacas de cría`:''}.`
      : `No se registraron pérdidas por mortandad ni abortos en el período, un resultado sanitario sólido.`;
    const gdpTxt = gdpPromRep!==null ? ` En Terminación, la ganancia diaria de peso promedio fue de ${fn(gdpPromRep,3)} kg/día.` : '';

    const bulletsAnalisis = [
      `Al ${fd(corteGlobal)}, el resultado consolidado de Agroganadera Los Médanos arroja una utilidad ${marTotal>=0?'':'negativa '}de ${fmMBTotal(Math.abs(marTotal),Math.abs(marTotalUSD))} sobre ingresos totales de ${fmMBTotal(ingCons,ingConsUSD)} (sin transferencias internas), equivalente a un margen del ${margenPct.toFixed(1)}% sobre ingresos.`,
      `${mejorAct.emoji} ${mejorAct.nombre} fue la actividad más rentable del período con ${fmMBTotal(mejorAct.margen,mejorAct.margenUSD)}${peorAct.margen<0?`, mientras que ${peorAct.emoji} ${peorAct.nombre} cerró con un resultado negativo de ${fmMBTotal(Math.abs(peorAct.margen),Math.abs(peorAct.margenUSD))}`:''}.`,
      `En cuanto a la hacienda, ${tendenciaTxt}, con ${fn(pariVivosTot)} nacimientos vivos registrados en el período${pariMuertosTot>0?` (y ${fn(pariMuertosTot)} nacidos muertos)`:''}.`,
      sanidadTxt,
    ];
    // v328 -- productivo vs. tenencia
    { const mgT = moneda === 'USD' ? marTotalUSD : marTotal, prT = mgT - tenTot328, fmS = v => (moneda === 'USD' ? 'U$D ' : '$ ') + fn(Math.round(Math.abs(v)));
      bulletsAnalisis.splice(2, 0, `De la utilidad, ${prT >= 0 ? '' : 'un resultado negativo de '}${fmS(prT)} es resultado productivo (lo que generó el trabajo: kilos, terneros y cabezas) y ${tenTot328 >= 0 ? fmS(tenTot328) + ' es resultado por tenencia' : 'la tenencia restó ' + fmS(tenTot328)} (${tenTot328 >= 0 ? 'lo que se valorizó' : 'lo que perdió valor'} la hacienda que ya teníamos al inicio por la variación de su precio${moneda === 'USD' ? ' medido en dólares' : ''}).`); }
    if (gdpTxt) bulletsAnalisis.push(gdpTxt.trim());

    h += `<div class="panel" style="background:linear-gradient(135deg,var(--bg2),var(--bg))">
      <div class="panel-title">🧭 Análisis</div>
      <ul style="font-size:14px;line-height:1.7;color:var(--text2);margin:0;padding-left:20px">
        ${bulletsAnalisis.map(b=>`<li>${b}</li>`).join('')}
      </ul>
    </div>`;

    // ── Pie del informe: fecha real de generación + versión del sistema.
    // Fundamental para poder comparar dos PDFs viejos entre sí — la fecha de
    // CORTE (arriba, en el encabezado) puede ser la misma en dos informes,
    // pero si se generaron con versiones distintas del sistema, los cálculos
    // de EI/EF pueden diferir aunque los datos de Sheets no hayan cambiado.
    h += `<div style="text-align:center;font-size:11px;color:var(--text3);margin-top:18px;padding-top:14px;border-top:1px solid var(--border)">
      Agroganadera Los Médanos · Informe generado el ${fd(today())} · Versión del sistema: ${APP_VERSION} · Uso interno y para inversores
    </div>`;

    // v325 -- DATOS del Informe al Directorio en PDF (botón "Descargar PDF"): todo con la
    // campaña, la fecha de corte y la moneda de esta pantalla. Se arma acá porque usa los
    // mismos números que el Reporte. Importes crudos (sin formato) en la moneda elegida.
    try {
      const U = moneda === 'USD';
      const val = (d, k) => U ? (Number(_u320(d)[k]) || 0) : (Number(d[k]) || 0);
      const tot = (r, k) => U ? (Number(r[k + 'USD']) || 0) : (Number(r[k]) || 0);
      const pct = (a, b) => b ? a / b * 100 : null;
      const ingC = U ? ingConsUSD : ingCons, egC = U ? egConsUSD : egCons, utC = U ? marTotalUSD : marTotal;
      const det = {
        cria: { ingVentas: val(rCria.detalle,'ingVentas'), ingCes: val(rCria.detalle,'ingCesiones'), ef: val(rCria.detalle,'ef'), ei: val(rCria.detalle,'ei'), compras: val(rCria.detalle,'compras'), repos: val(rCria.detalle,'reposicionVientres'), alim: val(rCria.detalle,'egAlim'), vet: val(rCria.detalle,'egVet'), sueldos: val(rCria.detalle,'egSueldos'), hon: val(rCria.detalle,'egHonVet') },
        recria: { ingVentas: val(rRec.detalle,'ingVentas'), ingCesEng: val(rRec.detalle,'ingCesEng'), ingRepos: val(rRec.detalle,'ingReposicionACria'), ef: val(rRec.detalle,'ef'), ei: val(rRec.detalle,'ei'), cesCria: val(rRec.detalle,'egCesionCria'), compras: val(rRec.detalle,'egCompraExt'), alim: val(rRec.detalle,'egAlim'), vet: val(rRec.detalle,'egVet'), sueldos: val(rRec.detalle,'egSueldos'), hon: val(rRec.detalle,'egHonVet') },
        term: { ingVentas: val(rEng.detalle,'ingVentas'), ef: val(rEng.detalle,'ef'), ei: val(rEng.detalle,'ei'), cesRec: val(rEng.detalle,'egCesiones'), compras: val(rEng.detalle,'egCompras'), alim: val(rEng.detalle,'egAlim') + val(rEng.detalle,'egOtros'), vet: val(rEng.detalle,'egVet'), sueldos: val(rEng.detalle,'egSueldos'), hon: val(rEng.detalle,'egHonVet') },
      };
      const RR = { cria: rCria, recria: rRec, term: rEng };
      const acts = {};
      Object.keys(RR).forEach(k => {
        const r = RR[k], d = r.detalle;
        acts[k] = { ing: tot(r,'ing'), eg: tot(r,'eg'), util: tot(r,'margen'), margenPct: pct(tot(r,'margen'), tot(r,'ing')), share: pct(tot(r,'margen'), utC),
          margenPctOtra: U ? pct(r.margen, r.ing) : pct(r.margenUSD, r.ingUSD),
          utilOtra: U ? r.margen : r.margenUSD,
          eiCab: Number(d.eiCab) || 0, efCab: Number(d.efCab) || 0, ventasCab: Number(d.ventasCab) || 0, cesEnvCab: Number(d.cesEnvCab) || 0, cesRecCab: Number(d.cesRecCab) || 0, mortCab: Number(d.mortCab) || 0,
          eiVal: val(d,'ei'), efVal: val(d,'ef'), cabManejadas: cabezasManejadas324_(d), det: det[k],
          ten: U ? (Number(d.tenUSD) || 0) : (Number(d.ten) || 0), tenOtra: U ? (Number(d.ten) || 0) : (Number(d.tenUSD) || 0) }; // v328
        acts[k].prod = acts[k].util - acts[k].ten;
        acts[k].costo = det[k].alim + det[k].vet + det[k].sueldos + det[k].hon;
      });
      // Alimentación por tipo (en la moneda elegida, por transacción)
      const prodPorId = Object.fromEntries(((S.catalogs && S.catalogs.productos && S.catalogs.productos.length) ? S.catalogs.productos : (S.cache.productos || [])).map(p => [String(p.producto_id), p]));
      const actDe = rid => rodeosCriaMB_.has(String(rid)) ? 'cria' : rodeosRec.has(String(rid)) ? 'recria' : rodeosEng.has(String(rid)) ? 'term' : null;
      const alimTipo = {};
      (S.cache.consumos_insumos || []).filter(c => filtroCampanaMB_(c.fecha, c.campana_id)).forEach(c => {
        const a = actDe(c.rodeo_id); if (!a) return;
        const p = prodPorId[String(c.producto_id)]; if (ciEsVet_(p)) return;
        const tipo = ciTipoProducto_(p, false);
        const imp = convertirAMoneda_((Number(c.cantidad) || 0) * egPrecioVigenteProducto_(String(c.producto_id), c.fecha), c.fecha, moneda);
        if (!alimTipo[tipo]) alimTipo[tipo] = { tipo, total: 0, cria: 0, recria: 0, term: 0, productos: {} };
        alimTipo[tipo].total += imp; alimTipo[tipo][a] += imp;
        const nom = (p && p.nombre) || 'Producto'; alimTipo[tipo].productos[nom] = (alimTipo[tipo].productos[nom] || 0) + imp;
      });
      // Ventas de la campaña
      const rPorId = Object.fromEntries(((S.catalogs && S.catalogs.rodeos) || []).map(r => [String(r.rodeo_id), r]));
      const vts = (S.cache.ventas || []).filter(v => filtroCampanaMB_(v.fecha_salida, v.campana_id));
      const ventasKg = vts.reduce((a, v) => a + (Number(v.peso_campo_kg) || 0), 0);
      const vTerm = vts.filter(v => rodeosEng.has(String(v.rodeo_id)));
      const novCab = vTerm.reduce((a, v) => a + (Number(v.cant_animales) || 0), 0), novKg = vTerm.reduce((a, v) => a + (Number(v.peso_campo_kg) || 0), 0);
      // Reproducción (mismas cuentas que el Dashboard de Cría y Estado de Vientres)
      const k1 = calcKpisReproduccionJS_(datosReproduccionCampana_(campSelecMB), null) || {};
      const sv = k1.servicio || {}, pa = k1.paricion || {};
      let esc = { prenadas: 0, paridas: 0, mg: 0, abortos: 0, muertas: 0, salieron: 0, faltan: 0, alPie: 0, mell: 0 };
      try {
        const F = (calcularVacasReproductivas_('', corteGlobal, campSelecMB).filas || []).filter(f => !f.sinTactoFinal);
        const sum = g => F.reduce((a, f) => a + (Number(g(f)) || 0), 0);
        const desc = sum(f => (f.salidasExternas && f.salidasExternas.cabezas) || 0);
        const mg = sum(f => Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0));
        esc = { prenadas: sum(f => f.prenadasAjustadas) + desc, paridas: sum(f => f.yaParieron) + mg, mg, abortos: sum(f => f.abortos), muertas: sum(f => f.muertas), salieron: desc - mg, faltan: sum(f => f.pendientesAjustado), alPie: sum(f => f.ternerosAlPie) + mg, mell: sum(f => f.mellizos) };
        esc.dif = esc.prenadas - esc.paridas - esc.abortos - esc.faltan - esc.muertas - esc.salieron;
      } catch (e) {}
      // Próxima campaña (solo si hay tactos de IATF)
      let next = null;
      try {
        const campsOrd = (S.cache.campanas || []).slice().sort((a, b) => String(a.fecha_inicio || '').localeCompare(String(b.fecha_inicio || '')));
        const iC = campsOrd.findIndex(c => String(c.campana_id) === String(campSelecMB));
        const cN = iC >= 0 ? campsOrd[iC + 1] : null;
        if (cN) {
          const dN = datosReproduccionCampana_(cN.campana_id);
          const kN = calcKpisReproduccionJS_(dN, null) || {};
          const sN = kN.servicio || {};
          if ((Number(sN.total_tacteadas_iatf) || 0) > 0) {
            const porRodeo = [];
            ((S.catalogs && S.catalogs.rodeos) || []).filter(r => normAct_(r.actividad) === 'cria').forEach(r => {
              try { const kr = calcKpisReproduccionJS_(dN, r.rodeo_id); const sr = (kr && kr.servicio) || {};
                if ((Number(sr.total_tacteadas_iatf) || 0) > 0) porRodeo.push({ rodeo: r.nombre, prenadas: Number(sr.prenadas_iatf) || 0, tactadas: Number(sr.total_tacteadas_iatf) || 0 }); } catch (e) {}
            });
            next = { nombre: cN.nombre, inseminadas: Number(sN.inseminadas) || 0, tactadas: Number(sN.total_tacteadas_iatf) || 0, prenadasIatf: Number(sN.prenadas_iatf) || 0, pctIatf: Number(sN.indice_prenez_iatf) || null, sinTacto: Number(sN.faltan_tactar_iatf) || 0, porRodeo };
          }
        }
      } catch (e) {}
      const kgP = kgProducidosMB324_(campSelecObjMB, corteGlobal);
      const tcIni = tipoCambioVigente_((campSelecObjMB && campSelecObjMB.fecha_inicio) || corteGlobal), tcFin = tipoCambioVigente_(corteGlobal);
      const M = mortResMB320_;
      S._informeDirData = {
        moneda, version: APP_VERSION, corte: esCampanaActivaMB_ ? corteGlobal : (campSelecObjMB && campSelecObjMB.fecha_fin),
        camp: { nombre: campSelecObjMB ? campSelecObjMB.nombre : '', inicio: campSelecObjMB && campSelecObjMB.fecha_inicio, fin: campSelecObjMB && campSelecObjMB.fecha_fin, enCurso: !!esCampanaActivaMB_, descripcion: (campSelecObjMB && campSelecObjMB.descripcion) || '' },
        dolarIni: tcIni ? Number(tcIni.valor || tcIni) : null, dolarCorte: tcFin ? Number(tcFin.valor || tcFin) : null,
        cons: { ing: ingC, eg: egC, util: utC, margenPct: pct(utC, ingC), margenPctOtra: U ? pct(marTotal, ingCons) : pct(marTotalUSD, ingConsUSD), utilOtra: U ? marTotal : marTotalUSD,
          sumaIng: U ? ingTotalUSD : ingTotal, sumaEg: U ? egTotalUSD : egTotal, internas: U ? internasUSD : internasARS,
          internasDet: { criaRec: val(rCria.detalle,'ingCesiones'), recTerm: val(rRec.detalle,'ingCesEng'), repos: val(rRec.detalle,'ingReposicionACria') } },
        acts,
        porHa: (function () { try { return datosPorHa333_(); } catch (e) { return null; } })(), // v333
        ventasProv: (function () { try { return ventasProvisoriasMB345_(campSelecMB, corteGlobal, moneda); } catch (e) { return null; } })(), // v345
        tenencia: (function () { // v328
          const fEI = (campanaAnteriorA_(campSelecMB) || {}).fecha_fin || (campSelecObjMB && campSelecObjMB.fecha_inicio);
          const dA = [rCria, rRec, rEng].map(r => (r.detalle.tenDet || {}).ARS || { ini: 0, cor: 0, filas: [] });
          const vacaF = (dA[0].filas || []).find(f => f.cat === 'Vaca');
          const tcEI = tipoCambioVigente_(fEI), tcC = tipoCambioVigente_(fechaStockGlobal_);
          return { ten: acts.cria.ten + acts.recria.ten + acts.term.ten, prod: utC - (acts.cria.ten + acts.recria.ten + acts.term.ten), fechaEI: fEI, fechaCorte: fechaStockGlobal_,
            eiARS: dA.reduce((a, x) => a + (x.ini || 0), 0), corARS: dA.reduce((a, x) => a + (x.cor || 0), 0),
            dolarEI: tcEI ? Number(tcEI.valor || tcEI) : null, dolarCorte: tcC ? Number(tcC.valor || tcC) : null,
            vaca: vacaF && vacaF.cab ? { cab: vacaF.cab, ini: vacaF.ini / vacaF.cab, cor: vacaF.cor / vacaF.cab } : null };
        })(),
        hacienda: { eiCab: eiCabTotal, efCab: efCabTotal, eiVal: acts.cria.eiVal + acts.recria.eiVal + acts.term.eiVal, efVal: acts.cria.efVal + acts.recria.efVal + acts.term.efVal,
          nac: (rCria.detalle.nacCab || 0), ventasCab: vts.reduce((a, v) => a + (Number(v.cant_animales) || 0), 0), mortCab: mortTot, cesiones: (rCria.detalle.cesRecCab || 0) + (rRec.detalle.cesRecCab || 0) + (rEng.detalle.cesRecCab || 0),
          stockCat: (stockCatRows || []).map(r => [r.categoria, r.sf]), ventasCat: (ventasCatRows || []).map(r => [r.categoria, r.ventas]),
          ventasKg, ventasVal: det.cria.ingVentas + det.recria.ingVentas + det.term.ingVentas, novillos: { cab: novCab, kgProm: novCab ? novKg / novCab : null } },
        costos: { alimTipo: Object.values(alimTipo).sort((a, b) => b.total - a.total).map(t => ({ tipo: t.tipo, total: t.total, cria: t.cria, recria: t.recria, term: t.term, productos: Object.entries(t.productos).sort((a, b) => b[1] - a[1]) })) },
        carne: {
          cria: { kg: kgP.cria, ref: PESOS_REF_CRIA328_ }, // v328
          recria: { kg: kgP.recria, kgCab: kgP.recria && ((acts.recria.eiCab + acts.recria.efCab) / 2) ? kgP.recria / ((acts.recria.eiCab + acts.recria.efCab) / 2) : null },
          term: { kg: kgP.terminacion, kgCab: kgP.terminacion && ((acts.term.eiCab + acts.term.efCab) / 2) ? kgP.terminacion / ((acts.term.eiCab + acts.term.efCab) / 2) : null,
            gdp: gdpPromRep, gdpCorrales: gdpsRep.length, corrales: rodeosEngGDP.length, conv: convTermPonderada, costoKgMS: costoKgMSTermPonderado != null ? (U ? (tcFin ? costoKgMSTermPonderado / Number(tcFin.valor || tcFin) : null) : costoKgMSTermPonderado) : null },
        },
        repro: { entoradas: Number(sv.total_serviciadas) || 0, prenadas: Number(sv.total_prenadas) || esc.prenadas, prenezPct: sv.indice_prenez, iatfIns: Number(sv.total_tacteadas_iatf) || 0, iatfPren: Number(sv.prenadas_iatf) || 0, iatfPct: sv.indice_prenez_iatf, toroPct: sv.indice_prenez_toro,
          paridas: esc.paridas, mg: esc.mg, paricionPct: pa.indice_paricion, abortos: esc.abortos, muertas: esc.muertas, salieron: esc.salieron, faltan: esc.faltan, dif: esc.dif,
          vivos: M.tot.vivos, nacMuertos: M.tot.nacMuertos, muertosPost: M.tot.depred + M.tot.otras, depred: M.tot.depred, otras: M.tot.otras, alPie: esc.alPie, perdida: M.tot.perdida },
        perdidas: M.filas.map(f => ({ rodeo: f.madre, vivos: f.vivos, nm: f.nacMuertos, dep: f.depred, otras: f.otras, tot: f.nacMuertos + f.depred + f.otras, pct: (f.vivos + f.nacMuertos) ? (f.nacMuertos + f.depred + f.otras) / (f.vivos + f.nacMuertos) * 100 : null })),
        sanidad: { muertes: mortTot, cria: M.muertes, recria: mortRec, term: mortEng, nacMuertos: M.tot.nacMuertos, abortos: abortTot },
        next,
      };
    } catch (e) { console.warn('datos informe directorio', e); S._informeDirData = null; }

    return h;
  }

  // Detalle de Ingresos y Egresos por actividad (Cría / Recría / Terminación) —
  // se usa tanto en la pestaña "Resultado económico" como en el "Reporte
  // Directorio" (imprimible), para que el PDF también quede completo y se
  // puedan rastrear diferencias entre dos informes línea por línea.
  function buildDetalleIngresosEgresosPorActividad_() {
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      <div class="panel" style="margin-bottom:0">
        <div class="panel-title" style="color:var(--green-text)">📈 Ingresos totales</div>
        <table class="dt"><tbody>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🐄 Cría</td></tr>
          <tr><td style="padding-left:16px">Ventas (${rCria.detalle.cantVentas})</td><td class="tr">${fmMBTotal(rCria.detalle.ingVentas||0,_u320(rCria.detalle).ingVentas||0)}</td></tr>
          <tr><td style="padding-left:16px">Cesiones a Recría / Terminación</td><td class="tr">${fmMBTotal(rCria.detalle.ingCesiones||0,_u320(rCria.detalle).ingCesiones||0)}</td></tr>
          <tr><td style="padding-left:16px">Stock valorizado (EF)</td><td class="tr">${fmMBTotal(rCria.detalle.ef||0,_u320(rCria.detalle).ef||0)}</td></tr>
          <tr style="background:var(--green-bg)"><td><strong>Subtotal Cría</strong></td><td class="tr"><strong>${fmMBTotal(rCria.ing,rCria.ingUSD)}</strong></td></tr>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🌱 Recría</td></tr>
          <tr><td style="padding-left:16px">Ventas</td><td class="tr">${fmMBTotal(rRec.detalle.ingVentas||0,_u320(rRec.detalle).ingVentas||0)}</td></tr>
          <tr><td style="padding-left:16px">Cesiones a Terminación</td><td class="tr">${fmMBTotal(rRec.detalle.ingCesEng||0,_u320(rRec.detalle).ingCesEng||0)}</td></tr>
          <tr><td style="padding-left:16px">Reposición de vientres a Cría</td><td class="tr">${fmMBTotal(rRec.detalle.ingReposicionACria||0,_u320(rRec.detalle).ingReposicionACria||0)}</td></tr>
          <tr><td style="padding-left:16px">Stock valorizado (EF)</td><td class="tr">${fmMBTotal(rRec.detalle.ef||0,_u320(rRec.detalle).ef||0)}</td></tr>
          <tr style="background:var(--green-bg)"><td><strong>Subtotal Recría</strong></td><td class="tr"><strong>${fmMBTotal(rRec.ing,rRec.ingUSD)}</strong></td></tr>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🏭 Terminación</td></tr>
          <tr><td style="padding-left:16px">Ventas</td><td class="tr">${fmMBTotal(rEng.detalle.ingVentas||0,_u320(rEng.detalle).ingVentas||0)}</td></tr>
          <tr><td style="padding-left:16px">Stock valorizado (EF)</td><td class="tr">${fmMBTotal(rEng.detalle.ef||0,_u320(rEng.detalle).ef||0)}</td></tr>
          <tr style="background:var(--green-bg)"><td><strong>Subtotal Terminación</strong></td><td class="tr"><strong>${fmMBTotal(rEng.ing,rEng.ingUSD)}</strong></td></tr>
          <tr style="background:var(--bg2)"><td>Suma de las actividades</td><td class="tr">${fmMBTotal(ingTotal,ingTotalUSD)}</td></tr>
          <tr><td style="color:var(--text2)">− Transferencias internas</td><td class="tr" style="color:var(--text2)">−${fmMBTotal(internasARS,internasUSD)}</td></tr>
          <tr style="font-size:15px;background:var(--green-bg)"><td><strong>TOTAL INGRESOS</strong></td><td class="tr" style="color:var(--green)"><strong>${fmMBTotal(ingCons,ingConsUSD)}</strong></td></tr>
        </tbody></table>
      </div>
      <div class="panel" style="margin-bottom:0">
        <div class="panel-title" style="color:var(--red)">📉 Egresos totales</div>
        <table class="dt"><tbody>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🐄 Cría</td></tr>
          <tr><td style="padding-left:16px">Stock inicial (EI)</td><td class="tr">${fmMBTotal(rCria.detalle.ei||0,_u320(rCria.detalle).ei||0)}</td></tr>
          <tr><td style="padding-left:16px">Compras hacienda</td><td class="tr">${fmMBTotal(rCria.detalle.compras||0,_u320(rCria.detalle).compras||0)}</td></tr>
          <tr><td style="padding-left:16px">Reposición de vientres recibida de Recría</td><td class="tr">${fmMBTotal(rCria.detalle.reposicionVientres||0,_u320(rCria.detalle).reposicionVientres||0)}</td></tr>
          <tr><td style="padding-left:16px">Alimentación</td><td class="tr">${fmMBTotal(rCria.detalle.egAlim||0,_u320(rCria.detalle).egAlim||0)}</td></tr>
          <tr><td style="padding-left:16px">Veterinaria</td><td class="tr">${fmMBTotal(rCria.detalle.egVet||0,_u320(rCria.detalle).egVet||0)}</td></tr>
          <tr><td style="padding-left:16px">Sueldos</td><td class="tr">${fmMBTotal(rCria.detalle.egSueldos||0,_u320(rCria.detalle).egSueldos||0)}</td></tr>
          <tr><td style="padding-left:16px">Honorarios veterinarios</td><td class="tr">${fmMBTotal(rCria.detalle.egHonVet||0,_u320(rCria.detalle).egHonVet||0)}</td></tr>
          <tr style="background:rgba(220,50,50,0.06)"><td><strong>Subtotal Cría</strong></td><td class="tr"><strong>${fmMBTotal(rCria.eg,rCria.egUSD)}</strong></td></tr>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🌱 Recría</td></tr>
          <tr><td style="padding-left:16px">Stock inicial (EI)</td><td class="tr">${fmMBTotal(rRec.detalle.ei||0,_u320(rRec.detalle).ei||0)}</td></tr>
          <tr><td style="padding-left:16px">Cesión recibida de Cría</td><td class="tr">${fmMBTotal(rRec.detalle.egCesionCria||0,_u320(rRec.detalle).egCesionCria||0)}</td></tr>
          ${rRec.detalle.egCompraExt>0?`<tr><td style="padding-left:16px">Compra externa</td><td class="tr">${fmMBTotal(rRec.detalle.egCompraExt||0,_u320(rRec.detalle).egCompraExt||0)}</td></tr>`:''}
          <tr><td style="padding-left:16px">Alimentación</td><td class="tr">${fmMBTotal(rRec.detalle.egAlim||0,_u320(rRec.detalle).egAlim||0)}</td></tr>
          <tr><td style="padding-left:16px">Veterinaria</td><td class="tr">${fmMBTotal(rRec.detalle.egVet||0,_u320(rRec.detalle).egVet||0)}</td></tr>
          <tr><td style="padding-left:16px">Sueldos</td><td class="tr">${fmMBTotal(rRec.detalle.egSueldos||0,_u320(rRec.detalle).egSueldos||0)}</td></tr>
          <tr><td style="padding-left:16px">Honorarios veterinarios</td><td class="tr">${fmMBTotal(rRec.detalle.egHonVet||0,_u320(rRec.detalle).egHonVet||0)}</td></tr>
          <tr style="background:rgba(220,50,50,0.06)"><td><strong>Subtotal Recría</strong></td><td class="tr"><strong>${fmMBTotal(rRec.eg,rRec.egUSD)}</strong></td></tr>
          <tr style="font-weight:600;background:var(--bg2)"><td colspan="2">🏭 Terminación</td></tr>
          <tr><td style="padding-left:16px">Stock inicial (EI)</td><td class="tr">${fmMBTotal(rEng.detalle.ei||0,_u320(rEng.detalle).ei||0)}</td></tr>
          <tr><td style="padding-left:16px">Cesión recibida de Recría</td><td class="tr">${fmMBTotal(rEng.detalle.egCesiones||0,_u320(rEng.detalle).egCesiones||0)}</td></tr>
          <tr><td style="padding-left:16px">Compra de hacienda</td><td class="tr">${fmMBTotal(rEng.detalle.egCompras||0,_u320(rEng.detalle).egCompras||0)}</td></tr>
          <tr><td style="padding-left:16px">Alimentación</td><td class="tr">${fmMBTotal((rEng.detalle.egAlim||0)+(rEng.detalle.egOtros||0),(_u320(rEng.detalle).egAlim||0)+(_u320(rEng.detalle).egOtros||0))}</td></tr>
          <tr><td style="padding-left:16px">Veterinaria</td><td class="tr">${fmMBTotal(rEng.detalle.egVet||0,_u320(rEng.detalle).egVet||0)}</td></tr>
          <tr><td style="padding-left:16px">Sueldos</td><td class="tr">${fmMBTotal(rEng.detalle.egSueldos||0,_u320(rEng.detalle).egSueldos||0)}</td></tr>
          <tr><td style="padding-left:16px">Honorarios veterinarios</td><td class="tr">${fmMBTotal(rEng.detalle.egHonVet||0,_u320(rEng.detalle).egHonVet||0)}</td></tr>
          <tr style="background:rgba(220,50,50,0.06)"><td><strong>Subtotal Terminación</strong></td><td class="tr"><strong>${fmMBTotal(rEng.eg,rEng.egUSD)}</strong></td></tr>
          <tr style="background:var(--bg2)"><td>Suma de las actividades</td><td class="tr">${fmMBTotal(egTotal,egTotalUSD)}</td></tr>
          <tr><td style="color:var(--text2)">− Transferencias internas</td><td class="tr" style="color:var(--text2)">−${fmMBTotal(internasARS,internasUSD)}</td></tr>
          <tr style="font-size:15px;background:rgba(220,50,50,0.1)"><td><strong>TOTAL EGRESOS</strong></td><td class="tr" style="color:var(--red)"><strong>${fmMBTotal(egCons,egConsUSD)}</strong></td></tr>
        </tbody></table>
      </div>
    </div>`;
  }

  if (tabMB === 'resultado') {
    // El detalle de Ingresos/Egresos por actividad se sacó de acá — quedaba
    // duplicado con el mismo detalle que ya muestra "Reporte Directorio"
    // (que además es la versión pensada para imprimir/PDF). Se deja solo ahí.

    h += `<div class="panel" style="background:${mb2};border:2px solid ${mc};margin-bottom:16px" data-xl-k="Margen bruto ganadero total al ${fd(corteGlobal)}" data-xl-v="${marTotal>=0?'':'-'}${fmMBTotal(marTotal,marTotalUSD)}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${mc}">Margen bruto ganadero total</div>
          <div style="font-size:12px;color:${mc};margin-top:2px">Al ${fd(corteGlobal)}</div>
        </div>
        <div style="font-size:36px;font-weight:800;color:${mc}">${marTotal>=0?'':'-'}${fmMBTotal(marTotal,marTotalUSD)}</div>
      </div>
    </div>`;

    // Los paneles de "Verificación" (suma de los 3 márgenes + detalle de
    // valuación EI/EF/Cesiones por actividad, con buildVerificacionValuacion_)
    // se sacaron de acá — eran herramientas de auditoría de cuando se estaba
    // depurando el consolidado, no le aportan nada al informe ya cerrado.
    // buildVerificacionValuacion_() queda definida en el archivo por si hace
    // falta reactivarla puntualmente para auditar algo más adelante.

    // Ranking (v320 -- con transferencias internas y total consolidado, igual que el Reporte)
    const acts = [
      { nombre:'Cría', emoji:'🐄', ing:rCria.ing, eg:rCria.eg, margen:rCria.margen, ingUSD:rCria.ingUSD, egUSD:rCria.egUSD, margenUSD:rCria.margenUSD },
      { nombre:'Recría', emoji:'🌱', ing:rRec.ing, eg:rRec.eg, margen:rRec.margen, ingUSD:rRec.ingUSD, egUSD:rRec.egUSD, margenUSD:rRec.margenUSD },
      { nombre:'Terminación', emoji:'🏭', ing:rEng.ing, eg:rEng.eg, margen:rEng.margen, ingUSD:rEng.ingUSD, egUSD:rEng.egUSD, margenUSD:rEng.margenUSD },
    ].sort((a,b)=>b.margen-a.margen);
    h += `<div class="panel"><div class="panel-title">📊 Resultado por actividad</div>${tablaActs320_(acts, true)}</div>`;
    h += `<div class="panel"><div class="panel-title">⚖ ¿De dónde sale el margen? Resultado productivo y por tenencia</div>${tablaTenencia328_()}</div>`;
    try { h += `<div class="panel"><div class="panel-title">🗺 Resultados por hectárea y carga animal</div>${tablaPorHa333_()}</div>`; } catch (e) { console.warn('por ha MB', e); } // v333

    if (mortTot>0 || mortResMB320_.tot.nacMuertos) {
      const M = mortResMB320_.muertes;
      const det = [['ternero','terneros',M.terneros],['vaca','vacas',M.vacas],['vaquillona','vaquillonas',M.vaquillonas],['vaca venta','vacas venta',M.vacasVenta],['toro','toros',M.toros],['otro','otros',M.otros]].filter(x=>x[2]).map(x=>fn(x[2])+' '+(x[2]===1?x[0]:x[1])).join(' · ');
      const an = n => fn(n)+' animal'+(n===1?'':'es');
      h += `<div class="panel" style="border:2px solid var(--red);background:rgba(200,50,50,0.05)">
        <div class="panel-title" style="color:var(--red)">💀 Mortandad por actividad</div>
        <div class="tw"><table class="dt"><tbody>
          <tr><td>🐄 Cría${det?`<div style="font-size:11px;color:var(--text3)">${det}</div>`:''}</td><td class="tc" style="color:var(--red);font-weight:700">${an(mortCria)}</td></tr>
          ${mortResMB320_.tot.nacMuertos?`<tr><td style="padding-left:20px;color:var(--text2)">Nacidos muertos (aparte: nunca estuvieron en el stock)</td><td class="tc" style="color:var(--text2)">${fn(mortResMB320_.tot.nacMuertos)}</td></tr>`:''}
          <tr><td>🌱 Recría</td><td class="tc" style="color:var(--red);font-weight:700">${an(mortRec)}</td></tr>
          <tr><td>🏭 Terminación</td><td class="tc" style="color:var(--red);font-weight:700">${an(mortEng)}</td></tr>
          <tr style="background:rgba(200,50,50,0.1)"><td><strong>Total muertes</strong></td><td class="tc" style="color:var(--red);font-weight:800;font-size:16px">${fn(mortTot)}</td></tr>
        </tbody></table></div>
        <div style="font-size:12px;color:var(--red);margin-top:8px">⚠ La mortandad no se contabiliza como egreso — su impacto está en el menor stock valorizado.</div>
      </div>`;
    }
  }

  if (tabMB === 'costos') {
    // v320 -- Costos (Crist, 06/12/2026): resumen por rubro y actividad, costo por
    // cabeza y por kg producido, alimentación agrupada por tipo y veterinaria por producto.
    const productosMB_ = ((S.catalogs && S.catalogs.productos && S.catalogs.productos.length) ? S.catalogs.productos : (S.cache.productos || []));
    const prodPorIdMB_ = Object.fromEntries(productosMB_.map(p=>[String(p.producto_id),p]));
    const consumosMB_ = (S.cache.consumos_insumos||[]).filter(c => filtroCampanaMB_(c.fecha, c.campana_id));
    const actividadDe_ = (rodeoId) => {
      const rid = String(rodeoId);
      if (rodeosCriaMB_.has(rid)) return 'cria';
      if (rodeosRec.has(rid)) return 'recria';
      if (rodeosEng.has(rid)) return 'terminacion';
      return null;
    };
    // Los importes de abajo ya vienen convertidos POR TRANSACCIÓN a `moneda`.
    const fmMBCosto_ = v => moneda==='USD' ? 'U$D '+fn(v,2) : '$ '+fn(Math.round(v||0));
    const vMon_ = (d, k) => moneda==='USD' ? (Number(((d && d.usd) || {})[k]) || 0) : (Number(d && d[k]) || 0);
    const ACTS_ = [
      { k:'cria', n:'🐄 Cría', d:rCria.detalle }, { k:'recria', n:'🌱 Recría', d:rRec.detalle }, { k:'terminacion', n:'🏭 Terminación', d:rEng.detalle },
    ];
    const rub = ACTS_.map(a => ({
      alim: vMon_(a.d,'egAlim') + vMon_(a.d,'egOtros'),
      vet: vMon_(a.d,'egVet'),
      sue: vMon_(a.d,'egSueldos'),
      hon: vMon_(a.d,'egHonVet'),
    }));
    rub.forEach(r => { r.tot = r.alim + r.vet + r.sue + r.hon; });
    const totR = k => rub.reduce((s,r)=>s+r[k],0);
    const granTot = totR('tot');
    const pctR = v => granTot>0 ? (v/granTot*100).toFixed(1).replace('.',',')+'%' : '—';
    const filaRub = (lbl, k) => `<tr><td>${lbl}</td>${rub.map(r=>`<td class="tr">${fmMBCosto_(r[k])}</td>`).join('')}<td class="tr" style="font-weight:700;border-left:2px solid var(--border2)">${fmMBCosto_(totR(k))}</td><td class="tr">${pctR(totR(k))}</td></tr>`;
    h += `<div class="panel">
      <div class="panel-title">💲 Costos de producción — por rubro y actividad</div>
      <div style="font-size:11px;color:var(--text3);margin-bottom:10px">Campaña ${campSelecObjMB?campSelecObjMB.nombre:'—'}${esCampanaActivaMB_?' (en curso, hasta '+fd(corteGlobal)+')':' (cerrada)'} · sin la hacienda (EI, compras y cesiones), que está en el Reporte</div>
      <div class="tw"><table class="dt"><thead><tr><th>Rubro</th>${ACTS_.map(a=>`<th class="tr">${a.n}</th>`).join('')}<th class="tr" style="border-left:2px solid var(--border2)">Total</th><th class="tr">% del total</th></tr></thead><tbody>
        ${filaRub('🌾 Alimentación','alim')}
        ${filaRub('💉 Veterinaria (remedios, pajuelas y gastos)','vet')}
        ${filaRub('👤 Sueldos','sue')}
        ${filaRub('🩺 Honorarios veterinarios','hon')}
        <tr style="background:var(--bg2);font-weight:800"><td>Total costos</td>${rub.map(r=>`<td class="tr">${fmMBCosto_(r.tot)}</td>`).join('')}<td class="tr" style="border-left:2px solid var(--border2);color:var(--clay-text)">${fmMBCosto_(granTot)}</td><td class="tr">100%</td></tr>
        <tr style="color:var(--text2)"><td>% de cada actividad</td>${rub.map(r=>`<td class="tr">${pctR(r.tot)}</td>`).join('')}<td style="border-left:2px solid var(--border2)"></td><td></td></tr>
      </tbody></table></div>
    </div>`;

    // v324 -- Costo por cabeza (cabezas que pasaron por la actividad) y por kg producido, calculado acá mismo
    const kgMB_ = kgProducidosMB324_(campSelecObjMB, corteGlobal);
    h += `<div class="panel">
      <div class="panel-title">⚖ Costo por cabeza y por kg producido</div>
      <div class="tw"><table class="dt"><thead><tr><th>Actividad</th><th class="tr">Cabezas que pasaron por la actividad</th><th class="tr">Costo por cabeza</th><th class="tr">Kg producidos</th><th class="tr">Costo por kg producido</th><th class="tr">Utilidad por kg producido</th></tr></thead><tbody>
        ${ACTS_.map((a,i) => {
          const cab = cabezasManejadas324_(a.d);
          const kg = a.k==='cria' ? kgMB_.cria : (a.k==='recria' ? kgMB_.recria : kgMB_.terminacion); // v328 -- Cría con pesos de referencia
          const margenA = moneda==='USD' ? [rCria,rRec,rEng][i].margenUSD : [rCria,rRec,rEng][i].margen;
          const sinKg = a.k==='cria' ? 'se mide en kg de ternero al destete' : 'sin pesadas suficientes para calcular';
          return `<tr><td style="font-weight:600">${a.n}</td><td class="tr">${fn(cab)}</td><td class="tr">${cab>0?fmMBCosto_(rub[i].tot/cab):'—'}</td>
            <td class="tr">${kg>0?fn(Math.round(kg)):'—'}</td><td class="tr">${kg>0?fmMBCosto_(rub[i].tot/kg):sinKg}</td><td class="tr">${kg>0?fmMBCosto_(margenA/kg):'—'}</td></tr>`;
        }).join('')}
      </tbody></table></div>
      <div style="font-size:11px;color:var(--text3);margin-top:6px">Cabezas que pasaron por la actividad = existencia final + vendidas + cedidas a otra actividad + muertas (es lo mismo que existencia inicial + nacimientos + compras + recibidas). Costo = alimentación + veterinaria + sueldos + honorarios (sin la hacienda). Kg producidos = el balance de kilos del panel "Producción de la campaña" de cada Dashboard, con esta misma campaña y fecha de corte. En Cría, donde casi no hay pesadas, se usa la pesada si existe, si no el peso con que los animales entraron al rodeo y, si tampoco, pesos de referencia: vaca 450 kg, toro 750 kg, torito 450 kg, vaquillona 250 kg (1 año) o 380 kg (2 años o más), ternero al pie 35 kg + 0,8 kg por día de vida.</div>
    </div>`;

    // Consumos por producto y actividad (Alimentación agrupada por tipo; Veterinaria aparte)
    const porProd_ = { alim: {}, vet: {} };
    consumosMB_.forEach(c => {
      const act = actividadDe_(c.rodeo_id);
      if (!act) return;
      const pid = String(c.producto_id);
      const prod = prodPorIdMB_[pid];
      const esVet = ciEsVet_(prod);
      const nombre = prod?.nombre || ('Producto '+pid);
      const importe = convertirAMoneda_((Number(c.cantidad)||0) * egPrecioVigenteProducto_(pid, c.fecha), c.fecha, moneda);
      const bucket = esVet ? porProd_.vet : porProd_.alim;
      if (!bucket[nombre]) bucket[nombre] = { unidad: prod?.unidad||'', tipo: ciTipoProducto_(prod, esVet), cria:{cant:0,costo:0}, recria:{cant:0,costo:0}, terminacion:{cant:0,costo:0} };
      bucket[nombre][act].cant += Number(c.cantidad)||0;
      bucket[nombre][act].costo += importe;
    });
    const tablaProd_ = (bucket, titulo, ordenTipos, vacio) => {
      const nombres = Object.keys(bucket);
      if (!nombres.length) return `<div class="panel"><div class="panel-title">${titulo}</div><div style="font-size:13px;color:var(--text3)">${vacio}</div></div>`;
      const tot = d => d.cria.costo + d.recria.costo + d.terminacion.costo;
      const celda = (x, u) => x.cant ? `${fn(x.cant, x.cant%1?1:0)} ${u}<div style="font-size:11px;color:var(--text3)">${fmMBCosto_(x.costo)}</div>` : '—';
      let t = `<div class="panel"><div class="panel-title">${titulo}</div><div class="tw"><table class="dt"><thead><tr><th>Producto</th><th class="tr">🐄 Cría</th><th class="tr">🌱 Recría</th><th class="tr">🏭 Terminación</th><th class="tr" style="border-left:2px solid var(--border2)">Total costo</th></tr></thead><tbody>`;
      const totA = { cria:0, recria:0, terminacion:0 };
      ordenTipos.forEach(tipo => {
        const ns = nombres.filter(n => bucket[n].tipo === tipo).sort((a,b)=>tot(bucket[b])-tot(bucket[a]));
        if (!ns.length) return;
        const sub = { cria:0, recria:0, terminacion:0 };
        ns.forEach(n => { ['cria','recria','terminacion'].forEach(k => { sub[k] += bucket[n][k].costo; totA[k] += bucket[n][k].costo; }); });
        t += `<tr style="background:var(--bg2);font-weight:700"><td>${tipo}</td><td class="tr">${fmMBCosto_(sub.cria)}</td><td class="tr">${fmMBCosto_(sub.recria)}</td><td class="tr">${fmMBCosto_(sub.terminacion)}</td><td class="tr" style="border-left:2px solid var(--border2)">${fmMBCosto_(sub.cria+sub.recria+sub.terminacion)}</td></tr>`;
        ns.forEach(n => { const d = bucket[n];
          t += `<tr><td style="padding-left:18px">${n}</td><td class="tr">${celda(d.cria,d.unidad)}</td><td class="tr">${celda(d.recria,d.unidad)}</td><td class="tr">${celda(d.terminacion,d.unidad)}</td><td class="tr" style="border-left:2px solid var(--border2);font-weight:600">${fmMBCosto_(tot(d))}</td></tr>`; });
      });
      t += `<tr style="background:var(--bg2);font-weight:800"><td>TOTAL</td><td class="tr">${fmMBCosto_(totA.cria)}</td><td class="tr">${fmMBCosto_(totA.recria)}</td><td class="tr">${fmMBCosto_(totA.terminacion)}</td><td class="tr" style="border-left:2px solid var(--border2);color:var(--clay-text);font-size:15px">${fmMBCosto_(totA.cria+totA.recria+totA.terminacion)}</td></tr></tbody></table></div>`;
      return t + `</div>`;
    };
    h += tablaProd_(porProd_.alim, '🌾 Alimentación consumida — por tipo, producto y actividad', ['Pastoreo','Rollos y silo','Granos','Sales, concentrados y otros'], 'No hay consumos de Alimentación cargados en esta campaña.');
    h += tablaProd_(porProd_.vet, '💉 Veterinaria consumida — por producto y actividad', ['Remedios','Pajuelas'], 'No hay consumos de Veterinaria cargados en esta campaña.');
    h += `<div style="font-size:11px;color:var(--text3);margin:-8px 0 16px">Las tablas por producto son solo los consumos con rodeo. La Veterinaria del resumen de arriba suma además los gastos veterinarios globales de las facturas (sin rodeo).</div>`;
  }

  if (tabMB === 'productivo') {
    // Antes usaba S.stock (snapshot SIEMPRE en vivo, "hoy") — por eso este
    // panel no se movía nunca al cambiar de campaña. Ahora usa
    // stockPorRodeoACorte_(fechaStockGlobal_): si la campaña elegida está
    // cerrada, muestra el stock que había al cierre; si está en curso,
    // respeta corteGlobal (hoy o la fecha de corte tipeada arriba).
    const stockMapCorte = stockPorRodeoACorte_(fechaStockGlobal_);
    function stockPorAct(actividad) {
      const rods = rodeosAll.filter(r=>normAct_(r.actividad)===normAct_(actividad));
      const cats = {};
      rods.forEach(r=>{ const cant=Math.max(0, stockMapCorte[String(r.rodeo_id)]||0); if(cant===0)return; cats[r.categoria]=(cats[r.categoria]||0)+cant; });
      return cats;
    }
    function bloqueStock(titulo, cats) {
      const tot=Object.values(cats).reduce((s,v)=>s+v,0);
      let b=`<div><div style="font-weight:700;font-size:12px;text-transform:uppercase;color:var(--text2);margin-bottom:8px">${titulo}</div>`;
      Object.entries(cats).forEach(([cat,cant])=>{ b+=`<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border)"><span style="color:var(--text2);font-size:13px">${cat}</span><strong>${fn(cant)}</strong></div>`; });
      b+=`<div style="display:flex;justify-content:space-between;padding:6px 0;margin-top:4px"><span style="font-weight:700">Total</span><strong style="font-size:16px;color:var(--gold-text)">${fn(tot)}</strong></div></div>`;
      return b;
    }

    h += `<div class="panel"><div class="panel-title">📦 Stock por actividad y categoría — al ${fd(fechaStockGlobal_)}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px">
        ${bloqueStock('🐄 Cría', stockPorAct('Cría'))}
        ${bloqueStock('🌱 Recría', stockPorAct('Recría'))}
        ${bloqueStock('🏭 Terminación', stockPorAct('Engorde'))}
      </div></div>`;

    if (convTermPonderada !== null) {
      h += `<div class="panel"><div class="panel-title">🌾 Conversión alimenticia — Terminación</div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center">
          <div style="background:var(--gold-bg);border-radius:8px;padding:12px 20px;text-align:center">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--gold-text)">Promedio ponderado (todos los corrales)</div>
            <div style="font-size:24px;font-weight:800;color:var(--gold);margin-top:4px">${fn(convTermPonderada,1)} : 1</div>
          </div>
          ${costoKgMSTermPonderado?`<div style="background:var(--bg2);border-radius:8px;padding:12px 20px;text-align:center">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text2)">Costo por kg de MS</div>
            <div style="font-size:24px;font-weight:800;margin-top:4px">${fmMB(costoKgMSTermPonderado)}</div>
          </div>`:''}
          <div style="font-size:12px;color:var(--text3);max-width:320px">Ponderado por kg producidos de cada corral. ${hayAlimSinMSTerm?'⚠ Hay corrales con alimentos sin % de materia seca cargado — el número no incluye esos consumos.':'Para el detalle de un corral puntual, entrá a Terminación → Costos.'}</div>
        </div>
      </div>`;
    }

    // v324 -- Ranking claro (Crist: "no sé qué es"): el mismo % de margen del Reporte + utilidad por cabeza y retorno sobre costos, explicados
    const rents = [
      { n:'🐄 Cría', mar:rCria.margen, marUSD:rCria.margenUSD, ing:rCria.ing, ingUSD:rCria.ingUSD, eg:rCria.eg, egUSD:rCria.egUSD, cab:cabezasManejadas324_(rCria.detalle) },
      { n:'🌱 Recría', mar:rRec.margen, marUSD:rRec.margenUSD, ing:rRec.ing, ingUSD:rRec.ingUSD, eg:rRec.eg, egUSD:rRec.egUSD, cab:cabezasManejadas324_(rRec.detalle) },
      { n:'🏭 Terminación', mar:rEng.margen, marUSD:rEng.margenUSD, ing:rEng.ing, ingUSD:rEng.ingUSD, eg:rEng.eg, egUSD:rEng.egUSD, cab:cabezasManejadas324_(rEng.detalle) },
    ].sort((a,b)=>b.mar-a.mar);

    h += `<div class="panel"><div class="panel-title">🏆 Ranking de rentabilidad</div>
      <div class="tw"><table class="dt"><thead><tr>
        <th>Actividad</th><th class="tc">Utilidad</th><th class="tc">% margen s/ ingresos</th><th class="tc">Cabezas que pasaron</th><th class="tc">Utilidad por cabeza</th><th class="tc">Retorno s/ egresos</th>
      </tr></thead><tbody>`;
    rents.forEach((a,i)=>{
      const vMar = moneda==='USD' ? (a.marUSD||0) : a.mar, vIng = moneda==='USD' ? (a.ingUSD||0) : a.ing, vEg = moneda==='USD' ? (a.egUSD||0) : a.eg;
      const pctM = vIng>0 ? vMar/vIng*100 : null, ret = vEg>0 ? vMar/vEg*100 : null, cm=a.mar>=0?'var(--green)':'var(--red)';
      h+=`<tr><td><strong>${['🥇','🥈','🥉'][i]} ${a.n}</strong></td>
        <td class="tc" style="color:${cm};font-weight:700">${a.mar>=0?'':'-'}${fmMBTotal(Math.abs(a.mar),Math.abs(a.marUSD))}</td>
        <td class="tc" style="font-weight:700">${pctM!==null?pctM.toFixed(1)+'%':'—'}</td>
        <td class="tc">${fn(a.cab)}</td>
        <td class="tc">${a.cab>0?(a.mar>=0?'':'-')+fmMBTotal(Math.abs(a.mar/a.cab),Math.abs((a.marUSD||0)/a.cab)):'—'}</td>
        <td class="tc">${ret!==null?ret.toFixed(1)+'%':'—'}</td></tr>`;
    });
    h += `</tbody></table><div style="font-size:11px;color:var(--text3);margin-top:6px">% margen s/ ingresos = utilidad / ingresos de la actividad (el mismo del Reporte Directorio). Retorno s/ egresos = utilidad / egresos: cuánto se ganó por cada $100 puestos en la actividad (hacienda inicial, compras y costos). Utilidad por cabeza = utilidad / cabezas que pasaron por la actividad (existencia final + vendidas + cedidas + muertas).</div>`;
    const mejor=rents[0], peor=rents[rents.length-1];
    h+=`<div style="margin-top:12px;padding:12px;background:var(--bg2);border-radius:8px;font-size:13px;line-height:1.7">
      <strong>Análisis:</strong>
      <ul style="margin:6px 0 0 0;padding-left:20px">
        <li>La actividad más rentable fue <strong>${mejor.n}</strong> con ${fmMBTotal(mejor.mar,mejor.marUSD)}.</li>
        <li>${peor.mar<0?`<strong>${peor.n}</strong> tuvo resultado negativo de ${fmMBTotal(Math.abs(peor.mar),Math.abs(peor.marUSD))}.`:'Las tres actividades tuvieron resultado positivo.'}</li>
        <li>${marTotal>=0?`Margen ganadero total positivo: <strong>${fmMBTotal(marTotal,marTotalUSD)}</strong>.`:`Margen ganadero total negativo: <strong>-${fmMBTotal(Math.abs(marTotal),Math.abs(marTotalUSD))}</strong>.`}</li>
      </ul>
    </div></div>`;

    if (mortTot>0 || mortResMB320_.tot.nacMuertos) {
      // v320 -- nacidos muertos aparte (no son muertes) + cuadro por rodeo de madres
      h+=`<div class="panel" style="border:2px solid var(--red);background:rgba(200,50,50,0.05)">
        <div class="panel-title" style="color:var(--red)">💀 Resumen de mortandad</div>
        <div class="tw"><table class="dt"><tbody>
          <tr><td>🐄 Cría</td><td class="tc" style="color:var(--red);font-weight:700">${fn(mortCria)} cabeza${mortCria===1?'':'s'}</td></tr>
          <tr><td>🌱 Recría</td><td class="tc" style="color:var(--red);font-weight:700">${fn(mortRec)} cabeza${mortRec===1?'':'s'}</td></tr>
          <tr><td>🏭 Terminación</td><td class="tc" style="color:var(--red);font-weight:700">${fn(mortEng)} cabeza${mortEng===1?'':'s'}</td></tr>
          <tr style="background:rgba(200,50,50,0.12)"><td><strong>Total muertes</strong></td><td class="tc" style="color:var(--red);font-weight:800;font-size:18px">${fn(mortTot)} cabezas</td></tr>
          ${mortResMB320_.tot.nacMuertos?`<tr><td style="color:var(--text2)">Nacidos muertos (aparte)</td><td class="tc" style="color:var(--text2)">${fn(mortResMB320_.tot.nacMuertos)}</td></tr>`:''}
        </tbody></table></div>
      </div>
      <div class="panel"><div class="panel-title">💀 Detalle de muertes de Cría y nacidos muertos</div>${htmlCuadroMortTerneros_(mortResMB320_)}</div>`;
    }

    if (abortTot>0) {
      h+=`<div class="panel" style="border:2px solid var(--clay);background:rgba(180,100,30,0.05)">
        <div class="panel-title" style="color:var(--clay-text)">⊘ Resumen de abortos</div>
        <div class="tw"><table class="dt"><tbody>
          ${abortCria>0?`<tr><td>🐄 Cría</td><td class="tc" style="color:var(--clay-text);font-weight:700">${abortCria} abortos</td></tr>`:''}
          ${abortRec>0?`<tr><td>🌱 Recría</td><td class="tc" style="color:var(--clay-text);font-weight:700">${abortRec} abortos</td></tr>`:''}
          <tr style="background:rgba(180,100,30,0.12)"><td><strong>Total</strong></td><td class="tc" style="color:var(--clay-text);font-weight:800;font-size:18px">${abortTot} abortos</td></tr>
        </tbody></table></div>
      </div>`;
    }

    // Índices reproductivos — antes venían de S.dashboard.general, un
    // snapshot siempre-actual sin ninguna noción de campaña (por eso no se
    // movía nunca al cambiar de campaña arriba). Ahora usa la misma
    // función que ya calcula esto por campaña en Cría → Índices de
    // Reproducción (datosReproduccionCampana_ / calcKpisReproduccionJS_),
    // con la campaña ya elegida en esta pantalla (campSelecMB).
    const kpi = calcKpisReproduccionJS_(datosReproduccionCampana_(campSelecMB), null);
    // v320 -- sin destetes cargados todavía (la campaña desteta al año siguiente): "—", no 0%
    const sinDestete320_ = !!(kpi && !(kpi.destete && Number(kpi.destete.total_destetados) > 0));
    // v322 -- las tarjetas de abajo muestran CANTIDADES (los % ya están en la tabla): mismas cuentas que el Dashboard de Cría
    const cantRep322_ = (() => { try {
      const F = (calcularVacasReproductivas_('', corteGlobal, campSelecMB).filas || []).filter(f => !f.sinTactoFinal);
      const sum = g => F.reduce((a, f) => a + (Number(g(f)) || 0), 0);
      const desc = sum(f => (f.salidasExternas && f.salidasExternas.cabezas) || 0);
      const mg = sum(f => Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0));
      return { prenadas: sum(f => f.prenadasAjustadas) + desc, paridas: sum(f => f.yaParieron) + mg, mg };
    } catch (e) { return { prenadas: 0, paridas: 0, mg: 0 }; } })();
    if (kpi) {
      function pctMB(v) { return v!==null&&v!==undefined ? `<strong>${v}%</strong>` : '<span style="color:var(--muted)">—</span>'; }
      h += `<div class="panel">
        <div class="panel-title">🐄 Índices reproductivos</div>
        <div style="font-size:11px;color:var(--text3);margin-bottom:8px">Campaña ${campSelecObjMB?campSelecObjMB.nombre:'—'} — el índice de Preñez usa la campaña cargada en cada Tacto (o la del Servicio vinculado, si es un Tacto viejo sin ese dato)</div>
        <div class="tw"><table class="dt"><thead><tr>
          <th>Índice</th><th class="tc">Valor</th>
        </tr></thead><tbody>
          <tr><td>Preñez general</td><td class="tc">${pctMB(kpi.servicio?.indice_prenez)}</td></tr>
          <tr><td>Preñez IATF</td><td class="tc">${pctMB(kpi.servicio?.indice_prenez_iatf)}</td></tr>
          <tr><td>Preñez toro</td><td class="tc">${pctMB(kpi.servicio?.indice_prenez_toro)}</td></tr>
          <tr><td>Parición</td><td class="tc">${pctMB(kpi.paricion?.indice_paricion)}</td></tr>
          <tr><td>Destete (s/ preñadas)</td><td class="tc">${sinDestete320_?'<span style="color:var(--muted)">— aún no se destetó</span>':pctMB(kpi.destete?.indice_destete)}</td></tr>
        </tbody></table></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
          <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;text-align:center">
            <div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:4px">Preñadas</div>
            <div style="font-size:20px;font-weight:800">${fn(cantRep322_.prenadas)}</div>
          </div>
          <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;text-align:center">
            <div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:4px">Paridas</div>
            <div style="font-size:20px;font-weight:800">${fn(cantRep322_.paridas)}</div>
            ${cantRep322_.mg?`<div style="font-size:10px;color:var(--text3)">incl. ${fn(cantRep322_.mg)} madres de guacho</div>`:''}
          </div>
          <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;text-align:center">
            <div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:4px">Nacidos vivos</div>
            <div style="font-size:20px;font-weight:800">${fn(mortResMB320_.tot.vivos)}</div>
          </div>
          <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;text-align:center">
            <div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:4px">Destetados</div>
            <div style="font-size:20px;font-weight:800">${sinDestete320_?'—':fn(kpi.destete?.total_destetados||0)}</div>
          </div>
          <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;text-align:center">
            <div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:4px">Mort. terneros</div>
            <div style="font-size:20px;font-weight:800;color:${mortResMB320_.tot.perdida>0?'var(--red)':'inherit'}">${fn(mortResMB320_.tot.perdida)}</div>
            <div style="font-size:10px;color:var(--text3)">${fn(mortResMB320_.tot.nacMuertos)} nacidos muertos + ${fn(mortResMB320_.tot.depred+mortResMB320_.tot.otras)} después</div>
          </div>
        </div>
      </div>`;
    }
  }

  return h;
}

function actualizarPreviewUsd_() {
  const preview = document.getElementById('pi-usd-preview');
  if (!preview) return;
  const fecha = document.getElementById('pi-fecha').value;
  const ars = Number(document.getElementById('pi-ars').value) || 0;
  if (!fecha || !ars) { preview.textContent = '—'; preview.style.color = 'var(--text2)'; return; }
  const tc = tipoCambioVigente_(fecha);
  if (!tc) {
    preview.textContent = 'Sin cotización en Corrales para esa fecha';
    preview.style.color = 'var(--clay-text)';
    return;
  }
  const usd = ars / Number(tc.valor);
  preview.innerHTML = `U$D ${fn(usd, 2)} <span style="font-size:11px;font-weight:400;color:var(--text3)">(cotización $${fn(tc.valor)} del ${fd(tc.fecha)})</span>`;
  preview.style.color = 'var(--text)';
}

function attachMargenBrutoEvents() {
  const save = document.getElementById('pi-save');
  if (save) save.onclick = async () => {
    const fecha = document.getElementById('pi-fecha').value;
    const ars = Number(document.getElementById('pi-ars').value) || 0;
    if (!fecha || !ars) { toast('Completá la fecha y el precio en pesos.', 'err'); return; }
    const tc = tipoCambioVigente_(fecha);
    let usd = '';
    if (tc) {
      usd = Math.round((ars / Number(tc.valor)) * 100) / 100;
    } else {
      toast('No hay cotización de dólar cargada en Corrales para esa fecha — se guarda solo en pesos.', 'err');
    }
    const data = {
      fecha_desde: fecha, precio_ars_kg: ars, precio_usd_kg: usd,
      observacion: document.getElementById('pi-obs').value.trim(),
    };
    save.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'precios_internos', data } });
      invalidateCache('precios_internos');
      toast('Precio interno guardado', 'ok');
      await loadEntity('precios_internos', true);
      S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('precios_internos', 'precio_id');

  const presetSel = document.getElementById('mb-preset');
  if (presetSel) {
    const customMode = S.margenBrutoPeriodo && S.margenBrutoPeriodo.custom;
    presetSel.value = customMode ? 'custom' : (S.margenBrutoPeriodoPreset || 'anio');
    const toggleCustom = () => {
      const isCustom = presetSel.value === 'custom';
      document.getElementById('mb-desde-wrap').style.display = isCustom ? '' : 'none';
      document.getElementById('mb-hasta-wrap').style.display = isCustom ? '' : 'none';
    };
    toggleCustom();
    presetSel.onchange = toggleCustom;
  }
  const calcBtn = document.getElementById('mb-calcular');
  if (calcBtn) calcBtn.onclick = async () => {
    const preset = document.getElementById('mb-preset').value;
    if (preset === 'custom') {
      const desde = document.getElementById('mb-desde').value;
      const hasta = document.getElementById('mb-hasta').value;
      if (!desde || !hasta) { toast('Completá desde y hasta.', 'err'); return; }
      S.margenBrutoPeriodo = { desde, hasta, custom: true };
      S.margenBrutoPeriodoPreset = 'custom';
    } else {
      S.margenBrutoPeriodo = periodoPreset_(preset);
      S.margenBrutoPeriodoPreset = preset;
    }
    calcBtn.disabled = true;
    try { await calcularMargenBruto_(); render(); }
    catch (err) { toast(err.message, 'err'); }
    finally { calcBtn.disabled = false; }
  };

  document.querySelectorAll('#mb-moneda-group .radio-pill').forEach(p => p.onclick = () => {
    S.margenBrutoMoneda = p.dataset.moneda;
    render();
  });
}
