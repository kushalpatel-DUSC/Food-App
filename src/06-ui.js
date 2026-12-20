/* ===== Keel UI: views, sheets, actions ===== */

const TABS = ['today', 'week', 'meals', 'shop', 'trends', 'setup'];
const defaultWeek = () => { const t = todayISO(); return dowOf(t) >= 5 ? addDays(mondayOf(t), 7) : mondayOf(t); };
const ui = {
  tab: 'today', date: todayISO(), follow: true, week: defaultWeek(),
  filt: { type: 'all', gap: false, quick: false, nocook: false, hip: false, kid: false, sort: 'ppc' },
  range: 56,
};
let sheet = null;
const $ = (sel, el) => (el || document).querySelector(sel);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (d, w) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2.5) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const ICON = { check: svg('M5 12.5l4.5 4.5L19 7', 3), left: svg('M15 5l-7 7 7 7'), right: svg('M9 5l7 7-7 7'), close: svg('M6 6l12 12M18 6L6 18') };
const weekDates = (mon) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i));
const rangeLabel = (days) => (days.length === 1 ? DOW[dowOf(days[0])] : DOW[dowOf(days[0])] + ' to ' + DOW[dowOf(days[days.length - 1])]);

// ---------- plans ----------
const genCache = new Map();
function genFor(mon) {
  const seed = (state.weeks[mon] || {}).seed || 0;
  const key = mon + '|' + seed;
  let g = genCache.get(key);
  if (!g) { g = genWeek(mon, state.S, seed); genCache.set(key, g); }
  return g;
}
// A day's plan: what the person saved, or the suggested draft for that week until they change something.
function planOf(date) {
  const d = state.days[date];
  if (d && d.plan) return d.plan;
  const draft = genFor(mondayOf(date)).days[date];
  if (!d || typeof d.tr !== 'boolean' || d.tr === state.S.trainDays.includes(dowOf(date))) return draft;
  // the day type was switched but nothing else saved: fit the draft's snacks to the new target
  const key = 'tr|' + date + '|' + d.tr + '|' + ((state.weeks[mondayOf(date)] || {}).seed || 0);
  let p = genCache.get(key);
  if (!p) { const T = targetsOf(state.S); p = refitSnacks(clone(draft), d.tr ? T.train : T.rest, d.tr, state.S, T); genCache.set(key, p); }
  return p;
}
function withPlan(date, fn) {
  return editDay(date, (d) => { if (!d.plan) d.plan = clone(planOf(date)); fn(d.plan, d); });
}
function dayView(date) {
  const day = state.days[date] || {};
  const plan = planOf(date);
  const T = targetsOf(state.S);
  const training = isTraining(date, day, state.S);
  const target = training ? T.train : T.rest;
  const tot = dayTotals(plan, day.extra, state.S);
  return { day, plan, T, training, target, tot, status: dayStatus(tot, target, T.protein) };
}
function batchAt(date) {
  const dates = [];
  for (let i = -4; i <= 4; i++) dates.push(addDays(date, i));
  return lunchBatches(dates, planOf).find((b) => b.days.includes(date)) || null;
}
function metaLine(m) {
  const bits = [m.time + ' min'];
  if (hasTag(m, 'smoothie')) bits.push('smoothie');
  if (hasTag(m, 'ahead')) bits.push('make the night before');
  if (m.type === 'l') bits.push(m.keeps > 1 ? 'keeps ' + m.keeps + ' days' : 'pack that morning');
  if (hasTag(m, 'nocook') && !hasTag(m, 'smoothie') && !hasTag(m, 'ahead')) bits.push('no cooking');
  if (hasTag(m, 'pre')) bits.push('before training');
  if (hasTag(m, 'post')) bits.push('after training');
  if (hasTag(m, 'gf')) bits.push('gluten-free · soy-free · low fructose');
  if (hasTag(m, 'kid')) bits.push('kid-friendly');
  return bits.join(' · ');
}
function guard() {
  if (canEdit()) return true;
  toast(state.readonly ? 'This view can’t save changes' : 'Still loading your log');
  return false;
}

function installHint() {
  if (!window.KEEL_SITE || !(navigator.maxTouchPoints > 0)) return false;
  const installed = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (installed) return false;
  try { return localStorage.getItem('keel:install-hint') !== 'off'; } catch (e) { return true; }
}

// ---------- today ----------
function viewToday() {
  const date = ui.date, today = todayISO(), S = state.S;
  const v = dayView(date);
  const diff = daysBetween(today, date);
  const rel = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : DOW_LONG[dowOf(date)];
  const left = v.target - v.tot.ek;
  const pleft = v.T.protein - v.tot.ep;
  let h = '<div class="daybar"><button class="icon-btn" data-act="day" data-n="-1" aria-label="Previous day">' + ICON.left + '</button>'
    + '<h1>' + rel + '<small>' + DOW_LONG[dowOf(date)] + ', ' + shortDate(date)
    + (diff !== 0 ? ' · <button class="link" data-act="day-today">Back to today</button>' : '') + '</small></h1>'
    + '<button class="icon-btn" data-act="day" data-n="1" aria-label="Next day">' + ICON.right + '</button></div>';

  if (installHint()) h += '<div class="note info"><span style="flex:1;min-width:200px"><b>Put Keel on your Home Screen first.</b> Tap Share, then Add to Home Screen. The Home Screen app keeps its own log, so start logging there.</span><button class="btn sm quiet" data-act="hide-install">Got it</button></div>';
  if (state.offerImport) h += '<div class="note info">You have a log saved in this browser only.<button class="btn sm primary push" data-act="import-local">Move it to my account</button></div>';
  if (S.example) h += '<div class="note">Targets below use example numbers (age ' + S.age + ', ' + S.weight + ' lb).<a class="btn sm primary push" href="#setup">Set yours</a></div>';

  // hero: the load line
  const max = Math.max(v.target, v.tot.k, 1);
  const segs = planRows(v.plan, S).map((r) => ({ k: r.info.k, done: !!r.item.done, name: r.info.name }))
    .concat((v.day.extra || []).map((x) => ({ k: x.k || 0, done: true, name: x.n })));
  let cum = 0, segHtml = '';
  for (const s of segs) {
    if (s.k <= 0) continue;
    const over = cum >= v.target; cum += s.k;
    segHtml += '<i class="ll-seg ' + (s.done ? 'done' : 'plan') + (over ? ' overflow' : '') + '" style="width:' + (s.k / max * 100).toFixed(2) + '%" title="' + esc(s.name) + ': ' + fmtInt(s.k) + ' kcal"></i>';
  }
  const step = max > 3600 ? 1000 : 500;
  let ruler = '';
  for (let x = 0; x <= max; x += step) {
    const pct = x / max * 100;
    ruler += '<i style="left:' + pct.toFixed(2) + '%"></i><b class="' + (x === 0 ? 'first' : '') + '" style="left:' + pct.toFixed(2) + '%' + (pct > 92 ? ';transform:translateX(-100%)' : '') + '">' + (x === 0 ? '0' : fmtInt(x)) + '</b>';
  }
  const hero = '<section class="hero" aria-label="Calories and protein">'
    + '<div class="hero-top"><span class="eyebrow">' + (v.training ? 'Training day' : 'Rest day') + ' · target ' + fmtInt(v.target) + ' kcal · ' + v.T.protein + ' g protein</span>'
    + '<span class="seg2" role="group" aria-label="Day type"><button data-act="train" data-v="1" data-date="' + date + '" aria-pressed="' + v.training + '">Training</button><button data-act="train" data-v="0" data-date="' + date + '" aria-pressed="' + !v.training + '">Rest</button></span></div>'
    + '<div class="hero-nums"><div><div class="big' + (left < 0 ? ' neg' : '') + '">' + fmtInt(Math.abs(left)) + '</div><span>' + (left < 0 ? 'calories over target' : 'calories left') + '</span></div>'
    + '<div><div class="mid">' + (pleft > 0 ? pleft : 0) + ' g</div><span>' + (pleft > 0 ? 'protein to go' : 'protein target met') + '</span></div></div>'
    + '<div class="loadline"><div class="ll-track" role="img" aria-label="Eaten ' + fmtInt(v.tot.ek) + ' of ' + fmtInt(v.target) + ' calories. ' + fmtInt(v.tot.k) + ' planned.">' + segHtml
    + (v.tot.k > v.target ? '<i class="ll-target" style="left:' + (v.target / max * 100).toFixed(2) + '%"></i>' : '') + '</div><div class="ll-ruler" aria-hidden="true">' + ruler + '</div></div>'
    + '<div class="legend"><span><i class="k-done"></i>Eaten ' + fmtInt(v.tot.ek) + '</span><span><i class="k-plan"></i>Still planned ' + fmtInt(v.tot.k - v.tot.ek) + '</span><span class="pill ' + v.status.key + '">' + v.status.text + '</span></div>'
    + '</section>';

  // meals
  let rows = '';
  for (const r of planRows(v.plan, S)) {
    const done = !!r.item.done, info = r.info;
    const ds = 'data-date="' + date + '" data-slot="' + r.slot + '" data-idx="' + r.idx + '"';
    const tick = '<button class="tick" data-act="eat" ' + ds + ' aria-pressed="' + done + '" aria-label="Mark ' + esc(info.name) + ' eaten"><i>' + ICON.check + '</i></button>';
    if (info.home) {
      const budget = Math.max(0, v.target - (v.tot.k - info.k));
      rows += '<div class="mrow' + (done ? ' done' : '') + '">' + tick
        + '<button class="what" data-act="pick" ' + ds + '><em>Dinner</em><b>Home dinner</b><small>Not your night to cook. Room for about ' + fmtInt(budget) + ' kcal</small></button>'
        + '<div class="kp"><b>' + fmtInt(info.k) + '</b><small>est. · ' + info.p + ' g protein</small></div>'
        + '<div class="sub">' + ['light', 'typical', 'hearty'].map((l) => '<button class="chip" data-act="home" data-lvl="' + l + '" data-date="' + date + '" aria-pressed="' + (info.lvl === l) + '">' + HOME_LEVELS[l][2] + ' plate</button>').join('') + '</div></div>';
    } else {
      const label = (r.slot === 's' ? 'Snack' : TYPE_NAME[r.slot]) + (info.s && info.s !== 1 ? ' · ' + fmtQty(info.s) + ' × portion' : '');
      rows += '<div class="mrow' + (done ? ' done' : '') + '">' + tick
        + '<button class="what" data-act="open" ' + ds + '><em>' + label + '</em><b>' + esc(info.name) + '</b><small>' + (info.meal ? metaLine(info.meal) : '') + '</small></button>'
        + '<div class="kp"><b>' + fmtInt(info.k) + '</b><small>' + info.p + ' g protein</small></div></div>';
    }
  }
  (v.day.extra || []).forEach((x, i) => {
    rows += '<div class="mrow done"><button class="tick" data-act="del-extra" data-date="' + date + '" data-i="' + i + '" aria-label="Remove ' + esc(x.n) + '"><i style="border-style:dashed;color:var(--ink-2)">×</i></button>'
      + '<div class="what"><em>Added</em><b>' + esc(x.n) + '</b></div><div class="kp"><b>' + fmtInt(x.k || 0) + '</b><small>' + (x.p || 0) + ' g protein</small></div></div>';
  });
  const meals = '<section class="card"><h2>Meals <small>Tick what you eat. Tap a meal for the recipe or to swap it.</small></h2><div class="rows">' + rows + '</div>'
    + '<div class="rowbtns"><button class="btn sm quiet" data-act="pick" data-date="' + date + '" data-slot="s" data-idx="-1">+ Snack</button>'
    + '<button class="btn sm quiet" data-act="quick" data-date="' + date + '">+ Something else</button></div>' + suggestHtml(date, v) + '</section>';

  // tonight
  const tasks = prepTasks(date);
  const tonight = tasks.length ? '<section class="card"><h2>' + (diff === 0 ? 'Tonight' : 'That evening') + ' <small>Small jobs that make tomorrow easy</small></h2><ul class="todo">' + tasks.map((t) => '<li><span>' + t + '</span></li>').join('') + '</ul></section>' : '';

  const cols = '<div class="cols"><div>' + hero + meals + '</div><div>' + tonight + habitsHtml(date, v.day) + weighHtml(date, v.day) + '</div></div>';
  return h + cols;
}

