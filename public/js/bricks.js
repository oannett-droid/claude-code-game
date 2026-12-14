// סוגי הלבנים: הגדרות, יצירה וציור בסגנון רטרו פיקסלים.
// כל מצב של לבנה מצויר פעם אחת לקנבס נסתר (מטמון), ובכל פריים מוסיפים רק את החלקים המונפשים.

export const BRICK_TYPES = {
  n: { id: 'normal',    name: 'רגילה',    hp: 1,        points: 10, desc: 'נשברת במכה אחת' },
  s: { id: 'strong',    name: 'חזקה',     hp: 2,        points: 20, desc: '2 מכות. נסדקת ומשנה צבע אחרי המכה הראשונה' },
  a: { id: 'armored',   name: 'משוריינת', hp: 3,        points: 40, desc: '3 מכות. הסדקים גדלים עם כל מכה' },
  m: { id: 'metal',     name: 'מתכת',     hp: Infinity, points: 0,  desc: 'לא נשברת בכלל. מכשול' },
  x: { id: 'explosive', name: 'נפיצה',    hp: 1,        points: 30, desc: 'מתפוצצת ושוברת את כל הלבנים שסביבה' },
};

export const SURPRISE_INFO = {
  name: 'לבנת הפתעה',
  desc: 'מסומנת ב-? נוצץ. כשהיא נשברת נופלת ממנה קפסולה: בונוס או מלכודת',
};

// צבעים עזים לפי שורה ללבנים רגילות
const ROW_COLORS = ['#ff4fa3', '#ffd21f', '#33e06a', '#22c3ff', '#a46bff', '#ff7a2f'];
const STRONG = ['#c2461a', '#ff8a2a'];              // [אחרי מכה, שלמה]
const ARMORED = ['#7fa9e6', '#4f7cc4', '#2f5596'];  // לפי hp: 1,2,3
const METAL_ROWS = ['#f6f9fc', '#e3e9ef', '#c9d2db', '#aeb9c4', '#939fab', '#a9b4bf', '#cdd5dd', '#b4bec8'];
const EXPLOSIVE = '#e3262e';
const GOLD = '#ffd84a';

export function createBrick(char, col, row, x, y, w, h) {
  const t = BRICK_TYPES[char];
  if (!t) return null;
  return {
    char, type: t.id, hp: t.hp, maxHp: t.hp, points: t.points,
    col, row, x, y, w, h,
    alive: true, flash: 0, surprise: false,
    color: ROW_COLORS[row % ROW_COLORS.length],
    seed: (col * 7 + row * 13) % 11,
  };
}

export function brickColor(b) {
  switch (b.type) {
    case 'normal': return b.color;
    case 'strong': return STRONG[b.hp - 1] || STRONG[1];
    case 'armored': return ARMORED[b.hp - 1] || ARMORED[2];
    case 'metal': return '#c9d2db';
    case 'explosive': return EXPLOSIVE;
  }
  return '#fff';
}

// הבהרה (amt>0) או הכהיה (amt<0) של צבע hex
const shadeCache = new Map();
export function shade(hex, amt) {
  const key = hex + amt;
  let out = shadeCache.get(key);
  if (out) return out;
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  out = '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  shadeCache.set(key, out);
  return out;
}

export function drawBitmap(ctx, rows, x, y, color, color2, s = 1) {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'X') { ctx.fillStyle = color; ctx.fillRect(x + i * s, y + j * s, s, s); }
      else if (ch === 'Y') { ctx.fillStyle = color2 || color; ctx.fillRect(x + i * s, y + j * s, s, s); }
    }
  }
}

// ---------- כלי ציור פיקסלים ----------

// מספר פסאודו-אקראי קבוע לפי seed
function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

