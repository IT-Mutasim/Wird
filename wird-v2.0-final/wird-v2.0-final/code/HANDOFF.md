# وِرد | Wird — Design handoff v2.0 (final design)

> **ملخص عربي:** هذا الملف هو المرجع النهائي لتطبيق تصميم وِرد على مشروع الكود (Codex أو مطوّر). المرجع الحي هو النموذج في `code/src` (JavaScript خام بلا مكتبات)، والمرجع البصري هو `design/components.html`. المحتوى الديني يُقرأ حرفيًا من `wird_content_final.json` ولا يُعدَّل.

This file is written for the implementing engineer or coding agent. Where this file and the prototype disagree, **the prototype code wins**.

---

## 0. What the product is now (v2.0)

- **Three daily wirds**: morning (16), evening (15) and sleep (9). The **daily goal is always all three**, and the user does not choose a goal.
- **Complete day**: a day on which all three wirds are completed. One complete day equals:
  - one streak day
  - one flower in the garden
  - one step on the achievements journey
- **Reading windows** follow the local clock, with no prayer-time data:

  | Wird | Open |
  |---|---|
  | Morning | 03:00–11:59 |
  | Evening | 12:00–23:59 |
  | Sleep | any time |

  Outside its window a wird is **locked**.
- **«أذكار متنوعة»** is a fourth, free section with five phrases and a subha (prayer-bead) counter. It does **not** count toward streak, garden or achievements.
- Simple for children and adults: short labels, no explanatory paragraphs in the UI, no guilt, no comparisons, and no reward or virtue claims.

## 1. Change log since v1.1

| Area | v2.0 behaviour | Code |
|---|---|---|
| Goal | Goal picker removed; `goalOn()` always returns `'mes'`. Old `goals` history is kept in state but ignored. | `goalOn` |
| Reading windows | `WIN = {m:[3,12], e:[12,24]}`. Locked wirds: the Adhkar card is dimmed with a lock icon and «يُفتح ٣:٠٠ ص»; the wird page hides the start button and shows «خارج وقته الآن» with its time window; the item list is inert; a direct `#r-*` visit redirects to `#w-*` with a toast. | `isOpen`, `render()` guard |
| Home card | Shows one wird by local hour (03–11 morning, 12–19 evening, otherwise sleep). The full state table is in §2. | `wirdCard`, `timeLine` |
| Missed morning | After 12:00 with the morning wird not done, home shows «فاتك ورد الصباح اليوم، وغدًا بذرة جديدة.», and the plant line becomes «فات ورد الصباح، فتوقف نموها اليوم.» | `missedMorning`, `remainMsg` |
| Free adhkar | Routes `#free` (grid of 5 tiles) and `#f-0…4` (counter). Five fixed phrases (§6). Daily counts in `S.free`. Optional goal 33 / 100 / none (`S.ftg`). | `FREE`, `vFree`, `vFreeReader`, `subha` |
| Reader | The lower 55% of the screen counts a tap. A translation toggle (EN/ID only, `S.trans`). The next dhikr slides in. «اضغط» replaces a zero counter. The focus mode is real (§5). | `vReader`, click handler |
| Achievements | One journey of stations at 7, 14, 30, 90, 180 and 365 complete days, then every 365. Old streak, start and garden badges are removed. A full-screen celebration appears once per station. | `STATIONS`, `stationsHTML`, `celebrate` |
| Progress | Header is a single current-streak banner. Tabs, centred at 640px max: اليوم / الحديقة / السجل / الإنجازات. | `vProgress` |
| History | Two-state calendar (complete / not complete), stats (complete days, wirds), and a link to the journey. | `pHistory` |
| Garden | Raised limestone planter with tilled soil; earned flowers only. It grows in rings around its centre with a seeded scatter. | `garden.js` |
| Done screen | Today's plant grows from the previous stage to the new one. One primary action plus a quiet «الرئيسية» link. | `vDone` |
| Settings | Four cards: العرض, القراءة, المزيد, البيانات. Icon tiles, segmented controls and switch rows. | `vPrefs` |
| Reminders / account / about / sources | Same card style as Settings. About is one card with «كيف يعمل وِرد» in 3 steps. Sources is a card list on phones and a table from 720px. | `vReminders`, `vAccount`, `vAbout`, `vSources` |
| Demo scenarios | Rebuilt on the three-wird goal, for example typical = streak 12 and longest 21. Applying one changes progress only. | `applyScenario` |
| Colours | Dark theme softened, and the light muted text darkened slightly for readability. | `:root`, `html.dark` |
| Type scale | Big numbers: XL 40px and L 26px. Card titles 17px. Small text at least 12.5px. | `--num-xl`, `--num-l` |

