
// ══════════════════════════════════════════════════════════════════════
// v276 -- TRATAMIENTOS (medicamentos) de Fielddata
// ══════════════════════════════════════════════════════════════════════
// Cada tratamiento (fecha + tratamiento + nota, que en Fielddata se repite en
// una fila por cada categoría tratada) es UN evento. Los productos salen de la
// columna Producto y de la nota (Crist, 08/11/2026: "los productos son los de
// la nota"); la cantidad es frascos × contenido del frasco: los frascos se
// leen de la nota y se pueden corregir; el contenido se recuerda por producto.
// - Se reparte entre los rodeos tratados según la cantidad de animales. Los
//   terneros van al rodeo de la madre (Cría). Los rodeos se confirman con las
//   mismas equivalencias que hacienda.
// - Rumex y calostro tienen su propio rubro; pintura, jeringas, agujas,
//   gomitas, pinza y caravanas van por factura (gastos veterinarios): no se importan.
// - Si no hay stock del producto, se graba antes una compra SIN PRECIO
//   (queda "⚠ Falta precio" hasta cargar la factura).
// - Todo va a la línea Veterinaria del margen (productos categoría Veterinaria).
const FD_TRAT_DICC_ = [
  { k: 'baytril max', nombre: 'Baytril Max', re: /\bbayt\w*/, unidad: 'cc', cont: 100 },
  { k: 'ketoxilen', nombre: 'Ketoxilen', re: /\bketox\w*/, unidad: 'cc', cont: 250 },
  { k: 'sulfaprim', nombre: 'Sulfaprim', re: /\bsulfapr\w*/, unidad: 'cc', cont: 0 },
  { k: 'suplenut', nombre: 'Suplenut', re: /\bsupl[aeiou]n\w*|\bsuplent\w*/, unidad: 'cc', cont: 500 },
  { k: 'vedevax', nombre: 'Vedevax Block', re: /\bvedev\w*/, unidad: 'dosis', cont: 0 },
  { k: 'ecegon', nombre: 'Ecegon', re: /\becego\w*/, unidad: 'cc', cont: 0 },
  { k: 'pack reproductivo', nombre: 'Pack reproductivo', re: /n?packs?\b/, col: /pack|dispositivo/, unidad: 'pack', cont: 1 },
  { k: 'rotatec j5', nombre: 'Rotatec J5', re: /\brotat\w*/, unidad: 'dosis', cont: 40 },
  { k: 'carbunclo', nombre: 'Carbunclo', re: /\bcarbun\w*/, unidad: 'dosis', cont: 60 },
  { k: 'tuberculina', nombre: 'Tuberculina', re: /\btuberc\w*|\btuverc\w*/, unidad: 'dosis', cont: 100 },
  { k: 'bioabortogen', nombre: 'Bioabortogen H', re: /\bbi?o?abort\w*/, unidad: 'dosis', cont: 50 },
  { k: 'bioclostrigen j5', nombre: 'Bioclostrigen J5', re: /\bb\w{0,2}clost\w*/, unidad: 'dosis', cont: 60 },
  { k: 'arrasa', nombre: 'Arrasa (piojicida)', re: /\barras\w*/, unidad: 'cc', cont: 5000 },
  { k: 'axilur', nombre: 'Axilur (ricobendazol)', re: /\baxilu\w*/, unidad: 'cc', cont: 0 },
  { k: 'adevet', nombre: 'Adevet (ricobendazol)', re: /\badevet\w*/, unidad: 'cc', cont: 0 },
  { k: 'tilo plus', nombre: 'Tilo Plus', re: /\btilo\b|\btilmic\w*/, unidad: 'cc', cont: 0 },
  { k: 'galmetrin', nombre: 'Galmetrin aerosol', re: /\bgalmetr\w*/, unidad: 'unidad', cont: 1 },
  { k: 'bagomectina', nombre: 'Bagomectina Star', re: /\bbagomec\w*/, unidad: 'cc', cont: 0 },
  { k: 'energo mag', nombre: 'Energo Mag', re: /\benergo\w*/, unidad: 'cc', cont: 0 },
  { k: 'flunixin', nombre: 'Flunixin (antiinflamatorio)', re: /\bfl[aeiou]nix\w*|\bantiinflam\w*/, unidad: 'cc', cont: 0 },
  { k: 'rehidratante', nombre: 'Rehidratante', re: /\brehi\w*rat\w*/, unidad: 'unidad', cont: 1 },
  // No se importan (otro rubro o van por factura como gastos veterinarios)
  { k: 'rumex', re: /\brumex\w*|\bromex\w*/, excluir: 'Rumex (tiene su propio rubro)' },
  { k: 'calostro', re: /\bcalostr\w*/, excluir: 'Calostro (tiene su propio rubro)' },
  { k: 'pintura', re: /\bpintur\w*|\bceloteste?\w*/, excluir: 'Pintura / celo test (va por factura)' },
  { k: 'jeringas', re: /\bjering\w*/, excluir: 'Jeringas (van por factura)' },
  { k: 'agujas', re: /\baguja\w*/, excluir: 'Agujas (van por factura)' },
  { k: 'gomitas', re: /\bgomit\w*|\bgomas?\b|\banillos?\b/, excluir: 'Gomitas / anillos (van por factura)' },
  { k: 'pinza', re: /\bpinza\w*/, excluir: 'Pinza (va por factura)' },
  { k: 'caravanas', re: /\bcaravan\w*/, excluir: 'Caravanas (van por factura)' },
];
const FD_TRAT_UNIDADES_ = ['cc', 'dosis', 'unidad', 'pack'];
function fdTratDicc_(k) { return FD_TRAT_DICC_.find(d => d.k === k) || null; }
function fdTratUnidadFija_(u) { return u === 'unidad' || u === 'pack'; }
// Texto de la nota preparado para leer cantidades: minúsculas, sin acentos,
// "2,5" -> "2.5", "1/2" -> "0.5", "un/una" -> "1", "medio" -> "0.5".
function fdTratTexto_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(?<![\d.\/])([1-3])\/([2-4])(?![\d\/])/g, (m, a, b) => ' ' + String(Math.round(Number(a) / Number(b) * 100) / 100))
    .replace(/\b(un|una|uno)\b/g, '1').replace(/\bmedi[oa]\b/g, '0.5').replace(/\bdos\b/g, '2').replace(/\btres\b/g, '3').replace(/\bcuatro\b/g, '4').replace(/\bcinco\b/g, '5')
    .replace(/\s+/g, ' ');
}
// Tramos de la nota ("," que no es decimal, ".", ";", " y ", saltos de línea).
// Los tramos de lectura de tuberculina / resultados no cuentan como aplicación.
function fdTratTramos_(nota) {
  return fdTratTexto_(nota).split(/[;\n]|\.(?!\d)|,(?!\d)|\sy\s/).map(t => t.trim()).filter(Boolean)
    .map(t => ({ t, lectura: /\blect\w*|\blec\b|resultado|dio todo|negativ|positiv/.test(t) }));
}
const FD_TRAT_NUM_ = '(\\d+(?:\\.\\d+)?)';
// Frascos (o bidones, latas, packs) de un producto según la nota.
function fdTratLeerCantidad_(tramos, dic, otrosRe) {
  const reCant = new RegExp(FD_TRAT_NUM_ + '\\s*(?:frascos?|fcos?|frscos?|f\\b|bid[oa]n(?:es)?|bidos|latas?|n?\\s*packs?|sobres?|aerosol(?:es)?|unidades|u\\b)', 'g');
  const reCont = new RegExp('(?:\\bx|\\bs|\\bde)\\s*' + FD_TRAT_NUM_ + '\\s*\\.?\\s*(cc|ml|lts?|litros?|l|ds?|dosis)\\b');
  const leerCont = t => { const m = reCont.exec(t); if (!m) return null; const v = Number(m[1]), u = m[2]; return /^(cc|ml)$/.test(u) ? { v, u: 'cc' } : /^(l|lts?|litros?)$/.test(u) ? { v: v * 1000, u: 'cc' } : { v, u: 'dosis' }; };
  let encontrado = false, primeraCont = null;
  for (let i = 0; i < tramos.length; i++) {
    const tr = tramos[i];
    if (tr.lectura) continue;
    const m = dic.re.exec(tr.t);
    if (!m) continue;
    encontrado = true;
    const pos = m.index;
    // "2 rehidratantes", "3 pinturas": el número va pegado al nombre
    const antes = tr.t.slice(0, pos).match(new RegExp(FD_TRAT_NUM_ + '\\s*(?:frascos?\\s*(?:de\\s*)?)?$'));
    const cants = [...tr.t.matchAll(reCant)].map(x => ({ v: Number(x[1]), pos: x.index }));
    let v = null;
    const desp = cants.find(c => c.pos > pos && !otrosRe.some(re => re.test(tr.t.slice(pos + m[0].length, c.pos))));
    if (antes) v = Number(antes[1]);
    else if (desp) v = desp.v;
    else if (cants.length) v = cants[cants.length - 1].v;
    let cont = leerCont(tr.t.slice(pos));
    // "se aplico suplenut" + "se uso 3 frascos": el número está en el tramo siguiente
    for (let j = i + 1; v === null && j <= i + 2 && tramos[j] && !tramos[j].lectura && !otrosRe.some(re => re.test(tramos[j].t)); j++) {
      const c2 = [...tramos[j].t.matchAll(reCant)];
      if (c2.length) { v = Number(c2[0][1]); cont = cont || leerCont(tramos[j].t); }
    }
    // "se uso 5 frascos de antib." + "Ketoxilen": el número está al final del tramo anterior
    if (v === null && pos < 3 && tramos[i - 1] && !otrosRe.some(re => re.test(tramos[i - 1].t))) {
      const mp = new RegExp(FD_TRAT_NUM_ + '\\s*(?:frascos?|f)\\s*(?:de\\s*)?(?:\\w+\\s*){0,2}$').exec(tramos[i - 1].t);
      if (mp) v = Number(mp[1]);
    }
    if (v !== null) return { encontrado: true, frascos: v, cont };
    primeraCont = primeraCont || cont;
  }
  return { encontrado, frascos: null, cont: primeraCont };
}
// v302 -- Cantidad USADA directa en la nota ("se usaron 780 cc", "120 dosis",
// "1,5 lts"), distinta del contenido del frasco ("frasco x 500 cc"). Primero
// en el tramo del producto; si el evento tiene un solo producto, en cualquier tramo.
function fdTratLeerUsado_(tramos, dic, otrosRe, unicoProducto) {
  const re = new RegExp('(?<!\\bx\\s*|\\bde\\s*|\\bs\\s*|\\bx|[\\d.])' + FD_TRAT_NUM_ + '\\s*(cc|ml|lts?|litros?|dosis|ds)\\b(?!\\s*(?:por|x|c\\/u|cada|\\/)\\s*(?:animal|cab|vaca|ternero|ani|u\\b))', 'g');
  const leer = t => { const m = [...t.matchAll(re)]; if (!m.length) return null; const x = m[0]; const v = Number(x[1]), u = x[2];
    return /^(cc|ml)$/.test(u) ? { v, u: 'cc' } : /^(l|lts?|litros?)$/.test(u) ? { v: v * 1000, u: 'cc' } : { v, u: 'dosis' }; };
  for (let i = 0; i < tramos.length; i++) {
    const tr = tramos[i]; if (tr.lectura) continue;
    const m = dic.re.exec(tr.t); if (!m) continue;
    const r = leer(tr.t.slice(m.index)) || (tramos[i + 1] && !tramos[i + 1].lectura && !otrosRe.some(x => x.test(tramos[i + 1].t)) ? leer(tramos[i + 1].t) : null);
    if (r) return r;
  }
  if (unicoProducto) for (const tr of tramos) { if (tr.lectura || otrosRe.some(x => x.test(tr.t))) continue; const r = leer(tr.t); if (r) return r; }
  return null;
}
// Productos de un evento: los de la columna Producto + los de la nota.
function fdTratProductosEvento_(ev) {
  const lineas = {}, excluidos = new Set(), desconocidos = {};
  const deCol = [];
  String(ev.producto || '').split(/,|\//).forEach(tok => {
    const dosis = /\((\d+(?:\.\d+)?)\s*(cc|ml|none)?\)/i.exec(tok);
    const limpio = tok.replace(/\([^)]*\)/g, ' ').replace(/\bnone\b/ig, ' ').trim();
    const n = fdTratTexto_(limpio).trim();
    if (!n || n.length < 3) return;
    const dic = FD_TRAT_DICC_.find(d => (d.col || d.re).test(n) || d.re.test(n));
    if (!dic) { desconocidos['col:' + fdNorm_(limpio)] = limpio; return; }
    if (dic.excluir) { excluidos.add(dic.excluir); return; }
    deCol.push(dic.k);
    if (!lineas[dic.k] && dosis && dosis[2] && !/none/i.test(dosis[2])) lineas[dic.k] = { dosisAnimal: Number(dosis[1]) };
    lineas[dic.k] = lineas[dic.k] || {};
  });
  const tramos = fdTratTramos_(ev.nota);
  FD_TRAT_DICC_.forEach(d => {
    if (!tramos.some(t => !t.lectura && d.re.test(t.t))) return;
    if (d.excluir) { excluidos.add(d.excluir); return; }
    lineas[d.k] = lineas[d.k] || {};
  });
  const otrosRe = k => FD_TRAT_DICC_.filter(d => d.k !== k).map(d => d.re);
  const esLectura = /\blect\w*|\blec\b|resultado/.test(fdTratTexto_(ev.tratamiento));
  Object.keys(lineas).forEach(k => {
    const r = fdTratLeerCantidad_(tramos, fdTratDicc_(k), otrosRe(k));
    lineas[k].frascos = r.frascos; lineas[k].cont = r.cont; lineas[k].enNota = r.encontrado;
    lineas[k].usado = fdTratLeerUsado_(tramos, fdTratDicc_(k), otrosRe(k), Object.keys(lineas).length === 1); // v302
    // Lectura de tuberculina: la tuberculina se aplicó días antes (no se vuelve a contar)
    if (esLectura && !r.encontrado && k === 'tuberculina') delete lineas[k];
  });
  // Producto de la columna que la nota no nombra + un tramo "se usó 1 frasco" sin producto
  const sinNombre = tramos.filter(t => !t.lectura && !FD_TRAT_DICC_.some(d => d.re.test(t.t)))
    .map(t => new RegExp(FD_TRAT_NUM_ + '\\s*(?:frascos?|f\\b|bid[oa]n(?:es)?)').exec(t.t)).filter(Boolean);
  const huerf = Object.keys(lineas).filter(k => lineas[k].frascos == null && !lineas[k].enNota);
  if (huerf.length === 1 && sinNombre.length === 1) lineas[huerf[0]].frascos = Number(sinNombre[0][1]);
  Object.keys(desconocidos).forEach(k => { lineas[k] = { raw: desconocidos[k], frascos: null, cont: null }; });
  return { lineas, excluidos: [...excluidos] };
}
function fdTratClaveTexto_(k) {
  if (k.indexOf('col:') === 0) return k.slice(4);
  if (k.indexOf('pid:') === 0) { const p = ((S.catalogs && S.catalogs.productos) || []).find(x => String(x.producto_id) === k.slice(4)); return p ? p.nombre : k; }
  const d = fdTratDicc_(k); return d ? d.nombre : k;
}
function fdTratProducto_(id) { return ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(id)) || null; }

