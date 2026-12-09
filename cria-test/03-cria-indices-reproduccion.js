

// ══════════════════════════════════════════════════════════════════════
// ÍNDICES DE REPRODUCCIÓN (antes era el "Resumen Cría" del panel)
// ══════════════════════════════════════════════════════════════════════
// ── v289 -- ENTORADAS DESDE SERVICIOS (Crist, 10/11/2026) ──────────────────
// Desde la campaña 2027/2028 las entoradas son la SUMA de la cantidad de los
// Servicios de la campaña (IATF + toros a campo; los repasos se cargan sin
// cantidad). Hasta 2026/2027 sigue todo como antes (entoradas = tactadas).
//  · Preñez IATF  = preñadas del tacto IATF ÷ inseminadas (Servicios IATF)
//  · Preñez final = preñadas del tacto FINAL ÷ entoradas (solo tacto final)
//  · Mientras falten tactos: % sobre las tactadas, con aviso "faltan tactar".
//  · Muertes/ventas después del servicio siguen contando como entoradas.
function entoradasPorServicios_(campanaId) {
  const cs = S.cache.campanas || [];
  const ref = cs.find(x => String(x.nombre || '').trim() === '2027/2028');
  const c = cs.find(x => String(x.campana_id) === String(campanaId));
  return !!(ref && c && ref.fecha_inicio && c.fecha_inicio && String(c.fecha_inicio) >= String(ref.fecha_inicio));
}
// Arma los índices del modo "servicios" a partir de los totales (sirve igual
// para un rodeo, un campo o todo el establecimiento).
function kpisModoServicios_(t) {
  const r1 = n => (n === null || n === undefined || isNaN(n)) ? null : Math.round(n * 10) / 10;
  const baseIatf = t.inseminadas > 0 ? Math.min(t.tactIatf, t.inseminadas) : t.tactIatf;
  const baseFinal = t.entoradas > 0 ? Math.min(t.tactFinal, t.entoradas) : t.tactFinal;
  const prenToro = t.tactFinal > 0 ? Math.max(0, t.prenFinal - t.prenIatf) : 0;
  return {
    rodeo_id: t.rodeo_id || null,
    servicio: {
      modo_servicios: true, entoradas: t.entoradas, inseminadas: t.inseminadas,
      tactadas_final: t.tactFinal, faltan_tactar: Math.max(0, t.entoradas - t.tactFinal), faltan_tactar_iatf: Math.max(0, t.inseminadas - t.tactIatf),
      total_serviciadas: t.entoradas, prenadas_iatf: t.prenIatf, prenadas_toro: prenToro, total_prenadas: t.prenFinal,
      total_tacteadas_iatf: t.tactIatf, total_tacteadas_toro: Math.max(0, t.tactFinal - t.tactIatf), total_tacteadas: t.tactFinal,
      indice_prenez: t.tactFinal > 0 && baseFinal > 0 ? r1(t.prenFinal / baseFinal * 100) : null,
      indice_prenez_iatf: baseIatf > 0 ? r1(t.prenIatf / baseIatf * 100) : null,
      indice_prenez_toro: t.tactFinal > 0 && (t.tactFinal - t.prenIatf) > 0 ? r1(prenToro / (t.tactFinal - t.prenIatf) * 100) : null,
    },
    gestacion: { abortos: t.abortos },
    paricion: { nacidos_vivos: t.nacVivos, nacidos_muertos: t.nacMuertos, vacas_paridas: t.paridas, madres_guacho: t.madresGuacho || 0, base: t.prenFinal, indice_paricion: t.prenFinal > 0 ? r1((t.paridas + t.abortos) / t.prenFinal * 100) : null },
    destete: { total_destetados: t.destetados, mortandad_terneros: t.mort, indice_destete: t.prenFinal > 0 ? r1(t.destetados / t.prenFinal * 100) : null, indice_destete_entorada: t.entoradas > 0 ? r1(t.destetados / t.entoradas * 100) : null },
  };
}

