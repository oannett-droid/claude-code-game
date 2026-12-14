// צלילים בסגנון 8-bit שנוצרים בקוד (Web Audio API), בלי קבצי שמע.

const STORAGE_KEY = 'bb-muted';
let ctx = null;
let master = null;
let muted = localStorage.getItem(STORAGE_KEY) === '1';
const lastPlayed = {};

// חייבים ליצור/להפעיל את מנוע השמע אחרי לחיצה של המשתמש
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function isMuted() { return muted; }

export function setMuted(m) {
  muted = m;
  localStorage.setItem(STORAGE_KEY, m ? '1' : '0');
}

function tone({ type = 'square', f0, f1 = f0, dur = 0.08, vol = 0.15, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise({ dur = 0.3, vol = 0.3, delay = 0, freq = 1200 }) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq, t);
  filter.frequency.exponentialRampToValueAtTime(100, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const SFX = {
  paddle: () => tone({ f0: 330, f1: 440, dur: 0.06, vol: 0.12 }),
  wall:   () => tone({ f0: 220, dur: 0.03, vol: 0.06 }),
  hit:    () => tone({ f0: 520, f1: 420, dur: 0.05, vol: 0.1 }),
  break:  () => { tone({ f0: 660, f1: 990, dur: 0.06, vol: 0.1 }); },
  metal:  () => { tone({ type: 'triangle', f0: 1400, f1: 1300, dur: 0.12, vol: 0.12 }); tone({ type: 'square', f0: 2100, dur: 0.04, vol: 0.04 }); },
  boom:   () => { noise({ dur: 0.45, vol: 0.45, freq: 1500 }); tone({ f0: 120, f1: 40, dur: 0.3, vol: 0.2 }); },
  power:  () => { [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, dur: 0.07, vol: 0.1, delay: i * 0.06 })); },
  trap:   () => { [400, 300, 200].forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: 0.1, vol: 0.09, delay: i * 0.08 })); },
  laser:  () => tone({ type: 'sawtooth', f0: 1600, f1: 400, dur: 0.08, vol: 0.05 }),
  life:   () => { [523, 784, 1047, 1568].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.1, vol: 0.14, delay: i * 0.07 })); },
  lose:   () => { [392, 330, 262, 196].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.16, vol: 0.15, delay: i * 0.13 })); },
  clear:  () => { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone({ f0: f, dur: 0.1, vol: 0.1, delay: i * 0.09 })); },
  launch: () => tone({ f0: 300, f1: 700, dur: 0.1, vol: 0.1 }),
  over:   () => { [330, 311, 294, 262].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.15, delay: i * 0.28 })); },
  win:    () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone({ f0: f, dur: 0.12, vol: 0.1, delay: i * 0.1 })); },
};

export function sfx(name) {
  if (muted || !ctx || ctx.state !== 'running') return;
  // לא לנגן את אותו צליל יותר מפעם ב-35ms
  const now = performance.now();
  if (lastPlayed[name] && now - lastPlayed[name] < 35) return;
  lastPlayed[name] = now;
  try { SFX[name]?.(); } catch { /* מתעלמים משגיאות שמע */ }
}