// קו פיקסלים (ברזנהאם)
function pixelLine(g, x0, y0, x1, y1, color) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  g.fillStyle = color;
  for (;;) {
    g.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// גוף בסיסי: קו מתאר, פינות מעוגלות, הדגשת אור למעלה/שמאל וצל למטה/ימין
function bevelBox(g, w, h, base) {
  g.fillStyle = shade(base, -0.72);
  g.fillRect(1, 0, w - 2, h);
  g.fillRect(0, 1, w, h - 2);
  g.fillStyle = base;
  g.fillRect(1, 1, w - 2, h - 2);
  // אור
  g.fillStyle = shade(base, 0.6);
  g.fillRect(2, 1, w - 4, 1);
  g.fillStyle = shade(base, 0.32);
  g.fillRect(1, 2, w - 3, 1);
  g.fillRect(1, 2, 2, h - 4);
  // צל
  g.fillStyle = shade(base, -0.38);
  g.fillRect(2, h - 3, w - 3, 1);
  g.fillRect(w - 3, 2, 1, h - 4);
  g.fillStyle = shade(base, -0.55);
  g.fillRect(2, h - 2, w - 4, 1);
  g.fillRect(w - 2, 2, 1, h - 4);
}

// סדק: קו כהה עם שוליים בהירים, עם הסתעפויות
function drawCrack(g, w, h, seed, size, base) {
  const r = rng(seed + size * 17);
  const dark = shade(base, -0.82);
  const light = shade(base, 0.45);
  const branches = size === 1 ? 1 : 3;
  const len = size === 1 ? 0.35 : 0.85;
  let x = w * (0.3 + r() * 0.35), y = 2;
  const pts = [[x, y]];
  const steps = size === 1 ? 3 : 6;
  for (let i = 0; i < steps; i++) {
    x += (r() - 0.5) * w * 0.22;
    y += (h * len) / steps + r() * 1.2;
    pts.push([Math.max(3, Math.min(w - 4, x)), Math.min(h - 3, y)]);
  }
  const lines = [];
  for (let i = 1; i < pts.length; i++) lines.push([pts[i - 1], pts[i]]);
  for (let b = 1; b < branches; b++) {
    const p = pts[1 + Math.floor(r() * (pts.length - 2))];
    const dir = r() < 0.5 ? -1 : 1;
    const q = [p[0] + dir * w * (0.12 + r() * 0.12), p[1] + h * (0.15 + r() * 0.2)];
    const q2 = [q[0] + dir * w * 0.08, Math.min(h - 3, q[1] + h * 0.15)];
    lines.push([p, q], [q, q2]);
  }
  for (const [a, c] of lines) pixelLine(g, a[0] + 1, a[1], c[0] + 1, c[1], light);
  for (const [a, c] of lines) pixelLine(g, a[0], a[1], c[0], c[1], dark);
}

const BOMB = [
  '......YY',
  '.....Y..',
  '..XXX...',
  '.XXXXX..',
  'XXWXXXX.',
  'XWXXXXX.',
  'XXXXXXX.',
  'XXXXXXX.',
  '.XXXXX..',
  '..XXX...',
];
const BOMB_L = [
  '.........YY.',
  '........Y...',
  '.......Y....',
  '...XXXX.....',
  '..XXXXXX....',
  '.XXXXXXXX...',
  'XXWWXXXXXX..',
  'XWWXXXXXXX..',
  'XWXXXXXXXX..',
  'XXXXXXXXXX..',
  'XXXXXXXXXX..',
  '.XXXXXXXX...',
  '..XXXXXX....',
  '...XXXX.....',
];
// סימן שאלה עבה (לבנה רגילה) וגרסה שמוכפלת פי 2 ללבנים גבוהות
const QMARK_B = [
  '.XXXX.',
  'XX..XX',
  '....XX',
  '...XX.',
  '..XX..',
  '..XX..',
  '......',
  '..XX..',
  '..XX..',
];
const QMARK = [
  '.XXX.',
  'X...X',
  '....X',
  '...X.',
  '..X..',
  '.....',
  '..X..',
];

// מיקום הפצצה בתוך לבנה נפיצה (לפי גודל הלבנה)
function bombLayout(w, h) {
  const big = h >= 22;
  const bmp = big ? BOMB_L : BOMB;
  const bx = Math.round(w / 2 - bmp[0].length / 2);
  const by = Math.round(h / 2 - bmp.length / 2);
  // קצה הפתיל
  return { bmp, bx, by, sx: bx + (big ? 10 : 7), sy: by - 1 };
}

// ---------- ציור כל סוג (לקנבס נסתר) ----------

function paintNormal(g, b) {
  const { w, h } = b;
  const c = b.color;
  bevelBox(g, w, h, c);
  // פס ברק "זכוכית"
  g.fillStyle = shade(c, 0.45);
  g.fillRect(4, 3, Math.floor(w * 0.55), 2);
  g.fillStyle = '#ffffff';
  g.fillRect(4, 3, 3, 1);
  g.fillRect(4, 4, 1, 1);
  // ניצוץ בפינה
  g.fillRect(w - 7, h - 6, 1, 1);
  g.fillStyle = shade(c, 0.25);
  g.fillRect(w - 8, h - 6, 3, 1);
  g.fillRect(w - 7, h - 7, 1, 3);
}

function paintStrong(g, b) {
  const { w, h } = b;
  const c = STRONG[b.hp - 1] || STRONG[1];
  bevelBox(g, w, h, c);
  // טקסטורת לבני בניין: קווי טיח
  const mortar = shade(c, -0.5);
  const hi = shade(c, 0.28);
  const mid = Math.floor(h / 2);
  g.fillStyle = mortar;
  g.fillRect(2, mid, w - 4, 1);
  const top = [Math.round(w / 3), Math.round((2 * w) / 3)];
  const bot = [Math.round(w / 6), Math.round(w / 2), Math.round((5 * w) / 6)];
  for (const x of top) { g.fillStyle = mortar; g.fillRect(x, 2, 1, mid - 2); g.fillStyle = hi; g.fillRect(x + 1, 3, 1, mid - 4); }
  for (const x of bot) { g.fillStyle = mortar; g.fillRect(x, mid + 1, 1, h - mid - 3); g.fillStyle = hi; g.fillRect(x + 1, mid + 2, 1, h - mid - 5); }
  g.fillStyle = hi;
  g.fillRect(3, mid + 1, w - 6, 1);
  // גרגירים
  const r = rng(b.seed + 3);
  g.fillStyle = shade(c, -0.22);
  for (let i = 0; i < w / 4; i++) g.fillRect(3 + Math.floor(r() * (w - 6)), 3 + Math.floor(r() * (h - 6)), 1, 1);
  if (b.hp < b.maxHp) drawCrack(g, w, h, b.seed, 2, c);
}

function paintArmored(g, b) {
  const { w, h } = b;
  const c = ARMORED[b.hp - 1] || ARMORED[2];
  bevelBox(g, w, h, c);
  // פסי חיזוק אלכסוניים
  g.fillStyle = shade(c, -0.18);
  for (let y = 3; y < h - 3; y++) {
    for (let x = 3; x < w - 3; x++) {
      if ((x + y) % 7 === 0 || (x + y) % 7 === 1) g.fillRect(x, y, 1, 1);
    }
  }
  // מסגרת לוח פנימית
  g.fillStyle = shade(c, -0.5);
  g.fillRect(4, 4, w - 8, 1);
  g.fillRect(4, h - 5, w - 8, 1);
  g.fillRect(4, 4, 1, h - 8);
  g.fillRect(w - 5, 4, 1, h - 8);
  g.fillStyle = shade(c, 0.35);
  g.fillRect(5, 5, w - 10, 1);
  // מסמרות
  const rivet = (x, y) => {
    g.fillStyle = shade(c, 0.7); g.fillRect(x, y, 2, 1); g.fillRect(x, y, 1, 2);
    g.fillStyle = shade(c, -0.6); g.fillRect(x + 1, y + 1, 1, 1);
  };
  rivet(2, 2); rivet(w - 4, 2); rivet(2, h - 4); rivet(w - 4, h - 4);
  if (w > 50) { rivet(Math.floor(w / 2) - 1, 2); rivet(Math.floor(w / 2) - 1, h - 4); }
  // סדקים שגדלים עם כל מכה
  if (b.hp === 2) drawCrack(g, w, h, b.seed, 1, c);
  if (b.hp === 1) drawCrack(g, w, h, b.seed, 2, c);
}

function paintMetal(g, b) {
  const { w, h } = b;
  g.fillStyle = '#2c333b';
  g.fillRect(1, 0, w - 2, h);
  g.fillRect(0, 1, w, h - 2);
  // פסי כרום לפי גובה
  for (let y = 1; y < h - 1; y++) {
    const i = Math.min(METAL_ROWS.length - 1, Math.floor(((y - 1) / (h - 2)) * METAL_ROWS.length));
    g.fillStyle = METAL_ROWS[i];
    g.fillRect(1, y, w - 2, 1);
  }
  g.fillStyle = '#ffffff';
  g.fillRect(2, 1, w - 4, 1);
  g.fillStyle = '#6c7783';
  g.fillRect(2, h - 2, w - 4, 1);
  g.fillRect(w - 2, 2, 1, h - 4);
  // ברגים בפינות
  const bolt = (x, y) => {
    g.fillStyle = '#5a646f'; g.fillRect(x, y, 3, 3);
    g.fillStyle = '#eef2f6'; g.fillRect(x, y, 2, 1); g.fillRect(x, y, 1, 2);
    g.fillStyle = '#39424b'; g.fillRect(x + 1, y + 1, 1, 1);
  };
  bolt(3, 3); bolt(w - 6, 3); bolt(3, h - 6); bolt(w - 6, h - 6);
  // ברק אלכסוני קבוע
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let y = 2; y < h - 2; y++) g.fillRect(Math.floor(w * 0.62) - y, y, 2, 1);
}

