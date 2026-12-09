

const LOGIN_API_URL = 'https://script.google.com/macros/s/AKfycbz-ahGdifI9FykD0r6hz47fjPZ6H5TwKWMOsCfW5f_M41oXneTffMk7CKz0svOgezSD_w/exec';
const LOGIN_TOKEN   = 'LosMedanos2026Cria';

function loginGetSession() {
  try { return JSON.parse(localStorage.getItem('lm_session') || 'null'); } catch(e) { return null; }
}
function loginSetSession(data) { localStorage.setItem('lm_session', JSON.stringify(data)); }
function loginClear() { localStorage.removeItem('lm_session'); window.location.replace('https://agroganaderalosmedanos.github.io/'); }

function loginRequired(onSuccess) {
  const session = loginGetSession();
  if (session) { onSuccess(session); return; }
  showLoginScreen(onSuccess);
}

function showLoginScreen(onSuccess) {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:#3a5020;display:flex;align-items:center;justify-content:center;z-index:9999;font-family:Aptos,Calibri,Segoe UI,sans-serif';
  overlay.innerHTML = `
    <div style="background:#F7F3E8;border:1px solid rgba(74,46,26,0.22);border-radius:18px;padding:40px 36px;width:100%;max-width:380px;box-shadow:0 8px 32px rgba(43,38,31,0.10)">
      <div style="font-size:32px;margin-bottom:10px">🐄</div>
      <div style="font-family:Aptos,Calibri,Segoe UI,sans-serif;font-size:22px;font-weight:700;margin-bottom:4px;color:#4A2E1A">Agroganadera Los Médanos</div>
      <div style="font-size:13px;color:#7a5c3a;margin-bottom:28px">Ingresá tus credenciales para continuar</div>
      <div style="margin-bottom:14px">
        <label style="display:block;font-size:12px;font-weight:600;color:#7a5c3a;margin-bottom:5px">Usuario</label>
        <input type="text" id="li-user" placeholder="tu usuario" autocomplete="username"
          style="width:100%;padding:10px 13px;border:1px solid rgba(74,46,26,0.22);border-radius:9px;font-size:14px;font-family:inherit;background:#F0EAD8;color:#4A2E1A;outline:none">
      </div>
      <div style="margin-bottom:14px">
        <label style="display:block;font-size:12px;font-weight:600;color:#7a5c3a;margin-bottom:5px">Contraseña</label>
        <input type="password" id="li-pass" placeholder="••••••••" autocomplete="current-password"
          style="width:100%;padding:10px 13px;border:1px solid rgba(74,46,26,0.22);border-radius:9px;font-size:14px;font-family:inherit;background:#F0EAD8;color:#4A2E1A;outline:none">
      </div>
      <button id="li-btn" style="width:100%;padding:11px;background:#631627;color:#fff;border:none;border-radius:9px;font-size:14px;font-weight:700;font-family:inherit;cursor:pointer;margin-top:6px">Ingresar</button>
      <div id="li-err" style="font-size:12.5px;color:#b3261e;margin-top:10px;text-align:center;min-height:18px"></div>
    </div>`;
  document.body.appendChild(overlay);
  const btn = document.getElementById('li-btn');
  const userEl = document.getElementById('li-user');
  const passEl = document.getElementById('li-pass');
  const errEl  = document.getElementById('li-err');
  async function doLogin() {
    const usuario = userEl.value.trim();
    const password = passEl.value;
    if (!usuario || !password) { errEl.textContent = 'Completá usuario y contraseña.'; return; }
    btn.disabled = true; btn.textContent = 'Verificando…'; errEl.textContent = '';
    try {
      const url = LOGIN_API_URL + '?action=login&token=' + encodeURIComponent(LOGIN_TOKEN);
      const res = await fetch(url, { method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ usuario, password }) });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Error al conectar');
      loginSetSession(json.data);
      overlay.remove();
      onSuccess(json.data);
    } catch(err) {
      errEl.textContent = err.message;
      btn.disabled = false; btn.textContent = 'Ingresar';
    }
  }
  btn.onclick = doLogin;
  passEl.onkeydown = e => { if (e.key === 'Enter') doLogin(); }

  userEl.onkeydown = e => { if (e.key === 'Enter') passEl.focus(); }
  setTimeout(() => userEl.focus(), 100);
}
loginRequired(session => {
  window.__lmSession = session;
  window.S = S;
  window.goto = goto;
  window.render = render;
  init();
});
