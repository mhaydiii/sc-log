// Pure functions only: no DOM, no storage. Covered by test/logic.test.js.

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const pad = (n) => String(n).padStart(2, '0');

// ---- dates (local time, ISO yyyy-mm-dd strings; Monday = 0) ----
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoDate(d); };
export const dayIndex = (iso) => (parseISO(iso).getDay() + 6) % 7;
export const mondayOf = (iso) => addDays(iso, -dayIndex(iso));
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);

// ---- formatting ----
export const fmtDur = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
export const paceSec = (km, sec) => (km > 0 && sec > 0 ? Math.round(sec / km) : 0);
export const fmtPace = (p) => (p ? fmtDur(p) : '–:––');

// ---- strength maths ----
// Epley estimate. Weighted sets are scored by e1RM, bodyweight sets by reps.
export const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);
export const score = (s) => (s.w > 0 ? e1rm(s.w, s.r) : s.r);
export const topSet = (sets) => {
  let best = null;
  for (const s of sets) if (s.r > 0 && (!best || score(s) > score(best))) best = s;
  return best;
};

// PRs in `session` against every set logged before it. The first-ever session sets a baseline, not a PR.
export function detectPRs(prior, session) {
  const prs = [];
  for (const ex of session.exercises) {
    const before = prior.flatMap((s) => s.exercises.filter((e) => e.exId === ex.exId).flatMap((e) => e.sets.map(score)));
    const best = before.length ? Math.max(...before) : 0;
    const mine = topSet(ex.sets);
    if (mine && best > 0 && score(mine) > best) prs.push({ exId: ex.exId, name: ex.name, w: mine.w, r: mine.r });
  }
  return prs;
}

const byDate = (a, b) => a.date.localeCompare(b.date) || (a.startedAt || 0) - (b.startedAt || 0);

// Top set of each session for one exercise, oldest first. v = weight, or reps for bodyweight.
export function series(sessions, exId) {
  return [...sessions].sort(byDate).flatMap((s) => {
    const e = s.exercises.find((x) => x.exId === exId);
    const t = e && topSet(e.sets);
    return t ? [{ date: s.date, w: t.w, r: t.r, v: t.w > 0 ? t.w : t.r }] : [];
  });
}

// Least-squares line through values at x = 0..n-1 -> y = a + b*x
export function trend(values) {
  const n = values.length;
  if (n < 2) return { a: values[0] ?? 0, b: 0 };
  const mx = (n - 1) / 2, my = values.reduce((s, v) => s + v, 0) / n;
  let num = 0, den = 0;
  values.forEach((v, i) => { num += (i - mx) * (v - my); den += (i - mx) ** 2; });
  const b = num / den;
  return { a: my - b * mx, b };
}

export function lastSets(sessions, exId) {
  const s = [...sessions].sort(byDate).reverse().find((x) => x.exercises.some((e) => e.exId === exId));
  return s ? s.exercises.find((e) => e.exId === exId).sets : null;
}

// ---- programs ----
// Week of the block for a date. The block loops, so a finished block repeats from week 1.
export function weekInfo(program, iso) {
  const n = program?.scheme?.length || 0;
  if (!n) return null;
  const w = Math.floor(daysBetween(mondayOf(program.startDate), mondayOf(iso)) / 7);
  const i = ((w % n) + n) % n;
  return { n: i + 1, of: n, ...program.scheme[i] };
}

// Sets for a session row. Weight comes from last time; +2.5 kg if every set hit its reps (not on a deload week).
export function prefill(target, last, week, bump) {
  const list = Array.isArray(target.reps) ? target.reps : null;
  const n = list ? list.length : Math.max(1, (target.sets || 1) + (week?.setsAdj || 0));
  const top = last?.length ? Math.max(...last.map((s) => s.w || 0)) : 0;
  const hitAll = !list && last?.length && last.every((s) => s.r >= target.reps);
  const w = top > 0 && bump && hitAll && !(week?.setsAdj < 0) ? top + 2.5 : top;
  return Array.from({ length: n }, (_, i) => ({ w, r: list ? list[i] : target.reps, rpe: week?.rpe || 8, done: false }));
}

