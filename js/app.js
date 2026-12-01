// App shell: hash router, one click/input delegate, tab bar, bottom sheet, service worker.
import { save } from './store.js';
import { ic, ui, hooks, unlockAudio, toast, esc } from './ui.js';
import * as train from './train.js';
import * as plan from './plan.js';
import * as review from './review.js';

const mods = [train, plan, review];
// Merge each module's table. A name used twice would silently run the wrong handler, so shout about it.
const merge = (key) => {
  const out = {};
  for (const m of mods) for (const [k, v] of Object.entries(m[key] || {})) { if (k in out) console.error(`Duplicate ${key} name: ${k}`); out[k] = v; }
  return out;
};
const routes = merge('routes'), acts = merge('acts'), inputs = merge('inputs'), sheets = merge('sheets');

const view = document.getElementById('view');
const sheetEl = document.getElementById('sheet');
const tabs = document.getElementById('tabs');
const TABS = [['today', 'Today'], ['plan', 'Plan'], ['timer', 'Timer'], ['progress', 'Progress'], ['more', 'More']];
tabs.innerHTML = TABS.map(([k, l]) => `<a href="#/${k}" data-tab="${k}">${ic(k)}<span>${l}</span></a>`).join('');

let cleanup = null, lastKey = '';

function parse() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = 'today', ...args] = path.split('/');
  return { name: routes[name] ? name : 'today', args, q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function render(keepScroll) {
  const p = parse(), r = routes[p.name], key = location.hash;
  const sc = view.querySelector('.scroll');
  const top = keepScroll && key === lastKey && sc ? sc.scrollTop : 0;
  lastKey = key;
  cleanup?.();
  cleanup = null;
  try {
    view.innerHTML = String(r.render(p));
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="scroll"><div class="card">Something went wrong drawing this screen.<div class="mut sm">${esc(e.message)}</div></div><a class="btn" href="#/today">Back to Today</a></div>`;
  }
  document.body.classList.toggle('notabs', r.tabs === false);
  tabs.querySelectorAll('a').forEach((a) => {
    const on = a.dataset.tab === r.tab;
    a.classList.toggle('on', on);
    a.setAttribute('aria-current', on ? 'page' : 'false');
  });
  sheetEl.innerHTML = ui.sheet ? `<div class="scrim" data-a="closeSheet"></div><div class="panel" role="dialog" aria-modal="true">${sheets[ui.sheet.kind](ui.sheet)}</div>` : '';
  sheetEl.classList.toggle('open', !!ui.sheet);
  const sc2 = view.querySelector('.scroll');
  if (sc2) sc2.scrollTop = top;
  cleanup = r.mount?.(view, p) || null;
}
hooks.rerender = () => render(true);

// One delegate for every tap. An action returns false to skip the redraw (it navigated, or nothing changed).
document.addEventListener('click', (e) => {
  unlockAudio();
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = acts[el.dataset.a];
  if (!fn) return;
  const r = fn({ ...el.dataset }, el, e);
  const saved = save();
  if (r instanceof Promise) { r.catch((err) => { console.error(err); toast('Something went wrong'); }); return; }
  if (!saved) toast('Could not save: storage is full or blocked');
  if (r !== false) render(true);
});
// Typing updates state live (iOS buttons do not blur a field, so `change` is unreliable) and saves shortly after.
let saveTimer;
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-i]');
  if (!el) return;
  inputs[el.dataset.i]?.(el, e);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-c]');
  if (!el) return;
  const r = inputs[el.dataset.c]?.(el, e);
  if (r instanceof Promise) r.catch((err) => { console.error(err); toast('Something went wrong'); });
  save();
});

window.addEventListener('hashchange', () => { ui.sheet = null; render(false); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(true); });

if (!location.hash) history.replaceState(null, '', '#/today');
render(false);

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