## 2. Home — suggested wird card

| State | Shown |
|---|---|
| Not started | Ring 0%, meta «١٦ ذكرًا», `متاح حتى …`, button «ابدأ الورد» |
| In progress | Ring %, meta «٦ من ١٥، بقي ٩ أذكار», button «أكمل القراءة» |
| Last hour of the window | Clay pill «ينتهي وقته بعد ٤٠ دقيقة» (refreshes each minute) |
| Done | Primary button = next step: evening done and sleep not done → «أذكار النوم»; otherwise → «أذكار متنوعة». Secondary outline button «اقرأ مرة أخرى» (jumps to item 1). |
| All three done | Title «أتممت أذكار اليوم», today's flower, button «أذكار متنوعة» |

- **Layout:** the card switches to a row (arch | info) when **the card itself** is at least 560px wide (`@container`, not the window), so it never squeezes. Between 560 and 700px the arch and title are smaller.
  - Below 960px: wird card, then streak, then plant, stacked.
  - From 960px: the wird card spans the full width; streak and plant sit side by side below it at equal height; the block is vertically centred in the free height.
- **Refresh:** a 15-second interval re-renders Home when any of these change:
  - the hour slot
  - the date
  - the minute, while the last-hour pill is visible

  It skips the re-render while a sheet or the language pill is open.

## 3. Achievements journey

- **Count:** `st.gd` is the number of complete days, cumulative. A missed day never removes progress.
- **Stations:** 7 أسبوع · 14 أسبوعان · 30 شهر · 90 ثلاثة أشهر · 180 نصف سنة · 365 سنة · then 730, 1095 and so on («سنتان», «٣ سنوات»…).
- **List** (`ol.jlist`): every reached station (with its date from `st.reach[n]`), then the next station (with a progress bar and «بقي X»), then two locked stations, then «والطريق يستمر…».
- **Medal tiers** (`.medal.t1–t4`):

  | Tier | Stations | Colour |
  |---|---|---|
  | t1 | below 30 | wheat |
  | t2 | 30–179 | clay |
  | t3 | 180–364 | shade |
  | t4 | 365 and above | lilac (`--flower-marker`) |

  Modifiers: `.lock` (dashed), `.next` (halo), `.big`, `.huge`.
- **Celebration:** reaching a new station shows `.celebrate` once: a full-screen overlay with a huge medal, its name and «أُضيفت الشارة إلى إنجازاتك». It closes by itself after 2.2s or on tap. The last celebrated station is stored in `S.ms`, and applying a scenario sets `S.ms` silently.
- **Tapping a station** opens a sheet with the medal, its reached date or progress, and «إغلاق».

## 4. Garden (`js/garden.js`)

- **Plot:** a raised planter.
  - The outer diamond is a limestone curb (`curb`). The walls are `wallL` and `wallR` with block joints, plus a base band.
  - The inner bed is tilled soil with a vertical gradient (`soilHi` → `soilLo`), a lip shadow and soil crumbs.
  - **Nothing else sits on the soil**: no arch, grass or petals.
- **Size:** `k` is the smallest odd number ≥ 3 with `k² ≥ n`, so the plot grows 3×3 → 5×5 → 7×7.
- **Order:** cells are filled ring by ring around the centre. Each ring is shuffled with a fixed seed, so flowers look scattered but **never move** when the plot grows.
- **Placement:** each flower gets a small deterministic offset (±6, ±2.5) and a 0.92–1.08 scale.
- **On the field:** earned flowers only. Today's growing plant appears on Home, the Today tab and the done screen as a single-plot tile.
- **API:**
  - `G.garden(slots, dark, opts)`
  - `G.tile(kind, stage, dark, fixedTop)`: `fixedTop` keeps the same frame for every stage, for the grow animation.
  - `G.icon(kind, stage, dark, size)`
  - `G.sizeFor(n)`
  - `G.order(k)`
- **Motion:** plants sway ±1.6° over 7s. All motion is off under `prefers-reduced-motion`.