function aggregateKpis_(rodeosArr) {
  // v289 -- modo servicios (campaña 2027/2028 en adelante): se suman los totales y se recalcula
  if (rodeosArr.some(r => r.kpis && r.kpis.servicio && r.kpis.servicio.modo_servicios)) {
    const t = { entoradas: 0, inseminadas: 0, tactIatf: 0, prenIatf: 0, tactFinal: 0, prenFinal: 0, abortos: 0, nacVivos: 0, nacMuertos: 0, paridas: 0, madresGuacho: 0, destetados: 0, mort: 0 };
    rodeosArr.forEach(r => { const k = r.kpis;
      t.entoradas += k.servicio.entoradas || 0; t.inseminadas += k.servicio.inseminadas || 0;
      t.tactIatf += k.servicio.total_tacteadas_iatf || 0; t.prenIatf += k.servicio.prenadas_iatf || 0;
      t.tactFinal += k.servicio.tactadas_final || 0; t.prenFinal += k.servicio.total_prenadas || 0;
      t.abortos += (k.gestacion && k.gestacion.abortos) || 0; t.nacVivos += k.paricion.nacidos_vivos || 0; t.nacMuertos += k.paricion.nacidos_muertos || 0;
      t.paridas += k.paricion.vacas_paridas || 0; t.madresGuacho += k.paricion.madres_guacho || 0;
      t.destetados += k.destete.total_destetados || 0; t.mort += k.destete.mortandad_terneros || 0; });
    return kpisModoServicios_(t);
  }
  let totServ = 0, prenIatf = 0, prenToro = 0, totPren = 0;
  let totTacteadasIatf = 0, totTacteadasToro = 0;
  let nacVivos = 0, nacMuertos = 0, abortos = 0, totDest = 0, mortTerneros = 0, parBase = 0, vacParidas = 0, madGuacho = 0;
  rodeosArr.forEach(r => {
    const k = r.kpis;
    parBase += (k.paricion.base != null ? k.paricion.base : (k.servicio.total_prenadas || 0));
    totServ += k.servicio.total_serviciadas || 0;
    prenIatf += k.servicio.prenadas_iatf || 0;
    prenToro += k.servicio.prenadas_toro || 0;
    totPren += k.servicio.total_prenadas || 0;
    totTacteadasIatf += k.servicio.total_tacteadas_iatf || 0;
    totTacteadasToro += k.servicio.total_tacteadas_toro || 0;
    nacVivos += k.paricion.nacidos_vivos || 0;
    nacMuertos += k.paricion.nacidos_muertos || 0;
    vacParidas += k.paricion.vacas_paridas || 0;
    madGuacho += k.paricion.madres_guacho || 0;
    abortos += k.gestacion.abortos || 0;
    totDest += k.destete.total_destetados || 0;
    mortTerneros += k.destete.mortandad_terneros || 0;
  });
  const totTacteadas = totTacteadasIatf + totTacteadasToro;
  const basePreñez = totServ || totTacteadas; // usar tacteadas si no hay servicios registrados
  return {
    servicio: {
      total_serviciadas: totServ, prenadas_iatf: prenIatf, prenadas_toro: prenToro, total_prenadas: totPren,
      total_tacteadas_iatf: totTacteadasIatf, total_tacteadas_toro: totTacteadasToro,
      total_tacteadas: totTacteadas,
      indice_prenez: basePreñez > 0 ? round1_(totPren / basePreñez * 100) : null,
      indice_prenez_iatf: totTacteadasIatf > 0 ? round1_(prenIatf / totTacteadasIatf * 100) : null,
      indice_prenez_toro: totTacteadasToro > 0 ? round1_(prenToro / totTacteadasToro * 100) : null,
    },
    gestacion: { abortos },
    paricion: { nacidos_vivos: nacVivos, nacidos_muertos: nacMuertos, vacas_paridas: vacParidas, madres_guacho: madGuacho, base: parBase, indice_paricion: parBase > 0 ? round1_((vacParidas + abortos) / parBase * 100) : null },
    destete: { total_destetados: totDest, mortandad_terneros: mortTerneros, indice_destete: parBase > 0 ? round1_(totDest / parBase * 100) : null, indice_destete_entorada: basePreñez > 0 ? round1_(totDest / basePreñez * 100) : null },
  };
}
function round1_(n) { return n === null || n === undefined || isNaN(n) ? null : Math.round(n * 10) / 10; }

// v289 -- Tarjetas para las campañas con entoradas desde Servicios (2027/2028 en adelante)
function buildKpiRowServicios_(k) {
  const sv = k.servicio;
  const aviso = (txt) => `<div class="kpi-sub" style="color:var(--gold-text,#8a6d1f);font-weight:600">⚠ ${txt}</div>`;
  const subFinal = sv.tactadas_final > 0
    ? `${fn(sv.total_prenadas)} de ${fn(sv.tactadas_final)} tactadas (tacto final)` + (sv.faltan_tactar > 0 ? aviso('faltan tactar ' + fn(sv.faltan_tactar) + ' de ' + fn(sv.entoradas) + ' entoradas') : ` · ${fn(sv.entoradas)} entoradas`)
    : `sin tactos finales todavía` + aviso('faltan tactar ' + fn(sv.entoradas) + ' entoradas');
  const subIatf = sv.inseminadas > 0 || sv.total_tacteadas_iatf > 0
    ? `${fn(sv.prenadas_iatf)} de ${fn(sv.total_tacteadas_iatf)} tactadas (tacto IATF)` + (sv.faltan_tactar_iatf > 0 ? aviso('faltan tactar ' + fn(sv.faltan_tactar_iatf) + ' de ' + fn(sv.inseminadas) + ' inseminadas') : ` · ${fn(sv.inseminadas)} inseminadas`)
    : 'sin IATF en la campaña';
  return `<div class="kpi-row">
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⚭</div><div class="kpi-label">Preñez final</div>
      <div class="kpi-value">${pct(sv.indice_prenez)}</div>
      <div class="kpi-sub">${subFinal}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Preñadas del tacto final (IATF + repaso con toro) ÷ vacas entoradas (Servicios)</div>
    </div>
    <div class="kpi-card accent-gold">
      <div class="kpi-icon">◔</div><div class="kpi-label">Preñez IATF</div>
      <div class="kpi-value">${pct(sv.indice_prenez_iatf)}</div>
      <div class="kpi-sub">${subIatf}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Preñadas del tacto IATF ÷ vacas inseminadas (Servicios IATF)</div>
    </div>
    <div class="kpi-card accent-clay">
      <div class="kpi-icon">✦</div><div class="kpi-label">Índice de parición</div>
      <div class="kpi-value">${pct(k.paricion.indice_paricion)}</div>
      <div class="kpi-sub">${fn(k.paricion.vacas_paridas || 0)} paridas + ${fn((k.gestacion && k.gestacion.abortos) || 0)} abortos de ${fn(sv.total_prenadas)} preñadas${sv.tactadas_final ? '' : ' · todavía sin tacto final'}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">(Vacas que parieron — con ternero vivo o muerto — + vacas que abortaron) ÷ vacas preñadas</div>
    </div>
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⊞</div><div class="kpi-label">Destete / vaca preñada</div>
      <div class="kpi-value">${pct(k.destete.indice_destete)}</div>
      <div class="kpi-sub">${fn(k.destete.total_destetados)} destetados de ${fn(sv.total_prenadas)} vacas preñadas${k.destete.total_destetados ? '' : ' · todavía sin destetes'}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Terneros destetados ÷ vacas preñadas</div>
    </div>
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⊞</div><div class="kpi-label">Destete / vaca entorada</div>
      <div class="kpi-value">${pct(k.destete.indice_destete_entorada)}</div>
      <div class="kpi-sub">${fn(k.destete.total_destetados)} destetados de ${fn(sv.entoradas)} vacas entoradas${k.destete.total_destetados ? '' : ' · todavía sin destetes'}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Terneros destetados ÷ vacas entoradas (Servicios)</div>
    </div>
  </div>`;
}

