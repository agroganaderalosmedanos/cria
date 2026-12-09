
function buildStockHacienda() {
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const hoy = today();
  const stockList = S.stock || [];
  const categoriasStock = [...new Set(stockList.map(function(s){ return s.categoria; }).filter(Boolean))].sort(function(a,b){ return a.localeCompare(b,'es'); });

  let h = `<div class="page-header">
    <div class="page-title">Stock de Hacienda</div>
    <div class="page-sub">Existencias actuales y reporte histórico por campo y categoría</div>
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select id="stock-export-campo" style="max-width:220px">
        <option value="">Todos los campos</option>
        ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
      <button class="btn btn-primary" onclick="exportarStockExcel_(document.getElementById('stock-export-campo').value)" style="font-size:13px">
        📊 Exportar Libro de Movimientos (.xlsx)
      </button>
    </div>
  </div>`;

  // Stock actual (con selector de fecha)
  h += '<div class="panel"><div class="panel-title">📦 Stock a una fecha</div>';
  h += '<div class="fgrid" style="margin-bottom:10px;max-width:720px">' +
    '<div class="fg"><label>📅 Fecha de corte</label>' +
    '<input type="date" id="sh-stock-fecha" value="' + hoy + '" onchange="renderStockHaciendaActual_()" style="font-weight:600">' +
    '<div style="font-size:11.5px;color:var(--text2);margin-top:3px">Calculado a partir de los movimientos históricos. Hoy = stock actual.</div>' +
    '</div>' +
    '<div class="fg"><label>Campo</label><select id="sh-stock-campo" onchange="renderStockHaciendaActual_()">' +
    '<option value="">Todos los campos</option>' +
    campos.map(function(c){ return '<option value="' + c.campo_id + '">' + c.nombre + '</option>'; }).join('') +
    '</select></div>' +
    '<div class="fg"><label>Categoría</label><select id="sh-stock-cat" onchange="renderStockHaciendaActual_()">' +
    '<option value="">Todas las categorías</option>' +
    categoriasStock.map(function(c){ return '<option value="' + c + '">' + c + '</option>'; }).join('') +
    '</select></div>' +
    '</div>';
  h += '<div id="sh-stock-actual">' + (stockList.length ? buildStockTable_(stockList, '', '') : '<div class="empty-state">Cargando stock...</div>') + '</div>';
  h += '</div>';

  // Reporte histórico
  h += '<div class="panel"><div class="panel-title">📅 Reporte histórico</div><div class="fgrid">' +
    '<div class="fg"><label>Fecha desde</label><input type="date" id="sh-desde" value="' + hoy.slice(0,8) + '01"></div>' +
    '<div class="fg"><label>Fecha hasta</label><input type="date" id="sh-hasta" value="' + hoy + '"></div>' +
    '<div class="fg"><label>Campo</label><select id="sh-campo" onchange="actualizarCatsHistorico_()" ><option value="">Todos los campos</option>' +
    campos.map(function(c){ return '<option value="' + c.campo_id + '">' + c.nombre + '</option>'; }).join('') +
    '</select></div>' +
    '<div class="fg"><label>Categoría</label><select id="sh-cat"><option value="">Todas las categorías</option>' +
    categoriasStock.map(function(c){ return '<option value="' + c + '">' + c + '</option>'; }).join('') +
    '</select></div>' +
    '<div class="fg"><label>Detalle mensual</label><select id="sh-mensual"><option value="no">No — solo el periodo</option><option value="si">Si — una columna por mes</option></select></div>' +
    '</div>' +
    '<button class="btn btn-primary" id="sh-preview" style="margin-top:8px">Ver reporte</button>' +
    '<button class="btn btn-secondary" id="sh-export" style="margin-top:8px;margin-left:8px">Descargar Excel</button>' +
    '</div>';

  h += '<div id="sh-resultado"></div>';
  return h;
}

function actualizarCatsHistorico_() {
  const campoId = document.getElementById('sh-campo')?.value || '';
  const stockList = (S.stock || []).filter(function(s){
    return campoId ? String(s.campo_id) === String(campoId) : true;
  });
  const cats = [...new Set(stockList.map(function(s){ return s.categoria; }).filter(Boolean))].sort(function(a,b){ return a.localeCompare(b,'es'); });
  const sel = document.getElementById('sh-cat');
  if (sel) {
    sel.innerHTML = '<option value="">Todas las categorías</option>' + cats.map(function(c){ return '<option value="' + c + '">' + c + '</option>'; }).join('');
  }
}

function renderStockHaciendaActual_() {
  const campo = document.getElementById('sh-stock-campo')?.value || '';
  const cat   = document.getElementById('sh-stock-cat')?.value  || '';
  const fecha = document.getElementById('sh-stock-fecha')?.value || today();
  const el    = document.getElementById('sh-stock-actual');
  if (!el) return;

  // OJO — antes, si la fecha era "hoy" o futura, esta pantalla usaba un
  // cálculo COMPLETAMENTE DISTINTO (el stock en vivo que manda el backend,
  // S.stock) en vez del cálculo histórico (calcStockAFecha_) que se usa para
  // cualquier otra fecha. Como bien notó el usuario: si no hay movimientos
  // entre el 31/7 y el 1/8, el resultado tiene que ser IGUAL — el problema no
  // era la fecha, era que "hoy" pasaba por un camino de cálculo aparte, con
  // su propia lógica mantenida por separado en el Apps Script, que podía
  // quedar desactualizada sin que nadie se diera cuenta acá. Ahora CUALQUIER
  // fecha —incluido "hoy"— usa siempre el mismo cálculo (calcStockAFecha_),
  // así este reporte deja de depender de si el backend está al día o no.

  // Verificar que las entidades necesarias estén cargadas (null = no cargada; [] vacío es válido)
  const entidades = ['movimientos', 'ventas', 'pariciones', 'mortandad', 'destetes'];
  const faltantes = entidades.filter(function(e){ return S.cache[e] == null; });
  if (faltantes.length) {
    el.innerHTML = '<div class="empty-state"><span class="ico" style="font-size:22px">⏳</span><div class="msg">Cargando datos históricos…</div></div>';
    Promise.all(faltantes.map(function(e){ return loadEntity(e, true).catch(function(){ S.cache[e] = []; }); })).then(function(){
      renderStockHaciendaActual_();
    });
    return;
  }

  // Calcular stock por rodeo a la fecha de corte (misma función para
  // cualquier fecha, sin excepción para "hoy").
  const stockData = calcStockAFecha_(fecha, campo, cat);
  el.innerHTML = buildStockAFechaTable_(stockData, fecha);
}

