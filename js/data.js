// Bundled content. Everything the app suggests comes from here and from logic.js: no server, no AI call.

export const CATEGORIES = ['strength', 'power', 'conditioning', 'mobility'];
export const GEAR = ['Barbell', 'Kettlebell', 'Dumbbells', 'Med ball', 'Pull-up bar', 'Box', 'Rope'];
export const RUN_TYPES = ['Easy run', 'Tempo', 'Intervals', 'Hill sprints', 'Conditioning'];

// eq: equipment needed (empty = bodyweight). unit: reps | sec | m. bw: weight means added load. dr: default reps.
const E = (id, name, category, o = {}) => ({ id, name, category, eq: [], unit: 'reps', bw: false, core: false, dr: 10, notes: '', ...o });

export const EXERCISES = [
  E('squat', 'Back Squat', 'strength', { eq: ['Barbell'], dr: 5 }),
  E('deadlift', 'Deadlift', 'strength', { eq: ['Barbell'], dr: 5 }),
  E('bench', 'Bench Press', 'strength', { eq: ['Barbell'], dr: 5 }),
  E('ohp', 'Overhead Press', 'strength', { eq: ['Barbell'], dr: 5 }),
  E('rdl', 'Romanian Deadlift', 'strength', { eq: ['Barbell'], dr: 8 }),
  E('row', 'Barbell Row', 'strength', { eq: ['Barbell'], dr: 8 }),
  E('dbpress', 'Dumbbell Press', 'strength', { eq: ['Dumbbells'], dr: 8 }),
  E('pullup', 'Pull-ups', 'strength', { eq: ['Pull-up bar'], bw: true, dr: 6, notes: 'Weight is added load. Leave 0 for bodyweight.' }),
  E('pushup', 'Push-ups', 'strength', { bw: true, dr: 15 }),
  E('airsq', 'Air Squats', 'strength', { bw: true, dr: 20 }),
  E('lunge', 'Walking Lunges', 'strength', { bw: true, dr: 12 }),
  E('plank', 'Plank', 'strength', { bw: true, core: true, unit: 'sec', dr: 45 }),
  E('situp', 'Sit-ups', 'strength', { bw: true, core: true, dr: 20 }),
  E('hkr', 'Hanging Knee Raises', 'strength', { eq: ['Pull-up bar'], bw: true, core: true, dr: 12 }),
  E('clean', 'Power Clean', 'power', { eq: ['Barbell'], dr: 3 }),
  E('pushpress', 'Push Press', 'power', { eq: ['Barbell'], dr: 5 }),
  E('mbthrow', 'Med-ball Throws', 'power', { eq: ['Med ball'], dr: 6 }),
  E('mbslam', 'Med-ball Slams', 'power', { eq: ['Med ball'], dr: 10 }),
  E('boxjump', 'Box Jumps', 'power', { eq: ['Box'], dr: 5 }),
  E('jumpsq', 'Jump Squats', 'power', { bw: true, dr: 10 }),
  E('kbsnatch', 'Kettlebell Snatch', 'power', { eq: ['Kettlebell'], dr: 8 }),
  E('kbs', 'Kettlebell Swings', 'conditioning', { eq: ['Kettlebell'], dr: 15 }),
  E('burpee', 'Burpees', 'conditioning', { bw: true, dr: 10 }),
  E('mc', 'Mountain Climbers', 'conditioning', { bw: true, unit: 'sec', dr: 30 }),
  E('sprint', 'Sprints', 'conditioning', { bw: true, unit: 'm', dr: 100 }),
  E('rope', 'Jump Rope', 'conditioning', { eq: ['Rope'], unit: 'sec', dr: 60 }),
  E('shadow', 'Shadow Boxing', 'conditioning', { bw: true, unit: 'sec', dr: 60 }),
  E('thruster', 'Thrusters', 'conditioning', { eq: ['Barbell'], dr: 10 }),
  E('dbthruster', 'Dumbbell Thrusters', 'conditioning', { eq: ['Dumbbells'], dr: 10 }),
  E('carry', 'Farmer Carry', 'conditioning', { eq: ['Kettlebell'], unit: 'm', dr: 40 }),
  E('hip9090', '90/90 Hip Switch', 'mobility', { bw: true, unit: 'sec', dr: 60 }),
  E('wgs', "World's Greatest Stretch", 'mobility', { bw: true, dr: 5 }),
  E('tspine', 'Thoracic Rotations', 'mobility', { bw: true, dr: 10 })
];

