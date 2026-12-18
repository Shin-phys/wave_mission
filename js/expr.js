/* 式のデータと計算
 *
 * 式は「行（配列）」で持つ。要素は次のどれか。
 *   文字列 : '0'〜'9' '.' '+' '-' '*' '(' ')' 'sin(' 'cos(' '=' 'π' 'x' 't' 'y' 'A' 'T' 'λ' 'v' 'f' など
 *   分数   : { k:'frac', n:[分子の行], d:[分母の行] }
 *   入力枠 : { k:'box', c:[中身の行] }
 */
(function (root) {
  'use strict';
  const WM = (root.WM = root.WM || {});

  const isObj = (n) => typeof n === 'object';
  const isDigit = (n) => typeof n === 'string' && /^[0-9.]$/.test(n);
  const isOpen = (n) => n === '(' || n === 'sin(' || n === 'cos(';
  const isVar = (n) => typeof n === 'string' && /^[a-zA-Zλ]$/.test(n);

  /* 文字列から行を作る。 {分子|分母} は分数、 [] は入力枠。 */
  function toRow(src) {
    let p = 0;
    function row(end) {
      const out = [];
      while (p < src.length) {
        const c = src[p];
        if (end.includes(c)) return out;
        if (c === ' ') { p++; continue; }
        if (src.startsWith('sin(', p) || src.startsWith('cos(', p)) { out.push(src.substr(p, 4)); p += 4; continue; }
        if (c === '{') {
          p++; const n = row('|'); p++; const d = row('}'); p++;
          out.push({ k: 'frac', n, d }); continue;
        }
        if (c === '[') { p++; const r = row(']'); p++; out.push({ k: 'box', c: r }); continue; }
        out.push(c === '−' ? '-' : c === '×' ? '*' : c); p++;
      }
      return out;
    }
    return row('');
  }

  const clone = (row) => JSON.parse(JSON.stringify(row));

  /* 入力枠を外して、ふつうの式にする */
  function unbox(row) {
    const out = [];
    row.forEach((n) => {
      if (!isObj(n)) out.push(n);
      else if (n.k === 'frac') out.push({ k: 'frac', n: unbox(n.n), d: unbox(n.d) });
      else {
        const c = unbox(n.c), sum = c.some((m, i) => i > 0 && (m === '+' || m === '-')), signed = c[0] === '+' || c[0] === '-';
        out.push(...(sum && !signed ? ['(', ...c, ')'] : c));
      }
    });
    return out;
  }

  /* 1行の文字にする（記録や読み上げ用） */
  function toText(row) {
    const wrap = (r) => {
      const s = toText(r);
      return r.length > 1 && r.some((n) => n === '+' || n === '-') ? '(' + s + ')' : s;
    };
    let s = '';
    row.forEach((n, i) => {
      if (isObj(n)) { s += n.k === 'frac' ? wrap(n.n) + '/' + wrap(n.d) : n.c.length ? toText(n.c) : '□'; return; }
      if (n === '=') s += ' = ';
      else if ((n === '+' || n === '-') && i > 0 && row[i - 1] !== '=' && !isOpen(row[i - 1])) s += n === '+' ? ' + ' : ' − ';
      else if (n === '-') s += '−';
      else if (n === '*') s += '×';
      else if (isOpen(n) && n !== '(' && s && !/[\s(]$/.test(s)) s += ' ' + n;
      else s += n;
    });
    return s;
  }

  class ExprError extends Error {}

  /* 行を計算できる関数にする */
  function compileRow(row, info) {
    let p = 0;
    const peek = () => row[p];
    const fail = (m) => { throw new ExprError(m); };

    function expr() {
      let sign = 1;
      while (peek() === '+' || peek() === '-') { if (peek() === '-') sign = -sign; p++; }
      let a = term();
      if (sign < 0) { const b = a; a = (e) => -b(e); }
      for (;;) {
        // 符号で始まる入力枠（例：t □ に「− x/2」を入れた）は、そのまま続きとして読む
        const op = peek();
        if (op === '+' || op === '-') {
          p++;
          let s = op === '-' ? -1 : 1;
          while (peek() === '+' || peek() === '-') { if (peek() === '-') s = -s; p++; }
          const l = a, r = term();
          a = s > 0 ? (e) => l(e) + r(e) : (e) => l(e) - r(e);
        } else if (isObj(op) && op.k === 'box' && (op.c[0] === '+' || op.c[0] === '-')) {
          p++; const l = a, r = compileRow(op.c, info);
          a = (e) => l(e) + r(e);
        } else return a;
      }
    }

    function term() {
      let a = factor();
      for (;;) {
        const n = peek();
        if (n === undefined || n === ')' || n === '+' || n === '-' || n === '=') return a;
        if (isObj(n) && n.k === 'box' && (n.c[0] === '+' || n.c[0] === '-')) return a;
        if (n === '*') {
          p++;
          let s = 1;
          while (peek() === '-' || peek() === '+') { if (peek() === '-') s = -s; p++; }
          const l = a, r = factor();
          a = (e) => s * l(e) * r(e);
        } else { const l = a, r = factor(); a = (e) => l(e) * r(e); }
      }
    }

    function group() {
      const a = expr();
      if (peek() === ')') p++; else if (peek() !== undefined) fail('かっこの中を読めません。');
      return a; // 閉じかっこがないときは、行の終わりで閉じたとみなす
    }

    function factor() {
      const n = peek();
      if (n === undefined || n === ')') fail('式が途中です。');
      if (isObj(n)) {
        p++;
        if (n.k === 'box') {
          if (!n.c.length) fail('枠に数や文字を入れよう。');
          return compileRow(n.c, info);
        }
        if (!n.n.length || !n.d.length) fail('分数の空いているところを埋めよう。');
        const a = compileRow(n.n, info), b = compileRow(n.d, info);
        return (e) => a(e) / b(e);
      }
      if (isDigit(n)) {
        let s = '';
        while (isDigit(peek())) s += row[p++];
        const v = Number(s);
        if (!isFinite(v)) fail('数の書き方を確かめよう。');
        return () => v;
      }
      if (n === 'π') { p++; return () => Math.PI; }
      if (n === 'sin(' || n === 'cos(') {
        p++; info.funcs.add(n.slice(0, 3));
        const a = group(), g = n === 'sin(' ? Math.sin : Math.cos;
        return (e) => g(a(e));
      }
      if (n === '(') { p++; return group(); }
      if (n === 'y') fail('「y =」は式の先頭に1回だけ書こう。');
      if (isVar(n)) { p++; info.vars.add(n); return (e) => e[n]; }
      return fail('式の書き方を確かめよう。');
    }

    const f = expr();
    if (p < row.length) fail(row[p] === '=' ? '「=」は「y =」の形で使おう。' : 'かっこの数を確かめよう。');
    return f;
  }

  /* 式全体を読む。
   * kind : 'empty' 何もない／'value' 「y =」なし／'graph' 「y = …」／'error' まだ読めない */
  function compile(row) {
    const info = { vars: new Set(), funcs: new Set() };
    const out = { kind: 'empty', vars: info.vars, funcs: info.funcs, fn: null, err: '' };
    if (!row.length) return out;
    const eq = row.indexOf('=');
    let body = row, kind = 'value';
    if (eq >= 0) {
      const l = row.slice(0, eq);
      if (l.length !== 1 || l[0] !== 'y') { out.kind = 'error'; out.err = '「=」の左は y だけにしよう。'; return out; }
      body = row.slice(eq + 1); kind = 'graph';
      if (!body.length) { out.kind = 'error'; out.err = '「y =」の続きを書こう。'; return out; }
    }
    try {
      out.fn = compileRow(body, info);
      out.kind = kind;
    } catch (e) {
      if (!(e instanceof ExprError)) throw e;
      out.kind = 'error'; out.err = e.message;
    }
    return out;
  }

  WM.expr = { toRow, toText, clone, unbox, compile, isObj, isDigit, isOpen, isVar };
  if (typeof module !== 'undefined') module.exports = WM;
})(typeof window !== 'undefined' ? window : globalThis);
