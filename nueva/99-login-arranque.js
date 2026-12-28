// ============ ENTRADA ============ mail y contraseña de Supabase, los mismos de Sistema Agro
function loginClear() { GAN.salir(); }

function ganPantallaEntrar_(aviso) {
  const viejo = document.getElementById('gan-entrar'); if (viejo) viejo.remove();
  const o = document.createElement('div'); o.id = 'gan-entrar';
  o.style.cssText = 'position:fixed;inset:0;background:#3a5020;display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;font-family:Aptos,Calibri,Segoe UI,sans-serif';
  const campo = (id, rot, tipo, auto) => `<label for="${id}" style="display:block;font-size:13px;font-weight:600;color:#7a5c3a;margin:0 0 5px">${rot}</label>
    <input type="${tipo}" id="${id}" autocomplete="${auto}" style="width:100%;box-sizing:border-box;padding:10px 13px;margin-bottom:14px;border:1px solid rgba(74,46,26,0.3);border-radius:9px;font-size:16px;font-family:inherit;background:#F0EAD8;color:#4A2E1A">`;
  o.innerHTML = `<form style="background:#F7F3E8;border-radius:18px;padding:36px 32px;width:100%;max-width:380px;box-sizing:border-box;box-shadow:0 8px 32px rgba(0,0,0,.25)">
    <div style="font-size:22px;font-weight:700;margin-bottom:4px;color:#4A2E1A">Ganadería</div>
    <div style="font-size:14px;color:#7a5c3a;margin-bottom:24px">Agroganadera Los Médanos. Entrá con el mail y la contraseña de Sistema Agro.</div>
    ${GAN.clave() ? '' : campo('li-clave', 'Clave de conexión (Publishable key), una sola vez', 'text', 'off')}
    ${campo('li-user', 'Mail', 'email', 'username')}${campo('li-pass', 'Contraseña', 'password', 'current-password')}
    <button id="li-btn" style="width:100%;padding:12px;background:#631627;color:#fff;border:none;border-radius:9px;font-size:15px;font-weight:700;font-family:inherit;cursor:pointer">Entrar</button>
    <div id="li-err" role="alert" style="font-size:13.5px;color:#b3261e;margin-top:10px;text-align:center;min-height:18px"></div></form>`;
  document.body.appendChild(o);
  const $i = id => document.getElementById(id), btn = $i('li-btn'); $i('li-err').textContent = aviso || '';
  o.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const mail = $i('li-user').value.trim(), pass = $i('li-pass').value, k = $i('li-clave');
    if (k) {
      const c = k.value.trim();
      if (/^sb_secret_/.test(c)) { $i('li-err').textContent = 'Esa es la clave secreta: no la uses acá. Va la que empieza con sb_publishable_.'; k.value = ''; return; }
      if (!/^sb_publishable_/.test(c)) { $i('li-err').textContent = 'La clave empieza con sb_publishable_.'; return; }
      GAN.ponerClave(c);
    }
    if (!mail || !pass) { $i('li-err').textContent = 'Completá mail y contraseña.'; return; }
    btn.disabled = true; btn.textContent = 'Entrando…'; $i('li-err').textContent = '';
    try { await GAN.entrar('password', { email: mail, password: pass }); await ganArrancar_(); }
    catch (e) { if (!GAN.clave()) return ganPantallaEntrar_(e.message); $i('li-err').textContent = e.message; btn.disabled = false; btn.textContent = 'Entrar'; }
  };
  $i(GAN.clave() ? 'li-user' : 'li-clave').focus();
}

