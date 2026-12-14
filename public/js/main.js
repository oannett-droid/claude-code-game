// נקודת הכניסה: ניהול מסכים, HUD, טבלת שיאים וחיבור בין המשחק ל-Firebase.
import { Game, W, H } from './game.js';
import { Input } from './input.js';
import * as audio from './audio.js';
import { BRICK_TYPES, drawBrickPreview } from './bricks.js';
import { POWERUPS, CAP_W, CAP_H, drawCapsulePreview, drawIconPreview } from './powerups.js';
import * as fb from './firebase.js';

const $ = (sel) => document.querySelector(sel);
const NICK_KEY = 'bb-nick';
// אותיות (כולל עברית), ספרות, רווח, נקודה, מקף וקו תחתון
const NICK_RE = /^[\p{L}\p{N} _.\-]{2,15}$/u;
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- מסכים ----------
const screens = ['screen-start', 'screen-game', 'screen-over', 'screen-board'];
function show(id) {
  for (const s of screens) $('#' + s).classList.toggle('active', s === id);
  if (id === 'screen-game') fitCanvas();
}

// ---------- מקרא בהוראות ----------
function scaledCanvas(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.style.width = w * scale + 'px';
  c.style.height = h * scale + 'px';
  return c;
}

function buildLegend() {
  const bricks = $('#legend-bricks');
  for (const [ch, t] of Object.entries(BRICK_TYPES)) {
    const li = document.createElement('li');
    const pics = document.createElement('span');
    pics.className = 'pics';
    const hps = t.id === 'strong' ? [2, 1] : [null];
    for (const hp of hps) {
      const c = scaledCanvas(38, 20, hps.length > 1 ? 1.3 : 2);
      drawBrickPreview(c, ch, hp);
      pics.append(c);
    }
    li.append(pics, textBlock(t.name, t.desc));
    bricks.append(li);
  }
  for (const [key, p] of Object.entries(POWERUPS)) {
    const li = document.createElement('li');
    const pics = document.createElement('span');
    pics.className = 'pics';
    const c = scaledCanvas(CAP_W + 2, CAP_H + 2, 2.5);
    drawCapsulePreview(c, key);
    pics.append(c);
    const dur = p.duration ? ` (${p.duration} שניות)` : '';
    li.append(pics, textBlock(p.name, p.desc + dur));
    $(p.trap ? '#legend-traps' : '#legend-powerups').append(li);
  }
}

function textBlock(title, desc) {
  const span = document.createElement('span');
  const b = document.createElement('b');
  b.textContent = title;
  const s = document.createElement('small');
  s.textContent = desc;
  span.append(b, s);
  return span;
}

// ---------- התאמת גודל הלוח למסך ----------
const canvas = $('#canvas');
const stage = $('#stage');
function fitCanvas() {
  const r = stage.getBoundingClientRect();
  const border = 6;
  const scale = Math.max(0.3, Math.min((r.width - border - 4) / W, (r.height - border - 4) / H));
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
new ResizeObserver(fitCanvas).observe(stage);

// ---------- HUD ----------
const hudScore = $('#hud-score');
const hudLevel = $('#hud-level');
const hudLives = $('#hud-lives');
const overlay = $('#overlay');
const effectsEl = $('#effects');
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

// טיימרים של בונוסים זמניים
function onEffects(effects) {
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
      const sec = document.createElement('span');
      sec.className = 'sec';
      el.append(ring, sec);
      el.setAttribute('aria-label', p.name);
      effectsEl.append(el);
      fxEls.set(key, el);
    }
    const pct = Math.max(0, e.left / e.duration) * 100;
    el.style.setProperty('--p', pct.toFixed(1) + '%');
    const s = Math.ceil(e.left);
    const sec = el.lastChild;
    if (sec.textContent !== String(s)) sec.textContent = s;
    el.classList.toggle('ending', e.left < 3);
  }
}

// ---------- המשחק ----------
const input = new Input($('#screen-game'), canvas, W);
const game = new Game(canvas, input, { onHud, onOverlay, onToast, onEffects, onGameOver });
game.debug = params.has('debug');
let nickname = '';

function startGame() {
  show('screen-game');
  fxEls.forEach((el) => el.remove());
  fxEls.clear();
  input.enabled = true;
  game.start();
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
