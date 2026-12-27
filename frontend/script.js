'use strict';

/* ===================== Config ===================== */
// Opened from the Express server (port 5001): use relative URLs. Opened from Live Server or a file: call the server directly.
const API_URL = location.port === '5001' ? '' : 'http://localhost:5001';
const STORAGE = { user: 'loggedInUser', token: 'authToken' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

/* ===================== Helpers ===================== */
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);

// localStorage can throw (private mode, blocked storage), so every access is wrapped.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* ignore */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }
};

// One place for every server call: timeout, safe JSON parsing, friendly errors.
// Pass a payload for POST (or null for GET) and a token to send the login token.
async function api(path, payload, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const headers = {};
  if (payload) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: payload ? 'POST' : 'GET',
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal
    });
    let data = {};
    try { data = await res.json(); } catch { /* server sent no JSON */ }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const message = err.name === 'AbortError'
      ? 'The server took too long to answer. Please try again.'
      : 'Cannot connect to the server. Check that it is running.';
    return { ok: false, networkError: true, data: { message } };
  } finally {
    clearTimeout(timer);
  }
}

function say(el, text, ok = false) {
  el.textContent = text;
  el.classList.toggle('ok', ok);
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  btn.textContent = busy ? 'Please wait...' : label;
}

/* ===================== Floating foods ===================== */
const FOODS = ['🍅','🧅','🥕','🍄','🌿','🧀','🍋','🥚','🌶️','🍝','🥬','🧄','🫒','🍞','🥔','🌽','🥨','🍙'];
const foodLayer = $('foods');
for (let i = 0; i < 20; i++) {
  const el = document.createElement('i');
  el.textContent = FOODS[i % FOODS.length];
  el.style.cssText =
    `left:${rand(2, 96)}%;top:${rand(2, 94)}%;font-size:${rand(18, 34)}px;` +
    `--t:${rand(9, 20)}s;--dl:-${rand(0, 15)}s;--dx:${rand(-40, 40)}px;--dy:${rand(-60, 60)}px;--r:${rand(-40, 40)}deg`;
  foodLayer.appendChild(el);
}

/* ===================== Folded paper ===================== */
const stage = $('stage');
const sheet = $('sheet');
const tilt = $('tilt');
const views = { login: $('form'), signup: $('signupForm'), reset: $('resetForm') };
const firstField = { login: 'user', signup: 'sname', reset: 'remail' };

// Six panels, each hanging from the bottom edge of the one before it.
let parent = null;
for (let k = 0; k < 6; k++) {
  const panel = document.createElement('div');
  panel.className = 'p' + (k ? '' : ' p0');
  panel.style.setProperty('--k', k);
  panel.style.setProperty('--d', k % 2 ? 1 : -1);
  panel.innerHTML = '<div class="f"></div><div class="b">' + (k === 5
    ? '<div class="cover">“Good cooking starts with what you already have.”<small>Chef, tap to unfold</small></div>'
    : '') + '</div>';
  if (k === 0) sheet.insertBefore(panel, views.login);
  else parent.appendChild(panel);
  parent = panel;
}

// Only the visible form is reachable by keyboard and screen readers.
function syncInert() {
  const open = stage.classList.contains('open');
  const current = stage.dataset.view;
  Object.entries(views).forEach(([name, formEl]) => { formEl.inert = !open || name !== current; });
}

function showView(name) {
  stage.dataset.view = name;
  syncInert();
  $(firstField[name]).focus({ preventScroll: true });
}

function setOpen(open) {
  stage.classList.toggle('open', open);
  sheet.setAttribute('aria-expanded', String(open));
  sheet.tabIndex = open ? -1 : 0;
  syncInert();
  if (open) setTimeout(() => $(firstField[stage.dataset.view]).focus({ preventScroll: true }), 2300);
}

sheet.addEventListener('click', () => { if (!stage.classList.contains('open')) setOpen(true); });
sheet.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target === sheet) { e.preventDefault(); setOpen(true); }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && stage.classList.contains('open')) setOpen(false); });

document.querySelectorAll('.fold').forEach((btn) => {
  btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); sheet.focus({ preventScroll: true }); });
});

[['toSignup', 'signup'], ['toLogin', 'login'], ['forgot', 'reset'], ['backLogin', 'login']].forEach(([id, view]) => {
  $(id).addEventListener('click', (e) => { e.preventDefault(); showView(view); });
});

$('eye').addEventListener('click', () => {
  const pass = $('pass');
  const hidden = pass.type === 'password';
  pass.type = hidden ? 'text' : 'password';
  $('eye').textContent = hidden ? 'hide' : 'show';
});

// 3D tilt that follows the pointer, and scaling so the paper fits small screens.
stage.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect();
  tilt.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 16).toFixed(2) + 'deg');
  tilt.style.setProperty('--rx', ((.5 - (e.clientY - r.top) / r.height) * 12).toFixed(2) + 'deg');
});
stage.addEventListener('pointerleave', () => {
  tilt.style.setProperty('--rx', '0deg');
  tilt.style.setProperty('--ry', '0deg');
});
const fit = () => tilt.style.setProperty('--s', Math.min(1, stage.clientWidth * .94 / 340).toFixed(3));
addEventListener('resize', fit);
fit();