async function ganArrancar_() {
  window.__lmSession = await GAN.abrir();
  const o = document.getElementById('gan-entrar'); if (o) o.remove();
  window.S = S; window.goto = goto; window.render = render;
  let recien = null; try { recien = window.__ganRes = sessionStorage.getItem('gan_res'); sessionStorage.removeItem('gan_res'); } catch (e) {}
  if (!GAN.estado().copiada_el || recien) S.page = 'config';
  // no se muestra ningún número hasta tener todos los datos: si no, los totales salen incompletos
  const t = document.createElement('div'); t.id = 'gan-tapa'; t.setAttribute('role', 'status');
  t.style.cssText = 'position:fixed;inset:0;background:#f8f7f3;display:flex;align-items:center;justify-content:center;z-index:9998;font:600 17px Segoe UI,Calibri,sans-serif;color:#3a5020';
  t.textContent = 'Trayendo los datos…'; document.body.appendChild(t);
  try { await init(); await S._precarga; } finally { t.remove(); }
}

// Celular: el menú de cada sección queda en una fila que se corre con el dedo (celular.css)
function ganCelular_() {
  const cuenta = new Map();
  document.querySelectorAll('.content button').forEach(b => { if (/goto\(|S\.page|S\.\w*[tT]ab\s*=/.test(b.getAttribute('onclick') || '')) cuenta.set(b.parentElement, (cuenta.get(b.parentElement) || 0) + 1); });
  cuenta.forEach((n, c) => { if (n >= 3) c.classList.add('gan-sub'); });
  document.querySelectorAll('.content table').forEach(t => { const p = t.parentElement; if (!t.closest('.tw,.gan-tabla,[style*="overflow-x"],[style*="overflow:auto"]')) { const d = document.createElement('div'); d.className = 'gan-tabla'; p.insertBefore(d, t); d.appendChild(t); } });
  if (innerWidth > 860) return;
  document.querySelectorAll('.gan-sub').forEach(c => { const a = [...c.children].find(b => { const m = getComputedStyle(b).backgroundColor.match(/\d+/g) || []; return m.length === 3 && +m[0] < 90; }); if (a) c.scrollLeft = a.offsetLeft - (innerWidth - a.offsetWidth) / 2; });
}

// ============ DATOS Y RESPALDO ============
function ganConfigHtml_() {
  const e = GAN.estado() || {}, f = x => x ? new Date(x).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const copia = GAN.ultimaCopia();
  return `
  ${e.en_uso ? `<div class="panel"><div class="panel-title">Ganadería en uso</div><p class="helper-text">Se carga acá desde el ${f(e.en_uso_desde)}. La planilla de Google quedó como respaldo de lo anterior.</p></div>` : `
  <div class="panel"><div class="panel-title">Copiar la planilla</div>
    <p class="helper-text" style="line-height:1.6">${e.copiada_el ? `Última copia: ${f(e.copiada_el)} (${String(e.archivo || '').replace(/</g, '&lt;')}). Podés copiarla de nuevo: reemplaza lo que haya acá.` : 'Todavía no hay datos. Elegí la planilla de ganadería que bajaste de Google en Excel.'} Tu app actual no se toca.</p>
    ${e.duena ? `<input type="file" id="gan-arch" accept=".xlsx" style="margin:10px 0;display:block"><button class="btn btn-primary" id="gan-copiar" disabled>Copiar a la base nueva</button>` : '<p class="helper-text">La copia la hace la dueña.</p>'}
    <div id="gan-res" role="status" style="margin-top:12px;font-size:13.5px;line-height:1.55"></div></div>`}
  ${e.copiada_el ? `<div class="panel"><div class="panel-title">Bajar una copia</div>
    <p class="helper-text">Baja todos los datos en un Excel, con las mismas hojas de antes.${copia ? ' La última que bajaste en esta computadora es del ' + fd(copia) + '.' : ''}</p>
    <button class="btn btn-secondary" id="gan-bajar" style="margin-top:8px">Bajar la copia en Excel</button></div>` : ''}
  ${e.copiada_el && !e.en_uso && e.duena ? `<div class="panel"><div class="panel-title">Cambio definitivo</div>
    <p class="helper-text" style="line-height:1.6">Tocalo recién cuando hayas comparado los números y copiado la planilla del día. Desde ese momento se carga acá y la planilla ya no puede reemplazar estos datos.</p>
    <button class="btn btn-secondary" id="gan-usar" style="margin-top:8px">Empezar a usar la base nueva</button></div>` : ''}`;
}
function ganConfigEventos_() {
  const g = id => document.getElementById(id), arch = g('gan-arch'), res = g('gan-res');
  const seguro = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  if (arch) {
    arch.onchange = () => { g('gan-copiar').disabled = !arch.files.length; };
    g('gan-copiar').onclick = async () => {
      const b = g('gan-copiar'); b.disabled = arch.disabled = true;
      try {
        const r = await GAN.copiarPlanilla(arch.files[0], t => { res.textContent = t; });
        if (r.errores) { res.innerHTML = '<b>No se copió nada.</b> Hay que corregir esto en la planilla:<ul>' + r.errores.slice(0, 30).map(x => '<li>' + seguro(x) + '</li>').join('') + '</ul>'; return; }
        const mal = r.tabla.filter(x => x.mal), tot = r.tabla.reduce((s, x) => s + x.base, 0);
        S.stock = await apiCall('stock');
        const cab = (S.stock || []).reduce((s, x) => s + (Number(x.stock) || 0), 0);
        const html = `<div style="font-weight:700;font-size:15px;color:${mal.length ? 'var(--red)' : 'var(--green)'}">${mal.length ? 'Hay diferencias: avisame antes de seguir.' : 'Copia exacta: ' + tot.toLocaleString('es-AR') + ' renglones, todos iguales.'}</div>
          <div>Stock de hacienda: <b>${cab.toLocaleString('es-AR')}</b> cabezas.</div>
          ${r.avisos.length ? '<details style="margin-top:8px"><summary>' + r.avisos.length + ' datos corregidos al copiar</summary><ul>' + r.avisos.map(x => '<li>' + seguro(x) + '</li>').join('') + '</ul></details>' : ''}
          <details style="margin-top:8px"><summary>Ver hoja por hoja</summary><div style="overflow-x:auto"><table><thead><tr><th style="text-align:left">Hoja</th><th>Planilla</th><th>Base nueva</th><th>Distintos</th></tr></thead><tbody>${r.tabla.map(x => `<tr><td>${seguro(x.hoja)}</td><td style="text-align:right">${x.planilla}</td><td style="text-align:right">${x.base}</td><td style="text-align:right">${x.mal}</td></tr>`).join('')}</tbody></table></div></details>`;
        // se vuelve a abrir la app para que todas las pantallas usen los datos recién copiados
        try { sessionStorage.setItem('gan_res', html); } catch (e) {}
        location.reload();
      } catch (e) { res.textContent = 'No se pudo copiar: ' + e.message; }
      finally { if (b.isConnected) { b.disabled = arch.disabled = false; } }
    };
  }
  if (res && window.__ganRes) res.innerHTML = window.__ganRes; // el resultado de la última copia
  if (g('gan-bajar')) g('gan-bajar').onclick = async () => { const b = g('gan-bajar'); b.disabled = true; try { await GAN.bajarCopia(); render(); } catch (e) { toast(e.message, 'err'); b.disabled = false; } };
  if (g('gan-usar')) g('gan-usar').onclick = async () => {
    const b = g('gan-usar');
    if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = 'Tocá otra vez para confirmar el cambio'; setTimeout(() => { if (b.isConnected) { delete b.dataset.ya; b.textContent = 'Empezar a usar la base nueva'; } }, 6000); return; }
    try { await GAN.empezarAUsar(); toast('Listo: la ganadería se carga acá', 'ok'); render(); } catch (e) { toast(e.message, 'err'); }
  };
}

if (GAN.haySesion() && GAN.clave()) ganArrancar_().catch(e => ganPantallaEntrar_(e.message)); else ganPantallaEntrar_();
