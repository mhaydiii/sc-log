// Train screens: Today, Workout (set logging + rest timer), Log run, Interval timer (setup + running).
import { S, save, startSession, exById } from './store.js';
import { html, raw, d, ic, icFill, back, chip, stepper, setText, targetText, stepOf, ui, hooks, openSheet, toast, beep, buzz, keepAwake } from './ui.js';
import { isoDate, addDays, mondayOf, dayIndex, weekInfo, lastSets, prefill, detectPRs, paceSec, fmtPace, fmtDur, uid } from './logic.js';
import { RUN_TYPES } from './data.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TYPE = { sc: 'S&C', run: 'Run', skill: 'Skill', rest: 'Rest' };
const go = (h) => { location.hash = h; return false; };

// ================= Today =================
function todaysPlan() {
  const iso = isoDate();
  if (S.override && S.override.date === iso) return { src: 'override', tpl: S.override.tpl };
  const day = S.program.days[dayIndex(iso)];
  return { src: 'plan', day, tpl: day.type === 'sc' && day.exercises.length ? { name: day.name, kind: 'sc', exercises: day.exercises } : null };
}
const exerciseDone = (e) => e.sets.length > 0 && e.sets.every((s) => s.done);
const minutesOf = (n) => Math.max(20, n * 9);

function today() {
  const iso = isoDate(), week = weekInfo(S.program, iso), plan = todaysPlan(), a = S.active;
  const monday = mondayOf(iso);
  const strip = DAYS.map((l, i) => {
    const date = addDays(monday, i), type = S.program.days[i].type;
    const done = S.sessions.some((s) => s.date === date);
    return html`<div class="day${date === iso ? ' today' : ''}${done ? ' done' : ''}"><b class="d">${l[0]}</b><span>${done ? 'Done' : TYPE[type]}</span></div>`;
  });
  const doneToday = S.sessions.filter((s) => s.date === iso);

  let hero;
  if (a) {
    hero = html`<div class="card hero">
      <div class="row between"><span class="tag red">In progress</span><span class="mut sm" id="elapsed">${fmtDur((Date.now() - a.startedAt) / 1000)}</span></div>
      <h2 class="d h2">${a.name}</h2>
      <div class="list">${a.exercises.map((e, i) => html`<a class="row li" href="#/workout" ${d({ a: 'selEx', i })}>
        <span class="ring${exerciseDone(e) ? ' on' : ''}">${exerciseDone(e) ? ic('check') : ''}</span><span class="grow">${e.name}</span>
        <span class="d mut b">${e.sets.filter((s) => s.done).length}/${e.sets.length}</span></a>`)}</div>
      <a class="btn" href="#/workout">${icFill('play')}Resume workout</a></div>`;
  } else if (plan.tpl) {
    const t = plan.tpl, n = t.exercises.length;
    hero = html`<div class="card hero">
      <div class="row between"><span class="tag red">${t.wod ? 'WOD' : 'S&C'}</span>
        <span class="mut sm">${t.wod ? `${t.wod.minutes} min · ` : '~' + minutesOf(n) + ' min · '}${n} exercises</span></div>
      <h2 class="d h2">${t.name}</h2>
      ${t.wod && html`<p class="mut sm">${t.wod.format} — ${t.wod.desc}</p>`}
      <div class="list">${t.exercises.map((r) => html`<div class="row li"><span class="ring"></span><span class="grow">${exById(r.exId)?.name ?? 'Removed exercise'}</span>
        <span class="d mut b">${targetText(r, exById(r.exId))}</span></div>`)}</div>
      <button class="btn"${d({ a: 'start' })}>${icFill('play')}Start workout</button>
      ${plan.src === 'override' && html`<button class="link"${d({ a: 'clearOverride' })}>Use the planned day instead</button>`}</div>`;
  } else if (plan.day.type === 'run') {
    const r = plan.day.run || { type: 'Easy run', km: 5 };
    hero = html`<div class="card hero"><span class="tag red">Run</span><h2 class="d h2">${plan.day.name}</h2>
      <p class="mut">Target ${r.km} km</p><a class="btn" href="#/run?type=${encodeURIComponent(r.type)}&km=${r.km}">${ic('run')}Log this run</a></div>`;
  } else {
    hero = html`<div class="card hero"><span class="tag">${TYPE[plan.day.type]}</span><h2 class="d h2">${plan.day.name}</h2>
      <p class="mut">${plan.day.type === 'rest' ? 'Nothing planned. Recover, or log something below.' : 'No S&C planned. Do your skill work, or log something below.'}</p></div>`;
  }

  return html`<div class="scroll">
    <div class="row between end"><div><div class="cap">${new Date().toLocaleDateString(undefined, { weekday: 'long' })}${week ? ` · Week ${week.n} of ${week.of} · ${week.label}` : ''}</div>
      <h1 class="h1">Today</h1></div><a class="ibtn" href="#/history" aria-label="History">${ic('clock')}</a></div>
    <div class="strip">${strip}</div>
    ${hero}
    ${doneToday.length > 0 && html`<div class="card"><div class="cap">Logged today</div>${doneToday.map((s) => html`<div class="row li"><span class="grow">${s.name}</span>
      ${s.prs?.length > 0 && html`<span class="tag pr">PR</span>`}<span class="mut sm">${s.kind === 'run' ? `${s.run.km} km` : `${s.durationMin ?? 0} min`}</span></div>`)}</div>`}
    <div class="qa3"><a class="qa" href="#/run">${ic('run')}Log run</a><a class="qa" href="#/library">${ic('list')}Load a WOD</a><a class="qa" href="#/generator">${ic('shuffle')}Generate</a></div>
  </div>`;
}