function paintExplosive(g, b) {
  const { w, h } = b;
  const c = EXPLOSIVE;
  bevelBox(g, w, h, c);
  // מסגרת פסי אזהרה צהוב-שחור
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const border = x < 4 || x >= w - 4 || y < 3 || y >= h - 3;
      if (!border) continue;
      g.fillStyle = Math.floor((x + y) / 3) % 2 ? '#ffd21f' : '#1b1b1b';
      g.fillRect(x, y, 1, 1);
    }
  }
  // פנים אדום עם הצללה
  g.fillStyle = shade(c, 0.15);
  g.fillRect(4, 3, w - 8, 2);
  g.fillStyle = shade(c, -0.25);
  g.fillRect(4, h - 5, w - 8, 2);
  // פצצה
  const { bmp, bx, by } = bombLayout(w, h);
  drawBitmap(g, bmp, bx, by, '#141414', '#b07a3a');
  g.fillStyle = '#ffffff';
  for (let j = 0; j < bmp.length; j++) for (let i = 0; i < bmp[j].length; i++) if (bmp[j][i] === 'W') g.fillRect(bx + i, by + j, 1, 1);
}

function paintSurpriseFrame(g, b) {
  const { w, h } = b;
  // מסגרת זהב פנימית
  g.fillStyle = GOLD;
  g.fillRect(2, 2, w - 4, 1);
  g.fillRect(2, h - 3, w - 4, 1);
  g.fillRect(2, 2, 1, h - 4);
  g.fillRect(w - 3, 2, 1, h - 4);
  // סימן שאלה עם קו מתאר וצל
  const big = h >= 22;
  const bmp = big ? QMARK : QMARK_B;
  const sc = big ? 2 : 1;
  const qw = bmp[0].length * sc, qh = bmp.length * sc;
  const qx = Math.round(w / 2 - qw / 2), qy = Math.round(h / 2 - qh / 2);
  // רקע כהה מאחורי הסימן כדי שיבלוט על כל צבע
  g.fillStyle = 'rgba(20,10,40,0.45)';
  g.fillRect(qx - 2, qy - 1, qw + 4, qh + 2);
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 1]]) drawBitmap(g, bmp, qx + ox, qy + oy, '#2a1600', null, sc);
  drawBitmap(g, bmp, qx, qy, '#fff4c2', null, sc);
  g.fillStyle = GOLD;
  for (let j = 0; j < bmp.length; j++) for (let i = 0; i < bmp[j].length; i++) {
    if (bmp[j][i] === 'X' && j >= bmp.length / 2) g.fillRect(qx + i * sc, qy + j * sc, sc, sc);
  }
}

