/* ===== Keel core: pure logic (no DOM) ===== */

// ---------- lookups ----------
const ING = {};
for (const [key, r] of Object.entries(ING_ROWS)) {
  ING[key] = { key, name: r[0], sec: r[1], unit: r[2], k: r[3], p: r[4], c: r[5], f: r[6], pack: r[7], per: r[8], mode: r[9], staple: !!r[10], note: r[11] };
}
const MEALS = {};
for (const m of MEAL_ROWS) {
  let k = 0, p = 0, c = 0, f = 0;
  for (const [key, q] of m.ing) { const g = ING[key]; k += g.k * q; p += g.p * q; c += g.c * q; f += g.f * q; }
  m.k = Math.round(k); m.p = Math.round(p); m.c = Math.round(c); m.f = Math.round(f);
  MEALS[m.id] = m;
}
const TYPE_NAME = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'Snack' };
const mealsOf = (type) => MEAL_ROWS.filter((m) => m.type === type);
const hasTag = (m, t) => m.tags.includes(t);

// ---------- dates (local time, ISO yyyy-mm-dd strings) ----------
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const parseISO = (s) => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2], 12); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); };
const dowOf = (s) => (parseISO(s).getDay() + 6) % 7; // 0 = Monday ... 6 = Sunday
const mondayOf = (s) => addDays(s, -dowOf(s));
const todayISO = () => isoOf(new Date());
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (s) => { const d = parseISO(s); return MONTHS[d.getMonth()] + ' ' + d.getDate(); };
const dayLabel = (s) => DOW[dowOf(s)] + ', ' + shortDate(s);
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);

// ---------- settings ----------
const ACTIVITY = [
  ['Mostly sitting, little exercise', 1.2],
  ['Light: 1 to 3 workouts a week', 1.375],
  ['Moderate: 3 to 5 hard workouts a week', 1.55],
  ['Very active: 6 to 7 hard workouts a week', 1.725],
  ['Athlete: two sessions a day', 1.9],
];
const DEFAULT_HABITS = [
  { id: 'water', kind: 'count', name: 'Water', unit: 'cups', goal: 10, on: true },
  { id: 'sleep', kind: 'hours', name: 'Sleep', unit: 'hours', goal: 7.5, on: true },
  { id: 'stretch', kind: 'check', name: 'Stretching or mobility', on: true },
  { id: 'meditate', kind: 'check', name: 'Meditation or breathing', on: true },
  { id: 'read', kind: 'check', name: 'Reading', on: true },
  { id: 'journal', kind: 'note', name: 'Journal or gratitude', on: true },
];
const DEFAULT_SETTINGS = {
  v: 1,
  example: true, // true until the person saves their own numbers
  sex: 'male', age: 40, hFt: 5, hIn: 10, weight: 205, goal: 185,
  activity: 2, pace: 1, bump: 150, proteinPerLb: 0.9,
  trainDays: [0, 1, 3, 5], // Mon Tue Thu Sat
  lunchDays: [0, 1, 2, 3, 4], // days a packed lunch is needed
  cookDays: [1, 5], // nights the person cooks dinner
  people: 2, // people eating on cook nights
  homeK: 650, homeP: 35, // estimate for a dinner cooked by someone else
  kidWeekend: true, // Saturday and Sunday breakfasts come from the kid-friendly set
  brunch: 3, // people at those weekend breakfasts
  habits: DEFAULT_HABITS,
};
function withDefaults(s) {
  const out = JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_SETTINGS, s || {})));
  if (!Array.isArray(out.habits) || !out.habits.length) out.habits = JSON.parse(JSON.stringify(DEFAULT_HABITS));
  for (const k of ['trainDays', 'lunchDays', 'cookDays']) if (!Array.isArray(out[k])) out[k] = DEFAULT_SETTINGS[k].slice();
  return out;
}