function fdAnalizarTrat_() {
  const st = S.fd;
  st.error = '';
  st.desde = fdCorte_('tratamientos');
  st.tratOpts = st.tratOpts || {};
  st.tratExtra = st.tratExtra || {};
  st.tratProd = st.tratProd || {};
  const desde = st.desde;
  const productos = (S.catalogs && S.catalogs.productos) || [];
  const huellaEstado = {};
  (S.cache.fielddata_importados || []).forEach(h => { huellaEstado[String(h.huella)] = h; });
  const eqs = S.cache.fielddata_equivalencias || [];
  const equivG = {};
  eqs.filter(e => e.tipo === 'hac_rodeo').forEach(e => { equivG['hac|' + e.campo_id + '|' + e.texto] = String(e.destino_id); });
  const prodG = {}, envG = {};
  eqs.filter(e => e.tipo === 'trat_producto').forEach(e => { prodG[String(e.texto)] = String(e.destino_id); });
  eqs.filter(e => e.tipo === 'trat_envase').forEach(e => { envG[String(e.texto)] = Number(e.destino_id) || 0; });
  const ccdG = {}; // v302 -- cc por dosis de cada producto (se pregunta una sola vez)
  eqs.filter(e => e.tipo === 'trat_ccdosis').forEach(e => { ccdG[String(e.texto)] = Number(e.destino_id) || 0; });

  // 1. Eventos
  const eventos = [];
  st.archivos.forEach(a => {
    if (!a.campo_id) return;
    const grupos = {};
    a.filas.filter(f => f.formato === 'tratamientos' && f.fecha && f.fecha >= desde).forEach(f => {
      const k = [f.fecha, fdNorm_(f.tratamiento), fdNorm_(f.nota), fdNorm_(f.producto)].join('|');
      (grupos[k] = grupos[k] || []).push(f);
    });
    const ocurr = {};
    Object.keys(grupos).forEach(k => {
      const filas = grupos[k], f0 = filas[0];
      const base = ['fdt', a.campo_id, f0.fecha, fdNorm_(f0.tratamiento), fdNorm_(f0.producto), fdNorm_(f0.nota).slice(0, 120)].join('|');
      ocurr[base] = (ocurr[base] || 0) + 1;
      const ev = { huella: base + '|' + ocurr[base], campo_id: String(a.campo_id), fecha: f0.fecha, tratamiento: f0.tratamiento, producto: f0.producto, nota: f0.nota, filas };
      // Rodeos del evento (con su cantidad de animales)
      const partes = {};
      filas.forEach(f => {
        const key = fdHacKey_(a.campo_id, f);
        fdHacEquivAsegurar_(st, equivG, a.campo_id, f, key);
        partes[key] = partes[key] || { equivKey: key, cab: 0, cats: [] };
        partes[key].cab += Number(f.cabezas) || 0;
        partes[key].cats.push((Number(f.cabezas) || '?') + ' ' + (f.catAnimal || '—'));
      });
      ev.partes = Object.values(partes);
      ev.cab = ev.partes.reduce((s, p) => s + p.cab, 0);
      eventos.push(ev);
    });
  });

  // 2. Líneas (evento × producto)
  const items = [];
  const prodKeyUsados = {};
  eventos.forEach(ev => {
    const det = fdTratProductosEvento_(ev);
    // Agregados a mano: 'k:<clave del diccionario>' o 'pid:<producto del sistema>'
    (st.tratExtra[ev.huella] || []).forEach(x => {
      if (x.indexOf('k:') === 0) {
        const k = x.slice(2);
        if (!det.lineas[k]) { const r = fdTratLeerCantidad_(fdTratTramos_(ev.nota), fdTratDicc_(k), FD_TRAT_DICC_.filter(d => d.k !== k).map(d => d.re)); det.lineas[k] = { manual: true, frascos: r.frascos, cont: r.cont }; }
      } else if (!det.lineas[x]) det.lineas[x] = { manual: true, frascos: null, cont: null };
    });
    const keys = Object.keys(det.lineas);
    if (!keys.length) {
      const it = { clase: 'trat_evento', ev, id: ev.huella, huellas: [ev.huella], fecha: ev.fecha, campo_id: ev.campo_id, nota: ev.nota, excluidos: det.excluidos };
      const h = huellaEstado[ev.huella];
      if (h) { it.estado = h.estado === 'descartado' ? 'descartado' : 'ya_cargado'; it.motivo = h.estado === 'descartado' ? 'Descartado.' : 'Ya estaba en el sistema.'; it.conHuella = true; }
      else if (det.excluidos.length) { it.estado = 'no_aplica'; it.motivo = 'No hay medicamentos para importar: ' + det.excluidos.join(', ') + '.'; }
      else { it.estado = 'revisar'; it.motivo = 'No encuentro productos en la nota. Si se usó algo, agregalo; si no (IATF, raspaje, inseminación), descartalo.'; }
      items.push(it);
      return;
    }
    keys.forEach(k => {
      const l = det.lineas[k];
      const id = ev.huella + '|' + k;
      const it = { clase: 'trat', ev, id, huellas: [id], fecha: ev.fecha, campo_id: ev.campo_id, nota: ev.nota, prodKey: k, linea: l, excluidos: det.excluidos };
      // Producto del sistema
      if (k.indexOf('pid:') === 0) it.prodId = k.slice(4);
      else {
        if (!st.tratProd[k]) {
          const g = prodG[k];
          if (g) st.tratProd[k] = { producto_id: g, origen: 'guardado', confirmado: true };
          else {
            const d = fdTratDicc_(k);
            const n = fdNorm_(d ? d.nombre : l.raw || k);
            const cand = productos.filter(p => d ? (d.re.test(fdTratTexto_(p.nombre)) || (d.col && d.col.test(fdTratTexto_(p.nombre)))) : fdNorm_(p.nombre) === n);
            st.tratProd[k] = { producto_id: cand.length === 1 ? String(cand[0].producto_id) : '', origen: 'sugerido', confirmado: false };
          }
        }
        const tp = st.tratProd[k];
        it.prodId = tp.producto_id && tp.confirmado ? tp.producto_id : '';
        (prodKeyUsados[k] = prodKeyUsados[k] || []).push(it);
      }
      items.push(it);
    });
  });
  st.tratProdUsados = prodKeyUsados;

  // 3. Estado de cada línea
  const consSis = S.cache.consumos_insumos || [];
  const usadosC = new Set();
  Object.values(huellaEstado).forEach(h => { if (String(h.huella).indexOf('fdt|') === 0 && h.registro_id) String(h.registro_id).split(',').forEach(x => usadosC.add(x)); });
  items.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  const porCruzar = [];
  items.filter(it => it.clase === 'trat').forEach(it => {
    const l = it.linea, ev = it.ev;
    const h = huellaEstado[it.id];
    const hParts = ev.partes.map((p, i) => huellaEstado[it.id + '#' + i]);
    if (h || hParts.every(Boolean)) {
      const hh = h || hParts[0];
      it.estado = hh.estado === 'grabado' ? 'importado' : (hh.estado === 'ya_cargado' ? 'ya_cargado' : 'descartado');
      it.motivo = hh.estado === 'grabado' ? 'Grabado por el importador.' : (hh.estado === 'ya_cargado' ? 'Ya estaba en el sistema.' : 'Descartado.');
      it.conHuella = true;
      return;
    }
    it.partesHechas = hParts.map(Boolean);
    if (it.prodKey.indexOf('pid:') !== 0 && st.tratProd[it.prodKey] && st.tratProd[it.prodKey].producto_id === '__no') { it.estado = 'no_aplica'; it.motivo = '"' + fdTratClaveTexto_(it.prodKey) + '" no es un insumo (marcado en Productos).'; return; }
    const prod = it.prodId ? fdTratProducto_(it.prodId) : null;
    const o = st.tratOpts[it.id] || (st.tratOpts[it.id] = {});
    const d = fdTratDicc_(it.prodKey);
    it.unidad = prod ? String(prod.unidad || '').toLowerCase() : (d ? d.unidad : '');
    const fija = fdTratUnidadFija_(it.unidad);
    if (o.frascos === undefined) o.frascos = l.frascos != null ? l.frascos : '';
    if (o.contenido === undefined || (fija && !o.contenido)) {
      const cNota = l.cont && (!it.unidad || l.cont.u === it.unidad || (l.cont.u === 'cc' && it.unidad === 'ml')) ? l.cont.v : 0;
      o.contenido = fija ? 1 : (cNota || (prod && envG[String(prod.producto_id)]) || (d && d.cont) || '');
      o.contOrigen = fija ? '' : cNota ? 'nota' : (prod && envG[String(prod.producto_id)]) ? 'último usado' : (d && d.cont) ? 'habitual' : '';
    }
    // v302 -- Si la nota trae lo USADO (cc o dosis), manda eso; los frascos quedan de referencia.
    if (o.usado === undefined) { o.usado = l.usado ? l.usado.v : ''; o.usadoU = l.usado ? l.usado.u : ''; }
    if (o.ccDosis === undefined || (!Number(o.ccDosis) && prod && st.ccDosisNuevo && st.ccDosisNuevo[prod.producto_id])) o.ccDosis = (prod && ((st.ccDosisNuevo || {})[prod.producto_id] || ccdG[String(prod.producto_id)])) || '';
    const uProd = it.unidad === 'ml' ? 'cc' : it.unidad;
    const usado = Number(o.usado) || 0, ccDosis = Number(o.ccDosis) || 0;
    it.directo = usado > 0 && !fija && (uProd === 'cc' || uProd === 'dosis');
    it.faltaCcDosis = it.directo && o.usadoU !== uProd && !ccDosis;
    let frascos = Number(o.frascos) || 0, cont = Number(o.contenido) || 0;
    if (it.directo) {
      it.cantidad = o.usadoU === uProd ? usado : !ccDosis ? 0 : o.usadoU === 'cc' ? usado / ccDosis : usado * ccDosis;
      it.cantidad = Math.round(it.cantidad * 100) / 100;
      if (cont) frascos = Math.round(it.cantidad / cont * 100) / 100;
      cont = cont || 1; frascos = frascos || 1;
    } else it.cantidad = Math.round(frascos * cont * 100) / 100;
    it.dosisHint = l.dosisAnimal && ev.cab ? l.dosisAnimal * ev.cab : 0;
    // v302 -- control contra la cantidad de animales: avisa si la dosis por animal es rara
    it.porAnimal = ev.cab && it.cantidad ? it.cantidad / ev.cab : 0;
    it.alertaDosis = '';
    if (it.porAnimal && uProd === 'dosis' && (it.porAnimal > 1.5 || it.porAnimal < 0.5)) it.alertaDosis = 'Da ' + fn(it.porAnimal, 2) + ' dosis por animal (' + fn(ev.cab) + ' animales): revisá la cantidad.';
    else if (it.porAnimal && it.dosisHint && (it.cantidad > it.dosisHint * 1.5 || it.cantidad < it.dosisHint * 0.5)) it.alertaDosis = 'Da ' + fn(it.porAnimal, 1) + ' ' + uProd + ' por animal y la dosis indicada es ' + fn(l.dosisAnimal, 1) + ': revisá la cantidad.';
    // Reparto entre rodeos
    const pesos = ev.partes.map(p => p.cab);
    const tot = pesos.reduce((s, x) => s + x, 0);
    let acum = 0;
    // Un consumo por rodeo (si dos categorías van al mismo rodeo, se juntan; la huella lleva las dos)
    const grupos = {};
    ev.partes.forEach((p, i) => {
      const e = st.equiv[p.equivKey];
      const conf = !!(e && e.confirmado && e.rodeo_id);
      const gk = conf ? 'r:' + e.rodeo_id : 'k:' + p.equivKey;
      const g = grupos[gk] || (grupos[gk] = { idxs: [], equivKey: p.equivKey, rodeo_id: e && e.rodeo_id ? String(e.rodeo_id) : '', confirmado: conf, peso: 0, cats: [] });
      g.idxs.push(i); g.peso += tot ? pesos[i] / tot : 1 / ev.partes.length; g.cats = g.cats.concat(p.cats);
    });
    const gl = Object.values(grupos);
    it.reparto = gl.map((g, j) => {
      const q = j === gl.length - 1 ? Math.round((it.cantidad - acum) * 100) / 100 : Math.round(it.cantidad * g.peso * 100) / 100;
      acum += q;
      return Object.assign(g, { i: g.idxs[0], cantidad: q, hecho: g.idxs.every(x => it.partesHechas[x]) });
    });
    let falta = '';
    if (!prod) falta = it.prodKey.indexOf('pid:') === 0 ? 'El producto ya no está en el catálogo.' : 'Falta elegir o crear el producto "' + fdTratClaveTexto_(it.prodKey) + '" (panel Productos).';
    else if (it.faltaCcDosis) falta = 'La nota dice ' + fn(usado) + ' ' + o.usadoU + ' y el producto va en ' + uProd + ': cargá cuántos cc tiene cada dosis (se pregunta una sola vez).';
    else if (!frascos) falta = 'Cargá cuántos frascos' + (fija ? '' : ' (o bidones)') + ' se usaron' + (it.dosisHint ? ' (según la dosis serían ' + fn(it.dosisHint) + ' ' + it.unidad + ')' : '') + '.';
    else if (!cont) falta = 'Cargá el contenido de cada frasco (' + (it.unidad || 'cc') + ').';
    else if (it.reparto.some(p => !p.confirmado)) falta = 'Falta confirmar el rodeo (panel 2).';
    if (!campanaDeFecha_(it.fecha)) { it.estado = 'revisar'; it.motivo = 'La fecha no cae en ninguna campaña del catálogo.'; return; }
    it.faltaTxt = falta;
    if (prod) { porCruzar.push(it); return; }
    fdTratEstadoFinal_(it, prod, frascos, cont, fija);
  });
  // ¿Ya cargado? Consumos del sistema del mismo producto y campo: primero misma
  // fecha y cantidad (Ya cargado); después hasta 3 días (¿Ya cargado?).
  const descC = (c, prod) => fd(c.fecha) + ' ' + fn(Number(c.cantidad) || 0, 1) + ' ' + (prod.unidad || '') + ' en ' + fdRodeoNombre_(c.rodeo_id);
  porCruzar.forEach(it => {
    const prod = fdTratProducto_(it.prodId);
    const mismos = consSis.filter(c => !usadosC.has(String(c.consumo_id)) && String(c.producto_id) === String(prod.producto_id) && String(c.campo_id) === it.campo_id && c.fecha === it.fecha);
    if (mismos.length && Math.abs(mismos.reduce((s, c) => s + (Number(c.cantidad) || 0), 0) - it.cantidad) < 0.01) {
      mismos.forEach(c => usadosC.add(String(c.consumo_id)));
      it.registroId = mismos.map(c => c.consumo_id).join(','); it.entidad = 'consumos_insumos';
      it.estado = 'ya_cargado'; it.motivo = 'En el sistema: ' + mismos.map(c => descC(c, prod)).join('; ') + '.';
    }
  });
  porCruzar.filter(it => !it.estado).forEach(it => {
    const prod = fdTratProducto_(it.prodId);
    const cerca = consSis.filter(c => !usadosC.has(String(c.consumo_id)) && String(c.producto_id) === String(prod.producto_id) && String(c.campo_id) === it.campo_id && Math.abs(fdDias_(c.fecha, it.fecha)) <= FD_TOLERANCIA_DIAS_CASI_IGUAL_);
    if (!cerca.length) { fdTratEstadoFinal_(it, prod); return; }
    cerca.forEach(c => usadosC.add(String(c.consumo_id)));
    it.registroId = cerca.map(c => c.consumo_id).join(','); it.entidad = 'consumos_insumos';
    it.estado = 'posible_dup'; it.grabable = !it.faltaTxt;
    it.motivo = '¿Ya cargado? En el sistema: ' + cerca.map(c => descC(c, prod)).join('; ') + '.' + (it.faltaTxt ? ' ' + it.faltaTxt : '');
  });
  function fdTratEstadoFinal_(it, prod) {
    const o = st.tratOpts[it.id] || {};
    const frascos = Number(o.frascos) || 0, cont = Number(o.contenido) || 0, fija = fdTratUnidadFija_(it.unidad);
    if (it.faltaTxt) { it.estado = 'pendiente'; it.motivo = it.faltaTxt; return; }
    it.estado = 'nuevo';
    it.motivo = (it.alertaDosis ? '⚠ ' + it.alertaDosis + ' ' : '') + 'Se graba: ' + (it.directo ? 'usado según la nota' : fn(frascos, 2) + (fija ? ' ' + it.unidad : ' × ' + fn(cont) + ' ' + it.unidad)) + ' = ' + fn(it.cantidad, 2) + ' ' + it.unidad + ' de ' + prod.nombre
      + (it.reparto.length > 1 ? ', repartido: ' + it.reparto.map(p => fdRodeoNombre_(p.rodeo_id) + ' ' + fn(p.cantidad, 1)).join(' · ') : ' en ' + fdRodeoNombre_(it.reparto[0].rodeo_id)) + '.'
      + (it.reparto.some(p => p.hecho) ? ' (Parte ya grabada antes: se graba solo lo que falta.)' : '');
  }
  items.filter(it => it.clase === 'trat' && it.estado === 'nuevo').forEach(it => fdMarcarFechaVieja_(it, 'tratamientos')); // v350
  const prevSel = st.sel || {};
  st.sel = {};
  items.forEach(it => {
    if (it.estado === 'nuevo') st.sel[it.id] = prevSel[it.id] !== undefined ? prevSel[it.id] : true;
    else if (prevSel[it.id] && ['pendiente', 'revisar', 'posible_dup'].includes(it.estado)) st.sel[it.id] = true;
  });
  st.items = items;
}