const PAINTERS = { normal: paintNormal, strong: paintStrong, armored: paintArmored, metal: paintMetal, explosive: paintExplosive };
const spriteCache = new Map();

function sprite(b) {
  const key = `${b.type}|${b.hp}|${b.w}|${b.h}|${b.color}|${b.surprise ? 1 : 0}|${b.seed}`;
  let c = spriteCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = b.w; c.height = b.h;
    const g = c.getContext('2d');
    PAINTERS[b.type](g, b);
    if (b.surprise) paintSurpriseFrame(g, b);
    spriteCache.set(key, c);
    if (spriteCache.size > 600) spriteCache.delete(spriteCache.keys().next().value);
  }
  return c;
}

// ---------- ציור בכל פריים ----------

export function drawBrick(ctx, b, time = 0) {
  const x = Math.round(b.x), y = Math.round(b.y), { w, h } = b;
  ctx.drawImage(sprite(b), x, y);

  if (b.type === 'metal') {
    // ברק מתכתי שעובר על הלבנה מדי כמה שניות
    const phase = (time * 0.55 + b.seed * 0.23) % 2.6;
    if (phase < 1) {
      const pos = Math.round(phase * (w + h + 8)) - h;
      ctx.save();
      ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.clip();
      for (let j = 0; j < h; j++) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(x + pos + (h - j), y + j, 3, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + pos + (h - j) + 5, y + j, 1, 1);
      }
      ctx.restore();
    }
  } else if (b.type === 'explosive') {
    // פעימה + ניצוץ מהבהב על הפתיל
    const pulse = (Math.sin(time * 7 + b.seed) + 1) / 2;
    ctx.fillStyle = `rgba(255,190,40,${0.08 + pulse * 0.22})`;
    ctx.fillRect(x + 4, y + 3, w - 8, h - 6);
    const L = bombLayout(w, h);
    const sx = x + L.sx, sy = y + L.sy;
    const f = Math.floor(time * 12 + b.seed) % 3;
    const cols = ['#ffffff', '#ffe14d', '#ff7a1a'];
    ctx.fillStyle = cols[f];
    ctx.fillRect(sx, sy, 1, 1);
    if (f !== 2) { ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3); }
    if (f === 0) { ctx.fillStyle = '#ffd21f'; ctx.fillRect(sx - 2, sy - 2, 1, 1); ctx.fillRect(sx + 2, sy - 2, 1, 1); ctx.fillRect(sx + 2, sy + 2, 1, 1); }
  }

  if (b.surprise) {
    // מסגרת נוצצת שרצה + כוכבים מהבהבים
    const t = Math.floor(time * 10);
    ctx.fillStyle = '#ffffff';
    const per = 2 * (w - 4) + 2 * (h - 4);
    for (let i = (t % 6); i < per; i += 6) {
      let px, py;
      if (i < w - 4) { px = 2 + i; py = 2; }
      else if (i < w - 4 + h - 4) { px = w - 3; py = 2 + (i - (w - 4)); }
      else if (i < 2 * (w - 4) + h - 4) { px = w - 3 - (i - (w - 4 + h - 4)); py = h - 3; }
      else { px = 2; py = h - 3 - (i - (2 * (w - 4) + h - 4)); }
      ctx.fillRect(x + px, y + py, 1, 1);
    }
    const tw = (Math.sin(time * 5 + b.seed) + 1) / 2;
    if (tw > 0.4) {
      const star = (sx, sy) => { ctx.fillRect(sx, sy - 1, 1, 3); ctx.fillRect(sx - 1, sy, 3, 1); };
      ctx.fillStyle = `rgba(255,248,200,${tw})`;
      star(x + 6, y + 6);
      star(x + w - 7, y + h - 7);
    }
  }

  if (b.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b.flash * 6)})`;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

// ציור לבנה לדוגמה (למקרא במסך ההוראות)
export function drawBrickPreview(canvas, char, hp, surprise = false, time = 0.3) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const b = createBrick(char, 0, 0, 1, 1, canvas.width - 2, canvas.height - 2);
  if (char === 'n') b.color = '#22c3ff';
  if (hp != null) b.hp = hp;
  b.surprise = surprise;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBrick(ctx, b, time);
}