const round10 = (n) => Math.round(n / 10) * 10;
function targetsOf(S) {
  const kg = S.weight * 0.45359237;
  const cm = (S.hFt * 12 + S.hIn) * 2.54;
  const bmr = 10 * kg + 6.25 * cm - 5 * S.age + (S.sex === 'female' ? -161 : 5); // Mifflin-St Jeor
  const tdee = bmr * ACTIVITY[S.activity][1];
  const floor = S.sex === 'female' ? 1200 : 1500;
  const toGo = Math.max(0, S.weight - S.goal);
  const deficit = toGo > 0 ? S.pace * 500 : 0; // about 3,500 kcal per pound
  const raw = tdee - deficit;
  const avg = Math.max(floor, round10(raw));
  const T = S.trainDays.length;
  const flat = T === 0 || T === 7;
  const train = flat ? avg : round10(avg + S.bump);
  const rest = flat ? avg : Math.max(floor, round10(avg - (S.bump * T) / (7 - T)));
  const protein = Math.round(S.goal * S.proteinPerLb);
  return {
    bmr: round10(bmr), tdee: round10(tdee), deficit, avg, train, rest, protein, floor,
    floored: raw < floor, fast: toGo > 0 && S.pace / S.weight > 0.01,
    toGo, weeks: toGo > 0 ? Math.ceil(toGo / S.pace) : 0,
  };
}
const isTraining = (date, day, S) => (day && typeof day.tr === 'boolean' ? day.tr : S.trainDays.includes(dowOf(date)));
const targetFor = (date, day, S, T) => (isTraining(date, day, S) ? T.train : T.rest);

// How many people a recipe is cooked for: cook-night dinners and weekend family breakfasts feed the table.
function tableOf(m, S) {
  if (!m) return 1;
  if (m.type === 'd') return Math.max(1, S.people || 1);
  if (hasTag(m, 'kid')) return Math.max(1, S.brunch || 1);
  return 1;
}

// ---------- plan items ----------
const HOME_LEVELS = { light: [0.7, 0.85, 'Light'], typical: [1, 1, 'Typical'], hearty: [1.3, 1.15, 'Hearty'] };
function itemInfo(item, S) {
  if (!item) return null;
  if (item.id === 'home') {
    const lv = HOME_LEVELS[item.lvl] || HOME_LEVELS.typical;
    return { name: 'Home dinner', k: Math.round(S.homeK * lv[0]), p: Math.round(S.homeP * lv[1]), home: true, lvl: item.lvl || 'typical' };
  }
  const m = MEALS[item.id];
  if (!m) return { name: 'Removed meal', k: 0, p: 0 };
  const s = item.s || 1;
  return { name: m.name, k: Math.round(m.k * s), p: Math.round(m.p * s), s, meal: m };
}
// flat list of a day's plan: [{slot, idx, item, info}]
function planRows(plan, S) {
  const rows = [];
  if (!plan) return rows;
  for (const slot of ['b', 'l', 'd']) if (plan[slot]) rows.push({ slot, idx: 0, item: plan[slot], info: itemInfo(plan[slot], S) });
  (plan.sn || []).forEach((it, i) => rows.push({ slot: 's', idx: i, item: it, info: itemInfo(it, S) }));
  return rows;
}
function dayTotals(plan, extras, S) {
  let k = 0, p = 0, ek = 0, ep = 0;
  for (const r of planRows(plan, S)) { k += r.info.k; p += r.info.p; if (r.item.done) { ek += r.info.k; ep += r.info.p; } }
  for (const x of extras || []) { k += x.k || 0; p += x.p || 0; ek += x.k || 0; ep += x.p || 0; }
  return { k, p, ek, ep };
}
function dayStatus(tot, target, protein) {
  if (tot.k === 0) return { key: 'empty', text: 'Nothing planned' };
  if (tot.k < target * 0.93) return { key: 'under', text: 'Under by ' + fmtInt(target - tot.k) };
  if (tot.k > target * 1.07) return { key: 'over', text: 'Over by ' + fmtInt(tot.k - target) };
  if (tot.p < protein * 0.9) return { key: 'lowp', text: 'Low protein' };
  return { key: 'ok', text: 'On target' };
}