function suggestHtml(date, v) {
  const gapK = v.target - v.tot.k, gapP = v.T.protein - v.tot.p;
  const inPlan = new Set((v.plan.sn || []).map((x) => x.id));
  const row = (m, act, verb) => '<button class="sug" data-act="' + act + '" data-date="' + date + '" data-id="' + m.id + '"><span><b>' + esc(m.name) + '</b><small>' + m.k + ' kcal · ' + m.p + ' g protein</small></span><i>' + verb + '</i></button>';
  if (gapK > 120) {
    const c = mealsOf('s').filter((m) => !inPlan.has(m.id) && m.k <= gapK + 60)
      .sort((a, b) => (gapP > 10 ? b.p - a.p : Math.abs(gapK - a.k) - Math.abs(gapK - b.k))).slice(0, 3);
    if (!c.length) return '';
    return '<div class="suggest"><p><b>Room for ' + fmtInt(gapK) + ' more calories' + (gapP > 10 ? ' and ' + gapP + ' g protein' : '') + '.</b> These fit:</p>' + c.map((m) => row(m, 'sug-add', 'Add')).join('') + '</div>';
  }
  if (gapK < -150) {
    let opts = '';
    const d = v.plan.d;
    if (d && d.id === 'home' && d.lvl !== 'light' && !d.done) opts += '<button class="sug" data-act="home" data-lvl="light" data-date="' + date + '"><span><b>Make dinner a light plate</b><small>Saves about ' + fmtInt(itemInfo(d, state.S).k - Math.round(state.S.homeK * 0.7)) + ' kcal</small></span><i>Do it</i></button>';
    const loose = (v.plan.sn || []).map((x, i) => ({ x, i, m: MEALS[x.id] })).filter((o) => !o.x.done && o.m).sort((a, b) => a.m.p - b.m.p)[0];
    if (loose) opts += '<button class="sug" data-act="rm-snack" data-date="' + date + '" data-idx="' + loose.i + '"><span><b>Skip ' + esc(loose.m.name.toLowerCase()) + '</b><small>Saves ' + loose.m.k + ' kcal</small></span><i>Remove</i></button>';
    return '<div class="suggest"><p><b>The plan runs ' + fmtInt(-gapK) + ' calories over.</b>' + (opts ? ' Easy trims:' : ' A smaller portion at dinner covers it.') + '</p>' + opts + '</div>';
  }
  if (gapP > 15) {
    const weakest = (v.plan.sn || []).map((x, i) => ({ x, i, m: MEALS[x.id] })).filter((o) => !o.x.done && o.m).sort((a, b) => a.m.p - b.m.p)[0];
    const c = mealsOf('s').filter((m) => !inPlan.has(m.id) && m.p >= 18 && (!weakest || Math.abs(m.k - weakest.m.k) <= 90)).sort((a, b) => b.p - a.p).slice(0, 3);
    if (!c.length) return '';
    return '<div class="suggest"><p><b>Calories fit, protein is ' + gapP + ' g short.</b> ' + (weakest ? 'Swap ' + esc(weakest.m.name.toLowerCase()) + ' for one of these:' : 'Add one of these:') + '</p>'
      + c.map((m) => '<button class="sug" data-act="' + (weakest ? 'sug-swap' : 'sug-add') + '" data-date="' + date + '" data-id="' + m.id + '" data-idx="' + (weakest ? weakest.i : -1) + '"><span><b>' + esc(m.name) + '</b><small>' + m.k + ' kcal · ' + m.p + ' g protein</small></span><i>' + (weakest ? 'Swap' : 'Add') + '</i></button>').join('') + '</div>';
  }
  return '';
}

function prepTasks(date) {
  const S = state.S, out = [];
  const tomorrow = addDays(date, 1);
  const dates = [];
  for (let i = -3; i <= 6; i++) dates.push(addDays(date, i));
  const b = lunchBatches(dates, planOf).find((x) => x.days[0] === tomorrow);
  if (b) {
    const m = MEALS[b.id];
    const packed = b.days.some((x) => S.lunchDays.includes(dowOf(x)));
    const link = ' <button class="link" data-act="batch" data-id="' + m.id + '" data-n="' + b.days.length + '" data-s="' + (b.portions / b.days.length) + '">' + (b.days.length > 1 ? 'Batch recipe' : 'Recipe') + '</button>';
    if (b.days.length > 1) out.push('<b>Cook ' + b.days.length + ' lunches:</b> ' + esc(m.name) + ', for ' + rangeLabel(b.days) + '.' + link);
    else if (packed && hasTag(m, 'assemble')) out.push('<b>Tomorrow’s lunch</b> takes ' + m.time + ' minutes to pack in the morning: ' + esc(m.name.toLowerCase()) + '.');
    else if (packed) out.push('<b>Make tomorrow’s lunch:</b> ' + esc(m.name) + '.' + link);
  }
  const tb = planOf(tomorrow).b;
  if (tb && MEALS[tb.id] && hasTag(MEALS[tb.id], 'kid')) out.push('<b>Family breakfast tomorrow:</b> ' + esc(MEALS[tb.id].name.toLowerCase()) + ' for ' + tableOf(MEALS[tb.id], S) + '. <button class="link" data-act="open" data-date="' + tomorrow + '" data-slot="b" data-idx="0">Recipe</button>');
  else if (tb && MEALS[tb.id] && hasTag(MEALS[tb.id], 'ahead')) out.push('<b>Mix tomorrow’s breakfast:</b> ' + esc(MEALS[tb.id].name) + '. It sets overnight.');
  else if (tb && MEALS[tb.id] && hasTag(MEALS[tb.id], 'smoothie')) out.push('<b>Tomorrow’s breakfast:</b> ' + esc(MEALS[tb.id].name.toLowerCase()) + '. Measure the dry ingredients into the blender cup tonight.');
  const d = planOf(date).d;
  if (d && d.id !== 'home' && MEALS[d.id]) out.unshift('<b>You cook tonight:</b> ' + esc(MEALS[d.id].name) + ' for ' + S.people + '. <button class="link" data-act="open" data-date="' + date + '" data-slot="d" data-idx="0">Recipe</button>');
  return out;
}

function habitsHtml(date, day) {
  const S = state.S, hab = day.hab || {}, today = todayISO();
  const dayOf = (d) => state.days[d];
  let h = '';
  for (const hb of S.habits) {
    if (!hb.on) continue;
    const val = hab[hb.id];
    const streak = streakOf(hb, dayOf, today);
    const st = streak >= 2 ? streak + '-day streak' : '';
    const ds = 'data-date="' + date + '" data-id="' + esc(hb.id) + '"';
    if (hb.kind === 'count') {
      const n = typeof val === 'number' ? val : 0;
      const cells = Math.max(1, Math.min(16, Math.round(hb.goal)));
      let meter = '';
      for (let i = 1; i <= cells; i++) meter += '<button class="' + (i <= n ? 'on' : '') + '" data-act="hab-set" ' + ds + ' data-n="' + i + '" aria-label="' + i + ' ' + esc(hb.unit || '') + '"></button>';
      h += '<div class="hrow"><div class="hname">' + esc(hb.name) + '<small>' + n + ' of ' + hb.goal + ' ' + esc(hb.unit || '') + (st ? ' · ' + st : '') + '</small></div>'
        + '<span class="stepper"><button data-act="hab-step" ' + ds + ' data-n="-1" aria-label="One less">−</button><output>' + n + '</output><button data-act="hab-step" ' + ds + ' data-n="1" aria-label="One more">+</button></span>'
        + '<div class="meter">' + meter + '</div></div>';
    } else if (hb.kind === 'hours') {
      const has = typeof val === 'number' && val > 0;
      h += '<div class="hrow"><div class="hname">' + esc(hb.name) + '<small>Last night. Goal ' + hb.goal + ' h' + (st ? ' · ' + st : '') + '</small></div>'
        + '<span class="stepper"><button data-act="hab-step" ' + ds + ' data-n="-0.5" aria-label="Half an hour less">−</button><output>' + (has ? fmtNum(val) + ' h' : '–') + '</output><button data-act="hab-step" ' + ds + ' data-n="0.5" aria-label="Half an hour more">+</button></span></div>';
    } else if (hb.kind === 'note') {
      h += '<div class="hrow"><label class="hname" for="note-' + esc(hb.id) + '" style="grid-column:1 / -1">' + esc(hb.name) + '<small>A line or two is enough' + (st ? ' · ' + st : '') + '</small></label>'
        + '<textarea class="inp" id="note-' + esc(hb.id) + '" data-field="note" ' + ds + ' rows="2" style="grid-column:1 / -1" placeholder="One good thing from today">' + esc(typeof val === 'string' ? val : '') + '</textarea></div>';
    } else {
      h += '<div class="hrow"><button class="check" data-act="hab-toggle" ' + ds + ' aria-pressed="' + !!val + '"><i>' + ICON.check + '</i><span>' + esc(hb.name) + '</span><small>' + st + '</small></button></div>';
    }
  }
  if (!h) h = '<p class="empty">No habits switched on. Add some in Setup.</p>';
  return '<section class="card"><h2>Habits <a class="link push small" href="#setup" style="font:600 13px var(--body);letter-spacing:0;text-transform:none">Edit</a></h2>' + h + '</section>';
}

function weighHtml(date, day) {
  const pts = weightSeries(state.days);
  const upto = pts.filter((p) => p.d <= date);
  const last = upto[upto.length - 1];
  const info = last ? '7-day average <b class="num">' + last.avg.toFixed(1) + ' lb</b>' : 'Weigh in most mornings, before eating. The trend is what counts.';
  return '<section class="card"><h2>Weigh-in</h2><div class="weigh"><label class="field" style="grid-auto-flow:column;align-items:center;gap:8px"><input id="weight-in" data-field="weight" data-date="' + date + '" type="number" inputmode="decimal" step="0.1" min="60" max="600" value="' + (typeof day.w === 'number' ? day.w : '') + '" placeholder="–" aria-label="Weight in pounds"><span>lb</span></label>'
    + '<span class="muted small" style="flex:1;min-width:160px">' + info + '</span></div></section>';
}

