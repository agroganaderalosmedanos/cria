
// ═══════════════════════════════════════════════════════════════════════
// v278 -- IMPORTAR FACTURAS DE VETERINARIA (paso 1: lectura, sin grabar)
// Se suben los PDF, se leen con pdf.js (cdnjs) y se muestra cada factura con
// sus líneas, la clasificación propuesta y el control contra el neto. No se
// graba nada todavía: la grabación llega en la próxima versión.
// ═══════════════════════════════════════════════════════════════════════
const FV_CUIT_PROPIO_ = '30716775360';
const FV_PDFJS_ = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

function fvNum_(t) {
  let s = String(t || '').replace(/[$\s]/g, '');
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) {
    if (c > p) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (c >= 0) {
    const dec = s.length - c - 1;
    if ((s.match(/,/g) || []).length === 1 && dec !== 3) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (p >= 0) {
    const dec = s.length - p - 1;
    if ((s.match(/\./g) || []).length > 1 || dec === 3) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return isNaN(n) ? null : n;
}

// Renglones de una página: agrupa los textos por altura y los ordena por x.
function fvRenglones_(items) {
  const its = items.filter(i => String(i.s).trim() !== '').slice().sort((a, b) => b.y - a.y || a.x - b.x);
  const rs = [];
  its.forEach(i => {
    let r = rs.find(r => Math.abs(r.y - i.y) <= 2.5);
    if (!r) { r = { y: i.y, its: [] }; rs.push(r); }
    r.its.push(i);
  });
  rs.sort((a, b) => b.y - a.y);
  return rs.map(r => {
    r.its.sort((a, b) => a.x - b.x);
    let txt = '', fin = null;
    r.its.forEach(i => {
      if (fin !== null) txt += (i.x - fin > 6 ? '  ' : (i.x - fin > 0.8 ? ' ' : ''));
      txt += String(i.s);
      fin = i.x + (i.w || 0);
    });
    return txt.replace(/\s+$/, '');
  });
}

function fvFechaIso_(d, m, a) { return a + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2); }

function fvCabecera_(lineas) {
  const txt = lineas.join('\n');
  const cab = { proveedor: '', cuit: '', pv: '', nro: '', fecha: '', neto: null, total: null };
  const cuits = [];
  (txt.match(/\b(?:20|23|24|27|30|33|34)-?\d{8}-?\/?\d\b/g) || []).forEach(c => { const d = c.replace(/\D/g, ''); if (d.length === 11 && d !== FV_CUIT_PROPIO_ && !cuits.includes(d)) cuits.push(d); });
  cab.cuit = cuits[0] || '';
  let m = txt.match(/Punto de Venta:\s*(\d+)[\s\S]{0,40}?Comp\.?\s*Nro:\s*(\d+)/i)
    || txt.match(/(?:FC|Factura|Numero|Número|N[°º])\s*[A-C]?\s*:?\s*(\d{4,5})\s*-\s*(\d{6,8})/i)
    || txt.match(/\b(\d{4,5})\s*-\s*(\d{8})\b/);
  if (m) { cab.pv = String(Number(m[1])); cab.nro = String(Number(m[2])); }
  m = txt.match(/Fecha de Emisi[oó]n:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i) || txt.match(/Emisi[oó]n:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i) || txt.match(/\bFecha\s*:?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
  // v282 -- Villa y Moreno: "FECHA" en un renglón y la fecha en el siguiente
  if (!m) m = txt.match(/\bFECHA\b[\s\S]{0,300}?\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/i);
  if (m) cab.fecha = fvFechaIso_(m[1], m[2], m[3]);
  const rs = lineas.find(l => /Raz[oó]n Social:/i.test(l));
  if (rs) cab.proveedor = rs.replace(/.*Raz[oó]n Social:\s*/i, '').split(/\s{2,}/)[0].trim();
  if (!cab.proveedor) {
    const prohib = /FACTURA|ORIGINAL|DUPLICADO|TRIPLICADO|Page|P[aá]g\.|Numero|Número|Cod\.|C[oó]d\.|Emisi|Fecha|C\.U\.I\.T|CUIT|Ingresos|Ing\.|Inicio|Tel\.|Cliente|Domicilio|I\.V\.A|IVA|^\s*[A-C]\s*$|^\s*RI\b|\d{2}:\d{2}/i;
    const cand = lineas.slice(0, 15).map(l => l.split(/\s{2,}/)[0].trim()).find(l => l.length > 4 && /[A-ZÁÉÍÓÚÑ]{3}/.test(l) && !prohib.test(l));
    cab.proveedor = cand || '';
  }
  let neto = null;
  lineas.forEach(l => {
    const mm = l.match(/Neto\s*%\s*[\d.,]+\s+([\d.,]+)/i);
    if (mm) neto = (neto || 0) + (fvNum_(mm[1]) || 0);
  });
  if (neto === null) { const mm = txt.match(/Importe Neto Gravado:\s*\$?\s*([\d.,]+)/i); if (mm) neto = fvNum_(mm[1]); }
  if (neto === null) {
    const i = lineas.findIndex(l => /SUBTOTAL/i.test(l) && /I\.?V\.?A/i.test(l));
    if (i >= 0 && lineas[i + 1]) { const ns = lineas[i + 1].trim().split(/\s+/).map(fvNum_).filter(n => n !== null); if (ns.length) neto = ns[0]; }
  }
  if (neto === null) { const mm = txt.match(/\bSubtotal\s*:\s*\$?\s*([\d.,]+)/i); if (mm) neto = fvNum_(mm[1]); } // v282
  cab.neto = neto;
  const mt = txt.match(/(?:Importe Total|(?<![a-z])TOTAL)\s*:?\s*\$?\s*([\d.,]+)\s*$/im) || txt.match(/\$\s*([\d.,]{4,})\s*$/m);
  if (mt) cab.total = fvNum_(mt[1]);
  return cab;
}

function fvLineas_(lineas) {
  const ini = lineas.findIndex(l => /DESCRIPCI[OÓ]N|Producto\s*\/\s*Servicio/i.test(l));
  if (ini < 0) return [];
  let fin = lineas.findIndex((l, i) => i > ini && (/^\s*(SUBTOTAL|Exento|Importe Otros Tributos|Importe Neto|Neto\s*%)/i.test(l) || /SUBTOTAL\s+DESCUENTO/i.test(l)));
  if (fin < 0) fin = lineas.length;
  const cuerpo = lineas.slice(ini + 1, fin).filter(l => l.trim() !== '' && !/^\s*(Alicuota|IVA|Subtotal c\/IVA)\s*$/i.test(l));
  const conLote = /Lote|Serie/i.test(lineas[ini]); // v282 -- facturas con columnas Lote/Serie y Vencimiento
  const bloques = [];
  cuerpo.forEach(l => {
    // v282 -- código de artículo al principio (ej. "ENDC0034  4  FR  DECTOMAX…")
    const t = l.trim().replace(/^[A-Z]{2,}\d{2,}[A-Z0-9]*\s+(?=\d)/, '');
    if (/^\d+(?:[.,]\d+)?\s+\S/.test(t)) bloques.push([t]);
    else if (bloques.length) bloques[bloques.length - 1].push(t);
  });
  return bloques.map(b => fvLinea_(b, conLote));
}

function fvLinea_(bloque, conLote) {
  const texto = bloque.join(' ');
  const toks = texto.split(/\s+/);
  const nums = [];
  toks.forEach((t, i) => {
    if (/%/.test(t)) return;
    if (/^\(?\d{1,2}\/\d{1,2}(\/\d{2,4})?\)?\)?$/.test(t)) return;
    const n = fvNum_(t);
    if (n !== null) nums.push({ i, n });
  });
  // total = cantidad × unitario (tolerancia 1%); se toma el último total que cierra.
  let mejor = null;
  for (let a = nums.length - 1; a >= 0 && !mejor; a--)
    for (let b = a - 1; b >= 0 && !mejor; b--)
      for (let c = b - 1; c >= 0 && !mejor; c--) {
        const q = nums[c].n, u = nums[b].n, t = nums[a].n;
        if (q > 0 && u > 0 && t > 0 && Math.abs(q * u - t) <= Math.max(1, t * 0.01)) mejor = { q: nums[c], u: nums[b], t: nums[a] };
      }
  const usados = new Set();
  let cant = null, total = 0;
  if (mejor) { cant = mejor.q.n; total = mejor.t.n; [mejor.q, mejor.u, mejor.t].forEach(x => usados.add(x.i)); }
  else if (nums.length) { cant = nums[0].n; usados.add(nums[0].i); }
  let desc = toks.filter((t, i) => {
    if (usados.has(i) || /%/.test(t) || /^unidades?$/i.test(t)) return false;
    if (mejor && i > mejor.u.i && fvNum_(t) !== null) return false;
    return true;
  });
  while (desc.length && /^\d+$/.test(desc[0])) desc.shift();
  if (conLote) {
    // v282 -- unidad de venta suelta (FR, UN…) y el número de lote al final de la descripción
    while (desc.length && /^(FR|UN|UNI|KG|LT|BOL|CJ|ENV)$/i.test(desc[0])) desc.shift();
    while (desc.length > 1 && /\d/.test(desc[desc.length - 1]) && !/^x$/i.test(desc[desc.length - 2])) desc.pop();
  }
  desc = desc.join(' ').replace(/\s+/g, ' ').trim();
  const mf = conLote ? null : desc.match(/\(?\b(\d{1,2})\/(\d{1,2})\b\)?/);
  return { cant, unit: cant ? total / cant : 0, total, desc, fechaDesc: mf ? mf[1] + '/' + mf[2] : '', presentacion: fvPresentacion_(desc), texto };
}

// "X 500ML", "x 1L", "X 50 ML.", "x 40 dosis", "x 100 uni" -> contenido por frasco/envase
function fvPresentacion_(desc) {
  // v282 -- la unidad puede venir pegada a la marca ("x 100 mlBayer"): se corta en la mayúscula
  const m = String(desc).match(/\b[xX]\s*(\d+(?:[.,]\d+)?)\s*(ml|ML|Ml|cc|CC|lts?|LTS?|Lts?|l|L|litros?|LITROS?|dosis|DOSIS|ds|DS|un|UN|uni|UNI|unid|UNID|unidades|UNIDADES)(?![a-z])\.?/);
  if (!m) return null;
  const n = fvNum_(m[1]); const u = m[2].toLowerCase();
  if (n === null) return null;
  if (/^(l|lt|lts|litro|litros)$/.test(u)) return { cant: n * 1000, unidad: 'cc', texto: m[0].trim() };
  if (/^(ml|cc)$/.test(u)) return { cant: n, unidad: 'cc', texto: m[0].trim() };
  if (/^(dosis|ds)$/.test(u)) return { cant: n, unidad: 'dosis', texto: m[0].trim() };
  return { cant: n, unidad: 'unidad', texto: m[0].trim() };
}

function fvLeerPaginas_(paginas) {
  const facturas = [];
  paginas.forEach((items, ip) => {
    const renglones = fvRenglones_(items);
    const cab = fvCabecera_(renglones);
    const lineas = fvLineas_(renglones);
    const clave = cab.cuit + '|' + cab.pv + '-' + cab.nro;
    // Original / duplicado / triplicado: la misma factura en otra página se ignora.
    if (cab.nro && facturas.some(f => f.clave === clave)) return;
    if (!lineas.length && facturas.length) return;
    facturas.push(Object.assign(cab, { clave, lineas, renglones, pagina: ip + 1 }));
  });
  return facturas;
}

function fvCargarPdfjs_() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = FV_PDFJS_ + 'pdf.min.js';
    s.onload = () => { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = FV_PDFJS_ + 'pdf.worker.min.js'; ok(window.pdfjsLib); } catch (e) { mal(e); } };
    s.onerror = () => mal(new Error('No se pudo cargar el lector de PDF (pdf.js). Revisá la conexión.'));
    document.head.appendChild(s);
  });
}

