/* وِرد | Wird — interactive prototype. Vanilla JS, hash routing, state in localStorage (this browser only). */
(function () {
'use strict';
const RAW = window.WIRD_DATA, L = window.WIRD_I18N, G = window.WirdGarden;
/* Content: the final content file (wird_content_final.json) is loaded verbatim as window.WIRD_DATA. */
const W = ['m', 'e', 's'], CAT = {m: 'morning', e: 'evening', s: 'sleep'};
const GOALS = {m: ['m'], me: ['m', 'e'], mes: ['m', 'e', 's']};
const KEY = 'wird.prototype.v2.internal', DAY = 864e5, EPOCH = '2026-12-07'; // key kept so earlier progress and plants carry over

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((parse(a) - parse(b)) / DAY);
let TODAY = iso(new Date());
const kindOf = (s) => G.KINDS[(((diff(s, EPOCH) + 1) % 9) + 9) % 9];

/* ---------- state ---------- */
let storageOK = true;
let lastStored;
function save() {
  const next = JSON.stringify(S);
  if (next === lastStored) return;
  try {
    localStorage.setItem(KEY, next);
    lastStored = next;
    storageOK = true;
  } catch { storageOK = false; }
}
function fresh(lang) {
  return {v: 1, lang: lang || 'ar', theme: 'system', size: 'm', auto: true, haptics: true,
    goals: [{from: TODAY, g: 'me'}], days: {}, started: TODAY,
    rem: {m: {on: true, t: '06:00'}, e: {on: true, t: '16:30'}, s: {on: false, t: '22:30'}}, fired: {},
    acct: null, prompted: false, scenario: null, focus: false, cal: 'h'};
}
const SIZES = {s: 22, m: 26, l: 32}, SIZE_ORDER = ['s', 'm', 'l'];
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
const validTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
function counters(raw) {
  return Object.fromEntries(Object.entries(record(raw) ? raw : {}).filter(([id, n]) => /^[a-zA-Z0-9_-]+$/.test(id) && natural(n)));
}
function restore(raw) {
  const state = fresh('ar');
  if (!record(raw) || raw.v !== 1) return state;
  if (typeof raw.lang === 'string' && Object.hasOwn(L, raw.lang)) state.lang = raw.lang;
  if (['system', 'light', 'dark'].includes(raw.theme)) state.theme = raw.theme;
  if (SIZE_ORDER.includes(raw.size)) state.size = raw.size;
  else if (typeof raw.size === 'number') state.size = raw.size <= 23 ? 's' : raw.size >= 29 ? 'l' : 'm';
  if (raw.cal === 'g') state.cal = 'g';
  for (const k of ['auto', 'haptics', 'trans', 'focus', 'prompted']) {
    if (typeof raw[k] === 'boolean') state[k] = raw[k];
  }
  if ([0, 33, 100].includes(raw.ftg)) state.ftg = raw.ftg;
  if (natural(raw.ms)) state.ms = raw.ms;
  if (SCEN.includes(raw.scenario)) state.scenario = raw.scenario;
  if (['email', 'google'].includes(raw.acct?.via)) state.acct = {via: raw.acct.via};
  if (Array.isArray(raw.goals)) state.goals = raw.goals.filter(g => validDate(g?.from) && typeof g.g === 'string' && Object.hasOwn(GOALS, g.g));
  for (const w of W) {
    const reminder = raw.rem?.[w];
    if (typeof reminder?.on === 'boolean') state.rem[w].on = reminder.on;
    if (validTime(reminder?.t)) state.rem[w].t = reminder.t;
  }
  state.fired = Object.fromEntries(Object.entries(record(raw.fired) ? raw.fired : {}).filter(([k,v]) => W.includes(k.slice(-1)) && validDate(k.slice(0,-1)) && v === 1));
  if (validDate(raw.free?.d)) state.free = {d: raw.free.d, c: counters(raw.free.c)};
  state.started = validDate(raw.started) ? raw.started : TODAY;
  for (const [date, day] of Object.entries(record(raw.days) ? raw.days : {})) {
    if (!validDate(date) || !record(day)) continue;
    for (const w of W) {
      const r = day[w];
      if (!record(r)) continue;
      if (!state.days[date]) state.days[date] = {};
      state.days[date][w] = {c: counters(r.c), i: natural(r.i) ? r.i : 0, done: r.done === true};
      if (date < state.started) state.started = date;
    }
  }
  return state;
}
let S = fresh('ar');

// Non-secure HTTP origins lack Web Locks. A read/write IndexedDB transaction
// gives their tabs the same ordering without storing another copy of the data.
let lockDatabase;
function withDatabaseLock(run) {
  if (!lockDatabase) {
    lockDatabase = new Promise((resolve, reject) => {
      const open = indexedDB.open(KEY + '.locks', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('state');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
  }
  return lockDatabase.then(db => {
    const tx = db.transaction('state', 'readwrite');
    tx.objectStore('state').get(KEY).onsuccess = run;
  }, run);
}

// Read and modify the latest snapshot under the same cross-tab lock.
function withState(action) {
  function run() {
    let stored;
    try { stored = localStorage.getItem(KEY); } catch { storageOK = false; }
    if (stored !== undefined && stored !== lastStored) {
      let raw;
      try { raw = JSON.parse(stored); } catch { raw = null; }
      const restored = restore(raw);
      undoStack = undoStack.filter(u =>
        JSON.stringify(restored.days[TODAY]?.[u.w]) === JSON.stringify(S.days[TODAY]?.[u.w]));
      S = restored;
      t = L[S.lang];
      lastStored = stored;
      if (stored !== null) save(); // Persist repairs, including removal of old demo email addresses.
    }
    const day = iso(new Date());
    if (day !== TODAY) {
      if (calMonth === TODAY.slice(0, 7)) calMonth = day.slice(0, 7);
      TODAY = day;
      undoStack = [];
      clearTimeout(autoT);
      render();
    }
    action();
  }
  if (navigator.locks) {
    return navigator.locks.request(KEY, run).catch(error => {
      if (error.name === 'SecurityError') return withDatabaseLock(run);
      throw error;
    });
  }
  return withDatabaseLock(run);
}

/* ---------- content ---------- */
/* Content is used exactly as listed in the data file: texts, translations, sources, order (category_order) and counts.
   Nothing is composed or edited here; this only maps the file's fields to what the reader needs. */
const MODE = {repeat: 'count', acknowledge: 'btn', sequence: 'seq', linked_round: 'round'};
const SRC = RAW;
const ROUNDS = (RAW.scope_decisions && RAW.scope_decisions.sleep_round_group && RAW.scope_decisions.sleep_round_group.rounds) || 3;
/* Short source line for the reader: from source.reference_as_listed keep, for each top-level «؛» segment, the collection name
   and hadith number (parentheses dropped). A segment whose only number sits inside parentheses gives name + that first number
   (e.g. «النسائي في الكبرى (10405؛ …)» → «النسائي في الكبرى 10405»). Segments without a number (gradings, notes) are left out.
   The full record stays in the data file. */
function shortRef(x) {
  const segs = [], s = (x.source && x.source.reference_as_listed) || '';
  let depth = 0, cur = '';
  for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === '؛' && depth === 0) { segs.push(cur); cur = ''; } else cur += ch; }
  segs.push(cur);
  const out = segs.map((p) => {
    const m = /^(.*?\d+[a-z]?)(?![\da-z])/.exec(p.replace(/\s*\([^)]*\)/g, '').trim());
    if (m) return m[1];
    const q = /^([^(]*?)\s*\(\s*(\d+[a-z]?)/.exec(p.trim());
    return q && q[1] ? `${q[1]} ${q[2]}` : null;
  }).filter(Boolean);
  return out.length ? out.join('، ') : s;
}
function normalize() {
  const byId = {}; SRC.items.forEach((x) => { byId[x.id] = x; });
  const out = {};
  W.forEach((w) => {
    out[w] = (SRC.category_order[CAT[w]] || []).map((id) => {
      const x = byId[id]; if (!x) return null;
      {
        const ev = w === 'e' && x.evening_text && x.evening_text.ar ? x.evening_text : null;
        return {id, no: x.hisn_number, title: (x.title_by_category && x.title_by_category[CAT[w]]) || x.title_ar,
          text: ev ? {ar: ev.ar, en: ev.en, id: ev.id} : {ar: x.text.ar, en: x.text.en, id: x.text.id},
          mode: MODE[x.counter_mode] || 'btn', reps: x.repetitions,
          steps: (x.steps || []).map((s) => ({ar: s.ar, n: s.repetitions})),
          group: x.counter_mode === 'linked_round' ? (x.round_group || 'round') : null,
          source: x.source || {}, quran: !!(x.quran_refs && x.quran_refs.length), ref: shortRef(x), refUrl: (x.source && (x.source.entry_lookup_url || x.source.chapter_url)) || null};
      }
    }).filter(Boolean);
  });
  return out;
}
const LISTS = normalize();
const listFor = (w) => LISTS[w];
const target = (x) => x.mode === 'seq' ? x.steps.reduce((a, s) => a + s.n, 0) : x.mode === 'round' ? ROUNDS : x.mode === 'count' ? (x.reps || 1) : 1;
const modeOf = (x) => x.mode;
const titleOf = (x) => x.title;
const titleAttrs = () => 'lang="ar" dir="rtl"';
/* linked rounds (sleep surahs): cards of one group are read in order; a round ends after the last card */
const groupOf = (w, x) => listFor(w).filter((y) => y.group && y.group === x.group);
function expectedOf(w, x, r) {
  const g = groupOf(w, x), cs = g.map((y) => (r && r.c[y.id]) || 0), min = Math.min(...cs);
  if (min >= ROUNDS) return null;
  return {card: g[cs.indexOf(min)], round: min + 1};
}

/* ---------- records ---------- */
function rec(date, w, create) {
  let d = S.days[date];
  if (!d) { if (!create) return null; d = S.days[date] = {}; }
  if (!d[w]) { if (!create) return null; d[w] = {c: {}, i: 0, done: false}; }
  return d[w];
}
const isDone = (date, w) => !!(S.days[date] && S.days[date][w] && S.days[date][w].done);
const doneCount = (date) => W.filter((w) => isDone(date, w)).length;
/* the daily goal is always the three wirds (no choice): streak, stations and the day's flower all follow it */
function goalOn() { return 'mes'; }
const goalMet = (date) => GOALS[goalOn(date)].every((w) => isDone(date, w));
const plantOn = (date) => doneCount(date) === 3;
const pending = () => S.goals.find((x) => x.from > TODAY) || null;
const itemDone = (r, x) => !!r && (r.done || (r.c[x.id] || 0) >= target(x));
function prog(w, date) {
  date = date || TODAY; const items = listFor(w), r = rec(date, w);
  if (!r) return {n: 0, t: items.length, i: 0, done: false, started: false};
  if (r.done) return {n: items.length, t: items.length, i: r.i || 0, done: true, started: true};
  const n = items.filter((x) => itemDone(r, x)).length;
  return {n, t: items.length, i: r.i || 0, done: false, started: n > 0 || Object.values(r.c).some((v) => v > 0)};
}
function streak() { let d = TODAY, n = 0; if (!goalMet(d)) d = addDays(d, -1); while (d >= S.started && goalMet(d)) { n++; d = addDays(d, -1); } return n; }
function stats() {
  let gd = 0, wr = 0, pl = 0, best = 0, run = 0, last = null, lastMet = null; const kinds = [], reach = {};
  for (let d = S.started; d <= TODAY; d = addDays(d, 1)) {
    const met = goalMet(d);
    if (met) { gd++; reach[gd] = d; run++; best = Math.max(best, run); if (d < TODAY) lastMet = d; } else if (d !== TODAY) run = 0;
    wr += doneCount(d);
    if (plantOn(d)) { pl++; kinds.push(kindOf(d)); last = d; }
  }
  return {gd, wr, pl, best, kinds, last, lastMet, reach, cur: streak()};
}
/* The home card shows the one wird that fits the local hour (a suggestion, not a ruling on timing):
   03:00–11:59 morning, 12:00–19:59 evening, 20:00–02:59 sleep. It does not skip ahead when that wird is done. */
/* reading windows (local clock; no prayer-time data): morning 03:00–11:59, evening 12:00–23:59, sleep any time */
const WIN = {m: [3, 12], e: [12, 24]};
const isOpen = (w, h) => { const x = WIN[w]; if (h === undefined) h = new Date().getHours(); return !x || (h >= x[0] && h < x[1]); };
const fmtHour = (h) => { if (h === 24) return tr('midnight'); const d = new Date(2026, 0, 1, h % 24, 0); try { return new Intl.DateTimeFormat(t.locale, {hour: 'numeric', minute: '2-digit'}).format(d); } catch (e) { return h + ':00'; } };
const winText = (w) => WIN[w] ? tr('winLine', {a: fmtHour(WIN[w][0]), b: fmtHour(WIN[w][1])}) : '';
const slotOf = (h) => h >= 3 && h < 12 ? 'm' : h >= 12 && h < 20 ? 'e' : 's';
const suggested = () => slotOf(new Date().getHours());

/* ---------- i18n ---------- */
let t = L[S.lang];
const tr = (k, p) => { let s = t[k] != null ? t[k] : (L.ar[k] != null ? L.ar[k] : k); if (p) for (const a in p) s = s.split('{' + a + '}').join(p[a]); return s; };
const N = (n) => new Intl.NumberFormat(t.locale).format(n);
const PCT = (x) => new Intl.NumberFormat(t.locale, {style: 'percent', maximumFractionDigits: 0}).format(x);
const PL = {
  ar: {day: ['يوم واحد', 'يومان', '{n} أيام', '{n} يومًا'], plant: ['نبتة واحدة', 'نبتتان', '{n} نباتات', '{n} نبتة'], item: ['ذكر واحد', 'ذكران', '{n} أذكار', '{n} ذكرًا'], bed: ['حوض واحد', 'حوضان', '{n} أحواض', '{n} حوضًا'], kind: ['نوع واحد', 'نوعان', '{n} أنواع', '{n} نوعًا'], times: ['مرة واحدة', 'مرتان', '{n} مرات', '{n} مرة'], round: ['مرة واحدة', 'مرتان', '{n} مرات', '{n} مرة'], year: ['سنة', 'سنتان', '{n} سنوات', '{n} سنة']},
  en: {day: ['1 day', '{n} days'], plant: ['1 plant', '{n} plants'], item: ['1 dhikr', '{n} adhkar'], bed: ['1 bed', '{n} beds'], kind: ['1 kind', '{n} kinds'], times: ['once', '{n} times'], round: ['1 round', '{n} rounds'], year: ['1 year', '{n} years']},
  id: {day: ['{n} hari'], plant: ['{n} tanaman'], item: ['{n} zikir'], bed: ['{n} petak'], kind: ['{n} jenis'], times: ['{n} kali'], round: ['{n} putaran'], year: ['{n} tahun']}
};
function cnt(n, k) {
  const f = PL[S.lang][k]; let s;
  if (S.lang === 'ar') { const m = n % 100; s = n === 0 ? f[3] : n === 1 ? f[0] : n === 2 ? f[1] : (m >= 3 && m <= 10) ? f[2] : f[3]; }
  else if (S.lang === 'en') s = n === 1 ? f[0] : f[1]; else s = f[0];
  return s.replace('{n}', N(n));
}
const dayUnit = (n) => S.lang === 'ar' ? (n <= 2 ? 'يوم' : (n % 100 >= 3 && n % 100 <= 10) ? 'أيام' : 'يومًا') : S.lang === 'en' ? (n === 1 ? 'day' : 'days') : 'hari';
const SEP = () => S.lang === 'ar' ? '، ' : ' · ';
const fmtDate = (s, o) => { try { return new Intl.DateTimeFormat(t.locale, o).format(parse(s)); } catch (e) { return s; } };
/* date display follows the user's choice: Hijri (Umm al-Qura) or Gregorian */
const CAL = () => S.cal === 'g' ? 'g' : 'h';
const OTHER = () => CAL() === 'g' ? 'h' : 'g';
function fmtCal(s, o, cal) {
  if ((cal || CAL()) === 'g') return fmtDate(s, o);
  const loc = S.lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura-nu-arab' : S.lang + '-u-ca-islamic-umalqura';
  try { return new Intl.DateTimeFormat(loc, o).format(parse(s)).replace(/ (?=\S+$)/, '\u00a0'); } catch (e) { return fmtDate(s, o); }
}
const hijri = (s) => fmtCal(s, {day: 'numeric', month: 'long', year: 'numeric'}, 'h');
function monthSpan(first, last, cal) {
  const a = fmtCal(first, {month: 'long', year: 'numeric'}, cal), b = fmtCal(last, {month: 'long', year: 'numeric'}, cal);
  if (a === b) return a;
  const ya = fmtCal(first, {year: 'numeric'}, cal), yb = fmtCal(last, {year: 'numeric'}, cal);
  return ya === yb ? `${fmtCal(first, {month: 'long'}, cal)} – ${b}` : `${a} – ${b}`;
}
const flower = (k) => tr('flower_' + k);
const goalName = (g) => tr('g_' + g);
const wName = (w) => tr('w_' + w);
const stageName = (n) => tr('st' + n);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const rtl = () => t.dir === 'rtl';

/* ---------- icons ---------- */
const IP = {
  home: '<path d="M4 11.5 12 5l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  book: '<path d="M5 4.5h9a5 5 0 0 1 5 5V20h-9a5 5 0 0 1-5-5z"/><path d="M9 9.5h6M9 13h6"/>',
  sprout: '<path d="M12 20v-8"/><path d="M12 12c-4 0-6-3-6-6 4 0 6 3 6 6z"/><path d="M12 14c0-4 2.5-6.5 6.5-6.5 0 4-2.5 6.5-6.5 6.5z"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  m: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0"/><path d="M12 5v3M5.6 9.6l1.8 1.8M18.4 9.6l-1.8 1.8"/>',
  e: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0"/><path d="M12 5v5M9.5 7.5 12 10l2.5-2.5"/>',
  s: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>', chevL: '<path d="m15 6-6 6 6 6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  focus: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.4"/>',
  doc: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4M10 12h5M10 15.5h5"/>',
  ext: '<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  spark: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M7 17l2-2M15 9l2-2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  mail: '<rect x="3.5" y="6" width="17" height="12.5" rx="2.5"/><path d="m4.5 7.5 7.5 6 7.5-6"/>',
  flag: '<path d="M6 21V4.5M6 5h11l-2 4 2 4H6"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-13 0 9-5 14-13 14"/><path d="M5 19 13 11"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.5 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.5-3.5-8.5s1-5.9 3.5-8.5z"/>',
  type: '<path d="M4 7V5h10v2M9 5v14M7 19h4"/><path d="M14 12v-1.5h6V12M17 10.5V19M15.5 19h3"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  next: '<path d="M5 12h12M13 7l5 5-5 5"/>',
  vib: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>'
};
const I = (n, cls) => `<svg class="${cls || 'ico'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n]}</svg>`;
const backIcon = () => I(rtl() ? 'chevR' : 'chevL');
const fwdIcon = () => I(rtl() ? 'chevL' : 'chevR');

/* ---------- theme ---------- */
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const isDark = () => S.theme === 'dark' || (S.theme === 'system' && !!(mq && mq.matches));
function applyTheme() {
  document.documentElement.classList.toggle('dark', isDark());
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = isDark() ? '#1B1917' : '#FAF7F2';
}
if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (S.theme === 'system') withState(render); });

/* ---------- small components ---------- */
function arc(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function ring(size, date) {
  const cols = {m: 'var(--wheat-600)', e: 'var(--clay-500)', s: 'var(--shade-500)'}; let o = '';
  W.forEach((w, i) => {
    const a0 = i * 120 + 7, a1 = (i + 1) * 120 - 7;
    o += `<path d="${arc(60, 60, 48, a0, a1)}" fill="none" stroke="var(--bg-sunken)" stroke-width="12" stroke-linecap="round"/>`;
    if (isDone(date, w)) o += `<path d="${arc(60, 60, 48, a0, a1)}" fill="none" stroke="${cols[w]}" stroke-width="12" stroke-linecap="round"/>`;
  });
  const n = doneCount(date);
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${esc(tr('ringAria', {a: N(n), b: N(3)}))}">${o}</svg><div class="lbl" aria-hidden="true"><b>${N(n)}/${N(3)}</b><span>${esc(tr('ringLabel'))}</span></div></div>`;
}
const weekStartDay = () => S.lang === 'ar' ? 6 : 1;
function weekStart(s) { const d = parse(s); const back = (d.getDay() - weekStartDay() + 7) % 7; return addDays(s, -back); }
function weekMini() {
  const days = [...Array(7)].map((_, i) => addDays(TODAY, i - 3));
  const ok = days.map((d) => d <= TODAY && goalMet(d));
  const cells = days.map((d, i) => {
    const cls = ['wd']; if (ok[i]) cls.push('ok'); if (d === TODAY) cls.push('now'); if (d > TODAY || d < S.started) cls.push('fut');
    const run = ok[i] && ((i > 0 && ok[i - 1]) || (i < 6 && ok[i + 1]));
    if (run) { cls.push('run'); if (!(i > 0 && ok[i - 1])) cls.push('rs'); if (!(i < 6 && ok[i + 1])) cls.push('re'); }
    const lab = fmtDate(d, {weekday: 'narrow'});
    return `<div class="${cls.join(' ')}"><div class="c"><span class="d">${ok[i] ? I('check') : ''}</span></div><span class="fl${d <= TODAY && plantOn(d) ? ' on' : ''}"></span><span>${esc(lab)}</span></div>`;
  }).join('');
  const met = ok.filter(Boolean).length;
  return `<div class="week" role="img" aria-label="${esc(tr('streakWeek', {a: N(met)}))}">${cells}</div>`;
}
/* a plant on its own courtyard tile (home card, done screen, today tab) */
/* «أذكار متنوعة»: a free counter outside the three wirds (not part of streak, stations or garden).
   Phrases chosen by the product owner; Arabic only. Counts are kept per day in S.free = {d, c:{id:n}}. */
const FREE = [
  {id: 'subhan', ar: 'سُبْحَانَ اللَّهِ'},
  {id: 'hamd', ar: 'الْحَمْدُ لِلَّهِ'},
  {id: 'akbar', ar: 'اللَّهُ أَكْبَرُ'},
  {id: 'subhanbi', ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ'},
  {id: 'salat', ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ'}
];
const freeToday = () => { if (!S.free || S.free.d !== TODAY) S.free = {d: TODAY, c: {}}; return S.free.c; };
function tileSvg(kind, stage, fixed) { return G.tile(kind, stage, isDark(), fixed); }
function stageTrack(cur) {
  return `<div class="ptrack" role="img" aria-label="${esc(stageName(cur))}">${[0, 1, 2, 3].map((i) => `<div class="ps${i <= cur ? ' on' : ''}${i === cur ? ' now' : ''}"><i></i><span>${esc(stageName(i))}</span></div>`).join('')}</div>`;
}
function remainMsg(n) { if (n < 3 && missedMorning()) return tr('plantPaused'); return n === 3 ? tr('plantBloomed', {k: flower(kindOf(TODAY))}) : tr('plantRemain' + (3 - n)); }
const seg = (name, opts, cur, cls) => `<div class="seg ${cls || ''}" role="radiogroup" aria-label="${esc(tr(name))}">${opts.map(([v, lab, extra]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-act="${name}" data-v="${v}" ${extra || ''}>${lab}</button>`).join('')}</div>`;
const langSeg = () => seg('language', Object.keys(L).map((k) => [k, L[k].name, `lang="${k}"`]), S.lang, 'seg-wide');
/* header language button: shows the current code only; expands sideways (hover/focus on desktop, tap on touch).
   The outer box keeps a fixed 44px so the expanding pill floats over the header without moving anything. */
const langPick = () => `<div class="lp"><div class="lp-pill"><div class="lp-opts">${Object.keys(L).filter((k) => k !== S.lang).map((k) => `<button type="button" data-act="language" data-v="${k}" lang="${k}" aria-label="${esc(L[k].name)}">${L[k].code}</button>`).join('')}</div><button type="button" class="lp-cur" data-act="lpToggle" aria-expanded="false" aria-label="${esc(tr('language') + ': ' + L[S.lang].name)}" lang="${S.lang}">${L[S.lang].code}</button></div></div>`;
const themeBtn = () => `<button class="ibtn" type="button" data-act="toggleTheme" aria-label="${esc(tr(isDark() ? 'toLight' : 'toDark'))}">${I(isDark() ? 'sun' : 'moon')}</button>`;
const header = (title, back) => `<div class="top">${back ? `<a class="ibtn" href="#${back}" aria-label="${esc(tr('back'))}">${backIcon()}</a>` : ''}<h1 class="h1" tabindex="-1" style="flex:1">${esc(title)}</h1>${themeBtn()}</div>`;

/* ---------- views ---------- */
function wRing(frac) {
  const r = 52, c = 2 * Math.PI * r, len = Math.max(0, Math.min(1, frac)) * c;
  return `<svg class="wring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--wtrack)" stroke-width="8"/>${len ? `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--wg)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}</svg>`;
}
/* the single suggested wird for the current hour */
/* how long the suggested wird stays open (morning/evening); highlighted in its last hour */
function timeLine(w, p) {
  if (p.done || !WIN[w] || !isOpen(w)) return '';
  const now = new Date(), end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), WIN[w][1], 0), left = Math.round((end - now) / 6e4);
  return left <= 60 ? `<p class="wx-time soon">${I('bell')}${esc(tr('endsIn', {n: N(Math.max(1, left))}))}</p>` : `<p class="wx-time">${esc(tr('openUntil', {t: fmtHour(WIN[w][1])}))}</p>`;
}
const missedMorning = () => new Date().getHours() >= WIN.m[1] && !isDone(TODAY, 'm');
function wirdCard() {
  const w = suggested(), p = prog(w), frac = p.t ? p.n / p.t : 0;
  const meta = p.done ? tr('wxDone') : p.started ? `${tr('of', {a: N(p.n), b: N(p.t)})}${SEP()}${tr('wxLeft', {n: cnt(p.t - p.n, 'item')})}` : cnt(p.t, 'item');
  const btn = p.done ? tr('readAgain') : p.started ? tr('resume') : tr('start');
  const href = `#r-${w}`, jump = p.done ? ` data-act="jump" data-w="${w}" data-i="0"` : '';
  // after a finished wird: evening → sleep (if not done), otherwise the free adhkar
  const nextW = p.done && w === 'e' && !isDone(TODAY, 's') ? 's' : null;
  const all = plantOn(TODAY);
  if (all) return `<section class="wx w-${w} is-done" aria-labelledby="wx-t" data-slot="${w}">
    <div class="wx-arch"><div class="wx-ring">${wRing(1)}<div class="wx-mid"><span class="wx-ico">${I('check')}</span><b>${esc(PCT(1))}</b></div></div></div>
    <div class="wx-info"><h2 id="wx-t">${esc(tr('allDoneT'))}</h2><p class="small muted">${esc(tr('plantOfDay', {k: flower(kindOf(TODAY))}))}</p>
      <a class="btn btn-p btn-block" href="#free">${esc(tr('freeTitle'))}</a>
      <a class="wx-all" href="#adhkar">${esc(tr('allWirds'))}${fwdIcon()}</a></div></section>`;
  return `<section class="wx w-${w}${p.done ? ' is-done' : ''}" aria-labelledby="wx-t" data-slot="${w}">
    <div class="wx-arch"><div class="wx-ring">${wRing(frac)}<div class="wx-mid"><span class="wx-ico">${I(p.done ? 'check' : w)}</span><b>${esc(PCT(frac))}</b></div></div></div>
    <div class="wx-info">
      <h2 id="wx-t">${esc(wName(w))}</h2>
      <p class="small muted">${esc(meta)}</p>${timeLine(w, p)}
      ${p.done ? `<a class="btn btn-p btn-block" href="${nextW ? '#r-s' : '#free'}">${nextW ? I('s') : ''}${esc(nextW ? wName('s') : tr('freeTitle'))}</a><a class="btn btn-s btn-block wx-again" href="${href}"${jump}>${esc(btn)}</a>` : `<a class="btn btn-p btn-block" href="${href}"${jump}>${esc(btn)}</a>`}
      <a class="wx-all" href="#adhkar">${esc(tr('allWirds'))}${fwdIcon()}</a>
    </div>
  </section>`;
}
const avatar = (size) => `<img class="wird-avatar" src="assets/wird-avatar.svg" width="${size}" height="${size}" alt="">`;
function vHome() {
  const st = stats(), n = doneCount(TODAY);
  const hour = new Date().getHours(); const greet = hour >= 3 && hour < 12 ? 'greet_m' : hour < 20 && hour >= 12 ? 'greet_e' : 'greet_s';
  const date = fmtCal(TODAY, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const back = st.cur === 0 && st.lastMet && diff(TODAY, st.lastMet) > 1;
  const streakNum = st.cur ? `<div class="num">${N(st.cur)} <small>${esc(dayUnit(st.cur))}</small></div><span class="tiny muted">${esc(tr('longest', {n: cnt(st.best, 'day')}))}</span>`
    : `<div class="num num--start">${esc(tr('startToday'))}</div><span class="tiny muted">${esc(st.best ? tr('longest', {n: cnt(st.best, 'day')}) : tr('streakStartHint'))}</span>`;
  const streakCard = `<a class="card streak" href="#history" aria-label="${esc(tr('streak') + ': ' + cnt(st.cur, 'day'))}"><div class="sk-num"><span class="small muted">${esc(tr('streak'))}</span>${streakNum}</div><span class="vsep"></span><div style="flex:1">${weekMini()}</div></a>`;
  const k = kindOf(TODAY);
  const plantCard = `<a class="card plantcard" href="#garden"><div class="pot" style="width:92px">${tileSvg(k, n)}</div><div style="flex:1;display:flex;flex-direction:column;gap:6px"><b>${esc(tr('plantOfDay', {k: flower(k)}))}</b><span class="small muted">${esc(stageName(n))}${SEP()}${esc(remainMsg(n))}</span><div class="pbar" aria-hidden="true">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><span class="tiny muted">${esc(tr('gardenCount', {n: cnt(st.pl, 'plant')}))}</span></div></a>`;
  return `<div class="page page--wide page--home">
    <header class="hhead"><a class="brand hh-brand" href="#home"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="34" height="34" alt=""><b>${esc(tr('appName'))}</b></a>
      <div class="hh-greet"><h1 class="h2" tabindex="-1">${esc(tr(greet))}</h1><button type="button" class="datebtn" data-act="calToggle" aria-label="${esc(date + SEP() + tr('calToggle'))}">${I('cal')}<span>${esc(date)}</span></button></div>
      <div class="tools hh-tools">${langPick()}${themeBtn()}<a class="avatar-link" href="#account" aria-label="${esc(tr('account'))}" title="${esc(tr('account'))}">${avatar(44)}</a></div></header>
    ${back ? `<div class="notice n-info">${I('leaf')}<span>${esc(tr('welcomeBack'))}</span></div>` : ''}
    ${missedMorning() ? `<div class="notice n-info missed">${I('leaf')}<span>${esc(tr('missedM'))}</span></div>` : ''}
    ${!storageOK ? `<div class="notice n-error">${I('info')}<span>${esc(tr('storageOff'))}</span></div>` : ''}
    <div class="hgrid"><div class="hmain">${wirdCard()}</div><div class="stack">${streakCard}${plantCard}</div></div>
  </div>`;
}

function vAdhkar() {
  const cards = W.map((w) => { const p = prog(w), lk = !isOpen(w); const s = lk ? tr('opensAt', {t: fmtHour(WIN[w][0])}) : p.done ? tr('completed') : p.started ? tr('of', {a: N(p.n), b: N(p.t)}) : tr('notStarted');
    return `<a class="card wcard w-${w}${lk ? ' locked' : ''}" href="#w-${w}"><span class="wico">${I(lk ? 'lock' : w)}</span><div style="flex:1;display:flex;flex-direction:column;gap:4px"><div class="between"><b>${esc(wName(w))}</b><span class="small ${p.done ? '' : 'muted'}" style="${p.done ? 'font-weight:700;color:var(--wc)' : ''}">${esc(s)}</span></div><span class="small muted">${esc(cnt(p.t, 'item'))}</span><div class="bar"><i style="width:${Math.round(p.n / p.t * 100)}%;background:var(--wg)"></i></div></div>${fwdIcon()}</a>`; }).join('');
  return `<div class="page page--wide">${header(tr('adhkarTitle'))}<p class="muted small">${esc(tr('adhkarSub'))}</p>
    <div class="stack wgrid">${cards}<a class="card wcard w-f" href="#free"><span class="wico">${I('spark')}</span><div style="flex:1;display:flex;flex-direction:column;gap:4px"><b>${esc(tr('freeTitle'))}</b><span class="small muted">${esc(tr('freeSub'))}</span></div>${fwdIcon()}</a></div>
  </div>`;
}

/* subha (prayer beads) counter: 33 beads on a cord, a long head bead with a tassel at the bottom.
   Beads light up one per tap and start over after each 33; the centre shows today's total. */
function subha(n, B, center, done) {
  B = B || 33;
  const lit = done ? B : n ? ((n - 1) % B) + 1 : 0, R = 82, cx = 100, cy = 96, br = B <= 7 ? 10 : B <= 12 ? 8 : 5.4;
  let beads = '';
  for (let q = 0; q < B; q++) {
    const a = (90 + (q + 1) * 360 / (B + 1)) * Math.PI / 180, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    beads += `<circle class="bd${q < lit ? ' on' : ''}${!done && q === lit - 1 ? ' cur' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(!done && q === lit - 1 ? br * 1.22 : br).toFixed(1)}"/>`;
  }
  return `<svg class="subha-svg" viewBox="0 0 200 222" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" class="cord"/>${beads}
    <ellipse class="head" cx="${cx}" cy="${cy + R + 2}" rx="6" ry="10"/><path class="tassel" d="M${cx} ${cy + R + 12}v8M${cx - 4} ${cy + R + 20}l4 -2 4 2M${cx - 5} ${cy + R + 20}l-1 14M${cx} ${cy + R + 20}v16M${cx + 5} ${cy + R + 20}l1 14"/></svg>
    ${center || `<span class="subha-n">${N(n)}</span>`}`;
}
/* optional target in the free counter: 33, 100 or no limit (counting never stops) */
const freeTarget = () => [33, 100, 0].includes(S.ftg) ? S.ftg : 0;
function freeInner(n) {
  const tg = freeTarget(), hit = tg && n >= tg;
  const num = n ? `<span class="subha-n">${N(n)}</span>` : `<span class="subha-n hint">${esc(tr('tapHint'))}</span>`;
  const sub = tg ? `<span class="co">${hit ? `${I('check')}${esc(tr('ftgDone'))}` : esc(tr('of', {a: '', b: N(tg)}).trim())}</span>` : '';
  return subha(n, 33, `<span class="subha-c">${num}${sub}</span>`, false);
}
function vFree() {
  const c = freeToday();
  const tiles = FREE.map((x, i) => `<a class="card ftile" href="#f-${i}"><span class="ft-ar" lang="ar" dir="rtl">${esc(x.ar)}</span><span class="ft-n">${esc(tr('freeCount', {n: N(c[x.id] || 0)}))}</span></a>`).join('');
  return `<div class="page page--wide w-f">${header(tr('freeTitle'), 'adhkar')}<div class="fgrid">${tiles}</div></div>`;
}
function vFreeReader(i) {
  const x = FREE[i] || FREE[0], n = freeToday()[x.id] || 0;
  return `<div class="reader w-f${S.focus ? ' focus' : ''}">
    <header class="rtop"><div class="between"><a class="ibtn" href="#free" aria-label="${esc(tr('exitReader'))}">${I('x')}</a>
      <div style="flex:1;text-align:center"><b style="display:block;font-size:15px">${esc(tr('freeTitle'))}</b><span class="tiny muted">${esc(tr('itemNo', {a: N(i + 1), b: N(FREE.length)}))}</span></div>
      <div class="row" style="gap:6px">${sizeCtl()}</div></div></header>
    <main class="rbody fbody" id="view-r"><h1 class="sr" tabindex="-1">${esc(tr('freeTitle'))}</h1><div class="ftg" role="radiogroup" aria-label="${esc(tr('ftgLabel'))}">${[33, 100, 0].map((g) => `<button type="button" role="radio" aria-checked="${freeTarget() === g}" data-act="ftg" data-v="${g}">${g ? N(g) : esc(tr('noLimit'))}</button>`).join('')}</div><p class="dtext ftext" lang="ar" dir="rtl">${esc(x.ar)}</p></main>
    <div class="rdock"><div class="in">
      <div class="side-act" style="justify-self:start"><button class="btn btn-s" type="button" data-act="fnav" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="${esc(tr('prev'))}">${backIcon()}<span>${esc(tr('prev'))}</span></button></div>
      <div class="side-act"><button id="counter" class="counter subha${freeTarget() && n >= freeTarget() ? ' reached' : ''}" type="button" data-act="fcount" aria-label="${esc(tr('freeCount', {n: N(n)}))}">${freeInner(n)}</button><button class="btn btn-q" type="button" data-act="freset" ${n ? '' : 'disabled'}>${I('undo')}${esc(tr('freeReset'))}</button></div>
      <div class="side-act" style="justify-self:end"><button class="btn btn-s" type="button" data-act="fnav" data-v="1" ${i === FREE.length - 1 ? 'disabled' : ''} aria-label="${esc(tr('next'))}"><span>${esc(tr('next'))}</span>${fwdIcon()}</button></div>
    </div></div>
  </div>`;
}
/* reader text-size control: − [level bars] + ; same three levels as Settings */
function sizeCtl() {
  const i = SIZE_ORDER.indexOf(S.size);
  const bars = [0, 1, 2].map((k) => `<i class="${k <= i ? 'on' : ''}" style="height:${6 + k * 4}px"></i>`).join('');
  return `<div class="tsz" role="group" aria-label="${esc(tr('dhikrSize') + ': ' + tr('sz_' + S.size))}"><button type="button" data-act="size" data-v="-1" aria-label="${esc(tr('smaller'))}" aria-disabled="${i === 0}">${I('minus')}</button><span class="tsz-l" aria-hidden="true" title="${esc(tr('sz_' + S.size))}">${bars}</span><button type="button" data-act="size" data-v="1" aria-label="${esc(tr('larger'))}" aria-disabled="${i === 2}">${I('plus')}</button></div>`;
}
function repsText(x) {
  if (x.mode === 'seq') return x.steps.map((s) => N(s.n)).join(' / ');
  if (x.mode === 'round') return cnt(ROUNDS, 'round');
  if (x.reps == null) return tr('repsNone');
  return cnt(x.reps, 'times');
}
function vWird(w) {
  const p = prog(w), r = rec(TODAY, w), items = listFor(w);
  const list = items.map((x, i) => { const d = itemDone(r, x), cur = !p.done && p.started && i === p.i;
    return `<a class="item${d ? ' done' : ''}${cur ? ' cur' : ''}" href="#r-${w}" data-act="jump" data-w="${w}" data-i="${i}"><span class="no">${d ? I('check') : N(i + 1)}</span><span class="t" ${titleAttrs()}>${esc(titleOf(x, i))}</span><span class="r">${esc(repsText(x))}</span></a>`; }).join('');
  const btn = p.done ? tr('readAgain') : p.started ? tr('resume') : tr('start');
  return `<div class="page w-${w}">${header(wName(w), 'adhkar')}
    <section class="card stack"><div class="row"><span class="wico">${I(w)}</span><div style="flex:1"><b>${esc(p.done ? tr('completed') : p.started ? tr('stoppedAt', {a: N(Math.min(p.i + 1, p.t)), b: N(p.t)}) : tr('notStarted'))}</b><p class="small muted">${esc(tr('of', {a: N(p.n), b: N(p.t)}))}</p></div></div><div class="bar"><i style="width:${Math.round(p.n / p.t * 100)}%;background:var(--wg)"></i></div>${isOpen(w) ? `<a class="btn btn-p btn-block" href="#r-${w}">${esc(btn)}</a>` : `<div class="notice n-info lockn">${I('lock')}<span><b>${esc(tr('lockedT'))}</b><br>${esc(winText(w))}</span></div>`}</section>
    <section class="card" aria-labelledby="lt"><h2 class="h2" id="lt">${esc(tr('listTitle'))}</h2><div class="items${isOpen(w) ? '' : ' items-locked'}">${list}</div></section>
  </div>`;
}

/* reader */
let undoStack = [];
function curIndex(w) { const r = rec(TODAY, w); const n = listFor(w).length; return Math.max(0, Math.min(n - 1, r ? r.i || 0 : 0)); }
function seqState(x, c) { let left = c; for (let i = 0; i < x.steps.length; i++) { const s = x.steps[i]; if (left < s.n) return {i, n: left, of: s.n}; left -= s.n; } const l = x.steps.length - 1; return {i: l, n: x.steps[l].n, of: x.steps[l].n, done: true}; }
function vReader(w) {
  const items = listFor(w), i = curIndex(w), x = items[i], r = rec(TODAY, w), p = prog(w);
  const c = r ? (r.done ? target(x) : (r.c[x.id] || 0)) : 0, tg = target(x), md = modeOf(x), done = itemDone(r, x);
  let body = '';
  const trl = S.lang !== 'ar' ? x.text[S.lang] : null;
  if (md === 'seq') {
    const ss = seqState(x, c);
    body = `<div class="steps">${x.steps.map((s, k) => { const sc = done || k < ss.i ? s.n : k === ss.i ? ss.n : 0;
      return `<div class="step${!done && k === ss.i ? ' cur' : ''}"><span>${esc(s.ar)}</span><small>${N(sc)} / ${N(s.n)}</small></div>`; }).join('')}</div>`;
  } else {
    body = `<p class="dtext">${esc(x.text.ar)}</p>`;
  }
  let ex = null;
  if (md === 'round') {
    ex = expectedOf(w, x, r); const g = groupOf(w, x), rd = ex ? ex.round : ROUNDS;
    // compact round tracker: one row of chips (surah + check) and the round number
    body = `<div class="rtrack" lang="${S.lang}" dir="${t.dir}"><b class="tiny">${esc(tr('roundOf', {a: N(rd), b: N(ROUNDS)}))}</b><div class="rchips">${g.map((y) => { const yc = (r && r.c[y.id]) || 0, ok = ex ? yc >= rd : true;
      return `<span class="rchip${y.id === x.id ? ' cur' : ''}${ok ? ' ok' : ''}"><span ${titleAttrs()}>${esc(titleOf(y, listFor(w).indexOf(y)).replace(/^سورة\s+/, ''))}</span>${ok ? I('check') : ''}</span>`; }).join('')}</div></div>` + body;
  }
  let counter;
  if (md === 'round' && !done && ex && ex.card.id !== x.id) {
    const doneHere = c >= ex.round;
    counter = `<button id="counter" class="counter" type="button" data-act="count" aria-label="${esc(tr('goToCard', {t: titleOf(ex.card, items.indexOf(ex.card))}))}"><span><span class="cn" style="font-size:26px">${doneHere ? I('check', 'ico') : esc(tr('doneBtn'))}</span><span class="co" style="padding:0 14px">${esc(doneHere ? tr('doneRound') : tr('goToCard', {t: titleOf(ex.card, items.indexOf(ex.card))}))}</span></span></button>`;
  } else if (md === 'btn' || md === 'round') {
    counter = `<button id="counter" class="counter${done ? ' done' : ''}" type="button" data-act="count" aria-label="${esc(done ? tr('completed') : tr('doneAria'))}"><span><span class="cn" style="font-size:30px">${done ? I('check', 'ico') : esc(tr('doneBtn'))}</span>${done ? `<span class="co">${esc(tr('completed'))}</span>` : md === 'round' && ex ? `<span class="co">${esc(tr('roundOf', {a: N(ex.round), b: N(ROUNDS)}))}</span>` : ''}</span></button>`;
  } else {
    let shown = c, of = tg;
    if (md === 'seq') { const ss = seqState(x, c); shown = done ? x.steps[x.steps.length - 1].n : ss.n; of = ss.of; }
    const R = 70, C = 2 * Math.PI * R, fr = Math.min(1, c / tg);
    counter = `<button id="counter" class="counter${done ? ' done' : ''}" type="button" data-act="count" aria-label="${esc(done ? tr('completed') : tr('tapAria', {a: N(c), b: N(tg)}))}"><svg class="rg" viewBox="0 0 148 148" aria-hidden="true"><circle cx="74" cy="74" r="${R}" fill="none" stroke="${done ? 'transparent' : 'var(--bg-sunken)'}" stroke-width="5"/>${done ? '' : `<circle cx="74" cy="74" r="${R}" fill="none" stroke="var(--clay-500)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - fr)).toFixed(1)}" transform="rotate(-90 74 74)${rtl() ? '' : ' scale(-1 1) translate(-148 0)'}"/>`}</svg><span><span class="cn${!done && c === 0 ? ' cn-hint' : ''}">${done ? I('check', 'ico') : c === 0 ? esc(tr('tapHint')) : N(shown)}</span><span class="co">${done ? esc(tr('completed')) : esc(tr('of', {a: '', b: N(of)}).trim())}</span></span></button>`;
  }
  const canUndo = undoStack.some((u) => u.w === w);
  const src = x.source;
  const transBlock = S.lang === 'ar' || S.trans === false ? '' : trl ? `<div class="trans" lang="${S.lang}" dir="ltr"><p>${esc(trl)}</p></div>` : `<div class="notice n-info meta" lang="${S.lang}" dir="ltr">${I('info')}<span>${esc(tr('transNA'))}</span></div>`;
  const title = titleOf(x, i);
  return `<div class="reader w-${w}${S.focus ? ' focus' : ''}">
    <header class="rtop"><div class="between"><a class="ibtn" href="#w-${w}" aria-label="${esc(tr('exitReader'))}">${I('x')}</a>
      <div style="flex:1;text-align:center"><b style="display:block;font-size:15px">${esc(wName(w))}</b><span class="tiny muted">${esc(tr('itemNo', {a: N(i + 1), b: N(items.length)}))}</span></div>
      <div class="row" style="gap:6px">${S.lang === 'ar' ? '' : `<button class="ibtn" type="button" data-act="transToggle" aria-pressed="${S.trans !== false}" aria-label="${esc(tr('trToggle'))}" title="${esc(tr('trToggle'))}">${I('doc')}</button>`}${sizeCtl()}<button class="ibtn" type="button" data-act="focusMode" aria-pressed="${!!S.focus}" aria-label="${esc(tr('focus'))}">${I('focus')}</button></div></div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${p.n}" aria-label="${esc(tr('of', {a: N(p.n), b: N(p.t)}))}"><i style="width:${Math.round(p.n / p.t * 100)}%;background:var(--wg)"></i></div></header>
    <main class="rbody" id="view-r">
      <div class="between meta"><h1 class="small" tabindex="-1" style="font-weight:600" ${titleAttrs()}>${esc(title)}</h1></div>
      <article class="dhikr" lang="ar" dir="rtl" aria-label="${esc(title)}">${body}
        ${transBlock}
        <div class="src meta" lang="${S.lang}" dir="${t.dir}"><span><b>${esc(tr('repsLine', {r: repsText(x)}))}</b></span>
          ${x.ref ? `<span>${esc(tr('source'))}: ${x.refUrl ? `<a href="${esc(x.refUrl)}" target="_blank" rel="noopener"><bdi lang="ar" dir="rtl">${esc(x.ref)}</bdi></a>` : `<bdi lang="ar" dir="rtl">${esc(x.ref)}</bdi>`}</span>` : ''}
        </div>
      </article>
    </main>
    <div class="rdock"><div class="in">
      <div class="side-act" style="justify-self:start"><button class="btn btn-s" type="button" data-act="nav" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="${esc(tr('prev'))}">${backIcon()}<span>${esc(tr('prev'))}</span></button></div>
      <div class="side-act">${counter}<button class="btn btn-q" type="button" data-act="undo" ${canUndo ? '' : 'disabled'}>${I('undo')}${esc(tr('undo'))}</button></div>
      <div class="side-act" style="justify-self:end">${i === items.length - 1 && p.n === p.t && !p.done ? `<button class="btn btn-p" type="button" data-act="finish"><span>${esc(tr('finish'))}</span></button>` : `<button class="btn btn-s" type="button" data-act="nav" data-v="1" ${i === items.length - 1 ? 'disabled' : ''} aria-label="${esc(tr('next'))}"><span>${esc(tr('next'))}</span>${fwdIcon()}</button>`}</div>
    </div></div>
  </div>`;
}

function vDone(w) {
  const n = doneCount(TODAY), k = kindOf(TODAY), st = stats(), met = goalMet(TODAY), nx = W.find((x) => !isDone(TODAY, x) && isOpen(x));
  return `<main class="donescr" id="view-d"><div class="pot growup" style="width:180px">${n ? `<div class="g-old">${tileSvg(k, n - 1, true)}</div>` : ''}<div class="g-new">${tileSvg(k, n, true)}</div></div>
    <h1 class="h1" tabindex="-1">${esc(tr('doneTitle', {w: wName(w)}))}</h1>
    <p>${esc(tr('doneStage', {s: stageName(n)}))}${SEP()}${esc(remainMsg(n))}</p>
    ${met ? `<p class="muted">${esc(tr('doneStreak', {n: cnt(st.cur, 'day')}))}</p>` : ''}
    <div class="stack" style="width:100%;max-width:340px;margin-top:8px">
      ${nx ? `<a class="btn btn-p btn-block" href="#r-${nx}">${esc(tr('doneNext', {w: wName(nx)}))}</a>` : `<a class="btn btn-p btn-block" href="#garden">${esc(tr('toGarden'))}</a>`}
      <a class="btn btn-q" href="#home">${esc(tr('goHome'))}</a>
    </div></main>`;
}

/* progress */
let calMonth = TODAY.slice(0, 7);
function vProgress(tab) {
  const st = stats(), n = doneCount(TODAY);
  const tabs = ['today', 'garden', 'history', 'goals'];
  const tl = `<div class="tabs" role="tablist" aria-label="${esc(tr('progressTitle'))}">${tabs.map((k) => `<button type="button" role="tab" id="tab-${k}" aria-controls="panel" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-act="tab" data-v="${k}">${esc(tr('tab_' + k))}</button>`).join('')}</div>`;
  const panel = tab === 'garden' ? pGarden(st) : tab === 'history' ? pHistory(st) : tab === 'goals' ? pGoals() : pToday(st);
  return `<div class="page page--wide">${header(tr('progressTitle'))}
    <div class="pstreak"><b>${N(st.cur)}</b><div><span>${esc(tr('curStreak'))}</span><span class="tiny muted">${esc(tr('longest', {n: cnt(st.best, 'day')}))}</span></div></div>
    ${tl}<div id="panel" role="tabpanel" aria-labelledby="tab-${tab}" class="stack pgrid pgrid--${tab}">${panel}</div></div>`;
}
function pToday() {
  const n = doneCount(TODAY), g = goalOn(TODAY), k = kindOf(TODAY);
  const rows = W.map((w) => { const p = prog(w); return `<a class="wrow w-${w}" href="#${p.done ? 'w-' : 'r-'}${w}" style="color:inherit;text-decoration:none">${I(w)}<span class="t">${esc(tr('ws_' + w))}</span><span class="small ${p.done ? '' : 'muted'}" style="${p.done ? 'font-weight:700' : ''}">${esc(p.done ? tr('completed') : p.started ? tr('of', {a: N(p.n), b: N(p.t)}) : tr('notStarted'))}</span></a>`; }).join('');
  return `<section class="card tcard" aria-labelledby="pt1"><h2 class="h2" id="pt1">${esc(tr('todayWirds'))}</h2><div class="tc-body"><div class="tc-vis">${ring(112, TODAY)}</div><div class="tc-main">${rows}</div></div>
</section>
    <section class="card tcard" aria-labelledby="pt2"><h2 class="h2" id="pt2">${esc(tr('plantToday'))}</h2><div class="tc-body"><div class="tc-vis pot">${tileSvg(k, n)}</div><div class="tc-main stack" style="gap:4px"><b>${esc(flower(k))}</b><p class="small muted">${esc(tr('plantStageLine', {s: stageName(n), a: N(n)}))}</p><p class="tiny muted">${esc(tr('tomorrow', {k: flower(kindOf(addDays(TODAY, 1)))}))}</p></div></div>
      <div class="tc-foot">${stageTrack(n)}</div></section>`;
}
/* Garden: one flat isometric field. Each completed day's flower is planted in order (G.order), so earlier plants never move;
   the field grows by a ring of plots when it fills up. Today's growing plant is shown on Home and the Today tab, not on the field. */
function gardenSlots(st) { return st.kinds.map((k) => ({kind: k, stage: 3})); } // only earned flowers stand on the field
function landHTML(st, label) {
  const slots = gardenSlots(st), k = G.sizeFor(slots.length);
  return `<div class="land" role="img" aria-label="${esc(label)}"><div class="land-plot" style="max-width:${k * 92 + 60}px">${G.garden(slots, isDark())}</div></div>`;
}
const stageLegend = () => `<div class="slegend">${[0, 1, 2, 3].map((i) => `<div>${G.icon('tulip', i, isDark(), 44)}<span>${esc(stageName(i))}</span></div>`).join('')}</div>`;
function pGarden(st) {
  const label = tr('gardenTitle') + ': ' + cnt(st.pl, 'plant');
  if (!st.pl) return `<section class="card stack full" aria-labelledby="g1"><h2 class="h2" id="g1">${esc(tr('gardenTitle'))}</h2>${landHTML(st, label)}<div class="stack" style="align-items:center;text-align:center;gap:6px"><b>${esc(tr('gardenEmptyT'))}</b><p class="small muted">${esc(tr('gardenEmptyB'))}</p><a class="btn btn-p" href="#adhkar">${esc(tr('start'))}</a></div>${stageLegend()}</section>`;
  const counts = {}; st.kinds.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  const coll = G.KINDS.filter((k) => counts[k]).map((k) => `<div>${G.icon(k, 3, isDark(), 34)}<span>${esc(flower(k))}</span><b>${N(counts[k])}</b></div>`).join('');
  return `<section class="card stack" aria-labelledby="g1"><div class="between"><div><h2 class="h2" id="g1">${esc(tr('gardenTitle'))}</h2><p class="small muted">${esc(cnt(st.pl, 'plant'))}${SEP()}${esc(cnt(Object.keys(counts).length, 'kind'))}</p></div></div>
      ${landHTML(st, label)}
      <p class="small muted">${esc(tr('lastPlant', {k: flower(kindOf(st.last)), d: fmtCal(st.last, {day: 'numeric', month: 'long'})}))}</p>${stageLegend()}</section>
    <section class="card stack" aria-labelledby="g2"><div class="between"><h2 class="h2" id="g2">${esc(tr('collection'))}</h2><span class="small muted">${esc(cnt(Object.keys(counts).length, 'kind'))}</span></div><div class="coll">${coll}</div></section>`;
}
/* Goal stations: cumulative days on which the daily goal was met (a missed day never takes progress away).
   Each station unlocks its gift badge in the achievements. */
/* Achievements = one journey of stations, counted in complete days (all three wirds). Missed days never take progress away.
   7, 14, 30, 90, 180, 365, then one station every year — the road never ends. */
const STATIONS = [7, 14, 30, 90, 180, 365];
const allStations = (gd) => { const out = STATIONS.slice(); for (let y = 2; y * 365 <= gd + 365; y++) out.push(y * 365); return out; };
const stName = (n) => n % 365 === 0 ? cnt(n / 365, 'year') : tr('nm_' + n);
const stTier = (n) => n < 30 ? 1 : n < 180 ? 2 : n < 365 ? 3 : 4;
const goalBadge = (n) => ['g' + n, n, (s) => s.gd >= n, (s) => [Math.min(s.gd, n), n]];
const findBadge = (id) => /^g\d+$/.test(id) ? goalBadge(+id.slice(1)) : null;
const bName = (id) => stName(+id.slice(1));
function pHistory(st) {
  const [y, m] = calMonth.split('-').map(Number); const first = new Date(y, m - 1, 1), dim = new Date(y, m, 0).getDate();
  const lead = (first.getDay() - weekStartDay() + 7) % 7;
  const ws = weekStart(TODAY), heads = [...Array(7)].map((_, i) => `<span class="h" aria-hidden="true">${esc(fmtDate(addDays(ws, i), {weekday: 'narrow'}))}</span>`).join('');
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= dim; d++) {
    const s = `${y}-${pad(m)}-${pad(d)}`; const cls = ['cd']; let lab;
    if (s > TODAY) { cls.push('fut'); lab = tr('lgFuture'); }
    else if (s < S.started) { cls.push('pre'); lab = tr('dayPre'); }
    else if (goalMet(s)) { cls.push('ok'); lab = tr('dayGoalMet'); }
    else if (s < TODAY) { cls.push('no'); lab = tr('dayGoalNot'); }
    else lab = tr('today');
    if (s === TODAY) cls.push('today');
    const fl = false;
    cells += `<button type="button" class="${cls.join(' ')}" data-act="day" data-v="${s}" aria-label="${esc(fmtCal(s, {day: 'numeric', month: 'long'}) + SEP() + lab + (fl ? SEP() + tr('lgPlant') : ''))}"${s === TODAY ? ' aria-current="date"' : ''}>${N(d)}${fl ? '<i class="fm"></i>' : ''}</button>`;
  }
  const minM = S.started.slice(0, 7), maxM = TODAY.slice(0, 7);
  const mFirst = `${calMonth}-01`, mLast = `${calMonth}-${pad(dim)}`;
  const title = monthSpan(mFirst, mLast, CAL()), sub = monthSpan(mFirst, mLast, OTHER());
  return `<section class="card stack tall" aria-labelledby="h1t"><div class="between"><button class="ibtn" type="button" data-act="month" data-v="-1" aria-label="${esc(tr('prevMonth'))}" ${calMonth <= minM ? 'disabled' : ''}>${backIcon()}</button><div style="text-align:center" aria-live="polite"><h2 class="h2" id="h1t">${esc(title)}</h2><span class="tiny muted">${esc(sub)}</span></div><button class="ibtn" type="button" data-act="month" data-v="1" aria-label="${esc(tr('nextMonth'))}" ${calMonth >= maxM ? 'disabled' : ''}>${fwdIcon()}</button></div>
      <div class="cal">${heads}${cells}</div>
      <div class="legend"><span><i style="background:var(--clay-500)"></i>${esc(tr('lgMet'))}</span><span><i style="background:var(--bg-sunken);box-shadow:inset 0 0 0 1px var(--line)"></i>${esc(tr('dayGoalNot'))}</span></div></section>
    <section class="card stack" aria-labelledby="h2t"><h2 class="h2" id="h2t">${esc(tr('stats'))}</h2><div class="minis"><div><b>${N(st.gd)}</b><span>${esc(tr('stGoalDays'))}</span></div><div><b>${N(st.wr)}</b><span>${esc(tr('stWirds'))}</span></div></div>
      <a class="btn btn-s" href="#goals">${I('flag')}${esc(tr('seeJourney'))}</a></section>`;
}
/* the journey: every reached station, the next one (with progress), two more ahead, and «the road goes on» */
function stationsHTML(st) {
  const gd = st.gd, list = allStations(gd), ni = list.findIndex((n) => gd < n), next = list[ni], prev = ni ? list[ni - 1] : 0;
  const pct = Math.round((gd - prev) / (next - prev) * 100);
  const show = list.slice(0, ni + 3);
  const medal = (n, cls) => `<span class="medal t${stTier(n)}${n >= 100 ? ' n3' : ''} ${cls}"><span>${N(n)}</span></span>`;
  const items = show.map((n, i) => {
    const on = gd >= n, nx = i === ni;
    const sub = on ? tr('stReachedOn', {d: fmtCal(st.reach[n], {day: 'numeric', month: 'long'})}) : nx ? tr('stLeftN', {n: cnt(n - gd, 'day')}) : cnt(n, 'day');
    return `<li class="jn${on ? ' on' : ''}${nx ? ' nx' : ''}"><button type="button" class="jn-b" data-act="badge" data-v="g${n}">${medal(n, on ? '' : nx ? 'next' : 'lock')}<span class="jn-t"><b>${esc(stName(n))}</b><span class="small muted">${esc(sub)}</span>${nx ? `<span class="bar"><i style="width:${pct}%"></i></span>` : ''}</span>${on ? `<span class="jn-ok">${I('check')}</span>` : ''}</button></li>`;
  }).join('');
  return `<section class="card stack full journey" aria-labelledby="go0">
    <div class="jhead"><div><h2 class="h2" id="go0">${esc(tr('stTitle'))}</h2><p class="small muted">${esc(tr('stSub'))}</p></div><b class="stn-count">${N(gd)}</b></div>
    <ol class="jlist">${items}<li class="jn more"><span class="medal t4 lock"><span>${I('spark')}</span></span><span class="jn-t"><b>${esc(tr('stOn'))}</b></span></li></ol>
  </section>`;
}
function pGoals() {
  const st = stats();
  const ws = weekStart(TODAY); let wk = 0, wkN = 0; for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d <= TODAY && d >= S.started) { wkN++; if (goalMet(d)) wk++; } }
  const ms = TODAY.slice(0, 8) + '01'; let mo = 0, moN = 0; for (let d = ms; d <= TODAY; d = addDays(d, 1)) { if (d >= S.started) { moN++; if (goalMet(d)) mo++; } }
  return stationsHTML(st);
}

