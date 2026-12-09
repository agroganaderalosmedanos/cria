
// Exporta un Excel con un resumen reproductivo por rodeo (vaca/vaquillona):
// cuántas en servicio, cuántas tactadas, preñadas, abortos, mortandad y destete
// — para poder comparar el desempeño de cada rodeo de un vistazo.
async function exportarAuditoriaCriaExcel_() {
  toast('Generando Excel de auditoría de Cría... puede tardar unos segundos', 'ok');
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
    for (const ent of ['movimientos','ventas','mortandad','pesadas','pariciones','destetes','abortos']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }

    for (const ent of ['consumos_insumos','compras_insumos','campanas']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }
    // v295 -- El Excel respeta la campaña (y el campo y la fecha de corte)
    // elegidos en el Dashboard de Cría: se recalcula el Dashboard y se usan
    // exactamente sus mismos datos, así los totales coinciden siempre.
    S._auditCria = null;
    // Desde Estado de Vientres manda la campaña elegida ahí.
    const _dashCampPrev = S._dashCampana;
    if (S.page === 'estado_vientres') S._dashCampana = S._evCamp || evCampanaDefault_();
    const _pagePrev327 = S.page; if (S.page === 'dashboard_costos') S.page = 'dashboard'; // v327
    try { buildDashboard(); } catch (e) { console.warn('auditoría: no se pudo recalcular el Dashboard', e); }
    finally { S._dashCampana = _dashCampPrev; S.page = _pagePrev327; }
    const AU = S._auditCria, RC = S._resultCria;
    if (!AU || !RC) throw new Error('No se pudo calcular el Dashboard de Cría. Abrilo con la campaña elegida y volvé a exportar.');
    const rodeosCria = AU.rodeosCriaFilt;
    const rodeosCriaIds = new Set(rodeosCria.map(r => String(r.rodeo_id)));
    const corte = AU.corte;
    const stockACorte = stockPorRodeoACorte_(corte);
    const eiCampStock = eiCriaCampana_(AU.campId).stockPorRodeo;
    const efRealPorRodeo = AU.activa ? stockACorte : efCriaCampanaStockPorRodeo_(AU.campId);
    const movsTodos = AU.movs;
    const ventasTodas = AU.ventasCria;
    const enCampDeEv_ = (fecha, campId) => campanaEfectiva_(fecha, campId) === AU.campId && (!AU.activa || (fecha||'') <= corte);
    const tituloCamp = 'Campaña ' + AU.campNombre + (AU.campo ? ' · ' + campoNombre(AU.campo) : '');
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
    try { xlAgregarHojaPantalla324_(XLSX, wb, 'cria'); } catch (e) { console.warn('hoja pantalla', e); } // v324 -- primero, todo lo que se ve en pantalla

    // ── HOJA 1: Conciliación de cabezas por rodeo ────────────────────────
    // EI + Nacimientos + Entradas (traslados/compras) − Salidas − Ventas − Mortandad = EF
    // Los Saldos iniciales con tag [pid:...] son Nacimientos (Pariciones), no EI —
    // mismo criterio que usa el Dashboard (esAltaPorParicion_).
    const headers1 = ['Rodeo','Campo','Categoría','EI','+ Nacimientos','+ Entradas (traslados)','− Salidas (traslados)','− Ventas','− Mortandad','= EF calculado','EF real (stock)','Diferencia'];
    const filas1 = rodeosCria.map(r => {
      const rid = String(r.rodeo_id);
      const eiR = Number(eiCampStock[rid]) || 0; // v295: EI de la campaña (heredada + saldos iniciales propios)
      // v22: esAltaPorParicion_ ya valida el tipo internamente (acepta 'Saldo
      // inicial'+tag viejo o 'Nacimiento' nuevo) — no hace falta repetir el
      // chequeo de tipo acá, y repetirlo mal (solo 'Saldo inicial') dejaba
      // afuera a los nacimientos nuevos.
      const nacR = movsTodos.filter(m => String(m.rodeo_destino_id)===rid && esAltaPorParicion_(m))
        .reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const entradasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const salidasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const ventasR = ventasTodas.filter(v => String(v.rodeo_id)===rid).reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
      // OJO — bug encontrado por el usuario: esta cuenta restaba TODA la
      // Mortandad del rodeo, incluyendo los registros de "nacido muerto"
      // (la cría nació muerta, pero la vaca sigue viva — ver
      // esMortandadPorParicion_). Eso hacía que el EF calculado quedara por
      // debajo del stock real en exactamente esa cantidad, marcando una
      // "Diferencia" que en realidad no era ningún problema de stock.
      const mortR = (AU.mortandadCria||[]).filter(m => String(m.rodeo_id)===rid && !esMortandadPorParicion_(m)).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
      const efCalcR = eiR + nacR + entradasR - salidasR - ventasR - mortR;
      const efRealR = Math.max(0, efRealPorRodeo[rid]||0);
      return { nombre: r.nombre, campo: campoNombre(r.campo_id), categoria: r.categoria||'—', eiR, nacR, entradasR, salidasR, ventasR, mortR, efCalcR, efRealR, diff: efRealR-efCalcR };
    }).filter(f => f.eiR||f.nacR||f.entradasR||f.salidasR||f.ventasR||f.mortR||f.efRealR);
    const aoa1 = [
      [`Agroganadera Los Médanos — Auditoría Cría (cabezas) — ${tituloCamp}`],
      ['Fecha de corte', fd(corte), AU.activa ? 'EF real = stock de hoy' : 'Campaña cerrada: EF real = existencia final de la campaña'],
      [],
      headers1,
    ];
    filas1.forEach(f => aoa1.push([f.nombre, f.campo, f.categoria, f.eiR, f.nacR, f.entradasR, f.salidasR, f.ventasR, f.mortR, f.efCalcR, f.efRealR, f.diff]));
    aoa1.push(['TOTAL','','',
      filas1.reduce((s,f)=>s+f.eiR,0), filas1.reduce((s,f)=>s+f.nacR,0), filas1.reduce((s,f)=>s+f.entradasR,0), filas1.reduce((s,f)=>s+f.salidasR,0),
      filas1.reduce((s,f)=>s+f.ventasR,0), filas1.reduce((s,f)=>s+f.mortR,0), filas1.reduce((s,f)=>s+f.efCalcR,0),
      filas1.reduce((s,f)=>s+f.efRealR,0), filas1.reduce((s,f)=>s+f.diff,0),
    ]);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{wch:22},{wch:14},{wch:12},{wch:8},{wch:12},{wch:14},{wch:12},{wch:10},{wch:10},{wch:12},{wch:12},{wch:11}];
    ws1['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers1.length-1} }];
    estilarFila_(ws1, 0, headers1.length, ST_TITULO);
    estilarFila_(ws1, 3, headers1.length, ST_HEADER);
    filas1.forEach((f,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers1.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws1[addr]) ws1[addr] = { t:'s', v:'' };
        if (c<=2) ws1[addr].s = alt?ST_ROWLBL_ALT:ST_ROWLBL;
        else if (c===11 && f.diff!==0) ws1[addr].s = ST_DIFF;
        else ws1[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws1, 4+filas1.length, headers1.length, ST_TOTAL);
    if (ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})]) ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})].s = ST_TOTALLBL;
    XLSX.utils.book_append_sheet(wb, ws1, 'Conciliación cabezas');

    // ── HOJA 2: Resumen económico (respeta el selector "Ver en ARS/U$S" de la pantalla) ──
    // ANTES esto tenía dos problemas: (1) convertía todo con una ÚNICA cotización
    // (la del corte, `tcVal`) en vez de la cotización DE CADA MOVIMIENTO — mismo
    // bug que ya se había corregido en el Dashboard pero que acá quedó sin tocar;
    // y (2) le faltaban las columnas de "Cesiones" y "Sueldos" directamente, así
    // que el Excel nunca iba a poder cerrar contra el Dashboard aunque se
    // arreglara la conversión. Ahora se recalcula el resumen con la MISMA lógica
    // que usa el Dashboard (convertirAMoneda_ por transacción), y se agrega
    // primero un bloque de "Resumen campaña" con los mismos rubros que se ven
    // en pantalla, para que se pueda comparar línea por línea sin diferencias.
    // v295 -- Resumen = los mismos totales del Dashboard (en pesos). El
    // detalle por rodeo se arma con los mismos registros de la campaña.
    const monedaLabelCria = 'ARS';
    const pesadasAudit = AU.pesadas || [];
    const rodeosPorIdAudit = Object.fromEntries((S.catalogs&&S.catalogs.rodeos||[]).map(r=>[String(r.rodeo_id),r]));
    const valorTraslado_ = (m, catDefault) => {
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0, precioCabeza=Number(m.precio_cabeza)||0, precioKg=Number(m.precio_kg)||0;
      if (precioCabeza>0) return cant*precioCabeza;
      if (precioKg&&peso) return cant*peso*precioKg;
      if (precioKg&&!peso) {
        const pr = pesadasAudit.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)&&String(p.fecha)<=String(m.fecha)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        return cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
      }
      const rodeo = rodeosPorIdAudit[String(m.rodeo_origen_id)];
      const pr = pesadasAudit.filter(p=>String(p.rodeo_id)===String(m.rodeo_origen_id)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return valorizarRodeo_(rodeo||{categoria:catDefault||''}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
    };
    const R0 = n => Math.round(Number(n)||0);
    const aoa2 = [
      [`Agroganadera Los Médanos — Auditoría Cría (economía) — ${tituloCamp}`],
      ['Fecha de corte', fd(corte)],
      ['Nota', 'Importes en pesos ARS. El resumen es el mismo del Dashboard de Cría para esta campaña, campo y fecha de corte.'],
      [],
      ['RESUMEN CAMPAÑA', `(ARS)`],
      ['💰 Ventas de hacienda', R0(RC.ingVentas)],
      ['🔄 Cesiones a Recría/Engorde', R0(RC.ingCesiones)],
      ['📦 Stock valorizado', R0(RC.ef)],
      ['TOTAL INGRESOS', R0(RC.ing)],
      ['🐄 Stock inicial', R0(RC.ei)],
      ['🛒 Compras de hacienda', R0(RC.compras)],
      ['🐮 Cesiones recibidas (reposición de vientres desde Recría)', R0(RC.reposicionVientres)],
      ['🌾 Alimentación', R0(RC.egAlim)],
      ['💉 Veterinaria', R0(RC.egVet)],
      ['👤 Sueldos imputados a Cría', R0(RC.egSueldos)],
      ['🩺 Honorarios veterinarios', R0(RC.egHonVet)],
      ['TOTAL EGRESOS', R0(RC.eg)],
      ['MARGEN', R0(RC.margen)],
      ['MARGEN en U$S (cada movimiento a su cotización)', R0(RC.margenUSD)],
      [],
    ];
    const detalleLabelIdx = aoa2.length;
    aoa2.push(['DETALLE POR RODEO (sueldos, honorarios y gastos globales de veterinaria no se reparten por rodeo)']);
    const headers2 = ['Rodeo','Campo','Categoría','Stock inicial (ARS)','Compras (ARS)','Cesiones recibidas (ARS)','Alimentación (ARS)','Veterinaria (ARS)','Cesiones enviadas (ARS)','Ventas (ARS)','Stock valorizado (ARS)'];
    aoa2.push(headers2);
    const filaHeaderIdx = aoa2.length - 1;
    const prodPorIdAudit = Object.fromEntries(((S.catalogs&&S.catalogs.productos)||[]).map(p=>[String(p.producto_id),p]));
    const filas2 = rodeosCria.map(r => {
      const rid = String(r.rodeo_id);
      const eiH = Number((AU.eiHeredadoStockPorRodeo||{})[rid]) || 0;
      const stockIni = (eiH && AU.campAnteriorFin ? valorizarStockPorRodeoAFecha_({ [rid]: eiH }, [r], AU.campAnteriorFin) : 0)
        + AU.saldosIniciales.filter(m=>String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+valorMovimientoEntrada_(m).total,0);
      const compras = AU.comprasCria.filter(c=>String(c.rodeo_id)===rid).reduce((s,c)=>s+(Number(c.importe_total)||0),0);
      const repos = AU.reposicionVientres.filter(m=>String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+valorTraslado_(m,'vaquillona'),0);
      let alim = 0, vet = 0;
      AU.consumosCria.filter(c=>String(c.rodeo_id)===rid).forEach(c=>{
        const prod = prodPorIdAudit[String(c.producto_id)];
        const cat = (prod?.categoria||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
        const imp = (Number(c.cantidad)||0) * egPrecioVigenteProducto_(c.producto_id, c.fecha);
        if (cat.includes('veterin')||cat.includes('sanid')) vet += imp; else alim += imp;
      });
      const cesionesR = AU.cesiones.filter(m=>String(m.rodeo_origen_id)===rid).reduce((s,m)=>s+valorTraslado_(m, r.categoria),0);
      const iv = AU.ventasCria.filter(v=>String(v.rodeo_id)===rid).reduce((s,v)=>s+(Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0),0);
      const stk = Math.max(0, Number(AU.stockPorRodeo[rid])||0);
      const ivStock = stk ? valorizarRodeoAFecha_(r, stk, AU.fechaValoracion) : 0;
      return { nombre:r.nombre, campo:campoNombre(r.campo_id), categoria: r.categoria||'—', stockIni, compras, repos, alim, vet, cesionesR, iv, ivStock };
    }).filter(f => f.stockIni||f.compras||f.repos||f.alim||f.vet||f.cesionesR||f.iv||f.ivStock);
    filas2.forEach(f => {
      aoa2.push([f.nombre, f.campo, f.categoria, R0(f.stockIni), R0(f.compras), R0(f.repos), R0(f.alim), R0(f.vet), R0(f.cesionesR), R0(f.iv), R0(f.ivStock)]);
    });
    const sumF = k => filas2.reduce((s,x)=>s+(x[k]||0),0);
    aoa2.push(['TOTAL rodeos','','', R0(sumF('stockIni')), R0(sumF('compras')), R0(sumF('repos')), R0(sumF('alim')), R0(sumF('vet')), R0(sumF('cesionesR')), R0(sumF('iv')), R0(sumF('ivStock'))]);
    aoa2.push(['Resumen (Dashboard)','','', R0(RC.ei), R0(RC.compras), R0(RC.reposicionVientres), '', '', R0(RC.ingCesiones), R0(RC.ingVentas), R0(RC.ef)]);
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{wch:34},{wch:14},{wch:12},{wch:15},{wch:13},{wch:15},{wch:14},{wch:13},{wch:15},{wch:13},{wch:16}];
    ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers2.length-1} }, { s:{r:2,c:0}, e:{r:2,c:headers2.length-1} }, { s:{r:4,c:0}, e:{r:4,c:1} }, { s:{r:detalleLabelIdx,c:0}, e:{r:detalleLabelIdx,c:headers2.length-1} }];
    estilarFila_(ws2, 0, headers2.length, ST_TITULO);
    estilarFila_(ws2, 4, headers2.length, ST_TOTAL);
    for (let i=5;i<=18;i++) estilarFila_(ws2, i, 2, ST_ROW);
    estilarFila_(ws2, filaHeaderIdx, headers2.length, ST_HEADER);
    filas2.forEach((f,i) => {
      const r0 = filaHeaderIdx+1+i, alt = i%2===1;
      for (let c=0;c<headers2.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws2[addr]) ws2[addr] = { t:'s', v:'' };
        ws2[addr].s = (c<=2) ? (alt?ST_ROWLBL_ALT:ST_ROWLBL) : (alt?ST_ROW_ALT:ST_ROW);
      }
    });
    XLSX.utils.book_append_sheet(wb, ws2, 'Resumen económico');

    // ── HOJA 3: Pariciones (crudo) ────────────────────────────────────────
    const pariciones = (S.cache.pariciones||[]).filter(p => rodeosCriaIds.has(String(p.rodeo_id)) && enCampDeEv_(p.fecha, p.campana_id))
      .sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
    const headers3 = ['Fecha','Rodeo (madres)','Nacidos vivos','Nacidos muertos','Observación'];
    const aoa3 = [
      [`Agroganadera Los Médanos — Pariciones (crudo) — ${tituloCamp}`], ['Fecha de corte', fd(corte)], [], headers3,
    ];
    pariciones.forEach(p => aoa3.push([fd(p.fecha), rodeoNombre(p.rodeo_id), Number(p.nacidos_vivos)||0, Number(p.nacidos_muertos)||0, p.observacion||'']));
    aoa3.push(['TOTAL','', pariciones.reduce((s,p)=>s+(Number(p.nacidos_vivos)||0),0), pariciones.reduce((s,p)=>s+(Number(p.nacidos_muertos)||0),0), '']);
    const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!cols'] = [{wch:12},{wch:22},{wch:13},{wch:14},{wch:30}];
    ws3['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers3.length-1} }];
    estilarFila_(ws3, 0, headers3.length, ST_TITULO);
    estilarFila_(ws3, 3, headers3.length, ST_HEADER);
    pariciones.forEach((p,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers3.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws3[addr]) ws3[addr] = { t:'s', v:'' };
        ws3[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws3, 4+pariciones.length, headers3.length, ST_TOTAL);
    if (ws3[XLSX.utils.encode_cell({r:4+pariciones.length,c:0})]) ws3[XLSX.utils.encode_cell({r:4+pariciones.length,c:0})].s = ST_TOTALLBL;
    XLSX.utils.book_append_sheet(wb, ws3, 'Pariciones');

    // ── HOJA 4: Destetes (crudo) ──────────────────────────────────────────
    const destetes = (S.cache.destetes||[]).filter(d => rodeosCriaIds.has(String(d.rodeo_id)) && enCampDeEv_(d.fecha, d.campana_id))
      .sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
    const headers4 = ['Fecha','Rodeo origen','Machos','Hembras','Total','Peso prom. (kg)','Observación'];
    const aoa4 = [
      [`Agroganadera Los Médanos — Destetes (crudo) — ${tituloCamp}`], ['Fecha de corte', fd(corte)], [], headers4,
    ];
    destetes.forEach(d => aoa4.push([fd(d.fecha), rodeoNombre(d.rodeo_id), Number(d.machos)||0, Number(d.hembras)||0, Number(d.total)||0, Number(d.peso_prom_kg)||'—', d.observacion||'']));
    aoa4.push(['TOTAL','', destetes.reduce((s,d)=>s+(Number(d.machos)||0),0), destetes.reduce((s,d)=>s+(Number(d.hembras)||0),0), destetes.reduce((s,d)=>s+(Number(d.total)||0),0), '', '']);
    const ws4 = XLSX.utils.aoa_to_sheet(aoa4);
    ws4['!cols'] = [{wch:12},{wch:22},{wch:9},{wch:9},{wch:9},{wch:14},{wch:30}];
    ws4['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers4.length-1} }];
    estilarFila_(ws4, 0, headers4.length, ST_TITULO);
    estilarFila_(ws4, 3, headers4.length, ST_HEADER);
    destetes.forEach((d,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers4.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws4[addr]) ws4[addr] = { t:'s', v:'' };
        ws4[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws4, 4+destetes.length, headers4.length, ST_TOTAL);
    if (ws4[XLSX.utils.encode_cell({r:4+destetes.length,c:0})]) ws4[XLSX.utils.encode_cell({r:4+destetes.length,c:0})].s = ST_TOTALLBL;
    XLSX.utils.book_append_sheet(wb, ws4, 'Destetes');

    // ── HOJA 5: Movimientos crudos (Traslados y Saldos iniciales) de Cría ────
    const movsCria = movsTodos.filter(m => rodeosCriaIds.has(String(m.rodeo_destino_id)) || rodeosCriaIds.has(String(m.rodeo_origen_id)))
      .sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
    const headers5 = ['Fecha','Tipo','Rodeo origen','Rodeo destino','Cantidad','Peso prom. (kg)','Precio $/kg','Precio $/cab.','¿Es nacimiento?','Observaciones'];
    const aoa5 = [
      [`Agroganadera Los Médanos — Movimientos de Cría (crudo) — ${tituloCamp}`], ['Fecha de corte', fd(corte)], [], headers5,
    ];
    movsCria.forEach(m => aoa5.push([
      fd(m.fecha), m.tipo,
      m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—',
      m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
      Number(m.cantidad)||0, Number(m.peso_prom_kg)||'—', Number(m.precio_kg)||'—', Number(m.precio_cabeza)||'—',
      esAltaPorParicion_(m) ? 'Sí' : 'No',
      m.observaciones||'',
    ]));
    const ws5 = XLSX.utils.aoa_to_sheet(aoa5);
    ws5['!cols'] = [{wch:12},{wch:20},{wch:22},{wch:22},{wch:10},{wch:14},{wch:12},{wch:12},{wch:14},{wch:30}];
    ws5['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers5.length-1} }];
    estilarFila_(ws5, 0, headers5.length, ST_TITULO);
    estilarFila_(ws5, 3, headers5.length, ST_HEADER);
    movsCria.forEach((m,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers5.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws5[addr]) ws5[addr] = { t:'s', v:'' };
        ws5[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    XLSX.utils.book_append_sheet(wb, ws5, 'Movimientos detalle');

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Auditoria_Cria_${String(AU.campNombre).replace(/\//g,'-')}_${corte}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    S._resultCria = null; S._auditCria = null; S.margenBruto = null; // v295: que las pantallas recalculen con su propia campaña
    toast('✓ Excel de auditoría de Cría descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

async function exportarAuditoriaReproductivaExcel_() {
  toast('Generando Excel de auditoría reproductiva... puede tardar unos segundos', 'ok');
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
    for (const ent of ['movimientos','ventas','mortandad','abortos','tactos','pariciones']) {
      if (!S.cache[ent]) { try { await loadEntity(ent); } catch(e) {} }
    }
    const corte = S._corteCria || today(); // v296: la fecha de corte de Estado de Vientres
    const evCampXls = S._evCamp || evCampanaDefault_();
    const evCampNomXls = ((S.cache.campanas || []).find(c => String(c.campana_id) === String(evCampXls)) || {}).nombre || '';
    const rodeosAll = (S.catalogs && S.catalogs.rodeos) || [];
    const rodeosCria = rodeosAll.filter(r => normAct_(r.actividad)==='cria');
    const stockACorte = stockPorRodeoACorte_(corte);

    const BORDE = { style:'thin', color:{rgb:'D9D9D9'} };
    const B = { top:BORDE, bottom:BORDE, left:BORDE, right:BORDE };
    const ST_TITULO = { font:{bold:true,color:{rgb:'FFFFFF'},sz:12}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'left',vertical:'center'}, border:B };
    const ST_HEADER = { font:{bold:true,color:{rgb:'1F3864'}}, fill:{fgColor:{rgb:'D6E4F0'}}, alignment:{horizontal:'center',vertical:'center',wrapText:true}, border:B };
    const ST_ROW = { alignment:{horizontal:'center'}, border:B };
    const ST_ROW_ALT = { alignment:{horizontal:'center'}, border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_ROWLBL = { border:B };
    const ST_ROWLBL_ALT = { border:B, fill:{fgColor:{rgb:'F7F7F7'}} };
    const ST_TOTAL = { font:{bold:true,color:{rgb:'FFFFFF'}}, fill:{fgColor:{rgb:'1F3864'}}, alignment:{horizontal:'center'}, border:B };
    const ST_BLANCO = { fill:{fgColor:{rgb:'FFF9E6'}}, border:B }; // celda para completar a mano (conteo físico)
    function estilarFila_(ws, r0, ncols, style) {
      for (let c = 0; c < ncols; c++) {
        const addr = XLSX.utils.encode_cell({ r:r0, c });
        if (!ws[addr]) ws[addr] = { t:'s', v:'' };
        ws[addr].s = style;
      }
    }

    const wb = XLSX.utils.book_new();
    try { xlAgregarHojaPantallaActual325_(XLSX, wb); } catch (e) { console.warn('hoja pantalla', e); } // v325 -- lo que se ve en pantalla

    // ── HOJA 1: Recuento físico — para salir a contar y comparar contra el sistema ──
    const headers1 = ['Rodeo','Campo','Categoría','Stock sistema','Conteo físico (completar)','Diferencia (completar)'];
    const filas1 = rodeosCria.map(r => ({
      nombre: r.nombre, campo: campoNombre(r.campo_id), categoria: r.categoria||'—',
      stock: Math.max(0, stockACorte[String(r.rodeo_id)]||0),
    })).filter(f => f.stock > 0).sort((a,b)=>a.categoria.localeCompare(b.categoria)||b.stock-a.stock);
    const aoa1 = [
      [`Agroganadera Los Médanos — Recuento físico (Cría) — Campaña ${evCampNomXls}`],
      ['Fecha', fd(corte)],
      ['Nota', 'Completar "Conteo físico" recorriendo cada rodeo en el campo, y "Diferencia" = Conteo físico − Stock sistema. Una diferencia negativa sugiere animales faltantes (venta o muerte sin cargar); una diferencia positiva sugiere un nacimiento, compra o cesión sin cargar.'],
      [],
      headers1,
    ];
    filas1.forEach(f => aoa1.push([f.nombre, f.campo, f.categoria, f.stock, '', '']));
    aoa1.push(['TOTAL','','', filas1.reduce((s,f)=>s+f.stock,0), '', '']);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{wch:26},{wch:14},{wch:12},{wch:14},{wch:20},{wch:18}];
    ws1['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers1.length-1} }, { s:{r:2,c:0}, e:{r:2,c:headers1.length-1} }];
    estilarFila_(ws1, 0, headers1.length, ST_TITULO);
    estilarFila_(ws1, 4, headers1.length, ST_HEADER);
    filas1.forEach((f,i) => {
      const r0 = 5+i, alt = i%2===1;
      for (let c=0;c<headers1.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws1[addr]) ws1[addr] = { t:'s', v:'' };
        if (c<=2) ws1[addr].s = alt?ST_ROWLBL_ALT:ST_ROWLBL;
        else if (c>=4) ws1[addr].s = ST_BLANCO;
        else ws1[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws1, 5+filas1.length, headers1.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws1, 'Recuento físico');

    // ── HOJA 2: Reproducción por rodeo de vacas — usa calcularVacasReproductivas_,
    // la MISMA función que usa el panel "Vacas — resumen de la campaña" del
    // Dashboard de Cría, para que los dos SIEMPRE den el mismo número (antes
    // cada uno tenía su propia cuenta por separado, y se desincronizaban).
    // Además vincula cada rodeo de vacas con su rodeo de terneros por el
    // patrón de nombre que usa el backend al crearlo ("Terneros (" + nombre
    // de la madre + ")"), para poder cruzar Paridas contra Terneros vivos
    // actuales + muertos (stock real).
    const { filas: filasVacaRepro, totales: totVacaRepro } = calcularVacasReproductivas_(S._dashCampo || null, corte, evCampXls);
    const filas2 = filasVacaRepro.map(rv => {
      const nombreTerneros = `Terneros (${rv.nombre})`;
      const rodeoTerneros = rodeosCria.find(r => r.nombre === nombreTerneros && String(r.campo_id)===String(rv.campoId));
      const ternerosVivos = rodeoTerneros ? Math.max(0, stockACorte[String(rodeoTerneros.rodeo_id)]||0) : null;
      const ternerosMuertos = rodeoTerneros
        ? (S.cache.mortandad||[]).filter(m=>String(m.rodeo_id)===String(rodeoTerneros.rodeo_id)).reduce((s,m)=>s+(Number(m.cantidad)||1),0)
        : null;
      const ternerosVendidos = rodeoTerneros
        ? (S.cache.ventas||[]).filter(v=>String(v.rodeo_id)===String(rodeoTerneros.rodeo_id)).reduce((s,v)=>s+(Number(v.cant_animales)||0),0)
        : null;
      const ternerosCedidos = rodeoTerneros
        ? (S.cache.movimientos||[]).filter(m=>(m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual')&&String(m.rodeo_origen_id)===String(rodeoTerneros.rodeo_id)).reduce((s,m)=>s+(Number(m.cantidad)||0),0)
        : null;
      const totalReconciliado = rodeoTerneros ? (ternerosVivos + ternerosMuertos + ternerosVendidos + ternerosCedidos) : null;
      const diferenciaReconcil = rodeoTerneros ? (rv.nacidosVivos - totalReconciliado) : null;
      return {
        ...rv,
        rodeoTerneros: rodeoTerneros ? rodeoTerneros.nombre : '(no encontrado)',
        ternerosVivos, ternerosMuertos, ternerosVendidos, ternerosCedidos, totalReconciliado, diferenciaReconcil,
        exportadasTxt: rv.exportadasDetalle.length ? rv.exportadasDetalle.map(e=>`−${e.cantidad} a ${e.aNombre} (${fd(e.fecha)}, tacto ${fd(e.fechaTacto)})`).join('; ') : '',
        importadasTxt: rv.importadas.length ? rv.importadas.map(i=>`+${i.cantidad} de ${i.deNombre} (${fd(i.fecha)})`).join('; ') : '',
      };
    });

    const headers2 = ['Rodeo madre','Campo','Preñadas (tacteadas)','Movidas a otro rodeo','Recibidas de otro rodeo','Preñadas (ajustado)',
      'Vendidas','Trasl. fuera (no vaca)','Abortadas','Muertas (vacas)','Parieron (vacas)','Pendientes de parir',
      'Rodeo de terneros','Nacidos vivos','Terneros vivos (stock hoy)','Terneros muertos','Terneros vendidos','Terneros cedidos','Diferencia (nacidos − stock+salidas)','Aviso'];
    const aoa2 = [
      [`Agroganadera Los Médanos — Estado de Vientres — Campaña ${evCampNomXls}`],
      ['Fecha', fd(corte)],
      ['Nota', 'Esta hoja usa la MISMA cuenta que el Dashboard de Cría (panel "Vacas — resumen de la campaña") — tiene que dar exactamente igual. "Preñadas (ajustado)" resta SIEMPRE del rodeo de origen toda vaca que sale (vacía, abortada, enferma, sanidad, venta), sin importar destino, y solo la vuelve a sumar como pendiente si el destino también es un rodeo de vacas/vaquillonas — se toma el 100% exacto de la cantidad, nunca una tasa. Pendientes = Preñadas (ajustado) − Abortadas − Muertas − Parieron. Vendidas/Trasladadas a un rodeo que no es de vacas restan igual del origen, pero se muestran aparte como cabezas en "Descartadas" (informativo). "Diferencia" en las últimas columnas compara el histórico de nacidos vivos contra lo que hoy se puede verificar en el rodeo de terneros (stock + muertos + vendidos + cedidos) — si no da 0, hay algo sin cargar bien en algún punto de la cadena.'],
      [],
      ['DE LAS PREÑADAS A LOS TERNEROS AL PIE', ''],
    ];
    // v298 -- Escalera: misma cuenta que "Las cuentas detrás de los índices"
    // (Índices de Reproducción), para que se pueda partir de las preñadas y
    // llegar a los terneros al pie.
    const FE = filasVacaRepro.filter(x => !x.sinTactoFinal);
    const sE = fn_ => FE.reduce((acc, x) => acc + (Number(fn_(x)) || 0), 0);
    const eDesc = sE(x => (x.salidasExternas && x.salidasExternas.cabezas) || 0);
    const eMg = sE(x => Math.min(x.madresGuacho || 0, (x.salidasExternas && x.salidasExternas.cabezas) || 0));
    const eBase = sE(x => x.prenadasAjustadas) + eDesc;
    const eParidas = sE(x => x.yaParieron) + eMg;
    const eAbortos = sE(x => x.abortos), eFaltan = sE(x => x.pendientesAjustado), eMuertas = sE(x => x.muertas);
    const eSinTernero = eDesc - eMg;
    const eCtl1 = eBase - eParidas - eAbortos - eFaltan - eMuertas - eSinTernero;
    const eMell = sE(x => x.mellizos), eNacTot = eParidas + eMell, eNacMuertos = sE(x => x.nacidosMuertos), eNacVivos = eNacTot - eNacMuertos;
    const eMuertosPost = sE(x => x.ternerosMuertosPostParto), eVend = sE(x => x.ternerosVendidos), eCed = sE(x => x.ternerosCedidos);
    const eAlPie = eNacVivos - eMuertosPost - eVend - eCed;
    const eAlPieStock = sE(x => x.ternerosAlPie) + eMg;
    const eCtl2 = eAlPie - eAlPieStock;
    aoa2.push(['', '1) ¿Qué pasó con las vacas preñadas?']);
    aoa2.push(['', 'Vacas preñadas (tacto, ajustadas por movimientos entre rodeos)', eBase]);
    aoa2.push(['−', 'Salieron sin ternero (venta / descarte / sanidad / posible aborto)', eSinTernero]);
    aoa2.push(['−', 'Abortaron', eAbortos]);
    aoa2.push(['−', 'Murieron', eMuertas]);
    aoa2.push(['−', 'Faltan parir', eFaltan]);
    aoa2.push(['=', 'Vacas paridas' + (eMg ? ' (incluye ' + eMg + ' madres de guacho: parieron y se vendieron)' : ''), eParidas]);
    aoa2.push(['', eCtl1 === 0 ? 'Control: la cuenta cierra ✓' : 'Control: diferencia sin explicar ' + eCtl1 + ' ⚠ (ver "Aviso" en la tabla de abajo)', eCtl1]);
    aoa2.push([]);
    aoa2.push(['', '2) De las vacas paridas a los terneros al pie']);
    aoa2.push(['', 'Vacas paridas', eParidas]);
    aoa2.push(['+', 'Mellizos (cada vaca con mellizos tuvo un ternero más)', eMell]);
    aoa2.push(['=', 'Terneros nacidos', eNacTot]);
    aoa2.push(['−', 'Nacidos muertos', eNacMuertos]);
    aoa2.push(['=', 'Nacidos vivos (incluye guachos)', eNacVivos]);
    aoa2.push(['−', 'Murieron después de nacer', eMuertosPost]);
    if (eVend) aoa2.push(['−', 'Terneros vendidos', eVend]);
    if (eCed) aoa2.push(['−', 'Terneros trasladados (destetes / cesiones)', eCed]);
    aoa2.push(['=', 'Terneros al pie (según la cuenta)', eAlPie]);
    aoa2.push(['', 'Terneros al pie según stock (incluye guachos)', eAlPieStock]);
    aoa2.push(['', eCtl2 === 0 ? 'Control: cuenta − stock = 0 ✓' : 'Control: cuenta − stock = ' + eCtl2 + ' ⚠ revisar', eCtl2]);
    aoa2.push([]);
    aoa2.push(['', 'Proyección de terneros al pie al terminar la parición (al pie hoy ' + eAlPieStock + ' + faltan parir ' + eFaltan + ', si cada una pare un ternero vivo)', (totVacaRepro ? totVacaRepro.terneroProyectado : 0)]);
    if (totVacaRepro && totVacaRepro.rodeosSinTactoFinal > 0) aoa2.push(['', 'Rodeos sin tacto en la campaña (excluidos)', totVacaRepro.rodeosSinTactoFinal]);
    aoa2.push([]);
    const filaHeaderIdx2 = aoa2.length;
    aoa2.push(headers2);
    filas2.forEach(f => aoa2.push([
      f.nombre, f.campo,
      f.sinTactoFinal ? 'sin tacto final' : f.prenadas,
      f.exportadasTxt, f.importadasTxt,
      f.sinTactoFinal ? '—' : f.prenadasAjustadas,
      f.salidasExternas.ventas||'', f.salidasExternas.trasladoNoVaca||'',
      f.abortos, f.muertas, f.yaParieron, f.sinTactoFinal ? '—' : f.pendientesAjustado,
      f.rodeoTerneros, f.nacidosVivos,
      f.ternerosVivos===null?'(sin rodeo)':f.ternerosVivos,
      f.ternerosMuertos===null?'—':f.ternerosMuertos,
      f.ternerosVendidos===null?'—':f.ternerosVendidos,
      f.ternerosCedidos===null?'—':f.ternerosCedidos,
      f.diferenciaReconcil===null?'—':f.diferenciaReconcil,
      (f.pendientesRaw!==null && f.pendientesRaw!==undefined && f.pendientesRaw<0) ? ('La cuenta da ' + f.pendientesRaw + ': hay vacas que salieron del rodeo y ya estaban contadas en Parieron (ponerles "parió" o "ternero muerto" en el traslado)') : (f.soloIatf ? 'Solo tacto IATF: preñadas como mínimo' : ''),
    ]));
    // v298 -- totales por columna
    const filaTotal2 = ['TOTAL', ''];
    for (let c = 2; c < headers2.length - 1; c++) {
      if (c === 3 || c === 4 || c === 12) { filaTotal2.push(''); continue; }
      let tot = 0, hay = false;
      filas2.forEach((_, i2) => { const v = aoa2[filaHeaderIdx2 + 1 + i2][c]; if (typeof v === 'number') { tot += v; hay = true; } });
      filaTotal2.push(hay ? tot : '');
    }
    filaTotal2.push('');
    aoa2.push(filaTotal2);
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{wch:20},{wch:62},{wch:14},{wch:14},{wch:20},{wch:14},{wch:10},{wch:14},{wch:11},{wch:12},{wch:14},{wch:15},{wch:22},{wch:14},{wch:16},{wch:14},{wch:14},{wch:13},{wch:20},{wch:60}];
    ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers2.length-1} }, { s:{r:2,c:0}, e:{r:2,c:headers2.length-1} }, { s:{r:4,c:0}, e:{r:4,c:1} }];
    estilarFila_(ws2, 0, headers2.length, ST_TITULO);
    estilarFila_(ws2, 4, headers2.length, ST_TOTAL);
    estilarFila_(ws2, filaHeaderIdx2, headers2.length, ST_HEADER);
    filas2.forEach((f,i) => {
      const r0 = filaHeaderIdx2+1+i, alt = i%2===1;
      for (let c=0;c<headers2.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws2[addr]) ws2[addr] = { t:'s', v:'' };
        let style = (c<=1) ? (alt?ST_ROWLBL_ALT:ST_ROWLBL) : (alt?ST_ROW_ALT:ST_ROW);
        if (c===headers2.length-1 && typeof f.diferenciaReconcil==='number' && f.diferenciaReconcil!==0) {
          style = { alignment:{horizontal:'center'}, border:B, font:{bold:true,color:{rgb:'C00000'}} };
        }
        ws2[addr].s = style;
      }
    });
    estilarFila_(ws2, filaHeaderIdx2 + 1 + filas2.length, headers2.length, ST_TOTAL);
    XLSX.utils.book_append_sheet(wb, ws2, 'Reproducción por rodeo');

    xlFormatoMiles326_(wb); const buf = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    const blob = new Blob([buf], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Los_Medanos_Estado_de_Vientres_${String(evCampNomXls).replace(/\//g,'-')}_${corte}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de Estado de Vientres descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

async function exportarAuditoriaRecriaExcel_() {
  toast('Generando Excel de auditoría de Recría... puede tardar unos segundos', 'ok');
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

    const rodeosAllR = (S.catalogs && S.catalogs.rodeos) || [];
    const rodeosRecria = rodeosAllR.filter(r => normAct_(r.actividad)==='recria');
    const rodeosRecriaIds = new Set(rodeosRecria.map(r => String(r.rodeo_id)));
    const rodeosPorIdR = Object.fromEntries(rodeosAllR.map(r=>[String(r.rodeo_id),r]));
    const corte = S._corteRecria || today();
    const monedaRec = S.rcDashMoneda || 'ARS';
    const monedaLabelRec = monedaRec === 'USD' ? 'U$S' : 'ARS';
    const stockACorte = stockPorRodeoACorte_(corte);
    const movsTodos = (S.cache.movimientos || []).filter(m => (m.fecha||'') <= corte);
    const ventasTodas = (S.cache.ventas || []).filter(v => rodeosRecriaIds.has(String(v.rodeo_id)) && (v.fecha_salida||'') <= corte);
    const egresosTodos = (S.cache.egresos_recria || []).filter(e => rodeosRecriaIds.has(String(e.rodeo_id)) && (e.fecha||'') <= corte);
    const pesadasR = S.cache.pesadas||[];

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
    try { xlAgregarHojaPantalla324_(XLSX, wb, 'recria'); } catch (e) { console.warn('hoja pantalla', e); } // v324 -- primero, todo lo que se ve en pantalla

    // ── HOJA 1: Conciliación de cabezas por rodeo ────────────────────────
    const headers1 = ['Rodeo','Campo','Categoría','EI','+ Entradas (traslados)','− Salidas (traslados)','− Ventas','− Mortandad','= EF calculado','EF real (stock)','Diferencia'];
    const filas1 = rodeosRecria.map(r => {
      const rid = String(r.rodeo_id);
      const eiR = movsTodos.filter(m => m.tipo==='Saldo inicial' && String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const entradasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_destino_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const salidasR = movsTodos.filter(m => (m.tipo==='Traslado en bloque'||m.tipo==='Traslado individual') && String(m.rodeo_origen_id)===rid).reduce((s,m)=>s+(Number(m.cantidad)||0),0);
      const ventasR = ventasTodas.filter(v => String(v.rodeo_id)===rid).reduce((s,v)=>s+(Number(v.cant_animales)||0),0);
      const mortR = (S.cache.mortandad||[]).filter(m => String(m.rodeo_id)===rid && (m.fecha||'')<=corte).reduce((s,m)=>s+(Number(m.cantidad)||1),0);
      const efCalcR = eiR + entradasR - salidasR - ventasR - mortR;
      const efRealR = Math.max(0, stockACorte[rid]||0);
      return { nombre: r.nombre, campo: campoNombre(r.campo_id), categoria: r.categoria||'—', eiR, entradasR, salidasR, ventasR, mortR, efCalcR, efRealR, diff: efRealR-efCalcR };
    }).filter(f => f.eiR||f.entradasR||f.salidasR||f.ventasR||f.mortR||f.efRealR);
    const aoa1 = [
      [`Agroganadera Los Médanos — Auditoría Recría (cabezas)`], ['Fecha de corte', fd(corte)], [], headers1,
    ];
    filas1.forEach(f => aoa1.push([f.nombre, f.campo, f.categoria, f.eiR, f.entradasR, f.salidasR, f.ventasR, f.mortR, f.efCalcR, f.efRealR, f.diff]));
    aoa1.push(['TOTAL','','',
      filas1.reduce((s,f)=>s+f.eiR,0), filas1.reduce((s,f)=>s+f.entradasR,0), filas1.reduce((s,f)=>s+f.salidasR,0),
      filas1.reduce((s,f)=>s+f.ventasR,0), filas1.reduce((s,f)=>s+f.mortR,0), filas1.reduce((s,f)=>s+f.efCalcR,0),
      filas1.reduce((s,f)=>s+f.efRealR,0), filas1.reduce((s,f)=>s+f.diff,0),
    ]);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{wch:22},{wch:14},{wch:12},{wch:8},{wch:14},{wch:12},{wch:10},{wch:10},{wch:12},{wch:12},{wch:11}];
    ws1['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers1.length-1} }];
    estilarFila_(ws1, 0, headers1.length, ST_TITULO);
    estilarFila_(ws1, 3, headers1.length, ST_HEADER);
    filas1.forEach((f,i) => {
      const r0 = 4+i, alt = i%2===1;
      for (let c=0;c<headers1.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws1[addr]) ws1[addr] = { t:'s', v:'' };
        if (c<=2) ws1[addr].s = alt?ST_ROWLBL_ALT:ST_ROWLBL;
        else if (c===10 && f.diff!==0) ws1[addr].s = ST_DIFF;
        else ws1[addr].s = alt?ST_ROW_ALT:ST_ROW;
      }
    });
    estilarFila_(ws1, 4+filas1.length, headers1.length, ST_TOTAL);
    if (ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})]) ws1[XLSX.utils.encode_cell({r:4+filas1.length,c:0})].s = ST_TOTALLBL;
    XLSX.utils.book_append_sheet(wb, ws1, 'Conciliación cabezas');

    // ── HOJA 2: Resumen económico (misma lógica que el Dashboard — cada
    // movimiento convertido a la cotización DE SU PROPIA FECHA, no la del
    // corte, para que esta hoja coincida con la pantalla desde el primer día). ──
    const cesRecCriaAudit = movsTodos.filter(m=>{
      if(m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual') return false;
      const or=rodeosPorIdR[String(m.rodeo_origen_id)];
      const de=rodeosPorIdR[String(m.rodeo_destino_id)];
      return or&&normAct_(or.actividad)==='cria'&&de&&normAct_(de.actividad)==='recria'&&rodeosRecriaIds.has(String(m.rodeo_destino_id));
    });
    const valCesion_ = (cant, peso, precioKg, fechaRef, rodeoOrigenId, precioCabeza) => {
      if (precioCabeza) return cant*precioCabeza;
      if (precioKg&&peso) return cant*peso*precioKg;
      if (precioKg&&!peso) {
        const pr = pesadasR.filter(p=>String(p.rodeo_id)===String(rodeoOrigenId)&&String(p.fecha)<=String(fechaRef)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
        return cant*(pr[0]?Number(pr[0].peso_prom_kg)||0:0)*precioKg;
      }
      const or = rodeosPorIdR[String(rodeoOrigenId)];
      const pr = pesadasR.filter(p=>String(p.rodeo_id)===String(rodeoOrigenId)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
      return valorizarRodeo_(or||{}, cant, pr[0]?Number(pr[0].peso_prom_kg)||0:0);
    };
    const resCesRec = cesRecCriaAudit.reduce((s,m)=>{
      const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0, precioKg=Number(m.precio_kg)||0, precioCabeza=Number(m.precio_cabeza)||0;
      return s + convertirAMoneda_(valCesion_(cant,peso,precioKg,m.fecha,m.rodeo_origen_id,precioCabeza), m.fecha, monedaRec);
    },0);
    const cesEnvEngAudit = egresosTodos.filter(e=>e.destino==='Engorde');
    const resCesEnv = cesEnvEngAudit.reduce((s,e)=>{
      const cant=Number(e.cant_animales)||0, peso=Number(e.peso_prom_kg)||0, precioKg=Number(e.precio_kg_cesion)||0, precioCabeza=Number(e.precio_cabeza_cesion)||0;
      return s + convertirAMoneda_(precioCabeza>0 ? cant*precioCabeza : cant*peso*precioKg, e.fecha, monedaRec);
    },0);
    const resVentasRec = ventasTodas.reduce((s,v)=>{
      const imp = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
      return s + convertirAMoneda_(imp, v.fecha_salida, monedaRec);
    },0);
    let resStockValARS = 0;
    rodeosRecria.forEach(r=>{
      const stk = Math.max(0, stockACorte[String(r.rodeo_id)]||0);
      if (!stk) return;
      const pesoP = ultimaPesadaACorte_(r.rodeo_id, corte);
      resStockValARS += valorizarRodeo_(r, stk, pesoP);
    });
    const resStockVal = convertirAMoneda_(resStockValARS, corte, monedaRec);
    const resIngresos = resVentasRec + resCesEnv + resStockVal;

    const resEI = movsTodos.filter(m=>m.tipo==='Saldo inicial'&&rodeosRecriaIds.has(String(m.rodeo_destino_id)))
      .reduce((s,m)=>s+convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, monedaRec),0);
    const compraExtAudit = movsTodos.filter(m=>rodeosRecriaIds.has(String(m.rodeo_destino_id))&&m.tipo!=='Saldo inicial'&&m.tipo!=='Traslado en bloque'&&m.tipo!=='Traslado individual');
    const resCompraExt = compraExtAudit.reduce((s,m)=>s+convertirAMoneda_((Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0), m.fecha, monedaRec),0);
    const consumosTodos = (S.cache.consumos_insumos||[]).filter(c=>rodeosRecriaIds.has(String(c.rodeo_id))&&(c.fecha||'')<=corte);
    const productosAudit = (S.catalogs&&S.catalogs.productos)||[];
    let resAlim=0, resVet=0;
    consumosTodos.forEach(c=>{
      const prod = productosAudit.find(p=>String(p.producto_id)===String(c.producto_id));
      const importeARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
      const importe = convertirAMoneda_(importeARS, c.fecha, monedaRec);
      if (prod&&prod.categoria==='Veterinaria') resVet+=importe; else resAlim+=importe;
    });
    const resSueldos = sueldoTotalActividad_('recria', s => String(s.periodo).slice(0,7) <= corte.slice(0,7), monedaRec);
  const resSueldos_hv = honorariosTotalActividad_('recria', s => String(s.periodo).slice(0,7) <= corte.slice(0,7), monedaRec); // v275
    const resEgresos = resEI + resCesRec + resCompraExt + resAlim + resVet + resSueldos + resSueldos_hv;
    const resMargen = resIngresos - resEgresos;

    const aoa2 = [
      [`Agroganadera Los Médanos — Auditoría Recría (economía)`],
      ['Fecha de corte', fd(corte)],
      ['Nota', `Importes en ${monedaLabelRec === 'U$S' ? 'dólares — cada movimiento convertido a la cotización DE SU PROPIA FECHA, no la del corte' : 'pesos ARS crudos'}. Esta hoja debe coincidir con el Dashboard.`],
      [],
      ['RESUMEN CAMPAÑA', `(${monedaLabelRec})`],
      ['💵 Ventas directas', Math.round(resVentasRec)],
      ['➡ Cesión a Terminación', Math.round(resCesEnv)],
      ['📦 Stock valorizado actual', Math.round(resStockVal)],
      ['TOTAL INGRESOS', Math.round(resIngresos)],
      ['📦 Stock inicial (EI)', Math.round(resEI)],
      ['⬅ Cesión desde Cría', Math.round(resCesRec)],
      ['🛒 Compra externa', Math.round(resCompraExt)],
      ['🌿 Alimentación', Math.round(resAlim)],
      ['💉 Veterinaria', Math.round(resVet)],
      ['👷 Sueldos', Math.round(resSueldos)],
      ['🩺 Honorarios veterinarios', Math.round(resSueldos_hv)],
      ['TOTAL EGRESOS', Math.round(resEgresos)],
      ['MARGEN', Math.round(resMargen)],
      [],
    ];
    const detalleLabelIdx2 = aoa2.length;
    aoa2.push(['DETALLE POR RODEO']);
    const headers2 = ['Rodeo','Campo','Categoría', `Stock inicial (${monedaLabelRec})`, `Cesión recibida (${monedaLabelRec})`, `Compra externa (${monedaLabelRec})`, `Alimentación (${monedaLabelRec})`, `Cesión enviada (${monedaLabelRec})`, `Ventas (${monedaLabelRec})`, `Stock valorizado (${monedaLabelRec})`];
    aoa2.push(headers2);
    const filaHeaderIdx2 = aoa2.length - 1;
    const filas2 = rodeosRecria.map(r => {
      const rid = r.rodeo_id;
      const stk = Math.max(0, stockACorte[String(rid)]||0);
      const pesoUltima = ultimaPesadaACorte_(rid, corte);
      const stockIni = movsTodos.filter(m=>m.tipo==='Saldo inicial'&&String(m.rodeo_destino_id)===String(rid))
        .reduce((s,m)=>s+convertirAMoneda_(valorMovimientoEntrada_(m).total, m.fecha, monedaRec),0);
      const cesRec = cesRecCriaAudit.filter(m=>String(m.rodeo_destino_id)===String(rid)).reduce((s,m)=>{
        const cant=Number(m.cantidad)||0, peso=Number(m.peso_prom_kg)||0, precioKg=Number(m.precio_kg)||0, precioCabeza=Number(m.precio_cabeza)||0;
        return s + convertirAMoneda_(valCesion_(cant,peso,precioKg,m.fecha,m.rodeo_origen_id,precioCabeza), m.fecha, monedaRec);
      },0);
      const compraExt = compraExtAudit.filter(m=>String(m.rodeo_destino_id)===String(rid))
        .reduce((s,m)=>s+convertirAMoneda_((Number(m.cantidad)||0)*(Number(m.precio_cabeza)||0), m.fecha, monedaRec),0);
      const alim = consumosTodos.filter(c=>String(c.rodeo_id)===String(rid)).reduce((s,c)=>{
        const importeARS = (Number(c.cantidad)||0)*egPrecioVigenteProducto_(c.producto_id, c.fecha);
        return s + convertirAMoneda_(importeARS, c.fecha, monedaRec);
      },0);
      const cesEnv = cesEnvEngAudit.filter(e=>String(e.rodeo_id)===String(rid)).reduce((s,e)=>{
        const cant=Number(e.cant_animales)||0, peso=Number(e.peso_prom_kg)||0, precioKg=Number(e.precio_kg_cesion)||0, precioCabeza=Number(e.precio_cabeza_cesion)||0;
        return s + convertirAMoneda_(precioCabeza>0 ? cant*precioCabeza : cant*peso*precioKg, e.fecha, monedaRec);
      },0);
      const iv = ventasTodas.filter(v=>String(v.rodeo_id)===String(rid)).reduce((s,v)=>{
        const importeARS = Number(v.importe_liq)||(Number(v.precio_pactado)*(Number(v.peso_campo_kg)||Number(v.cant_animales)))||0;
        return s + convertirAMoneda_(importeARS, v.fecha_salida, monedaRec);
      },0);
      const ivStock = convertirAMoneda_(valorizarRodeo_(r, stk, pesoUltima), corte, monedaRec);
      return { nombre:r.nombre, campo:campoNombre(r.campo_id), categoria:r.categoria||'—', stockIni, cesRec, compraExt, alim, cesEnv, iv, ivStock };
    }).filter(f => f.stockIni||f.cesRec||f.compraExt||f.alim||f.cesEnv||f.iv||f.ivStock);
    filas2.forEach(f => {
      aoa2.push([f.nombre, f.campo, f.categoria, Math.round(f.stockIni), Math.round(f.cesRec), Math.round(f.compraExt), Math.round(f.alim), Math.round(f.cesEnv), Math.round(f.iv), Math.round(f.ivStock)]);
    });
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{wch:22},{wch:14},{wch:12},{wch:14},{wch:14},{wch:14},{wch:13},{wch:14},{wch:12},{wch:16}];
    ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers2.length-1} }, { s:{r:2,c:0}, e:{r:2,c:headers2.length-1} }, { s:{r:4,c:0}, e:{r:4,c:1} }, { s:{r:detalleLabelIdx2,c:0}, e:{r:detalleLabelIdx2,c:headers2.length-1} }];
    estilarFila_(ws2, 0, headers2.length, ST_TITULO);
    estilarFila_(ws2, 4, headers2.length, ST_TOTAL);
    for (let i=5;i<=16;i++) estilarFila_(ws2, i, 2, ST_ROW);
    estilarFila_(ws2, filaHeaderIdx2, headers2.length, ST_HEADER);
    filas2.forEach((f,i) => {
      const r0 = filaHeaderIdx2+1+i, alt = i%2===1;
      for (let c=0;c<headers2.length;c++) {
        const addr = XLSX.utils.encode_cell({r:r0,c});
        if (!ws2[addr]) ws2[addr] = { t:'s', v:'' };
        ws2[addr].s = (c<=2) ? (alt?ST_ROWLBL_ALT:ST_ROWLBL) : (alt?ST_ROW_ALT:ST_ROW);
      }
    });
    XLSX.utils.book_append_sheet(wb, ws2, 'Resumen económico');

    // ── HOJA 3: Movimientos crudos de Recría ──────────────────────────────
    const movsRecria = movsTodos.filter(m => rodeosRecriaIds.has(String(m.rodeo_destino_id)) || rodeosRecriaIds.has(String(m.rodeo_origen_id)))
      .sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
    const headers3 = ['Fecha','Tipo','Rodeo origen','Rodeo destino','Cantidad','Peso prom. (kg)','Precio $/kg','Precio $/cab.','Observaciones'];
    const aoa3 = [
      [`Agroganadera Los Médanos — Movimientos de Recría (crudo)`], ['Fecha de corte', fd(corte)], [], headers3,
    ];
    movsRecria.forEach(m => aoa3.push([
      fd(m.fecha), m.tipo,
      m.rodeo_origen_id ? rodeoNombre(m.rodeo_origen_id) : '—',
      m.rodeo_destino_id ? rodeoNombre(m.rodeo_destino_id) : '—',
      Number(m.cantidad)||0, Number(m.peso_prom_kg)||'—', Number(m.precio_kg)||'—', Number(m.precio_cabeza)||'—',
      m.observaciones||'',
    ]));
    const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!cols'] = [{wch:12},{wch:20},{wch:22},{wch:22},{wch:10},{wch:14},{wch:12},{wch:12},{wch:30}];
    ws3['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:headers3.length-1} }];
    estilarFila_(ws3, 0, headers3.length, ST_TITULO);
    estilarFila_(ws3, 3, headers3.length, ST_HEADER);
    movsRecria.forEach((m,i) => {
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
    a.download = `Los_Medanos_Auditoria_Recria_${corte}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ Excel de auditoría de Recría descargado', 'ok');
  } catch(err) {
    console.error(err);
    toast('Error al generar el Excel: ' + err.message, 'err');
  }
}

// v322 -- Excel del Margen Bruto = LAS MISMAS PESTAÑAS que la pantalla (Crist, 06/12/2026):
// Reporte Directorio, Resultado económico, Costos, Resultados productivos y Control.
// Cada hoja se arma leyendo lo que dibuja la pantalla (buildMargenBruto con cada pestaña),
// así el Excel dice exactamente lo mismo que se ve, con la misma campaña, fecha de corte y
// moneda. Arriba de cada hoja: campaña, si está en curso o cerrada, período y fecha de corte.
function mbXlNum322_(v) {
  const t = String(v == null ? '' : v).trim();
  if (!t) return '';
  let m = t.match(/^([−\-+])?\s*(?:\$|U\$D|U\$S)?\s*([−\-])?\s*(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?$/);
  if (m) {
    const neg = /[−-]/.test((m[1] || '') + (m[2] || ''));
    const n = Number(m[3].replace(/\./g, '') + (m[4] ? '.' + m[4].slice(1) : ''));
    return { n: neg ? -n : n, f: m[4] ? '#,##0.00' : '#,##0' };
  }
  m = t.match(/^([−\-+])?\s*(\d+(?:[.,]\d+)?)\s*%$/);
  if (m) { const n = Number(m[2].replace(',', '.')) / 100; return { n: /[−-]/.test(m[1] || '') ? -n : n, f: '0.0%' }; }
  return t;
}
function mbHtmlAFilas322_(html) {
  const doc = new DOMParser().parseFromString('<div id="xlroot">' + html + '</div>', 'text/html');
  const root = doc.getElementById('xlroot');
  const out = [];
  // texto de un elemento separando los bloques internos (div, br) con " — "
  const txtRaw = el => { if (!el) return ''; if (el.nodeType === 3) return el.textContent; let r = ''; el.childNodes.forEach(n => { const blk = n.nodeType === 1 && /^(DIV|BR|P|LI)$/.test(n.tagName.toUpperCase()); r += (blk ? ' — ' : '') + txtRaw(n); }); return r; };
  const txt = el => txtRaw(el).replace(/\s+/g, ' ').replace(/^(\s*—\s*)+/, '').replace(/(\s*—\s*)+$/, '').replace(/(\s*—\s*){2,}/g, ' — ').trim();
  const sinTabla = el => el && !el.querySelector('table,button,select,input');
  function walk(el) {
    for (const c of Array.from(el.children)) {
      const tag = c.tagName.toUpperCase();
      if (['SCRIPT', 'STYLE', 'BUTTON', 'SELECT', 'INPUT', 'SVG', 'CANVAS', 'LABEL'].includes(tag)) continue;
      if (c.classList.contains('no-print')) continue;
      const st = (c.getAttribute('style') || '').replace(/\s/g, '');
      if (st.includes('display:none') && !c.classList.contains('xl-only')) continue;
      if (c.hasAttribute('data-xl-k')) { out.push({ t: 'kv', c: [c.getAttribute('data-xl-k'), c.getAttribute('data-xl-v') || ''] }); continue; }
      if (tag === 'TABLE') {
        c.querySelectorAll('tr').forEach(tr => {
          const cells = Array.from(tr.children).filter(x => (x.tagName === 'TD' || x.tagName === 'TH') && !x.classList.contains('no-print'));
          const isH = cells.length && cells.every(x => x.tagName === 'TH');
          const row = [];
          cells.forEach(x => { row.push(txt(x)); const cs = Number(x.getAttribute('colspan')) || 1; for (let i = 1; i < cs; i++) row.push(''); });
          if (row.some(v => v)) out.push({ t: isH ? 'th' : (tr.querySelector('strong') || /font-weight:(700|800)/.test(tr.getAttribute('style') || '') ? 'tot' : 'tr'), c: row });
        });
        out.push({ t: 'blank' });
        continue;
      }
      if (c.classList.contains('panel-title') || tag === 'SUMMARY' || /^H[1-4]$/.test(tag)) {
        const t = txt(c).replace(/^▸\s*/, '');
        if (t) { out.push({ t: 'blank' }); out.push({ t: 'h', c: [t] }); }
        continue;
      }
      if (c.classList.contains('kpi') || c.classList.contains('kpi-card')) {
        const l = c.querySelector('.kpi-label'), v = c.querySelector('.kpi-val,.kpi-value'), s = c.querySelector('.kpi-sub');
        if (l && v) { out.push({ t: 'kv', c: [txt(l), txt(v), s ? txt(s) : ''] }); continue; }
      }
      if (tag === 'LI') { out.push({ t: 'txt', c: [txt(c)] }); continue; }
      if (st.includes('text-transform:uppercase') && c.children.length === 0) {
        const sib = c.nextElementSibling, s2 = sib && sib.nextElementSibling;
        if (sib && /justify-content:\s*space-between/.test(sib.getAttribute('style') || '')) { out.push({ t: 'h', c: [txt(c)] }); continue; } // título de un bloque de filas
        const v = sinTabla(sib) ? txt(sib) : '', s = (v && sinTabla(s2) && txt(s2).length < 200) ? txt(s2) : '';
        out.push({ t: 'kv', c: [txt(c), v, s] });
        continue;
      }
      if (st.includes('justify-content:space-between') && c.children.length === 2 && sinTabla(c) && c.children[0].children.length === 0) {
        out.push({ t: 'kv', c: [txt(c.children[0]), txt(c.children[1])] });
        continue;
      }
      if (c.children.length && Array.from(c.children).every(x => x.classList.contains('pill'))) { out.push({ t: 'txt', c: [Array.from(c.children).map(txt).join(' · ')] }); continue; }
      if (c.children.length === 0 || (sinTabla(c) && /^(?:ℹ|⚠|✓|💵)/u.test(txt(c)))) {
        const t = txt(c);
        if (t && /^(?:ℹ|⚠|✓|💵)/u.test(t)) { out.push({ t: 'txt', c: [t] }); continue; }
        if (c.children.length === 0) continue;
      }
      walk(c);
    }
  }
  walk(root);
  // v323 -- sin títulos vacíos (un título seguido de otro título o del final)
  const sinBlank = out.filter(x => x.t !== 'blank');
  const vacios = new Set();
  sinBlank.forEach((x, i) => { if (x.t === 'h' && (!sinBlank[i + 1] || sinBlank[i + 1].t === 'h')) vacios.add(x); });
  return out.filter(x => !vacios.has(x));
}
// v324 -- Hoja de Excel armada con LO QUE SE VE en pantalla (Margen Bruto y Dashboards de
// Cría, Recría y Terminación). Arriba: campaña (en curso / cerrada), período, fecha de corte,
// campo, moneda y versión. Los importes van como números; los textos largos no se cortan.
function xlEstilos324_() {
  const BORDE = { style: 'thin', color: { rgb: 'D9D9D9' } };
  const B = { top: BORDE, bottom: BORDE, left: BORDE, right: BORDE };
  return {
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
}
function xlEncabezado324_(ST, titulo, info) {
  const c = info.camp;
  const filas = [[{ v: titulo, s: ST.titulo }]];
  if (c) {
    filas.push([{ v: 'CAMPAÑA', s: ST.camp }, { v: `${c.nombre} — ${info.enCurso ? 'EN CURSO: resultado hasta la fecha de corte' : 'CERRADA: campaña completa'}`, s: ST.camp }]);
    filas.push([{ v: 'Período de la campaña', s: ST.lbl }, `${fd(c.fecha_inicio)} al ${fd(c.fecha_fin)}`]);
    filas.push([{ v: 'Fecha de corte', s: ST.lbl }, info.enCurso ? fd(info.corte) : `${fd(c.fecha_fin)} (campaña cerrada: no se usa fecha de corte)`]);
  }
  if (info.campo !== undefined) filas.push([{ v: 'Campo', s: ST.lbl }, info.campo ? campoNombre(info.campo) : 'Todos los campos']);
  filas.push([{ v: 'Moneda', s: ST.lbl }, info.moneda === 'USD' ? 'U$S — cada importe convertido al dólar de SU fecha' : 'Pesos']);
  filas.push([{ v: 'Generado', s: ST.lbl }, `${fd(today())} · ${APP_VERSION}`]);
  filas.push([]);
  return filas;
}
function xlHojaDesdeHtml324_(XLSX, html, titulo, info) {
  // v327 -- prolijidad (Crist): todo centrado en alto, anchos de columna según el contenido,
  // y los textos largos ocupan las columnas vacías de al lado en vez de agrandar la fila.
  const ST = xlEstilos324_();
  const CEN = st => Object.assign({}, st, { alignment: Object.assign({}, (st && st.alignment) || {}, { vertical: 'center' }) });
  Object.keys(ST).forEach(k => { ST[k] = CEN(ST[k]); });
  const filas = mbHtmlAFilas322_(html);
  const aoa = xlEncabezado324_(ST, titulo, info);
  const tipos = aoa.map(() => 'enc');
  let maxCol = 3;
  filas.forEach(f => {
    if (f.t === 'blank') { if (aoa.length && aoa[aoa.length - 1].length) { aoa.push([]); tipos.push('blank'); } return; }
    const estilo = ST[f.t] || ST.tr;
    const row = (f.c || []).map((v, i) => {
      if (f.t === 'h' || f.t === 'txt' || f.t === 'th') return { v: String(v), s: estilo };
      const x = (i === 0 && f.t !== 'kv') ? String(v) : mbXlNum322_(v);
      if (x && typeof x === 'object') return { v: x.n, t: 'n', z: x.f, s: Object.assign({}, estilo, { numFmt: x.f, alignment: { horizontal: 'right', vertical: 'center' } }) };
      return { v: String(x), s: (f.t === 'kv' && i === 0) ? ST.kv : estilo };
    });
    while (row.length > 1 && (row[row.length - 1].v === '' || row[row.length - 1].v == null)) row.pop();
    maxCol = Math.max(maxCol, row.length);
    aoa.push(row); tipos.push(f.t);
  });
  const largo = cel => String(cel && cel.v != null ? cel.v : '').length;
  // anchos según contenido (sin contar títulos y textos de una sola celda)
  const anchos = Array.from({ length: maxCol }, (_, j) => j === 0 ? 30 : 12);
  aoa.forEach((r, i) => {
    if (['enc', 'h', 'txt', 'blank'].includes(tipos[i]) || r.length < 2) return;
    r.forEach((cel, j) => { const L = largo(cel) + 2; anchos[j] = Math.max(anchos[j], Math.min(j === 0 ? 50 : 32, L)); });
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = anchos.map(w => ({ wch: w }));
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: maxCol - 1 } }];
  const anchoTotal = anchos.reduce((x, y) => x + y, 0);
  ws['!rows'] = aoa.map((r, i) => {
    if (!r.length) return {};
    if (r.length === 1 || tipos[i] === 'h' || tipos[i] === 'txt') {
      if (maxCol > 1 && i > 0) ws['!merges'].push({ s: { r: i, c: 0 }, e: { r: i, c: maxCol - 1 } });
      const L = Math.ceil(largo(r[0]) / (anchoTotal * 1.1));
      return L > 1 ? { hpt: Math.min(409, 15 * L + 4) } : {};
    }
    if (tipos[i] === 'enc' && r.length === 2) { ws['!merges'].push({ s: { r: i, c: 1 }, e: { r: i, c: maxCol - 1 } }); return {}; }
    // la última celda con texto largo se extiende sobre las columnas vacías de la derecha
    let lineas = 1;
    r.forEach((cel, j) => {
      let w = anchos[j] || 12;
      if (j === r.length - 1 && j < maxCol - 1 && cel && cel.t !== 'n' && largo(cel) > w) {
        ws['!merges'].push({ s: { r: i, c: j }, e: { r: i, c: maxCol - 1 } });
        w = anchos.slice(j).reduce((x, y) => x + y, 0);
      }
      lineas = Math.max(lineas, Math.ceil(largo(cel) / (w * 1.1)));
    });
    return lineas > 1 ? { hpt: Math.min(409, 15 * lineas + 4) } : {};
  });
  return ws;
}
// Hoja "Pantalla" para el Excel de cada Dashboard (se agrega primera, antes de las de auditoría)
function xlAgregarHojaPantalla324_(XLSX, wb, act) {
  const campanas = S.cache.campanas || [];
  const activa = campanas.find(c => c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
  const esAct = c => !!c && (c.activa === true || String(c.activa).toUpperCase() === 'TRUE');
  const pagePrev = S.page;
  let html = '', info = {}, titulo = '';
  try {
    if (act === 'cria') {
      S.page = 'dashboard'; html = buildDashboard();
      const camp = campanas.find(c => String(c.campana_id) === String(S._dashCampana || (activa && activa.campana_id)));
      info = { camp, enCurso: esAct(camp), corte: S._corteCria || today(), campo: S._dashCampo || '', moneda: S.criaMoneda || 'ARS' };
      titulo = 'Agroganadera Los Médanos — Cría — Dashboard (lo que se ve en pantalla)';
    } else if (act === 'recria') {
      S.page = 'recria_dashboard'; html = buildRecriaDashboard();
      const camp = campanas.find(c => String(c.campana_id) === String(S.rcDashCampana || (activa && activa.campana_id)));
      info = { camp, enCurso: esAct(camp), corte: S._corteRecria || today(), campo: S.rcDashCampo || '', moneda: S.rcDashMoneda || 'ARS' };
      titulo = 'Agroganadera Los Médanos — Recría — Dashboard (lo que se ve en pantalla)';
    } else {
      S.page = 'engorde'; html = buildEngorde();
      const nom = S._dashEngCampana || (activa && activa.nombre);
      const camp = campanas.find(c => c.nombre === nom);
      info = { camp, enCurso: esAct(camp), corte: S._corteEng || today(), campo: S._dashEngCampo || '', moneda: S.engordeMoneda || 'ARS' };
      titulo = 'Agroganadera Los Médanos — Terminación — Dashboard (lo que se ve en pantalla)';
    }
  } finally { S.page = pagePrev; }
  XLSX.utils.book_append_sheet(wb, xlHojaDesdeHtml324_(XLSX, html, titulo, info), 'Dashboard (pantalla)');
}
// v325 -- TODOS los Excel bajan primero una hoja "Pantalla" con lo que se ve en la pantalla
// desde la que se exporta, con la campaña, la fecha de corte, el campo y la moneda elegidos
// (se leen de los filtros de la propia pantalla). Después siguen las hojas de detalle de siempre.
function xlInfoDesdeHtml325_(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const campanas = S.cache.campanas || [];
  let camp = null, campo, corte = null;
  doc.querySelectorAll('select').forEach(sel => {
    const op = sel.querySelector('option[selected]') || sel.querySelector('option');
    if (!op) return;
    const tx = (op.textContent || '').trim();
    const m = tx.match(/\d{4}\/\d{4}/);
    if (!camp && m) camp = campanas.find(c => c.nombre === m[0]) || null;
    if (campo === undefined && Array.from(sel.options).some(o => /todos los campos/i.test(o.textContent))) campo = op.value || '';
  });
  doc.querySelectorAll('input[type="date"]').forEach(inp => {
    const lbl = ((inp.closest('.fg') || inp.parentElement || {}).textContent || '').toLowerCase();
    if (!corte && /corte/.test(lbl) && inp.getAttribute('value')) corte = inp.getAttribute('value');
  });
  const moneda = /Ver en ARS/.test(html) ? 'USD' : 'ARS';
  const enCurso = !!(camp && (camp.activa === true || String(camp.activa).toUpperCase() === 'TRUE'));
  return { camp, enCurso, corte: corte || today(), campo, moneda };
}
function xlAgregarHojaPantallaActual325_(XLSX, wb) {
  const pg = S.page;
  if (['margenbruto', 'dashboard', 'recria_dashboard', 'engorde'].includes(pg)) return; // ya tienen su hoja de pantalla
  const html = buildPage(pg);
  const info = xlInfoDesdeHtml325_(html);
  const titulo = 'Agroganadera Los Médanos — ' + (typeof pageTitle === 'function' ? pageTitle(pg) : pg) + ' (lo que se ve en pantalla)';
  const ws = xlHojaDesdeHtml324_(XLSX, html, titulo, info);
  let nombre = 'Pantalla'; let i = 2; while ((wb.SheetNames || []).includes(nombre)) nombre = 'Pantalla ' + (i++);
  XLSX.utils.book_append_sheet(wb, ws, nombre);
  wb.SheetNames.unshift(wb.SheetNames.pop()); // primera hoja
}