async function fvLeerArchivo_(file) {
  const lib = await fvCargarPdfjs_();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await lib.getDocument({ data }).promise;
  const paginas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    paginas.push(tc.items.map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })));
  }
  return fvLeerPaginas_(paginas);
}

// Clasificación propuesta de cada línea.
//   med   = medicamento -> compra del producto (cantidad = envases × contenido)
//   gasto = Veterinaria sin stock (IATF, caravanas, agujas, pinza...) -> Cría
//   hon   = Honorarios veterinarios
//   no    = no es veterinaria (estructura) -> no se graba
//   rev   = no se reconoce -> a revisar
const FV_CLASES_ = { med: 'Medicamento', gasto: 'Gasto veterinaria', hon: 'Honorarios', no: 'No va (estructura)', rev: 'Revisar' };
function fvNormTxt_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function fvProductoDe_(desc) {
  const d = ' ' + fvNormTxt_(desc).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const prods = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.categoria === 'Veterinaria');
  let mejor = null, largo = 0;
  prods.forEach(p => {
    const pal = fvNormTxt_(String(p.nombre).replace(/\(.*?\)/g, '')).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w.length >= 4);
    if (!pal.length) return;
    const w = pal[0];
    if (d.indexOf(' ' + w + ' ') !== -1 && w.length > largo) { mejor = p; largo = w.length; }
    // v282 -- nombre pegado: "Tilo Plus" ↔ "TILOPLUS", "Baytril Max" ↔ "BAYTRIL MAX 10%"
    const comp = fvNormTxt_(String(p.nombre).replace(/\(.*?\)/g, '')).replace(/[^a-z0-9]+/g, '');
    if (comp.length >= 5 && d.replace(/\s+/g, '').indexOf(comp) !== -1 && comp.length > largo) { mejor = p; largo = comp.length; }
  });
  return mejor;
}
function fvClasificar_(l) {
  const d = fvNormTxt_(l.desc);
  if (/aislador|alambre|poste|varilla|tranquera|boyero|torniquete|tensor/.test(d)) return { clase: 'no' };
  // v285 -- elementos varios primero (ej. "CUCHILLA RETIRAR CARV" no es retirar dispositivo)
  if (/carav|aguja|jeringa|pinza|anillo|goma|cuchilla|guante|aplicador|pistola|marcador|pintura|crayon/.test(d)) return { clase: 'gasto', motivo: 'Elementos varios', iatf: false };
  // v285 -- colocar/retirar dispositivos e inseminar = trabajo del veterinario: honorarios de IATF
  if (/(coloc|retir).{0,15}\bdisp|insemin/.test(d)) return { clase: 'hon', motivo: 'IATF', iatf: true };
  if (/iatf|dispositivo|\bdisp\b|vaina|gnrh|gonaxal|celo test|semen|pajuela|estradiol|benzoato|cipionato|prostaglandin/.test(d)) return { clase: 'gasto', motivo: 'IATF', iatf: true };
  if (/tacto|necropsia|analisis|laboratorio|viatico|movilidad|honorario|consulta|visita|ecograf|raspaje|sangrado/.test(d)) return { clase: 'hon', iatf: false };
  const p = fvProductoDe_(l.desc);
  if (p) return { clase: 'med', producto: p };
  if (l.presentacion) return { clase: 'med', producto: null };
  return { clase: 'rev' };
}

