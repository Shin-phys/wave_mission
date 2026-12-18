/* 画面の進行 */
(function (root) {
  'use strict';
  const WM = root.WM, C = WM.COLORS;
  const { toRow, toText, compile } = WM.expr;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /* 文章：$数式$ と **強調** を表示に変える */
  function rich(s) {
    const p = el('span');
    s.split(/(\$[^$]+\$)/).forEach((part) => {
      if (/^\$.+\$$/.test(part)) p.appendChild(WM.mathEl(part.slice(1, -1)));
      else p.appendChild(document.createTextNode(part));
    });
    // 強調は数式をまたぐことがあるので、要素をまとめてから包む
    const out = el('span'); let box = out;
    [...p.childNodes].forEach((n) => {
      if (n.nodeType !== 3) { box.appendChild(n); return; }
      n.textContent.split('**').forEach((t, i) => {
        if (i) { if (box === out) { box = el('strong'); out.appendChild(box); } else box = out; }
        if (t) box.appendChild(document.createTextNode(t));
      });
    });
    return out;
  }

  /* ---------- 保存 ---------- */
  const KEY = 'wave_mission_v1';
  const fresh = () => ({ cur: null, cleared: {}, stars: {}, forms: {} });
  const store = { normal: fresh(), hard: fresh(), zukan: [] };
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) { ['normal', 'hard'].forEach((m) => Object.assign(store[m], d[m])); store.zukan = d.zukan || []; } } catch (e) { /* 保存できない環境でも動かす */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 同上 */ } };
  const unlock = /[?&]unlock\b/.test(location.search);                // 授業準備用：全ミッションを開く

  /* ---------- 状態 ---------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { mode: 'normal', m: null, stage: 0, t: 0, play: false, slow: false, probe: null, beads: false, goal: false, over: false, panel: null, fails: 0, hint: 0, mini: 0, tries: 0, trace: null, checks: {}, lit: null, vars: {}, clock: 0, passed: false };
  let fields = [], active = null, pad = null, seen = {};
  const P = () => store[S.mode];
  const list = () => WM.missionList(S.mode);
  const main = () => list().filter((m) => m.ch < 5);
  const side = () => WM.side(S.m, S.mode);
  const stg = () => side().stages[S.stage];
  const minis = () => (S.m.mini || []).filter((q) => !q.only || q.only === S.mode[0]);
  const open = (m) => {
    if (unlock || P().cleared[m.id]) return true;
    if (m.ch === 5) return !!P().cleared.M15;
    const a = main(), i = a.indexOf(m);
    return i === 0 || a.slice(0, i).every((q) => P().cleared[q.id]);
  };

  /* ---------- 式 ---------- */
  const env = () => {
    const v = Object.assign({}, S.vars);
    if (S.m && S.m.letters) { v.v = v['λ'] / v.T; v.f = 1 / v.T; }
    return v;
  };
  function bind(row) {
    const c = compile(row);
    return { c, fn: c.fn ? (x, t) => c.fn(Object.assign({ x, t }, env())) : null };
  }
  const formFn = {};
  const form = (s) => formFn[s] || (formFn[s] = (() => { const c = compile(toRow(s)); return (x, t) => c.fn({ x, t }); })());
  const goalF = form(WM.GOAL_FORM), m5F = form(WM.M5_FORM);
  let now = { c: compile([]), fn: null }, now2 = null;
  function read() {
    now = fields[0] ? bind(fields[0].row) : now;
    now2 = S.m && S.m.special === 'sum' && fields[1] ? bind(fields[1].row) : null;
    const used = new Set([...now.c.vars, ...(now2 ? now2.c.vars : [])]); used.delete('x'); used.delete('t');
    if (S.m && S.m.letters) ['v', 'f'].forEach((k) => used.delete(k));
    used.forEach((k) => { if (!(k in S.vars)) S.vars[k] = 1; });
    drawVars([...used]);
  }
  function loopL() {
    if (S.m.loopField && fields[1]) { const b = bind(fields[1].row); const v = b.c.kind === 'value' && b.fn && !b.c.vars.size ? b.fn(0, 0) : NaN; return v >= 0.5 && v <= 60 ? v : 10; }
    if (S.m.letters) return now.c.vars.has('T') ? S.vars.T : 3;
    if (S.m.read) return S.m.read[minis()[S.hold ? S.mini - 1 : Math.min(S.mini, minis().length - 1)].r].L;
    return stg().L || S.m.L || 3;
  }

  /* ---------- 入力欄 ---------- */
  function buildFields() {
    const host = $('fields'); host.replaceChildren(); fields = [];
    const st = stg(), quiet = S.m.kind === 'draw' || S.m.kind === 'quiz';
    $('dock').classList.toggle('quiet', quiet); $('keys').hidden = quiet;
    const add = (label, row, o) => {
      const r = el('div', 'field' + (o && o.cls ? ' ' + o.cls : '')); if (label) r.appendChild(el('label', '', label));
      const h = el('div'); r.appendChild(h); if (o && o.after) r.appendChild(o.after); host.appendChild(r);
      const f = new WM.Field(h, { onfocus: (q) => { q.wake = $('keys').hidden; focus(q); }, onchange: () => { read(); hideFeed(); } });
      f.set(row); fields.push(f); return f;
    };
    let tpl = st.tpl;
    if (tpl && tpl.startsWith('prev:')) { const [, id, alt] = tpl.split(':'); tpl = null; add('', P().forms[id] || toRow(alt)); }
    const val = el('output', 'val'); val.id = 'val';
    if (tpl !== null) add(S.m.special === 'sum' ? 'y₁' : '', tpl === 'keep' ? S.keep : toRow(tpl), { after: val });
    if (st.tpl2) add('y₂', toRow(st.tpl2));
    if (S.m.loopField) add('くり返す時間　0 〜', toRow('10'), { cls: 'small', after: el('span', 'unit', 's') });
    if (!quiet && side().stages[S.stage].tpl) {
      const b = el('button', 'chip reset', '戻す'); b.type = 'button'; b.title = '最初の式に戻す'; b.setAttribute('aria-label', '最初の式に戻す');
      b.onclick = () => { buildFields(); hideFeed(); }; host.lastChild.appendChild(b);
    }
    if (!quiet) {                                                        // キーをしまうと、問いとグラフを広く見られる
      const k = el('button', 'chip fold', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v11H3zM6.5 8.5h0M10 8.5h0M14 8.5h0M17.5 8.5h0M8 12.5h8M9 19l3 3 3-3"/></svg>');
      k.type = 'button'; k.setAttribute('aria-label', 'キーをしまう・出す'); k.onclick = () => { $('keys').hidden = !$('keys').hidden; }; host.firstChild.appendChild(k);
    }
    if (quiet) fields.forEach((f) => f.activate(false)); else focus(st.tpl2 ? fields[1] : fields[0]);
    read();
  }
  function focus(f) { if ($('dock').classList.contains('quiet')) return; active = f; $('keys').hidden = false; fields.forEach((q) => q.activate(q === f)); }
  function act(a) {
    if (!active || S.m.kind === 'draw' || S.m.kind === 'quiz') return;
    if (a === '!check') return check();
    const f = { '!back': 'back', '!clear': 'clear', '!left': 'left', '!right': 'right' }[a];
    if (f) active[f](); else if (a === '!up' || a === '!down') active.vertical(a === '!down'); else active.insert(a);
  }

  function drawVars(used) {
    const host = $('vars'), k = used.join();
    const extra = S.m && S.m.letters && (now.c.vars.has('v') || now.c.vars.has('f'));
    if (host.dataset.k === k + extra) return;
    host.dataset.k = k + extra; host.replaceChildren();
    const R = { A: [0.5, 3], T: [1, 6], 'λ': [2, 12] };
    used.forEach((v) => {
      const r = R[v] || [-5, 5], l = el('label', 'var'), n = el('b', '', esc(v)), i = el('input'), o = el('output');
      Object.assign(i, { type: 'range', min: r[0], max: r[1], step: 0.1, value: S.vars[v] }); o.textContent = S.vars[v];
      i.oninput = () => { S.vars[v] = +i.value; o.textContent = (+i.value).toFixed(1); };
      l.append(n, i, o); host.appendChild(l);
    });
    if (extra) host.appendChild(el('p', 'note', 'v は λ/T、f は 1/T として計算する。'));
  }

  /* ---------- 判定 ---------- */
  function feed(kind, nodes) { const f = $('feed'); f.hidden = false; f.className = 'feed ' + kind; const x = el('button', 'feed-x', '×'); x.type = 'button'; x.setAttribute('aria-label', '閉じる'); x.onclick = hideFeed; f.replaceChildren(x, ...nodes); }
  function hideFeed() { $('feed').hidden = true; }
  const checksEl = (cs) => { const u = el('ul', 'checks'); cs.forEach((c) => u.appendChild(el('li', c.ok ? 'ok' : '', `<i aria-label="${c.ok ? '合格' : 'まだ'}">${c.ok ? '✓' : ''}</i>${esc(c.label)}`))); return u; };

  function check() {
    if (now.c.kind === 'empty') return feed('tip', [el('p', '', '式を入力してから押そう。')]);
    if (now.c.kind === 'error') return feed('tip', [el('p', '', esc(now.c.err))]);
    const st = stg();
    if (st.judge2) {
      if (!now2 || !now2.fn) return feed('tip', [el('p', '', 'y₂ の式も完成させよう。')]);
      return settle(st.judge2(now.fn, now2.fn));
    }
    const ctx = { L: loopL() };
    if (S.m.loopField) {
      const b = bind(fields[1].row);
      if (!(b.c.kind === 'value' && b.fn)) return feed('tip', [el('p', '', 'くり返す時間に、数を入れよう。')]);
      ctx.L = b.fn(0, 0); ctx.changedL = Math.abs(ctx.L - 10) > 0.01 && WM.judge.same(now.fn, form(WM.M1_FORM), 1, 6);
    }
    if (S.m.zukan && now.c.kind === 'graph') {
      const n = WM.judge.oddName(now.fn), tx = toText(fields[0].row);
      if (n && !store.zukan.some((z) => z.tx === tx)) { store.zukan.push({ n, tx, row: WM.expr.clone(fields[0].row), v: env() }); save(); S.odd = n; } else S.odd = null;
    }
    if (now.c.kind === 'value' && st.judge !== WM.judge.J.M1a && st.judge !== WM.judge.J.M1b) return feed('tip', [el('p', '', '先頭に「y =」を付けて、グラフにしよう。')]);
    return settle(st.judge(now.fn, now.c, ctx));
  }
  function settle(r) {
    const p = P(), id = S.m.id;
    if (!r.ok) {
      S.fails++;
      const a = [checksEl(r.checks)];
      if (S.mode === 'normal' && r.msg) a.push(el('p', '', esc(r.msg)));
      if (S.odd) { a.push(el('p', 'odd', `「${S.odd}」を、へんな波図鑑に記録した。`)); S.odd = null; }
      feed('no', a); renderHints(); return;
    }
    if (S.m.star && r.variant) { const s = (p.stars[id] = p.stars[id] || []); if (!s.includes(r.variant)) s.push(r.variant); }
    if (!S.m.final || !p.forms[id] || r.variant !== 'v') p.forms[id] = WM.expr.unbox(fields[0].row);
    save();
    if (S.stage < side().stages.length - 1 && !r.goal) {
      // 先の段階まで満たしていれば、まとめて進む
      const next = side().stages[S.stage + 1], keep = WM.expr.clone(fields[0].row);
      if (['M10', 'M15'].includes(S.m.id) && next.judge(now.fn, now.c, {}).ok) { S.stage++; return settle(next.judge(now.fn, now.c, {})); }
      S.stage++; S.fails = 0; S.hint = 0;
      S.keep = keep; renderMission();
      if (next.tpl !== 'keep') buildFields();
      feed('ok', [el('p', '', `✓ ${next.pass ? esc(next.pass) : '合格。'}次へ進もう。`)]);
      return;
    }
    S.passed = true;
    if (minis().some((q, i) => q.need && i >= S.mini)) {
      hideFeed(); $('keys').hidden = true; renderMission(); $('mission').scrollTop = 0; return;
    }
    hideFeed(); done(r);
  }

  function done(r) {
    const p = P(), first = !p.cleared[S.m.id];
    p.cleared[S.m.id] = true;
    if (r && r.goal) { p.cleared.M12 = true; p.forms.M12 = p.forms.M10; }
    save(); renderBar(); renderMission();
    const s = $('sheet'); s.replaceChildren();
    const h = el('h2', '', S.m.goal || (r && r.goal) ? 'ゴール達成' : first ? 'クリア' : '正解'); s.appendChild(h);
    if (p.forms[S.m.id] && !S.m.kind) { const b = el('div', 'made'); b.appendChild(WM.mathEl(p.forms[S.m.id])); s.appendChild(b); }
    if (S.m.goal || (r && r.goal)) { const cv = el('canvas', 'sheet-cv'); cv.id = 'sheetCv'; s.appendChild(cv); }
    if (S.m.pair) {
      const t = el('div', 'pair');
      [['x が入っていない', WM.M1_FORM, 'どの x でも、y は同じ値。だから水平な線。'], ['x が入っている', p.forms.M10, '場所によって、y の値が違う。だから波の形。']].forEach(([a, f, b]) => {
        const c = el('div', '', `<b>${a}</b>`); c.appendChild(WM.mathEl(f)); c.appendChild(el('p', '', b)); t.appendChild(c);
      });
      s.appendChild(t);
    }
    S.m.clear.forEach((c) => { const q = el('p'); q.appendChild(rich(c)); s.appendChild(q); });
    if (r && r.goal) { WM.MISSIONS.find((m) => m.id === 'M12').clear.slice(1, 2).forEach((c) => { const q = el('p'); q.appendChild(rich(c)); s.appendChild(q); }); }
    if (S.m.final) {
      s.appendChild(el('h3', '', 'どれも同じ波を表す'));
      const u = el('div', 'forms'); ['y=Asin({2πt|T}-{2πx|λ})', 'y=Asin(2π({t|T}-{x|λ}))', 'y=Asin({2π(t-{x|v})|T})'].forEach((f) => u.appendChild(WM.mathEl(f))); s.appendChild(u);
      s.appendChild(el('p', 'note', '最後の形では v = λ/T。'));
      s.appendChild(el('h3', '', '式が育った道のり'));
      const o = el('ol', 'grow'); main().forEach((m) => { if (p.forms[m.id] && !m.kind && m.id !== 'M9') { const li = el('li'); li.appendChild(WM.mathEl(p.forms[m.id])); o.appendChild(li); } }); s.appendChild(o);
    }
    if (S.m.star) {
      const n = (p.stars[S.m.id] || []).length, all = S.m.star.need.every((k) => (p.stars[S.m.id] || []).includes(k));
      s.appendChild(el('p', 'star' + (all ? ' got' : ''), `${all ? '★' : '☆'} ${esc(S.m.star.text)}${all ? '' : `（いま${n}つ）`}`));
    }
    const a = el('div', 'acts'), nx = nextOf();
    const b1 = el('button', 'btn', nx ? `次へ　${nx.title}` : '最初の画面へ'), b2 = el('button', 'btn sub', S.m.kind ? '閉じる' : 'もう少し式を変えてみる');
    b1.onclick = () => { s.close(); if (nx) start(nx); else goHome(); }; b2.onclick = () => s.close();
    a.append(b1, b2); s.appendChild(a); s.showModal(); s.scrollTop = 0; b1.focus({ preventScroll: true });
  }
  function nextOf() {
    const a = list(), i = a.indexOf(S.m);
    for (let j = i + 1; j < a.length; j++) if (!P().cleared[a[j].id]) return a[j];
    return a.find((m) => m.ch < 5 && !P().cleared[m.id]) || (i < a.length - 1 ? a[i + 1] : null);
  }

  /* ---------- ミッションの表示 ---------- */
  function start(m) {
    Object.assign(S, { m, stage: 0, t: 0, fails: 0, hint: 0, mini: 0, tries: 0, trace: null, checks: {}, lit: null, passed: false, odd: null, slow: false, probe: null, hold: false, keep: null });
    S.vars = { A: 2, T: 3, 'λ': 4 };
    S.play = !(m.pause || calm);
    S.beads = m.beads || (m.beadsDefault && m.beadsDefault === S.mode[0]) || false;
    S.goal = false; S.panel = m.panel || null;
    P().cur = m.id; save();
    hideFeed(); buildFields(); renderBar(); renderMission(); renderTools();
    pad.letters(!!m.letters); foldKeys(); $('mission').scrollTop = 0;
  }
  /* 先に答える小問があるあいだは、キーをしまっておく。式をタップすれば出る */
  function foldKeys() { if (S.m.kind !== 'draw' && S.m.kind !== 'quiz') $('keys').hidden = !!minis()[S.mini] && !minis()[S.mini].need; }
  function renderBar() {
    const a = main(), i = a.indexOf(S.m);
    $('barMode').textContent = S.mode === 'normal' ? 'ノーマル' : 'ハード';
    $('barName').textContent = S.m.title;
    const tr = $('track'); tr.replaceChildren();
    a.forEach((m, j) => tr.appendChild(el('i', (P().cleared[m.id] ? 'done' : '') + (j === i ? ' here' : '') + (j && m.ch !== a[j - 1].ch ? ' gap' : ''))));
    tr.setAttribute('aria-label', `${a.length}問中 ${a.filter((m) => P().cleared[m.id]).length}問クリア`);
  }
  function renderMission() {
    const h = $('mission'), st = stg(), a = main(), i = a.indexOf(S.m); h.replaceChildren();
    const n = side().stages.length;
    h.appendChild(el('p', 'where', `${i >= 0 ? `ミッション${i + 1}／${a.length}　` : ''}${WM.CHAPTERS[S.m.ch]}${n > 1 ? `　（${S.stage + 1}／${n}）` : ''}`));
    const q = minis()[S.mini], gate = q && (q.need ? S.m.kind === 'quiz' || S.passed : true);
    const ask = el('h2', 'ask'); ask.appendChild(rich(st.ask));
    h.appendChild(ask);
    if (S.m.kind === 'draw') renderDraw(h);
    else if (S.hold) {
      const b = el('button', 'btn small', q ? '次の式へ' : 'まとめへ');
      b.onclick = () => { S.hold = false; if (q) { view(); renderMission(); } else { S.hold = true; done(null); } };
      h.append(el('p', 'nudge', '3つとも正解。グラフで、周期、波長、速さを確かめよう。'), b);
    } else if (gate) { if (S.passed && S.m.kind !== 'quiz') h.appendChild(el('p', 'nudge pass', '✓ 式は合格。次の問いにも答えよう。')); h.appendChild(miniEl(q)); }
    renderHints();
    if (P().cleared[S.m.id]) {
      const r = el('div', 'again'), b = el('button', 'btn small', '次へ'), nx = nextOf();
      b.onclick = () => (nx ? start(nx) : goHome()); const c = el('button', 'link', '説明をもう一度見る'); c.onclick = () => done(null);
      r.append(b, c); h.appendChild(r);
    }
  }
  function miniEl(q) {
    const b = el('div', 'mini'), t = el('p'); t.appendChild(rich(q.q)); b.appendChild(t);
    const r = el('div', 'opts'), msg = el('p', 'nudge'); msg.hidden = true;
    q.a.forEach((s, k) => {
      const o = el('button', 'opt', esc(s)); o.type = 'button';
      o.onclick = () => {
        if (k !== q.c) { o.classList.add('miss'); o.disabled = true; msg.hidden = false; msg.replaceChildren(rich(q.no)); if (q.view === 'goal') { S.lit = [4, 5]; S.slow = true; S.play = true; renderTools(); } return; }
        [...r.children].forEach((z) => { z.disabled = true; }); o.classList.add('hit'); msg.hidden = true;
        setTimeout(() => {
          S.mini++; S.lit = null; S.slow = false;
          if (S.m.read && (!minis()[S.mini] || minis()[S.mini].r !== q.r)) { S.hold = true; S.t = 0; S.play = !calm; renderTools(); renderMission(); return; }
          view(); renderTools(); finishMini();
        }, 550);
      };
      r.appendChild(o);
    });
    b.append(r, msg); return b;
  }
  function view() {                                                    // 小問ごとの見せ方
    const q = minis()[S.mini]; if (!q) return;
    if (q.view) { S.beads = true; if (q.view === 'goal') S.goal = true; }
    if (S.m.read) { fields[0].set(toRow(S.m.read[q.r].f)); fields[0].activate(false); read(); }
  }
  function finishMini() {
    const left = minis().length - S.mini;
    if (S.m.kind === 'quiz' && !left) { renderMission(); return done(null); }
    if (S.m.kind === 'draw') { renderMission(); return drawDone(); }
    if (S.passed && !minis().some((q, i) => q.need && i >= S.mini)) { hideFeed(); return done({ ok: true }); }
    renderMission(); foldKeys(); $('mission').scrollTop = 0;
  }
  function renderDraw(h) {
    if (S.trace === null) {
      const b = el('button', 'btn small', 'かけた。答え合わせをする'); b.onclick = () => { S.trace = 0; S.t = 0; S.play = true; S.panel = 'yt'; renderMission(); renderTools(); };
      h.appendChild(b); return;
    }
    h.appendChild(el('p', 'nudge', '線の高さをペンが追って、y-t図をかいていく。自分の図と見比べて、合っていたら印を付けよう。'));
    const r = el('div', 'selfs');
    S.m.selfcheck.forEach((s, k) => { const l = el('label', 'check', `<input type="checkbox"> ${esc(s)}`), i = l.firstChild; i.checked = !!S.checks[k]; i.onchange = () => { S.checks[k] = i.checked; drawDone(); }; r.appendChild(l); });
    h.appendChild(r);
    const again = el('button', 'link', 'もう一度かくところを見る'); again.onclick = () => { S.trace = 0; S.t = 0; S.play = true; renderTools(); }; h.appendChild(again);
    const q = minis()[S.mini]; if (q) h.appendChild(miniEl(q));
  }
  function drawDone() { if (S.m.selfcheck.every((_, k) => S.checks[k]) && S.mini >= minis().length && !$('sheet').open) done(null); }

  function renderHints() {
    const h = $('mission'); const old = h.querySelector('.hints'); if (old) old.remove();
    const hs = stg().hints; if (!hs || !hs.length) return;
    const b = el('div', 'hints');
    hs.slice(0, S.hint).forEach((s) => { const p = el('p'); p.appendChild(rich(s)); b.appendChild(p); });
    if (S.hint < hs.length) {
      const wait = S.mode === 'hard' ? 5 - S.fails : 0;
      const k = el('button', 'link', wait > 0 ? `ヒント（あと${wait}回ためすと開く）` : hs.length > 1 ? `ヒントを見る（${S.hint + 1}／${hs.length}）` : 'ヒントを見る');
      k.disabled = wait > 0; k.onclick = () => { S.hint++; renderHints(); }; b.appendChild(k);
    }
    const ag = h.querySelector('.again'); h.insertBefore(b, ag);
  }

  const ICON = { play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3.5v13l10.5-6.5z"/></svg>', stop: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z"/></svg>' };
  function renderTools() {
    $('play').innerHTML = S.play ? ICON.stop : ICON.play; $('play').setAttribute('aria-label', S.play ? '止める' : '再生');
    const press = (id, on) => $(id).setAttribute('aria-pressed', on);
    press('slow', S.slow); press('beads', S.beads); press('ytBtn', S.panel === 'yt'); press('ringBtn', S.panel === 'ring');
    const n = S.m.id === 'M1' || S.m.id === 'M2';
    $('beads').hidden = S.m.ch < 2 || S.m.special === 'one'; $('ytBtn').hidden = n; $('ringBtn').hidden = S.m.ch < 3 || S.m.special === 'sum';
    $('goalBody').hidden = !S.goal; $('goalBtn').setAttribute('aria-expanded', S.goal); $('goalWord').textContent = S.goal ? 'ゴールを閉じる' : 'ゴールを見る';
    $('overRow').hidden = S.mode !== 'normal'; $('over').checked = S.over;
    $('panel').hidden = !S.panel; $('panel').className = 'panel ' + (S.panel || ''); $('views').className = 'views ' + (S.panel ? 'with-' + S.panel : '');
  }

  /* ---------- 描画 ---------- */
  let view1 = null;
  function paint() {
    const L = loopL(), t = S.t, m = S.m, f = now.fn && now.c.kind === 'graph' ? now.fn : null;
    const curves = [];
    let probeF = null, note = '';
    if (m.special === 'one') {
      const o = f || m5F;
      curves.push({ f: (x) => (x === 1 ? o(1, t) : m5F(x, t)), color: C.mine, thread: false, beadColor: (x) => (x === 1 ? C.mine : x === 0 ? C.ink : C.ref) });
    } else if (m.special === 'sum') {
      const a = f, b = now2 && now2.fn && now2.c.kind === 'graph' ? now2.fn : null;
      if (a) curves.push({ f: (x) => a(x, t), color: C.ref, width: 2 }); if (b) curves.push({ f: (x) => b(x, t), color: C.ref, width: 2, dash: [6, 4] });
      if (a && b) { curves.push({ f: (x) => a(x, t) + b(x, t), color: C.mine, width: 4 }); probeF = (x) => a(x, t) + b(x, t); }
    } else {
      if (S.over && S.mode === 'normal') curves.push({ f: (x) => goalF(x, t), color: C.goal, width: 3, dash: [7, 5], beads: false });
      if (f) { curves.push({ f: (x) => f(x, t), color: C.mine, width: 3.5 }); probeF = (x) => f(x, t); }
      else if (now.c.kind === 'value') note = 'グラフはまだない。値だけが変わる。';
      else if (m.ref) { const r = form(m.ref); curves.push({ f: (x) => r(x, t), color: C.ref, width: 2.5 }); }
    }
    if (m.read && !S.hold) { curves.length = 0; probeF = null; note = '3つ答えると、波が動き出す。'; }   // 読み終えるまで波は見せない
    view1 = WM.graph.wave($('graph'), { curves, beads: S.beads, lit: S.lit, probe: S.probe, probeF, note });

    if (S.goal) {
      const gt = L === 3 ? t : S.clock % 3;
      WM.graph.wave($('goalCv'), { curves: [{ f: (x) => goalF(x, gt), color: C.goal, width: 3 }], beads: S.beads, lit: S.lit, small: true, ymax: 2.7 });
    }
    const val = $('val');
    if (val) { const s = now.c.kind === 'value' && now.fn && !now.c.vars.has('x') ? '= ' + now.fn(0, t).toFixed(2).replace('-', '−') : now.c.kind === 'value' && now.c.vars.has('x') ? 'x の値が決まらない' : ''; if (val.textContent !== s) val.textContent = s; }

    if (S.panel === 'ring') {
      const r = f || (m.ref && now.c.kind !== 'value' ? form(m.ref) : null); WM.graph.ring($('panelCv'), r ? (x) => r(x, t) : null, f ? C.mine : C.ref); $('panelCap').textContent = '画面の左端と右端をつないだ輪';
    } else if (S.panel === 'yt') {
      const p = S.probe === null ? 0 : S.probe, cs = [], mod = (u) => ((u % L) + L) % L;
      if (m.kind === 'draw') {
        $('panelCap').textContent = '線の高さ y と時刻 t';
        WM.graph.time($('panelCv'), { curves: f ? [{ f: (u) => f(0, u), color: C.mine, smooth: true }] : [], tmax: 10, upto: Math.max(0.01, S.trace || 0) });
      } else if (m.special === 'one') {
        cs.push({ f: (u) => m5F(0, u), color: C.ink, smooth: true, width: 2 }); let gap = null;
        if (f) { cs.push({ f: (u) => f(1, u), color: C.mine, smooth: true }); const r = WM.judge.readAt(f, 1, 3); if (r.clean) gap = [0.75, 0.75 + r.delay, 2.35, Math.abs(r.delay) < 0.005 ? 'ずれ 0 s' : `${Math.abs(r.delay).toFixed(2)} s${r.delay > 0 ? '遅れ' : '早い'}`]; }
        $('panelCap').textContent = '原点の玉（黒）と、x = 1 m の玉（青）の動き';
        WM.graph.time($('panelCv'), { curves: cs, tmax: 6, t, gap, ymax: 2.8 });
      } else {
        const g = m.special === 'sum' ? (f && now2 && now2.fn ? (u) => f(p, u) + now2.fn(p, u) : null) : f ? (u) => f(p, u) : null;
        if (m.compare) cs.push({ f: (u) => form(m.compare)(0, mod(u)), color: C.ref, width: 2, smooth: true });
        else if (f && now.c.vars.has('x') && p > 0.04 && m.special !== 'sum') cs.push({ f: (u) => f(0, mod(u)), color: C.ref, width: 2 });
        if (g) cs.push({ f: (u) => g(mod(u)), color: C.mine });
        $('panelCap').textContent = now.c.vars.has('x') ? `x = ${p.toFixed(1)} m の動き（グラフをなぞると場所が変わる）` : `${+L.toFixed(2)} sのくり返しを2回ぶん。点線がつなぎ目`;
        WM.graph.time($('panelCv'), { curves: cs, tmax: 2 * L, t, joint: L, ymax: m.special === 'sum' ? 4.4 : m.ch >= 4 ? 3.4 : 2.6 });
      }
    }
    const sc = $('sheetCv'); if (sc && $('sheet').open) WM.graph.wave(sc, { curves: [{ f: (x) => goalF(x, S.clock % 3), color: C.goal, width: 7 }, { f: (x) => (P().forms.M12 ? bindOnce(P().forms.M12) : goalF)(x, S.clock % 3), color: C.mine, width: 2.5 }], small: true, ymax: 2.7 });
  }
  let onceK = null, onceF = null;
  function bindOnce(row) { if (onceK !== row) { onceK = row; const c = compile(row); onceF = c.fn ? (x, t) => c.fn({ x, t }) : goalF; } return onceF; }

  let last = 0;
  function tick(ms) {
    const dt = Math.min(0.1, (ms - last) / 1000 || 0); last = ms; S.clock += dt;
    if (!$('home').hidden) {
      const ht = calm ? 0.4 : S.clock % 3;
      WM.graph.wave($('heroWave'), { curves: [{ f: (x) => goalF(x, ht), color: C.goal, width: 4 }], small: true, ymax: 2.8 });
    } else if (S.m) {
      const L = loopL(), k = S.slow ? 0.25 : 1;
      if (S.m.kind === 'draw' && S.trace !== null && S.trace < 10 && S.play) { S.trace = Math.min(10, S.trace + dt * 1.6); S.t = S.trace; if (S.trace >= 10) { S.play = false; renderTools(); } }
      else if (S.play) { S.t += dt * k; if (S.t >= L) S.t = S.t % L; }
      if (S.t > L) S.t = L;
      const r = $('t'); r.max = L; if (document.activeElement !== r || S.play) r.value = S.t;
      $('tOut').textContent = `t = ${S.t.toFixed(2)} s`;
      paint();
    }
    requestAnimationFrame(tick);
  }

  /* ---------- メニュー・はじめの画面 ---------- */
  function menu() {
    const d = $('menu'); d.replaceChildren(); d.appendChild(el('h2', '', 'ミッション一覧'));
    let ch = 0, ul = null;
    list().forEach((m) => {
      if (m.ch !== ch) { ch = m.ch; d.appendChild(el('h3', '', WM.CHAPTERS[ch])); ul = el('ul', 'mlist'); d.appendChild(ul); }
      const li = el('li'), b = el('button', 'mitem' + (m === S.m ? ' here' : '')), c = P().cleared[m.id], s = m.star && m.star.need.every((k) => (P().stars[m.id] || []).includes(k));
      b.innerHTML = `<i>${c ? '✓' : ''}</i><span>${esc(m.title)}</span>${s ? '<em aria-label="別解も発見">★</em>' : ''}`; b.disabled = !open(m);
      b.onclick = () => { d.close(); start(m); }; li.appendChild(b); ul.appendChild(li);
    });
    if (store.zukan.length) {
      d.appendChild(el('h3', '', 'へんな波図鑑')); const z = el('div', 'zukan');
      store.zukan.forEach((q) => { const c = el('figure'), cv = el('canvas'); c.append(cv); const k = el('figcaption', '', esc(q.n)); k.appendChild(WM.mathEl(q.row)); c.appendChild(k); z.appendChild(c); q.cv = cv; });
      d.appendChild(z);
      setTimeout(() => store.zukan.forEach((q) => { const c = compile(q.row), cv = q.cv; delete q.cv; WM.graph.wave(cv, { curves: [{ f: (x) => c.fn(Object.assign({ x, t: 2 }, q.v)), color: C.mine, width: 2 }], small: true }); }), 60);
    }
    const a = el('div', 'acts');
    const o = S.mode === 'normal' ? 'hard' : 'normal', twin = WM.missionList(o).find((m) => m.id === S.m.id) || WM.missionList(o).find((m) => m.id === 'M10');
    const b1 = el('button', 'btn sub', `${o === 'normal' ? 'ノーマル' : 'ハード'}に替える`);
    b1.onclick = () => {
      const from = P(); S.mode = o;                                   // 同じ場所から続けられるように、手前までを済みにする
      main().some((m) => { if (m === twin) return true; if (from.cleared[m.id] || m.only) P().cleared[m.id] = true; if (!P().forms[m.id] && from.forms[m.id]) P().forms[m.id] = from.forms[m.id]; return false; });
      save(); d.close(); start(twin);
    };
    const b2 = el('button', 'btn sub', 'はじめの画面へ'); b2.onclick = () => { d.close(); goHome(); };
    const b3 = el('button', 'link', 'このモードの記録を消して、最初から');
    b3.onclick = () => { if (b3.dataset.sure) { store[S.mode] = fresh(); save(); d.close(); start(main()[0]); } else { b3.dataset.sure = 1; b3.textContent = 'もう一度押すと、記録を消す'; } };
    const b0 = el('button', 'btn', '閉じる'); b0.onclick = () => d.close();
    a.append(b0, b1, b2, b3); d.appendChild(a); d.showModal(); d.scrollTop = 0;
  }
  function goHome() {
    $('home').hidden = false; $('app').hidden = true;
    document.querySelectorAll('.mode').forEach((b) => {
      const p = store[b.dataset.mode], a = WM.missionList(b.dataset.mode).filter((m) => m.ch < 5), n = a.filter((m) => p.cleared[m.id]).length;
      b.querySelector('i').textContent = p.cur ? `続きから（${a.length}問中${n}問クリア）` : `全${a.length}問`;
    });
  }
  function enter(mode) {
    S.mode = mode; $('home').hidden = true; $('app').hidden = false;
    const c = P().cur && list().find((m) => m.id === P().cur);
    const m = c && !P().cleared[c.id] ? c : main().find((q) => !P().cleared[q.id]) || c || main()[0];
    start(m);
  }

  /* ---------- 準備 ---------- */
  pad = WM.keypad($('keys'), act);
  WM.keyboard(act, () => !$('app').hidden && !$('sheet').open && !$('menu').open);
  document.querySelectorAll('.mode').forEach((b) => { b.onclick = () => enter(b.dataset.mode); });
  $('menuBtn').onclick = menu;
  $('play').onclick = () => { S.play = !S.play; renderTools(); };
  $('slow').onclick = () => { S.slow = !S.slow; renderTools(); };
  $('beads').onclick = () => { S.beads = !S.beads; renderTools(); };
  $('ytBtn').onclick = () => { S.panel = S.panel === 'yt' ? null : 'yt'; renderTools(); };
  $('ringBtn').onclick = () => { S.panel = S.panel === 'ring' ? null : 'ring'; renderTools(); };
  $('goalBtn').onclick = () => { S.goal = !S.goal; renderTools(); };
  $('over').onchange = (e) => { S.over = e.target.checked; };
  $('t').oninput = (e) => { S.play = false; S.t = +e.target.value; renderTools(); };
  const g = $('graph');
  const trace = (e) => { if (view1 && (e.buttons || e.type === 'pointerdown')) S.probe = Math.round(view1.toX(e.clientX - g.getBoundingClientRect().left) * 10) / 10; };
  g.addEventListener('pointerdown', (e) => { try { g.setPointerCapture(e.pointerId); } catch (x) { /* 合成イベント */ } trace(e); }); g.addEventListener('pointermove', trace);
  g.addEventListener('dblclick', () => { S.probe = null; });
  ['sheet', 'menu'].forEach((id) => $(id).addEventListener('click', (e) => { if (e.target === $(id)) $(id).close(); }));
  goHome(); requestAnimationFrame(tick);
  WM.debug = { S, store, fields: () => fields, start: (id) => start(WM.MISSIONS.find((m) => m.id === id)) };
})(window);
