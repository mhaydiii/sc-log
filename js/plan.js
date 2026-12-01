// Plan screens: week plan, day editor, library (WODs / programs / saved), WOD generator, exercise library, pickers.
import { S, startSession, exById, materialize } from './store.js';
import { html, raw, d, ic, icFill, back, chip, stepper, targetText, stepOf, ui, openSheet, closeSheet, toast, hooks } from './ui.js';
import { isoDate, dayIndex, weekInfo, generateWod, topSet, uid } from './logic.js';
import { WODS, PROGRAMS, CATEGORIES, GEAR } from './data.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TYPE = { sc: 'S&C', run: 'Run', skill: 'Skill', rest: 'Rest' };
const DEFAULT = { sc: 'S&C session', run: 'Run', skill: 'Skill work', rest: 'Rest day' };
const FOCI = ['strength', 'power', 'conditioning', 'mixed'];
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const go = (h) => { location.hash = h; return false; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const nameOf = (id) => exById(id)?.name ?? 'Removed exercise';
const wodTpl = (w) => ({ name: w.name, kind: 'wod', wod: { format: w.format, desc: w.desc, minutes: w.minutes }, exercises: w.exercises });

// ================= Week plan =================
function planView() {
  const wk = weekInfo(S.program, isoDate()), t = dayIndex(isoDate());
  return html`<div class="scroll"><div><div class="cap">${S.program.name}${wk ? ` · week ${wk.n} of ${wk.of}` : ''}</div><h1 class="h1">Plan</h1></div>
    <div class="card row pad-s"><span class="mut grow sm2">This week repeats until you change it. Tap a day to edit.</span><a class="chip" href="#/library?tab=prog">Programs</a></div>
    <div class="stack6">${S.program.days.map((day, i) => html`<a class="dr${i === t ? ' today' : ''}" href="#/day/${i}">
      <span class="d w40 b">${DAYS[i]}</span>
      <span class="grow minw"><span class="blk b2">${day.name}</span><span class="mut sm">${i === t ? 'Today · ' : ''}${day.type === 'sc' ? `${day.exercises.length} exercises` : day.type === 'run' ? `${day.run?.km ?? ''} km · ${day.run?.type ?? ''}` : ''}</span></span>
      <span class="tag${day.type === 'sc' ? ' red' : ''}">${TYPE[day.type]}</span>${ic('chevR', 'width:20px;height:20px;color:var(--mut)')}</a>`)}</div>
    <div class="grid2"><a class="btn alt sm-btn" href="#/library">Browse WODs</a><a class="btn alt sm-btn" href="#/generator">Generate a WOD</a></div></div>`;
}

// ================= Day editor =================
function dayView(p) {
  const i = Number(p.args[0]), day = S.program.days[i];
  if (!day) return html`<div class="scroll"><div class="row">${back('#/plan', 'Back')}<h1 class="d h2">No such day</h1></div></div>`;
  const run = day.run || { type: 'Easy run', km: 5 };
  return html`<div class="scroll"><div class="row">${back('#/plan', 'Back to plan')}<div class="grow"><h1 class="d h2">${LONG[i]}</h1>
      <div class="mut sm">Applies to every week${day.type === 'sc' ? ' · tap 4 × 5 to change sets × reps' : ''}</div></div></div>
    <div><label class="cap" for="nm">Session name</label><input id="nm" class="fld" value="${day.name}" data-i="dayName" data-day="${i}"></div>
    <div class="grid4">${Object.keys(TYPE).map((t) => chip(TYPE[t], { a: 'dayType', i, t }, day.type === t))}</div>
    ${day.type === 'sc' && html`<div class="stack8">${day.exercises.map((r, k) => html`<div class="ex">
      <span class="grow minw"><span class="blk b2">${nameOf(r.exId)}</span><span class="mut xs">${cap1(exById(r.exId)?.category ?? '')}</span></span>
      <button class="tgt d"${d({ a: 'editTarget', i, k })} aria-label="Edit sets and reps for ${nameOf(r.exId)}">${targetText(r, exById(r.exId))}</button>
      <button class="xb"${d({ a: 'swapRow', i, k })} aria-label="Swap ${nameOf(r.exId)}">${ic('swap', 'width:20px;height:20px')}</button>
      <button class="xb"${d({ a: 'delRow', i, k })} aria-label="Remove ${nameOf(r.exId)}">${ic('x', 'width:20px;height:20px')}</button></div>`)}</div>
      <button class="btn alt"${d({ a: 'addRow', i })}>${ic('plus')}Add exercise</button>`}
    ${day.type === 'run' && html`<div class="card stack10"><div class="cap">Run type</div><div class="scr">${['Easy run', 'Tempo', 'Intervals', 'Hill sprints', 'Conditioning'].map((t) => chip(t, { a: 'dayRunType', i, t }, run.type === t))}</div>
      <div class="cap">Target distance</div>${stepper(`${run.km} km`, { a: 'dayKm', i, n: -0.5 }, { a: 'dayKm', i, n: 0.5 }, 'distance')}</div>`}
  </div><div class="bar row g10">${day.type === 'sc' ? html`<button class="btn alt grow sm-btn"${d({ a: 'saveTpl', i })}>Save as template</button>` : ''}<a class="btn grow" href="#/plan">Done</a></div>`;
}

const defRun = (day) => (day.run ||= { type: 'Easy run', km: 5 });
const dayActs = {
  dayType({ i, t }) {
    const day = S.program.days[i];
    if (day.type !== t) day.name = DEFAULT[t]; // retype the name afterwards; a stale name from the old type would mislead
    day.type = t;
    if (t === 'run') defRun(day);
  },
  dayRunType({ i, t }) { defRun(S.program.days[i]).type = t; },
  dayKm({ i, n }) { const r = defRun(S.program.days[i]); r.km = Math.max(0.5, Math.round((r.km + Number(n)) * 10) / 10); },
  addRow({ i }) {
    openSheet('pick', { cb: (id) => { S.program.days[i].exercises.push({ exId: id, sets: 3, reps: exById(id).dr }); hooks.rerender(); } });
    return false;
  },
  swapRow({ i, k }) {
    openSheet('pick', { cb: (id) => { const r = S.program.days[i].exercises[k]; r.exId = id; r.reps = Array.isArray(r.reps) ? exById(id).dr : r.reps; hooks.rerender(); } });
    return false;
  },
  delRow({ i, k }) { S.program.days[i].exercises.splice(Number(k), 1); },
  editTarget({ i, k }) { openSheet('target', { i: Number(i), k: Number(k) }); return false; },
  tgt({ f, n }) {
    const { i, k } = ui.sheet, r = S.program.days[i].exercises[k], e = exById(r.exId);
    if (f === 'sets') r.sets = Math.min(12, Math.max(1, r.sets + Number(n)));
    else r.reps = Math.max(1, r.reps + Number(n) * stepOf(e?.unit));
  },
  saveTpl({ i }) {
    const day = S.program.days[i];
    S.saved.push({ id: uid(), kind: 'template', name: day.name, tpl: { name: day.name, kind: 'sc', exercises: clone(day.exercises) } });
    toast('Saved to Library › Saved');
  }
};
const dayInputs = { dayName(el) { S.program.days[el.dataset.day].name = el.value; } };

// ================= Library =================
const lib = { tab: 'wod', focus: 'All' };
function libraryView(p) {
  if (p.q.tab) { lib.tab = p.q.tab; history.replaceState(null, '', '#/library'); }
  const wods = WODS.filter((w) => lib.focus === 'All' || w.focus === lib.focus.toLowerCase());
  const seg = (t, l) => html`<button class="sg${lib.tab === t ? ' on' : ''}"${d({ a: 'libTab', t })}>${l}</button>`;
  let body;
  if (lib.tab === 'wod') {
    body = html`<div class="scr">${['All', ...FOCI.map(cap1)].map((f) => chip(f, { a: 'libFocus', f }, lib.focus === f))}</div>
      <div class="mut sm">Tap a WOD to load it as today's session. You can swap anything once it is loaded.</div>
      ${wods.map((w) => html`<button class="card wod left"${d({ a: 'loadWod', id: w.id })}><div class="row between top"><span class="d h3">${w.name}</span><span class="d red-t b nw">${w.minutes} min</span></div>
        <div class="row g6"><span class="tag">${w.format}</span><span class="tag">${cap1(w.focus)}</span></div>
        <div class="sm2">${w.exercises.map((r) => nameOf(r.exId)).join(' · ')}</div><div class="mut sm">${w.eq.length ? w.eq.join(', ') : 'No equipment'}</div></button>`)}`;
  } else if (lib.tab === 'prog') {
    body = html`<div class="mut sm">Loads into your plan as an editable copy. Each block progresses week to week.</div>
      ${PROGRAMS.map((g) => html`<div class="card wod"><div class="d h3">${g.name}</div><div class="row g6"><span class="tag">${g.meta}</span></div><div class="sm2">${g.desc}</div>
        <div class="bars">${g.scheme.map((w) => html`<i style="height:${w.rpe * 10 + (w.setsAdj < 0 ? -10 : 0)}%" title="${w.label}"></i>`)}</div>
        <div class="cap xs">Weekly intensity · ${[...new Set(g.scheme.map((w) => w.label))].join(' → ')}</div>
        <button class="btn alt sm-btn"${d({ a: 'loadProg', id: g.id })}>Load into plan</button></div>`)}`;
  } else {
    body = html`<div class="mut sm">WODs you saved from the generator and days you saved as personal templates.</div>
      ${S.saved.length === 0 && html`<div class="card mut">Nothing saved yet. Use <b>Save</b> in the generator or <b>Save as template</b> in a day.</div>`}
      ${S.saved.map((s) => html`<div class="card wod"><div class="row between top"><span class="d h3">${s.name}</span><span class="tag">${s.kind === 'wod' ? 'Saved WOD' : 'Template'}</span></div>
        <div class="sm2">${s.tpl.exercises.map((r) => nameOf(r.exId)).join(' · ')}</div>
        <div class="row g8"><button class="chip on grow"${d({ a: s.kind === 'wod' ? 'loadSaved' : 'useTpl', id: s.id })}>${s.kind === 'wod' ? 'Load as today' : 'Use for a day'}</button>
          <button class="ibtn"${d({ a: 'delSaved', id: s.id })} aria-label="Delete ${s.name}">${ic('trash')}</button></div></div>`)}`;
  }
  return html`<div class="scroll"><div><div class="cap">Ready-made · editable · offline</div><h1 class="h1">Library</h1></div>
    <div class="seg3">${seg('wod', 'WODs')}${seg('prog', 'Programs')}${seg('saved', 'Saved')}</div>${body}</div>`;
}

const loadToday = (tpl) => { S.override = { date: isoDate(), tpl }; toast('Loaded into Today'); return go('#/today'); };
const libActs = {
  libTab({ t }) { lib.tab = t; },
  libFocus({ f }) { lib.focus = f; },
  loadWod({ id }) { return loadToday(wodTpl(WODS.find((w) => w.id === id))); },
  loadSaved({ id }) { return loadToday(clone(S.saved.find((s) => s.id === id).tpl)); },
  useTpl({ id }) { openSheet('assign', { id }); return false; },
  delSaved({ id }) { if (confirm('Delete this saved item?')) S.saved = S.saved.filter((s) => s.id !== id); },
  loadProg({ id }) {
    if (!confirm('Replace your weekly plan with this program? Your logged history is not touched.')) return false;
    S.program = materialize(PROGRAMS.find((g) => g.id === id));
    toast('Program loaded. Edit any day you like.');
    return go('#/plan');
  },
  assignDay({ dd }) {
    const tpl = S.saved.find((s) => s.id === ui.sheet.id).tpl;
    S.program.days[dd] = {
      type: 'sc', name: tpl.name,
      exercises: tpl.exercises.map((r) => ({ exId: r.exId, sets: Array.isArray(r.reps) ? r.reps.length : r.sets, reps: Array.isArray(r.reps) ? r.reps[0] : r.reps }))
    };
    ui.sheet = null;
    toast(`Set as ${LONG[dd]}'s session`);
    return go(`#/day/${dd}`);
  }
};

// ================= WOD generator =================
const gen = { focus: 'mixed', mins: 30, eq: Object.fromEntries(GEAR.map((g) => [g, true])), seed: 1, saved: false };
const genTpl = () => generateWod({ exercises: S.exercises, focus: gen.focus, mins: gen.mins, equipment: GEAR.filter((g) => gen.eq[g]), seed: gen.seed });

function generatorView() {
  const w = genTpl();
  return html`<div class="scroll"><div class="row">${back('#/plan', 'Back to plan')}<h1 class="d h2">Generate a WOD</h1></div>
    <div><div class="cap mb">Focus</div><div class="scr">${FOCI.map((f) => chip(cap1(f), { a: 'genFocus', f }, gen.focus === f))}</div></div>
    <div><div class="cap mb">Time available</div><div class="grid3">${[15, 30, 45].map((m) => chip(`${m} min`, { a: 'genMins', m }, gen.mins === m))}</div></div>
    <div><div class="cap mb">Equipment on hand <span class="mut nc">(bodyweight is always included)</span></div><div class="wrap">${GEAR.map((g) => chip(g, { a: 'genGear', g }, gen.eq[g]))}</div></div>
    <div class="card stack10 raised"><div class="cap">Your WOD · ${gen.mins} min · ${cap1(gen.focus)}</div><h2 class="d h2 red-t">${w.wod.format}</h2>
      <div>${w.exercises.map((r) => html`<div class="row li between"><span>${nameOf(r.exId)}</span><span class="d mut b">${targetText(r, exById(r.exId))}</span></div>`)}</div>
      <div class="mut sm">${w.wod.desc}</div></div></div>
    <div class="bar row g10"><button class="btn alt grow sm-btn"${d({ a: 'genShuffle' })}>${ic('shuffle', 'width:20px;height:20px')}Shuffle</button>
      <button class="btn alt grow sm-btn"${d({ a: 'genSave' })}>${gen.saved ? 'Saved' : 'Save'}</button>
      <button class="btn grow sm-btn"${d({ a: 'genStart' })}>Start</button></div>`;
}
const genActs = {
  genFocus({ f }) { gen.focus = f; gen.saved = false; },
  genMins({ m }) { gen.mins = Number(m); gen.saved = false; },
  genGear({ g }) { gen.eq[g] = !gen.eq[g]; gen.saved = false; },
  genShuffle() { gen.seed++; gen.saved = false; },
  genSave() {
    if (gen.saved) return;
    const tpl = genTpl();
    S.saved.push({ id: uid(), kind: 'wod', name: tpl.name, tpl });
    gen.saved = true;
    toast('Saved to Library › Saved');
  },
  genStart() { startSession(genTpl()); return go('#/workout'); }
};

// ================= Exercise library + pickers =================
const exf = { cat: 'All' };
const best = (id) => {
  let top = null;
  for (const s of S.sessions) for (const e of s.exercises) if (e.exId === id) { const t = topSet(e.sets); if (t && (!top || (t.w || t.r * 0.01) > (top.w || top.r * 0.01))) top = t; }
  return top;
};

function exercisesView() {
  const list = S.exercises.filter((e) => exf.cat === 'All' || e.category === exf.cat);
  return html`<div class="scroll"><div class="row">${back('#/more', 'Back to More')}<h1 class="d h2 grow">Exercises</h1><button class="chip on"${d({ a: 'newEx' })}>${ic('plus', 'width:20px;height:20px')}New</button></div>
    <input class="fld sm-fld" placeholder="Search exercises" aria-label="Search exercises" data-i="exSearch" data-list=".exlist">
    <div class="scr">${['All', ...CATEGORIES].map((c) => chip(cap1(c), { a: 'exCat', c }, exf.cat === c))}</div>
    <div class="stack8 exlist">${list.map((e) => {
      const b = best(e.id);
      const inner = html`<span class="grow minw"><span class="blk b2">${e.name}</span><span class="tag mt4">${cap1(e.category)}</span>${e.custom && html`<span class="tag mt4 ml4">Yours</span>`}</span>
        <span class="d mut sm b">${b ? (b.w > 0 ? `${b.w} kg × ${b.r}` : `${b.r}`) : ''}</span>`;
      return e.custom
        ? html`<button class="er left" data-name="${e.name.toLowerCase()}"${d({ a: 'editEx', id: e.id })}>${inner}</button>`
        : html`<div class="er left" data-name="${e.name.toLowerCase()}">${inner}</div>`;
    })}</div></div>`;
}

const SHEETS = {
  pick(s) {
    const list = S.exercises.filter((e) => (s.cat || 'All') === 'All' || e.category === s.cat);
    return html`<h2 class="d h2">Choose an exercise</h2>
      <input class="fld sm-fld" placeholder="Search" aria-label="Search exercises" data-i="exSearch" data-list=".picklist">
      <div class="scr">${['All', ...CATEGORIES].map((c) => chip(cap1(c), { a: 'pickCat', c }, (s.cat || 'All') === c))}</div>
      <div class="stack8 picklist">${list.map((e) => html`<button class="er left" data-name="${e.name.toLowerCase()}"${d({ a: 'pickEx', id: e.id })}><span class="grow"><span class="blk b2">${e.name}</span><span class="tag mt4">${cap1(e.category)}</span></span></button>`)}</div>
      <button class="btn alt"${d({ a: 'closeSheet' })}>Cancel</button>`;
  },
  target(s) {
    const r = S.program.days[s.i].exercises[s.k], e = exById(r.exId);
    return html`<h2 class="d h2">${e?.name ?? 'Exercise'}</h2>
      <div class="grid2"><div><div class="cap mb">Sets</div>${stepper(r.sets, { a: 'tgt', f: 'sets', n: -1 }, { a: 'tgt', f: 'sets', n: 1 }, 'sets')}</div>
        <div><div class="cap mb">${e?.unit === 'sec' ? 'Seconds' : e?.unit === 'm' ? 'Metres' : 'Reps'}</div>${stepper(r.reps, { a: 'tgt', f: 'reps', n: -1 }, { a: 'tgt', f: 'reps', n: 1 }, 'reps')}</div></div>
      <button class="btn"${d({ a: 'closeSheet' })}>Done</button>`;
  },
  assign(s) {
    return html`<h2 class="d h2">Use for which day?</h2><div class="mut sm">It replaces that day's session in your weekly plan.</div>
      <div class="grid4">${DAYS.map((l, i) => html`<button class="chip"${d({ a: 'assignDay', dd: i })}>${l}</button>`)}</div>
      <button class="btn alt"${d({ a: 'closeSheet' })}>Cancel</button>`;
  },
  exform(s) {
    return html`<h2 class="d h2">${s.id ? 'Edit exercise' : 'New exercise'}</h2>
      <div><label class="cap" for="xn">Name</label><input id="xn" class="fld sm-fld" value="${s.name}" data-i="sheetField" data-k="name"></div>
      <div><div class="cap mb">Category</div><div class="scr">${CATEGORIES.map((c) => chip(cap1(c), { a: 'exfCat', c }, s.cat === c))}</div></div>
      <div><div class="cap mb">Measured in</div><div class="scr">${[['reps', 'Reps'], ['sec', 'Seconds'], ['m', 'Metres']].map(([u, l]) => chip(l, { a: 'exfUnit', u }, s.unit === u))}${chip('Weight is added load', { a: 'exfBw' }, s.bw)}</div></div>
      <div><div class="cap mb">Equipment needed</div><div class="wrap">${GEAR.map((g) => chip(g, { a: 'exfEq', g }, s.eq.includes(g)))}</div></div>
      <div><label class="cap" for="xo">Notes (optional)</label><input id="xo" class="fld sm-fld" placeholder="Cues, setup, substitutions" value="${s.notes}" data-i="sheetField" data-k="notes"></div>
      <div class="row g10">${s.id && html`<button class="btn alt grow sm-btn"${d({ a: 'delExercise' })}>Delete</button>`}<button class="btn alt grow sm-btn"${d({ a: 'closeSheet' })}>Cancel</button><button class="btn grow sm-btn"${d({ a: 'saveEx' })}>Save</button></div>`;
  }
};

const exActs = {
  exCat({ c }) { exf.cat = c; },
  newEx() { openSheet('exform', { id: null, name: '', cat: 'strength', unit: 'reps', bw: false, eq: [], notes: '' }); return false; },
  editEx({ id }) { const e = exById(id); openSheet('exform', { id, name: e.name, cat: e.category, unit: e.unit, bw: e.bw, eq: [...e.eq], notes: e.notes || '' }); return false; },
  exfCat({ c }) { ui.sheet.cat = c; },
  exfUnit({ u }) { ui.sheet.unit = u; },
  exfBw() { ui.sheet.bw = !ui.sheet.bw; },
  exfEq({ g }) { const a = ui.sheet.eq; ui.sheet.eq = a.includes(g) ? a.filter((x) => x !== g) : [...a, g]; },
  saveEx() {
    const s = ui.sheet, name = s.name.trim();
    if (!name) { toast('Give the exercise a name'); return false; }
    if (S.exercises.some((e) => e.id !== s.id && e.name.toLowerCase() === name.toLowerCase())) { toast('An exercise with that name exists'); return false; }
    const fields = { name, category: s.cat, unit: s.unit, bw: s.bw, eq: s.eq, notes: s.notes.trim() };
    if (s.id) Object.assign(exById(s.id), fields);
    else S.exercises.push({ id: `x${uid()}`, core: false, dr: s.unit === 'sec' ? 30 : s.unit === 'm' ? 50 : 10, custom: true, ...fields });
    ui.sheet = null;
  },
  delExercise() {
    const id = ui.sheet.id;
    if (!confirm('Delete this exercise? Past sessions keep its name. It is removed from your weekly plan.')) return false;
    S.exercises = S.exercises.filter((e) => e.id !== id);
    for (const day of S.program.days) day.exercises = day.exercises.filter((r) => r.exId !== id);
    ui.sheet = null;
  },
  closeSheet() { ui.sheet = null; },
  pickCat({ c }) { ui.sheet.cat = c; },
  pickEx({ id }) { const cb = ui.sheet.cb; ui.sheet = null; cb(id); }
};
const exInputs = {
  sheetField(el) { ui.sheet[el.dataset.k] = el.value; },
  // Filters the rendered rows in place, so typing never loses focus.
  exSearch(el) {
    const q = el.value.trim().toLowerCase();
    document.querySelectorAll(`${el.dataset.list} [data-name]`).forEach((n) => { n.hidden = q !== '' && !n.dataset.name.includes(q); });
  }
};

export const routes = {
  plan: { tab: 'plan', render: planView },
  day: { tabs: false, render: dayView },
  library: { tab: 'plan', render: libraryView },
  generator: { tabs: false, render: generatorView },
  exercises: { tab: 'more', render: exercisesView }
};
export const acts = { ...dayActs, ...libActs, ...genActs, ...exActs };
export const inputs = { ...dayInputs, ...exInputs };
export const sheets = SHEETS;