function buildKpiRow(k) {
  if (k && k.servicio && k.servicio.modo_servicios) return buildKpiRowServicios_(k); // v289
  return `<div class="kpi-row">
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⚭</div><div class="kpi-label">Índice de preñez</div>
      <div class="kpi-value">${pct(k.servicio.indice_prenez)}</div>
      <div class="kpi-sub">${fn(k.servicio.total_prenadas)} de ${fn(k.servicio.total_serviciadas||k.servicio.total_tacteadas)} tacteadas</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Preñadas en el tacto ÷ vacas entoradas</div>
    </div>
    <div class="kpi-card accent-gold">
      <div class="kpi-icon">◔</div><div class="kpi-label">Preñez IATF</div>
      <div class="kpi-value">${pct(k.servicio.indice_prenez_iatf)}</div>
      <div class="kpi-sub">${fn(k.servicio.prenadas_iatf)} de ${fn(k.servicio.total_tacteadas_iatf)} vacas (IATF)</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Preñadas con IATF ÷ vacas inseminadas (solo las del IATF, no todas las entoradas)</div>
    </div>
    <div class="kpi-card accent-clay">
      <div class="kpi-icon">✦</div><div class="kpi-label">Índice de parición</div>
      <div class="kpi-value">${pct(k.paricion.indice_paricion)}</div>
      <div class="kpi-sub">${fn(k.paricion.vacas_paridas || 0)} paridas${k.paricion.madres_guacho ? ` (incl. ${fn(k.paricion.madres_guacho)} madres de guacho)` : ''} + ${fn((k.gestacion && k.gestacion.abortos) || 0)} abortos de ${fn(k.paricion.base != null ? k.paricion.base : k.servicio.total_prenadas)} preñadas${(k.paricion.base != null && k.paricion.base !== k.servicio.total_prenadas) ? ` <br>(${fn(k.servicio.total_prenadas)} del tacto ${k.paricion.base > k.servicio.total_prenadas ? '+' : '−'} ${fn(Math.abs(k.paricion.base - k.servicio.total_prenadas))} ${k.paricion.base > k.servicio.total_prenadas ? 'que llegaron de otros rodeos' : 'que pasaron a otros rodeos'})` : ''}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">(Vacas que parieron — con ternero vivo o muerto — + vacas que abortaron) ÷ vacas preñadas</div>
    </div>
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⊞</div><div class="kpi-label">Destete / vaca preñada</div>
      <div class="kpi-value">${pct(k.destete.indice_destete)}</div>
      <div class="kpi-sub">${fn(k.destete.total_destetados)} destetados de ${fn(k.paricion.base != null ? k.paricion.base : k.servicio.total_prenadas)} vacas preñadas${k.destete.total_destetados ? '' : ' · todavía sin destetes'}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Terneros destetados ÷ vacas preñadas</div>
    </div>
    <div class="kpi-card accent-green">
      <div class="kpi-icon">⊞</div><div class="kpi-label">Destete / vaca entorada</div>
      <div class="kpi-value">${pct(k.destete.indice_destete_entorada)}</div>
      <div class="kpi-sub">${fn(k.destete.total_destetados)} destetados de ${fn(k.servicio.total_serviciadas||k.servicio.total_tacteadas)} vacas entoradas${k.destete.total_destetados ? '' : ' · todavía sin destetes'}</div>
      <div class="kpi-sub" style="margin-top:6px;font-style:italic">Terneros destetados ÷ vacas entoradas</div>
    </div>
  </div>`;
}

// ── ÍNDICES REPRODUCTIVOS POR CAMPAÑA ───────────────────────────────────────
// Filtra Tactos/Pariciones/Destetes/Abortos/Mortandad para representar UNA
// campaña puntual — antes estos índices eran siempre "a hoy" (snapshot plano
// del backend, sin ninguna noción de campaña), imposible de comparar una
// campaña contra otra.
//
// Tacto SÍ tiene un campo de campaña propio en la planilla (campana_id,
// desde v21) — se usa directo cuando está cargado (desde que se agregó el
// selector al formulario de "Registrar tacto"). Para Tactos viejos, sin ese
// dato, se ubican por la campaña del SERVICIO vinculado a ese rodeo
// (campanaDeServicioRodeo_) — NO por año calendario del Tacto: se probó esa
// regla y falla con el Tacto IATF, que se hace en diciembre y correspondería
// a la campaña que recién arranca en mayo siguiente, no a la que está en
// curso en diciembre.
function tactoCampanaId_(t) {
  if (t.campana_id) return String(t.campana_id);
  const camp = campanaDeServicioRodeo_(t.rodeo_id, t.fecha);
  return camp ? String(camp.campana_id) : '';
}
function datosReproduccionCampana_(campanaId) {
  return {
    campanaId: String(campanaId),
    servicios: (S.cache.servicios||[]).filter(s => campanaEfectiva_(s.fecha_inicio, s.campana_id) === String(campanaId)),
    tactos: (S.cache.tactos||[]).filter(t => tactoCampanaId_(t) === String(campanaId)),
    pariciones: (S.cache.pariciones||[]).filter(p => campanaEfectiva_(p.fecha, p.campana_id) === String(campanaId)),
    destetes: (S.cache.destetes||[]).filter(d => campanaEfectiva_(d.fecha, d.campana_id) === String(campanaId)),
    abortos: (S.cache.abortos||[]).filter(a => campanaEfectiva_(a.fecha, a.campana_id) === String(campanaId)),
    mortandad: (S.cache.mortandad||[]).filter(m => campanaEfectiva_(m.fecha, m.campana_id) === String(campanaId)),
  };
}

