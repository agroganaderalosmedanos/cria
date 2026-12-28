
function buildEstadoVientres() {
  // Mismo panel "Vacas — resumen de la campaña" que antes vivía al final del
  // Dashboard — se separó a su propia pestaña porque es información de manejo
  // reproductivo (cuántas vacas faltan parir), no económica, y hacía el
  // Dashboard más difícil de leer. Reutiliza S._dashCampo/S._corteCria (mismo
  // filtro de Campo y misma fecha de corte que el Dashboard) para que ambas
  // pantallas queden consistentes entre sí.
  const _criaTabs = [
    { k: 'dashboard',            icon: '◈',  label: 'Dashboard' },
    { k: 'dashboard_costos',     icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres',      icon: '🐮', label: 'Estado de Vientres' },
    { k: 'servicios',            icon: '⚭',  label: 'Servicios' },
    { k: 'tactos',               icon: '◔',  label: 'Tactos' },
    { k: 'abortos',              icon: '⊘',  label: 'Abortos' },
    { k: 'pariciones',           icon: '✦',  label: 'Pariciones' },
    { k: 'destetes',             icon: '⊞',  label: 'Destetes' },
  ];
  let h = `<div class="page-header">
    <div class="page-title">Cría</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      ${_criaTabs.map(t => `<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}
    </div>
  </div>`;

  if (!S.cache.movimientos || !S.cache.ventas || !S.cache.tactos || !S.cache.pariciones || !S.cache.mortandad || !S.cache.abortos) {
    return h + '<div class="loader"><div class="spinner"></div>Cargando datos reproductivos…</div>';
  }

  const campos = (S.catalogs && S.catalogs.campos) || [];
  const corteCria = S._corteCria || today();
  const campSelecField = S._dashCampo || '';

  h += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campo:</label>
      <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:160px"
        onchange="S._dashCampo=this.value;render()">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}" ${String(c.campo_id)===String(campSelecField)?'selected':''}>${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Fecha de corte:</label>
      <input type="date" value="${corteCria}" style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"
        onchange="S._corteCria=this.value;render()">
      ${corteCria!==today()?`<button class="btn btn-ghost btn-sm" onclick="S._corteCria=null;render()" title="Volver a hoy">↺ Hoy</button>`:''}
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <label style="font-size:13px;font-weight:600;white-space:nowrap">Campaña:</label>
      <select style="font-size:13px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-width:130px"
        onchange="S._evCamp=this.value;render()">
        ${(S.cache.campanas||[]).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||''))).map(c=>`<option value="${c.campana_id}" ${String(c.campana_id)===String(S._evCamp || evCampanaDefault_())?'selected':''}>${c.nombre}</option>`).join('')}
      </select>
    </div>
    <button class="btn btn-secondary btn-sm" onclick="exportarAuditoriaReproductivaExcel_()" title="Descarga un Excel con el estado de vientres de la campaña elegida: recuento físico (para completar a mano en el campo) y reconciliación reproductiva por rodeo">📊 Exportar Estado de Vientres a Excel</button>
  </div>`;

  // ── KPIs de vacas — consolidado de rodeos de vaca/vaquillona ENTORADOS
  // (con Servicio registrado; respeta el filtro de campo de arriba). Usa
  // calcularVacasReproductivas_, la misma función que usa el Excel de
  // auditoría reproductiva — así los dos SIEMPRE dan el mismo número.
  const evCampSel = S._evCamp || evCampanaDefault_();
  const { filas: filasVacaAuditoria, totales: totVaca } = calcularVacasReproductivas_(campSelecField, corteCria, evCampSel);
  if (!totVaca) {
    h += `<div class="empty-state"><span class="ico">🐮</span><div class="msg">No hay rodeos de vaca/vaquillona con Servicio registrado.</div></div>`;
    return h;
  }
  const kpiPrenadas = totVaca.prenadas, kpiParidas = totVaca.paridas, kpiAbortadas = totVaca.abortadas,
        kpiMuertas = totVaca.muertas, kpiPendientes = totVaca.pendientes, kpiNacidosVivos = totVaca.nacidosVivos,
        rodeosSinTactoFinalKpi = totVaca.rodeosSinTactoFinal, rodeosExcluidosKpi = totVaca.rodeosExcluidos,
        kpiTerneroProyectado = totVaca.terneroProyectado, kpiDescartadas = totVaca.descartadas,
        kpiTernerosAlPie = totVaca.ternerosAlPie, kpiTernerosMuertosPostParto = totVaca.ternerosMuertosPostParto,
        kpiNacidosMuertos = totVaca.nacidosMuertos, kpiMellizos = totVaca.mellizos || 0,
        kpiMg = Math.min(totVaca.madresGuacho || 0, totVaca.descartadas || 0);
  const kpiParidasTot = kpiParidas + kpiMg, kpiDescartadasNeto = kpiDescartadas - kpiMg,
        kpiTernerosParidos = kpiParidasTot + (totVaca.mellizos || 0);
  h += `<div class="panel"><div class="panel-title">🐮 Vacas — resumen de la campaña</div>`;
  h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">
    <div class="kpi"><div class="kpi-label">Preñadas (tacto, ajustado por movimientos entre rodeos)</div><div class="kpi-val">${fn(kpiPrenadas + kpiDescartadas)}</div></div>
    <div class="kpi"><div class="kpi-label">Paridas${kpiMg ? ` <span style="font-weight:400">(incl. ${fn(kpiMg)} madres de guacho)</span>` : ''}</div><div class="kpi-val kpi-pos">${fn(kpiParidasTot)}</div></div>
    <div class="kpi"><div class="kpi-label">Abortadas</div><div class="kpi-val" style="color:var(--clay-text)">${fn(kpiAbortadas)}</div></div>
    <div class="kpi"><div class="kpi-label">Trasladadas (sanidad/venta, sin contar abortos)</div><div class="kpi-val" style="color:var(--text2)">${fn(kpiDescartadasNeto)}</div></div>
    <div class="kpi"><div class="kpi-label">Muertas</div><div class="kpi-val kpi-neg">${fn(kpiMuertas)}</div></div>
    <div class="kpi"><div class="kpi-label">Pendientes de parir</div><div class="kpi-val" style="color:var(--gold-text)">${fn(kpiPendientes)}</div></div>
  </div>
  <div style="font-size:12px;font-weight:700;color:var(--text2);margin-top:18px;margin-bottom:2px">¿Cómo se componen los ${fn(kpiTernerosParidos)} terneros nacidos?${kpiMellizos>0?` <span style="font-weight:400;color:var(--text3)">(${fn(kpiParidasTot)} vacas paridas + ${fn(kpiMellizos)} con mellizos)</span>`:''}</div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:8px">
    <div class="kpi"><div class="kpi-label">Terneros al pie</div><div class="kpi-val kpi-pos">${fn(kpiTernerosAlPie)}</div></div>
    <div class="kpi"><div class="kpi-label">Terneros muertos (post-parto)</div><div class="kpi-val kpi-neg">${fn(kpiTernerosMuertosPostParto)}<span style="font-size:13px;font-weight:600;color:var(--text3)"> (${kpiTernerosParidos>0?fn(kpiTernerosMuertosPostParto/kpiTernerosParidos*100,1):'—'}%)</span></div></div>
    <div class="kpi"><div class="kpi-label">Nacidos muertos</div><div class="kpi-val kpi-neg">${fn(kpiNacidosMuertos)}<span style="font-size:13px;font-weight:600;color:var(--text3)"> (${kpiTernerosParidos>0?fn(kpiNacidosMuertos/kpiTernerosParidos*100,1):'—'}%)</span></div></div>
    ${kpiMg ? `<div class="kpi"><div class="kpi-label">Terneros guacho (madres vendidas)</div><div class="kpi-val kpi-pos">${fn(kpiMg)}</div></div>` : ''}
  </div>
  <div style="font-size:11px;color:var(--text3);margin-top:6px">Porcentaje sobre el total de terneros nacidos (${fn(kpiTernerosParidos)}; una vaca con mellizos aporta 2). Terneros al pie + Terneros muertos + Nacidos muertos + Guachos = Terneros nacidos, si no hay algún caso sin cargar bien (ver detalle ⚠ en las tarjetas de abajo).</div>`;
  // Proyección: cuántos terneros VIVOS se pueden llegar a tener en total al
  // cierre de la parición — lo que ya nació vivo, más una estimación de lo
  // que falta (asumiendo ~1 cría viva por vaca pendiente, mismo criterio que
  // ya usa el resto del sistema — no contempla mellizos ni una tasa distinta
  // de nacidos muertos para los partos que todavía faltan).
  h += `<div style="margin-top:14px;padding:14px 16px;background:var(--green-bg);border-radius:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
    <div>
      <div style="font-weight:700;font-size:13px">📈 Proyección de terneros al pie al terminar la parición</div>
      <div style="font-size:11px;color:var(--text2);margin-top:2px">${fn(kpiTernerosAlPie + kpiMg)} al pie hoy${kpiMg ? ` (incluye ${fn(kpiMg)} guachos)` : ''} + ${fn(kpiPendientes)} por nacer (si cada una pare un ternero vivo)</div>
    </div>
    <div style="font-size:28px;font-weight:800;color:var(--green-text)">${fn(kpiTerneroProyectado)}</div>
  </div>`;
  // v302 -- CERRAR PARICIÓN: las que "faltan parir" cuando la parición ya terminó
  // son abortos no detectados. Se cargan como Abortos (uno por vaca, sin mover
  // stock: las vacas siguen en su rodeo), marcados "[cierre]" para poder deshacerlo.
  {
    const pendRod = (filasVacaAuditoria || []).filter(f => !f.sinTactoFinal && (f.pendientesAjustado || 0) > 0);
    const cierres = (S.cache.abortos || []).filter(a => /\[cierre\]/.test(String(a.observacion || '')) && campanaEfectiva_(a.fecha, a.campana_id) === String(evCampSel));
    // Solo se ofrece cuando la parición ya empezó (hay paridas): antes no tiene sentido cerrarla.
    if (pendRod.length && kpiParidasTot > 0) {
      S._evCierre = { camp: evCampSel, rodeos: pendRod.map(f => ({ rodeo_id: f.rodeoId, nombre: f.nombre, n: f.pendientesAjustado })) };
      h += `<div style="margin-top:10px;padding:10px 14px;border:1px dashed var(--gold);border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="font-size:12.5px;color:var(--text2)">¿Ya terminó la parición? Las <b>${fn(kpiPendientes)}</b> que faltan parir (${pendRod.map(f => f.nombre + ' ' + f.pendientesAjustado).join(', ')}) pasan a <b>abortos no detectados</b>. Las vacas no se mueven de rodeo.</div>
        <div style="display:flex;gap:6px;align-items:center"><input type="date" id="ev-cierre-fecha" value="${today()}" style="font-size:12px;padding:4px 6px"><button class="btn btn-secondary btn-sm" onclick="window.evCerrarParicion302_(this)">🔒 Cerrar parición</button></div>
      </div>`;
    } else if (cierres.length) {
      h += `<div style="margin-top:10px;font-size:12px;color:var(--text3)">🔒 Parición cerrada: ${fn(cierres.length)} aborto${cierres.length === 1 ? '' : 's'} no detectado${cierres.length === 1 ? '' : 's'} cargado${cierres.length === 1 ? '' : 's'} al cierre. <a href="javascript:void(0)" onclick="window.evReabrirParicion302_(this)">Deshacer el cierre</a></div>`;
    }
  }
  if (rodeosSinTactoFinalKpi > 0) {
    h += `<div style="font-size:11px;color:var(--text3);margin-top:8px">⚠ ${rodeosSinTactoFinalKpi} rodeo(s) de vacas sin "Tacto final" cargado — no están incluidos en los números de arriba.</div>`;
  }
  if (rodeosExcluidosKpi > 0) {
    h += `<div style="font-size:11px;color:var(--text3);margin-top:4px">ℹ ${rodeosExcluidosKpi} rodeo(s) de vacas sin stock actual — sus preñadas ya se redistribuyeron a los rodeos que las recibieron (ver "de [rodeo]" en las tarjetas de abajo), así que no se pierden ni se duplican en el total.</div>`;
  }
  h += `<div style="font-size:11px;color:var(--text3);margin-top:4px">Preñadas − Trasladadas − Abortadas − Muertas − Paridas = Pendientes (${fn(kpiPrenadas + kpiDescartadas)} − ${fn(kpiDescartadasNeto)} − ${fn(kpiAbortadas)} − ${fn(kpiMuertas)} − ${fn(kpiParidasTot)} = ${fn(kpiPrenadas + kpiDescartadas - kpiDescartadasNeto - kpiAbortadas - kpiMuertas - kpiParidasTot)}${(kpiPrenadas + kpiDescartadas - kpiDescartadasNeto - kpiAbortadas - kpiMuertas - kpiParidasTot) !== kpiPendientes ? `<span style="color:var(--red)"> ⚠ no cierra con las ${fn(kpiPendientes)} pendientes de las tarjetas: la diferencia está en los rodeos con aviso rojo abajo</span>` : ''}). "Ajustado" resta SIEMPRE del rodeo de origen toda vaca que sale (vacía, abortada, enferma, sanidad, venta — sin importar destino: si salió del rodeo, ya no va a parir ahí), y solo la vuelve a sumar como pendiente en el rodeo de DESTINO si ese destino también es un rodeo de vacas/vaquillonas (ahí sigue siendo preñada, solo que en otro lado). Se toma siempre el 100% exacto de la cantidad, nunca una tasa. Las vendidas/trasladadas a un rodeo que no es de vacas (venta/descarte/enfermas) restan igual del origen, pero no se vuelven a sumar como pendientes en ningún lado — se muestran como cabezas en "Descartadas" a modo informativo.</div>`;

  // Auditoría por rodeo, en formato de cuenta — para poder chequear rodeo
  // por rodeo si los datos cargados tienen sentido, en vez de un solo total.
  h += `<div style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">`;
  filasVacaAuditoria.forEach(f => {
    h += `<div style="border:1px solid ${f.sinStock?'var(--border)':'var(--border)'};border-radius:8px;padding:12px 14px;${f.sinStock?'opacity:0.7':''}">
      <div style="font-weight:700;margin-bottom:6px">${f.nombre} <span style="font-weight:400;font-size:11px;color:var(--text3)">(${f.campo})</span></div>`;
    if (f.soloIatf) h += `<div style="font-size:12px;color:var(--clay-text)">⚠ Solo tacto IATF: las preñadas cuentan como mínimo hasta que se cargue el tacto final</div>`;
    if (f.sinTactoFinal) {
      h += `<div style="font-size:12px;color:var(--clay-text)">⚠ Sin tacto cargado en esta campaña</div>`;
    } else if (f.sinStock) {
      h += `<div style="font-size:12px;color:var(--text3)">ℹ Sin stock actual — sus ${fn(f.exportadas||f.prenadas)} preñadas se redistribuyeron a otro(s) rodeo(s) (ver abajo cuál las recibió).</div>`;
    } else {
      h += `<div style="font-size:13px;line-height:1.9">
        <div style="display:flex;justify-content:space-between"><span>${fn(f.prenadas)} tacteadas preñadas <span style="font-size:10px;color:var(--text3)">(tacto ${fd(f.fecha||'')})</span></span></div>`;
      f.exportadasDetalle.forEach(exp => {
        h += `<div style="display:flex;justify-content:space-between;color:var(--text2)"><span>Movidas a ${exp.aNombre} <span style="font-size:10px;color:var(--text3)">(${fd(exp.fecha)})</span></span><span>−${fn(exp.cantidad)}</span></div>`;
      });
      f.importadas.forEach(imp => {
        h += `<div style="display:flex;justify-content:space-between;color:var(--green-text)"><span>De ${imp.deNombre} <span style="font-size:10px;color:var(--text3)">(${fd(imp.fecha)})</span></span><span>+${fn(imp.cantidad)}</span></div>`;
      });
      // Nota: "Vendidas" y "Trasladadas fuera, no vaca" NO se muestran acá
      // aparte — ya están itemizadas arriba en el bloque de exportadasDetalle
      // (que incluye TODOS los destinos, sean rodeo de vacas, venta, o
      // descarte). Mostrarlas también agregadas acá era la misma cantidad
      // repetida dos veces en pantalla — no se restaba dos veces en la
      // cuenta, pero daba esa impresión.
      h += `
        <div style="display:flex;justify-content:space-between;color:var(--text2)"><span>Parieron${f.mellizos ? ` <span style="font-size:11px;color:var(--text3)">(${fn(f.ternerosParidos)} terneros, ${fn(f.mellizos)} con mellizos)</span>` : ''}</span><span>−${fn(f.yaParieron)}</span></div>`;
      // Verificación de "Parieron": del lado del ternero (stock al pie +
      // muertos post-parto + vendidos + cedidos, más los nacidos muertos que
      // nunca tuvieron rodeo propio) tiene que dar el mismo número. Si no
      // cierra, hay algo mal cargado en algún punto de la cadena (parición
      // faltante, mortandad de más, etc. — ver conversación con Crist).
      if (f.rodeoTernerosNombre) {
        const cierra = f.verifDiff === 0;
        h += `<div style="margin:2px 0 4px 10px;padding:6px 8px;border-left:2px solid ${cierra?'var(--green)':'var(--red)'};font-size:11px;color:var(--text3)">
          <div style="font-weight:600;color:${cierra?'var(--green-text)':'var(--red)'}">${cierra?'✓':'⚠'} Verificación desde ${f.rodeoTernerosNombre}</div>
          <div>Terneros al pie: ${fn(f.ternerosAlPie)}</div>
          ${f.ternerosMuertosPostParto>0?`<div>+ Terneros muertos (post-parto): ${fn(f.ternerosMuertosPostParto)}</div>`:''}
          ${f.ternerosVendidos>0?`<div>+ Terneros vendidos: ${fn(f.ternerosVendidos)}</div>`:''}
          ${f.ternerosCedidos>0?`<div>+ Terneros cedidos: ${fn(f.ternerosCedidos)}</div>`:''}
          ${f.nacidosMuertos>0?`<div>+ Nacidos muertos (sin rodeo propio): ${fn(f.nacidosMuertos)}</div>`:''}
          <div style="font-weight:600">= ${fn(f.verifTotal)}${cierra?'':` (Parieron dice ${fn(f.ternerosParidos)} terneros — diferencia de ${fn(Math.abs(f.verifDiff))})`}</div>
        </div>`;
      }
      h += `
        <div style="display:flex;justify-content:space-between;color:var(--text2)"><span>Abortos</span><span>−${fn(f.abortos)}</span></div>
        <div style="display:flex;justify-content:space-between;color:var(--text2)"><span>Muertes${f.muertasYaParieron ? ` <span style="font-size:11px;color:var(--text3)">(+${fn(f.muertasYaParieron)} que ya habían parido: no se restan, ya están en Parieron)</span>` : ''}</span><span>−${fn(f.muertas)}</span></div>
        <div style="display:flex;justify-content:space-between;font-weight:700;border-top:1px solid var(--border);margin-top:4px;padding-top:4px;color:var(--gold-text)"><span>PARA PARIR</span><span>${fn(f.pendientesAjustado)}</span></div>
        ${(f.pendientesRaw!==null&&f.pendientesRaw!==undefined&&f.pendientesRaw<0)?`<div style="font-size:11px;color:var(--red);margin-top:6px;line-height:1.5">⚠ La cuenta da ${fn(f.pendientesRaw)} (no puede ser negativa, se muestra 0): hay al menos ${fn(-f.pendientesRaw)} vaca(s) que se restan dos veces, porque salieron del rodeo (traslado/venta) pero ya estaban contadas en "Parieron". Ponele "ternero muerto" o "parió" en la observación de ese traslado, o cargalo desde la Parición, para que no se reste de nuevo. "Para parir" real: entre 0 y ${fn(Math.max(0,(f.exportadas||0)+f.pendientesRaw))}.</div>`:''}
        ${(f.soloIatf && f.difStock>0)?`<div style="font-size:11px;color:var(--text3);margin-top:6px;line-height:1.5">ℹ Hay ${fn(f.difStock)} vacas más que preñadas del tacto IATF: son las vacías del IATF que siguen en el rodeo (con el toro de repaso). Se controla con el tacto final.</div>`:f.difStock===null||f.difStock===undefined?'':(f.difStock===0
          ?`<div style="font-size:11px;color:var(--green-text);margin-top:6px">✓ Control de stock: ${fn(f.stockActual)} vacas en el rodeo, coincide con lo esperado.</div>`
          :`<div style="font-size:11px;color:var(--red);margin-top:6px;line-height:1.5">⚠ Control de stock: el panel espera ${fn(f.stockEsperado)} vacas en el rodeo y hay ${fn(f.stockActual)} (${f.difStock>0?'+':''}${fn(f.difStock)}). ${f.difStock<0?'Faltan vacas que salieron o se contaron de más en el tacto — "Para parir" puede estar sobrestimado en ese número.':'Sobran vacas en el rodeo (ej. vacías que no se sacaron) — no afecta "Para parir".'}</div>`)}
      </div>`;
    }
    h += '</div>';
  });
  h += '</div>';
  h += '</div>';

  return h;
}

