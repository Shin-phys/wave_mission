/* キーパッドと、PCのキーボード入力 */
(function (root) {
  'use strict';
  const WM = root.WM;
  const FRAC = '<span class="kfrac"><i></i><i></i></span>';
  const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h12v14H8l-6-7zM11.5 9l5 6m0-6l-5 6"/></svg>';
  // [表示, 動作, クラス, 読み上げ]
  const KEYS = [
    ['x', 'x', 'kx'], ['t', 't', 'kt'], ['π', 'π', 'km'], ['7', '7'], ['8', '8'], ['9', '9'], [FRAC, 'frac', 'ko', '分数'], [BACK, '!back', 'ke', '1字消す'],
    ['y', 'y', 'km ki'], ['=', '=', 'km'], ['(', '(', 'km', 'かっこ'], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '*', 'ko', 'かける'], ['全消', '!clear', 'ke ks', 'すべて消す'],
    ['sin', 'sin(', 'km kf'], ['cos', 'cos(', 'km kf'], [')', ')', 'km', 'かっこ閉じ'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '-', 'ko', '引く'], ['←', '!left', 'ke', 'カーソルを左へ'],
    ['たしかめる', '!check', 'kcheck'], ['0', '0', 'k0'], ['.', '.', '', '小数点'], ['+', '+', 'ko', '足す'], ['→', '!right', 'ke', 'カーソルを右へ'],
  ];
  const LETTERS = [['A', 'A', 'kl ki'], ['T', 'T', 'kl ki'], ['λ', 'λ', 'kl ki', 'ラムダ'], ['v', 'v', 'kl ki'], ['f', 'f', 'kl ki']];

  WM.keypad = function (host, act) {
    function make([face, a, cls, aria]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'key ' + (cls || ''); b.innerHTML = face; b.dataset.a = a;
      if (aria) b.setAttribute('aria-label', aria);
      if (a === '!left' || a === '!right' || a === '!back') {       // 長押しで続けて動く
        let h = 0, r = 0, held = false;
        const stop = () => { clearTimeout(h); clearInterval(r); };
        b.addEventListener('pointerdown', () => { held = false; h = setTimeout(() => { held = true; r = setInterval(() => act(a), 70); }, 380); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => b.addEventListener(n, stop));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('click', () => { if (!held) act(a); held = false; });
      } else b.addEventListener('click', () => act(a));
      return b;
    }
    const letters = document.createElement('div'); letters.className = 'letters'; LETTERS.forEach((k) => letters.appendChild(make(k)));
    const grid = document.createElement('div'); grid.className = 'grid'; KEYS.forEach((k) => grid.appendChild(make(k)));
    host.append(letters, grid);
    return { letters: (on) => { letters.hidden = !on; } };
  };

  /* キーボード：s→sin、c→cos、p→π、l→λ、/→分数、Enter→たしかめる */
  WM.keyboard = function (act, enabled) {
    let rest = '';                                                  // 「sin」と続けて打ったときの残りの字を読み飛ばす
    window.addEventListener('keydown', (e) => {
      if (!enabled() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const tag = e.target.tagName, k = e.key;
      if (tag === 'INPUT' && /^(Arrow|Home|End| )/.test(k)) return;
      if ((tag === 'BUTTON' || tag === 'SUMMARY') && (k === 'Enter' || k === ' ')) return;
      const move = { ArrowLeft: '!left', ArrowRight: '!right', ArrowUp: '!up', ArrowDown: '!down', Backspace: '!back', Enter: '!check', Delete: '!back' }[k];
      if (move) { rest = ''; act(move); e.preventDefault(); return; }
      if (k.length !== 1) return;
      if (rest && k === rest[0]) { rest = rest.slice(1); e.preventDefault(); return; }
      rest = '';
      let a = null;
      if (k === 's') { a = 'sin('; rest = 'in('; }
      else if (k === 'c') { a = 'cos('; rest = 'os('; }
      else if (k === 'p') { a = 'π'; rest = 'i'; }
      else if (k === 'l') a = 'λ';
      else if (k === '/') a = 'frac';
      else if (/^[0-9.+\-*()=a-zA-Zπλ]$/.test(k)) a = k;
      if (a) { act(a); e.preventDefault(); }
    });
  };
})(window);