// v292 -- Asociaciones de Tratamientos (productos, rodeos y contenido del
// frasco escrito a mano) que todavía no están guardadas. Antes se guardaban
// solo al grabar algún tratamiento: si se recargaba la página, se perdían.
function fdTratEquivPendientes_() {
  const st = S.fd; const eq = [];
  if (!st || !st.items) return eq;
  Object.keys(st.tratProd || {}).forEach(k => { const e = st.tratProd[k]; if (e.confirmado && e.producto_id && e.origen !== 'guardado') eq.push({ tipo: 'trat_producto', campo_id: '', texto: k, destino_id: e.producto_id }); });
  const env = {};
  st.items.filter(it => it.clase === 'trat' && it.prodId).forEach(it => { const o = (st.tratOpts || {})[it.id] || {}; if (o.contOrigen === 'a mano' && !fdTratUnidadFija_(it.unidad) && Number(o.contenido) > 0) env[it.prodId] = String(Number(o.contenido)); });
  Object.keys(env).forEach(pid => eq.push({ tipo: 'trat_envase', campo_id: '', texto: pid, destino_id: env[pid] }));
  const rodKeys = new Set();
  st.items.filter(it => it.clase === 'trat').forEach(it => it.ev.partes.forEach(p => rodKeys.add(p.equivKey)));
  rodKeys.forEach(k => { const e = st.equiv[k]; if (e && e.hac && e.confirmado && e.rodeo_id && e.origen !== 'guardado') eq.push({ tipo: 'hac_rodeo', campo_id: e.campo_id, texto: e.texto, destino_id: e.rodeo_id }); });
  return eq;
}
async function fdTratGuardarEquiv_() {
  const st = S.fd;
  const eq = fdTratEquivPendientes_();
  if (!eq.length || st.grabando) return;
  st.grabando = true; render();
  try {
    const res = await apiCall('importarFielddata', { body: { items: [], equivalencias: eq } });
    toast('Asociaciones guardadas: ' + ((res && res.equivalencias_guardadas) || 0), 'ok');
  } catch (e) { toast('No se pudieron guardar: ' + e.message, 'err'); }
  finally {
    st.grabando = false;
    await fdRecargarDatos_();
    fdSincronizarEquivGuardadas_();
    fdAnalizarTodo_();
    render();
  }
}

