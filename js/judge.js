/* 判定
 *
 * 式の文字は見ず、式が作る動きを数値で調べる。
 * どの判定も { ok, checks:[{label, ok}], msg, variant } を返す。
 *   checks  : 条件ごとの合否（両モードで表示）
 *   msg     : 測った値を使った言葉（ノーマルだけで表示）
 *   variant : ★用。どの解き方だったか
 */
(function (root) {
  'use strict';
  const WM = (root.WM = root.WM || {});
  const PI2 = Math.PI * 2;

  WM.W = 10;                                   // 画面の幅〔m〕
  WM.GOAL = { A: 2, T: 3, L: 10 };             // ゴールの波
  WM.TOL = 0.05;                               // 許すずれ（振幅に対する割合）

  const wave = (o) => (x, t) => o.A * Math.sin(PI2 * (t / o.T - (o.dir === -1 ? -1 : 1) * x / (o.L || Infinity)) + (o.p || 0));
  const osc = (A, T, p) => (x, t) => A * Math.sin(PI2 * t / T + (p || 0));
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  const num = (v, d) => {                      // 1.3333 → 約1.33、1.5 → 1.5
    const r = Number(v.toFixed(d === undefined ? 2 : d));
    return (Math.abs(v - r) > 1e-4 ? '約' : '') + String(r).replace('-', '−');
  };

  /* 目標とのずれ（二乗平均）を振幅で割ったもの */
  function diff(f, g, A, xs, ts) {
    let s = 0, n = 0;
    for (const x of xs) for (const t of ts) { const d = f(x, t) - g(x, t); s += d * d; n++; }
    const r = Math.sqrt(s / n) / A;
    return isFinite(r) ? r : Infinity;
  }
  const same = (f, g, A, T) => diff(f, g, A, lin(0, WM.W, 41), lin(0, 2 * T, 49)) < WM.TOL;

  /* 式から、振幅・周期・波長・速さを測る */
  function measure(f) {
    const h = 1e-3, xs = lin(0, WM.W, 83), ts = lin(0, 6, 67);
    let n = 0, m = 0, syy = 0, stt = 0, sxx = 0, qtt = 0, qxx = 0, stx = 0, sx = 0, st = 0;
    const R = [];
    for (const x of xs) for (const t of ts) { m += f(x, t); n++; }
    m /= n;
    for (const x of xs) for (const t of ts) {
      const c = f(x, t), y = c - m, tp = f(x, t + h), tm = f(x, t - h), xp = f(x + h, t), xm = f(x - h, t);
      const yt = (tp - tm) / (2 * h), yx = (xp - xm) / (2 * h), ytt = (tp - 2 * c + tm) / (h * h), yxx = (xp - 2 * c + xm) / (h * h);
      syy += y * y; stt += yt * yt; sxx += yx * yx; stx += yt * yx; qtt += y * ytt; qxx += y * yxx;
      R.push([y, yt, yx, ytt, yxx]);
    }
    const w2 = syy > 1e-9 ? -qtt / syy : 0, k2 = syy > 1e-9 ? -qxx / syy : 0;
    const v = sxx > 1e-9 ? -stx / sxx : 0;
    let rt = 0, rx = 0, rv = 0, dt = 0, dx = 0;
    for (const [y, yt, yx, ytt, yxx] of R) {
      rt += (ytt + w2 * y) ** 2; dt += ytt * ytt; rx += (yxx + k2 * y) ** 2; dx += yxx * yxx; rv += (yt + v * yx) ** 2;
    }
    const hasT = stt / n > 1e-8, hasX = sxx / n > 1e-8;
    return {
      mean: m, hasT, hasX, v,
      T: hasT && w2 > 1e-9 ? PI2 / Math.sqrt(w2) : Infinity,
      L: hasX && k2 > 1e-9 ? PI2 / Math.sqrt(k2) : Infinity,
      A: hasT && w2 > 1e-9 ? Math.sqrt((syy + stt / w2) / n) : Math.sqrt(2 * syy / n),
      sine: (!hasT || Math.sqrt(rt / (dt || 1)) < 0.05) && (!hasX || Math.sqrt(rx / (dx || 1)) < 0.05),
      travel: hasT && hasX && Math.sqrt(rv / (stt || 1)) < 0.05,
    };
  }

  /* 位置 x の点の動きを、決まった周期で読む。delay は sin(2πt/T) からの遅れ〔s〕 */
  function readAt(f, x, T) {
    const ts = lin(0, T, 241).slice(0, -1);
    let c = 0, s = 0, m = 0;
    for (const t of ts) { const y = f(x, t); m += y; s += y * Math.sin(PI2 * t / T); c += y * Math.cos(PI2 * t / T); }
    const n = ts.length; m /= n; s = 2 * s / n; c = 2 * c / n;
    let e = 0;
    for (const t of ts) e += (f(x, t) - m - s * Math.sin(PI2 * t / T) - c * Math.cos(PI2 * t / T)) ** 2;
    const A = Math.hypot(s, c);
    return { mean: m, A, delay: -Math.atan2(c, s) / PI2 * T, clean: Math.sqrt(e / n) < 0.05 * Math.max(A, 0.1) };
  }

  /* つなぎ目：両端の値と傾きの差 */
  function seam(g, L, tol) {
    const h = 1e-4, us = lin(0, L, 201);
    const d = (u) => (g(u + h) - g(u - h)) / (2 * h);
    const mv = Math.max(...us.map((u) => Math.abs(g(u))), 1e-6), md = Math.max(...us.map((u) => Math.abs(d(u))), 1e-6);
    return { jump: g(L) - g(0), value: Math.abs(g(L) - g(0)) / mv < (tol || WM.TOL), slope: Math.abs(d(L) - d(0)) / md < WM.TOL };
  }

  const out = (checks, msg, variant) => ({ ok: checks.every((c) => c.ok), checks, msg: msg || '', variant });
  const chk = (label, ok) => ({ label, ok: !!ok });
  const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 0.03;

  /* 波の条件を、向き・振幅・周期・波長・出発のしかたに分けて調べる */
  function waveChecks(f, o) {
    const m = measure(f), dir = o.dir || 1, r = readAt(f, 0, m.T === Infinity ? o.T : m.T);
    const right = m.travel && m.v * dir > 0;
    const c = {
      dir: chk(dir > 0 ? '右へ進む' : '左へ進む', right),
      A: chk(`振幅 ${num(o.A)} m`, m.sine && near(m.A, o.A) && Math.abs(m.mean) < 0.05 * o.A),
      T: chk(`周期 ${num(o.T)} s`, m.sine && near(m.T, o.T)),
      L: chk(`波長 ${num(o.L)} m`, m.sine && near(m.L, o.L)),
      o: chk('時刻0に、原点が y = 0 から上へ動き出す', m.hasT && Math.abs(r.delay) < 0.04 * m.T),
    };
    let msg = '';
    if (!m.hasX) msg = 'まだ水平な線のまま。式に x の情報が入っていない。';
    else if (!m.hasT) msg = '波の形はできたけれど、止まっている。式に t が入っていない。';
    else if (!m.sine || !m.travel) msg = '時間がたつと、波の形が変わっている。同じ形のまま進むようにしよう。';
    else if (!right) msg = dir > 0 ? '左へ進んでいる。隣の玉は、遅れている？ 早まっている？' : '右へ進んでいる。隣の玉は、遅れている？ 早まっている？';
    else if (!c.T.ok) msg = `周期が${num(m.T)} sになっている。t = ${num(o.T)} のとき、t の部分は2π？`;
    else if (!c.L.ok) msg = `波長が${num(m.L)} mになっている。x = ${num(o.L)} m の玉は、ちょうど1周期ぶん遅れている？`;
    else if (!c.A.ok) msg = `振幅が${num(m.A)} mになっている。`;
    else if (!c.o.ok) msg = '進み方は合格。時刻0のあと、原点は上と下のどちらへ動いた？';
    return { m, c, msg };
  }

  const J = {
    M1a(f, c) {
      const ok = c.kind === 'value' && !c.vars.has('x') && same(f, osc(1, PI2), 1, PI2);
      return out([chk('sin t と入力した', ok)], c.kind === 'graph' ? 'いまは「y =」を付けずに、sin t だけを打ってみよう。' : 'sin キーを押して、かっこの中に t を入れよう。');
    },
    M1b(f, c) {
      return out([chk('グラフが出た', c.kind === 'graph'), chk('y が sin t の値になっている', same(f, osc(1, PI2), 1, PI2))],
        c.kind !== 'graph' ? '値だけが変わっている。先頭に「y =」を付けるとどうなる？' : 'sin t の値を、そのまま y にしよう。');
    },
    /* 1段目：式は y = sin t のままで、くり返す時間だけを変える */
    M3time(f, c, ctx) {
      if (!same(f, osc(1, PI2), 1, PI2)) return out([chk('式は y = sin t のまま', false)], 'ここでは式を変えずに、くり返す時間だけを変えよう。');
      return J.M3(f, c, ctx);
    },
    /* 時間のつなぎ目。L はくり返す時間 */
    M3(f, c, ctx) {
      const L = ctx.L, m = measure(f);
      if (m.hasX || !m.hasT) return out([chk('水平な線が往復する', false)], m.hasX ? 'いまは水平な線のまま考えよう。x は使わない。' : '線が動いていない。式に t を入れよう。');
      if (!(L >= 0.5)) return out([chk('くり返す時間が0.5 s以上', false)], 'くり返す時間が短すぎる。');
      const s = seam((t) => f(0, t), L, 0.01);                       // 6.3 s では通さず、2π まで絞らせる
      const list = [chk('終わりと始まりで、高さが同じ', s.value), chk('終わりと始まりで、動く向きと速さが同じ', s.slope)];
      let msg = `${Math.abs(s.jump) < 0.1 && s.slope ? 'あと少し。まだ' : 'つなぎ目で'}${num(Math.abs(s.jump))} m跳ぶ。${Math.abs(s.jump) < 0.1 && s.slope ? '＋で拡大して、つなぎ目を見よう。' : ''}`;
      if (s.value && !s.slope) msg = 'つながったけれど、跳ね返った。終わりの瞬間、線はどちらへ動いていた？';
      else if (near(L, 6) && Math.abs(L - 6) < 0.01) msg = `6秒ではまだ${num(Math.abs(s.jump))} m跳ぶ。1往復は、6秒より少しだけ長い。`;
      return out(list, msg);
    },
    M4(f) {
      const m = measure(f);
      const flat = !m.hasX && m.hasT && m.sine;
      const ok = flat && same(f, osc(1, 3), 1, 3);
      let msg = '';
      if (m.hasX) msg = 'いまは水平な線のまま考えよう。x は使わない。';
      else if (!m.hasT) msg = '線が動いていない。式に t を入れよう。';
      else if (near(m.T, 3)) msg = '周期は3 s。振幅と出発点は、元の y = sin t と同じにしよう。';
      else if (near(m.T, 3 / 360 * PI2)) msg = 'この電卓の角度はラジアン。1回転は360でなく2π。';
      else if (Math.abs(3 / m.T - Math.round(3 / m.T)) < 0.01 && m.T < 3) msg = `滑らかだけれど、3秒で${Math.round(3 / m.T)}往復している。`;
      else msg = `周期が${num(m.T)} sになっている。t = 3 のとき、かっこの中は2π？`;
      return out([chk('3秒でちょうど1往復する', ok)], msg);
    },
    M5(f) { return J.flat(f, [[0, '']], '振幅は2 m、周期は3 s。'); },
    M6(f, c) { const r = J.flat(f, [[Math.PI / 2, '']], '', 2); r.variant = c.funcs.has('cos') ? 'cos' : 'sin'; return r; },
    M7(f) { return J.flat(f, [[Math.PI / 6, 'up'], [5 * Math.PI / 6, 'down']], '', 1); },

    flat(f, targets, _m, y0) {
      const m = measure(f);
      const a = !m.hasX && m.sine && near(m.A, 2) && Math.abs(m.mean) < 0.1, p = !m.hasX && m.sine && near(m.T, 3);
      const hit = targets.find(([ph]) => same(f, osc(2, 3, ph), 2, 3));
      const list = [chk('振幅 2 m', a), chk('周期 3 s', p)];
      const s = f(0, 0);
      if (y0 !== undefined) list.push(chk(`時刻0に y = ${y0} m`, Math.abs(s - y0) < 0.1));
      else list.push(chk('時刻0に y = 0 から上へ動き出す', !!hit));
      let msg = '';
      if (m.hasX) msg = 'いまは水平な線のまま考えよう。x は使わない。';
      else if (Math.abs(m.mean) >= 0.1) msg = `振動の中心が y = ${num(m.mean)} m にずれている。`;
      else if (!a) msg = `${num(m.A)} mまで動いている。2 mにしよう。`;
      else if (!p) msg = `周期が${num(m.T)} sに変わった。3 sのままにしよう。`;
      else if (!hit) msg = `時刻0に y = ${num(s)} m から動き出している。`;
      const r = out(list, msg, hit && hit[1]);
      r.ok = r.ok && !!hit;
      return r;
    },

    /* x = 1 m の玉を 0.5 s 遅らせる */
    delay(f) {
      const r = readAt(f, 1, 3), d = r.delay;
      const list = [chk('振幅2 m・周期3 sのまま', r.clean && near(r.A, 2) && Math.abs(r.mean) < 0.1), chk('原点より0.5 s遅れる', r.clean && Math.abs(d - 0.5) < 0.03)];
      let msg = '';
      if (!r.clean) msg = '周期が変わった。周期は3 sのままにしよう。';
      else if (Math.abs(r.mean) >= 0.1) msg = `遅れは${num(Math.abs(d) < 0.005 ? 0 : d)} s。玉が${num(Math.abs(r.mean))} m${r.mean < 0 ? '下' : '上'}がった。`;
      else if (!near(r.A, 2)) msg = `振幅が${num(r.A)} mに変わった。`;
      else if (Math.abs(d) < 0.02) msg = 'まだ原点と同時に動いている。';
      else if (d < 0) msg = `${num(-d)} sずれたけれど、原点より早く動いている。`;
      else msg = `遅れたけれど、${num(d)} s。0.5 s前の時刻を使うには？`;
      return out(list, msg);
    },
    /* x を入れて進む波を作る。ctx.want は求める向き（0 ならどちらでもよい）、ctx.cell は x の入れ方 */
    M8(f, c, ctx) {
      const m = measure(f), go = m.travel, dir = go ? Math.sign(m.v) : 0, want = ctx.want || 0;
      const list = [chk('場所によって高さが違う', m.hasX), chk('同じ形のまま進む', go)];
      if (want) list.push(chk(want > 0 ? '右へ進む' : '左へ進む', dir === want));
      let msg = '';
      if (!m.hasX) msg = 'まだ水平な線のまま。式に x の情報が入っていない。';
      else if (!m.hasT) msg = '波の形のまま、止まっている。式に t が残っている？';
      else if (!go) msg = ctx.cell ? WM.TRIES[ctx.cell].msg : '';
      else if (want && dir !== want) msg = `${dir > 0 ? '右' : '左'}へ進んでいる。`;
      return Object.assign(out(list, msg), { dir, goal: same(f, wave(WM.GOAL), 2, 3) });
    },
    right(f) { return J.speed(f, 1); },
    /* 2πでくくった形への変換。波が同じことと、打った式の形の両方を見る */
    factor(f, c, ctx) {
      const flat = (r) => r.map((n) => (n.k === 'frac' ? `{${flat(n.n)}|${flat(n.d)}}` : n)).join(''), g = wave({ A: 2, T: 3, L: 6 }), ts = lin(0, 6, 25), xs = lin(0, WM.W, 41), off = (p, q) => Math.abs(p - q) > 2 * WM.TOL || !isFinite(p);
      const t = !ts.some((u) => off(f(0, u), g(0, u))), x = !xs.some((u) => off(f(u, 0), g(u, 0)));
      const inner = /^y=2sin\(2π\((.*)\)\)$/.exec(flat(WM.expr.unbox(ctx.row))), form = !!inner && !inner[1].includes('π'), tidy = form && ['{t|3}-{x|6}', '-{x|6}+{t|3}'].includes(inner[1]);
      let msg = '';
      if (!t) msg = 'もとの t の項は、2πt ÷ 3。2πを前に出すと、何が残る？';
      else if (!x) msg = 'もとの x の項は、2π × x/2 ÷ 3。2πを前に出すと、何が残る？';
      else if (!form) msg = '波は同じ。でも、まだ2πでくくった形になっていない。';
      else if (!tidy) msg = '2πでくくれている。あとは、t と x の項を、それぞれ1つの簡単な分数にまとめよう。';
      const o = out([chk('t の項が、もとの式と同じ', t), chk('x の項が、もとの式と同じ', x), chk('2πでくくった形', tidy)], msg);
      o.ok = o.ok && same(f, g, 2, 3);
      return o;
    },
    left(f) { return J.speed(f, -1); },
    speed(f, dir) {
      const m = measure(f), target = wave({ A: 2, T: 3, L: 6, dir });
      const o = waveChecks(f, { A: 2, T: 3, L: 6, dir });
      const r0 = readAt(f, 0, 3);
      const origin = r0.clean && near(r0.A, 2) && Math.abs(r0.mean) < 0.1 && Math.abs(r0.delay) < 0.06;
      const sp = m.travel && near(Math.abs(m.v), 2);
      let msg = o.msg;
      if (m.travel && m.v * dir > 0) {
        if (!sp) msg = `x = 1 m の玉が${num(1 / Math.abs(m.v))} s${dir > 0 ? '遅れて' : '早く動いて'}いる。0.5 sにするには？`;
        else if (!origin) msg = '進み方は合格。でも、原点の動きが元と変わった。';
      }
      const r = out([o.c.dir, chk('速さ 2 m/s', sp), chk('原点の動きは元のまま', origin)], msg);
      r.ok = r.ok && same(f, target, 2, 3);
      return r;
    },
    /* 空間のつなぎ目とゴール */
    goal(f) {
      const ss = lin(0, 3, 13).map((t) => seam((x) => f(x, t), WM.W));
      const m = measure(f), joint = ss.every((s) => s.value || Math.abs(s.jump) < 0.1) && ss.every((s) => s.slope) && m.hasX;
      const goal = same(f, wave(WM.GOAL), 2, 3), o = waveChecks(f, WM.GOAL);
      let msg = o.msg;
      if (joint && m.travel && m.v > 0 && near(m.T, 3) && !near(m.L, 10)) msg = `つなぎ目は合格。ゴールの波と見比べると、画面の中の波の数は？（いまは${num(10 / m.L)}つ）`;
      else if (m.travel && m.v > 0 && near(m.T, 3) && near(m.L, 20)) msg = 'つなぎ目で上下が逆になる。x = 10 m の玉は、まだ半周期ぶんしか遅れていない。';
      else if (m.travel && m.v > 0 && near(m.T, 3)) msg = `波長が${num(m.L)} mになっている。右端の x = 10 m の玉は、ちょうど1周期ぶん遅れている？`;
      const r = out([chk('つなぎ目が滑らか', joint), chk('ゴールの波と重なる', goal)], msg);
      return r;
    },
    len4(f) { return J.order(f, { A: 2, T: 3, L: 4 }); },
    order(f, o) {
      const w = waveChecks(f, o), k = w.c;
      const r = out([k.dir, k.A, k.T, k.L, k.o], w.msg);
      r.ok = same(f, wave(o), o.A, o.T);
      if (r.ok) r.checks.forEach((c) => { c.ok = true; });
      return r;
    },
    /* 文字式。letters に挙げた文字だけを変え、ほかは M15 の値のままにする */
    letters(c, letters, make) {
      const base = { A: 2, T: 3, 'λ': 4 }, rng = { A: [0.5, 3], T: [1, 6], 'λ': [2, 12] };
      const env = (e) => Object.assign({}, e, { v: e['λ'] / e.T, f: 1 / e.T });
      const extra = [...c.vars].filter((v) => !'xtATλvf'.includes(v));
      if (c.kind !== 'graph') return out([chk('「y = …」の形', false)], '「y =」から書こう。');
      if (extra.length) return out([chk('A、T、λ だけで表す', false)], `${extra.join('、')} の意味が決まっていない。A、T、λ を使おう。`);
      const bind = (e) => { const q = env(e); return (x, t) => c.fn(Object.assign({ x, t }, q)); };
      const set = (seed) => {
        const e = Object.assign({}, base);
        letters.forEach((l, i) => { const u = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1; const [a, b] = rng[l]; e[l] = a + (b - a) * Math.abs(u); });
        return e;
      };
      const ok = [1, 2, 3, 4, 5, 6, 7, 8].every((s) => { const e = set(s); return same(bind(e), make(e), e.A, e.T); });
      const names = { A: '振幅', T: '周期', 'λ': '波長' };
      const read = (e) => { const f = bind(e), m = measure(f); return { A: m.A, T: m.T, 'λ': m.L, v: m.v, travel: m.travel, o: readAt(f, 0, e.T).delay }; };
      let msg = '';
      const b = read(base);
      const list = letters.map((l) => {
        const e = Object.assign({}, base, { [l]: base[l] * 1.5 }), q = read(e);
        const good = near(q[l], e[l]);
        if (!good && !msg) {
          const moved = ['A', 'T', 'λ'].find((k) => k !== l && !near(q[k], b[k]) && isFinite(q[k]));
          if (near(q[l], b[l]) && !moved) msg = `${l} を変えても、${names[l]}が変わらない。式に ${l} は入っている？`;
          else if (moved && near(q[l], b[l])) msg = `${l} を変えたら、${names[moved]}が変わった。${l} は${names[l]}を表す文字。`;
          else msg = `${l} を${num(base[l])}から${num(e[l])}に変えたら、${names[l]}が${isFinite(q[l]) ? num(q[l]) : 'なくなって'}${isFinite(q[l]) ? 'になった' : 'しまった'}。`;
        }
        return chk(`${l} を変えると、${names[l]}がその値になる`, good);
      });
      if (!ok && !msg) msg = '向きか、時刻0の原点の動きが違う。';
      const r = out(list, msg, c.vars.has('v') ? 'v' : 'base');
      if (list.every((x) => x.ok) && !ok) r.checks.push(chk('向きと、時刻0の動きが合う', false));
      r.ok = ok;
      if (ok) r.checks.forEach((x) => { x.ok = true; });
      return r;
    },
    /* 定常波：右へ進む波と左へ進む波 */
    E3(f1, f2) {
      const a = waveChecks(f1, WM.GOAL), b = waveChecks(f2, Object.assign({ dir: -1 }, WM.GOAL));
      const g = (w) => w.c.A.ok && w.c.T.ok && w.c.L.ok;
      return out([chk('y₁ が右へ進む', a.c.dir.ok), chk('y₂ が左へ進む', b.c.dir.ok), chk('どちらも振幅2 m・周期3 s・波長10 m', g(a) && g(b))],
        !a.c.dir.ok || !g(a) ? 'y₁：' + a.msg : 'y₂：' + b.msg);
    },
  };

  /* x の入れ方を4つに分ける。 o…sin の外、i…かっこの中／a…足し引き、m…掛け算など */
  function xCell(row, f) {
    const { isObj, isOpen } = WM.expr; let inside = false, outside = false;
    (function walk(r, depth) {
      const st = [];
      r.forEach((n) => {
        if (isObj(n)) (n.k === 'frac' ? [n.n, n.d] : [n.c]).forEach((q) => walk(q, depth + st.filter(Boolean).length));
        else if (isOpen(n)) st.push(n !== '(');
        else if (n === ')') st.pop();
        else if (n === 'x') { if (depth + st.filter(Boolean).length) inside = true; else outside = true; }
      });
    })(row, 0);
    const m = measure(f);
    const ts = lin(0, 3, 13);
    if (inside === outside || !ts.some((t) => Math.abs(f(2, t) - f(2, 0)) > 1e-6)) return '';   // t が消えた式は数えない
    if (inside) return m.travel ? 'ia' : 'im';
    const d = [2, 5, 9].map((x) => ts.map((t) => f(x, t) - f(0.5, t)));     // 足し算なら、場所による差が時刻によらない
    return d.every((q) => Math.max(...q) - Math.min(...q) < 1e-6) ? 'oa' : 'om';
  }

  WM.judge = { J, wave, osc, measure, readAt, seam, xCell, same, num };
  if (typeof module !== 'undefined') module.exports = WM;
})(typeof window !== 'undefined' ? window : globalThis);