// Réplica exacta, en el frontend, de calcKpisFromData_() del backend (ver
// getKpis()/getDashboard() en Apps Script) — mismo criterio, para que estos
// números por campaña coincidan siempre con la metodología ya usada en el
// snapshot "a hoy" que sigue dando el backend.
// v251: vacas que PARIERON pero su ternero quedó como guacho y ellas salieron a venta ("madre de guacho"): su parto no está en Pariciones
// (el guacho se cargó aparte como saldo inicial), pero son vacas paridas. Solo aplica a la campaña en curso (la cuenta es "a hoy").
function madresGuachoPorRodeoId_() {
  const key = [(S.cache.movimientos||[]).length, (S.cache.tactos||[]).length, (S.cache.pariciones||[]).length, today()].join('|');
  if (S._mgCache && S._mgCache.key === key) return S._mgCache.map;
  const map = {};
  try { (calcularVacasReproductivas_('', today(), evCampanaConPariciones_()).filas || []).forEach(f => { if (f.madresGuacho) map[String(f.rodeoId)] = f.madresGuacho; }); } catch (e) { console.warn('madres de guacho no disponible', e); }
  S._mgCache = { key, map };
  return map;
}
function calcKpisReproduccionJS_(datos, rodeoFiltro) {
  const porRodeo = arr => rodeoFiltro ? arr.filter(x => String(x.rodeo_id) === String(rodeoFiltro)) : arr;
  const sum = (arr, key) => arr.reduce((s, x) => s + (Number(x[key]) || 0), 0);
  const round1 = n => (n === null || n === undefined || isNaN(n)) ? null : Math.round(n * 10) / 10;

  const tactosF = porRodeo(datos.tactos);
  const tactoIatf = tactosF.filter(t => t.tipo_tacto === 'Tacto IATF');
  const tactoFinal = tactosF.filter(t => t.tipo_tacto === 'Tacto final');
  const totalTacteadasIatf = sum(tactoIatf, 'total_tacteadas');
  const prenadasIatf = sum(tactoIatf, 'prenadas');
  const totalTacteadasFinal = sum(tactoFinal, 'total_tacteadas');
  const prenadasFinalTotal = sum(tactoFinal, 'prenadas');
  const prenadasToro = Math.max(0, prenadasFinalTotal - prenadasIatf);
  const totalPrenadas = prenadasFinalTotal > 0 ? prenadasFinalTotal : prenadasIatf;
  const totalServiciadas = totalTacteadasFinal > 0 ? totalTacteadasFinal : totalTacteadasIatf;
  const pariF = porRodeo(datos.pariciones);
  const nacidosVivos = sum(pariF, 'nacidos_vivos');
  const nacidosMuertos = sum(pariF, 'nacidos_muertos');
  const _act = campanaActivaGet_();
  let madresGuacho = 0;
  if (_act && String(datos.campanaId) === String(_act.campana_id)) {
    const _mg = madresGuachoPorRodeoId_();
    madresGuacho = rodeoFiltro ? (_mg[String(rodeoFiltro)] || 0) : Object.values(_mg).reduce((a, b) => a + b, 0);
  }
  const vacasParidas = Math.max(0, nacidosVivos + nacidosMuertos - Math.floor(sum(pariF, 'mellizos'))) + madresGuacho; // 1 vaca con mellizos = 1 parto; + madres de guacho
  const destF = porRodeo(datos.destetes);
  const totalDestetados = sum(destF, 'total');
  const abortosF = porRodeo(datos.abortos).length;
  const mortF = sum(porRodeo(datos.mortandad), 'cantidad');
  const indicePrenez = totalServiciadas > 0 ? (totalPrenadas / totalServiciadas * 100) : null;
  const indicePrenezIatf = totalTacteadasIatf > 0 ? (prenadasIatf / totalTacteadasIatf * 100) : null;
  const indicePrenezToro = (totalTacteadasFinal - totalTacteadasIatf) > 0
    ? (prenadasToro / Math.max(1, totalTacteadasFinal - prenadasIatf) * 100) : null;
  // v250: Índice de parición = vacas que ya resolvieron su preñez (parieron — con ternero vivo o muerto — o abortaron) / vacas preñadas
  const indiceParicion = totalPrenadas > 0 ? ((vacasParidas + abortosF) / totalPrenadas * 100) : null;
  // v253: destete sobre vaca PREÑADA y sobre vaca ENTORADA (ya no sobre nacidos vivos)
  const indiceDestete = totalPrenadas > 0 ? (totalDestetados / totalPrenadas * 100) : null;
  const indiceDesteteEntorada = totalServiciadas > 0 ? (totalDestetados / totalServiciadas * 100) : null;
  // v289 -- desde 2027/2028: entoradas e inseminadas salen de los Servicios; preñez final solo del tacto final
  if (entoradasPorServicios_(datos.campanaId)) {
    const servF = porRodeo(datos.servicios || []);
    return kpisModoServicios_({ rodeo_id: rodeoFiltro,
      entoradas: sum(servF, 'cantidad'), inseminadas: sum(servF.filter(x => x.tipo === 'IATF'), 'cantidad'),
      tactIatf: totalTacteadasIatf, prenIatf: prenadasIatf, tactFinal: totalTacteadasFinal, prenFinal: prenadasFinalTotal,
      abortos: abortosF, nacVivos: nacidosVivos + madresGuacho, nacMuertos: nacidosMuertos, paridas: vacasParidas, madresGuacho,
      destetados: totalDestetados, mort: mortF });
  }
  return {
    rodeo_id: rodeoFiltro,
    servicio: { total_serviciadas: totalServiciadas, prenadas_iatf: prenadasIatf, prenadas_toro: prenadasToro, total_prenadas: totalPrenadas, total_tacteadas_iatf: totalTacteadasIatf, total_tacteadas_toro: Math.max(0, totalTacteadasFinal - totalTacteadasIatf), indice_prenez: round1(indicePrenez), indice_prenez_iatf: round1(indicePrenezIatf), indice_prenez_toro: round1(indicePrenezToro) },
    gestacion: { abortos: abortosF },
    paricion: { nacidos_vivos: nacidosVivos + madresGuacho, nacidos_muertos: nacidosMuertos, vacas_paridas: vacasParidas, madres_guacho: madresGuacho, indice_paricion: round1(indiceParicion) },
    destete: { total_destetados: totalDestetados, mortandad_terneros: mortF, indice_destete: round1(indiceDestete), indice_destete_entorada: round1(indiceDesteteEntorada) },
  };
}