// ---------- week ----------
function weekBar(title) {
  const mon = ui.week, thisMon = mondayOf(todayISO());
  const rel = mon === thisMon ? 'This week' : mon === addDays(thisMon, 7) ? 'Next week' : mon === addDays(thisMon, -7) ? 'Last week' : 'Week of ' + shortDate(mon);
  return '<div class="weekbar"><button class="icon-btn" data-act="week" data-n="-1" aria-label="Previous week">' + ICON.left + '</button>'
    + '<h1>' + (title ? title + ' · ' : '') + rel + '<small style="display:block;font:500 13px/1.4 var(--body);letter-spacing:0;text-transform:none;color:var(--ink-2)">' + shortDate(mon) + ' to ' + shortDate(addDays(mon, 6)) + '</small></h1>'
    + '<button class="icon-btn" data-act="week" data-n="1" aria-label="Next week">' + ICON.right + '</button>';
}
function weekPrep(mon) {
  const S = state.S, dates = weekDates(mon), tasks = [];
  for (const b of lunchBatches(dates, planOf)) {
    const m = MEALS[b.id];
    const packed = b.days.some((x) => S.lunchDays.includes(dowOf(x)));
    const prep = addDays(b.days[0], -1);
    const link = ' <button class="link" data-act="batch" data-id="' + m.id + '" data-n="' + b.days.length + '" data-s="' + (b.portions / b.days.length) + '">' + (b.days.length > 1 ? 'Batch recipe' : 'Recipe') + '</button>';
    if (b.days.length > 1) tasks.push([prep + 'a', '<b>' + DOW_LONG[dowOf(prep)] + ':</b> cook ' + b.days.length + ' lunches, ' + esc(m.name.toLowerCase()) + ', for ' + rangeLabel(b.days) + '.' + link]);
    else if (packed && hasTag(m, 'assemble')) tasks.push([b.days[0] + 'b', '<b>' + DOW_LONG[dowOf(b.days[0])] + ' morning:</b> pack ' + esc(m.name.toLowerCase()) + ' (' + m.time + ' min).']);
    else if (packed) tasks.push([prep + 'a', '<b>' + DOW_LONG[dowOf(prep)] + ' night:</b> make ' + esc(m.name.toLowerCase()) + ' for ' + DOW[dowOf(b.days[0])] + '.' + link]);
  }
  for (const d of dates) {
    const p = planOf(d);
    if (p.d && p.d.id !== 'home' && MEALS[p.d.id]) tasks.push([d + 'c', '<b>' + DOW_LONG[dowOf(d)] + ' night:</b> you cook ' + esc(MEALS[p.d.id].name.toLowerCase()) + ' for ' + S.people + '. <button class="link" data-act="open" data-date="' + d + '" data-slot="d" data-idx="0">Recipe</button>']);
    if (p.b && MEALS[p.b.id] && hasTag(MEALS[p.b.id], 'kid')) tasks.push([d + '0', '<b>' + DOW_LONG[dowOf(d)] + ' morning:</b> family breakfast, ' + esc(MEALS[p.b.id].name.toLowerCase()) + ' for ' + tableOf(MEALS[p.b.id], S) + '. <button class="link" data-act="open" data-date="' + d + '" data-slot="b" data-idx="0">Recipe</button>']);
    if (p.b && MEALS[p.b.id] && hasTag(MEALS[p.b.id], 'ahead')) { const n = addDays(d, -1); tasks.push([n + 'd', '<b>' + DOW_LONG[dowOf(n)] + ' night:</b> mix ' + esc(MEALS[p.b.id].name.toLowerCase()) + ' for the morning.']); }
  }
  return tasks.sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((t) => t[1]);
}
function viewWeek() {
  const mon = ui.week, dates = weekDates(mon), today = todayISO(), S = state.S;
  let h = weekBar('') + '<button class="btn sm quiet" data-act="reshuffle" title="Suggest a different week">New ideas</button></div>';
  const smooth = [...new Set(dates.map((d) => planOf(d).b).filter((b) => b && MEALS[b.id] && hasTag(MEALS[b.id], 'smoothie')).map((b) => MEALS[b.id].name))];
  h += '<section class="card"><h2>Prep plan <small>What to cook and when' + (smooth.length ? '. Breakfast rotation: ' + esc(smooth.join(' and ').toLowerCase()) : '') + '</small></h2><ul class="todo">' + weekPrep(mon).map((t) => '<li><span>' + t + '</span></li>').join('') + '</ul></section>';
  h += '<div class="daygrid">';
  for (const d of dates) {
    const v = dayView(d);
    const slot = (s, idx, item) => {
      const info = itemInfo(item, S);
      const act = info.home ? 'pick' : 'open';
      return '<button class="slot" data-act="' + act + '" data-date="' + d + '" data-slot="' + s + '" data-idx="' + idx + '"><em>' + s.toUpperCase() + '</em><span class="' + (item.done ? 'done' : '') + '">' + esc(info.name) + (info.s && info.s !== 1 ? ' <small>' + fmtQty(info.s) + ' ×</small>' : '') + '</span><small>' + fmtInt(info.k) + '</small></button>';
    };
    h += '<section class="card dcard' + (d === today ? ' today' : '') + '"><div class="dhead"><a href="#today" data-act="goto" data-date="' + d + '">' + DOW[dowOf(d)] + '<small>' + shortDate(d) + (d === today ? ' · today' : '') + '</small></a>'
      + '<button class="chip" data-act="train" data-date="' + d + '" data-v="' + (v.training ? 0 : 1) + '" aria-pressed="' + v.training + '">' + (v.training ? 'Training' : 'Rest') + '</button></div>'
      + '<div class="dsub"><span class="pill ' + v.status.key + '">' + v.status.text + '</span><span class="num">' + fmtInt(v.tot.k) + ' of ' + fmtInt(v.target) + ' kcal · ' + v.tot.p + ' g protein</span></div>';
    for (const s of ['b', 'l', 'd']) if (v.plan[s]) h += slot(s, 0, v.plan[s]);
    (v.plan.sn || []).forEach((it, i) => { h += slot('s', i, it); });
    h += '<button class="slot add" data-act="pick" data-date="' + d + '" data-slot="s" data-idx="-1"><em>+</em><span>Add a snack</span><small></small></button></section>';
  }
  return h + '</div>';
}

// ---------- meals ----------
const TAG_LABEL = { smoothie: 'Smoothie', ahead: 'Night before', batch: 'Batch cook', assemble: '5-minute pack', nocook: 'No cooking', pre: 'Before training', post: 'After training', weekend: 'Weekend', gf: 'Gluten-free · soy-free · low fructose', kid: 'Kid-friendly' };
function viewMeals() {
  const f = ui.filt, tv = dayView(todayISO());
  const gapK = tv.target - tv.tot.k, gapP = tv.T.protein - tv.tot.p;
  let list = MEAL_ROWS.filter((m) => (f.type === 'all' || m.type === f.type)
    && (!f.quick || m.time <= 10) && (!f.nocook || hasTag(m, 'nocook')) && (!f.hip || m.p >= 30) && (!f.kid || hasTag(m, 'kid')) && (!f.gap || m.k <= Math.max(gapK, 0) + 60));
  const sorters = { ppc: (a, b) => b.p / b.k - a.p / a.k, kcal: (a, b) => a.k - b.k, protein: (a, b) => b.p - a.p, time: (a, b) => a.time - b.time };
  list = list.slice().sort(sorters[f.sort] || sorters.ppc);
  const chip = (act, key, val, label, on) => '<button class="chip" data-act="' + act + '" data-k="' + key + '" data-v="' + val + '" aria-pressed="' + on + '">' + label + '</button>';
  let h = '<div class="weekbar"><h1>What should I eat?<small style="display:block;font:500 13px/1.4 var(--body);letter-spacing:0;text-transform:none;color:var(--ink-2)">' + MEAL_ROWS.length + ' meals. All dairy-free, no meat, no eggs. Dinners are also gluten-free, soy-free and low in fructose. Weekend breakfasts are kid-friendly.</small></h1></div>';
  h += '<div class="filters"><div class="row">' + [['all', 'All'], ['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner'], ['s', 'Snacks']].map((t) => chip('filt', 'type', t[0], t[1], f.type === t[0])).join('') + '</div>'
    + '<div class="row">' + chip('filt', 'gap', '', 'Fits today’s gap', f.gap) + chip('filt', 'quick', '', '10 min or less', f.quick) + chip('filt', 'nocook', '', 'No cooking', f.nocook) + chip('filt', 'hip', '', '30 g+ protein', f.hip) + chip('filt', 'kid', '', 'Kid-friendly', f.kid)
    + '<label class="small muted" for="sort">Sort</label><select id="sort" data-field="sort"><option value="ppc"' + (f.sort === 'ppc' ? ' selected' : '') + '>Most protein for the calories</option><option value="protein"' + (f.sort === 'protein' ? ' selected' : '') + '>Most protein</option><option value="kcal"' + (f.sort === 'kcal' ? ' selected' : '') + '>Fewest calories</option><option value="time"' + (f.sort === 'time' ? ' selected' : '') + '>Quickest</option></select></div></div>';
  if (f.gap) h += '<div class="note info">' + (gapK > 60 ? 'Today’s plan has room for ' + fmtInt(gapK) + ' kcal' + (gapP > 0 ? ' and ' + gapP + ' g protein.' : '.') : 'Today’s plan already meets the calorie target. Showing the lightest options.') + '</div>';
  if (!list.length) return h + '<p class="empty">Nothing matches those filters. Clear one to see more.</p>';
  h += '<div class="mgrid">' + list.map((m) => {
    const tags = m.tags.filter((t) => TAG_LABEL[t]).map((t) => '<span class="tag">' + TAG_LABEL[t] + '</span>').join('') + (m.type === 'l' && m.keeps > 1 ? '<span class="tag">Keeps ' + m.keeps + ' days</span>' : '');
    return '<button class="mcard" data-act="lib" data-id="' + m.id + '"><em>' + TYPE_NAME[m.type] + ' · ' + m.time + ' min</em><b>' + esc(m.name) + '</b>'
      + '<div class="stats"><span><b>' + m.k + '</b>kcal</span><span><b>' + m.p + '</b>g protein</span></div>' + (tags ? '<div class="tags">' + tags + '</div>' : '') + '</button>';
  }).join('') + '</div>';
  return h;
}

