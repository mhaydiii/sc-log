// Review screens: Progress (lift charts, PRs, bodyweight), History, More (backup, settings).
import { S, save, replaceAll, defaults, exById } from './store.js';
import { html, raw, d, ic, back, chip, stepper, ui, toast, hooks } from './ui.js';
import { isoDate, addDays, mondayOf, parseISO, daysBetween, series, trend, e1rm, topSet, fmtDur, fmtPace, paceSec, validateImport } from './logic.js';

const go = (h) => { location.hash = h; return false; };
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);

// ---- chart ----
const W = 300, H = 150, L = 32, R = 12, T = 14, B = 12;
function plot(vals, lo, hi) {
  const x = (i) => L + (vals.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (vals.length - 1));
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const pts = vals.map((v, i) => ({ x: +x(i).toFixed(1), y: +y(v).toFixed(1) }));
  const fmt = (v) => (Number.isInteger(v) ? v : +v.toFixed(1));
  return { x, y, pts, line: pts.map((p) => `${p.x},${p.y}`).join(' '), grid: [hi, (lo + hi) / 2, lo].map((v) => ({ y: y(v), t: fmt(v) })) };
}
const gridSvg = (g) => g.map((r) => html`<line x1="30" x2="300" y1="${r.y}" y2="${r.y}" stroke="#2B2B2B" stroke-width="1"></line><text x="0" y="${r.y - 3}" fill="#A3A3A3" font-size="10">${r.t}</text>`);

// ================= Progress =================
const prog = { tab: 'lifts', ex: null, bw: '' };

function loggedExercises() {
  const seen = new Map();
  for (const s of [...S.sessions].sort((a, b) => a.date.localeCompare(b.date))) for (const e of s.exercises) seen.set(e.exId, e.name);
  return [...seen].reverse().map(([id, name]) => ({ id, name: exById(id)?.name ?? name }));
}

function liftsPane() {
  const exs = loggedExercises();
  if (!exs.length) return html`<div class="card mut">Log a workout and your top sets and PRs show up here.</div>`;
  if (!exs.some((e) => e.id === prog.ex)) prog.ex = exs[0].id;
  const all = series(S.sessions, prog.ex), pts = all.slice(-10), vals = pts.map((p) => p.v);
  if (!pts.length) return html`<div class="scr">${exs.map((e) => chip(e.name, { a: 'progEx', id: e.id }, e.id === prog.ex))}</div><div class="card mut">No completed sets for this exercise yet.</div>`;
  const unitBw = pts.length && pts[pts.length - 1].w <= 0;
  const lo = Math.max(0, Math.floor(Math.min(...vals) / 5) * 5 - 5), hi = Math.ceil(Math.max(...vals) / 5) * 5 + 5;
  const c = plot(vals, lo, hi), lastPt = c.pts[c.pts.length - 1], last = pts[pts.length - 1];
  const isPr = pts.length > 1 && last.v > Math.max(...vals.slice(0, -1));
  const bestSet = all.reduce((b, p) => (p.v > b.v ? p : b), all[0]);
  const stats = [['Top set', unitBw ? `${last.v} reps` : `${last.w} kg`], [unitBw ? 'Best reps' : 'Est. 1RM', unitBw ? `${bestSet.v}` : `${Math.round(e1rm(bestSet.w, bestSet.r))} kg`], ['Sessions', all.length]];
  const prs = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date)).flatMap((s) => (s.prs || []).map((p) => ({ ...p, date: s.date }))).slice(0, 5);
  return html`<div class="scr">${exs.map((e) => chip(e.name, { a: 'progEx', id: e.id }, e.id === prog.ex))}</div>
    <div class="card stack8"><div class="cap">Top set · last ${pts.length} session${pts.length === 1 ? '' : 's'}</div>
      <div class="row g10 base"><span class="d big">${unitBw ? `${last.v} reps` : `${last.w} kg`}</span>${isPr && html`<span class="tag pr">Personal record</span>`}</div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Top set trend for ${exById(prog.ex)?.name ?? ''}, from ${vals[0]} to ${vals[vals.length - 1]} over ${vals.length} sessions" class="chart">
        ${gridSvg(c.grid)}
        <polyline points="${c.line}" fill="none" stroke="#FF3B3B" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></polyline>
        ${c.pts.map((p, i) => html`<circle cx="${p.x}" cy="${p.y}" r="${i === c.pts.length - 1 ? 6 : 3.5}" fill="${i === c.pts.length - 1 && isPr ? '#F5F5F5' : '#FF3B3B'}"></circle>`)}
        ${isPr && html`<text x="${lastPt.x}" y="${lastPt.y - 12}" text-anchor="end" fill="#F5F5F5" font-size="11" font-weight="700">PR</text>`}
      </svg>
      <div class="grid3 top-line">${stats.map(([k, v]) => html`<div><div class="cap xs">${k}</div><div class="d stat">${v}</div></div>`)}</div></div>
    <div class="cap">Recent personal records</div>
    <div class="stack8">${prs.length === 0 && html`<div class="card mut sm">No PRs yet. A PR is a set that beats everything you logged before it for that exercise.</div>`}
      ${prs.map((p) => html`<div class="card row pad-r"><span class="grow b2">${p.name}</span><span class="d b">${p.w > 0 ? `${p.w} kg × ${p.r}` : `${p.r} reps`}</span><span class="tag pr">PR</span></div>`)}</div>`;
}