// reps may be a number (same every set) or an array (one entry per set, e.g. a 21-15-9 ladder).
const x = (exId, sets, reps) => ({ exId, sets, reps });
const wod = (id, name, format, focus, minutes, eq, desc, exercises) => ({ id, name, format, focus, minutes, eq, desc, exercises });

export const WODS = [
  wod('ladder', 'Ladder 21-15-9', 'For time', 'mixed', 12, ['Barbell', 'Pull-up bar'],
    'Do 21, 15 then 9 reps of each movement, in order. Log your time in Result.',
    [x('thruster', 3, [21, 15, 9]), x('pullup', 3, [21, 15, 9])]),
  wod('swing-slam', 'Swing & Slam', 'AMRAP 12', 'conditioning', 12, ['Kettlebell', 'Med ball'],
    'As many rounds as you can in 12 minutes. Log total rounds in Result.',
    [x('kbs', 1, 15), x('mbslam', 1, 10), x('burpee', 1, 5)]),
  wod('power-wave', 'Power Wave', 'EMOM 16', 'power', 16, ['Barbell', 'Box', 'Med ball'],
    'Every minute: minute 1 clean, minute 2 box jumps, minute 3 throws. Repeat. Keep the clean light and fast.',
    [x('clean', 5, 3), x('boxjump', 5, 5), x('mbthrow', 5, 6)]),
  wod('round-robin', 'Round Robin', 'Circuit 5 rounds', 'conditioning', 25, [],
    'Five rounds, each about 3 minutes. Rest 1 minute between rounds. Works as a boxing-round simulator.',
    [x('shadow', 5, 60), x('burpee', 5, 10), x('mc', 5, 30)]),
  wod('heavy-triples', 'Heavy Triples', 'Strength 5 × 3', 'strength', 35, ['Barbell'],
    'Five sets of three on each lift. Rest 2 to 3 minutes. Stay 1 to 2 reps short of failure.',
    [x('squat', 5, 3), x('ohp', 5, 3), x('row', 5, 3)]),
  wod('camp-finisher', 'Fight Camp Finisher', '5 rounds for time', 'mixed', 20, ['Kettlebell'],
    'Five rounds as fast as you can. Sprints can be a shuttle or a short hill.',
    [x('sprint', 5, 100), x('pushup', 5, 15), x('kbs', 5, 15)]),
  wod('kb-complex', 'Kettlebell Complex', 'AMRAP 15', 'conditioning', 15, ['Kettlebell'],
    'As many rounds as you can in 15 minutes. Log total rounds in Result.',
    [x('kbs', 1, 10), x('carry', 1, 40), x('burpee', 1, 6)]),
  wod('tabata-core', 'Tabata Core', 'Tabata 3 × 4 min', 'conditioning', 14, [],
    'Each movement: 20 seconds on, 10 seconds off, 8 rounds. One minute rest between movements.',
    [x('mc', 8, 20), x('situp', 8, 15), x('jumpsq', 8, 10)]),
  wod('pull-press', 'Pull & Press', '5 rounds for time', 'mixed', 18, ['Pull-up bar'],
    'Five rounds as fast as you can. Break sets early rather than late.',
    [x('pullup', 5, 5), x('pushup', 5, 10), x('airsq', 5, 15)]),
  wod('sprint-ladder', 'Sprint Ladder', 'Intervals', 'conditioning', 15, [],
    'Sprint 50, 100, 150, 200 m then back down. Walk back for recovery.',
    [x('sprint', 7, [50, 100, 150, 200, 150, 100, 50])]),
  wod('mb-circuit', 'Med-ball Fight Circuit', '4 rounds', 'power', 20, ['Med ball'],
    'Four rounds, every rep explosive. Rest 90 seconds between rounds.',
    [x('mbslam', 4, 10), x('mbthrow', 4, 8), x('jumpsq', 4, 10)]),
  wod('barbell-cycle', 'Barbell Cycle', 'EMOM 12', 'power', 12, ['Barbell'],
    'Odd minutes: 3 power cleans. Even minutes: 5 push press. Light weight, fast bar.',
    [x('clean', 6, 3), x('pushpress', 6, 5)]),
  wod('db-mixer', 'Dumbbell Mixer', '4 rounds for time', 'mixed', 25, ['Dumbbells'],
    'Four rounds as fast as you can with good form.',
    [x('dbthruster', 4, 10), x('lunge', 4, 12), x('dbpress', 4, 8), x('pushup', 4, 10)])
];

