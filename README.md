# S&C Log

Offline strength & conditioning log for one athlete (boxing, wrestling, running). A PWA: it installs to the iPhone home screen, works offline, keeps all data on the device. No login, no server, no build step.

## Run it

```
npm start        # python -m http.server 8080  ->  http://localhost:8080
npm test         # unit tests for js/logic.js
```

## Put it on your iPhone

An iPhone only installs a PWA and runs it offline when it is served over **HTTPS** (`localhost` counts for a computer, not for a phone). Any static host works: GitHub Pages, Netlify Drop, Cloudflare Pages. Upload this folder as-is.

1. Open the HTTPS address in **Safari** on the iPhone.
2. Share → **Add to Home Screen**.
3. Open it from the home-screen icon once while online. After that it opens offline.

Things to know on iOS:
- The installed app has its **own storage**, separate from Safari. Log from the installed app only. Data entered in the Safari tab will not appear in it.
- Export a backup now and then (More → Export). iOS can clear storage for sites left unused; installed apps are far less exposed, but there is no cloud copy.
- The ring/silent switch can mute Web Audio beeps. The timer screen flips colour too, so it still works silent.
- `navigator.vibrate` is not available in iOS Safari as far as I know, so vibration is a no-op there. Keep-screen-on uses the Wake Lock API (iOS 16.4+).

## Changing the app

The service worker caches every file. **When you change any file, bump `CACHE` in `sw.js`** (`sc-log-v1` → `sc-log-v2`), otherwise installed copies keep the old files. If you add a file, add it to `FILES` in `sw.js` too.

## Files

| File | Job |
|---|---|
| `index.html`, `styles.css` | shell and design (black / dark gray / `#8B0000`) |
| `js/app.js` | hash router, one click/input delegate, tab bar, bottom sheet |
| `js/store.js` | the single JSON blob in `localStorage` (`sc-log-v1`), import/replace |
| `js/logic.js` | pure functions: dates, pace, e1RM, PRs, trend, program week, set prefill, WOD generator, import validator |
| `js/data.js` | seed exercises, 13 WODs, 3 programs |
| `js/ui.js` | escaped `html` templates, icons, toast, sheet state, beeps, wake lock |
| `js/train.js` | Today, Workout, Log run, Interval timer |
| `js/plan.js` | Week plan, Day editor, Library, WOD generator, Exercises, pickers |
| `js/review.js` | Progress, History, More (backup, settings) |
| `test/logic.test.js` | tests for `logic.js` and the bundled data |

Every `${value}` inside an `html` template is HTML-escaped unless it is already `html` output. Keep it that way: exercise names, notes and imported backups all reach the page.

## Data (`localStorage["sc-log-v1"]`, also the export format)

```
v: 1
exercises: [{ id, name, category: strength|power|conditioning|mobility, eq: [equipment], unit: reps|sec|m, bw, core, dr, notes, custom? }]
program:   { name, startDate: "yyyy-mm-dd" (a Monday), scheme: [{ label, rpe, setsAdj }], days: [7 x day], sourceId }
  day:     { type: sc|run|skill|rest, name, exercises: [{ exId, sets, reps }], run?: { type, km } }     // days[0] = Monday
sessions:  [{ id, date, startedAt, endedAt, durationMin, kind: sc|wod|run, name,
              exercises: [{ exId, name, unit, bw, sets: [{ w, r, rpe }] }], wod?, result, run?: { type, km, sec, notes }, prs: [{ exId, name, w, r }] }]
saved:     [{ id, kind: wod|template, name, tpl }]          // tpl = { name, kind, wod?, exercises: [{ exId, sets, reps | [reps per set] }] }
bodyweight:[{ date, kg }]
settings:  { rest, sound, vibrate, wake, timer: { work, rest, rounds } }
active:    workout in progress (saved on every tap), override: WOD/template loaded as today's session, lastBackup
```

Rules worth knowing:
- Weight is always kg. Weekdays start Monday.
- A **PR** is a set whose estimated 1RM (Epley) beats every earlier set of that exercise; bodyweight sets compare reps. The first session of an exercise is a baseline, not a PR.
- Suggested weight = last session's top weight, +2.5 kg when every set hit its target reps (not on deload weeks, not for WODs).
- Programs carry a per-week `scheme` (label, target RPE, set adjustment). The block loops after its last week.
- If stored data cannot be parsed, the raw text is kept under `sc-log-v1-corrupt-<time>` and the app starts fresh instead of overwriting it.
