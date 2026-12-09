"""Exercise persisted user journeys and clock boundaries in an isolated browser profile."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
KEY = 'wird.prototype.v2.internal'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def state(page):
    return page.evaluate('(k) => JSON.parse(localStorage.getItem(k))', KEY)


def settled(page):
    page.evaluate('k => navigator.locks.request(k, () => {})', KEY)


def check_browser(browser, origin):
    ctx = browser.new_context(timezone_id='Asia/Riyadh')
    page = ctx.new_page()
    errors = []
    ctx.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.install(time='2026-12-09T10:59:00+03:00')
    url = origin + '/app/index.html'
    page.goto(url)
    expect(page.locator('.wx-time')).to_be_visible()
    page.clock.fast_forward(120000)
    expect(page.locator('.wx-time.soon')).to_be_visible()

    page.goto(url + '#r-m')
    expect(page.locator('#counter')).to_be_visible()
    page.clock.set_system_time('2026-12-09T12:00:00+03:00')
    page.locator('#counter').click()
    expect(page).to_have_url(url + '#w-m')
    assert not state(page)['days'].get('2026-12-09', {}).get('m')

    page.goto(url + '#f-0')
    page.click('#counter')
    settled(page)
    assert state(page)['free']['c']['subhan'] == 1
    other = ctx.new_page()
    other.clock.install(time='2026-12-09T12:05:00+03:00')
    other.goto(url + '#prefs')
    other.click('[data-act=theme][data-v=dark]')
    settled(other)
    assert state(page)['free']['c']['subhan'] == 1
    other.goto(url + '#f-0')
    for tab in (page, other):
        expect(tab.locator('#counter')).to_be_visible()
        tab.evaluate("""() => {
          for (let i = 0; i < 15; i++) document.querySelector('#counter').click();
        }""")
    settled(other)
    assert state(page)['free']['c']['subhan'] == 31
    other.close()
    assert 'undefined' not in page.title()
    page.clock.set_system_time('2026-12-10T00:01:00+03:00')
    page.click('#counter')
    settled(page)
    assert state(page)['free'] == {'d': '2026-12-10', 'c': {'subhan': 1}}

    page.goto(url + '#prefs')
    page.click('[data-act=cal][data-v=g]')
    page.click('[data-act=demo]')
    page.click('[data-act=applyScen]')
    expect(page).to_have_url(url + '#home')
    assert state(page)['cal'] == 'g'
    email = 'local-demo@example.invalid'
    page.goto(url + '#account')
    page.fill('#em', email)
    page.locator('form button').click()
    expect(page.locator('[data-act=signOut]')).to_be_visible()
    assert email not in json.dumps(state(page)) and state(page)['acct'] == {'via': 'email'}

    legacy = {'v': 1, 'acct': {'via': 'email', 'name': email},
              'rem': {'m': {'t': 'invalid'}},
              'days': {'2026-12-08': {'s': {'done': True}, 'm': {'c': {'one': 2}}}}}
    page.evaluate('([k,s]) => localStorage.setItem(k,JSON.stringify(s))', [KEY, legacy])
    page.goto(url + '#reminders')
    page.reload()
    expect(page.locator('[data-act=remTime][data-v=m]')).to_have_value('06:00')
    saved = state(page)
    assert saved['days']['2026-12-08']['s']['done']
    assert saved['days']['2026-12-08']['m']['c']['one'] == 2
    assert saved['started'] == '2026-12-08' and email not in json.dumps(saved)
    assert not errors, errors
    ctx.close()


if __name__ == '__main__':
    handler = partial(QuietHandler, directory=str(ROOT / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as http:
        Thread(target=http.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(channel=os.environ.get('WIRD_BROWSER_CHANNEL'))
                check_browser(browser, f'http://127.0.0.1:{http.server_port}')
                browser.close()
        finally:
            http.shutdown()
    print('Persistence, migration, account, demo preferences and timing checks passed.')
