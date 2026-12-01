// One versioned JSON blob in localStorage. Everything the app knows lives in S (see README for the schema).
import { EXERCISES, PROGRAMS } from './data.js';
import { isoDate, mondayOf, validateImport, weekInfo, prefill, lastSets } from './logic.js';

const KEY = 'sc-log-v1';
const clone = (o) => JSON.parse(JSON.stringify(o));

export const materialize = (p, today = isoDate()) => ({
  name: p.name, startDate: mondayOf(today), scheme: clone(p.scheme), days: clone(p.days), sourceId: p.id
});

export const defaults = () => ({
  v: 1,
  exercises: clone(EXERCISES),
  program: materialize(PROGRAMS[0]),
  sessions: [], // finished sessions, newest appended last
  active: null, // workout in progress (saved on every change, so a reload loses nothing)
  override: null, // a WOD or template loaded as today's session: { date, tpl }
  saved: [], // { id, kind: 'wod' | 'template', name, tpl }
  bodyweight: [], // { date, kg }
  settings: { rest: 120, sound: true, vibrate: true, wake: true, timer: { work: 180, rest: 60, rounds: 12 } },
  lastBackup: null
});

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (!validateImport(o)) return { ...defaults(), ...o, settings: { ...defaults().settings, ...o.settings } };
    }
  } catch { /* fall through */ }
  // Unreadable data: keep a copy instead of overwriting it with a fresh start.
  if (raw) try { localStorage.setItem(`${KEY}-corrupt-${Date.now()}`, raw); } catch { /* storage full */ }
  return defaults();
}

export const S = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; }
}

// Replace everything in place so every importer keeps the same object.
export function replaceAll(o) {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, { ...defaults(), ...o, settings: { ...defaults().settings, ...o.settings } });
  save();
}

export const exById = (id) => S.exercises.find((e) => e.id === id);

export function startSession(tpl) {
  const week = tpl.wod ? null : weekInfo(S.program, isoDate());
  const exercises = (tpl.exercises || []).flatMap((r) => {
    const e = exById(r.exId);
    if (!e) return [];
    const bump = !tpl.wod && (e.category === 'strength' || e.category === 'power');
    return [{ exId: e.id, name: e.name, unit: e.unit, bw: e.bw, target: r, sets: prefill(r, lastSets(S.sessions, e.id), week, bump) }];
  });
  S.active = {
    name: tpl.name, kind: tpl.kind || 'sc', date: isoDate(), startedAt: Date.now(),
    cur: 0, restEnd: null, restTotal: 0, wod: tpl.wod || null, result: '', exercises
  };
  S.override = null;
}
