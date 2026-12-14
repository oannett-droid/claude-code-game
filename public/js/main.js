// נקודת הכניסה: ניהול מסכים, פריסה (מחשב/טלפון), HUD, טבלת שיאים וחיבור ל-Firebase.
import { Game } from './game.js';
import { Input } from './input.js';
import * as audio from './audio.js';
import { BRICK_TYPES, SURPRISE_INFO, drawBrickPreview } from './bricks.js';
import { POWERUPS, CAP_W, CAP_H, drawCapsulePreview, drawIconPreview } from './powerups.js';
import * as fb from './firebase.js';

const $ = (sel) => document.querySelector(sel);
const NICK_KEY = 'bb-nick';
// אותיות (כולל עברית), ספרות, רווח, נקודה, מקף וקו תחתון
const NICK_RE = /^[\p{L}\p{N} _.\-]{2,15}$/u;
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches;
// חייב להתאים ל-media query של המחשב ב-style.css
const desktopMQ = matchMedia('(min-width: 900px) and (orientation: landscape)');
const isDesktop = () => desktopMQ.matches;

// ---------- מסכים ----------
const screens = ['screen-start', 'screen-game', 'screen-over', 'screen-board'];
let current = 'screen-start';
function show(id) {
  current = id;
  for (const s of screens) $('#' + s).classList.toggle('active', s === id);
  if (id === 'screen-game') fitCanvas();
  if (id === 'screen-start' && isDesktop()) loadBoard($('#board-start'));
}

// ---------- מקרא בהוראות ----------
function scaledCanvas(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.style.width = w * scale + 'px';
  c.style.height = h * scale + 'px';
  return c;
}

function legendItem(canvases, title, desc) {
  const li = document.createElement('li');
  const pics = document.createElement('span');
  pics.className = 'pics';
  pics.append(...canvases);
  li.append(pics, textBlock(title, desc));
  return li;
}

function brickCanvas(ch, hp, surprise, scale) {
  const c = scaledCanvas(42, 22, scale);
  drawBrickPreview(c, ch, hp, surprise);
  return c;
}

function capsuleCanvas(key, scale) {
  const c = scaledCanvas(CAP_W + 2, CAP_H + 2, scale);
  drawCapsulePreview(c, key);
  return c;
}

// פריט ברשת קומפקטית: ציור + שם קצר (התיאור ב-title)
function gridItem(canvas, title, desc, trap) {
  const li = document.createElement('li');
  if (trap) li.className = 'trap';
  li.title = desc ? `${title}: ${desc}` : title;
  const name = document.createElement('span');
  name.textContent = (trap ? '⚠ ' : '') + title;
  li.append(canvas, name);
  return li;
}

function buildLegend() {
  const full = $('#legend-bricks');
  const grid = $('#legend-grid');
  const mini = $('#legend-mini');
  for (const [ch, t] of Object.entries(BRICK_TYPES)) {
    // בחלון ההוראות: כל המצבים (הסדקים גדלים)
    const hps = t.id === 'strong' ? [2, 1] : t.id === 'armored' ? [3, 2, 1] : [null];
    const scale = hps.length === 3 ? 1 : hps.length === 2 ? 1.45 : 2;
    full.append(legendItem(hps.map((hp) => brickCanvas(ch, hp, false, scale)), t.name, t.desc));
    grid.append(gridItem(brickCanvas(ch, hps[hps.length > 1 ? 1 : 0], false, 1.2), t.name, t.desc));
  }
  full.append(legendItem([brickCanvas('n', null, true, 2)], SURPRISE_INFO.name, SURPRISE_INFO.desc));
  grid.append(gridItem(brickCanvas('n', null, true, 1.2), 'הפתעה', SURPRISE_INFO.desc));
  mini.append(gridItem(brickCanvas('n', null, true, 1.1), 'הפתעה', SURPRISE_INFO.desc));
  for (const [key, p] of Object.entries(POWERUPS)) {
    const dur = p.duration ? ` (${p.duration} שניות)` : '';
    $('#legend-powerups').append(legendItem([capsuleCanvas(key, 2)], (p.trap ? '⚠ ' : '') + p.name, p.desc + dur));
    grid.append(gridItem(capsuleCanvas(key, 1.8), p.name, p.desc + dur, p.trap));
    mini.append(gridItem(capsuleCanvas(key, 1.6), p.name, p.desc + dur, p.trap));
  }
}

// ---------- חלון הוראות ----------
const helpModal = $('#help-modal');
document.querySelectorAll('.btn-help').forEach((b) => b.addEventListener('click', () => {
  helpModal.hidden = false;
  $('#btn-help-close').focus();
}));
$('#btn-help-close').addEventListener('click', () => { helpModal.hidden = true; });
helpModal.addEventListener('click', (e) => { if (e.target === helpModal) helpModal.hidden = true; });
document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.id !== tab.dataset.tab; });
}));

