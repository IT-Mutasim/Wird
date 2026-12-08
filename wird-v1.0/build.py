#!/usr/bin/env python3
"""Build the two versions of the Wird prototype.

dist/internal     — full review content (texts, translations, sources). INTERNAL ONLY.
dist/public-demo  — demo metadata only (placeholder texts). The only build allowed in public
                    until the religious content and its publishing rights are approved.
"""
import shutil, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent
BUILDS = {
    'internal': dict(data='data/internal/data.js',
        TITLE='وِرد — النموذج التفاعلي (نسخة داخلية)',
        DESC='وِرد — نسخة داخلية للتطوير والمراجعة. المحتوى الديني والترجمات قيد الاعتماد وغير مأذون بنشرها.',
        SEARCH='وِرد | Wird — نسخة داخلية من النموذج التفاعلي: أذكار الصباح والمساء والنوم بالعداد، سلسلة الالتزام، حلقة الإنجاز، التقويم، الشارات، الأهداف، حديقة «كل يوم نبتة». عربي/English/Indonesia.'),
    'public-demo': dict(data='data/public-demo/data.js',
        TITLE='وِرد — العرض التجريبي',
        DESC='وِرد — رفيقك في المحافظة على أذكارك. عرض تجريبي بمحتوى تجريبي إلى حين اعتماد المحتوى الديني وحقوق نشره.',
        SEARCH='وِرد | Wird — عرض تجريبي عام لتطبيق المحافظة على أذكار الصباح والمساء والنوم، بمحتوى تجريبي بدل النصوص الدينية. عربي/English/Indonesia.'),
}
def build(name, cfg):
    out = ROOT / 'dist' / name
    if out.exists(): shutil.rmtree(out)
    shutil.copytree(ROOT / 'src', out)
    shutil.copy(ROOT / cfg['data'], out / 'js' / 'data.js')
    html = (out / 'index.html').read_text(encoding='utf-8')
    for k in ('TITLE', 'DESC', 'SEARCH'): html = html.replace('{{%s}}' % k, cfg[k])
    (out / 'index.html').write_text(html, encoding='utf-8')
    data = (out / 'js' / 'data.js').read_text(encoding='utf-8')
    if name == 'public-demo':
        assert 'WIRD_DATA' not in data and 'WIRD_DEMO' in data, 'public demo must not contain the review file'
    print('built', out)
if __name__ == '__main__':
    for n in (sys.argv[1:] or BUILDS): build(n, BUILDS[n])


def standalone(name):
    """One self-contained HTML file: styles, fonts, images, data and scripts inlined."""
    import base64, re
    d = ROOT / 'dist' / name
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
            js = js.replace("`assets/${isDark() ? 'wird-mark-dark' : 'wird-mark'}.svg`", "(isDark() ? WIRD_MARK_DARK : WIRD_MARK)")
            js = js.replace('src="assets/${isDark() ? \'wird-mark-dark\' : \'wird-mark\'}.svg"', 'src="${isDark() ? WIRD_MARK_DARK : WIRD_MARK}"')
            assert 'assets/' not in js, 'unreplaced asset path'
            js = "const WIRD_MARK = '%s', WIRD_MARK_DARK = '%s';\n" % (svgs['wird-mark.svg'], svgs['wird-mark-dark.svg']) + js
        assert '</script' not in js.lower()
        return '<script>\n' + js + '\n</script>'
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    out = ROOT / 'dist' / ('wird-%s-standalone.html' % name)
    out.write_text(html, encoding='utf-8')
    print('standalone', out, round(out.stat().st_size / 1024), 'KB')

if __name__ == '__main__':
    for n in (sys.argv[1:] or BUILDS): standalone(n)