// ================= Workout =================
const cur = () => S.active.exercises[Math.min(S.active.cur, S.active.exercises.length - 1)];
const rowFor = (id) => {
  const e = exById(id), t = { sets: 3, reps: e.dr };
  return { exId: e.id, name: e.name, unit: e.unit, bw: e.bw, target: t, sets: prefill(t, lastSets(S.sessions, e.id), null, e.category === 'strength' || e.category === 'power') };
};

function workout() {
  const a = S.active;
  if (!a) return html`<div class="scroll"><div class="row">${back('#/today', 'Back to Today')}<h1 class="d h2">No workout running</h1></div>
    <a class="btn" href="#/today">Go to Today</a></div>`;
  const ex = cur(), ei = a.exercises.indexOf(ex), ai = ex.sets.findIndex((s) => !s.done);
  const last = lastSets(S.sessions, ex.exId);
  const lastTxt = last ? `${Math.max(...last.map((s) => s.w))} kg × ${last.map((s) => s.r).join(', ')}` : 'first time';
  const exDone = exerciseDone(ex), step = stepOf(ex.unit);
  const nextIdx = a.exercises.findIndex((e, i) => i !== ei && !exerciseDone(e));

  const sets = ex.sets.map((s, j) => {
    if (s.done) return html`<button class="sr"${d({ a: 'undoSet', j })} aria-label="Edit set ${j + 1}"><span class="cap w46">Set ${j + 1}</span>
      <span class="d grow b2 left">${setText(ex, s)}</span><span class="mut sm">RPE ${s.rpe}</span>${ic('check', 'color:var(--redt)')}</button>`;
    if (j !== ai) return html`<div class="sr nx"><span class="cap w46">Set ${j + 1}</span><span class="d grow b2">${setText(ex, s)}</span></div>`;
    return html`<div class="card active"><div class="row between"><span class="cap red">Set ${j + 1} of ${ex.sets.length}</span><span class="mut sm">Prefilled — tap Log to save as is</span></div>
      <div class="grid2">
        <div><div class="cap mb">${ex.bw ? 'Added · kg' : 'Weight · kg'}</div>${stepper(s.w, { a: 'adj', k: 'w', n: -2.5 }, { a: 'adj', k: 'w', n: 2.5 }, 'weight', 'w')}</div>
        <div><div class="cap mb">${ex.unit === 'sec' ? 'Seconds' : ex.unit === 'm' ? 'Metres' : 'Reps'}</div>${stepper(s.r, { a: 'adj', k: 'r', n: -step }, { a: 'adj', k: 'r', n: step }, 'reps', 'r')}</div>
      </div>
      <div><div class="cap mb">RPE</div><div class="grid5">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => html`<button class="rp${s.rpe === n ? ' on' : ''}"${d({ a: 'rpe', n })}>${n}</button>`)}</div></div>
      <button class="btn"${d({ a: 'logSet' })}>${ic('check')}Log set</button></div>`;
  });

  const resting = a.restEnd && a.restEnd > Date.now();
  return html`<div class="scroll tight">
    <div class="row">${back('#/today', 'Back to Today')}<div class="grow minw"><div class="d wk-title">${a.name}</div><div class="mut sm"><span id="elapsed">${fmtDur((Date.now() - a.startedAt) / 1000)}</span> · screen stays on</div></div>
      <button class="chip on"${d({ a: 'finish' })}>Finish</button></div>
    <div class="scr">${a.exercises.map((e, i) => chip(`${e.name} · ${e.sets.filter((s) => s.done).length}/${e.sets.length}`, { a: 'selEx', i }, i === ei))}
      <button class="chip"${d({ a: 'addEx' })} aria-label="Add exercise">${ic('plus')}</button></div>
    ${a.wod && html`<div class="card"><div class="cap">${a.wod.format}</div><p class="sm">${a.wod.desc}</p>
      <div class="stack10 mt"><div><a class="chip" href="${timerLink(a.wod.format)}">${ic('timer')}Open timer</a></div>
      <label><span class="cap">Result</span><input class="fld sm-fld" placeholder="e.g. 5 rounds + 3, or 11:42" value="${a.result}" data-i="result"></label></div></div>`}
    <div><div class="row between"><h2 class="d h2">${ex.name}</h2>
      <span class="row g8"><button class="ibtn" ${d({ a: 'swapEx' })} aria-label="Swap exercise">${ic('swap')}</button><button class="ibtn" ${d({ a: 'delEx' })} aria-label="Remove exercise">${ic('x')}</button></span></div>
      <div class="mut sm">Target ${targetText(ex.target, ex)} · last time: ${lastTxt}</div></div>
    <div class="stack8">${sets}</div>
    ${exDone && html`<div class="card row red-t"><b>${ic('check')}</b><span>All sets logged.</span>${nextIdx >= 0 && html`<button class="chip on"${d({ a: 'selEx', i: nextIdx })}>Next exercise</button>`}</div>`}
    <div class="row g8"><button class="chip grow"${d({ a: 'addSet' })}>${ic('plus')}Add set</button><button class="chip grow"${d({ a: 'delSet' })}>${ic('minus')}Remove set</button></div>
  </div>
  <div class="bar">${resting ? html`<div class="row"><div class="grow"><div class="cap">Rest</div><div class="d rest-t" id="rest-text">${fmtDur(Math.ceil((a.restEnd - Date.now()) / 1000))}</div></div>
      <button class="chip"${d({ a: 'restAdd' })}>+30 s</button><button class="chip"${d({ a: 'restSkip' })}>Skip</button></div>
      <div class="track"><i id="rest-bar" style="width:${Math.min(100, ((a.restEnd - Date.now()) / 1000 / a.restTotal) * 100)}%"></i></div>`
    : html`<div class="row"><div class="grow minw"><div class="cap">Next up</div><div class="b2 ell">${nextIdx >= 0 ? `${a.exercises[nextIdx].name} · ${targetText(a.exercises[nextIdx].target, a.exercises[nextIdx])}` : 'Finish when you are done'}</div></div>
      ${nextIdx >= 0 && html`<button class="chip"${d({ a: 'selEx', i: nextIdx })}>Next exercise</button>`}</div>`}</div>`;
}