// ---------- shop ----------
function viewShop() {
  const mon = ui.week, dates = weekDates(mon), S = state.S;
  const gl = groceryList(dates, planOf, S);
  const chk = (state.weeks[mon] || {}).chk || {};
  const all = gl.groups.reduce((a, g) => a.concat(g.rows), []);
  const left = all.filter((r) => !chk[r.key]).length;
  let h = weekBar('Shop') + '</div>';
  h += '<section class="card"><h2>' + left + ' to buy <small>' + (all.length - left) + ' ticked · ' + gl.pantry.length + ' pantry staples to check</small>'
    + '<span class="push" style="display:flex;gap:8px"><button class="btn sm quiet" data-act="shop-copy">Copy list</button><button class="btn sm quiet" data-act="shop-clear">Untick all</button></span></h2>'
    + '<p class="muted small" style="margin:0 0 6px">Built from the week’s plan, lunch prep included. Cook-night dinners are counted for ' + S.people + (S.kidWeekend ? ', weekend family breakfasts for ' + S.brunch : '') + '.</p>';
  const row = (r, pantry) => '<button class="grow" data-act="shop" data-key="' + r.key + '" aria-pressed="' + !!chk[r.key] + '"><span class="box">' + ICON.check + '</span>'
    + '<span class="gname">' + esc(r.name) + (r.note ? '<small class="' + (r.flag ? 'flag' : '') + '">' + esc(r.note) + '</small>' : '') + '</span>'
    + '<span class="gbuy">' + (pantry ? '' : esc(r.buy)) + '<small>' + (pantry ? 'uses ' : 'need ') + esc(r.need) + '</small></span></button>';
  h += '<div class="shoplist">';
  for (const g of gl.groups) h += '<div class="shopsec"><h3>' + esc(g.sec) + '</h3>' + g.rows.map((r) => row(r, false)).join('') + '</div>';
  if (gl.pantry.length) h += '<div class="shopsec"><h3>Pantry staples · check you have them</h3>' + gl.pantry.map((r) => row(r, true)).join('') + '</div>';
  return h + '</div></section>';
}
function shopText() {
  const mon = ui.week, gl = groceryList(weekDates(mon), planOf, state.S), chk = (state.weeks[mon] || {}).chk || {};
  let t = 'Groceries, ' + shortDate(mon) + ' to ' + shortDate(addDays(mon, 6)) + '\n';
  for (const g of gl.groups) {
    const rows = g.rows.filter((r) => !chk[r.key]);
    if (rows.length) t += '\n' + g.sec.toUpperCase() + '\n' + rows.map((r) => '- ' + r.name + ': ' + r.buy + (r.flag ? ' (' + r.note + ')' : '')).join('\n') + '\n';
  }
  const p = gl.pantry.filter((r) => !chk[r.key]);
  if (p.length) t += '\nPANTRY, CHECK YOU HAVE\n' + p.map((r) => '- ' + r.name + (r.flag ? ' (' + r.note + ')' : '')).join('\n') + '\n';
  return t;
}

// ---------- trends ----------
function chartHtml(pts, example) {
  const W = 640, H = 230, L = 40, R = 14, Tp = 12, B = 26;
  const first = pts[0].d, lastD = pts[pts.length - 1].d;
  const span = Math.max(6, daysBetween(first, lastD));
  const vals = pts.map((p) => p.w).concat(pts.map((p) => p.avg));
  let lo = Math.floor(Math.min.apply(null, vals) - 1), hi = Math.ceil(Math.max.apply(null, vals) + 1);
  if (hi - lo < 4) { hi += 1; lo -= 1; }
  while ((hi - lo) % 4) hi += 1; // whole-pound gridlines
  const x = (d) => L + (daysBetween(first, d) / span) * (W - L - R);
  const y = (w) => Tp + (1 - (w - lo) / (hi - lo)) * (H - Tp - B);
  let g = '';
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const w = lo + ((hi - lo) * i) / ticks, yy = y(w).toFixed(1);
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (+yy + 4) + '" text-anchor="end">' + Math.round(w) + '</text>';
  }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p.d).toFixed(1) + ' ' + y(p.avg).toFixed(1)).join(' ');
  const area = line + ' L' + x(lastD).toFixed(1) + ' ' + (H - B) + ' L' + x(first).toFixed(1) + ' ' + (H - B) + ' Z';
  const dots = pts.map((p) => '<circle cx="' + x(p.d).toFixed(1) + '" cy="' + y(p.w).toFixed(1) + '" r="3" fill="var(--ink-2)" opacity=".45"/>').join('');
  const end = pts[pts.length - 1];
  const labels = [first, addDays(first, Math.round(span / 2)), addDays(first, span)].map((d, i) => '<text x="' + x(d).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === 2 ? 'end' : 'middle') + '">' + shortDate(d) + '</text>').join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (example ? 'Example weight trend' : 'Weight trend: 7-day average ' + end.avg.toFixed(1) + ' pounds') + '"' + (example ? ' style="opacity:.5"' : '') + '>'
    + g + '<path d="' + area + '" fill="var(--flag)" opacity=".16"/>' + dots + '<path d="' + line + '" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>'
    + '<circle cx="' + x(end.d).toFixed(1) + '" cy="' + y(end.avg).toFixed(1) + '" r="6" fill="var(--flag)" stroke="var(--ink)" stroke-width="2.5"/>' + labels + '</svg>';
}
function examplePts() {
  const pts = [], start = addDays(todayISO(), -41);
  let w = 205;
  for (let i = 0; i < 42; i++) { w -= 0.14; pts.push({ d: addDays(start, i), w: Math.round((w + Math.sin(i * 1.7) * 0.9 + Math.cos(i * 0.6) * 0.5) * 10) / 10 }); }
  const map = {}; pts.forEach((p) => { map[p.d] = { w: p.w }; });
  return weightSeries(map);
}
function viewTrends() {
  const S = state.S, today = todayISO(), T = targetsOf(S);
  const all = weightSeries(state.days);
  let h = '<div class="weekbar"><h1>Trends<small style="display:block;font:500 13px/1.4 var(--body);letter-spacing:0;text-transform:none;color:var(--ink-2)">Judge the average, never a single day</small></h1></div>';

  // weight
  let wc = '<section class="card"><h2>Weight <span class="push chips">' + [[28, '4 weeks'], [56, '8 weeks'], [0, 'All']].map((r) => '<button class="chip" data-act="range" data-n="' + r[0] + '" aria-pressed="' + (ui.range === r[0]) + '">' + r[1] + '</button>').join('') + '</span></h2>';
  if (!all.length) {
    wc += '<p class="note info">Example trend. Yours appears after your first weigh-in on the Today tab.</p>' + chartHtml(examplePts(), true);
  } else {
    const end = all[all.length - 1], start = all[0];
    const shown = ui.range ? all.filter((p) => daysBetween(p.d, today) <= ui.range) : all;
    const pts = shown.length ? shown : [end];
    const lost = start.avg - end.avg;
    wc += '<div class="kpis"><div><b>' + end.avg.toFixed(1) + '</b><span>7-day average, lb</span></div><div><b>' + (lost >= 0 ? '−' : '+') + Math.abs(lost).toFixed(1) + '</b><span>since ' + shortDate(start.d) + '</span></div><div><b>' + Math.max(0, end.avg - S.goal).toFixed(1) + '</b><span>lb to goal of ' + S.goal + '</span></div></div>';
    wc += pts.length > 1 ? chartHtml(pts, false) : '<p class="empty">One weigh-in so far. The line starts with the second.</p>';
    const back = all.filter((p) => daysBetween(p.d, end.d) >= 7);
    if (back.length && daysBetween(start.d, end.d) >= 10) {
      const ref = back[back.length - 1];
      const rate = (ref.avg - end.avg) / (daysBetween(ref.d, end.d) / 7);
      let cls = 'ok', msg;
      if (S.goal >= S.weight) { cls = 'info'; msg = 'Holding steady is the goal. Change over the last stretch: ' + (rate >= 0 ? '−' : '+') + Math.abs(rate).toFixed(1) + ' lb a week.'; }
      else if (rate > end.avg * 0.01) { cls = 'warn'; msg = 'Dropping ' + rate.toFixed(1) + ' lb a week, faster than 1% of body weight. Add 100 to 200 calories a day to protect muscle and training.'; }
      else if (rate >= 0.3) msg = 'Losing ' + rate.toFixed(1) + ' lb a week. On pace.';
      else if (rate > -0.2) { cls = 'warn'; msg = 'Flat lately (' + (rate >= 0 ? '−' : '+') + Math.abs(rate).toFixed(1) + ' lb a week). If it stays flat for two to three weeks, trim 100 to 200 calories a day or add daily steps. Not both.'; }
      else { cls = 'warn'; msg = 'Up ' + Math.abs(rate).toFixed(1) + ' lb a week. Check weekend portions and log dinners honestly before changing targets.'; }
      wc += '<p class="note' + (cls === 'ok' ? ' info' : cls === 'info' ? ' info' : '') + '" style="margin:10px 0 0">' + msg + '</p>';
    } else wc += '<p class="muted small" style="margin:10px 0 0">The pace read-out needs about ten days of weigh-ins.</p>';
    if (Math.abs(end.avg - S.weight) >= 4) wc += '<p class="note info" style="margin:10px 0 0">Targets still use ' + S.weight + ' lb. Your average is ' + end.avg.toFixed(1) + '.<button class="btn sm primary push" data-act="use-weight" data-w="' + end.avg.toFixed(1) + '">Update targets</button></p>';
  }
  wc += '</section>';

  // habits: last 28 days
  const days28 = [];
  for (let i = 27; i >= 0; i--) days28.push(addDays(today, -i));
  let hc = '<section class="card"><h2>Habits <small>Last 28 days, today on the right</small></h2>';
  const on = S.habits.filter((x) => x.on);
  const anyLog = days28.some((d) => state.days[d] && state.days[d].hab && Object.keys(state.days[d].hab).length);
  if (!anyLog) hc += '<p class="note info">Nothing logged yet. Tick habits on the Today tab and the grid fills in.</p>';
  for (const hb of on) {
    let cells = '', done = 0, sum = 0, n = 0;
    days28.forEach((d, i) => {
      const val = ((state.days[d] || {}).hab || {})[hb.id];
      const ok = habitDone(hb, val), part = !ok && habitLogged(hb, val);
      if (ok) done++;
      if (typeof val === 'number' && val > 0 && i >= 21) { sum += val; n++; }
      cells += '<i class="' + (ok ? 'on' : part ? 'part' : '') + (i % 7 === 0 && i ? ' wk' : '') + '" title="' + shortDate(d) + '"></i>';
    });
    const streak = streakOf(hb, (d) => state.days[d], today);
    const avg = n ? (hb.kind === 'hours' ? (sum / n).toFixed(1) + ' h' : Math.round(sum / n) + ' ' + (hb.unit || '')) + ' avg this week · ' : '';
    hc += '<div class="hstat"><b>' + esc(hb.name) + '</b><span class="r"><b>' + streak + '</b>day streak</span><span class="muted small" style="grid-column:1 / -1">' + avg + done + ' of 28 days' + (hb.kind === 'count' || hb.kind === 'hours' ? ' at goal' : '') + '</span><div class="hgrid">' + cells + '</div></div>';
  }
  hc += '</section>';

  // eating: last 14 days
  const days14 = [];
  for (let i = 13; i >= 0; i--) days14.push(addDays(today, -i));
  let bars = '', lab = '', logged = 0, onT = 0;
  for (const d of days14) {
    const v = dayView(d);
    const ek = v.tot.ek;
    if (ek > 0) { logged++; if (Math.abs(ek - v.target) <= v.target * 0.1) onT++; }
    const hgt = Math.min(100, (ek / v.target) * 80);
    bars += '<div title="' + shortDate(d) + ': ' + fmtInt(ek) + ' of ' + fmtInt(v.target) + ' kcal"><i class="' + (ek <= 0 ? 'none' : Math.abs(ek - v.target) <= v.target * 0.1 ? 'ok' : 'off') + '"' + (ek > 0 ? ' style="height:' + hgt.toFixed(1) + '%"' : '') + '></i></div>';
    lab += '<span>' + DOW[dowOf(d)].charAt(0) + '</span>';
  }
  let ec = '<section class="card"><h2>Eating <small>Calories ticked as eaten against each day’s target</small></h2>';
  ec += logged ? '<p style="margin:0"><b>' + onT + ' of ' + logged + '</b> logged days landed within 10% of target.</p>' : '<p class="note info">Tick meals as you eat them on the Today tab. Each day becomes a bar here.</p>';
  ec += '<div class="bars" role="img" aria-label="Calories eaten per day for the last 14 days">' + bars + '<span class="tline" style="bottom:80%"></span></div><div class="barlabels" aria-hidden="true">' + lab + '</div><p class="muted small" style="margin:8px 0 0">Dashed line: the day’s target. Protein target: ' + T.protein + ' g a day.</p></section>';

  return h + '<div class="cols"><div>' + wc + ec + '</div><div>' + hc + '</div></div>';
}

