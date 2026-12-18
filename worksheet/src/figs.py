"""ワークシートの軸の図を作る。 python3 figs.py  → fig_*.png（生徒用）と fig_*_ans.png（教員用）"""
import logging, numpy as np, matplotlib; matplotlib.use('Agg')
logging.getLogger('matplotlib.font_manager').setLevel(logging.ERROR)   # 手元にないフォントは次の候補を使う
import matplotlib.pyplot as plt
plt.rcParams.update({'font.family': ['BIZ UDPGothic', 'Noto Sans CJK JP'], 'mathtext.fontset': 'stix'})

def fig(name, w, h, tmax, ymax, ystep, f, tick=1, fine=0.5):
    for ans in (False, True):
        g = plt.figure(figsize=(w / 2.54, h / 2.54)); a = g.add_axes([0, 0, 1, 1])
        a.set_xlim(-0.09 * tmax * 12 / w if w < 10 else -0.6, tmax * 1.1); a.set_ylim(-ymax * 1.25, ymax * 1.38); a.axis('off')
        for x in np.arange(0, tmax + 1e-6, fine): a.plot([x, x], [-ymax, ymax], color='#b9cbd5', lw=0.9 if abs(x / tick - round(x / tick)) < 1e-6 else 0.4, zorder=1)
        for y in np.arange(-ymax, ymax + 1e-6, ystep / 2): a.plot([0, tmax], [y, y], color='#b9cbd5', lw=0.9 if abs(y / ystep - round(y / ystep)) < 1e-6 else 0.4, zorder=1)
        ar = dict(arrowstyle='-|>', lw=1.1, color='k', shrinkA=0, shrinkB=0)
        a.annotate('', (tmax * 1.07, 0), (0, 0), arrowprops=ar); a.annotate('', (0, ymax * 1.3), (0, -ymax * 1.1), arrowprops=ar)
        for x in np.arange(tick, tmax + 1e-6, tick): a.text(x, -ymax * 0.04, f'{x:g}', ha='center', va='top', fontsize=9, bbox=dict(fc='w', ec='none', pad=0.6), zorder=3)
        for y in np.arange(-ymax, ymax + 1e-6, ystep):
            a.text(-0.012 * tmax, y, f'{y:g}'.replace('-', '−'), ha='right', va='center', fontsize=9)
        a.text(0.012 * tmax, ymax * 1.24, '$y$〔m〕', ha='left', va='center', fontsize=10.5); a.text(tmax * 1.1, ymax * 0.14, '$t$〔s〕', ha='right', va='center', fontsize=10.5)
        if ans: t = np.linspace(0, tmax, 600); [a.plot(t, q(t), color='#d00000', lw=2, ls=s, zorder=4) for q, s in f]
        g.savefig(f'fig_{name}{"_ans" if ans else ""}.png', dpi=300); plt.close(g)

w = 2 * np.pi / 3
fig('a', 17, 5.6, 10, 1, 1, [(np.sin, '-')])
fig('b', 8.3, 5.2, 6, 2, 1, [(lambda t: 2 * np.cos(w * t), '-')])
fig('c', 8.3, 5.2, 6, 2, 1, [(lambda t: 2 * np.sin(w * t + np.pi / 6), '-'), (lambda t: 2 * np.sin(w * t + 5 * np.pi / 6), '--')])
