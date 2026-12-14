// בונוסים ומלכודות: הגדרות, בחירה אקראית וציור הקפסולות.
import { drawBitmap, shade } from './bricks.js';

// איזה חלק מהלבנות השבירות (רגילה/חזקה/משוריינת) יהיו לבנות הפתעה בכל שלב
export const SURPRISE_RATIO = 0.16;
export const CAP_W = 26;
export const CAP_H = 13;

// אייקונים בגודל 7x7 פיקסלים
const ICONS = {
  magnet: [
    'XX...XX',
    'XX...XX',
    'XX...XX',
    'XX...XX',
    'XXX.XXX',
    '.XXXXX.',
    '..XXX..',
  ],
  multi: [
    '..XXX..',
    '..XXX..',
    '.......',
    'XXX.XXX',
    'XXX.XXX',
    '.......',
    '.......',
  ],
  wide: [
    '.......',
    '.X...X.',
    'XX...XX',
    'XXXXXXX',
    'XX...XX',
    '.X...X.',
    '.......',
  ],
  slow: [
    'XXXXXXX',
    '.X...X.',
    '..XXX..',
    '...X...',
    '..X.X..',
    '.XXXXX.',
    'XXXXXXX',
  ],
  life: [
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ],
  fire: [
    '...X...',
    '..XX...',
    '..XXX.X',
    '.XXXXXX',
    'XXXXXXX',
    'XXX.XXX',
    '.XXXXX.',
  ],
  laser: [
    '....XX.',
    '...XX..',
    '..XX...',
    '.XXXXX.',
    '...XX..',
    '..XX...',
    '.XX....',
  ],
  shrink: [
    'X.....X',
    'XX...XX',
    '.XX.XX.',
    '..X.X..',
    '.XX.XX.',
    'XX...XX',
    'X.....X',
  ],
  fast: [
    '.......',
    'X..X...',
    '.X..X..',
    '..X..X.',
    '.X..X..',
    'X..X...',
    '.......',
  ],
};

// duration = שניות (0 = מיידי)
export const POWERUPS = {
  magnet: { name: 'מגנט',          color: '#a050ff', icon: '#ffffff', duration: 15, trap: false, weight: 1.0, desc: 'הכדור נדבק למשטח. לחיצה או הקשה משחררת' },
  multi:  { name: 'מרבה כדורים',   color: '#3b7bff', icon: '#ffffff', duration: 0,  trap: false, weight: 1.0, desc: 'כל כדור מתפצל ל-3 כדורים' },
  wide:   { name: 'משטח רחב',      color: '#22b33a', icon: '#ffffff', duration: 15, trap: false, weight: 1.0, desc: 'המשטח מתרחב' },
  slow:   { name: 'כדור איטי',     color: '#1fb5e8', icon: '#ffffff', duration: 12, trap: false, weight: 1.0, desc: 'הכדור זז לאט יותר' },
  life:   { name: 'חיים נוספים',   color: '#ff4f9a', icon: '#ffffff', duration: 0,  trap: false, weight: 0.5, desc: 'עוד חיים אחד' },
  fire:   { name: 'כדור אש',       color: '#ff7a1a', icon: '#ffe14d', duration: 10, trap: false, weight: 0.8, desc: 'הכדור עובר דרך לבנים ושובר אותן' },
  laser:  { name: 'לייזר',         color: '#e02424', icon: '#ffffff', duration: 10, trap: false, weight: 0.9, desc: 'המשטח יורה קרני לייזר שוברות' },
  shrink: { name: 'משטח מתכווץ',   color: '#3a3f47', icon: '#ff4d4d', duration: 10, trap: true,  weight: 0.9, desc: 'מלכודת! המשטח מתכווץ' },
  fast:   { name: 'כדור מהיר',     color: '#ffd400', icon: '#111111', duration: 10, trap: true,  weight: 0.9, desc: 'מלכודת! הכדור מאיץ' },
};

// בונוסים שמבטלים זה את זה
export const OPPOSITES = { wide: 'shrink', shrink: 'wide', slow: 'fast', fast: 'slow' };

export function pickPowerup(rand = Math.random) {
  const entries = Object.entries(POWERUPS);
  const total = entries.reduce((s, [, p]) => s + p.weight, 0);
  let r = rand() * total;
  for (const [key, p] of entries) {
    r -= p.weight;
    if (r <= 0) return key;
  }
  return entries[0][0];
}

export function drawIcon(ctx, type, x, y, color) {
  drawBitmap(ctx, ICONS[type], x, y, color || POWERUPS[type].icon);
}

// קפסולה: x,y = פינה שמאלית עליונה
export function drawCapsule(ctx, type, x, y, time = 0) {
  const p = POWERUPS[type];
  x = Math.round(x); y = Math.round(y);
  const c = p.color;
  // צורת גלולה עם קו מתאר כהה, הדגשת אור וצל
  ctx.fillStyle = p.trap ? '#ff2d2d' : '#0a0a14';
  ctx.fillRect(x + 2, y, CAP_W - 4, CAP_H);
  ctx.fillRect(x, y + 2, CAP_W, CAP_H - 4);
  ctx.fillRect(x + 1, y + 1, CAP_W - 2, CAP_H - 2);
  ctx.fillStyle = c;
  ctx.fillRect(x + 2, y + 1, CAP_W - 4, CAP_H - 2);
  ctx.fillRect(x + 1, y + 2, CAP_W - 2, CAP_H - 4);
  ctx.fillStyle = shade(c, 0.55);
  ctx.fillRect(x + 3, y + 2, CAP_W - 6, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 3, y + 2, 2, 1);
  ctx.fillStyle = shade(c, -0.4);
  ctx.fillRect(x + 3, y + CAP_H - 3, CAP_W - 6, 1);
  if (p.trap) {
    // פסי אזהרה מהבהבים
    const on = Math.floor(time * 6) % 2 === 0;
    ctx.fillStyle = on ? '#ff2d2d' : '#111';
    ctx.fillRect(x + 2, y + 3, 2, CAP_H - 6);
    ctx.fillRect(x + CAP_W - 4, y + 3, 2, CAP_H - 6);
  }
  drawIcon(ctx, type, x + Math.floor(CAP_W / 2) - 3, y + 3);
}

export function drawCapsulePreview(canvas, type) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCapsule(ctx, type, 1, 1, 0);
}

export function drawIconPreview(canvas, type) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawIcon(ctx, type, 0, 0);
}