function calcStockAFecha_(fechaCorte, campoFiltro, catFiltro) {
  const movs       = S.cache.movimientos || [];
  const ventas     = S.cache.ventas      || [];
  const mortandad  = S.cache.mortandad   || [];
  const destetes   = S.cache.destetes    || [];

  // OJO — REESCRITO DE RAÍZ. Antes esta función intentaba "descubrir" qué
  // rodeos existían mirando los movimientos (usando el campo_destino_id
  // grabado en cada movimiento como fuente de verdad) — un enfoque frágil:
  // si algún movimiento de ese rodeo tenía el campo_id vacío o desactualizado,
  // el rodeo entero podía terminar SIN campo asignado y quedar excluido de
  // cualquier filtro por campo — invisible en la pantalla, sin ningún aviso.
  // Esto es lo que le pasaba a "Terneros (Vacas 2023)". El Libro de
  // Movimientos nunca tuvo este problema porque usa el catálogo de Rodeos
  // como fuente de verdad del campo (ver campoDe_ más arriba) — ahora esta
  // función hace exactamente lo mismo: el universo de rodeos sale SIEMPRE del
  // catálogo, nunca de "lo que aparece mencionado en los movimientos".
  const catalogRodeos = rodeosTodos();
  var rodeosFiltrados = catalogRodeos.filter(function(r) {
    if (campoFiltro && String(r.campo_id) !== String(campoFiltro)) return false;
    if (catFiltro && r.categoria !== catFiltro) return false;
    return true;
  });

  // Cálculo de stock — MISMA fórmula exacta que stockPorRodeoACorte_ (la
  // función ya validada y usada en el resto de la app), para que este reporte
  // no vuelva a divergir del resto. Se le suma acá, aparte, la resta de
  // Destetes (que stockPorRodeoACorte_ no contempla porque un destete que se
  // traslada a Recría ya se cuenta vía el Movimiento; esta pantalla en
  // particular sí venía restando el destete en sí — se mantiene ese criterio
  // para no cambiar el comportamiento de otros rodeos que dependían de eso).
  var resultado = [];
  rodeosFiltrados.forEach(function(r) {
    var stock = 0;
    movs.filter(function(m){
      return m.tipo === 'Saldo inicial' && String(m.rodeo_destino_id) === String(r.rodeo_id) && (m.fecha || '') <= fechaCorte;
    }).forEach(function(m){ stock += Number(m.cantidad) || 0; });
    movs.filter(function(m){ return m.tipo !== 'Saldo inicial' && (m.fecha || '') <= fechaCorte; }).forEach(function(m) {
      if (String(m.rodeo_destino_id) === String(r.rodeo_id)) stock += Number(m.cantidad) || 0;
      if (String(m.rodeo_origen_id)  === String(r.rodeo_id)) stock -= Number(m.cantidad) || 0;
    });
    ventas.filter(function(v){ return (v.fecha_salida || '') <= fechaCorte && String(v.rodeo_id) === String(r.rodeo_id); })
      .forEach(function(v){ stock -= Number(v.cant_animales) || 0; });
    // NOTA: los nacimientos NO se suman acá desde la hoja Pariciones
    // (nacidos_vivos) sobre el rodeo de la VACA — esas cabezas ya están
    // acreditadas, aparte, en el rodeo de terneros vía su propio Saldo
    // inicial (con el tag [pid:...]). Sumarlas también acá duplicaba los
    // nacimientos del período.
    mortandad.filter(function(m){ return (m.fecha || '') <= fechaCorte && String(m.rodeo_id) === String(r.rodeo_id) && !esMortandadPorParicion_(m); })
      .forEach(function(m){ stock -= Number(m.cantidad) || 0; });
    destetes.filter(function(d){ return (d.fecha || '') <= fechaCorte && String(d.rodeo_id) === String(r.rodeo_id); })
      .forEach(function(d){ stock -= Number(d.cantidad) || 0; });

    resultado.push({
      rodeo_id: r.rodeo_id,
      nombre: r.nombre,
      campo_id: r.campo_id,
      campo: campoNombre(r.campo_id),
      campoSaldoInicial: null,
      categoria: r.categoria || '—',
      stock: Math.max(0, stock),
    });
  });
  return resultado;
}

function buildStockAFechaTable_(data, fechaCorte) {
  if (!data.length) return '<div class="empty-state"><div class="msg">Sin rodeos para ese filtro.</div></div>';

  const conStock = data.filter(function(r){ return r.stock > 0; });
  const total    = data.reduce(function(s, r){ return s + r.stock; }, 0);

  // Agrupar por categoría para los pills de resumen
  const porCategoria = {};
  data.forEach(function(r){ porCategoria[r.categoria] = (porCategoria[r.categoria] || 0) + r.stock; });
  const porCampo = {};
  data.forEach(function(r){ porCampo[r.campo] = (porCampo[r.campo] || 0) + r.stock; });

  var h = `<div style="background:var(--gold-bg);border:1px solid var(--border2);border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:13px;color:var(--gold-text);font-weight:600">
    📅 Stock calculado al ${fd(fechaCorte)} — basado en movimientos históricos
  </div>`;

  // Pills de resumen
  h += `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
    <div style="background:var(--green-bg);color:var(--green-text);border-radius:9px;padding:8px 16px;font-size:14.5px;font-weight:700">⛭ Total: ${fn(total)}</div>
    ${Object.entries(porCategoria).filter(function([,v]){ return v>0; }).map(function([cat,tot]){
      return `<div style="background:var(--bg2);color:var(--text2);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:600">${cat}: <strong style="color:var(--text)">${fn(tot)}</strong></div>`;
    }).join('')}
  </div>
  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">
    ${Object.entries(porCampo).filter(function([,v]){ return v>0; }).map(function([campo,tot]){
      return `<div style="background:var(--bg2);color:var(--text2);border-radius:9px;padding:8px 15px;font-size:14.5px;font-weight:600">📍 ${campo}: <strong style="color:var(--text)">${fn(tot)}</strong></div>`;
    }).join('')}
  </div>`;

  if (!conStock.length) return h + '<div class="empty-state"><div class="msg">Sin stock a esa fecha.</div></div>';

  // Tabla con TODOS los rodeos (con y sin stock) para poder auditar
  const ceroStock = data.filter(function(r){ return r.stock === 0; });

  h += `<div class="tw"><table class="dt"><thead><tr>
    <th>Rodeo</th><th>Campo</th><th>Categoría</th><th class="tc">Stock al ${fd(fechaCorte)}</th>
  </tr></thead><tbody>`;

  conStock.sort(function(a,b){
    if (a.categoria < b.categoria) return -1;
    if (a.categoria > b.categoria) return 1;
    return b.stock - a.stock;
  }).forEach(function(r){
    var campoCell = r.campo;
    var aviso = '';
    if (r.campoSaldoInicial) {
      aviso = ` <span title="Saldo inicial cargado en '${r.campoSaldoInicial}' pero el rodeo está en '${r.campo}' en el catálogo. Verificar si hubo traslado registrado." style="cursor:help;color:var(--clay-text);font-size:12px;font-weight:700">⚠ SI en ${r.campoSaldoInicial}</span>`;
    }
    h += `<tr>
      <td><strong>${r.nombre}</strong></td>
      <td style="color:var(--text2)">${campoCell}${aviso}</td>
      <td><span class="pill pill-gray">${r.categoria}</span></td>
      <td class="tc"><strong style="color:var(--green-text)">${fn(r.stock)}</strong></td>
    </tr>`;
  });

  // Rodeos con stock 0 en gris
  if (ceroStock.length) {
    h += `<tr><td colspan="4" style="padding:8px 12px;background:var(--bg2);font-size:12px;color:var(--text3);font-weight:600;border-top:1px solid var(--border)">
      Rodeos sin stock a esa fecha (${ceroStock.length})
    </td></tr>`;
    ceroStock.forEach(function(r){
      h += `<tr style="opacity:.55">
        <td>${r.nombre}</td>
        <td style="color:var(--text2)">${r.campo}</td>
        <td><span class="pill pill-gray">${r.categoria}</span></td>
        <td class="tc" style="color:var(--text3)">0</td>
      </tr>`;
    });
  }

  h += '</tbody></table></div>';
  return h;
}

