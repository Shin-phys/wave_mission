/* 数式の入力欄
 * 1つの Field が1本の式を持つ。カーソルは「どの行の何番目か」で表す。 */
(function (root) {
  'use strict';
  const WM = root.WM;
  const { isObj, isOpen, clone, toText } = WM.expr;

  const SHOW = { '-': '−', '*': '×', 'sin(': 'sin', 'cos(': 'cos' };
  const CLS = { x: 'vx', t: 'vt', y: 'vy', A: 'vl', T: 'vl', 'λ': 'vl', v: 'vl', f: 'vl' };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const slots = (n) => (n.k === 'frac' ? [n.n, n.d] : [n.c]);

  /* 対応する閉じかっこ・開きかっこの位置。なければ -1 */
  function closeOf(row, i) { let d = 0; for (let j = i; j < row.length; j++) { if (isOpen(row[j])) d++; else if (row[j] === ')' && --d === 0) return j; } return -1; }
  function openOf(row, i) { let d = 0; for (let j = i; j >= 0; j--) { if (row[j] === ')') d++; else if (isOpen(row[j]) && --d === 0) return j; } return -1; }
  const hasTall = (row, a, b) => row.slice(a, b).some((n) => isObj(n) && (n.k === 'frac' || n.c.some((m) => isObj(m))));

  /* 行を画面に描く。map に「要素 → 行と位置」を入れておくと、タップした場所がわかる */
  function draw(row, map, cur) {
    const r = el('span', 'mrow');
    if (map) map.set(r, { row, i: -1 });
    const caret = () => r.appendChild(el('span', 'caret'));
    row.forEach((n, i) => {
      if (cur && cur.row === row && cur.i === i) caret();
      let e;
      if (isObj(n) && n.k === 'frac') {
        e = el('span', 'frac');
        const a = el('span', 'num'), b = el('span', 'den');
        a.appendChild(draw(n.n, map, cur)); b.appendChild(draw(n.d, map, cur));
        e.append(a, b);
      } else if (isObj(n)) {
        e = el('span', 'box' + (n.c.length ? ' filled' : ''));
        e.appendChild(draw(n.c, map, cur));
      } else if (isOpen(n) || n === ')') {
        const o = n === ')' ? openOf(row, i) : i, c = n === ')' ? i : closeOf(row, i);
        const tall = hasTall(row, o < 0 ? 0 : o, c < 0 ? row.length : c);
        e = el('span', 'tok');
        if (n !== ')' && n !== '(') e.appendChild(el('span', 'fn', SHOW[n]));
        e.appendChild(el('span', 'paren' + (tall ? ' tall' : '') + (c < 0 ? ' open' : ''), n === ')' ? ')' : '('));
      } else {
        const bin = n === '=' || n === '*' || ((n === '+' || n === '-') && i > 0 && !isOpen(row[i - 1]) && row[i - 1] !== '=');
        e = el('span', 'tok ' + (CLS[n] || (/^[a-zA-Z]$/.test(n) ? 'vl' : '')) + (bin ? ' bin' : ''), SHOW[n] || n);
      }
      if (map) map.set(e, { row, i });
      r.appendChild(e);
    });
    if (cur && cur.row === row && cur.i === row.length) caret();
    if (!row.length) r.classList.add('void');
    return r;
  }

  class Field {
    constructor(host, opt) {
      this.host = host; this.opt = opt || {};
      this.row = []; this.cur = { row: this.row, i: 0 }; this.active = true;
      host.classList.add('math');
      host.addEventListener('pointerdown', (e) => { if (this.opt.onfocus) this.opt.onfocus(this); this.tap(e); });
      this.render();
    }
    /* at：'eq' なら「=」のすぐ右、ほかは空の枠か右端にカーソルを置く */
    set(row, at) {
      this.row = clone(row);
      if (at === 'eq') { this.cur = { row: this.row, i: this.row.indexOf('=') + 1 }; return this.render(); }
      const b = at === false ? null : this.firstBox(this.row);
      this.cur = b ? { row: b.c, i: b.c.length } : { row: this.row, i: this.row.length };
      this.render();
    }
    firstBox(row) {
      for (const n of row) if (isObj(n)) { if (n.k === 'box' && !n.c.length) return n; for (const s of slots(n)) { const b = this.firstBox(s); if (b) return b; } }
      return null;
    }
    /* row を持っている親 */
    parent(row, from) {
      const base = from || this.row;
      for (let i = 0; i < base.length; i++) if (isObj(base[i])) {
        const s = slots(base[i]), j = s.indexOf(row);
        if (j >= 0) return { row: base, i, node: base[i], slot: j };
        for (const q of s) { const p = this.parent(row, q); if (p) return p; }
      }
      return null;
    }
    changed() { this.render(); if (this.opt.onchange) this.opt.onchange(this); }

    insert(tok) {
      const { row, i } = this.cur;
      if (tok === 'frac') return this.fraction();
      if (tok === ')') {
        let d = 0; row.forEach((n) => { if (isOpen(n)) d++; else if (n === ')') d--; });
        if (row[i] === ')' && d <= 0) { this.cur.i++; return this.render(); }
        row.splice(i, 0, ')'); this.cur.i++;
      } else if (isOpen(tok)) {
        const nx = row[i], free = nx === undefined || nx === ')' || nx === '+' || nx === '-' || nx === '*' || nx === '=';
        row.splice(i, 0, tok); if (free) row.splice(i + 1, 0, ')');
        this.cur.i++;
      } else { row.splice(i, 0, tok); this.cur.i++; }
      this.changed();
    }
    /* 分数：カーソルの直前のひとかたまりを分子にする */
    fraction() {
      const { row, i } = this.cur;
      let j = i;
      while (j > 0) {
        const n = row[j - 1];
        if (n === ')') { const o = openOf(row, j - 1); if (o < 0) break; j = o; continue; }
        if (n === '+' || n === '-' || n === '=' || isOpen(n)) break;
        j--;
      }
      let num = row.splice(j, i - j);
      if (num[0] === '(' && closeOf(num, 0) === num.length - 1) num = num.slice(1, -1);
      const f = { k: 'frac', n: num, d: [] };
      row.splice(j, 0, f);
      this.cur = num.length ? { row: f.d, i: 0 } : { row: f.n, i: 0 };
      this.changed();
    }
    back() {
      const { row, i } = this.cur;
      if (i > 0) {
        const n = row[i - 1];
        if (isObj(n)) {
          const s = slots(n);
          if (s.every((r) => !r.length)) { row.splice(i - 1, 1); this.cur.i--; return this.changed(); }
          const last = s[s.length - 1]; this.cur = { row: last, i: last.length }; return this.render();
        }
        if (isOpen(n)) { const c = closeOf(row, i - 1); if (c > 0) row.splice(c, 1); }
        row.splice(i - 1, 1); this.cur.i--; return this.changed();
      }
      const p = this.parent(row);
      if (!p) return undefined;
      if (p.node.k === 'box') {
        if (!row.length) { p.row.splice(p.i, 1); this.cur = { row: p.row, i: p.i }; return this.changed(); }
        this.cur = { row: p.row, i: p.i }; return this.render();
      }
      if (p.slot === 1) {
        if (!p.node.d.length) { const k = p.node.n; p.row.splice(p.i, 1, ...k); this.cur = { row: p.row, i: p.i + k.length }; return this.changed(); }
        this.cur = { row: p.node.n, i: p.node.n.length }; return this.render();
      }
      if (!p.node.n.length && !p.node.d.length) { p.row.splice(p.i, 1); this.cur = { row: p.row, i: p.i }; return this.changed(); }
      this.cur = { row: p.row, i: p.i }; return this.render();
    }
    clear() { this.row = []; this.cur = { row: this.row, i: 0 }; this.changed(); }
    left() {
      const { row, i } = this.cur;
      if (i > 0) {
        const n = row[i - 1];
        if (isObj(n)) { const s = slots(n), l = s[s.length - 1]; this.cur = { row: l, i: l.length }; } else this.cur.i--;
      } else {
        const p = this.parent(row);
        if (p) this.cur = p.slot === 1 ? { row: p.node.n, i: p.node.n.length } : { row: p.row, i: p.i };
      }
      this.render();
    }
    right() {
      const { row, i } = this.cur;
      if (i < row.length) { const n = row[i]; if (isObj(n)) this.cur = { row: slots(n)[0], i: 0 }; else this.cur.i++; }
      else {
        const p = this.parent(row), b = p && p.node.k === 'box' && row.length ? this.firstBox(this.row) : null;
        if (b) this.cur = { row: b.c, i: 0 };                            // 埋めた枠からは、次の空いた枠へ移る
        else if (p) this.cur = p.node.k === 'frac' && p.slot === 0 ? { row: p.node.d, i: 0 } : { row: p.row, i: p.i + 1 };
      }
      this.render();
    }
    /* ↑↓：分子と分母の行き来 */
    vertical(down) {
      let r = this.cur.row;
      for (let p = this.parent(r); p; r = p.row, p = this.parent(r)) {
        if (p.node.k === 'frac' && p.slot === (down ? 0 : 1)) { const q = down ? p.node.d : p.node.n; this.cur = { row: q, i: Math.min(this.cur.i, q.length) }; break; }
      }
      this.render();
    }
    tap(e) {
      const b0 = this.wake && this.firstBox(this.row); this.wake = false;
      if (b0) { this.cur = { row: b0.c, i: 0 }; return this.render(); }   // しまってあったキーを出すときは、空の枠から始める
      let n = e.target;
      while (n && n !== this.host && !this.map.has(n)) n = n.parentNode;
      const hit = n && n !== this.host ? this.map.get(n) : { row: this.row, i: -1 };
      if (hit.i >= 0 && !isObj(hit.row[hit.i])) {
        const b = n.getBoundingClientRect();
        this.cur = { row: hit.row, i: hit.i + (e.clientX > b.left + b.width / 2 ? 1 : 0) };
      } else {                                    // 行のすき間：いちばん近いすき間へ
        const row = hit.i >= 0 ? hit.row : hit.row;
        let best = { d: Infinity, i: row.length };
        this.map.forEach((v, k) => {
          if (v.row !== row || v.i < 0) return;
          const b = k.getBoundingClientRect();
          [[b.left, v.i], [b.right, v.i + 1]].forEach(([x, i]) => { const d = Math.abs(e.clientX - x); if (d < best.d) best = { d, i }; });
        });
        this.cur = { row, i: best.i };
      }
      return this.render();
    }
    render() {
      this.map = new Map();
      this.host.replaceChildren(draw(this.row, this.map, this.active ? this.cur : null));
      this.host.setAttribute('aria-label', '式 ' + (toText(this.row) || '未入力'));
      const c = this.host.querySelector('.caret');
      if (c) {
        const a = c.getBoundingClientRect(), b = this.host.getBoundingClientRect();
        if (a.right > b.right - 12) this.host.scrollLeft += a.right - b.right + 40;
        else if (a.left < b.left + 12) this.host.scrollLeft -= b.left - a.left + 40;
      }
    }
    activate(on) { this.active = on; this.host.classList.toggle('on', on); this.render(); }
  }

  WM.Field = Field;
  WM.mathEl = (src) => { const s = el('span', 'math static'); s.appendChild(draw(typeof src === 'string' ? WM.expr.toRow(src) : src, null, null)); return s; };
})(window);
