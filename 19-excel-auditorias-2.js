
// v326 -- separador de miles en TODOS los Excel: los números sin formato salen "1.506.615.825"
// (Excel usa el punto de Argentina). No toca IDs, caravanas, años ni códigos (se mira el título de la columna).
function xlFormatoMiles326_(wb) {
  try {
    const XL = window.XLSX; if (!XL || !wb || !wb.Sheets) return;
    const NO = /(^|[^a-záéíóú])(id|ids|caravana|caravanas|año|anio|nro|n°|nº|código|codigo|pid|abid|cuit|dni|tel[eé]fono|versi[oó]n)([^a-záéíóú]|$)/i;
    (wb.SheetNames || []).forEach(nm => {
      const ws = wb.Sheets[nm]; if (!ws || !ws['!ref']) return;
      const rg = XL.utils.decode_range(ws['!ref']);
      // v327 -- todo centrado en alto (antes unas celdas arriba y otras abajo en la misma fila)
      Object.keys(ws).forEach(a => { if (a[0] === '!') return; const cel = ws[a]; if (!cel || typeof cel !== 'object') return;
        const st = cel.s && typeof cel.s === 'object' ? cel.s : {}; cel.s = Object.assign({}, st, { alignment: Object.assign({}, st.alignment || {}, { vertical: 'center' }) }); });
      for (let c = rg.s.c; c <= rg.e.c; c++) {
        let titulo = '';
        for (let r = rg.s.r; r <= rg.e.r; r++) {
          const a = XL.utils.encode_cell({ r, c }), cel = ws[a];
          if (!cel) continue;
          if (cel.t === 's' && String(cel.v || '').trim()) { titulo = String(cel.v); continue; }
          if (cel.t !== 'n' || typeof cel.v !== 'number' || !isFinite(cel.v)) continue;
          if (cel.z && cel.z !== 'General') continue;
          if (NO.test(titulo)) continue;
          const z = Number.isInteger(cel.v) ? '#,##0' : '#,##0.00';
          cel.z = z;
          if (cel.s && typeof cel.s === 'object') cel.s = Object.assign({}, cel.s, { numFmt: z }); else cel.s = { numFmt: z };
        }
      }
    });
  } catch (e) { console.warn('formato miles', e); }
}
async function exportarAuditoriaMargenBrutoExcel_() {
  toast('Generando Excel de Margen Bruto Ganadero... puede tardar unos segundos', 'ok');
  const tabOrig = S.mbTab;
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
    const corte = S._corteGlobal || today();
    const moneda = S.margenBrutoMoneda || 'ARS';
    const campanas = (S.cache.campanas || []);
    const activa = campanas.find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
    const campId = S._mbCampana || (activa ? activa.campana_id : (campanas[0] && campanas[0].campana_id) || '');
    const camp = campanas.find(c => String(c.campana_id) === String(campId));
    if (!camp) { toast('Elegí una campaña', 'err'); return; }
    const enCurso = camp.activa === true || String(camp.activa).toUpperCase() === 'TRUE';
    const BORDE = { style: 'thin', color: { rgb: 'D9D9D9' } };
    const B = { top: BORDE, bottom: BORDE, left: BORDE, right: BORDE };
    const ST = {
      titulo: { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 13 }, fill: { fgColor: { rgb: '2F4F2F' } } },
      camp: { font: { bold: true, sz: 12, color: { rgb: '2F4F2F' } }, fill: { fgColor: { rgb: 'F3EDE2' } } },
      lbl: { font: { bold: true, color: { rgb: '555555' } } },
      h: { font: { bold: true, sz: 12, color: { rgb: '1F3864' } }, fill: { fgColor: { rgb: 'E8EEF6' } }, border: { bottom: { style: 'medium', color: { rgb: '1F3864' } } } },
      th: { font: { bold: true, color: { rgb: '1F3864' } }, fill: { fgColor: { rgb: 'D6E4F0' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: B },
      tr: { border: B, alignment: { vertical: 'top', wrapText: true } },
      tot: { font: { bold: true }, fill: { fgColor: { rgb: 'F2F2F2' } }, border: B, alignment: { vertical: 'top', wrapText: true } },
      kv: { font: { bold: true } },
      txt: { font: { italic: true, color: { rgb: '555555' } }, alignment: { wrapText: true, vertical: 'top' } },
    };
    const pestanas = [['reporte', 'Reporte Directorio'], ['resultado', 'Resultado económico'], ['costos', 'Costos'], ['productivo', 'Resultados productivos'], ['control', 'Control']];
    const wb = XLSX.utils.book_new();
    for (const [k, nombre] of pestanas) {
      S.mbTab = k;
      const ws = xlHojaDesdeHtml324_(XLSX, buildMargenBruto(), `Agroganadera Los Médanos — Margen Bruto Ganadero — ${nombre}`, { camp, enCurso, corte, moneda });
      XLSX.utils.book_append_sheet(wb, ws, nombre.slice(0, 31));
    }
    S.mbTab = tabOrig;
    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buf], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Margen_Bruto_${String(camp.nombre).replace('/', '-')}_${enCurso ? 'al_' + corte : 'cerrada'}${moneda === 'USD' ? '_USD' : ''}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de Margen Bruto Ganadero descargado', 'ok');
  } catch (err) {
    S.mbTab = tabOrig;
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

async function exportarAuditoriaEngordeExcel_() {
  toast('Generando Excel de auditoría... puede tardar unos segundos', 'ok');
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
    for (const ent of ['movimientos','ventas','mortandad','pesadas','egresos_recria']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }

    // Antes esto exportaba SIEMPRE todos los campos juntos, sin importar el
    // filtro de campo que tuviera elegido el Dashboard (S._dashEngCampo) — por
    // eso el Excel daba más alto que el Dashboard cuando había un campo
    // específico seleccionado en pantalla.
    const campFiltroEngAudit = S._dashEngCampo || '';
    const rodeosEng = campFiltroEngAudit
      ? rodeosEngordeValidos_().filter(r => String(r.campo_id) === String(campFiltroEngAudit))
      : rodeosEngordeValidos_();
    const rodeosEngIds = new Set(rodeosEng.map(r => String(r.rodeo_id)));
    const corte = S._corteEng || today();
    const stockACorte = stockPorRodeoACorte_(corte);
    const movsTodos = (S.cache.movimientos || []).filter(m => (m.fecha||'') <= corte);
    const ventasTodas = (S.cache.ventas || []).filter(v => rodeosEngIds.has(String(v.rodeo_id)) && (v.fecha_salida||'') <= corte);
    const tc = tipoCambioVigente_(corte);
    const tcVal = tc ? Number(tc.valor || tc) : null;

    const BORDE = { style:'thin', color:{rgb:'D9D9D9'} };
    const B = { top:BORDE, bottom:BORDE, left:BORDE, right:BORDE };
    const ST_TITULO = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'left',vertical:'center'}, border:B };
    const ST_HEADER = { font:{bold:true,color:{rgb:'1F3864'}}, fill:{fgColor:{rgb:'D6E4F0'}}, alignment:{horizontal:'center',vertical:'center',wrapText:true}, border:B };
    const ST_ROW = { alignment:{horizontal:'center'}, border:B };
    const ST_ROW_ALT = { alignment:{horizontal:'center'}, border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_ROWLBL = { border:B };
    const ST_ROWLBL_ALT = { border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_TOTAL = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'center'}, border:B };
    const ST_TOTALLBL = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, border:B };
    const ST_DIFF = { alignment:{horizontal:'center'}, border:B, font:{bold:true,color:{rgb:'C00000'}} };

    function estilarFila_(ws, r0, ncols, style) {
      for (let c = 0; c < ncols; c++) {
        const addr = XLSX.utils.encode_cell({ r:r0, c });
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        ws[addr].s = style;
      }
    }

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantalla324_(XLSX, wb, 'engorde'); } catch (e) { console.warn('hoja pantalla', e); } // v324 -- primero, todo lo que se ve en pantalla

    // ── HOJA 1: Conciliación de cabezas por corral ──────────────────────
    const headers1 = ['Corral','Campo','EI','+ Entradas (traslados)','− Salidas (traslados)','− Ventas','− Mortandad','= EF calculado','EF real (stock)','Diferencia'];
    const filas1 = rodeosEng.map(r => {
      const rid = String(r.rodeo_id);
      const eiR = movsTodos.filter(m => m.tipo==='Saldo inicial' && String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const entradasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const salidasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const ventasR = ventasTodas.filter(v => String(v.rodeo_id)===rid).reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
      const mortR = (S.cache.mortandad||[]).filter(m => String(m.rodeo_id)===rid && (m.fecha||'')<=corte).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
      const efCalcR = eiR + entradasR - salidasR - ventasR - mortR;
      const efRealR = Math.max(0, stockACorte[rid]||0);
      return { nombre: r.nombre, campo: campoNombre(r.campo_id), eiR, entradasR, salidasR, ventasR, mortR, efCalcR, efRealR, diff: efRealR-efCalcR };
    }).filter(f => f.eiR||f.entradasR||f.salidasR||f.ventasR||f.mortR||f.efRealR);
    const aoa1 = [
      [`Agroganadera Los Médanos — Auditoría Terminación (cabezas)`],
      ['Fecha de corte', fd(corte)],
      [],
      headers1,
    ];
    filas1.forEach(f => aoa1.push([f.nombre, f.campo, f.eiR, f.entradasR, f.salidasR, f.ventasR, f.mortR, f.efCalcR, f.efRealR, f.diff]));
    aoa1.push(['TOTAL','',
      filas1.reduce((s,f)=>s+f.eiR,0), filas1.reduce((s,f)=>s+f.entradasR,0), filas1.reduce((s,f)=>s+f.salidasR,0),
      filas1.reduce((s,f)=>s+f.ventasR,0), filas1.reduce((s,f)=>s+f.mortR,0), filas1.reduce((s,f)=>s+f.efCalcR,0),
      filas1.reduce((s,f)=>s+f.efRealR,0), filas1.reduce((s,f)=>s+f.diff,0),
    ]);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{wch:26},{wch:14},{wch:8},{wch:14},{wch:12},{wch:10},{wch:10},{wch:12},{wch:12},{wch:11}];
    ws1['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers1.length-1} }];
    estilarFila_(ws1, 0, headers1.length, ST_TITULO);
    estilarFila_(ws1, 3, headers1.length, ST_HEADER);
    filas1.forEach((f,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers1.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws1[addr]) ws1[addr] = { t:'s', v:'' };
        if (c<=1) ws1[addr].s = alt?ST_ROWLBL_ALT:ST_ROWLBL;
        else if (c===9 && f.diff!==0) ws1[addr].s = ST_DIFF;
        else ws1[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws1, 4+filas1.length, headers1.length, ST_TOTAL);
    if (ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})]) ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})].s = ST_TOTALLBL;
    XLSX.utils.book_append_sheet(wb, ws1, 'Conciliación cabezas');

    // ── HOJA 2: Resumen económico (mismo formato unificado que Cría y Recría —
    // bloque RESUMEN CAMPAÑA arriba, con los mismos rubros que se ven en el
    // Dashboard, y detalle por corral abajo). Antes esta hoja no tenía resumen
    // (solo la tabla por corral), mezclaba en una sola columna "Costo compra"
    // el costo externo (Recría/compra directa) con el interno (cesión de otro
    // corral propio — la contracara de "Cesión enviada", que sí estaba), y no
    // tenía Sueldos en ningún lado. Ahora, además, cada movimiento se convierte
    // a la cotización DE SU PROPIA FECHA, no la del corte.
    const monedaEngAudit = S.engordeMoneda || 'ARS';
    const monedaLabelEngAudit = monedaEngAudit === 'USD' ? 'U$S' : 'ARS';

    const resVentasEng = ventasTodas.reduce((s,v)=>{
      const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||0))||0;
      return s + convertirAMoneda_(importeARS, v.fecha_salida, monedaEngAudit);
    },0);
    // OJO — bug corregido acá: egIngresoCesionEnviada_() y egCostoCompraDesglose_()
    // deciden qué es "interno" mirando TODOS los corrales de Terminación a nivel
    // GLOBAL (rodeosEngordeValidos_(), sin filtrar por campo). Si el Excel suma
    // esas funciones SOLO sobre los corrales del campo filtrado, una cesión entre
    // corrales de campos distintos aparecía como ingreso en el corral de un campo
    // pero su costo correspondiente en el otro corral (de otro campo) nunca se
    // sumaba porque quedaba afuera del filtro — desbalanceando el margen. Ahora
    // "interno" se define con el MISMO conjunto de corrales que usa este Excel
    // (rodeosEngIds, ya filtrado por campo si corresponde) — igual que hace
    // buildEngordeDashboard_ — así ingreso y costo salen siempre del mismo total
    // y se cancelan exacto, sea cual sea el filtro de campo.
    const rodeosTodosMapAudit = Object.fromEntries(rodeosTodos().map(r=>[String(r.rodeo_id),r]));
    function valorMovAudit_(m) {
      const cant = Number(m.cantidad)||0;
      const peso = Number(m.peso_prom_kg)||0;
      const pKg = Number(m.precio_kg)||0;
      const pCab = Number(m.precio_cabeza)||0;
      if (pKg>0 && peso>0) return cant*peso*pKg;
      if (pCab>0) return cant*pCab;
      const rodeoO = rodeosTodosMapAudit[String(m.rodeo_origen_id)];
      const pesO = (S.cache.pesadas||[]).filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return valorizarRodeo_(rodeoO||{categoria:'novillo'}, cant, pesO[0]?Number(pesO[0].peso_prom_kg)||0:0);
    }
    const cesionesInternasEngAudit = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && rodeosEngIds.has(String(m.rodeo_destino_id)) && rodeosEngIds.has(String(m.rodeo_origen_id)));
    const resCesionInternaEng = cesionesInternasEngAudit.reduce((s,m)=>s+convertirAMoneda_(valorMovAudit_(m), m.fecha, monedaEngAudit), 0);
    const resCesEnvEng = resCesionInternaEng; // ingreso — misma cesión, mismo total
    let resStockValARS = 0;
    rodeosEng.forEach(r=>{
      const stk = Math.max(0, stockACorte[String(r.rodeo_id)]||0);
      const pes = egPesadas_(r.rodeo_id).filter(p=>(p.fecha||'')<=corte);
      const pesoUltima = pes.length ? Number(pes[pes.length-1].peso_prom_kg)||0 : 0;
      resStockValARS += valorizarRodeo_(r, stk, pesoUltima);
    });
    const resStockValEng = convertirAMoneda_(resStockValARS, corte, monedaEngAudit);
    const resIngresosEng = resVentasEng + resCesEnvEng + resStockValEng;

    const resCostoExtEng = rodeosEng.reduce((s,r)=>s+egCostoCompraDesglose_(r.rodeo_id).externo, 0);
    const resCostoIntEng = resCesionInternaEng; // egreso — misma cesión, mismo total: se cancela exacto con el ingreso de arriba
    const resAlimEng = rodeosEng.reduce((s,r)=>s+(egCostoAlim_(r.rodeo_id, corte) - egCostoAlim_(r.rodeo_id, corte, 'Veterinaria')), 0);
    const resVetEng = rodeosEng.reduce((s,r)=>s+egCostoAlim_(r.rodeo_id, corte, 'Veterinaria'), 0);
    const resSueldosEng = sueldoTotalActividad_('engorde', s => String(s.periodo).slice(0,7) <= corte.slice(0,7), monedaEngAudit);
  const resSueldosEng_hv = honorariosTotalActividad_('engorde', s => String(s.periodo).slice(0,7) <= corte.slice(0,7), monedaEngAudit); // v275
    const resEgresosEng = resCostoExtEng + resCostoIntEng + resAlimEng + resVetEng + resSueldosEng + resSueldosEng_hv;
    const resMargenEng = resIngresosEng - resEgresosEng;

    const aoa2 = [
      [`Agroganadera Los Médanos — Auditoría Terminación (economía)`],
      ['Fecha de corte', fd(corte)],
      ['Nota', `Importes en ${monedaLabelEngAudit === 'U$S' ? 'dólares — cada movimiento convertido a la cotización DE SU PROPIA FECHA, no la del corte' : 'pesos ARS crudos'}. Esta hoja debe coincidir con el Dashboard. "Costo interno" y "Cesión interna enviada" son las dos caras de traslados entre corrales propios — se cancelan entre sí y no afectan el margen.`],
      [],
      ['RESUMEN CAMPAÑA', `(${monedaLabelEngAudit})`],
      ['💰 Ventas de hacienda', Math.round(resVentasEng)],
      ['🔄 Cesión interna enviada (a otro corral)', Math.round(resCesEnvEng)],
      ['📦 Stock valorizado actual', Math.round(resStockValEng)],
      ['TOTAL INGRESOS', Math.round(resIngresosEng)],
      ['🐄 Costo entrada EXTERNO (Stock inicial + Recría)', Math.round(resCostoExtEng)],
      ['🔄 Costo entrada INTERNO (de otro corral)', Math.round(resCostoIntEng)],
      ['🌾 Alimentación', Math.round(resAlimEng)],
      ['💉 Veterinaria', Math.round(resVetEng)],
      ['👤 Sueldos Engorde', Math.round(resSueldosEng)],
      ['🩺 Honorarios veterinarios', Math.round(resSueldosEng_hv)],
      ['TOTAL EGRESOS', Math.round(resEgresosEng)],
      ['MARGEN', Math.round(resMargenEng)],
      [],
    ];
    const detalleLabelIdxEng = aoa2.length;
    aoa2.push(['DETALLE POR CORRAL']);
    const headers2 = ['Corral','Campo', `Costo entrada EXTERNO (${monedaLabelEngAudit})`, `Costo entrada INTERNO (${monedaLabelEngAudit})`, `Cesión enviada (${monedaLabelEngAudit})`, `Alimentación (${monedaLabelEngAudit})`, `Veterinaria (${monedaLabelEngAudit})`, `Ventas (${monedaLabelEngAudit})`, `Stock valorizado (${monedaLabelEngAudit})`];
    aoa2.push(headers2);
    const filaHeaderIdxEng = aoa2.length - 1;
    const filas2 = rodeosEng.map(r => {
      const rid = r.rodeo_id;
      const stk = Math.max(0, stockACorte[String(rid)]||0);
      const pes = egPesadas_(rid).filter(p=>(p.fecha||'')<=corte);
      const ultima = pes.length ? pes[pes.length-1] : null;
      const pesoUltima = ultima ? Number(ultima.peso_prom_kg)||0 : 0;
      const ccDesg = egCostoCompraDesglose_(rid);
      // Mismo criterio campo-scoped que en el resumen de arriba — evita el
      // desbalance que había entre "Cesión enviada" (definida a nivel global)
      // y "Costo interno" (idem), cuando el Excel solo suma un subconjunto de
      // corrales (campo filtrado).
      const cesEnv = cesionesInternasEngAudit.filter(m=>String(m.rodeo_origen_id)===String(rid)).reduce((s,m)=>s+convertirAMoneda_(valorMovAudit_(m), m.fecha, monedaEngAudit), 0);
      const ccInt = cesionesInternasEngAudit.filter(m=>String(m.rodeo_destino_id)===String(rid)).reduce((s,m)=>s+convertirAMoneda_(valorMovAudit_(m), m.fecha, monedaEngAudit), 0);
      const ca = egCostoAlim_(rid, corte) - egCostoAlim_(rid, corte, 'Veterinaria');
      const cv = egCostoAlim_(rid, corte, 'Veterinaria');
      const iv = ventasTodas.filter(v=>String(v.rodeo_id)===String(rid)).reduce((s,v)=>{
        const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||0))||0;
        return s + convertirAMoneda_(importeARS, v.fecha_salida, monedaEngAudit);
      },0);
      const ivStock = convertirAMoneda_(valorizarRodeo_(r, stk, pesoUltima), corte, monedaEngAudit);
      return { nombre:r.nombre, campo:campoNombre(r.campo_id), ccExt: ccDesg.externo, ccInt, cesEnv, ca, cv, iv, ivStock };
    }).filter(f => f.ccExt||f.ccInt||f.cesEnv||f.ca||f.cv||f.iv||f.ivStock);
    filas2.forEach(f => {
      aoa2.push([f.nombre, f.campo, Math.round(f.ccExt), Math.round(f.ccInt), Math.round(f.cesEnv), Math.round(f.ca), Math.round(f.cv), Math.round(f.iv), Math.round(f.ivStock)]);
    });
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{wch:26},{wch:14},{wch:16},{wch:16},{wch:14},{wch:14},{wch:12},{wch:12},{wch:16}];
    ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers2.length-1} }, { s:{r:2,c:0}, e:{r:2,c:headers2.length-1} }, { s:{r:4,c:0}, e:{r:4,c:1} }, { s:{r:detalleLabelIdxEng,c:0}, e:{r:detalleLabelIdxEng,c:headers2.length-1} }];
    estilarFila_(ws2, 0, headers2.length, ST_TITULO);
    estilarFila_(ws2, 4, headers2.length, ST_TOTAL);
    for (let i=5;i<=15;i++) estilarFila_(ws2, i, 2, ST_ROW);
    estilarFila_(ws2, filaHeaderIdxEng, headers2.length, ST_HEADER);
    filas2.forEach((f,i) => {
      const r0 = filaHeaderIdxEng+1+i, alt = i%2===1;
      for (let c=0;c<headers2.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws2[addr]) ws2[addr] = { t:'s', v:'' };
        ws2[addr].s = (c<=1) ? (alt?ST_ROWLBL_ALT:ST_ROWLBL) : (alt?ST_ROW_ALT:ST_ROW);
      }
    });
    XLSX.utils.book_append_sheet(wb, ws2, 'Resumen económico');

    // ── HOJA 3: Movimientos crudos (Traslados y Saldos iniciales) de Terminación ──
    const movsEng = movsTodos.filter(m => rodeosEngIds.has(String(m.rodeo_destino_id)) || rodeosEngIds.has(String(m.rodeo_origen_id)))
      .sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
    const headers3 = ['Fecha','Tipo','Corral origen','Corral destino','Cantidad','Peso prom. (kg)','Precio $/kg','Precio $/cab.','Observaciones'];
    const aoa3 = [
      [`Agroganadera Los Médanos — Movimientos de Terminación (crudo)`],
      ['Fecha de corte', fd(corte)],
      [],
      headers3,
    ];
    movsEng.forEach(m => aoa3.push([
      fd(m.fecha), m.tipo,
      m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—',
      m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
      Number(m.cantidad)||0, Number(m.peso_prom_kg)||'—', Number(m.precio_kg)||'—', Number(m.precio_cabeza)||'—',
      m.observaciones||'',
    ]));
    const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!cols'] = [{wch:12},{wch:20},{wch:26},{wch:26},{wch:10},{wch:14},{wch:12},{wch:12},{wch:30}];
    ws3['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers3.length-1} }];
    estilarFila_(ws3, 0, headers3.length, ST_TITULO);
    estilarFila_(ws3, 3, headers3.length, ST_HEADER);
    movsEng.forEach((m,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers3.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws3[addr]) ws3[addr] = { t:'s', v:'' };
        ws3[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    XLSX.utils.book_append_sheet(wb, ws3, 'Movimientos detalle');

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Auditoria_Terminacion_${corte}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de auditoría descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

async function exportarIndicesReproduccionExcel_() {
  toast('Generando Excel... puede tardar unos segundos', 'ok');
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

    // Aseguramos tener cargadas todas las hojas necesarias, aunque no se haya
    // pasado antes por sus pantallas puntuales.
    for (const ent of ['servicios','tactos','abortos','mortandad','destetes']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }

    const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
    const campos = (S.catalogs && S.catalogs.campos) || [];
    const campoNombre_ = id => campos.find(c=>String(c.campo_id)===String(id))?.nombre || '—';
    const servicios = S.cache.servicios || [];
    const tactos    = S.cache.tactos    || [];
    const abortos   = S.cache.abortos   || [];
    const mortandad = S.cache.mortandad || [];
    const destetes  = S.cache.destetes  || [];

    // Solo rodeos de vientre (vaca/vaquillona) — mismo criterio que usa el
    // sistema para "Índices de Reproducción".
    const rodeosVientre = rodeosAll.filter(r => {
      const c = (r.categoria||'').toLowerCase();
      return c === 'vaca' || c === 'vaquillona';
    });

    const porRodeo = rodeosVientre.map(r => {
      const rid = String(r.rodeo_id);
      const serv = servicios.filter(s=>String(s.rodeo_id)===rid).reduce((s,x)=>s+(Number(x.cantidad)||0),0);
      // Mismo criterio que usa el resto del sistema (calcKpisFromData_ en el backend):
      // el Tacto final re-confirma (y puede corregir) al IATF, no se suman los dos —
      // se usa el final si existe, y el IATF como respaldo si todavía no se hizo el final.
      const tactosRodeo = tactos.filter(t=>String(t.rodeo_id)===rid);
      const tactoIatf  = tactosRodeo.filter(t=>t.tipo_tacto==='Tacto IATF');
      const tactoFinal = tactosRodeo.filter(t=>t.tipo_tacto==='Tacto final');
      const tactIatf  = tactoIatf.reduce((s,x)=>s+(Number(x.total_tacteadas)||0),0);
      const prenIatf  = tactoIatf.reduce((s,x)=>s+(Number(x.prenadas)||0),0);
      const tactFinal = tactoFinal.reduce((s,x)=>s+(Number(x.total_tacteadas)||0),0);
      const prenFinal = tactoFinal.reduce((s,x)=>s+(Number(x.prenadas)||0),0);
      const tact = tactFinal > 0 ? tactFinal : tactIatf;
      const pren = prenFinal > 0 ? prenFinal : prenIatf;
      const abor = abortos.filter(a=>String(a.rodeo_id)===rid).length;
      const mort = mortandad.filter(m=>String(m.rodeo_id)===rid).reduce((s,x)=>s+(Number(x.cantidad)||1),0);
      const dest = destetes.filter(d=>String(d.rodeo_id)===rid).reduce((s,x)=>s+(Number(x.total)||0),0);
      return { rodeo: r, serv, tact, pren, abor, mort, dest };
    }).filter(x => x.serv || x.tact || x.pren || x.abor || x.mort || x.dest); // se ocultan rodeos sin ninguna actividad

    if (!porRodeo.length) { toast('No hay datos de reproducción para exportar.', 'err'); return; }

    porRodeo.sort((a,b) => a.rodeo.nombre.localeCompare(b.rodeo.nombre, 'es'));

    const BORDE_FINA = { style:'thin', color:{rgb:'D9D9D9'} };
    const BORDES = { top:BORDE_FINA, bottom:BORDE_FINA, left:BORDE_FINA, right:BORDE_FINA };
    const ST_TITULO  = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'left',vertical:'center'}, border:BORDES };
    const ST_HEADER  = { font:{bold:true,color:{rgb:'1F3864'}}, fill:{fgColor:{rgb:'D6E4F0'}}, alignment:{horizontal:'center',vertical:'center',wrapText:true}, border:BORDES };
    const ST_ROW     = { alignment:{horizontal:'center'}, border:BORDES };
    const ST_ROW_ALT = { alignment:{horizontal:'center'}, border:BORDES, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_ROWLBL     = { border:BORDES };
    const ST_ROWLBL_ALT = { border:BORDES, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_PCT     = { alignment:{horizontal:'center'}, border:BORDES, font:{italic:true,color:{rgb:'375623'}} };
    const ST_PCT_ALT  = { alignment:{horizontal:'center'}, border:BORDES, font:{italic:true,color:{rgb:'375623'}}, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_TOTAL   = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_TOTALLBL= { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, border:BORDES };

    const headers = ['Rodeo','Campo','En Servicio','Tactadas','Preñadas','% Preñez','Abortos','Mortandad','Destete','% Destete'];
    const aoa = [
      ['Agroganadera Los Médanos — Índices de Reproducción por Rodeo'],
      ['Generado', fd(today())],
      [],
      headers,
    ];
    porRodeo.forEach(x => {
      const pctPrenez = x.tact > 0 ? Math.round(x.pren/x.tact*1000)/10 : null;
      const pctDestete = x.pren > 0 ? Math.round(x.dest/x.pren*1000)/10 : null;
      aoa.push([
        x.rodeo.nombre, campoNombre_(x.rodeo.campo_id),
        x.serv, x.tact, x.pren, pctPrenez!==null?pctPrenez+'%':'—',
        x.abor, x.mort, x.dest, pctDestete!==null?pctDestete+'%':'—',
      ]);
    });
    const totServ = porRodeo.reduce((s,x)=>s+x.serv,0);
    const totTact = porRodeo.reduce((s,x)=>s+x.tact,0);
    const totPren = porRodeo.reduce((s,x)=>s+x.pren,0);
    const totAbor = porRodeo.reduce((s,x)=>s+x.abor,0);
    const totMort = porRodeo.reduce((s,x)=>s+x.mort,0);
    const totDest = porRodeo.reduce((s,x)=>s+x.dest,0);
    const pctPrenezTot = totTact>0 ? Math.round(totPren/totTact*1000)/10 : null;
    const pctDesteteTot = totPren>0 ? Math.round(totDest/totPren*1000)/10 : null;
    aoa.push([
      'TOTAL', '',
      totServ, totTact, totPren, pctPrenezTot!==null?pctPrenezTot+'%':'—',
      totAbor, totMort, totDest, pctDesteteTot!==null?pctDesteteTot+'%':'—',
    ]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{wch:24},{wch:16},{wch:12},{wch:11},{wch:11},{wch:10},{wch:10},{wch:11},{wch:10},{wch:10}];
    ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers.length-1} }];

    function estilarFilaSimple_(r0, style) {
      for (let c = 0; c < headers.length; c++) {
        const addr = XLSX.utils.encode_cell({ r:r0, c });
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        ws[addr].s = style;
      }
    }
    estilarFilaSimple_(0, ST_TITULO);
    for (let c=0;c<headers.length;c++){ ws[XLSX.utils.encode_cell({r:3,c})].s = ST_HEADER; }
    // Filas de datos con bandas alternadas
    porRodeo.forEach((x, i) => {
      const r0 = 4 + i;
      const alt = i % 2 === 1;
      for (let c=0;c<headers.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        if (c===0||c===1) ws[addr].s = alt ? ST_ROWLBL_ALT : ST_ROWLBL;
        else if (c===5||c===9) ws[addr].s = alt ? ST_PCT_ALT : ST_PCT;
        else ws[addr].s = alt ? ST_ROW_ALT : ST_ROW;
      }
    });
    // Fila TOTAL
    const rTot = 4 + porRodeo.length;
    for (let c=0;c<headers.length;c++) {
      const addr = XLSX.utils.encode_cell({r:rTot,c});
      if (!ws[addr]) ws[addr] = { t:'s', v:'' };
      ws[addr].s = (c===0) ? ST_TOTALLBL : ST_TOTAL;
    }

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(XLSX, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla
    XLSX.utils.book_append_sheet(wb, ws, 'Reproducción por Rodeo');

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Reproduccion_Por_Rodeo_${today().slice(0,7)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

async function exportarStockExcel_(campoId) {
  toast('Generando Excel... puede tardar unos segundos', 'ok');
  try {
    // Cargar SheetJS si no está disponible — usamos "xlsx-js-style", un fork
    // compatible con la librería community que SÍ escribe estilos de celda
    // (colores, negrita, bordes) en el .xlsx. La librería original que se usaba
    // acá (cdnjs xlsx.full.min.js) ignora los estilos al guardar — por eso la
    // planilla salía sin formato aunque el código ya definía los colores.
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

    const rodeosTodosLista = (S.catalogs && S.catalogs.rodeos) || [];
    const rodeosMap = Object.fromEntries(rodeosTodosLista.map(r=>[String(r.rodeo_id), r]));
    // Si se eligió un campo puntual, todo el reporte se acota a los rodeos de
    // ESE campo — categorías, stock y movimientos. rodeosMap se mantiene con
    // TODOS los rodeos (para poder resolver la categoría de cualquier rodeo de
    // origen/destino), pero "rodeos" (de acá en más) sí queda filtrado.
    const rodeos = campoId ? rodeosTodosLista.filter(r => String(r.campo_id) === String(campoId)) : rodeosTodosLista;
    const rodeoIdsSet = new Set(rodeos.map(r => String(r.rodeo_id)));
    const campoNombreSel = campoId ? (((S.catalogs&&S.catalogs.campos)||[]).find(c=>String(c.campo_id)===String(campoId))?.nombre || 'Campo') : 'Todos los campos';

    const movs     = S.cache.movimientos     || [];
    const ventas   = S.cache.ventas          || [];
    const pariciones = S.cache.pariciones    || [];
    const abortos  = S.cache.abortos         || [];
    const mortandad = S.cache.mortandad      || [];

    // Categorías únicas (columnas) — solo las que existen en el campo elegido
    const cats = [...new Set(rodeos.map(r=>(r.categoria||'').toLowerCase()).filter(Boolean))].sort();
    // Función para obtener categoría de un rodeo_id (mira TODOS los rodeos, no
    // solo los del campo elegido, porque necesitamos poder identificar de dónde
    // viene o hacia dónde va un traslado aunque el otro extremo esté afuera)
    const cat_ = id => (rodeosMap[String(id)]?.categoria||'').toLowerCase();

    // Determinar rango de meses desde el primer movimiento hasta hoy
    const allDates = [
      ...movs.map(m=>m.fecha), ...ventas.map(v=>v.fecha_salida),
      ...pariciones.map(p=>p.fecha), ...abortos.map(a=>a.fecha), ...mortandad.map(m=>m.fecha)
    ].filter(Boolean).map(d=>String(d).slice(0,7)).sort();
    if (!allDates.length) { toast('Sin datos para exportar.', 'err'); return; }

    const mesInicio = allDates[0];
    const mesFin = today().slice(0,7);

    // Generar lista de meses
    const meses = [];
    let [y,m] = mesInicio.split('-').map(Number);
    const [yf,mf] = mesFin.split('-').map(Number);
    while (y < yf || (y===yf && m<=mf)) {
      meses.push(`${y}-${String(m).padStart(2,'0')}`);
      m++; if (m>12) { m=1; y++; }
    }

    // Calcular stock acumulado por categoría hasta fin de cada mes
    function stockAlCierreDeMes_(mesStr) {
      // Misma lógica exacta que getStockTodos en el backend:
      // 1) Calcula stock por rodeo_id
      // 2) Suma por categoría
      // No incluye abortos (el backend tampoco los resta del stock)
      const hasta = mesStr + '-99'; // '99' garantiza incluir cualquier día del mes
      const stockRodeo = {};
      rodeos.forEach(r => { stockRodeo[String(r.rodeo_id)] = 0; });

      movs.forEach(m => {
        if (!m.fecha || String(m.fecha).slice(0,7) > mesStr) return;
        const cant = Number(m.cantidad)||0;
        const dest = String(m.rodeo_destino_id||'');
        const orig = String(m.rodeo_origen_id||'');
        if (dest && stockRodeo[dest] !== undefined) stockRodeo[dest] += cant;
        if (m.tipo !== 'Saldo inicial' && orig && stockRodeo[orig] !== undefined) stockRodeo[orig] -= cant;
      });
      ventas.forEach(v => {
        if (!v.fecha_salida || String(v.fecha_salida).slice(0,7) > mesStr) return;
        const rid = String(v.rodeo_id||'');
        if (stockRodeo[rid] !== undefined) stockRodeo[rid] -= (Number(v.cant_animales)||0);
      });
      mortandad.forEach(m => {
        if (!m.fecha || String(m.fecha).slice(0,7) > mesStr) return;
        if (esMortandadPorParicion_(m)) return; // nacido muerto no resta del rodeo madre
        const rid = String(m.rodeo_id||'');
        if (stockRodeo[rid] !== undefined) stockRodeo[rid] -= (Number(m.cantidad)||1);
      });

      // Sumar por categoría
      const stock = {};
      cats.forEach(c => stock[c] = 0);
      rodeos.forEach(r => {
        const c = (r.categoria||'').toLowerCase();
        if (c && stock[c] !== undefined) stock[c] += Math.max(0, stockRodeo[String(r.rodeo_id)]||0);
      });
      return stock;
    }

    // Calcular movimientos de un mes por tipo y categoría
    function movsDeMes_(mesStr) {
      const desde = mesStr + '-01', hasta = mesStr + '-31';
      const inRange = d => d && String(d) >= desde && String(d) <= hasta;
      const r = {
        carga_inicial: {}, nacimiento: {}, compra: {}, traslado_in: {},
        recategorizacion_in: {}, venta: {}, muerte: {}, traslado_out: {},
        recategorizacion_out: {}, aborto: {},
      };
      cats.forEach(c => Object.keys(r).forEach(k => r[k][c]=0));

      movs.forEach(m => {
        if (!inRange(m.fecha)) return;
        const cant = Number(m.cantidad)||0;
        const destinoEnCampo = rodeoIdsSet.has(String(m.rodeo_destino_id));
        const origenEnCampo  = rodeoIdsSet.has(String(m.rodeo_origen_id));
        const cIn  = destinoEnCampo ? cat_(m.rodeo_destino_id) : '';
        const cOut = origenEnCampo  ? cat_(m.rodeo_origen_id)  : '';

        if (m.tipo === 'Saldo inicial') {
          if (cIn) r.carga_inicial[cIn] = (r.carga_inicial[cIn]||0) + cant;
        } else if (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') {
          if (!m.rodeo_origen_id) {
            // Sin rodeo de origen = entrada real desde afuera del sistema (Compra
            // de Hacienda, que ahora genera este mismo tipo de movimiento — ver
            // sincronizarMovimientoCompra_). No es un traslado interno.
            if (cIn) r.compra[cIn] = (r.compra[cIn]||0) + cant;
          } else if (cIn && cOut && cIn !== cOut) {
            // Cambio de categoría (mismo u otro rodeo, pero distinta categoría)
            r.recategorizacion_in[cIn]  = (r.recategorizacion_in[cIn]||0)  + cant;
            r.recategorizacion_out[cOut]= (r.recategorizacion_out[cOut]||0)+ cant;
          } else {
            if (cIn)  r.traslado_in[cIn]  = (r.traslado_in[cIn]||0)  + cant;
            if (cOut) r.traslado_out[cOut]= (r.traslado_out[cOut]||0)+ cant;
          }
        }
      });
      ventas.forEach(v => {
        if (!inRange(v.fecha_salida) || !rodeoIdsSet.has(String(v.rodeo_id))) return;
        const c=cat_(v.rodeo_id); if(c) r.venta[c]=(r.venta[c]||0)+(Number(v.cant_animales)||0);
      });
      pariciones.forEach(p => {
        if (!inRange(p.fecha) || !rodeoIdsSet.has(String(p.rodeo_id))) return;
        const rodeo = rodeosMap[String(p.rodeo_id)];
        const c = rodeo?.categoria?.toLowerCase() === 'ternero' || rodeo?.categoria?.toLowerCase() === 'ternera'
          ? rodeo.categoria.toLowerCase() : 'ternero';
        r.nacimiento[c] = (r.nacimiento[c]||0) + (Number(p.nacidos_vivos)||0);
      });
      mortandad.forEach(m => {
        if (!inRange(m.fecha) || !rodeoIdsSet.has(String(m.rodeo_id))) return;
        if (esMortandadPorParicion_(m)) return; // nacido muerto: no es muerte de la madre
        const c=cat_(m.rodeo_id); if(c) r.muerte[c]=(r.muerte[c]||0)+(Number(m.cantidad)||1);
      });
      abortos.forEach(a => {
        if (!inRange(a.fecha) || !rodeoIdsSet.has(String(a.rodeo_id))) return;
        const c=cat_(a.rodeo_id); if(c) r.aborto[c]=(r.aborto[c]||0)+1;
      });
      return r;
    }

    // Estilos — colores calcados de la planilla de referencia
    const BORDE_FINA = { style:'thin', color:{rgb:'D9D9D9'} };
    const BORDES     = { top:BORDE_FINA, bottom:BORDE_FINA, left:BORDE_FINA, right:BORDE_FINA };
    const ST_TITULO      = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'left',vertical:'center'}, border:BORDES };
    const ST_LABEL_FECHA = { font:{bold:false}, border:BORDES };
    const ST_CATEGORIAS  = { font:{bold:true,color:{rgb:'1F3864'}}, fill:{fgColor:{rgb:'D6E4F0'}}, alignment:{horizontal:'center',vertical:'center'}, border:BORDES };
    const ST_EXIS_ANT    = { font:{bold:true,color:{rgb:'006100'}}, fill:{fgColor:{rgb:'C6EFCE'}}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_ENTRADAS    = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'548235'}}, border:BORDES };
    const ST_SUBFILA     = { font:{bold:false}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_SUBFILA_LBL = { font:{bold:false}, border:BORDES };
    const ST_TOT_ENTRADAS= { font:{bold:true}, fill:{fgColor:{rgb:'C6EFCE'}}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_SALIDAS     = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'C00000'}}, border:BORDES };
    const ST_TOT_SALIDAS = { font:{bold:true}, fill:{fgColor:{rgb:'F4CCCC'}}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_TOT_FINALES = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'center'}, border:BORDES };
    const ST_EQUIV_VACA  = { font:{bold:false,color:{rgb:'1F3864'}}, fill:{fgColor:{rgb:'D6E4F0'}}, alignment:{horizontal:'center'}, border:BORDES };

    // Aplica un estilo a un rango de celdas de una fila (r0 = fila 0-based, c0..c1 = columnas 0-based inclusive)
    function estilarFila_(ws, r0, c0, c1, style) {
      for (let c = c0; c <= c1; c++) {
        const addr = XLSX.utils.encode_cell({ r: r0, c });
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        ws[addr].s = style;
      }
    }

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(XLSX, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla

    // Coeficientes de Equivalente Vaca (EV) — conversión estándar para comparar
    // categorías de distinto porte en una misma unidad de carga animal. Son
    // valores de referencia habituales; si manejás otros propios, avisame y los
    // cambio acá.
    const EV_COEF = {
      vaca: 1.0, 'vaca venta': 1.0, toro: 1.3, torito: 0.5,
      vaquillona: 0.7, 'vaquillona venta': 0.7,
      ternero: 0.4, ternera: 0.4,
      novillo: 0.9, novillito: 0.6,
    };
    const evCoef_ = cat => { try { return evCoef333_(cat, ''); } catch (e) { return EV_COEF[cat] !== undefined ? EV_COEF[cat] : 0.6; } }; // v333 -- coeficientes editables

    const nombreMesLargo_ = mesStr => {
      const [y,mo] = mesStr.split('-');
      return new Date(Number(y),Number(mo)-1,1).toLocaleString('es-AR',{month:'long',year:'numeric'});
    };
    const fechaInicioLabel = mesInicio + '-01';
    const fechaCierreLabel = (() => {
      const [y,mo] = mesFin.split('-').map(Number);
      return new Date(y,mo,0).toISOString().slice(0,10); // último día del mes de cierre
    })();

    // Construye el bloque de encabezado (nombre, período, título) que va arriba
    // de cada hoja, igual que en la planilla de referencia.
    function encabezado_(subtitulo) {
      return [
        ['Agroganadera Los Médanos — ' + campoNombreSel],
        [],
        ['FECHA INICIO', fd(fechaInicioLabel)],
        ['FECHA CIERRE', fd(fechaCierreLabel)],
        [],
        [subtitulo],
        [],
      ];
    }

    // Arma las filas ENTRADAS/SALIDAS/TOTALES + EQUIVALENTE VACA para un bloque
    // de movimientos ya acumulados (sea de un mes puntual o de todo el período).
    function filasMovimiento_(stockAnterior, movBloque, stockFinal) {
      const catCols = cats.map(c=>c.charAt(0).toUpperCase()+c.slice(1));
      const aoa = [];
      aoa.push(['CATEGORIAS', '', ...catCols, 'TOTAL']);
      const exisAntRow = ['', 'EXIS.ANTERIOR', ...cats.map(c=>Math.max(0,stockAnterior[c]||0))];
      exisAntRow.push(exisAntRow.slice(2).reduce((s,v)=>s+v,0));
      aoa.push(exisAntRow);

      aoa.push(['ENTRADAS', '', ...cats.map(()=>'')]);
      const rowsEntradas = [
        ['','CARGA INICIAL',    ...cats.map(c=>movBloque.carga_inicial[c]||0)],
        ['','NACIMIENTO',       ...cats.map(c=>movBloque.nacimiento[c]||0)],
        ['','COMPRA',           ...cats.map(c=>movBloque.compra[c]||0)],
        ['','TRASLADO',         ...cats.map(c=>movBloque.traslado_in[c]||0)],
        ['','RECATEGORIZACIÓN', ...cats.map(c=>movBloque.recategorizacion_in[c]||0)],
        ['','AJUSTE',           ...cats.map(()=>0)],
      ];
      rowsEntradas.forEach(r => { r.push(r.slice(2).reduce((s,v)=>s+v,0)); aoa.push(r); });
      const totInRow = ['TOTAL DE ENTRADAS', ''];
      cats.forEach((c,ci) => totInRow.push(rowsEntradas.reduce((s,r)=>s+(r[ci+2]||0),0)));
      totInRow.push(totInRow.slice(2).reduce((s,v)=>s+v,0));
      aoa.push(totInRow);

      aoa.push(['SALIDAS', '', ...cats.map(()=>'')]);
      const rowsSalidas = [
        ['','MUERTE',           ...cats.map(c=>movBloque.muerte[c]||0)],
        ['','ABORTO',           ...cats.map(c=>movBloque.aborto[c]||0)],
        ['','VENTA',            ...cats.map(c=>movBloque.venta[c]||0)],
        ['','TRASLADO',         ...cats.map(c=>movBloque.traslado_out[c]||0)],
        ['','RECATEGORIZACIÓN', ...cats.map(c=>movBloque.recategorizacion_out[c]||0)],
        ['','AJUSTE',           ...cats.map(()=>0)],
      ];
      rowsSalidas.forEach(r => { r.push(r.slice(2).reduce((s,v)=>s+v,0)); aoa.push(r); });
      const totOutRow = ['TOTAL DE SALIDAS', ''];
      cats.forEach((c,ci) => totOutRow.push(rowsSalidas.reduce((s,r)=>s+(r[ci+2]||0),0)));
      totOutRow.push(totOutRow.slice(2).reduce((s,v)=>s+v,0));
      aoa.push(totOutRow);

      aoa.push([]);
      const finalRow = ['TOTALES FINALES', '', ...cats.map(c=>Math.max(0,stockFinal[c]||0))];
      finalRow.push(finalRow.slice(2).reduce((s,v)=>s+v,0));
      aoa.push(finalRow);

      const evRow = ['EQUIVALENTE VACA', '', ...cats.map(c=>Math.round(Math.max(0,stockFinal[c]||0)*evCoef_(c)*10)/10)];
      evRow.push(Math.round(evRow.slice(2).reduce((s,v)=>s+v,0)*10)/10);
      aoa.push(evRow);

      return aoa;
    }

    // Aplica el formato al bloque de encabezado (título, fechas, subtítulo) —
    // siempre las mismas 7 filas (0-based: 0..6) que arma encabezado_().
    function estilarEncabezado_(ws, colUltima) {
      estilarFila_(ws, 0, 0, colUltima, ST_TITULO);
      estilarFila_(ws, 2, 0, 1, ST_LABEL_FECHA);
      estilarFila_(ws, 3, 0, 1, ST_LABEL_FECHA);
      estilarFila_(ws, 5, 0, colUltima, ST_TITULO);
      ws['!merges'] = (ws['!merges']||[]).concat([
        { s:{r:0,c:0}, e:{r:0,c:colUltima} },
        { s:{r:5,c:0}, e:{r:5,c:colUltima} },
      ]);
    }

    // Aplica el formato al bloque de ENTRADAS/SALIDAS/TOTALES/EQUIV. VACA que arma
    // filasMovimiento_() — la estructura de filas es siempre la misma (fija):
    // 0 CATEGORIAS · 1 EXIS.ANTERIOR · 2 "ENTRADAS" · 3-8 6 subfilas · 9 TOTAL
    // ENTRADAS · 10 "SALIDAS" · 11-16 6 subfilas · 17 TOTAL SALIDAS · 18 (vacía)
    // · 19 TOTALES FINALES · 20 EQUIVALENTE VACA. filaBase = fila 0-based donde
    // arranca este bloque dentro de la hoja (después del encabezado).
    function estilarBloqueMovimiento_(ws, filaBase, colUltima) {
      estilarFila_(ws, filaBase+0,  0, colUltima, ST_CATEGORIAS);
      estilarFila_(ws, filaBase+1,  0, colUltima, ST_EXIS_ANT);
      estilarFila_(ws, filaBase+2,  0, colUltima, ST_ENTRADAS);
      for (let i=3; i<=8; i++) { estilarFila_(ws, filaBase+i, 0, 1, ST_SUBFILA_LBL); estilarFila_(ws, filaBase+i, 2, colUltima, ST_SUBFILA); }
      estilarFila_(ws, filaBase+9,  0, colUltima, ST_TOT_ENTRADAS);
      estilarFila_(ws, filaBase+10, 0, colUltima, ST_SALIDAS);
      for (let i=11; i<=16; i++) { estilarFila_(ws, filaBase+i, 0, 1, ST_SUBFILA_LBL); estilarFila_(ws, filaBase+i, 2, colUltima, ST_SUBFILA); }
      estilarFila_(ws, filaBase+17, 0, colUltima, ST_TOT_SALIDAS);
      estilarFila_(ws, filaBase+19, 0, colUltima, ST_TOT_FINALES);
      estilarFila_(ws, filaBase+20, 0, colUltima, ST_EQUIV_VACA);
      ws['!merges'] = (ws['!merges']||[]).concat([
        { s:{r:filaBase+2, c:0}, e:{r:filaBase+2, c:colUltima} },
        { s:{r:filaBase+10,c:0}, e:{r:filaBase+10,c:colUltima} },
      ]);
    }

    // === HOJA "TODOS": acumulado de todo el período ===
    const movTodos = { carga_inicial:{}, nacimiento:{}, compra:{}, traslado_in:{}, recategorizacion_in:{}, aborto:{}, venta:{}, muerte:{}, traslado_out:{}, recategorizacion_out:{} };
    cats.forEach(c => Object.keys(movTodos).forEach(k => movTodos[k][c]=0));
    meses.forEach(mesStr => {
      const mm = movsDeMes_(mesStr);
      Object.keys(movTodos).forEach(k => cats.forEach(c => { movTodos[k][c] += mm[k][c]||0; }));
    });
    const stockAntesDeTodo = stockAlCierreDeMes_(
      (mesInicio.slice(5,7)==='01') ? `${Number(mesInicio.slice(0,4))-1}-12` : `${mesInicio.slice(0,4)}-${String(Number(mesInicio.slice(5,7))-1).padStart(2,'0')}`
    );
    const stockFinalTodo = stockAlCierreDeMes_(mesFin);
    const aoaTodos = [
      ...encabezado_('MOVIMIENTO ACUMULADO DE HACIENDA'),
      ...filasMovimiento_(stockAntesDeTodo, movTodos, stockFinalTodo),
    ];
    const wsTodos = XLSX.utils.aoa_to_sheet(aoaTodos);
    const colUltimaTodos = 2 + cats.length; // A,B + una por categoría + TOTAL
    wsTodos['!cols'] = [{wch:22},{wch:20},...cats.map(()=>({wch:14})),{wch:14}];
    estilarEncabezado_(wsTodos, colUltimaTodos);
    estilarBloqueMovimiento_(wsTodos, 7, colUltimaTodos);
    XLSX.utils.book_append_sheet(wb, wsTodos, 'TODOS');

    // === Stock mensual (resumen simple, se mantiene como referencia rápida) ===
    const wsStock = [];
    wsStock.push(['', ...meses.map(m => {
      const [y,mo] = m.split('-');
      return new Date(Number(y),Number(mo)-1,1).toLocaleString('es-AR',{month:'long',year:'numeric'});
    })]);
    cats.forEach(cat => {
      const row = [cat.charAt(0).toUpperCase()+cat.slice(1)];
      meses.forEach(mes => {
        const st = stockAlCierreDeMes_(mes);
        row.push(Math.max(0, st[cat]||0));
      });
      wsStock.push(row);
    });
    const ws1 = XLSX.utils.aoa_to_sheet(wsStock);
    ws1['!cols'] = [{wch:20}, ...meses.map(()=>({wch:14}))];
    estilarFila_(ws1, 0, 0, meses.length, ST_CATEGORIAS);
    XLSX.utils.book_append_sheet(wb, ws1, 'Stock Mensual');

    // === REPORTE 2: Una hoja por mes ===
    meses.forEach(mesStr => {
      const [y,mo] = mesStr.split('-');
      const nombreMes = nombreMesLargo_(mesStr);
      const stockAnterior = stockAlCierreDeMes_(
        mo==='01' ? `${Number(y)-1}-12` : `${y}-${String(Number(mo)-1).padStart(2,'0')}`
      );
      const movMes = movsDeMes_(mesStr);
      const stockFinal = stockAlCierreDeMes_(mesStr);

      const aoa = [
        ...encabezado_('MOVIMIENTO DE HACIENDA — ' + nombreMes.toUpperCase()),
        ...filasMovimiento_(stockAnterior, movMes, stockFinal),
      ];

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const colUltimaMes = 2 + cats.length;
      ws['!cols'] = [{wch:22},{wch:20},...cats.map(()=>({wch:14})),{wch:14}];
      estilarEncabezado_(ws, colUltimaMes);
      estilarBloqueMovimiento_(ws, 7, colUltimaMes);
      XLSX.utils.book_append_sheet(wb, ws, nombreMes.slice(0,31));
    });

    // Exportar
    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const campoFileTag = campoId ? '_' + campoNombreSel.replace(/[^a-zA-Z0-9]+/g,'_') : '_TodosLosCampos';
    a.download = `Los_Medanos_Stock${campoFileTag}_${today().slice(0,7)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}
