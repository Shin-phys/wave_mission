/* グラフの描画（キャンバス） */
(function (root) {
  'use strict';
  const WM = root.WM;
  const C = { paper: '#fbfdfe', grid: '#d5e5ed', axis: '#5c7282', ink: '#16283a', mine: '#2340a8', goal: '#d97f00', ref: '#9fb0bb', t: '#b3175a', x: '#00766a' };
  const FONT = '"BIZ UDPGothic","Hiragino Sans","Noto Sans JP",sans-serif';
  const MATH = '"STIX Two Text","Cambria Math","Times New Roman",serif';
  WM.COLORS = C;

  function fit(cv) {
    const r = Math.min(window.devicePixelRatio || 1, 3), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = C.paper; g.fillRect(0, 0, w, h);
    return { g, w, h };
  }
  function path(g, f, a, b, X, Y, n) {
    g.beginPath(); let pen = false;
    for (let i = 0; i <= n; i++) {
      const u = a + (b - a) * i / n, v = f(u);
      if (!isFinite(v)) { pen = false; continue; }
      const y = Math.max(-1e4, Math.min(1e4, Y(v)));
      if (pen) g.lineTo(X(u), y); else g.moveTo(X(u), y); pen = true;
    }
    g.stroke();
  }
  const label = (g, s, x, y, o) => { o = o || {}; g.font = `${o.i ? 'italic ' : ''}${o.b ? '700 ' : ''}${o.s || 11}px ${o.m ? MATH : FONT}`; g.fillStyle = o.c || C.axis; g.textAlign = o.a || 'center'; g.textBaseline = o.v || 'middle'; g.fillText(s, x, y); };

  /* y-x グラフ。o: { curves:[{f,color,width,dash}], beads, t, probe, small, ymax } */
  function wave(cv, o) {
    const { g, w, h } = fit(cv), ym = o.ymax || 4.4, W = WM.W;
    const l = o.small ? 12 : 26, r = 14, X = (x) => l + (w - l - r) * x / W, Y = (y) => h / 2 - y / ym * (h / 2 - 4);
    const step = o.small ? 2 : 1;
    g.lineWidth = 1; g.strokeStyle = C.grid; g.beginPath();
    for (let x = 0; x <= W; x++) { const p = Math.round(X(x)) + 0.5; g.moveTo(p, 0); g.lineTo(p, h); }
    for (let y = -4; y <= 4; y += step) { const p = Math.round(Y(y)) + 0.5; g.moveTo(l, p); g.lineTo(w - r, p); }
    g.stroke();
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(X(0) + 0.5, 0); g.lineTo(X(0) + 0.5, h); g.moveTo(X(0), Math.round(Y(0)) + 0.5); g.lineTo(w - 4, Math.round(Y(0)) + 0.5); g.stroke();
    if (!o.small) {
      for (let x = 2; x <= W; x += 2) label(g, String(x), X(x), Y(0) + 10);
      [-4, -2, 2, 4].forEach((y) => label(g, String(y).replace('-', '−'), l - 4, Math.max(8, Math.min(h - 8, Y(y))), { a: 'right' }));
      label(g, 'x〔m〕', w - 4, Y(0) + 24, { a: 'right', c: C.x, b: 1 }); label(g, 'y〔m〕', X(0) + 5, 9, { a: 'left', b: 1 });
    }
    (o.curves || []).forEach((c) => {
      g.strokeStyle = c.color; g.fillStyle = c.color; g.lineWidth = c.width || 3; g.lineJoin = 'round'; g.setLineDash(c.dash || []);
      if (o.beads && c.beads !== false) {
        g.globalAlpha = 0.25; g.lineWidth = 1.5; if (c.thread !== false) path(g, c.f, 0, W, X, Y, 200); g.globalAlpha = 1; g.setLineDash([]);
        for (let x = 0; x <= W; x++) {
          const v = c.f(x); if (!isFinite(v)) continue;
          const on = !o.lit || o.lit.includes(x);
          g.globalAlpha = on ? 1 : 0.22; g.fillStyle = c.beadColor ? c.beadColor(x) : c.color;
          g.beginPath(); g.arc(X(x), Y(v), (o.small ? 4.5 : 6.5) * (o.lit && on ? 1.25 : 1), 0, 7); g.fill();
        }
        g.globalAlpha = 1;
      } else path(g, c.f, 0, W, X, Y, 400);
      g.setLineDash([]);
    });
    if (o.probe !== undefined && o.probe !== null && o.probeF) {
      const x = o.probe, v = o.probeF(x);
      g.strokeStyle = C.x; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(x), 4); g.lineTo(X(x), h - 4); g.stroke(); g.setLineDash([]);
      if (isFinite(v)) {
        g.fillStyle = C.x; g.beginPath(); g.arc(X(x), Y(v), 5, 0, 7); g.fill();
        const s = `x = ${x.toFixed(1)}   y = ${v.toFixed(2).replace('-', '−')}`;
        g.font = `700 13px ${FONT}`; const tw = g.measureText(s).width + 14, bx = Math.max(l, Math.min(w - r - tw, X(x) - tw / 2)), by = Y(v) > h / 2 ? 6 : h - 30;
        g.fillStyle = C.ink; g.fillRect(bx, by, tw, 24); label(g, s, bx + tw / 2, by + 12.5, { c: '#fff', s: 13, b: 1 });
      }
    }
    if (o.note) { label(g, o.note, (X(0) + X(W)) / 2, h * 0.28, { s: 14, c: C.axis }); }
    return { toX: (px) => Math.max(0, Math.min(W, (px - l) / (w - l - r) * W)) };
  }

  /* y-t図。o: { curves:[{f,color,width,dash}], tmax, t, joint, upto, gap:[t1,t2,y,text] } */
  function time(cv, o) {
    const { g, w, h } = fit(cv), ym = o.ymax || 2.6, l = 26, r = 12, X = (t) => l + (w - l - r) * t / o.tmax, Y = (y) => (h - 14) / 2 - y / ym * ((h - 14) / 2 - 4);
    const step = o.tmax > 24 ? 5 : o.tmax > 13 ? 2 : 1;
    g.strokeStyle = C.grid; g.lineWidth = 1; g.beginPath();
    for (let t = 0; t <= o.tmax + 1e-6; t += step) { const p = Math.round(X(t)) + 0.5; g.moveTo(p, 0); g.lineTo(p, h - 14); }
    for (let y = -2; y <= 2; y++) { const p = Math.round(Y(y)) + 0.5; g.moveTo(l, p); g.lineTo(w - r, p); }
    g.stroke();
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(X(0) + 0.5, 0); g.lineTo(X(0) + 0.5, h - 14); g.moveTo(X(0), Math.round(Y(0)) + 0.5); g.lineTo(w - 2, Math.round(Y(0)) + 0.5); g.stroke();
    for (let t = step; t <= o.tmax + 1e-6; t += step) if (X(t) < w - 46) label(g, String(+t.toFixed(1)), X(t), h - 7);
    label(g, 't〔s〕', w - 2, h - 7, { a: 'right', c: C.t, b: 1 }); label(g, 'y', 10, 10, { b: 1, i: 1, m: 1, s: 14 });
    [-2, 2].forEach((y) => label(g, String(y).replace('-', '−'), l - 4, Y(y), { a: 'right' }));
    if (o.joint) { g.strokeStyle = C.t; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(o.joint), 0); g.lineTo(X(o.joint), h - 14); g.stroke(); g.setLineDash([]); }
    (o.curves || []).forEach((c) => {
      g.strokeStyle = c.color; g.lineWidth = c.width || 2.5; g.setLineDash(c.dash || []);
      const end = Math.min(o.tmax, o.upto === undefined || c.full ? o.tmax : o.upto);
      if (o.joint && !c.smooth) { path(g, (t) => c.f(t), 0, Math.min(end, o.joint - 1e-6), X, Y, 300); if (end > o.joint) { const j = o.joint; g.beginPath(); g.moveTo(X(j), Y(c.f(j - 1e-9))); g.lineTo(X(j), Y(c.f(j))); g.stroke(); path(g, (t) => c.f(t), j, end, X, Y, 300); } }
      else path(g, c.f, 0, end, X, Y, 500);
      g.setLineDash([]);
      if (o.upto !== undefined && !c.full) { g.fillStyle = c.color; g.beginPath(); g.arc(X(end), Y(c.f(end - 1e-9)), 5, 0, 7); g.fill(); }
    });
    if (o.t !== undefined) { g.strokeStyle = C.t; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(o.t), 0); g.lineTo(X(o.t), h - 14); g.stroke(); }
    if (o.gap) {
      const [a, b, y, s] = o.gap;
      g.strokeStyle = C.ink; g.fillStyle = C.ink; g.lineWidth = 1.5; const p = X(a), q = X(b), yy = Y(y), d = Math.sign(q - p) || 1;
      g.beginPath(); g.moveTo(p, yy); g.lineTo(q, yy); g.moveTo(q - 5 * d, yy - 4); g.lineTo(q, yy); g.lineTo(q - 5 * d, yy + 4); g.stroke();
      label(g, s, Math.max(p, q) + 5, yy, { a: 'left', b: 1, c: C.ink, s: 12 });
    }
  }

  /* y-t図を横に拡大して見せる。上の帯は全体で、枠がいま見ている範囲。o: { f, from, span, tmax } */
  const STRIP = 34, ZL = 26, ZR = 12;
  function zoom(cv, o) {
    const { g, w, h } = fit(cv), top = STRIP + 6, bot = h - 16, mid = (top + bot) / 2, pw = w - ZL - ZR;
    const A = (t) => ZL + pw * t / o.tmax, B = (y) => STRIP / 2 - y * (STRIP / 2 - 4);
    g.strokeStyle = C.ref; g.lineWidth = 1; g.beginPath(); g.moveTo(A(0), B(0)); g.lineTo(A(o.tmax), B(0)); g.stroke();
    g.strokeStyle = C.mine; g.lineWidth = 1.5; path(g, o.f, 0, o.tmax, A, B, 300);
    g.fillStyle = 'rgba(22,40,58,.12)'; g.fillRect(A(0), 0, A(o.from) - A(0), STRIP); g.fillRect(A(o.from + o.span), 0, A(o.tmax) - A(o.from + o.span), STRIP);
    g.strokeStyle = C.ink; g.lineWidth = 2; g.strokeRect(A(o.from), 1, A(o.from + o.span) - A(o.from), STRIP - 2);

    const X = (t) => ZL + pw * (t - o.from) / o.span, Y = (y) => mid - y / 1.25 * (bot - top) / 2, px = pw / o.span / 10;      // px：0.1 s の幅
    const step = [1, 2, 5, 10].find((n) => n * px >= 30) || 10, end = o.from + o.span;
    g.save(); g.beginPath(); g.rect(ZL, top, pw, h - top); g.clip();
    for (let i = Math.ceil(o.from * 10 - 1e-6); i <= end * 10 + 1e-6; i++) {
      if (i % 10 && px < 6) continue;
      const p = Math.round(X(i / 10)) + 0.5;
      g.strokeStyle = i % 10 ? C.grid : C.ref; g.lineWidth = 1; g.beginPath(); g.moveTo(p, top); g.lineTo(p, bot); g.stroke();
      g.strokeStyle = C.axis; g.beginPath(); g.moveTo(p, Y(0) - 4); g.lineTo(p, Y(0) + 4); g.stroke();
    }
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(ZL, Math.round(Y(0)) + 0.5); g.lineTo(w, Math.round(Y(0)) + 0.5); g.stroke();
    g.strokeStyle = C.mine; g.lineWidth = 3; path(g, o.f, Math.max(0, o.from), Math.min(o.tmax, end), X, Y, 400);
    g.restore();
    for (let i = Math.ceil(o.from * 10 - 1e-6); i <= end * 10 + 1e-6; i++) {
      if (i % step || X(i / 10) > w - 44) continue;
      label(g, step < 10 ? (i / 10).toFixed(1) : String(i / 10), X(i / 10), h - 8, { b: i % 10 === 0, c: i % 10 ? C.axis : C.ink });
    }
    label(g, 't〔s〕', w - 2, h - 8, { a: 'right', c: C.t, b: 1 });
    [-1, 0, 1].forEach((y) => label(g, String(y).replace('-', '−'), ZL - 5, Y(y), { a: 'right' }));
    return { perSec: pw / o.span, strip: STRIP, toT: (x) => (x - ZL) / pw * o.tmax };
  }

  /* つなぎ目の拡大。縦も横も mag 倍にして、終わり（左）と始まり（右）の跳びを見せる。o: { f, L, mag }  f は 0〜L の1回ぶん */
  function seam(cv, o) {
    const { g, w, h } = fit(cv), L = o.L, top = STRIP + 6, bot = h - 16, pw = w - ZL - ZR, span = 2 * L / o.mag, from = L - span / 2;
    const a = o.f(L), b = o.f(0); let amp = 1; for (let i = 0; i <= 60; i++) amp = Math.max(amp, Math.abs(o.f(L * i / 60)) || 0);
    const half = Math.max(1.25 * amp / o.mag, Math.abs(a - b) * 0.75), yc = (a + b) / 2 * (1 - 1 / o.mag);      // 跳びが大きいときは、両端が入る倍率で止める
    const two = (X, Y, t0, t1) => { path(g, o.f, Math.max(0, t0), L, X, Y, 200); path(g, (t) => o.f(t - L), L, Math.min(2 * L, t1), X, Y, 200); };
    const A = (t) => ZL + pw * t / (2 * L), B = (y) => STRIP / 2 - y / amp * (STRIP / 2 - 4);
    g.strokeStyle = C.mine; g.lineWidth = 1.5; two(A, B, 0, 2 * L);
    g.fillStyle = 'rgba(22,40,58,.12)'; g.fillRect(A(0), 0, A(from) - A(0), STRIP); g.fillRect(A(from + span), 0, A(2 * L) - A(from + span), STRIP);
    g.strokeStyle = C.ink; g.lineWidth = 2; g.strokeRect(A(from), 1, A(from + span) - A(from), STRIP - 2);

    const X = (t) => ZL + pw * (t - from) / span, Y = (y) => (top + bot) / 2 - (y - yc) / half * (bot - top) / 2;
    const nice = (min) => [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].find((n) => n >= min) || 20, dp = (s) => (s < 0.1 ? 2 : s < 1 ? 1 : 0);
    const st = nice(span * 38 / pw), sy = nice(2 * half * 30 / (bot - top));
    g.save(); g.beginPath(); g.rect(ZL, top, pw, bot - top); g.clip(); g.strokeStyle = C.grid; g.lineWidth = 1; g.beginPath();
    const ticks = []; for (let t = Math.floor((L - st * 0.3) / st) * st; t >= from; t -= st) ticks.push([t, t]);
    for (let t = 0; t <= span / 2; t += st) ticks.push([L + t, t]);
    ticks.forEach(([p]) => { g.moveTo(X(p), top); g.lineTo(X(p), bot); });
    const ys = []; for (let y = Math.ceil((yc - half) / sy) * sy; y <= yc + half; y += sy) ys.push(y);
    ys.forEach((y) => { g.moveTo(ZL, Y(y)); g.lineTo(w, Y(y)); }); g.stroke();
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(ZL, Y(0)); g.lineTo(w, Y(0)); g.stroke();
    g.strokeStyle = C.t; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(L), top); g.lineTo(X(L), bot); g.stroke(); g.setLineDash([]);
    g.strokeStyle = C.mine; g.lineWidth = 3; two(X, Y, from, from + span);
    g.beginPath(); g.moveTo(X(L), Y(a)); g.lineTo(X(L), Y(b)); g.stroke();
    [a, b].forEach((y) => { g.fillStyle = C.mine; g.beginPath(); g.arc(X(L), Y(y), 4, 0, 7); g.fill(); });
    g.restore();
    ticks.forEach(([p, t]) => { if (X(p) < w - 44 && X(p) > ZL - 2) label(g, (+t.toFixed(dp(st)) || 0).toFixed(t ? dp(st) : 0), X(p), h - 8, { b: !t, c: t ? C.axis : C.t }); });
    label(g, 't〔s〕', w - 2, h - 8, { a: 'right', c: C.t, b: 1 });
    ys.forEach((y) => { if (Y(y) > top + 5 && Y(y) < bot - 4) label(g, (Math.abs(y) < sy / 10 ? '0' : y.toFixed(dp(sy))).replace('-', '−'), ZL - 3, Y(y), { a: 'right', s: 10 }); });
  }

  /* 輪の表示：画面の両端をつないで丸める */
  function ring(cv, f, color) {
    const { g, w, h } = fit(cv), cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2, r0 = R * 0.66, k = R * 0.13;
    const P = (x, y) => { const a = -Math.PI / 2 + 2 * Math.PI * x / WM.W, r = r0 + k * y; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    g.strokeStyle = C.grid; g.lineWidth = 1; [-2, 0, 2].forEach((y) => { g.beginPath(); g.arc(cx, cy, r0 + k * y, 0, 7); g.stroke(); });
    g.strokeStyle = C.x; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(...P(0, -2.6)); g.lineTo(...P(0, 2.6)); g.stroke(); g.setLineDash([]);
    label(g, 'つなぎ目', cx, cy - r0 + 2.2 * k + 18, { c: C.x, b: 1 }); label(g, 'x = 0 と 10', cx, cy - r0 + 2.2 * k + 32, { c: C.x });
    if (!f) return;
    g.strokeStyle = color; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i <= 400; i++) { const x = WM.W * i / 400, y = Math.max(-4, Math.min(4, f(x))); if (!isFinite(y)) return; const p = P(x, y); if (i) g.lineTo(...p); else g.moveTo(...p); }
    g.stroke();
    g.fillStyle = color; [0, WM.W].forEach((x) => { const p = P(x, Math.max(-4, Math.min(4, f(x)))); g.beginPath(); g.arc(p[0], p[1], 4.5, 0, 7); g.fill(); });
  }

  WM.graph = { wave, time, zoom, seam, ring };
})(window);