// v279 -- Grabación de medicamentos desde la factura (Crist, 08/11/2026):
// - Remedios (Nacho NO carga ingresos en Fielddata): la factura da el ingreso
//   al stock con su precio. Si hay entradas "Falta precio" (las crea el
//   importador de Tratamientos cuando se usa un remedio sin stock) desde el
//   01/10/2026, la factura les pone el precio y entra al stock solo el resto.
// - Productos con stock en Fielddata (rumex, sales, calostro...): la factura
//   NO suma stock; solo deja el precio (compra con cantidad 0, como "Actualizar
//   precio") y completa el precio de las entradas sin precio.
// - Cada compra grabada lleva "[fac:<cantidad facturada>]" en observaciones:
//   de ahí sale el control "facturado / usado / stock".
// Honorarios y gastos de veterinaria se graban en la próxima versión.
const FV_DESDE_ = '2026-10-01';
function fvHuellaFac_(f) { return 'fac|' + f.cuit + '|' + f.pv + '-' + f.nro; }
function fvHuellaLinea_(f, j) { return fvHuellaFac_(f) + '|' + j; }
function fvClaveDesc_(d) { return fvNormTxt_(d).replace(/\(?\b\d{1,2}\/\d{1,2}\b\)?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function fvEquivProd_(desc) {
  const k = fvClaveDesc_(desc);
  const e = (S.cache.fielddata_equivalencias || []).find(x => String(x.tipo) === 'fac_prod' && String(x.texto) === k);
  return e ? String(e.destino_id) : '';
}
function fvProdPorId_(id) { return ((S.catalogs && S.catalogs.productos) || []).find(p => String(p.producto_id) === String(id)) || null; }
function fvEsStockFD_(p) {
  if (!p) return false;
  return Object.keys(FD_RUBROS_).some(k => { const r = FD_RUBROS_[k]; return !r.hacienda && !r.trat && r.producto(p); });
}
function fvNombreNuevo_(desc) {
  // v282 -- el nombre es lo que está antes de la presentación ("DECTOMAX x 500 ml.Pfizer" -> "Dectomax")
  let s = String(desc).replace(/\(?\b\d{1,2}\/\d{1,2}\b\)?/g, ' ');
  const m = s.match(/\b[xX]\s*\d+(?:[.,]\d+)?\s*(ml|ML|Ml|cc|CC|lts?|LTS?|Lts?|l|L|litros?|LITROS?|dosis|DOSIS|ds|DS|un|UN|uni|UNI|unid|UNID|unidades|UNIDADES)(?![a-z])/);
  if (m && m.index > 2) s = s.slice(0, m.index);
  s = s.replace(/\s+/g, ' ').trim();
  return s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
}
function fvFaltaPrecio_(pid) {
  return (S.cache.compras_insumos || []).filter(c => String(c.producto_id) === String(pid) && Number(c.cantidad) > 0 && !(Number(c.precio_unitario) > 0) && String(c.fecha || '') >= FV_DESDE_)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || Number(a.compra_id) - Number(b.compra_id));
}
// Estado inicial de cada línea (producto propuesto, contenido del envase, precio).
function fvPrepararLinea_(l) {
  if (l._prep) return;
  l._prep = true;
  const c = fvClasificar_(l);
  l.clase = c.clase; l.motivo = c.motivo || ''; l.iatf = !!c.iatf;
  if (c.clase === 'gasto') return; // v285 -- siempre Cría, global
  if (c.clase === 'hon') { l.act = 'cria'; return; } // v281 -- honorarios: solo la actividad (Crist, 08/11/2026)
  if (c.clase !== 'med') return;
  const eq = fvEquivProd_(l.desc);
  l.prod = eq && fvProdPorId_(eq) ? eq : (c.producto ? String(c.producto.producto_id) : '__nuevo');
  l.nuevoNombre = fvNombreNuevo_(l.desc);
  l.nuevaUnidad = l.presentacion ? l.presentacion.unidad : 'unidad';
  l.envase = l.presentacion ? l.presentacion.cant : 1;
  l.precioU = null;
}
function fvLineaCalc_(l) {
  const qty = Math.round((Number(l.cant) || 0) * (Number(l.envase) || 0) * 10000) / 10000;
  const precioAuto = qty > 0 ? (Number(l.total) || 0) / qty : 0;
  const precioU = l.precioU != null && l.precioU !== '' ? Number(l.precioU) : precioAuto;
  const prod = l.prod && l.prod !== '__nuevo' ? fvProdPorId_(l.prod) : null;
  const unidad = prod ? (prod.unidad || '') : l.nuevaUnidad;
  return { qty, precioU, precioAuto, prod, unidad, stockFD: fvEsStockFD_(prod) };
}
// Plan de grabación de las líneas seleccionadas (en orden): qué entradas sin
// precio completa cada una y cuánto entra al stock.
function fvPlan_() {
  const st = S.fv, hechas = new Set((S.cache.fielddata_importados || []).map(h => String(h.huella)));
  const usadas = new Set();
  const plan = [];
  st.facturas.forEach((f, fi) => f.lineas.forEach((l, j) => {
    if (!['med', 'hon', 'no', 'gasto'].includes(l.clase) || !l.sel || hechas.has(fvHuellaLinea_(f, j))) return;
    if (st.facturas.findIndex(x => x.clave === f.clave) !== fi) return; // repetida en esta carga
    // v281 -- honorarios (solo actividad, sin campo) y líneas de estructura (se descartan)
    // v285 -- sin importe (ej. "CUCHILLA RETIRAR CARV" $0): se descarta
    if ((l.clase === 'hon' || l.clase === 'gasto') && !(Number(l.total) > 0)) { plan.push({ f, fi, l, j, tipo: 'no', error: '' }); return; }
    if (l.clase === 'gasto') { plan.push({ f, fi, l, j, tipo: 'gasto', error: !f.fecha ? 'La factura no tiene fecha.' : '' }); return; }
    if (l.clase === 'hon') { plan.push({ f, fi, l, j, tipo: 'hon', error: !f.fecha ? 'La factura no tiene fecha.' : (!(Number(l.total) > 0) ? 'La línea no tiene importe.' : (!l.act ? 'Elegí la actividad.' : '')) }); return; }
    if (l.clase === 'no') { plan.push({ f, fi, l, j, tipo: 'no', error: '' }); return; }
    const c = fvLineaCalc_(l);
    const p = { f, fi, l, j, tipo: 'med', calc: c, absorber: [], entra: 0, error: '' };
    if (!l.prod) p.error = 'Elegí el producto.';
    else if (l.prod === '__nuevo' && !String(l.nuevoNombre || '').trim()) p.error = 'Poné el nombre del producto nuevo.';
    else if (!(c.qty > 0)) p.error = 'Falta el contenido del envase.';
    else if (!(c.precioU > 0)) p.error = 'Falta el precio.';
    else if (!f.fecha) p.error = 'La factura no tiene fecha.';
    if (!p.error && c.prod) {
      let resto = c.qty;
      fvFaltaPrecio_(c.prod.producto_id).forEach(x => {
        if (usadas.has(String(x.compra_id)) || resto <= 0) return;
        const q = Number(x.cantidad) || 0;
        if (!c.stockFD && q > resto + 0.0001) return; // remedios: solo entradas que entran enteras en lo facturado
        usadas.add(String(x.compra_id)); p.absorber.push(x); resto -= q;
      });
      p.entra = c.stockFD ? 0 : Math.max(0, Math.round(resto * 10000) / 10000);
    } else if (!p.error) p.entra = c.qty;
    plan.push(p);
  }));
  return plan;
}

function buildImportarFacturas() {
  if (!S.fv) S.fv = { facturas: [], errores: [], leyendo: false, grabando: false, log: [] };
  const st = S.fv;
  const hechas = new Set((S.cache.fielddata_importados || []).map(h => String(h.huella)));
  const campos = (S.catalogs && S.catalogs.campos) || [];
  const fm = n => '$ ' + fn(Math.round((Number(n) || 0) * 100) / 100, 2);
  const fq = n => fn(n, Number(n) % 1 ? 2 : 0);
  let h = `<div class="panel">
    <div class="panel-title">1. Facturas (PDF)</div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px;line-height:1.55">Subí las facturas de veterinaria en PDF (desde el ${fd(FV_DESDE_)}). Cada línea se clasifica en <b>medicamento</b>, <b>gasto de veterinaria</b> (IATF, caravanas, agujas…), <b>honorarios</b> o <b>no va</b> (estructura). Todo sin IVA. Se graban los <b>medicamentos</b> (los remedios entran al stock con el precio de la factura; los productos que lleva Fielddata —rumex, sales…— solo toman el precio), los <b>honorarios</b> (con la actividad, en la línea aparte del margen), los <b>gastos de veterinaria</b> (IATF y elementos varios: a Veterinaria de Cría, sin rodeo) y se descartan las líneas de <b>estructura</b>. "Es de IATF" marca lo que suma al Costo IATF; se puede cambiar después en Sueldos.</p>
    <div class="fgrid"><div class="fg"><label>Facturas (.pdf)</label><input type="file" id="fv-files" accept=".pdf,application/pdf" multiple ${st.leyendo || st.grabando ? 'disabled' : ''}></div></div>
    ${st.leyendo ? '<div style="margin-top:8px;font-size:12.5px;color:var(--text2)">⏳ Leyendo…</div>' : ''}
    ${st.facturas.length ? `<div style="margin-top:10px"><button class="btn btn-secondary btn-sm" id="fv-limpiar">Quitar todas</button></div>` : ''}
    ${st.errores.length ? `<ul style="margin:10px 0 0;padding-left:18px;font-size:12.5px;color:var(--red)">${st.errores.map(e => `<li>${fdEsc_(e)}</li>`).join('')}</ul>` : ''}
  </div>`;
  if (st.log && st.log.length) h += `<div class="panel"><div class="panel-title">Resultado de la última grabación</div><ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.6">${st.log.map(l => `<li style="color:${l.ok ? 'var(--text)' : 'var(--red)'}">${fdEsc_(l.txt)}</li>`).join('')}</ul></div>`;
  if (st.facturas.length) {
    st.facturas.forEach(f => f.lineas.forEach(fvPrepararLinea_));
    // Resumen
    h += `<div class="panel"><div class="panel-title">Resumen <span class="pill pill-gold">${st.facturas.length} factura${st.facturas.length === 1 ? '' : 's'}</span></div>
      <div style="overflow-x:auto"><table class="dt"><thead><tr><th>Proveedor</th><th>Factura</th><th>Fecha</th><th class="tr">Neto factura</th><th class="tr">Suma de líneas</th><th class="tc">Control</th><th>Estado</th></tr></thead><tbody>` +
      st.facturas.map(f => {
        const suma = f.lineas.reduce((a, l) => a + (Number(l.total) || 0), 0);
        const ok = f.neto !== null && Math.abs(suma - f.neto) <= 1;
        const nHechas = f.lineas.filter((l, j) => hechas.has(fvHuellaLinea_(f, j))).length;
        const dup = st.facturas.filter(x => x.clave === f.clave).length > 1;
        const estado = dup ? '<span class="pill pill-red">Repetida en esta carga</span>'
          : nHechas === f.lineas.length ? '<span class="pill pill-gold">Ya importada</span>'
          : nHechas ? `<span class="pill pill-gold">Parcial (${nHechas} de ${f.lineas.length} líneas)</span>` : '<span class="pill pill-green">Nueva</span>';
        return `<tr><td><b>${fdEsc_(f.proveedor || '—')}</b><div style="font-size:11px;color:var(--text3)">CUIT ${fdEsc_(f.cuit || '—')} · ${fdEsc_(f.archivo)}</div></td>
          <td>${f.nro ? fdEsc_(f.pv + '-' + f.nro) : '<span style="color:var(--red)">sin número</span>'}</td><td>${f.fecha ? fd(f.fecha) : '<span style="color:var(--red)">sin fecha</span>'}</td>
          <td class="tr">${f.neto === null ? '<span style="color:var(--red)">no lo encontré</span>' : fm(f.neto)}</td><td class="tr">${fm(suma)}</td>
          <td class="tc">${ok ? '<span class="pill pill-green">✓ cierra</span>' : `<span class="pill pill-red">difiere${f.neto !== null ? ' ' + fm(suma - f.neto) : ''}</span>`}</td><td>${estado}</td></tr>`;
      }).join('') + `</tbody></table></div></div>`;
    // Plan (para mostrar en cada línea qué va a pasar)
    const plan = fvPlan_();
    const planDe = (fi, j) => plan.find(p => p.fi === fi && p.j === j);
    const prodsVet = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.categoria === 'Veterinaria');
    const prodsOtros = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.categoria !== 'Veterinaria');
    const nSel = plan.length, nErr = plan.filter(p => p.error).length;
    st.facturas.forEach((f, fi) => {
      const suma = f.lineas.reduce((a, l) => a + (Number(l.total) || 0), 0);
      const ok = f.neto !== null && Math.abs(suma - f.neto) <= 1;
      const dup = st.facturas.findIndex(x => x.clave === f.clave) !== fi;
      h += `<div class="panel"><div class="panel-title">${fdEsc_(f.proveedor || 'Proveedor sin nombre')} — ${fdEsc_(f.pv + '-' + f.nro)} <span style="font-weight:400;color:var(--text2);font-size:12.5px">· ${f.fecha ? fd(f.fecha) : 'sin fecha'}</span> ${ok ? '<span class="pill pill-green">✓ cierra con el neto</span>' : '<span class="pill pill-red">no cierra con el neto</span>'}</div>
        ${dup ? '<div style="font-size:12.5px;color:var(--red);margin-bottom:8px">Esta factura está dos veces en esta carga: se usa la primera.</div>' : ''}
        ${f.lineas.some(l => l.clase === 'med' && l.prod && l.prod !== '__nuevo' && esPorCampo_((fvProdPorId_(l.prod) || {}).por_campo)) ? `<div style="font-size:12.5px;margin-bottom:8px">Campo donde entra (hay un producto con stock por campo): <select class="fv-campo" data-f="${fi}">${campos.map(c => `<option value="${c.campo_id}" ${String(c.campo_id) === String(f.campo_id) ? 'selected' : ''}>${fdEsc_(c.nombre)}</option>`).join('')}</select></div>` : ''}
        <div style="overflow-x:auto"><table class="dt"><thead><tr><th></th><th class="tr">Cant.</th><th>Descripción</th><th class="tr">Total s/IVA</th><th>Va a</th><th>Producto</th><th>Contenido × envase</th><th class="tr">Precio por unidad</th><th>Qué se graba</th></tr></thead><tbody>` +
        f.lineas.map((l, j) => {
          const hecha = hechas.has(fvHuellaLinea_(f, j));
          const pill = { med: 'pill-green', gasto: 'pill-gold', hon: 'pill-gold', no: 'pill-red', rev: 'pill-red' }[l.clase];
          const attr = `data-f="${fi}" data-j="${j}"`;
          let celdas;
          if (hecha) celdas = `<td colspan="4" style="color:var(--text3)">Ya importada.</td>`;
          else if (l.clase === 'gasto' && !dup) {
            const p = planDe(fi, j);
            const mes = f.fecha ? f.fecha.slice(5, 7) + '/' + f.fecha.slice(0, 4) : '—';
            const iat = `<label style="font-size:12px;display:flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" class="fv-in" ${attr} data-k="iatf" ${l.iatf ? 'checked' : ''}> Es de IATF</label>`;
            celdas = `<td style="font-size:12.5px">🐄 Cría · global</td><td>${iat}</td><td style="font-size:12.5px;color:var(--text2)">Período ${mes}</td>
              <td style="white-space:normal;font-size:12.5px">${!l.sel ? '<span style="color:var(--text3)">No seleccionada.</span>' : (p && p.tipo === 'no' ? 'Sin importe: se descarta.' : (p && p.error ? `<span style="color:var(--red)">${fdEsc_(p.error)}</span>` : 'Veterinaria de Cría: <b>' + fm(l.total) + '</b>' + (l.iatf ? ' · suma al Costo IATF' : '') + '.'))}</td>`;
          }
          else if (l.clase === 'hon' && !dup) {
            const p = planDe(fi, j);
            const mes = f.fecha ? f.fecha.slice(5, 7) + '/' + f.fecha.slice(0, 4) : '—';
            const iat = `<label style="font-size:12px;display:flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" class="fv-in" ${attr} data-k="iatf" ${l.iatf ? 'checked' : ''}> Es de IATF</label>`;
            celdas = `<td><select class="fv-in" ${attr} data-k="act"><option value="">— Actividad —</option>${[['cria', 'Cría'], ['recria', 'Recría'], ['engorde', 'Terminación']].map(a => `<option value="${a[0]}" ${l.act === a[0] ? 'selected' : ''}>${a[1]}</option>`).join('')}</select></td><td>${iat}</td><td style="font-size:12.5px;color:var(--text2)">Período ${mes}</td>
              <td style="white-space:normal;font-size:12.5px">${!l.sel ? '<span style="color:var(--text3)">No seleccionada.</span>' : (p && p.tipo === 'no' ? 'Sin importe: se descarta.' : (p && p.error ? `<span style="color:var(--red)">${fdEsc_(p.error)}</span>` : 'Honorarios veterinarios de ' + ({ cria: 'Cría', recria: 'Recría', engorde: 'Terminación' }[l.act] || '—') + ': <b>' + fm(l.total) + '</b>' + (l.iatf ? ' · suma al Costo IATF' : '') + '.'))}</td>`;
          }
          else if (l.clase === 'no' && !dup) celdas = `<td colspan="4" style="font-size:12.5px;color:var(--text2)">${l.sel ? 'Gasto de estructura: <b>se descarta</b> (queda anotado para no volver a ofrecerlo).' : 'No seleccionada.'}</td>`;
          else if (l.clase !== 'med' || dup) celdas = `<td colspan="4" style="font-size:12.5px;color:var(--text2)">${dup ? 'Repetida.' : l.clase === 'rev' ? 'No la reconozco: se resuelve en la próxima versión.' : (l.motivo ? fdEsc_(l.motivo) + ' · ' : '') + 'Gasto de Cría: se graba en la próxima versión.'}</td>`;
          else {
            const c = fvLineaCalc_(l);
            const p = planDe(fi, j);
            const opt = (p2) => `<option value="${p2.producto_id}" ${String(p2.producto_id) === String(l.prod) ? 'selected' : ''}>${fdEsc_(p2.nombre)}${p2.unidad ? ' (' + fdEsc_(p2.unidad) + ')' : ''}</option>`;
            let sel = `<select class="fv-in" ${attr} data-k="prod" style="max-width:220px"><option value="">— Elegí —</option><option value="__nuevo" ${l.prod === '__nuevo' ? 'selected' : ''}>➕ Crear producto nuevo</option><optgroup label="Veterinaria">${prodsVet.map(opt).join('')}</optgroup><optgroup label="Otros">${prodsOtros.map(opt).join('')}</optgroup></select>`;
            if (l.prod === '__nuevo') sel += `<div style="margin-top:4px;display:flex;gap:4px"><input class="fv-in" ${attr} data-k="nuevoNombre" value="${fdEsc_(l.nuevoNombre)}" style="width:150px;padding:3px 5px"><select class="fv-in" ${attr} data-k="nuevaUnidad">${['cc', 'dosis', 'unidad', 'kg'].map(u => `<option ${u === l.nuevaUnidad ? 'selected' : ''}>${u}</option>`).join('')}</select></div>`;
            const aviso = c.prod && l.presentacion && c.prod.unidad && fvNormTxt_(c.prod.unidad) !== l.presentacion.unidad ? `<div style="color:var(--red);font-size:11.5px">El producto está en ${fdEsc_(c.prod.unidad)} y la factura en ${fdEsc_(l.presentacion.unidad)}.</div>` : '';
            const env = `${fq(l.cant)} × <input type="number" step="any" min="0" class="fv-in" ${attr} data-k="envase" value="${l.envase == null ? '' : l.envase}" style="width:70px;padding:3px 5px"> ${fdEsc_(c.unidad || '')}<div style="font-size:11.5px;color:var(--text2)">= ${fq(c.qty)} ${fdEsc_(c.unidad || '')}</div>${aviso}`;
            const pr = `<input type="number" step="any" min="0" class="fv-in" ${attr} data-k="precioU" value="${c.precioU ? Math.round(c.precioU * 10000) / 10000 : ''}" style="width:90px;padding:3px 5px">${l.precioU != null && Math.abs(c.precioU - c.precioAuto) > 0.0001 ? `<div style="font-size:11px;color:var(--gold-text,#8a6d1f)">factura: ${fm(c.precioAuto)}</div>` : ''}`;
            let que = '';
            if (!l.sel) que = '<span style="color:var(--text3)">No seleccionada.</span>';
            else if (!p) que = '';
            else if (p.error) que = `<span style="color:var(--red)">${fdEsc_(p.error)}</span>`;
            else {
              const abs = p.absorber.length ? `Pone precio a ${p.absorber.length} entrada${p.absorber.length > 1 ? 's' : ''} sin precio (${p.absorber.map(x => fd(x.fecha) + ': ' + fq(x.cantidad)).join(', ')}). ` : '';
              que = c.stockFD
                ? `Solo precio (el stock lo lleva Fielddata). ${abs}`
                : `${abs}${p.entra > 0 ? 'Entra al stock: <b>' + fq(p.entra) + ' ' + fdEsc_(c.unidad || '') + '</b>.' : 'No entra stock nuevo (ya estaba como entrada sin precio).'}`;
              if (l.prod === '__nuevo') que = 'Crea el producto "' + fdEsc_(l.nuevoNombre) + '". ' + que;
            }
            celdas = `<td>${sel}</td><td style="white-space:nowrap">${env}</td><td class="tr">${pr}</td><td style="white-space:normal;font-size:12.5px;min-width:200px">${que}</td>`;
          }
          const chk = !hecha && ['med', 'hon', 'no', 'gasto'].includes(l.clase) && !dup ? `<input type="checkbox" class="fv-in" ${attr} data-k="sel" ${l.sel ? 'checked' : ''}>` : '';
          return `<tr><td>${chk}</td><td class="tr">${l.cant === null ? '—' : fq(l.cant)}</td><td style="white-space:normal">${fdEsc_(l.desc)}${l.fechaDesc ? ` <span style="color:var(--text3);font-size:11px">(${fdEsc_(l.fechaDesc)})</span>` : ''}</td>
            <td class="tr">${fm(l.total)}</td><td><span class="pill ${pill}">${FV_CLASES_[l.clase]}</span></td>${celdas}</tr>`;
        }).join('') + `</tbody><tfoot><tr><td colspan="3" class="tr"><b>Suma de líneas</b></td><td class="tr"><b>${fm(suma)}</b></td><td colspan="5" style="font-size:12.5px;color:var(--text2)">Neto de la factura: ${f.neto === null ? '—' : fm(f.neto)}${f.total ? ' · Total con IVA: ' + fm(f.total) : ''}</td></tr></tfoot></table></div>
        <details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--text3)">Ver el texto leído del PDF (página ${f.pagina})</summary><pre style="font-size:11px;white-space:pre-wrap;max-height:300px;overflow:auto;background:var(--bg2);padding:8px;border-radius:6px">${fdEsc_(f.renglones.join('\n'))}</pre></details>
        <div style="margin-top:6px"><button class="btn btn-secondary btn-sm fv-quitar" data-i="${fi}">Quitar esta factura</button></div></div>`;
    });
    h += `<div class="panel"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <button class="btn btn-primary" id="fv-grabar" ${nSel && !nErr && !st.grabando ? '' : 'disabled'}>${st.grabando ? '⏳ Grabando…' : 'Grabar seleccionados (' + nSel + ')'}</button>
      ${nErr ? `<span style="font-size:12.5px;color:var(--red)">Hay ${nErr} línea${nErr > 1 ? 's' : ''} seleccionada${nErr > 1 ? 's' : ''} con datos faltantes.</span>` : ''}</div></div>`;
  }
  h += fvControlHtml_();
  return h;
}