// ---------- seeded random ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function shuffled(arr, rng) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- week generator ----------
// Builds a suggested week: two smoothies rotating on weekdays, packed lunches cooked in
// batches of up to three days, home dinners except on cook nights, snacks sized to the target.
const TUNA_CAP = 3; // servings of canned tuna a week
function genWeek(mon, S, seed, trainingOf) {
  const rng = mulberry32(hashStr(mon + '#' + (seed || 0)));
  const T = targetsOf(S);
  const dates = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i));
  const isTr = (i) => (trainingOf ? trainingOf(dates[i]) : S.trainDays.includes(i));
  const tgt = (i) => (isTr(i) ? T.train : T.rest);
  let tuna = 0;
  const tunaOk = (m, n) => !hasTag(m, 'tuna') || tuna + n <= TUNA_CAP;

  // breakfast
  const smoothies = shuffled(mealsOf('b').filter((m) => hasTag(m, 'smoothie') && !hasTag(m, 'kid')), rng);
  const slow = shuffled(mealsOf('b').filter((m) => !hasTag(m, 'smoothie') && !hasTag(m, 'kid')), rng);
  const A = smoothies[0], B = smoothies[1];
  const bfast = [A, B, A, B, A, slow[0], B].map((m) => m.id);
  if (S.kidWeekend) { // its own random stream, so turning this on or off leaves the rest of the week alone
    const kid = shuffled(mealsOf('b').filter((m) => hasTag(m, 'kid')), mulberry32(hashStr(mon + '#' + (seed || 0) + '#kid')));
    if (kid.length > 1) { bfast[5] = kid[0].id; bfast[6] = kid[1].id; }
  }

  // lunch: batches for packed-lunch days, quick assembles for the rest
  const work = S.lunchDays.slice().sort((a, b) => a - b);
  const chunks = [];
  for (const d of work) {
    const last = chunks[chunks.length - 1];
    if (last && last.length < 3 && d === last[last.length - 1] + 1) last.push(d); else chunks.push([d]);
  }
  const batchPool = shuffled(mealsOf('l').filter((m) => hasTag(m, 'batch')), rng);
  const lunch = new Array(7).fill(null);
  const batches = [];
  const usedMains = [];
  const usedLunch = new Set();
  for (const ch of chunks) {
    let pick = batchPool.find((m) => !usedLunch.has(m.id) && m.keeps >= ch.length && tunaOk(m, ch.length) && !usedMains.includes(m.main))
      || batchPool.find((m) => !usedLunch.has(m.id) && m.keeps >= ch.length && tunaOk(m, ch.length))
      || batchPool[0];
    usedLunch.add(pick.id); usedMains.push(pick.main);
    if (hasTag(pick, 'tuna')) tuna += ch.length;
    for (const d of ch) lunch[d] = pick.id;
    batches.push({ id: pick.id, days: ch.slice() });
  }
  const quickPool = shuffled(mealsOf('l').filter((m) => hasTag(m, 'assemble') || hasTag(m, 'nocook')), rng);
  for (let i = 0; i < 7; i++) {
    if (lunch[i]) continue;
    const pick = quickPool.find((m) => !usedLunch.has(m.id) && tunaOk(m, 1)) || quickPool[0];
    usedLunch.add(pick.id);
    if (hasTag(pick, 'tuna')) tuna += 1;
    lunch[i] = pick.id;
  }

  // dinner
  const dinPool = shuffled(mealsOf('d'), rng);
  const usedDin = new Set();
  const dinner = dates.map((_, i) => {
    if (!S.cookDays.includes(i)) return { id: 'home', lvl: 'typical' };
    const lm = MEALS[lunch[i]];
    const clash = (m) => m.main === lm.main || (m.style && m.style === lm.style);
    const pick = dinPool.find((m) => !usedDin.has(m.id) && !clash(m)) || dinPool.find((m) => !usedDin.has(m.id)) || dinPool[0];
    usedDin.add(pick.id);
    return { id: pick.id, s: 1 };
  });

  // lunch portion per batch: the largest that still fits the leanest day it covers.
  // Quick-assemble lunches stay at one portion (nobody packs 1¼ wraps).
  const lunchSize = new Array(7).fill(1);
  const sizeFor = (id, days, sizes) => {
    const m = MEALS[id];
    for (const s of sizes) {
      const fits = days.every((i) => MEALS[bfast[i]].k + m.k * s + itemInfo(dinner[i], S).k + 190 <= tgt(i) * 1.03);
      if (fits) return s;
    }
    return sizes[sizes.length - 1];
  };
  // every lunch is sized as a group: cooked batches, plus single days for the quick ones
  const groups = batches.map((b) => ({ id: b.id, days: b.days, batch: b }));
  for (let i = 0; i < 7; i++) if (!work.includes(i)) groups.push({ id: lunch[i], days: [i] });
  for (const g of groups) {
    g.s = hasTag(MEALS[g.id], 'assemble') ? 1 : sizeFor(g.id, g.days, [1.25, 1, 0.75]);
    for (const d of g.days) lunchSize[d] = g.s;
  }

  // snacks, then small adjustments to dinner
  const pre = mealsOf('s').filter((m) => hasTag(m, 'pre'));
  const post = mealsOf('s').filter((m) => hasTag(m, 'post'));
  const allSn = mealsOf('s');
  const isPowder = (m) => m.ing.some((x) => x[0] === 'protein');
  const tunaAfterLunch = tuna;
  const build = () => {
    tuna = tunaAfterLunch;
    const rng2 = mulberry32(hashStr(mon + '#' + (seed || 0) + '#snacks'));
    const used = {};
    const days = {}, under = [];
    for (let i = 0; i < 7; i++) {
      const target = tgt(i);
      const maxSn = target > 2700 ? 4 : 3;
      const sn = [];
      const base = MEALS[bfast[i]];
      const lun = MEALS[lunch[i]];
      const dItem = Object.assign({}, dinner[i]);
      const sum = () => {
        const din = itemInfo(dItem, S);
        return sn.reduce((a, m) => ({ k: a.k + m.k, p: a.p + m.p }),
          { k: base.k + Math.round(lun.k * lunchSize[i]) + din.k, p: base.p + Math.round(lun.p * lunchSize[i]) + din.p });
      };
      const canAdd = (m) => !sn.includes(m) && tunaOk(m, 1);
      const powderMax = isPowder(base) ? 1 : 2; // a smoothie breakfast already carries one scoop
      const add = (m) => { sn.push(m); used[m.id] = (used[m.id] || 0) + 1; if (hasTag(m, 'tuna')) tuna += 1; };
      const drop = (m) => { sn.splice(sn.indexOf(m), 1); used[m.id] -= 1; if (hasTag(m, 'tuna')) tuna -= 1; };
      const leastUsed = (pool) => shuffled(pool, rng2).sort((a, b) => (used[a.id] || 0) - (used[b.id] || 0))[0];
      if (isTr(i)) { add(leastUsed(pre)); add(leastUsed(post)); }
      let guard = 0;
      while (sum().k < target * 0.96 && sn.length < maxSn && guard++ < 8) {
        const t = sum();
        const gap = target - t.k, pgap = T.protein - t.p;
        const hasPowder = sn.filter(isPowder).length >= powderMax;
        const timed = (m) => !isTr(i) && (hasTag(m, 'pre') || hasTag(m, 'post'));
        const repeat = (m) => m.main !== 'plant' && (m.main === lun.main || (MEALS[dItem.id] && MEALS[dItem.id].main === m.main));
        const score = (m) => Math.abs(gap - m.k) - (pgap > 0 ? m.p * 3 : 0) + 45 * (used[m.id] || 0) + (hasPowder && isPowder(m) ? 150 : 0) + (timed(m) ? 220 : 0) + (repeat(m) ? 90 : 0);
        const cands = shuffled(allSn.filter(canAdd), rng2).sort((a, b) => score(a) - score(b));
        if (!cands.length) break;
        add(cands[0]);
      }
      guard = 0;
      while (sum().k > target * 1.05 && sn.length > 0 && guard++ < 8) {
        const t = sum();
        drop(sn.slice().sort((a, b) => Math.abs(target - (t.k - a.k)) - Math.abs(target - (t.k - b.k)))[0]);
      }
      if (dItem.id === 'home') {
        if (sum().k > target * 1.05) dItem.lvl = 'light';
        else if (sum().k < target * 0.95 && sum().k + S.homeK * 0.3 <= target * 1.03) dItem.lvl = 'hearty';
      } else {
        for (const s of [1.25, 1.5]) if (sum().k < target * 0.95 && sum().k + MEALS[dItem.id].k * 0.25 <= target * 1.02) dItem.s = s;
      }
      // still short: one more snack is easier than a bigger everything
      if (sum().k < target * 0.95 && sn.length < 4) {
        const gap = target - sum().k;
        const cands = shuffled(allSn.filter(canAdd), rng2).filter((m) => m.k <= gap + target * 0.03)
          .sort((a, b) => (Math.abs(gap - a.k) + 45 * (used[a.id] || 0)) - (Math.abs(gap - b.k) + 45 * (used[b.id] || 0)));
        if (cands.length) add(cands[0]);
      }
      // short on protein: trade the weakest snack for a stronger one of similar size
      if (sum().p < T.protein * 0.9) {
        for (const m of sn.slice().sort((a, b) => a.p - b.p)) {
          const others = sn.filter((x) => x !== m);
          const swap = allSn.filter((r) => canAdd(r) && r.p > m.p + 5 && Math.abs(r.k - m.k) <= 70 && !(isPowder(r) && others.filter(isPowder).length >= powderMax)
            && !(!isTr(i) && (hasTag(r, 'pre') || hasTag(r, 'post'))))
            .sort((a, b) => b.p - a.p)[0];
          if (swap) { drop(m); add(swap); }
          if (sum().p >= T.protein * 0.9) break;
        }
      }
      under[i] = sum().k < target * 0.95;
      days[dates[i]] = {
        b: { id: bfast[i], s: 1 },
        l: { id: lunch[i], s: lunchSize[i] },
        d: dItem,
        sn: sn.map((m) => ({ id: m.id, s: 1 })),
      };
    }
    return { days, under };
  };
  let res = build();
  let bumped = false;
  for (const g of groups) {
    const short = g.days.filter((i) => res.under[i]).length;
    if (g.s === 1.25 && short * 2 >= g.days.length) { g.s = 1.5; for (const d of g.days) lunchSize[d] = 1.5; bumped = true; }
  }
  if (bumped) res = build();
  return { days: res.days, batches: groups.filter((g) => g.batch).map((g) => ({ id: g.id, s: g.s, days: g.days.map((d) => dates[d]) })) };
}