/* settings & co */
/* live preview in Settings: one complete dhikr from the content file, shown verbatim */
const sampleText = () => { const x = RAW.items.find((y) => y.id === 'hisn_97'); return x ? x.text.ar : tr('sample'); };
function vPrefs() {
  const ico = (ic) => `<span class="sico">${I(ic)}</span>`;
  const blk = (ic, label, control, extra) => `<div class="sblk"><div class="sblk-h">${ico(ic)}<b>${esc(label)}</b></div>${control}${extra || ''}</div>`;
  const link = (h, ic, title, sub) => `<a class="set" href="#${h}">${ico(ic)}<span class="t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${fwdIcon()}</a>`;
  const sw = (k, ic, label) => `<div class="set">${ico(ic)}<span class="t" id="lb-${k}"><b>${esc(label)}</b></span><button type="button" class="switch" role="switch" aria-checked="${!!S[k]}" aria-labelledby="lb-${k}" data-act="toggle" data-v="${k}"></button></div>`;
  const remOn = W.filter((w) => S.rem[w].on).map((w) => tr('ws_' + w)).join(SEP());
  return `<div class="page page--wide">${header(tr('prefsTitle'))}
    <div class="pcols"><div class="stack">
    <section class="card scard" aria-labelledby="sc1"><h2 class="scard-t" id="sc1">${esc(tr('setDisplay'))}</h2>
      ${blk('globe', tr('language'), langSeg())}
      ${blk('sun', tr('theme'), seg('theme', [['system', esc(tr('th_system'))], ['light', esc(tr('th_light'))], ['dark', esc(tr('th_dark'))]], S.theme, 'seg-wide'))}
      ${blk('cal', tr('cal'), seg('cal', [['h', esc(tr('cal_h'))], ['g', esc(tr('cal_g'))]], CAL(), 'seg-wide'), `<p class="tiny muted">${esc(fmtCal(TODAY, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))}</p>`)}
    </section>
    <section class="card scard" aria-labelledby="sc2"><h2 class="scard-t" id="sc2">${esc(tr('reading'))}</h2>
      ${blk('type', tr('dhikrSize'), seg('sizeLevel', SIZE_ORDER.map((k) => [k, esc(tr('sz_' + k))]), S.size, 'seg-wide'), `<p class="dtext szprev" lang="ar" dir="rtl">${esc(sampleText())}</p>`)}
      <div class="slist">${sw('auto', 'next', tr('autoAdvance'))}${sw('haptics', 'vib', tr('haptics'))}</div>
    </section>
    </div><div class="stack">
    <section class="card scard" aria-labelledby="sc3"><h2 class="scard-t" id="sc3">${esc(tr('setMore'))}</h2><div class="slist">${link('reminders', 'bell', tr('reminders'), remOn || tr('remOff'))}${link('account', 'user', tr('account'), S.acct ? tr('accountIn', {n: tr('demoUser')}) : tr('accountGuest'))}${link('sources', 'doc', tr('sources'))}${link('about', 'info', tr('about'))}</div></section>
    <section class="card scard" aria-labelledby="sc4"><h2 class="scard-t" id="sc4">${esc(tr('setData'))}</h2><div class="slist">
      <button type="button" class="set" data-act="demo">${ico('spark')}<span class="t"><b>${esc(tr('demoTitle'))}</b><small>${esc(tr('demoSub'))}</small></span>${fwdIcon()}</button>
      <button type="button" class="set set-danger" data-act="reset">${ico('trash')}<span class="t"><b>${esc(tr('reset'))}</b></span></button></div></section>
    <p class="tiny muted" style="text-align:center">${esc(tr('version'))}</p></div></div></div>`;
}

