/* وِرد | Wird — interactive prototype. Vanilla JS, hash routing, state in localStorage (this browser only). */
(function () {
'use strict';
const RAW = window.WIRD_DATA || null, DEMO = window.WIRD_DEMO || null, L = window.WIRD_I18N, F = window.WirdFlowers;
/* Two builds share this code: the internal build loads the full review file (WIRD_DATA),
   the public demo loads only the demo metadata (WIRD_DEMO) with placeholder texts. */
const BUILD = RAW ? 'internal' : 'demo';
const W = ['m', 'e', 's'], CAT = {m: 'morning', e: 'evening', s: 'sleep'};
const GOALS = {m: ['m'], me: ['m', 'e'], mes: ['m', 'e', 's']};
const KEY = 'wird.prototype.v2.' + (window.WIRD_DATA ? 'internal' : 'demo'), DAY = 864e5, EPOCH = '2026-12-07';

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((parse(a) - parse(b)) / DAY);
let TODAY = iso(new Date());
const kindOf = (s) => F.KINDS[(((diff(s, EPOCH) + 1) % 9) + 9) % 9];

/* ---------- state ---------- */
let storageOK = true;
function load() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { storageOK = false; return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { storageOK = false; } }
function guessLang() { const n = (navigator.language || 'ar').toLowerCase(); return n.startsWith('ar') ? 'ar' : (n.startsWith('id') || n.startsWith('ms')) ? 'id' : n.startsWith('en') ? 'en' : 'ar'; }
function fresh(lang) {
  return {v: 1, lang: lang || 'ar', theme: 'system', size: 25, auto: true, haptics: true,
    goals: [{from: TODAY, g: 'me'}], days: {}, started: TODAY,
    rem: {m: {on: true, t: '06:00'}, e: {on: true, t: '16:30'}, s: {on: false, t: '22:30'}}, fired: {},
    acct: null, prompted: false, welcomed: false, scenario: null, focus: false, cal: 'h'};
}
let S = load();
if (!S || S.v !== 1) S = fresh('ar');
if (!L[S.lang]) S.lang = 'ar';

/* ---------- content ---------- */
/* Content is used exactly as listed in the data file: texts, translations, sources, order (category_order) and counts.
   Nothing is composed or edited here; this only maps the file's fields to what the reader needs. */
const MODE = {repeat: 'count', acknowledge: 'btn', sequence: 'seq', linked_round: 'round'};
const SRC = RAW || DEMO;
const ROUNDS = (RAW ? RAW.scope_decisions.sleep_round_group.rounds : DEMO.sleep_round_group.rounds) || 3;
/* Short source line for the reader: the parts of reference_as_listed that carry a hadith number
   (top-level «؛» segments, parentheses dropped); falls back to audit.evidence. The full record stays in the data file. */
function shortRef(x) {
  const segs = [], s = (x.source && x.source.reference_as_listed) || '';
  let depth = 0, cur = '';
  for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === '؛' && depth === 0) { segs.push(cur); cur = ''; } else cur += ch; }
  segs.push(cur);
  const out = segs.map((p) => { const m = /^(.*?\d+[a-z]?)(?![\da-z])/.exec(p.replace(/\s*\([^)]*\)/g, '').trim()); return m ? m[1] : null; }).filter(Boolean);
  if (out.length) return out.join('، ');
  const ev = x.audit && x.audit.evidence;
  if (ev && ev.book_or_reference) return String(ev.hadith_number || '') && !String(ev.book_or_reference).includes(String(ev.hadith_number)) ? `${ev.book_or_reference} ${ev.hadith_number}` : ev.book_or_reference;
  return s;
}
function normalize() {
  const byId = {}; SRC.items.forEach((x) => { byId[x.id] = x; });
  const out = {};
  W.forEach((w) => {
    out[w] = (SRC.category_order[CAT[w]] || []).map((id) => {
      const x = byId[id]; if (!x) return null;
      if (RAW) {
        const ev = w === 'e' && x.evening_text && x.evening_text.ar ? x.evening_text : null;
        return {id, no: x.hisn_number, title: (x.title_by_category && x.title_by_category[CAT[w]]) || x.title_ar,
          text: ev ? {ar: ev.ar, en: ev.en, id: ev.id} : {ar: x.text.ar, en: x.text.en, id: x.text.id},
          mode: MODE[x.counter_mode] || 'btn', reps: x.repetitions,
          steps: (x.steps || []).map((s) => ({ar: s.ar, n: s.repetitions})),
          group: x.counter_mode === 'linked_round' ? (x.round_group || 'round') : null,
          source: x.source || {}, note: x.note_ar || null, ref: shortRef(x), refUrl: (x.audit && x.audit.evidence && x.audit.evidence.url) || (x.source && x.source.chapter_url) || null};
      }
      return {id, no: null, title: null, text: x.text, mode: MODE[x.counter_mode] || 'btn', reps: x.repetitions,
        steps: (x.steps || []).map((s) => ({ar: s.text.ar, en: s.text.en, id: s.text.id, n: s.repetitions})),
        group: x.counter_mode === 'linked_round' ? (x.group_id || 'round') : null, source: null, note: null};
    }).filter(Boolean);
  });
  return out;
}
const LISTS = normalize();
const listFor = (w) => LISTS[w];
const target = (x) => x.mode === 'seq' ? x.steps.reduce((a, s) => a + s.n, 0) : x.mode === 'round' ? ROUNDS : x.mode === 'count' ? (x.reps || 1) : 1;
const modeOf = (x) => x.mode;
const titleOf = (x, i) => x.title || tr('demoItem', {n: N(i + 1)});
const titleAttrs = () => BUILD === 'internal' ? 'lang="ar" dir="rtl"' : `lang="${S.lang}" dir="${t.dir}"`;
const noticeText = () => BUILD === 'internal' ? tr('noticeInternal') : (DEMO.notice[S.lang] || DEMO.notice.ar);
const chipText = () => tr(BUILD === 'internal' ? 'chipInternal' : 'chipDemo');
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
function goalOn(date) { let g = S.goals[0].g; for (const x of S.goals) if (x.from <= date) g = x.g; return g; }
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
  let gd = 0, wr = 0, pl = 0, best = 0, run = 0, last = null, lastMet = null; const kinds = [];
  for (let d = S.started; d <= TODAY; d = addDays(d, 1)) {
    const met = goalMet(d);
    if (met) { gd++; run++; best = Math.max(best, run); if (d < TODAY) lastMet = d; } else if (d !== TODAY) run = 0;
    wr += doneCount(d);
    if (plantOn(d)) { pl++; kinds.push(kindOf(d)); last = d; }
  }
  return {gd, wr, pl, best, kinds, last, lastMet, cur: streak()};
}
function suggested() {
  const h = new Date().getHours(); let w = h >= 3 && h < 12 ? 'm' : h >= 12 && h < 20 ? 'e' : 's';
  if (isDone(TODAY, w)) { const o = W.find((x) => !isDone(TODAY, x)); if (!o) return null; w = o; }
  return w;
}