// EMOM n / AMRAP n formats open the interval timer prefilled.
function timerLink(format) {
  const m = /^(EMOM|AMRAP)\s+(\d+)/.exec(format);
  if (!m) return '#/timer';
  const n = Number(m[2]);
  return m[1] === 'EMOM' ? `#/timer?work=60&rest=0&rounds=${n}` : `#/timer?work=${n * 60}&rest=0&rounds=1`;
}

function workoutMount(view) {
  keepAwake(true);
  const t = setInterval(() => {
    const a = S.active;
    if (!a) return;
    const el = view.querySelector('#elapsed');
    if (el) el.textContent = fmtDur((Date.now() - a.startedAt) / 1000);
    if (!a.restEnd) return;
    const left = Math.ceil((a.restEnd - Date.now()) / 1000);
    if (left <= 0) { a.restEnd = null; save(); beep(880, 300); buzz([200, 100, 200]); hooks.rerender(); return; }
    const rt = view.querySelector('#rest-text'), rb = view.querySelector('#rest-bar');
    if (rt) rt.textContent = fmtDur(left);
    if (rb) rb.style.width = `${Math.min(100, (left / a.restTotal) * 100)}%`;
  }, 250);
  return () => { clearInterval(t); keepAwake(false); };
}

const workoutActs = {
  start() {
    const p = todaysPlan();
    if (!p.tpl) return false;
    startSession(p.tpl);
    if (!S.active.exercises.length) { S.active = null; toast('None of this session\'s exercises exist any more'); return false; }
    return go('#/workout');
  },
  clearOverride() { S.override = null; },
  selEx({ i }) { S.active.cur = Number(i); },
  adj({ k, n }) {
    const ex = cur(), s = ex.sets.find((x) => !x.done);
    if (s) s[k] = Math.max(0, Math.round((s[k] + Number(n)) * 10) / 10);
  },
  rpe({ n }) { const s = cur().sets.find((x) => !x.done); if (s) s.rpe = Number(n); },
  logSet() {
    const s = cur().sets.find((x) => !x.done);
    if (!s) return;
    s.done = true;
    S.active.restTotal = S.settings.rest;
    S.active.restEnd = Date.now() + S.settings.rest * 1000;
  },
  undoSet({ j }) { cur().sets[Number(j)].done = false; S.active.restEnd = null; },
  addSet() { const e = cur(), l = e.sets[e.sets.length - 1]; e.sets.push({ ...l, done: false }); },
  delSet() {
    const e = cur();
    let k = -1;
    e.sets.forEach((s, j) => { if (!s.done) k = j; });
    if (k >= 0 && e.sets.length > 1) e.sets.splice(k, 1);
  },
  restAdd() { const a = S.active; a.restEnd = (a.restEnd || Date.now()) + 30000; a.restTotal += 30; },
  restSkip() { S.active.restEnd = null; },
  addEx() {
    openSheet('pick', { cb: (id) => { S.active.exercises.push(rowFor(id)); S.active.cur = S.active.exercises.length - 1; save(); hooks.rerender(); } });
    return false;
  },
  swapEx() {
    openSheet('pick', { cb: (id) => { S.active.exercises[S.active.cur] = rowFor(id); save(); hooks.rerender(); } });
    return false;
  },
  delEx() {
    const a = S.active;
    if (!confirm(`Remove ${cur().name} from this workout?`)) return false;
    a.exercises.splice(a.cur, 1);
    a.cur = Math.max(0, a.cur - 1);
  },
  finish() {
    const a = S.active;
    const exs = a.exercises.map((e) => ({ exId: e.exId, name: e.name, unit: e.unit, bw: e.bw, sets: e.sets.filter((s) => s.done).map(({ w, r, rpe }) => ({ w, r, rpe })) })).filter((e) => e.sets.length);
    if (!exs.length && !a.result) {
      if (!confirm('No sets are logged. Discard this workout?')) return false;
      S.active = null;
      return go('#/today');
    }
    const session = {
      id: uid(), date: a.date, startedAt: a.startedAt, endedAt: Date.now(), durationMin: Math.max(1, Math.round((Date.now() - a.startedAt) / 60000)),
      kind: a.kind, name: a.name, exercises: exs, wod: a.wod, result: a.result || '', prs: []
    };
    session.prs = detectPRs(S.sessions, session);
    S.sessions.push(session);
    S.active = null;
    ui.histOpen = session.id;
    toast(session.prs.length ? `Saved · ${session.prs.length} new PR${session.prs.length > 1 ? 's' : ''}` : 'Workout saved');
    return go('#/history');
  }
};