/* ===================== Sign up ===================== */
views.signup.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('smsg');
  const btn = $('ssend');
  const name = $('sname').value.trim();
  const email = $('semail').value.trim().toLowerCase();
  const password = $('spass').value;
  const confirm = $('sconf').value;

  if (!name || !email || !password || !confirm) return say(msg, 'Please fill in all the fields.');
  if (!EMAIL_RE.test(email)) return say(msg, 'Enter a valid email address.');
  if (password.length < MIN_PASSWORD) return say(msg, `Password must be at least ${MIN_PASSWORD} characters.`);
  if (password !== confirm) return say(msg, 'The two passwords do not match.');

  setBusy(btn, true, 'Create account');
  const { ok, data } = await api('/api/signup', { name, email, password });
  setBusy(btn, false, 'Create account');
  say(msg, data.message || (ok ? 'Account created. You can log in now.' : 'Could not create the account.'), ok);

  if (ok) {
    views.signup.reset();
    $('user').value = email;
    setTimeout(() => { say(msg, ''); showView('login'); }, 1200);
  }
});

/* ===================== Log in ===================== */
views.login.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('msg');
  const btn = views.login.querySelector('.go');
  const identifier = $('user').value.trim(); // the server accepts either the email or the name
  const password = $('pass').value;

  if (!identifier || !password) return say(msg, 'Please enter your email or name and your password.');

  setBusy(btn, true, 'Log in');
  const { ok, data } = await api('/api/login', { email: identifier, password });
  setBusy(btn, false, 'Log in');
  if (!ok) return say(msg, data.message || 'Incorrect email or password.');

  say(msg, `Welcome, ${data.name}!`, true);
  views.login.reset();
  store.set(STORAGE.user, data.name);
  if (data.token) store.set(STORAGE.token, data.token); else store.remove(STORAGE.token);
  setTimeout(() => { say(msg, ''); updateUI(); }, 900);
});

/* ===================== Forgot password ===================== */
views.reset.addEventListener('submit', (e) => {
  e.preventDefault();
  say($('rmsg'), 'Password reset is coming soon.');
});

/* ===================== Logged-in state ===================== */
const teaser = $('teaserContainer');
const flightLayer = $('flightLayer');
const paperPlane = document.querySelector('.paper-plane');
const pageWorld = $('page-world');

const show = (el, visible) => { if (el) { el.hidden = !visible; el.style.display = visible ? '' : 'none'; } };

function updateUI() {
  const user = store.get(STORAGE.user);
  const navCta = $('navCta');
  const who = $('who');

  show(stage, !user);
  show(teaser, Boolean(user));
  if (user) {
    $('welcomeHeader').textContent = `Are you ready to cook your dish with us, ${user}?`;
  }
  stage.closest('.connect').classList.toggle('logged-in', Boolean(user));
  if (who) { show(who, Boolean(user)); who.textContent = user ? `Hi, ${user}` : ''; }
  if (navCta) {
    navCta.textContent = user ? 'Log out' : 'Log in';
    navCta.setAttribute('href', user ? '#' : '#connect');
    navCta.dataset.out = user ? '1' : '';
  }
}

// After a refresh the page shows the saved user at once, then asks the server to confirm the token.
async function restoreSession() {
  const token = store.get(STORAGE.token);
  if (!token) return; // older name-only session: keep showing it
  const { ok, networkError, data } = await api('/api/me', null, token);
  if (ok) {
    store.set(STORAGE.user, data.name);
  } else if (!networkError) { // token expired or invalid: log out cleanly
    store.remove(STORAGE.user);
    store.remove(STORAGE.token);
  }
  updateUI();
}

function handleLogout() {
  store.remove(STORAGE.user);
  store.remove(STORAGE.token);
  setOpen(false);
  updateUI();
}

function launchPicker() {
  if (document.body.classList.contains('taking-off')) return;

  pageWorld.style.setProperty('--fold-origin', `${window.scrollY + window.innerHeight / 2}px`);
  document.body.classList.add('taking-off');
  $('readyCook').disabled = true;
  flightLayer.setAttribute('aria-hidden', 'false');
  const destination = setTimeout(() => {
    location.href = 'picker.html';
  }, 1600);
  paperPlane.addEventListener('animationend', () => {
    clearTimeout(destination);
    location.href = 'picker.html';
  }, { once: true });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    clearTimeout(destination);
    location.href = 'picker.html';
  }
}

$('readyCook').addEventListener('click', launchPicker);

$('navCta')?.addEventListener('click', (e) => {
  if (e.currentTarget.dataset.out) { e.preventDefault(); handleLogout(); }
});

updateUI();
restoreSession();