// Control de compras de veterinaria desde el 01/10/2026: facturado, recibido
// (Fielddata, para los productos que lleva Fielddata), usado y stock.
function fvControlHtml_() {
  const prods = ((S.catalogs && S.catalogs.productos) || []).filter(p => p.categoria === 'Veterinaria' || fvEsStockFD_(p));
  const compras = S.cache.compras_insumos || [], consumos = S.cache.consumos_insumos || [], ajustes = S.cache.ajustes_insumos || [];
  const fq = n => fn(n, Math.abs(Number(n)) % 1 ? 2 : 0);
  const filas = prods.map(p => {
    const id = String(p.producto_id);
    const cp = compras.filter(c => String(c.producto_id) === id), cs = consumos.filter(c => String(c.producto_id) === id), aj = ajustes.filter(a => String(a.producto_id) === id);
    const fac = cp.filter(c => String(c.fecha || '') >= FV_DESDE_).reduce((s, c) => { const m = String(c.observaciones || '').match(/\[fac:([\d.]+)\]/); return s + (m ? Number(m[1]) : 0); }, 0);
    const rec = cp.filter(c => String(c.fecha || '') >= FV_DESDE_ && Number(c.cantidad) > 0 && !/\[fac:/.test(String(c.observaciones || ''))).reduce((s, c) => s + (Number(c.cantidad) || 0), 0);
    const usado = cs.filter(c => String(c.fecha || '') >= FV_DESDE_).reduce((s, c) => s + (Number(c.cantidad) || 0), 0);
    const stock = cp.reduce((s, c) => s + (Number(c.cantidad) || 0), 0) - cs.reduce((s, c) => s + (Number(c.cantidad) || 0), 0) + aj.reduce((s, a) => s + (Number(a.cantidad) || 0), 0);
    const sp = cp.filter(c => Number(c.cantidad) > 0 && !(Number(c.precio_unitario) > 0));
    const spCant = sp.reduce((s, c) => s + (Number(c.cantidad) || 0), 0);
    if (!fac && !usado && !sp.length && !rec) return null;
    if (p.categoria !== 'Veterinaria' && !fac) return null; // alimentos (rollos, sales…): solo si ya hay facturas
    const fdStock = fvEsStockFD_(p);
    const avisos = [];
    if (fdStock) {
      if (fac - rec > 0.0001) avisos.push(`<span style="color:var(--red)">Faltan recibir ${fq(fac - rec)}</span>`);
      if (rec - fac > 0.0001) avisos.push(`<span style="color:var(--red)">Falta factura de ${fq(rec - fac)}</span>`);
    } else if (sp.length) {
      // v286 -- Si el producto ya tiene algún precio (una factura), los usos sin
      // factura se valorizan con ese precio: no es alarma. Lo anterior al inicio
      // del control no se muestra. Rojo solo si NO tiene ningún precio.
      const tienePrecio = cp.some(c => Number(c.precio_unitario) > 0);
      const spNuevas = sp.filter(c => String(c.fecha || '') >= FV_DESDE_);
      const vieja = (tienePrecio ? spNuevas : sp).map(c => String(c.fecha || '')).sort()[0];
      const cantAviso = (tienePrecio ? spNuevas : sp).reduce((s, c) => s + (Number(c.cantidad) || 0), 0);
      const dias = vieja ? Math.round((new Date(today() + 'T00:00:00') - new Date(vieja + 'T00:00:00')) / 86400000) : 0;
      if (!tienePrecio) avisos.push(`<span style="color:var(--red)">Usado sin ningún precio: ${fq(spCant)} desde el ${fd(sp.map(c => String(c.fecha || '')).sort()[0])} — si no llega factura, pedile el precio al veterinario y cargalo con "Actualizar precio" en Insumos</span>`);
      else if (spNuevas.length) avisos.push(dias > 60
        ? `<span style="color:var(--gold-text,#8a6d1f)">Esperando factura hace ${dias} días: ${fq(cantAviso)} desde el ${fd(vieja)} (mientras tanto se valoriza con el último precio)</span>`
        : `<span style="color:var(--gold-text,#8a6d1f)">Usado, esperando factura: ${fq(cantAviso)} desde el ${fd(vieja)}</span>`);
    }
    if (fdStock && sp.length) avisos.push(`<span style="color:var(--red)">${sp.length} entrada${sp.length > 1 ? 's' : ''} sin precio</span>`);
    return { p, fac, rec, usado, stock, fdStock, avisos };
  }).filter(Boolean).sort((a, b) => String(a.p.nombre).localeCompare(String(b.p.nombre), 'es'));
  let h = `<div class="panel"><div class="panel-title">Control de compras de veterinaria <span style="font-weight:400;color:var(--text2);font-size:12.5px">· desde el ${fd(FV_DESDE_)}</span></div>
    <p style="font-size:12.5px;color:var(--text2);margin:0 0 10px;line-height:1.55"><b>Remedios</b>: el stock es lo facturado menos lo usado según los tratamientos de Fielddata. Si se usó algo antes de que llegue la factura, el importador de Tratamientos creó una entrada sin precio: aparece como "esperando factura" y, cuando importás la factura, toma su precio. Si el remedio ya tiene algún precio, los usos sin factura se valorizan con ese precio; en rojo solo aparecen los usados que no tienen ningún precio. <b>Productos que lleva Fielddata</b> (rumex, sales…): el stock es lo que carga Nacho; acá se compara lo facturado con lo recibido.</p>`;
  if (!filas.length) return h + `<div style="font-size:12.5px;color:var(--text3)">Todavía no hay compras ni usos de veterinaria desde el ${fd(FV_DESDE_)}.</div></div>`;
  h += `<div style="overflow-x:auto"><table class="dt"><thead><tr><th>Producto</th><th>Stock lo lleva</th><th class="tr">Facturado</th><th class="tr">Recibido (Fielddata)</th><th class="tr">Usado</th><th class="tr">Stock hoy</th><th>Aviso</th></tr></thead><tbody>` +
    filas.map(r => `<tr><td><b>${fdEsc_(r.p.nombre)}</b> <span style="color:var(--text3);font-size:11px">${fdEsc_(r.p.unidad || '')}</span></td><td>${r.fdStock ? 'Fielddata' : 'Factura'}</td>
      <td class="tr">${fq(r.fac)}</td><td class="tr">${r.fdStock ? fq(r.rec) : '—'}</td><td class="tr">${fq(r.usado)}</td><td class="tr" style="${r.stock < -0.0001 ? 'color:var(--red);font-weight:600' : ''}">${fq(r.stock)}</td>
      <td style="white-space:normal;font-size:12.5px">${r.avisos.join(' · ') || '<span style="color:var(--green,#3F5A2A)">OK</span>'}</td></tr>`).join('') + `</tbody></table></div></div>`;
  return h;
}

async function fvGrabar_() {
  const st = S.fv;
  const plan = fvPlan_();
  if (!plan.length || plan.some(p => p.error)) return;
  const fq = n => fn(n, Number(n) % 1 ? 2 : 0);
  const actNom = { cria: 'Cría', recria: 'Recría', engorde: 'Terminación' };
  const txt = plan.map(p => {
    if (p.tipo === 'hon') return '· Honorarios ' + (actNom[p.l.act] || '') + (p.l.iatf ? ' (IATF)' : '') + ': $ ' + fn(p.l.total, 2) + ' — ' + p.l.desc;
    if (p.tipo === 'gasto') return '· Veterinaria Cría' + (p.l.iatf ? ' (IATF)' : '') + ': $ ' + fn(p.l.total, 2) + ' — ' + p.l.desc;
    if (p.tipo === 'no') return '· Se descarta (' + (p.l.clase === 'no' ? 'estructura' : 'sin importe') + '): ' + p.l.desc;
    const nom = p.l.prod === '__nuevo' ? p.l.nuevoNombre + ' (nuevo)' : p.calc.prod.nombre;
    return '· ' + nom + ': ' + fq(p.calc.qty) + ' ' + (p.calc.unidad || '') + ' a $ ' + fn(p.calc.precioU, 2) + (p.calc.stockFD ? ' — solo precio' : ' — entra al stock ' + fq(p.entra)) + (p.absorber.length ? ' — completa ' + p.absorber.length + ' sin precio' : '');
  }).join('\n');
  if (!confirm('¿Grabar ' + plan.length + ' línea' + (plan.length > 1 ? 's' : '') + ' de las facturas?\n\n' + txt + '\n\nRevisá los precios: son por ' + 'unidad (cc, dosis…) y sin IVA.')) return;
  st.grabando = true; st.log = []; render();
  let ok = 0, err = 0, nuevos = 0, honOk = 0;
  // v338 -- TODA LA FACTURA EN UN SOLO VIAJE (backend v35). Antes cada línea
  // eran 2 o 3 viajes seguidos a Apps Script (1 a 3 segundos cada uno). Se
  // arman las mismas grabaciones, en el mismo orden y con los mismos datos, y
  // el backend las hace todas juntas. Cada línea es un "grupo": si un paso de
  // una línea falla, el resto de ESA línea no se hace y las demás siguen
  // (igual que antes). Si el backend es anterior a v35, sigue el camino viejo.
  let loteFv = null;
  try { loteFv = await fvGrabarEnLote_(plan, actNom, fq); }
  catch (e) {
    // Error de conexión: no se sabe si llegó a grabarse. NO se reintenta solo.
    loteFv = { ok: 0, err: plan.length, nuevos: 0, honOk: 0, errorRed: true };
    st.log.push({ ok: false, txt: 'Error de conexión al grabar (' + e.message + '). Puede que se haya grabado igual: revisá Compras de insumos antes de volver a grabar esta factura.' });
  }
  if (loteFv) { ok = loteFv.ok; err = loteFv.err; nuevos = loteFv.nuevos; honOk = loteFv.honOk; }
  if (!loteFv) for (const p of plan) {
    const f = p.f, l = p.l, c = p.calc;
    const prov = f.proveedor || ('CUIT ' + f.cuit);
    const nroFac = f.pv + '-' + f.nro;
    try {
      if (p.tipo === 'hon') {
        // v281 -- Igual que el panel de Sueldos → Honorarios veterinarios, pero sin campo:
        // el margen se mira por actividad (Crist, 08/11/2026).
        const r = await apiCall('create', { body: { entity: 'sueldos', data: { periodo: f.fecha.slice(0, 7), campo_id: '', monto: Math.round(Number(l.total) * 100) / 100,
          observacion: 'Factura ' + prov + ' ' + nroFac + ': ' + l.desc + (l.iatf ? ' [iatf]' : ''), fecha_carga: today(),
          dist_cria: l.act === 'cria' ? 100 : 0, dist_recria: l.act === 'recria' ? 100 : 0, dist_engorde: l.act === 'engorde' ? 100 : 0, dist_estructura: 0, concepto: CONCEPTO_HON_VET_ } } });
        await apiCall('importarFielddata', { body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: '', fecha: f.fecha, rubro: 'factura_vet',
          entity: 'sueldos', registro_id: r.id, detalle: 'Honorarios — factura ' + prov + ' ' + nroFac + ' — ' + l.desc }], equivalencias: [] } });
        honOk++; ok++;
        st.log.push({ ok: true, txt: 'Honorarios ' + (actNom[l.act] || '') + ' $ ' + fn(l.total, 2) + ': ' + l.desc + ' (' + prov + ' ' + nroFac + ').' });
        continue;
      }
      if (p.tipo === 'gasto') {
        // v285 -- Gasto de veterinaria global de Cría (sin stock ni rodeo)
        const r = await apiCall('create', { body: { entity: 'sueldos', data: { periodo: f.fecha.slice(0, 7), campo_id: '', monto: Math.round(Number(l.total) * 100) / 100,
          observacion: 'Factura ' + prov + ' ' + nroFac + ': ' + l.desc + (l.iatf ? ' [iatf]' : ''), fecha_carga: today(),
          dist_cria: 100, dist_recria: 0, dist_engorde: 0, dist_estructura: 0, concepto: CONCEPTO_GASTO_VET_ } } });
        await apiCall('importarFielddata', { body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: '', fecha: f.fecha, rubro: 'factura_vet',
          entity: 'sueldos', registro_id: r.id, detalle: 'Gasto veterinaria Cría — factura ' + prov + ' ' + nroFac + ' — ' + l.desc }], equivalencias: [] } });
        ok++;
        st.log.push({ ok: true, txt: 'Veterinaria Cría' + (l.iatf ? ' (IATF)' : '') + ' $ ' + fn(l.total, 2) + ': ' + l.desc + ' (' + prov + ' ' + nroFac + ').' });
        continue;
      }
      if (p.tipo === 'no') {
        await apiCall('importarFielddata', { body: { items: [{ accion: 'marcar', estado: 'descartado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: '', fecha: f.fecha, rubro: 'factura_vet',
          entity: '', registro_id: '', detalle: (l.clase === 'no' ? 'Estructura (no va)' : 'Sin importe') + ' — factura ' + prov + ' ' + nroFac + ' — ' + l.desc }], equivalencias: [] } });
        ok++;
        st.log.push({ ok: true, txt: 'Descartada (' + (l.clase === 'no' ? 'estructura' : 'sin importe') + '): ' + l.desc + ' (' + prov + ' ' + nroFac + ').' });
        continue;
      }
      let pid = c.prod ? String(c.prod.producto_id) : '';
      if (l.prod === '__nuevo') {
        const ya = ((S.catalogs && S.catalogs.productos) || []).find(x => fvNormTxt_(x.nombre) === fvNormTxt_(l.nuevoNombre));
        if (ya) pid = String(ya.producto_id);
        else {
          const r = await apiCall('create', { body: { entity: 'productos', data: { nombre: l.nuevoNombre.trim(), categoria: 'Veterinaria', unidad: l.nuevaUnidad, activo: true, por_campo: false, materia_seca_pct: '' } } });
          pid = String(r.id); nuevos++;
          S.catalogs.productos.push({ producto_id: pid, nombre: l.nuevoNombre.trim(), categoria: 'Veterinaria', unidad: l.nuevaUnidad, activo: true, por_campo: false });
          st.log.push({ ok: true, txt: 'Producto nuevo: ' + l.nuevoNombre.trim() + ' (' + l.nuevaUnidad + ').' });
        }
      }
      const precio = Math.round(c.precioU * 10000) / 10000;
      for (const x of p.absorber) {
        await apiCall('update', { body: { entity: 'compras_insumos', id: x.compra_id, data: { precio_unitario: precio, proveedor: prov,
          observaciones: (String(x.observaciones || '').replace(/\s*—?\s*FALTA PRECIO \(completar con la factura\)/i, '') + ' · Precio de la factura ' + prov + ' ' + nroFac).trim() } } });
      }
      const prodGrab = fvProdPorId_(pid);
      const r = await apiCall('create', { body: { entity: 'compras_insumos', data: {
        fecha: f.fecha, producto_id: pid, cantidad: c.stockFD ? 0 : p.entra, precio_unitario: precio, proveedor: prov,
        observaciones: 'Factura ' + prov + ' ' + nroFac + ': ' + fq(l.cant) + ' × ' + fq(l.envase) + ' ' + (c.unidad || '') + (c.stockFD ? ' (solo precio, el stock lo lleva Fielddata)' : '') + (p.absorber.length ? ' · completó ' + p.absorber.length + ' entrada(s) sin precio' : '') + ' [fac:' + c.qty + ']',
        campo_id: f.campo_id || '' } } });
      await apiCall('importarFielddata', { body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: f.campo_id || '', fecha: f.fecha, rubro: 'factura_vet',
        entity: 'compras_insumos', registro_id: r.id, detalle: 'Factura ' + prov + ' ' + nroFac + ' — ' + l.desc }],
        equivalencias: [{ tipo: 'fac_prod', campo_id: '', texto: fvClaveDesc_(l.desc), destino_id: pid }] } });
      ok++;
      st.log.push({ ok: true, txt: (prodGrab ? prodGrab.nombre : l.desc) + ': ' + (c.stockFD ? 'precio $ ' + fn(precio, 2) + ' por ' + (c.unidad || 'unidad') : 'entran ' + fq(p.entra) + ' ' + (c.unidad || '') + ' a $ ' + fn(precio, 2)) + (p.absorber.length ? ' · completó ' + p.absorber.length + ' entrada(s) sin precio' : '') + ' (' + prov + ' ' + nroFac + ').' });
    } catch (e) {
      err++;
      st.log.push({ ok: false, txt: l.desc + ' (' + prov + ' ' + nroFac + '): ' + e.message });
    }
  }
  st.log.unshift({ ok: !err, txt: 'Líneas grabadas: ' + ok + (honOk ? ' · honorarios: ' + honOk : '') + (nuevos ? ' · productos nuevos: ' + nuevos : '') + (err ? ' · con error: ' + err : '') });
  S.stockProductos = null; S.margenBruto = null; S._resultCria = null; S._resultRecria = null; S._resultEng = null;
  if (!loteFv || loteFv.errorRed) try {
    await Promise.all([loadEntity('compras_insumos', true), loadEntity('fielddata_importados', true), loadEntity('fielddata_equivalencias', true), loadEntity('sueldos', true)]);
    if (nuevos) await loadCatalogs();
  } catch (e) { /* si falla la recarga, se ve al volver a entrar */ }
  st.grabando = false;
  toast(err ? 'Grabado con errores: revisá el resultado' : 'Líneas grabadas', err ? 'err' : 'ok');
  render();
}