// ================= Log run =================
let runForm = null;
const runCalc = () => {
  const km = parseFloat(String(runForm.km).replace(',', '.')) || 0, sec = (parseInt(runForm.min, 10) || 0) * 60 + (parseInt(runForm.sec, 10) || 0);
  const p = paceSec(km, sec);
  return { km, sec, pace: fmtPace(p), speed: p ? (km / (sec / 3600)).toFixed(1) : '–', total: fmtDur(sec) };
};

function runView(p) {
  if (!runForm || p.q.type || p.q.km) {
    runForm = { type: p.q.type || 'Easy run', km: p.q.km || '', min: '', sec: '', notes: '' };
    if (p.q.type || p.q.km) history.replaceState(null, '', '#/run');
  }
  const c = runCalc();
  return html`<div class="scroll"><div class="row">${back('#/today', 'Back to Today')}<h1 class="d h2">Log run / conditioning</h1></div>
    <div><div class="cap mb">Type</div><div class="scr">${RUN_TYPES.map((t) => chip(t, { a: 'runType', t }, t === runForm.type))}</div></div>
    <div class="card center"><div class="cap">Pace · calculated</div>
      <div class="d pace"><span id="pace">${c.pace}</span><span class="mut unit"> /km</span></div>
      <div class="mut"><span id="speed">${c.speed}</span> km/h · total <span id="total">${c.total}</span></div></div>
    <div class="grid3 runrow"><div><label class="cap" for="km">Distance km</label><input id="km" class="fld" inputmode="decimal" value="${runForm.km}" data-i="run" data-k="km"></div>
      <div><label class="cap" for="min">Min</label><input id="min" class="fld" inputmode="numeric" value="${runForm.min}" data-i="run" data-k="min"></div>
      <div><label class="cap" for="sec">Sec</label><input id="sec" class="fld" inputmode="numeric" value="${runForm.sec}" data-i="run" data-k="sec"></div></div>
    <div><label class="cap" for="notes">Notes</label><textarea id="notes" class="ta" data-i="run" data-k="notes">${runForm.notes}</textarea></div>
  </div><div class="bar"><button class="btn"${d({ a: 'saveRun' })}>Save session</button></div>`;
}

