#!/usr/bin/env python3
"""Build the Wird prototype (final design, v2.0).

dist/app/                    — the app as separate files (open dist/app/index.html).
dist/wird-v2.0-standalone.html — the same app in one self-contained HTML file.

Content: data/internal/data.js = the final content file (wird_content_final.json) loaded verbatim.
The content is not approved for public release yet (release_approved: false): keep builds private.
"""
import argparse, base64, json, pathlib, re, shutil
ROOT = pathlib.Path(__file__).resolve().parent
CFG = dict(data='data/internal/data.js',
    TITLE='وِرد | Wird',
    DESC='أذكارك اليومية، وطمأنينة ترافق يومك.',
    SEARCH='وِرد | Wird — النموذج التفاعلي النهائي: ورد مقترح حسب الوقت، قارئ بعداد وحجم نص، سلسلة الالتزام، حلقة الإنجاز، التقويم، الشارات، الأهداف، حديقة «كل يوم نبتة» متساوية القياس. عربي/English/Indonesia.')

def build(out=None):
    out = out or ROOT / 'dist' / 'app'
    if out.exists(): shutil.rmtree(out)
    shutil.copytree(ROOT / 'src', out)
    shutil.copy(ROOT / CFG['data'], out / 'js' / 'data.js')
    html = (out / 'index.html').read_text(encoding='utf-8')
    for k in ('TITLE', 'DESC', 'SEARCH'): html = html.replace('{{%s}}' % k, CFG[k])
    (out / 'index.html').write_text(html, encoding='utf-8')
    print('built', out)
    return out

def standalone(d):
    """One self-contained HTML file: styles, fonts, images, data and scripts inlined."""
    b64 = lambda p, mime: 'data:%s;base64,%s' % (mime, base64.b64encode(p.read_bytes()).decode())
    css = (d / 'css' / 'app.css').read_text(encoding='utf-8')
    css = re.sub(r'url\(\.\./fonts/([^)]+)\)', lambda m: 'url(%s)' % b64(d / 'fonts' / m.group(1), 'font/woff2'), css)
    html = (d / 'index.html').read_text(encoding='utf-8')
    html = re.sub(r'<link rel="preload"[^>]*>\n?', '', html)
    html = html.replace('<link rel="stylesheet" href="css/app.css">', '<style>\n' + css + '\n</style>')
    svgs = {p.name: b64(p, 'image/svg+xml') for p in (d / 'assets').glob('*.svg')}
    html = html.replace('href="assets/wird-favicon.svg"', 'href="%s"' % svgs['wird-favicon.svg'])
    def script(m):
        js = (d / m.group(1)).read_text(encoding='utf-8')
        if m.group(1) == 'js/app.js':
            js = js.replace('src="assets/${isDark() ? \'wird-mark-dark\' : \'wird-mark\'}.svg"', 'src="${isDark() ? WIRD_MARK_DARK : WIRD_MARK}"')
            assert 'assets/' not in js, 'unreplaced asset path'
            js = "const WIRD_MARK = '%s', WIRD_MARK_DARK = '%s';\n" % (svgs['wird-mark.svg'], svgs['wird-mark-dark.svg']) + js
        assert '</script' not in js.lower()
        return '<script>\n' + js + '\n</script>'
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    out = ROOT / 'dist' / 'wird-v2.0-standalone.html'
    out.write_text(html, encoding='utf-8')
    print('standalone', out, round(out.stat().st_size / 1024), 'KB')
    prototype = ROOT.parent / 'prototype'
    if prototype.is_dir():
        shutil.copyfile(out, prototype / out.name)

def public_build():
    out = ROOT / 'dist' / 'public'
    if out.exists():
        shutil.rmtree(out)
    content = json.loads((ROOT / 'data/internal/wird_content_final.json').read_text(encoding='utf-8'))
    if content.get('release_approved') is True:
        build(out)
        # Ship exactly the document whose approval was checked.
        (out / 'js/data.js').write_text(
            'window.WIRD_DATA = ' + json.dumps(content, ensure_ascii=False) + ';\n', encoding='utf-8')
    else:
        (out / 'assets').mkdir(parents=True)
        shutil.copyfile(ROOT / 'public-preview.html', out / 'index.html')
        for asset in ['wird-share.png', 'wird-mark.svg']:
            shutil.copyfile(ROOT / 'src/assets' / asset, out / 'assets' / asset)
    print('public site', out)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--public', action='store_true', help='Build only files cleared for public hosting')
    if parser.parse_args().public:
        public_build()
    else:
        standalone(build())