function buildServicios() {  const _criaTabs = [
    { k: 'dashboard', icon: '◈', label: 'Dashboard' },
    { k: 'dashboard_costos', icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'compras_hacienda', icon: '🛒', label: 'Compras de hacienda' },
    { k: 'servicios', icon: '⚭', label: 'Servicios' },
    { k: 'tactos', icon: '◔', label: 'Tactos' },
    { k: 'abortos', icon: '⊘', label: 'Abortos' },
    { k: 'pariciones', icon: '✦', label: 'Pariciones' },
    { k: 'curva_nacimientos', icon: '📈', label: 'Curva de Nacimientos' },
    { k: 'mortandad_analisis', icon: '☠', label: 'Análisis de Mortandad' },
    { k: 'destetes', icon: '⊞', label: 'Destetes' },
  ];
  const _criaTabsHtml = `<div class="page-header"><div class="page-title">Cría</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${_criaTabs.map(t=>`<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}</div></div>`;
  let h = _criaTabsHtml;
  const items = S.cache.servicios || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAptos = rodeosCriaPorCampo(campos[0]?.campo_id);
  h += `<div class="panel">
    <div class="panel-title">Registrar servicio</div>
    <div class="fgrid">
      <div class="fg" style="min-width:200px">
        <label>Tipo de servicio</label>
        <div class="radio-group" id="sv-tipo-group">
          <div class="radio-pill selected" data-tipo="IATF">IATF</div>
          <div class="radio-pill" data-tipo="Toros a campo">Toros a campo</div>
        </div>
      </div>
      <div class="fg"><label>Campo</label>
        <select id="sv-campo" onchange="document.getElementById('sv-rodeo').innerHTML = rodeoOptionsHtml(rodeosCriaPorCampo(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="sv-rodeo">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg"><label>Fecha inicio</label><input type="date" id="sv-fecha-ini" value="${today()}" onchange="document.getElementById('sv-campana').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Fecha fin <span class="opt">(opcional)</span></label><input type="date" id="sv-fecha-fin"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="sv-campana">${svCampanaOptionsHtml_(today())}</select>
      </div>
    </div>

    <!-- IATF: múltiples toros con cantidad -->
    <div id="sv-iatf-wrap">
      <div style="margin:12px 0 6px;font-size:13px;font-weight:600;color:var(--text)">
        Toros / semen utilizado
        <span class="opt" style="font-weight:400;margin-left:6px">Cargá uno o más toros con su cantidad de vacas</span>
      </div>
      <div id="sv-toros-list">
        <div class="sv-toro-row" data-idx="0" style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
          <input type="number" class="sv-cant" placeholder="Cant. vacas" min="1" style="width:120px;padding:7px 10px;border:1px solid var(--border2);border-radius:8px;font-size:13px;background:var(--bg)">
          <input type="text" class="sv-toro-id" placeholder="Identificación toro (nombre o caravana)" style="flex:1;padding:7px 10px;border:1px solid var(--border2);border-radius:8px;font-size:13px;background:var(--bg)">
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:14px;margin-top:4px">
        <button class="btn" id="sv-add-toro" style="padding:5px 14px;font-size:12px;background:var(--bg2);color:var(--text)">+ Agregar otro toro</button>
        <span id="sv-total-label" style="font-size:12.5px;color:var(--text2)"></span>
      </div>
    </div>

    <!-- Toros a campo: un solo toro, sin cantidad -->
    <div id="sv-toro-wrap" style="display:none;margin-top:12px">
      <div class="fg"><label>Identificación del toro <span class="opt">(nombre o caravana)</span></label>
        <input type="text" id="sv-toro" placeholder="Ej: Don Pedro / 982000...">
      </div>
    </div>

    <div class="fg" style="margin-top:12px;max-width:400px">
      <label>Observación <span class="opt">(opcional)</span></label>
      <input type="text" id="sv-obs" placeholder="Opcional">
    </div>
    <button class="btn btn-primary" id="sv-save" style="margin-top:10px">Registrar servicio</button>
  </div>`;

  // Antes se agrupaban las filas IATF del mismo rodeo/fecha en un solo
  // renglón, concatenando "Toro (cantidad) / Toro (cantidad)" en un string —
  // esto hacía indistinguible si eran dos toros de UNA sola carga o dos
  // registros separados. Ahora cada fila se muestra tal cual está guardada,
  // con Cantidad y Toro como columnas propias (así estaba en los datos desde
  // siempre, el problema era solo de visualización).
  h += histCampanaBarHtml_('servicios');
  const itemsConCampana = items.filter(it => histEnCampana_('servicios', it)).map(it => {
    let nombreCampana;
    if (it.campana_id) {
      const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(it.campana_id));
      nombreCampana = c ? c.nombre : '⚠ Campaña inválida';
    } else {
      // Registro viejo, cargado antes de que existiera el selector de Campaña
      // — se propone la que corresponde por fecha, a modo informativo.
      const c = campanaDeFecha_(it.fecha_inicio);
      nombreCampana = c ? c.nombre + ' (sin confirmar)' : '⚠ Sin campaña';
    }
    return { ...it, _campanaNombre: nombreCampana };
  });
  h += buildEntityTable(itemsConCampana, [
    { key: 'fecha_inicio', label: 'Inicio', render: v => fd(v) },
    { key: 'fecha_fin', label: 'Fin', render: v => v ? fd(v) : '—' },
    { key: 'tipo', label: 'Tipo', render: v => `<span class="pill ${v === 'IATF' ? 'pill-gold' : 'pill-green'}">${v}</span>` },
    { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
    { key: 'cantidad', label: 'Cantidad', render: v => v ? fn(v) : '—' },
    { key: 'identificacion_toro', label: 'Toro', render: v => v || '—' },
    { key: '_campanaNombre', label: 'Campaña', render: v => v.startsWith('⚠') ? `<span style="color:var(--clay-text)">${v}</span>` : (v.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${v}</span>` : v) },
    { key: 'observacion', label: 'Obs.', render: v => v || '—' },
  ], 'servicios', 'servicio_id');

  return h;
}