// v254: cuadros de cuentas que explican los índices (misma cuenta que el Excel de Pérdidas reproductivas). Solo campaña en curso ("a hoy").
function buildEscalerasIR_(filas) {
  const F = (filas || []).filter(f => !f.sinTactoFinal);
  if (!F.length) return '';
  const sum = (fn_) => F.reduce((a, f) => a + (Number(fn_(f)) || 0), 0);
  const desc = sum(f => (f.salidasExternas && f.salidasExternas.cabezas) || 0);
  const mg = sum(f => Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0));
  const base = sum(f => f.prenadasAjustadas) + desc;
  const paridas = sum(f => f.yaParieron) + mg;
  const abortos = sum(f => f.abortos);
  const faltan = sum(f => f.pendientesAjustado);
  const muertas = sum(f => f.muertas);
  const sinTernero = desc - mg;
  const ctl1 = base - paridas - abortos - faltan - muertas - sinTernero;
  const mell = sum(f => f.mellizos);
  const nacTot = paridas + mell;
  const nacMuertos = sum(f => f.nacidosMuertos);
  const nacVivos = nacTot - nacMuertos;
  const muertosPost = sum(f => f.ternerosMuertosPostParto);
  const alPieCuenta = nacVivos - muertosPost;
  const alPieStock = sum(f => f.ternerosAlPie) + mg;
  const ctl2 = alPieCuenta - alPieStock;
  const fila = (lbl, val, op, strong, nota) => `<tr${strong ? ' style="font-weight:700;background:var(--bg2)"' : ''}><td style="padding:4px 8px;white-space:nowrap">${op || ''}</td><td style="padding:4px 8px">${lbl}${nota ? `<div style="font-size:11px;font-weight:400;color:var(--text3)">${nota}</div>` : ''}</td><td style="padding:4px 8px;text-align:right">${fn(val)}</td></tr>`;
  const ctl = (v, txt) => `<div style="font-size:11px;margin-top:6px;color:${v === 0 ? 'var(--text3)' : 'var(--red)'}">${txt}: ${v === 0 ? '0 ✓' : fn(v) + ' ⚠ revisar'}</div>`;
  return `<div class="panel" style="margin-top:12px"><div class="panel-title">🧮 Las cuentas detrás de los índices <span style="font-size:11px;font-weight:400;color:var(--text3)">(a hoy)</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px">
      <div><div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:4px">1) ¿Qué pasó con las ${fn(base)} vacas preñadas?</div>
        <table style="width:100%;font-size:13px;border-collapse:collapse">
          ${fila('Vacas preñadas (tacto, ajustadas por movimientos entre rodeos)', base, '', true)}
          ${fila('Vacas paridas', paridas, '−', false, mg ? `incluye ${fn(mg)} madres de guacho (parieron y se vendieron)` : '')}
          ${fila('Abortaron', abortos, '−')}
          ${fila('Faltan parir', faltan, '−')}
          ${fila('Murieron', muertas, '−')}
          ${fila('Salieron sin ternero (venta / descarte / sanidad / posible aborto)', sinTernero, '−')}
        </table>${ctl(ctl1, 'Diferencia sin explicar')}
        <div style="font-size:11px;color:var(--text3);margin-top:4px">Índice de parición = (paridas + abortos) ÷ preñadas = (${fn(paridas)} + ${fn(abortos)}) ÷ ${fn(base)}</div></div>
      <div><div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:4px">2) De las ${fn(paridas)} vacas paridas a los terneros al pie</div>
        <table style="width:100%;font-size:13px;border-collapse:collapse">
          ${fila('Vacas paridas', paridas, '', true)}
          ${fila('Mellizos (cada vaca tuvo un ternero más)', mell, '+')}
          ${fila('Terneros nacidos', nacTot, '=', true)}
          ${fila('Nacidos muertos', nacMuertos, '−')}
          ${fila('Murieron después de nacer', muertosPost, '−')}
          ${fila('Terneros al pie (según la cuenta)', alPieCuenta, '=', true)}
          ${fila('Terneros al pie según stock (incluye guachos)', alPieStock, '')}
        </table>${ctl(ctl2, 'Diferencia cuenta − stock')}</div>
    </div></div>`;
}
// v301 -- Escalera compacta para el Dashboard de Cría: de las vacas paridas a los
// terneros al pie. MISMA cuenta que el punto 2 de buildEscalerasIR_ (Índices).
function buildEscaleraTernerosDash_(filas) {
  // v302 -- dos cuentas lado a lado (Crist, 05/12/2026): qué pasó con las
  // preñadas (paridas, abortadas, muertas, salidas, faltan parir) y de las
  // paridas a los terneros al pie. MISMAS cuentas que buildEscalerasIR_ (Índices).
  const F = (filas || []).filter(f => !f.sinTactoFinal);
  if (!F.length) return '';
  const sum = (fn_) => F.reduce((a, f) => a + (Number(fn_(f)) || 0), 0);
  const desc = sum(f => (f.salidasExternas && f.salidasExternas.cabezas) || 0);
  const mg = sum(f => Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0));
  const base = sum(f => f.prenadasAjustadas) + desc;
  const paridas = sum(f => f.yaParieron) + mg;
  const abortos = sum(f => f.abortos);
  const faltan = sum(f => f.pendientesAjustado);
  const muertas = sum(f => f.muertas);
  const sinTernero = desc - mg;
  const dif1 = base - paridas - abortos - faltan - muertas - sinTernero;
  const mell = sum(f => f.mellizos);
  const nacTot = paridas + mell;
  const nacMuertos = sum(f => f.nacidosMuertos);
  const muertosPost = sum(f => f.ternerosMuertosPostParto);
  const alPieCuenta = nacTot - nacMuertos - muertosPost;
  const alPieStock = sum(f => f.ternerosAlPie) + mg;
  const dif2 = alPieCuenta - alPieStock;
  const fila = (op, lbl, val, strong) => `<tr${strong ? ' style="font-weight:700;background:var(--bg2)"' : ''}><td style="padding:3px 8px;width:18px">${op}</td><td style="padding:3px 8px">${lbl}</td><td style="padding:3px 8px;text-align:right">${fn(val)}</td></tr>`;
  const ctl = (v, txt) => `<div style="font-size:11px;margin-top:4px;color:${v === 0 ? 'var(--text3)' : 'var(--red)'}">${txt}: ${v === 0 ? '0 ✓' : fn(v) + ' ⚠ revisar en Estado de Vientres'}</div>`;
  return `<div style="border-top:1px dashed var(--border);margin-top:14px;padding-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px">
    <div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:4px">🐮 ¿Qué pasó con las ${fn(base)} vacas preñadas?</div>
      <table style="width:100%;font-size:13px;border-collapse:collapse">
        ${fila('', 'Vacas preñadas', base, true)}
        ${fila('−', 'Parieron' + (mg ? ' (incl. ' + fn(mg) + ' madres de guacho)' : ''), paridas)}
        ${fila('−', 'Abortaron', abortos)}
        ${fila('−', 'Murieron', muertas)}
        ${fila('−', 'Salieron sin parir (venta / descarte / sanidad)', sinTernero)}
        ${fila('−', 'Faltan parir', faltan)}
      </table>${ctl(dif1, 'Diferencia sin explicar')}
    </div>
    <div>
      <div style="font-size:12px;font-weight:700;color:var(--text2);margin-bottom:4px">🐣 De las ${fn(paridas)} vacas paridas a los terneros al pie</div>
      <table style="width:100%;font-size:13px;border-collapse:collapse">
        ${fila('', 'Vacas paridas', paridas, true)}
        ${fila('+', 'Mellizos (un ternero más por vaca)', mell)}
        ${fila('−', 'Nacidos muertos', nacMuertos)}
        ${fila('−', 'Murieron después de nacer', muertosPost)}
        ${fila('=', 'Terneros al pie (según la cuenta)', alPieCuenta, true)}
        ${fila('', 'Terneros al pie según stock (incluye ' + fn(mg) + ' guachos)', alPieStock)}
      </table>${ctl(dif2, 'Diferencia cuenta − stock')}
    </div>
  </div>`;
}
// v302 -- fila con las CANTIDADES detrás de los índices (Crist: "no hay un KPI con las entoradas")
function buildCantidadesIR302_(g, campId) {
  const sv = (g && g.servicio) || {};
  const modo = !!sv.modo_servicios;
  const servC = (S.cache.servicios || []).filter(x => campanaEfectiva_(x.fecha_inicio, x.campana_id) === String(campId));
  const rodeosServ = new Set(servC.filter(x => Number(x.cantidad) > 0 || x.tipo === 'IATF').map(x => String(x.rodeo_id)));
  const rodeosVacas = rodeosCriaActivos().filter(r => normAct_(r.actividad) === 'cria').filter(r => (S.stock || []).some(st => String(st.rodeo_id) === String(r.rodeo_id) && Number(st.stock) > 0));
  const sinServ = rodeosVacas.filter(r => !rodeosServ.has(String(r.rodeo_id)));
  const ent = modo ? sv.entoradas : (sv.total_serviciadas || 0);
  const ins = modo ? sv.inseminadas : (sv.total_tacteadas_iatf || 0);
  const tacF = modo ? (sv.tactadas_final || 0) : (sv.total_serviciadas || 0);
  const tacI = sv.total_tacteadas_iatf || 0;
  const pren = modo ? (sv.tactadas_final ? sv.total_prenadas : (sv.prenadas_iatf || 0)) : (sv.total_prenadas || 0);
  const card = (lbl, val, sub) => `<div class="kpi"><div class="kpi-label">${lbl}</div><div class="kpi-val">${fn(val || 0)}</div>${sub ? `<div style="font-size:11px;color:var(--text3);margin-top:2px">${sub}</div>` : ''}</div>`;
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px">
    ${card('Vacas entoradas', ent, modo ? 'suma de los Servicios · ' + rodeosServ.size + ' rodeo' + (rodeosServ.size === 1 ? '' : 's') + (sinServ.length ? ` · <span style="color:var(--clay-text)">sin servicio: ${sinServ.map(r => r.nombre).join(', ')}</span>` : '') : 'tactadas (campaña anterior a los Servicios)')}
    ${card('Inseminadas (IATF)', ins, modo ? 'Servicios IATF' : 'tactadas en el tacto IATF')}
    ${card('Tactadas', modo ? (tacF || tacI) : tacF, modo ? (tacF ? 'tacto final' : (tacI ? 'solo tacto IATF por ahora' : 'todavía sin tactos')) : 'tacto final')}
    ${card('Vacas preñadas', pren, modo && !sv.tactadas_final ? 'solo IATF — falta el tacto final' : 'del tacto')}
  </div>`;
}
function buildIndicesReproduccion() {
  if (!S.cache.tactos || !S.cache.pariciones || !S.cache.destetes || !S.cache.abortos || !S.cache.mortandad || !S.cache.servicios || !S.cache.campanas) {
    return '<div class="loader"><div class="spinner"></div>Calculando índices reproductivos…</div>';
  }

  // Mismo selector de Campaña que ya usa el Dashboard de Cría (S._dashCampana
  // compartido) — cambiás la campaña en una pantalla y queda igual en la otra.
  const campanasCatIR = (S.cache.campanas||[]).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  const campanaActivaIR = campanasCatIR.find(c => c.activa===true || String(c.activa).toUpperCase()==='TRUE');
  const campSelecIR = S._dashCampana || (campanaActivaIR ? campanaActivaIR.campana_id : (campanasCatIR[0]?.campana_id || ''));

  const datosCampIR = datosReproduccionCampana_(campSelecIR);
  const g = calcKpisReproduccionJS_(datosCampIR, null);

  // Mismo filtro que ya usa getDashboard() en el backend: solo rodeos de
  // vientre (vaca/vaquillona) que tuvieron alguna actividad reproductiva —
  // acá, alguna actividad DENTRO de la campaña elegida.
  const rodeosAllIR = (S.catalogs && S.catalogs.rodeos) || [];
  const idsConActividadIR = new Set();
  // v254: la mortandad NO hace aparecer un rodeo (la muerte de una vaquillona de recría no es actividad reproductiva)
  ['servicios','tactos','pariciones','destetes','abortos'].forEach(k => {
    datosCampIR[k].forEach(x => idsConActividadIR.add(String(x.rodeo_id)));
  });
  const rodeosList = rodeosAllIR
    .filter(r => (r.categoria === 'vaca' || r.categoria === 'vaquillona') && idsConActividadIR.has(String(r.rodeo_id)))
    .map(r => ({ rodeo: r, kpis: calcKpisReproduccionJS_(datosCampIR, r.rodeo_id) }));
  // v248: el índice de parición por rodeo usaba las preñadas del TACTO de ese rodeo, pero los partos se cargan en el rodeo
  // donde está la vaca al parir. Si se movieron vacas preñadas de un rodeo a otro (ej. 100 de Vacas 2023 a Vacas Rodeo 3)
  // el rodeo que las recibió mostraba más partos que preñadas (136%). Se usa la base real del rodeo: preñadas del tacto
  // ± movimientos entre rodeos de vacas (las que se vendieron después siguen en la base, igual que en el Excel).
  // Solo para la campaña en curso (la cuenta de Estado de Vientres es "a hoy").
  const esCampActivaIR = !!(campanaActivaIR && String(campSelecIR) === String(campanaActivaIR.campana_id));
  let filasIR = [];
  if (esCampActivaIR) {
    try {
      filasIR = calcularVacasReproductivas_('', today(), campSelecIR).filas || [];
      rodeosList.forEach(x => {
        const f = filasIR.find(ff => ff.nombre === x.rodeo.nombre && String(ff.campoId) === String(x.rodeo.campo_id));
        if (!f || f.sinTactoFinal) return;
        const base = (f.prenadasAjustadas || 0) + ((f.salidasExternas && f.salidasExternas.cabezas) || 0);
        if (base > 0) {
          x.kpis.paricion.base = base;
          x.kpis.paricion.indice_paricion = round1_(((x.kpis.paricion.vacas_paridas || 0) + ((x.kpis.gestacion && x.kpis.gestacion.abortos) || 0)) / base * 100);
          x.kpis.destete.indice_destete = round1_((x.kpis.destete.total_destetados || 0) / base * 100);
        }
      });
    } catch (e) { console.warn('Base de parición ajustada no disponible', e); }
    // v254: rodeos que hoy están en cero (se movió o vendió todo, ej. Vacas 2022): no se listan en chips ni tabla, pero siguen sumando en los totales
    try {
      const stockHoyIR = stockPorRodeoACorte_(today());
      rodeosList.forEach(x => { x.vacio = (stockHoyIR[String(x.rodeo.rodeo_id)] || 0) <= 0; });
    } catch (e) { console.warn('Stock por rodeo no disponible', e); }
  }

  const campos     = (S.catalogs && S.catalogs.campos) || [];
  const criaTabs2 = [
    { k: 'dashboard',            icon: '◈',  label: 'Dashboard' },
    { k: 'dashboard_costos',     icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'servicios',            icon: '⚭',  label: 'Servicios' },
    { k: 'tactos',               icon: '◔',  label: 'Tactos' },
    { k: 'abortos',              icon: '⊘',  label: 'Abortos' },
    { k: 'pariciones',           icon: '✦',  label: 'Pariciones' },
    { k: 'destetes',             icon: '⊞',  label: 'Destetes' },
  ];
  let h = `<div class="page-header">
    <div class="page-title">Cría</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      ${criaTabs2.map(t => `<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}
    </div>
    <div style="margin-top:10px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
        <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:140px"
          onchange="S._dashCampana=this.value;render()">
          ${campanasCatIR.map(c=>`<option value="${c.campana_id}" ${String(c.campana_id)===String(campSelecIR)?'selected':''}>${c.nombre}${campEsActivaNombre314_(c.nombre)?' (activa)':''}</option>`).join('')}
        </select>
      </div>
      <button class="btn btn-primary" onclick="exportarIndicesReproduccionExcel_()" style="font-size:13px">
        📊 Exportar Reproducción por Rodeo (.xlsx)
      </button>
    </div>
    <div style="font-size:11px;color:var(--text3);margin-top:6px">Los índices de Tacto (Preñez general/IATF/toro) usan la campaña cargada en cada Tacto; los viejos sin ese dato se ubican por la campaña del Servicio vinculado. Parición, Destete, Abortos y Mortandad usan su campaña real cargada.</div>
  </div>`;

  h += '<div class="section-label">Establecimiento — índices generales</div>';
  h += buildCantidadesIR302_(g, campSelecIR); // v302
  h += buildKpiRow(g);
  h += esCampActivaIR ? buildEscalerasIR_(filasIR) : '<div style="font-size:11px;color:var(--text3);margin:-8px 0 12px">Las cuentas detrás de los índices se muestran solo para la campaña en curso.</div>';

  h += '<div class="section-label">Filtrar por campo</div>';
  h += '<div class="rodeo-strip">';
  h += `<div class="rodeo-chip ${!S.selectedCampoId ? 'active' : ''}" data-campo=""><div class="rc-name">Todos los campos</div></div>`;
  campos.forEach(c => {
    h += `<div class="rodeo-chip ${String(S.selectedCampoId) === String(c.campo_id) ? 'active' : ''}" data-campo="${c.campo_id}"><div class="rc-name">${c.nombre}</div></div>`;
  });
  h += '</div>';

  const rodeosFiltrados = (S.selectedCampoId
    ? rodeosList.filter(r => String(r.rodeo.campo_id) === String(S.selectedCampoId))
    : rodeosList
  ).slice().sort((a, b) => {
    const cmp = campoNombre(a.rodeo.campo_id).localeCompare(campoNombre(b.rodeo.campo_id), 'es', { sensitivity: 'base' });
    return cmp !== 0 ? cmp : a.rodeo.nombre.localeCompare(b.rodeo.nombre, 'es', { sensitivity: 'base' });
  });

  const rodeosVisibles = rodeosFiltrados.filter(r => !r.vacio);
  if (S.selectedCampoId) {
    const campoSel = campos.find(c => String(c.campo_id) === String(S.selectedCampoId));
    h += `<div class="panel"><div class="panel-title">${campoSel ? campoSel.nombre : ''} <span class="pill pill-gray">${rodeosVisibles.length} rodeo${rodeosVisibles.length===1?'':'s'}</span></div>${buildKpiRow(aggregateKpis_(rodeosFiltrados))}</div>`;
    if (esCampActivaIR) h += buildEscalerasIR_(filasIR.filter(f => String(f.campoId) === String(S.selectedCampoId)));
  }

  h += '<div class="section-label">Por rodeo</div>';
  h += '<div class="rodeo-strip">';
  h += `<div class="rodeo-chip ${!S.selectedRodeoId ? 'active' : ''}" data-rodeo=""><div class="rc-name">Todos</div><div class="rc-meta">vista general</div></div>`;
  rodeosVisibles.forEach(r => {
    h += `<div class="rodeo-chip ${String(S.selectedRodeoId) === String(r.rodeo.rodeo_id) ? 'active' : ''}" data-rodeo="${r.rodeo.rodeo_id}"><div class="rc-name">${r.rodeo.nombre}</div><div class="rc-meta">${campoNombre(r.rodeo.campo_id)}</div></div>`;
  });
  h += '</div>';

  if (S.selectedRodeoId) {
    const sel = rodeosFiltrados.find(r => String(r.rodeo.rodeo_id) === String(S.selectedRodeoId));
    if (sel) h += `<div class="panel"><div class="panel-title">${sel.rodeo.nombre} <span class="pill pill-gray">${campoNombre(sel.rodeo.campo_id)}</span></div>${buildKpiRow(sel.kpis)}</div>` + (esCampActivaIR ? buildEscalerasIR_(filasIR.filter(f => String(f.rodeoId) === String(S.selectedRodeoId))) : '');
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr>
      <th>Rodeo</th><th>Campo</th>
      <th class="tc">Entoradas</th><th class="tc">Inseminadas</th><th class="tc">Preñadas IATF</th><th class="tc">% Preñez IATF</th>
      <th class="tc">Preñez final</th><th class="tc">% Preñez final</th>
      <th class="tc">Paridas</th><th class="tc">Abortos</th><th class="tc" title="Vacas que no parieron: preñadas − paridas (incluye abortos, vacas muertas y las que salieron sin parir)">Pérdidas</th><th class="tc">% Parición</th>
      <th class="tc">Destetados</th><th class="tc">% Destete s/preñez</th><th class="tc">% Destete s/entoradas</th>
    </tr></thead><tbody>`;
    // v308 -- columnas pedidas por Crist (05/12/2026). Pérdidas = vacas que no parieron (preñadas − paridas).
    const _filaK = (nombre, campoTxt, k, estilo) => {
      const sv = k.servicio, pa = k.paricion, de = k.destete;
      const base = pa.base != null ? pa.base : sv.total_prenadas;
      const paridas = pa.vacas_paridas || 0;
      return `<tr style="${estilo}">
        <td><strong>${nombre}</strong></td><td>${campoTxt}</td>
        <td class="tc"><strong>${fn(sv.modo_servicios ? (sv.entoradas || 0) : (sv.total_serviciadas || 0))}</strong></td>
        <td class="tc">${fn(sv.modo_servicios ? (sv.inseminadas || 0) : (sv.total_tacteadas_iatf || 0))}</td>
        <td class="tc" style="color:var(--green-text)"><strong>${fn(sv.prenadas_iatf || 0)}</strong></td>
        <td class="tc">${sv.total_tacteadas_iatf ? pct(sv.indice_prenez_iatf) : '—'}</td>
        <td class="tc"><strong>${base ? fn(base) : '—'}</strong></td>
        <td class="tc">${pct(sv.indice_prenez)}</td>
        <td class="tc">${fn(paridas)}</td>
        <td class="tc">${fn((k.gestacion && k.gestacion.abortos) || 0)}</td>
        <td class="tc" style="color:var(--clay-text)">${base ? fn(Math.max(0, base - paridas)) : '—'}</td>
        <td class="tc">${pct(pa.indice_paricion)}</td>
        <td class="tc">${fn(de.total_destetados || 0)}</td>
        <td class="tc">${de.total_destetados ? pct(de.indice_destete) : '—'}</td>
        <td class="tc">${de.total_destetados ? pct(de.indice_destete_entorada) : '—'}</td></tr>`;
    };
    rodeosVisibles.forEach(r => { h += _filaK(r.rodeo.nombre, campoNombre(r.rodeo.campo_id), r.kpis, ''); });
    const _ocultos = rodeosFiltrados.filter(r => r.vacio);
    // v306 -- texto corto en la fila (el largo corría toda la tabla); la aclaración va abajo
    if (_ocultos.length) h += _filaK('Sin animales hoy: ' + _ocultos.map(r => r.rodeo.nombre).join(', ') + ' *', '—', aggregateKpis_(_ocultos), 'color:var(--text3);font-style:italic');
    if (rodeosFiltrados.length) h += _filaK('TOTAL', S.selectedCampoId ? campoNombre(S.selectedCampoId) : 'Todos los campos', aggregateKpis_(rodeosFiltrados), 'font-weight:700;background:var(--bg2)');
    h += '</tbody></table></div>';
    if (_ocultos.length) h += `<div class="helper-text" style="margin-top:6px">* Rodeos sin animales hoy: sus preñadas se movieron a otros rodeos, o salieron sin parir (ver "Salieron sin ternero" en el cuadro de cuentas).</div>`;
  }
  return h;
}

function attachIndicesReproduccionEvents() {
  document.querySelectorAll('[data-campo]').forEach(el => el.onclick = () => {
    S.selectedCampoId = el.dataset.campo || null;
    S.selectedRodeoId = null;
    render();
  });
  document.querySelectorAll('[data-rodeo]').forEach(el => el.onclick = () => {
    S.selectedRodeoId = el.dataset.rodeo || null;
    render();
  });
}
