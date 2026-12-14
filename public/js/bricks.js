// סוגי הלבנים: הגדרות, יצירה וציור בסגנון פיקסלים.

export const BRICK_TYPES = {
  n: { id: 'normal',    name: 'רגילה',    hp: 1,        points: 10, desc: 'נשברת במכה אחת' },
  s: { id: 'strong',    name: 'חזקה',     hp: 2,        points: 20, desc: '2 מכות. נסדקת ומשנה צבע אחרי המכה הראשונה' },
  a: { id: 'armored',   name: 'משוריינת', hp: 3,        points: 40, desc: '3 מכות. הנקודות מראות כמה מכות נשארו' },
  m: { id: 'metal',     name: 'מתכת',     hp: Infinity, points: 0,  desc: 'לא נשברת בכלל. מכשול' },
  x: { id: 'explosive', name: 'נפיצה',    hp: 1,        points: 30, desc: 'מתפוצצת ושוברת את כל הלבנים שסביבה' },
};

// צבעים לפי שורה ללבנים רגילות
const ROW_COLORS = ['#ff7ab6', '#ffe14d', '#5ee07a', '#4cc9f0', '#9b7bff'];

const STRONG = ['#c2410c', '#ff9a3c']; // [אחרי מכה, שלמה]
const ARMORED = ['#8fbff0', '#4f8fd3', '#2f6fb3']; // לפי hp: 1,2,3
const METAL = '#9aa3ad';
const EXPLOSIVE = '#d61f45';

export function createBrick(char, col, row, x, y, w, h) {
  const t = BRICK_TYPES[char];
  if (!t) return null;
  return {
    char, type: t.id, hp: t.hp, maxHp: t.hp, points: t.points,
    col, row, x, y, w, h,
    alive: true, flash: 0,
    color: ROW_COLORS[row % ROW_COLORS.length],
    seed: (col * 7 + row * 13) % 5,
  };
}

export function brickColor(b) {
  switch (b.type) {
    case 'normal': return b.color;
    case 'strong': return STRONG[b.hp - 1] || STRONG[1];
    case 'armored': return ARMORED[b.hp - 1] || ARMORED[2];
    case 'metal': return METAL;
    case 'explosive': return EXPLOSIVE;
  }
  return '#fff';
}

// הבהרה/הכהיה של צבע hex
const shadeCache = new Map();
export function shade(hex, amt) {
  const key = hex + amt;
  if (shadeCache.has(key)) return shadeCache.get(key);
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  r = f(r); g = f(g); b = f(b);
  const out = '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  shadeCache.set(key, out);
  return out;
}

const BOMB = [
  '..XX.Y.',
  '...XX..',
  '.XXXXX.',
  'XXXXXXX',
  'XXXXXXX',
  'XXXXXXX',
  '.XXXXX.',
];

export function drawBitmap(ctx, rows, x, y, color, color2) {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'X') { ctx.fillStyle = color; ctx.fillRect(x + i, y + j, 1, 1); }
      else if (ch === 'Y') { ctx.fillStyle = color2 || color; ctx.fillRect(x + i, y + j, 1, 1); }
    }
  }
}

export function drawBrick(ctx, b, time = 0) {
  const { x, y, w, h } = b;
  let c = brickColor(b);
  if (b.type === 'explosive') {
    const pulse = (Math.sin(time * 6 + b.seed) + 1) / 2;
    c = shade(EXPLOSIVE, pulse * 0.25);
  }
  // גוף + הצללה בסגנון פיקסלים
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = shade(c, 0.45);
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = shade(c, -0.45);
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x + w - 2, y, 2, h);

  const dark = shade(c, -0.6);
  switch (b.type) {
    case 'strong': {
      // מסגרת פנימית
      ctx.fillStyle = shade(c, -0.3);
      ctx.fillRect(x + 4, y + 4, w - 8, 1);
      ctx.fillRect(x + 4, y + h - 5, w - 8, 1);
      if (b.hp < b.maxHp) {
        // סדק
        ctx.fillStyle = '#2a0f05';
        const pts = [[10, 2], [12, 4], [13, 6], [16, 8], [17, 10], [15, 12], [16, 14], [18, 16],
          [20, 6], [22, 5], [24, 7], [26, 6], [9, 9], [7, 11], [6, 12]];
        for (const [px, py] of pts) ctx.fillRect(x + px, y + py, 2, 1);
      }
      break;
    }
    case 'armored': {
      // מסמרות בפינות
      ctx.fillStyle = dark;
      ctx.fillRect(x + 3, y + 3, 2, 2);
      ctx.fillRect(x + w - 5, y + 3, 2, 2);
      ctx.fillRect(x + 3, y + h - 5, 2, 2);
      ctx.fillRect(x + w - 5, y + h - 5, 2, 2);
      // נקודות = מכות שנשארו
      ctx.fillStyle = '#ffffff';
      const total = b.hp * 4 - 1;
      let sx = Math.round(x + w / 2 - total / 2);
      for (let i = 0; i < b.hp; i++) { ctx.fillRect(sx + i * 4, y + h / 2 - 1, 3, 3); }
      break;
    }
    case 'metal': {
      // ברק אלכסוני
      ctx.fillStyle = '#e8edf2';
      for (let i = 0; i < h - 4; i++) {
        ctx.fillRect(x + 8 + i, y + 2 + i, 2, 1);
        ctx.fillRect(x + 14 + i, y + 2 + i, 1, 1);
      }
      ctx.fillStyle = '#5b636b';
      ctx.fillRect(x + 3, y + h / 2 - 1, 2, 2);
      ctx.fillRect(x + w - 5, y + h / 2 - 1, 2, 2);
      break;
    }
    case 'explosive': {
      drawBitmap(ctx, BOMB, Math.round(x + w / 2 - 3), y + 5, '#1a0008', '#ffd60a');
      // פסי אזהרה בצדדים
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(x + 4, y + 5, 2, 2); ctx.fillRect(x + 4, y + 11, 2, 2);
      ctx.fillRect(x + w - 6, y + 5, 2, 2); ctx.fillRect(x + w - 6, y + 11, 2, 2);
      break;
    }
  }

  if (b.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b.flash * 5)})`;
    ctx.fillRect(x, y, w, h);
  }
}

// ציור לבנה לדוגמה (למסך ההוראות)
export function drawBrickPreview(canvas, char, hp) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const b = createBrick(char, 0, 1, 1, 1, 36, 18);
  if (hp != null) b.hp = hp;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBrick(ctx, b, 0.3);
}
