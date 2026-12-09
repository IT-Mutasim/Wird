#!/usr/bin/env python3
"""Wird — visual smoke test (v2.0).

Opens the built app (dist/app/index.html) in headless Chromium with Playwright and, for every
route × language × theme × width, checks:
  - no uncaught JavaScript error,
  - no horizontal overflow,
  - header children do not overlap,
and saves screenshots of a few key screens.

  pip install playwright && python -m playwright install chromium
  python3 tests/smoke.py [--shots DIR]

The clock is fixed to 09:30 (morning window open) so time-dependent screens are repeatable;
a second pass at 23:30 checks the locked morning wird.
"""
import json, os, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = (ROOT / 'dist' / 'app' / 'index.html').as_uri()
SHOTS = pathlib.Path(sys.argv[sys.argv.index('--shots') + 1]) if '--shots' in sys.argv else ROOT / 'tests' / 'shots'
ROUTES = ['#home', '#adhkar', '#w-m', '#w-e', '#w-s', '#r-m', '#r-e', '#r-s', '#free', '#f-0', '#d-m',
          '#progress', '#garden', '#history', '#goals', '#prefs', '#reminders', '#account', '#sources', '#about']
LANGS, THEMES, WIDTHS = ['ar', 'en', 'id'], ['light', 'dark'], [360, 768, 1280]
KEY_SHOTS = {'#home', '#r-m', '#f-0', '#garden', '#goals', '#prefs'}

CHECK = """() => {
  const bad = [];
  if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push('overflow');
  const view = document.querySelector('#view');
  const hd = view.querySelector('.hhead, .top, .rtop > .between');
  if (!hd && !view.querySelector('.donescr h1')) bad.push('missing-header');
  if (!document.title || document.title.includes('undefined')) bad.push('missing-title');
  if (hd) { const r = [...hd.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], b = r[j];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push('header-overlap'); } }
  return bad;
}"""


def run(clock):
    problems, count = [], 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get('WIRD_BROWSER_CHANNEL'))
        for w in WIDTHS:
            ctx = browser.new_context(viewport={'width': w, 'height': 860})
            page = ctx.new_page()
            page.clock.install(time=clock)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(APP + '#prefs'); page.wait_for_timeout(500)
            page.click('[data-act=demo]'); page.click('[data-act=pickScen][data-v=typical]'); page.click('[data-act=applyScen]')
            page.wait_for_timeout(300)
            for lang in LANGS:
                for theme in THEMES:
                    page.evaluate("location.hash='#prefs'"); page.wait_for_timeout(150)
                    page.click(f'.seg [data-act=language][data-v={lang}]'); page.wait_for_timeout(100)
                    page.click(f'[data-act=theme][data-v={theme}]'); page.wait_for_timeout(100)
                    for r in ROUTES:
                        page.evaluate(f"location.hash='{r}'"); page.wait_for_timeout(180)
                        bad = page.evaluate(CHECK); count += 1
                        if errors: bad += ['js: ' + errors.pop()]
                        if bad: problems.append((clock[11:16], w, lang, theme, r, bad))
                        if r in KEY_SHOTS and lang == 'ar':
                            SHOTS.mkdir(parents=True, exist_ok=True)
                            page.screenshot(path=str(SHOTS / f"{clock[11:13]}_{w}_{theme}_{r[1:]}.png"))
            ctx.close()
        browser.close()
    return count, problems


if __name__ == '__main__':
    total, issues = 0, []
    for clock in ['2026-12-09T09:30:00', '2026-12-09T23:30:00']:
        c, p = run(clock); total += c; issues += p
    print(json.dumps({'checked': total, 'issues': issues}, ensure_ascii=False, indent=1))
    sys.exit(1 if issues else 0)