function vReminders() {
  const rows = W.map((w) => `<div class="set w-${w}"><span class="sico wtint">${I(w)}</span><span class="t"><b id="rl-${w}">${esc(wName(w))}</b><small>${esc(tr('remHint_' + w))}</small></span><input class="time" type="time" value="${esc(S.rem[w].t)}" data-act="remTime" data-v="${w}" aria-label="${esc(tr('remTime', {w: wName(w)}))}" ${S.rem[w].on ? '' : 'disabled'}><button type="button" class="switch" role="switch" aria-checked="${S.rem[w].on}" aria-labelledby="rl-${w}" data-act="remOn" data-v="${w}"></button></div>`).join('');
  return `<div class="page">${header(tr('remTitle'), 'prefs')}
    <section class="card scard"><div class="slist">${rows}</div></section>
    <section class="card scard"><div class="slist"><button type="button" class="set" data-act="remTest"><span class="sico">${I('bell')}</span><span class="t"><b>${esc(tr('remTest'))}</b></span>${fwdIcon()}</button></div></section>
    <p class="tiny muted note">${I('info')}<span>${esc(tr('remSim'))}</span></p></div>`;
}
function vAccount() {
  if (S.acct) return `<div class="page">${header(tr('account'), 'prefs')}<section class="card scard about">${avatar(72)}<b class="h2">${esc(tr('demoUser'))}</b><span class="chip">${esc(tr('accSignedIn'))}</span><button class="btn btn-s" type="button" data-act="signOut">${esc(tr('signOut'))}</button></section><p class="tiny muted note">${I('info')}<span>${esc(tr('accSim'))}</span></p></div>`;
  const ben = tr('accBenefits').split('|').map((b) => `<li><span class="sico">${I('check')}</span><span>${esc(b)}</span></li>`).join('');
  return `<div class="page">${header(tr('accTitle'), 'prefs')}
    <section class="card scard"><div class="account-intro">${avatar(64)}<p>${esc(tr('accBody'))}</p></div><ul class="how">${ben}</ul></section>
    <section class="card scard"><button class="btn btn-s btn-block" type="button" data-act="signIn" data-v="google"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z"/></svg>${esc(tr('accGoogle'))}</button>
      <div class="or"><span>${esc(tr('or'))}</span></div>
      <form class="stack" data-form="email" novalidate><div class="field"><label for="em" class="small">${esc(tr('email'))}</label><input id="em" type="email" autocomplete="email" inputmode="email" dir="ltr" aria-describedby="em-err"><span id="em-err" class="small" style="color:var(--status-error)" aria-live="polite"></span></div><button class="btn btn-p btn-block" type="submit">${I('mail')}${esc(tr('accEmail'))}</button></form></section>
    <p class="tiny muted note">${I('lock')}<span>${esc(tr('accSim'))}</span></p></div>`;
}
function vSources() {
  const ul = (keys) => `<ul>${keys.map((k) => `<li>${esc(tr(k))}</li>`).join('')}</ul>`;
  const seen = {}, rows = [];
  W.forEach((w) => listFor(w).forEach((x) => { if (seen[x.id]) { seen[x.id].ws.push(w); return; } seen[x.id] = {x, ws: [w]}; rows.push(seen[x.id]); }));
  const cards = rows.map(({x, ws}) => `<li><span class="sno">${N(x.no)}</span><div><b lang="ar" dir="rtl">${esc(x.title)}</b><span class="small muted">${esc(ws.map((w) => tr('ws_' + w)).join(SEP()))}${SEP()}${esc(repsText(x))}</span><span class="small" lang="ar" dir="rtl">${esc(x.ref)}</span></div></li>`).join('');
  const body = rows.map(({x, ws}) => `<tr><td>${N(x.no)}</td><td lang="ar" dir="rtl">${esc(x.title)}</td><td>${esc(ws.map((w) => tr('ws_' + w)).join(SEP()))}</td><td>${esc(repsText(x))}</td><td lang="ar" dir="rtl">${esc(x.ref)}</td></tr>`).join('');
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const link = (u, label) => u ? `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a> <bdi class="tiny muted" dir="ltr">${esc(host(u))}</bdi></li>` : '';
  const trl = Object.entries(RAW.translation_sources || {}).map(([l, u]) => link(u, tr('srcTrans', {l: L[l] ? L[l].name : l}))).join('');
  const eds = Object.values(RAW.translation_editions || {}).map((e) => `<li dir="ltr" lang="en">${esc([e.title, e.author, e.edition_version, e.edition_date].filter(Boolean).join(' — '))}</li>`).join('');
  const c = {m: listFor('m').length, e: listFor('e').length, s: listFor('s').length};
  return `<div class="page page--wide" style="max-width:860px">${header(tr('srcTitle'), 'prefs')}
    <section class="card prose"><p>${esc(tr('srcIntro'))}</p><p class="small muted">${esc(tr('srcStatusLine', {a: N(RAW.items.length), m: N(c.m), e: N(c.e), s: N(c.s)}))}</p></section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcMethod'))}</h2>${ul(['srcM1', 'srcM2', 'srcM3', 'srcM4', 'srcM5'])}</section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcLinks'))}</h2><ul>${link(RAW.primary_book, tr('srcL2'))}${link(RAW.source_index, tr('srcL1'))}${trl}</ul>${eds ? `<h3 class="small muted">${esc(tr('srcEditions'))}</h3><ul>${eds}</ul>` : ''}</section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcEntries'))}</h2><ol class="srclist">${cards}</ol><div class="tscroll"><table class="t"><thead><tr><th>${esc(tr('colNo'))}</th><th>${esc(tr('colTitle'))}</th><th>${esc(tr('colWird'))}</th><th>${esc(tr('colReps'))}</th><th>${esc(tr('colSrc'))}</th></tr></thead><tbody>${body}</tbody></table></div></section></div>`;
}
function vAbout() {
  const step = (ic, k) => `<li><span class="sico">${I(ic)}</span><span>${esc(tr(k))}</span></li>`;
  return `<div class="page">${header(tr('aboutTitle'), 'prefs')}
    <section class="card about"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="56" height="56" alt=""><b class="h2">${esc(tr('appName'))}</b><p class="muted">${esc(tr('tagline'))}</p>
      <h2 class="small muted">${esc(tr('howT'))}</h2><ol class="how">${step('book', 'how1')}${step('sprout', 'how2')}${step('flag', 'how3')}</ol>
      <div class="about-priv">${I('lock')}<p class="small">${esc(tr('privacyB'))}</p></div>
      <p class="tiny muted">${esc(tr('version'))}</p></section></div>`;
}