function textBlock(title, desc) {
  const span = document.createElement('span');
  const b = document.createElement('b');
  b.textContent = title;
  span.append(b);
  if (desc) {
    const s = document.createElement('small');
    s.textContent = desc;
    span.append(s);
  }
  return span;
}

// ---------- גודל הלוח לפי המסך ----------
const canvas = $('#canvas');
const stage = $('#stage');
const BORDER = 6;

// הגודל הלוגי של הלוח לשלב הבא: ממלא את השטח הפנוי בלי פסים ריקים
function pickBoardSize() {
  const r = stage.getBoundingClientRect();
  const aw = Math.max(200, r.width - BORDER - 8);
  const ah = Math.max(200, r.height - BORDER - 8);
  if (isDesktop()) {
    const h = 720;
    return { w: Math.max(480, Math.min(960, Math.round((h * aw) / ah))), h };
  }
  const w = 480;
  return { w, h: Math.max(640, Math.min(960, Math.round((w * ah) / aw))) };
}

function fitCanvas() {
  if (!game) return;
  const r = stage.getBoundingClientRect();
  const scale = Math.max(0.2, Math.min((r.width - BORDER - 8) / game.W, (r.height - BORDER - 8) / game.H));
  canvas.style.width = Math.floor(game.W * scale) + 'px';
  canvas.style.height = Math.floor(game.H * scale) + 'px';
}

// ---------- HUD ----------
const hudScore = $('#hud-score');
const hudLevel = $('#hud-level');
const hudLives = $('#hud-lives');
const overlay = $('#overlay');
const fxEls = new Map();

function onHud({ score, lives, level }) {
  hudScore.textContent = score.toLocaleString('he-IL');
  hudLevel.textContent = `${level}/6`;
  hudLives.textContent = '♥'.repeat(Math.max(0, lives));
  hudLives.setAttribute('aria-label', `${lives} חיים`);
}

function onOverlay(title, sub) {
  if (!title) { overlay.hidden = true; return; }
  $('#overlay-title').textContent = title;
  $('#overlay-sub').textContent = sub === 'start'
    ? (isTouch ? 'הקישו על המסך כדי לשגר' : 'לחצו או הקישו רווח כדי לשגר')
    : (sub || '');
  overlay.hidden = false;
}

let toastTimer;
function onToast(text, color) {
  const t = $('#toast');
  t.hidden = true;
  void t.offsetWidth; // הפעלה מחדש של האנימציה
  t.textContent = text;
  t.style.background = color;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 1200);
}

// טיימרים של בונוסים זמניים: בטלפון מעל הלוח, במחשב בעמודת הצד
let fxContainer = null;
function resetEffects() {
  fxEls.forEach((el) => el.remove());
  fxEls.clear();
  fxContainer = isDesktop() ? $('#effects-side') : $('#effects');
}

function onEffects(effects) {
  if (!fxContainer) resetEffects();
  for (const [key, el] of fxEls) {
    if (!effects[key]) { el.remove(); fxEls.delete(key); }
  }
  for (const [key, e] of Object.entries(effects)) {
    let el = fxEls.get(key);
    if (!el) {
      const p = POWERUPS[key];
      el = document.createElement('div');
      el.className = 'fx' + (p.trap ? ' trap' : '');
      el.style.setProperty('--c', p.color);
      el.title = p.name;
      const ring = document.createElement('div');
      ring.className = 'ring';
      const core = document.createElement('div');
      core.className = 'core';
      const c = document.createElement('canvas');
      c.width = 7; c.height = 7;
      drawIconPreview(c, key);
      core.append(c);
      ring.append(core);
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = p.name;
      const sec = document.createElement('span');
      sec.className = 'sec';
      el.append(ring, name, sec);
      el.setAttribute('aria-label', p.name);
      fxContainer.append(el);
      fxEls.set(key, el);
    }
    const pct = Math.max(0, e.left / e.duration) * 100;
    el.style.setProperty('--p', pct.toFixed(1) + '%');
    const s = Math.ceil(e.left);
    const sec = el.lastChild;
    if (sec.textContent !== String(s)) sec.textContent = s;
    el.classList.toggle('ending', e.left < 3);
  }
  $('#effects-empty').hidden = fxEls.size > 0;
}

// ---------- המשחק ----------
let game = null;
const input = new Input($('#screen-game'), canvas, () => game.W);
game = new Game(canvas, input, {
  onHud, onOverlay, onToast, onEffects, onGameOver,
  getBoardSize: () => { const s = pickBoardSize(); requestAnimationFrame(fitCanvas); return s; },
});
game.debug = params.has('debug');
let nickname = '';

window.addEventListener('resize', fitCanvas);
new ResizeObserver(fitCanvas).observe(stage);
desktopMQ.addEventListener('change', () => {
  resetEffects();
  if (current === 'screen-start' && isDesktop()) loadBoard($('#board-start'));
});

function startGame() {
  show('screen-game');
  resetEffects();
  input.enabled = true;
  game.start();
  fitCanvas();
  if (isDesktop()) loadBoard($('#board-side'));
}