function calcStockHacienda_(desde, hasta, campoFiltro, mensual) {
  const rodeos = rodeosTodos().filter(function(r){ return campoFiltro ? String(r.campo_id) === String(campoFiltro) : true; });
  const movs = (S.cache.movimientos || []);
  const ventas = (S.cache.ventas || []);
  const pariciones = (S.cache.pariciones || []);
  const mortandad = (S.cache.mortandad || []);
  const destetes = (S.cache.destetes || []);

  // Categorias en orden logico
  const CATS = ['Toro', 'Vaca', 'Vaquillona', 'Vaquillona proximo servicio', 'Vaquilloncita', 'Novillito', 'Ternero', 'Ternera', 'Novillo'];

  function getCat(r) {
    const c = String(r.categoria || '').trim();
    const cLower = c.toLowerCase();
    // Las categorías "de venta" (ej: "vaca venta", "vaquillona venta") son categorías propias,
    // no deben agruparse dentro de su categoría base por matching de substring.
    if (cLower.indexOf('venta') !== -1) return c || 'Otros';
    for (var i=0; i<CATS.length; i++) {
      if (cLower.indexOf(CATS[i].toLowerCase()) !== -1) return CATS[i];
    }
    return c || 'Otros';
  }

  function getMonths(d1, d2) {
    var meses = [];
    // d1 y d2 pueden ser 'YYYY-MM-DD' o 'YYYY-MM' — tomar solo YYYY-MM
    var cur = new Date(d1.slice(0,7) + '-01T12:00:00');
    var end = new Date(d2.slice(0,7) + '-01T12:00:00');
    while (cur <= end) {
      meses.push(cur.getFullYear() + '-' + String(cur.getMonth()+1).padStart(2,'0'));
      cur.setMonth(cur.getMonth()+1);
    }
    return meses;
  }

  // Calcular stock inicial de cada rodeo (movs con fecha < desde)
  function stockInicial(rodeoId) {
    // El Saldo inicial es el punto de partida del sistema — no tiene fecha historica real.
    // Existencia inicial = suma de todos los Saldos iniciales "reales" del rodeo
    //   + altas por Parición (nacimientos) ANTERIORES a "desde" — ya son parte
    //     del stock con el que arranca el período, así que van al mismo bucket
    //   + movimientos de entrada ANTES de "desde" (excepto Saldo inicial)
    //   - movimientos de salida ANTES de "desde"
    //   - ventas/muertes/destetes antes de "desde"
    // Nota: antes acá también se sumaban los nacidos_vivos de la hoja Pariciones
    // directamente sobre el rodeo de la VACA (donde se registra la parición) —
    // eso duplicaba los terneros nacidos, porque el alta real de esas cabezas
    // ya se acredita, aparte, en el rodeo de terneros vía su propio Saldo inicial
    // (con el tag [pid:...]). Se saca esa suma de acá y se maneja más abajo,
    // atribuida al rodeo que realmente corresponde.
    var saldoBase = 0;
    movs.filter(function(m){ return m.tipo === 'Saldo inicial' && String(m.rodeo_destino_id) === String(rodeoId) && !esAltaPorParicion_(m); })
      .forEach(function(m){ saldoBase += Number(m.cantidad) || 0; });
    // v22: esAltaPorParicion_ ya valida el tipo internamente (acepta 'Saldo
    // inicial'+tag viejo o 'Nacimiento' nuevo) — se saca el chequeo de tipo
    // de acá, que antes solo miraba 'Saldo inicial' y se perdía los
    // nacimientos nuevos.
    movs.filter(function(m){ return String(m.rodeo_destino_id) === String(rodeoId) && esAltaPorParicion_(m) && m.fecha < desde; })
      .forEach(function(m){ saldoBase += Number(m.cantidad) || 0; });

    var ajuste = 0;
    // OJO — v22: acá había riesgo de doble conteo. Antes 'Nacimiento' no
    // existía como tipo propio, así que un nacimiento SIEMPRE tenía
    // tipo==='Saldo inicial' y quedaba afuera de este loop (que excluye
    // justamente ese tipo). Ahora que 'Nacimiento' es su propio tipo, sin el
    // "&& !esAltaPorParicion_(m)" de acá, un nacimiento anterior a "desde"
    // entraría ACÁ (por tener tipo !== 'Saldo inicial') Y en el bloque de
    // arriba (saldoBase) — sumándose dos veces. Se excluye explícitamente.
    movs.filter(function(m){ return m.fecha < desde && m.tipo !== 'Saldo inicial' && !esAltaPorParicion_(m); }).forEach(function(m) {
      if (String(m.rodeo_destino_id) === String(rodeoId)) ajuste += Number(m.cantidad) || 0;
      if (String(m.rodeo_origen_id) === String(rodeoId)) ajuste -= Number(m.cantidad) || 0;
    });
    ventas.filter(function(v){ return v.fecha_salida < desde && String(v.rodeo_id) === String(rodeoId); })
      .forEach(function(v){ ajuste -= Number(v.cant_animales) || 0; });
    mortandad.filter(function(m){ return m.fecha < desde && String(m.rodeo_id) === String(rodeoId) && !esMortandadPorParicion_(m); })
      .forEach(function(m){ ajuste -= Number(m.cantidad) || 0; });
    destetes.filter(function(d){ return d.fecha < desde && String(d.rodeo_id) === String(rodeoId); })
      .forEach(function(d){ ajuste -= Number(d.cantidad) || 0; });
    return Math.max(0, saldoBase + ajuste);
  }

  function movsPeriodo(rodeoId, fDesde, fHasta) {
    var compras=0, ventas_=0, nacimientos=0, muertes=0, destetar=0, traslados_e=0, traslados_s=0, ajustes=0;
    movs.filter(function(m){ return m.fecha >= fDesde && m.fecha <= fHasta; }).forEach(function(m) {
      const cant = Number(m.cantidad) || 0;
      if (m.tipo === 'Saldo inicial' || m.tipo === 'Nacimiento') {
        // Altas por Parición ocurridas DENTRO del período: se acreditan como
        // "Nacimientos" del rodeo que las recibió (el rodeo de terneros), no
        // como Saldo inicial. Las anteriores a "desde" ya se sumaron en stockInicial().
        // v22: 'Nacimiento' es su propio tipo — cae en esta misma rama junto
        // con el patrón viejo ('Saldo inicial' + tag), para no contarlo más
        // abajo como si fuera un traslado o una compra.
        if (esAltaPorParicion_(m) && String(m.rodeo_destino_id) === String(rodeoId)) nacimientos += cant;
        return;
      }
      if (String(m.rodeo_destino_id) === String(rodeoId)) {
        if (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') traslados_e += cant;
        else compras += cant;
      }
      if (String(m.rodeo_origen_id) === String(rodeoId)) {
        if (m.tipo === 'Traslado en bloque' || m.tipo === 'Traslado individual') traslados_s += cant;
        else ajustes += cant;
      }
    });
    ventas.filter(function(v){ return v.fecha_salida >= fDesde && v.fecha_salida <= fHasta && String(v.rodeo_id) === String(rodeoId); })
      .forEach(function(v){ ventas_ += Number(v.cant_animales) || 0; });
    mortandad.filter(function(m){ return m.fecha >= fDesde && m.fecha <= fHasta && String(m.rodeo_id) === String(rodeoId) && !esMortandadPorParicion_(m); })
      .forEach(function(m){ muertes += Number(m.cantidad) || 0; });
    destetes.filter(function(d){ return d.fecha >= fDesde && d.fecha <= fHasta && String(d.rodeo_id) === String(rodeoId); })
      .forEach(function(d){ destetar += Number(d.cantidad) || 0; });
    return { compras, ventas: ventas_, nacimientos, muertes, destetes: destetar, traslados_e, traslados_s, ajustes };
  }

  // Agrupar por categoria
  var result = {};
  var cats = [...new Set(rodeos.map(getCat))].sort(function(a,b){
    return CATS.indexOf(a) - CATS.indexOf(b);
  });

  var meses = mensual ? getMonths(desde, hasta) : [null];

  cats.forEach(function(cat) {
    var rodeoscat = rodeos.filter(function(r){ return getCat(r) === cat; });
    var fila = { categoria: cat, si: 0, compras:0, ventas:0, nacimientos:0, muertes:0, destetes:0, traslados_e:0, traslados_s:0, ajustes:0, sf:0 };
    if (mensual) { fila.meses = {}; meses.forEach(function(m){ fila.meses[m] = {compras:0,ventas:0,nacimientos:0,muertes:0,destetes:0,traslados_e:0,traslados_s:0}; }); }

    rodeoscat.forEach(function(r) {
      fila.si += stockInicial(r.rodeo_id);
      var mp = movsPeriodo(r.rodeo_id, desde, hasta);
      fila.compras += mp.compras; fila.ventas += mp.ventas; fila.nacimientos += mp.nacimientos;
      fila.muertes += mp.muertes; fila.destetes += mp.destetes;
      fila.traslados_e += mp.traslados_e; fila.traslados_s += mp.traslados_s; fila.ajustes += mp.ajustes;

      if (mensual) {
        meses.forEach(function(mes) {
          var fd = mes + '-01', fh = mes + '-' + new Date(mes.slice(0,4), mes.slice(5,7), 0).getDate().toString().padStart(2,'0');
          var mp2 = movsPeriodo(r.rodeo_id, fd, fh);
          fila.meses[mes].compras += mp2.compras; fila.meses[mes].ventas += mp2.ventas;
          fila.meses[mes].nacimientos += mp2.nacimientos; fila.meses[mes].muertes += mp2.muertes;
          fila.meses[mes].destetes += mp2.destetes; fila.meses[mes].traslados_e += mp2.traslados_e;
          fila.meses[mes].traslados_s += mp2.traslados_s;
        });
      }
    });
    // Nota: los nacimientos NO se suman al stock final del rodeo donde se registró
    // la parición (rodeo de la vaca) — los terneros nacidos ya se acreditan aparte,
    // vía el "Saldo inicial" que registrarParicionConTerneros() crea en el rodeo de
    // terneros. Sumarlos acá también duplicaba esas cabezas en el stock total.
    fila.sf = fila.si + fila.compras + fila.nacimientos + fila.traslados_e - fila.ventas - fila.muertes - fila.destetes - fila.traslados_s + fila.ajustes;
    result[cat] = fila;
  });
  return { filas: result, meses };
}

function buildStockHaciendaTable_(data, desde, hasta, campoLabel, mensual) {
  const { filas, meses } = data;
  const cats = Object.keys(filas);
  if (!cats.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">Sin datos para el periodo seleccionado.</div></div>';

  var thead = '<tr><th>Categoria</th><th class="tc">Exist. Inicial</th>';
  if (mensual) {
    meses.forEach(function(m){ thead += '<th class="tc" style="background:var(--green-bg)">Cierre ' + m + '</th>'; });
  } else {
    thead += '<th class="tc">Compras</th><th class="tc">Nacimientos</th><th class="tc">Trasl. entrada</th><th class="tc">Ventas</th><th class="tc">Muertes</th><th class="tc">Destetes</th><th class="tc">Trasl. salida</th><th class="tc">Ajustes</th>';
  }
  thead += '<th class="tc" style="background:var(--green-bg)">Exist. Final</th></tr>';

  var tbody = '';
  var totSI=0, totComp=0, totNac=0, totTE=0, totVta=0, totMu=0, totDe=0, totTS=0, totAj=0, totSF=0;
  cats.forEach(function(cat) {
    var f = filas[cat];
    tbody += '<tr><td><strong>' + cat + '</strong></td><td class="tc">' + fn(f.si,0) + '</td>';
    if (mensual) {
      // Calcular cierre de cada mes acumulando desde el inicio
      var stockAcum = f.si;
      meses.forEach(function(m){
        var mm = f.meses[m];
        stockAcum += mm.compras + mm.nacimientos + mm.traslados_e - mm.ventas - mm.muertes - mm.destetes - mm.traslados_s;
        tbody += '<td class="tc" style="font-weight:600;color:var(--green-text)">' + fn(stockAcum,0) + '</td>';
      });
    } else {
      tbody += '<td class="tc">' + (f.compras||'-') + '</td><td class="tc">' + (f.nacimientos||'-') + '</td><td class="tc">' + (f.traslados_e||'-') + '</td>';
      tbody += '<td class="tc" style="color:var(--clay-text)">' + (f.ventas||'-') + '</td><td class="tc" style="color:var(--clay-text)">' + (f.muertes||'-') + '</td><td class="tc" style="color:var(--clay-text)">' + (f.destetes||'-') + '</td><td class="tc" style="color:var(--clay-text)">' + (f.traslados_s||'-') + '</td><td class="tc">' + (f.ajustes||'-') + '</td>';
    }
    tbody += '<td class="tc" style="font-weight:700;color:var(--green-text)">' + fn(f.sf,0) + '</td></tr>';
    totSI+=f.si; totComp+=f.compras; totNac+=f.nacimientos; totTE+=f.traslados_e;
    totVta+=f.ventas; totMu+=f.muertes; totDe+=f.destetes; totTS+=f.traslados_s; totAj+=f.ajustes; totSF+=f.sf;
  });

  // Total row
  tbody += '<tr style="background:var(--bg2);font-weight:700"><td>TOTAL</td><td class="tc">' + fn(totSI,0) + '</td>';
  if (!mensual) {
    tbody += '<td class="tc">' + (totComp||'-') + '</td><td class="tc">' + (totNac||'-') + '</td><td class="tc">' + (totTE||'-') + '</td>';
    tbody += '<td class="tc">' + (totVta||'-') + '</td><td class="tc">' + (totMu||'-') + '</td><td class="tc">' + (totDe||'-') + '</td><td class="tc">' + (totTS||'-') + '</td><td class="tc">' + (totAj||'-') + '</td>';
  } else {
    // Total cierre por mes = suma de cierres de todas las categorias
    meses.forEach(function(mes) {
      var totalCierre = 0;
      cats.forEach(function(cat) {
        var f = filas[cat];
        var stockAcum = f.si;
        meses.slice(0, meses.indexOf(mes)+1).forEach(function(m) {
          var mm = f.meses[m];
          stockAcum += mm.compras + mm.nacimientos + mm.traslados_e - mm.ventas - mm.muertes - mm.destetes - mm.traslados_s;
        });
        totalCierre += stockAcum;
      });
      tbody += '<td class="tc" style="font-weight:700;color:var(--green-text)">' + fn(totalCierre,0) + '</td>';
    });
  }
  tbody += '<td class="tc" style="font-weight:700;color:var(--green-text)">' + fn(totSF,0) + '</td></tr>';

  var titulo = 'Stock de Hacienda — ' + (campoLabel || 'Todos los campos') + ' — ' + desde + ' al ' + hasta;
  return '<div class="section-label" style="margin-top:16px">' + titulo + '</div><div class="tw"><table class="dt"><thead>' + thead + '</thead><tbody>' + tbody + '</tbody></table></div>';
}

function exportStockHaciendaXLSX_(data, desde, hasta, campoLabel, mensual) {
  const { filas, meses } = data;
  const cats = Object.keys(filas);
  const XLSX = window.XLSX;
  if (!XLSX) { toast('SheetJS no disponible', 'err'); return; }

  var wb = XLSX.utils.book_new();
  var campos_ = (S.catalogs && S.catalogs.campos) || [];

  function makeSheet(data2, titulo) {
    var rows = [];
    // Titulo
    rows.push([titulo]);
    rows.push([]);
    // Header
    var hdr = ['Categoria', 'Exist. Inicial'];
    if (mensual) {
      meses.forEach(function(m){ hdr.push('Cierre ' + m); });
    } else {
      hdr = hdr.concat(['Compras','Nacimientos','Trasl. entrada','Ventas','Muertes','Destetes','Trasl. salida','Ajustes']);
    }
    hdr.push('Exist. Final');
    rows.push(hdr);

    var totSI=0,totSF=0;
    Object.keys(data2).forEach(function(cat) {
      var f = data2[cat];
      var row = [cat, f.si];
      if (mensual) {
        var stockAcumXlsx = f.si;
        meses.forEach(function(m){
          var mm = f.meses[m];
          stockAcumXlsx += mm.compras + mm.nacimientos + mm.traslados_e - mm.ventas - mm.muertes - mm.destetes - mm.traslados_s;
          row.push(stockAcumXlsx);
        });
      } else {
        row = row.concat([f.compras,f.nacimientos,f.traslados_e,f.ventas,f.muertes,f.destetes,f.traslados_s,f.ajustes]);
      }
      row.push(f.sf);
      rows.push(row);
      totSI+=f.si; totSF+=f.sf;
    });
    // Total
    var totRow = ['TOTAL', totSI];
    if (mensual) {
      meses.forEach(function(mes) {
        var totalCierreXlsx = 0;
        Object.keys(data2).forEach(function(cat) {
          var f2 = data2[cat];
          var sa = f2.si;
          meses.slice(0, meses.indexOf(mes)+1).forEach(function(m) {
            var mm = f2.meses && f2.meses[m];
            if (mm) sa += mm.compras + mm.nacimientos + mm.traslados_e - mm.ventas - mm.muertes - mm.destetes - mm.traslados_s;
          });
          totalCierreXlsx += sa;
        });
        totRow.push(totalCierreXlsx);
      });
    } else {
      var tComp=0,tNac=0,tTE=0,tVta=0,tMu=0,tDe=0,tTS=0,tAj=0;
      Object.keys(data2).forEach(function(cat){ var f=data2[cat]; tComp+=f.compras; tNac+=f.nacimientos; tTE+=f.traslados_e; tVta+=f.ventas; tMu+=f.muertes; tDe+=f.destetes; tTS+=f.traslados_s; tAj+=f.ajustes; });
      totRow=totRow.concat([tComp,tNac,tTE,tVta,tMu,tDe,tTS,tAj]);
    }
    totRow.push(totSF);
    rows.push(totRow);

    return XLSX.utils.aoa_to_sheet(rows);
  }

  // Hoja total
  var titulo = 'Stock Hacienda ' + (campoLabel || 'Todos') + ' ' + desde + ' al ' + hasta;
  var ws = makeSheet(filas, titulo);
  ws['!cols'] = [{wch:28},{wch:14},{wch:12},{wch:12},{wch:12},{wch:12},{wch:12},{wch:12},{wch:12},{wch:12},{wch:14}];
  XLSX.utils.book_append_sheet(wb, ws, 'Stock Hacienda');

  // Hoja por campo si es "todos"
  if (!campoLabel) {
    campos_.forEach(function(c) {
      var rodeosC = rodeosTodos().filter(function(r){ return String(r.campo_id) === String(c.campo_id); });
      if (!rodeosC.length) return;
      var dataC = calcStockHacienda_(desde, hasta, c.campo_id, mensual);
      if (!Object.keys(dataC.filas).length) return;
      var wsC = makeSheet(dataC.filas, 'Stock ' + c.nombre + ' ' + desde + ' al ' + hasta);
      XLSX.utils.book_append_sheet(wb, wsC, c.nombre.slice(0,28));
    });
  }

  xlFormatoMiles326_(wb); XLSX.writeFile(wb, 'Stock_Hacienda_' + desde + '_' + hasta + '.xlsx');
  toast('Excel descargado', 'ok');
}

function attachStockHaciendaEvents() {
  // OJO — antes esto solo cargaba estas entidades "si no las tenía todavía"
  // (S.cache[e].length chequeaba si ya había algo, no si estaba al día). Si
  // cargabas una venta o un movimiento y volvías a esta pantalla en la misma
  // sesión sin recargar la página entera, el stock podía seguir mostrando la
  // situación de ANTES de esa carga — mostrando animales que ya no estaban,
  // justo el tipo de error que puede llevar a una decisión equivocada. Ahora
  // se refrescan siempre, cada vez que se entra a esta pantalla.
  const entidades = ['movimientos', 'ventas', 'pariciones', 'mortandad', 'destetes'];
  Promise.all(entidades.map(function(e) { return loadEntity(e, true); })).then(function() {
    renderStockHaciendaActual_();
    // Re-render para mostrar el reporte si ya habia parametros
    const el = document.getElementById('sh-resultado');
    if (el && el.innerHTML) render();
  }).catch(function(){});

  function getParams() {
    return {
      desde: document.getElementById('sh-desde')?.value || '',
      hasta: document.getElementById('sh-hasta')?.value || '',
      campoId: document.getElementById('sh-campo')?.value || '',
      catFiltro: document.getElementById('sh-cat')?.value || '',
      mensual: document.getElementById('sh-mensual')?.value === 'si',
    };
  }

  function calcConFiltro_(p) {
    let data = calcStockHacienda_(p.desde, p.hasta, p.campoId, p.mensual);
    if (p.catFiltro) {
      const norm_ = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const objetivo = norm_(p.catFiltro);
      data = { ...data, filas: Object.fromEntries(Object.entries(data.filas).filter(function([k]){ return norm_(k) === objetivo; })) };
    }
    return data;
  }

  const prevBtn = document.getElementById('sh-preview');
  if (prevBtn) prevBtn.onclick = function() {
    const p = getParams();
    if (!p.desde || !p.hasta) { toast('Ingresa las fechas', 'err'); return; }
    const campos_ = (S.catalogs && S.catalogs.campos) || [];
    const campo = campos_.find(function(c){ return String(c.campo_id) === String(p.campoId); });
    const data = calcConFiltro_(p);
    const el = document.getElementById('sh-resultado');
    if (el) el.innerHTML = buildStockHaciendaTable_(data, p.desde, p.hasta, campo?.nombre || '', p.mensual);
  };

  const expBtn = document.getElementById('sh-export');
  if (expBtn) expBtn.onclick = function() {
    const p = getParams();
    if (!p.desde || !p.hasta) { toast('Ingresa las fechas', 'err'); return; }
    if (!window.XLSX) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = function() {
        const campos_ = (S.catalogs && S.catalogs.campos) || [];
        const campo = campos_.find(function(c){ return String(c.campo_id) === String(p.campoId); });
        const data = calcConFiltro_(p);
        exportStockHaciendaXLSX_(data, p.desde, p.hasta, campo?.nombre || '', p.mensual);
      };
      document.head.appendChild(s);
    } else {
      const campos_ = (S.catalogs && S.catalogs.campos) || [];
      const campo = campos_.find(function(c){ return String(c.campo_id) === String(p.campoId); });
      const data = calcConFiltro_(p);
      exportStockHaciendaXLSX_(data, p.desde, p.hasta, campo?.nombre || '', p.mensual);
    }
  };
}

function buildIA() {
  const msgs = S.iaMsgs || [];
  let h = '<div class="page-header"><div class="page-title">Analisis IA</div><div class="page-sub">Preguntale a Claude sobre tus datos ganaderos</div></div>';

  // Chat history
  h += '<div id="ia-chat" style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px;min-height:120px">';
  if (!msgs.length) {
    h += '<div style="text-align:center;padding:40px 20px;color:var(--text3);font-size:13px">' +
      '<div style="font-size:28px;margin-bottom:8px">✦</div>' +
      '<div style="font-weight:600;margin-bottom:6px">Preguntame sobre tus datos</div>' +
      '<div style="font-size:12px">Ejemplos: ¿Cual es el GDP promedio del Corral 1? / Mostrame la evolucion de peso de El Cencerro / ¿Cuanto gastamos en alimentacion este mes?</div>' +
      '</div>';
  }
  msgs.forEach(function(m) {
    if (m.role === 'user') {
      h += '<div style="display:flex;justify-content:flex-end">' +
        '<div style="background:var(--green);color:#fff;border-radius:16px 16px 4px 16px;padding:10px 16px;max-width:75%;font-size:13px">' + m.content + '</div></div>';
    } else {
      h += '<div style="display:flex;gap:10px;align-items:flex-start">' +
        '<div style="width:28px;height:28px;border-radius:50%;background:var(--green-bg);border:1px solid var(--green);display:flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0">✦</div>' +
        '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:4px 16px 16px 16px;padding:12px 16px;max-width:85%;font-size:13px;line-height:1.6" id="ia-msg-' + m.id + '">' + (m.html || m.content) + '</div></div>';
    }
  });
  h += '</div>';

  // Input
  h += '<div style="display:flex;gap:8px;align-items:flex-end;position:sticky;bottom:0;background:var(--bg);padding:12px 0">' +
    '<textarea id="ia-input" rows="2" placeholder="Preguntame algo sobre tus corrales, pesadas, consumos, ventas..." ' +
    'style="flex:1;padding:10px 14px;border:1px solid var(--border);border-radius:12px;font-size:13px;font-family:var(--sans);resize:none;background:var(--bg2);color:var(--text);line-height:1.5"></textarea>' +
    '<button id="ia-send" class="btn btn-primary" style="padding:10px 18px;border-radius:12px;height:44px">Enviar</button>' +
    '<button id="ia-clear" class="btn btn-secondary" style="padding:10px 14px;border-radius:12px;height:44px;font-size:12px">Limpiar</button>' +
    '</div>';

  return h;
}

// Limpia un SVG generado por la IA antes de inyectarlo a la página: elimina
// <script>, <foreignObject>, atributos de eventos (onload, onclick, onerror, ...)
// y URLs javascript:. Los gráficos (path, rect, circle, text, etc.) pasan intactos.
function sanitizarSvgIA_(s) {
  return String(s || '')
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script[^>]*\/?>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/(href|xlink:href)\s*=\s*(['"])\s*javascript:[^'"]*\2/gi, '$1=$2#$2');
}

function iaContexto_() {
  // Armar resumen de datos para pasarle a Claude
  const rodeos = rodeosTodos();
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const pesadas = (S.cache.pesadas || []).slice().sort((a,b) => String(a.fecha).localeCompare(String(b.fecha)));
  const consumos = (S.cache.consumos_insumos || []);
  const compras = (S.cache.compras_insumos || []);
  const ventas = (S.cache.ventas || []);
  const movimientos = (S.cache.movimientos || []);
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const rodeosEng = rodeosEngordeValidos_();

  // Calcular KPIs por corral de engorde
  const corralesData = rodeosEng.map(function(r) {
    const rid = r.rodeo_id;
    const pes = egPesadas_(rid);
    const ultima = pes.length ? pes[pes.length-1] : null;
    const gd = egGanDiaria_(rid);
    const fi = egFechaIngreso_(rid);
    const dias = fi ? Math.round((new Date() - new Date(fi)) / 86400000) : null;
    return {
      nombre: r.nombre,
      campo: campoNombre(r.campo_id),
      stock: egStock_(rid),
      kgIngreso: egKgIngreso_(rid),
      ultimaPesada: ultima ? { fecha: ultima.fecha, peso: ultima.peso_prom_kg } : null,
      gdp: gd,
      diasEnCorral: dias,
      kgGanados: egKgGanadosHastaPesada_(rid),
      costoAlim: egCostoAlim_(rid, null, null, 'ARS'),
      costoCompra: egCostoCompra_(rid, false, 'ARS'),
      ingVentas: egIngVentas_(rid, 'ARS'),
      ingCesionEnviada: egIngresoCesionEnviada_(rid, null, 'ARS').total,
    };
  });

  const ctx = {
    fecha_hoy: today(),
    campos: campos.map(function(c){ return { id: c.campo_id, nombre: c.nombre }; }),
    rodeos: rodeos.map(function(r){ return { id: r.rodeo_id, nombre: r.nombre, campo: campoNombre(r.campo_id), actividad: r.actividad }; }),
    corrales_engorde: corralesData,
    pesadas_recientes: pesadas.slice(-50).map(function(p){ return { fecha: p.fecha, rodeo: rodeoNombre(p.rodeo_id), campo: campoNombre(p.campo_id), cantidad: p.cantidad, peso_prom_kg: p.peso_prom_kg }; }),
    consumos_recientes: consumos.slice(-100).map(function(c){ const prod = productos.find(function(p){ return String(p.producto_id)===String(c.producto_id); }); return { fecha: c.fecha, producto: prod ? prod.nombre : c.producto_id, unidad: prod ? prod.unidad : '', cantidad: c.cantidad, rodeo: rodeoNombre(c.rodeo_id), campo: campoNombre(c.campo_id) }; }),
    ventas: ventas.map(function(v){ return { fecha: v.fecha_salida, rodeo: rodeoNombre(v.rodeo_id), cant_animales: v.cant_animales, kg_campo: v.peso_campo_kg, precio_kg: v.precio_pactado, importe: v.importe_liq || (v.precio_pactado * v.peso_campo_kg) }; }),
    stock_insumos: (S.stockProductos || []).map(function(p){ return { producto: p.nombre, unidad: p.unidad, stock: p.stock }; }),
  };
  return JSON.stringify(ctx, null, 1);
}

function attachIAEvents() {
  const sendBtn = document.getElementById('ia-send');
  const clearBtn = document.getElementById('ia-clear');
  const input = document.getElementById('ia-input');
  if (!S.iaMsgs) S.iaMsgs = [];

  // Enter to send
  if (input) input.onkeydown = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn && sendBtn.click(); }
  };

  if (clearBtn) clearBtn.onclick = function() {
    S.iaMsgs = [];
    render();
  };

  if (sendBtn) sendBtn.onclick = async function() {
    const txt = (input ? input.value.trim() : '');
    if (!txt) return;
    if (input) input.value = '';
    if (!S.iaMsgs) S.iaMsgs = [];

    // Add user message
    S.iaMsgs.push({ role: 'user', content: txt });
    render();

    // Scroll to bottom
    setTimeout(function() {
      const chat = document.getElementById('ia-chat');
      if (chat) chat.scrollTop = chat.scrollHeight;
    }, 100);

    // Show thinking indicator
    const thinkId = 'thinking-' + Date.now();
    S.iaMsgs.push({ role: 'assistant', id: thinkId, content: '', html: '<span style="color:var(--text3);font-size:12px">Analizando datos...</span>' });
    render();

    try {
      const contexto = iaContexto_();
      const historial = S.iaMsgs
        .filter(function(m){ return m.id !== thinkId; })
        .slice(-10)
        .map(function(m){ return { role: m.role, content: m.content || '' }; });

      // La consulta a la IA ahora viaja por el backend (acción 'ia' del Apps Script,
      // función consultarIA), que guarda la clave de Anthropic en las Propiedades del
      // script — el navegador nunca ve la clave. La llamada directa anterior a
      // api.anthropic.com no funcionaba en producción: iba sin clave (daba error 401)
      // y el navegador además la bloqueaba por CORS. El backend arma el mismo prompt
      // de sistema que se armaba acá, así que la respuesta es equivalente.
      const data = await apiCall('ia', { body: { mensajes: historial, contexto: contexto } });
      const respText = (data && data.texto) || 'Sin respuesta.';

      // Replace thinking with real response
      const idx = S.iaMsgs.findIndex(function(m){ return m.id === thinkId; });
      if (idx !== -1) {
        // Render SVG inline if present
        let html;
        if (respText.includes('<svg')) {
          // Respuesta con SVG — se renderiza, pero SANITIZADA primero: como es HTML
          // generado por un modelo e inyectado directo a la página, se le quitan
          // etiquetas <script>, atributos de eventos (onload, onclick, etc.),
          // enlaces javascript: y <foreignObject>, que podrían ejecutar código.
          html = sanitizarSvgIA_(respText);
        } else {
          // Texto plano — escapar HTML y convertir saltos de linea
          html = respText
            .replace(/&/g,'&amp;')
            .replace(/</g,'&lt;')
            .replace(/>/g,'&gt;')
            .split('\n').join('<br>');
        }
        S.iaMsgs[idx] = { role: 'assistant', id: thinkId, content: respText, html: html };
      }
      render();
      setTimeout(function() {
        const chat = document.getElementById('ia-chat');
        if (chat) chat.scrollTop = chat.scrollHeight;
      }, 100);

    } catch(err) {
      const idx = S.iaMsgs.findIndex(function(m){ return m.id === thinkId; });
      if (idx !== -1) S.iaMsgs[idx] = { role: 'assistant', id: thinkId, content: 'Error: ' + err.message, html: '<span style="color:var(--clay-text)">Error: ' + err.message + '</span>' };
      render();
    }
  };
}

function buildPesadas() {
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const primerCampo = campos[0]?.campo_id || '';
  const rodeosFiltrados = primerCampo ? rodeosTodos().filter(r => String(r.campo_id) === String(primerCampo)) : rodeosTodos();
  const todasPes = (S.cache.pesadas || []).slice().sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));

  let h = '<div class="page-header"><div class="page-title">Pesadas</div><div class="page-sub">Registrá pesadas de cualquier rodeo — Cría, Recría o Engorde</div></div>';

  // ── Alerta: corrales de Terminación donde la GPD entre las dos últimas
  // pesadas bajó respecto al intervalo anterior (eficiencia de engorde en baja).
  const alertasGpd = egCorralesGpdEnBaja_(rodeosEngordeValidos_());
  if (alertasGpd.length) {
    h += `<div class="panel" style="border:1px solid var(--red);background:var(--red-bg)">
      <div class="panel-title" style="color:var(--red-text)">⚠ Caída de eficiencia (GPD) entre pesadas — Terminación</div>
      <div style="font-size:12.5px;color:var(--red-text);margin-bottom:8px">En estos corrales la ganancia diaria de peso del último intervalo entre pesadas es <strong>menor</strong> que en el intervalo anterior:</div>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--red-text)">
        ${alertasGpd.map(a => `<li style="margin-bottom:3px"><strong>${a.nombre}</strong> (${a.campo}) — bajó a <strong>${fn(a.gpd,3)} kg/día</strong> (antes: ${fn(a.gpdAnterior,3)} kg/día) al ${fd(a.fecha)}</li>`).join('')}
      </ul>
    </div>`;
  }

  h += `<div class="panel">
    <div class="panel-title">Registrar pesada</div>
    <div class="fgrid">
      <div class="fg"><label>Campo</label>
        <select id="pes-campo" onchange="document.getElementById('pes-rodeo').innerHTML = rodeoOptionsHtml(rodeosTodos().filter(r => String(r.campo_id) === this.value))">
          ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="fg"><label>Rodeo</label>
        <select id="pes-rodeo">${rodeoOptionsHtml(rodeosFiltrados)}</select>
      </div>
      <div class="fg"><label>Fecha</label><input type="date" id="pes-fecha" value="${today()}"></div>
      <div class="fg"><label>Cantidad</label><input type="number" id="pes-cantidad" placeholder="Ej: 185" min="1"></div>
      <div class="fg"><label>Peso promedio (kg)</label><input type="number" id="pes-peso" placeholder="Ej: 380" min="0" step="0.1"></div>
      <div class="fg"><label>Observación <span class="opt">(opcional)</span></label><input type="text" id="pes-obs" placeholder="Opcional"></div>
    </div>
    <button class="btn btn-primary" id="pes-save" style="margin-top:6px">Registrar pesada</button>
  </div>`;

  // Historial filtrado por campo/rodeo
  h += `<div class="fgrid" style="margin-bottom:10px;max-width:500px">
    <div class="fg"><label>Filtrar por campo</label>
      <select id="pes-filtro-campo" onchange="window.filtrarPesadas_()">
        <option value="">Todos los campos</option>
        ${campos.map(c => `<option value="${c.campo_id}">${c.nombre}</option>`).join('')}
      </select>
    </div>
    <div class="fg"><label>Filtrar por rodeo</label>
      <select id="pes-filtro-rodeo" onchange="window.filtrarPesadas_()">
        <option value="">Todos los rodeos</option>
        ${rodeosTodos().map(r => `<option value="${r.rodeo_id}">${r.nombre}</option>`).join('')}
      </select>
    </div>
  </div>`;

  h += '<div id="pes-historial">';
  h += buildPesadasHistorial_(todasPes);
  h += '</div>';
  return h;
}

