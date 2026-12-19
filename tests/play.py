"""画面のキーだけで最後まで解く通しテスト。助けを使わない場合と、すべて使う場合の2通り。
実行: python3 tests/play.py [画像の保存先]   （playwright が必要）"""
import pathlib, sys
from playwright.sync_api import sync_playwright

URL = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
OUT = sys.argv[1] if len(sys.argv) > 1 else None
F = 'frac'; L = '!left'; R = '!right'; B = '!back'
wave = lambda a, t, l: ['!clear', 'y', '=', *a, 'sin(', '2', 'π', '(', 't', F, *t, R, '-', 'x', F, *l]
SOLO = {
    'M1': [['sin(', 't'], [L, L, L, 'y', '=']],
    'M3': [['!clear', '6', '.', '2', '8'], ['!clear', 'y', '=', 'sin(', '2', 'π', 't', F, '1', '0']],
    'M4': [['!clear', 'y', '=', 'sin(', '2', 'π', 't', F, '3']], 'M5': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', 't', F, '3']],
    'M6': [['!clear', 'y', '=', '2', 'cos(', '2', 'π', 't', F, '3']], 'M7': [[L, '+', 'π', F, '6']],
    # カーソルは「=」のすぐ右から。x + → 外で掛ける → 中で掛ける → 中で足す → 符号を変える
    'M8': [['x', '+'], [B, '*'], [B, B] + [R] * 2 + ['x', '*'], [B, '+'], [B, B] + [R] * 4 + ['-', 'x']],
    'M10': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', '(', 't', '-', '0', '.', '5', ')', F, '3']],
    'M11': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', '(', 't', '-', '0', '.', '5', 'x', ')', F, '3']],
    'M12': [['!clear', 'y', '=', '2', 'sin(', '2', 'π', '(', 't', '+', '0', '.', '5', 'x', ')', F, '3']],
    'M13': [['t', R, '3', R, 'x', R, '6']], 'M14': [[L, L, L, B, '1', '0']], 'M15': [[L, L, L, B, B, '4']],       # 13は枠に入れ、14と15は最後の数だけを変える
    'M16': [wave('2', '4', '8'), wave('', '2', '5')], 'M17': [wave('A', 'T', ['λ'])],
    'E1': [['!clear', 'y', '=', 'A', 'sin(', '2', 'π', 't', F, 'T', R, '+', '2', 'π', 'x', F, 'λ']], 'E2': [[L, '+', 'π', F, '2']],
    'E3': [['2', 'sin(', '2', 'π', 't', F, '3', R, '+', '2', 'π', 'x', F, '1', '0']],
}
HELP = dict(SOLO, M3=[['!clear', '2', 'π'], SOLO['M3'][1]], M17=[wave('2', '3', ['λ']), wave('2', 'T', ['λ']), wave('A', 'T', ['λ'])])

def run(b, helped, size, keys):
    pg = b.new_page(viewport=size, device_scale_factor=2, has_touch=size['width'] < 900)
    name = 'help' if helped else 'solo'
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); over = []
    def snap(n):
        if OUT: pg.screenshot(path=f'{OUT}/{name}-{size["width"]}-{n}.png')
        w = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
        if w > 0: over.append((n, w))
    snap('home'); space = size['width'] > 900 and not helped      # PCの助けなしは、進む操作をすべてスペースキーで行う
    go = lambda sel: (pg.wait_for_timeout(60), pg.keyboard.press('Space')) if space else pg.click(sel)
    go('#go')
    def press(seq):
        if not pg.is_visible('#keys'): pg.locator('.field .math').last.click() if pg.evaluate('WM.debug.S.m.id') == 'E3' else pg.locator('.field .math').first.click()
        for k in seq: pg.click(f'#keys [data-a="{k}"]')
    def minis():
        for _ in range(10):
            if pg.evaluate("document.getElementById('sheet').open"): return
            if pg.locator('.mission .btn.small', has_text='次の式へ').count(): go('text=次の式へ')
            if pg.locator('.mission .btn.small', has_text='まとめへ').count(): go('text=まとめへ'); return
            if not pg.locator('.mini .opt').count(): return
            pg.locator('.mini .opt').nth(pg.evaluate('WM.debug.S.qs[WM.debug.S.mini].c')).click(); pg.wait_for_timeout(650)
    done = []
    for _ in range(25):
        mid = pg.evaluate('WM.debug.S.m.id'); pg.wait_for_timeout(120); snap(mid)
        if mid == 'M2':
            go('text=かけた。答え合わせをする'); pg.wait_for_timeout(1200); snap('M2b'); 
            for i in range(3): pg.locator('.selfs input').nth(i).check()
            go('text=拡大して読む'); pg.wait_for_timeout(1000); snap('M2c')
            press(['3', '.', '1', '!check']); pg.wait_for_timeout(80); b1 = pg.locator('#panelCv').bounding_box()
            y = b1['y'] + b1['height'] * .6; x = b1['x'] + b1['width']
            for _ in range(2): pg.mouse.move(x - 20, y); pg.mouse.down(); pg.mouse.move(x - 20 - b1['width'] * .75, y, steps=6); pg.mouse.up()
            pg.wait_for_timeout(80); snap('M2d'); press(['6', '.', '2', '5', '!check'])
        elif mid in ('M9', 'E4'): minis()
        else:
            def aids():
                for t in ('問いを分ける', '例を見る'):
                    c = pg.locator('.help .chip', has_text=t)
                    if c.count(): c.click(); pg.wait_for_timeout(60); snap(mid + ('-split' if t[0] == '問' else '-ex'))
                while pg.locator('.help .chip', has_text='ヒント').count(): pg.locator('.help .chip', has_text='ヒント').click()
                minis(); snap(mid + '-help')
            for i, seq in enumerate(keys[mid]):
                if helped: aids()
                press(seq); go('#keys [data-a="!check"]'); pg.wait_for_timeout(80); snap(f'{mid}-{i}')
                if pg.evaluate('!!WM.debug.S.wait'): minis()
            minis()
        if not pg.evaluate("document.getElementById('sheet').open"):
            snap('FAIL'); print('止まった:', name, mid, pg.inner_text('#feed') if pg.is_visible('#feed') else '', pg.get_attribute('.field .math', 'aria-label')); break
        pg.wait_for_timeout(150); snap(mid + '-clear'); done.append(mid)
        nx = pg.locator('#sheet .btn').first; t = nx.inner_text(); go('#sheet .btn >> nth=0')
        if '最初の画面' in t: break
    solo = pg.evaluate('Object.keys(WM.debug.store.solo).length')
    print(name, size['width'], 'クリア', len(done), '問（助けなし', solo, '問）', '横はみ出し', over or 'なし', 'エラー', errs or 'なし'); pg.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for size in ({'width': 390, 'height': 700}, {'width': 1280, 'height': 800}):
        run(b, False, size, SOLO); run(b, True, size, HELP)
    b.close()