// ---------- השהיה ----------
const pauseMenu = $('#pause-menu');
function pauseGame() {
  if (!game.running || game.paused) return;
  game.pause();
  pauseMenu.hidden = false;
  $('#btn-resume').focus();
}
function resumeGame() {
  pauseMenu.hidden = true;
  game.resume();
}
input.onPause = () => (game.paused ? resumeGame() : pauseGame());
$('#btn-pause').addEventListener('click', pauseGame);
$('#btn-resume').addEventListener('click', resumeGame);
$('#btn-quit').addEventListener('click', () => {
  pauseMenu.hidden = true;
  game.stop();
  input.enabled = false;
  show('screen-start');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------- השתקה ----------
const muteBtn = $('#btn-mute');
function updateMute() {
  muteBtn.textContent = audio.isMuted() ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-label', audio.isMuted() ? 'הפעלת צלילים' : 'השתקה');
}
muteBtn.addEventListener('click', () => { audio.setMuted(!audio.isMuted()); updateMute(); });
updateMute();

// ---------- מסך פתיחה ----------
const nickInput = $('#nick');
const nickError = $('#nick-error');
nickInput.value = localStorage.getItem(NICK_KEY) || '';

$('#start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const nick = nickInput.value.trim().replace(/\s+/g, ' ');
  if (!NICK_RE.test(nick)) {
    nickError.textContent = 'כינוי צריך להיות 2–15 תווים: אותיות, ספרות, רווח, נקודה או מקף.';
    nickError.hidden = false;
    nickInput.focus();
    return;
  }
  nickError.hidden = true;
  nickname = nick;
  localStorage.setItem(NICK_KEY, nick);
  audio.unlock();
  // התחברות אנונימית ברקע. המשחק לא מחכה לה.
  if (fb.isConfigured) fb.signIn().catch((err) => console.warn('signIn failed', err));
  startGame();
});

$('#btn-scores').addEventListener('click', () => {
  show('screen-board');
  loadBoard($('#board-main'));
});
$('#btn-back').addEventListener('click', () => show('screen-start'));

// ---------- סוף משחק ----------
async function onGameOver({ score, level, won }) {
  input.enabled = false;
  $('#over-title').textContent = won ? '🎉 ניצחון! 🎉' : 'המשחק נגמר';
  $('#over-score').textContent = score.toLocaleString('he-IL');
  $('#over-level').textContent = level;
  const status = $('#save-status');
  const board = $('#board-over');
  setTimeout(() => show('screen-over'), won ? 600 : 900);

  if (!fb.isConfigured) {
    status.className = 'status err';
    status.textContent = 'טבלת השיאים עדיין לא מחוברת.';
    boardMessage(board, 'אין חיבור לטבלת השיאים');
    return;
  }
  status.className = 'status';
  status.textContent = 'שומרים את התוצאה…';
  boardMessage(board, 'טוען…');
  let myId = null;
  try {
    myId = await fb.saveScore({ name: nickname, score, level });
    status.className = 'status ok';
    status.textContent = '✔ התוצאה נשמרה!';
  } catch (err) {
    console.warn('saveScore failed', err);
    status.className = 'status err';
    status.textContent = 'לא הצלחנו לשמור את התוצאה (אולי אין אינטרנט?)';
  }
  await loadBoard(board, myId);
}

function boardMessage(list, text) {
  list.replaceChildren();
  const li = document.createElement('li');
  li.className = 'msg';
  li.textContent = text;
  list.append(li);
}

async function loadBoard(list, highlightId) {
  if (!fb.isConfigured) { boardMessage(list, 'טבלת השיאים עדיין לא מחוברת'); return; }
  boardMessage(list, 'טוען…');
  try {
    const rows = await fb.getTopScores(10);
    if (!rows.length) { boardMessage(list, 'עדיין אין שיאים. אולי תהיו הראשונים?'); return; }
    list.replaceChildren();
    for (const r of rows) {
      const li = document.createElement('li');
      if (r.id === highlightId) li.classList.add('me');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = r.name; // textContent: בטוח מפני הזרקת HTML
      const lvl = document.createElement('small');
      lvl.textContent = `שלב ${r.level}`;
      name.append(lvl);
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = Number(r.score).toLocaleString('he-IL');
      li.append(name, pts);
      list.append(li);
    }
  } catch (err) {
    console.warn('getTopScores failed', err);
    boardMessage(list, 'לא הצלחנו לטעון את טבלת השיאים');
  }
}

$('#btn-again').addEventListener('click', () => { audio.unlock(); startGame(); });
$('#btn-menu').addEventListener('click', () => show('screen-start'));

// ---------- דיבאג ----------
if (game.debug) {
  window.addEventListener('keydown', (e) => game.debugKey(e.key.toLowerCase()));
  window.__game = game;
}

buildLegend();
if (isDesktop()) loadBoard($('#board-start'));