const day = (type, name, exercises = [], extra = {}) => ({ type, name, exercises, ...extra });
const run = (name, type, km) => day('run', name, [], { run: { type, km } });
const skill = (name) => day('skill', name);
const rest = () => day('rest', 'Rest day');
const wk = (label, rpe, setsAdj = 0) => ({ label, rpe, setsAdj });

export const PROGRAMS = [
  {
    id: 'strength-base', name: 'Strength Base Block', weeks: 8, meta: '8 weeks · 3 S&C days',
    desc: 'Linear progression on the main lifts: weight goes up 2.5 kg when you hit every rep. Deload in week 8.',
    scheme: [wk('Base', 7), wk('Base', 7), wk('Build', 8), wk('Build', 8), wk('Build', 8), wk('Peak', 9), wk('Peak', 9), wk('Deload', 6, -1)],
    days: [
      day('sc', 'Upper A', [x('bench', 4, 5), x('row', 4, 8), x('ohp', 3, 6), x('pullup', 3, 6), x('plank', 3, 45)]),
      skill('Boxing / wrestling skill work'),
      day('sc', 'Lower A — Strength', [x('squat', 4, 5), x('rdl', 3, 8), x('lunge', 3, 10), x('kbs', 4, 15), x('plank', 3, 45)]),
      skill('Boxing / wrestling skill work'),
      day('sc', 'Power + Pull', [x('deadlift', 3, 5), x('clean', 5, 3), x('pullup', 3, 8), x('mbthrow', 4, 6), x('hkr', 3, 12)]),
      run('Easy run', 'Easy run', 5),
      rest()
    ]
  },
  {
    id: 'fight-camp', name: 'Fight-Camp Conditioning', weeks: 6, meta: '6 weeks · 4 S&C days',
    desc: 'Round-based conditioning builds toward fight pace. Strength is held, power stays sharp, last week tapers.',
    scheme: [wk('Build', 7), wk('Build', 8), wk('Peak', 8), wk('Peak', 9), wk('Peak', 9), wk('Taper', 6, -1)],
    days: [
      day('sc', 'Strength + Core', [x('squat', 3, 5), x('bench', 3, 5), x('row', 3, 8), x('plank', 3, 60)]),
      skill('Sparring / pads'),
      day('sc', 'Conditioning Rounds', [x('kbs', 4, 15), x('burpee', 4, 10), x('mbslam', 4, 10), x('shadow', 4, 60)]),
      skill('Technical skill work'),
      day('sc', 'Power Circuit', [x('clean', 4, 3), x('boxjump', 4, 5), x('mbthrow', 4, 6), x('jumpsq', 3, 10)]),
      run('Interval run', 'Intervals', 5),
      rest()
    ]
  },
  {
    id: 'run-strength', name: 'Run + Strength Hybrid', weeks: 8, meta: '8 weeks · 2 S&C days + 3 runs',
    desc: 'Mileage climbs about 10% a week while two strength days keep your lifts where they are. Deload in week 8.',
    scheme: [wk('Base', 7), wk('Base', 7), wk('Build', 8), wk('Build', 8), wk('Build', 8), wk('Peak', 8), wk('Peak', 9), wk('Deload', 6, -1)],
    days: [
      day('sc', 'Lower + Core', [x('squat', 3, 5), x('rdl', 3, 8), x('lunge', 3, 10), x('plank', 3, 45)]),
      run('Intervals', 'Intervals', 6),
      skill('Skill work or rest'),
      day('sc', 'Upper + Pull', [x('bench', 3, 5), x('ohp', 3, 6), x('pullup', 3, 6), x('row', 3, 8)]),
      run('Tempo run', 'Tempo', 7),
      run('Long run', 'Easy run', 12),
      rest()
    ]
  }
];