/* ---------- i18n ---------- */
let t = L[S.lang];
const tr = (k, p) => { let s = t[k] != null ? t[k] : (L.ar[k] != null ? L.ar[k] : k); if (p) for (const a in p) s = s.split('{' + a + '}').join(p[a]); return s; };
const N = (n) => new Intl.NumberFormat(t.locale).format(n);
const PL = {
  ar: {day: ['يوم واحد', 'يومان', '{n} أيام', '{n} يومًا'], plant: ['نبتة واحدة', 'نبتتان', '{n} نباتات', '{n} نبتة'], item: ['ذكر واحد', 'ذكران', '{n} أذكار', '{n} ذكرًا'], bed: ['حوض واحد', 'حوضان', '{n} أحواض', '{n} حوضًا'], kind: ['نوع واحد', 'نوعان', '{n} أنواع', '{n} نوعًا'], times: ['مرة واحدة', 'مرتان', '{n} مرات', '{n} مرة'], round: ['جولة واحدة', 'جولتان', '{n} جولات', '{n} جولة']},
  en: {day: ['1 day', '{n} days'], plant: ['1 plant', '{n} plants'], item: ['1 dhikr', '{n} adhkar'], bed: ['1 bed', '{n} beds'], kind: ['1 kind', '{n} kinds'], times: ['once', '{n} times'], round: ['1 round', '{n} rounds']},
  id: {day: ['{n} hari'], plant: ['{n} tanaman'], item: ['{n} zikir'], bed: ['{n} petak'], kind: ['{n} jenis'], times: ['{n} kali'], round: ['{n} putaran']}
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
  leaf: '<path d="M5 19c0-8 5-13 14-13 0 9-5 14-13 14"/><path d="M5 19 13 11"/>'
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
if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (S.theme === 'system') render(); });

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
function potSvg(kind, stage) { return F.potted(kind, stage, isDark()); }
function stageTrack(cur) {
  return `<div class="ptrack" role="img" aria-label="${esc(stageName(cur))}">${[0, 1, 2, 3].map((i) => `<div class="ps${i <= cur ? ' on' : ''}${i === cur ? ' now' : ''}"><i></i><span>${esc(stageName(i))}</span></div>`).join('')}</div>`;
}
function remainMsg(n) { return n === 3 ? tr('plantBloomed', {k: flower(kindOf(TODAY))}) : tr('plantRemain' + (3 - n)); }
const seg = (name, opts, cur, cls) => `<div class="seg ${cls || ''}" role="radiogroup" aria-label="${esc(tr(name))}">${opts.map(([v, lab, extra]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-act="${name}" data-v="${v}" ${extra || ''}>${lab}</button>`).join('')}</div>`;
const langSeg = (compact) => seg('language', Object.keys(L).map((k) => [k, compact ? L[k].short : L[k].name, `lang="${k}"${compact ? ` aria-label="${L[k].name}"` : ''}`]), S.lang, compact ? '' : 'seg-wide');
const themeBtn = () => `<button class="ibtn" type="button" data-act="toggleTheme" aria-label="${esc(tr(isDark() ? 'toLight' : 'toDark'))}">${I(isDark() ? 'sun' : 'moon')}</button>`;
const demoChip = () => S.scenario ? `<button type="button" class="chip chip-demo" data-act="demo">${I('spark')}${esc(tr('demo'))}</button>` : '';
const header = (title, back) => `<div class="top">${back ? `<a class="ibtn" href="#${back}" aria-label="${esc(tr('back'))}">${backIcon()}</a>` : ''}<h1 class="h1" tabindex="-1" style="flex:1">${esc(title)}</h1>${themeBtn()}</div>`;

/* ---------- views ---------- */
function vHome() {
  const st = stats(), sw = suggested(), n = doneCount(TODAY), g = goalOn(TODAY), gw = GOALS[g];
  const hour = new Date().getHours(); const greet = hour >= 3 && hour < 12 ? 'greet_m' : hour < 20 && hour >= 12 ? 'greet_e' : 'greet_s';
  const date = fmtCal(TODAY, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const back = st.cur === 0 && st.lastMet && diff(TODAY, st.lastMet) > 1;
  let hero;
  if (sw) {
    const p = prog(sw);
    const line = p.started ? tr('stoppedAt', {a: N(Math.min(p.i + 1, p.t)), b: N(p.t)}) : cnt(p.t, 'item');
    hero = `<section class="hero w-${sw}" aria-labelledby="hero-t"><span class="small wc" style="display:flex;align-items:center;gap:6px">${I(sw)}${esc(tr('hero_kicker_' + sw))}</span><h2 id="hero-t">${esc(wName(sw))}</h2><p class="small muted" style="margin-bottom:10px">${esc(line)}</p><div class="bar" style="margin-bottom:14px"><i style="width:${p.t ? Math.round(p.n / p.t * 100) : 0}%;background:var(--wg)"></i></div><a class="btn btn-p btn-block" href="#r-${sw}">${esc(tr(p.started ? 'resume' : 'start'))}</a></section>`;
  } else {
    hero = `<section class="hero w-e" aria-labelledby="hero-t"><span class="small wc">${esc(tr('hero_kicker_done'))}</span><div class="pot grow" style="width:104px;margin:6px 0">${potSvg(kindOf(TODAY), 3)}</div><h2 id="hero-t">${esc(tr('allDoneTitle'))}</h2><p class="small muted" style="margin-bottom:12px">${esc(tr('plantBloomed', {k: flower(kindOf(TODAY))}))}</p><a class="btn btn-s btn-block" href="#garden">${esc(tr('toGarden'))}</a></section>`;
  }
  const rows = W.map((w) => { const p = prog(w); const s = p.done ? tr('completed') : p.started ? tr('of', {a: N(p.n), b: N(p.t)}) : tr('notStarted');
    return `<a class="wrow w-${w}" href="#${p.done ? 'w-' : 'r-'}${w}" style="color:inherit;text-decoration:none">${I(w)}<span class="t">${esc(tr('ws_' + w))}</span><span class="small ${p.done ? '' : 'muted'}" style="${p.done ? 'font-weight:700' : ''}">${p.done ? I('check') : ''}${esc(s)}</span></a>`; }).join('');
  const metN = gw.filter((w) => isDone(TODAY, w)).length;
  const ringCard = `<section class="card" aria-labelledby="today-t"><h2 class="sr" id="today-t">${esc(tr('todayWirds'))}</h2><div class="row" style="gap:16px;align-items:center">${ring(96, TODAY)}<div style="flex:1">${rows}</div></div><p class="small muted" style="margin-top:8px;border-top:1px solid var(--line);padding-top:8px">${esc(tr('goalToday', {a: N(metN), b: N(gw.length)}))}${SEP()}${esc(goalName(g))}</p></section>`;
  const streakNum = st.cur ? `<div class="num">${N(st.cur)} <small>${esc(dayUnit(st.cur))}</small></div><span class="tiny muted">${esc(tr('longest', {n: cnt(st.best, 'day')}))}</span>`
    : `<div class="num num--start">${esc(tr('startToday'))}</div><span class="tiny muted">${esc(st.best ? tr('longest', {n: cnt(st.best, 'day')}) : tr('streakStartHint'))}</span>`;
  const streakCard = `<a class="card streak" href="#history" aria-label="${esc(tr('streak') + ': ' + cnt(st.cur, 'day'))}"><div class="sk-num"><span class="small muted">${esc(tr('streak'))}</span>${streakNum}</div><span class="vsep"></span><div style="flex:1">${weekMini()}</div></a>`;
  const k = kindOf(TODAY);
  const plantCard = `<a class="card plantcard" href="#progress"><div class="pot" style="width:84px">${potSvg(k, n)}</div><div style="flex:1;display:flex;flex-direction:column;gap:6px"><b>${esc(tr('plantOfDay', {k: flower(k)}))}</b><span class="small muted">${esc(stageName(n))}${SEP()}${esc(remainMsg(n))}</span><div class="pbar" aria-hidden="true">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><span class="tiny muted">${esc(tr('gardenCount', {n: cnt(st.pl, 'plant')}))}</span></div></a>`;
  return `<div class="page page--wide">
    <header class="hhead"><a class="brand hh-brand" href="#home"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="34" height="34" alt=""><b>${esc(tr('appName'))}</b></a>
      <div class="hh-greet"><h1 class="h2" tabindex="-1">${esc(tr(greet))}</h1><button type="button" class="datebtn" data-act="calToggle" aria-label="${esc(date + SEP() + tr('calToggle'))}">${I('cal')}<span>${esc(date)}</span></button></div>
      <div class="hh-chip">${demoChip()}</div><div class="tools hh-tools">${langSeg(true)}${themeBtn()}</div></header>
    ${back ? `<div class="notice n-info">${I('leaf')}<span>${esc(tr('welcomeBack'))}</span></div>` : ''}
    ${!storageOK ? `<div class="notice n-error">${I('info')}<span>${esc(tr('storageOff'))}</span></div>` : ''}
    ${streakCard}
    <div class="hgrid"><div class="hmain">${hero}</div><div class="stack">${ringCard}${plantCard}</div></div>
  </div>`;
}

function vAdhkar() {
  const cards = W.map((w) => { const p = prog(w); const s = p.done ? tr('completed') : p.started ? tr('of', {a: N(p.n), b: N(p.t)}) : tr('notStarted');
    return `<a class="card wcard w-${w}" href="#w-${w}"><span class="wico">${I(w)}</span><div style="flex:1;display:flex;flex-direction:column;gap:4px"><div class="between"><b>${esc(wName(w))}</b><span class="small ${p.done ? '' : 'muted'}" style="${p.done ? 'font-weight:700;color:var(--wc)' : ''}">${esc(s)}</span></div><span class="small muted">${esc(cnt(p.t, 'item'))}</span><div class="bar"><i style="width:${Math.round(p.n / p.t * 100)}%;background:var(--wg)"></i></div></div>${fwdIcon()}</a>`; }).join('');
  return `<div class="page page--wide">${header(tr('adhkarTitle'))}<p class="muted small">${esc(tr(BUILD === 'internal' ? 'adhkarSub' : 'adhkarSubDemo'))}</p>
    ${BUILD === 'demo' ? `<div class="notice n-review">${I('flag')}<span>${esc(noticeText())}</span></div>` : ''}
    <div class="stack wgrid">${cards}</div>
  </div>`;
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
    <section class="card stack"><div class="row"><span class="wico">${I(w)}</span><div style="flex:1"><b>${esc(p.done ? tr('completed') : p.started ? tr('stoppedAt', {a: N(Math.min(p.i + 1, p.t)), b: N(p.t)}) : tr('notStarted'))}</b><p class="small muted">${esc(tr('of', {a: N(p.n), b: N(p.t)}))}</p></div></div><div class="bar"><i style="width:${Math.round(p.n / p.t * 100)}%;background:var(--wg)"></i></div><a class="btn btn-p btn-block" href="#r-${w}">${esc(btn)}</a></section>
    <section class="card" aria-labelledby="lt"><h2 class="h2" id="lt" style="font-size:16px">${esc(tr('listTitle'))}</h2><div class="items">${list}</div></section>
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
    body = `<div class="steps" style="margin-bottom:4px" lang="${S.lang}" dir="${t.dir}"><div class="between tiny muted" style="font-family:var(--font-ui)"><b>${esc(tr('roundOf', {a: N(rd), b: N(ROUNDS)}))}</b><span>${esc(tr(BUILD === 'internal' ? 'roundHint' : 'roundHintDemo'))}</span></div>${g.map((y) => { const yc = (r && r.c[y.id]) || 0, ok = ex ? yc >= rd : true;
      return `<div class="step${y.id === x.id ? ' cur' : ''}" style="font-size:16px;font-family:var(--font-ui)"><span ${titleAttrs()}>${esc(titleOf(y, listFor(w).indexOf(y)))}</span><small>${ok ? I('check') : ''}</small></div>`; }).join('')}</div>` + body;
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
    counter = `<button id="counter" class="counter${done ? ' done' : ''}" type="button" data-act="count" aria-label="${esc(done ? tr('completed') : tr('tapAria', {a: N(c), b: N(tg)}))}"><svg class="rg" viewBox="0 0 148 148" aria-hidden="true"><circle cx="74" cy="74" r="${R}" fill="none" stroke="${done ? 'transparent' : 'var(--bg-sunken)'}" stroke-width="5"/>${done ? '' : `<circle cx="74" cy="74" r="${R}" fill="none" stroke="var(--clay-500)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - fr)).toFixed(1)}" transform="rotate(-90 74 74)${rtl() ? '' : ' scale(-1 1) translate(-148 0)'}"/>`}</svg><span><span class="cn">${done ? I('check', 'ico') : N(shown)}</span><span class="co">${done ? esc(tr('completed')) : esc(tr('of', {a: '', b: N(of)}).trim())}</span></span></button>`;
  }
  const canUndo = undoStack.some((u) => u.w === w);
  const src = x.source;
  const transBlock = S.lang === 'ar' ? '' : trl ? `<div class="trans" lang="${S.lang}" dir="ltr"><p>${esc(trl)}</p></div>` : `<div class="notice n-info meta" lang="${S.lang}" dir="ltr">${I('info')}<span>${esc(tr('transNA'))}</span></div>`;
  const title = titleOf(x, i);
  return `<div class="reader w-${w}${S.focus ? ' focus' : ''}">
    <header class="rtop"><div class="between"><a class="ibtn" href="#w-${w}" aria-label="${esc(tr('exitReader'))}">${I('x')}</a>
      <div style="flex:1;text-align:center"><b style="display:block;font-size:15px">${esc(wName(w))}</b><span class="tiny muted">${esc(tr('itemNo', {a: N(i + 1), b: N(items.length)}))}</span></div>
      <div class="row" style="gap:6px"><button class="ibtn" type="button" data-act="size" data-v="-2" aria-label="${esc(tr('smaller'))}" ${S.size <= 21 ? 'disabled' : ''}>${I('minus')}</button><button class="ibtn" type="button" data-act="size" data-v="2" aria-label="${esc(tr('larger'))}" ${S.size >= 37 ? 'disabled' : ''}>${I('plus')}</button><button class="ibtn" type="button" data-act="focusMode" aria-pressed="${!!S.focus}" aria-label="${esc(tr('focus'))}">${I('focus')}</button></div></div>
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
  const n = doneCount(TODAY), k = kindOf(TODAY), st = stats(), met = goalMet(TODAY), nx = W.find((x) => !isDone(TODAY, x));
  return `<main class="donescr" id="view-d"><div class="pot grow" style="width:180px">${potSvg(k, n)}</div>
    <h1 class="h1" tabindex="-1">${esc(tr('doneTitle', {w: wName(w)}))}</h1>
    <p>${esc(tr('doneStage', {s: stageName(n)}))}${SEP()}${esc(remainMsg(n))}</p>
    ${met ? `<p class="muted">${esc(tr('doneStreak', {n: cnt(st.cur, 'day')}))}</p>` : ''}
    <div class="stack" style="width:100%;max-width:340px;margin-top:8px">
      ${nx ? `<a class="btn btn-p btn-block" href="#r-${nx}">${esc(tr('doneNext', {w: wName(nx)}))}</a>` : `<a class="btn btn-p btn-block" href="#garden">${esc(tr('toGarden'))}</a>`}
      <div class="row"><a class="btn btn-s" style="flex:1" href="#home">${esc(tr('goHome'))}</a><a class="btn btn-s" style="flex:1" href="#progress">${esc(tr('toProgress'))}</a></div>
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
    <div class="stats3"><div class="stat"><b>${N(st.cur)}</b><span>${esc(tr('curStreak'))}</span></div><div class="stat"><b>${N(st.best)}</b><span>${esc(tr('longStreak'))}</span></div><div class="stat"><b>${N(n)}/${N(3)}</b><span>${esc(tr('todayDone'))}</span></div></div>
    ${tl}<div id="panel" role="tabpanel" aria-labelledby="tab-${tab}" class="stack pgrid pgrid--${tab}">${panel}</div></div>`;
}
function pToday() {
  const n = doneCount(TODAY), g = goalOn(TODAY), k = kindOf(TODAY);
  const rows = W.map((w) => { const p = prog(w); return `<a class="wrow w-${w}" href="#${p.done ? 'w-' : 'r-'}${w}" style="color:inherit;text-decoration:none">${I(w)}<span class="t">${esc(tr('ws_' + w))}</span><span class="small ${p.done ? '' : 'muted'}" style="${p.done ? 'font-weight:700' : ''}">${esc(p.done ? tr('completed') : p.started ? tr('of', {a: N(p.n), b: N(p.t)}) : tr('notStarted'))}</span></a>`; }).join('');
  return `<section class="card stack" aria-labelledby="pt1"><h2 class="h2" id="pt1">${esc(tr('todayWirds'))}</h2><div class="row" style="gap:16px">${ring(112, TODAY)}<div style="flex:1">${rows}</div></div>
      <p class="small"><b>${esc(tr('goalLine', {g: goalName(g)}))}</b>${goalMet(TODAY) ? SEP() + esc(tr('goalMetToday')) : ''}</p><p class="tiny muted">${esc(tr('goalHint'))}</p></section>
    <section class="card stack" aria-labelledby="pt2"><div class="row" style="gap:14px;align-items:center"><div class="pot" style="width:96px">${potSvg(k, n)}</div><div style="flex:1"><h2 class="h2" id="pt2" style="font-size:17px">${esc(tr('plantOfDay', {k: flower(k)}))}</h2><p class="small muted">${esc(tr('plantStageLine', {s: stageName(n), a: N(n)}))}</p><p class="tiny muted" style="margin-top:4px">${esc(tr('tomorrow', {k: flower(kindOf(addDays(TODAY, 1)))}))}</p></div></div>
      ${stageTrack(n)}<p class="tiny muted">${esc(tr('plantNote'))} ${esc(tr('plantStopped'))}</p></section>`;
}
function pGarden(st) {
  if (!st.pl) return `<section class="card stack full" style="align-items:center;text-align:center;padding:28px 18px"><div class="pot" style="width:120px">${potSvg(kindOf(TODAY), 0)}</div><h2 class="h2">${esc(tr('gardenEmptyT'))}</h2><p class="small muted">${esc(tr('gardenEmptyB'))}</p><a class="btn btn-p" href="#adhkar">${esc(tr('start'))}</a></section>`;
  const beds = Math.ceil(st.pl / 9);
  const counts = {}; st.kinds.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  const coll = F.KINDS.filter((k) => counts[k]).map((k) => `<div>${F.single(k, isDark(), 30)}<span>${esc(flower(k))}</span><b>${N(counts[k])}</b></div>`).join('');
  return `<section class="card stack" aria-labelledby="g1"><div class="between"><div><h2 class="h2" id="g1">${esc(tr('gardenTitle'))}</h2><p class="small muted">${esc(cnt(st.pl, 'plant'))}${SEP()}${esc(cnt(beds, 'bed'))}</p></div></div>
      <div class="bed" role="img" aria-label="${esc(tr('gardenTitle') + ': ' + cnt(st.pl, 'plant'))}">${F.garden(st.kinds, isDark(), {ltr: !rtl()})}</div>
      <p class="small muted">${esc(tr('lastPlant', {k: flower(kindOf(st.last)), d: fmtCal(st.last, {day: 'numeric', month: 'long'})}))}</p><p class="tiny muted">${esc(tr('gardenNote'))}</p></section>
    <section class="card stack" aria-labelledby="g2"><div class="between"><h2 class="h2" id="g2" style="font-size:16px">${esc(tr('collection'))}</h2><span class="small muted">${esc(cnt(Object.keys(counts).length, 'kind'))}</span></div><div class="coll">${coll}</div></section>`;
}
const BADGES = [['first', 'check', (s) => s.wr >= 1, (s) => [Math.min(s.wr, 1), 1]], ['firstDay', 'sun', (s) => s.gd >= 1, (s) => [Math.min(s.gd, 1), 1]],
  ...[3, 7, 14, 30].map((n) => ['s' + n, n, (s) => s.best >= n, (s) => [Math.min(s.best, n), n]]),
  ...[1, 10, 25, 50].map((n) => ['f' + n, n === 1 ? 'leaf' : n, (s) => s.pl >= n, (s) => [Math.min(s.pl, n), n]])];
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
    else if (s < TODAY) { cls.push('miss'); lab = tr('dayGoalNot'); }
    else lab = tr('today');
    if (s === TODAY) cls.push('today');
    const fl = s <= TODAY && plantOn(s);
    cells += `<button type="button" class="${cls.join(' ')}" data-act="day" data-v="${s}" aria-label="${esc(fmtCal(s, {day: 'numeric', month: 'long'}) + SEP() + lab + (fl ? SEP() + tr('lgPlant') : ''))}"${s === TODAY ? ' aria-current="date"' : ''}>${N(d)}${fl ? '<i class="fm"></i>' : ''}</button>`;
  }
  const minM = S.started.slice(0, 7), maxM = TODAY.slice(0, 7);
  const mFirst = `${calMonth}-01`, mLast = `${calMonth}-${pad(dim)}`;
  const title = monthSpan(mFirst, mLast, CAL()), sub = monthSpan(mFirst, mLast, OTHER());
  const earned = BADGES.filter((b) => b[2](st)).length;
  const badges = BADGES.map((b) => { const on = b[2](st); const art = typeof b[1] === 'number' ? N(b[1]) : I(b[1]);
    return `<button type="button" class="badge${on ? '' : ' off'}" data-act="badge" data-v="${b[0]}" aria-label="${esc(tr('b_' + b[0]) + SEP() + (on ? tr('bEarned') : tr('bProgress', {a: N(b[3](st)[0]), b: N(b[3](st)[1])})))}"><span class="a">${art}</span><span>${esc(tr('b_' + b[0]))}</span></button>`; }).join('');
  return `<section class="card stack tall" aria-labelledby="h1t"><div class="between"><button class="ibtn" type="button" data-act="month" data-v="-1" aria-label="${esc(tr('prevMonth'))}" ${calMonth <= minM ? 'disabled' : ''}>${backIcon()}</button><div style="text-align:center" aria-live="polite"><h2 class="h2" id="h1t" style="font-size:16px">${esc(title)}</h2><span class="tiny muted">${esc(sub)}</span></div><button class="ibtn" type="button" data-act="month" data-v="1" aria-label="${esc(tr('nextMonth'))}" ${calMonth >= maxM ? 'disabled' : ''}>${fwdIcon()}</button></div>
      <div class="cal">${heads}${cells}</div>
      <div class="legend"><span><i style="background:var(--clay-500)"></i>${esc(tr('lgMet'))}</span><span><i style="background:var(--flower-marker)"></i>${esc(tr('lgPlant'))}</span><span><i style="border:1.5px dashed var(--line-strong)"></i>${esc(tr('lgMiss'))}</span><span><i style="background:var(--bg-sunken);opacity:.7"></i>${esc(tr('lgFuture'))}</span></div></section>
    <section class="card stack" aria-labelledby="h2t"><h2 class="h2" id="h2t" style="font-size:16px">${esc(tr('stats'))}</h2><div class="minis"><div><b>${N(st.gd)}</b><span>${esc(tr('stGoalDays'))}</span></div><div><b>${N(st.wr)}</b><span>${esc(tr('stWirds'))}</span></div><div><b>${N(st.pl)}</b><span>${esc(tr('stPlants'))}</span></div></div></section>
    <section class="card stack" aria-labelledby="h3t"><div class="between"><h2 class="h2" id="h3t" style="font-size:16px">${esc(tr('badges'))}</h2><span class="small muted">${esc(tr('badgesN', {a: N(earned), b: N(BADGES.length)}))}</span></div><div class="badges">${badges}</div><p class="tiny muted">${esc(tr('bNever'))}</p></section>`;
}
function pGoals() {
  const cur = goalOn(TODAY), pd = pending(), sel = pd ? pd.g : cur;
  const opts = ['m', 'me', 'mes'].map((g) => `<button type="button" class="goal" role="radio" aria-checked="${g === sel}" data-act="goal" data-v="${g}"><span class="rd"></span><span style="display:flex;flex-direction:column"><b>${esc(goalName(g))}</b><span class="small muted">${esc(tr('gh_' + g))}${g === cur ? SEP() + esc(tr('currentGoal')) : ''}</span></span><span class="gi">${GOALS[g].map((w) => `<span class="w-${w}" style="color:var(--wc)">${I(w)}</span>`).join('')}</span></button>`).join('');
  const ws = weekStart(TODAY); let wk = 0, wkN = 0; for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d <= TODAY && d >= S.started) { wkN++; if (goalMet(d)) wk++; } }
  const ms = TODAY.slice(0, 8) + '01'; let mo = 0, moN = 0; for (let d = ms; d <= TODAY; d = addDays(d, 1)) { if (d >= S.started) { moN++; if (goalMet(d)) mo++; } }
  return `<section class="card stack" aria-labelledby="go1"><h2 class="h2" id="go1">${esc(tr('myGoal'))}</h2><div class="stack" role="radiogroup" aria-labelledby="go1" style="gap:8px">${opts}</div>
      ${pd ? `<div class="notice n-info">${I('cal')}<span style="flex:1">${esc(tr('goalPending', {g: goalName(pd.g)}))}</span><button class="btn btn-q" type="button" data-act="cancelGoal" style="min-height:32px">${esc(tr('goalPendingCancel'))}</button></div>` : ''}
      <p class="small muted">${esc(tr('goalHistoryNote'))}</p><p class="tiny muted">${esc(tr('goalScope'))}</p></section>
    <section class="card stack" aria-labelledby="go2"><h2 class="h2" id="go2" style="font-size:16px">${esc(tr('tracking'))}</h2>
      <div class="stack" style="gap:6px"><div class="between small"><span>${esc(tr('thisWeek'))}</span><b>${esc(tr('daysOfSoFar', {a: N(wk), b: N(wkN)}))}</b></div><div class="bar"><i style="width:${wkN ? Math.round(wk / wkN * 100) : 0}%"></i></div></div>
      <div class="stack" style="gap:6px"><div class="between small"><span>${esc(fmtDate(TODAY, {month: 'long'}))}</span><b>${esc(tr('daysOfSoFar', {a: N(mo), b: N(moN)}))}</b></div><div class="bar"><i style="width:${moN ? Math.round(mo / moN * 100) : 0}%"></i></div></div></section>`;
}

