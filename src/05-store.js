/* ===== Keel store: state and saving =====
   Saves to the page's private per-person database when Claude provides one, so the log follows
   the person across phone and computer. Otherwise it keeps everything in this browser. */

const state = {
  S: withDefaults(null), // settings
  days: {},              // 'yyyy-mm-dd' -> { d, tr, plan, extra, hab, w }
  weeks: {},             // monday 'yyyy-mm-dd' -> { w, seed, chk }
  ready: false,          // true once saved data has loaded and edits are safe
  mode: 'boot',          // 'cloud' | 'local'
  readonly: false,
  offerImport: false,
};
const LOCAL_KEY = 'keel:local:v1'; // the store itself when there is no database
const CACHE_KEY = 'keel:cache:v1'; // a copy for a fast first paint when there is one
const clone = (o) => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function lsRead(key) { try { const t = localStorage.getItem(key); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
let lsTimer = 0;
function lsWrite() {
  clearTimeout(lsTimer);
  lsTimer = setTimeout(() => {
    try { localStorage.setItem(state.mode === 'local' ? LOCAL_KEY : CACHE_KEY, JSON.stringify({ S: state.S, days: state.days, weeks: state.weeks })); } catch (e) { /* storage may be unavailable */ }
  }, 250);
}
function applySaved(o) {
  if (!o) return;
  state.S = withDefaults(o.S);
  state.days = o.days || {};
  state.weeks = o.weeks || {};
}

let refs = null;
let downloads = null;
const dirty = new Set();
const writers = {};
let onStoreChange = () => {};
let setSync = () => {};

function goLocal() {
  applySaved(lsRead(LOCAL_KEY));
  state.mode = 'local'; state.ready = true;
  setSync('Saved on this device');
  onStoreChange(true);
}

// A snapshot the store has not confirmed (fromCache) can add or update, never remove:
// "not found in a cached copy" does not mean "not stored".
function mergeRemote(local, next, prefix, confirmed) {
  let changed = false;
  const ids = new Set(Object.keys(local).concat(Object.keys(next)));
  for (const id of ids) {
    if (dirty.has(prefix + id)) continue;
    if (id in next) { if (!same(local[id], next[id])) { local[id] = next[id]; changed = true; } }
    else if (confirmed && id in local) { delete local[id]; changed = true; }
  }
  return changed;
}

async function initStore() {
  applySaved(lsRead(CACHE_KEY));
  onStoreChange(true);
  if (!window.claude || typeof window.claude.use !== 'function') return goLocal();
  setSync('Loading your log…');
  const slow = setTimeout(() => { if (!state.ready) setSync('Can’t reach your saved data yet'); }, 10000);
  let db = null, uid = null;
  try {
    const got = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    db = got[0];
    uid = got[1] ? await got[1].id() : null;
    window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});
  } catch (e) { /* fall through to local */ }
  if (!db || !uid) { clearTimeout(slow); return goLocal(); }

  state.mode = 'cloud';
  const base = db.doc('data/users/' + uid + '/profile');
  refs = { base, days: base.collection('days'), weeks: base.collection('weeks') };
  const got = { p: false, d: false, w: false };
  let profileExists = false;
  const settle = () => {
    if (state.ready || !(got.p && got.d && got.w)) return;
    state.ready = true; clearTimeout(slow); setSync('');
    const local = lsRead(LOCAL_KEY);
    state.offerImport = !profileExists && !Object.keys(state.days).length && !!local && (Object.keys(local.days || {}).length > 0 || (local.S && !local.S.example));
    lsWrite();
    onStoreChange(true);
  };
  const fail = (e) => {
    clearTimeout(slow);
    state.readonly = true;
    setSync(e && e.code === 'revoked' ? 'Access changed. Reload to reconnect' : 'Sync stopped. Reload to reconnect');
    onStoreChange(true);
  };
  base.onSnapshot((snap) => {
    if (!dirty.has('profile') && (snap.exists || !snap.metadata.fromCache)) {
      const next = snap.exists ? withDefaults(clone(snap.data())) : withDefaults(null);
      if (!same(next, state.S)) { state.S = next; onStoreChange(true); }
    }
    if (!snap.metadata.fromCache) { profileExists = snap.exists; got.p = true; settle(); }
  }, fail);
  refs.days.orderBy('d', 'desc').limit(400).onSnapshot((snap) => {
    const next = {};
    for (const doc of snap.docs) next[doc.id] = clone(doc.data());
    const changed = mergeRemote(state.days, next, 'd:', !snap.metadata.fromCache);
    if (!snap.metadata.fromCache) { got.d = true; settle(); }
    if (changed) { lsWrite(); onStoreChange(false); }
  }, fail);
  refs.weeks.orderBy('w', 'desc').limit(30).onSnapshot((snap) => {
    const next = {};
    for (const doc of snap.docs) next[doc.id] = clone(doc.data());
    const changed = mergeRemote(state.weeks, next, 'w:', !snap.metadata.fromCache);
    if (!snap.metadata.fromCache) { got.w = true; settle(); }
    if (changed) { lsWrite(); onStoreChange(true); }
  }, fail);
}