function bodyPane() {
  const all = [...S.bodyweight].sort((a, b) => a.date.localeCompare(b.date)), pts = all.slice(-14), vals = pts.map((p) => p.kg);
  const now = all[all.length - 1];
  let chart = html`<div class="mut sm">Log your weight a few times to see the trend line.</div>`, delta = '';
  if (pts.length) {
    const lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5), c = plot(vals, lo, hi), tr = trend(vals);
    const t1 = { x1: c.x(0), y1: c.y(tr.a), x2: c.x(vals.length - 1), y2: c.y(tr.a + tr.b * (vals.length - 1)) };
    const ref = all.find((p) => daysBetween(p.date, now.date) <= 28) ?? now, dl = Math.round((now.kg - ref.kg) * 10) / 10;
    delta = `${dl > 0 ? '+' : dl < 0 ? '−' : ''}${Math.abs(dl)} kg over ${Math.max(1, Math.round(daysBetween(ref.date, now.date) / 7))} weeks`;
    chart = html`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Bodyweight over the last ${pts.length} weigh-ins" class="chart">${gridSvg(c.grid)}
      <polyline points="${c.line}" fill="none" stroke="#A3A3A3" stroke-width="1.5" stroke-linejoin="round"></polyline>
      ${pts.length > 1 && html`<line x1="${t1.x1}" y1="${t1.y1}" x2="${t1.x2}" y2="${t1.y2}" stroke="#FF3B3B" stroke-width="3" stroke-dasharray="7 5" stroke-linecap="round"></line>`}
      ${c.pts.map((p) => html`<circle cx="${p.x}" cy="${p.y}" r="3" fill="#F5F5F5"></circle>`)}</svg>
      <div class="row g16 mut sm"><span class="row g6"><i class="dash"></i>Trend</span><span class="row g6"><i class="dot"></i>Weigh-in</span></div>`;
  }
  return html`<div class="card stack8"><div class="cap">Bodyweight · last ${Math.max(pts.length, 1)} weigh-ins</div>
      <div class="row g10 base"><span class="d big">${now ? `${now.kg} kg` : '– kg'}</span><span class="mut sm">${delta}</span></div>${chart}</div>
    <div class="card stack10"><label class="cap" for="bw">Log today's weight</label>
      <div class="row"><input id="bw" class="fld grow" inputmode="decimal" value="${prog.bw || now?.kg || ''}" data-i="bw"><span class="d mut unit2">kg</span></div>
      <button class="btn"${d({ a: 'bwSave' })}>Save weigh-in</button></div>
    ${all.length > 0 && html`<div class="cap">Recent weigh-ins</div><div class="stack8">${[...all].reverse().slice(0, 6).map((p) => html`<div class="card row pad-r"><span class="grow">${parseISO(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><span class="d b">${p.kg} kg</span>
      <button class="ibtn sm-ibtn"${d({ a: 'bwDel', date: p.date })} aria-label="Delete weigh-in">${ic('x', 'width:18px;height:18px')}</button></div>`)}</div>`}`;
}

function progressView() {
  const seg = (t, l) => html`<button class="sg${prog.tab === t ? ' on' : ''}"${d({ a: 'progTab', t })}>${l}</button>`;
  return html`<div class="scroll"><div class="row between end"><div><div class="cap">Lifts · Body</div><h1 class="h1">Progress</h1></div>
      <a class="ibtn" href="#/history" aria-label="History">${ic('clock')}</a></div>
    <div class="seg2">${seg('lifts', 'Lifts')}${seg('body', 'Bodyweight')}</div>${prog.tab === 'lifts' ? liftsPane() : bodyPane()}</div>`;
}

