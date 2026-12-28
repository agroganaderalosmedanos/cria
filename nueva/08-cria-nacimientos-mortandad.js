
// Lunes de la semana que contiene la fecha dada — se usa como clave de
// agrupación semanal (más intuitivo para el usuario que un número de semana
// ISO: mostrando "semana del 21/07" en vez de "semana 30").
function inicioSemana_(fechaStr) {
  if (!fechaStr) return null;
  const d = new Date(fechaStr + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  const dia = d.getDay(); // 0=domingo, 1=lunes...
  const diff = (dia === 0 ? -6 : 1) - dia;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0,10);
}

function buildCurvaNacimientos() {
  const _criaTabs = [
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

  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const campFiltro = S._curvaNacCampo || '';
  const rodeoFiltro = S._curvaNacRodeo || '';
  const rodeosDisponibles = rodeosAll.filter(r => !campFiltro || String(r.campo_id) === String(campFiltro));

  // v296 -- el Excel de auditoría reproductiva se pasó a Estado de Vientres (era el mismo tema)
  h += histCampanaBarHtml_('curva', 'Pariciones y mortandad de esa campaña.');
  h += `<div class="panel">
    <div class="panel-title">🐣 Curva de nacimientos y mortandad, por semana</div>
    <p class="helper-text" style="margin-bottom:14px">Nacidos vivos, nacidos muertos (Pariciones) y mortandad — agrupados por semana, para ver de un vistazo si un pico de muertes coincide con un pico de nacimientos. La mortandad mostrada es de rodeos de vacas y vaquillonas de Cría y de terneros/as — no de otras categorías (novillos, vaquillonas de Recría, etc.) que puedan estar en el mismo campo.</p>
    <div class="fgrid" style="margin-bottom:14px">
      <div class="fg"><label>Campo</label>
        <select onchange="S._curvaNacCampo=this.value;S._curvaNacRodeo='';render()">
          <option value="">Todos los campos</option>
          ${campos.map(c=>`<option value="${c.campo_id}" ${String(campFiltro)===String(c.campo_id)?'selected':''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select onchange="S._curvaNacRodeo=this.value;render()">
          <option value="">Todos los rodeos</option>
          ${rodeosDisponibles.map(r=>`<option value="${r.rodeo_id}" ${String(rodeoFiltro)===String(r.rodeo_id)?'selected':''}>${r.nombre}</option>`).join('')}
        </select>
      </div>
    </div>`;

  // Filtrar pariciones y mortandad por el mismo criterio (campo y/o rodeo)
  const rodeoMatch_ = (rodeoId) => {
    if (rodeoFiltro) return String(rodeoId) === String(rodeoFiltro);
    if (campFiltro) {
      const r = rodeosAll.find(x => String(x.rodeo_id) === String(rodeoId));
      return r && String(r.campo_id) === String(campFiltro);
    }
    return true;
  };
  const pariciones = (S.cache.pariciones || []).filter(p => rodeoMatch_(p.rodeo_id) && histEnCampana_('curva', p));
  // Mortandad: NO cualquier rodeo del campo (eso traía Novillos, Vaquillonas,
  // etc. que no tienen nada que ver con la parición) — se limita a rodeos de
  // categoría vaca/ternero/ternera. OJO: antes esto dependía de que el rodeo
  // ya tuviera una Parición registrada para "contar" — si filtrabas por campo
  // y una vaca murió sin que ese rodeo hubiera tenido parición todavía (o en
  // absoluto), esa mortandad quedaba afuera del filtro por completo. Ahora se
  // define directo por la categoría del rodeo, sin depender de si hay
  // pariciones cargadas o no.
  const rodeosRelevantesMort = new Set(
    rodeosAll.filter(r => {
      const cat = (r.categoria||'').toLowerCase();
      // v301 -- también las vaquillonas de CRÍA (rodeos de vientres, ej. Vaquillonas 2024); las de Recría no
      return (cat==='vaca'||cat==='ternero'||cat==='ternera'||(cat==='vaquillona' && normAct_(r.actividad)==='cria')) && rodeoMatch_(r.rodeo_id);
    }).map(r => String(r.rodeo_id))
  );
  const mortandad = (S.cache.mortandad || []).filter(m => rodeosRelevantesMort.has(String(m.rodeo_id)) && histEnCampana_('curva', m));

  if (!pariciones.length && !mortandad.length) {
    h += `<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay pariciones ni mortandad registradas para este filtro todavía.</div></div></div>`;
    return h;
  }

  // Agrupar por semana (clave = lunes de esa semana)
  const semanas = {}; // clave -> { vivos, muertos, mortandad }
  const getSemana_ = (clave) => {
    if (!semanas[clave]) semanas[clave] = { vivos: 0, muertos: 0, mortandad: 0 };
    return semanas[clave];
  };
  pariciones.forEach(p => {
    const clave = inicioSemana_(p.fecha);
    if (!clave) return;
    const s = getSemana_(clave);
    s.vivos   += Number(p.nacidos_vivos)   || 0;
    s.muertos += Number(p.nacidos_muertos) || 0;
  });
  mortandad.forEach(m => {
    const clave = inicioSemana_(m.fecha);
    if (!clave) return;
    getSemana_(clave).mortandad += Number(m.cantidad) || 1;
  });
  const clavesOrdenadas = Object.keys(semanas).sort();

  // ── Gráfico de barras agrupadas por semana ──
  const W = 900, chartH = 220, padL = 40, padR = 20, padT = 20, padB = 50;
  const nSem = clavesOrdenadas.length;
  const grupoW = Math.max(24, Math.min(70, (W - padL - padR) / Math.max(nSem,1)));
  const chartW = Math.max(W, padL + padR + grupoW * nSem);
  const maxVal = Math.max(1, ...clavesOrdenadas.map(k => Math.max(semanas[k].vivos, semanas[k].muertos, semanas[k].mortandad)));
  const escala = chartH / maxVal;
  const barW = grupoW / 4;
  let barsSvg = '';
  // líneas de referencia horizontales
  for (let i=0;i<=4;i++) {
    const y = padT + chartH - (chartH*i/4);
    barsSvg += `<line x1="${padL}" y1="${y}" x2="${chartW-padR}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
    barsSvg += `<text x="${padL-6}" y="${y+4}" text-anchor="end" font-size="10" fill="var(--text3)">${Math.round(maxVal*i/4)}</text>`;
  }
  clavesOrdenadas.forEach((clave, i) => {
    const s = semanas[clave];
    const x0 = padL + i*grupoW;
    const barras = [
      { v: s.vivos,     color: 'var(--green)', label: 'Vivos' },
      { v: s.muertos,   color: 'var(--clay)',  label: 'Nacidos muertos' },
      { v: s.mortandad, color: '#8c1d17',       label: 'Mortandad' },
    ];
    barras.forEach((b, bi) => {
      const bh = Math.round(b.v * escala);
      const x = x0 + bi*barW;
      const y = padT + chartH - bh;
      if (b.v > 0) {
        barsSvg += `<rect x="${x}" y="${y}" width="${barW-2}" height="${Math.max(bh,2)}" rx="2" fill="${b.color}"/>`;
        barsSvg += `<text x="${x+(barW-2)/2}" y="${y-4}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--text)">${fn(b.v)}</text>`;
      }
    });
    barsSvg += `<text x="${x0+grupoW/2-barW/2}" y="${padT+chartH+18}" text-anchor="middle" font-size="10" fill="var(--text2)" transform="rotate(-35 ${x0+grupoW/2-barW/2} ${padT+chartH+18})">${fd(clave)}</text>`;
  });
  h += `<div style="overflow-x:auto"><svg width="${chartW}" height="${chartH+padT+padB}" viewBox="0 0 ${chartW} ${chartH+padT+padB}">${barsSvg}</svg></div>
    <div style="display:flex;gap:16px;margin-top:8px;font-size:12px;flex-wrap:wrap">
      <span><span style="display:inline-block;width:10px;height:10px;background:var(--green);border-radius:2px;margin-right:4px"></span>Nacidos vivos</span>
      <span><span style="display:inline-block;width:10px;height:10px;background:var(--clay);border-radius:2px;margin-right:4px"></span>Nacidos muertos</span>
      <span><span style="display:inline-block;width:10px;height:10px;background:#8c1d17;border-radius:2px;margin-right:4px"></span>Mortandad</span>
    </div>
  </div>`;

  // ── Nacimientos por rodeo (resumen) ──
  const porRodeo = {};
  pariciones.forEach(p => {
    const rid = String(p.rodeo_id);
    if (!porRodeo[rid]) porRodeo[rid] = { vivos:0, muertos:0 };
    porRodeo[rid].vivos   += Number(p.nacidos_vivos)   || 0;
    porRodeo[rid].muertos += Number(p.nacidos_muertos) || 0;
  });
  const filasRodeo = Object.entries(porRodeo).map(([rid, v]) => ({
    nombre: rodeoNombre(rid), vivos: v.vivos, muertos: v.muertos,
    total: v.vivos + v.muertos,
    pctMuertos: (v.vivos+v.muertos)>0 ? (v.muertos/(v.vivos+v.muertos)*100) : 0,
  })).sort((a,b)=>b.total-a.total);

  h += `<div class="panel"><div class="panel-title">🐄 Nacimientos por rodeo</div>
    <div class="tw"><table class="dt"><thead><tr>
      <th>Rodeo</th><th class="tc">Nacidos vivos</th><th class="tc">Nacidos muertos</th><th class="tc">Total</th><th class="tc">% muertos al nacer</th>
    </tr></thead><tbody>`;
  filasRodeo.forEach(f => {
    h += `<tr><td><strong>${f.nombre}</strong></td>
      <td class="tc" style="color:var(--green-text)">${fn(f.vivos)}</td>
      <td class="tc" style="color:var(--clay-text)">${fn(f.muertos)}</td>
      <td class="tc">${fn(f.total)}</td>
      <td class="tc">${f.pctMuertos>0?f.pctMuertos.toFixed(1)+'%':'—'}</td></tr>`;
  });
  h += `<tr style="background:var(--bg2);font-weight:800">
    <td>TOTAL</td>
    <td class="tc" style="color:var(--green-text)">${fn(filasRodeo.reduce((s,f)=>s+f.vivos,0))}</td>
    <td class="tc" style="color:var(--clay-text)">${fn(filasRodeo.reduce((s,f)=>s+f.muertos,0))}</td>
    <td class="tc">${fn(filasRodeo.reduce((s,f)=>s+f.total,0))}</td>
    <td class="tc">—</td></tr>`;
  h += '</tbody></table></div></div>';

  // ── Mortandad agrupada por rodeo, separada en secciones por categoría — ANTES
  // era una sola tabla mezclando vacas y terneros en la misma lista (aunque
  // tuviera la columna "categoría", había que escanearla a mano fila por fila
  // para separarlas). Ahora son bloques separados, cada uno con su propio
  // subtotal — "Terneros/as muertos" queda como su propio número, no mezclado.
  const rodeosPorIdCN = Object.fromEntries(rodeosAll.map(r=>[String(r.rodeo_id),r]));
  const mortPorRodeo = {};
  mortandad.forEach(m => {
    const rid = String(m.rodeo_id);
    const esNacidoMuerto = esMortandadPorParicion_(m);
    // OJO — los "nacido muerto" quedan registrados en Mortandad bajo el rodeo
    // de la MADRE (no tienen rodeo de terneros propio, porque nunca llegaron a
    // existir como stock) — pero para esta clasificación por categoría, son
    // mortandad de TERNERO, no de vaca. Se les arma una fila aparte, separada
    // de la mortandad real del rodeo madre, para no mezclarlas.
    const claveFila = esNacidoMuerto ? rid + '__nacidomuerto' : rid;
    if (!mortPorRodeo[claveFila]) {
      const r = rodeosPorIdCN[rid];
      mortPorRodeo[claveFila] = esNacidoMuerto
        ? { nombre: 'Nacidos muertos — ' + (r?.nombre||rodeoNombre(rid)), categoria: 'ternero', cant: 0 }
        : { nombre: r?.nombre||rodeoNombre(rid), categoria: r?.categoria||'—', cant: 0 };
    }
    mortPorRodeo[claveFila].cant += Number(m.cantidad) || 1;
  });
  const todasFilas = Object.values(mortPorRodeo);
  const grupoDe_ = (cat) => {
    const c = String(cat||'').toLowerCase();
    if (c==='ternero'||c==='ternera') return 'Terneros/as';
    if (c==='vaca' || c==='vaquillona') return 'Vacas'; // v301 -- las vaquillonas (rodeos de vientres) cuentan como vacas
    return 'Otras categorías';
  };
  const secciones = { 'Terneros/as': [], 'Vacas': [], 'Otras categorías': [] };
  todasFilas.forEach(f => secciones[grupoDe_(f.categoria)].push(f));

  h += `<div class="panel"><div class="panel-title">☠ Mortandad por rodeo, separada por categoría</div>`;
  if (!todasFilas.length) {
    h += `<p class="helper-text">Sin mortandad para este filtro.</p>`;
  } else {
    ['Terneros/as','Vacas','Otras categorías'].forEach(nombreSeccion => {
      const filas = secciones[nombreSeccion].sort((a,b)=>b.cant-a.cant);
      if (!filas.length) return;
      const totalSeccion = filas.reduce((s,f)=>s+f.cant,0);
      h += `<div style="margin-top:14px"><div style="font-weight:700;font-size:13px;margin-bottom:6px">${nombreSeccion} — total: <span style="color:#8c1d17">${fn(totalSeccion)}</span></div>
        <div class="tw"><table class="dt"><thead><tr><th>Rodeo</th><th>Categoría</th><th class="tc">Cantidad muerta</th></tr></thead><tbody>`;
      filas.forEach(f => {
        h += `<tr><td><strong>${f.nombre}</strong></td><td style="text-transform:capitalize">${f.categoria}</td><td class="tc" style="color:#8c1d17;font-weight:700">${fn(f.cant)}</td></tr>`;
      });
      h += '</tbody></table></div></div>';
    });
    h += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;margin-top:14px;border-top:2px solid var(--border)">
      <div style="font-weight:800">TOTAL GENERAL</div>
      <div style="font-size:16px;font-weight:800;color:#8c1d17">${fn(todasFilas.reduce((s,f)=>s+f.cant,0))}</div>
    </div>`;
  }
  h += `<p class="helper-text" style="margin-top:8px">Los nacidos muertos van en una fila aparte (no se mezclan con las muertes del rodeo madre). En "Vacas" entran los rodeos de vacas y de vaquillonas. La categoría de cada fila es la del <strong>rodeo</strong> (no del animal individual), así que un rodeo mal categorizado en el catálogo va a aparecer en la sección equivocada acá.</p>`;
  h += '</div>';

  // ── Detalle de mortandad (todas las del filtro, más recientes primero) ──
  const mortOrdenada = mortandad.slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  h += `<div class="panel"><div class="panel-title">☠ Detalle de mortandad</div>`;
  if (!mortOrdenada.length) {
    h += `<p class="helper-text">Sin registros de mortandad para este filtro.</p>`;
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr>
      <th>Fecha</th><th>Rodeo</th><th class="tc">Cantidad</th><th>Observación</th>
    </tr></thead><tbody>`;
    mortOrdenada.forEach(m => {
      h += `<tr><td>${fd(m.fecha)}</td><td>${rodeoNombre(m.rodeo_id)}</td><td class="tc">${fn(Number(m.cantidad)||1)}</td><td>${m.observacion||'—'}</td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2">TOTAL</td><td class="tc">${fn(mortOrdenada.reduce((s,m)=>s+(Number(m.cantidad)||1),0))}</td><td></td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  return h;
}

// ══════════════════════════════════════════════════════════════════════
// ANÁLISIS DE MORTANDAD — separa las 3 causas de pérdida de terneros que se
// venían mezclando o había que calcular a mano cruzando hojas: nacidos
// muertos (Pariciones), terneros muertos después de nacer (Mortandad, en el
// rodeo de terneros — excluyendo los nacido-muerto, que están en Mortandad
// pero bajo el rodeo de la MADRE, ver esMortandadPorParicion_) y abortos
// (tabla Abortos). Filtra por fecha (desde/hasta) y campo, y separa todo por
// rodeo de vientre (vaca/vaquillona) — el ternero-rodeo vinculado se resuelve
// por el mismo patrón de nombre "Terneros (<rodeo madre>)" que usa el resto
// del sistema (ver calcularVacasReproductivas_ / exportarAuditoriaReproductivaExcel_).
function buildMortandadAnalisis() {
  const _criaTabs = [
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

  if (!S.cache.pariciones || !S.cache.mortandad || !S.cache.abortos || !S.cache.movimientos || !S.cache.campanas) {
    return h + '<div class="loader"><div class="spinner"></div>Cargando pariciones, mortandad, abortos, movimientos y campañas…</div>';
  }

  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const campanasAll = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
  const campanaFiltro = campanaFiltro321_();
  const campFiltro = S._maCampo || '';
  const rodeoFiltro = S._maRodeo || '';
  const desde = S._maDesde || '';
  const hasta = S._maHasta || '';
  const incluirOtros = !!S._maIncluirOtros;
  const rodeosDisponibles = rodeosAll.filter(r => !campFiltro || String(r.campo_id) === String(campFiltro));

  // Diagnóstico de cobertura — avisa si el catálogo de Campañas tiene huecos
  // (fechas de Pariciones/Mortandad/Abortos que no caen en ninguna campaña
  // definida). Esto reemplaza tener que adivinar "qué registro hay que
  // arreglar": no hay que tocar Pariciones/Mortandad/Abortos, hay que
  // completar el catálogo de Campañas.
  const diagCobertura = diagnosticoCoberturaCampanas_();
  if (diagCobertura) {
    h += `<div class="panel" style="border:1.5px solid var(--clay);background:rgba(200,150,40,0.08)">
      <div class="panel-title" style="color:var(--clay-text)">⚠ Faltan campañas definidas</div>
      <p class="helper-text">Hay <strong>${fn(diagCobertura.cantidad)}</strong> registros (${Object.entries(diagCobertura.porTipo).map(([t,n])=>`${n} de ${t}`).join(', ')}) con fecha entre <strong>${fd(diagCobertura.desde)}</strong> y <strong>${fd(diagCobertura.hasta)}</strong> que no caen dentro de ninguna campaña del catálogo — quedan afuera de cualquier filtro por campaña hasta que la definas. No hace falta tocar esos registros: andá a <button class="btn btn-secondary btn-sm" onclick="goto('campanas')" style="margin:0 2px">📅 Campañas</button> y cargá la que falte cubriendo ese rango de fechas.</p>
    </div>`;
  }

  h += `<div style="margin-bottom:14px;display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn btn-secondary btn-sm" onclick="exportarMortandadAnalisisExcel_()" title="Descarga un Excel con el resumen y el detalle de nacidos muertos, terneros muertos post-nacimiento y abortos">📊 Exportar a Excel</button>
    <button class="btn btn-secondary btn-sm" onclick="exportarPerdidasReproductivasExcel_()" title="Descarga un Excel con la cuenta por rodeo (de la preñada al ternero al pie), las pérdidas de terneros agrupadas por causa y el detalle de cada registro. Usa el período elegido abajo; si no elegís ninguno, la campaña más reciente que ya tenga partos.">📥 Pérdidas reproductivas (Excel)</button>
  </div>`;
  h += `<div class="panel">
    <div class="panel-title">☠ Análisis de Mortandad — nacidos muertos, terneros muertos y abortos</div>
    <p class="helper-text" style="margin-bottom:14px">Separa las tres causas de pérdida que se suelen mezclar: <strong>nacidos muertos</strong> (mortinatos cargados en Pariciones), <strong>terneros muertos después de nacer</strong> (Mortandad cargada en el rodeo propio del ternero, ya con su alta) y <strong>abortos</strong> (vacas/vaquillonas que perdieron la preñez, tabla Abortos). Separado por rodeo de vientre.</p>
    <div class="fgrid" style="margin-bottom:6px">
      <div class="fg"><label>Campaña</label>
        <select onchange="
          const c=(S.cache.campanas||[]).find(x=>String(x.campana_id)===this.value);
          S._maCampana=this.value;
          if (c) { S._maDesde=c.fecha_inicio||''; S._maHasta=c.fecha_fin||today(); }
          render()">
          <option value="">Todas (usar Desde/Hasta manual)</option>
          ${campanasAll.map(c=>`<option value="${c.campana_id}" ${String(campanaFiltro)===String(c.campana_id)?'selected':''}>${c.nombre}${campEsActivaNombre314_(c.nombre)?' (activa)':(!c.fecha_fin?' (en curso)':'')}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Campo</label>
        <select onchange="S._maCampo=this.value;S._maRodeo='';render()">
          <option value="">Todos los campos</option>
          ${campos.map(c=>`<option value="${c.campo_id}" ${String(campFiltro)===String(c.campo_id)?'selected':''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Rodeo (de vientre)</label>
        <select onchange="S._maRodeo=this.value;render()">
          <option value="">Todos los rodeos</option>
          ${rodeosDisponibles.filter(r=>{const c=(r.categoria||'').toLowerCase();return c==='vaca'||c==='vaquillona';}).map(r=>`<option value="${r.rodeo_id}" ${String(rodeoFiltro)===String(r.rodeo_id)?'selected':''}>${r.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Desde</label><input type="date" value="${desde}" onchange="S._maCampana='';S._maDesde=this.value;render()"></div>
      <div class="fg"><label>Hasta</label><input type="date" value="${hasta}" onchange="S._maCampana='';S._maHasta=this.value;render()"></div>
    </div>
    <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text2);margin-top:8px;cursor:pointer">
      <input type="checkbox" ${incluirOtros?'checked':''} onchange="S._maIncluirOtros=this.checked;render()">
      Incluir rodeos de terneros "pooled" sin vínculo a un rodeo madre por nombre (ej. "Terneros 2026") en el total — recomendado dejarlo desmarcado; si ya filtraste por Campaña, el filtro de fecha ya separa correctamente los animales de otra campaña aunque compartan rodeo
    </label>
    ${(desde||hasta||campFiltro||rodeoFiltro||campanaFiltro) ? `<button class="btn btn-secondary btn-sm" style="margin-top:8px" onclick="S._maCampo='';S._maRodeo='';S._maDesde='';S._maHasta='';S._maCampana='';render()">✕ Limpiar filtros</button>` : ''}
  </div>`;

  const { filas, otros, totalNacidosMuertos, totalTernerosMuertos, totalAbortos, totalTrasladas, totalNacidosVivosScope, totalMuertasPrenadas,
          detalleNacidosMuertos, detalleTernerosMuertos, detalleAbortos } = calcularMortandadAnalisis_(campFiltro, rodeoFiltro, desde, hasta, incluirOtros, campanaFiltro321_());

  // ── KPIs ──
  // "Paridas" acá = nacidos vivos + nacidos muertos, en el mismo alcance de
  // filtros — es el denominador para "% de las paridas que se perdieron",
  // pedido explícitamente para que el número frío tenga contexto.
  const totalParidasScope = totalNacidosVivosScope + totalNacidosMuertos;
  const pctParidas = (n) => totalParidasScope > 0 ? fn(n/totalParidasScope*100, 1) + '%' : '—';
  const totalPerdidos = totalNacidosMuertos + totalTernerosMuertos;
  h += `<div class="kpi-grid" style="margin-bottom:16px">
    <div class="kpi-card"><div class="kpi-label">Nacidos muertos</div><div class="kpi-value" style="color:var(--clay-text)">${fn(totalNacidosMuertos)} <span style="font-size:14px;font-weight:600;color:var(--text3)">(${pctParidas(totalNacidosMuertos)})</span></div></div>
    <div class="kpi-card"><div class="kpi-label">Terneros muertos post-nac.</div><div class="kpi-value" style="color:#8c1d17">${fn(totalTernerosMuertos)} <span style="font-size:14px;font-weight:600;color:var(--text3)">(${pctParidas(totalTernerosMuertos)})</span></div></div>
    <div class="kpi-card"><div class="kpi-label">Abortos</div><div class="kpi-value" style="color:var(--bordeaux)">${fn(totalAbortos)}</div></div>
    <div class="kpi-card"><div class="kpi-label">No van a nacer (${campanaFiltro?'salieron sin parir':'trasladada/vendida'})</div><div class="kpi-value" style="color:var(--text2)">${fn(totalTrasladas)}</div></div>
    ${campanaFiltro ? `<div class="kpi-card"><div class="kpi-label">Preñadas que murieron</div><div class="kpi-value" style="color:var(--text2)">${fn(totalMuertasPrenadas||0)}</div></div>` : ''}
    <div class="kpi-card"><div class="kpi-label">Total terneros perdidos</div><div class="kpi-value">${fn(totalPerdidos)} <span style="font-size:14px;font-weight:600;color:var(--text3)">(${pctParidas(totalPerdidos)})</span></div></div>
  </div>
  <div style="font-size:11px;color:var(--text3);margin:-8px 0 16px">${campanaFiltro ? 'Campaña elegida: cada registro cuenta en SU campaña. Abortos, "No van a nacer" y "Preñadas que murieron" son los mismos de Estado de Vientres y del Dashboard de Cría. ' : '⚠ Sin campaña elegida se mezclan campañas. '}% sobre el total de paridas en este mismo filtro (${fn(totalParidasScope)} = ${fn(totalNacidosVivosScope)} nacidos vivos + ${fn(totalNacidosMuertos)} nacidos muertos). Abortos y "No van a nacer" no tienen % porque esas vacas nunca llegaron a parir — no forman parte del total de paridas.</div>`;

  // ── Tabla por rodeo de vientre ──
  h += `<div class="panel"><div class="panel-title">Por rodeo de vientre</div>`;
  if (!filas.length && !otros.length) {
    h += `<div class="empty-state"><span class="ico">◌</span><div class="msg">Sin nacidos muertos, mortandad de terneros ni abortos para este filtro.</div></div>`;
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr>
      <th>Rodeo (madre)</th><th>Campo</th><th class="tc">Nacidos muertos</th><th class="tc">Terneros muertos post-nac.</th><th class="tc">Abortos</th><th class="tc">No van a nacer</th><th class="tc">Total pérdidas</th>
    </tr></thead><tbody>`;
    filas.forEach(f => {
      h += `<tr><td><strong>${f.nombre}</strong></td><td>${f.campo}</td>
        <td class="tc" style="color:var(--clay-text)">${f.nacidosMuertos||'—'}</td>
        <td class="tc" style="color:#8c1d17">${f.ternerosMuertos||'—'}</td>
        <td class="tc" style="color:var(--bordeaux)">${f.abortos||'—'}</td>
        <td class="tc" style="color:var(--text2)">${f.trasladas||'—'}</td>
        <td class="tc" style="font-weight:700">${fn(f.nacidosMuertos+f.ternerosMuertos+f.abortos)}</td></tr>`;
    });
    if (otros.ternerosMuertos > 0) {
      h += `<tr style="${incluirOtros?'':'opacity:.55'}"><td><strong>Otros rodeos de terneros</strong> ${incluirOtros?'':'<span class="helper-text">(no sumado al total)</span>'}</td><td>—</td>
        <td class="tc">—</td>
        <td class="tc" style="color:#8c1d17">${otros.ternerosMuertos}</td>
        <td class="tc">—</td>
        <td class="tc">—</td>
        <td class="tc" style="font-weight:700">${fn(otros.ternerosMuertos)}</td></tr>`;
      h += `<tr><td colspan="7"><span class="helper-text">"Otros rodeos de terneros" = mortandad en rodeos de terneros que no se pudieron vincular a un rodeo de vientre por nombre (ej. rodeos pooled como "Terneros/as", "Terneros 2026") — pueden ser stock de otra campaña, por eso ${incluirOtros?'están incluidos en el total porque tildaste el check de arriba':'NO se suman al total salvo que tildes el check de arriba'}. Ver detalle más abajo.</span></td></tr>`;
    }
    const totFilas = filas.reduce((s,f)=>s+f.nacidosMuertos+f.ternerosMuertos+f.abortos,0) + (incluirOtros ? otros.ternerosMuertos : 0);
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="2">TOTAL</td>
      <td class="tc" style="color:var(--clay-text)">${fn(totalNacidosMuertos)}</td>
      <td class="tc" style="color:#8c1d17">${fn(totalTernerosMuertos)}</td>
      <td class="tc" style="color:var(--bordeaux)">${fn(totalAbortos)}</td>
      <td class="tc" style="color:var(--text2)">${fn(totalTrasladas)}</td>
      <td class="tc">${fn(totFilas)}</td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  // ── Detalle: Nacidos muertos ──
  h += `<div class="panel"><div class="panel-title">🐣 Detalle — Nacidos muertos</div>`;
  if (!detalleNacidosMuertos.length) {
    h += `<p class="helper-text">Sin nacidos muertos para este filtro.</p>`;
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo (madre)</th><th class="tc">Cantidad</th><th>Observación</th></tr></thead><tbody>`;
    detalleNacidosMuertos.forEach(p => {
      h += `<tr><td>${fd(p.fecha)}</td><td>${rodeoNombre(p.rodeo_id)}</td><td class="tc">${fn(Number(p.nacidos_muertos)||0)}</td><td>${p.observacion||'—'}</td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2">TOTAL</td><td class="tc">${fn(totalNacidosMuertos)}</td><td></td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  // ── Detalle: Terneros muertos post-nacimiento ──
  h += `<div class="panel"><div class="panel-title">☠ Detalle — Terneros muertos post-nacimiento</div>`;
  if (!detalleTernerosMuertos.length) {
    h += `<p class="helper-text">Sin mortandad de terneros para este filtro.</p>`;
  } else {
    const sinVinculo = detalleTernerosMuertos.filter(m=>!m._vinculoMadre).length;
    if (sinVinculo) h += `<p class="helper-text" style="margin-bottom:8px">⚠ ${sinVinculo} de estos ${sinVinculo===1?'está':'están'} en un rodeo de terneros "pooled" (ej. por campaña) que no se puede vincular a un rodeo de vientre puntual — aparecen en "Otros rodeos de terneros" en la tabla de arriba, marcados abajo como "— sin vínculo —".</p>`;
    h += `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo</th><th class="tc">Cantidad</th><th>Observación</th><th>Rodeo madre vinculado</th></tr></thead><tbody>`;
    let totalDetalleTernerosMuertos = 0;
    detalleTernerosMuertos.forEach(m => {
      const cant = Number(m.cantidad)||1;
      totalDetalleTernerosMuertos += cant;
      h += `<tr><td>${fd(m.fecha)}</td><td>${rodeoNombre(m.rodeo_id)}</td><td class="tc">${fn(cant)}</td><td>${m.observacion||'—'}</td><td>${m._vinculoMadre || '<span style="color:var(--clay-text)">— sin vínculo —</span>'}</td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2">TOTAL</td><td class="tc">${fn(totalDetalleTernerosMuertos)}</td><td></td><td></td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  // ── Detalle: Abortos ──
  h += `<div class="panel"><div class="panel-title">⊘ Detalle — Abortos</div>`;
  if (!detalleAbortos.length) {
    h += `<p class="helper-text">Sin abortos para este filtro.</p>`;
  } else {
    const legacyCount = detalleAbortos.filter(a=>a._legacy).length;
    if (legacyCount) h += `<p class="helper-text" style="margin-bottom:8px">⚠ ${legacyCount} de estos ${legacyCount===1?'fue detectado':'fueron detectados'} por texto "aborto" en Movimientos, sin registro formal en la tabla Abortos (marcados abajo). Si querés que queden prolijos, podés recargarlos desde la pantalla de Abortos.</p>`;
    h += `<div class="tw"><table class="dt"><thead><tr><th>Fecha</th><th>Rodeo</th><th>Caravana</th><th>Observación</th><th>Origen</th></tr></thead><tbody>`;
    detalleAbortos.forEach(a => {
      h += `<tr><td>${fd(a.fecha)}</td><td>${rodeoNombre(a.rodeo_id)}</td><td>${a.caravana_vaca||'—'}</td><td>${a.observacion||'—'}</td><td>${a._legacy ? '<span style="color:var(--clay-text)">Movimientos (sin [abid])</span>' : 'Abortos'}</td></tr>`;
    });
    h += `<tr style="background:var(--bg2);font-weight:800"><td colspan="2">TOTAL</td><td></td><td class="tc">${fn(totalAbortos)}</td><td></td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  return h;
}

// Une los abortos con registro FORMAL (tabla Abortos, vinculados a su Traslado
// por [abid:<id>]) con los abortos "legacy" — cargados directo como Traslado
// en Movimientos con "aborto" en la observación, pero SIN pasar nunca por el
// formulario de Abortos (típicamente porque se cargaron antes de que existiera
// esa función, o a mano). Sin esto, el análisis de mortandad los ignoraba por
// completo — en la campaña actual, 10 de 12 abortos reales están sólo acá.
function abortosCompletos_() {
  const abortosReal = S.cache.abortos || [];
  const movimientos = S.cache.movimientos || [];
  const abidsCubiertos = new Set(
    abortosReal.map(a => String(a.aborto_id)).filter(Boolean)
  );
  const legacy = movimientos.filter(m => {
    const obs = String(m.observaciones || '');
    if (!/aborto/i.test(obs)) return false;
    const match = /\[abid:(\d+)\]/.exec(obs);
    if (match && abidsCubiertos.has(match[1])) return false; // ya está en la tabla Abortos, no duplicar
    return true;
  }).map(m => {
    const caravanaMatch = /caravana\s*([\w\d]+)/i.exec(String(m.observaciones||''));
    return {
      fecha: m.fecha,
      rodeo_id: m.rodeo_origen_id,
      caravana_vaca: caravanaMatch ? caravanaMatch[1] : '',
      observacion: m.observaciones || '',
      _legacy: true, // sin registro formal en Abortos — detectado en Movimientos
    };
  });
  return [...abortosReal.map(a => ({...a, _legacy: false})), ...legacy];
}

// Motor de cálculo compartido entre la pantalla y el export a Excel — así los
// dos SIEMPRE dan el mismo número (mismo criterio que ya se usa en el resto
// del sistema para Dashboard/Auditoría, ver nota de calcularVacasReproductivas_).
// Clasifica una salida de vacas según lo que dice la observación del traslado.
function clasePerdidaTraslado_(obs) {
  const o = String(obs || '');
  if (/guach/i.test(o)) return 'Madre de guacho';
  if (/pari[óo](?![a-záéíóúñ])/i.test(o)) return 'Parió';
  if (/posible aborto/i.test(o)) return 'Posible aborto no detectado';
  return 'Salida real';
}
// v321 -- campanaId (opcional): con campaña elegida, (1) cada registro va a su campaña
// (campanaEfectiva_, no solo la fecha: los terneros 2025 muertos el 31/03, 30/04 y 31/05
// son de 2025/2026) y (2) Abortos, "No van a nacer" y preñadas muertas salen de Estado de
// Vientres — los mismos números que el Dashboard de Cría ("¿Qué pasó con las preñadas?").
// v321 -- Análisis de Mortandad abre en la campaña ACTIVA (antes "Todas": mezclaba campañas)
function campanaFiltro321_() {
  if (S._maCampana === undefined || S._maCampana === null) {
    const act = (S.cache.campanas || []).find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
    if (act) { S._maCampana = String(act.campana_id); S._maDesde = act.fecha_inicio || ''; S._maHasta = act.fecha_fin || today(); }
    else S._maCampana = '';
  }
  return S._maCampana || '';
}
function calcularMortandadAnalisis_(campFiltro, rodeoFiltro, desde, hasta, incluirOtros, campanaId) {
  const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
  const pariciones = S.cache.pariciones || [];
  const mortandad = S.cache.mortandad || [];
  const abortos = abortosCompletos_();

  const rodeoMatch_ = (rodeoId) => {
    if (rodeoFiltro) return String(rodeoId) === String(rodeoFiltro);
    if (campFiltro) {
      const r = rodeosAll.find(x => String(x.rodeo_id) === String(rodeoId));
      return r && String(r.campo_id) === String(campFiltro);
    }
    return true;
  };
  const fechaMatch_ = (fecha, cid) => {
    if (campanaId) return campanaEfectiva_(fecha, cid) === String(campanaId) && (!hasta || (fecha||'') <= hasta);
    if (desde && (fecha||'') < desde) return false;
    if (hasta && (fecha||'') > hasta) return false;
    return true;
  };

  const madres = rodeosAll.filter(r => {
    const cat = (r.categoria||'').toLowerCase();
    return (cat==='vaca'||cat==='vaquillona') && rodeoMatch_(r.rodeo_id);
  });

  const detalleNacidosMuertos = pariciones.filter(p => rodeoMatch_(p.rodeo_id) && fechaMatch_(p.fecha, p.campana_id) && (Number(p.nacidos_muertos)||0) > 0)
    .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  const detalleAbortos = abortos.filter(a => rodeoMatch_(a.rodeo_id) && fechaMatch_(a.fecha, a.campana_id) && !(campanaId && a._legacy)) // v321 -- con campaña: solo la tabla Abortos (como Estado de Vientres)
    .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));

  // Nacidos vivos totales en el mismo alcance (campo/rodeo/fecha) — sirve de
  // denominador para los porcentajes: "% de las paridas que se perdieron".
  const totalNacidosVivosScope = pariciones.filter(p => rodeoMatch_(p.rodeo_id) && fechaMatch_(p.fecha, p.campana_id))
    .reduce((s,p)=>s+(Number(p.nacidos_vivos)||0),0);

  // "No van a nacer" — preñadas que salieron del rodeo (traslado o venta) en el
  // rango de fechas, SIN contar las que ya están explicadas por otra columna
  // (vacía, ya vinculada a un Aborto, o ya vinculada a una Parición — mismo
  // criterio que Estado de Vientres, vía trasladoNoRestaPrenadas_). El aborto
  // en sí ya se cuenta aparte en "Abortos"; esta columna es la vaca que se fue
  // por sanidad/descarte sin haber parido ni abortado formalmente.
  const idxAbortosCaravanaMA = indiceAbortosPorCaravana_();
  // Solo cuentan los rodeos que alguna vez tuvieron preñadas en un Tacto final: un rodeo sin
  // tacto (ej. Vaquillonas 2025) nunca estuvo entre las preñadas, así que sus salidas no
  // son "preñadas que no van a nacer".
  const rodeosConPrenadas_ = new Set((S.cache.tactos || []).filter(t => t.tipo_tacto === 'Tacto final' && (Number(t.prenadas) || 0) > 0).map(t => String(t.rodeo_id)));
  const trasladasPorMadre = {};
  const detalleTrasladas = []; // detalle de cada traslado/venta que suma a "No van a nacer"
  (S.cache.movimientos||[]).forEach(m => {
    if (m.tipo!=='Traslado en bloque' && m.tipo!=='Traslado individual') return;
    if (!fechaMatch_(m.fecha, m.campana_id)) return;
    if (!rodeoMatch_(m.rodeo_origen_id)) return;
    const rOrig = rodeosAll.find(r=>String(r.rodeo_id)===String(m.rodeo_origen_id));
    if (!rOrig) return;
    if (!rodeosConPrenadas_.has(String(rOrig.rodeo_id))) return;
    const catOrig = (rOrig.categoria||'').toLowerCase();
    if (catOrig!=='vaca' && catOrig!=='vaquillona') return;
    // Si el DESTINO también es un rodeo de vacas/vaquillonas, es una
    // redistribución interna (sigue en el sistema reproductivo, solo cambió
    // de rodeo) — no es una pérdida, no cuenta acá. Solo cuenta si sale del
    // pool de cría de verdad (venta, descarte, sanidad terminal).
    const rDest = rodeosAll.find(r=>String(r.rodeo_id)===String(m.rodeo_destino_id));
    const catDest = (rDest?.categoria||'').toLowerCase();
    if (catDest==='vaca' || catDest==='vaquillona') return;
    const cant = Number(m.cantidad)||0;
    if (trasladoNoRestaPrenadas_(m, idxAbortosCaravanaMA)) {
      // Parió y salió después: no se cuenta en "No van a nacer" ni se resta de las preñadas,
      // pero se lista (clase "Parió") para que el Excel muestre dónde quedó.
      if (cant > 0 && clasePerdidaTraslado_(m.observaciones) === 'Parió') detalleTrasladas.push({ fecha: m.fecha, rodeoId: m.rodeo_origen_id, origen: rOrig.nombre, destino: rDest ? rDest.nombre : rodeoNombre(m.rodeo_destino_id), tipo: m.tipo, cant, obs: m.observaciones || '', id: m.movimiento_id, clase: 'Parió' });
      return;
    }
    if (cant<=0) return;
    trasladasPorMadre[String(m.rodeo_origen_id)] = (trasladasPorMadre[String(m.rodeo_origen_id)]||0) + cant;
    detalleTrasladas.push({ fecha: m.fecha, rodeoId: m.rodeo_origen_id, origen: rOrig.nombre, destino: rDest ? rDest.nombre : rodeoNombre(m.rodeo_destino_id), tipo: m.tipo, cant, obs: m.observaciones || '', id: m.movimiento_id, clase: clasePerdidaTraslado_(m.observaciones) });
  });
  (S.cache.ventas||[]).forEach(v => {
    if (!fechaMatch_(v.fecha_salida, v.campana_id)) return;
    if (!rodeoMatch_(v.rodeo_id)) return;
    const rOrig = rodeosAll.find(r=>String(r.rodeo_id)===String(v.rodeo_id));
    if (!rOrig) return;
    if (!rodeosConPrenadas_.has(String(rOrig.rodeo_id))) return;
    const catOrig = (rOrig.categoria||'').toLowerCase();
    if (catOrig!=='vaca' && catOrig!=='vaquillona') return;
    trasladasPorMadre[String(v.rodeo_id)] = (trasladasPorMadre[String(v.rodeo_id)]||0) + (Number(v.cant_animales)||0);
    if ((Number(v.cant_animales)||0) > 0) detalleTrasladas.push({ fecha: v.fecha_salida, rodeoId: v.rodeo_id, origen: rOrig.nombre, destino: 'Venta directa' + (v.comprador ? ' — ' + v.comprador : ''), tipo: 'Venta', cant: Number(v.cant_animales)||0, obs: v.observaciones || v.observacion || '', id: v.venta_id, clase: 'Salida real' });
  });
  let totalTrasladas = Object.values(trasladasPorMadre).reduce((s,n)=>s+n,0);

  // Terneros muertos post-nacimiento: mortandad en rodeos ternero/ternera,
  // excluyendo los nacido-muerto (esos ya están en Pariciones, no acá).
  const rodeosTerneroCat = rodeosAll.filter(r => { const c=(r.categoria||'').toLowerCase(); return c==='ternero'||c==='ternera'; });
  const mortTerneros = mortandad.filter(m => !esMortandadPorParicion_(m) && fechaMatch_(m.fecha, m.campana_id) &&
    rodeosTerneroCat.some(r => String(r.rodeo_id) === String(m.rodeo_id)));

  // Vincula cada rodeo de terneros a su rodeo madre por el patrón de nombre
  // "Terneros (<madre>)" — mismo patrón que usa el resto del sistema.
  const ternerosPorMadre = {}; // madreRodeoId -> [mortandad...]
  const otrosTerneros = [];
  mortTerneros.forEach(m => {
    const rodeoTernero = rodeosAll.find(r => String(r.rodeo_id) === String(m.rodeo_id));
    // Si el rodeo del ternero se llama "Terneros (X)", la madre es el rodeo "X".
    let madreDirecta = null;
    if (rodeoTernero) {
      const match = /^Terneros \((.+)\)$/.exec(rodeoTernero.nombre);
      if (match) madreDirecta = rodeosAll.find(r => r.nombre === match[1] && String(r.campo_id) === String(rodeoTernero.campo_id));
    }
    if (madreDirecta && rodeoMatch_(madreDirecta.rodeo_id)) {
      const key = String(madreDirecta.rodeo_id);
      if (!ternerosPorMadre[key]) ternerosPorMadre[key] = [];
      ternerosPorMadre[key].push(m);
    } else if (!madreDirecta && rodeoMatch_(m.rodeo_id)) {
      // No se pudo vincular a una madre — pooled/genérico (ej. "Terneros/as", "Terneros 2026").
      otrosTerneros.push(m);
    }
    // Si madreDirecta existe pero NO matchea el filtro actual (campo/rodeo elegido
    // es otro), el registro queda afuera — correcto, no debe contarse en este filtro.
  });

  let ev321 = null;
  if (campanaId) {
    try {
      const corteEV = (hasta && hasta < today()) ? hasta : today();
      const rEV = calcularVacasReproductivas_(campFiltro || '', corteEV, campanaId);
      ev321 = {};
      (rEV.filas || []).filter(f => !f.sinTactoFinal).forEach(f => {
        const sal = (f.salidasExternas && f.salidasExternas.cabezas) || 0;
        ev321[String(f.rodeoId)] = { abortos: Number(f.abortos) || 0, salieron: Math.max(0, sal - Math.min(f.madresGuacho || 0, sal)), muertas: Number(f.muertas) || 0 };
      });
    } catch (e) { ev321 = null; }
  }
  const filas = madres.map(madre => {
    const nacidosMuertos = detalleNacidosMuertos.filter(p => String(p.rodeo_id)===String(madre.rodeo_id)).reduce((s,p)=>s+(Number(p.nacidos_muertos)||0),0);
    const abortosCant = detalleAbortos.filter(a => String(a.rodeo_id)===String(madre.rodeo_id)).length;
    const ternerosMuertos = (ternerosPorMadre[String(madre.rodeo_id)]||[]).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
    const trasladas = trasladasPorMadre[String(madre.rodeo_id)] || 0;
    const e = ev321 && ev321[String(madre.rodeo_id)];
    if (ev321) return { nombre: madre.nombre, campo: campoNombre(madre.campo_id), nacidosMuertos, ternerosMuertos, abortos: e ? e.abortos : 0, trasladas: e ? e.salieron : 0, muertasPrenadas: e ? e.muertas : 0 };
    return { nombre: madre.nombre, campo: campoNombre(madre.campo_id), nacidosMuertos, ternerosMuertos, abortos: abortosCant, trasladas, muertasPrenadas: 0 };
  }).filter(f => f.nacidosMuertos + f.ternerosMuertos + f.abortos + f.trasladas + f.muertasPrenadas > 0)
    .sort((a,b)=>(b.nacidosMuertos+b.ternerosMuertos+b.abortos+b.trasladas)-(a.nacidosMuertos+a.ternerosMuertos+a.abortos+a.trasladas));

  const totalNacidosMuertos = detalleNacidosMuertos.reduce((s,p)=>s+(Number(p.nacidos_muertos)||0),0);
  const totalAbortos = ev321 ? filas.reduce((s, f) => s + f.abortos, 0) : detalleAbortos.length;
  const totalMuertasPrenadas = filas.reduce((s, f) => s + (f.muertasPrenadas || 0), 0);
  const otrosCant = otrosTerneros.reduce((s,m)=>s+(Number(m.cantidad)||1),0);
  const totalTernerosMuertos = filas.reduce((s,f)=>s+f.ternerosMuertos,0) + (incluirOtros ? otrosCant : 0);

  const detalleTernerosMuertos = mortTerneros.filter(m => {
    // Sólo lo que efectivamente entró en el conteo (matcheó el filtro, directo u "otros")
    const rodeoTernero = rodeosAll.find(r => String(r.rodeo_id) === String(m.rodeo_id));
    let madreDirecta = null;
    if (rodeoTernero) {
      const match = /^Terneros \((.+)\)$/.exec(rodeoTernero.nombre);
      if (match) madreDirecta = rodeosAll.find(r => r.nombre === match[1] && String(r.campo_id) === String(rodeoTernero.campo_id));
    }
    return madreDirecta ? rodeoMatch_(madreDirecta.rodeo_id) : rodeoMatch_(m.rodeo_id);
  }).map(m => {
    // Tag informativo — a qué rodeo madre se vinculó (por el patrón "Terneros (<madre>)"),
    // o null si es un rodeo "pooled" (ej. "Terneros 2026") que no se puede vincular a
    // una madre puntual. Se muestra en pantalla y en el Excel para que no quede oculto
    // por qué algo cae en "Otros rodeos de terneros".
    const rodeoTernero = rodeosAll.find(r => String(r.rodeo_id) === String(m.rodeo_id));
    let madreDirecta = null;
    if (rodeoTernero) {
      const match = /^Terneros \((.+)\)$/.exec(rodeoTernero.nombre);
      if (match) madreDirecta = rodeosAll.find(r => r.nombre === match[1] && String(r.campo_id) === String(rodeoTernero.campo_id));
    }
    return { ...m, _vinculoMadre: madreDirecta ? madreDirecta.nombre : null };
  }).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));

  if (ev321) totalTrasladas = filas.reduce((s, f) => s + f.trasladas, 0); // v321 -- = "Salieron sin parir" del Dashboard (sin madres de guacho, que parieron)
  return {
    filas, otros: { ternerosMuertos: otrosCant }, totalMuertasPrenadas,
    totalNacidosMuertos, totalTernerosMuertos, totalAbortos, totalTrasladas, totalNacidosVivosScope,
    detalleNacidosMuertos, detalleTernerosMuertos, detalleAbortos,
    detalleTrasladas: detalleTrasladas.filter(d => !ev321 || d.clase !== 'Madre de guacho').sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))),
  };
}

// Hoja "No van a nacer": cada salida de vacas/vaquillonas (traslado o venta), con una
// CLASIFICACIÓN que dice si se resta o no de las preñadas y por qué, y subtotales por clase.
// Columnas: A Fecha · B Rodeo origen · C Destino · D Tipo · E Cabezas · F ¿Después del último
// tacto? · G Clasificación · H Observación · I ID. (El Excel de Pérdidas reproductivas usa
// estas columnas en sus fórmulas: no moverlas.)
const CLASES_SALIDA_ = {
  'Parió': 'Parió y salió después — NO se resta de las preñadas (su parición ya está en "Parieron")',
  'Madre de guacho': 'Madre de guacho — se resta (parió, pero su ternero guacho no está en Pariciones)',
  'Posible aborto no detectado': 'Posible aborto no detectado — se resta (no está en la tabla Abortos)',
  'Salida real': 'Salida real (sanidad, descarte, flaca, tuberculina, venta…) — se resta',
};
function hojaNoVanANacer_(XLSX, detalle, filtroTxt, st) {
  const fechaTactoFinal = {};
  (S.cache.tactos || []).filter(t => t.tipo_tacto === 'Tacto final').forEach(t => {
    const k = String(t.rodeo_id);
    if (!fechaTactoFinal[k] || String(t.fecha) > fechaTactoFinal[k]) fechaTactoFinal[k] = String(t.fecha);
  });
  const hd = ['Fecha','Rodeo origen','Destino','Tipo','Cabezas','¿Después del último tacto?','Clasificación','Observación','ID'];
  const NCOL = hd.length;
  const aoa = [
    ['No van a nacer — vacas/vaquillonas que salieron de un rodeo con preñadas (traslado a un rodeo que no es de vacas, o venta)'],
    ['Cómo leerla: la columna G dice qué es cada salida y si se resta o no de las preñadas. "Parió" NO se resta (la vaca ya figura como parida); "Madre de guacho", "Posible aborto no detectado" y "Salida real" SÍ se restan. Solo cuentan las marcadas "Sí" en F (preñadas confirmadas por el último tacto final). Filtros: ' + filtroTxt],
    [],
    hd,
  ];
  const orden = ['Parió','Madre de guacho','Posible aborto no detectado','Salida real'];
  const det = detalle.slice().sort((a,b) => orden.indexOf(a.clase) - orden.indexOf(b.clase) || String(a.origen).localeCompare(String(b.origen)) || String(b.fecha).localeCompare(String(a.fecha)));
  det.forEach(d => {
    const ft = fechaTactoFinal[String(d.rodeoId)];
    const desp = !ft ? 'Sin tacto final' : (String(d.fecha) >= ft ? 'Sí' : 'No');
    aoa.push([fd(d.fecha), d.origen, d.destino, d.tipo, d.cant, desp, d.clase || 'Salida real', d.obs, d.id == null ? '' : d.id]);
  });
  const n = det.length, r0 = 5, rl = 4 + n;
  const suma = (clase) => n ? { f: `SUMIFS(E${r0}:E${rl},G${r0}:G${rl},"${clase}",F${r0}:F${rl},"Sí")` } : 0;
  aoa.push(['TOTAL de la lengüeta (todas las filas)','','','', n ? { f: `SUM(E${r0}:E${rl})` } : 0,'','','','']);
  aoa.push(['Parió y salió — NO se resta de las preñadas','','','', suma('Parió'),'','','','']);
  aoa.push(['Madre de guacho — se resta','','','', suma('Madre de guacho'),'','','','']);
  aoa.push(['Posible aborto no detectado — se resta','','','', suma('Posible aborto no detectado'),'','','','']);
  aoa.push(['Salida real — se resta','','','', suma('Salida real'),'','','','']);
  const f0 = 4 + n + 3; // fila (1-based) de "Madre de guacho"
  aoa.push(['= SALIERON SIN PARIR (lo que se resta de las preñadas)','','','', n ? { f: `SUM(E${f0}:E${f0+2})` } : 0,'','','','']);
  aoa.push(['Salidas ANTES del último tacto (ya contempladas en el tacto, no se restan)','','','', n ? { f: `SUMIFS(E${r0}:E${rl},F${r0}:F${rl},"No")` } : 0,'','','','']);
  const ws = XLSX.utils.aoa_to_sheet(aoa.map(r => r.map(v => (v && typeof v === 'object') ? '' : v)));
  aoa.forEach((r, i) => r.forEach((v, c) => {
    if (v && typeof v === 'object' && v.f) ws[XLSX.utils.encode_cell({ r:i, c })] = { t:'n', f: v.f };
  }));
  ws['!cols'] = [{wch:12},{wch:20},{wch:30},{wch:18},{wch:9},{wch:15},{wch:46},{wch:46},{wch:8}];
  ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:NCOL-1} }, { s:{r:1,c:0}, e:{r:1,c:NCOL-1} }];
  ws['!rows'] = []; ws['!rows'][1] = { hpt: 62 };
  const estilar = (r, style) => { for (let c = 0; c < NCOL; c++) { const a = XLSX.utils.encode_cell({ r, c }); if (!ws[a]) ws[a] = { t:'s', v:'' }; ws[a].s = style; } };
  estilar(0, st.titulo); estilar(3, st.header);
  ws[XLSX.utils.encode_cell({r:1,c:0})].s = { alignment:{ wrapText:true, vertical:'top' } };
  for (let i = 0; i < n; i++) estilar(4 + i, st.row);
  for (let k = 0; k < 7; k++) estilar(4 + n + k, st.total);
  for (let k = 0; k < 7; k++) ws['!merges'].push({ s: { r: 4 + n + k, c: 0 }, e: { r: 4 + n + k, c: 3 } }); // v327 -- el texto del total se lee entero
  ws['!ref'] = XLSX.utils.encode_range({ s:{r:0,c:0}, e:{r:4+n+6,c:NCOL-1} });
  ws['!autofilter'] = { ref: `A4:I${Math.max(5, rl)}` };
  return ws;
}

async function exportarMortandadAnalisisExcel_() {
  toast('Generando Excel de análisis de mortandad... puede tardar unos segundos', 'ok');
  try {
    if (!window.XLSX || !window.__xlsxStyleLoaded) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
        s.onload = () => { window.__xlsxStyleLoaded = true; resolve(); };
        s.onerror = () => reject(new Error('No se pudo cargar la librería de Excel'));
        document.head.appendChild(s);
      });
    }
    const XLSX = window.XLSX;
    for (const ent of ['pariciones','mortandad','abortos','movimientos','campanas']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }
    const campanaFiltro = S._maCampana || '';
    const campFiltro = S._maCampo || '';
    const rodeoFiltro = S._maRodeo || '';
    const desde = S._maDesde || '';
    const hasta = S._maHasta || '';
    const incluirOtros = !!S._maIncluirOtros;
    const { filas, otros, totalNacidosMuertos, totalTernerosMuertos, totalAbortos,
            detalleNacidosMuertos, detalleTernerosMuertos, detalleAbortos } = calcularMortandadAnalisis_(campFiltro, rodeoFiltro, desde, hasta, incluirOtros, campanaFiltro321_());

    const BORDE = { style:'thin', color:{rgb:'D9D9D9'} };
    const B = { top:BORDE, bottom:BORDE, left:BORDE, right:BORDE };
    const ST_TITULO = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'8C1D17'}}, alignment:{horizontal:'left',vertical:'center'}, border:B };
    const ST_HEADER = { font:{bold:true,color:{rgb:'8C1D17'}}, fill:{fgColor:{rgb:'F3DAD8'}}, alignment:{horizontal:'center',vertical:'center',wrapText:true}, border:B };
    const ST_ROW = { alignment:{horizontal:'center'}, border:B };
    const ST_ROW_ALT = { alignment:{horizontal:'center'}, border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_ROWLBL = { border:B };
    const ST_ROWLBL_ALT = { border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_TOTAL = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'8C1D17'}}, alignment:{horizontal:'center'}, border:B };
    function estilarFila_(ws, r0, ncols, style) {
      for (let c = 0; c < ncols; c++) {
        const addr = XLSX.utils.encode_cell({ r:r0, c });
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        ws[addr].s = style;
      }
    }
    const filtroTxt = [
      campanaFiltro ? 'Campaña: ' + (((S.cache.campanas||[]).find(c=>String(c.campana_id)===String(campanaFiltro))||{}).nombre || campanaFiltro) : '',
      campFiltro ? 'Campo: ' + campoNombre(campFiltro) : '',
      rodeoFiltro ? 'Rodeo: ' + rodeoNombre(rodeoFiltro) : '',
      desde ? 'Desde: ' + fd(desde) : '',
      hasta ? 'Hasta: ' + fd(hasta) : '',
      'Rodeos de terneros sin vínculo: ' + (incluirOtros ? 'incluidos en el total' : 'EXCLUIDOS del total (pueden ser de otra campaña)'),
    ].filter(Boolean).join(' · ');

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(XLSX, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla

    // ── HOJA 1: Resumen ──
    const headers1 = ['Rodeo (madre)','Campo','Nacidos muertos','Terneros muertos post-nac.','Abortos','Total pérdidas'];
    const aoa1 = [
      ['Agroganadera Los Médanos — Análisis de Mortandad (Cría)'],
      ['Generado', fd(today())],
      ['Filtros', filtroTxt],
      [],
      headers1,
    ];
    filas.forEach(f => aoa1.push([f.nombre, f.campo, f.nacidosMuertos, f.ternerosMuertos, f.abortos, f.nacidosMuertos+f.ternerosMuertos+f.abortos]));
    if (otros.ternerosMuertos > 0) aoa1.push([`Otros rodeos de terneros (sin vínculo — ${incluirOtros?'incluido':'NO incluido'} en TOTAL)`, '—', 0, otros.ternerosMuertos, 0, otros.ternerosMuertos]);
    const totFilas1 = filas.reduce((s,f)=>s+f.nacidosMuertos+f.ternerosMuertos+f.abortos,0) + (incluirOtros ? otros.ternerosMuertos : 0);
    aoa1.push(['TOTAL', '', totalNacidosMuertos, totalTernerosMuertos, totalAbortos, totFilas1]);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{wch:32},{wch:16},{wch:16},{wch:24},{wch:12},{wch:14}];
    ws1['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers1.length-1} }];
    estilarFila_(ws1, 0, headers1.length, ST_TITULO);
    estilarFila_(ws1, 4, headers1.length, ST_HEADER);
    const filasTotal1 = filas.length + (otros.ternerosMuertos>0?1:0);
    for (let i=0;i<filasTotal1;i++) {
      const r0 = 5+i, alt = i%2===1;
      for (let c=0;c<headers1.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws1[addr]) ws1[addr] = { t:'s', v:'' };
        ws1[addr].s = c<=1 ? (alt?ST_ROWLBL_ALT:ST_ROWLBL) : (alt?ST_ROW_ALT:ST_ROW);
      }
    }
    estilarFila_(ws1, 5+filasTotal1, headers1.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');

    // ── HOJA 2: Nacidos muertos ──
    const headers2 = ['Fecha','Rodeo (madre)','Cantidad','Observación'];
    const aoa2 = [['Detalle — Nacidos muertos'], ['Filtros', filtroTxt], [], headers2];
    detalleNacidosMuertos.forEach(p => aoa2.push([fd(p.fecha), rodeoNombre(p.rodeo_id), Number(p.nacidos_muertos)||0, p.observacion||'']));
    aoa2.push(['TOTAL','', totalNacidosMuertos, '']);
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{wch:12},{wch:22},{wch:10},{wch:70}];
    ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers2.length-1} }];
    estilarFila_(ws2, 0, headers2.length, ST_TITULO);
    estilarFila_(ws2, 3, headers2.length, ST_HEADER);
    detalleNacidosMuertos.forEach((p,i) => estilarFila_(ws2, 4+i, headers2.length, i%2===1?ST_ROW_ALT:ST_ROW));
    estilarFila_(ws2, 4+detalleNacidosMuertos.length, headers2.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws2, 'Nacidos muertos');

    // ── HOJA 3: Terneros muertos post-nacimiento ──
    const headers3 = ['Fecha','Rodeo','Cantidad','Observación','Rodeo madre vinculado'];
    const aoa3 = [['Detalle — Terneros muertos post-nacimiento'], ['Filtros', filtroTxt], ['Nota', 'Un rodeo de terneros se vincula a su rodeo madre por el nombre "Terneros (<madre>)". Los rodeos "pooled" (ej. por campaña, sin ese patrón) quedan sin vínculo — es la fila "Otros rodeos de terneros" del Resumen.'], [], headers3];
    detalleTernerosMuertos.forEach(m => aoa3.push([fd(m.fecha), rodeoNombre(m.rodeo_id), Number(m.cantidad)||1, m.observacion||'', m._vinculoMadre || '— sin vínculo —']));
    aoa3.push(['TOTAL','', totalTernerosMuertos, '', '']);
    const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!cols'] = [{wch:12},{wch:26},{wch:10},{wch:60},{wch:22}];
    ws3['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers3.length-1} }];
    estilarFila_(ws3, 0, headers3.length, ST_TITULO);
    estilarFila_(ws3, 4, headers3.length, ST_HEADER);
    detalleTernerosMuertos.forEach((m,i) => estilarFila_(ws3, 5+i, headers3.length, i%2===1?ST_ROW_ALT:ST_ROW));
    estilarFila_(ws3, 5+detalleTernerosMuertos.length, headers3.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws3, 'Terneros muertos');

    // ── HOJA 4: Abortos ──
    const headers4 = ['Fecha','Rodeo','Caravana','Observación','Origen'];
    const aoa4 = [['Detalle — Abortos'], ['Filtros', filtroTxt], ['Nota', 'Los abortos "Movimientos (sin [abid])" no tienen registro formal en la tabla Abortos — se detectaron por el texto "aborto" en la observación del Traslado. Se cuentan igual porque representan una vaca real trasladada a Vacas Venta por aborto.'], [], headers4];
    detalleAbortos.forEach(a => aoa4.push([fd(a.fecha), rodeoNombre(a.rodeo_id), a.caravana_vaca||'', a.observacion||'', a._legacy ? 'Movimientos (sin [abid])' : 'Abortos']));
    aoa4.push(['TOTAL','', '', '', totalAbortos]);
    const ws4 = XLSX.utils.aoa_to_sheet(aoa4);
    ws4['!cols'] = [{wch:12},{wch:22},{wch:16},{wch:55},{wch:22}];
    ws4['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers4.length-1} }];
    estilarFila_(ws4, 0, headers4.length, ST_TITULO);
    estilarFila_(ws4, 4, headers4.length, ST_HEADER);
    detalleAbortos.forEach((a,i) => estilarFila_(ws4, 5+i, headers4.length, i%2===1?ST_ROW_ALT:ST_ROW));
    estilarFila_(ws4, 5+detalleAbortos.length, headers4.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws4, 'Abortos');
    XLSX.utils.book_append_sheet(wb, hojaNoVanANacer_(XLSX, (calcularMortandadAnalisis_(campFiltro, rodeoFiltro, desde, hasta, incluirOtros, campanaFiltro321_()).detalleTrasladas||[]), filtroTxt, { titulo: ST_TITULO, header: ST_HEADER, row: ST_ROW, total: ST_TOTAL }), 'No van a nacer');

    // ── HOJA 5: Cobertura de campañas — sólo si hay huecos ──
    const pariciones_ = S.cache.pariciones || [];
    const mortandad_ = S.cache.mortandad || [];
    const abortos_ = S.cache.abortos || [];
    const sinCampana = [];
    pariciones_.forEach(p => { if (p.fecha && !campanaDeFecha_(p.fecha)) sinCampana.push({ tipo: 'Parición', fecha: p.fecha, rodeo: rodeoNombre(p.rodeo_id), detalle: `${p.nacidos_vivos||0} vivos / ${p.nacidos_muertos||0} muertos` }); });
    mortandad_.forEach(m => { if (m.fecha && !campanaDeFecha_(m.fecha)) sinCampana.push({ tipo: 'Mortandad', fecha: m.fecha, rodeo: rodeoNombre(m.rodeo_id), detalle: `${m.cantidad||1} cab. — ${m.observacion||''}` }); });
    abortos_.forEach(a => { if (a.fecha && !campanaDeFecha_(a.fecha)) sinCampana.push({ tipo: 'Aborto', fecha: a.fecha, rodeo: rodeoNombre(a.rodeo_id), detalle: a.observacion||'' }); });
    if (sinCampana.length) {
      sinCampana.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
      const headers5 = ['Tipo','Fecha','Rodeo','Detalle'];
      const aoa5 = [
        ['Cobertura de campañas — registros sin campaña definida'],
        ['Nota', 'Estos registros tienen una fecha que no cae dentro de ninguna campaña cargada en el catálogo Campañas. No hace falta editarlos: hay que agregar/ajustar la campaña correspondiente (fecha_inicio/fecha_fin) en Configuración → Campañas para que los cubra.'],
        [],
        headers5,
      ];
      sinCampana.forEach(r => aoa5.push([r.tipo, fd(r.fecha), r.rodeo, r.detalle]));
      const ws5 = XLSX.utils.aoa_to_sheet(aoa5);
      ws5['!cols'] = [{wch:12},{wch:12},{wch:26},{wch:50}];
      ws5['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers5.length-1} }, { s:{r:1,c:0}, e:{r:1,c:headers5.length-1} }];
      estilarFila_(ws5, 0, headers5.length, ST_TITULO);
      estilarFila_(ws5, 3, headers5.length, ST_HEADER);
      sinCampana.forEach((r,i) => estilarFila_(ws5, 4+i, headers5.length, i%2===1?ST_ROW_ALT:ST_ROW));
      XLSX.utils.book_append_sheet(wb, ws5, 'Cobertura campañas');
    }

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Analisis_Mortandad_${today()}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de análisis de mortandad descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// EXCEL "PÉRDIDAS REPRODUCTIVAS" (v233) — 3 hojas, mismo formato del análisis
// armado a mano: "Cuenta por rodeo" (de la preñada al ternero al pie),
// "Causas terneros" (pérdidas agrupadas por motivo) y "Detalle" (cada registro
// con la causa asignada). Las dos primeras son FÓRMULAS sobre la hoja Detalle:
// si en Excel se cambia una causa en Detalle, todo se recalcula.
// La causa se asigna leyendo el texto de la Observación (no existe un campo
// "Causa" cargado) — por eso queda editable en la hoja Detalle.
// ─────────────────────────────────────────────────────────────────────────────
const CAUSAS_MORT_ = [
  'Predador (puma, ataque, peludo)',
  'Parto distócico (de patas, lánguido, parteo)',
  'Enfermedad (diarrea, neumonía, otras)',
  'Mellizos',
  'Guacho / abandono',
  'Manejo (tuberculina, castración)',
  'Frío',
  'Malformación congénita',
  'Accidente',
  'Débil / madre flaca',
  'Bichera',
  'Empaste', // v320 -- adultos (vacas empastadas)
  'Sin causa / sin dato',
];

// Terneros guachos: se calculan solos a partir de los traslados de vacas con motivo "madre de guacho"
// (una vaca que parió y salió a venta deja un guacho). Ya no hay una tabla fija en el código.

function clasificarCausaMortandad_(obs) {
  const t = String(obs || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const SIN = 'Sin causa / sin dato';
  if (!t || /^[-—–.]+$/.test(t) || t === '(sin observacion)') return SIN;
  if (/mellizo/.test(t)) return 'Mellizos';
  if (/cueva|ahogad|tanque|aplast|atascad|accident|empantan|alambr|pisote/.test(t)) return 'Accidente';
  if (/de patas|languid|parteo|parteado|demorad|distoc|saco el ternero|sacar el ternero/.test(t)) return 'Parto distócico (de patas, lánguido, parteo)';
  if (/tuberculina|castraci|castrad|marcaci|vacunaci|descorn/.test(t)) return 'Manejo (tuberculina, castración)';
  if (/puma|ataque|peludo|carancho|zorro|perros?\b|depred|aguila|chimango|jabali/.test(t)) return 'Predador (puma, ataque, peludo)';
  if (/deforme|malformaci|defectuos|congenit/.test(t)) return 'Malformación congénita';
  if (/\bfrio\b|helada|escarcha|congel/.test(t)) return 'Frío';
  if (/guach|abandon|no mamaba|rechaz|huerfan/.test(t)) return 'Guacho / abandono';
  if (/diarrea|neumon|desvordin|necropsia|enferm|septic|ombligo|infecc|corazon|laboratorio|curado|pietin|queratoconj/.test(t)) return 'Enfermedad (diarrea, neumonía, otras)';
  if (/debil|flac[ao]|desnutri/.test(t)) return 'Débil / madre flaca';
  if (/bicher|gusan|miasis|bichos/.test(t)) return 'Bichera';
  return SIN;
}

async function exportarPerdidasReproductivasExcel_() {
  toast('Generando Excel de pérdidas reproductivas... puede tardar unos segundos', 'ok');
  try {
    if (!window.XLSX || !window.__xlsxStyleLoaded) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
        s.onload = () => { window.__xlsxStyleLoaded = true; resolve(); };
        s.onerror = () => reject(new Error('No se pudo cargar la librería de Excel'));
        document.head.appendChild(s);
      });
    }
    const XLSX = window.XLSX;
    for (const ent of ['pariciones','mortandad','abortos','movimientos','campanas','tactos','ventas','servicios']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }

    // ── Período: el del filtro de Análisis de Mortandad; si no hay, la campaña más reciente ──
    const campanasAll = (S.cache.campanas || []).slice().sort((a,b)=>String(b.fecha_inicio||'').localeCompare(String(a.fecha_inicio||'')));
    const campPR325_ = campanaFiltro321_(); // v325 -- la campaña elegida en Análisis de Mortandad (por defecto la activa)
    let desde = S._maDesde || '', hasta = S._maHasta || '', periodoTxt = '';
    if (!desde && !hasta) {
      // La campaña más reciente puede ser una recién abierta sin partos todavía (ej. 2027/2028):
      // se usa la más reciente que tenga al menos una Parición dentro de su rango de fechas.
      const _pars = S.cache.pariciones || [];
      const c = campanasAll.find(x => x.fecha_inicio && _pars.some(p => String(p.fecha||'') >= String(x.fecha_inicio) && (!x.fecha_fin || String(p.fecha||'') <= String(x.fecha_fin))));
      if (c) { desde = c.fecha_inicio; hasta = c.fecha_fin || ''; periodoTxt = 'Campaña ' + c.nombre; }
      else periodoTxt = 'Todas las fechas';
    } else {
      const cSel = S._maCampana ? campanasAll.find(x => String(x.campana_id) === String(S._maCampana)) : null;
      periodoTxt = (cSel ? 'Campaña ' + cSel.nombre : 'Período') + ' (' + (desde ? fd(desde) : 'inicio') + ' al ' + (hasta ? fd(hasta) : 'hoy') + ')';
    }
    const enPeriodo_ = (f) => !((desde && (f||'') < desde) || (hasta && (f||'') > hasta));

    // ── Datos base ──
    const mort = calcularMortandadAnalisis_('', '', desde, hasta, true, campPR325_); // v325 -- mismos números que la pantalla
    // Salidas de vacas: SIN filtro de fechas (lo que cuenta es si fue después del último tacto del rodeo)
    const trasl = calcularMortandadAnalisis_('', '', '', '', true).detalleTrasladas || [];
    const NV = trasl.length; // filas de la hoja 'No van a nacer' (datos en filas 5..4+NV)
    const guachosDe = (nombreRodeo) => {
      const f0 = cols.find(x => x.nombre === nombreRodeo);
      return trasl.filter(d => d.origen === nombreRodeo && d.clase === 'Madre de guacho' && (!f0 || !f0.fecha || String(d.fecha) >= String(f0.fecha))).reduce((s2, d) => s2 + d.cant, 0);
    };
    const nvR = (col) => `'No van a nacer'!$${col}$5:$${col}$${4 + Math.max(1, NV)}`;
    const campIdPerd = ((campanasAll.find(x => desde && String(x.fecha_inicio || '') === String(desde)) || {}).campana_id) || evCampanaConPariciones_();
    const rep = calcularVacasReproductivas_('', today(), campIdPerd);
    const cols = rep.filas.filter(f => !f.sinTactoFinal && (Number(f.prenadas) || 0) > 0);
    const rodeosCat = (S.catalogs && S.catalogs.rodeos) || [];
    const campoDeRodeo_ = (rid) => { const r = rodeosCat.find(x => String(x.rodeo_id) === String(rid)); return r ? campoNombre(r.campo_id) : ''; };
    const SIN_VINC = '— sin vínculo —';

    // ── Detalle (una fila por registro) ──
    const norm_ = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    const det = [];
    mort.detalleNacidosMuertos.forEach(p => det.push({
      fecha: p.fecha, madre: rodeoNombre(p.rodeo_id), campo: campoDeRodeo_(p.rodeo_id), tipo: 'Nacido muerto',
      cab: Number(p.nacidos_muertos) || 0, obs: p.observacion || '',
    }));
    mort.detalleTernerosMuertos.forEach(m => det.push({
      fecha: m.fecha, madre: m._vinculoMadre || SIN_VINC, campo: campoDeRodeo_(m.rodeo_id), tipo: 'Muerto después de nacer',
      cab: Number(m.cantidad) || 1, obs: m.observacion || '', causaReg: m.causa || '',
    }));
    det.forEach(d => {
      d.causa = causaMortandad_({ causa: d.causaReg, observacion: d.obs }); // v320 -- también lee "CAUSA: …" de la nota
      const t = norm_(d.obs);
      const notas = [];
      if (d.causa === 'Sin causa / sin dato' && /^[a-z]?\d{2,}[a-z0-9-]*$/.test(t) && t.length <= 16) notas.push('Solo caravana');
      if (d.tipo === 'Nacido muerto' && /menos de una semana|dias de nacid/.test(t)) notas.push('Murió días después de nacer: no es nacido muerto');
      if (d.tipo === 'Muerto después de nacer' && /parido muerto|encontrado parido|nacio muerto/.test(t)) notas.push('Parece un nacido muerto: debería ir en la Parición');
      if (/lo llevo|se lo llevo|a la casa/.test(t) && /guach/.test(t)) notas.push('Si está vivo no es pérdida: debería ser un traslado/cesión');
      d.nota = notas.join(' · ');
    });
    // Posible duplicado: mismo rodeo madre y misma fecha con un nacido muerto Y una mortandad
    det.forEach(d => {
      if (d.madre === SIN_VINC) return;
      const par = det.find(o => o !== d && o.madre === d.madre && o.fecha === d.fecha && o.tipo !== d.tipo);
      if (par) d.nota = (d.nota ? d.nota + ' · ' : '') + 'Posible DUPLICADO: mismo rodeo y fecha que un ' + par.tipo.toLowerCase();
    });
    det.sort((a,b) => a.madre.localeCompare(b.madre) || a.tipo.localeCompare(b.tipo) || String(b.fecha).localeCompare(String(a.fecha)));

    const huerfanos = det.filter(d => d.madre === SIN_VINC);
    const hayHuerfanos = huerfanos.length > 0;
    // Terneros muertos en rodeos sin vínculo a una madre (ej. "Terneros 2026": son de la campaña anterior / recría):
    // no pertenecen a las vacas preñadas de este análisis, así que se sacan también del Detalle.
    for (let i = det.length - 1; i >= 0; i--) if (det[i].madre === SIN_VINC) det.splice(i, 1);
    const nombresCols = cols.map(f => f.nombre);
    const colsCausas = nombresCols;
    const madresFueraDeColumnas = [...new Set(det.filter(d => d.madre !== SIN_VINC && !nombresCols.includes(d.madre)).map(d => d.madre))];

    // ── Estilos ──
    const BORDE = { style:'thin', color:{rgb:'D9D9D9'} };
    const B = { top:BORDE, bottom:BORDE, left:BORDE, right:BORDE };
    const ST_TITULO = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'8C1D17'}}, alignment:{horizontal:'left',vertical:'center'}, border:B };
    const ST_HEADER = { font:{bold:true,color:{rgb:'8C1D17'}}, fill:{fgColor:{rgb:'F3DAD8'}}, alignment:{horizontal:'center',vertical:'center',wrapText:true}, border:B };
    const ST_LBL = { border:B, alignment:{wrapText:true,vertical:'center'} };
    const ST_NUM = { alignment:{horizontal:'center'}, border:B };
    const ST_DATO = { alignment:{horizontal:'center'}, border:B, font:{color:{rgb:'0000FF'}} };
    const ST_SUB = { font:{bold:true}, fill:{fgColor:{rgb:'FBEDEC'}}, alignment:{horizontal:'center'}, border:B };
    const ST_SUBLBL = { font:{bold:true}, fill:{fgColor:{rgb:'FBEDEC'}}, border:B };
    const ST_NOTA = { alignment:{wrapText:true,vertical:'top'} };

    const estiloNumFmt_ = {};
    const put = (ws, r, c, v, s, f, z) => {
      const a = XLSX.utils.encode_cell({ r, c });
      let cell;
      if (f) cell = { t:'n', f };
      else if (typeof v === 'number') cell = { t:'n', v };
      else cell = { t:'s', v: v == null ? '' : String(v) };
      if (s && z) {
        const k = JSON.stringify(s) + '|' + z;
        if (!estiloNumFmt_[k]) estiloNumFmt_[k] = Object.assign({}, s, { numFmt: z });
        cell.s = estiloNumFmt_[k];
      } else if (s) cell.s = s;
      ws[a] = cell;
    };
    const cerrar = (ws, maxR, maxC) => { ws['!ref'] = XLSX.utils.encode_range({ s:{r:0,c:0}, e:{r:maxR,c:maxC} }); };
    const L = (i) => XLSX.utils.encode_col(i);
    const PCT = '0.0%';

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(XLSX, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla
    const dEnd = 1 + det.length + 150; // deja lugar para agregar filas a mano en Detalle
    const rgD = (col) => `Detalle!$${col}$2:$${col}$${dEnd}`;
    const filtroSrc = 'Fuente: Estado de Vientres (hoy) + Análisis de Mortandad. Período de nacimientos y muertes: ' + periodoTxt + '. Generado el ' + fd(today()) + ' (' + APP_VERSION + '). Azul = dato de la app; negro = fórmula.';

    // ══════════ HOJA 1: Cuenta por rodeo ══════════
    let cuentaRef = null;
    {
      const ws = {}; const NC = cols.length; const cTot = 1 + NC, cPct = cTot + 1;
      put(ws, 0, 0, 'De las preñadas del tacto a los terneros al pie — ' + periodoTxt, ST_TITULO);
      for (let c = 1; c <= cPct; c++) put(ws, 0, c, '', ST_TITULO);
      put(ws, 1, 0, filtroSrc, ST_NOTA);
      put(ws, 3, 0, 'Concepto', ST_HEADER);
      cols.forEach((f, i) => put(ws, 3, 1 + i, f.nombre, ST_HEADER));
      put(ws, 3, cTot, 'TOTAL', ST_HEADER); put(ws, 3, cPct, '% s/ preñadas', ST_HEADER);
      const pariciones = (S.cache.pariciones || []);
      const vivosDe = (rid) => pariciones.filter(p => String(p.rodeo_id) === String(rid) && enPeriodo_(p.fecha)).reduce((s,p) => s + (Number(p.nacidos_vivos)||0), 0);
      // fila Excel (1-based): 5..24
      const R = { pren:5, mov:6, prenRodeo:7, salieron:8, faltan:9, abort:10, muertas:11, paridas:12, vivos:14, guachos:15, nacM:16, nacidos:17, dif:18, t1:20, t2:21, t3:22, alPie:23, stock:24, difStock:25 };
      const labels = {
        pren:'Preñadas en el tacto', mov:'± Movidas entre rodeos de vacas', prenRodeo:'→ PREÑADAS DEL RODEO',
        salieron:'− Salieron sin parir (venta / descarte / sanidad / posible aborto)', faltan:'− Faltan parir', abort:'− Abortadas', muertas:'− Vacas muertas',
        paridas:'→ VACAS PARIDAS (incluye madres de guacho, igual que Estado de Vientres)', vivos:'Terneros nacidos vivos', guachos:'+ Guachos (madres que salieron a venta)', nacM:'+ Nacidos muertos', nacidos:'→ TERNEROS NACIDOS',
        dif:'Diferencia terneros nacidos − vacas paridas (mellizos / ajuste de tacto)', t1:'Terneros nacidos', t2:'− Nacidos muertos',
        t3:'− Muertos después de nacer', alPie:'→ TERNEROS AL PIE', stock:'Terneros al pie según stock de la app', difStock:'Diferencia (cuenta − stock de la app)'
      };
      const subs = new Set(['prenRodeo','paridas','nacidos','alPie']);
      Object.keys(R).forEach(k => put(ws, R[k]-1, 0, labels[k], subs.has(k) ? ST_SUBLBL : ST_LBL));
      cols.forEach((f, i) => {
        const c = 1 + i, cl = L(c);
        const movidas = (f.totalImportadas || 0) - ((f.exportadas || 0) - ((f.salidasExternas && f.salidasExternas.total) || 0));
        put(ws, R.pren-1, c, Number(f.prenadas) || 0, ST_DATO);
        put(ws, R.mov-1, c, movidas, ST_DATO);
        put(ws, R.prenRodeo-1, c, null, ST_SUB, `${cl}${R.pren}+${cl}${R.mov}`);
        // v301 -- las madres de guacho PARIERON: no se restan como salidas (igual que Estado de Vientres y el Dashboard)
        const mgF = Math.min(f.madresGuacho || 0, (f.salidasExternas && f.salidasExternas.cabezas) || 0);
        put(ws, R.salieron-1, c, ((f.salidasExternas && f.salidasExternas.total) || 0) - mgF, ST_DATO);
        put(ws, R.faltan-1, c, f.pendientesAjustado || 0, ST_DATO);
        put(ws, R.abort-1, c, f.abortos || 0, ST_DATO);
        put(ws, R.muertas-1, c, f.muertas || 0, ST_DATO);
        put(ws, R.paridas-1, c, null, ST_SUB, `${cl}${R.prenRodeo}-${cl}${R.salieron}-${cl}${R.faltan}-${cl}${R.abort}-${cl}${R.muertas}`);
        put(ws, R.vivos-1, c, vivosDe(f.rodeo_id != null ? f.rodeo_id : (rodeosCat.find(r => r.nombre === f.nombre && String(r.campo_id) === String(f.campoId))||{}).rodeo_id), ST_DATO);
        put(ws, R.guachos-1, c, guachosDe(f.nombre), ST_DATO);
        put(ws, R.nacM-1, c, null, ST_NUM, `SUMIFS(${rgD('E')},${rgD('B')},${cl}$4,${rgD('D')},"Nacido muerto")`);
        put(ws, R.nacidos-1, c, null, ST_SUB, `${cl}${R.vivos}+${cl}${R.guachos}+${cl}${R.nacM}`);
        put(ws, R.dif-1, c, null, ST_NUM, `${cl}${R.nacidos}-${cl}${R.paridas}`);
        put(ws, R.t1-1, c, null, ST_NUM, `${cl}${R.nacidos}`);
        put(ws, R.t2-1, c, null, ST_NUM, `${cl}${R.nacM}`);
        put(ws, R.t3-1, c, null, ST_NUM, `SUMIFS(${rgD('E')},${rgD('B')},${cl}$4,${rgD('D')},"Muerto después de nacer")`);
        put(ws, R.alPie-1, c, null, ST_SUB, `${cl}${R.t1}-${cl}${R.t2}-${cl}${R.t3}`);
        if (f.ternerosAlPie == null) put(ws, R.stock-1, c, 'n/d', ST_NUM);
        else put(ws, R.stock-1, c, f.ternerosAlPie + (guachosDe(f.nombre)), ST_DATO);
        if (f.ternerosAlPie == null) put(ws, R.difStock-1, c, '', ST_NUM);
        else put(ws, R.difStock-1, c, null, ST_NUM, `${cl}${R.alPie}-${cl}${R.stock}`);
      });
      // ── Composición explícita de "Salieron sin parir" + control (fórmulas sobre la hoja 'No van a nacer') ──
      const X = { h:27, g:28, a:29, sr:30, tot:31, ctl:32, pr:33, dsg:34, mz:35, res:36 };
      put(ws, X.h-1, 0, 'CÓMO SE COMPONE "SALIERON SIN PARIR" (fila 8) — detalle en la hoja "No van a nacer"', ST_SUBLBL);
      for (let c = 1; c <= cPct; c++) put(ws, X.h-1, c, '', ST_SUB);
      put(ws, X.g-1, 0, '(Madres de guacho: salieron después de parir — NO se restan acá, están en Vacas paridas)', ST_LBL);
      put(ws, X.a-1, 0, '• Posible aborto no detectado (preñadas que no parieron ni figuran en Abortos)', ST_LBL);
      put(ws, X.sr-1, 0, '• Salidas reales (sanidad, descarte, vaca flaca, tuberculina…)', ST_LBL);
      put(ws, X.tot-1, 0, '= Total (debe coincidir con la fila 8)', ST_SUBLBL);
      put(ws, X.ctl-1, 0, 'Control: fila 8 − total (debe dar 0)', ST_LBL);
      put(ws, X.pr-1, 0, 'Vacas que parieron y se vendieron — NO se restan de las preñadas (ya están en "Vacas paridas")', ST_LBL);
      put(ws, X.dsg-1, 0, 'Diferencia terneros nacidos − vacas paridas (fila 18)', ST_LBL);
      put(ws, X.mz-1, 0, '− Vacas con mellizos (1 vaca = 2 terneros, por eso hay 1 ternero de más por cada una)', ST_LBL);
      put(ws, X.res-1, 0, '= Diferencia que queda sin explicar (debe dar 0)', ST_SUBLBL);
      cols.forEach((f, i) => {
        const c = 1 + i, cl = L(c);
        const sf = (clase) => `SUMIFS(${nvR('E')},${nvR('B')},${cl}$4,${nvR('G')},"${clase}",${nvR('F')},"Sí")`;
        put(ws, X.g-1, c, null, ST_NUM, sf('Madre de guacho'));
        put(ws, X.a-1, c, null, ST_NUM, sf('Posible aborto no detectado'));
        put(ws, X.sr-1, c, null, ST_NUM, sf('Salida real'));
        put(ws, X.tot-1, c, null, ST_SUB, `${cl}${X.a}+${cl}${X.sr}`); // v301 -- sin las madres de guacho
        put(ws, X.ctl-1, c, null, ST_NUM, `${cl}${R.salieron}-${cl}${X.tot}`);
        put(ws, X.pr-1, c, null, ST_NUM, sf('Parió'));
        put(ws, X.dsg-1, c, null, ST_NUM, `${cl}${R.dif}`); // v301 -- los guachos ya están de los dos lados (nacidos y paridas)
        put(ws, X.mz-1, c, f.mellizos || 0, ST_DATO);
        put(ws, X.res-1, c, null, ST_SUB, `${cl}${X.dsg}-${cl}${X.mz}`);
      });
      [X.g, X.a, X.sr, X.tot, X.ctl, X.pr, X.dsg, X.mz, X.res].forEach(r => put(ws, r-1, cTot, null, r === X.tot || r === X.res ? ST_SUB : ST_NUM, `SUM(${L(1)}${r}:${L(NC)}${r})`));
      const c1 = L(1), cN = L(NC);
      Object.keys(R).forEach(k => {
        if (k === 'stock' || k === 'difStock') return;
        put(ws, R[k]-1, cTot, null, subs.has(k) ? ST_SUB : ST_NUM, `SUM(${c1}${R[k]}:${cN}${R[k]})`);
      });
      put(ws, R.stock-1, cTot, null, ST_NUM, `SUM(${c1}${R.stock}:${cN}${R.stock})`);
      put(ws, R.difStock-1, cTot, null, ST_NUM, `SUM(${c1}${R.difStock}:${cN}${R.difStock})`);
      ['prenRodeo','salieron','faltan','abort','muertas','paridas','vivos','guachos','nacM','nacidos','dif','t1','t2','t3','alPie'].forEach(k => {
        put(ws, R[k]-1, cPct, null, ST_NUM, `IFERROR(${L(cTot)}${R[k]}/${L(cTot)}$${R.prenRodeo},0)`, PCT);
      });
      const notas = [
        'Notas',
        '• Preñadas, movidas, salieron, faltan parir, abortadas y muertas vienen de Estado de Vientres (cuenta de hoy). Nacidos vivos, nacidos muertos y muertos después de nacer son del período indicado arriba.',
        '• SALIERON SIN PARIR (fila 8) = preñadas confirmadas por el tacto que se fueron del rodeo después del último tacto final. No incluye a las que ya parieron y se vendieron con la observación "parió" (esas ya están en Vacas paridas: restarlas también sería contarlas dos veces; se muestran en la fila "Vacas que parieron y se vendieron").',
        '• Madres de guacho: parieron (su ternero quedó como guacho) y después salieron a venta. Cuentan como VACAS PARIDAS, igual que en Estado de Vientres y el Dashboard, y su guacho se suma en "Terneros nacidos". Lo que sobra entre nacidos y paridas son los mellizos (una vaca con 2 terneros cuenta 1 en "Vacas paridas" y 2 en "Terneros nacidos"): la fila 35 los resta y la fila 36 debe dar 0. Si no da 0, revisá el campo "Vacas con mellizos" de las Pariciones.',
        '• Guachos: son terneros cuyas madres salieron a venta después de parir; el sistema los tiene juntos en el rodeo "Terneros guachos". El reparto por rodeo sale solo de los traslados de vacas con motivo "madre de guacho". En "Terneros al pie según stock" se les suman los guachos asignados.',
        '• "Diferencia (cuenta − stock)": si no da 0 hay ventas/cesiones de terneros o un registro faltante.',
        '• Nacidos muertos y muertos después de nacer salen de la hoja Detalle (si cambiás una causa o borrás una fila ahí, se actualiza todo).',
      ];
      {
        const stockHoy = stockPorRodeoACorte_(today());
        const guachosApp = rodeosCat.filter(r => /guach/i.test(r.nombre)).reduce((s2, r) => s2 + Math.max(0, stockHoy[String(r.rodeo_id)] || 0), 0);
        const guachosRepartidos = cols.reduce((s2, f) => s2 + (guachosDe(f.nombre)), 0);
        notas.push('• Guachos: ' + guachosRepartidos + ' repartidos por madre en esta hoja; en el rodeo de guachos de la app hay hoy ' + guachosApp + (guachosApp !== guachosRepartidos ? ' → NO coinciden, revisá el reparto.' : ' (coincide).'));
      }
      if (rep.filas.some(f => f.sinTactoFinal)) notas.push('• Rodeos sin Tacto final cargado (no aparecen como columna): ' + rep.filas.filter(f => f.sinTactoFinal).map(f => f.nombre).join(', ') + '.');
      if (madresFueraDeColumnas.length) notas.push('• Hay registros de pérdida de rodeos que no tienen columna acá (sin Tacto final o sin preñadas): ' + madresFueraDeColumnas.join(', ') + '. Están en la hoja Detalle.');
      if (hayHuerfanos) notas.push('• ' + huerfanos.reduce((s,d)=>s+d.cab,0) + ' terneros muertos de rodeos sin vínculo a una madre (ej. "Terneros 2026": terneros de la campaña anterior / recría) NO están en ninguna hoja: no son de las vacas preñadas de este análisis. Se ven en Análisis de Mortandad.');
      notas.forEach((t, i) => put(ws, X.res + 1 + i, 0, t, i === 0 ? { font:{bold:true} } : ST_NOTA));
      ws['!cols'] = [{wch:58}, ...cols.map(() => ({wch:15})), {wch:11}, {wch:12}];
      ws['!rows'] = []; ws['!rows'][3] = { hpt: 32 };
      cerrar(ws, X.res + 1 + notas.length, cPct);
      cuentaRef = { col: L(cTot), R, X };
      XLSX.utils.book_append_sheet(wb, ws, 'Cuenta por rodeo');
    }

    // ══════════ HOJA 2: Causas terneros ══════════
    {
      const ws = {}; const NC = colsCausas.length; const cTot = 1 + NC, cPct = cTot + 1;
      put(ws, 0, 0, 'Pérdida de terneros por causa — ' + periodoTxt, ST_TITULO);
      for (let c = 1; c <= cPct; c++) put(ws, 0, c, '', ST_TITULO);
      put(ws, 1, 0, 'Causa: la cargada en el registro; si no tiene, la que surge de leer la observación (hoja Detalle). ' + filtroSrc.replace(/^Fuente:[^.]*\.\s*/, ''), ST_NOTA);
      const cuerpo = (rowHdr, titulo, tipoCrit, totRowPrev) => {
        // rowHdr = fila Excel (1-based) del encabezado; devuelve fila Excel del total
        put(ws, rowHdr-1, 0, titulo, ST_HEADER);
        colsCausas.forEach((n, i) => put(ws, rowHdr-1, 1 + i, n, ST_HEADER));
        put(ws, rowHdr-1, cTot, 'Total', ST_HEADER); put(ws, rowHdr-1, cPct, '% del total', ST_HEADER);
        const first = rowHdr + 1, last = rowHdr + CAUSAS_MORT_.length, tot = last + 1;
        CAUSAS_MORT_.forEach((causa, k) => {
          const r = first + k;
          put(ws, r-1, 0, causa, ST_LBL);
          colsCausas.forEach((n, i) => {
            const cl = L(1 + i);
            const f = `SUMIFS(${rgD('E')},${rgD('B')},${cl}$${rowHdr},${rgD('G')},$A${r}` + (tipoCrit ? `,${rgD('D')},"${tipoCrit}"` : '') + ')';
            put(ws, r-1, 1 + i, null, ST_NUM, f);
          });
          put(ws, r-1, cTot, null, ST_NUM, `SUM(${L(1)}${r}:${L(NC)}${r})`);
          put(ws, r-1, cPct, null, ST_NUM, `IFERROR(${L(cTot)}${r}/${L(cTot)}$${tot},0)`, PCT);
        });
        put(ws, tot-1, 0, 'Total', ST_SUBLBL);
        for (let c = 1; c <= cTot; c++) put(ws, tot-1, c, null, ST_SUB, `SUM(${L(c)}${first}:${L(c)}${last})`);
        put(ws, tot-1, cPct, null, ST_SUB, `SUM(${L(cPct)}${first}:${L(cPct)}${last})`, PCT);
        return tot;
      };
      const totAll = cuerpo(4, 'TOTAL TERNEROS PERDIDOS', null);
      const rVivos = totAll + 1, rPct = totAll + 2;
      const rNacM = totAll + 4;               // encabezado sección 2
      const totNacM = cuerpo(rNacM, 'Nacidos muertos (Pariciones)', 'Nacido muerto');
      const rPost = totNacM + 2;
      const totPost = cuerpo(rPost, 'Muertos después de nacer (Mortandad)', 'Muerto después de nacer');
      const pariciones = (S.cache.pariciones || []);
      put(ws, rVivos-1, 0, 'Nacidos vivos (incluye guachos)', ST_LBL);
      colsCausas.forEach((n, i) => {
        const f = cols.find(x => x.nombre === n);
        const rid = (rodeosCat.find(r => r.nombre === n && String(r.campo_id) === String(f && f.campoId)) || {}).rodeo_id;
        put(ws, rVivos-1, 1 + i, pariciones.filter(p => String(p.rodeo_id) === String(rid) && enPeriodo_(p.fecha)).reduce((s,p) => s + (Number(p.nacidos_vivos)||0), 0) + (guachosDe(n)), ST_DATO);
      });
      put(ws, rVivos-1, cTot, null, ST_NUM, `SUM(${L(1)}${rVivos}:${L(NC)}${rVivos})`);
      put(ws, rPct-1, 0, '% pérdida (perdidos / nacidos totales)', ST_LBL);
      for (let c = 1; c <= cTot; c++) put(ws, rPct-1, c, null, ST_NUM, `IFERROR(${L(c)}${totAll}/(${L(c)}${rVivos}+${L(c)}${totNacM}),0)`, PCT);
      const notas = [
        'Notas',
        '• Azul = dato de la app (nacidos vivos). Todo lo demás son fórmulas sobre la hoja Detalle: si cambiás una causa ahí (escribila igual que en la lista de arriba), se actualiza todo.',
        '• La causa se asigna leyendo el texto de la Observación; los registros sin observación o con solo una caravana quedan como "Sin causa / sin dato". Revisá la columna Nota de Detalle: marca posibles duplicados y registros mal clasificados.',
        ...(hayHuerfanos ? ['• No incluye ' + huerfanos.reduce((s,d)=>s+d.cab,0) + ' terneros muertos de rodeos sin vínculo a una madre (campaña anterior / recría, ej. "Terneros 2026").'] : []),
      ];
      notas.forEach((t, i) => put(ws, totPost + 1 + i, 0, t, i === 0 ? { font:{bold:true} } : ST_NOTA));
      ws['!cols'] = [{wch:46}, ...colsCausas.map(() => ({wch:15})), {wch:11}, {wch:12}];
      cerrar(ws, totPost + 1 + notas.length, cPct);
      XLSX.utils.book_append_sheet(wb, ws, 'Causas terneros');
    }

    // ══════════ HOJA 3: Detalle ══════════
    {
      const ws = {};
      const hd = ['Fecha','Rodeo madre','Campo','Tipo','Cabezas','Observación','Causa asignada','Nota'];
      hd.forEach((h, c) => put(ws, 0, c, h, ST_HEADER));
      det.forEach((d, i) => {
        const r = 1 + i;
        put(ws, r, 0, fd(d.fecha), ST_NUM); put(ws, r, 1, d.madre, ST_LBL); put(ws, r, 2, d.campo, ST_LBL);
        put(ws, r, 3, d.tipo, ST_LBL); put(ws, r, 4, d.cab, ST_DATO); put(ws, r, 5, d.obs, ST_LBL);
        put(ws, r, 6, d.causa, ST_LBL); put(ws, r, 7, d.nota, ST_LBL);
      });
      const rt = 1 + det.length;
      put(ws, rt, 3, 'Total', ST_SUBLBL); put(ws, rt, 4, null, ST_SUB, `SUM(E2:E${rt})`);
      ws['!cols'] = [{wch:12},{wch:20},{wch:16},{wch:24},{wch:9},{wch:60},{wch:40},{wch:60}];
      ws['!autofilter'] = { ref: `A1:H${Math.max(2, rt)}` };
      ws['!freeze'] = { xSplit: 0, ySplit: 1 };
      cerrar(ws, rt, 7);
      XLSX.utils.book_append_sheet(wb, ws, 'Detalle');
    }

    const wsNV = hojaNoVanANacer_(XLSX, trasl, 'todas las fechas (se cuenta lo posterior al último tacto final de cada rodeo)', { titulo: ST_TITULO, header: ST_HEADER, row: ST_NUM, total: ST_SUB });
    // ── Resumen "¿Qué pasó con las vacas preñadas?" debajo de los subtotales (fórmulas sobre Cuenta por rodeo) ──
    {
      const ref = cuentaRef, cc = (row) => `'Cuenta por rodeo'!$${ref.col}$${row}`;
      let r = 4 + NV + 7 + 2; // fila 0-based: deja una fila en blanco después de los subtotales
      const filas = [
        ['Vacas preñadas (tacto, ajustadas por movimientos entre rodeos)', cc(ref.R.prenRodeo), ST_SUB, ST_SUBLBL],
        ['− Faltan parir', cc(ref.R.faltan), ST_NUM, ST_LBL],
        ['− Abortadas (tabla Abortos)', cc(ref.R.abort), ST_NUM, ST_LBL],
        ['− Vacas muertas', cc(ref.R.muertas), ST_NUM, ST_LBL],
        ['− Salieron sin parir y sin ternero (posible aborto no detectado + salidas reales)', `${cc(ref.X.a)}+${cc(ref.X.sr)}`, ST_NUM, ST_LBL],
        ['− Terneros al pie (incluye los guachos)', cc(ref.R.alPie), ST_NUM, ST_LBL],
        ['− Terneros muertos después de nacer', cc(ref.R.t3), ST_NUM, ST_LBL],
        ['− Nacidos muertos', cc(ref.R.t2), ST_NUM, ST_LBL],
      ];
      put(wsNV, r, 0, '¿QUÉ PASÓ CON LAS VACAS PREÑADAS? — cuenta resumida (mismos números de la hoja "Cuenta por rodeo")', ST_TITULO);
      for (let c = 1; c <= 8; c++) put(wsNV, r, c, '', ST_TITULO);
      r++;
      const rIni = r;
      filas.forEach(([lbl, f, sNum, sLbl]) => {
        put(wsNV, r, 0, lbl, sLbl); for (let c = 1; c <= 3; c++) put(wsNV, r, c, '', sLbl);
        wsNV['!merges'].push({ s:{r,c:0}, e:{r,c:3} });
        put(wsNV, r, 4, null, sNum, f);
        r++;
      });
      const rMz = r;
      put(wsNV, r, 0, '+ Vacas con mellizos (1 vaca con 2 terneros: hay 1 ternero de más por cada una)', ST_LBL); for (let c = 1; c <= 3; c++) put(wsNV, r, c, '', ST_LBL);
      wsNV['!merges'].push({ s:{r,c:0}, e:{r,c:3} });
      put(wsNV, r, 4, null, ST_NUM, cc(ref.X.mz));
      r++;
      put(wsNV, r, 0, '= DIFERENCIA (0 = todo explicado · positivo = vaca sin explicar · negativo = ternero de más)', ST_SUBLBL); for (let c = 1; c <= 3; c++) put(wsNV, r, c, '', ST_SUBLBL);
      wsNV['!merges'].push({ s:{r,c:0}, e:{r,c:3} });
      put(wsNV, r, 4, null, ST_SUB, `E${rIni+1}-SUM(E${rIni+2}:E${rIni+filas.length})+E${rMz+1}`);
      r++;
      [
        'Las madres de guacho NO se restan en esta cuenta: su ternero ya está contado dentro de "Terneros al pie". Restarlas también las contaría dos veces.',
        'Los mellizos se suman porque una vaca con 2 terneros se resta una sola vez como vaca, pero sus 2 terneros están en "Terneros al pie" / "muertos". Si después de sumarlos queda negativo, hay un ternero de más (por ejemplo una vaca que ya había parido y después murió o se vendió). Ver la hoja "Cuenta por rodeo".',
      ].forEach(t => { put(wsNV, r, 0, t, ST_NOTA); wsNV['!merges'].push({ s:{r,c:0}, e:{r,c:8} }); r++; });
      wsNV['!ref'] = XLSX.utils.encode_range({ s:{r:0,c:0}, e:{r:r,c:8} });
    }
    XLSX.utils.book_append_sheet(wb, wsNV, 'No van a nacer');

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, { bookType:'xlsx', type:'array' });
    const blob = new Blob([buf], { type:'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Perdidas_reproductivas_${today()}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de pérdidas reproductivas descargado', 'ok');
  } catch (err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}