/* ---------- demo scenarios ---------- */
const SCEN = ['typical', 'new', 'partial', 'one', 'all', 'long', 'return'];
function applyScenario(sc) {
  S = {...S, days: {}, free: undefined, started: TODAY, scenario: sc, prompted: true};
  const set = (o, ws) => { const d = addDays(TODAY, o); S.days[d] = S.days[d] || {}; ws.forEach((w) => { S.days[d][w] = {c: {}, i: 0, done: true}; }); };
  const part = (w, idx) => { const r = rec(TODAY, w, true); listFor(w).slice(0, idx).forEach((x) => { r.c[x.id] = target(x); }); r.i = idx; };
  const start = (o, g) => { S.started = addDays(TODAY, o); S.goals = [{from: S.started, g: g || 'me'}]; };
  const ALL = ['m', 'e', 's'];
  if (sc === 'typical') { // current streak 12, longest 21
    start(-60);
    for (let o = -60; o <= -40; o++) set(o, ALL);
    set(-39, ['m']);
    for (let o = -38; o <= -14; o++) set(o, [-36, -31, -27, -22, -18].includes(o) ? ['m'] : ALL);
    set(-13, ['m', 'e']);
    for (let o = -12; o <= -1; o++) set(o, ALL);
    set(0, ['m']); part('e', 6);
  } else if (sc === 'new') { start(0); }
  else if (sc === 'partial') { start(-2); set(-2, ['m', 'e']); set(-1, ALL); part('m', 4); }
  else if (sc === 'one') { start(-3); for (let o = -3; o <= -1; o++) set(o, ['m']); set(0, ['m']); }
  else if (sc === 'all') { start(-5); for (let o = -5; o <= 0; o++) set(o, ALL); }
  else if (sc === 'long') { start(-45); for (let o = -45; o <= -1; o++) set(o, ALL); }
  else if (sc === 'return') { start(-40); for (let o = -40; o <= -9; o++) set(o, ALL); }
  undoStack = []; calMonth = TODAY.slice(0, 7); S.ms = reachedStation(); save();
}