// Re-size one day's snacks after its target changes (training switched on or off). Eaten snacks stay.
function refitSnacks(plan, target, training, S, T) {
  const items = (plan.sn || []).filter((x) => MEALS[x.id]);
  const byMeal = new Map(items.map((x) => [MEALS[x.id], x]));
  const sn = items.map((x) => MEALS[x.id]);
  const locked = (m) => byMeal.has(m) && byMeal.get(m).done;
  let fixedK = 0, fixedP = 0;
  for (const slot of ['b', 'l', 'd']) { const info = itemInfo(plan[slot], S); if (info) { fixedK += info.k; fixedP += info.p; } }
  const sum = () => sn.reduce((a, m) => ({ k: a.k + m.k, p: a.p + m.p }), { k: fixedK, p: fixedP });
  const isPowder = (m) => m.ing.some((x) => x[0] === 'protein');
  const pool = mealsOf('s');
  const free = (m) => !sn.includes(m);
  if (training) {
    if (!sn.some((m) => hasTag(m, 'pre'))) sn.push(pool.find((m) => hasTag(m, 'pre') && free(m)));
    if (!sn.some((m) => hasTag(m, 'post'))) sn.push(pool.find((m) => hasTag(m, 'post') && free(m)));
  }
  let guard = 0;
  while (sum().k < target * 0.96 && sn.length < 4 && guard++ < 8) {
    const t = sum(), gap = target - t.k, pgap = T.protein - t.p, hasPowder = sn.some(isPowder);
    const timed = (m) => !training && (hasTag(m, 'pre') || hasTag(m, 'post'));
    const score = (m) => Math.abs(gap - m.k) - (pgap > 0 ? m.p * 3 : 0) + (hasPowder && isPowder(m) ? 150 : 0) + (hasTag(m, 'tuna') ? 40 : 0) + (timed(m) ? 220 : 0);
    const c = pool.filter(free).sort((a, b) => score(a) - score(b))[0];
    if (!c) break;
    sn.push(c);
  }
  guard = 0;
  while (sum().k > target * 1.05 && guard++ < 8) {
    const t = sum();
    const loose = sn.filter((m) => !locked(m));
    if (!loose.length) break;
    const worst = loose.sort((a, b) => Math.abs(target - (t.k - a.k)) - Math.abs(target - (t.k - b.k)))[0];
    sn.splice(sn.indexOf(worst), 1);
  }
  plan.sn = sn.map((m) => byMeal.get(m) || { id: m.id, s: 1 });
  return plan;
}

