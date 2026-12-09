
// ══════════════════════════════════════════════════════════════════════
// MÓDULO SUELDOS — por campo y actividad
// ══════════════════════════════════════════════════════════════════════

// Estructura de datos:
// Sueldos — leen de S.cache.sueldos (Sheets) y escriben via apiCall

// v275 -- La hoja Sueldos guarda también los Honorarios veterinarios (columna
// "concepto"). sueldosGetAll_ devuelve SOLO sueldos (concepto vacío o
// "Sueldos", así los registros viejos siguen siendo sueldos); los honorarios
// van por honorariosGetAll_ y se muestran en una línea aparte del margen.
const CONCEPTO_HON_VET_ = 'Honorarios veterinarios';
function esHonorarioVet_(s) { return String(s && s.concepto || '').trim().toLowerCase() === CONCEPTO_HON_VET_.toLowerCase(); }
// v285 -- Gastos de veterinaria que vienen de las facturas y no son remedios
// con stock (IATF: Gonaxal, vainas, celo test, pajuelas…; elementos: caravanas,
// agujas, gomas…). Van a la línea Veterinaria del margen de CRÍA, globales (sin
// rodeo). Se guardan en la hoja Sueldos con este concepto. "[iatf]" en la
// observación = suma al Costo IATF (también en los honorarios).
const CONCEPTO_GASTO_VET_ = 'Gastos veterinarios';
function esGastoVet_(s) { return String(s && s.concepto || '').trim().toLowerCase() === CONCEPTO_GASTO_VET_.toLowerCase(); }
function esIatf_(s) { return /\[iatf\]/i.test(String(s && s.observacion || '')); }
function obsSinTags_(s) { return String(s && s.observacion || '').replace(/\s*\[(iatf|camp:\d+)\]/ig, '').trim(); }
// v287 -- arma la observación con sus marcas: [iatf] y [camp:<id>] (campaña de
// los nacimientos a la que se imputa en Costo IATF, si se cambió a mano)
function obsConTags_(s, iatf, campId) {
  const m = String(s && s.observacion || '').match(/\[camp:(\d+)\]/i);
  const camp = campId === undefined ? (m ? m[1] : '') : campId;
  return obsSinTags_(s) + (iatf ? ' [iatf]' : '') + (camp ? ' [camp:' + camp + ']' : '');
}
function gastosVetGetAll_() {
  return (S.cache.sueldos || []).filter(esGastoVet_);
}
function gastosVetTotalActividad_(actividad, filtro, moneda) {
  if (actividad !== 'cria') return 0; // siempre Cría (Crist, 09/11/2026)
  return gastosVetGetAll_()
    .filter(s => !filtro || filtro(s))
    .reduce((sum, s) => {
      const importeARS = Number(s.monto) || 0;
      if (!moneda) return sum + importeARS;
      const fechaPeriodo = String(s.periodo||'').length === 7 ? s.periodo + '-01' : s.periodo;
      return sum + convertirAMoneda_(importeARS, fechaPeriodo, moneda);
    }, 0);
}
function sueldosGetAll_() {
  return (S.cache.sueldos || []).filter(s => !esHonorarioVet_(s) && !esGastoVet_(s));
}
function honorariosGetAll_() {
  return (S.cache.sueldos || []).filter(esHonorarioVet_);
}
// Igual que sueldoTotalActividad_, pero sobre los honorarios veterinarios
// (cada factura guarda el total y el reparto exacto por actividad).
function honorariosTotalActividad_(actividad, filtro, moneda) {
  return honorariosGetAll_()
    .filter(s => !filtro || filtro(s))
    .reduce((sum, s) => {
      const importeARS = sueldoImporteActividad_(s, actividad);
      if (!moneda) return sum + importeARS;
      const fechaPeriodo = String(s.periodo||'').length === 7 ? s.periodo + '-01' : s.periodo;
      return sum + convertirAMoneda_(importeARS, fechaPeriodo, moneda);
    }, 0);
}

// Distribución base por campo — viene del catálogo (Sheets)
function distBaseCampoGet_(campo_id) {
  const dist = (S.catalogs && S.catalogs.sueldos_dist || [])
    .find(d => String(d.campo_id) === String(campo_id));
  if (!dist) return { cria: 0, recria: 0, engorde: 0, estructura: 0 };
  return {
    cria:       Number(dist.cria)       || 0,
    recria:     Number(dist.recria)     || 0,
    engorde:    Number(dist.engorde)    || 0,
    estructura: Number(dist.estructura) || 0,
  };
}

// Distribución efectiva de un registro de sueldo
// Los campos dist_cria etc vienen de Sheets como campos planos
function distEfectiva_(s) {
  if (s.dist_cria !== undefined && s.dist_cria !== null && s.dist_cria !== '') {
    return {
      cria:       Number(s.dist_cria)       || 0,
      recria:     Number(s.dist_recria)     || 0,
      engorde:    Number(s.dist_engorde)    || 0,
      estructura: Number(s.dist_estructura) || 0,
    };
  }
  return distBaseCampoGet_(s.campo_id);
}

// Importe imputado a una actividad para un registro
function sueldoImporteActividad_(s, actividad) {
  const monto = Number(s.monto) || 0;
  const d = distEfectiva_(s);
  return monto * (d[actividad] || 0) / 100;
}

// Total imputado a una actividad (todos los campos, todos los períodos)
function sueldoTotalActividad_(actividad, filtro, moneda) {
  // OJO: acá estaba el bug real — esta función nunca aceptó un tercer parámetro
  // `moneda`, aunque 8 lugares distintos ya se lo pasaban (Cría, Recría,
  // Terminación) pensando que hacía la conversión. Como JavaScript ignora en
  // silencio los argumentos de más, la función SIEMPRE devolvía pesos ARS
  // crudos — y esos pesos se mostraban en pantalla con el signo "U$D" delante,
  // sin ninguna conversión real. Por eso "Sueldos" daba un número absurdo en
  // modo U$S: nunca se estaba dividiendo por la cotización.
  return sueldosGetAll_()
    .filter(s => !filtro || filtro(s))
    .reduce((sum, s) => {
      const importeARS = sueldoImporteActividad_(s, actividad);
      if (!moneda) return sum + importeARS;
      // Cotización DEL MES DE ESE SUELDO (su período), no la de hoy — un sueldo
      // pagado hace 6 meses valía una cantidad de dólares distinta a la actual.
      const fechaPeriodo = String(s.periodo||'').length === 7 ? s.periodo + '-01' : s.periodo;
      return sum + convertirAMoneda_(importeARS, fechaPeriodo, moneda);
    }, 0);
}