const runActs = {
  runType({ t }) { runForm.type = t; },
  saveRun() {
    const c = runCalc();
    if (!(c.km > 0) || !(c.sec > 0)) { toast('Enter a distance and a time first'); return false; }
    S.sessions.push({
      id: uid(), date: isoDate(), startedAt: Date.now(), endedAt: Date.now(), durationMin: Math.round(c.sec / 60),
      kind: 'run', name: runForm.type, exercises: [], run: { type: runForm.type, km: c.km, sec: c.sec, notes: runForm.notes.trim() }, prs: []
    });
    runForm = null;
    toast('Run saved');
    return go('#/history');
  }
};
const runInputs = {
  run(el) {
    runForm[el.dataset.k] = el.value;
    const c = runCalc(), q = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
    q('pace', c.pace); q('speed', c.speed); q('total', c.total);
  }
};

// ================= Interval timer =================
const PRESETS = [['Boxing 3 × 12', 180, 60, 12], ['HIIT 40/20', 40, 20, 10], ['Tabata', 20, 10, 8], ['Sprints 30/90', 30, 90, 6]];
const stepFor = (v) => (v >= 60 ? 15 : 5);

function timerSetup(p) {
  const q = p.q;
  if (q.work) {
    S.settings.timer = { work: Number(q.work) || 60, rest: Number(q.rest) || 0, rounds: Number(q.rounds) || 1 };
    history.replaceState(null, '', '#/timer');
  }
  const t = S.settings.timer, total = t.rounds * t.work + (t.rounds - 1) * t.rest;
  const row = (label, k, val) => html`<div class="card row stepcard"><span class="grow b3">${label}</span>
    ${stepper(k === 'rounds' ? val : fmtDur(val), { a: 'tset', k, n: -1 }, { a: 'tset', k, n: 1 }, label)}</div>`;
  const sw = (k, label, sub) => html`<div class="row swrow"><div class="grow"><div class="b3">${label}</div><div class="mut sm">${sub}</div></div>
    <button class="sw${S.settings[k] ? ' on' : ''}" role="switch" aria-checked="${String(!!S.settings[k])}" aria-label="${label}"${d({ a: 'toggle', k })}></button></div>`;
  return html`<div class="scroll"><div><div class="cap">Boxing rounds · HIIT · EMOM</div><h1 class="h1">Timer</h1></div>
    <div class="scr">${PRESETS.map(([n, w, r, k]) => chip(n, { a: 'preset', w, r, k }, t.work === w && t.rest === r && t.rounds === k))}</div>
    <div class="stack10">${row('Work', 'work', t.work)}${row('Rest', 'rest', t.rest)}${row('Rounds', 'rounds', t.rounds)}
      <div class="mut center sm2">Total <b class="d txt">${fmtDur(total)}</b> · ${t.rounds} rounds</div></div>
    <div class="card pad4">${sw('sound', 'Sound', 'Bell at start, beeps at 10 s and 3-2-1')}${sw('vibrate', 'Vibration', 'Only where the phone supports it. The screen always flips colour')}${sw('wake', 'Keep screen on', 'A locked screen can pause timers')}</div>
    <a class="btn" href="#/timerrun" ${d({ a: 'startTimer' })}>${icFill('play')}Start</a></div>`;
}