function attachServiciosEvents() {
  // Guard: si los elementos no están en el DOM no hacer nada
  if (!document.getElementById('sv-save')) return;

  // Toggle IATF vs Toros a campo
  document.querySelectorAll('#sv-tipo-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#sv-tipo-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
    const esIATF = p.dataset.tipo === 'IATF';
    const iatfWrap = document.getElementById('sv-iatf-wrap');
    const toroWrap = document.getElementById('sv-toro-wrap');
    if (iatfWrap) iatfWrap.style.display = esIATF ? 'block' : 'none';
    if (toroWrap) toroWrap.style.display = esIATF ? 'none' : 'block';
  });

  // Actualizar total de vacas IATF
  function actualizarTotal() {
    const filas = document.querySelectorAll('.sv-cant');
    let total = 0;
    filas.forEach(f => { const v = parseInt(f.value); if (!isNaN(v) && v > 0) total += v; });
    const lbl = document.getElementById('sv-total-label');
    if (lbl) lbl.textContent = total > 0 ? `Total: ${total} vacas` : '';
  }

  // Agregar fila de toro
  const addToroBtn = document.getElementById('sv-add-toro');
  if (addToroBtn) addToroBtn.onclick = () => {
    const list = document.getElementById('sv-toros-list');
    if (!list) return;
    const div = document.createElement('div');
    div.className = 'sv-toro-row';
    div.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:8px';
    div.innerHTML = `
      <input type="number" class="sv-cant" placeholder="Cant. vacas" min="1" style="width:120px;padding:7px 10px;border:1px solid var(--border2);border-radius:8px;font-size:13px;background:var(--bg)">
      <input type="text" class="sv-toro-id" placeholder="Identificación toro" style="flex:1;padding:7px 10px;border:1px solid var(--border2);border-radius:8px;font-size:13px;background:var(--bg)">
      <button class="sv-del-row btn" style="padding:5px 10px;font-size:12px;background:var(--bg2);color:var(--red)" title="Quitar fila">✕</button>`;
    div.querySelector('.sv-del-row').onclick = () => { div.remove(); actualizarTotal(); };
    div.querySelector('.sv-cant').oninput = actualizarTotal;
    list.appendChild(div);
    div.querySelector('.sv-cant').focus();
  };

  // Escuchar cambios en la primera fila de cantidad
  document.querySelectorAll('.sv-cant').forEach(el => el.oninput = actualizarTotal);

  // Guardar
  const save = document.getElementById('sv-save');
  save.onclick = async () => {
    const tipoEl = document.querySelector('#sv-tipo-group .selected');
    if (!tipoEl) return;
    const tipo = tipoEl.dataset.tipo;
    const rodeoEl = document.getElementById('sv-rodeo');
    const fechaIniEl = document.getElementById('sv-fecha-ini');
    const fechaFinEl = document.getElementById('sv-fecha-fin');
    const obsEl = document.getElementById('sv-obs');
    const campanaEl = document.getElementById('sv-campana');
    const rodeo_id = rodeoEl ? rodeoEl.value : '';
    const fecha_inicio = fechaIniEl ? fechaIniEl.value : '';
    const fecha_fin = fechaFinEl ? fechaFinEl.value : '';
    const observacion = obsEl ? obsEl.value.trim() : '';
    const campana_id = campanaEl ? campanaEl.value : '';
    if (!fecha_inicio || !rodeo_id) { toast('Completá fecha y rodeo.', 'err'); return; }

    if (tipo === 'IATF') {
      const filas = [];
      document.querySelectorAll('.sv-toro-row').forEach(row => {
        const cantEl = row.querySelector('.sv-cant');
        const toroEl = row.querySelector('.sv-toro-id');
        if (!cantEl || !toroEl) return;
        const cant = parseInt(cantEl.value);
        const toro = toroEl.value.trim();
        if (toro && cant > 0) filas.push({ cantidad: cant, identificacion_toro: toro });
      });
      if (filas.length === 0) { toast('Completá al menos un toro con cantidad.', 'err'); return; }
      save.disabled = true;
      try {
        // v342 -- todos los toros en un solo viaje. Mismo grupo: si uno falla,
        // los siguientes no se graban (igual que antes, que cortaba ahí).
        const opsSv = filas.map(fila => ({ op: 'create', entity: 'servicios', grupo: 'iatf', data: {
          tipo, rodeo_id, fecha_inicio, fecha_fin, observacion, campana_id,
          identificacion_toro: fila.identificacion_toro,
          cantidad: fila.cantidad,
        } }));
        const loteSv = await apiLote_(opsSv, ['servicios']);
        if (loteSv) {
          const fallo = (loteSv.resultados || []).find(r => !r || (!r.ok && !r.omitido));
          if (fallo || (loteSv.resultados || []).length !== opsSv.length) throw new Error((fallo && fallo.error) || 'No se pudo grabar.');
          toast(`Servicio IATF registrado — ${filas.length} toro${filas.length > 1 ? 's' : ''}`, 'ok');
          render(); return;
        }
        for (const fila of filas) {
          await apiCall('create', { body: { entity: 'servicios', data: {
            tipo, rodeo_id, fecha_inicio, fecha_fin, observacion, campana_id,
            identificacion_toro: fila.identificacion_toro,
            cantidad: fila.cantidad,
          }}});
        }
        invalidateCache('servicios');
        toast(`Servicio IATF registrado — ${filas.length} toro${filas.length > 1 ? 's' : ''}`, 'ok');
        await loadEntity('servicios', true);
        render();
      } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }

    } else {
      const toroEl = document.getElementById('sv-toro');
      const data = {
        tipo, rodeo_id, fecha_inicio, fecha_fin, observacion, campana_id,
        identificacion_toro: toroEl ? toroEl.value.trim() : '',
      };
      save.disabled = true;
      try {
        // v342 -- un solo viaje
        if (await crearEnLote_('servicios', data, ['servicios'])) { toast('Servicio registrado', 'ok'); render(); return; }
        await apiCall('create', { body: { entity: 'servicios', data } });
        invalidateCache('servicios');
        toast('Servicio registrado', 'ok');
        await loadEntity('servicios', true);
        render();
      } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
    }
  };

  attachTableDeleteEvents('servicios', 'servicio_id');
}