const progActs = {
  progTab({ t }) { prog.tab = t; },
  progEx({ id }) { prog.ex = id; },
  bwSave() {
    const kg = parseFloat(String(prog.bw || S.bodyweight[S.bodyweight.length - 1]?.kg || '').replace(',', '.'));
    if (!(kg >= 20 && kg <= 400)) { toast('Enter a weight in kg'); return false; }
    const date = isoDate();
    S.bodyweight = S.bodyweight.filter((p) => p.date !== date);
    S.bodyweight.push({ date, kg: Math.round(kg * 10) / 10 });
    prog.bw = '';
    toast('Weigh-in saved');
  },
  bwDel({ date }) { S.bodyweight = S.bodyweight.filter((p) => p.date !== date); }
};

// ================= History =================
function groupLabel(date) {
  const w = mondayOf(date), thisW = mondayOf(isoDate());
  if (w === thisW) return 'This week';
  if (w === addDays(thisW, -7)) return 'Last week';
  return `Week of ${parseISO(w).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}
const setLine = (e) => e.sets.map((s) => (s.w > 0 ? `${s.w}×${s.r}` : `${s.r}${e.unit === 'sec' ? 's' : e.unit === 'm' ? 'm' : ''}`)).join(' · ');

function historyView() {
  const list = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt || 0) - (a.startedAt || 0));
  let lastLabel = '';
  const items = list.map((s) => {
    const label = groupLabel(s.date), head = label !== lastLabel ? html`<div class="cap mt8">${label}</div>` : '';
    lastLabel = label;
    const open = ui.histOpen === s.id, dt = parseISO(s.date);
    const stats = s.kind === 'run' ? `${s.run.km} km · ${fmtDur(s.run.sec)} · ${fmtPace(paceSec(s.run.km, s.run.sec))} /km`
      : `${s.durationMin ?? 0} min · ${s.exercises.reduce((n, e) => n + e.sets.length, 0)} sets`;
    return html`${head}<div class="card pad0"><button class="hr"${d({ a: 'histOpen', id: s.id })} aria-expanded="${String(open)}">
      <span class="w48"><b class="d blk">${dt.toLocaleDateString(undefined, { weekday: 'short' })}</b><span class="mut xs">${dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span></span>
      <span class="grow minw col"><span class="b2">${s.name}</span><span class="mut sm">${stats}</span>${(s.prs || []).map((p) => html`<span class="tag pr">PR · ${p.name} ${p.w > 0 ? `${p.w} kg × ${p.r}` : `${p.r} reps`}</span>`)}</span>
      <span class="tag${s.kind === 'sc' ? ' red' : ''}">${s.kind === 'run' ? 'Run' : s.kind === 'wod' ? 'WOD' : 'S&C'}</span></button>
      ${open && html`<div class="detail">${s.kind === 'run'
        ? html`<div class="row li between"><span>Distance</span><span class="d mut">${s.run.km} km</span></div><div class="row li between"><span>Pace</span><span class="d mut">${fmtPace(paceSec(s.run.km, s.run.sec))} /km</span></div>${s.run.notes && html`<div class="row li between"><span>Notes</span><span class="mut right">${s.run.notes}</span></div>`}`
        : html`${s.wod && html`<div class="mut sm pv">${s.wod.format}${s.result ? ` · Result: ${s.result}` : ''}</div>`}${s.exercises.map((e) => html`<div class="row li between"><span class="b2">${e.name}</span><span class="d mut sm right">${setLine(e)}</span></div>`)}`}
        <button class="link red-t"${d({ a: 'delSession', id: s.id })}>Delete this session</button></div>`}</div>`;
  });
  return html`<div class="scroll gap10"><div class="row">${back('#/progress', 'Back')}<h1 class="d h2 grow">History</h1><span class="mut sm">Tap a session to review</span></div>
    ${list.length === 0 && html`<div class="card mut">No sessions yet. Finish a workout or log a run and it shows up here.</div>`}${items}</div>`;
}

const histActs = {
  histOpen({ id }) { ui.histOpen = ui.histOpen === id ? null : id; },
  delSession({ id }) { if (confirm('Delete this session? This cannot be undone.')) { S.sessions = S.sessions.filter((s) => s.id !== id); ui.histOpen = null; } else return false; }
};

// ================= More =================
function backupText() {
  if (!S.lastBackup) return { t: 'Never backed up', late: S.sessions.length > 0 };
  const n = daysBetween(S.lastBackup.slice(0, 10), isoDate());
  return { t: n <= 0 ? 'Last backup: today' : `Last backup: ${n} day${n === 1 ? '' : 's'} ago`, late: n > 14 };
}

function moreView() {
  const b = backupText();
  const sw = (k, label, sub) => html`<div class="lr"><div class="grow"><div class="b3">${label}</div>${sub && html`<div class="mut sm">${sub}</div>`}</div>
    <button class="sw${S.settings[k] ? ' on' : ''}" role="switch" aria-checked="${String(!!S.settings[k])}" aria-label="${label}"${d({ a: 'toggle', k })}></button></div>`;
  const link = (href, label, n) => html`<a class="lr" href="${href}"><span class="grow b3">${label}</span>${n !== undefined && html`<span class="mut">${n}</span>`}${ic('chevR', 'width:20px;height:20px;color:var(--mut)')}</a>`;
  return html`<div class="scroll"><div><div class="cap">Everything stays on this iPhone</div><h1 class="h1">More</h1></div>
    <div class="card stack10 raised"><div class="row between"><div class="cap">Backup</div>${b.late && html`<span class="tag pr">Overdue</span>`}</div>
      <div class="d h3">${b.t}</div><div class="mut sm2">There is no cloud copy. Export a file now and then and keep it somewhere safe (Files, iCloud Drive, email).</div>
      <div class="grid2"><button class="btn sm-btn"${d({ a: 'export' })}>${ic('down', 'width:20px;height:20px')}Export</button>
        <label class="btn alt sm-btn pointer">${ic('up', 'width:20px;height:20px')}Import<input class="vh" type="file" accept=".json,application/json" data-c="import" aria-label="Import backup file"></label></div></div>
    <div class="grp">${link('#/exercises', 'Exercise library', S.exercises.length)}${link('#/history', 'Session history', S.sessions.length)}${link('#/library', 'WODs and programs')}</div>
    <div class="grp"><div class="lr"><span class="grow b3">Default rest timer</span>${stepper(fmtDur(S.settings.rest), { a: 'restSet', n: -15 }, { a: 'restSet', n: 15 }, 'rest timer')}</div>
      ${sw('sound', 'Sound', 'Beeps for rest and intervals. An iPhone on silent may mute them')}${sw('vibrate', 'Vibration', 'Only where the phone supports it')}${sw('wake', 'Keep screen on in workouts', '')}</div>
    <button class="link red-t"${d({ a: 'erase' })}>Erase all data on this phone</button>
    <div class="mut sm center">Not installed yet? In Safari tap Share, then Add to Home Screen.</div></div>`;
}

const moreActs = {
  restSet({ n }) { S.settings.rest = Math.min(300, Math.max(30, S.settings.rest + Number(n))); },
  erase() {
    if (!confirm('Erase everything: sessions, plan, exercises and settings? Export a backup first if unsure.')) return false;
    if (!confirm('This cannot be undone. Erase all data?')) return false;
    replaceAll(defaults());
    toast('All data erased');
    return go('#/today');
  },
  async export() {
    const { active, override, ...rest } = S;
    const stamp = new Date();
    const json = JSON.stringify({ ...rest, active: null, override: null, exportedAt: stamp.toISOString() }, null, 1);
    const file = new File([json], `sc-log-backup-${isoDate(stamp)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'S&C Log backup' }); } catch (e) { if (e.name === 'AbortError') return false; throw e; }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = file.name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    S.lastBackup = stamp.toISOString();
    save();
    toast('Backup exported');
    hooks.rerender();
  }
};

const moreInputs = {
  bw(el) { prog.bw = el.value; },
  async import(el) {
    const f = el.files[0];
    el.value = '';
    if (!f) return;
    let o;
    try { o = JSON.parse(await f.text()); } catch { toast('That file is not valid JSON'); return; }
    const err = validateImport(o);
    if (err) { toast(err); return; }
    if (!confirm(`Replace ALL data on this phone with this backup (${o.sessions.length} sessions)? This cannot be undone.`)) return;
    replaceAll(o);
    toast('Backup restored');
    location.hash = '#/today';
    hooks.rerender();
  }
};

export const routes = {
  progress: { tab: 'progress', render: progressView },
  history: { tab: 'progress', render: historyView },
  more: { tab: 'more', render: moreView }
};
export const acts = { ...progActs, ...histActs, ...moreActs };
export const inputs = moreInputs;