const timerActs = {
  tset({ k, n }) {
    const t = S.settings.timer, dir = Number(n);
    if (k === 'rounds') t.rounds = Math.min(99, Math.max(1, t.rounds + dir));
    else { const v = t[k]; t[k] = Math.max(k === 'work' ? 5 : 0, v + dir * stepFor(dir < 0 ? v - 1 : v)); }
  },
  preset({ w, r, k }) { S.settings.timer = { work: Number(w), rest: Number(r), rounds: Number(k) }; },
  toggle({ k }) { S.settings[k] = !S.settings[k]; },
  startTimer() { T = null; return false; },
  endTimer() { T = null; return false; }
};

// Running timer. Time comes from endAt timestamps, so a suspended or throttled tab catches up when it wakes.
let T = null;
const cfg = () => S.settings.timer;
function newTimer() {
  const now = Date.now();
  return { phase: 'work', round: 1, endAt: now + cfg().work * 1000, total: cfg().work * 1000, paused: false, leftMs: 0, done: false, lastLeft: -1 };
}
function advance(now) {
  const c = cfg();
  let changed = false;
  while (!T.done && !T.paused && now >= T.endAt) {
    changed = true;
    if (T.phase === 'work' && T.round >= c.rounds) { T.done = true; break; }
    if (T.phase === 'work' && c.rest > 0) { T.phase = 'rest'; T.total = c.rest * 1000; }
    else { T.round++; T.phase = 'work'; T.total = c.work * 1000; } // reached after a rest, or after work when rest is 0
    T.endAt += T.total;
  }
  return changed;
}
const cue = () => {
  if (T.done) { beep(660, 200); setTimeout(() => beep(660, 200), 300); setTimeout(() => beep(990, 500), 600); buzz([300, 100, 300, 100, 500]); return; }
  beep(T.phase === 'work' ? 988 : 523, 450); buzz(T.phase === 'work' ? 400 : [150, 80, 150]);
};