/* ---------- overlays ---------- */
const ov = () => document.getElementById('ov');
let lastFocus = null;
function sheet(html) {
  lastFocus = document.activeElement;
  ov().innerHTML = `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t" tabindex="-1">${html}</div></div>`;
  const s = ov().querySelector('.sheet'); const f = s.querySelector('button,[href],input'); (f || s).focus();
}
function closeSheet() { ov().innerHTML = ''; if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus(); }
let toastT = null;
function toast(msg) {
  const el = document.getElementById('toast'); clearTimeout(toastT);
  el.innerHTML = `<div class="toast${route().name === 'r' ? ' high' : ''}" role="status"><span style="flex:1">${esc(msg)}</span></div>`;
  toastT = setTimeout(() => { el.innerHTML = ''; }, 3200);
}
function banner(w) {
  const el = document.getElementById('banner');
  el.innerHTML = `<div class="banner w-${w}" role="alert"><span class="wico">${I(w)}</span><div style="flex:1"><b>${esc(tr('remBanner', {w: wName(w)}))}</b><p class="tiny muted">${esc(tr('remBannerSub'))}</p></div><a class="btn btn-p" style="min-height:40px;padding:0 14px" href="#r-${w}" data-act="closeBanner">${esc(tr('open'))}</a><button class="ibtn" type="button" data-act="closeBanner" aria-label="${esc(tr('close'))}">${I('x')}</button></div>`;
}
function demoSheet() {
  sheet(`<h2 class="h2" id="sh-t">${esc(tr('demoTitle'))}</h2><p class="small muted">${esc(tr('demoBody'))}</p><div class="stack" role="radiogroup" aria-labelledby="sh-t" style="gap:6px">${SCEN.map((s) => `<button type="button" class="goal" role="radio" aria-checked="${S.scenario === s}" data-act="pickScen" data-v="${s}"><span class="rd"></span><span>${esc(tr('sc_' + s))}</span></button>`).join('')}</div><div class="row"><button class="btn btn-s" style="flex:1" type="button" data-act="closeSheet">${esc(tr('cancel'))}</button><button class="btn btn-p" style="flex:1" type="button" data-act="applyScen">${esc(tr('apply'))}</button></div>`);
}

