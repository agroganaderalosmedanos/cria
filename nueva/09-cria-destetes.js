
function buildDestetes() {  const _criaTabs = [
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
  const items = S.cache.destetes || [];
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const rodeosAptos = rodeosConPrenadasPorCampo(campos[0]?.campo_id);
  h += `<div class="panel">
    <div class="panel-title">Registrar destete</div>
    <p class="helper-text" style="margin-bottom:14px">Conteo por rodeo. Las caravanas individuales se incorporan luego desde la planilla de Animales cuando estén disponibles. El peso es obligatorio (real de la pesada, o estimado si no pesaste) — se usa para valorizar la cesión interna a Recría en el Margen Bruto.</p>
    ${rodeosConPrenadas().length === 0 ? '<p class="helper-text" style="color:var(--clay-text);margin-bottom:14px">⚠ Ningún rodeo tiene vacas preñadas confirmadas por tacto todavía.</p>' : ''}
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="de-campo" onchange="document.getElementById('de-rodeo').innerHTML = rodeoOptionsHtml(rodeosConPrenadasPorCampo(this.value)); deActualizarAvisoNacimientos_()">${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="de-fecha" value="${today()}" onchange="document.getElementById('de-campana-id').innerHTML = svCampanaOptionsHtml_(this.value)"></div>
      <div class="fg"><label>Campaña <span class="opt">(propuesta según la fecha, se puede cambiar)</span></label>
        <select id="de-campana-id">${svCampanaOptionsHtml_(today())}</select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="de-rodeo" onchange="deActualizarAvisoNacimientos_()">${rodeoOptionsHtml(rodeosAptos)}</select>
      </div>
      <div class="fg"><label>Machos</label><input type="number" id="de-machos" placeholder="Ej: 60" min="0" oninput="deActualizarAvisoNacimientos_()"></div>
      <div class="fg"><label>Hembras</label><input type="number" id="de-hembras" placeholder="Ej: 58" min="0" oninput="deActualizarAvisoNacimientos_()"></div>
      <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="de-peso" placeholder="Ej: 180" min="0"></div>
      <div class="fg" style="min-width:240px"><label>Observación</label><input type="text" id="de-obs" placeholder="Opcional"></div>
    </div>
    <div id="de-aviso-nacimientos" style="display:none;margin-top:10px"></div>
    <div style="border-top:1px dashed var(--border);margin-top:14px;padding-top:14px">
      <label style="display:flex;align-items:center;gap:6px;font-weight:600;cursor:pointer;margin-bottom:8px">
        <input type="checkbox" id="de-trasladar-check" onchange="document.getElementById('de-traslado-wrap').style.display=this.checked?'flex':'none'">
        🐄 Trasladar a Recría en el mismo paso
      </label>
      <div id="de-traslado-wrap" class="fgrid" style="display:none">
        <div class="fg"><label>Campo destino</label>
          <select id="de-trasl-campo" onchange="document.getElementById('de-trasl-rodeo').innerHTML = rodeoOptionsHtml(rodeosPorCampo(this.value).filter(r=>normAct_(r.actividad)==='recria'))">
            ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Rodeo destino (Recría)</label>
          <select id="de-trasl-rodeo">${rodeoOptionsHtml(rodeosPorCampo(campos[0]?.campo_id).filter(r=>normAct_(r.actividad)==='recria'))}</select>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--text3);margin-top:4px">Una vez destetado, el ternero ya no está con la madre — biológicamente pasa a ser Recría. Si marcás esto, además del destete se registra automáticamente el Traslado al rodeo elegido.</div>
    </div>
    <button class="btn btn-primary" id="de-save" style="margin-top:12px">Registrar destete</button>
  </div>`;

  // ── Comparativo por rodeo: Preñadas → Terneros Nacidos Vivos → Destetados ──
  // Reusa calcularVacasReproductivas_ (misma cuenta que Estado de Vientres)
  // para Preñadas/Nacidos vivos, y suma Destetes por rodeo madre (el destete
  // se carga directo sobre el rodeo de vacas, no sobre el de terneros).
  // OJO: se usan TERNEROS NACIDOS VIVOS, no "Paridas" — una vaca "parida"
  // puede haber tenido la cría muerta, así que "Paridas" no dice cuántos
  // terneros hay realmente; lo que importa acá es la cría, no el evento de
  // parto de la madre.
  const { filas: filasRepro } = calcularVacasReproductivas_(null, today(), histCampanaSel_('destetes') || evCampanaConPariciones_()); // v298
  const destetadosPorRodeo = {};
  items.filter(d => { const c = histCampanaSel_('destetes') || evCampanaConPariciones_(); return campanaEfectiva_(d.fecha, d.campana_id) === String(c); }).forEach(d => { destetadosPorRodeo[String(d.rodeo_id)] = (destetadosPorRodeo[String(d.rodeo_id)]||0) + (Number(d.total)||0); });
  const rodeosCatDestetes = (S.catalogs && S.catalogs.rodeos) || [];
  // Los totales SIEMPRE se calculan sobre TODOS los rodeos (incluidos los que
  // ya redistribuyeron todo y quedaron sin stock propio) — igual que hace
  // Estado de Vientres — para que el total de acá coincida siempre con el de
  // allá. Solo se OCULTAN de la lista visual las filas sin stock (no tiene
  // sentido mostrar una fila en 0/0/0), pero sin restarlas del total.
  // v302 -- misma base que el Dashboard y Estado de Vientres: 1.416 preñadas.
  // Las que salieron sin parir (venta/descarte/sanidad/posible aborto) son una
  // columna propia, y las madres de guacho cuentan como paridas (su guacho suma
  // en nacidos vivos y al pie). % pérdidas = preñadas que no terminaron con un
  // ternero al pie (ni faltan parir) ÷ preñadas.
  const filasConDatos = filasRepro.filter(f => !f.sinTactoFinal).map(f => {
    const rodeoObj = rodeosCatDestetes.find(r => r.nombre === f.nombre && campoNombre(r.campo_id) === f.campo);
    const destetados = rodeoObj ? (destetadosPorRodeo[String(rodeoObj.rodeo_id)] || 0) : 0;
    const cab = (f.salidasExternas && f.salidasExternas.cabezas) || 0;
    const mg = Math.min(f.madresGuacho || 0, cab);
    const prenadas = (f.prenadasAjustadas || 0) + cab;
    const nacidosVivos = (f.nacidosVivos || 0) + mg;
    const alPie = f.ternerosAlPie == null ? null : f.ternerosAlPie + mg;
    return { nombre: f.nombre, campo: f.campo, stockActual: f.stockActual, prenadas, salieron: cab - mg, nacidosVivos, destetados,
      faltan: f.pendientesAjustado || 0, abortos: f.abortos || 0, nacM: f.nacidosMuertos || 0, muertas: f.muertas || 0,
      muertosPost: f.ternerosMuertosPostParto || 0, alPie, mg, paridas: (f.yaParieron || 0) + mg, mellizos: f.mellizos || 0,
      dif: (f.prenadasAjustadas || 0) + cab - (cab - mg) - (f.abortos || 0) - (f.muertas || 0) - ((f.yaParieron || 0) + mg) - (f.pendientesAjustado || 0) };
  });
  const T = k => filasConDatos.reduce((a, f) => a + (Number(f[k]) || 0), 0);
  const totFaltan302 = T('faltan');
  // Terneros logrados = al pie que quedan + los ya destetados (al destetar, salen del pie y pasan a destetados)
  const pctPerd = (pren, alPie, dest, falt) => pren > 0 && alPie != null ? fn((pren - alPie - dest - falt) / pren * 100, 1) + '%' : '—';
  const pctLogr = (pren, alPie, dest) => pren > 0 && alPie != null ? fn((alPie + dest) / pren * 100, 1) + '%' : '—';
  const comparativo = filasConDatos.filter(f => f.stockActual > 0 && (f.prenadas || f.nacidosVivos || f.destetados));
  h += `<div class="panel">
    <div class="panel-title">📊 Comparativo por rodeo — de la preñez al ternero destetado</div>
    <p class="helper-text" style="margin-bottom:10px">"Preñadas" son las mismas del Dashboard y de <button class="btn btn-ghost btn-sm" onclick="goto('estado_vientres')" style="font-size:12px;padding:0 4px">🐮 Estado de Vientres</button>. Nacidos vivos y al pie incluyen los guachos. ${totFaltan302 > 0 ? `La parición todavía no terminó: <b>${fn(totFaltan302)}</b> vacas faltan parir, así que el % de pérdidas es parcial.` : 'La parición terminó.'} <b>Terneros logrados</b> = al pie hoy + destetados (a medida que se desteta, pasan de una columna a la otra). <b>% logrado</b> = terneros logrados ÷ preñadas; <b>% pérdidas</b> = el resto. La fila se lee como una cuenta: preñadas − salieron − abortaron − vacas muertas = paridas; paridas + mellizos − nacidos muertos = nacidos vivos; nacidos vivos − murieron = al pie.${T('dif') ? ' <b style="color:var(--red)">"Sin explicar"</b> es lo que no cierra en Estado de Vientres (ej. Vacas Rodeo 3).' : ''} Pasá el mouse por el % de pérdidas para ver el detalle.</p>`;
  if (!comparativo.length) {
    h += `<div class="empty-state"><span class="ico">◌</span><div class="msg">Sin datos de preñadas/nacimientos/destetes todavía.</div></div>`;
  } else {
    h += `<div class="tw"><table class="dt"><thead><tr>
      <th>Rodeo</th><th>Campo</th><th class="tc">Preñadas</th><th class="tc">− Salieron sin parir</th><th class="tc">− Abortaron</th><th class="tc">− Vacas muertas</th>${T('dif') ? '<th class="tc">− Sin explicar</th>' : ''}<th class="tc">= Paridas</th><th class="tc">+ Mellizos</th><th class="tc">− Nacidos muertos</th><th class="tc">= Nacidos vivos</th><th class="tc">− Murieron después de nacer</th><th class="tc">= Al pie hoy</th><th class="tc">Destetados</th>${totFaltan302 ? '<th class="tc">Faltan parir</th>' : ''}<th class="tc">Terneros logrados</th><th class="tc">% logrado (preñez → destete)</th><th class="tc">% pérdidas</th>
    </tr></thead><tbody>`;
    comparativo.forEach(f => {
      h += `<tr><td><strong>${f.nombre}</strong></td><td>${f.campo}</td>
        <td class="tc">${fn(f.prenadas)}</td>
        <td class="tc">${fn(f.salieron)}</td>
        <td class="tc">${fn(f.abortos)}</td>
        <td class="tc">${fn(f.muertas)}</td>
        ${T('dif') ? `<td class="tc" style="color:var(--red)">${f.dif ? fn(f.dif) : '—'}</td>` : ''}
        <td class="tc">${fn(f.paridas)}</td>
        <td class="tc">${f.mellizos ? fn(f.mellizos) : '—'}</td>
        <td class="tc">${fn(f.nacM)}</td>
        <td class="tc" style="color:var(--green-text)">${fn(f.nacidosVivos)}</td>
        <td class="tc" style="color:var(--clay-text)">${fn(f.muertosPost)}</td>
        <td class="tc">${f.alPie == null ? '—' : fn(f.alPie)}</td>
        <td class="tc" style="color:var(--gold-text)">${fn(f.destetados)}</td>
        ${totFaltan302 ? `<td class="tc">${f.faltan ? fn(f.faltan) : '—'}</td>` : ''}
        <td class="tc"><strong>${f.alPie == null ? '—' : fn(f.alPie + f.destetados)}</strong></td>
        <td class="tc" style="color:var(--green-text)"><strong>${pctLogr(f.prenadas, f.alPie, f.destetados)}</strong></td>
        <td class="tc" style="color:var(--clay-text)" title="Salieron sin parir ${f.salieron} · abortos ${f.abortos} · nacidos muertos ${f.nacM} · vacas muertas ${f.muertas} · terneros muertos después de nacer ${f.muertosPost}"><strong>${pctPerd(f.prenadas, f.alPie, f.destetados, f.faltan)}</strong>${f.faltan ? ' <span style="font-size:10px;color:var(--text3)">(parcial)</span>' : ''}</td></tr>`;
    });
    // Los totales salen de TODOS los rodeos (también los sin stock), para coincidir con Estado de Vientres.
    h += `<tr style="background:var(--bg2);font-weight:800">
      <td colspan="2">TOTAL</td>
      <td class="tc">${fn(T('prenadas'))}</td>
      <td class="tc">${fn(T('salieron'))}</td>
      <td class="tc">${fn(T('abortos'))}</td>
      <td class="tc">${fn(T('muertas'))}</td>
      ${T('dif') ? `<td class="tc" style="color:var(--red)">${fn(T('dif'))}</td>` : ''}
      <td class="tc">${fn(T('paridas'))}</td>
      <td class="tc">${fn(T('mellizos'))}</td>
      <td class="tc">${fn(T('nacM'))}</td>
      <td class="tc" style="color:var(--green-text)">${fn(T('nacidosVivos'))}</td>
      <td class="tc" style="color:var(--clay-text)">${fn(T('muertosPost'))}</td>
      <td class="tc">${fn(T('alPie'))}</td>
      <td class="tc" style="color:var(--gold-text)">${fn(T('destetados'))}</td>
      ${totFaltan302 ? `<td class="tc">${fn(totFaltan302)}</td>` : ''}
      <td class="tc">${fn(T('alPie') + T('destetados'))}</td>
      <td class="tc" style="color:var(--green-text)">${pctLogr(T('prenadas'), T('alPie'), T('destetados'))}</td>
      <td class="tc" style="color:var(--clay-text)">${pctPerd(T('prenadas'), T('alPie'), T('destetados'), totFaltan302)}</td></tr>`;
    h += '</tbody></table></div>';
  }
  h += '</div>';

  h += histCampanaBarHtml_('destetes');
  // ── Historial con filtros de campo y rodeo ──
  h += `<div class="fgrid" style="margin-bottom:10px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="de-hist-campo" onchange="deCampoHistorialCambio_(this.value)">
        <option value="">Todos los campos</option>
        ${campos.map(c=>`<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="de-hist-rodeo" onchange="deFiltrarHistorial_()">
        <option value="">Todos los rodeos</option>
        ${rodeosConPrenadas().map(r=>`<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-secondary btn-sm" id="de-confirmar-campanas-btn" onclick="confirmarCampanasBloque_('destetes', 'Destetes', 'de-confirmar-campanas-btn')" style="margin-bottom:10px;font-size:12px">🔄 Confirmar campañas por fecha (masivo)</button>
  <div id="de-hist-tabla">` + buildDestetesTabla_(items.filter(d => histEnCampana_('destetes', d))) + `</div>`;
  return h;
}
// Columnas + armado de la tabla de historial de Destetes — separado para
// reusarlo en el render inicial y en el refiltrado por campo/rodeo.
function buildDestetesTabla_(items) {
  return buildEntityTable(items.slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))).map(conCampanaNombreDestete_), [
    { key: 'fecha', label: 'Fecha', render: v => fd(v) },
    { key: '_campanaNombre', label: 'Campaña', render: v => v.startsWith('⚠') ? `<span style="color:var(--clay-text)">${v}</span>` : (v.includes('(sin confirmar)') ? `<span style="color:var(--text3)">${v}</span>` : v) },
    { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
    { key: 'machos', label: 'Machos', render: v => fn(v) },
    { key: 'hembras', label: 'Hembras', render: v => fn(v) },
    { key: 'total', label: 'Total', render: v => `<strong>${fn(v)}</strong>` },
    { key: 'peso_prom_kg', label: 'Peso prom.', render: v => v ? fn(v) + ' kg' : '—' },
  ], 'destetes', 'destete_id');
}
// Nombre de campaña para mostrar en la tabla — deriva de campana_id (fuente
// de verdad); si falta (registro viejo, cargado antes de v20), se propone
// por fecha, marcada "(sin confirmar)". Mismo criterio que el resto.
function conCampanaNombreDestete_(it) {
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
window.deActualizarAvisoNacimientos_ = function() {
  const aviso = document.getElementById('de-aviso-nacimientos');
  if (!aviso) return;
  const rodeoId = document.getElementById('de-rodeo')?.value;
  if (!rodeoId) { aviso.style.display = 'none'; return; }
  const { nacidos, yaDestetados, disponibles } = ternerosDisponiblesParaDestete_(rodeoId);
  const machos = Number(document.getElementById('de-machos')?.value) || 0;
  const hembras = Number(document.getElementById('de-hembras')?.value) || 0;
  const total = machos + hembras;

  if (nacidos === 0) {
    aviso.style.display = 'block';
    aviso.innerHTML = `<div style="background:rgba(200,50,50,0.1);border:1px solid var(--red);border-radius:8px;padding:10px 14px;font-size:13px;color:var(--red);font-weight:600">
      ⚠ Este rodeo no tiene ningún nacimiento (Parición) registrado todavía. Cargá la Parición antes de destetar, o vas a estar destetando terneros que el sistema no sabe que nacieron.
    </div>`;
  } else if (total > disponibles) {
    aviso.style.display = 'block';
    aviso.innerHTML = `<div style="background:rgba(200,150,40,0.1);border:1px solid var(--clay);border-radius:8px;padding:10px 14px;font-size:13px;color:var(--clay-text);font-weight:600">
      ⚠ Estás destetando ${fn(total)} terneros, pero este rodeo tiene ${fn(disponibles)} disponibles (${fn(nacidos)} nacidos${yaDestetados>0?' − '+fn(yaDestetados)+' ya destetados':''}). Revisá si falta cargar alguna Parición.
    </div>`;
  } else {
    aviso.style.display = 'block';
    aviso.innerHTML = `<div style="background:var(--green-bg);border:1px solid var(--green);border-radius:8px;padding:8px 14px;font-size:12.5px;color:var(--green-text)">
      ✓ ${fn(disponibles)} terneros disponibles para destetar en este rodeo (${fn(nacidos)} nacidos${yaDestetados>0?', '+fn(yaDestetados)+' ya destetados':''}).
    </div>`;
  }
};

function attachDestetesEvents() {
  window.deCampoHistorialCambio_ = function(campoId) {
    const rid = document.getElementById('de-hist-rodeo');
    if (rid) rid.innerHTML = '<option value="">Todos los rodeos</option>' + rodeoOptionsHtml(rodeosConPrenadasPorCampo(campoId));
    deFiltrarHistorial_();
  };
  window.deFiltrarHistorial_ = function() {
    const campoId = document.getElementById('de-hist-campo')?.value || '';
    const rodeoId = document.getElementById('de-hist-rodeo')?.value || '';
    const items = (S.cache.destetes || []).filter(d => {
      if (!histEnCampana_('destetes', d)) return false;
      if (rodeoId && String(d.rodeo_id) !== rodeoId) return false;
      if (campoId && !rodeoId) {
        const r = (S.catalogs?.rodeos||[]).find(x=>String(x.rodeo_id)===String(d.rodeo_id));
        if (!r || String(r.campo_id) !== campoId) return false;
      }
      return true;
    });
    const el = document.getElementById('de-hist-tabla');
    if (el) { el.innerHTML = buildDestetesTabla_(items); attachTableDeleteEvents('destetes', 'destete_id'); }
  };
  deActualizarAvisoNacimientos_();
  const save = document.getElementById('de-save');
  if (save) save.onclick = async () => {
    const machos = Number(document.getElementById('de-machos').value) || 0;
    const hembras = Number(document.getElementById('de-hembras').value) || 0;
    if (machos === 0 && hembras === 0) { toast('Ingresá machos o hembras destetados.', 'err'); return; }
    const peso = Number(document.getElementById('de-peso').value) || 0;
    if (peso <= 0) { toast('El peso promedio es obligatorio — se usa para calcular la cesión interna a Recría. Si no pesaste, cargá una estimación.', 'err'); return; }
    const data = {
      fecha: document.getElementById('de-fecha').value,
      campana_id: document.getElementById('de-campana-id').value,
      rodeo_id: document.getElementById('de-rodeo').value,
      machos, hembras, total: machos + hembras,
      peso_prom_kg: peso,
      observacion: document.getElementById('de-obs').value.trim(),
    };
    if (!data.fecha || !data.rodeo_id) { toast('Completá fecha y rodeo.', 'err'); return; }

    // Validación: no permitir destetar más terneros de los que realmente nacieron
    // (o sin ningún nacimiento registrado) — evita un destete "fantasma" por olvido
    // de cargar la Parición correspondiente.
    const { nacidos, disponibles } = ternerosDisponiblesParaDestete_(data.rodeo_id);
    if (nacidos === 0) {
      const continuar = confirm('⚠ Este rodeo no tiene ningún nacimiento (Parición) registrado. ¿Seguro que querés registrar el destete igual?\n\nSi todavía no cargaste la Parición, cancelá y cargala primero.');
      if (!continuar) return;
    } else if (data.total > disponibles) {
      const continuar = confirm('⚠ Estás destetando ' + data.total + ' terneros, pero solo hay ' + disponibles + ' disponibles en este rodeo (según las Pariciones cargadas).\n\n¿Seguro que querés continuar igual?');
      if (!continuar) return;
    }

    const trasladar = document.getElementById('de-trasladar-check')?.checked;
    const rodeoDestRecria = document.getElementById('de-trasl-rodeo')?.value;
    if (trasladar && !rodeoDestRecria) { toast('Elegí el rodeo de Recría destino, o destildá "Trasladar a Recría".', 'err'); return; }

    save.disabled = true;
    try {
      // v343 -- UN solo viaje (backend v36): destete + su traslado a Recría con
      // el tag [deid:<número del destete>] que pone el backend. Si el destete no
      // se graba, el traslado tampoco. Backend anterior a v36: camino viejo.
      if ((await backendVersion_()) >= 36) {
        const opsDe = [{ op: 'create', entity: 'destetes', grupo: 'D', data }];
        let rodeoDestinoL = null;
        if (trasladar && rodeoDestRecria) {
          const rodeoMadre = rodeosTodos().find(r => String(r.rodeo_id) === String(data.rodeo_id));
          const rodeoTern = rodeoMadre ? rodeosTodos().find(r => r.nombre === 'Terneros (' + rodeoMadre.nombre + ')' && String(r.campo_id) === String(rodeoMadre.campo_id)) : null;
          const rodeoOrigen = rodeoTern || rodeoMadre;
          rodeoDestinoL = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoDestRecria));
          opsDe.push({ op: 'create', entity: 'movimientos', grupo: 'D', data: {
            tipo: 'Traslado en bloque',
            fecha: data.fecha,
            campo_origen_id: rodeoOrigen ? rodeoOrigen.campo_id : '',
            rodeo_origen_id: rodeoOrigen ? rodeoOrigen.rodeo_id : data.rodeo_id,
            campo_destino_id: rodeoDestinoL ? rodeoDestinoL.campo_id : document.getElementById('de-trasl-campo')?.value,
            rodeo_destino_id: rodeoDestRecria,
            cantidad: data.total,
            peso_prom_kg: peso,
            campana_id: data.campana_id,
            observaciones: '[deid:{{ref:0}}] Traslado por destete — ' + data.total + ' terneros (' + machos + ' machos, ' + hembras + ' hembras)',
          } });
        }
        const loteDe = await apiLote_(opsDe, (trasladar && rodeoDestRecria) ? ['destetes', 'movimientos', 'stock'] : ['destetes']);
        if (loteDe) {
          const R = loteDe.resultados || [];
          if (!R[0] || !R[0].ok) throw new Error((R[0] && R[0].error) || 'No se pudo grabar el destete.');
          S.dashboard = null; S._resultCria = null;
          S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
          if (opsDe.length > 1) {
            if (!R[1] || !R[1].ok) { render(); throw new Error('Destete registrado, pero el traslado a Recría no se pudo grabar: ' + ((R[1] && R[1].error) || 'sin respuesta')); }
            toast('✓ Destete registrado y trasladado a "' + (rodeoDestinoL?.nombre || 'Recría') + '"', 'ok');
          } else {
            toast('Destete registrado — ' + data.total + ' terneros', 'ok');
          }
          render();
          return;
        }
      }
      const deResult = await apiCall('create', { body: { entity: 'destetes', data } });
      const desteteId = deResult && deResult.id;
      invalidateCache('destetes');

      if (trasladar && rodeoDestRecria) {
        // v302 -- los terneros salen del rodeo "Terneros (<madres>)", no del de las
        // MADRES (antes el traslado restaba vacas y dejaba los terneros al pie).
        const rodeoMadre = rodeosTodos().find(r => String(r.rodeo_id) === String(data.rodeo_id));
        const rodeoTern = rodeoMadre ? rodeosTodos().find(r => r.nombre === 'Terneros (' + rodeoMadre.nombre + ')' && String(r.campo_id) === String(rodeoMadre.campo_id)) : null;
        const rodeoOrigen = rodeoTern || rodeoMadre;
        const rodeoDestino = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoDestRecria));
        const movData = {
          tipo: 'Traslado en bloque',
          fecha: data.fecha,
          campo_origen_id: rodeoOrigen ? rodeoOrigen.campo_id : '',
          rodeo_origen_id: rodeoOrigen ? rodeoOrigen.rodeo_id : data.rodeo_id,
          campo_destino_id: rodeoDestino ? rodeoDestino.campo_id : document.getElementById('de-trasl-campo')?.value,
          rodeo_destino_id: rodeoDestRecria,
          cantidad: data.total,
          peso_prom_kg: peso,
          campana_id: data.campana_id,
          // Tag [deid:<id>] — mismo patrón que [cid:...]/[pid:...]/[abid:...]/[erid:...].
          // Antes este traslado no llevaba ningún tag, así que no había forma de
          // encontrarlo después para sincronizarlo o borrarlo en cascada si se
          // editaba/borraba el Destete — ese arreglo queda pendiente para otra
          // sesión, pero el tag ya se agrega ahora para no perder la referencia.
          observaciones: `[deid:${desteteId}] Traslado por destete — ` + data.total + ' terneros (' + machos + ' machos, ' + hembras + ' hembras)',
        };
        await apiCall('create', { body: { entity: 'movimientos', data: movData } });
        invalidateCache('movimientos');
        await Promise.all([loadEntity('movimientos', true), (async()=>{S.stock=null; await loadStock();})()]);
        toast('✓ Destete registrado y trasladado a "' + (rodeoDestino?.nombre || 'Recría') + '"', 'ok');
      } else {
        toast('Destete registrado — ' + data.total + ' terneros', 'ok');
      }

      await loadEntity('destetes', true);
      S.dashboard = null; S._resultCria = null;
      S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
      render();
    } catch (err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('destetes', 'destete_id');
}