// Calcula, para una lista de pesadas a mostrar (puede venir filtrada por campo/
// rodeo), la GPD contra la pesada ANTERIOR de ese mismo rodeo — usando siempre
// el historial COMPLETO de cada rodeo (egGpdIntervalos_), nunca la lista
// filtrada, para que el intervalo sea correcto aunque la pesada anterior no
// esté visible en la tabla filtrada actual.
function buildPesadasHistorial_(pes) {
  if (!pes.length) return '<div class="empty-state"><span class="ico">◌</span><div class="msg">No hay pesadas registradas.</div></div>';
  const rodeoIds = [...new Set(pes.map(p => String(p.rodeo_id)))];
  const gpdPorPesadaId = {};
  rodeoIds.forEach(rid => {
    egGpdIntervalos_(rid).forEach(it => { gpdPorPesadaId[String(it.pesada_id)] = it; });
  });
  return buildEntityTable(pes, [
    { key: 'fecha', label: 'Fecha', render: v => fd(v) },
    { key: 'rodeo_id', label: 'Rodeo', render: v => rodeoNombre(v) },
    { key: 'campo_id', label: 'Campo', render: v => v ? campoNombre(v) : '—' },
    { key: 'cantidad', label: 'Cant.', render: v => fn(v) },
    { key: 'peso_prom_kg', label: 'Peso prom. (kg)', render: v => fn(v) },
    { key: 'pesada_id', label: 'GPD vs. pesada ant.', render: id => {
        const it = gpdPorPesadaId[String(id)];
        if (!it || it.gpd == null) return '<span style="color:var(--text3)">—</span>';
        const txt = fn(it.gpd, 3) + ' kg/día';
        if (it.bajo) return `<span style="color:var(--red-text);font-weight:700" title="Bajó respecto al intervalo anterior (${fn(it.gpdAnterior,3)} kg/día)">⚠ ${txt}</span>`;
        return `<span style="color:var(--green-text)">${txt}</span>`;
      } },
    { key: 'observacion', label: 'Obs.', render: v => v || '—' },
  ], 'pesadas', 'pesada_id');
}

