// Shared UI helpers: escaped templates, icons, small components, toast, sheet state, audio, wake lock.
import { S } from './store.js';

// ---- escaped templates: every ${value} is escaped unless it is already html`` or raw() ----
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const out = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : v === false || v == null ? '' : esc(v));
export const html = (strs, ...vals) => new Raw(strs.reduce((a, s, i) => a + s + (i < vals.length ? out(vals[i]) : ''), ''));

// data-* attributes for the click delegate: ${d({ a: 'logSet', i: 2 })}
export const d = (o) => raw(Object.entries(o).map(([k, v]) => ` data-${k}="${esc(v)}"`).join(''));

// ---- icons ----
const P = {
  chevL: 'M15 18l-6-6 6-6', chevR: 'M9 6l6 6-6 6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 13l4 4L19 7',
  x: 'M6 6l12 12M18 6L6 18', play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', run: 'M3 12h4l3-8 4 16 3-8h4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', shuffle: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
  swap: 'M17 3l4 4-4 4M21 7H8M7 21l-4-4 4-4M3 17h13', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', up: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  today: 'M8 3v3M16 3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM9 15l2 2 4-4',
  plan: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', timer: 'M12 9v4l2.5 1.5M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.5 2.5h5',
  progress: 'M4 4v16h16M8 15l3-4 3 2 5-7',
  more: 'M5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M17 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0'
};
export const ic = (n, style = '') => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"${style ? ` style="${style}"` : ''}><path d="${P[n]}"></path></svg>`);
export const icFill = (n) => ic(n, 'fill:currentColor');

// ---- components ----
export const back = (href, label) => html`<a class="back" href="${href}" aria-label="${label}">${ic('chevL')}</a>`;
export const chip = (label, attrs, on) => html`<button class="chip${on ? ' on' : ''}"${d(attrs)}>${label}</button>`;
// edit = 'w' | 'r' makes the number typeable (a 100 kg first lift should not take 40 taps on +2.5)
export const stepper = (val, dec, inc, label, edit) => html`<div class="step">
  <button class="sb"${d(dec)} aria-label="Decrease ${label}">${ic('minus')}</button>
  ${edit ? html`<input class="d sv" inputmode="decimal" value="${val}" aria-label="${label}"${d({ i: 'setVal', k: edit })}>` : html`<span class="d sv">${val}</span>`}
  <button class="sb"${d(inc)} aria-label="Increase ${label}">${ic('plus')}</button></div>`;

const UNIT = { reps: '', sec: ' s', m: ' m' };
export const unitSuffix = (u) => UNIT[u] ?? '';
export const stepOf = (unit) => (unit === 'sec' ? 5 : unit === 'm' ? 10 : 1);

export function setText(ex, s) {
  const u = unitSuffix(ex.unit);
  if (s.w > 0) return `${ex.bw ? '+' : ''}${s.w} kg × ${s.r}${u}`;
  return ex.bw || ex.unit !== 'reps' ? `${s.r}${u || ' reps'}` : `0 kg × ${s.r}`;
}
export function targetText(r, e) {
  if (Array.isArray(r.reps)) return r.reps.join('-');
  return `${r.sets} × ${r.reps}${unitSuffix(e?.unit)}`;
}

// ---- toast ----
let toastTimer;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---- screen-level UI state (not persisted) and hooks the app shell fills in ----
export const ui = { sheet: null };
export const hooks = { rerender() {} };
export const openSheet = (kind, data = {}) => { ui.sheet = { kind, ...data }; hooks.rerender(); };
export const closeSheet = () => { ui.sheet = null; hooks.rerender(); };

// ---- audio: oscillator beeps (no files). The context is unlocked inside a user tap. ----
let actx;
export function unlockAudio() {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch { /* no audio available */ }
}
export function beep(freq = 880, ms = 160, vol = 0.35) {
  if (!S.settings.sound || !actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
}
export const buzz = (p) => { if (S.settings.vibrate && navigator.vibrate) navigator.vibrate(p); };

// ---- wake lock: re-acquired when the app comes back to the foreground ----
// Every redraw runs cleanup then mount, i.e. keepAwake(false) then keepAwake(true) in the same tick.
// The release is deferred so that immediate re-request cancels it; otherwise the screen could sleep after the first tap.
let lock = null, wanted = false, busy = false;
export async function keepAwake(on) {
  wanted = on;
  if (!on) {
    setTimeout(() => { if (!wanted && lock) { const l = lock; lock = null; l.release().catch(() => {}); } }, 0);
    return;
  }
  if (!S.settings.wake || !('wakeLock' in navigator) || lock || busy) return;
  busy = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { /* denied or unsupported */ }
  busy = false;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wanted) keepAwake(true); });