function buildTactos() {  const _criaTabs = [
    { k: 'dashboard', icon: '◈', label: 'Dashboard' },
    { k: 'dashboard_costos', icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'compras_hacienda', icon: '🛒', label: 'Compras de hacienda' },
    { k: 'servicios', icon: '⚭', label: 'Servicios' },
    { k: 'tactos', icon: '◔', label: 'Tactos' },
    { k: 'abortos', icon: '⊘', label: 'Abortos' },
    { k: 'pariciones', icon: '✦', label: 'Pariciones' },
    { k: 'curva_nacimientos', icon: '📈', label: 'Curva de Nacimientos' },
    { k: 'mortandad_analisis', icon: '☠', label: 'Análisis de Mortandad' },
    { k: 'destetes', icon: '⊞', label: 'Destetes' },
  ];
  const _criaTabsHtml = `<div class="page-header"><div class="page-title">Cría</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${_criaTabs.map(t=>`<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}</div></div>`;
  let h = _criaTabsHtml;
  const items = S.cache.tactos || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosConServ = rodeosConServicio();
  const rodeosAptos = rodeosConServicioPorCampo(campos[0]?.campo_id);
  h += `<div class="panel">
    <div class="panel-title">Registrar tacto</div>
    <p class="helper-text" style="margin-bottom:14px">Registrá el total por rodeo. En el tacto IATF cargá las preñadas por IATF; en el tacto final, el total de preñadas (la diferencia con el IATF se calcula como preñadas por toro).</p>
    ${rodeosConServ.length === 0 ? '<p class="helper-text" style="color:var(--clay-text);margin-bottom:14px">⚠ Ningún rodeo tiene un Servicio registrado todavía. Cargá el servicio primero en la sección Servicios.</p>' : ''}
    <div class="fgrid">
      <div class="fg" style="min-width:200px"><label>Tipo de tacto</label>
        <div class="radio-group" id="tc-tipo-group">
          <div class="radio-pill selected" data-tipo="Tacto IATF">Tacto IATF</div>
          <div class="radio-pill" data-tipo="Tacto final">Tacto final</div>
        </div>
      </div>
      <div class="fg"><label>Campo</label>
        <select id="tc-campo" onchange="const rs=rodeosConServicioPorCampo(this.value); document.getElementById('tc-rodeo').innerHTML = rodeoOptionsHtml(rs); const rid=rs[0]?.rodeo_id; const ce=document.getElementById('tc-campana-id'); if(ce) ce.innerHTML = tcCampanaOptionsHtml_(rid, document.getElementById('tc-fecha').value);">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="tc-rodeo" onchange="const ce=document.getElementById('tc-campana-id'); if(ce) ce.innerHTML = tcCampanaOptionsHtml_(this.value, document.getElementById('tc-fecha').value);">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="tc-fecha" value="${today()}" onchange="const ce=document.getElementById('tc-campana-id'); if(ce) ce.innerHTML = tcCampanaOptionsHtml_(document.getElementById('tc-rodeo').value, this.value);"></div>
      <div class="fg" style="min-width:220px"><label>Campaña <span class="opt">(propuesta según el Servicio de este rodeo — se puede cambiar)</span></label>
        <select id="tc-campana-id">${tcCampanaOptionsHtml_(rodeosAptos[0]?.rodeo_id, today())}</select>
      </div>
      <div class="fg"><label>Total tacteadas</label><input type="number" id="tc-total" placeholder="Ej: 320" min="0" oninput="updateTactoCalc()"></div>
      <div class="fg" style="max-width:110px;flex:0 1 110px"><label>Preñadas</label><input type="number" id="tc-prenadas" placeholder="Ej: 280" min="0" oninput="updateTactoCalc()"></div>
      <div class="fg" style="min-width:320px;flex:2"><label>Observación</label><input type="text" id="tc-obs" placeholder="Opcional"></div>
    </div>
    <div id="tc-calc"></div>
    <button class="btn btn-primary" id="tc-save" style="margin-top:6px">Registrar tacto</button>
  </div>`;

  h += histCampanaBarHtml_('tactos', 'Filtra el historial (los tactos sin campaña se ubican por la del Servicio).');
  // Historial con filtros de campo y rodeo — usa rodeosConServicioPorCampo,
  // igual que el formulario de arriba, para no listar Toros/Novillos/etc. en
  // el filtro (a diferencia del bug ya detectado en Abortos/Pariciones).
  h += `<div class="fgrid" style="margin-bottom:10px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="tc-hist-campo" onchange="tcCampoHistorialCambio_(this.value)">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="tc-hist-rodeo" onchange="tcFiltrarHistorial_()">
        <option value="">Todos los rodeos</option>
        ${rodeosConServ.map(r=>`<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>
  <div id="tc-hist-tabla">` + buildTactosTabla_(items.filter(t => histEnCampana_('tactos', t))) + `</div>`;

  return h;
}
// Columnas + armado de la tabla de historial de Tactos — separado en función
// propia para poder reusarlo tanto en el render inicial como en el refiltrado
// por campo/rodeo (igual patrón que Abortos).
function buildTactosTabla_(items) {
  const itemsConCampana = items.map(it => {
    // Si ya tiene campana_id guardado (Tactos cargados desde que existe este
    // campo), esa es la fuente de verdad — no hace falta adivinar. Si no
    // (Tactos viejos), se sigue proponiendo por el Servicio vinculado, igual
    // que siempre.
    let nombreCamp;
    if (it.campana_id) {
      const c = (S.cache.campanas||[]).find(x => String(x.campana_id) === String(it.campana_id));
      nombreCamp = c ? c.nombre : '⚠ Campaña inválida';
    } else {
      const camp = campanaDeServicioRodeo_(it.rodeo_id, it.fecha);
      nombreCamp = camp ? camp.nombre + ' (sin confirmar)' : '⚠ Sin Servicio con campaña';
    }
    return { ...it, _campanaNombre: nombreCamp };
  }).slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  return buildEntityTable(itemsConCampana, [
    { key: 'fecha', label: 'Fecha', render: v => fd(v) },
    { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
    { key: 'tipo_tacto', label: 'Tipo', render: v => `<span class="pill ${v === 'Tacto IATF' ? 'pill-gold' : 'pill-green'}">${v}</span>` },
    { key: 'total_tacteadas', label: 'Tacteadas', render: v => fn(v) },
    { key: 'prenadas', label: 'Preñadas', render: v => fn(v) },
    { key: 'vacias', label: 'Vacías', render: v => fn(v) },
    { key: '_campanaNombre', label: 'Campaña', render: v => (v.startsWith('⚠')) ? `<span style="color:var(--clay-text)">${v}</span>` : v },
    { key: 'observacion', label: 'Obs.', render: v => v || '—' },
  ], 'tactos', 'tacto_id');
}
window.updateTactoCalc = function() {
  const total = Number(document.getElementById('tc-total') && document.getElementById('tc-total').value) || 0;
  const pren = Number(document.getElementById('tc-prenadas') && document.getElementById('tc-prenadas').value) || 0;
  const calcEl = document.getElementById('tc-calc');
  if (!calcEl) return;
  if (total > 0) {
    const vacias = total - pren;
    if (vacias < 0) { calcEl.innerHTML = '<div class="live-calc red">Las preñadas no pueden superar el total tacteadas.</div>'; return; }
    const indice = (pren / total * 100).toFixed(1);
    calcEl.innerHTML = '<div class="live-calc green">→ Vacías: ' + vacias + ' · Índice de preñez de este tacto: ' + indice + '%</div>';
  } else { calcEl.innerHTML = ''; }
};
function attachTactosEvents() {
  window.tcCampoHistorialCambio_ = function(campoId) {
    const rid = document.getElementById('tc-hist-rodeo');
    if (rid) rid.innerHTML = '<option value="">Todos los rodeos</option>' + rodeoOptionsHtml(rodeosConServicioPorCampo(campoId));
    tcFiltrarHistorial_();
  };
  window.tcFiltrarHistorial_ = function() {
    const campoId = document.getElementById('tc-hist-campo')?.value || '';
    const rodeoId = document.getElementById('tc-hist-rodeo')?.value || '';
    const campanaId = histCampanaSel_('tactos'); // v298: selector de arriba
    // Los Tactos cargados desde que existe este campo ya tienen su
    // campana_id real guardado — se filtra por ese directo. Los viejos (sin
    // campana_id) se ubican por la campaña del Servicio vinculado a ese
    // rodeo (mismo criterio que ya usa la columna "Campaña" de la tabla) —
    // NO por año calendario, que atribuía mal un Tacto IATF de diciembre.
    const items = (S.cache.tactos || []).filter(t => {
      if (rodeoId && String(t.rodeo_id) !== rodeoId) return false;
      if (campoId && !rodeoId) {
        const r = (S.catalogs?.rodeos||[]).find(x=>String(x.rodeo_id)===String(t.rodeo_id));
        if (!r || String(r.campo_id) !== campoId) return false;
      }
      if (campanaId) {
        let campanaDelTacto = t.campana_id ? String(t.campana_id) : null;
        if (!campanaDelTacto) {
          const camp = campanaDeServicioRodeo_(t.rodeo_id, t.fecha);
          campanaDelTacto = camp ? String(camp.campana_id) : null;
        }
        if (campanaDelTacto !== String(campanaId)) return false;
      }
      return true;
    });
    const el = document.getElementById('tc-hist-tabla');
    if (el) { el.innerHTML = buildTactosTabla_(items); attachTableDeleteEvents('tactos', 'tacto_id'); }
  };
  document.querySelectorAll('#tc-tipo-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#tc-tipo-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
  });
  const save = document.getElementById('tc-save');
  if (save) save.onclick = async () => {
    const tipo = document.querySelector('#tc-tipo-group .selected').dataset.tipo;
    const total = Number(document.getElementById('tc-total').value) || 0;
    const pren = Number(document.getElementById('tc-prenadas').value) || 0;
    if (!total) { toast('Ingresá el total tacteadas.', 'err'); return; }
    if (pren > total) { toast('Las preñadas no pueden superar el total.', 'err'); return; }
    const data = {
      tipo_tacto: tipo,
      rodeo_id: document.getElementById('tc-rodeo').value,
      fecha: document.getElementById('tc-fecha').value,
      total_tacteadas: total, prenadas: pren, vacias: total - pren,
      observacion: document.getElementById('tc-obs').value.trim(),
      campana_id: document.getElementById('tc-campana-id')?.value || '',
    };
    save.disabled = true;
    try {
      // v342 -- un solo viaje: graba y trae tactos y dashboard
      if (await crearEnLote_('tactos', data, ['tactos', 'dashboard'])) {
        toast('Tacto registrado — ' + pren + ' preñadas, ' + (total - pren) + ' vacías', 'ok');
        render(); return;
      }
      await apiCall('create', { body: { entity: 'tactos', data } });
      invalidateCache('tactos');
      toast('Tacto registrado — ' + pren + ' preñadas, ' + (total - pren) + ' vacías', 'ok');
      await Promise.all([loadEntity('tactos', true), loadDashboard()]);
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('tactos', 'tacto_id');
}

function buildAbortos() {  const _criaTabs = [
    { k: 'dashboard', icon: '◈', label: 'Dashboard' },
    { k: 'dashboard_costos', icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'compras_hacienda', icon: '🛒', label: 'Compras de hacienda' },
    { k: 'servicios', icon: '⚭', label: 'Servicios' },
    { k: 'tactos', icon: '◔', label: 'Tactos' },
    { k: 'abortos', icon: '⊘', label: 'Abortos' },
    { k: 'pariciones', icon: '✦', label: 'Pariciones' },
    { k: 'curva_nacimientos', icon: '📈', label: 'Curva de Nacimientos' },
    { k: 'mortandad_analisis', icon: '☠', label: 'Análisis de Mortandad' },
    { k: 'destetes', icon: '⊞', label: 'Destetes' },
  ];
  const _criaTabsHtml = `<div class="page-header"><div class="page-title">Cría</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${_criaTabs.map(t=>`<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}</div></div>`;
  let h = _criaTabsHtml;
  const items = S.cache.abortos || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAptos = rodeosConServicioPorCampo(campos[0]?.campo_id);
  h += `<div class="panel">
    <div class="panel-title">Registrar abortos</div>
    ${rodeosConServicio().length === 0 ? '<p class="helper-text" style="color:var(--clay-text);margin-bottom:14px">⚠ Ningún rodeo tiene un Servicio registrado todavía.</p>' : ''}
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="ab-campo" onchange="document.getElementById('ab-rodeo').innerHTML = rodeoOptionsHtml(rodeosConServicioPorCampo(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="ab-fecha" value="${today()}" onchange="document.getElementById('ab-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="ab-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="ab-rodeo">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="ab-obs" placeholder="Opcional"></div>
      <div class="fg" style="min-width:260px">
        <label>¿Se traslada a Vacas Venta?</label>
        <div class="radio-group" id="ab-traslada-group">
          <div class="radio-pill selected" data-traslada="si">Sí, va a Venta</div>
          <div class="radio-pill" data-traslada="no">No, queda en el rodeo</div>
        </div>
      </div>
    </div>
    <div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--border)">
      <label style="font-weight:600;font-size:13px;margin-bottom:8px;display:block">🐄 Carga masiva — caravanas abortadas</label>
      <div style="font-size:12px;color:var(--text3);margin-bottom:8px">Escribí las caravanas una por línea, o separadas por coma. Cada una genera un aborto con la misma fecha y rodeo.</div>
      <textarea id="ab-caravanas-bulk" rows="4" placeholder="Ej:&#10;1234&#10;1235&#10;1236&#10;o bien: 1234, 1235, 1236" style="width:100%;font-size:13px;padding:8px;border:1px solid var(--border);border-radius:6px;resize:vertical"></textarea>
      <div style="font-size:12px;color:var(--text3);margin-top:4px">Si dejás vacío, se registra un aborto sin caravana identificada. Si ponés caravanas, se registra uno por caravana.</div>
    </div>
    <button class="btn btn-primary" id="ab-save" style="margin-top:10px">Registrar aborto(s)</button>
  </div>`;
  h += histCampanaBarHtml_('abortos');
  // Historial con filtros de campo y rodeo — usa rodeosConServicio/PorCampo
  // (mismo criterio que el formulario de arriba) en vez de TODOS los rodeos
  // del catálogo, que traía Toros/Novillos/etc. sin sentido para Abortos.
  h += `<div class="fgrid" style="margin-bottom:10px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="ab-hist-campo" onchange="abCampoHistorialCambio_(this.value)">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="ab-hist-rodeo" onchange="abFiltrarHistorial_()">
        <option value="">Todos los rodeos</option>
        ${rodeosConServicio().map(r=>`<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-secondary btn-sm" id="ab-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('abortos', 'Abortos', 'ab-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>
  <div id="ab-hist-tabla">`;
  const itemsFilt = items.filter(a => histEnCampana_('abortos', a)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  h += buildEntityTable(itemsFilt.map(conCampanaNombreAborto_), ABORTOS_COLS_, 'abortos', 'aborto_id');
  h += `</div>`;
  return h;
}

// Nombre de campaña para mostrar en la tabla — deriva de campana_id (fuente
// de verdad); si falta (registro viejo, cargado antes de v17), se propone
// por fecha, marcada "(sin confirmar)". Mismo criterio que Mortandad/Pariciones.
function conCampanaNombreAborto_(it) {
  let nombre;
  if (it.campana_id) {
    const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(it.campana_id));
    nombre = c ? c.nombre : '⚠ Campaña inválida';
  } else {
    const c = campanaDeFecha_(it.fecha);
    nombre = c ? c.nombre + ' (sin confirmar)' : '⚠ Sin campaña';
  }
  return { ...it, _campanaNombre: nombre };
}
// Columnas del historial de Abortos — se usan tanto en el render inicial como
// en el refiltrado por campo/rodeo, para que ambos pasen por buildEntityTable
// (con orden por columna clickeable) en vez de una tabla armada a mano sin sort.
const ABORTOS_COLS_ = [
  { key: 'fecha', label: 'Fecha', render: v => fd(v) },
  { key: '_campanaNombre', label: 'Campaña', render: v => v.startsWith('⚠') ? `<span style="color:var(--clay-text)">${v}</span>` : (v.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${v}</span>` : v) },
  { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
  { key: 'caravana_vaca', label: 'Caravana', render: v => v || '—' },
  { key: 'observacion', label: 'Obs.', render: v => v || '—' },
];
function attachAbortosEvents() {
  document.querySelectorAll('#ab-traslada-group .radio-pill').forEach(p => p.onclick = () => {
    document.querySelectorAll('#ab-traslada-group .radio-pill').forEach(x => x.classList.remove('selected'));
    p.classList.add('selected');
  });
  window.abCampoHistorialCambio_ = function(campoId) {
    const rid = document.getElementById('ab-hist-rodeo');
    if (rid) rid.innerHTML = '<option value="">Todos los rodeos</option>' + rodeoOptionsHtml(rodeosConServicioPorCampo(campoId));
    abFiltrarHistorial_();
  };
  window.abFiltrarHistorial_ = function() {
    const campoId = document.getElementById('ab-hist-campo')?.value || '';
    const rodeoId = document.getElementById('ab-hist-rodeo')?.value || '';
    const items = (S.cache.abortos || []).filter(a => {
      if (!histEnCampana_('abortos', a)) return false;
      if (rodeoId && String(a.rodeo_id) !== rodeoId) return false;
      if (campoId && !rodeoId) {
        const r = (S.catalogs?.rodeos||[]).find(x=>String(x.rodeo_id)===String(a.rodeo_id));
        if (!r || String(r.campo_id) !== campoId) return false;
      }
      return true;
    }).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const el = document.getElementById('ab-hist-tabla');
    if (el) { el.innerHTML = buildEntityTable(items.map(conCampanaNombreAborto_), ABORTOS_COLS_, 'abortos', 'aborto_id'); attachTableDeleteEvents('abortos', 'aborto_id'); }
  };

  const save = document.getElementById('ab-save');
  if (save) save.onclick = async () => {
    const fecha = document.getElementById('ab-fecha').value;
    const campanaId = document.getElementById('ab-campana-id').value;
    const rodeoId = document.getElementById('ab-rodeo').value;
    const obs = document.getElementById('ab-obs').value.trim();
    const trasladaAVenta = document.querySelector('#ab-traslada-group .selected')?.dataset.traslada !== 'no';
    if (!fecha || !rodeoId) { toast('Completá fecha y rodeo.', 'err'); return; }

    // Parsear caravanas del textarea (una por línea o separadas por coma)
    const bulk = document.getElementById('ab-caravanas-bulk')?.value || '';
    const caravanas = bulk
      ? bulk.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
      : [''];  // array con un string vacío → un aborto sin caravana

    save.disabled = true;
    save.textContent = '⏳ Registrando...';
    let ok = 0, errores = 0;
    try {
      // v343 -- TODOS los abortos y sus traslados en UN solo viaje (backend v36).
      // Cada caravana es un grupo: aborto + su traslado a Vacas Venta, con el
      // tag [abid:<número del aborto>] que pone el backend al grabar. Mismos
      // datos y mismos avisos que antes. Backend anterior a v36: camino viejo.
      let hechoEnLote = false;
      if ((await backendVersion_()) >= 36) {
        const ops = [], grupos = [];
        const norm = s => String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
        caravanas.forEach((caravana, i) => {
          const g = { iAb: ops.length, iMov: null, sinVentas: false };
          ops.push({ op: 'create', entity: 'abortos', grupo: 'A' + i, data: { fecha, rodeo_id: rodeoId, caravana_vaca: caravana, observacion: obs, campana_id: campanaId } });
          if (trasladaAVenta) {
            const rodeoOrigen = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId));
            const campoId = rodeoOrigen?.campo_id;
            const rodeoVacaVenta = rodeosTodos().find(r =>
              String(r.campo_id) === String(campoId) &&
              (norm(r.categoria) === 'vaca venta' || norm(r.categoria) === 'vacas venta')
            );
            if (rodeoVacaVenta) {
              g.iMov = ops.length;
              ops.push({ op: 'create', entity: 'movimientos', grupo: 'A' + i, data: {
                tipo: 'Traslado individual', fecha,
                rodeo_origen_id: rodeoId, campo_origen_id: campoId,
                rodeo_destino_id: rodeoVacaVenta.rodeo_id, campo_destino_id: rodeoVacaVenta.campo_id,
                cantidad: 1, campana_id: campanaId,
                observaciones: '[abid:{{ref:' + g.iAb + '}}] Traslado por aborto' + (caravana ? ' — caravana ' + caravana : '') + (obs ? ' — ' + obs : ''),
              } });
            } else { g.sinVentas = rodeoOrigen; }
          }
          grupos.push(g);
        });
        const lote = await apiLote_(ops, ['abortos', 'movimientos', 'stock']);
        if (lote) {
          hechoEnLote = true;
          const R = lote.resultados || [];
          grupos.forEach(g => {
            if (!R[g.iAb] || !R[g.iAb].ok) { errores++; return; }
            ok++;
            if (g.iMov !== null && (!R[g.iMov] || !R[g.iMov].ok)) errores++;
            if (g.sinVentas !== false) {
              errores++;
              toast(`Aborto registrado, pero no encontré un rodeo "Vacas Venta" en el campo de "${g.sinVentas?.nombre||rodeoId}" — la vaca no se trasladó. Creá ese rodeo o movela manualmente.`, 'err');
            }
          });
        }
      }
      if (!hechoEnLote) for (const caravana of caravanas) {
        const data = { fecha, rodeo_id: rodeoId, caravana_vaca: caravana, observacion: obs, campana_id: campanaId };
        try {
          const abResult = await apiCall('create', { body: { entity: 'abortos', data } });
          const abortoId = abResult && abResult.id;
          ok++;
          if (!trasladaAVenta) continue; // se eligió "queda en el rodeo" — no crear ningún traslado
          // Traslado automático a Vacas Venta
          const rodeoOrigen = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId));
          const campoId = rodeoOrigen?.campo_id;
          const norm = s => String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
          const rodeoVacaVenta = rodeosTodos().find(r =>
            String(r.campo_id) === String(campoId) &&
            (norm(r.categoria) === 'vaca venta' || norm(r.categoria) === 'vacas venta')
          );
          if (rodeoVacaVenta) {
            const movData = {
              tipo: 'Traslado individual',
              fecha,
              rodeo_origen_id: rodeoId,
              campo_origen_id: campoId,
              rodeo_destino_id: rodeoVacaVenta.rodeo_id,
              campo_destino_id: rodeoVacaVenta.campo_id,
              cantidad: 1,
              campana_id: campanaId,
              // Tag [abid:<id>] — mismo patrón que [cid:...]/[pid:...]/[erid:...] — para
              // poder encontrar y borrar este traslado en cascada si se borra el aborto.
              // Antes no llevaba ningún tag: borrar un aborto dejaba el traslado huérfano.
              observaciones: `[abid:${abortoId}] Traslado por aborto` + (caravana ? ' — caravana ' + caravana : '') + (obs ? ' — ' + obs : ''),
            };
            await apiCall('create', { body: { entity: 'movimientos', data: movData } });
          } else {
            // Antes esto quedaba en silencio — el aborto se registraba pero la vaca
            // no se trasladaba a ningún lado sin que Crist se enterara del motivo.
            errores++;
            toast(`Aborto registrado, pero no encontré un rodeo "Vacas Venta" en el campo de "${rodeoOrigen?.nombre||rodeoId}" — la vaca no se trasladó. Creá ese rodeo o movela manualmente.`, 'err');
          }
        } catch(e) { errores++; }
      }
      if (!hechoEnLote) {
        invalidateCache('abortos');
        invalidateCache('movimientos');
        S.stock = null;
        await Promise.all([loadEntity('abortos', true), loadEntity('movimientos', true), loadStock()]);
      }
      S.dashboard = null; S._resultCria = null;
      const msg = (ok === 1 ? 'Aborto registrado' : ok + ' abortos registrados') + (trasladaAVenta ? ' — trasladada(s) a Vacas Venta' : ' — quedan en el rodeo');
      toast(msg + (errores ? ` (${errores} con error)` : ''), ok > 0 ? 'ok' : 'err');
      if (document.getElementById('ab-caravanas-bulk')) document.getElementById('ab-caravanas-bulk').value = '';
      render();
    } catch(err) { toast(err.message, 'err'); }
    finally { save.disabled = false; save.textContent = 'Registrar aborto(s)'; }
  };
  attachTableDeleteEvents('abortos', 'aborto_id');
}

function buildPariciones() {  const _criaTabs = [
    { k: 'dashboard', icon: '◈', label: 'Dashboard' },
    { k: 'dashboard_costos', icon: '🌿', label: 'Alimentación y Veterinaria' },
    { k: 'indices_reproduccion', icon: '📈', label: 'Índices de Reproducción' },
    { k: 'estado_vientres', icon: '🐮', label: 'Estado de Vientres' },
    { k: 'compras_hacienda', icon: '🛒', label: 'Compras de hacienda' },
    { k: 'servicios', icon: '⚭', label: 'Servicios' },
    { k: 'tactos', icon: '◔', label: 'Tactos' },
    { k: 'abortos', icon: '⊘', label: 'Abortos' },
    { k: 'pariciones', icon: '✦', label: 'Pariciones' },
    { k: 'curva_nacimientos', icon: '📈', label: 'Curva de Nacimientos' },
    { k: 'mortandad_analisis', icon: '☠', label: 'Análisis de Mortandad' },
    { k: 'destetes', icon: '⊞', label: 'Destetes' },
  ];
  const _criaTabsHtml = `<div class="page-header"><div class="page-title">Cría</div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${_criaTabs.map(t=>`<button class="radio-pill${S.page===t.k?' selected':''}" onclick="goto('${t.k}')">${t.icon} ${t.label}</button>`).join('')}</div></div>`;
  let h = _criaTabsHtml;
  const items = S.cache.pariciones || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAptos = rodeosConServicioPorCampo(campos[0]?.campo_id);
  h += `<div class="panel">
    <div class="panel-title">Registrar parición</div>
    <p class="helper-text" style="margin-bottom:14px">Conteo por rodeo, sin identificar qué vaca parió cada ternero.</p>
    ${rodeosConServicio().length === 0 ? '<p class="helper-text" style="color:var(--clay-text);margin-bottom:14px">⚠ Ningún rodeo tiene un Servicio registrado todavía. Cargá el servicio primero en la sección Servicios.</p>' : ''}
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="pa-campo" onchange="document.getElementById('pa-rodeo').innerHTML = rodeoOptionsHtml(rodeosConServicioPorCampo(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="pa-fecha" value="${today()}" onchange="document.getElementById('pa-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="pa-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="pa-rodeo">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg"><label>Nacidos vivos</label><input type="number" id="pa-vivos" placeholder="Ej: 12" min="0"></div>
      <div class="fg"><label>Nacidos muertos</label><input type="number" id="pa-muertos" placeholder="Ej: 0" min="0" value="0"></div>
      <div class="fg"><label>Vacas con mellizos <span class="opt">(cuántas vacas, no terneros)</span></label><input type="number" id="pa-mellizos" placeholder="Ej: 1" min="0" step="1" value="0"></div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="pa-obs" placeholder="Opcional"></div>
    </div>
    <p class="helper-text" style="margin-top:6px">¿Cuántas faltan parir en este rodeo? Mirá el detalle en <button class="btn btn-ghost btn-sm" onclick="goto('estado_vientres')" style="font-size:12px;padding:0 4px">🐮 Estado de Vientres</button>.</p>
    <button class="btn btn-primary" id="pa-save" style="margin-top:6px">Registrar parición</button>
  </div>`;
  h += `<div class="panel">
    <div class="panel-title">🔍 Auditoría de Pariciones/Abortos y Movimientos vinculados</div>
    <p class="helper-text" style="margin-bottom:10px">Busca seis cosas: (1) Movimientos/Mortandad "huérfanos", de una Parición o Aborto que ya no existe; (2) Movimientos desincronizados, de un Aborto que se editó después; (3) Pariciones con nacidos vivos que NUNCA tuvieron su Movimiento de Saldo inicial creado — la causa real de que el Libro de Movimientos no coincida con Stock/Stock de Hacienda; (4) Movimientos/Mortandad desincronizados de una Parición que se editó después (de antes de que existiera esta cascada); (5) Pariciones posiblemente duplicadas (mismo rodeo, fecha, nacidos vivos y muertos que otra); (6) Movimientos de Nacimiento sin ninguna Parición vinculada (cargados a mano imitando el texto automático). Este botón las busca todas.</p>
    <button class="btn btn-secondary btn-sm" onclick="window.paBuscarHuerfanos_()">🔍 Buscar huérfanos</button>
    <div id="pa-huerfanos-resultado" style="margin-top:12px"></div>
  </div>`;
  h += histCampanaBarHtml_('pariciones');
  h += `<div class="fgrid" style="margin-bottom:10px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="pa-hist-campo" onchange="paCampoHistorialCambio_(this.value)">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="pa-hist-rodeo" onchange="paFiltrarHistorial_()">
        <option value="">Todos los rodeos</option>
        ${rodeosConServicio().map(r=>`<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-secondary btn-sm" id="pa-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('pariciones', 'Pariciones', 'pa-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>
  <div id="pa-hist-tabla">`;
  h += buildEntityTable(items.filter(x => histEnCampana_('pariciones', x)).map(conCampanaNombreParicion_), PARICIONES_COLS_, 'pariciones', 'paricion_id');
  h += `</div>`;
  return h;
}
// Nombre de campaña para mostrar en la tabla — deriva de campana_id (fuente
// de verdad); si falta (registro viejo, cargado antes de v16), se propone
// por fecha, marcada "(sin confirmar)". Mismo criterio que Mortandad/Ventas.
function conCampanaNombreParicion_(it) {
  let nombre;
  if (it.campana_id) {
    const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(it.campana_id));
    nombre = c ? c.nombre : '⚠ Campaña inválida';
  } else {
    const c = campanaDeFecha_(it.fecha);
    nombre = c ? c.nombre + ' (sin confirmar)' : '⚠ Sin campaña';
  }
  return { ...it, _campanaNombre: nombre };
}
const PARICIONES_COLS_ = [
  { key: 'fecha', label: 'Fecha', render: v => fd(v) },
  { key: '_campanaNombre', label: 'Campaña', render: v => v.startsWith('⚠') ? `<span style="color:var(--clay-text)">${v}</span>` : (v.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${v}</span>` : v) },
  { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
  { key: 'nacidos_vivos', label: 'Vivos', render: v => fn(v) },
  { key: 'nacidos_muertos', label: 'Muertos', render: v => fn(v) },
  { key: 'mellizos', label: 'Vacas c/ mellizos', render: v => Number(v) ? fn(v) : '—' },
  { key: 'observacion', label: 'Obs.', render: v => v || '—' },
];
window.paCampoHistorialCambio_ = function(campoId) {
  const rid = document.getElementById('pa-hist-rodeo');
  if (rid) rid.innerHTML = '<option value="">Todos los rodeos</option>' + rodeoOptionsHtml(rodeosConServicioPorCampo(campoId));
  paFiltrarHistorial_();
};
window.paFiltrarHistorial_ = function() {
  const campoId = document.getElementById('pa-hist-campo')?.value || '';
  const rodeoId = document.getElementById('pa-hist-rodeo')?.value || '';
  const items = (S.cache.pariciones || []).filter(p => {
    if (!histEnCampana_('pariciones', p)) return false;
    if (rodeoId && String(p.rodeo_id) !== rodeoId) return false;
    if (campoId && !rodeoId) {
      const r = (S.catalogs?.rodeos||[]).find(x=>String(x.rodeo_id)===String(p.rodeo_id));
      if (!r || String(r.campo_id) !== campoId) return false;
    }
    return true;
  });
  const el = document.getElementById('pa-hist-tabla');
  if (el) {
    el.innerHTML = buildEntityTable(items.map(conCampanaNombreParicion_), PARICIONES_COLS_, 'pariciones', 'paricion_id');
    attachTableDeleteEvents('pariciones', 'paricion_id');
  }
};
window.paBuscarHuerfanos_ = async function() {
  const el = document.getElementById('pa-huerfanos-resultado');
  if (!el) return;
  el.innerHTML = '<p class="helper-text">Buscando...</p>';
  try {
    // Se calcula del lado del navegador, con lo que ya está cargado — no
    // depende de una acción nueva en el backend. Nos aseguramos de tener
    // movimientos, mortandad, pariciones y abortos frescos primero.
    for (const ent of ['movimientos','mortandad','pariciones','abortos']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }
    const idsPariciones = new Set((S.cache.pariciones||[]).map(p=>String(p.paricion_id)));
    const idsAbortos = new Set((S.cache.abortos||[]).map(a=>String(a.aborto_id)));
    const filas = [];
    // Huérfanos de Parición borrada — [pid:<id>] en Movimientos (Saldo
    // inicial o Nacimiento, v22) y Mortandad
    (S.cache.movimientos||[]).forEach(m => {
      if (m.tipo !== 'Saldo inicial' && m.tipo !== 'Nacimiento') return;
      const match = /\[pid:(\d+)\]/.exec(String(m.observaciones||''));
      if (match && !idsPariciones.has(match[1])) {
        filas.push({ tipoLabel:'Movimiento ('+m.tipo+')', entity:'movimientos', id:m.movimiento_id, fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_destino_id), cantidad:m.cantidad, origen:'Parición id '+match[1]+' (borrada)' });
      }
    });
    (S.cache.mortandad||[]).forEach(m => {
      const match = /\[pid:(\d+)\]/.exec(String(m.observacion||''));
      if (match && !idsPariciones.has(match[1])) {
        filas.push({ tipoLabel:'Mortandad', entity:'mortandad', id:m.mortandad_id, fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_id), cantidad:m.cantidad, origen:'Parición id '+match[1]+' (borrada)' });
      }
    });
    // Huérfanos de Aborto borrado — [abid:<id>] en Movimientos (Traslado por aborto)
    const abortosPorId = Object.fromEntries((S.cache.abortos||[]).map(a=>[String(a.aborto_id),a]));
    (S.cache.movimientos||[]).forEach(m => {
      if (m.tipo!=='Traslado en bloque' && m.tipo!=='Traslado individual') return;
      const match = /\[abid:(\d+)\]/.exec(String(m.observaciones||''));
      if (!match) return;
      if (!idsAbortos.has(match[1])) {
        filas.push({ tipoLabel:'Movimiento (Traslado por aborto)', entity:'movimientos', id:m.movimiento_id, fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_origen_id), cantidad:m.cantidad, origen:'Aborto id '+match[1]+' (borrado)' });
        return;
      }
      // El aborto SIGUE existiendo, pero — de antes del arreglo de hoy — puede
      // haberse editado (rodeo o fecha corregidos) sin que el traslado
      // vinculado se haya actualizado. Se detecta comparando ambos.
      const abortoActual = abortosPorId[match[1]];
      const rodeoDistinto = String(abortoActual.rodeo_id) !== String(m.rodeo_origen_id);
      const fechaDistinta = String(abortoActual.fecha) !== String(m.fecha);
      if (rodeoDistinto || fechaDistinta) {
        filas.push({
          tipoLabel:'Movimiento desincronizado (Traslado por aborto)', entity:'movimientos', id:m.movimiento_id,
          fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_origen_id), cantidad:m.cantidad,
          origen:`Aborto id ${match[1]} ahora es: ${rodeoNombre(abortoActual.rodeo_id)}, ${fd(abortoActual.fecha)}`,
          desincronizado:true, abortoId:match[1],
        });
      }
    });
    // Movimiento/Mortandad vinculados a una Parición que SIGUE existiendo, pero
    // que puede haberse editado (fecha, rodeo o cantidad) después de creada —
    // de antes de que existiera la cascada de edición (ver updateEntity en el
    // backend). Se detecta comparando ambos, igual que ya se hace con Abortos.
    const paricionesPorId = Object.fromEntries((S.cache.pariciones||[]).map(p=>[String(p.paricion_id),p]));
    (S.cache.movimientos||[]).forEach(m => {
      if (m.tipo !== 'Saldo inicial' && m.tipo !== 'Nacimiento') return;
      const match = /\[pid:(\d+)\]/.exec(String(m.observaciones||''));
      if (!match || !idsPariciones.has(match[1])) return;
      const paricionActual = paricionesPorId[match[1]];
      const fechaDistinta = String(paricionActual.fecha) !== String(m.fecha);
      const cantidadDistinta = (Number(paricionActual.nacidos_vivos)||0) !== (Number(m.cantidad)||0);
      if (fechaDistinta || cantidadDistinta) {
        filas.push({
          tipoLabel:'Movimiento desincronizado (Nacimiento de Parición)', entity:'movimientos', id:m.movimiento_id,
          fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_destino_id), cantidad:m.cantidad,
          origen:`Parición id ${match[1]} ahora es: ${fd(paricionActual.fecha)}, ${paricionActual.nacidos_vivos} nacidos vivos`,
          desincronizadoParicion:true, paricionIdSync:match[1],
        });
      }
    });
    (S.cache.mortandad||[]).forEach(m => {
      const match = /\[pid:(\d+)\]/.exec(String(m.observacion||''));
      if (!match || !idsPariciones.has(match[1])) return;
      const paricionActual = paricionesPorId[match[1]];
      const fechaDistinta = String(paricionActual.fecha) !== String(m.fecha);
      const cantidadDistinta = (Number(paricionActual.nacidos_muertos)||0) !== (Number(m.cantidad)||0);
      if (fechaDistinta || cantidadDistinta) {
        filas.push({
          tipoLabel:'Mortandad desincronizada (nacido muerto de Parición)', entity:'mortandad', id:m.mortandad_id,
          fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_id), cantidad:m.cantidad,
          origen:`Parición id ${match[1]} ahora es: ${fd(paricionActual.fecha)}, ${paricionActual.nacidos_muertos} nacidos muertos`,
          desincronizadoParicion:true, paricionIdSync:match[1],
        });
      }
    });
    // Traslados con "aborto" en el texto pero SIN el tag [abid:...] — invisibles
    // para la búsqueda de arriba (que solo puede seguir el tag). Puede ser un
    // traslado cargado a mano imitando el texto automático, sin pasar por el
    // formulario de Abortos — no se puede saber a cuál Aborto correspondía (si
    // a alguno), así que se marca para revisión manual, sin acción automática.
    const trasladosAbortoSinTag = (S.cache.movimientos||[]).filter(m =>
      (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') &&
      /aborto/i.test(String(m.observaciones||'')) &&
      !/\[abid:\d+\]/.test(String(m.observaciones||''))
    );
    trasladosAbortoSinTag.forEach(m => {
      // Auto-sugerencia: si hay EXACTAMENTE un Aborto formal con el mismo
      // rodeo y la misma fecha que este traslado, es casi seguro que sea el
      // mismo evento (así lo confirmamos a mano, caso por caso, con el
      // usuario) — se ofrece vincularlo directo con un botón. Si hay 0 o más
      // de 1 candidato, se deja para revisión manual como antes.
      const candidatos = (S.cache.abortos||[]).filter(a =>
        String(a.rodeo_id) === String(m.rodeo_origen_id) && String(a.fecha) === String(m.fecha)
      );
      const candidato = candidatos.length === 1 ? candidatos[0] : null;
      filas.push({
        tipoLabel:'Traslado con "aborto" en el texto, SIN vincular a ningún Aborto', entity:'movimientos', id:m.movimiento_id,
        fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_origen_id), cantidad:m.cantidad,
        origen: candidato
          ? `"${m.observaciones}" — coincide con el Aborto de este rodeo y fecha (caravana ${candidato.caravana_vaca||'—'}) — vincular para que deje de contar dos veces en Análisis de Mortandad`
          : `"${m.observaciones}" — revisar a mano si corresponde a un Aborto real o es un duplicado`,
        soloRevision: !candidato,
        candidatoAbortoId: candidato ? candidato.aborto_id : null,
      });
    });
    // Movimientos de "Nacimiento" SIN el tag [pid:...] — el mismo patrón
    // encontrado a mano en Vaquillonas 2024: alguien escribió el texto del
    // movimiento imitando el formato automático ("Nacimiento — parición...")
    // pero sin pasar por el formulario de Pariciones, así que no hay ninguna
    // fila de Parición real detrás. Eso infla el stock de Terneros (aparece
    // como "ya nació" del lado del ternero) sin que la vaca madre se
    // descuente como "ya parió" del lado de Preñadas — la causa de que
    // "Diferencia" en el Excel de auditoría reproductiva no dé 0.
    (S.cache.movimientos||[]).forEach(m => {
      if (m.tipo !== 'Saldo inicial' && m.tipo !== 'Nacimiento') return;
      if (!/nacimiento/i.test(String(m.observaciones||''))) return;
      if (/\[pid:\d+\]/.test(String(m.observaciones||''))) return;
      // Rodeo madre: el nombre del rodeo de Terneros es siempre "Terneros (Nombre
      // Madre)" — de ahí se puede inferir a qué rodeo de vacas hay que cargarle
      // la Parición faltante, sin pedírselo a mano.
      const nombreTerneroDestino = rodeoNombre(m.rodeo_destino_id);
      const matchMadre = /^Terneros \((.+)\)$/.exec(nombreTerneroDestino);
      let rodeoMadre = null;
      if (matchMadre) {
        const candidatosMadre = (S.catalogs?.rodeos||[]).filter(r => r.nombre === matchMadre[1]);
        // Primero intenta con el mismo campo que el movimiento; si no hay
        // coincidencia (típico de un movimiento viejo cargado a mano, sin
        // campo_destino_id bien cargado), y hay un solo rodeo con ese nombre
        // en TODO el sistema, se usa igual — el nombre solo ya alcanza.
        rodeoMadre = candidatosMadre.find(r => String(r.campo_id) === String(m.campo_destino_id))
          || (candidatosMadre.length === 1 ? candidatosMadre[0] : null);
      }
      filas.push({
        tipoLabel:'Movimiento de Nacimiento SIN Parición vinculada (posible Parición faltante)', entity:'movimientos', id:m.movimiento_id,
        fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_destino_id), cantidad:m.cantidad,
        origen: rodeoMadre
          ? `"${m.observaciones}" — no tiene [pid:...]. Se puede crear la Parición faltante en "${rodeoMadre.nombre}" (${m.cantidad} nacidos vivos, ${fd(m.fecha)}) y vincularla automáticamente.`
          : `"${m.observaciones}" — no tiene [pid:...], y no pude identificar el rodeo madre a partir de "${nombreTerneroDestino}". Cargá la Parición a mano y vinculala con el tag [pid:...] en la observación de este movimiento.`,
        crearParicionFaltante: !!rodeoMadre,
        movIdParaVincular: m.movimiento_id,
        rodeoMadreId: rodeoMadre ? rodeoMadre.rodeo_id : null,
        fechaParicion: m.fecha,
        cantidadParicion: m.cantidad,
        soloRevision: !rodeoMadre,
      });
    });
    // Posibles Pariciones duplicadas: dos o más registros con el MISMO rodeo,
    // fecha, nacidos vivos y nacidos muertos — típico de una carga hecha dos
    // veces por error, que infla "Parieron" (yaParieron) sin que se note a
    // simple vista en el historial (cada fila individual se ve normal).
    const vistosParicion = {};
    (S.cache.pariciones||[]).forEach(p => {
      const clave = [p.rodeo_id, p.fecha, p.nacidos_vivos, p.nacidos_muertos].join('|');
      (vistosParicion[clave] || (vistosParicion[clave] = [])).push(p);
    });
    Object.values(vistosParicion).filter(grupo=>grupo.length>1).forEach(grupo => {
      grupo.forEach(p => {
        filas.push({
          tipoLabel:'Posible Parición duplicada (mismo rodeo, fecha, nacidos vivos y muertos que otra)', entity:'pariciones', id:p.paricion_id,
          fecha:p.fecha, rodeo:rodeoNombre(p.rodeo_id), cantidad:(Number(p.nacidos_vivos)||0)+(Number(p.nacidos_muertos)||0),
          origen:`Hay ${grupo.length} pariciones idénticas en este rodeo/fecha — revisar si corresponde borrar alguna`,
          soloRevision:true,
        });
      });
    });
    // Posibles duplicados: dos o más traslados a un rodeo de categoría "venta"
    // con la MISMA fecha, cantidad y observación — típico de una carga hecha
    // dos veces por error.
    const trasladosVenta = (S.cache.movimientos||[]).filter(m => {
      if (m.tipo!=='Traslado en bloque' && m.tipo!=='Traslado individual') return false;
      const rDest = (S.catalogs.rodeos||[]).find(r=>String(r.rodeo_id)===String(m.rodeo_destino_id));
      return rDest && /venta/i.test(rDest.nombre||'');
    });
    const vistos = {};
    trasladosVenta.forEach(m => {
      const clave = [m.rodeo_origen_id, m.fecha, m.cantidad, String(m.observaciones||'').trim()].join('|');
      if (!vistos[clave]) { vistos[clave] = []; }
      vistos[clave].push(m);
    });
    Object.values(vistos).filter(grupo=>grupo.length>1).forEach(grupo => {
      grupo.forEach(m => {
        filas.push({
          tipoLabel:'Posible duplicado (mismo rodeo, fecha, cantidad y observación que otro)', entity:'movimientos', id:m.movimiento_id,
          fecha:m.fecha, rodeo:rodeoNombre(m.rodeo_origen_id), cantidad:m.cantidad,
          origen:`Hay ${grupo.length} traslados idénticos — revisar si corresponde borrar alguno`,
          soloRevision:true,
        });
      });
    });
    // ── LA CAUSA DE FONDO de que "Stock a una fecha" / Stock de Hacienda /
    // stock en vivo no coincidan con el Libro de Movimientos: hay Pariciones
    // con nacidos_vivos que NUNCA tuvieron su Movimiento de Saldo inicial real
    // creado (de antes de que existiera esa automatización). El Libro lo
    // compensa mostrando una línea de respaldo — pero esa compensación es SOLO
    // visual, ahí; el resto de los cálculos de stock no la conocen y quedan
    // cortos exactamente por esa cantidad. La solución de fondo es crear el
    // Movimiento real que falta, una sola vez — así TODOS los cálculos leen el
    // mismo dato completo y dejan de discrepar entre sí.
    const rodeosPorIdMovFaltante = Object.fromEntries((S.catalogs.rodeos||[]).map(r=>[String(r.rodeo_id),r]));
    (S.cache.pariciones||[]).forEach(p => {
      if (!p.nacidos_vivos) return;
      const rodeoMadreF = rodeosPorIdMovFaltante[String(p.rodeo_id)];
      const nombreTernerosF = rodeoMadreF ? ('Terneros (' + rodeoMadreF.nombre + ')') : null;
      const rodeoTernerosF = (nombreTernerosF && rodeoMadreF) ? (S.catalogs.rodeos||[]).find(r => r.nombre===nombreTernerosF && String(r.campo_id)===String(rodeoMadreF.campo_id)) : null;
      const tieneMovReal = (S.cache.movimientos||[]).some(m => {
        if (m.tipo !== 'Saldo inicial' && m.tipo !== 'Nacimiento') return false;
        if (String(m.observaciones||'').indexOf('[pid:'+p.paricion_id+']') !== -1) return true;
        if (rodeoTernerosF && String(m.rodeo_destino_id)===String(rodeoTernerosF.rodeo_id) &&
            String(m.fecha)===String(p.fecha) && Number(m.cantidad)===Number(p.nacidos_vivos)) return true;
        return false;
      });
      if (tieneMovReal) return;
      filas.push({
        tipoLabel: 'Parición SIN Movimiento de Saldo inicial (causa real de las diferencias de stock)',
        entity: 'movimientos', id: null,
        fecha: p.fecha,
        rodeo: rodeoTernerosF ? rodeoTernerosF.nombre : (nombreTernerosF || '(rodeo de terneros no identificado)'),
        cantidad: p.nacidos_vivos,
        origen: rodeoTernerosF ? 'Falta crear el Movimiento de ingreso' : 'No se pudo identificar el rodeo de terneros — revisar manualmente',
        crearMov: !!rodeoTernerosF,
        paricionIdCrear: p.paricion_id,
        rodeoTernerosId: rodeoTernerosF ? rodeoTernerosF.rodeo_id : null,
        rodeoTernerosCampoId: rodeoTernerosF ? rodeoTernerosF.campo_id : null,
      });
    });
    if (!filas.length) {
      el.innerHTML = '<div style="background:var(--green-bg);border-radius:8px;padding:10px 14px;font-size:13px;color:var(--green-text);font-weight:600">✓ No se encontró ningún huérfano — todo lo que hay en Movimientos y Mortandad tiene su Parición o Aborto correspondiente.</div>';
      return;
    }
    // Se guarda para poder reordenar sin tener que volver a correr toda la
    // búsqueda — y se ordena por rodeo de entrada, para poder ir corrigiendo
    // de a un rodeo por vez.
    window._paHuerfanosFilas = filas;
    S._paHuerfanosSortCol = 'rodeo';
    S._paHuerfanosSortDir = 'asc';
    window.paRenderHuerfanosTabla_();
  } catch (err) {
    el.innerHTML = `<div style="color:var(--red);font-size:13px">Error al buscar: ${err.message}</div>`;
  }
};
window.paRenderHuerfanosTabla_ = function() {
  const el = document.getElementById('pa-huerfanos-resultado');
  if (!el) return;
  const filas = window._paHuerfanosFilas || [];
  const sortCol = S._paHuerfanosSortCol || 'rodeo';
  const sortDir = S._paHuerfanosSortDir || 'asc';
  const ordenadas = filas.slice().sort((a,b) => {
    const va = String(a[sortCol]??''), vb = String(b[sortCol]??'');
    const c = va.localeCompare(vb, 'es', {numeric:true});
    return sortDir==='asc' ? c : -c;
  });
  const cols = [
    {key:'tipoLabel', label:'Tipo'}, {key:'fecha', label:'Fecha'}, {key:'rodeo', label:'Rodeo'},
    {key:'cantidad', label:'Cantidad', cls:'tc'}, {key:'origen', label:'Origen'},
  ];
  const flecha = (key) => sortCol===key ? (sortDir==='asc'?' ▲':' ▼') : '';
  let t = `<div style="background:rgba(200,150,40,0.1);border:1px solid var(--clay);border-radius:8px;padding:10px 14px;font-size:13px;color:var(--clay-text);font-weight:600;margin-bottom:10px">
    ⚠ Se encontraron ${filas.length} registro(s) para revisar — huérfanos (de Pariciones/Abortos ya borrados) o desincronizados (el aborto o la parición se editaron — rodeo/fecha/cantidad — pero el traslado/movimiento vinculado quedó con los datos viejos).
  </div>`;
  t += `<div class="tw"><table class="dt"><thead><tr>
    ${cols.map(c=>`<th class="${c.cls||''}" style="cursor:pointer;user-select:none" title="Ordenar por ${c.label}" onclick="S._paHuerfanosSortDir=(S._paHuerfanosSortCol==='${c.key}'&&S._paHuerfanosSortDir==='asc')?'desc':'asc';S._paHuerfanosSortCol='${c.key}';window.paRenderHuerfanosTabla_()">${c.label}${flecha(c.key)}</th>`).join('')}
    <th></th>
  </tr></thead><tbody>`;
  ordenadas.forEach(f => {
    t += `<tr>
      <td>${f.tipoLabel}</td><td>${fd(f.fecha)}</td><td>${f.rodeo}</td><td class="tc">${fn(f.cantidad)}</td>
      <td style="font-size:11px;color:var(--text3)">${f.origen}</td>
      <td>${f.crearMov
        ? `<button class="btn btn-primary btn-sm" onclick="window.paCrearMovimientoFaltante_('${f.paricionIdCrear}','${f.rodeoTernerosId}','${f.rodeoTernerosCampoId}','${f.fecha}','${f.cantidad}')">Crear movimiento</button>`
        : f.desincronizado
        ? `<button class="btn btn-secondary btn-sm" onclick="window.paCorregirDesincronizado_('${f.entity}','${f.id}','${f.abortoId}')">Corregir</button>`
        : f.desincronizadoParicion
        ? `<button class="btn btn-secondary btn-sm" onclick="window.paCorregirDesincronizadoParicion_('${f.paricionIdSync}')">Corregir</button>`
        : f.candidatoAbortoId
        ? `<button class="btn btn-primary btn-sm" onclick="window.paVincularAborto_('${f.entity}','${f.id}','${f.candidatoAbortoId}')">Vincular</button>`
        : f.crearParicionFaltante
        ? `<button class="btn btn-primary btn-sm" onclick="window.paCrearParicionYVincular_('${f.movIdParaVincular}','${f.rodeoMadreId}','${f.fechaParicion}','${f.cantidadParicion}')">Crear Parición y vincular</button>`
          : f.soloRevision
            ? `<button class="btn btn-secondary btn-sm" onclick="window.paBorrarHuerfano_('${f.entity}','${f.id}')">Borrar (si corresponde)</button>`
            : f.entity && f.id
              ? `<button class="btn btn-danger btn-sm" onclick="window.paBorrarHuerfano_('${f.entity}','${f.id}')">Borrar</button>`
              : ''}</td>
    </tr>`;
  });
  t += '</tbody></table></div>';
  el.innerHTML = t;
};
window.paBorrarHuerfano_ = async function(entity, id) {
  if (!confirm('¿Borrar este registro huérfano? Esta acción no se puede deshacer.')) return;
  try {
    await apiCall('delete', { body: { entity, id } });
    invalidateCache(entity);
    await loadEntity(entity, true);
    S.stock = null; await loadStock();
    toast('Huérfano eliminado', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
window.paCorregirDesincronizado_ = async function(entity, movId, abortoId) {
  if (!confirm('¿Actualizar este traslado para que coincida con el aborto actual?')) return;
  try {
    const aborto = (S.cache.abortos||[]).find(a=>String(a.aborto_id)===String(abortoId));
    if (!aborto) { toast('No se encontró el aborto — recargá la página e intentá de nuevo.', 'err'); return; }
    const rodeoNuevo = (S.catalogs.rodeos||[]).find(r => String(r.rodeo_id)===String(aborto.rodeo_id));
    await apiCall('update', { body: { entity, id: movId, data: {
      fecha: aborto.fecha,
      rodeo_origen_id: aborto.rodeo_id,
      campo_origen_id: rodeoNuevo ? rodeoNuevo.campo_id : undefined,
    } } });
    invalidateCache('movimientos');
    await loadEntity('movimientos', true);
    S.stock = null; await loadStock();
    toast('Traslado corregido', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
window.paCorregirDesincronizadoParicion_ = async function(paricionId) {
  if (!confirm('¿Volver a sincronizar el Movimiento/Mortandad de esta Parición con sus datos actuales?')) return;
  try {
    // Update "vacío" (sin cambiar ningún campo) — solo dispara la cascada de
    // sincronización del backend, que relee la Parición y reescribe el
    // Movimiento/Mortandad vinculados para que coincidan con los datos de hoy.
    await apiCall('update', { body: { entity: 'pariciones', id: paricionId, data: {} } });
    invalidateCache('movimientos'); invalidateCache('mortandad');
    await loadEntity('movimientos', true); await loadEntity('mortandad', true);
    S.stock = null; await loadStock();
    toast('Sincronizado', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
window.paVincularAborto_ = async function(entity, movId, abortoId) {
  const mov = (S.cache.movimientos||[]).find(m => String(m.movimiento_id)===String(movId));
  if (!mov) { toast('No se encontró el traslado — recargá la página e intentá de nuevo.', 'err'); return; }
  if (!confirm(`¿Vincular este traslado con el Aborto id ${abortoId}? Se le agrega el tag [abid:${abortoId}] adelante del texto que ya tiene, sin borrar nada — y deja de contarse dos veces en Análisis de Mortandad.`)) return;
  try {
    const obsActual = String(mov.observaciones||'');
    // Evita agregar el tag dos veces si por algún motivo ya lo tuviera.
    const obsNueva = /\[abid:\d+\]/.test(obsActual) ? obsActual : `[abid:${abortoId}] ${obsActual}`;
    await apiCall('update', { body: { entity, id: movId, data: { observaciones: obsNueva } } });
    invalidateCache('movimientos');
    await loadEntity('movimientos', true);
    toast('Vinculado', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
window.paCrearParicionYVincular_ = async function(movId, rodeoMadreId, fecha, cantidad) {
  const mov = (S.cache.movimientos||[]).find(m => String(m.movimiento_id)===String(movId));
  if (!mov) { toast('No se encontró el movimiento — recargá la página e intentá de nuevo.', 'err'); return; }
  const rodeoMadreNombre = rodeoNombre(rodeoMadreId);
  if (!confirm(`¿Crear la Parición faltante en "${rodeoMadreNombre}" (${cantidad} nacidos vivos, ${fd(fecha)}) y vincularla a este movimiento? NO se crea ningún movimiento nuevo — solo se agrega el tag [pid:...] al que ya existe, para no duplicar el stock.`)) return;
  try {
    const parResult = await apiCall('create', { body: { entity: 'pariciones', data: {
      fecha, rodeo_id: rodeoMadreId, nacidos_vivos: Number(cantidad), nacidos_muertos: 0,
      observacion: 'Carga retroactiva — vinculada a movimiento de Saldo inicial ya existente (auditoría de huérfanos)',
    }}});
    const nuevoParicionId = parResult && parResult.id;
    if (!nuevoParicionId) throw new Error('No se pudo obtener el ID de la Parición creada.');
    const obsActual = String(mov.observaciones||'');
    const obsNueva = /\[pid:\d+\]/.test(obsActual) ? obsActual : `[pid:${nuevoParicionId}] ${obsActual}`;
    await apiCall('update', { body: { entity: 'movimientos', id: movId, data: { observaciones: obsNueva } } });
    invalidateCache('pariciones');
    invalidateCache('movimientos');
    await Promise.all([loadEntity('pariciones', true), loadEntity('movimientos', true)]);
    S.dashboard = null; S._resultCria = null;
    toast('Parición creada y vinculada — el stock no cambió, solo ahora tiene su Parición detrás', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
window.paCrearMovimientoFaltante_ = async function(paricionId, rodeoTernerosId, rodeoTernerosCampoId, fecha, cantidad) {
  if (!confirm(`¿Crear el Movimiento de Nacimiento que falta? Va a sumar ${cantidad} cabezas al stock de este rodeo de terneros, con fecha ${fd(fecha)} — así deja de faltar en Stock/Stock de Hacienda mientras el Libro ya lo venía compensando solo ahí.`)) return;
  try {
    const data = {
      tipo: 'Nacimiento',
      fecha: fecha,
      campo_destino_id: rodeoTernerosCampoId,
      rodeo_destino_id: rodeoTernerosId,
      cantidad: Number(cantidad),
      precio_cabeza: 0,
      observaciones: `[pid:${paricionId}] Nacimiento — movimiento creado retroactivamente (auditoría de stock)`,
    };
    await apiCall('create', { body: { entity: 'movimientos', data } });
    invalidateCache('movimientos');
    await loadEntity('movimientos', true);
    S.stock = null; await loadStock();
    toast('Movimiento creado — el stock de este rodeo de terneros ya debería coincidir en todos lados', 'ok');
    window.paBuscarHuerfanos_();
  } catch (err) { toast(err.message, 'err'); }
};
function attachParicionesEvents() {
  const save = document.getElementById('pa-save');
  if (save) save.onclick = async () => {
    const data = {
      fecha: document.getElementById('pa-fecha').value,
      campana_id: document.getElementById('pa-campana-id').value,
      rodeo_id: document.getElementById('pa-rodeo').value,
      nacidos_vivos: Number(document.getElementById('pa-vivos').value) || 0,
      nacidos_muertos: Number(document.getElementById('pa-muertos').value) || 0,
      mellizos: Number(document.getElementById('pa-mellizos').value) || 0,
      observacion: document.getElementById('pa-obs').value.trim(),
    };
    if (!data.fecha || !data.rodeo_id) { toast('Completá fecha y rodeo.', 'err'); return; }
    if (data.mellizos < 0 || !Number.isInteger(data.mellizos)) { toast('"Vacas con mellizos" tiene que ser 0 (parto normal) o un número entero positivo (1, 2…).', 'err'); return; }
    if (data.mellizos > 0 && data.nacidos_vivos + data.nacidos_muertos < data.mellizos * 2) { toast('Cada vaca con mellizos aporta 2 terneros: con ' + data.mellizos + ' vaca(s) con mellizos tienen que ser al menos ' + (data.mellizos * 2) + ' terneros entre vivos y muertos.', 'err'); return; }
    save.disabled = true; save.textContent = '⏳ Guardando...';
    try {
      // v343 -- UN solo viaje (backend v36): registra la parición (con sus
      // terneros, igual que siempre) y trae pariciones, movimientos, catálogos y
      // stock. Backend anterior a v36: camino viejo.
      let result = null, hechoEnLote = false;
      if ((await backendVersion_()) >= 36) {
        const lote = await apiLote_([{ op: 'registrarParicion', data }], ['pariciones', 'movimientos', 'catalog', 'stock']);
        if (lote) {
          const r0 = lote.resultados && lote.resultados[0];
          if (!r0 || !r0.ok) throw new Error((r0 && r0.error) || 'No se pudo registrar la parición.');
          result = r0.data; hechoEnLote = true;
        }
      }
      if (!hechoEnLote) {
      result = await apiCall('registrarParicion', { body: { data } });
      invalidateCache('pariciones');
      invalidateCache('movimientos');
      S.stock = null;
      // OJO — antes esto hacía 4 pedidos al servidor UNO ATRÁS DEL OTRO
      // (pariciones, movimientos, catálogos, stock) — cada uno esperando a que
      // termine el anterior. Como "movimientos" puede ser una hoja grande, la
      // suma de las 4 esperas hacía que el guardado se sintiera colgado varios
      // segundos después de terminar en realidad. Ahora corren en paralelo —
      // el tiempo total es el del más lento de los 4, no la suma de los 4.
      await Promise.all([
        loadEntity('pariciones', true),
        loadEntity('movimientos', true),
        loadCatalogs(), // recargar rodeos por si se creó uno nuevo
        loadStock(), // el nacimiento crea un movimiento (Saldo inicial) — sin esto, "Stock de Hacienda" quedaba con el valor de antes de la parición
      ]);
      } // v343 -- fin camino viejo
      S.dashboard = null; S._resultCria = null;
      const vivos = data.nacidos_vivos;
      if (result && result.rodeo_terneros) {
        const msg = result.rodeo_terneros.creado
          ? `Parición registrada — ${vivos} terneros creados en rodeo "${result.rodeo_terneros.nombre}" (nuevo)`
          : `Parición registrada — ${vivos} terneros agregados a "${result.rodeo_terneros.nombre}"`;
        toast(msg, 'ok');
      } else {
        toast('Parición registrada — sin nacidos vivos', 'ok');
      }
      render();
    } catch (err) { toast(err.message, 'err'); }
    finally { save.disabled = false; save.textContent = 'Registrar parición'; }
  };
  attachTableDeleteEvents('pariciones', 'paricion_id');
}

function buildMortandad() {
  const items = S.cache.mortandad || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosTodosL = rodeosPorCampo(campos[0]?.campo_id);
  const rodeosTodosMo = (S.catalogs?.rodeos||[]);
  let h = `<div class="panel">
    <div class="panel-title">Registrar mortandad</div>
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="mo-campo" onchange="document.getElementById('mo-rodeo').innerHTML = rodeoOptionsHtml(rodeosPorCampo(this.value))">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="mo-fecha" value="${today()}" onchange="document.getElementById('mo-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="mo-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="mo-rodeo">${rodeoOptionsHtml(rodeosTodosL)}</select>
      </div>
      <div class="fg"><label>Caravana <span class="opt">(si tenía)</span></label><input type="text" id="mo-caravana" placeholder="Opcional"></div>
      <div class="fg"><label>Cantidad</label><input type="number" id="mo-cantidad" value="1" min="1"></div>
      <div class="fg"><label>Causa <span class="opt">(terneros)</span></label>
        <select id="mo-causa"><option value="">— Sin dato —</option>${CAUSAS_MORT_.filter(c => c !== 'Sin causa / sin dato').map(c => `<option value="${c}">${c}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>¿Era una vaca que ya había parido? <span class="opt">(solo si murió una vaca)</span></label>
        <select id="mo-ya-parido"><option value="">No / no aplica</option><option value="Sí">Sí, ya había parido</option></select>
      </div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="mo-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="mo-save" style="margin-top:6px">Registrar mortandad</button>
  </div>`;
  // Filtros del historial por campo/rodeo — mismo patrón que Abortos/Pesadas.
  h += `<div class="fgrid" style="margin-bottom:10px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="mo-hist-campo" onchange="
        const rid=document.getElementById('mo-hist-rodeo');
        const rods=(S.catalogs.rodeos||[]).filter(r=>!this.value||String(r.campo_id)===this.value);
        rid.innerHTML='<option value=&quot;&quot;>Todos los rodeos</option>'+rodeoOptionsHtml(rods);
        rid.value='';
        moFiltrarHistorial_()">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="mo-hist-rodeo" onchange="moFiltrarHistorial_()">
        <option value="">Todos los rodeos</option>
        ${rodeosTodosMo.map(r=>`<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-secondary btn-sm" id="mo-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('mortandad', 'Mortandad', 'mo-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>
  <div id="mo-hist-tabla">`;
  h += buildEntityTable(items.map(conCampanaNombreMortandad_), MORTANDAD_COLS_, 'mortandad', 'mortandad_id');
  h += `</div>`;
  return h;
}
// Nombre de campaña para mostrar en la tabla — deriva de campana_id (fuente
// de verdad); si falta (registro viejo, cargado antes de v15), se propone
// por fecha, marcada "(sin confirmar)" para diferenciarla de una campaña
// realmente confirmada. Mismo criterio que conCampanaNombre_ usa en Ventas.
function conCampanaNombreMortandad_(it) {
  let nombre;
  if (it.campana_id) {
    const c = (S.cache.campanas || []).find(x => String(x.campana_id) === String(it.campana_id));
    nombre = c ? c.nombre : '⚠ Campaña inválida';
  } else {
    const c = campanaDeFecha_(it.fecha);
    nombre = c ? c.nombre + ' (sin confirmar)' : '⚠ Sin campaña';
  }
  return { ...it, _campanaNombre: nombre };
}
const MORTANDAD_COLS_ = [
  { key: 'fecha', label: 'Fecha', render: v => fd(v) },
  { key: '_campanaNombre', label: 'Campaña', render: v => v.startsWith('⚠') ? `<span style="color:var(--clay-text)">${v}</span>` : (v.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${v}</span>` : v) },
  { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
  { key: 'caravana_ternero', label: 'Caravana', render: v => v || '—' },
  { key: 'cantidad', label: 'Cant.', render: v => fn(v) },
  { key: 'causa', label: 'Causa', render: v => v || '—' },
  { key: 'ya_habia_parido', label: 'Vaca ya parida', render: v => v === 'Sí' ? 'Sí' : '—' },
  { key: 'observacion', label: 'Obs.', render: v => v || '—' },
];
function attachMortandadEvents() {
  window.moFiltrarHistorial_ = function() {
    const campoId = document.getElementById('mo-hist-campo')?.value || '';
    const rodeoId = document.getElementById('mo-hist-rodeo')?.value || '';
    const items = (S.cache.mortandad || []).filter(m => {
      if (rodeoId && String(m.rodeo_id) !== rodeoId) return false;
      if (campoId && !rodeoId) {
        const r = (S.catalogs?.rodeos||[]).find(x=>String(x.rodeo_id)===String(m.rodeo_id));
        if (!r || String(r.campo_id) !== campoId) return false;
      }
      return true;
    });
    const el = document.getElementById('mo-hist-tabla');
    if (el) { el.innerHTML = buildEntityTable(items.map(conCampanaNombreMortandad_), MORTANDAD_COLS_, 'mortandad', 'mortandad_id'); attachTableDeleteEvents('mortandad', 'mortandad_id'); }
  };
  const save = document.getElementById('mo-save');
  if (save) save.onclick = async () => {
    const data = {
      fecha: document.getElementById('mo-fecha').value,
      campana_id: document.getElementById('mo-campana-id').value,
      rodeo_id: document.getElementById('mo-rodeo').value,
      caravana_ternero: document.getElementById('mo-caravana').value.trim(),
      cantidad: Number(document.getElementById('mo-cantidad').value) || 1,
      observacion: document.getElementById('mo-obs').value.trim(),
      causa: document.getElementById('mo-causa').value,
      ya_habia_parido: document.getElementById('mo-ya-parido').value,
    };
    if (!data.fecha || !data.rodeo_id) { toast('Completá fecha y rodeo.', 'err'); return; }
    save.disabled = true;
    try {
      // v342 -- un solo viaje: graba y trae mortandad y stock
      if (await crearEnLote_('mortandad', data, ['mortandad', 'stock'])) {
        toast('Mortandad registrada', 'ok');
        S.dashboard = null; S._resultCria = null;
        render(); return;
      }
      await apiCall('create', { body: { entity: 'mortandad', data } });
      invalidateCache('mortandad');
      toast('Mortandad registrada', 'ok');
      await loadEntity('mortandad', true);
      S.stock = null; await loadStock(); // la mortandad descuenta stock — sin esto, "Stock de Hacienda" no se enteraba
      S.dashboard = null; S._resultCria = null;
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('mortandad', 'mortandad_id');
}