/* ---------- routing ---------- */
function route() {
  const h = (location.hash || '#home').slice(1);
  let m;
  if ((m = /^([wrd])-([mes])$/.exec(h))) return {name: m[1], w: m[2]};
  if ((m = /^f-(\d)$/.exec(h)) && FREE[+m[1]]) return {name: 'f', i: +m[1]};
  if (h === 'free') return {name: 'free'};
  if (['progress', 'garden', 'history', 'goals'].includes(h)) return {name: 'progress', tab: h === 'progress' ? 'today' : h};
  if (['home', 'adhkar', 'prefs', 'reminders', 'account', 'sources', 'about'].includes(h)) return {name: h};
  return {name: 'home'};
}
const SECTION = {home: 'home', adhkar: 'adhkar', w: 'adhkar', free: 'adhkar', f: 'adhkar', progress: 'progress', prefs: 'prefs', reminders: 'prefs', account: 'prefs', sources: 'prefs', about: 'prefs'};
function navHTML() {
  const cur = SECTION[route().name];
  return [['home', 'home', 'nav_home'], ['adhkar', 'book', 'nav_adhkar'], ['progress', 'sprout', 'nav_progress'], ['prefs', 'sliders', 'nav_prefs']]
    .map(([h, ic, k]) => `<a class="navi" href="#${h}"${cur === h ? ' aria-current="page"' : ''}>${I(ic)}<span>${esc(tr(k))}</span></a>`).join('');
}
let prevRouteKey = '', pendingFocus = null, wasDone = false, lastMinute = null, lastSlot = null, lastReader = null;
const reachedStation = () => { const gd = stats().gd; return allStations(gd).filter((n) => gd >= n).pop() || 0; };
/* station reached: the badge appears large in the middle of the screen for about two seconds */
function celebrate(id) {
  const b = findBadge(id); if (!b) return;
  const old = document.querySelector('.celebrate'); if (old) old.remove();
  const el = document.createElement('div'); el.className = 'celebrate'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="cel-in"><span class="medal t${stTier(b[1])} huge"><span>${N(b[1])}</span></span><b>${esc(bName(id))}</b><span class="small muted">${esc(tr('celAdded'))}</span></div>`;
  el.addEventListener('click', () => el.remove());
  document.body.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 2200);
}
function checkStation() {
  const r = reachedStation();
  if (S.ms === undefined || r < S.ms) { S.ms = r; save(); return; }
  if (r > S.ms) { S.ms = r; save(); setTimeout(() => celebrate('g' + r), 350); }
}
const applySize = () => document.documentElement.style.setProperty('--dhikr-size', SIZES[S.size] + 'px');
function render() {
  t = L[S.lang];
  const html = document.documentElement; html.lang = S.lang; html.dir = t.dir; applyTheme();
  applySize();
  let r = route();
  lastSlot = suggested(); lastMinute = Math.floor(Date.now() / 60000);
  if (r.name === 'r' && !isOpen(r.w)) { location.replace('#w-' + r.w); toast(tr('lockedT')); return; }
  if (r.name === 'd' && !isDone(TODAY, r.w)) { location.replace('#w-' + r.w); return; }
  const full = ['r', 'd', 'f'].includes(r.name);
  document.getElementById('side').hidden = full; document.getElementById('bnav').hidden = full;
  document.getElementById('side').innerHTML = `<a class="brand" href="#home" style="padding:0 14px 18px"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="32" height="32" alt=""><b>${esc(tr('appName'))}</b></a>` + navHTML();
  document.getElementById('bnav').innerHTML = navHTML();
  document.getElementById('skip').textContent = tr('skip');
  document.getElementById('side').setAttribute('aria-label', tr('appName')); document.getElementById('bnav').setAttribute('aria-label', tr('appName'));
  if (r.name === 'r' && location.hash + '|' + S.lang !== prevRouteKey) {
    const rr = rec(TODAY, r.w), items = listFor(r.w);
    if (rr && !rr.done) { const cur = items[curIndex(r.w)]; if (cur && itemDone(rr, cur)) { const n = items.findIndex((y, k) => k > curIndex(r.w) && !itemDone(rr, y)); const m = n >= 0 ? n : items.findIndex((y) => !itemDone(rr, y)); if (m >= 0) { rr.i = m; save(); } } }
  }
  const v = document.getElementById('view');
  const views = {home: vHome, adhkar: vAdhkar, w: () => vWird(r.w), r: () => vReader(r.w), d: () => vDone(r.w), progress: () => vProgress(r.tab), prefs: vPrefs, reminders: vReminders, account: vAccount, sources: vSources, about: vAbout, free: vFree, f: () => vFreeReader(r.i)};
  v.innerHTML = views[r.name]();
  if (r.name === 'r') { // the next dhikr slides in gently
    const idx = curIndex(r.w);
    if (lastReader && lastReader.w === r.w && lastReader.i !== idx) { const a = v.querySelector('.dhikr'); if (a) a.classList.add(idx > lastReader.i ? 'slide-f' : 'slide-b'); }
    lastReader = {w: r.w, i: idx};
  } else lastReader = null;
  const key = location.hash + '|' + S.lang;
  const titleBits = {home: tr('nav_home'), adhkar: tr('adhkarTitle'), w: r.w && wName(r.w), r: r.w && wName(r.w), d: r.w && tr('doneTitle', {w: wName(r.w)}), progress: tr('progressTitle'), prefs: tr('prefsTitle'), reminders: tr('remTitle'), account: tr('account'), sources: tr('srcTitle'), about: tr('aboutTitle'), free: tr('freeTitle'), f: r.name === 'f' && FREE[r.i].ar};
  document.title = `${titleBits[r.name]} — ${tr('appName')}`;
  if (pendingFocus) { const el = document.getElementById(pendingFocus) || v.querySelector(pendingFocus); if (el) el.focus({preventScroll: true}); pendingFocus = null; }
  else if (key !== prevRouteKey) {
    window.scrollTo(0, 0);
    if (r.name === 'r') { const c = document.getElementById('counter'); if (c) c.focus({preventScroll: true}); }
    else if (prevRouteKey) { const h = v.querySelector('h1'); if (h) h.focus({preventScroll: true}); }
  }
  prevRouteKey = key;
  if (r.name === 'd' && S.days[TODAY] && !S.prompted && !S.acct && goalMet(TODAY) && stats().gd === 1) {
    S.prompted = true; save();
    setTimeout(() => sheet(`<h2 class="h2" id="sh-t">${esc(tr('accPromptT'))}</h2><p class="small">${esc(tr('accPromptB'))}</p><p class="tiny muted">${esc(tr('accSim'))}</p><div class="row"><button class="btn btn-s" style="flex:1" type="button" data-act="closeSheet">${esc(tr('later'))}</button><a class="btn btn-p" style="flex:1" href="#account" data-act="closeSheet">${esc(tr('createAcc'))}</a></div>`), 900);
  }
  checkStation();
}

/* ---------- actions ---------- */
let pickedScen = null, autoT = null;
function count(w) {
  if (!isOpen(w)) { render(); return; }
  const items = listFor(w), i = curIndex(w), x = items[i], r = rec(TODAY, w, true);
  if (r.done || (r.c[x.id] || 0) >= target(x)) return;
  let ex = null;
  if (x.mode === 'round') {
    ex = expectedOf(w, x, r);
    if (ex && ex.card.id !== x.id) { r.i = items.indexOf(ex.card); save(); pendingFocus = 'counter'; render(); window.scrollTo(0, 0); return; }
  }
  r.c[x.id] = (r.c[x.id] || 0) + 1; r.i = i; undoStack.push({w, id: x.id, i});
  if (S.haptics && navigator.vibrate) { try { navigator.vibrate(r.c[x.id] >= target(x) ? [12, 40, 12] : 8); } catch (e) {} }
  const itemNow = x.mode === 'round' ? true : r.c[x.id] >= target(x);
  const nextRound = x.mode === 'round' ? expectedOf(w, x, r) : null;
  const all = items.every((y) => (r.c[y.id] || 0) >= target(y));
  if (all) r.done = true;
  save(); pendingFocus = 'counter'; render();
  const c = document.getElementById('counter'); if (c) { c.classList.remove('tap'); void c.offsetWidth; c.classList.add('tap'); }
  if (!all && !(itemNow && S.auto)) return;
  clearTimeout(autoT);
  const countedDay = TODAY;
  autoT = setTimeout(() => withState(() => {
    if (TODAY !== countedDay || route().name !== 'r' || route().w !== w || !isOpen(w)) return;
    const current = rec(TODAY, w);
    if (!current || current.i !== i) return;
    if (all && current.done) { location.hash = '#d-' + w; return; }
    if (current.done) return;
    const unfinished = y => !itemDone(current, y);
    let next = nextRound ? items.indexOf(nextRound.card) : items.findIndex((y, k) => k > i && unfinished(y));
    if (next < 0) next = items.findIndex(unfinished);
    if (next >= 0) { current.i = next; save(); pendingFocus = 'counter'; render(); window.scrollTo(0, 0); }
  }), all ? 550 : 520);
}
function finish(w) {
  if (!isOpen(w)) { render(); return; }
  const r = rec(TODAY, w, true); if (!listFor(w).every((y) => (r.c[y.id] || 0) >= target(y))) return;
  r.done = true; save(); location.hash = '#d-' + w;
}
function undo(w) {
  if (!isOpen(w)) { render(); return; }
  clearTimeout(autoT);
  let k = -1; for (let j = undoStack.length - 1; j >= 0; j--) if (undoStack[j].w === w) { k = j; break; }
  if (k < 0) return; const u = undoStack.splice(k, 1)[0]; const r = rec(TODAY, w, true);
  r.done = false; r.c[u.id] = Math.max(0, (r.c[u.id] || 0) - 1); r.i = u.i; save(); pendingFocus = 'counter'; render(); toast(tr('undone'));
}
function setGoal(g) {
  const cur = goalOn(TODAY), pd = pending();
  if ((pd ? pd.g : cur) === g) return;
  if (g === cur) { S.goals = S.goals.filter((x) => x.from <= TODAY); save(); render(); toast(tr('goalSaved')); return; }
  sheet(`<h2 class="h2" id="sh-t">${esc(tr('goalChangeT', {g: goalName(g)}))}</h2><p class="small">${esc(tr('goalChangeB'))}</p><p class="tiny muted">${esc(tr('goalScope'))}</p><div class="row"><button class="btn btn-s" style="flex:1" type="button" data-act="closeSheet">${esc(tr('cancel'))}</button><button class="btn btn-p" style="flex:1" type="button" data-act="confirmGoal" data-v="${g}">${esc(tr('confirm'))}</button></div>`);
}
function daySheet(s) {
  const lab = fmtCal(s, {weekday: 'long', day: 'numeric', month: 'long'});
  let body;
  if (s > TODAY) body = `<p class="small muted">${esc(tr('dayFuture'))}</p><p class="small">${esc(tr('plantOfDay', {k: flower(kindOf(s))}))}</p>`;
  else if (s < S.started) body = `<p class="small muted">${esc(tr('dayPre'))}</p>`;
  else {
    const met = goalMet(s), pl = plantOn(s);
    body = `<p><b>${esc(met ? tr('dayGoalMet') : (s === TODAY ? tr('notStarted') : tr('dayGoalNot')))}</b></p>
      <div>${W.map((w) => `<div class="wrow w-${w}">${I(w)}<span class="t">${esc(wName(w))}</span><span class="small ${isDone(s, w) ? '' : 'muted'}">${esc(isDone(s, w) ? tr('completed') : '—')}</span></div>`).join('')}</div>
      <div class="row">${pl ? G.icon(kindOf(s), 3, isDark(), 34) : ''}<span class="small">${esc(pl ? tr('dayPlant', {k: flower(kindOf(s))}) : tr('dayNoPlant'))}</span></div>`;
  }
  sheet(`<h2 class="h2" id="sh-t">${esc(lab)}</h2><p class="tiny muted">${esc(fmtCal(s, {day: 'numeric', month: 'long', year: 'numeric'}, OTHER()))}</p>${body}<button class="btn btn-s" type="button" data-act="closeSheet">${esc(tr('close'))}</button>`);
}
function badgeSheet(id) {
  const b = findBadge(id); if (!b) return;
  const st = stats(), n = b[1], on = st.gd >= n;
  sheet(`<div style="display:grid;place-items:center"><span class="medal t${stTier(n)} huge${on ? '' : ' lock'}"><span>${N(n)}</span></span></div><h2 class="h2" id="sh-t" style="text-align:center">${esc(stName(n))}</h2><p class="small" style="text-align:center">${esc(tr('bd_goal', {n: cnt(n, 'day')}))}</p><p style="text-align:center"><b>${esc(on ? tr('stReachedOn', {d: fmtCal(st.reach[n], {day: 'numeric', month: 'long', year: 'numeric'})}) : tr('bProgress', {a: N(Math.min(st.gd, n)), b: N(n)}))}</b></p>${on ? '' : `<div class="bar"><i style="width:${Math.round(Math.min(st.gd, n) / n * 100)}%"></i></div>`}<button class="btn btn-p" type="button" data-act="closeSheet">${esc(tr('close'))}</button>`);
}

const closeLang = (except) => document.querySelectorAll('.lp.open').forEach((lp) => { if (lp === except) return; lp.classList.remove('open'); const b = lp.querySelector('.lp-cur'); if (b) b.setAttribute('aria-expanded', 'false'); });
document.addEventListener('pointerdown', (e) => { closeLang(e.target.closest && e.target.closest('.lp')); });
document.addEventListener('click', (e) => {
  if (!e.target.closest('a,button,input,select,label,[data-act],.sheet') && e.target.closest('.reader') && e.clientY > window.innerHeight * .45) {
    const c = document.getElementById('counter'); if (c && !c.disabled) { c.click(); return; }
  }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const link = el.closest('a[href^="#"]');
  if (link) e.preventDefault();
  const hash = location.hash;
  withState(() => {
    if (location.hash !== hash) return;
    handleAction(el, e);
    if (link) location.hash = link.hash;
  });
});
function handleAction(el, e) {
  const a = el.dataset.act, v = el.dataset.v, r = route();
  if (r.name === 'r' && !isOpen(r.w)) { render(); return; }
  if (a === 'scrim') { if (e.target === el) closeSheet(); return; }
  switch (a) {
    case 'language': { const fromPick = !!el.closest('.lp'); S.lang = v; t = L[v]; save(); if (fromPick) pendingFocus = '.lp-cur'; else pendingFocus = `[data-act=language][data-v="${v}"]`; render(); if (document.querySelector('.sheet')) closeSheet(); break; }
    case 'theme': S.theme = v; save(); render(); break;
    case 'cal': S.cal = v; save(); pendingFocus = `[data-act=cal][data-v="${v}"]`; render(); break;
    case 'calToggle': S.cal = CAL() === 'h' ? 'g' : 'h'; save(); pendingFocus = '[data-act=calToggle]'; render(); break;
    case 'toggleTheme': S.theme = isDark() ? 'light' : 'dark'; save(); pendingFocus = '[data-act=toggleTheme]'; render(); break;
    case 'count': count(r.w); break;
    case 'fcount': { const c = freeToday(), x = FREE[r.i]; c[x.id] = (c[x.id] || 0) + 1; save(); const n = c[x.id], tg = freeTarget();
      if (S.haptics && navigator.vibrate) navigator.vibrate(tg && n === tg ? [30, 60, 30] : 8);
      const b = document.getElementById('counter'); b.innerHTML = freeInner(n); b.setAttribute('aria-label', tr('freeCount', {n: N(n)}));
      b.classList.toggle('reached', !!(tg && n >= tg)); b.classList.remove('pop', 'hit'); void b.offsetWidth; b.classList.add(tg && n === tg ? 'hit' : 'pop');
      const rs = document.querySelector('[data-act=freset]'); if (rs) rs.disabled = false; break; }
    case 'ftg': S.ftg = Number(v); save(); pendingFocus = `[data-act=ftg][data-v="${v}"]`; render(); break;
    case 'freset': { const c = freeToday(); delete c[FREE[r.i].id]; save(); pendingFocus = '#counter'; render(); break; }
    case 'fnav': location.hash = '#f-' + (r.i + Number(v)); break;
    case 'transToggle': S.trans = S.trans === false; save(); pendingFocus = '[data-act=transToggle]'; render(); break;
    case 'undo': undo(r.w); break;
    case 'finish': finish(r.w); break;
    case 'nav': { clearTimeout(autoT); const rr = rec(TODAY, r.w, true); rr.i = Math.max(0, Math.min(listFor(r.w).length - 1, curIndex(r.w) + Number(v))); save(); pendingFocus = 'counter'; render(); window.scrollTo(0, 0); break; }
    case 'jump': { const rr = rec(TODAY, el.dataset.w, true); rr.i = Number(el.dataset.i); save(); break; }
    case 'size': { const i = SIZE_ORDER.indexOf(S.size) + Number(v); if (i < 0 || i > 2) break; S.size = SIZE_ORDER[i]; save(); applySize();
      const c = document.querySelector('.tsz'); if (c) c.outerHTML = sizeCtl(); const nb = document.querySelector(`.tsz [data-v="${v}"]`); if (nb) nb.focus(); break; }
    case 'sizeLevel': S.size = v; save(); pendingFocus = `[data-act=sizeLevel][data-v="${v}"]`; render(); break;
    case 'lpToggle': { const lp = el.closest('.lp'), open = !lp.classList.contains('open'); lp.classList.toggle('open', open); el.setAttribute('aria-expanded', String(open)); break; }
    case 'focusMode': S.focus = !S.focus; save(); pendingFocus = '[data-act=focusMode]'; render(); break;
    case 'tab': location.hash = v === 'today' ? '#progress' : '#' + v; break;
    case 'month': { const [y, m] = calMonth.split('-').map(Number); const d = new Date(y, m - 1 + Number(v), 1); calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; pendingFocus = `[data-act=month][data-v="${v}"]`; render(); break; }
    case 'day': daySheet(v); break;
    case 'badge': badgeSheet(v); break;
    case 'goal': setGoal(v); break;
    case 'confirmGoal': S.goals = S.goals.filter((x) => x.from <= TODAY); S.goals.push({from: addDays(TODAY, 1), g: v}); save(); closeSheet(); render(); toast(tr('goalChanged')); break;
    case 'cancelGoal': S.goals = S.goals.filter((x) => x.from <= TODAY); save(); render(); toast(tr('goalSaved')); break;
    case 'toggle': S[v] = !S[v]; save(); pendingFocus = `[data-act=toggle][data-v="${v}"]`; render(); break;
    case 'remOn': S.rem[v].on = !S.rem[v].on; save(); pendingFocus = `[data-act=remOn][data-v="${v}"]`; render(); break;
    case 'remTest': banner(suggested() || 'm'); break;
    case 'closeBanner': document.getElementById('banner').innerHTML = ''; break;
    case 'demo': pickedScen = S.scenario || 'typical'; demoSheet(); break;
    case 'pickScen': pickedScen = v; el.parentElement.querySelectorAll('[role=radio]').forEach((b) => b.setAttribute('aria-checked', b === el)); break;
    case 'applyScen': applyScenario(pickedScen || 'typical'); closeSheet(); if (location.hash !== '#home') location.hash = '#home'; else render(); toast(tr('scenarioApplied')); break;
    case 'reset': sheet(`<h2 class="h2" id="sh-t">${esc(tr('reset'))}</h2><p class="small">${esc(tr('resetConfirm'))}</p><div class="row"><button class="btn btn-s" style="flex:1" type="button" data-act="closeSheet">${esc(tr('cancel'))}</button><button class="btn btn-p" style="flex:1;background:var(--status-error)" type="button" data-act="doReset">${esc(tr('reset'))}</button></div>`); break;
    case 'doReset': { const lang = S.lang; S = fresh(lang); undoStack = []; closeSheet(); save(); location.hash = '#home'; render(); toast(tr('resetDone')); break; }
    case 'signIn': S.acct = {via: v}; save(); render(); toast(tr('accSignedIn')); break;
    case 'signOut': S.acct = null; save(); render(); break;
    case 'closeSheet': closeSheet(); break;
    case 'skip': { const h = document.querySelector('#view h1, #view [tabindex]'); if (h) h.focus(); break; }
  }
}
document.addEventListener('change', (e) => {
  const el = e.target; if (el.dataset.act === 'remTime') {
    withState(() => {
      const reminder = S.rem[el.dataset.v];
      if (validTime(el.value)) { reminder.t = el.value; save(); }
      else el.value = reminder.t;
    });
  }
});
document.addEventListener('submit', (e) => {
  const f = e.target; if (f.dataset.form !== 'email') return; e.preventDefault();
  const inp = f.querySelector('input'), err = f.querySelector('#em-err');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inp.value.trim())) { err.textContent = tr('emailInvalid'); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
  withState(() => { S.acct = {via: 'email'}; save(); render(); toast(tr('accSignedIn')); });
});
document.addEventListener('keydown', (e) => {
  const sh = document.querySelector('.sheet');
  if (sh) {
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key === 'Tab') { const f = [...sh.querySelectorAll('button:not([disabled]),[href],input')]; if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); } }
    return;
  }
  if (e.key === 'Escape' && document.activeElement && document.activeElement.closest && document.activeElement.closest('.lp')) { closeLang(); const c = document.querySelector('.lp-cur'); if (c) { c.blur(); c.focus({preventScroll: true}); } }
  const r = route();
  if (e.target.getAttribute && e.target.getAttribute('role') === 'tab' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const tabs = [...document.querySelectorAll('[role=tab]')]; const i = tabs.indexOf(e.target); const step = (e.key === 'ArrowLeft') === rtl() ? 1 : -1;
    const nx = tabs[(i + step + tabs.length) % tabs.length]; pendingFocus = nx.id; location.hash = nx.dataset.v === 'today' ? '#progress' : '#' + nx.dataset.v; e.preventDefault(); return;
  }
  if (r.name !== 'r' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const fwd = (e.key === 'ArrowLeft') === rtl(); const b = document.querySelector(`[data-act=nav][data-v="${fwd ? 1 : -1}"]`); if (b && !b.disabled) b.click(); e.preventDefault(); }
  else if ((e.key === 'z' || e.key === 'Z') && !e.metaKey) { withState(() => undo(r.w)); }
  else if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) { e.preventDefault(); withState(() => count(r.w)); }
});
window.addEventListener('hashchange', () => { document.getElementById('toast').innerHTML = ''; withState(render); });

function refreshClock() {
  const r = route(), now = new Date();
  if (r.name === 'r' && !isOpen(r.w)) { render(); return; }
  if (document.querySelector('.sheet, .lp.open')) return;
  if (suggested() !== lastSlot || (r.name === 'home' && Math.floor(now.getTime() / 60000) !== lastMinute && document.querySelector('.wx-time'))) render();
}
function resume() { withState(refreshClock); }
window.addEventListener('focus', resume);
window.addEventListener('pageshow', resume);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
window.addEventListener('storage', e => {
  if (e.key === KEY || e.key === null) withState(render);
});
setInterval(() => withState(() => {
  const now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  W.forEach((w) => { const rm = S.rem[w]; const k = TODAY + w; if (rm.on && rm.t === hm && !isDone(TODAY, w) && !S.fired[k]) { S.fired[k] = 1; save(); banner(w); } });
  refreshClock();
}), 15000);

withState(render);
})();