// ---------- setup ----------
function viewSetup() {
  const S = state.S, T = targetsOf(S);
  const num = (key, label, min, max, step, hint) => '<label class="field"><span>' + label + '</span><input id="set-' + key + '" data-field="set" data-key="' + key + '" type="number" inputmode="decimal" min="' + min + '" max="' + max + '" step="' + step + '" value="' + S[key] + '">' + (hint ? '<small class="muted">' + hint + '</small>' : '') + '</label>';
  const dayChips = (key) => '<div class="chips">' + DOW.map((d, i) => '<button class="chip" data-act="daychip" data-key="' + key + '" data-i="' + i + '" aria-pressed="' + S[key].includes(i) + '">' + d + '</button>').join('') + '</div>';
  let h = '<div class="weekbar"><h1>Setup<small style="display:block;font:500 13px/1.4 var(--body);letter-spacing:0;text-transform:none;color:var(--ink-2)">Your numbers, your week, your habits</small></h1></div>';
  if (S.example) h += '<div class="note">These are example numbers. Change them to yours and every target updates.<button class="btn sm quiet push" data-act="keep-example">These are right</button></div>';

  let a = '<section class="card"><h2>Your numbers</h2><div class="form">'
    + '<label class="field"><span>Sex, for the calorie formula</span><select id="set-sex" data-field="set" data-key="sex"><option value="male"' + (S.sex === 'male' ? ' selected' : '') + '>Male</option><option value="female"' + (S.sex === 'female' ? ' selected' : '') + '>Female</option></select></label>'
    + num('age', 'Age', 18, 90, 1) + num('hFt', 'Height, feet', 4, 7, 1) + num('hIn', 'Height, inches', 0, 11, 1)
    + num('weight', 'Weight now, lb', 80, 500, 0.5) + num('goal', 'Goal weight, lb', 80, 500, 0.5)
    + '<label class="field wide"><span>Activity, counting training</span><select id="set-activity" data-field="set" data-key="activity">' + ACTIVITY.map((x, i) => '<option value="' + i + '"' + (S.activity === i ? ' selected' : '') + '>' + x[0] + '</option>').join('') + '</select><small class="muted">Between two? Pick the lower one. Most people overestimate.</small></label>'
    + '<label class="field wide"><span>Pace</span><select id="set-pace" data-field="set" data-key="pace">' + [0.5, 0.75, 1, 1.25, 1.5].map((p) => '<option value="' + p + '"' + (S.pace === p ? ' selected' : '') + '>' + p + ' lb a week' + (p === 1 ? ' (steady)' : p === 0.5 ? ' (gentle)' : '') + '</option>').join('') + '</select></label></div>';
  if (T.fast) a += '<p class="note" style="margin:12px 0 0">That pace is faster than 1% of body weight a week. Expect to lose muscle and training quality. A slower pace usually wins.</p>';
  if (T.floored) a += '<p class="note" style="margin:12px 0 0">The target was raised to the ' + fmtInt(T.floor) + ' kcal minimum. Choose a slower pace instead of eating less than that.</p>';
  a += '</section>';

  const goalDate = T.weeks ? shortDate(addDays(todayISO(), T.weeks * 7)) : '';
  let b = '<section class="card"><h2>Daily targets</h2><div class="kv">'
    + '<span>Resting burn (Mifflin-St Jeor)</span><b>' + fmtInt(T.bmr) + '</b><span>Maintenance, with activity</span><b>' + fmtInt(T.tdee) + '</b><span>Daily deficit</span><b>' + fmtInt(T.deficit) + '</b>'
    + '<span><b style="font:inherit;font-weight:700">Training-day calories</b></span><b>' + fmtInt(T.train) + '</b><span><b style="font:inherit;font-weight:700">Rest-day calories</b></span><b>' + fmtInt(T.rest) + '</b><span><b style="font:inherit;font-weight:700">Protein, every day</b></span><b>' + T.protein + ' g</b>'
    + (T.weeks ? '<span>At this pace, goal around</span><b>' + goalDate + '</b>' : '') + '</div>'
    + '<details class="guide" style="margin-top:12px;border-top:1px solid var(--line)"><summary>Fine-tune</summary><div class="form" style="margin-top:10px">' + num('bump', 'Extra kcal on training days', 0, 400, 10, 'Taken back on rest days') + num('proteinPerLb', 'Protein, g per lb of goal weight', 0.6, 1.2, 0.05, '0.8 to 1.0 suits a cut with hard training') + '</div></details>'
    + '<p class="muted small" style="margin:12px 0 0">Estimates to start from. After two to three weeks, adjust by 100 to 200 calories based on your 7-day average. General guidance, not medical advice. Check with your doctor if you have a medical condition.</p></section>';

  let c = '<section class="card"><h2>Your week</h2><div style="display:grid;gap:14px">'
    + '<div class="field"><span>Training days</span>' + dayChips('trainDays') + '</div>'
    + '<div class="field"><span>Days you take a packed lunch</span>' + dayChips('lunchDays') + '</div>'
    + '<div class="field"><span>Nights you cook dinner</span>' + dayChips('cookDays') + '<small class="muted">Other nights show as Home dinner with an estimate. Your cook-night recipes are gluten-free, soy-free, honey-free and low in fructose.</small></div>'
    + '<div class="field"><span>Weekend breakfasts</span><div class="habitcfg"><div class="hc"><button class="switch" data-act="toggle-set" data-key="kidWeekend" aria-pressed="' + !!S.kidWeekend + '" aria-label="Kid-friendly family breakfasts on weekends"></button><span><b style="font-weight:600">Kid-friendly family breakfasts</b><small class="muted" style="display:block">Saturday and Sunday. Weekdays stay quick smoothies.</small></span><span></span></div></div></div>'
    + '<div class="form">' + num('brunch', 'People at weekend breakfast', 1, 10, 1, 'You included') + num('people', 'People at dinner', 1, 8, 1, 'On your cook nights') + num('homeK', 'Typical home dinner, kcal', 300, 1200, 10, 'Your plate, not the pot') + num('homeP', 'Its protein, g', 10, 80, 1, 'A palm of fish is about 30 g') + '</div></div></section>';

  let d = '<section class="card"><h2>Habits</h2><div class="habitcfg">';
  S.habits.forEach((hb, i) => {
    d += '<div class="hc"><button class="switch" data-act="hab-on" data-i="' + i + '" aria-pressed="' + !!hb.on + '" aria-label="Track ' + esc(hb.name) + '"></button><span><b style="font-weight:600">' + esc(hb.name) + '</b>'
      + (hb.kind === 'count' || hb.kind === 'hours' ? '<small class="muted" style="display:block">Goal in ' + esc(hb.unit || '') + '</small>' : '') + '</span>'
      + (hb.kind === 'count' || hb.kind === 'hours' ? '<input id="hgoal-' + i + '" type="number" inputmode="decimal" data-field="hab-goal" data-i="' + i + '" min="1" max="24" step="' + (hb.kind === 'hours' ? 0.5 : 1) + '" value="' + hb.goal + '" aria-label="Goal for ' + esc(hb.name) + '">'
        : hb.custom ? '<button class="btn sm quiet" data-act="hab-del" data-i="' + i + '">Remove</button>' : '<span></span>') + '</div>';
  });
  d += '</div><div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><input class="inp" id="new-habit" maxlength="40" placeholder="Add your own, e.g. Walk after dinner" style="flex:1;min-width:180px" aria-label="New habit name"><button class="btn sm" data-act="hab-add">Add</button></div></section>';

  const where = state.mode === 'cloud' ? 'Your log is saved to your Claude account, private to you, and follows you between phone and computer.'
    : 'Your log is saved on this device only. Clearing website data or removing the app erases it, so save a backup now and then.';
  const e = '<section class="card"><h2>Your data</h2><p style="margin:0 0 12px">' + where + '</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="backup">Save a backup</button>'
    + '<label class="btn sm quiet" for="restore-file" tabindex="0">Restore a backup</label><input id="restore-file" type="file" accept=".json,application/json" data-field="restore" hidden>'
    + '<button class="btn sm quiet" data-act="export">Export log for Excel (CSV)</button>'
    + (state.offerImport ? '<button class="btn sm primary" data-act="import-local">Move this browser’s log to my account</button>' : '') + '</div>'
    + '<p class="muted small" style="margin:10px 0 0">A backup file also moves your log between copies of Keel: save it in one, restore it in the other.</p></section>';

  return h + '<div class="cols"><div>' + a + b + c + '</div><div>' + d + guideHtml() + e + '</div></div>';
}