// ---- WOD generator (deterministic for a given seed) ----
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(arr, r) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function generateWod({ exercises, focus, mins, equipment, seed }) {
  const r = rng(seed * 7919 + mins * 31 + focus.length);
  const have = new Set(equipment);
  const usable = exercises.filter((e) => e.category !== 'mobility' && (e.eq || []).every((q) => have.has(q)));
  const pool = (cat, core) => shuffled(usable.filter((e) => e.category === cat && (core === undefined || !!e.core === core)), r);
  const used = new Set();
  const take = (list, n) => list.filter((e) => !used.has(e.id)).slice(0, n).map((e) => (used.add(e.id), e));
  const all = () => shuffled(usable, r);
  const fill = (got, n) => (got.length >= n ? got : [...got, ...take(all(), n - got.length)]);
  const row = (e, sets, reps) => ({ exId: e.id, sets, reps: reps ?? e.dr });
  const work = Math.max(5, mins - 5);
  let format, desc, rows;

  if (focus === 'strength') {
    const sets = mins <= 15 ? 3 : mins <= 30 ? 4 : 5;
    const lifts = fill(take(pool('strength', false), mins >= 30 ? 3 : 2), 2);
    const core = take(pool('strength', true), 1);
    rows = [...lifts.map((e) => row(e, sets, e.bw ? 8 : 5)), ...core.map((e) => row(e, 3))];
    format = `Strength ${sets} × 5`;
    desc = 'Rest about 2 minutes between sets. Only add load when every rep was clean.';
  } else if (focus === 'power') {
    const moves = fill([...take(pool('power'), 2), ...take(pool('conditioning'), 1)], 2);
    const rounds = Math.max(1, Math.floor(work / moves.length));
    rows = moves.map((e) => row(e, rounds));
    format = `EMOM ${work}`;
    desc = `Every minute, do one movement and rotate. ${rounds} rounds. Rest in what is left of each minute.`;
  } else if (focus === 'conditioning') {
    const moves = fill(take(pool('conditioning'), mins >= 30 ? 4 : 3), 3);
    rows = moves.map((e) => row(e, 1));
    format = `AMRAP ${work}`;
    desc = 'As many rounds as you can in the time. Log the total rounds in Result.';
  } else {
    const rounds = mins <= 15 ? 3 : mins <= 30 ? 4 : 5;
    const moves = fill([...take(pool('strength', false), 1), ...take(pool('power'), 1), ...take(pool('conditioning'), 2)], 3);
    rows = moves.map((e) => row(e, rounds));
    format = `${rounds} rounds for time`;
    desc = `Time cap ${work} minutes. Log your finishing time in Result.`;
  }
  return { name: `${focus[0].toUpperCase()}${focus.slice(1)} · ${format}`, kind: 'wod', wod: { format, desc, minutes: mins }, exercises: rows };
}

// ---- backup import ----
export function validateImport(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return 'This is not a backup file.';
  if (o.v !== 1) return 'Unknown backup version.';
  for (const k of ['exercises', 'sessions', 'saved', 'bodyweight']) if (!Array.isArray(o[k])) return `The backup is missing "${k}".`;
  if (!o.program || !Array.isArray(o.program.days) || o.program.days.length !== 7) return 'The backup is missing a weekly plan.';
  if (!o.settings || typeof o.settings !== 'object') return 'The backup is missing settings.';
  const bad = o.sessions.some((s) => !s || typeof s.date !== 'string' || !Array.isArray(s.exercises));
  if (bad) return 'Some sessions in the backup are damaged.';
  if (typeof o.program.startDate !== 'string' || o.program.days.some((x) => !x || !Array.isArray(x.exercises))) return 'The weekly plan in the backup is damaged.';
  return null;
}