/* settings & co */
function vPrefs() {
  const link = (h, ic, title, sub) => `<a class="set" href="#${h}"><span class="wico" style="background:var(--bg-sunken);color:var(--ink-muted)">${I(ic)}</span><span class="t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${fwdIcon()}</a>`;
  const sw = (k, label) => `<div class="set"><span class="t" id="lb-${k}">${esc(label)}</span><button type="button" class="switch" role="switch" aria-checked="${!!S[k]}" aria-labelledby="lb-${k}" data-act="toggle" data-v="${k}"></button></div>`;
  const remOn = W.filter((w) => S.rem[w].on).map((w) => tr('ws_' + w)).join(SEP());
  return `<div class="page page--wide">${header(tr('prefsTitle'))}
    <div class="pcols"><div class="stack">
    <section class="card stack"><h2 class="small muted" id="pl">${esc(tr('language'))}</h2>${langSeg(false)}<h2 class="small muted">${esc(tr('theme'))}</h2>${seg('theme', [['system', esc(tr('th_system'))], ['light', esc(tr('th_light'))], ['dark', esc(tr('th_dark'))]], S.theme, 'seg-wide')}<h2 class="small muted">${esc(tr('cal'))}</h2>${seg('cal', [['h', esc(tr('cal_h'))], ['g', esc(tr('cal_g'))]], CAL(), 'seg-wide')}<p class="tiny muted">${esc(fmtCal(TODAY, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))}</p></section>
    <section class="card stack"><div class="between"><label for="sz" class="small muted">${esc(tr('dhikrSize'))}</label><span class="small">${N(S.size)}</span></div><input id="sz" type="range" min="21" max="37" step="2" value="${S.size}" data-act="sizeRange"><p class="dtext" lang="ar" dir="rtl" style="text-align:center">${esc(tr('sample'))}</p></section>
    <section class="card"><h2 class="small muted">${esc(tr('reading'))}</h2>${sw('auto', tr('autoAdvance'))}${sw('haptics', tr('haptics'))}</section>
    </div><div class="stack">
    <section class="card">${link('reminders', 'bell', tr('reminders'), remOn || tr('remOff'))}${link('account', 'user', tr('account'), S.acct ? tr('accountIn', {n: S.acct.name}) : tr('accountGuest'))}${link('sources', 'doc', tr('sources'))}${link('about', 'info', tr('about'))}</section>
    <section class="card stack"><h2 class="small muted">${esc(tr('demoSection'))}</h2><button class="btn btn-s" type="button" data-act="demo">${I('spark')}${esc(tr('demoTitle'))}</button><button class="btn btn-q" type="button" data-act="reset" style="color:var(--status-error)">${esc(tr('reset'))}</button></section>
    <p class="tiny muted" style="text-align:center">${esc(tr('version'))}</p></div></div></div>`;
}
function vReminders() {
  const rows = W.map((w) => `<div class="set w-${w}"><span class="wico">${I(w)}</span><span class="t"><b id="rl-${w}">${esc(wName(w))}</b><small>${esc(tr('remHint_' + w))}</small></span><input class="time" type="time" value="${S.rem[w].t}" data-act="remTime" data-v="${w}" aria-label="${esc(tr('remTime', {w: wName(w)}))}" ${S.rem[w].on ? '' : 'disabled'}><button type="button" class="switch" role="switch" aria-checked="${S.rem[w].on}" aria-labelledby="rl-${w}" data-act="remOn" data-v="${w}"></button></div>`).join('');
  return `<div class="page">${header(tr('remTitle'), 'prefs')}<div class="notice n-info">${I('info')}<span>${esc(tr('remSim'))}</span></div><section class="card">${rows}</section><button class="btn btn-s" type="button" data-act="remTest">${I('bell')}${esc(tr('remTest'))}</button></div>`;
}
function vAccount() {
  if (S.acct) return `<div class="page">${header(tr('account'), 'prefs')}<section class="card stack" style="align-items:center;text-align:center"><span class="wico" style="width:56px;height:56px;border-radius:50%;background:var(--clay-100);color:var(--clay-700)">${I('user')}</span><b>${esc(S.acct.name)}</b><span class="chip">${esc(tr('accSignedIn'))}</span><p class="small muted">${esc(tr('accSim'))}</p><button class="btn btn-s" type="button" data-act="signOut">${esc(tr('signOut'))}</button></section></div>`;
  return `<div class="page">${header(tr('accTitle'), 'prefs')}<section class="card stack"><p>${esc(tr('accBody'))}</p><ul class="small" style="margin:0;padding-inline-start:20px">${tr('accBenefits').split('|').map((b) => `<li>${esc(b)}</li>`).join('')}</ul></section>
    <section class="card stack"><button class="btn btn-s btn-block" type="button" data-act="signIn" data-v="google"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z"/></svg>${esc(tr('accGoogle'))}</button>
      <form class="stack" data-form="email" novalidate><div class="field"><label for="em" class="small">${esc(tr('email'))}</label><input id="em" type="email" autocomplete="email" inputmode="email" dir="ltr" aria-describedby="em-err"><span id="em-err" class="small" style="color:var(--status-error)" aria-live="polite"></span></div><button class="btn btn-p btn-block" type="submit">${I('mail')}${esc(tr('accEmail'))}</button></form>
      <div class="notice n-info">${I('lock')}<span>${esc(tr('accSim'))}</span></div></section></div>`;
}
function vSources() {
  const ul = (keys) => `<ul>${keys.map((k) => `<li>${esc(tr(k))}</li>`).join('')}</ul>`;
  const method = `<section class="card prose"><h2 class="h2">${esc(tr('srcMethod'))}</h2>${ul(['srcM1', 'srcM2', 'srcM3', 'srcM4', 'srcM5'])}</section>`;
  if (BUILD === 'demo') return `<div class="page page--wide" style="max-width:860px">${header(tr('srcTitle'), 'prefs')}
    <section class="card prose"><p>${esc(tr('demoIntro'))}</p><div class="notice n-review">${I('flag')}<span>${esc(noticeText())}</span></div></section>${method}</div>`;
  const seen = {}, rows = [];
  W.forEach((w) => listFor(w).forEach((x) => { if (seen[x.id]) { seen[x.id].ws.push(w); return; } seen[x.id] = {x, ws: [w]}; rows.push(seen[x.id]); }));
  const body = rows.map(({x, ws}) => `<tr><td>${N(x.no)}</td><td lang="ar" dir="rtl">${esc(x.title)}</td><td>${esc(ws.map((w) => tr('ws_' + w)).join(SEP()))}</td><td>${esc(repsText(x))}</td><td><span class="chip chip-review">${esc(tr('stDraft'))}</span></td></tr>`).join('');
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const link = (u, k) => u ? `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(tr(k))}</a> <bdi class="tiny muted" dir="ltr">${esc(host(u))}</bdi></li>` : '';
  const off = Object.entries(RAW.translation_sources_official || {}).map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(L[l] ? L[l].name : l)}</a>`).join(SEP());
  const eds = Object.values(RAW.translation_editions || {}).map((e) => `<li dir="ltr" lang="en">${esc([e.title, e.author, e.publisher || e.publisher_or_brand, e.edition_version, e.year || e.edition_date, e.copyright_notice].filter(Boolean).join(' — '))}</li>`).join('');
  const c = {m: listFor('m').length, e: listFor('e').length, s: listFor('s').length};
  return `<div class="page page--wide" style="max-width:860px">${header(tr('srcTitle'), 'prefs')}
    <section class="card prose"><p>${esc(tr('srcIntro'))}</p><div class="notice n-review">${I('flag')}<span>${esc(noticeText())}</span></div></section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcStatus'))}</h2><p>${esc(tr('srcStatusLine', {a: N(RAW.items.length), m: N(c.m), e: N(c.e), s: N(c.s)}))}</p><p>${esc(tr('srcRights'))}</p></section>
    ${method}
    <section class="card prose"><h2 class="h2">${esc(tr('srcLinks'))}</h2><ul>${link(RAW.source_index, 'srcL1')}${link(RAW.primary_book, 'srcL2')}${link(RAW.verification_portal, 'srcL3')}<li>${esc(tr('srcL4'))}: ${off}</li></ul><h3 class="small muted">${esc(tr('srcEditions'))}</h3><ul>${eds}</ul></section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcNotes'))}</h2><ul lang="ar" dir="rtl">${RAW.notes_ar.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>
    <section class="card prose"><h2 class="h2">${esc(tr('srcEntries'))}</h2><div class="tscroll"><table class="t"><thead><tr><th>${esc(tr('colNo'))}</th><th>${esc(tr('colTitle'))}</th><th>${esc(tr('colWird'))}</th><th>${esc(tr('colReps'))}</th><th>${esc(tr('colStatus'))}</th></tr></thead><tbody>${body}</tbody></table></div></section></div>`;
}
function vAbout() {
  const li = (k) => `<ul>${tr(k).split('|').map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<div class="page">${header(tr('aboutTitle'), 'prefs')}
    <section class="card prose" style="align-items:center;text-align:center"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="56" height="56" alt=""><b class="h2">${esc(tr('appName'))}</b><p class="muted">${esc(tr('tagline'))}</p><p>${esc(tr('aboutBody'))}</p></section>
    <section class="card prose"><h2 class="h2">${esc(tr('privacyT'))}</h2><p>${esc(tr('privacyB'))}</p></section>
    <section class="card prose"><h2 class="h2">${esc(tr('worksT'))}</h2>${li('works')}<h2 class="h2">${esc(tr('simT'))}</h2>${li('sims')}<h2 class="h2">${esc(tr('notYetT'))}</h2>${li('notYet')}</section>
    <p class="tiny muted" style="text-align:center">${esc(tr('version'))}${SEP()}${esc(tr(BUILD === 'internal' ? 'buildInternal' : 'buildDemo'))}</p></div>`;
}
function vWelcome() {
  return `<main class="welcome"><img src="assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg" width="72" height="72" alt=""><h1 class="h1" tabindex="-1">${esc(tr('welcomeT'))}</h1><p class="muted">${esc(tr('welcomeB'))}</p>
    <div class="langs" role="radiogroup" aria-label="${esc(tr('chooseLang'))}">${Object.keys(L).map((k) => `<button type="button" role="radio" lang="${k}" aria-checked="${k === S.lang}" data-act="language" data-v="${k}">${L[k].name}</button>`).join('')}</div>
    <div class="stack" style="width:100%"><button class="btn btn-p btn-block" type="button" data-act="startFresh">${esc(tr('startFresh'))}</button><button class="btn btn-s btn-block" type="button" data-act="startDemo">${I('spark')}${esc(tr('tryDemo'))}</button></div>
    <p class="small muted">${esc(tr('welcomeNote'))}</p></main>`;
}

/* ---------- demo scenarios ---------- */
const SCEN = ['typical', 'new', 'partial', 'one', 'all', 'long', 'return'];
function applyScenario(sc) {
  const keep = {lang: S.lang, theme: S.theme, size: S.size, auto: S.auto, haptics: S.haptics, rem: S.rem, acct: S.acct};
  S = Object.assign(fresh(S.lang), keep, {welcomed: true, scenario: sc, prompted: true});
  const set = (o, ws) => { const d = addDays(TODAY, o); S.days[d] = S.days[d] || {}; ws.forEach((w) => { S.days[d][w] = {c: {}, i: 0, done: true}; }); };
  const part = (w, idx) => { const r = rec(TODAY, w, true); listFor(w).slice(0, idx).forEach((x) => { r.c[x.id] = target(x); }); r.i = idx; };
  const start = (o, g) => { S.started = addDays(TODAY, o); S.goals = [{from: S.started, g: g || 'me'}]; };
  if (sc === 'typical') {
    start(-48, 'm'); S.goals.push({from: addDays(TODAY, -37), g: 'me'});
    for (let o = -48; o <= -28; o++) set(o, o <= -38 ? (o % 3 ? ['m', 'e', 's'] : ['m']) : (o % 4 ? ['m', 'e', 's'] : ['m', 'e']));
    [-26, -25, -23, -21, -20, -18, -16, -15].forEach((o, k) => set(o, k % 3 === 0 ? ['m', 'e', 's'] : ['m', 'e']));
    [-27, -24, -22, -19, -14].forEach((o) => set(o, ['m'])); set(-17, ['e']); set(-13, ['m']);
    for (let o = -12; o <= -1; o++) set(o, [-11, -8, -5].includes(o) ? ['m', 'e'] : ['m', 'e', 's']);
    set(0, ['m']); part('e', 6);
  } else if (sc === 'new') { start(0); }
  else if (sc === 'partial') { start(-2); set(-2, ['m', 'e']); set(-1, ['m', 'e', 's']); part('m', 4); }
  else if (sc === 'one') { start(-3); for (let o = -3; o <= -1; o++) set(o, ['m', 'e']); set(-2, ['s']); set(0, ['m']); }
  else if (sc === 'all') { start(-5); for (let o = -5; o <= -1; o++) set(o, o % 2 ? ['m', 'e', 's'] : ['m', 'e']); set(0, ['m', 'e', 's']); }
  else if (sc === 'long') { start(-45); for (let o = -45; o <= -1; o++) set(o, o % 3 ? ['m', 'e', 's'] : ['m', 'e']); }
  else if (sc === 'return') { start(-40); for (let o = -40; o <= -9; o++) set(o, o % 2 ? ['m', 'e', 's'] : ['m', 'e']); }
  undoStack = []; calMonth = TODAY.slice(0, 7); save();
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
  if (['progress', 'garden', 'history', 'goals'].includes(h)) return {name: 'progress', tab: h === 'progress' ? 'today' : h};
  if (['home', 'adhkar', 'prefs', 'reminders', 'account', 'sources', 'about', 'welcome'].includes(h)) return {name: h};
  return {name: 'home'};
}
const SECTION = {home: 'home', adhkar: 'adhkar', w: 'adhkar', progress: 'progress', prefs: 'prefs', reminders: 'prefs', account: 'prefs', sources: 'prefs', about: 'prefs'};
function navHTML() {
  const cur = SECTION[route().name];
  return [['home', 'home', 'nav_home'], ['adhkar', 'book', 'nav_adhkar'], ['progress', 'sprout', 'nav_progress'], ['prefs', 'sliders', 'nav_prefs']]
    .map(([h, ic, k]) => `<a class="navi" href="#${h}"${cur === h ? ' aria-current="page"' : ''}>${I(ic)}<span>${esc(tr(k))}</span></a>`).join('');
}
let prevRouteKey = '', pendingFocus = null, wasDone = false;
function render() {
  TODAY = iso(new Date()); t = L[S.lang];
  const html = document.documentElement; html.lang = S.lang; html.dir = t.dir; applyTheme();
  document.documentElement.style.setProperty('--dhikr-size', S.size + 'px');
  let r = route();
  if (!S.welcomed && r.name !== 'welcome') { location.replace('#welcome'); return; }
  if (r.name === 'd' && !isDone(TODAY, r.w)) { location.replace('#w-' + r.w); return; }
  const full = ['r', 'd', 'welcome'].includes(r.name);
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
  const views = {home: vHome, adhkar: vAdhkar, w: () => vWird(r.w), r: () => vReader(r.w), d: () => vDone(r.w), progress: () => vProgress(r.tab), prefs: vPrefs, reminders: vReminders, account: vAccount, sources: vSources, about: vAbout, welcome: vWelcome};
  v.innerHTML = views[r.name]();
  const key = location.hash + '|' + S.lang;
  const titleBits = {home: tr('nav_home'), adhkar: tr('adhkarTitle'), w: r.w && wName(r.w), r: r.w && wName(r.w), d: r.w && tr('doneTitle', {w: wName(r.w)}), progress: tr('progressTitle'), prefs: tr('prefsTitle'), reminders: tr('remTitle'), account: tr('account'), sources: tr('srcTitle'), about: tr('aboutTitle'), welcome: tr('welcomeT')};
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
}

/* ---------- actions ---------- */
let pickedScen = null, autoT = null;
function count(w) {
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
  save(); pendingFocus = 'counter'; render();
  const c = document.getElementById('counter'); if (c) { c.classList.remove('tap'); void c.offsetWidth; c.classList.add('tap'); }
  if (all) { clearTimeout(autoT); autoT = setTimeout(() => finish(w), 550); return; }
  if (itemNow && S.auto) {
    clearTimeout(autoT);
    autoT = setTimeout(() => { if (route().name !== 'r' || route().w !== w) return; let n = nextRound ? items.indexOf(nextRound.card) : items.findIndex((y, k) => k > i && (r.c[y.id] || 0) < target(y)); if (n < 0) n = items.findIndex((y) => (r.c[y.id] || 0) < target(y)); if (n >= 0) { r.i = n; save(); pendingFocus = 'counter'; render(); window.scrollTo(0, 0); } }, 520);
  }
}
function finish(w) {
  const r = rec(TODAY, w, true); if (!listFor(w).every((y) => (r.c[y.id] || 0) >= target(y))) return;
  r.done = true; save(); location.hash = '#d-' + w;
}
function undo(w) {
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
    body = `<p class="small">${esc(tr('dayGoal', {g: goalName(goalOn(s))}))}</p><p><b>${esc(met ? tr('dayGoalMet') : (s === TODAY ? tr('notStarted') : tr('dayGoalNot')))}</b></p>
      <div>${W.map((w) => `<div class="wrow w-${w}">${I(w)}<span class="t">${esc(wName(w))}</span><span class="small ${isDone(s, w) ? '' : 'muted'}">${esc(isDone(s, w) ? tr('completed') : '—')}</span></div>`).join('')}</div>
      <div class="row">${pl ? F.single(kindOf(s), isDark(), 34) : ''}<span class="small">${esc(pl ? tr('dayPlant', {k: flower(kindOf(s))}) : tr('dayNoPlant'))}</span></div>`;
  }
  sheet(`<h2 class="h2" id="sh-t">${esc(lab)}</h2><p class="tiny muted">${esc(fmtCal(s, {day: 'numeric', month: 'long', year: 'numeric'}, OTHER()))}</p>${body}<button class="btn btn-s" type="button" data-act="closeSheet">${esc(tr('close'))}</button>`);
}
function badgeSheet(id) {
  const b = BADGES.find((x) => x[0] === id), st = stats(), on = b[2](st), [a, of] = b[3](st);
  const desc = id === 'first' ? tr('bd_first') : id === 'firstDay' ? tr('bd_firstDay') : id[0] === 's' ? tr('bd_streak', {n: cnt(of, 'day')}) : tr('bd_flower', {n: cnt(of, 'plant')});
  sheet(`<div class="badge${on ? '' : ' off'}" style="cursor:default"><span class="a" style="width:72px;height:86px;border-radius:36px 36px 14px 14px;font-size:24px">${typeof b[1] === 'number' ? N(b[1]) : I(b[1])}</span></div><h2 class="h2" id="sh-t" style="text-align:center">${esc(tr('b_' + id))}</h2><p class="small" style="text-align:center">${esc(desc)}</p><p style="text-align:center"><b>${esc(on ? tr('bEarned') : tr('bProgress', {a: N(a), b: N(of)}))}</b></p>${on ? '' : `<div class="bar"><i style="width:${Math.round(a / of * 100)}%"></i></div>`}<p class="tiny muted" style="text-align:center">${esc(tr('bNever'))}</p><button class="btn btn-s" type="button" data-act="closeSheet">${esc(tr('close'))}</button>`);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, v = el.dataset.v, r = route();
  if (a === 'scrim') { if (e.target === el) closeSheet(); return; }
  switch (a) {
    case 'language': S.lang = v; t = L[v]; save(); render(); if (document.querySelector('.sheet')) closeSheet(); break;
    case 'theme': S.theme = v; save(); render(); break;
    case 'cal': S.cal = v; save(); pendingFocus = `[data-act=cal][data-v="${v}"]`; render(); break;
    case 'calToggle': S.cal = CAL() === 'h' ? 'g' : 'h'; save(); pendingFocus = '[data-act=calToggle]'; render(); break;
    case 'toggleTheme': S.theme = isDark() ? 'light' : 'dark'; save(); pendingFocus = '[data-act=toggleTheme]'; render(); break;
    case 'count': count(r.w); break;
    case 'undo': undo(r.w); break;
    case 'finish': finish(r.w); break;
    case 'nav': { clearTimeout(autoT); const rr = rec(TODAY, r.w, true); rr.i = Math.max(0, Math.min(listFor(r.w).length - 1, curIndex(r.w) + Number(v))); save(); pendingFocus = 'counter'; render(); window.scrollTo(0, 0); break; }
    case 'jump': { const rr = rec(TODAY, el.dataset.w, true); rr.i = Number(el.dataset.i); save(); break; }
    case 'size': S.size = Math.max(21, Math.min(37, S.size + Number(v))); save(); pendingFocus = `[data-act=size][data-v="${v}"]`; render(); break;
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
    case 'doReset': { const lang = S.lang; try { localStorage.removeItem(KEY); } catch (er) {} S = fresh(lang); undoStack = []; closeSheet(); location.hash = '#welcome'; render(); toast(tr('resetDone')); break; }
    case 'startFresh': S = Object.assign(fresh(S.lang), {lang: S.lang, theme: S.theme, welcomed: true}); save(); location.hash = '#home'; break;
    case 'startDemo': applyScenario('typical'); location.hash = '#home'; break;
    case 'signIn': S.acct = {name: tr('demoUser'), via: v}; save(); render(); toast(tr('accSignedIn')); break;
    case 'signOut': S.acct = null; save(); render(); break;
    case 'closeSheet': closeSheet(); break;
    case 'skip': { const h = document.querySelector('#view h1, #view [tabindex]'); if (h) h.focus(); break; }
  }
});
document.addEventListener('input', (e) => {
  const el = e.target; if (el.dataset.act === 'sizeRange') { S.size = Number(el.value); save(); document.documentElement.style.setProperty('--dhikr-size', S.size + 'px'); const s = el.closest('section').querySelector('.between span:last-child'); if (s) s.textContent = N(S.size); }
});
document.addEventListener('change', (e) => {
  const el = e.target; if (el.dataset.act === 'remTime') { S.rem[el.dataset.v].t = el.value; save(); }
});
document.addEventListener('submit', (e) => {
  const f = e.target; if (f.dataset.form !== 'email') return; e.preventDefault();
  const inp = f.querySelector('input'), err = f.querySelector('#em-err');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inp.value.trim())) { err.textContent = tr('emailInvalid'); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
  S.acct = {name: inp.value.trim(), via: 'email'}; save(); render(); toast(tr('accSignedIn'));
});
document.addEventListener('keydown', (e) => {
  const sh = document.querySelector('.sheet');
  if (sh) {
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key === 'Tab') { const f = [...sh.querySelectorAll('button:not([disabled]),[href],input')]; if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); } }
    return;
  }
  const r = route();
  if (e.target.getAttribute && e.target.getAttribute('role') === 'tab' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const tabs = [...document.querySelectorAll('[role=tab]')]; const i = tabs.indexOf(e.target); const step = (e.key === 'ArrowLeft') === rtl() ? 1 : -1;
    const nx = tabs[(i + step + tabs.length) % tabs.length]; pendingFocus = nx.id; location.hash = nx.dataset.v === 'today' ? '#progress' : '#' + nx.dataset.v; e.preventDefault(); return;
  }
  if (r.name !== 'r' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const fwd = (e.key === 'ArrowLeft') === rtl(); const b = document.querySelector(`[data-act=nav][data-v="${fwd ? 1 : -1}"]`); if (b && !b.disabled) b.click(); e.preventDefault(); }
  else if ((e.key === 'z' || e.key === 'Z') && !e.metaKey) { undo(r.w); }
  else if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) { e.preventDefault(); count(r.w); }
});
window.addEventListener('hashchange', () => { document.getElementById('toast').innerHTML = ''; render(); });

/* simulated reminders: only while the page is open */
setInterval(() => {
  const now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`, day = iso(now);
  W.forEach((w) => { const rm = S.rem[w]; const k = day + w; if (rm.on && rm.t === hm && !isDone(day, w) && !S.fired[k]) { S.fired[k] = 1; save(); banner(w); } });
}, 15000);

render();
})();