function attachPesadasEvents() {
  window.filtrarPesadas_ = function() {
    const campoId = document.getElementById('pes-filtro-campo')?.value || '';
    const rodeoId = document.getElementById('pes-filtro-rodeo')?.value || '';
    let pes = (S.cache.pesadas || []).slice().sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
    if (campoId) pes = pes.filter(p => String(p.campo_id) === campoId);
    if (rodeoId) pes = pes.filter(p => String(p.rodeo_id) === rodeoId);
    const el = document.getElementById('pes-historial');
    if (el) {
      el.innerHTML = buildPesadasHistorial_(pes);
      attachTableDeleteEvents('pesadas', 'pesada_id');
    }
  };

  const save = document.getElementById('pes-save');
  if (save) save.onclick = async () => {
    const fecha = document.getElementById('pes-fecha').value;
    const rodeoId = document.getElementById('pes-rodeo').value;
    // El campo SIEMPRE se deriva del rodeo seleccionado (catálogo), nunca del select
    // de campo independiente — evita guardar una pesada con campo_id desincronizado
    // del rodeo real (mismo bug que se corrigió antes en Ventas).
    const rodeoObj = rodeosTodos().find(r => String(r.rodeo_id) === String(rodeoId));
    const campoId = rodeoObj ? rodeoObj.campo_id : document.getElementById('pes-campo').value;
    const cantidad = Number(document.getElementById('pes-cantidad').value) || 0;
    const peso = Number(document.getElementById('pes-peso').value) || 0;
    if (!fecha || !rodeoId || !cantidad || !peso) { toast('Completá todos los campos.', 'err'); return; }
    save.disabled = true;
    try {
      await apiCall('create', { body: { entity: 'pesadas', data: {
        fecha, rodeo_id: rodeoId, campo_id: campoId,
        cantidad, peso_prom_kg: peso,
        observacion: document.getElementById('pes-obs').value.trim(),
      }}});
      invalidateCache('pesadas');
      await loadEntity('pesadas', true);
      toast('Pesada registrada — ' + fn(peso) + ' kg prom.', 'ok');
      render();
    } catch(err) { toast(err.message, 'err'); } finally { save.disabled = false; }
  };
  attachTableDeleteEvents('pesadas', 'pesada_id');
}