// ---------- writes: one at a time per document, only after a change ----------
function touch(key) {
  lsWrite();
  if (state.mode !== 'cloud' || state.readonly) return;
  dirty.add(key);
  const w = writers[key] || (writers[key] = { t: 0, busy: false, again: false });
  clearTimeout(w.t);
  w.t = setTimeout(() => flush(key), 450);
  setSync('Saving…');
}
function docFor(key) {
  if (key === 'profile') return [refs.base, state.S];
  const id = key.slice(2);
  return key[0] === 'd' ? [refs.days.doc(id), state.days[id]] : [refs.weeks.doc(id), state.weeks[id]];
}
async function flush(key, retried) {
  const w = writers[key];
  if (w.busy) { w.again = true; return; }
  w.busy = true;
  const pair = docFor(key);
  try {
    if (pair[1] == null) await pair[0].delete(); else await pair[0].set(clone(pair[1]));
  } catch (e) {
    w.busy = false;
    if (e && e.code === 'unavailable' && !retried) { setTimeout(() => flush(key, true), 800 + Math.random() * 1200); return; }
    dirty.delete(key);
    const code = e && e.code;
    if (code === 'quota_exceeded') setSync('Storage is full. Nothing new can be saved');
    else { state.readonly = true; setSync('Can’t save from this view'); onStoreChange(true); }
    return;
  }
  w.busy = false;
  if (w.again) { w.again = false; return flush(key); }
  dirty.delete(key);
  if (!dirty.size) setSync('Saved');
}

const canEdit = () => state.ready && !state.readonly;
function editDay(date, fn) {
  if (!canEdit()) return false;
  const d = state.days[date] || (state.days[date] = { d: date });
  fn(d); d.d = date;
  touch('d:' + date);
  return true;
}
function editWeek(mon, fn) {
  if (!canEdit()) return false;
  const w = state.weeks[mon] || (state.weeks[mon] = { w: mon, seed: 0 });
  fn(w); w.w = mon;
  touch('w:' + mon);
  return true;
}
function editSettings(fn) {
  if (!canEdit()) return false;
  fn(state.S);
  touch('profile');
  return true;
}
// Move a log kept in this browser into the account's database (asked for by the person, never on load).
function importLocal() {
  const local = lsRead(LOCAL_KEY);
  if (!local || !canEdit()) return 0;
  applySaved(local);
  const keys = ['profile'].concat(Object.keys(state.days).map((d) => 'd:' + d), Object.keys(state.weeks).map((w) => 'w:' + w));
  keys.forEach((k, i) => setTimeout(() => touch(k), i * 160));
  state.offerImport = false;
  return keys.length;
}

// ---------- backup and restore: one file holding everything, to keep safe or carry to another copy ----------
function backupData() {
  return { app: 'keel', v: 1, saved: new Date().toISOString(), S: state.S, days: state.days, weeks: state.weeks };
}
function readBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch (e) { return null; }
  if (!b || b.app !== 'keel' || typeof b.S !== 'object' || !b.S) return null;
  const isDate = (k) => /^\d{4}-\d\d-\d\d$/.test(k);
  const pick = (o) => { const out = {}; for (const k of Object.keys(o || {})) if (isDate(k) && o[k] && typeof o[k] === 'object') out[k] = o[k]; return out; };
  return { saved: typeof b.saved === 'string' ? b.saved : '', S: b.S, days: pick(b.days), weeks: pick(b.weeks) };
}
function restoreBackup(b) {
  if (!canEdit()) return 0;
  state.S = withDefaults(b.S);
  for (const d of Object.keys(b.days)) state.days[d] = Object.assign({}, b.days[d], { d });
  for (const w of Object.keys(b.weeks)) state.weeks[w] = Object.assign({}, b.weeks[w], { w });
  const keys = ['profile'].concat(Object.keys(b.days).map((d) => 'd:' + d), Object.keys(b.weeks).map((w) => 'w:' + w));
  if (state.mode === 'cloud') keys.forEach((k, i) => setTimeout(() => touch(k), i * 160)); else lsWrite();
  return keys.length;
}