function guideHtml() {
  const sec = (t, items, p) => '<details class="guide"><summary>' + t + '</summary>' + (p ? '<p>' + p + '</p>' : '') + '<ul>' + items.map((x) => '<li>' + x + '</li>').join('') + '</ul></details>';
  return '<section class="card"><h2>Guide <small>Dairy-free and pescatarian, in practice</small></h2>'
    + sec('Reading labels for dairy', [
      'US labels must name milk, in the ingredient list or a “Contains: milk” line. That line is the fastest check.',
      'Words that mean dairy: milk solids, whey, casein, caseinate, lactose, butter, ghee, cream, curds.',
      '“Non-dairy” creamers can still contain caseinate.',
      'Common surprises: bread and buns, protein bars, pesto, some marinara, flavored rice, breaded fish.',
      '“May contain milk” warnings are about shared equipment and matter for allergies. With an intolerance you can usually ignore them.',
      'If lactose is your specific trigger, lactose-free dairy may sit fine. This app leaves all dairy out either way.'])
    + sec('Cook-night dinners: gluten-free, soy-free, no honey, low fructose', [
      'Every dinner recipe here leaves out gluten, soy, honey, fruit and added sugar of any kind. They are still dairy-free with no meat or eggs.',
      'No onion or garlic either: both are chains of fructose (fructans). Ginger, fresh herbs, cumin, paprika and turmeric carry the flavor.',
      'Vegetables are the lowest-sugar ones: spinach, lettuce, bok choy, cucumber, broccoli and potatoes. No tomato, peppers, carrots, sweet potato or corn.',
      'Nothing with vegetables is truly fructose-free. Almost all of them carry a trace, so her doctor’s or dietitian’s food list overrides this app.',
      'Label words that mean fructose: fructose, high-fructose corn syrup, honey, agave, sucrose or sugar, invert sugar, fruit juice concentrate, sorbitol.',
      'Gluten hides in soy sauce, spice blends, broth, breaded or marinated fish and anything sold as “seasoned”.',
      'Soy hides in ready-rice pouches, broth, cooking sprays, vegan butters and canned tuna packed in vegetable broth.',
      'Sugar hides in salsa, marinara, ketchup, seasoned rice vinegar, spice rubs and most bottled sauces.',
      'Lemon and lime are fruit. The recipes cook without them, so squeeze them over your own plate only.',
      'Use a clean pot, pan and board for these dinners. Pasta water, toasters and wooden spoons carry gluten from earlier meals.'],
      'Your breakfasts, lunches and snacks are not made this way: many use soy, wheat or fruit.')
    + sec('Weekend family breakfasts', [
      'Saturday and Sunday breakfasts come from a kid-friendly set: pancakes, French toast sticks, build-your-own tacos, a parfait bar, smoothie bowls, roll-ups and baked oatmeal cups.',
      'No recipe in Keel uses banana or raspberries. Berries are blueberries or strawberries, bought plain and not as a mix.',
      'All are dairy-free with no eggs or meat, so you eat the same thing as the kids. Applesauce, chia and tofu do the work eggs usually do.',
      'They are lower in protein than your weekday smoothies, so the plan leans on protein snacks those days.',
      'They are not made to the dinner allergy list: they use wheat, soy, fruit and maple syrup.',
      'Peanut butter appears in several. Sunflower seed butter swaps in one for one. Chop nuts small for little ones.',
      'Switch this off, or change how many people it feeds, under Your week.'])
    + sec('Easy swaps', [
      'Milk: unsweetened soy milk, about 7 g protein a cup. Almond and oat have 1 to 3 g.',
      'Whey protein: pea or soy protein that says dairy-free.',
      'Butter: olive oil.', 'Cheese on tacos and bowls: avocado and salsa.', 'Parmesan: nutritional yeast.',
      'Yogurt: soy yogurt. Compare protein, many plant yogurts have 1 g.',
      'Creamy dressing: olive oil and lemon, or hummus thinned with lemon.',
      'Mayo in tuna: mashed avocado, or olive oil and lemon. Mayo is dairy-free but made with egg.'])
    + sec('Fish, sensibly', [
      'Two or more fish meals a week, with salmon or sardines among them for omega-3.',
      'Lean on lower-mercury choices: salmon, cod, shrimp, sardines, tilapia, canned light tuna.',
      'Keep albacore (white) tuna to about once a week.',
      'Skip swordfish, shark, king mackerel, tilefish and bigeye tuna.',
      'The planner caps canned tuna at three servings a week.'])
    + sec('Nutrients to watch', [
      'Calcium, about 1,000 mg a day for most adults: fortified soy milk, calcium-set tofu, canned salmon or sardines with the soft bones, kale, bok choy, almonds.',
      'Vitamin D: fortified soy milk and salmon. In winter, ask your doctor whether a supplement makes sense.',
      'Iron: beans, lentils, tofu, spinach. Lemon or peppers in the same meal help you absorb it.',
      'B12: fish and fortified soy milk cover it.'])
    + sec('Eating out', [
      'Burrito bowls: double fish or beans. Skip cheese, sour cream and queso.',
      'Sushi and poke: mostly dairy-free. Skip cream cheese rolls and creamy sauces.',
      'Seafood grills: ask for fish cooked in oil, not butter.',
      'Thai curries use coconut milk. At Indian restaurants, ask about ghee, cream, paneer and yogurt marinades.',
      'Coffee: soy or oat milk.',
      'Pizza is hard. A seafood pasta with marinara or a salad with grilled fish is the safer order.'])
    + sec('Losing fat while training hard', [
      'Aim for 0.5 to 1% of body weight a week. Faster usually costs muscle and workout quality.',
      '30 to 50 g of protein at each meal gets you to the daily number.',
      'Put carbs around training: a carb snack 30 to 90 minutes before, protein and carbs within two hours after.',
      'Game days are training days. Eat for them.',
      'If the 7-day average is flat for two to three weeks, trim 100 to 200 calories a day or add daily steps. Not both.',
      'If workouts, sleep or mood fall apart, add 100 to 200 calories back.',
      'Sleep 7 to 9 hours. Short sleep raises hunger and slows recovery.'])
    + sec('Sunday prep in about an hour', [
      'Cook the lunch batch for Monday to Wednesday.', 'Cook a pot of rice or quinoa for the week.',
      'Fill five smoothie bags for the freezer: fruit, spinach, oats and chia. In the morning add soy milk and protein powder.',
      'Bag almonds in 1-oz portions.'])
    + '</section>';
}

