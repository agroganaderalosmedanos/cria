
// ═══════════════════════════════════════════════════════════════════════
// v286 -- COSTO IATF (Crist, 09/11/2026). Suma lo marcado "[iatf]" en la hoja
// Sueldos (honorarios veterinarios y gastos de veterinaria de las facturas)
// de la campaña, y lo divide por las inseminadas (Servicios tipo IATF) y las
// preñadas de IATF (Tactos "Tacto IATF"). Es una vista: no cambia el margen.
// La IATF se imputa a la campaña en que se hace (criterio A).
// ═══════════════════════════════════════════════════════════════════════
// v287 -- La IATF se mide en la campaña de los NACIMIENTOS, igual que
// Servicios y Tactos: por defecto, la campaña siguiente a la del mes del gasto
// (IATF de oct-2026 -> terneros 2027/28). Se puede cambiar a mano ([camp:id]).
// ═══════════════════════════════════════════════════════════════════════
// v301 -- CONSUMOS DE IATF (Crist, 05/12/2026). El Costo IATF suma, además de
// honorarios y gastos de las facturas: Semen (pajuelas) y Pack reproductivo
// SIEMPRE, y los remedios usados en la inseminación (consumo marcado [iatf]).
// Al importar de Fielddata, un tratamiento es de IATF si la nota dice "IATF" o
// si se aplicó al mismo rodeo entre la colocación del dispositivo (consumo de
// Pack reproductivo) y la inseminación (Servicio IATF). Sin consumo de Pack se
// toman los 12 días previos a la inseminación.
// ═══════════════════════════════════════════════════════════════════════
function ciProdSiempreIatf_(prod) {
  const n = String(prod && prod.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /semen|pajuela|pack reproductivo|dispositivo/.test(n);
}
function ciConsumoEsIatf_(c) {
  if (/\[iatf\]/i.test(String(c && c.observaciones || ''))) return true;
  const prod = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(c.producto_id));
  return ciProdSiempreIatf_(prod);
}
// Campaña de los NACIMIENTOS de un consumo de IATF: [camp:id] o la siguiente a la de su fecha
function ciCampanaDeConsumo_(c) {
  const m = String(c.observaciones || '').match(/\[camp:(\d+)\]/i);
  if (m) return m[1];
  const cf = c.fecha ? campanaDeFecha_(c.fecha) : null;
  if (!cf) return '';
  const orden = (S.cache.campanas || []).filter(x => x.fecha_inicio).slice().sort((a, b) => String(a.fecha_inicio).localeCompare(String(b.fecha_inicio)));
  const i = orden.findIndex(x => String(x.campana_id) === String(cf.campana_id));
  return i >= 0 && orden[i + 1] ? String(orden[i + 1].campana_id) : '';
}
// ¿Un tratamiento del rodeo en esa fecha cae dentro de una IATF? (ventana dispositivo → inseminación)
function ciEnVentanaIatf_(rodeoId, fecha) {
  if (!rodeoId || !fecha) return false;
  const packIds = new Set(((S.catalogs && S.catalogs.productos) || []).filter(p => /pack reproductivo|dispositivo/i.test(String(p.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).map(p => String(p.producto_id)));
  const sumarDias = (f, d) => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
  return (S.cache.servicios || []).some(sv => {
    if (sv.tipo !== 'IATF' || String(sv.rodeo_id) !== String(rodeoId) || !sv.fecha_inicio) return false;
    const insem = String(sv.fecha_inicio).slice(0, 10);
    const packs = (S.cache.consumos_insumos || []).filter(c => String(c.rodeo_id) === String(rodeoId) && packIds.has(String(c.producto_id)) && c.fecha <= insem && c.fecha >= sumarDias(insem, -15)).map(c => c.fecha).sort();
    const desde = packs.length ? packs[0] : sumarDias(insem, -12);
    return fecha >= desde && fecha <= insem;
  });
}
function ciCampanaDeRegistro_(s) {
  const m = String(s.observacion || '').match(/\[camp:(\d+)\]/i);
  if (m) return m[1];
  const per = String(s.periodo || '').slice(0, 7);
  const c = per ? campanaDeFecha_(per + '-01') : null;
  if (!c) return '';
  const orden = (S.cache.campanas || []).filter(x => x.fecha_inicio).slice().sort((a, b) => String(a.fecha_inicio).localeCompare(String(b.fecha_inicio)));
  const i = orden.findIndex(x => String(x.campana_id) === String(c.campana_id));
  return i >= 0 && orden[i + 1] ? String(orden[i + 1].campana_id) : '';
}
function buildCostoIatf() {
  const campanas = (S.cache.campanas || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')));
  if (!campanas.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay campañas cargadas.</div></div>';
  if (!S.ciCamp) { const act = campanas.find(c => String(c.activa).toUpperCase() === 'TRUE') || campanaDeFecha_(today()) || campanas[0]; S.ciCamp = String(act.campana_id); }
  const camp = campanas.find(c => String(c.campana_id) === String(S.ciCamp)) || campanas[0];
  const cid = String(camp.campana_id);
  const regs = (S.cache.sueldos || []).filter(s => (esHonorarioVet_(s) || esGastoVet_(s)) && ciCampanaDeRegistro_(s) === cid)
    .sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)) || Number(a.sueldo_id) - Number(b.sueldo_id));
  const iatf = regs.filter(esIatf_), resto = regs.filter(s => !esIatf_(s));
  const totHon = iatf.filter(esHonorarioVet_).reduce((a, s) => a + (Number(s.monto) || 0), 0);
  const totGas = iatf.filter(esGastoVet_).reduce((a, s) => a + (Number(s.monto) || 0), 0);
  // v301 -- consumos de IATF: Semen y Pack reproductivo siempre; remedios con [iatf]
  const prodMapCi = Object.fromEntries(((S.catalogs && S.catalogs.productos) || []).map(p => [String(p.producto_id), p]));
  const consIatf = (S.cache.consumos_insumos || []).filter(c => ciConsumoEsIatf_(c) && ciCampanaDeConsumo_(c) === cid)
    .map(c => { const pr = prodMapCi[String(c.producto_id)] || {}; const precio = egPrecioVigenteProducto_(c.producto_id, c.fecha); return { c, prod: pr.nombre || ('Producto ' + c.producto_id), unidad: pr.unidad || '', cant: Number(c.cantidad) || 0, precio, costo: (Number(c.cantidad) || 0) * precio, siempre: ciProdSiempreIatf_(pr) }; })
    .sort((a, b) => String(a.c.fecha).localeCompare(String(b.c.fecha)));
  const totCons = consIatf.reduce((a, x) => a + x.costo, 0);
  const total = totHon + totGas + totCons;
  const serv = (S.cache.servicios || []).filter(x => x.tipo === 'IATF' && campanaEfectiva_(x.fecha_inicio, x.campana_id) === cid);
  const insem = serv.reduce((a, x) => a + (Number(x.cantidad) || 0), 0);
  const servSinCant = serv.filter(x => !(Number(x.cantidad) > 0)).length;
  // v298 -- los tactos se ubican en la campaña igual que en Índices (tactoCampanaId_), no por fecha
  const tac = (S.cache.tactos || []).filter(t => t.tipo_tacto === 'Tacto IATF' && tactoCampanaId_(t) === cid);
  const nRodeosIatf = new Set(serv.map(x => String(x.rodeo_id))).size;
  const pren = tac.reduce((a, t) => a + (Number(t.prenadas) || 0), 0);
  // v288 -- % de preñez sobre las TACTADAS (igual que Índices de reproducción); el
  // costo por preñada = costo por inseminada ÷ % de preñez, así no sale inflado
  // mientras faltan tactos (Crist, 10/11/2026).
  const tacteadas = tac.reduce((a, t) => a + (Number(t.total_tacteadas) || 0), 0);
  const pctPren = tacteadas > 0 ? pren / tacteadas : 0;
  const faltanTactar = Math.max(0, insem - tacteadas);
  const fm = n => '$ ' + fn(Math.round(Number(n) || 0));
  const tipo = s => esHonorarioVet_(s) ? '🩺 Honorarios' : '💉 Veterinaria';
  const fila = s => `<tr><td>${String(s.periodo).slice(0, 7)}</td><td>${tipo(s)}</td><td style="white-space:normal;font-size:12.5px;color:var(--text2)">${fdEsc_(obsSinTags_(s)) || '—'}</td>
    <td class="tr">${fm(s.monto)}</td><td class="tc"><input type="checkbox" ${esIatf_(s) ? 'checked' : ''} onchange="window.ciIatf_('${s.sueldo_id}', this)"></td>
    <td><select style="font-size:12px;padding:2px 4px" onchange="window.ciCamp_('${s.sueldo_id}', this)" title="Campaña de los nacimientos a la que corresponde esta IATF">${campanas.map(c => `<option value="${c.campana_id}" ${String(c.campana_id) === ciCampanaDeRegistro_(s) ? 'selected' : ''}>${fdEsc_(c.nombre)}</option>`).join('')}</select></td></tr>`;
  const kpi = (lbl, val, sub) => `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:12px 14px;min-width:170px;flex:1"><div style="font-size:11.5px;color:var(--text2);text-transform:uppercase;letter-spacing:.03em">${lbl}</div><div style="font-size:22px;font-weight:800;margin-top:4px">${val}</div>${sub ? `<div style="font-size:11.5px;color:var(--text3);margin-top:2px">${sub}</div>` : ''}</div>`;
  let h = `<div class="panel">
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
      <label style="font-size:13px">Campaña</label>
      <select id="ci-camp">${campanas.map(c => `<option value="${c.campana_id}" ${String(c.campana_id) === cid ? 'selected' : ''}>${fdEsc_(c.nombre)}</option>`).join('')}</select>
      <span style="font-size:12px;color:var(--text3)">Campaña de los <b>nacimientos</b>, igual que Servicios y Tactos: la IATF de octubre 2026 es de 2027/2028. Suma pajuelas, dispositivos, los remedios usados en la inseminación y los honorarios y gastos marcados como IATF. Es una vista aparte: el margen de Cría sigue cargando estos importes en la campaña en que se usan o se pagan.</span>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      ${kpi('Costo total IATF', fm(total), 'pajuelas y remedios ' + fm(totCons) + ' · gastos de facturas ' + fm(totGas) + ' · honorarios ' + fm(totHon))}
      ${kpi('Inseminadas', insem ? fn(insem) : '—', (serv.length ? nRodeosIatf + ' rodeo' + (nRodeosIatf > 1 ? 's' : '') + ' con IATF' + (servSinCant ? ' · ⚠ ' + servSinCant + ' sin cantidad' : '') : 'sin Servicios IATF en la campaña') + ' · se suman a medida que los cargás')}
      ${kpi('Preñadas IATF', pren ? fn(pren) : '—', tac.length ? fn(pren) + ' de ' + fn(tacteadas) + ' tactadas · <b>' + fn(pctPren * 100, 1) + '% de preñez</b>' + (faltanTactar ? ' · faltan tactar ' + fn(faltanTactar) : '') : 'sin Tacto IATF en la campaña')}
      ${kpi('Costo por inseminada', insem ? fm(total / insem) : '—', '')}
      ${kpi('Costo por preñada', insem && pctPren > 0 ? fm(total / insem / pctPren) : '—', insem && pctPren > 0 ? 'costo por inseminada ÷ ' + fn(pctPren * 100, 1) + '% de preñez' + (faltanTactar ? ' · estimado: faltan tactos' : '') : '')}
    </div></div>`;
  // v298 -- PREÑEZ POR TORO: la observación del Tacto IATF empieza con el
  // nombre del toro, igual que en el Servicio (sin la palabra "Toro").
  {
    const nTor = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^\s*toro\s+/, '').trim();
    const filasToro = [];
    const porRodeo = {};
    serv.forEach(x => { const k = String(x.rodeo_id); (porRodeo[k] = porRodeo[k] || []).push(x); });
    const usados = new Set();
    tac.forEach(t => {
      const obs = nTor(t.observacion);
      const svs = porRodeo[String(t.rodeo_id)] || [];
      const sv = svs.filter(x => nTor(x.identificacion_toro) && obs.indexOf(nTor(x.identificacion_toro)) === 0)
        .sort((a, b) => nTor(b.identificacion_toro).length - nTor(a.identificacion_toro).length)[0];
      if (sv) usados.add(sv);
      filasToro.push({ rodeo: rodeoNombre(t.rodeo_id), toro: sv ? String(sv.identificacion_toro).replace(/^\s*toro\s+/i, '') : '', insem: sv ? Number(sv.cantidad) || 0 : 0,
        tact: Number(t.total_tacteadas) || 0, pren: Number(t.prenadas) || 0, obs: t.observacion || '' });
    });
    serv.filter(x => !usados.has(x)).forEach(x => filasToro.push({ rodeo: rodeoNombre(x.rodeo_id), toro: String(x.identificacion_toro || '').replace(/^\s*toro\s+/i, ''), insem: Number(x.cantidad) || 0, tact: 0, pren: 0, sinTacto: true }));
    filasToro.sort((a, b) => a.rodeo.localeCompare(b.rodeo) || a.toro.localeCompare(b.toro));
    if (filasToro.length) {
      h += `<div class="panel"><div class="panel-title">🐂 Preñez por toro</div>
        <div style="font-size:12px;color:var(--text3);margin-bottom:8px">El tacto IATF se asocia al toro cuando su observación empieza con el nombre del toro del Servicio (sin "Toro"). En rojo, los que quedan por debajo del promedio de la campaña (${fn(pctPren * 100, 1)}%).</div>
        <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th>Toro</th><th class="tc">Inseminadas</th><th class="tc">Tactadas</th><th class="tc">Preñadas</th><th class="tc">% preñez</th></tr></thead><tbody>` +
        filasToro.map(f => {
          const pc = f.tact > 0 ? f.pren / f.tact : null;
          const rojo = pc !== null && pctPren > 0 && pc < pctPren;
          return `<tr><td>${fdEsc_(f.rodeo)}</td><td>${f.toro ? fdEsc_(f.toro) : `<span style="color:var(--clay-text)">⚠ sin toro identificado</span> <span style="font-size:11px;color:var(--text3)">${fdEsc_(f.obs)}</span>`}</td>
            <td class="tc">${f.insem ? fn(f.insem) : '—'}</td><td class="tc">${f.sinTacto ? '<span style="color:var(--text3)">sin tacto</span>' : fn(f.tact)}</td><td class="tc">${f.sinTacto ? '—' : fn(f.pren)}</td>
            <td class="tc" style="${rojo ? 'color:var(--red);font-weight:700' : 'font-weight:600'}">${pc === null ? '—' : fn(pc * 100, 1) + '%'}</td></tr>`;
        }).join('') + `</tbody></table></div></div>`;
    }
  }
  // v301 -- pajuelas, dispositivos y remedios de la IATF (consumos de Insumos)
  h += `<div class="panel"><div class="panel-title">💉 Pajuelas, dispositivos y remedios de la IATF <span class="pill pill-gold">${consIatf.length}</span></div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:8px">Semen y Pack reproductivo entran siempre. Los demás remedios, cuando el consumo está marcado "Es de IATF" (al cargarlo, o el importador de Fielddata si la nota dice IATF o si se aplicó al rodeo entre la colocación del dispositivo y la inseminación). Para sacar o agregar uno, corregí el consumo (✎).</div>` +
    (consIatf.length ? `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Producto</th><th>Rodeo</th><th class="tr">Cantidad</th><th class="tr">Precio</th><th class="tr">Costo</th><th></th></tr></thead><tbody>${consIatf.map(x => `<tr${x.precio > 0 ? '' : ' style="background:rgba(220,50,50,0.06)"'}><td>${fd(x.c.fecha)}</td><td>${fdEsc_(x.prod)}${x.siempre ? '' : ' <span class="pill pill-gray" style="font-size:10px">marcado IATF</span>'}</td><td>${fdEsc_(rodeoNombre(x.c.rodeo_id))}</td><td class="tr">${fn(x.cant, x.cant % 1 ? 2 : 0)} ${fdEsc_(x.unidad)}</td><td class="tr">${x.precio > 0 ? fm(x.precio) : '<span style="color:var(--red)">sin precio</span>'}</td><td class="tr">${fm(x.costo)}</td><td class="tc">${x.siempre ? '' : `<input type="checkbox" checked title="Sacar de IATF" onchange="window.ciConsIatf_('${x.c.consumo_id}', this)">`} <button class="icon-btn" title="Corregir el consumo" onclick="openEditModal('consumos_insumos','consumo_id','${x.c.consumo_id}')">✎</button></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5" class="tr"><b>Total</b></td><td class="tr"><b>${fm(totCons)}</b></td><td></td></tr></tfoot></table></div>` : '<div style="font-size:12.5px;color:var(--text3)">No hay consumos de IATF en esta campaña.</div>') + `</div>`;
  // v301 -- candidatos: remedios aplicados al rodeo entre la colocación del dispositivo y la inseminación, sin marcar
  {
    const cand = (S.cache.consumos_insumos || []).filter(c => !ciConsumoEsIatf_(c) && ciCampanaDeConsumo_(c) === cid && ciEnVentanaIatf_(c.rodeo_id, c.fecha) &&
      ciEsVet_(prodMapCi[String(c.producto_id)]));
    if (cand.length) {
      h += `<div class="panel" style="border-color:var(--gold)"><div class="panel-title">¿Son de IATF? <span class="pill pill-gold">${cand.length}</span> <span style="font-weight:400;font-size:12.5px;color:var(--text2)">· remedios aplicados al rodeo entre la colocación del dispositivo y la inseminación, sin marcar · tildá los que sí</span></div>
        <div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Producto</th><th>Rodeo</th><th class="tr">Cantidad</th><th class="tr">Costo</th><th class="tc">IATF</th></tr></thead><tbody>${cand.map(c => { const pr = prodMapCi[String(c.producto_id)] || {}; const costo = (Number(c.cantidad) || 0) * egPrecioVigenteProducto_(c.producto_id, c.fecha); return `<tr><td>${fd(c.fecha)}</td><td>${fdEsc_(pr.nombre || '—')}<div style="font-size:11px;color:var(--text3);white-space:normal">${fdEsc_(String(c.observaciones || '').replace(/^Fielddata tratamiento:\s*/, '').slice(0, 140))}</div></td><td>${fdEsc_(rodeoNombre(c.rodeo_id))}</td><td class="tr">${fn(Number(c.cantidad) || 0)} ${fdEsc_(pr.unidad || '')}</td><td class="tr">${fm(costo)}</td><td class="tc"><input type="checkbox" onchange="window.ciConsIatf_('${c.consumo_id}', this)"></td></tr>`; }).join('')}</tbody></table></div></div>`;
    }
  }
  h += `<div class="panel"><div class="panel-title">✅ Honorarios y gastos de IATF (facturas) <span class="pill pill-gold">${iatf.length}</span></div>` +
    (iatf.length ? `<div class="tw"><table class="dt"><thead><tr><th>Período</th><th>Tipo</th><th>Detalle</th><th class="tr">Importe</th><th class="tc">IATF</th><th>Campaña nacimientos</th></tr></thead><tbody>${iatf.map(fila).join('')}</tbody>
      <tfoot><tr><td colspan="3" class="tr"><b>Total</b></td><td class="tr"><b>${fm(totHon + totGas)}</b></td><td colspan="2"></td></tr></tfoot></table></div>` : '<div style="font-size:12.5px;color:var(--text3)">No hay nada marcado como IATF en esta campaña.</div>') + `</div>`;
  h += `<div class="panel"><div class="panel-title">Resto de veterinaria y honorarios de la campaña <span style="font-weight:400;font-size:12.5px;color:var(--text2)">· si algo era de IATF, tildalo</span></div>` +
    (resto.length ? `<div class="tw"><table class="dt"><thead><tr><th>Período</th><th>Tipo</th><th>Detalle</th><th class="tr">Importe</th><th class="tc">IATF</th><th>Campaña nacimientos</th></tr></thead><tbody>${resto.map(fila).join('')}</tbody></table></div>` : '<div style="font-size:12.5px;color:var(--text3)">No hay otros registros.</div>') + `</div>`;
  return h;
}
function attachCostoIatfEvents() {
  // v301 -- marcar / desmarcar un consumo como IATF ([iatf] en la observación)
  window.ciConsIatf_ = async function(id, chk) {
    const reg = (S.cache.consumos_insumos || []).find(x => String(x.consumo_id) === String(id));
    if (!reg) return;
    chk.disabled = true;
    const base = String(reg.observaciones || '').replace(/\s*\[iatf\]/ig, '').trim();
    try {
      await apiCall('update', { body: { entity: 'consumos_insumos', id, data: { observaciones: chk.checked ? (base + ' [iatf]').trim() : base } } });
      invalidateCache('consumos_insumos');
      await loadEntity('consumos_insumos', true);
      toast(chk.checked ? 'Marcado como IATF' : 'Ya no suma a IATF', 'ok');
    } catch (err) { toast('Error: ' + err.message, 'err'); }
    render();
  };
  const sel = document.getElementById('ci-camp');
  if (sel) sel.onchange = () => { S.ciCamp = sel.value; render(); };
  window.ciCamp_ = async function(id, sel) {
    const reg = (S.cache.sueldos || []).find(x => String(x.sueldo_id) === String(id));
    if (!reg) return;
    sel.disabled = true;
    try {
      await apiCall('update', { body: { entity: 'sueldos', id, data: { observacion: obsConTags_(reg, esIatf_(reg), sel.value) } } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      toast('Campaña cambiada', 'ok');
    } catch (err) { toast('Error: ' + err.message, 'err'); }
    render();
  };
  window.ciIatf_ = async function(id, chk) {
    const reg = (S.cache.sueldos || []).find(x => String(x.sueldo_id) === String(id));
    if (!reg) return;
    chk.disabled = true;
    try {
      await apiCall('update', { body: { entity: 'sueldos', id, data: { observacion: obsConTags_(reg, chk.checked) } } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      toast(chk.checked ? 'Marcado como IATF' : 'Ya no suma a IATF', 'ok');
    } catch (err) { toast('Error: ' + err.message, 'err'); }
    render();
  };
}

// v301 -- ¿esta línea de tratamiento (en ese rodeo) es de IATF?
// v302 -- Regla IATF del importador (acordada con Crist):
//  1) la nota/tratamiento dice dispositivo, IATF o insemin…; o
//  2) el producto es siempre de IATF (semen, pack reproductivo); o
//  3) se aplicó el MISMO DÍA y al MISMO RODEO que un Pack reproductivo
//     (ya cargado en Insumos, o en este mismo lote del importador).
// Reemplaza la "ventana dispositivo → inseminación" de la 301, que marcaba
// remedios que no eran de IATF (ej. Rumex para empaste).
function fdTxtIatf_(t) { return /\biatf\b|dispositiv|insemin/i.test(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')); }
function fdPackMismoDia_(rodeoId, fecha, itActual) {
  if (!rodeoId || !fecha) return false;
  const prods = (S.catalogs && S.catalogs.productos) || [];
  const esPack = id => { const p = prods.find(x => String(x.producto_id) === String(id)); return !!p && /pack reproductivo/i.test(String(p.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')); };
  const f = String(fecha).slice(0, 10);
  if ((S.cache.consumos_insumos || []).some(c => String(c.rodeo_id) === String(rodeoId) && String(c.fecha).slice(0, 10) === f && esPack(c.producto_id))) return true;
  const lote = (S.fd && S.fd.items) || [];
  return lote.some(o => o !== itActual && o.clase === 'trat' && o.prodId && esPack(o.prodId) && String(o.fecha).slice(0, 10) === f &&
    (o.reparto || []).some(p => String(p.rodeo_id) === String(rodeoId)));
}
function fdTratEsIatf_(it, rodeoId) {
  if (fdTxtIatf_(String((it.ev && it.ev.tratamiento) || '') + ' ' + String(it.nota || ''))) return true;
  const prod = it.prodId ? ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(it.prodId)) : null;
  if (ciProdSiempreIatf_(prod)) return true;
  const rods = rodeoId ? [rodeoId] : (it.reparto || []).map(p => p.rodeo_id).filter(Boolean);
  return rods.some(r => fdPackMismoDia_(r, it.fecha, it));
}
function buildImportarFielddata() {
  if (!S.fd) S.fd = { archivos: [], rubro: 'rollos', equiv: {}, sel: {}, filtro: 'pendientes', grabando: false, log: [], porRubro: {}, abierto: '' };
  const st = S.fd;
  if (!FD_RUBROS_[st.rubro]) st.rubro = 'rollos';
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const cuenta = (a, fn2) => a.filas.filter(fn2).length;
  let h = `<div class="panel">
    <div class="panel-title">1. Archivos de Fielddata</div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px;line-height:1.55">Subí los archivos de los tres campos juntos, bajados de Fielddata con las hojas <b>Insumos</b>, <b>Movimientos Ganaderos</b> y <b>Tratamientos</b> (la de Cambios de Potrero se ignora por ahora). Puede ser un archivo por campo con todas las hojas, o varios por campo (ej. uno de insumos y otro de ganaderos). El campo se reconoce por el nombre del archivo. Después de <b>Analizar</b> ves el resumen de todo lo que falta resolver y cada sección abajo. Cada sección tiene su fecha de corte (antes, el sistema ya tiene su historia) y su control para no duplicar lo ya cargado. No se graba nada hasta que apretás <b>Grabar</b>.</p>
    <div class="fgrid"><div class="fg"><label>Archivos (.xlsx)</label><input type="file" id="fd-files" accept=".xlsx,.xls" multiple></div></div>`;
  if (st.archivos.length) {
    h += `<table class="dt" style="margin-top:10px"><thead><tr><th>Archivo</th><th>Campo</th><th class="tc">Insumos</th><th class="tc">Hacienda</th><th class="tc">Tratamientos</th><th></th></tr></thead><tbody>` +
      st.archivos.map((a, i) => `<tr>
        <td>${fdEsc_(a.nombre)}</td>
        <td><select class="fd-campo-archivo" data-i="${i}"><option value="">— Elegí el campo —</option>${campos.map(c => `<option value="${c.campo_id}" ${String(c.campo_id) === String(a.campo_id) ? 'selected' : ''}>${fdEsc_(c.nombre)}</option>`).join('')}</select></td>
        <td class="tc">${fn(cuenta(a, f => fdNorm_(f.area) === 'insumos'))}</td>
        <td class="tc">${fn(cuenta(a, f => fdNorm_(f.area) === 'movimientos de hacienda'))}</td>
        <td class="tc">${fn(cuenta(a, f => f.formato === 'tratamientos'))}</td>
        <td><button class="btn btn-secondary btn-sm fd-quitar" data-i="${i}">Quitar</button></td></tr>`).join('') + `</tbody></table>`;
  }
  h += `<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="fd-analizar" ${st.archivos.length && !st.grabando ? '' : 'disabled'}>Analizar</button></div></div>`;
  if (st.log && st.log.length) {
    h += `<div class="panel"><div class="panel-title">Resultado de la última grabación</div><ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.6">${st.log.map(l => `<li style="color:${l.ok ? 'var(--text)' : 'var(--red)'}">${fdEsc_(l.txt)}</li>`).join('')}</ul></div>`;
  }
  if (!st.analizado || !st.resumen) return h;
  // Resumen
  const ks = Object.keys(FD_RUBROS_);
  const totPend = ks.reduce((s, k) => s + (st.resumen[k] ? st.resumen[k].pend : 0), 0);
  h += `<div class="panel"><div class="panel-title">Resumen <span class="pill ${totPend ? 'pill-gold' : 'pill-green'}">${totPend ? totPend + ' para resolver' : 'todo resuelto'}</span></div>
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th>Sección</th><th>Desde</th><th class="tc">Filas</th><th class="tc">Para resolver</th><th>Qué hay</th><th></th></tr></thead><tbody>` +
    ks.map(k => {
      const r = st.resumen[k] || { filas: 0, cuenta: {}, porClase: {}, pend: 0 };
      const det = r.error ? `<span style="color:var(--red)">${fdEsc_(r.error)}</span>` : (fdDetalleResumen_(k, r) || (r.filas ? 'Nada pendiente' : '—'))
        + (r.solo ? ` <span style="color:var(--text3)">· ${r.solo} solo en el sistema</span>` : '');
      return `<tr style="${r.filas ? '' : 'color:var(--text3)'}"><td><b>${fdEsc_(FD_RUBROS_[k].label)}</b></td><td>${fd(fdCorte_(k))}</td><td class="tc">${fn(r.filas)}</td>
        <td class="tc">${r.pend ? `<span class="pill pill-gold">${r.pend}</span>` : (r.filas ? '<span class="pill pill-green">0</span>' : '—')}</td>
        <td style="white-space:normal;font-size:12.5px">${det}</td>
        <td>${r.filas ? `<button class="btn btn-secondary btn-sm fd-sec-toggle" data-k="${k}">${st.abierto === k ? 'Cerrar' : 'Abrir'}</button>` : ''}</td></tr>`;
    }).join('') + `</tbody></table></div></div>`;
  // Secciones
  ks.forEach(k => {
    const r = st.resumen[k] || {};
    if (!r.filas) return;
    const abierto = st.abierto === k;
    h += `<div class="panel" id="fd-sec-${k}" style="${abierto ? 'border-color:var(--green)' : 'padding-top:10px;padding-bottom:10px;margin-bottom:8px'}">
      <div class="panel-title fd-sec-toggle" data-k="${k}" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:${abierto ? '10px' : '0'}">
        <span>${abierto ? '▾' : '▸'} ${fdEsc_(FD_RUBROS_[k].label)}</span>
        <span>${r.pend ? `<span class="pill pill-gold">${r.pend} para resolver</span>` : '<span class="pill pill-green">nada pendiente</span>'}</span></div>`;
    if (abierto) {
      const rub = FD_RUBROS_[k];
      if (st.error) h += `<div style="color:var(--red);margin-bottom:10px">${fdEsc_(st.error)}</div>`;
      if (st.items) h += rub.hacienda ? fdBuildHacienda_(st) : rub.trat ? fdBuildTrat_(st) : fdBuildInsumos_(st, rub);
    }
    h += `</div>`;
  });
  return h;
}

async function fdRecargarDatos_() {
  // v276 -- Una sola pantalla: se recarga todo lo que se cruza (insumos, hacienda, destetes, cesiones)
  await Promise.all([
    loadEntity('compras_insumos', true).catch(() => {}),
    loadEntity('consumos_insumos', true).catch(() => {}),
    loadEntity('traslados_insumos', true).catch(() => {}),
    loadEntity('ajustes_insumos', true).catch(() => {}),
    loadEntity('fielddata_importados', true).catch(() => { S.cache.fielddata_importados = []; }),
    loadEntity('fielddata_equivalencias', true).catch(() => { S.cache.fielddata_equivalencias = []; }),
  ].concat(['pariciones', 'mortandad', 'abortos', 'ventas', 'movimientos', 'destetes', 'tactos', 'egresos_recria'].map(e => loadEntity(e, true).catch(() => {}))));
}

async function fdGrabar_(modo) {
  const st = S.fd;
  if (FD_RUBROS_[st.rubro] && FD_RUBROS_[st.rubro].hacienda) return fdGrabarHacienda_(modo); // v269
  if (FD_RUBROS_[st.rubro] && FD_RUBROS_[st.rubro].trat) return fdGrabarTrat_(modo); // v276
  // v263 -- modos nuevos para las filas "¿Ya cargado?": 'dup_nuevo' las graba
  // como nuevas; 'dup_ya' las anota en la huella como ya cargadas.
  const sel = st.items.filter(it => st.sel[it.id] && (
    modo === 'grabar' ? it.estado === 'nuevo'
    : modo === 'dup_nuevo' ? (it.estado === 'posible_dup' && it.grabable)
    : modo === 'dup_ya' ? it.estado === 'posible_dup'
    : ['nuevo', 'pendiente', 'revisar'].includes(it.estado)));
  if (!sel.length) return;
  const nTras = sel.filter(it => it.clase === 'traslado').length, nCons = sel.filter(it => it.clase === 'consumo').length, nComp = sel.filter(it => it.clase === 'ingreso').length;
  const msg = modo === 'dup_ya'
    ? '¿Marcar ' + sel.length + ' filas como ya cargadas? No se graba nada en el sistema; quedan anotadas para no volver a ofrecerlas.'
    : modo === 'dup_nuevo'
    ? '¿Grabar ' + sel.length + ' consumos como NUEVOS? El sistema ya tiene consumos parecidos cerca: confirmá que no son los mismos.'
    : modo === 'grabar'
    ? '¿Grabar ' + sel.length + ' movimientos de ' + FD_RUBROS_[st.rubro].label.toLowerCase() + ' (' + (nComp ? nComp + ' compras sin precio, ' : '') + nTras + ' traslados y ' + nCons + ' consumos)? Esto cambia el stock del insumo y el costo.'
    : '¿Descartar ' + sel.length + ' filas? No se graba nada en el sistema; solo quedan anotadas para no volver a ofrecerlas.';
  if (!confirm(msg)) return;
  const campanas = S.cache.campanas || [];
  const items = [];
  const comprasACrear = []; // v266 -- compras sin precio: se crean antes que todo
  // Compras primero, después traslados, después consumos (por la validación de stock por campo)
  const rangoClase = c => c === 'ingreso' ? 0 : c === 'traslado' ? 1 : 2;
  const orden = sel.slice().sort((a, b) => rangoClase(a.clase) - rangoClase(b.clase) || a.fecha.localeCompare(b.fecha));
  orden.forEach(it => {
    const base = { huellas: it.huellas, campo_id: it.campo_id, fecha: it.fecha, rubro: st.rubro,
      detalle: (it.clase === 'traslado' ? 'Traslado ' + fdCampoNombre_(it.origen) + ' → ' + (it.destino ? fdCampoNombre_(it.destino) : 'varios') : (it.clase === 'ingreso' ? 'Ingreso ' : 'Consumo ') + fdCampoNombre_(it.campo_id)) + ' ' + it.cantidad + ' — ' + it.fuentes.map(f => f.nota).join(' / ') };
    if (modo === 'descartar') { items.push(Object.assign(base, { accion: 'marcar', estado: 'descartado' })); return; }
    if (modo === 'dup_ya') { items.push(Object.assign(base, { accion: 'marcar', estado: 'ya_cargado', entity: it.entidad || 'consumos_insumos', registro_id: it.registroId || '' })); return; }
    const camp = campanaDeFecha_(it.fecha);
    if (it.clase === 'ingreso') {
      comprasACrear.push({ base, data: { fecha: it.fecha, producto_id: st.prodId, cantidad: it.cantidad, precio_unitario: 0, proveedor: '',
        observaciones: 'Fielddata: ' + (it.nota || '') + ' — FALTA PRECIO', campo_id: it.campo_id } });
      return;
    }
    if (it.clase === 'traslado') {
      items.push(Object.assign(base, { accion: 'crear', entity: 'traslados_insumos', data: {
        fecha: it.fecha, producto_id: st.prodId, cantidad: it.cantidad, campo_origen_id: it.origen, campo_destino_id: it.destino,
        observaciones: 'Fielddata: ' + (it.fuentes[0].nota || ''), campana_id: camp ? camp.campana_id : '' } }));
    } else {
      const eq = st.equiv[it.equivKey];
      items.push(Object.assign(base, { accion: 'crear', entity: 'consumos_insumos', data: {
        fecha: it.fecha, producto_id: st.prodId, campo_id: it.campo_id, rodeo_id: eq.rodeo_id, cantidad: it.cantidad,
        observaciones: 'Fielddata: ' + (it.nota || ''), campana_id: camp ? camp.campana_id : '', campana: camp ? camp.nombre : '' } }));
    }
  });
  // Los "ya cargado" quedan en la huella junto con la grabación
  const esGrabar = modo === 'grabar' || modo === 'dup_nuevo';
  if (esGrabar) {
    st.items.filter(it => it.estado === 'ya_cargado' && it.registroId).forEach(it => {
      items.push({ accion: 'marcar', estado: 'ya_cargado', entity: it.entidad, registro_id: it.registroId, huellas: it.huellas,
        campo_id: it.campo_id, fecha: it.fecha, rubro: st.rubro, detalle: 'Ya estaba en el sistema — ' + (it.nota || '') });
    });
  }
  // Equivalencias confirmadas en esta sesión (las usadas por lo que se graba)
  const equivalencias = [];
  if (esGrabar) {
    const keys = new Set(orden.filter(it => it.clase === 'consumo').map(it => it.equivKey));
    st.items.filter(it => it.clase === 'consumo').forEach(it => keys.add(it.equivKey));
    keys.forEach(k => { const e = st.equiv[k]; if (e && e.confirmado && e.rodeo_id && e.origen !== 'guardado' && e.texto) equivalencias.push({ tipo: 'rodeo_nota', campo_id: e.campo_id, texto: e.texto, destino_id: e.rodeo_id }); });
  }

  st.grabando = true; st.log = []; render();
  let ok = 0, err = 0, omit = 0;
  try {
    // v266 -- Compras sin precio: se crean por la vía normal y después se
    // anota la huella con el id de la compra (estado 'grabado').
    for (const cp of comprasACrear) {
      try {
        const r = await apiCall('create', { body: { entity: 'compras_insumos', data: cp.data } });
        ok++;
        const marca = Object.assign({}, cp.base, { accion: 'marcar', estado: 'grabado', entity: 'compras_insumos', registro_id: r && r.id });
        let res = await apiCall('importarFielddata', { body: { items: [marca], equivalencias: [] } });
        if (res && res.resultados && res.resultados[0] && !res.resultados[0].ok && !res.resultados[0].omitido) {
          res = await apiCall('importarFielddata', { body: { items: [Object.assign(marca, { estado: 'ya_cargado' })], equivalencias: [] } });
        }
      } catch (e) {
        err++;
        st.log.push({ ok: false, txt: fd(cp.data.fecha) + ' — ' + cp.base.detalle + ': ' + e.message });
      }
    }
    for (let i = 0; i < items.length || (i === 0 && equivalencias.length); i += FD_LOTE_GRABAR_) {
      const lote = items.slice(i, i + FD_LOTE_GRABAR_);
      const res = await apiCall('importarFielddata', { body: { items: lote, equivalencias: i === 0 ? equivalencias : [] } });
      (res.resultados || []).forEach((r, j) => {
        const it = lote[j];
        if (r.omitido) { omit++; return; }
        if (r.ok) { if (it.accion === 'crear') { ok++; } return; }
        err++;
        st.log.push({ ok: false, txt: fd(it.fecha) + ' — ' + it.detalle + ': ' + r.error });
      });
      st.log.unshift({ ok: true, txt: 'Lote ' + (Math.floor(i / FD_LOTE_GRABAR_) + 1) + ' de ' + Math.max(1, Math.ceil(items.length / FD_LOTE_GRABAR_)) + ' procesado.' });
      render();
      if (!items.length) break;
    }
    st.log.unshift({ ok: !err, txt: esGrabar
      ? 'Grabados: ' + ok + (omit ? ' · ya registrados antes (omitidos): ' + omit : '') + (err ? ' · con error: ' + err : '')
      : (modo === 'dup_ya' ? 'Marcadas como ya cargadas: ' : 'Descartadas: ') + (items.length - err - omit) + (err ? ' · con error: ' + err : '') });
    toast(esGrabar ? ('Importación terminada: ' + ok + ' grabados' + (err ? ', ' + err + ' con error' : '')) : (modo === 'dup_ya' ? 'Filas marcadas como ya cargadas' : 'Filas descartadas'), err ? 'err' : 'ok');
  } catch (e) {
    st.log.unshift({ ok: false, txt: 'Se cortó la grabación: ' + e.message + '. Lo grabado hasta acá quedó en la huella: volvé a Analizar y seguí.' });
    toast(e.message, 'err');
  } finally {
    st.grabando = false;
    S.stockProductos = null;
    S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
    await fdRecargarDatos_();
    // Las equivalencias ya guardadas pasan a "guardado"
    fdSincronizarEquivGuardadas_(); // v276
    fdAnalizarTodo_();
    render();
  }
}

// v264 -- Marca consumos del sistema (panel 4) como ya cubiertos en
// Fielddata: solo agrega una huella 'sis|consumos_insumos|<id>'; no toca el consumo.
async function fdMarcarSoloSistema_() {
  const st = S.fd;
  const sel = (st.soloSistema || []).filter(c => st.selSolo && st.selSolo[c.consumo_id]);
  if (!sel.length) return;
  if (!confirm('¿Marcar ' + sel.length + ' consumos del sistema como ya cubiertos en Fielddata? No se cambia nada en el sistema; solo dejan de aparecer en "Solo en el sistema".')) return;
  const items = sel.map(c => ({ accion: 'marcar', estado: 'ya_cargado', entity: 'consumos_insumos', registro_id: c.consumo_id,
    huellas: ['sis|consumos_insumos|' + c.consumo_id], campo_id: c.campo_id, fecha: c.fecha, rubro: st.rubro,
    detalle: 'Consumo del sistema cubierto en Fielddata — ' + fdRodeoNombre_(c.rodeo_id) + ' ' + c.cantidad }));
  st.grabando = true; st.log = []; render();
  let err = 0;
  try {
    for (let i = 0; i < items.length; i += FD_LOTE_GRABAR_) {
      const lote = items.slice(i, i + FD_LOTE_GRABAR_);
      const res = await apiCall('importarFielddata', { body: { items: lote, equivalencias: [] } });
      (res.resultados || []).forEach((r, j) => { if (!r.ok && !r.omitido) { err++; st.log.push({ ok: false, txt: fd(lote[j].fecha) + ' — ' + lote[j].detalle + ': ' + r.error }); } });
    }
    st.log.unshift({ ok: !err, txt: 'Marcados como cubiertos: ' + (items.length - err) + (err ? ' · con error: ' + err : '') });
    toast('Consumos marcados como cubiertos', err ? 'err' : 'ok');
  } catch (e) {
    st.log.unshift({ ok: false, txt: 'Se cortó: ' + e.message });
    toast(e.message, 'err');
  } finally {
    st.grabando = false; st.selSolo = {};
    await fdRecargarDatos_();
    fdAnalizarTodo_();
    render();
  }
}

// v261 -- Corrige el producto de registros ya importados (ver 'otro_producto'
// en fdAnalizar_). Solo cambia producto_id del registro: misma fecha, campo,
// rodeo y cantidad; la huella queda igual.
async function fdCorregirProducto_() {
  const st = S.fd;
  const sel = st.items.filter(it => st.sel[it.id] && it.estado === 'otro_producto' && it.registroId);
  if (!sel.length) return;
  const prod = ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(st.prodId));
  if (!confirm('¿Pasar ' + sel.length + ' registros ya importados al producto ' + (prod ? prod.nombre : '') + '? Cambia el stock de los dos productos y el costo de esos consumos.')) return;
  st.grabando = true; st.log = []; render();
  let ok = 0, err = 0;
  try {
    for (const it of sel) {
      try {
        await apiCall('update', { body: { entity: it.entidad, id: it.registroId, data: { producto_id: st.prodId } } });
        ok++;
      } catch (e) {
        err++;
        st.log.push({ ok: false, txt: fd(it.fecha) + ' — id ' + it.registroId + ' (' + (it.nota || '') + '): ' + e.message });
      }
    }
    st.log.unshift({ ok: !err, txt: 'Producto corregido: ' + ok + (err ? ' · con error: ' + err : '') });
    toast('Producto corregido en ' + ok + ' registros' + (err ? ', ' + err + ' con error' : ''), err ? 'err' : 'ok');
  } finally {
    st.grabando = false;
    S.stockProductos = null;
    S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
    invalidateCache('consumos_insumos'); invalidateCache('traslados_insumos');
    await fdRecargarDatos_();
    fdAnalizarTodo_();
    render();
  }
}

function attachImportarFielddataEvents() {
  const st = S.fd;
  if (!st) return;
  const camposCat = (S.catalogs && S.catalogs.campos) || [];
  const inp = document.getElementById('fd-files');
  if (inp) inp.onchange = async () => {
    const files = [...inp.files];
    for (const f of files) {
      try {
        const filas = await fdLeerArchivo_(f);
        const t = ' ' + fdNorm_(f.name.replace(/\.[^.]+$/, '')) + ' ';
        const hits = camposCat.filter(c => fdClaveCampo_(c.nombre) && t.indexOf(' ' + fdClaveCampo_(c.nombre) + ' ') !== -1);
        const campo_id = hits.length === 1 ? String(hits[0].campo_id) : '';
        st.archivos = st.archivos.filter(a => a.nombre !== f.name);
        st.archivos.push({ nombre: f.name, campo_id, filas });
      } catch (e) { toast(e.message, 'err'); }
    }
    st.analizado = false; render();
  };
  // v276 -- al cambiar los archivos hay que volver a Analizar (las elecciones hechas en cada fila se conservan)
  document.querySelectorAll('.fd-campo-archivo').forEach(s => s.onchange = () => { st.archivos[Number(s.dataset.i)].campo_id = s.value; st.analizado = false; render(); });
  document.querySelectorAll('.fd-quitar').forEach(b => b.onclick = () => { st.archivos.splice(Number(b.dataset.i), 1); st.analizado = false; render(); });
  document.querySelectorAll('.fd-sec-toggle').forEach(b => b.onclick = ev => { ev.stopPropagation(); fdAbrirSeccion_(b.dataset.k); });
  const an = document.getElementById('fd-analizar');
  if (an) an.onclick = async () => {
    const sinCampo = st.archivos.filter(a => !a.campo_id);
    if (sinCampo.length) { toast('Elegí el campo de: ' + sinCampo.map(a => a.nombre).join(', '), 'err'); return; }
    // v290 -- un campo puede venir en varios archivos (ej. uno de Insumos y otro
    // de Movimientos Ganaderos). Solo es duplicado si la MISMA hoja del mismo
    // campo viene en dos archivos.
    const tiposArch = a => {
      const t = new Set();
      a.filas.forEach(f => {
        if (f.formato === 'tratamientos') t.add('Tratamientos');
        else if (fdNorm_(f.area) === 'movimientos de hacienda') t.add('Movimientos Ganaderos');
        else if (fdNorm_(f.area) === 'insumos') t.add('Insumos');
      });
      return [...t];
    };
    const vistos = {}, repetidos = [];
    st.archivos.forEach(a => tiposArch(a).forEach(t => {
      const k = String(a.campo_id) + '|' + t;
      if (vistos[k]) repetidos.push(fdCampoNombre_(a.campo_id) + ': ' + t + ' está en "' + vistos[k] + '" y en "' + a.nombre + '"');
      else vistos[k] = a.nombre;
    }));
    if (repetidos.length) { toast('Archivos repetidos — ' + repetidos.join(' · ') + '. Dejá uno solo de cada hoja por campo.', 'err'); return; }
    an.disabled = true; an.textContent = 'Analizando…';
    try {
      await fdRecargarDatos_();
      if (!S.cache.campanas) await loadEntity('campanas').catch(() => {});
      if (!S.stock) await loadStock().catch(() => {});
      st.log = [];
      fdAnalizarTodo_();
      // v276 -- se abre la primera sección con algo para resolver
      if (!st.abierto || !(st.resumen[st.abierto] && st.resumen[st.abierto].filas)) {
        st.abierto = Object.keys(FD_RUBROS_).find(k => st.resumen[k] && st.resumen[k].pend) || '';
        if (st.abierto) { fdGuardarRubro_(st); fdCargarRubro_(st, st.abierto); }
      }
    } catch (e) { toast(e.message, 'err'); console.error(e); }
    render();
  };
  document.querySelectorAll('.fd-equiv-sel').forEach(s => s.onchange = () => {
    const e = st.equiv[s.dataset.k]; if (!e) return;
    e.rodeo_id = s.value; e.confirmado = !!s.value; e.origen = s.value ? 'manual' : 'sugerido';
    fdAnalizarTodo_(); render();
  });
  document.querySelectorAll('.fd-equiv-ok').forEach(b => b.onclick = () => {
    const e = st.equiv[b.dataset.k]; if (!e || !e.rodeo_id) return;
    e.confirmado = true; e.origen = 'manual'; fdAnalizarTodo_(); render();
  });
  const cs = document.getElementById('fd-confirmar-sugeridas');
  if (cs) cs.onclick = () => {
    // v276 -- solo los de la sección abierta
    const vis = st.equivVisibles || Object.keys(st.equiv);
    vis.forEach(k => { const e = st.equiv[k]; if (e && !e.confirmado && e.rodeo_id) { e.confirmado = true; e.origen = 'manual'; } });
    fdAnalizarTodo_(); render();
  };
  const fl = document.getElementById('fd-filtro');
  if (fl) fl.onchange = () => { st.filtro = fl.value; render(); };
  document.querySelectorAll('.fd-sel').forEach(c => c.onchange = () => { st.sel[c.dataset.id] = c.checked; render(); });
  const todos = document.getElementById('fd-sel-todos');
  if (todos) todos.onchange = () => {
    document.querySelectorAll('.fd-sel').forEach(c => { st.sel[c.dataset.id] = todos.checked; });
    render();
  };
  const gb = document.getElementById('fd-grabar');
  if (gb) gb.onclick = () => fdGrabar_('grabar');
  const ds = document.getElementById('fd-descartar');
  if (ds) ds.onclick = () => fdGrabar_('descartar');
  const dy = document.getElementById('fd-dup-ya');
  if (dy) dy.onclick = () => fdGrabar_('dup_ya');
  const dn = document.getElementById('fd-dup-nuevo');
  if (dn) dn.onclick = () => fdGrabar_('dup_nuevo');
  document.querySelectorAll('.fd-solo-sel').forEach(c => c.onchange = () => { st.selSolo = st.selSolo || {}; st.selSolo[c.dataset.id] = c.checked; render(); });
  const soloTodos = document.getElementById('fd-solo-todos');
  if (soloTodos) soloTodos.onchange = () => { st.selSolo = {}; if (soloTodos.checked) (st.soloSistema || []).forEach(c => { st.selSolo[c.consumo_id] = true; }); render(); };
  const soloYa = document.getElementById('fd-solo-ya');
  if (soloYa) soloYa.onclick = () => fdMarcarSoloSistema_();
  const cp = document.getElementById('fd-corregir');
  if (cp) cp.onclick = () => fdCorregirProducto_();
  // v269 -- Hacienda: destino y motivo de las recategorizaciones; si la vaca muerta ya había parido
  const hacOpt = (cls, campo) => document.querySelectorAll(cls).forEach(x => x.onchange = () => {
    st.hacOpts = st.hacOpts || {};
    const o = st.hacOpts[x.dataset.id] || (st.hacOpts[x.dataset.id] = {});
    o[campo] = x.value;
    if (campo === 'destino') { o.motivo = undefined; o.precio = undefined; o.tipoPrecio = undefined; }
    fdAnalizarTodo_(); render();
  });
  hacOpt('.fd-hac-dest', 'destino');
  hacOpt('.fd-hac-mot', 'motivo');
  hacOpt('.fd-hac-par', 'parido');
  // v276 -- cesiones y destetes (peso, precio, machos/hembras, rodeos de Recría)
  document.querySelectorAll('.fd-hac-in, .fd-hac-sel').forEach(x => x.onchange = () => {
    st.hacOpts = st.hacOpts || {};
    const o = st.hacOpts[x.dataset.id] || (st.hacOpts[x.dataset.id] = {});
    o[x.dataset.k] = x.value;
    fdAnalizarTodo_(); render();
  });
  document.querySelectorAll('.fd-hac-pmes').forEach(b => b.onclick = () => fdHacPrecioMesClick_(b.dataset.id));
  // v276 -- Tratamientos
  document.querySelectorAll('.fd-trat-prod').forEach(x => x.onchange = () => {
    st.tratProd[x.dataset.k] = { producto_id: x.value, origen: x.value ? 'manual' : 'sugerido', confirmado: !!x.value };
    Object.keys(st.tratOpts || {}).forEach(id => { if (id.endsWith('|' + x.dataset.k)) { st.tratOpts[id].contenido = undefined; } });
    fdAnalizarTodo_(); render();
  });
  document.querySelectorAll('.fd-trat-prod-ok').forEach(b => b.onclick = () => { const e = st.tratProd[b.dataset.k]; if (!e || !e.producto_id) return; e.confirmado = true; e.origen = 'manual'; fdAnalizarTodo_(); render(); });
  document.querySelectorAll('.fd-trat-ver-rod').forEach(b => b.onclick = () => { st.tratVerRod = st.tratVerRod === b.dataset.k ? '' : b.dataset.k; render(); });
  const tge = document.getElementById('fd-trat-guardar-eq');
  if (tge) tge.onclick = () => fdTratGuardarEquiv_();
  const tcs = document.getElementById('fd-trat-conf-sug');
  if (tcs) tcs.onclick = () => { Object.keys(st.tratProdUsados || {}).forEach(k => { const e = st.tratProd[k]; if (e && !e.confirmado && e.producto_id) { e.confirmado = true; e.origen = 'manual'; } }); fdAnalizarTodo_(); render(); };
  document.querySelectorAll('.fd-trat-crear').forEach(b => b.onclick = () => fdTratCrearProducto_(b.dataset.k));
  const tct = document.getElementById('fd-trat-crear-todos');
  if (tct) tct.onclick = () => fdTratCrearTodos_();
  document.querySelectorAll('.fd-trat-in').forEach(x => x.onchange = () => {
    const o = st.tratOpts[x.dataset.id] || (st.tratOpts[x.dataset.id] = {});
    o[x.dataset.k] = x.value;
    if (x.dataset.k === 'contenido') o.contOrigen = 'a mano';
    if (x.dataset.k === 'ccDosis') { const it = st.items.find(y => y.id === x.dataset.id); if (it && it.prodId) (st.ccDosisNuevo = st.ccDosisNuevo || {})[it ? it.prodId : ''] = x.value; }
    fdAnalizarTodo_(); render();
  });
  document.querySelectorAll('.fd-trat-sinusado').forEach(x => x.onclick = () => { const o = st.tratOpts[x.dataset.id] || (st.tratOpts[x.dataset.id] = {}); o.usado = ''; fdAnalizarTodo_(); render(); });
  document.querySelectorAll('.fd-trat-add').forEach(x => x.onchange = () => {
    if (!x.value) return;
    const l = st.tratExtra[x.dataset.ev] || (st.tratExtra[x.dataset.ev] = []);
    if (!l.includes(x.value)) l.push(x.value);
    fdAnalizarTodo_(); render();
  });
}