function timerRun() {
  T ||= newTimer();
  const c = cfg(), left = T.done ? 0 : Math.ceil(((T.paused ? T.leftMs : T.endAt - Date.now())) / 1000);
  const nextTxt = T.done ? 'Session complete' : T.phase === 'work' ? (T.round >= c.rounds ? 'Last round' : c.rest > 0 ? `Next: rest ${fmtDur(c.rest)}` : `Next: round ${T.round + 1}`) : `Next: round ${T.round + 1} · work ${fmtDur(c.work)}`;
  return html`<div class="tr ${T.phase}">
    <div class="row between"><div class="d tr-round">Round ${Math.min(T.round, c.rounds)} / ${c.rounds}</div><a class="outline" href="#/timer"${d({ a: 'endTimer' })}>End</a></div>
    <div class="trmid"><div class="d tr-label">${T.done ? 'DONE' : T.phase === 'work' ? 'WORK' : 'REST'}</div><div class="d tr-time" id="t-time">${fmtDur(left)}</div>
      <div class="trtrack"><i id="t-bar" style="width:${T.done ? 100 : ((T.total - left * 1000) / T.total) * 100}%"></i></div></div>
    <div class="trbot"><div class="dim center tr-next" id="t-next">${nextTxt}</div>
      <div class="row"><button class="pill grow solid"${d({ a: 'tpause' })} ${T.done ? 'disabled' : ''}>${T.paused ? icFill('play') : ic('pause')}${T.paused ? 'Resume' : 'Pause'}</button>
        <button class="pill"${d({ a: 'tskip' })} ${T.done ? 'disabled' : ''}>Skip</button></div>
      <div class="dim center sm">Beeps at 10 s and 3-2-1 · screen stays on</div></div></div>`;
}

function timerRunMount(view) {
  keepAwake(true);
  const id = setInterval(() => {
    if (!T) return;
    if (!T.done && !T.paused && advance(Date.now())) { cue(); T.lastLeft = -1; hooks.rerender(); return; }
    if (T.done || T.paused) return;
    const left = Math.ceil((T.endAt - Date.now()) / 1000);
    const tm = view.querySelector('#t-time'), bar = view.querySelector('#t-bar');
    if (tm) tm.textContent = fmtDur(left);
    if (bar) bar.style.width = `${((T.total - left * 1000) / T.total) * 100}%`;
    if (left !== T.lastLeft) {
      T.lastLeft = left;
      if (left === 10) { beep(740, 120); setTimeout(() => beep(740, 120), 200); }
      if (left >= 1 && left <= 3) beep(660, 120);
    }
  }, 100);
  return () => { clearInterval(id); keepAwake(false); };
}

Object.assign(timerActs, {
  tpause() {
    if (!T || T.done) return;
    if (T.paused) { T.endAt = Date.now() + T.leftMs; T.paused = false; }
    else { T.leftMs = Math.max(0, T.endAt - Date.now()); T.paused = true; }
  },
  tskip() {
    if (!T || T.done) return;
    T.paused = false;
    T.endAt = Date.now();
    advance(Date.now());
    cue();
  }
});

export const routes = {
  today: { tab: 'today', render: today },
  workout: { tabs: false, render: workout, mount: workoutMount },
  run: { tabs: false, render: runView },
  timer: { tab: 'timer', render: timerSetup },
  timerrun: { tabs: false, render: timerRun, mount: timerRunMount }
};
export const acts = { ...workoutActs, ...runActs, ...timerActs };
export const inputs = {
  ...runInputs,
  result(el) { S.active.result = el.value; },
  // Typed weight/reps go straight into state on every keystroke, so tapping Log set right after typing uses them.
  setVal(el) {
    const s = S.active?.exercises[S.active.cur]?.sets.find((x) => !x.done);
    const v = parseFloat(el.value.replace(',', '.'));
    if (s && Number.isFinite(v) && v >= 0 && v <= 9999) s[el.dataset.k] = Math.round(v * 10) / 10;
  }
};