// ---------- sheets ----------
function sheetHead(eyebrow, title) {
  return '<div class="sheet-head"><h2><em>' + esc(eyebrow) + '</em>' + esc(title) + '</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">' + ICON.close + '</button></div>';
}
function sheetMeal(sh) {
  const m = MEALS[sh.id], size = sh.size || 1;
  const ctx = TYPE_NAME[m.type] + (sh.date ? ' · ' + dayLabel(sh.date) : '') + (sh.batch ? ' · batch' : '');
  const shared = m.type === 'd' || hasTag(m, 'kid'); // cooked for the table: your portion plus one each for the others
  const mult = shared ? size + (sh.n - 1) : size * sh.n;
  const nLabel = shared ? 'Serves ' + sh.n : sh.n + ' ' + (m.type === 'l' ? (sh.n > 1 ? 'lunches' : 'lunch') : sh.n > 1 ? 'servings' : 'serving');
  let h = sheetHead(ctx, m.name);
  h += '<div class="stats"><span><b>' + fmtInt(m.k * size) + '</b>kcal</span><span><b>' + Math.round(m.p * size) + '</b>g protein</span><span><b>' + Math.round(m.c * size) + '</b>g carbs</span><span><b>' + Math.round(m.f * size) + '</b>g fat</span><span><b>' + m.time + '</b>min</span></div>';
  h += '<p class="muted small" style="margin:6px 0 0">Per portion' + (size !== 1 ? ' at ' + fmtQty(size) + ' × the base recipe' : '') + '. ' + metaLine(m) + (m.pack ? ' · ' + m.pack.toLowerCase() : '') + '</p>';
  if (sh.slot && !sh.batch) h += '<h3>Your portion</h3><div class="chips">' + [0.75, 1, 1.25, 1.5].map((s) => '<button class="chip" data-act="size" data-s="' + s + '" aria-pressed="' + (s === size) + '">' + fmtQty(s) + ' ×</button>').join('') + '</div>';
  h += '<h3>Ingredients <span class="push stepper"><button data-act="n" data-n="-1" aria-label="Fewer">−</button><output style="font-size:16px;white-space:nowrap;min-width:84px">' + nLabel + '</output><button data-act="n" data-n="1" aria-label="More">+</button></span></h3><ul class="ings">'
    + m.ing.map((x) => { const g = ING[x[0]]; const flag = /^(Check label|Pea or soy)/.test(g.note); return '<li>' + esc(ingLine(x[0], x[1] * mult)) + (flag ? '<small class="flag">' + esc(g.note) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
  h += '<h3>Method</h3><ol class="steps">' + m.steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>';
  if (m.tip) h += '<p class="note info" style="margin:14px 0 0">' + esc(m.tip) + '</p>';
  if (hasTag(m, 'kid')) h += '<p class="note info" style="margin:14px 0 0;display:block">Dairy-free with no eggs or meat. Not made to the dinner allergy list: this one uses wheat, soy, fruit or maple syrup.</p>';
  if (hasTag(m, 'gf')) h += '<p class="note" style="margin:14px 0 0;display:block">Made without gluten, soy, honey, fruit, added sugar, onion or garlic. Buy plain fish and single-ingredient spices, and read every label. Lemon or lime is for your own plate only. Her own food list always comes first.</p>';
  if (sh.batch) return h;
  if (sh.slot) {
    const ds = 'data-date="' + sh.date + '" data-slot="' + sh.slot + '" data-idx="' + sh.idx + '"';
    h += '<div class="actions"><button class="btn primary" data-act="pick" ' + ds + '>Swap for something else</button>'
      + (sh.slot === 's' ? '<button class="btn quiet" data-act="rm-snack" ' + ds + '>Remove</button>' : '')
      + (sh.slot === 'd' ? '<button class="btn quiet" data-act="choose-home" ' + ds + '>Not cooking: home dinner</button>' : '') + '</div>';
  } else {
    const today = todayISO();
    h += '<h3>Add to a day</h3><div class="chips">' + [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDays(today, i); return '<button class="chip" data-act="add-to" data-date="' + d + '" data-id="' + m.id + '">' + (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DOW[dowOf(d)] + ' ' + parseISO(d).getDate()) + '</button>'; }).join('') + '</div>'
      + '<p class="muted small" style="margin:8px 0 0">' + (m.type === 's' ? 'Adds it as an extra snack.' : 'Replaces that day’s ' + TYPE_NAME[m.type].toLowerCase() + '.') + '</p>';
  }
  return h;
}
function sheetPick(sh) {
  const S = state.S, v = dayView(sh.date), type = sh.slot;
  const cur = type === 's' ? (sh.idx >= 0 ? (v.plan.sn || [])[sh.idx] : null) : v.plan[type];
  const curK = cur ? itemInfo(cur, S).k : Math.max(120, v.target - v.tot.k);
  let h = sheetHead(dayLabel(sh.date), sh.idx < 0 ? 'Add a snack' : 'Choose ' + (type === 's' ? 'a snack' : TYPE_NAME[type].toLowerCase()));
  if (type === 'l') {
    const b = batchAt(sh.date);
    if (b && b.days.length > 1) h += '<div class="chips" style="margin-bottom:8px"><button class="chip" data-act="pick-all" aria-pressed="' + !!sh.all + '">Change all ' + b.days.length + ' days, ' + rangeLabel(b.days) + '</button></div>';
  }
  if (type === 'd') h += '<button class="pick' + (cur && cur.id === 'home' ? ' current' : '') + '" data-act="choose-home" data-date="' + sh.date + '"><span><b>Home dinner</b><small>Someone else cooks. The app holds an estimate.</small></span><span class="kp"><b>' + fmtInt(S.homeK) + '</b> kcal<br>' + S.homeP + ' g protein</span></button>';
  const list = mealsOf(type).slice().sort((a, b) => ((cur && a.id === cur.id) ? -1 : (cur && b.id === cur.id) ? 1 : Math.abs(a.k - curK) - Math.abs(b.k - curK)));
  h += list.map((m) => '<button class="pick' + (cur && cur.id === m.id ? ' current' : '') + '" data-act="choose" data-id="' + m.id + '"><span><b>' + esc(m.name) + (cur && cur.id === m.id ? ' · now' : '') + '</b><small>' + metaLine(m) + '</small></span><span class="kp"><b>' + m.k + '</b> kcal<br>' + m.p + ' g protein</span></button>').join('');
  return h;
}
function sheetQuick(sh) {
  return sheetHead(dayLabel(sh.date), 'Add something else')
    + '<p class="muted small" style="margin:0 0 12px">For anything off the plan: a coffee, a meal out, a bite of someone’s dessert. A label or a rough guess is fine.</p>'
    + '<div class="form"><label class="field wide"><span>What was it?</span><input id="qa-name" maxlength="60" placeholder="e.g. Oat milk latte"></label>'
    + '<label class="field"><span>Calories</span><input id="qa-k" type="number" inputmode="numeric" min="0" max="3000" step="10" placeholder="150"></label>'
    + '<label class="field"><span>Protein, g</span><input id="qa-p" type="number" inputmode="numeric" min="0" max="200" step="1" placeholder="0"></label></div>'
    + '<div class="actions"><button class="btn primary" data-act="quick-save">Add to ' + esc(DOW_LONG[dowOf(sh.date)]) + '</button></div>';
}
function sheetText(sh) {
  return sheetHead(sh.eyebrow || '', sh.title) + '<p class="muted small" style="margin:0 0 8px">' + esc(sh.hint || '') + '</p><textarea class="inp" id="copy-text" rows="14" readonly>' + esc(sh.text) + '</textarea>';
}
function sheetConfirm(sh) {
  return sheetHead(sh.eyebrow || '', sh.title) + '<p style="margin:0">' + esc(sh.text) + '</p><div class="actions"><button class="btn primary" data-act="' + sh.act + '">' + esc(sh.yes) + '</button><button class="btn quiet" data-act="sheet-close">Cancel</button></div>';
}
function renderSheet() {
  const root = $('#sheet-root');
  if (!sheet) { root.innerHTML = ''; return; }
  const body = sheet.kind === 'meal' ? sheetMeal(sheet) : sheet.kind === 'pick' ? sheetPick(sheet) : sheet.kind === 'quick' ? sheetQuick(sheet) : sheet.kind === 'confirm' ? sheetConfirm(sheet) : sheetText(sheet);
  const old = $('.sheet', root), top = old ? old.scrollTop : 0;
  root.innerHTML = '<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">' + body + '</div></div>';
  const el = $('.sheet', root);
  if (old) { el.style.animation = 'none'; el.scrollTop = top; } else el.focus();
}
function openSheet(s) { sheet = s; renderSheet(); }
function closeSheet() { sheet = null; renderSheet(); }

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------- render ----------
const VIEWS = { today: viewToday, week: viewWeek, meals: viewMeals, shop: viewShop, trends: viewTrends, setup: viewSetup };
let lastTab = '';
function render() {
  const main = $('#main');
  const active = document.activeElement;
  const key = active && active.dataset && active.dataset.act ? JSON.stringify(active.dataset) : null;
  const fid = active && active.id && main.contains(active) ? active.id : null;
  const top = main.scrollTop;
  main.innerHTML = '<div class="view">' + VIEWS[ui.tab]() + '</div>';
  if (state.ready) main.removeAttribute('inert'); else main.setAttribute('inert', '');
  if (lastTab !== ui.tab) { main.scrollTop = 0; lastTab = ui.tab; } else main.scrollTop = top;
  document.querySelectorAll('#tabs a').forEach((a) => { if (a.dataset.tab === ui.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (fid) { const el = document.getElementById(fid); if (el) el.focus({ preventScroll: true }); }
  else if (key && !sheet) { for (const el of main.querySelectorAll('[data-act]')) { if (JSON.stringify(el.dataset) === key) { el.focus({ preventScroll: true }); break; } } }
}
// After a field changes, let focus land on the next field before redrawing.
const refreshSoon = () => setTimeout(() => refresh(true), 0);
let renderQueued = false;
function refresh(force) {
  const a = document.activeElement;
  const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (typing && !force) { renderQueued = true; return; }
  renderQueued = false;
  render();
  if (sheet) renderSheet();
}
document.addEventListener('focusout', () => { if (renderQueued) setTimeout(() => { const a = document.activeElement; if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) refresh(true); }, 0); });

// ---------- actions ----------
function slotItem(plan, slot, idx) { return slot === 's' ? (plan.sn || [])[idx] : plan[slot]; }
const ACT = {
  day(d) { ui.date = addDays(ui.date, +d.n); ui.follow = ui.date === todayISO(); render(); },
  'day-today'() { ui.date = todayISO(); ui.follow = true; render(); },
  goto(d) { ui.date = d.date; ui.follow = d.date === todayISO(); ui.tab = 'today'; if (location.hash !== '#today') location.hash = 'today'; render(); },
  week(d) { ui.week = addDays(ui.week, 7 * +d.n); render(); },
  train(d) {
    if (!guard()) return;
    const on = d.v === '1', date = d.date, T = targetsOf(state.S);
    if (isTraining(date, state.days[date], state.S) === on) return;
    withPlan(date, (p, day) => { day.tr = on; refitSnacks(p, on ? T.train : T.rest, on, state.S, T); });
    render();
  },
  eat(d) {
    if (!guard()) return;
    withPlan(d.date, (p) => { const it = slotItem(p, d.slot, +d.idx); if (it) { if (it.done) delete it.done; else it.done = true; } });
    render();
  },
  home(d) {
    if (!guard()) return;
    withPlan(d.date, (p) => { p.d = { id: 'home', lvl: d.lvl, done: p.d && p.d.id === 'home' ? p.d.done : undefined }; if (!p.d.done) delete p.d.done; });
    render();
  },
  open(d) {
    const plan = planOf(d.date), it = slotItem(plan, d.slot, +d.idx);
    if (!it || !MEALS[it.id]) return;
    const m = MEALS[it.id];
    const b = d.slot === 'l' ? batchAt(d.date) : null;
    openSheet({ kind: 'meal', id: it.id, date: d.date, slot: d.slot, idx: +d.idx, size: it.s || 1, n: b ? b.days.length : tableOf(m, state.S) });
  },
  lib(d) { openSheet({ kind: 'meal', id: d.id, size: 1, n: tableOf(MEALS[d.id], state.S) }); },
  batch(d) { openSheet({ kind: 'meal', id: d.id, size: +d.s || 1, n: +d.n || 1, batch: true }); },
  n(d) { if (!sheet) return; sheet.n = Math.max(1, Math.min(12, sheet.n + +d.n)); renderSheet(); },
  size(d) {
    if (!sheet || !guard()) return;
    const s = +d.s, sh = sheet;
    const days = sh.slot === 'l' ? ((batchAt(sh.date) || {}).days || [sh.date]) : [sh.date];
    for (const day of days) withPlan(day, (p) => { const it = slotItem(p, sh.slot, sh.idx); if (it && it.id === sh.id) it.s = s; });
    sh.size = s; render(); renderSheet();
    if (days.length > 1) toast('Portion set for ' + rangeLabel(days));
  },
  pick(d) { openSheet({ kind: 'pick', date: d.date, slot: d.slot, idx: +d.idx, all: true }); },
  'pick-all'() { if (sheet) { sheet.all = !sheet.all; renderSheet(); } },
  choose(d) {
    if (!sheet || !guard()) return;
    const sh = sheet, id = d.id, m = MEALS[id];
    if (sh.slot === 's') withPlan(sh.date, (p) => { p.sn = p.sn || []; if (sh.idx >= 0) p.sn[sh.idx] = { id, s: 1 }; else p.sn.push({ id, s: 1 }); });
    else if (sh.slot === 'l') {
      const b = batchAt(sh.date), days = sh.all && b ? b.days : [sh.date];
      for (const day of days) withPlan(day, (p) => { const old = p.l || {}; if (old.id === id) return; p.l = { id, s: hasTag(m, 'assemble') ? 1 : Math.min(old.s || 1, 1.5) }; });
      if (days.length > 1) toast('Lunch changed for ' + rangeLabel(days));
    } else withPlan(sh.date, (p) => { if (!p[sh.slot] || p[sh.slot].id !== id) p[sh.slot] = { id, s: 1 }; });
    closeSheet(); render();
  },
  'choose-home'(d) {
    if (!guard()) return;
    withPlan(d.date, (p) => { if (!p.d || p.d.id !== 'home') p.d = { id: 'home', lvl: 'typical' }; });
    closeSheet(); render();
  },
  'rm-snack'(d) {
    if (!guard()) return;
    withPlan(d.date, (p) => { (p.sn || []).splice(+d.idx, 1); });
    closeSheet(); render();
  },
  'sug-add'(d) { if (!guard()) return; withPlan(d.date, (p) => { p.sn = p.sn || []; p.sn.push({ id: d.id, s: 1 }); }); render(); },
  'sug-swap'(d) { if (!guard()) return; withPlan(d.date, (p) => { p.sn = p.sn || []; if (+d.idx >= 0 && p.sn[+d.idx]) p.sn[+d.idx] = { id: d.id, s: 1 }; else p.sn.push({ id: d.id, s: 1 }); }); render(); },
  'add-to'(d) {
    if (!guard()) return;
    const m = MEALS[d.id];
    withPlan(d.date, (p) => { if (m.type === 's') { p.sn = p.sn || []; p.sn.push({ id: m.id, s: 1 }); } else p[m.type] = { id: m.id, s: 1 }; });
    closeSheet(); render();
    toast(m.name + ' added to ' + (d.date === todayISO() ? 'today' : DOW_LONG[dowOf(d.date)]));
  },
  quick(d) { openSheet({ kind: 'quick', date: d.date }); setTimeout(() => { const el = $('#qa-name'); if (el) el.focus(); }, 30); },
  'quick-save'() {
    if (!sheet || !guard()) return;
    const n = ($('#qa-name').value || '').trim().slice(0, 60) || 'Extra';
    const k = Math.max(0, Math.min(3000, Math.round(+$('#qa-k').value || 0)));
    const p = Math.max(0, Math.min(200, Math.round(+$('#qa-p').value || 0)));
    if (!k && !p) { toast('Add calories or protein first'); return; }
    editDay(sheet.date, (day) => { day.extra = day.extra || []; day.extra.push({ n, k, p }); });
    closeSheet(); render();
  },
  'del-extra'(d) { if (!guard()) return; editDay(d.date, (day) => { (day.extra || []).splice(+d.i, 1); }); render(); },
  'hab-step'(d) {
    if (!guard()) return;
    const hb = state.S.habits.find((x) => x.id === d.id); if (!hb) return;
    editDay(d.date, (day) => {
      day.hab = day.hab || {};
      const cur = typeof day.hab[hb.id] === 'number' ? day.hab[hb.id] : 0;
      let next = cur + +d.n;
      if (hb.kind === 'hours' && !cur) next = +d.n > 0 ? hb.goal : 0; // first tap starts at the goal
      next = Math.max(0, Math.min(hb.kind === 'hours' ? 16 : 30, Math.round(next * 2) / 2));
      if (next) day.hab[hb.id] = next; else delete day.hab[hb.id];
    });
    render();
  },
  'hab-set'(d) {
    if (!guard()) return;
    editDay(d.date, (day) => { day.hab = day.hab || {}; const n = +d.n; if (day.hab[d.id] === n) day.hab[d.id] = n - 1; else day.hab[d.id] = n; if (!day.hab[d.id]) delete day.hab[d.id]; });
    render();
  },
  'hab-toggle'(d) {
    if (!guard()) return;
    editDay(d.date, (day) => { day.hab = day.hab || {}; if (day.hab[d.id]) delete day.hab[d.id]; else day.hab[d.id] = true; });
    render();
  },
  reshuffle() {
    if (!guard()) return;
    const mon = ui.week, today = todayISO();
    for (const date of weekDates(mon)) {
      const day = state.days[date];
      const eaten = day && day.plan && planRows(day.plan, state.S).some((r) => r.item.done);
      if (date < today || eaten) withPlan(date, () => {}); // keep the past as it was
      else if (day && day.plan) editDay(date, (x) => { delete x.plan; });
    }
    editWeek(mon, (w) => { w.seed = (w.seed || 0) + 1; });
    render(); toast('New ideas for the days ahead');
  },
  filt(d) { const f = ui.filt; if (d.k === 'type') f.type = d.v; else f[d.k] = !f[d.k]; if (d.k === 'gap' && f.gap) f.sort = 'protein'; render(); },
  shop(d) { if (!guard()) return; editWeek(ui.week, (w) => { w.chk = w.chk || {}; if (w.chk[d.key]) delete w.chk[d.key]; else w.chk[d.key] = true; }); render(); },
  'shop-clear'() { if (!guard()) return; editWeek(ui.week, (w) => { w.chk = {}; }); render(); },
  'shop-copy'() {
    const text = shopText();
    const fallback = () => openSheet({ kind: 'text', title: 'Grocery list', hint: 'Select all and copy, then paste into Notes or Reminders.', text });
    try { navigator.clipboard.writeText(text).then(() => toast('List copied. Paste it into Notes or Reminders'), fallback); } catch (e) { fallback(); }
  },
  range(d) { ui.range = +d.n; render(); },
  'use-weight'(d) { if (!guard()) return; editSettings((S) => { S.weight = Math.round(+d.w * 2) / 2; S.example = false; }); genCache.clear(); render(); toast('Targets updated'); },
  daychip(d) {
    if (!guard()) return;
    editSettings((S) => { const arr = S[d.key].slice(), i = +d.i, at = arr.indexOf(i); if (at >= 0) arr.splice(at, 1); else arr.push(i); S[d.key] = arr.sort((a, b) => a - b); });
    genCache.clear(); render();
  },
  'toggle-set'(d) { if (!guard()) return; editSettings((S) => { S[d.key] = !S[d.key]; }); genCache.clear(); render(); },
  'keep-example'() { if (!guard()) return; editSettings((S) => { S.example = false; }); render(); },
  'hab-on'(d) { if (!guard()) return; editSettings((S) => { S.habits = clone(S.habits); S.habits[+d.i].on = !S.habits[+d.i].on; }); render(); },
  'hab-del'(d) { if (!guard()) return; editSettings((S) => { S.habits = clone(S.habits); S.habits.splice(+d.i, 1); }); render(); },
  'hab-add'() {
    if (!guard()) return;
    const el = $('#new-habit'), name = (el.value || '').trim().slice(0, 40);
    if (!name) { toast('Type a name for the habit first'); el.focus(); return; }
    editSettings((S) => { S.habits = clone(S.habits); S.habits.push({ id: 'c' + Date.now().toString(36), kind: 'check', name, on: true, custom: true }); });
    render(); toast('Habit added to Today');
  },
  'import-local'() { if (!guard()) return; const n = importLocal(); genCache.clear(); render(); toast(n ? 'Moving your log to your account' : 'Nothing to move'); },
  export() { exportCsv(); },
  backup() {
    const text = JSON.stringify(backupData());
    const fallback = () => openSheet({ kind: 'text', title: 'Your backup', hint: 'Copy all of this and keep it in a note or a file named keel-backup.json.', text });
    saveFile('keel-backup-' + todayISO() + '.json', text, fallback).then((ok) => { if (ok) toast('Backup saved'); });
  },
  'restore-go'() {
    if (!pendingRestore || !guard()) return;
    const n = restoreBackup(pendingRestore);
    pendingRestore = null; genCache.clear(); closeSheet(); render();
    toast(n ? 'Backup restored' : 'Nothing was restored');
  },
  'hide-install'() { try { localStorage.setItem('keel:install-hint', 'off'); } catch (e) { /* fine */ } render(); },
  scrim(d, el, e) { if (e.target === el) closeSheet(); },
  'sheet-close'() { closeSheet(); },
};

// ---------- fields ----------
const LIMITS = { brunch: [1, 10], age: [18, 90], hFt: [4, 7], hIn: [0, 11], weight: [80, 500], goal: [80, 500], bump: [0, 400], proteinPerLb: [0.6, 1.2], people: [1, 8], homeK: [300, 1200], homeP: [10, 80] };
const FIELD = {
  weight(el) {
    if (!guard()) return;
    const w = Math.round(parseFloat(el.value) * 10) / 10;
    editDay(el.dataset.date, (day) => { if (w >= 60 && w <= 600) day.w = w; else delete day.w; });
    refreshSoon();
  },
  set(el) {
    if (!guard()) return;
    const key = el.dataset.key;
    let val = el.value;
    if (key === 'sex') val = val === 'female' ? 'female' : 'male';
    else if (key === 'activity') val = Math.max(0, Math.min(4, parseInt(val, 10) || 0));
    else if (key === 'pace') val = [0.5, 0.75, 1, 1.25, 1.5].includes(+val) ? +val : 1;
    else { const lim = LIMITS[key]; val = parseFloat(val); if (!isFinite(val)) val = state.S[key]; val = Math.max(lim[0], Math.min(lim[1], val)); if (['age', 'hFt', 'hIn', 'people', 'brunch', 'homeK', 'homeP', 'bump'].includes(key)) val = Math.round(val); }
    editSettings((S) => { S[key] = val; S.example = false; });
    genCache.clear(); refreshSoon();
  },
  'hab-goal'(el) {
    if (!guard()) return;
    const v = parseFloat(el.value);
    if (!isFinite(v) || v <= 0) { refreshSoon(); return; }
    editSettings((S) => { S.habits = clone(S.habits); S.habits[+el.dataset.i].goal = Math.min(24, v); });
    refreshSoon();
  },
  sort(el) { ui.filt.sort = el.value; refreshSoon(); },
  restore(el) {
    const file = el.files && el.files[0];
    el.value = '';
    if (!file || !guard()) return;
    const reader = new FileReader();
    reader.onerror = () => toast('Couldn’t read that file');
    reader.onload = () => {
      const b = readBackup(String(reader.result || ''));
      if (!b) { toast('That isn’t a Keel backup file'); return; }
      pendingRestore = b;
      const n = Object.keys(b.days).length;
      openSheet({ kind: 'confirm', title: 'Restore this backup?', yes: 'Restore', act: 'restore-go',
        text: 'Saved ' + (b.saved ? shortDate(b.saved.slice(0, 10)) : 'on an unknown date') + ', with ' + n + ' day' + (n === 1 ? '' : 's') + ' logged. It replaces your numbers and habits here, and overwrites any day that is also in the backup. Days only in this copy stay.' });
    };
    reader.readAsText(file);
  },
};
let noteTimer = 0;
function noteInput(el) {
  if (!canEdit()) return;
  clearTimeout(noteTimer);
  const date = el.dataset.date, id = el.dataset.id, text = el.value.slice(0, 2000);
  noteTimer = setTimeout(() => { editDay(date, (day) => { day.hab = day.hab || {}; if (text.trim()) day.hab[id] = text; else delete day.hab[id]; }); }, 500);
}

// Hand a file to the person: Claude's download capability inside Claude, the share sheet on a phone,
// a plain browser download elsewhere, and copyable text when none of those work.
function saveFile(filename, text, fallback) {
  if (downloads) return downloads.save({ filename, data: text }).then(() => true, (e) => { if (!e || e.code !== 'declined') fallback(); return false; });
  if (!window.claude) {
    try {
      const file = new File([text], filename, { type: /\.json$/.test(filename) ? 'application/json' : 'text/csv' });
      if (navigator.maxTouchPoints > 0 && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file] }).then(() => true, (e) => { if (!e || e.name !== 'AbortError') fallback(); return false; });
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return Promise.resolve(true);
    } catch (e) { /* fall through */ }
  }
  fallback();
  return Promise.resolve(false);
}
let pendingRestore = null;

function exportCsv() {
  const S = state.S, T = targetsOf(S);
  const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
  const head = ['Date', 'Day', 'Training day', 'Calorie target', 'Calories eaten', 'Protein eaten (g)', 'Weight (lb)'].concat(S.habits.map((h) => h.name + (h.unit ? ' (' + h.unit + ')' : '')));
  const lines = [head.map(q).join(',')];
  for (const date of Object.keys(state.days).sort()) {
    const v = dayView(date), day = v.day, hab = day.hab || {};
    lines.push([date, DOW[dowOf(date)], v.training ? 'Yes' : 'No', v.target, v.tot.ek, v.tot.ep, typeof day.w === 'number' ? day.w : '']
      .concat(S.habits.map((h) => (h.kind === 'check' ? (hab[h.id] ? 'Yes' : '') : hab[h.id] == null ? '' : hab[h.id]))).map(q).join(','));
  }
  if (lines.length === 1) { toast('Nothing logged yet'); return; }
  const csv = '\ufeff' + lines.join('\r\n');
  const fallback = () => openSheet({ kind: 'text', title: 'Your log as CSV', hint: 'Copy this and paste it into Excel, or save it as a .csv file.', text: lines.join('\n') });
  saveFile('keel-log-' + todayISO() + '.csv', csv, fallback).then((ok) => { if (ok) toast('Log saved. Open it in Excel'); });
}

// ---------- events and boot ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  fn(el.dataset, el, e);
});
document.addEventListener('change', (e) => { const f = e.target.dataset && e.target.dataset.field; if (f && FIELD[f]) FIELD[f](e.target); });
document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.field === 'note') noteInput(e.target); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheet) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'new-habit') ACT['hab-add']();
  if (e.key === 'Enter' && sheet && sheet.kind === 'quick' && /^qa-/.test(e.target.id)) ACT['quick-save']();
});
function route() {
  const t = (location.hash || '').replace('#', '');
  ui.tab = TABS.includes(t) ? t : 'today';
  if (sheet) closeSheet();
  render();
}
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.follow && ui.date !== todayISO()) { ui.date = todayISO(); ui.week = defaultWeek(); refresh(false); } });

setSync = (text) => { const el = $('#sync'); if (el) el.textContent = text || ''; };
onStoreChange = (settingsChanged) => { if (settingsChanged) genCache.clear(); refresh(false); };

function start(saved) {
  if (saved && saved.ui) { Object.assign(ui, saved.ui); ui.follow = ui.date === todayISO(); }
  const t = (location.hash || '').replace('#', '');
  if (TABS.includes(t)) ui.tab = t;
  render();
  initStore();
}
try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ ui: { tab: ui.tab, date: ui.date, week: ui.week, filt: ui.filt, range: ui.range } })); } catch (e) { /* optional */ }
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start); else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