// Batches as they stand in the final plans (after any edits): runs of the same lunch on consecutive days.
function lunchBatches(dates, planOf) {
  const out = [];
  for (const d of dates) {
    const p = planOf(d);
    const it = p && p.l;
    if (!it || !MEALS[it.id]) continue;
    const last = out[out.length - 1];
    if (last && last.id === it.id && addDays(last.days[last.days.length - 1], 1) === d && last.days.length < (MEALS[it.id].keeps || 1)) {
      last.days.push(d); last.portions += it.s || 1;
    } else out.push({ id: it.id, days: [d], portions: it.s || 1 });
  }
  return out;
}

// ---------- groceries ----------
function groceryNeeds(dates, planOf, S) {
  const need = {};
  for (const d of dates) {
    const p = planOf(d);
    if (!p) continue;
    for (const r of planRows(p, S)) {
      const m = r.info.meal;
      if (!m) continue;
      const mult = (r.item.s || 1) + tableOf(m, S) - 1; // everyone else at the table gets one serving
      for (const [key, q] of m.ing) need[key] = (need[key] || 0) + q * mult;
    }
  }
  return need;
}
function buyText(g, qty) {
  if (g.mode === 'lb') { const lb = Math.ceil(qty / 16 / 0.25 - 1e-9) * 0.25; return fmtNum(lb) + ' lb'; }
  if (g.mode === 'each') return String(Math.ceil(qty - 1e-9));
  const n = Math.max(1, Math.ceil(qty / g.per - 1e-9));
  return g.pack ? n + ' × ' + g.pack : String(n);
}
function groceryList(dates, planOf, S) {
  const need = groceryNeeds(dates, planOf, S);
  const groups = SECTIONS.map((sec) => ({ sec, rows: [] }));
  const pantry = [];
  for (const key of Object.keys(ING)) {
    const q = need[key];
    if (!q) continue;
    const g = ING[key];
    const row = { key, name: g.name, need: fmtQty(q) + (g.unit ? ' ' + plural(g.unit, q) : ''), buy: buyText(g, q), note: g.note, flag: /^(Check label|Pea or soy)/.test(g.note) };
    if (g.staple) pantry.push(row); else groups.find((x) => x.sec === g.sec).rows.push(row);
  }
  return { groups: groups.filter((x) => x.rows.length), pantry };
}

