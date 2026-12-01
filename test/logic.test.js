import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { EXERCISES, WODS, PROGRAMS, GEAR } from '../js/data.js';

const ex = (exId, ...sets) => ({ exId, name: exId, sets: sets.map(([w, r]) => ({ w, r })) });
const sess = (date, ...exercises) => ({ date, startedAt: 0, exercises });

test('dates: Monday is day 0 and weeks start Monday', () => {
  assert.equal(L.dayIndex('2026-12-01'), 1); // Tuesday
  assert.equal(L.dayIndex('2026-11-30'), 0);
  assert.equal(L.dayIndex('2026-12-06'), 6);
  assert.equal(L.mondayOf('2026-12-06'), '2026-11-30');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
});

test('pace and formatting', () => {
  assert.equal(L.paceSec(6.2, 2070), 334);
  assert.equal(L.fmtPace(334), '5:34');
  assert.equal(L.paceSec(0, 100), 0);
  assert.equal(L.fmtPace(0), '–:––');
  assert.equal(L.fmtDur(3725), '1:02:05');
  assert.equal(L.fmtDur(75), '1:15');
});

test('PR: heavier or more reps beats history; the first session is only a baseline', () => {
  const prior = [sess('2026-11-01', ex('squat', [100, 5]))];
  assert.equal(L.detectPRs([], sess('2026-11-01', ex('squat', [100, 5]))).length, 0);
  assert.equal(L.detectPRs(prior, sess('2026-11-08', ex('squat', [100, 5]))).length, 0); // equal is not a PR
  assert.equal(L.detectPRs(prior, sess('2026-11-08', ex('squat', [105, 5]))).length, 1);
  assert.equal(L.detectPRs(prior, sess('2026-11-08', ex('squat', [100, 6]))).length, 1); // more reps at same weight
  const bw = [sess('2026-11-01', ex('pullup', [0, 8]))];
  assert.equal(L.detectPRs(bw, sess('2026-11-08', ex('pullup', [0, 9]))).length, 1); // bodyweight scored by reps
  assert.equal(L.detectPRs(bw, sess('2026-11-08', ex('pullup', [0, 7]))).length, 0);
});

test('series gives one top set per session, oldest first', () => {
  const s = L.series([sess('2026-11-08', ex('squat', [105, 5], [100, 5])), sess('2026-11-01', ex('squat', [100, 5]))], 'squat');
  assert.deepEqual(s.map((p) => p.v), [100, 105]);
});

test('trend recovers a straight line', () => {
  const t = L.trend([10, 12, 14, 16]);
  assert.ok(Math.abs(t.a - 10) < 1e-9 && Math.abs(t.b - 2) < 1e-9);
  assert.equal(L.trend([5]).b, 0);
});

test('week of block loops and follows Monday-based weeks', () => {
  const p = { startDate: '2026-11-16', scheme: [{ label: 'A' }, { label: 'B' }] };
  assert.equal(L.weekInfo(p, '2026-11-22').label, 'A'); // Sunday of week 1
  assert.equal(L.weekInfo(p, '2026-11-23').label, 'B');
  assert.equal(L.weekInfo(p, '2026-11-30').label, 'A'); // loops
  assert.equal(L.weekInfo({ startDate: '2026-11-16', scheme: [] }, '2026-11-16'), null);
});

test('prefill takes last weight, adds 2.5 only when every set hit reps and not on deload', () => {
  const last = [{ w: 100, r: 5 }, { w: 100, r: 5 }];
  assert.equal(L.prefill({ sets: 4, reps: 5 }, last, { rpe: 8 }, true)[0].w, 102.5);
  assert.equal(L.prefill({ sets: 4, reps: 5 }, [{ w: 100, r: 4 }], { rpe: 8 }, true)[0].w, 100);
  assert.equal(L.prefill({ sets: 4, reps: 5 }, last, { rpe: 6, setsAdj: -1 }, true)[0].w, 100);
  assert.equal(L.prefill({ sets: 4, reps: 5 }, last, { setsAdj: -1 }, true).length, 3);
  assert.deepEqual(L.prefill({ reps: [21, 15, 9] }, null, null, false).map((s) => s.r), [21, 15, 9]);
});

test('WOD generator: deterministic, varies by seed, respects equipment', () => {
  const g = (o) => L.generateWod({ exercises: EXERCISES, focus: 'mixed', mins: 30, equipment: GEAR, seed: 1, ...o });
  assert.deepEqual(g({}), g({}));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map((seed) => JSON.stringify(g({ seed })))).size > 1);
  const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
  for (const focus of ['strength', 'power', 'conditioning', 'mixed']) {
    for (const mins of [15, 30, 45]) {
      const w = g({ focus, mins, equipment: [], seed: 3 });
      assert.ok(w.exercises.length >= 2, `${focus}/${mins} has movements`);
      for (const r of w.exercises) assert.deepEqual(byId[r.exId].eq, [], `${focus}/${mins}: ${r.exId} needs no equipment`);
    }
  }
  const kb = g({ focus: 'conditioning', equipment: ['Kettlebell'], seed: 2 });
  for (const r of kb.exercises) assert.ok(byId[r.exId].eq.every((q) => q === 'Kettlebell'));
});

test('bundled data is consistent', () => {
  const ids = new Set(EXERCISES.map((e) => e.id));
  assert.equal(ids.size, EXERCISES.length);
  for (const w of WODS) for (const r of w.exercises) assert.ok(ids.has(r.exId), `${w.id} -> ${r.exId}`);
  for (const p of PROGRAMS) {
    assert.equal(p.days.length, 7);
    assert.equal(p.scheme.length, p.weeks);
    for (const d of p.days) for (const r of d.exercises) assert.ok(ids.has(r.exId), `${p.id} -> ${r.exId}`);
  }
});

test('import validator accepts a good backup and rejects broken ones', () => {
  const ok = { v: 1, exercises: [], sessions: [{ date: '2026-11-01', exercises: [] }], saved: [], bodyweight: [], settings: {}, program: { startDate: '2026-11-30', days: new Array(7).fill({ exercises: [] }) } };
  assert.equal(L.validateImport(ok), null);
  assert.ok(L.validateImport({ ...ok, program: { ...ok.program, startDate: 5 } }));
  assert.ok(L.validateImport({ ...ok, program: { ...ok.program, days: new Array(7).fill({}) } }));
  assert.ok(L.validateImport(null));
  assert.ok(L.validateImport({ ...ok, v: 2 }));
  assert.ok(L.validateImport({ ...ok, sessions: [{ date: 5 }] }));
  assert.ok(L.validateImport({ ...ok, program: { days: [] } }));
});