// v338 -- Arma todas las grabaciones de la factura y las manda en un lote.
// Devuelve null si el backend no tiene "lote" (anterior a v35).
async function fvGrabarEnLote_(plan, actNom, fq) {
  const st = S.fv;
  const ops = [], lineas = [];
  const nuevosRef = {}; // nombre normalizado -> índice de la operación que crea el producto
  const nuevosNombre = {};
  plan.forEach((p, j) => {
    const f = p.f, l = p.l, c = p.calc;
    const prov = f.proveedor || ('CUIT ' + f.cuit);
    const nroFac = f.pv + '-' + f.nro;
    const g = 'L' + j;
    const info = { p, prov, nroFac, desde: ops.length, idxProd: null, nombreProd: '', precio: 0 };
    if (p.tipo === 'hon' || p.tipo === 'gasto') {
      const esHon = p.tipo === 'hon';
      const idx = ops.length;
      ops.push({ op: 'create', entity: 'sueldos', grupo: g, data: { periodo: f.fecha.slice(0, 7), campo_id: '', monto: Math.round(Number(l.total) * 100) / 100,
        observacion: 'Factura ' + prov + ' ' + nroFac + ': ' + l.desc + (l.iatf ? ' [iatf]' : ''), fecha_carga: today(),
        dist_cria: esHon ? (l.act === 'cria' ? 100 : 0) : 100, dist_recria: esHon && l.act === 'recria' ? 100 : 0, dist_engorde: esHon && l.act === 'engorde' ? 100 : 0, dist_estructura: 0,
        concepto: esHon ? CONCEPTO_HON_VET_ : CONCEPTO_GASTO_VET_ } });
      ops.push({ op: 'importarFielddata', grupo: g, body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: '', fecha: f.fecha, rubro: 'factura_vet',
        entity: 'sueldos', registro_id: '$ref:' + idx,
        detalle: (esHon ? 'Honorarios' : 'Gasto veterinaria Cría') + ' — factura ' + prov + ' ' + nroFac + ' — ' + l.desc }], equivalencias: [] } });
    } else if (p.tipo === 'no') {
      ops.push({ op: 'importarFielddata', grupo: g, body: { items: [{ accion: 'marcar', estado: 'descartado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: '', fecha: f.fecha, rubro: 'factura_vet',
        entity: '', registro_id: '', detalle: (l.clase === 'no' ? 'Estructura (no va)' : 'Sin importe') + ' — factura ' + prov + ' ' + nroFac + ' — ' + l.desc }], equivalencias: [] } });
    } else {
      let pid = c.prod ? String(c.prod.producto_id) : '';
      info.nombreProd = c.prod ? c.prod.nombre : '';
      if (l.prod === '__nuevo') {
        info.nombreProd = l.nuevoNombre.trim();
        const ya = ((S.catalogs && S.catalogs.productos) || []).find(x => fvNormTxt_(x.nombre) === fvNormTxt_(l.nuevoNombre));
        if (ya) { pid = String(ya.producto_id); info.nombreProd = ya.nombre; }
        else {
          const key = fvNormTxt_(l.nuevoNombre);
          if (nuevosRef[key] === undefined) {
            nuevosRef[key] = ops.length; info.idxProd = ops.length; nuevosNombre[key] = l.nuevoNombre.trim();
            ops.push({ op: 'create', entity: 'productos', grupo: g, data: { nombre: l.nuevoNombre.trim(), categoria: 'Veterinaria', unidad: l.nuevaUnidad, activo: true, por_campo: false, materia_seca_pct: '' } });
          }
          pid = '$refstr:' + nuevosRef[key]; // texto, igual que antes (String(r.id))
          info.nombreProd = nuevosNombre[key];
        }
      }
      const precio = Math.round(c.precioU * 10000) / 10000;
      info.precio = precio;
      p.absorber.forEach(x => {
        ops.push({ op: 'update', entity: 'compras_insumos', id: x.compra_id, grupo: g, data: { precio_unitario: precio, proveedor: prov,
          observaciones: (String(x.observaciones || '').replace(/\s*—?\s*FALTA PRECIO \(completar con la factura\)/i, '') + ' · Precio de la factura ' + prov + ' ' + nroFac).trim() } });
      });
      const idxCompra = ops.length;
      ops.push({ op: 'create', entity: 'compras_insumos', grupo: g, data: {
        fecha: f.fecha, producto_id: pid, cantidad: c.stockFD ? 0 : p.entra, precio_unitario: precio, proveedor: prov,
        observaciones: 'Factura ' + prov + ' ' + nroFac + ': ' + fq(l.cant) + ' × ' + fq(l.envase) + ' ' + (c.unidad || '') + (c.stockFD ? ' (solo precio, el stock lo lleva Fielddata)' : '') + (p.absorber.length ? ' · completó ' + p.absorber.length + ' entrada(s) sin precio' : '') + ' [fac:' + c.qty + ']',
        campo_id: f.campo_id || '' } });
      ops.push({ op: 'importarFielddata', grupo: g, body: { items: [{ accion: 'marcar', estado: 'ya_cargado', huellas: [fvHuellaLinea_(f, p.j)], campo_id: f.campo_id || '', fecha: f.fecha, rubro: 'factura_vet',
        entity: 'compras_insumos', registro_id: '$ref:' + idxCompra, detalle: 'Factura ' + prov + ' ' + nroFac + ' — ' + l.desc }],
        equivalencias: [{ tipo: 'fac_prod', campo_id: '', texto: fvClaveDesc_(l.desc), destino_id: pid }] } });
    }
    info.hasta = ops.length;
    lineas.push(info);
  });
  const refr = ['compras_insumos', 'fielddata_importados', 'fielddata_equivalencias', 'sueldos'];
  if (Object.keys(nuevosRef).length) refr.push('catalog');
  const lote = await apiLote_(ops, refr);
  if (!lote) return null;
  const R = lote.resultados || [];
  let ok = 0, err = 0, nuevos = 0, honOk = 0;
  lineas.forEach(info => {
    const p = info.p, l = p.l, c = p.calc;
    const res = R.slice(info.desde, info.hasta);
    if (info.idxProd !== null && R[info.idxProd] && R[info.idxProd].ok) {
      nuevos++;
      st.log.push({ ok: true, txt: 'Producto nuevo: ' + l.nuevoNombre.trim() + ' (' + l.nuevaUnidad + ').' });
    }
    const falla = res.find(r => !r || (!r.ok && !r.omitido)) || res.find(r => !r || !r.ok);
    if (falla || res.length !== info.hasta - info.desde) {
      err++;
      st.log.push({ ok: false, txt: l.desc + ' (' + info.prov + ' ' + info.nroFac + '): ' + ((falla && falla.error) || 'sin respuesta del servidor') });
      return;
    }
    ok++;
    if (p.tipo === 'hon') { honOk++; st.log.push({ ok: true, txt: 'Honorarios ' + (actNom[l.act] || '') + ' $ ' + fn(l.total, 2) + ': ' + l.desc + ' (' + info.prov + ' ' + info.nroFac + ').' }); }
    else if (p.tipo === 'gasto') st.log.push({ ok: true, txt: 'Veterinaria Cría' + (l.iatf ? ' (IATF)' : '') + ' $ ' + fn(l.total, 2) + ': ' + l.desc + ' (' + info.prov + ' ' + info.nroFac + ').' });
    else if (p.tipo === 'no') st.log.push({ ok: true, txt: 'Descartada (' + (l.clase === 'no' ? 'estructura' : 'sin importe') + '): ' + l.desc + ' (' + info.prov + ' ' + info.nroFac + ').' });
    else st.log.push({ ok: true, txt: (info.nombreProd || l.desc) + ': ' + (c.stockFD ? 'precio $ ' + fn(info.precio, 2) + ' por ' + (c.unidad || 'unidad') : 'entran ' + fq(p.entra) + ' ' + (c.unidad || '') + ' a $ ' + fn(info.precio, 2)) + (p.absorber.length ? ' · completó ' + p.absorber.length + ' entrada(s) sin precio' : '') + ' (' + info.prov + ' ' + info.nroFac + ').' });
  });
  return { ok, err, nuevos, honOk };
}

