// מנוע המשחק: לולאה, פיזיקה, התנגשויות, בונוסים וציור.
// גודל הלוח הלוגי משתנה לפי המסך (נקבע בתחילת כל שלב): this.W × this.H.
import { LEVELS, LEVEL_COUNT } from './levels.js';
import { createBrick, drawBrick, brickColor, shade } from './bricks.js';
import { POWERUPS, OPPOSITES, SURPRISE_RATIO, CAP_W, CAP_H, pickPowerup, drawCapsule } from './powerups.js';
import { sfx } from './audio.js';

export const DEFAULT_W = 480;
export const DEFAULT_H = 720;

const COLS = 12;
const PADDLE_THICK = 10;     // עובי רצועת הקשת
const PADDLE_SAG = 0.12;     // כמה הקצוות יורדים (חלק מרוחב המשטח)
const PADDLE_KEY_SPEED = 600;
const BALL_R = 5;
const MAX_BALLS = 12;
const START_LIVES = 3;
const MAX_LIVES = 6;
const CAPSULE_SPEED = 130;
const LASER_SPEED = 560;
const LASER_INTERVAL = 0.35;
const MAGNET_AUTO_RELEASE = 5;
const MAX_BOUNCE = (70 * Math.PI) / 180;  // זווית מקסימלית מהאנך אחרי פגיעה במשטח
const AIM_SWING = Math.PI / 4;             // נדנוד החץ: ±45°
const AIM_LIMIT = (65 * Math.PI) / 180;
const AIM_PERIOD = 2.2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Game {
  constructor(canvas, input, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.cb = callbacks;
    this.debug = false;
    this.running = false;
    this.paused = false;
    this.state = 'idle';
    this.time = 0;
    this.effects = {};
    this.setBoardSize(DEFAULT_W, DEFAULT_H);
    this.loop = this.loop.bind(this);
    input.onAction = () => this.action();
  }

  // ---------- גודל לוח ופריסה ----------

  setBoardSize(w, h) {
    w = Math.round(w); h = Math.round(h);
    if (w !== this.W || h !== this.H) {
      this.W = w; this.H = h;
      this.canvas.width = w;
      this.canvas.height = h;
      this.bg = this.makeBackground();
    }
    this.ctx.imageSmoothingEnabled = false;
    const wide = w >= 640;
    this.gap = wide ? 3 : 2;
    this.brickH = wide ? 22 : 18;
    const margin0 = wide ? 18 : 12;
    this.brickW = Math.floor((w - 2 * margin0 - (COLS - 1) * this.gap) / COLS);
    this.margin = Math.floor((w - COLS * this.brickW - (COLS - 1) * this.gap) / 2);
    this.top = Math.max(72, Math.round(h * 0.1));
    this.paddleY = h - 58; // גובה החלק העליון של הקשת (באמצע)
    this.paddleBaseW = Math.round(88 * Math.pow(w / DEFAULT_W, 0.6));
    this.sizeScale = Math.pow(Math.max(w / DEFAULT_W, h / DEFAULT_H), 0.4);
  }

  // ---------- מחזור חיים ----------

  start() {
    this.score = 0;
    this.lives = START_LIVES;
    this.level = 1;
    this.running = true;
    this.paused = false;
    this.loadLevel(1);
    this.lastFrame = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  pause() {
    if (!this.running || this.state === 'over') return;
    this.paused = true;
    this.input.reset();
  }

  resume() {
    this.paused = false;
    this.lastFrame = performance.now();
  }

  loadLevel(n) {
    const size = this.cb.getBoardSize?.();
    if (size) this.setBoardSize(size.w, size.h);
    const def = LEVELS[n - 1];
    this.level = n;
    this.baseSpeed = def.speed * this.sizeScale;
    this.maxSpeed = Math.min(def.speed * 1.6, 720) * this.sizeScale;
    this.bricks = [];
    this.grid = [];
    def.map.forEach((line, row) => {
      this.grid[row] = [];
      [...line].forEach((ch, col) => {
        const b = createBrick(ch, col, row,
          this.margin + col * (this.brickW + this.gap),
          this.top + row * (this.brickH + this.gap),
          this.brickW, this.brickH);
        this.grid[row][col] = b;
        if (b) this.bricks.push(b);
      });
    });
    this.markSurprises();
    this.breakableLeft = this.bricks.filter((b) => b.type !== 'metal').length;
    this.paddle = { x: this.W / 2, w: this.paddleBaseW, targetW: this.paddleBaseW };
    this.clearEffects();
    this.capsules = [];
    this.lasers = [];
    this.particles = [];
    this.explosions = [];
    this.flashes = [];
    this.shake = 0;
    this.laserCooldown = 0;
    this.balls = [this.newBall()];
    this.state = 'ready';
    this.input.reset();
    this.emitHud();
    this.cb.onOverlay?.(`שלב ${n}`, 'start');
  }

  // בחירת לבנות הפתעה (רק הן מפילות קפסולות)
  markSurprises() {
    const pool = this.bricks.filter((b) => b.type === 'normal' || b.type === 'strong' || b.type === 'armored');
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const count = Math.max(2, Math.round(pool.length * SURPRISE_RATIO));
    pool.slice(0, count).forEach((b) => { b.surprise = true; });
  }

  newBall() {
    const b = {
      x: this.paddle.x, y: 0,
      dx: 0, dy: -1, speed: this.baseSpeed, r: BALL_R,
      stuck: true, offset: 0, stuckT: 0, aimT: 0, dead: false, trail: [],
    };
    this.placeStuckBall(b);
    return b;
  }

  // לחיצה / הקשה / רווח
  action() {
    if (!this.running || this.paused) return;
    if (this.state === 'ready') {
      this.state = 'play';
      this.cb.onOverlay?.(null);
    }
    if (this.state === 'play') this.releaseBalls();
  }

  releaseBalls() {
    let any = false;
    for (const b of this.balls) {
      if (!b.stuck) continue;
      const a = this.aimAngle(b);
      b.stuck = false;
      b.dx = Math.sin(a);
      b.dy = -Math.cos(a);
      b.y -= 1;
      any = true;
    }
    if (any) sfx('launch');
  }

  // ---------- גאומטריית המשטח (קשת) ----------

  arc() {
    const p = this.paddle;
    const half = p.w / 2;
    const sag = p.w * PADDLE_SAG;
    const R = (half * half + sag * sag) / (2 * sag);
    return { cx: p.x, cy: this.paddleY + R, R, half, tmax: Math.asin(half / R) };
  }

  surfaceY(x, g = this.arc()) {
    const dx = clamp(x - g.cx, -g.half, g.half);
    return g.cy - Math.sqrt(g.R * g.R - dx * dx);
  }

  placeStuckBall(b) {
    const g = this.arc();
    b.offset = clamp(b.offset, -(g.half - b.r), g.half - b.r);
    b.x = clamp(this.paddle.x + b.offset, b.r, this.W - b.r);
    // הכדור יושב על פני הקשת, בכיוון הנורמל
    const t = Math.asin(clamp((b.x - g.cx) / g.R, -1, 1));
    b.x = g.cx + (g.R + b.r + 1) * Math.sin(t);
    b.y = g.cy - (g.R + b.r + 1) * Math.cos(t);
  }

  // כיוון החץ: מתנדנד סביב הנורמל בנקודה שבה הכדור יושב
  aimAngle(b) {
    const g = this.arc();
    const normal = Math.asin(clamp((b.x - g.cx) / g.R, -1, 1));
    return clamp(normal + Math.sin((b.aimT / AIM_PERIOD) * Math.PI * 2) * AIM_SWING, -AIM_LIMIT, AIM_LIMIT);
  }

  // ---------- לולאה ----------

  loop(now) {
    if (!this.running) return;
    const dt = Math.min((now - this.lastFrame) / 1000, 1 / 30);
    this.lastFrame = now;
    if (!this.paused) this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  }

  update(dt) {
    this.time += dt;
    this.updatePaddle(dt);
    this.updateEffects(dt);

    if (this.state === 'play' || this.state === 'ready') {
      for (const b of this.balls) this.updateBall(b, dt);
      this.updateCapsules(dt);
      this.updateLasers(dt);
    }
    this.updateExplosions(dt);
    this.updateParticles(dt);
    for (const b of this.bricks) if (b.flash > 0) b.flash -= dt;
    if (this.shake > 0) this.shake -= dt;

    if (this.state === 'play') {
      this.balls = this.balls.filter((b) => !b.dead);
      if (this.balls.length === 0) this.loseLife();
      else if (this.breakableLeft <= 0 && this.explosions.length === 0) this.levelClear();
    } else if (this.state === 'clear') {
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) {
        if (this.level >= LEVEL_COUNT) this.gameOver(true);
        else this.loadLevel(this.level + 1);
      }
    }
  }

  updatePaddle(dt) {
    const p = this.paddle;
    const inp = this.input;
    let x = p.x;
    if (inp.mode === 'mouse' && inp.mouseX != null) x = inp.mouseX;
    if (inp.keys.left) x -= PADDLE_KEY_SPEED * this.sizeScale * dt;
    if (inp.keys.right) x += PADDLE_KEY_SPEED * this.sizeScale * dt;
    x += inp.consumeTouchDelta();
    p.w += (p.targetW - p.w) * Math.min(1, dt * 10);
    p.x = clamp(x, p.w / 2, this.W - p.w / 2);
  }

  speedMult() {
    let m = 1;
    if (this.effects.slow) m *= 0.65;
    if (this.effects.fast) m *= 1.4;
    return m;
  }

  updateBall(b, dt) {
    if (b.stuck) {
      b.aimT += dt;
      this.placeStuckBall(b);
      b.trail.length = 0;
      if (this.state === 'play') {
        b.stuckT += dt;
        if (b.stuckT > MAGNET_AUTO_RELEASE) this.releaseBalls();
      }
      return;
    }
    const dist = b.speed * this.speedMult() * dt;
    const steps = Math.max(1, Math.ceil(dist / 3));
    const d = dist / steps;
    for (let i = 0; i < steps && !b.dead && !b.stuck; i++) {
      const px = b.x, py = b.y;
      b.x += b.dx * d;
      b.y += b.dy * d;
      this.collideWalls(b);
      this.collidePaddle(b);
      if (!b.stuck) this.collideBricks(b, px, py);
      if (b.y - b.r > this.H) b.dead = true;
    }
    if (this.effects.fire) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 8) b.trail.shift();
    } else b.trail.length = 0;
  }

  collideWalls(b) {
    let hit = false;
    if (b.x < b.r) { b.x = b.r; b.dx = Math.abs(b.dx); hit = true; }
    else if (b.x > this.W - b.r) { b.x = this.W - b.r; b.dx = -Math.abs(b.dx); hit = true; }
    if (b.y < b.r) { b.y = b.r; b.dy = Math.abs(b.dy); hit = true; }
    if (hit) { this.fixAngle(b); sfx('wall'); }
  }

  // מונע מצב שבו הכדור נע כמעט אופקית לנצח
  fixAngle(b) {
    const MIN = 0.22;
    if (Math.abs(b.dy) < MIN) {
      b.dy = (b.dy < 0 ? -1 : 1) * MIN;
      b.dx = (b.dx < 0 ? -1 : 1) * Math.sqrt(1 - MIN * MIN);
    }
  }

  // התנגשות עם משטח הקשת: הכדור ניתז לפי השיפוע (הנורמל) בנקודת הפגיעה
  collidePaddle(b) {
    const g = this.arc();
    if (b.y < this.paddleY - b.r - 2) return; // מהיר: הכדור רחוק מעל המשטח
    // הנקודה הקרובה ביותר על הקשת
    const t = clamp(Math.atan2(b.x - g.cx, g.cy - b.y), -g.tmax, g.tmax);
    const px = g.cx + g.R * Math.sin(t);
    const py = g.cy - g.R * Math.cos(t);
    let nx = b.x - px, ny = b.y - py;
    let d = Math.hypot(nx, ny);
    if (d > b.r) return;
    const distC = Math.hypot(b.x - g.cx, b.y - g.cy);
    const atEnd = Math.abs(t) >= g.tmax - 1e-6;
    if (distC < g.R) {
      // מרכז הכדור מתחת לפני הקשת
      if (distC < g.R - PADDLE_THICK - b.r) return; // כבר מתחת למשטח
      nx = Math.sin(t); ny = -Math.cos(t); d = 1;
    } else if (d < 1e-6) {
      nx = Math.sin(t); ny = -Math.cos(t); d = 1;
    }
    nx /= d; ny /= d;
    const dot = b.dx * nx + b.dy * ny;
    if (dot >= 0) return; // מתרחק מהמשטח
    b.dx -= 2 * dot * nx;
    b.dy -= 2 * dot * ny;
    const below = atEnd && b.y > py + 1; // פגיעה בצד הקצה מלמטה: לא מצילים את הכדור
    if (!below) {
      // תמיד למעלה, ובזווית מוגבלת
      const a = clamp(Math.atan2(b.dx, -b.dy), -MAX_BOUNCE, MAX_BOUNCE);
      b.dx = Math.sin(a);
      b.dy = -Math.cos(a);
    }
    // דחיפה החוצה
    if (distC < g.R) {
      b.x = g.cx + (g.R + b.r + 0.5) * Math.sin(t);
      b.y = g.cy - (g.R + b.r + 0.5) * Math.cos(t);
    } else {
      b.x = px + nx * (b.r + 0.5);
      b.y = py + ny * (b.r + 0.5);
    }
    if (below) return;
    b.speed = Math.min(b.speed * 1.012, this.maxSpeed);
    if (this.effects.magnet) {
      b.stuck = true;
      b.offset = b.x - this.paddle.x;
      b.stuckT = 0;
      b.aimT = 0;
    }
    sfx('paddle');
  }

  collideBricks(b, px, py) {
    const fire = !!this.effects.fire;
    for (const br of this.bricks) {
      if (!br.alive) continue;
      const cx = clamp(b.x, br.x, br.x + br.w);
      const cy = clamp(b.y, br.y, br.y + br.h);
      const ddx = b.x - cx, ddy = b.y - cy;
      if (ddx * ddx + ddy * ddy > b.r * b.r) continue;

      // כדור אש עובר דרך כל לבנה חוץ ממתכת
      if (fire && br.type !== 'metal') {
        this.destroyBrick(br);
        continue;
      }

      // מאיזה צד הכדור נכנס? לפי המיקום הקודם
      const wasAbove = py + b.r <= br.y + 0.5;
      const wasBelow = py - b.r >= br.y + br.h - 0.5;
      const wasLeft = px + b.r <= br.x + 0.5;
      const wasRight = px - b.r >= br.x + br.w - 0.5;
      if (wasAbove || wasBelow) {
        if (wasAbove) { b.y = br.y - b.r; b.dy = -Math.abs(b.dy); }
        else { b.y = br.y + br.h + b.r; b.dy = Math.abs(b.dy); }
      } else if (wasLeft || wasRight) {
        if (wasLeft) { b.x = br.x - b.r; b.dx = -Math.abs(b.dx); }
        else { b.x = br.x + br.w + b.r; b.dx = Math.abs(b.dx); }
      } else {
        const ox = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
        const oy = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
        if (ox < oy) b.dx = b.x < br.x + br.w / 2 ? -Math.abs(b.dx) : Math.abs(b.dx);
        else b.dy = b.y < br.y + br.h / 2 ? -Math.abs(b.dy) : Math.abs(b.dy);
      }
      this.fixAngle(b);
      this.hitBrick(br);
      return; // הקפצה אחת בכל צעד
    }
  }

  hitBrick(br) {
    if (!br.alive) return;
    br.flash = 0.12;
    if (br.type === 'metal') {
      sfx('metal');
      this.spawnParticles(br.x + br.w / 2, br.y + br.h / 2, '#ffffff', 3, 90);
      return;
    }
    br.hp -= 1;
    if (br.hp <= 0) this.destroyBrick(br);
    else {
      sfx('hit');
      this.spawnParticles(br.x + br.w / 2, br.y + br.h / 2, brickColor(br), 5);
    }
  }

  destroyBrick(br) {
    if (!br.alive || br.type === 'metal') return;
    br.alive = false;
    this.breakableLeft -= 1;
    this.addScore(br.points);
    this.spawnParticles(br.x + br.w / 2, br.y + br.h / 2, brickColor(br), 12);
    if (br.type === 'explosive') this.explosions.push({ br, t: 0.09 });
    else sfx('break');
    if (br.surprise) {
      this.spawnParticles(br.x + br.w / 2, br.y + br.h / 2, '#ffd84a', 8, 120);
      this.spawnCapsule(pickPowerup(), br.x + br.w / 2, br.y + br.h / 2);
    }
  }

  updateExplosions(dt) {
    if (!this.explosions.length) return;
    const ready = [];
    for (const e of this.explosions) { e.t -= dt; if (e.t <= 0) ready.push(e); }
    this.explosions = this.explosions.filter((e) => e.t > 0);
    for (const { br } of ready) this.explode(br);
  }

  explode(br) {
    sfx('boom');
    this.shake = 0.25;
    const cx = br.x + br.w / 2, cy = br.y + br.h / 2;
    this.spawnParticles(cx, cy, '#ffd60a', 14, 220);
    this.spawnParticles(cx, cy, '#ff7a1a', 14, 180);
    this.flashes.push({ x: cx, y: cy, t: 0.2 });
    for (let r = br.row - 1; r <= br.row + 1; r++) {
      for (let c = br.col - 1; c <= br.col + 1; c++) {
        const nb = this.grid[r]?.[c];
        if (nb && nb.alive && nb !== br) this.destroyBrick(nb);
      }
    }
  }

  // ---------- בונוסים ----------

  spawnCapsule(type, x, y) {
    this.capsules.push({ type, x: x - CAP_W / 2, y });
  }

  updateCapsules(dt) {
    const p = this.paddle;
    for (const c of this.capsules) {
      c.y += CAPSULE_SPEED * this.sizeScale * dt;
      const cx = c.x + CAP_W / 2;
      if (cx >= p.x - p.w / 2 - CAP_W / 2 && cx <= p.x + p.w / 2 + CAP_W / 2) {
        const top = this.surfaceY(clamp(cx, p.x - p.w / 2, p.x + p.w / 2));
        if (c.y + CAP_H >= top && c.y <= top + PADDLE_THICK) {
          c.caught = true;
          this.applyPowerup(c.type);
        }
      }
    }
    this.capsules = this.capsules.filter((c) => !c.caught && c.y < this.H);
  }

  applyPowerup(type) {
    const def = POWERUPS[type];
    this.addScore(def.trap ? 0 : 25);
    sfx(def.trap ? 'trap' : type === 'life' ? 'life' : 'power');
    this.cb.onToast?.(def.name, def.color);

    switch (type) {
      case 'life':
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        this.emitHud();
        return;
      case 'multi': {
        if (this.balls.some((b) => b.stuck)) {
          if (this.state === 'ready') { this.state = 'play'; this.cb.onOverlay?.(null); }
          this.releaseBalls();
        }
        const extra = [];
        for (const b of this.balls) {
          for (const rot of [-0.35, 0.35]) {
            if (this.balls.length + extra.length >= MAX_BALLS) break;
            const cos = Math.cos(rot), sin = Math.sin(rot);
            const nb = { ...b, trail: [], dx: b.dx * cos - b.dy * sin, dy: b.dx * sin + b.dy * cos };
            this.fixAngle(nb);
            extra.push(nb);
          }
        }
        this.balls.push(...extra);
        return;
      }
    }
    const opp = OPPOSITES[type];
    if (opp && this.effects[opp]) delete this.effects[opp];
    this.effects[type] = { left: def.duration, duration: def.duration };
    this.applyPaddleWidth();
  }

  applyPaddleWidth() {
    let w = this.paddleBaseW;
    if (this.effects.wide) w *= 1.5;
    if (this.effects.shrink) w *= 0.6;
    this.paddle.targetW = w;
  }

  updateEffects(dt) {
    if (this.state !== 'play' && this.state !== 'ready') return;
    let changed = false;
    for (const [k, e] of Object.entries(this.effects)) {
      e.left -= dt;
      if (e.left <= 0) {
        delete this.effects[k];
        changed = true;
        if (k === 'magnet') this.releaseBalls();
      }
    }
    if (changed) this.applyPaddleWidth();
    this.cb.onEffects?.(this.effects);
  }

  clearEffects() {
    this.effects = {};
    if (this.paddle) this.applyPaddleWidth();
    this.cb.onEffects?.(this.effects);
  }

  updateLasers(dt) {
    if (this.effects.laser && this.state === 'play') {
      this.laserCooldown -= dt;
      if (this.laserCooldown <= 0) {
        this.laserCooldown = LASER_INTERVAL;
        const p = this.paddle;
        for (const x of [p.x - p.w / 2 + 7, p.x + p.w / 2 - 8]) {
          this.lasers.push({ x, y: this.surfaceY(x) - 8 });
        }
        sfx('laser');
      }
    }
    for (const l of this.lasers) {
      l.y -= LASER_SPEED * dt;
      for (const br of this.bricks) {
        if (!br.alive) continue;
        if (l.x >= br.x && l.x <= br.x + br.w && l.y <= br.y + br.h && l.y + 8 >= br.y) {
          this.hitBrick(br);
          l.dead = true;
          break;
        }
      }
    }
    this.lasers = this.lasers.filter((l) => !l.dead && l.y > -10);
  }

  // ---------- חיים, שלבים, ניקוד ----------

  addScore(n) {
    this.score += n;
    this.emitHud();
  }

  loseLife() {
    this.lives -= 1;
    this.clearEffects();
    this.capsules = [];
    this.lasers = [];
    this.emitHud();
    this.shake = 0.3;
    if (this.lives <= 0) {
      this.gameOver(false);
      return;
    }
    sfx('lose');
    this.balls = [this.newBall()];
    this.state = 'ready';
    this.cb.onOverlay?.(`נשארו ${this.lives} חיים`, 'start');
  }

  levelClear() {
    this.state = 'clear';
    this.clearTimer = 2.2;
    const bonus = 100 * this.level + 50 * this.lives;
    this.addScore(bonus);
    this.clearEffects();
    this.capsules = [];
    this.lasers = [];
    sfx(this.level >= LEVEL_COUNT ? 'win' : 'clear');
    this.cb.onOverlay?.(`שלב ${this.level} הושלם!`, `בונוס: ${bonus}+`);
  }

  gameOver(won) {
    this.state = 'over';
    this.running = false;
    this.cb.onOverlay?.(null);
    sfx(won ? 'win' : 'over');
    this.render();
    this.cb.onGameOver?.({ score: this.score, level: this.level, won });
  }

  emitHud() {
    this.cb.onHud?.({ score: this.score, lives: this.lives, level: this.level });
  }

  // דיבאג: N = דילוג שלב, B = בונוס אקראי
  debugKey(key) {
    if (!this.debug || !this.running) return;
    if (key === 'n') {
      for (const b of this.bricks) if (b.type !== 'metal') b.alive = false;
      this.breakableLeft = 0;
      if (this.state === 'ready') this.state = 'play';
    } else if (key === 'b') {
      this.spawnCapsule(pickPowerup(), this.paddle.x, this.paddleY - 120);
    }
  }

  // ---------- אפקטים ויזואליים ----------

  spawnParticles(x, y, color, n, speed = 140) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.5 + Math.random() * 0.4, color, size: Math.random() < 0.5 ? 2 : 3 });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 400 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
  }

  makeBackground() {
    const { W, H } = this;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0d1f';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#12163a';
    for (let x = 0; x < W; x += 24) g.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 24) g.fillRect(0, y, W, 1);
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < (W * H) / 5000; i++) {
      g.fillStyle = rnd() < 0.3 ? '#4a4f8a' : '#2a2f63';
      g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 2, 2);
    }
    g.fillStyle = '#3a1030';
    g.fillRect(0, H - 6, W, 6);
    return c;
  }

  // ---------- ציור ----------

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      const m = 4 * (this.shake / 0.3);
      ctx.translate(Math.round((Math.random() - 0.5) * m), Math.round((Math.random() - 0.5) * m));
    }
    ctx.drawImage(this.bg, 0, 0);

    for (const b of this.bricks) if (b.alive) drawBrick(ctx, b, this.time);

    for (const f of this.flashes) {
      const r = 40 * (1 - f.t / 0.2) + 10;
      ctx.fillStyle = `rgba(255,214,10,${f.t * 2})`;
      ctx.fillRect(Math.round(f.x - r), Math.round(f.y - r / 2), Math.round(r * 2), Math.round(r));
    }

    for (const c of this.capsules) drawCapsule(ctx, c.type, c.x, c.y, this.time);

    for (const l of this.lasers) {
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(Math.round(l.x) - 1, Math.round(l.y), 3, 9);
      ctx.fillStyle = '#ffe0e0';
      ctx.fillRect(Math.round(l.x), Math.round(l.y), 1, 9);
    }

    this.drawPaddle(ctx);
    for (const b of this.balls) if (!b.dead && b.stuck && this.state !== 'clear') this.drawAim(ctx, b);
    for (const b of this.balls) if (!b.dead) this.drawBall(ctx, b);

    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // משטח קשת: מצוירים טורי פיקסלים לאורך הקימור
  drawPaddle(ctx) {
    const p = this.paddle;
    const g = this.arc();
    let c = '#4fc8ff';
    if (this.effects.magnet) c = '#b06bff';
    if (this.effects.shrink && Math.floor(this.time * 6) % 2 === 0) c = '#ff5c5c';
    const outline = shade(c, -0.75);
    const hi = shade(c, 0.6);
    const hi2 = shade(c, 0.3);
    const dark = shade(c, -0.35);
    const x0 = Math.round(p.x - g.half), x1 = Math.round(p.x + g.half);
    const T = PADDLE_THICK;
    for (let x = x0; x <= x1; x++) {
      const top = Math.round(this.surfaceY(x + 0.5, g));
      const fromEdge = Math.min(x - x0, x1 - x);
      // קצוות מעוגלים
      const cut = fromEdge === 0 ? 3 : fromEdge === 1 ? 1 : 0;
      const y = top + cut, h = T - cut * 2;
      if (h <= 0) continue;
      ctx.fillStyle = outline;
      ctx.fillRect(x, y - 1, 1, h + 2);
      if (fromEdge === 0) continue;
      const cap = fromEdge <= 5; // קצוות לבנים-מתכתיים
      ctx.fillStyle = cap ? '#dfe6ff' : c;
      ctx.fillRect(x, y, 1, h);
      ctx.fillStyle = cap ? '#ffffff' : hi;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = cap ? '#f4f7ff' : hi2;
      ctx.fillRect(x, y + 1, 1, 2);
      ctx.fillStyle = cap ? '#8f9bc4' : dark;
      ctx.fillRect(x, y + h - 2, 1, 2);
    }
    // פס אור עדין במרכז הקשת
    ctx.fillStyle = '#ffffff';
    const midTop = Math.round(this.surfaceY(p.x, g));
    ctx.fillRect(Math.round(p.x - g.half * 0.35), midTop + 1, Math.round(g.half * 0.25), 1);
    if (this.effects.laser) {
      for (const ex of [x0 + 4, x1 - 9]) {
        const ty = Math.round(this.surfaceY(ex + 2, g));
        ctx.fillStyle = '#4a0a0a'; ctx.fillRect(ex - 1, ty - 8, 8, 9);
        ctx.fillStyle = '#e02424'; ctx.fillRect(ex, ty - 7, 6, 7);
        ctx.fillStyle = '#ffb3b3'; ctx.fillRect(ex + 2, ty - 9, 2, 3);
      }
    }
  }

  // חץ כיוון לפני שיגור
  drawAim(ctx, b) {
    const a = this.aimAngle(b);
    const dx = Math.sin(a), dy = -Math.cos(a);
    const blink = Math.floor(this.time * 4) % 2 === 0;
    ctx.fillStyle = blink ? '#ffe14d' : '#fff6c2';
    const len = 90;
    for (let s = 12; s < len - 6; s += 7) {
      ctx.fillRect(Math.round(b.x + dx * s) - 1, Math.round(b.y + dy * s) - 1, 3, 3);
    }
    // ראש חץ
    const tx = b.x + dx * len, ty = b.y + dy * len;
    const bx = b.x + dx * (len - 11), by = b.y + dy * (len - 11);
    const px = -dy, py = dx;
    ctx.beginPath();
    ctx.moveTo(Math.round(tx), Math.round(ty));
    ctx.lineTo(Math.round(bx + px * 7), Math.round(by + py * 7));
    ctx.lineTo(Math.round(bx - px * 7), Math.round(by - py * 7));
    ctx.closePath();
    ctx.fillStyle = '#3a2a00';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(Math.round(tx - dx * 2), Math.round(ty - dy * 2));
    ctx.lineTo(Math.round(bx + px * 5 + dx), Math.round(by + py * 5 + dy));
    ctx.lineTo(Math.round(bx - px * 5 + dx), Math.round(by - py * 5 + dy));
    ctx.closePath();
    ctx.fillStyle = blink ? '#ffe14d' : '#fff6c2';
    ctx.fill();
  }

  drawBall(ctx, b) {
    const fire = !!this.effects.fire;
    if (fire) {
      b.trail.forEach((t, i) => {
        const s = 2 + Math.floor(i / 2);
        ctx.fillStyle = i % 2 ? '#ff7a1a' : '#ffd60a';
        ctx.globalAlpha = (i + 1) / (b.trail.length + 2);
        ctx.fillRect(Math.round(t.x - s / 2), Math.round(t.y - s / 2), s, s);
      });
      ctx.globalAlpha = 1;
    }
    const x = Math.round(b.x), y = Math.round(b.y);
    ctx.fillStyle = '#05060f';
    ctx.fillRect(x - 6, y - 3, 12, 6);
    ctx.fillRect(x - 3, y - 6, 6, 12);
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = fire ? '#ff7a1a' : '#ffffff';
    ctx.fillRect(x - 5, y - 3, 10, 6);
    ctx.fillRect(x - 3, y - 5, 6, 10);
    ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.fillStyle = fire ? '#ffe14d' : '#b9c4ff';
    ctx.fillRect(x - 1, y + 1, 4, 3);
    ctx.fillRect(x + 2, y - 1, 2, 2);
    ctx.fillStyle = fire ? '#fff6c2' : '#ffffff';
    ctx.fillRect(x - 3, y - 3, 2, 2);
  }
}
