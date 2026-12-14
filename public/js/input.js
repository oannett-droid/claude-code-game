// קלט: עכבר, מקלדת ומגע.
// - עכבר: המשטח עוקב אחרי הסמן, לחיצה = פעולה (שיגור כדור).
// - מקלדת: חיצים / A,D להזזה, רווח = פעולה, P או Esc = השהיה.
// - מגע: גרירת אצבע בכל מקום מזיזה את המשטח (יחסית לתנועה), הקשה קצרה = פעולה.

export class Input {
  constructor(surface, canvas, getLogicalWidth) {
    this.surface = surface;
    this.canvas = canvas;
    this.getW = getLogicalWidth; // הרוחב הלוגי של הלוח משתנה לפי המסך
    this.enabled = false;
    this.keys = { left: false, right: false };
    this.mouseX = null;      // מיקום הסמן ביחידות המשחק
    this.mode = 'keys';      // 'mouse' | 'keys' | 'touch'
    this.touchDelta = 0;     // תנועת אצבע מצטברת ביחידות המשחק
    this.touch = null;
    this.onAction = null;
    this.onPause = null;
    this.touchSensitivity = 1.4;

    window.addEventListener('pointermove', (e) => this.handleMove(e));
    surface.addEventListener('pointerdown', (e) => this.handleDown(e));
    window.addEventListener('pointerup', (e) => this.handleUp(e));
    window.addEventListener('pointercancel', () => { this.touch = null; });
    window.addEventListener('keydown', (e) => this.handleKey(e, true));
    window.addEventListener('keyup', (e) => this.handleKey(e, false));
  }

  scale() {
    const r = this.canvas.getBoundingClientRect();
    return { r, k: this.getW() / (r.width || 1) };
  }

  handleMove(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      const { r, k } = this.scale();
      this.mouseX = (e.clientX - r.left) * k;
      this.mode = 'mouse';
    } else if (this.touch && e.pointerId === this.touch.id) {
      const { k } = this.scale();
      const dx = e.clientX - this.touch.lastX;
      this.touch.lastX = e.clientX;
      this.touch.moved += Math.abs(dx) + Math.abs(e.clientY - this.touch.lastY);
      this.touch.lastY = e.clientY;
      this.touchDelta += dx * k * this.touchSensitivity;
      this.mode = 'touch';
    }
  }

  handleDown(e) {
    if (!this.enabled) return;
    if (e.target.closest('button')) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0) this.onAction?.();
      return;
    }
    e.preventDefault();
    this.mode = 'touch';
    this.touch = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, moved: 0, t: performance.now() };
  }

  handleUp(e) {
    if (!this.touch || e.pointerId !== this.touch.id) return;
    const quick = performance.now() - this.touch.t < 350;
    if (this.enabled && quick && this.touch.moved < 14) this.onAction?.();
    this.touch = null;
  }

  handleKey(e, down) {
    if (!this.enabled) return;
    const k = e.key;
    let used = true;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ש') { this.keys.left = down; this.mode = 'keys'; }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'ג') { this.keys.right = down; this.mode = 'keys'; }
    else if (k === ' ' || k === 'ArrowUp' || k === 'Spacebar') { if (down && !e.repeat) this.onAction?.(); }
    else if (k === 'p' || k === 'P' || k === 'Escape' || k === 'פ') { if (down && !e.repeat) this.onPause?.(); }
    else used = false;
    if (used) e.preventDefault();
  }

  consumeTouchDelta() {
    const d = this.touchDelta;
    this.touchDelta = 0;
    return d;
  }

  reset() {
    this.keys.left = this.keys.right = false;
    this.touchDelta = 0;
    this.touch = null;
  }
}