## 5. Reader

- **Counters:**
  - repeat → ring counter
  - acknowledge → «تمّ» button
  - sequence → stepped ring
  - linked rounds (the sleep surahs) → round tracker

  Before the first tap the counter shows «اضغط».
- **Sleep surahs (linked rounds):** the round tracker is one row: «الجولة ١ من ٣» and three chips (الإخلاص، الفلق، الناس); the current chip is clay and done chips show a check.
- **Counter size:** 148px; 124px on screens shorter than 760px and 132px from 960px wide, so the dock never hides the text.
- **Tap zone:** any click in `.reader` below 45% of the viewport height, not on a control, clicks `#counter`.
- **Text size:** − [bars] + control with three levels: s 22px, m 26px (default), l 32px. It is shared with Settings.
- **Translation toggle:** the `doc` icon. It is shown only for EN/ID and stored in `S.trans`.
- **Focus mode** (`.reader.focus`):
  - Hidden: the title, item number, progress bar, size and translation controls, dhikr title, translation, source line and undo.
  - Visible: the exit button, the focus button (filled clay when on), the centred dhikr at 1.12× size, the counter, and faint arrow-only navigation.
- **Slide:** when the item index changes, `.dhikr` gets `.slide-f` or `.slide-b` (18px slide and fade over 0.35s; the direction follows RTL/LTR).

## 6. «أذكار متنوعة»

- **Phrases (Arabic only, all languages):**
  1. سُبْحَانَ اللَّهِ
  2. الْحَمْدُ لِلَّهِ
  3. اللَّهُ أَكْبَرُ
  4. سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ
  5. اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ

  These five phrases are **not** from the approved content file and must be reviewed by the content owner before release.
- **Grid:** equal-height tiles. One per row on phones, two from 600px, three from 1100px; a last row with fewer tiles is centred. Each tile shows «العدد: N» for today.
- **Subha counter:**
  - 33 beads on a cord, with a long head bead and tassel at the bottom.
  - One bead lights per tap, and the current bead is larger. The beads restart after every 33, and the total in the centre keeps counting.
- **Optional goal** (`S.ftg`): 33, 100 or none.
  - Reaching the goal turns the beads sage and shows «✓ بلغت الهدف».
  - It plays a «hit» pulse and a vibration pattern (30, 60, 30) if haptics are on.
  - Counting continues past the goal.
- **Reset:** «تصفير» clears today's count for that phrase.

## 7. Storage

- **Key:** `wird.prototype.v2.internal` (unchanged, so earlier progress carries over).
- **Fields added since v1.1:**
  - `trans` (bool, default true)
  - `free` (`{d: date, c: {id: n}}`)
  - `ftg` (33, 100 or 0)
  - `ms` (last celebrated station)
  - `size` (`'s'`, `'m'` or `'l'`)

## 8. Tokens (see `identity/tokens-v2.0.json`)

- **Colours:** «ظل الفناء», unchanged except for the softer dark theme. The exact values are in `identity/tokens.css`.
- **Wird tints:** `.w-m` wheat, `.w-e` clay, `.w-s` shade, `.w-f` lilac (`--flower-marker` mixed 14% into the surface).
- **Type:**
  - El Messiri: display and numbers
  - IBM Plex Sans Arabic: UI
  - Noto Naskh Arabic: dhikr text
- **Planter palettes:** `LAND.light` and `LAND.dark` in garden.js.
- **Breakpoints:** 600px (home card row), 720px (sources table), 960px (side nav and grids), 1100px (3-column free grid).

## 9. QA

- **Smoke test:** `tests/smoke.py` (Playwright).
  - **Coverage:** 20 routes × 3 languages × light/dark × 360/768/1280px, at 09:30 and again at 23:30 (morning locked). That is 720 checks.
  - **Each check looks for:** uncaught JS errors, horizontal overflow and header overlap.
  - **Result on v2.0:** 720/720 passed.
- **Earlier suites** (`gen.py`, 119 checks) were written for v1.1 and are superseded by this file and the smoke test.

## 10. Open items (not design work)

- `release_approved: false` in the content file. Keep deployments private.
- The reading windows are approximate clock times. They need a content and religious review (scholars differ on the exact times).
- The five free-adhkar phrases need content review.
- EN and ID interface strings need native-speaker review.
- Reminders, sign-in and sync are simulated in the prototype.