// v293 -- Tratamientos de una fila de "Rodeo del sistema según Fielddata"
// (fecha, tratamiento, cabezas de esa categoría y nota), para saber qué
// rodeo elegir sin buscar en la lista completa.
function fdTratVerRodeo_(k, lista) {
  const evs = [], vistos = new Set();
  (lista || []).forEach(it => { if (vistos.has(it.ev.huella)) return; vistos.add(it.ev.huella); evs.push(it); });
  evs.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return `<tr><td colspan="6" style="background:var(--bg2,#faf8f3);padding:8px 14px"><table class="dt" style="margin:0"><thead><tr><th>Fecha</th><th>Tratamiento</th><th>Productos</th><th class="tc">Cabezas</th><th>Nota en Fielddata</th></tr></thead><tbody>` +
    evs.map(it => {
      const cab = it.ev.partes.filter(p => p.equivKey === k).reduce((s, p) => s + (p.cab || 0), 0);
      const prods = [...new Set((lista || []).filter(x => x.ev.huella === it.ev.huella).map(x => { const pr = x.prodId ? fdTratProducto_(x.prodId) : null; return pr ? pr.nombre : fdTratClaveTexto_(x.prodKey || ''); }))].join(', ');
      return `<tr><td style="white-space:nowrap">${fd(it.fecha)}</td><td style="white-space:normal;max-width:200px">${fdEsc_(it.ev.tratamiento || '—')}</td><td style="white-space:normal;max-width:200px">${fdEsc_(prods)}</td><td class="tc">${fn(cab)}</td><td style="white-space:normal;min-width:280px;max-width:520px;font-size:12px">${fdEsc_(it.nota || it.ev.nota || '—')}</td></tr>`;
    }).join('') + `</tbody></table></td></tr>`;
}
function fdBuildTrat_(st) {
  let h = '';
  { const pend = fdTratEquivPendientes_().length;
    h += `<div class="panel" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" id="fd-trat-guardar-eq" ${pend && !st.grabando ? '' : 'disabled'}>Guardar asociaciones${pend ? ' (' + pend + ')' : ''}</button>
      <span style="font-size:12.5px;color:var(--text2)">${pend ? 'Guarda lo que confirmaste (productos, rodeos y tamaños de frasco escritos a mano) sin grabar ningún tratamiento. Así no se pierde al recargar.' : 'No hay asociaciones sin guardar.'} La cantidad de frascos de cada tratamiento no se guarda acá: se graba con el tratamiento.</span></div>`; }
  const productos = (S.catalogs && S.catalogs.productos) || [];
  // Productos
  const usados = st.tratProdUsados || {};
  const pend = it => !['importado', 'ya_cargado', 'descartado'].includes(it.estado);
  const pks = Object.keys(usados).filter(k => usados[k].some(pend)).sort((a, b) => {
    const ea = st.tratProd[a], eb = st.tratProd[b];
    return (ea.confirmado === eb.confirmado ? 0 : ea.confirmado ? 1 : -1) || fdTratClaveTexto_(a).localeCompare(fdTratClaveTexto_(b));
  });
  const sinConf = pks.filter(k => !st.tratProd[k].confirmado).length;
  const sug = pks.filter(k => !st.tratProd[k].confirmado && st.tratProd[k].producto_id).length;
  const vet = productos.filter(p => p.categoria === 'Veterinaria'), otros = productos.filter(p => p.categoria !== 'Veterinaria');
  const optsProd = sel => `<option value="">— Elegí —</option><option value="__no" ${sel === '__no' ? 'selected' : ''}>✕ No es un insumo (no se importa)</option>`
    + (vet.length ? `<optgroup label="Veterinaria">${vet.map(p => `<option value="${p.producto_id}" ${String(p.producto_id) === String(sel) ? 'selected' : ''}>${fdEsc_(p.nombre)} (${fdEsc_(p.unidad || '')})</option>`).join('')}</optgroup>` : '')
    + `<optgroup label="Otros">${otros.map(p => `<option value="${p.producto_id}" ${String(p.producto_id) === String(sel) ? 'selected' : ''}>${fdEsc_(p.nombre)} (${fdEsc_(p.unidad || '')})</option>`).join('')}</optgroup>`;
  if (pks.length) h += `<div class="panel"><div class="panel-title">Productos <span class="pill ${sinConf ? 'pill-gold' : 'pill-green'}">${sinConf ? sinConf + ' sin confirmar' : 'todos confirmados'}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Cada nombre de Fielddata se asocia una vez con un producto del sistema y queda guardado. Si no existe, crealo acá (categoría Veterinaria). "Stock por campo" se puede cambiar después en Insumos.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
    ${sug ? `<button class="btn btn-secondary btn-sm" id="fd-trat-conf-sug">Confirmar los ${sug} sugeridos</button>` : ''}
    ${pks.filter(k => !st.tratProd[k].producto_id).length > 1 ? `<button class="btn btn-secondary btn-sm" id="fd-trat-crear-todos">Crear los ${pks.filter(k => !st.tratProd[k].producto_id).length} que faltan (con el nombre y la unidad de cada fila)</button>` : ''}
    </div>
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th>En Fielddata</th><th class="tc">Líneas</th><th>Producto del sistema</th><th>Estado</th><th>Crear producto nuevo</th></tr></thead><tbody>` +
    pks.map(k => {
      const e = st.tratProd[k], d = fdTratDicc_(k);
      const estado = e.confirmado ? `<span class="pill pill-green">${e.origen === 'guardado' ? 'Guardado' : 'Confirmado'}</span>` : (e.producto_id ? '<span class="pill pill-gold">Sugerido</span>' : '<span class="pill pill-red">Sin asignar</span>');
      const nombre = d ? d.nombre : fdTratClaveTexto_(k);
      const crear = e.producto_id ? '' : `<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center"><input type="text" class="fd-trat-nn" data-k="${fdEsc_(k)}" value="${fdEsc_(nombre)}" style="width:150px;padding:3px 5px">
        <select class="fd-trat-nu" data-k="${fdEsc_(k)}">${FD_TRAT_UNIDADES_.map(u => `<option value="${u}" ${(d ? d.unidad : 'cc') === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
        <label style="font-size:11.5px;display:flex;gap:3px;align-items:center"><input type="checkbox" class="fd-trat-npc" data-k="${fdEsc_(k)}"> Stock por campo</label>
        <button class="btn btn-secondary btn-sm fd-trat-crear" data-k="${fdEsc_(k)}">Crear</button></div>`;
      return `<tr><td style="white-space:normal">${fdEsc_(fdTratClaveTexto_(k))}</td><td class="tc">${usados[k].filter(pend).length}</td>
        <td><select class="fd-trat-prod" data-k="${fdEsc_(k)}" style="max-width:240px">${optsProd(e.producto_id)}</select></td><td>${estado}${!e.confirmado && e.producto_id ? ` <button class="btn btn-secondary btn-sm fd-trat-prod-ok" data-k="${fdEsc_(k)}">Confirmar</button>` : ''}</td><td>${crear}</td></tr>`;
    }).join('') + `</tbody></table></div></div>`;
  // Rodeos (mismas equivalencias que hacienda)
  const usos = {};
  st.items.filter(it => it.clase === 'trat' && pend(it)).forEach(it => it.ev.partes.forEach(p => { (usos[p.equivKey] = usos[p.equivKey] || []).push(it); }));
  const keys = Object.keys(usos).filter(k => st.equiv[k]).sort((a, b) => {
    const ea = st.equiv[a], eb = st.equiv[b];
    return (ea.confirmado === eb.confirmado ? 0 : ea.confirmado ? 1 : -1) || fdCampoNombre_(ea.campo_id).localeCompare(fdCampoNombre_(eb.campo_id)) || ea.notaOriginal.localeCompare(eb.notaOriginal);
  });
  st.equivVisibles = keys;
  const sinConfR = keys.filter(k => !st.equiv[k].confirmado).length, sugR = keys.filter(k => !st.equiv[k].confirmado && st.equiv[k].rodeo_id).length;
  if (keys.length) h += `<div class="panel"><div class="panel-title">2. Rodeo del sistema según Fielddata <span class="pill ${sinConfR ? 'pill-gold' : 'pill-green'}">${sinConfR ? sinConfR + ' sin confirmar' : 'todos confirmados'}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Las mismas equivalencias de hacienda: lo que confirmes acá sirve también para los movimientos. En los terneros es el rodeo de la madre (el costo va a Cría).</p>
    ${sugR ? `<button class="btn btn-secondary btn-sm" id="fd-confirmar-sugeridas" style="margin-bottom:8px">Confirmar los ${sugR} sugeridos</button>` : ''}
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th>Campo</th><th>En Fielddata</th><th class="tc">Líneas</th><th>Rodeo del sistema</th><th>Estado</th><th></th></tr></thead><tbody>` +
    keys.map(k => {
      const e = st.equiv[k];
      const opts = rodeosPorCampo(e.campo_id).map(r => `<option value="${r.rodeo_id}" ${String(r.rodeo_id) === String(e.rodeo_id) ? 'selected' : ''}>${fdEsc_(r.nombre)}</option>`).join('');
      const estado = e.confirmado ? `<span class="pill pill-green">${e.origen === 'guardado' ? 'Guardado' : 'Confirmado'}</span>` : (e.rodeo_id ? '<span class="pill pill-gold">Sugerido</span>' : '<span class="pill pill-red">Sin asignar</span>');
      return `<tr><td>${fdEsc_(fdCampoNombre_(e.campo_id))}</td><td style="white-space:normal">${fdEsc_(e.notaOriginal)}</td><td class="tc">${usos[k].length}</td>
        <td><select class="fd-equiv-sel" data-k="${fdEsc_(k)}"><option value="">— Elegí —</option>${opts}</select></td><td>${estado}</td>
        <td style="white-space:nowrap">${!e.confirmado && e.rodeo_id ? `<button class="btn btn-secondary btn-sm fd-equiv-ok" data-k="${fdEsc_(k)}">Confirmar</button> ` : ''}<button class="btn btn-secondary btn-sm fd-trat-ver-rod" data-k="${fdEsc_(k)}">${st.tratVerRod === k ? 'Ocultar' : 'Ver tratamientos'}</button></td></tr>`
        + (st.tratVerRod === k ? fdTratVerRodeo_(k, usos[k]) : '');
    }).join('') + `</tbody></table></div></div>`;
  // Líneas
  const cuenta = {};
  st.items.forEach(it => { cuenta[it.estado] = (cuenta[it.estado] || 0) + 1; });
  const filtros = { pendientes: 'Para resolver (nuevos, ¿ya cargado?, falta algo, revisar)', todos: 'Todos', nuevo: 'Nuevos', posible_dup: '¿Ya cargado?', pendiente: 'Falta algo', revisar: 'Revisar', ya_cargado: 'Ya cargados', importado: 'Importados', descartado: 'Descartados', no_aplica: 'No se importan' };
  if (!filtros[st.filtro]) st.filtro = 'pendientes';
  const visibles = st.items.filter(it => st.filtro === 'todos' ? true : st.filtro === 'pendientes' ? ['nuevo', 'pendiente', 'revisar', 'posible_dup'].includes(it.estado) : it.estado === st.filtro);
  const selGrabar = st.items.filter(it => st.sel[it.id] && it.estado === 'nuevo').length;
  const selDescartar = st.items.filter(it => st.sel[it.id] && ['nuevo', 'pendiente', 'revisar'].includes(it.estado)).length;
  const selDupYa = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup').length;
  const selDupNuevo = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup' && it.grabable).length;
  const pill = e => e === 'pendiente' ? '<span class="pill pill-gold">Falta algo</span>' : e === 'posible_dup' ? '<span class="pill pill-red">¿Ya cargado?</span>' : e === 'no_aplica' ? '<span class="pill pill-gray">No se importa</span>' : fdEstadoPill_(e);
  const primeraDelEvento = new Set();
  const vistos = new Set();
  visibles.forEach(it => { if (!vistos.has(it.ev.huella)) { vistos.add(it.ev.huella); primeraDelEvento.add(it.id); } });
  const agregables = FD_TRAT_DICC_.filter(d => !d.excluir).map(d => ['k:' + d.k, d.nombre]).concat(productos.filter(p => p.categoria === 'Veterinaria' && !FD_TRAT_DICC_.some(d => !d.excluir && d.re.test(fdTratTexto_(p.nombre)))).map(p => ['pid:' + p.producto_id, p.nombre]));
  h += `<div class="panel"><div class="panel-title">3. Medicamentos usados</div>
    <div style="font-size:12.5px;color:var(--text2);margin-bottom:8px">Desde el ${fd(st.desde)}. Si la nota de Nacho dice lo <b>usado</b> ("se usaron 780 cc", "120 dosis"), se graba eso; si no, cantidad = frascos × contenido del frasco (revisalos). Si el producto va en dosis y la nota dice cc (o al revés), se pide una sola vez cuántos cc tiene la dosis y queda guardado. ⚠ avisa cuando la cantidad por animal es rara. <b>IATF</b>: si la nota dice dispositivo / IATF / inseminación, si es semen o pack, o si se aplicó el mismo día y al mismo rodeo que el Pack reproductivo. Si no hay stock, se graba antes una compra sin precio ("⚠ Falta precio"), que se completa con la factura.</div>
    <details style="margin-bottom:10px;font-size:12.5px"><summary style="cursor:pointer;font-weight:700;color:var(--text2)">📋 Ayuda memoria — qué hacer con cada estado</summary>
      <table class="dt" style="margin-top:6px"><tbody>
        <tr><td><b>Nuevo</b></td><td>Está todo completo. Revisá cantidad y rodeo, y <b>Grabar</b>.</td></tr>
        <tr><td><b>Falta algo</b></td><td>Falta un dato (dice cuál en la columna de la derecha): producto, frascos, contenido, cc por dosis o rodeo. Completalo y pasa a Nuevo.</td></tr>
        <tr><td><b>Revisar</b></td><td>La fecha no cae en ninguna campaña. Fijate la fecha en Fielddata o creá la campaña.</td></tr>
        <tr><td><b>¿Ya cargado?</b></td><td>Hay un consumo parecido (mismo producto y campo, hasta 3 días de diferencia). Si es el mismo: <b>Ya cargado</b>. Si es otro distinto: <b>Grabar como nuevo</b>.</td></tr>
        <tr><td><b>Ya cargado</b></td><td>Ya está en el sistema con la misma fecha y cantidad. No hay que hacer nada.</td></tr>
        <tr><td><b>Importado</b></td><td>Lo grabó el importador antes. No se vuelve a grabar.</td></tr>
        <tr><td><b>Descartado</b></td><td>Lo descartaste vos. No se graba.</td></tr>
        <tr><td><b>No se importa</b></td><td>El producto está marcado como "no es un insumo" (o va por factura). No se graba.</td></tr>
      </tbody></table></details>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${['nuevo', 'posible_dup', 'pendiente', 'revisar', 'ya_cargado', 'importado', 'descartado', 'no_aplica'].map(e => cuenta[e] ? pill(e).replace('</span>', ': ' + cuenta[e] + '</span>') : '').join('')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <select id="fd-filtro">${Object.keys(filtros).map(k => `<option value="${k}" ${st.filtro === k ? 'selected' : ''}>${filtros[k]}</option>`).join('')}</select>
      <button class="btn btn-primary" id="fd-grabar" ${selGrabar && !st.grabando ? '' : 'disabled'}>${st.grabando ? 'Grabando…' : 'Grabar seleccionados (' + selGrabar + ')'}</button>
      <button class="btn btn-secondary" id="fd-descartar" ${selDescartar && !st.grabando ? '' : 'disabled'}>Descartar seleccionados (${selDescartar})</button>
      ${cuenta.posible_dup ? `<button class="btn btn-secondary" id="fd-dup-ya" ${selDupYa && !st.grabando ? '' : 'disabled'}>Ya cargado (${selDupYa})</button><button class="btn btn-secondary" id="fd-dup-nuevo" ${selDupNuevo && !st.grabando ? '' : 'disabled'}>Grabar como nuevo (${selDupNuevo})</button>` : ''}
    </div>
    <div style="overflow-x:auto"><table class="dt"><thead><tr><th class="tc"><input type="checkbox" id="fd-sel-todos"></th><th>Estado</th><th>Fecha</th><th>Campo</th><th>Tratamiento</th><th>Producto</th><th>Frascos × contenido</th><th>Rodeos</th><th>Nota en Fielddata</th><th>Observación</th></tr></thead><tbody>` +
    (visibles.length ? visibles.map(it => {
      const sel = ['nuevo', 'pendiente', 'revisar', 'posible_dup'].includes(it.estado);
      const o = st.tratOpts[it.id] || {};
      let prodTxt = '', cantTxt = '', rodTxt = '';
      if (it.clase === 'trat') {
        const prod = it.prodId ? fdTratProducto_(it.prodId) : null;
        prodTxt = prod ? fdEsc_(prod.nombre) : '<i>' + fdEsc_(fdTratClaveTexto_(it.prodKey)) + '</i>';
        if (it.linea && it.linea.manual) prodTxt += ' <span style="font-size:11px;color:var(--text3)">(agregado)</span>';
        if (it.prodId && fdTratEsIatf_(it)) prodTxt += ' <span class="pill pill-gold" style="font-size:10px" title="Se graba marcado como IATF: suma al Costo IATF">IATF</span>'; // v301
        const fija = fdTratUnidadFija_(it.unidad);
        if (sel && it.directo) cantTxt = `usado <input type="number" step="any" min="0" class="fd-trat-in" data-id="${fdEsc_(it.id)}" data-k="usado" value="${fdEsc_(o.usado)}" style="width:70px;padding:3px 5px"> ${fdEsc_(o.usadoU)}`
          + (o.usadoU !== (it.unidad === 'ml' ? 'cc' : it.unidad) ? ` · <input type="number" step="any" min="0" class="fd-trat-in" data-id="${fdEsc_(it.id)}" data-k="ccDosis" value="${fdEsc_(o.ccDosis)}" placeholder="cc" style="width:52px;padding:3px 5px"> cc por dosis` : '')
          + `<div style="font-size:11px;color:var(--text3)">= ${fn(it.cantidad || 0, 2)} ${fdEsc_(it.unidad || '')} · de la nota${it.porAnimal ? ' · ' + fn(it.porAnimal, 2) + ' ' + fdEsc_(it.unidad) + ' por animal' : ''} · <a href="javascript:void(0)" class="fd-trat-sinusado" data-id="${fdEsc_(it.id)}">usar frascos</a></div>`
            + (it.alertaDosis ? `<div style="font-size:11px;color:var(--clay-text)">⚠ ${fdEsc_(it.alertaDosis)}</div>` : '');
        else cantTxt = sel ? `<input type="number" step="any" min="0" class="fd-trat-in" data-id="${fdEsc_(it.id)}" data-k="frascos" value="${fdEsc_(o.frascos == null ? '' : o.frascos)}" placeholder="frascos" style="width:62px;padding:3px 5px">`
          + (fija ? ' ' + fdEsc_(it.unidad || '') : ` × <input type="number" step="any" min="0" class="fd-trat-in" data-id="${fdEsc_(it.id)}" data-k="contenido" value="${fdEsc_(o.contenido == null ? '' : o.contenido)}" placeholder="contenido" style="width:70px;padding:3px 5px"> ${fdEsc_(it.unidad || '')}`)
          + `<div style="font-size:11px;color:var(--text3)">= ${fn(it.cantidad || 0, 2)} ${fdEsc_(it.unidad || '')}${o.contOrigen ? ' · contenido: ' + fdEsc_(o.contOrigen) : ''}${it.dosisHint ? ' · dosis × animales ≈ ' + fn(it.dosisHint) : ''}</div>` + (it.alertaDosis ? `<div style="font-size:11px;color:var(--clay-text)">⚠ ${fdEsc_(it.alertaDosis)}</div>` : '')
          : fn(it.cantidad || 0, 2) + ' ' + fdEsc_(it.unidad || '');
        rodTxt = (it.reparto || it.ev.partes.map(p => ({ rodeo_id: (st.equiv[p.equivKey] || {}).rodeo_id, cantidad: null, cats: p.cats }))).map(p => (p.rodeo_id ? fdEsc_(fdRodeoNombre_(p.rodeo_id)) : '<i>' + fdEsc_((st.equiv[p.equivKey] || {}).notaOriginal || '—') + '</i>') + (p.cantidad != null && (it.reparto || []).length > 1 ? ' · <b>' + fn(p.cantidad, 1) + '</b>' : '') + `<span style="color:var(--text3);font-size:11px"> (${fdEsc_(p.cats.join(', '))})</span>`).join('<br>');
      } else {
        prodTxt = '<i>sin productos</i>' + (it.excluidos && it.excluidos.length ? `<div style="font-size:11px;color:var(--text3)">${fdEsc_(it.excluidos.join(', '))}</div>` : '');
        rodTxt = it.ev.partes.map(p => fdEsc_(p.cats.join(', '))).join('<br>');
      }
      const puedeAgregar = it.clase === 'trat_evento' ? ['revisar', 'no_aplica'].includes(it.estado) : (sel && primeraDelEvento.has(it.id));
      const agregar = puedeAgregar ? `<div style="margin-top:4px"><select class="fd-trat-add" data-ev="${fdEsc_(it.ev.huella)}" style="font-size:11.5px;max-width:170px"><option value="">+ Agregar producto…</option>${agregables.map(a => `<option value="${fdEsc_(a[0])}">${fdEsc_(a[1])}</option>`).join('')}</select></div>` : '';
      return `<tr><td class="tc">${sel ? `<input type="checkbox" class="fd-sel" data-id="${fdEsc_(it.id)}" ${st.sel[it.id] ? 'checked' : ''}>` : ''}</td>
        <td>${pill(it.estado)}</td><td>${fd(it.fecha)}</td><td>${fdEsc_(fdCampoNombre_(it.campo_id))}</td><td style="white-space:normal;max-width:150px">${fdEsc_(it.ev.tratamiento || '—')}${agregar}</td>
        <td style="white-space:normal;max-width:170px">${prodTxt}</td><td style="white-space:nowrap">${cantTxt}</td><td style="white-space:normal;min-width:190px;max-width:260px;font-size:12px">${rodTxt}</td>
        <td style="white-space:normal;min-width:280px;max-width:420px;font-size:12px">${fdEsc_(it.nota || '—')}</td>
        <td style="white-space:normal;min-width:220px;max-width:320px;font-size:12px;color:var(--text2)">${fdEsc_(it.motivo || '')}</td></tr>`;
    }).join('') : `<tr><td colspan="10" style="color:var(--text3)">No hay filas con este filtro.</td></tr>`) + `</tbody></table></div></div>`;
  return h;
}

async function fdGrabarTrat_(modo) {
  const st = S.fd;
  const sel = st.items.filter(it => st.sel[it.id] && (
    modo === 'grabar' ? it.estado === 'nuevo'
    : modo === 'dup_nuevo' ? (it.estado === 'posible_dup' && it.grabable)
    : modo === 'dup_ya' ? it.estado === 'posible_dup'
    : ['nuevo', 'pendiente', 'revisar'].includes(it.estado)));
  if (!sel.length) return;
  const esGrabar = modo === 'grabar' || modo === 'dup_nuevo';
  const base = it => ({ huellas: it.huellas, campo_id: it.campo_id, fecha: it.fecha, rubro: 'tratamientos',
    detalle: 'Tratamiento ' + fdCampoNombre_(it.campo_id) + ' — ' + (it.ev.tratamiento || '') + (it.clase === 'trat' ? ' — ' + fdTratClaveTexto_(it.prodKey) + ' ' + fn(it.cantidad || 0, 2) + ' ' + (it.unidad || '') : '') + ' — ' + (it.nota || '') });
  // Compras sin precio que hacen falta (por producto, y por campo si el producto es por campo)
  const compras = [];
  if (esGrabar) {
    // v284 -- El stock se mira A LA FECHA de cada uso, no el total de hoy: un
    // uso de julio no puede tomar el stock de una factura de octubre. Se recorre
    // cada producto en orden de fecha (compras, ajustes, traslados, usos ya
    // grabados y los nuevos); donde el saldo daría negativo se graba antes una
    // compra SIN PRECIO con la fecha de ese uso. Nunca frena la carga.
    const evs = {};
    const add = (k, e) => { (evs[k] || (evs[k] = [])).push(e); };
    const claveDe = (pid, pc, cid) => String(pid) + '|' + (pc ? String(cid || '') : '');
    const info = {};
    sel.forEach(it => {
      const prod = fdTratProducto_(it.prodId);
      const pc = esPorCampo_(prod.por_campo);
      const k = claveDe(prod.producto_id, pc, it.campo_id);
      info[k] = { prod, pc };
      const q = it.reparto.filter(p => !p.hecho).reduce((s, p) => s + p.cantidad, 0);
      if (q > 0) add(k, { fecha: it.fecha, cant: -q, nuevo: true, campo_id: it.campo_id });
    });
    Object.keys(info).forEach(k => {
      const { prod, pc } = info[k];
      const pid = String(prod.producto_id), cid = k.split('|')[1];
      const mio = (p, c) => String(p) === pid && (!pc || String(c || '') === cid);
      // Lo que entró por una factura del veterinario puede haberse retirado hasta 60
      // días antes (la factura llega a fin de mes o a los dos meses): para esta
      // cuenta se toma como disponible desde 60 días antes, pero nunca antes del
      // inicio del control de facturas (FV_DESDE_).
      const fechaEf = c => {
        if (!/\[fac:/.test(String(c.observaciones || ''))) return c.fecha;
        const d = new Date(String(c.fecha) + 'T00:00:00'); d.setDate(d.getDate() - 60);
        const f = d.toISOString().slice(0, 10);
        return f < FV_DESDE_ ? FV_DESDE_ : f;
      };
      (S.cache.compras_insumos || []).forEach(c => { if (mio(c.producto_id, c.campo_id) && Number(c.cantidad)) add(k, { fecha: fechaEf(c), cant: Number(c.cantidad) || 0 }); });
      (S.cache.ajustes_insumos || []).forEach(c => { if (mio(c.producto_id, c.campo_id) && Number(c.cantidad)) add(k, { fecha: c.fecha, cant: Number(c.cantidad) || 0 }); });
      (S.cache.consumos_insumos || []).forEach(c => { if (mio(c.producto_id, c.campo_id) && Number(c.cantidad)) add(k, { fecha: c.fecha, cant: -(Number(c.cantidad) || 0), campo_id: c.campo_id }); });
      if (pc) (S.cache.traslados_insumos || []).forEach(t => {
        if (String(t.producto_id) !== pid) return;
        if (String(t.campo_origen_id) === cid) add(k, { fecha: t.fecha, cant: -(Number(t.cantidad) || 0) });
        if (String(t.campo_destino_id) === cid) add(k, { fecha: t.fecha, cant: Number(t.cantidad) || 0 });
      });
      // Mismo día: primero lo que entra, después lo que sale.
      const lista = evs[k].sort((x, y) => String(x.fecha || '').localeCompare(String(y.fecha || '')) || (y.cant - x.cant));
      let saldo = 0, vistoNuevo = false;
      const porFecha = {};
      lista.forEach(e => {
        if (e.nuevo) vistoNuevo = true;
        saldo += e.cant;
        if (saldo < -0.005) {
          if (vistoNuevo) {
            const f = String(e.fecha || '');
            if (!porFecha[f]) porFecha[f] = { cant: 0, campo_id: pc ? cid : (e.campo_id || '') };
            porFecha[f].cant += -saldo;
          }
          saldo = 0; // lo que ya faltaba antes de los usos nuevos no es asunto de esta carga
        }
      });
      Object.keys(porFecha).sort().forEach(f => {
        const falta = Math.round(porFecha[f].cant * 100) / 100;
        if (falta > 0) compras.push({ fecha: f, producto_id: pid, cantidad: falta, precio_unitario: 0, proveedor: '',
          observaciones: 'Fielddata tratamientos — FALTA PRECIO (completar con la factura)', campo_id: porFecha[f].campo_id, _nombre: prod.nombre, _unidad: prod.unidad });
      });
    });
    compras.sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));
  }
  const msg = modo === 'dup_ya'
    ? '¿Marcar ' + sel.length + ' líneas como ya cargadas? No se graba nada en el sistema.'
    : modo === 'descartar'
    ? '¿Descartar ' + sel.length + ' líneas? No se graba nada en el sistema; quedan anotadas para no volver a ofrecerlas.'
    : '¿Grabar ' + sel.length + ' medicamentos usados' + (modo === 'dup_nuevo' ? ' como NUEVOS (el sistema tiene algo parecido cerca)' : '') + '?'
      + (compras.length ? '\n\nNo alcanza el stock: antes se graban ' + compras.length + ' compras SIN PRECIO (quedan "Falta precio"):\n' + compras.map(c => '· ' + c._nombre + ': ' + fn(c.cantidad, 2) + ' ' + (c._unidad || '') + ' (' + fdCampoNombre_(c.campo_id) + ', ' + fd(c.fecha) + ')').join('\n') : '');
  if (!confirm(msg)) return;
  st.grabando = true; st.log = []; render();
  let ok = 0, err = 0, omit = 0;
  try {
    if (!esGrabar) {
      const items = sel.map(it => Object.assign(base(it), { accion: 'marcar', estado: modo === 'dup_ya' ? 'ya_cargado' : 'descartado', entity: it.entidad || 'consumos_insumos', registro_id: modo === 'dup_ya' ? (it.registroId || '') : '' }));
      for (let i = 0; i < items.length; i += FD_LOTE_GRABAR_) {
        const lote = items.slice(i, i + FD_LOTE_GRABAR_);
        const res = await apiCall('importarFielddata', { body: { items: lote, equivalencias: [] } });
        (res.resultados || []).forEach((r, j) => { if (!r.ok && !r.omitido) { err++; st.log.push({ ok: false, txt: fd(lote[j].fecha) + ' — ' + lote[j].detalle + ': ' + r.error }); } });
      }
      st.log.unshift({ ok: !err, txt: (modo === 'dup_ya' ? 'Marcadas como ya cargadas: ' : 'Descartadas: ') + (items.length - err) + (err ? ' · con error: ' + err : '') });
      toast(modo === 'dup_ya' ? 'Líneas marcadas como ya cargadas' : 'Líneas descartadas', err ? 'err' : 'ok');
      return;
    }
    // 1. Compras sin precio
    let comprasOk = true;
    for (const c of compras) {
      const data = Object.assign({}, c); delete data._nombre; delete data._unidad;
      try { await apiCall('create', { body: { entity: 'compras_insumos', data } }); st.log.push({ ok: true, txt: 'Compra sin precio: ' + c._nombre + ' ' + fn(c.cantidad, 2) + ' ' + (c._unidad || '') + ' (' + fdCampoNombre_(c.campo_id) + ').' }); }
      catch (e) { err++; comprasOk = false; st.log.push({ ok: false, txt: 'No se pudo grabar la compra sin precio de ' + c._nombre + ': ' + e.message }); }
    }
    if (!comprasOk) throw new Error('No se grabaron los consumos porque faltó una compra (no habría stock).');
    // 2. Consumos (uno por rodeo), cada uno con su huella
    const items = [];
    sel.forEach(it => {
      const camp = campanaDeFecha_(it.fecha);
      it.reparto.forEach(p => {
        if (p.hecho || !(p.cantidad > 0)) return;
        // v302 -- IATF: la nota dice dispositivo/IATF/insemin, el producto es semen/pack, o va el mismo día y rodeo que un Pack reproductivo
        const esIatfC = fdTratEsIatf_(it, p.rodeo_id);
        items.push(Object.assign(base(it), { huellas: p.idxs.map(x => it.id + '#' + x), accion: 'crear', entity: 'consumos_insumos', data: {
          fecha: it.fecha, producto_id: it.prodId, campo_id: it.campo_id, rodeo_id: p.rodeo_id, cantidad: p.cantidad,
          observaciones: ('Fielddata tratamiento: ' + (it.ev.tratamiento || '') + ' — ' + (it.nota || '')).slice(0, esIatfC ? 232 : 240) + (esIatfC ? ' [iatf]' : ''), campana_id: camp ? camp.campana_id : '', campana: camp ? camp.nombre : '' } }));
      });
      // si la línea entera es un posible duplicado que se graba igual, se anota
    });
    // 3. Equivalencias: productos, contenido del frasco y rodeos
    const equivalencias = [];
    Object.keys(st.tratProd || {}).forEach(k => { const e = st.tratProd[k]; if (e.confirmado && e.producto_id && e.origen !== 'guardado') equivalencias.push({ tipo: 'trat_producto', campo_id: '', texto: k, destino_id: e.producto_id }); });
    const env = {};
    sel.forEach(it => { const o = st.tratOpts[it.id] || {}; if (!fdTratUnidadFija_(it.unidad) && Number(o.contenido) > 0) env[it.prodId] = String(Number(o.contenido)); });
    Object.keys(env).forEach(pid => equivalencias.push({ tipo: 'trat_envase', campo_id: '', texto: pid, destino_id: env[pid] }));
    Object.keys(st.ccDosisNuevo || {}).forEach(pid => { if (pid && Number(st.ccDosisNuevo[pid]) > 0) equivalencias.push({ tipo: 'trat_ccdosis', campo_id: '', texto: pid, destino_id: String(Number(st.ccDosisNuevo[pid])) }); }); // v302
    const rodKeys = new Set();
    st.items.filter(it => it.clase === 'trat').forEach(it => it.ev.partes.forEach(p => rodKeys.add(p.equivKey)));
    rodKeys.forEach(k => { const e = st.equiv[k]; if (e && e.hac && e.confirmado && e.rodeo_id && e.origen !== 'guardado') equivalencias.push({ tipo: 'hac_rodeo', campo_id: e.campo_id, texto: e.texto, destino_id: e.rodeo_id }); });
    for (let i = 0; i < items.length || (i === 0 && equivalencias.length); i += FD_LOTE_GRABAR_) {
      const lote = items.slice(i, i + FD_LOTE_GRABAR_);
      const res = await apiCall('importarFielddata', { body: { items: lote, equivalencias: i === 0 ? equivalencias : [] } });
      (res.resultados || []).forEach((r, j) => {
        if (r.omitido) { omit++; return; }
        if (r.ok) { ok++; return; }
        err++; st.log.push({ ok: false, txt: fd(lote[j].fecha) + ' — ' + lote[j].detalle + ': ' + r.error });
      });
      render();
      if (!items.length) break;
    }
    st.log.unshift({ ok: !err, txt: 'Consumos grabados: ' + ok + (compras.length ? ' · compras sin precio: ' + compras.length : '') + (omit ? ' · ya registrados antes: ' + omit : '') + (err ? ' · con error: ' + err : '') });
    toast('Tratamientos: ' + ok + ' consumos grabados' + (err ? ', ' + err + ' con error' : ''), err ? 'err' : 'ok');
  } catch (e) {
    st.log.unshift({ ok: false, txt: 'Se cortó la grabación: ' + e.message + ' Lo grabado quedó con su huella: volvé a Analizar.' });
    toast(e.message, 'err');
  } finally {
    st.grabando = false;
    S.stockProductos = null;
    S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
    invalidateCache('compras_insumos'); invalidateCache('consumos_insumos');
    await fdRecargarDatos_();
    fdSincronizarEquivGuardadas_();
    fdAnalizarTodo_();
    render();
  }
}
// v276 -- Crea de una vez todos los productos sin asignar (nombre y unidad de cada fila).
async function fdTratCrearTodos_() {
  const st = S.fd;
  const ks = Object.keys(st.tratProdUsados || {}).filter(k => st.tratProd[k] && !st.tratProd[k].producto_id);
  const q = (c, k) => document.querySelector(c + '[data-k="' + CSS.escape(k) + '"]');
  const lista = ks.map(k => ({ k, nombre: ((q('.fd-trat-nn', k) || {}).value || fdTratClaveTexto_(k)).trim(), unidad: (q('.fd-trat-nu', k) || {}).value || 'cc', porCampo: !!(q('.fd-trat-npc', k) || {}).checked }))
    .filter(x => x.nombre);
  if (!lista.length) return;
  if (!confirm('¿Crear estos ' + lista.length + ' productos (categoría Veterinaria)?\n\n' + lista.map(x => '· ' + x.nombre + ' (' + x.unidad + (x.porCampo ? ', stock por campo' : '') + ')').join('\n'))) return;
  let ok = 0;
  for (const x of lista) {
    if (((S.catalogs && S.catalogs.productos) || []).some(p => fdNorm_(p.nombre) === fdNorm_(x.nombre))) continue;
    try {
      const r = await apiCall('create', { body: { entity: 'productos', data: { nombre: x.nombre, categoria: 'Veterinaria', unidad: x.unidad, activo: true, por_campo: x.porCampo, materia_seca_pct: '' } } });
      if (r && r.id) { st.tratProd[x.k] = { producto_id: String(r.id), origen: 'manual', confirmado: true }; ok++; }
    } catch (e) { toast(x.nombre + ': ' + e.message, 'err'); }
  }
  await loadCatalogs();
  ks.forEach(k => { if (!st.tratProd[k].producto_id) { const x = lista.find(y => y.k === k); const p = x && ((S.catalogs && S.catalogs.productos) || []).find(pp => fdNorm_(pp.nombre) === fdNorm_(x.nombre)); if (p) st.tratProd[k] = { producto_id: String(p.producto_id), origen: 'manual', confirmado: true }; } });
  toast('Productos creados: ' + ok, 'ok');
  fdAnalizarTodo_(); render();
}
// Crea un producto desde el importador (categoría Veterinaria) y lo asocia.
async function fdTratCrearProducto_(k) {
  const st = S.fd;
  const q = c => document.querySelector(c + '[data-k="' + CSS.escape(k) + '"]');
  const nombre = (q('.fd-trat-nn') || {}).value || '';
  const unidad = (q('.fd-trat-nu') || {}).value || 'cc';
  const porCampo = !!(q('.fd-trat-npc') || {}).checked;
  if (!nombre.trim()) { toast('Escribí el nombre del producto.', 'err'); return; }
  const ya = ((S.catalogs && S.catalogs.productos) || []).find(p => fdNorm_(p.nombre) === fdNorm_(nombre));
  if (ya) { toast('Ya existe un producto "' + ya.nombre + '": elegilo en la lista.', 'err'); return; }
  if (!confirm('¿Crear el producto "' + nombre.trim() + '" (Veterinaria, en ' + unidad + (porCampo ? ', stock por campo' : ', stock común') + ')?')) return;
  try {
    const r = await apiCall('create', { body: { entity: 'productos', data: { nombre: nombre.trim(), categoria: 'Veterinaria', unidad, activo: true, por_campo: porCampo, materia_seca_pct: '' } } });
    await loadCatalogs();
    const nuevo = (r && r.id) ? String(r.id) : String((((S.catalogs && S.catalogs.productos) || []).find(p => fdNorm_(p.nombre) === fdNorm_(nombre)) || {}).producto_id || '');
    st.tratProd[k] = { producto_id: nuevo, origen: 'manual', confirmado: !!nuevo };
    toast('Producto creado: ' + nombre.trim(), 'ok');
  } catch (e) { toast(e.message, 'err'); }
  fdAnalizarTodo_(); render();
}

function fdEstadoPill_(e) {
  const m = { nuevo: ['pill-green', 'Nuevo'], pendiente: ['pill-gold', 'Falta rodeo'], revisar: ['pill-red', 'Revisar'],
    ya_cargado: ['pill-gray', 'Ya cargado'], importado: ['pill-blue', 'Importado'], descartado: ['pill-gray', 'Descartado'], no_aplica: ['pill-gray', 'No se carga'], otro_producto: ['pill-gold', 'Corregir producto'], posible_dup: ['pill-red', 'Revisar'] };
  const x = m[e] || ['pill-gray', e];
  return `<span class="pill ${x[0]}">${x[1]}</span>`;
}

// v276 -- Secciones de insumos (rollos, sales, concentrado, calostro, rumex): lo de siempre.
function fdBuildInsumos_(st, rub) {
  let h = '';
    // 2. Equivalencias de rodeo por nota
    const usadas = {};
    // v265 -- Solo las notas de filas que faltan resolver: las ya importadas,
    // ya cargadas o descartadas no necesitan rodeo y confundían al reaparecer.
    st.items.filter(it => it.clase === 'consumo' && ['nuevo', 'pendiente', 'posible_dup'].includes(it.estado)).forEach(it => { usadas[it.equivKey] = (usadas[it.equivKey] || 0) + 1; });
    const keys = Object.keys(usadas).sort((a, b) => {
      const ea = st.equiv[a], eb = st.equiv[b];
      return (ea.confirmado === eb.confirmado ? 0 : ea.confirmado ? 1 : -1) || fdCampoNombre_(ea.campo_id).localeCompare(fdCampoNombre_(eb.campo_id)) || ea.texto.localeCompare(eb.texto);
    });
    const sinConfirmar = keys.filter(k => !st.equiv[k].confirmado).length;
    const sugeridasListas = keys.filter(k => !st.equiv[k].confirmado && st.equiv[k].rodeo_id).length;
    if (keys.length) h += `<div class="panel"><div class="panel-title">2. Rodeo según la nota de Fielddata <span class="pill ${sinConfirmar ? 'pill-gold' : 'pill-green'}">${sinConfirmar ? sinConfirmar + ' sin confirmar' : 'todas confirmadas'}</span></div>
      <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Cada nota distinta se confirma una sola vez y queda guardada para las próximas importaciones. Las sugeridas las propone la app: revisalas antes de confirmar.</p>
      ${sugeridasListas ? `<button class="btn btn-secondary btn-sm" id="fd-confirmar-sugeridas" style="margin-bottom:8px">Confirmar las ${sugeridasListas} sugeridas</button>` : ''}
      <div style="overflow-x:auto"><table class="dt"><thead><tr><th>Campo</th><th>Nota en Fielddata</th><th class="tc">Filas</th><th>Rodeo del sistema</th><th>Estado</th><th></th></tr></thead><tbody>` +
      keys.map(k => {
        const e = st.equiv[k];
        const opts = rodeosPorCampo(e.campo_id).map(r => `<option value="${r.rodeo_id}" ${String(r.rodeo_id) === String(e.rodeo_id) ? 'selected' : ''}>${fdEsc_(r.nombre)}</option>`).join('');
        const estado = e.confirmado ? `<span class="pill pill-green">${e.origen === 'guardado' ? 'Guardado' : 'Confirmado'}</span>` : (e.rodeo_id ? '<span class="pill pill-gold">Sugerido</span>' : '<span class="pill pill-red">Sin asignar</span>');
        return `<tr><td>${fdEsc_(fdCampoNombre_(e.campo_id))}</td><td style="white-space:normal">${fdEsc_(e.notaOriginal || '(sin nota)')}</td><td class="tc">${usadas[k]}</td>
          <td><select class="fd-equiv-sel" data-k="${fdEsc_(k)}"><option value="">— Elegí —</option>${opts}</select></td><td>${estado}</td>
          <td>${!e.confirmado && e.rodeo_id ? `<button class="btn btn-secondary btn-sm fd-equiv-ok" data-k="${fdEsc_(k)}">Confirmar</button>` : ''}</td></tr>`;
      }).join('') + `</tbody></table></div></div>`;

    // 3. Movimientos
    const cuenta = {};
    st.items.forEach(it => { cuenta[it.estado] = (cuenta[it.estado] || 0) + 1; });
    const filtros = { pendientes: 'Para resolver (nuevos, falta rodeo, revisar, corregir producto)', todos: 'Todos', nuevo: 'Nuevos', posible_dup: '¿Ya cargado? (revisar)', otro_producto: 'Corregir producto', pendiente: 'Falta rodeo', revisar: 'Revisar', ya_cargado: 'Ya cargados', importado: 'Importados', descartado: 'Descartados', no_aplica: 'No se cargan' };
    const visibles = st.items.filter(it => st.filtro === 'todos' ? true : st.filtro === 'pendientes' ? ['nuevo', 'pendiente', 'revisar', 'otro_producto', 'posible_dup'].includes(it.estado) : it.estado === st.filtro);
    const selIds = Object.keys(st.sel).filter(k => st.sel[k]);
    const selGrabar = st.items.filter(it => st.sel[it.id] && it.estado === 'nuevo').length;
    const selDescartar = st.items.filter(it => st.sel[it.id] && ['nuevo', 'pendiente', 'revisar'].includes(it.estado)).length;
    const selCorregir = st.items.filter(it => st.sel[it.id] && it.estado === 'otro_producto').length;
    const selDupYa = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup').length;
    const selDupNuevo = st.items.filter(it => st.sel[it.id] && it.estado === 'posible_dup' && it.grabable).length;
    const yaCargadosSinHuella = st.items.filter(it => it.estado === 'ya_cargado' && it.registroId).length;
    h += `<div class="panel"><div class="panel-title">3. Movimientos de ${fdEsc_(rub.label.toLowerCase())}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${['nuevo', 'posible_dup', 'otro_producto', 'pendiente', 'revisar', 'ya_cargado', 'importado', 'descartado', 'no_aplica'].map(e => cuenta[e] ? fdEstadoPill_(e).replace('</span>', ': ' + cuenta[e] + '</span>') : '').join('')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <select id="fd-filtro">${Object.keys(filtros).map(k => `<option value="${k}" ${st.filtro === k ? 'selected' : ''}>${filtros[k]}</option>`).join('')}</select>
        <button class="btn btn-primary" id="fd-grabar" ${selGrabar && !st.grabando ? '' : 'disabled'}>${st.grabando ? 'Grabando…' : 'Grabar seleccionados (' + selGrabar + ')'}</button>
        <button class="btn btn-secondary" id="fd-descartar" ${selDescartar && !st.grabando ? '' : 'disabled'}>Descartar seleccionados (${selDescartar})</button>
        ${cuenta.posible_dup ? `<button class="btn btn-secondary" id="fd-dup-ya" ${selDupYa && !st.grabando ? '' : 'disabled'}>Ya cargado (${selDupYa})</button><button class="btn btn-secondary" id="fd-dup-nuevo" ${selDupNuevo && !st.grabando ? '' : 'disabled'}>Grabar como nuevo (${selDupNuevo})</button>` : ''}
        ${cuenta.otro_producto ? `<button class="btn btn-primary" id="fd-corregir" ${selCorregir && !st.grabando ? '' : 'disabled'}>Corregir producto (${selCorregir})</button>` : ''}
      </div>
      ${yaCargadosSinHuella ? `<p style="font-size:12px;color:var(--text3);margin:0 0 8px">Al grabar, los ${yaCargadosSinHuella} "Ya cargado" quedan registrados en la huella para no volver a ofrecerlos.</p>` : ''}
      <div style="overflow-x:auto"><table class="dt"><thead><tr><th class="tc"><input type="checkbox" id="fd-sel-todos"></th><th>Estado</th><th>Fecha</th><th>Tipo</th><th>Detalle</th><th class="tc">${fdEsc_(rub.unidad)}</th><th>Nota en Fielddata</th><th>Observación</th></tr></thead><tbody>` +
      (visibles.length ? visibles.map(it => {
        const seleccionable = ['nuevo', 'pendiente', 'revisar', 'otro_producto', 'posible_dup'].includes(it.estado);
        let detalle = '';
        if (it.clase === 'traslado') detalle = fdEsc_(fdCampoNombre_(it.origen)) + ' → ' + (it.destino ? fdEsc_(fdCampoNombre_(it.destino)) : 'varios campos');
        else if (it.clase === 'consumo') { const eq = st.equiv[it.equivKey]; detalle = fdEsc_(fdCampoNombre_(it.campo_id)) + ' — ' + (eq && eq.rodeo_id ? fdEsc_(fdRodeoNombre_(eq.rodeo_id)) : '<i>sin rodeo</i>'); }
        else detalle = fdEsc_(fdCampoNombre_(it.campo_id));
        return `<tr><td class="tc">${seleccionable ? `<input type="checkbox" class="fd-sel" data-id="${fdEsc_(it.id)}" ${st.sel[it.id] ? 'checked' : ''}>` : ''}</td>
          <td>${fdEstadoPill_(it.estado)}</td><td>${fd(it.fecha)}</td><td>${it.clase === 'traslado' ? 'Traslado' : it.clase === 'consumo' ? 'Consumo' : (rub.compras && !it.revisar ? 'Compra' : 'Ingreso')}</td>
          <td>${detalle}</td><td class="tc">${fn(it.cantidad)}</td>
          <td style="white-space:normal;max-width:260px">${fdEsc_(it.fuentes.map(f => f.nota || '—').join(' / '))}</td>
          <td style="white-space:normal;max-width:300px;font-size:12px;color:var(--text2)">${fdEsc_(it.motivo || '')}</td></tr>`;
      }).join('') : `<tr><td colspan="8" style="color:var(--text3)">No hay filas con este filtro.</td></tr>`) + `</tbody></table></div></div>`;
    // v263 -- Consumos del sistema sin par en Fielddata (solo se muestran)
    const solo = st.soloSistema || [];
    h += `<div class="panel"><div class="panel-title">4. Solo en el sistema <span class="pill ${solo.length ? 'pill-gold' : 'pill-green'}">${solo.length ? solo.length + ' consumos · ' + fn(solo.reduce((a, c) => a + (Number(c.cantidad) || 0), 0)) + ' ' + fdEsc_(rub.unidad.toLowerCase()) : 'ninguno'}</span></div>
      <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px">Consumos de ${fdEsc_(rub.label.toLowerCase())} del sistema, desde el ${fd(st.desde)}, que no coinciden con ninguna fila de Fielddata. No se borra ni se cambia nada desde acá. Si ya están cubiertos en Fielddata (con otra fecha o cantidad), tildalos y marcalos para que no aparezcan más.</p>` +
      (solo.length ? `<div style="margin-bottom:8px"><button class="btn btn-secondary" id="fd-solo-ya" ${solo.some(c => st.selSolo && st.selSolo[c.consumo_id]) && !st.grabando ? '' : 'disabled'}>Ya cubierto en Fielddata (${solo.filter(c => st.selSolo && st.selSolo[c.consumo_id]).length})</button></div>
        <div style="overflow-x:auto"><table class="dt"><thead><tr><th class="tc"><input type="checkbox" id="fd-solo-todos"></th><th>Fecha</th><th>Campo</th><th>Rodeo</th><th class="tc">${fdEsc_(rub.unidad)}</th><th>Observaciones</th><th class="tc">Id</th></tr></thead><tbody>` +
        solo.map(c => `<tr><td class="tc"><input type="checkbox" class="fd-solo-sel" data-id="${fdEsc_(c.consumo_id)}" ${st.selSolo && st.selSolo[c.consumo_id] ? 'checked' : ''}></td><td>${fd(c.fecha)}</td><td>${fdEsc_(fdCampoNombre_(c.campo_id))}</td><td>${fdEsc_(fdRodeoNombre_(c.rodeo_id))}</td><td class="tc">${fn(Number(c.cantidad) || 0)}</td><td style="white-space:normal;max-width:300px;font-size:12px">${fdEsc_(c.observaciones || '—')}</td><td class="tc">${fdEsc_(c.consumo_id)}</td></tr>`).join('') +
        `</tbody></table></div>` : '') + `</div>`;
    return h;
}

// v276 -- Una sola pantalla: los tres archivos (uno por campo, con todas las
// hojas), un resumen de lo que falta resolver en cada sección y las secciones
// una debajo de otra (se abre de a una). Cada sección conserva sus reglas,
// su fecha de corte y su control de duplicados.
const FD_ESTADO_RUBRO_ = ['items', 'sel', 'filtro', 'hacOpts', 'soloSistema', 'selSolo', 'desde', 'prodId', 'error', 'hacSolo', 'hacCambiosLote', 'equivVisibles'];
const FD_PEND_ = ['nuevo', 'posible_dup', 'pendiente', 'revisar', 'otro_producto'];
function fdGuardarRubro_(st) { st.porRubro = st.porRubro || {}; const o = {}; FD_ESTADO_RUBRO_.forEach(k => { o[k] = st[k]; }); st.porRubro[st.rubro] = o; }
function fdCargarRubro_(st, k) {
  st.porRubro = st.porRubro || {};
  const o = st.porRubro[k] || {};
  st.rubro = k;
  FD_ESTADO_RUBRO_.forEach(x => { st[x] = o[x]; });
  if (!st.sel) st.sel = {};
  if (!st.filtro) st.filtro = 'pendientes';
  if (!st.hacOpts) st.hacOpts = {};
  st.desde = fdCorte_(k);
}
// Filas del archivo que le tocan a cada sección (desde su fecha de corte)
function fdFilasRubro_(k) {
  const st = S.fd, rub = FD_RUBROS_[k], corte = fdCorte_(k);
  let n = 0;
  st.archivos.forEach(a => a.filas.forEach(f => {
    if (!f.fecha || f.fecha < corte) return;
    if (rub.hacienda) { if (fdNorm_(f.area) === 'movimientos de hacienda' && FD_HAC_MOVS_[fdNorm_(f.movimiento)]) n++; }
    else if (rub.trat) { if (f.formato === 'tratamientos') n++; }
    else if (fdNorm_(f.area) === 'insumos' && rub.esDelRubro(fdNorm_(f.insumo))) n++;
  }));
  return n;
}
function fdAnalizarTodo_() {
  const st = S.fd; if (!st) return;
  const abierto = FD_RUBROS_[st.rubro] ? st.rubro : 'rollos';
  if (st.items !== undefined) fdGuardarRubro_(st);
  st.resumen = {};
  Object.keys(FD_RUBROS_).forEach(k => {
    fdCargarRubro_(st, k);
    const filas = fdFilasRubro_(k);
    if (!filas) { st.items = []; st.error = ''; st.soloSistema = []; st.hacSolo = []; }
    else { try { fdAnalizar_(); } catch (e) { st.items = []; st.error = 'Error al analizar: ' + e.message; console.error(e); } }
    fdGuardarRubro_(st);
    const cuenta = {};
    (st.items || []).forEach(it => { cuenta[it.estado] = (cuenta[it.estado] || 0) + 1; });
    const porClase = {};
    (st.items || []).filter(it => FD_PEND_.includes(it.estado)).forEach(it => { porClase[it.clase] = (porClase[it.clase] || 0) + 1; });
    st.resumen[k] = { filas, cuenta, porClase, pend: FD_PEND_.reduce((s, e) => s + (cuenta[e] || 0), 0), error: st.error,
      solo: rub_solo_(st, k) };
  });
  fdCargarRubro_(st, abierto);
  st.analizado = true;
  function rub_solo_(st2, k) { return FD_RUBROS_[k].hacienda ? (st2.hacSolo || []).length : FD_RUBROS_[k].trat ? 0 : (st2.soloSistema || []).length; }
}
function fdAbrirSeccion_(k) {
  const st = S.fd;
  if (st.items !== undefined) fdGuardarRubro_(st);
  if (st.abierto === k) { st.abierto = ''; render(); return; }
  st.abierto = k;
  fdCargarRubro_(st, k);
  render();
  const el = document.getElementById('fd-sec-' + k);
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function fdSincronizarEquivGuardadas_() {
  const st = S.fd; if (!st) return;
  (S.cache.fielddata_equivalencias || []).forEach(e => {
    let k = null;
    if (e.tipo === 'rodeo_nota') k = String(e.campo_id) + '|' + String(e.texto);
    else if (e.tipo === 'hac_rodeo') k = 'hac|' + e.campo_id + '|' + e.texto;
    if (k && st.equiv[k]) { st.equiv[k].origen = 'guardado'; st.equiv[k].confirmado = true; st.equiv[k].rodeo_id = String(e.destino_id); }
    if (e.tipo === 'trat_producto' && st.tratProd && st.tratProd[e.texto]) st.tratProd[e.texto] = { producto_id: String(e.destino_id), origen: 'guardado', confirmado: true };
  });
}
function fdDetalleResumen_(k, r) {
  const L = { traslado: 'Traslados', consumo: 'Consumos', ingreso: 'Compras', paricion: 'Nacimientos', nacido_muerto: 'Nacidos muertos', muerte_ternero: 'Muertes de terneros', muerte: 'Muertes', aborto: 'Abortos', venta: 'Ventas', recat: 'Recategorizaciones', traslado_campo: 'Traslados entre campos', destete: 'Destetes', trat: 'Medicamentos', trat_evento: 'Tratamientos sin producto' };
  return Object.keys(r.porClase).map(c => (L[c] || c) + ': ' + r.porClase[c]).join(' · ');
}
