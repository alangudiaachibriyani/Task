// ===== Tasks 2027: shared helpers (API, session, dates, scoring maths, modal, toast) =====
(function () {
  const CFG = window.AAB_CONFIG || {};
  const KEY = 'aab2027_session';
  let session = null;

  // ---------- small helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // ---------- dates (India time, yyyy-mm-dd strings) ----------
  function todayStr() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); }
  function parseD(s) { const p = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function dayDiff(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
  function addDays(s, n) { return new Date(parseD(s) + n * 86400000).toISOString().slice(0, 10); }
  function fmtDate(s) {
    return s ? new Date(parseD(s)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  }
  function fmtShort(s) {
    return s ? new Date(parseD(s)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
  }
  function fmtStamp(ts) {                       // 'yyyy-MM-dd HH:mm:ss' -> '27 Dec, 10:14 PM'
    const m = String(ts).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return String(ts || '');
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    let h = +m[4]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return d + ', ' + h + ':' + m[5] + ' ' + ap;
  }

  // ---------- scoring maths (same rules as the backend) ----------
  function limit30(c) { return Math.floor((c * 3 + 5) / 10); }
  function limit50(c) { return Math.floor((c * 5 + 5) / 10); }
  function countedDays(created, due, min) { return Math.max(Math.ceil(dayDiff(created, due) / 2) * 2, min || 2); }
  function scoreWindow(due, c) {
    const l30 = limit30(c), l50 = limit50(c);
    return { s100: due, s50: addDays(due, l30), s0: addDays(due, l50), pen: addDays(due, l50 + 1), l30: l30, l50: l50 };
  }
  // points if the task is finished on "day"
  function pointsOn(day, due, c, reassigned) {
    const w = scoreWindow(due, c);
    if (day <= w.s100) return 100;
    if (day <= w.s50) return 50;
    if (day <= w.s0) return 0;
    return reassigned ? 0 : -10;
  }

  // ---------- session ----------
  function loadSession() { try { session = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { session = null; } return session; }
  function saveSession(s) { sessionStorage.setItem(KEY, JSON.stringify(s)); session = s; }
  function logout() { sessionStorage.removeItem(KEY); location.href = 'index.html'; }
  function requireLogin() {
    const s = loadSession();
    if (!s || !s.name || !s.pin) { try { sessionStorage.setItem('aab2027_next', location.hash || ''); } catch (_) {} location.href = 'index.html'; return null; }
    return s;
  }

  // ---------- API: JSONP for short requests, POST for long ones ----------
  function encode(p) {
    return Object.keys(p).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(p[k] == null ? '' : p[k])).join('&');
  }
  function jsonp(qs) {
    return new Promise(function (resolve, reject) {
      const cb = 'aab_cb_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
      const s = document.createElement('script');
      const timer = setTimeout(function () { cleanup(); reject(new Error('The server did not respond. Check your internet and try again.')); }, 30000);
      function cleanup() { clearTimeout(timer); delete window[cb]; if (s.parentNode) s.parentNode.removeChild(s); }
      window[cb] = function (res) {
        cleanup();
        if (res && res.ok) resolve(res.data); else reject(new Error((res && res.error) || 'Unknown error'));
      };
      s.onerror = function () { cleanup(); reject(new Error('Could not reach the server.')); };
      s.src = CFG.API_URL + '?' + qs + '&callback=' + cb;
      document.head.appendChild(s);
    });
  }
  function post(p) {
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(p) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (res && res.ok) return res.data; throw new Error((res && res.error) || 'Unknown error'); })
      .catch(function (e) {
        if (e instanceof TypeError) throw new Error('Could not send this request. Please shorten the text and try again.');
        throw e;
      });
  }
  function call(action, params) {
    if (!CFG.API_URL || /PASTE/i.test(CFG.API_URL)) return Promise.reject(new Error('The backend URL is not set in config.js'));
    const p = Object.assign({ action: action }, session ? { name: session.name, pin: session.pin } : {}, params || {});
    const qs = encode(p);
    if (CFG.USE_POST || (CFG.API_URL.length + qs.length) > 1800) return post(p);
    return jsonp(qs);
  }

  // ---------- toast ----------
  function toast(msg, kind) {
    let box = q('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || 'ok');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 3800);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4300);
  }

  // ---------- modal ----------
  function modal(title, bodyHtml, footerHtml) {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h3>' + esc(title) +
      '</h3><button class="icon-btn" data-close aria-label="Close">&times;</button></div><div class="modal-body">' + bodyHtml +
      '</div>' + (footerHtml ? '<div class="modal-foot">' + footerHtml + '</div>' : '') + '</div>';
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
    function close() {
      document.removeEventListener('keydown', onKey);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      if (!q('.overlay')) document.body.classList.remove('no-scroll');
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    qa('[data-close]', ov).forEach(function (b) { b.addEventListener('click', close); });
    return { el: ov, close: close };
  }

  // run an async action on a button: disables it, shows "..." and reports errors
  function busy(btn, fn) {
    if (btn.disabled) return Promise.resolve();
    const old = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    return Promise.resolve().then(fn).catch(function (e) { toast(e.message || String(e), 'err'); })
      .then(function () { btn.disabled = false; btn.innerHTML = old; });
  }

  // ---------- top bar ----------
  function renderTopbar(active) {
    const s = session || loadSession() || {};
    const links = [['tasks.html', 'Tasks', 'tasks'], ['scores.html', 'Scores', 'scores']];
    const nav = links.map(function (l) { return '<a href="' + l[0] + '" class="' + (active === l[2] ? 'on' : '') + '">' + l[1] + '</a>'; }).join('');
    const bar = document.createElement('header');
    bar.className = 'topbar';
    bar.innerHTML = '<div class="topbar-in"><a class="brand" href="tasks.html"><img src="logo-small.png" alt="" width="40" height="40">' +
      '<span><b>Alangudi Aachi Biriyani</b><small>' + esc(CFG.APP_TITLE || 'Team Tasks') + '</small></span></a>' +
      (links.length > 1 ? '<nav>' + nav + '</nav>' : '') + '<div class="who"><span class="avatar">' + esc((s.name || '?').charAt(0).toUpperCase()) + '</span>' +
      '<span class="who-name">' + esc(s.name || '') + (s.role === 'admin' ? ' <em>Admin</em>' : '') + '</span>' +
      '<button class="btn ghost light" id="btnLogout">Sign out</button></div></div>';
    document.body.insertBefore(bar, document.body.firstChild);
    q('#btnLogout').addEventListener('click', logout);
  }

  function configWarning() {
    if (!CFG.API_URL || /PASTE/i.test(CFG.API_URL)) {
      const b = document.createElement('div');
      b.className = 'config-warn';
      b.textContent = 'The backend URL is missing in config.js. Nothing will load until it is set.';
      document.body.insertBefore(b, document.body.firstChild);
    }
  }

  window.AAB = {
    CFG: CFG, esc: esc, q: q, qa: qa, todayStr: todayStr, dayDiff: dayDiff, addDays: addDays,
    fmtDate: fmtDate, fmtShort: fmtShort, fmtStamp: fmtStamp,
    limit30: limit30, limit50: limit50, countedDays: countedDays, scoreWindow: scoreWindow, pointsOn: pointsOn,
    loadSession: loadSession, saveSession: saveSession, logout: logout, requireLogin: requireLogin,
    call: call, toast: toast, modal: modal, busy: busy, renderTopbar: renderTopbar, configWarning: configWarning
  };
})();