function attachImportarFacturasEvents() {
  const st = S.fv;
  if (!st) return;
  const camposCat = (S.catalogs && S.catalogs.campos) || [];
  const campoDef = (camposCat.find(c => /clavo chico/i.test(fvNormTxt_(c.nombre))) || camposCat[0] || {}).campo_id || '';
  const inp = document.getElementById('fv-files');
  if (inp) inp.onchange = async () => {
    const files = [...inp.files];
    if (!files.length) return;
    st.leyendo = true; st.errores = []; render();
    for (const f of files) {
      try {
        const fs = await fvLeerArchivo_(f);
        if (!fs.length || !fs.some(x => x.lineas.length)) st.errores.push(f.name + ': no encontré líneas de detalle (¿es una factura escaneada como imagen?).');
        fs.forEach(x => {
          x.archivo = f.name; x.campo_id = campoDef;
          x.lineas.forEach(l => { fvPrepararLinea_(l); l.sel = ['med', 'hon', 'no', 'gasto'].includes(l.clase); });
          st.facturas.push(x);
        });
      } catch (err) {
        st.errores.push(f.name + ': ' + err.message);
      }
    }
    st.leyendo = false;
    render();
  };
  const limp = document.getElementById('fv-limpiar');
  if (limp) limp.onclick = () => { st.facturas = []; st.errores = []; st.log = []; render(); };
  document.querySelectorAll('.fv-quitar').forEach(b => b.onclick = () => { st.facturas.splice(Number(b.dataset.i), 1); render(); });
  document.querySelectorAll('.fv-campo').forEach(s => s.onchange = () => { const f = st.facturas[Number(s.dataset.f)]; if (f) { f.campo_id = s.value; render(); } });
  document.querySelectorAll('.fv-in').forEach(el => el.onchange = () => {
    const f = st.facturas[Number(el.dataset.f)]; if (!f) return;
    const l = f.lineas[Number(el.dataset.j)]; if (!l) return;
    const k = el.dataset.k;
    if (k === 'sel') l.sel = el.checked;
    else if (k === 'iatf') l.iatf = el.checked;
    else if (k === 'envase') l.envase = el.value === '' ? null : Number(el.value);
    else if (k === 'precioU') l.precioU = el.value === '' ? null : Number(el.value);
    else if (k === 'prod') {
      l.prod = el.value;
      const p = fvProdPorId_(el.value);
      if (p && !l.presentacion) l.envase = 1;
    }
    else l[k] = el.value;
    render();
  });
  const g = document.getElementById('fv-grabar');
  if (g) g.onclick = () => fvGrabar_();
}
