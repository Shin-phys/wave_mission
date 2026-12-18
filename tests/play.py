"""両モードを、画面のキーだけで最後まで解く通しテスト。
実行: python3 tests/play.py [画像の保存先]   （playwright が必要）"""
import pathlib, sys
from playwright.sync_api import sync_playwright

URL = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
OUT = sys.argv[1] if len(sys.argv) > 1 else None
F = 'frac'; L = '!left'; R = '!right'
N = {
    'M1': [['sin(', 't'], [L, L, L, 'y', '=']],
    'M3': [['!clear', 'y', '=', 'sin(', '2', 'π', 't', F, '1', '0']],
    'M4': [['2', 'π', F, '3']], 'M5': [['2']], 'M6': [['π', F, '2']], 'M7': [['π', F, '6']],
    'M9': [[L, L, L, L, '!back', '(', 't', '-', '0', '.', '5', ')']],
    'M10': [['x', F, '2']], 'M11': [['+', 'x', F, '2']], 'M12': [['2', 'π', F, '1', '0']], 'M13': [['2', 'π', F, '4']],
    'M14': [[L, L, '!back', '8'] + [L] * 8 + ['!back', '4'],
            ['!clear', 'y', '=', 'sin(', '2', 'π', 't', F, '2', R, '-', '2', 'π', 'x', F, '5']],
    'M15': [[L, L, '!back', 'λ'], [L] * 8 + ['!back', 'T'], [L] * 7 + ['!back', 'A']],
    'E1': [[L] * 8 + ['!back', '+']], 'E2': [[L, '+', 'π', F, '2']],
    'E3': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', 't', F, '3', R, '+', '2', 'π', 'x', F, '1', '0']],
}
wave = lambda a, t, l: ['!clear', 'y', '=', *a, 'sin(', '2', 'π', 't', F, *t, R, '-', '2', 'π', 'x', F, *l]
H = dict(N, **{
    'M4': [['!clear', 'y', '=', 'sin(', '2', 'π', 't', F, '3']], 'M5': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', 't', F, '3']],
    'M6': [['!clear', 'y', '=', '2', 'cos(', '2', 'π', 't', F, '3']], 'M7': [[L, '+', '5', 'π', F, '6']],
    'M10': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', '(', 't', '-', 'x', F, '2', R, ')', F, '3']],
    'M11': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', '(', 't', '+', '0', '.', '5', 'x', ')', F, '3']],
    'M12': [wave('2', '3', ['1', '0'])], 'M13': [wave('2', '3', '4')],
    'M14': [wave('2', '4', '8'), wave('', '2', '5'), wave('3', '5', '4')],
    'M15': [wave('A', 'T', ['λ'])],
})

def run(b, mode, size, keys):
    pg = b.new_page(viewport=size, device_scale_factor=2, has_touch=size['width'] < 900)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.click(f'[data-mode={mode}]')
    over = []
    def press(seq):
        if not pg.is_visible('#keys'): pg.locator('.field .math').first.click()
        for k in seq: pg.click(f'#keys [data-a="{k}"]')
    def snap(n):
        if OUT: pg.screenshot(path=f'{OUT}/{mode}-{size["width"]}-{n}.png')
        w = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
        if w > 0: over.append((n, w))
    def minis():
        for _ in range(8):
            if pg.evaluate("document.getElementById('sheet').open"): return
            if pg.locator('.mission .btn.small', has_text='次の式へ').count(): pg.click('text=次の式へ')
            if pg.locator('.mission .btn.small', has_text='まとめへ').count(): pg.click('text=まとめへ'); return
            if not pg.locator('.mini .opt').count(): return
            c = pg.evaluate("""() => { const q = document.querySelector('.mini p').textContent; const S = WM.debug.S;
                const m = (S.m.mini || []).filter(z => !z.only || z.only === S.mode[0])[S.mini]; return m.c; }""")
            pg.locator('.mini .opt').nth(c).click(); pg.wait_for_timeout(650)
    done = []
    for _ in range(25):
        mid = pg.evaluate('WM.debug.S.m.id'); pg.wait_for_timeout(120); snap(mid)
        if mid == 'M2':
            pg.click('text=かけた。答え合わせをする'); pg.wait_for_timeout(1500); snap('M2b'); minis()
            for i in range(3): pg.locator('.selfs input').nth(i).check()
        elif mid in ('M8', 'E4'): minis()
        else:
            minis()
            for seq in keys[mid]: press(seq); snap(mid + 'x'); pg.click('#keys [data-a="!check"]'); pg.wait_for_timeout(80)
            if not pg.evaluate("document.getElementById('sheet').open"): minis()
        if not pg.evaluate("document.getElementById('sheet').open"):
            snap('FAIL'); print('止まった:', mode, mid, pg.inner_text('#feed') if pg.is_visible('#feed') else '', pg.get_attribute('.field .math', 'aria-label')); break
        pg.wait_for_timeout(150); snap(mid + '-clear'); done.append(mid)
        nx = pg.locator('#sheet .btn').first; t = nx.inner_text(); nx.click()
        if '最初の画面' in t: break
    print(mode, size['width'], 'クリア', len(done), '問', '横はみ出し', over or 'なし', 'エラー', errs or 'なし'); pg.close()
    return done

with sync_playwright() as p:
    b = p.chromium.launch()
    for size in ({'width': 390, 'height': 700}, {'width': 1280, 'height': 800}):
        run(b, 'normal', size, N); run(b, 'hard', size, H)
    b.close()