// v302 -- pestaña "Honorarios veterinarios" de la pantalla Sueldos
function buildHonorariosVet302_(campos, mesActual) {
  let h = '';
  // ── v275 -- Panel: Honorarios veterinarios ─────────────────────
  // Cada factura del veterinario se carga por campo y mes, con lo que va a
  // cada actividad en pesos. Se guarda en la hoja Sueldos con concepto
  // "Honorarios veterinarios" (monto = total; reparto = % exacto), y en el
  // margen aparece en una línea aparte, no sumado a Sueldos.
  const honor = honorariosGetAll_().slice().sort((a,b) => String(b.periodo).localeCompare(String(a.periodo)) || String(a.campo_id).localeCompare(String(b.campo_id)));
  h += `<div class="panel" id="hv-form-panel">
    <div class="panel-title">🩺 Honorarios veterinarios</div>
    <div style="font-size:12.5px;color:var(--text2);margin-bottom:10px">Cargá cada factura del veterinario: el mes, el campo y cuánto corresponde a cada actividad. Se suman en una línea aparte del margen ("Honorarios veterinarios"), no en Sueldos.</div>
    <div class="fgrid">
      <div class="fg"><label>Período</label><input type="month" id="hv-periodo" value="${mesActual}"></div>
      <div class="fg"><label>Campo</label><select id="hv-campo">${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select></div>
      <div class="fg"><label style="color:var(--green-text)">🐄 Cría ($)</label><input type="number" id="hv-cria" min="0" step="any" placeholder="0" oninput="window.hvTotal_()"></div>
      <div class="fg"><label style="color:var(--gold-text)">🐃 Recría ($)</label><input type="number" id="hv-recria" min="0" step="any" placeholder="0" oninput="window.hvTotal_()"></div>
      <div class="fg"><label style="color:var(--clay-text)">🥩 Terminación ($)</label><input type="number" id="hv-engorde" min="0" step="any" placeholder="0" oninput="window.hvTotal_()"></div>
      <div class="fg" style="min-width:110px"><label>Total factura</label><div id="hv-total" style="font-size:16px;font-weight:700;padding:8px 0">$ 0</div></div>
      <div class="fg" style="flex:2"><label>Observación</label><input type="text" id="hv-obs" placeholder="N° de factura, trabajo (tacto, sangrado…)"></div>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;align-items:center">
      <button class="btn btn-primary" id="hv-guardar-btn" onclick="window.hvGuardar_(this)">💾 Guardar factura</button>
    </div>
    ${honor.length ? `<div class="tw" style="margin-top:14px"><table class="dt"><thead><tr><th>Período</th><th>Campo</th><th>Observación</th>
      <th class="tr" style="color:var(--green-text)">🐄 Cría</th><th class="tr" style="color:var(--gold-text)">🐃 Recría</th><th class="tr" style="color:var(--clay-text)">🥩 Terminación</th><th class="tr">Total</th><th></th></tr></thead><tbody>` +
      honor.map(s => { const campo = campos.find(c=>String(c.campo_id)===String(s.campo_id)); return `<tr><td>${String(s.periodo).slice(0,7)}</td><td>${campo ? campo.nombre : (s.campo_id ? s.campo_id : '<span style="color:var(--text3)">Sin campo</span>')}</td><td style="font-size:12px;color:var(--text2)">${fdEsc_(obsSinTags_(s))}
          <div style="margin-top:4px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${(() => { const d = distEfectiva_(s); const un = ['cria', 'recria', 'engorde'].find(a => Math.round(d[a] || 0) === 100) || ''; return `<select style="font-size:12px;padding:2px 4px" onchange="window.hvCambiarActividad_('${s.sueldo_id}', this)" title="Cambiar la actividad (va el 100% a la elegida)">${un ? '' : '<option value="" selected>Repartido entre actividades</option>'}${[['cria', '🐄 Cría'], ['recria', '🐃 Recría'], ['engorde', '🥩 Terminación']].map(a => `<option value="${a[0]}" ${un === a[0] ? 'selected' : ''}>${a[1]}</option>`).join('')}</select>`; })()}<label style="font-size:12px;display:flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" ${esIatf_(s) ? 'checked' : ''} onchange="window.vetIatf_('${s.sueldo_id}', this)"> Es de IATF</label></div></td>
        <td class="tr">$ ${fn(Math.round(sueldoImporteActividad_(s,'cria')))}</td><td class="tr">$ ${fn(Math.round(sueldoImporteActividad_(s,'recria')))}</td><td class="tr">$ ${fn(Math.round(sueldoImporteActividad_(s,'engorde')))}</td>
        <td class="tr"><strong>$ ${fn(Number(s.monto)||0)}</strong></td><td><button class="btn btn-danger btn-sm" onclick="window.hvEliminar_('${s.sueldo_id}')" title="Eliminar">🗑</button></td></tr>`; }).join('') +
      `</tbody></table></div>` : '<div style="font-size:12.5px;color:var(--text3);margin-top:10px">Todavía no hay honorarios cargados.</div>'}
  </div>`;

  return h;
}
function buildSueldos() {
  const sueldos  = sueldosGetAll_().sort((a,b) => b.periodo.localeCompare(a.periodo) || String(a.campo_id).localeCompare(String(b.campo_id)));
  const campos   = (S.catalogs && S.catalogs.campos) || [];
  const mesActual = today().slice(0,7);
  const anio      = today().slice(0,4);

  // KPIs globales
  const totalMes  = sueldos.filter(s => String(s.periodo).slice(0,7) === mesActual).reduce((sum,s) => sum+(Number(s.monto)||0), 0);
  const totalAnio = sueldos.filter(s => String(s.periodo).slice(0,4) === anio).reduce((sum,s) => sum+(Number(s.monto)||0), 0);
  const totCria   = sueldoTotalActividad_('cria');
  const totRecria = sueldoTotalActividad_('recria');
  const totEng    = sueldoTotalActividad_('engorde');
  const totEstr   = sueldoTotalActividad_('estructura');

  // v302 -- dos pestañas: Sueldos (solo sueldos) y Honorarios veterinarios.
  // Los productos de veterinaria de las facturas pasaron a la pantalla Veterinaria.
  const sdTab = S._sdTab === 'honorarios' ? 'honorarios' : 'sueldos';
  let h = `<div class="page-header">
    <div class="page-title">${sdTab === 'honorarios' ? '🩺 Honorarios veterinarios' : '👤 Sueldos y Cargas'}</div>
    <div class="page-sub">${sdTab === 'honorarios' ? 'Facturas del veterinario por campo y actividad — línea aparte del margen' : 'Registro por campo — distribución automática por actividad'}</div>
    <div style="display:flex;gap:8px;margin-top:8px">
      <button class="radio-pill${sdTab === 'sueldos' ? ' selected' : ''}" onclick="S._sdTab='sueldos';render()">👤 Sueldos</button>
      <button class="radio-pill${sdTab === 'honorarios' ? ' selected' : ''}" onclick="S._sdTab='honorarios';render()">🩺 Honorarios veterinarios</button>
      <button class="radio-pill" onclick="dashIrCostos_('Veterinaria')" title="Remedios, pajuelas y productos de las facturas">💉 Productos veterinarios ↗</button>
    </div>
  </div>`;
  if (sdTab === 'honorarios') return h + buildHonorariosVet302_(campos, mesActual);

  // KPIs
  h += `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px">
    <div style="background:var(--bg2);border-radius:8px;padding:10px 16px;flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);letter-spacing:.05em">Total histórico</div>
      <div style="font-size:18px;font-weight:700">$ ${fn(sueldos.reduce((s,x)=>s+(Number(x.monto)||0),0))}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">todos los períodos</div>
    </div>
    <div style="background:var(--green-bg);border-radius:8px;padding:10px 16px;flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--green-text);letter-spacing:.05em">🐄 Cría</div>
      <div style="font-size:18px;font-weight:700;color:var(--green)">${totCria ? '$ '+fn(totCria) : '—'}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">acumulado ${anio}</div>
    </div>
    <div style="background:var(--gold-bg);border-radius:8px;padding:10px 16px;flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--gold-text);letter-spacing:.05em">🐃 Recría</div>
      <div style="font-size:18px;font-weight:700;color:var(--gold)">${totRecria ? '$ '+fn(totRecria) : '—'}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">acumulado ${anio}</div>
    </div>
    <div style="background:var(--clay-bg);border-radius:8px;padding:10px 16px;flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--clay-text);letter-spacing:.05em">🥩 Engorde</div>
      <div style="font-size:18px;font-weight:700;color:var(--clay)">${totEng ? '$ '+fn(totEng) : '—'}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">acumulado ${anio}</div>
    </div>
    <div style="background:var(--blue-bg);border-radius:8px;padding:10px 16px;flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--blue-text);letter-spacing:.05em">🏗️ Estructura</div>
      <div style="font-size:18px;font-weight:700;color:var(--blue)">${totEstr ? '$ '+fn(totEstr) : '—'}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">acumulado ${anio}</div>
    </div>
  </div>`;

  // PLACEHOLDER to find end of old kpi grid
  const _x = `<div class="kpi" style="padding:10px 12px"><div class="kpi-icon" style="font-size:14px;margin-bottom:3px">📅</div><div class="kpi-label" style="font-size:9.5px">Acumulado ${anio}</div>
      <div class="kpi-val">${totalAnio ? '$ '+fn(totalAnio) : '—'}</div>
      <div class="kpi-sub">${sueldos.filter(s=>String(s.periodo).slice(0,4)===anio).length} registros</div></div>
    <div class="kpi" style="padding:10px 12px"><div class="kpi-icon" style="font-size:14px;margin-bottom:3px">🐄</div><div class="kpi-label" style="font-size:9.5px">Cría acumulado</div>
      <div class="kpi-val" style="color:var(--green);font-size:15px">${totCria ? '$ '+fn(totCria) : '—'}</div>
      <div class="kpi-sub">histórico total</div></div>
    <div class="kpi" style="padding:10px 12px"><div class="kpi-icon" style="font-size:14px;margin-bottom:3px">🐃</div><div class="kpi-label" style="font-size:9.5px">Recría acumulado</div>
      <div class="kpi-val" style="color:var(--gold);font-size:15px">${totRecria ? '$ '+fn(totRecria) : '—'}</div>
      <div class="kpi-sub">histórico total</div></div>
    <div class="kpi" style="padding:10px 12px"><div class="kpi-icon" style="font-size:14px;margin-bottom:3px">🥩</div><div class="kpi-label" style="font-size:9.5px">Engorde acumulado</div>
      <div class="kpi-val" style="color:var(--clay);font-size:15px">${totEng ? '$ '+fn(totEng) : '—'}</div>
      <div class="kpi-sub">histórico total</div></div>
    <div class="kpi" style="padding:10px 12px"><div class="kpi-icon" style="font-size:14px;margin-bottom:3px">🏗️</div><div class="kpi-label" style="font-size:9.5px">Estructura acumulado</div>
      <div class="kpi-val" style="color:var(--blue);font-size:15px">${totEstr ? '$ '+fn(totEstr) : '—'}</div>
      <div class="kpi-sub">histórico total</div></div>
  </div>`;

  // ── Panel: Cargar sueldo mensual ──────────────────────────────
  const campanas = [...new Set(sueldos.map(s=>s.campana||'').filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  h += `<div class="panel" id="sueldo-form-panel">
    <div class="panel-title">➕ Cargar sueldo mensual</div>
    <div class="fgrid">
      <div class="fg">
        <label>Período</label>
        <input type="month" id="sd-periodo" value="${mesActual}">
      </div>
      <div class="fg">
        <label>Campo</label>
        <select id="sd-campo" onchange="window.sdLoadDist_()">
          ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg">
        <label>Total sueldos + cargas ($)</label>
        <input type="number" id="sd-monto" placeholder="Ej: 450000" min="0" step="100" oninput="window.sdCalcPreview_()">
      </div>
      <div class="fg" style="flex:2">
        <label>Observación</label>
        <input type="text" id="sd-obs" placeholder="Aguinaldo, bono, etc.">
      </div>
    </div>
    <!-- Preview distribución del campo seleccionado -->
    <div id="sd-dist-preview" style="margin-top:12px;display:none;background:var(--bg2);border-radius:8px;padding:12px;font-size:13px">
      <div style="font-weight:600;margin-bottom:8px;color:var(--text2)">Distribución aplicada (campo seleccionado):</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap" id="sd-dist-preview-vals"></div>
      <div style="margin-top:8px;font-size:11px;color:var(--text3)">
        ¿Necesitás ajustar para este mes? Modificá los % abajo antes de guardar.
      </div>
      <div class="fgrid" style="margin-top:10px;gap:8px">
        <div class="fg" style="min-width:90px"><label style="color:var(--green-text)">🐄 Cría %</label><input type="number" id="sd-ov-cria" min="0" max="100" step="1" oninput="window.sdOvPreview_()"></div>
        <div class="fg" style="min-width:90px"><label style="color:var(--gold-text)">🐃 Recría %</label><input type="number" id="sd-ov-recria" min="0" max="100" step="1" oninput="window.sdOvPreview_()"></div>
        <div class="fg" style="min-width:90px"><label style="color:var(--clay-text)">🥩 Engorde %</label><input type="number" id="sd-ov-engorde" min="0" max="100" step="1" oninput="window.sdOvPreview_()"></div>
        <div class="fg" style="min-width:90px"><label style="color:var(--blue-text)">🏗️ Estructura %</label><input type="number" id="sd-ov-estructura" min="0" max="100" step="1" oninput="window.sdOvPreview_()"></div>
        <div class="fg" style="min-width:60px;display:flex;flex-direction:column;justify-content:flex-end">
          <label>Total</label><div id="sd-ov-suma" style="font-size:15px;font-weight:700;padding:8px 0">—</div>
        </div>
      </div>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;align-items:center">
      <button class="btn btn-primary" id="sd-guardar-btn" onclick="this.disabled=true;this.textContent='⏳ Guardando…';window.sueldoGuardar_()">💾 Guardar sueldo</button>
      <span id="sd-msg" style="font-size:13px;color:var(--green)"></span>
    </div>
  </div>`;

  // v302 -- Honorarios en su pestaña (buildHonorariosVet302_); los productos de las facturas, en la pantalla Veterinaria.

  // ── Panel: Distribución base por campo ──────────────────────────
  h += `<div class="panel">
    <div class="panel-title" style="cursor:pointer" onclick="const b=document.getElementById('sd-dist-body');if(b){b.style.display=b.style.display==='none'?'block':'none';}">⚖️ Distribución por campo y actividad <span style="font-size:11px;font-weight:400;color:var(--text2);margin-left:8px">— clic para expandir/colapsar</span></div>
    <div id="sd-dist-body" style="display:none">
    <div style="font-size:13px;color:var(--text2);margin-bottom:16px">
      Configurá cómo se distribuyen los sueldos de cada campo entre las actividades. 
      Se aplica por defecto a todos los meses; podés ajustarlo puntualmente al cargar un sueldo.
    </div>`;

  if (!campos.length) {
    h += '<div class="empty-state"><span class="ico">🏡</span><div class="msg">No hay campos cargados en el sistema.</div></div>';
  } else {
    h += '<div style="display:flex;flex-direction:column;gap:12px">';
    campos.forEach(campo => {
      const d = distBaseCampoGet_(campo.campo_id);
      const suma = (d.cria||0)+(d.recria||0)+(d.engorde||0)+(d.estructura||0);
      h += `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:14px 16px">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">🏡 ${campo.nombre}</div>
        <div class="fgrid" style="gap:8px">
          <div class="fg" style="min-width:100px">
            <label style="color:var(--green-text)">🐄 Cría %</label>
            <input type="number" id="sd-cria-${campo.campo_id}" value="${d.cria||0}" min="0" max="100" step="1"
              oninput="window.sdPreview_('${campo.campo_id}')">
          </div>
          <div class="fg" style="min-width:100px">
            <label style="color:var(--gold-text)">🐃 Recría %</label>
            <input type="number" id="sd-recria-${campo.campo_id}" value="${d.recria||0}" min="0" max="100" step="1"
              oninput="window.sdPreview_('${campo.campo_id}')">
          </div>
          <div class="fg" style="min-width:100px">
            <label style="color:var(--clay-text)">🥩 Engorde %</label>
            <input type="number" id="sd-engorde-${campo.campo_id}" value="${d.engorde||0}" min="0" max="100" step="1"
              oninput="window.sdPreview_('${campo.campo_id}')">
          </div>
          <div class="fg" style="min-width:100px">
            <label style="color:var(--blue-text)">🏗️ Estructura %</label>
            <input type="number" id="sd-estructura-${campo.campo_id}" value="${d.estructura||0}" min="0" max="100" step="1"
              oninput="window.sdPreview_('${campo.campo_id}')">
          </div>
          <div class="fg" style="min-width:80px;display:flex;flex-direction:column;justify-content:flex-end">
            <label>Total</label>
            <div id="sd-suma-${campo.campo_id}" style="font-size:16px;font-weight:700;padding:8px 0;color:${suma===100?'var(--green)':'var(--red)'}">
              ${suma}%
            </div>
          </div>
          <div class="fg" style="min-width:100px;display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:2px">
            <button class="btn btn-primary btn-sm" onclick="window.sdDistGuardar_('${campo.campo_id}')">💾 Guardar</button>
            <span id="sd-msg-dist-${campo.campo_id}" style="font-size:11px;color:var(--green);margin-top:4px"></span>
          </div>
        </div>
      </div>`;
    });
    h += '</div>';
  }
  h += '</div></div>';
  // ── Panel: Historial de imputación ────────────────────────────
  h += `<div class="panel">
    <div class="panel-title">📊 Historial de imputación por campo</div>`;

  if (!sueldos.length) {
    h += '<div class="empty-state"><span class="ico">💰</span><div class="msg">Cargá el primer sueldo mensual para ver la imputación.</div></div>';
  } else {
    // Agrupar por período
    const periodos = [...new Set(sueldos.map(s=>String(s.periodo).slice(0,7)))].sort((a,b)=>b.localeCompare(a));
    periodos.forEach(periodo => {
      const regs = sueldos.filter(s=>String(s.periodo).slice(0,7)===periodo);
      const totPer = regs.reduce((sum,s)=>sum+(Number(s.monto)||0),0);
      const totCriaPer    = regs.reduce((sum,s)=>sum+sueldoImporteActividad_(s,'cria'),0);
      const totRecriaPer  = regs.reduce((sum,s)=>sum+sueldoImporteActividad_(s,'recria'),0);
      const totEngPer     = regs.reduce((sum,s)=>sum+sueldoImporteActividad_(s,'engorde'),0);
      const totEstrPer    = regs.reduce((sum,s)=>sum+sueldoImporteActividad_(s,'estructura'),0);

      h += `<div style="margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;padding:8px 4px 4px;border-top:1px solid var(--border)">
        <span style="font-weight:700;font-size:14px">${periodo}</span>
        <span style="font-size:13px;color:var(--text2)">Total: <strong>$ ${fn(totPer)}</strong> &nbsp;·&nbsp;
          <span style="color:var(--green-text)">Cría $ ${fn(totCriaPer)}</span> &nbsp;·&nbsp;
          <span style="color:var(--gold-text)">Rec. $ ${fn(totRecriaPer)}</span> &nbsp;·&nbsp;
          <span style="color:var(--clay-text)">Eng. $ ${fn(totEngPer)}</span> &nbsp;·&nbsp;
          <span style="color:var(--blue-text)">Estr. $ ${fn(totEstrPer)}</span>
        </span>
      </div>`;

      h += `<div class="tw" style="margin-bottom:12px"><table class="dt"><thead><tr>
        <th>Campo</th><th class="tr">Monto</th>
        <th class="tr" style="color:var(--green-text)">🐄 Cría</th>
        <th class="tr" style="color:var(--gold-text)">🐃 Recría</th>
        <th class="tr" style="color:var(--clay-text)">🥩 Engorde</th>
        <th class="tr" style="color:var(--blue-text)">🏗️ Estructura</th>
        <th style="font-size:10px;color:var(--text3)">% usados</th><th></th>
      </tr></thead><tbody>`;

      regs.forEach((s,i) => {
        const idx = sueldos.indexOf(s);
        const d = distEfectiva_(s);
        const campo = campos.find(c=>String(c.campo_id)===String(s.campo_id));
        const monto = Number(s.monto)||0;
        const distBase = distBaseCampoGet_(s.campo_id);
        const hasOverride = s.dist_cria !== undefined && s.dist_cria !== null && s.dist_cria !== '' &&
          (Number(s.dist_cria) !== distBase.cria || Number(s.dist_recria) !== distBase.recria ||
           Number(s.dist_engorde) !== distBase.engorde || Number(s.dist_estructura) !== distBase.estructura);
        h += `<tr>
          <td>
            <strong>${campo ? campo.nombre : s.campo_id}</strong>
            ${hasOverride ? '<span style="font-size:10px;background:var(--gold-bg);color:var(--gold-text);padding:1px 5px;border-radius:10px;margin-left:4px">ajustado</span>' : ''}
            ${s.observacion ? `<div style="font-size:11px;color:var(--text3)">${s.observacion}</div>` : ''}
          </td>
          <td class="tr"><strong>$ ${fn(monto)}</strong></td>
          <td class="tr" style="color:var(--green-text)">$ ${fn(sueldoImporteActividad_(s,'cria'))}</td>
          <td class="tr" style="color:var(--gold-text)">$ ${fn(sueldoImporteActividad_(s,'recria'))}</td>
          <td class="tr" style="color:var(--clay-text)">$ ${fn(sueldoImporteActividad_(s,'engorde'))}</td>
          <td class="tr" style="color:var(--blue-text)">$ ${fn(sueldoImporteActividad_(s,'estructura'))}</td>
          <td style="font-size:11px;color:var(--text3)">${d.cria}/${d.recria}/${d.engorde}/${d.estructura}</td>
          <td style="display:flex;gap:4px">
            <button class="btn btn-secondary btn-sm" onclick="window.sueldoEditar_('${String(s.periodo).slice(0,7)}','${s.campo_id}')" title="Editar">✎</button>
            <button class="btn btn-danger btn-sm" onclick="window.sueldoEliminar_(${idx})" title="Eliminar">🗑</button>
          </td>
        </tr>`;
      });
      h += '</tbody></table></div>';
    });

  }
  h += '</div>';
  return h;
}

function attachSueldosEvents() {

  // Preview suma distribución base por campo
  window.sdPreview_ = function(campo_id) {
    const c = parseInt(document.getElementById('sd-cria-'+campo_id)?.value||0);
    const r = parseInt(document.getElementById('sd-recria-'+campo_id)?.value||0);
    const e = parseInt(document.getElementById('sd-engorde-'+campo_id)?.value||0);
    const s = parseInt(document.getElementById('sd-estructura-'+campo_id)?.value||0);
    const suma = c+r+e+s;
    const el = document.getElementById('sd-suma-'+campo_id);
    if (el) { el.textContent = suma+'%'; el.style.color = suma===100?'var(--green)':'var(--red)'; }
  };

  // Guardar distribución base de un campo
  window.sdDistGuardar_ = async function(campo_id) {
    const c = parseInt(document.getElementById('sd-cria-'+campo_id)?.value||0);
    const r = parseInt(document.getElementById('sd-recria-'+campo_id)?.value||0);
    const e = parseInt(document.getElementById('sd-engorde-'+campo_id)?.value||0);
    const s = parseInt(document.getElementById('sd-estructura-'+campo_id)?.value||0);
    const suma = c+r+e+s;
    const msg = document.getElementById('sd-msg-dist-'+campo_id);
    if (suma !== 100) { if(msg) msg.textContent='⚠ Suman '+suma+'%'; return; }
    try {
      // Buscar si ya existe registro para este campo
      const existing = (S.catalogs && S.catalogs.sueldos_dist || []).find(d => String(d.campo_id) === String(campo_id));
      if (existing) {
        await apiCall('update', { body: { entity: 'sueldos_dist', id: existing.dist_id, data: { ...existing, cria:c, recria:r, engorde:e, estructura:s } } });
      } else {
        await apiCall('create', { body: { entity: 'sueldos_dist', data: { campo_id, cria:c, recria:r, engorde:e, estructura:s } } });
      }
      await loadCatalogs();
      if(msg) { msg.textContent='✅ Guardado'; setTimeout(()=>{ if(msg) msg.textContent=''; },2500); }
      toast('Distribución guardada', 'ok');
      render();
    } catch(err) { toast('Error: '+err.message, 'err'); }
  };

  // Al cambiar campo en el form, cargar su distribución base en el preview
  window.sdLoadDist_ = function() {
    const campo_id = document.getElementById('sd-campo')?.value;
    if (!campo_id) return;
    const d = distBaseCampoGet_(campo_id);
    const preview = document.getElementById('sd-dist-preview');
    const periodo = document.getElementById('sd-periodo')?.value || '';
    // Si ya existe un registro para este período+campo, cargar sus valores
    const existing = sueldosGetAll_().find(s => s.periodo===periodo && String(s.campo_id)===String(campo_id));
    if (existing) {
      document.getElementById('sd-monto').value         = existing.monto || '';
      document.getElementById('sd-obs').value           = existing.observacion || '';
      document.getElementById('sd-ov-cria').value       = existing.dist_cria       !== '' && existing.dist_cria       != null ? existing.dist_cria       : d.cria;
      document.getElementById('sd-ov-recria').value     = existing.dist_recria     !== '' && existing.dist_recria     != null ? existing.dist_recria     : d.recria;
      document.getElementById('sd-ov-engorde').value    = existing.dist_engorde    !== '' && existing.dist_engorde    != null ? existing.dist_engorde    : d.engorde;
      document.getElementById('sd-ov-estructura').value = existing.dist_estructura !== '' && existing.dist_estructura != null ? existing.dist_estructura : d.estructura;
    } else {
      document.getElementById('sd-monto').value         = '';
      document.getElementById('sd-obs').value           = '';
      document.getElementById('sd-ov-cria').value       = d.cria||0;
      document.getElementById('sd-ov-recria').value     = d.recria||0;
      document.getElementById('sd-ov-engorde').value    = d.engorde||0;
      document.getElementById('sd-ov-estructura').value = d.estructura||0;
    }
    window.sdOvPreview_();
    if (preview) preview.style.display = 'block';
    window.sdCalcPreview_();
    window.sdMesInfo_ && window.sdMesInfo_();
  };

  // Preview de importes al escribir el monto
  window.sdCalcPreview_ = function() {
    const campo_id = document.getElementById('sd-campo')?.value;
    const monto = Number(document.getElementById('sd-monto')?.value)||0;
    if (!campo_id || !monto) return;
    const d = {
      cria:      parseInt(document.getElementById('sd-ov-cria')?.value||0),
      recria:    parseInt(document.getElementById('sd-ov-recria')?.value||0),
      engorde:   parseInt(document.getElementById('sd-ov-engorde')?.value||0),
      estructura:parseInt(document.getElementById('sd-ov-estructura')?.value||0),
    };
    const valsEl = document.getElementById('sd-dist-preview-vals');
    if (valsEl) valsEl.innerHTML =
      `<span style="color:var(--green-text)">🐄 Cría: <strong>$ ${fn(monto*d.cria/100)}</strong> (${d.cria}%)</span>` +
      `<span style="color:var(--gold-text)">🐃 Recría: <strong>$ ${fn(monto*d.recria/100)}</strong> (${d.recria}%)</span>` +
      `<span style="color:var(--clay-text)">🥩 Engorde: <strong>$ ${fn(monto*d.engorde/100)}</strong> (${d.engorde}%)</span>` +
      `<span style="color:var(--blue-text)">🏗️ Estructura: <strong>$ ${fn(monto*d.estructura/100)}</strong> (${d.estructura}%)</span>`;
  };

  // Preview suma del override
  window.sdOvPreview_ = function() {
    const c = parseInt(document.getElementById('sd-ov-cria')?.value||0);
    const r = parseInt(document.getElementById('sd-ov-recria')?.value||0);
    const e = parseInt(document.getElementById('sd-ov-engorde')?.value||0);
    const s = parseInt(document.getElementById('sd-ov-estructura')?.value||0);
    const suma = c+r+e+s;
    const el = document.getElementById('sd-ov-suma');
    if (el) { el.textContent = suma+'%'; el.style.color = suma===100?'var(--green)':'var(--red)'; }
    window.sdCalcPreview_();
  };

  // Inicializar preview al cargar la página
  setTimeout(() => {
    window.sdLoadDist_ && window.sdLoadDist_();
    window.sdMesInfo_  && window.sdMesInfo_();
  }, 50);

  // Guardar sueldo
  window.sueldoGuardar_ = async function() {
    const periodo    = document.getElementById('sd-periodo')?.value || '';
    const campo_id   = document.getElementById('sd-campo')?.value || '';
    const monto      = Number(document.getElementById('sd-monto')?.value) || 0;
    const obs        = document.getElementById('sd-obs')?.value.trim() || '';
    const msg        = document.getElementById('sd-msg');
    if (!periodo)  { if(msg) msg.textContent='⚠ Seleccioná el período.'; return; }
    if (!campo_id) { if(msg) msg.textContent='⚠ Seleccioná el campo.'; return; }
    if (!monto)    { if(msg) msg.textContent='⚠ Ingresá el monto.'; return; }
    const cria      = parseInt(document.getElementById('sd-ov-cria')?.value||0);
    const recria    = parseInt(document.getElementById('sd-ov-recria')?.value||0);
    const engorde   = parseInt(document.getElementById('sd-ov-engorde')?.value||0);
    const estructura= parseInt(document.getElementById('sd-ov-estructura')?.value||0);
    const suma = cria+recria+engorde+estructura;
    if (suma !== 100) {
      if (!confirm('⚠ Los porcentajes suman '+suma+'% (no 100%). ¿Guardás igual?')) return;
    }
    try {
      // Buscar si ya existe para este período+campo
      const existing = sueldosGetAll_().find(s => String(s.periodo).slice(0,7)===periodo && String(s.campo_id)===String(campo_id));
      const data = { periodo, campo_id, monto, observacion: obs, fecha_carga: today(),
        dist_cria: cria, dist_recria: recria, dist_engorde: engorde, dist_estructura: estructura };
      if (existing) {
        await apiCall('update', { body: { entity: 'sueldos', id: existing.sueldo_id, data: { ...existing, ...data } } });
      } else {
        await apiCall('create', { body: { entity: 'sueldos', data } });
      }
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      if(msg) { msg.textContent='✅ Guardado'; setTimeout(()=>{ if(msg) msg.textContent=''; },2500); }
      toast('Sueldo guardado — '+periodo+' · $ '+fn(monto), 'ok');
      render(); // render re-crea el botón habilitado
    } catch(err) {
      toast('Error: '+err.message, 'err');
      const btnE = document.getElementById('sd-guardar-btn');
      if (btnE) { btnE.disabled = false; btnE.textContent = '💾 Guardar sueldo'; }
    }
  };

  window.sueldoEditar_ = function(periodo, campo_id) {
    // Normalizar período: Sheets devuelve YYYY-MM-DD, el input necesita YYYY-MM
    const periodoNorm = String(periodo).slice(0, 7);
    const el_periodo = document.getElementById('sd-periodo');
    const el_campo   = document.getElementById('sd-campo');
    if (el_periodo) el_periodo.value = periodoNorm;
    if (el_campo)   el_campo.value   = String(campo_id);
    // Esperar a que el DOM procese los valores antes de cargar la distribución
    setTimeout(() => {
      // Cargar directamente el registro sin depender del período del input
      const existing = sueldosGetAll_().find(s => String(s.periodo).slice(0,7) === periodoNorm && String(s.campo_id) === String(campo_id));
      if (existing) {
        const montoEl = document.getElementById('sd-monto');
        const obsEl   = document.getElementById('sd-obs');
        const criEl   = document.getElementById('sd-ov-cria');
        const recEl   = document.getElementById('sd-ov-recria');
        const engEl   = document.getElementById('sd-ov-engorde');
        const estrEl  = document.getElementById('sd-ov-estructura');
        const preview = document.getElementById('sd-dist-preview');
        if (montoEl) montoEl.value = existing.monto || '';
        if (obsEl)   obsEl.value   = existing.observacion || '';
        const d = distBaseCampoGet_(campo_id);
        if (criEl)  criEl.value  = existing.dist_cria       !== '' && existing.dist_cria       != null ? existing.dist_cria       : d.cria;
        if (recEl)  recEl.value  = existing.dist_recria     !== '' && existing.dist_recria     != null ? existing.dist_recria     : d.recria;
        if (engEl)  engEl.value  = existing.dist_engorde    !== '' && existing.dist_engorde    != null ? existing.dist_engorde    : d.engorde;
        if (estrEl) estrEl.value = existing.dist_estructura !== '' && existing.dist_estructura != null ? existing.dist_estructura : d.estructura;
        if (preview) preview.style.display = 'block';
        window.sdOvPreview_   && window.sdOvPreview_();
        window.sdCalcPreview_ && window.sdCalcPreview_();
        window.sdMesInfo_     && window.sdMesInfo_();
      }
      // Scroll al formulario y focus en monto
      const panel = document.getElementById('sueldo-form-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const montoEl = document.getElementById('sd-monto');
      if (montoEl) montoEl.focus();
    }, 50);
  };

  // v275 -- Honorarios veterinarios
  window.hvTotal_ = function() {
    const v = id => Number(document.getElementById(id)?.value) || 0;
    const t = v('hv-cria') + v('hv-recria') + v('hv-engorde');
    const el = document.getElementById('hv-total'); if (el) el.textContent = '$ ' + fn(t);
  };
  window.hvGuardar_ = async function(btn) {
    const v = id => Number(document.getElementById(id)?.value) || 0;
    const periodo = document.getElementById('hv-periodo')?.value || '';
    const campo_id = document.getElementById('hv-campo')?.value || '';
    const obs = (document.getElementById('hv-obs')?.value || '').trim();
    const cria = v('hv-cria'), recria = v('hv-recria'), engorde = v('hv-engorde');
    const total = cria + recria + engorde;
    if (!periodo) { toast('Elegí el período.', 'err'); return; }
    if (!campo_id) { toast('Elegí el campo.', 'err'); return; }
    if (!(total > 0)) { toast('Cargá el importe de al menos una actividad.', 'err'); return; }
    if (cria < 0 || recria < 0 || engorde < 0) { toast('Los importes no pueden ser negativos.', 'err'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }
    try {
      await apiCall('create', { body: { entity: 'sueldos', data: { periodo, campo_id, monto: total, observacion: obs, fecha_carga: today(),
        dist_cria: cria / total * 100, dist_recria: recria / total * 100, dist_engorde: engorde / total * 100, dist_estructura: 0, concepto: CONCEPTO_HON_VET_ } } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      S.margenBruto = null;
      toast('Honorarios guardados — ' + periodo + ' · $ ' + fn(total), 'ok');
      render();
    } catch (err) {
      toast('Error: ' + err.message, 'err');
      if (btn) { btn.disabled = false; btn.textContent = '💾 Guardar factura'; }
    }
  };
  // v282 -- Cambiar la actividad de un honorario (sobre todo los que trae el
  // importador de facturas, que no tienen campo): pasa el 100% a la elegida.
  window.hvCambiarActividad_ = async function(id, sel) {
    const act = sel.value;
    if (!act) return;
    const nom = { cria: 'Cría', recria: 'Recría', engorde: 'Terminación' }[act];
    if (!confirm('¿Pasar el 100% de este honorario a ' + nom + '?')) { render(); return; }
    sel.disabled = true;
    try {
      await apiCall('update', { body: { entity: 'sueldos', id, data: { dist_cria: act === 'cria' ? 100 : 0, dist_recria: act === 'recria' ? 100 : 0, dist_engorde: act === 'engorde' ? 100 : 0, dist_estructura: 0 } } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
      toast('Honorario pasado a ' + nom, 'ok');
    } catch (err) { toast('Error: ' + err.message, 'err'); }
    render();
  };

  // v285 -- Marcar / desmarcar un honorario o gasto de veterinaria como IATF
  window.vetIatf_ = async function(id, chk) {
    const reg = (S.cache.sueldos || []).find(x => String(x.sueldo_id) === String(id));
    if (!reg) return;
    const obs = obsConTags_(reg, chk.checked);
    chk.disabled = true;
    try {
      await apiCall('update', { body: { entity: 'sueldos', id, data: { observacion: obs } } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      toast(chk.checked ? 'Marcado como IATF' : 'Ya no suma a IATF', 'ok');
    } catch (err) { toast('Error: ' + err.message, 'err'); }
    render();
  };

  window.hvEliminar_ = async function(id) {
    if (!confirm('¿Eliminar este registro?')) return;
    try {
      await apiCall('delete', { body: { entity: 'sueldos', id } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      S.margenBruto = null;
      toast('Factura eliminada', 'ok');
      render();
    } catch (err) { toast('Error: ' + err.message, 'err'); }
  };

  window.sueldoEliminar_ = async function(i) {
    if (!confirm('¿Eliminar este registro?')) return;
    const lista = sueldosGetAll_().sort((a,b)=>b.periodo.localeCompare(a.periodo)||String(a.campo_id).localeCompare(String(b.campo_id)));
    const reg = lista[i];
    if (!reg) return;
    try {
      await apiCall('delete', { body: { entity: 'sueldos', id: reg.sueldo_id } });
      invalidateCache('sueldos');
      await loadEntity('sueldos', true);
      toast('Registro eliminado','ok');
      render();
    } catch(err) { toast('Error: '+err.message, 'err'); }
  };
}



function buildCotizacion() {
  const lista = (S.catalogs && S.catalogs.tipo_cambio || [])
    .slice().sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  const tcHoy = tipoCambioVigente_(today());

  let h = `<div class="page-header">
    <div class="page-title">💵 Cotización U$S</div>
    <div class="page-sub">Historial de tipo de cambio — usado para convertir valores a dólares por fecha</div>
  </div>`;

  // KPIs
  h += `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px">
    <div style="background:var(--green-bg);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--green-text);letter-spacing:.05em">Cotización vigente</div>
      <div style="font-size:18px;font-weight:700;color:var(--green)">${tcHoy ? '$ '+fn(tcHoy.valor)+' / U$S' : '—'}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">${tcHoy ? 'al '+fd(tcHoy.fecha) : 'sin datos'}</div>
    </div>
    <div style="background:var(--bg2);border-radius:8px;padding:10px 16px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);letter-spacing:.05em">Registros históricos</div>
      <div style="font-size:18px;font-weight:700">${lista.length}</div>
      <div style="font-size:10px;color:var(--text3);margin-top:2px">fechas disponibles</div>
    </div>
  </div>`;

  // Panel carga manual
  h += `<div class="panel">
    <div class="panel-title">➕ Cargar cotización</div>
    <div style="font-size:12px;color:var(--text3);margin-bottom:12px">
      El sistema descarga automáticamente la cotización del día al iniciar. Para fechas anteriores, cargalas manualmente acá.
    </div>
    <div class="fgrid" style="align-items:flex-end">
      <div class="fg">
        <label>Fecha</label>
        <input type="date" id="tc-fecha" value="${today()}">
      </div>
      <div class="fg">
        <label>$ por U$S (venta BNA)</label>
        <input type="number" id="tc-valor" placeholder="Ej: 1495" min="1" step="0.01">
      </div>
      <div class="fg">
        <label>Fuente</label>
        <select id="tc-fuente">
          <option value="BNA">Banco Nación (oficial)</option>
          <option value="Manual">Carga manual</option>
          <option value="MEP">Dólar MEP</option>
          <option value="CCL">Dólar CCL</option>
        </select>
      </div>
      <div class="fg" style="flex:0">
        <button class="btn btn-primary" id="tc-guardar-btn"
          onclick="this.disabled=true;this.textContent='⏳…';window.cotizGuardar_()">
          💾 Guardar
        </button>
      </div>
    </div>

    <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border)">
      <div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--text2)">Carga múltiple (pegar desde Excel/planilla)</div>
      <div style="font-size:11px;color:var(--text3);margin-bottom:6px">Una cotización por línea en formato: <code>YYYY-MM-DD TAB valor</code> — podés copiar y pegar desde una hoja de cálculo.</div>
      <textarea id="tc-bulk" rows="5" placeholder="2026-01-15&#9;1200&#10;2026-02-01&#9;1320&#10;2026-03-15&#9;1410"
        style="width:100%;font-family:monospace;font-size:12px;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--text);resize:vertical"></textarea>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center">
        <button class="btn btn-secondary" id="tc-bulk-btn"
          onclick="this.disabled=true;this.textContent='⏳ Guardando…';window.cotizBulkGuardar_()">
          📥 Importar cotizaciones
        </button>
        <button class="btn btn-secondary" onclick="window.actualizarCotizacion_()">🔄 Descargar cotización de hoy</button>
        <span id="tc-msg" style="font-size:13px;color:var(--green)"></span>
      </div>
    </div>
  </div>`;

  // Historial
  h += `<div class="panel">
    <div class="panel-title">📋 Historial de cotizaciones</div>`;
  if (!lista.length) {
    h += '<div class="empty-state"><span class="ico">💵</span><div class="msg">Sin cotizaciones. Cargalas manualmente o descargá la de hoy.</div></div>';
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr>
      <th>Fecha</th><th class="tr">$ / U$S</th><th>Fuente</th><th></th>
    </tr></thead><tbody>`;
    lista.forEach(t => {
      const esHoy = String(t.fecha).slice(0,10) === today();
      h += `<tr ${esHoy?'style="background:var(--green-bg)"':''}>
        <td>${fd(t.fecha)}${esHoy?' <span style="font-size:10px;background:var(--green);color:#fff;padding:1px 6px;border-radius:20px">HOY</span>':''}</td>
        <td class="tr"><strong>$ ${fn(t.valor)}</strong></td>
        <td style="font-size:12px;color:var(--text3)">${t.fuente||'BNA'}</td>
        <td style="display:flex;gap:4px">
          <button class="btn btn-secondary btn-sm" onclick="window.cotizEditar_('${t.tc_id}')" title="Editar">✎</button>
          <button class="btn btn-danger btn-sm" onclick="window.cotizEliminar_('${t.tc_id}')" title="Eliminar">🗑</button>
        </td>
      </tr>`;
    });
    h += '</tbody></table></div>';
  }
  h += '</div>';
  return h;
}

function attachCotizacionEvents() {

  // Guardar una cotización individual
  window.cotizGuardar_ = async function() {
    const fecha  = document.getElementById('tc-fecha')?.value || '';
    const valor  = Number(document.getElementById('tc-valor')?.value) || 0;
    const fuente = document.getElementById('tc-fuente')?.value || 'Manual';
    const btn    = document.getElementById('tc-guardar-btn');
    const resetBtn = () => { if(btn) { btn.disabled=false; btn.textContent='💾 Guardar'; } };
    if (!fecha) { resetBtn(); toast('Ingresá la fecha', 'err'); return; }
    if (!valor) { resetBtn(); toast('Ingresá el valor', 'err'); return; }
    try {
      const lista = S.catalogs && S.catalogs.tipo_cambio || [];
      const existing = lista.find(t => String(t.fecha).slice(0,10) === fecha);
      if (existing) {
        await apiCall('update', { body: { entity: 'tipo_cambio', id: existing.tc_id, data: { ...existing, fecha, valor, fuente } } });
      } else {
        await apiCall('create', { body: { entity: 'tipo_cambio', data: { fecha, valor, fuente } } });
      }
      await loadCatalogs();
      S.corralesTipoCambio = (S.catalogs.tipo_cambio||[]).map(t=>({fecha:t.fecha,valor:Number(t.valor)}));
      toast('Cotización guardada: ' + fd(fecha) + ' → $ ' + fn(valor), 'ok');
      resetBtn();
      render();
    } catch(err) { resetBtn(); toast('Error: ' + err.message, 'err'); }
  };

  // Importar múltiples cotizaciones pegadas desde Excel
  window.cotizBulkGuardar_ = async function() {
    const raw  = document.getElementById('tc-bulk')?.value || '';
    const btn  = document.getElementById('tc-bulk-btn');
    const msg  = document.getElementById('tc-msg');
    const resetBtn = () => { if(btn) { btn.disabled=false; btn.textContent='📥 Importar cotizaciones'; } };
    const lineas = raw.split('\n').map(l=>l.trim()).filter(Boolean);
    if (!lineas.length) { resetBtn(); toast('Pegá al menos una línea', 'err'); return; }
    const registros = [];
    const errores = [];
    lineas.forEach((l, i) => {
      const partes = l.split(/[	;,]/).map(p=>p.trim());
      const fecha = partes[0];
      const valor = Number(partes[1]?.replace(',','.'));
      if (!fecha || !valor || isNaN(valor)) { errores.push('Línea '+(i+1)+': formato inválido'); return; }
      // Validar formato fecha
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fecha)) { errores.push('Línea '+(i+1)+': fecha debe ser YYYY-MM-DD'); return; }
      registros.push({ fecha, valor });
    });
    if (errores.length) { resetBtn(); toast(errores[0], 'err'); return; }
    try {
      const lista = S.catalogs && S.catalogs.tipo_cambio || [];
      let guardados = 0;
      for (const r of registros) {
        const existing = lista.find(t => String(t.fecha).slice(0,10) === r.fecha);
        if (existing) {
          await apiCall('update', { body: { entity: 'tipo_cambio', id: existing.tc_id, data: { ...existing, fecha: r.fecha, valor: r.valor, fuente: 'Manual' } } });
        } else {
          await apiCall('create', { body: { entity: 'tipo_cambio', data: { fecha: r.fecha, valor: r.valor, fuente: 'Manual' } } });
        }
        guardados++;
        if (msg) msg.textContent = '⏳ Guardando ' + guardados + '/' + registros.length + '…';
      }
      await loadCatalogs();
      S.corralesTipoCambio = (S.catalogs.tipo_cambio||[]).map(t=>({fecha:t.fecha,valor:Number(t.valor)}));
      toast(guardados + ' cotizaciones guardadas', 'ok');
      if (document.getElementById('tc-bulk')) document.getElementById('tc-bulk').value = '';
      resetBtn();
      render();
    } catch(err) { resetBtn(); toast('Error: ' + err.message, 'err'); }
  };

  // Editar cotización — carga valores en el formulario
  window.cotizEditar_ = function(tc_id) {
    const lista = S.catalogs && S.catalogs.tipo_cambio || [];
    const t = lista.find(x => String(x.tc_id) === String(tc_id));
    if (!t) return;
    const fechaEl  = document.getElementById('tc-fecha');
    const valorEl  = document.getElementById('tc-valor');
    const fuenteEl = document.getElementById('tc-fuente');
    const btn      = document.getElementById('tc-guardar-btn');
    if (fechaEl)  fechaEl.value  = String(t.fecha).slice(0,10);
    if (valorEl)  valorEl.value  = t.valor;
    if (fuenteEl) fuenteEl.value = t.fuente || 'BNA';
    if (btn)      btn.textContent = '✏️ Actualizar';
    const panel = document.getElementById('tc-guardar-btn')?.closest('.panel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (valorEl) valorEl.focus();
  };

  // Eliminar cotización
  window.cotizEliminar_ = async function(tc_id) {
    if (!confirm('¿Eliminar esta cotización?')) return;
    try {
      await apiCall('delete', { body: { entity: 'tipo_cambio', id: tc_id } });
      await loadCatalogs();
      S.corralesTipoCambio = (S.catalogs.tipo_cambio||[]).map(t=>({fecha:t.fecha,valor:Number(t.valor)}));
      toast('Cotización eliminada', 'ok');
      render();
    } catch(err) { toast('Error: ' + err.message, 'err'); }
  };

  // Descargar cotización de hoy automáticamente
  window.actualizarCotizacion_ = async function() {
    try {
      const res = await fetch('https://dolarapi.com/v1/dolares/oficial', { cache: 'no-store' });
      if (!res.ok) throw new Error('Sin respuesta de la API');
      const data = await res.json();
      const valor = data.venta || data.promedio || null;
      if (!valor) throw new Error('Sin valor en la respuesta');
      const hoy = today();
      const lista = S.catalogs && S.catalogs.tipo_cambio || [];
      const existing = lista.find(t => String(t.fecha).slice(0,10) === hoy);
      if (existing) {
        await apiCall('update', { body: { entity: 'tipo_cambio', id: existing.tc_id, data: { ...existing, valor: Number(valor), fuente: 'BNA' } } });
      } else {
        await apiCall('create', { body: { entity: 'tipo_cambio', data: { fecha: hoy, valor: Number(valor), fuente: 'BNA' } } });
      }
      await loadCatalogs();
      S.corralesTipoCambio = (S.catalogs.tipo_cambio||[]).map(t=>({fecha:t.fecha,valor:Number(t.valor)}));
      toast('Cotización BNA: $ ' + fn(valor) + ' / U$S — guardada', 'ok');
      render();
    } catch (err) {
      toast('No se pudo descargar: ' + err.message, 'err');
    }
  };
}