// ---------- formatting ----------
function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }
function fmtNum(n) { return String(Math.round(n * 100) / 100); }
const FRACS = { 0.25: '¼', 0.5: '½', 0.75: '¾', 0.33: '⅓', 0.67: '⅔' };
function fmtQty(q) {
  if (q >= 10) return String(Math.round(q));
  const r = Math.round(q * 4) / 4;
  const whole = Math.floor(r + 1e-9), frac = Math.round((r - whole) * 100) / 100;
  if (r === 0) return '¼';
  if (!frac) return String(whole);
  return (whole ? whole + ' ' : '') + (FRACS[frac] || frac);
}
function plural(unit, q) {
  if (q <= 1.001) return unit;
  if (['cup', 'scoop', 'slice', 'can', 'clove', 'handful'].includes(unit)) return unit === 'handful' ? 'handfuls' : unit + 's';
  return unit;
}
function ingLine(key, q) {
  const g = ING[key];
  const name = g.name.charAt(0).toLowerCase() + g.name.slice(1);
  return fmtQty(q) + ' ' + (g.unit ? plural(g.unit, q) + ' ' : '') + name;
}
function sizeLabel(s) { return s && s !== 1 ? '× ' + fmtNum(s) : ''; }

// ---------- habits ----------
function habitDone(h, val) {
  if (h.kind === 'count' || h.kind === 'hours') return typeof val === 'number' && val >= h.goal;
  if (h.kind === 'note') return typeof val === 'string' && val.trim().length > 0;
  return !!val;
}
function habitLogged(h, val) {
  if (h.kind === 'count' || h.kind === 'hours') return typeof val === 'number' && val > 0;
  return habitDone(h, val);
}
// consecutive days done, ending today (or yesterday if today is not done yet)
function streakOf(h, dayOf, today) {
  let n = 0, d = today;
  const v0 = (dayOf(d) || {}).hab || {};
  if (!habitDone(h, v0[h.id])) d = addDays(d, -1);
  for (let i = 0; i < 400; i++) {
    const v = (dayOf(d) || {}).hab || {};
    if (!habitDone(h, v[h.id])) break;
    n++; d = addDays(d, -1);
  }
  return n;
}

// ---------- weight ----------
function weightSeries(dayMap) {
  const pts = Object.keys(dayMap).filter((d) => typeof dayMap[d].w === 'number' && dayMap[d].w > 0).sort().map((d) => ({ d, w: dayMap[d].w }));
  for (let i = 0; i < pts.length; i++) {
    let sum = 0, n = 0;
    for (let j = i; j >= 0 && daysBetween(pts[j].d, pts[i].d) < 7; j--) { sum += pts[j].w; n++; }
    pts[i].avg = sum / n;
  }
  return pts;
}

if (typeof module !== 'undefined') {
  module.exports = { tableOf, refitSnacks, ING, MEALS, MEAL_ROWS, targetsOf, genWeek, groceryList, lunchBatches, dayTotals, dayStatus, planRows, itemInfo, withDefaults, DEFAULT_SETTINGS, addDays, mondayOf, dowOf, fmtQty, ingLine, weightSeries, streakOf, habitDone, isoOf, todayISO, mealsOf };
}
