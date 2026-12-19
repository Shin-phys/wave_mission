/* 実行: node tests/judge.test.js */
const WM = require('../js/expr.js');
require('../js/judge.js');
const { toRow, toText, compile } = WM.expr;
const { J, wave, xCell } = WM.judge;

let bad = 0, n = 0;
const C = (s) => compile(toRow(s));
const F = (c, env) => (x, t) => c.fn(Object.assign({ x, t }, env));
function run(name, src, ctx) {
  const c = C(src);
  if (!c.fn) return { ok: false, msg: c.err, checks: [] };
  return J[name](F(c), c, ctx || {});
}
function is(label, got, want) { n++; if (got !== want) { bad++; console.log('NG', label, '→', got, '（期待', want, '）'); } }
function ok(name, src, ctx, variant) {
  const r = run(name, src, ctx); is(`${name} ${src}`, r.ok, true);
  if (variant) is(`${name} ${src} variant`, r.variant, variant);
}
function ng(name, src, re, ctx) {
  const r = run(name, src, ctx); is(`${name} ${src}`, r.ok, false);
  n++; if (!re.test(r.msg)) { bad++; console.log('NG', name, src, 'の言葉:', r.msg); }
}

/* 式の読み取り */
is('分数', C('y={2π|4}').fn({}), Math.PI / 2);
is('かけ算の省略', C('y=2π(t-{x|2})').fn({ x: 2, t: 3 }), 4 * Math.PI);
is('閉じ忘れ', C('y=sin(t').fn({ t: 0 }), 0);
is('符号つきの枠', C('y=(t[-{x|2}])').fn({ t: 3, x: 2 }), 2);
is('枠は先に計算', C('y=[1+1]t').fn({ t: 3 }), 6);
is('引く負の数', C('y=3*-2').fn({}), -6);
is('空の枠', C('y=[]t').kind, 'error');
is('y=なし', C('sin(t)').kind, 'value');
is('左が y でない', C('x=t').kind, 'error');
is('文字', toText(toRow('y=2sin({2πt|3}-{2πx|10})')), 'y = 2 sin(2πt/3 − 2πx/10)');

is('枠を外す', toText(WM.expr.unbox(toRow('y=[1+1]t'))), 'y = (1 + 1)t');
is('枠を外す', toText(WM.expr.unbox(toRow('y=t[-{x|2}]'))), 'y = t − x/2');

/* 正解 */
ok('M1a', 'sin(t)'); ok('M1b', 'y=sin(t)');
ok('M3time', 'y=sin(t)', { L: 2 * Math.PI }); ok('M3time', 'y=sin(t)', { L: 6.28 }); ng('M3time', 'y=sin({2πt|10})', /式を変えずに/, { L: 10 }); ng('M3time', 'y=sin(t)', /0.02 m/, { L: 6.3 });
ok('M3', 'y=sin({2πt|10})', { L: 10 }); ok('M3', 'y=sin(πt)', { L: 10 });
ok('M4', 'y=sin({2πt|3})'); ok('M4', 'y=sin({2π|3}t)'); ok('M4', 'y=sin({2*3.14*t|3})');
ok('M5', 'y=2sin({2πt|3})');
ok('M6', 'y=2sin({2πt|3}+{π|2})', {}, 'sin'); ok('M6', 'y=2cos({2πt|3})', {}, 'cos');
ok('M7', 'y=2sin({2πt|3}+{π|6})', {}, 'up'); ok('M7', 'y=2sin({2πt|3}+{5π|6})', {}, 'down');
ok('delay', 'y=2sin({2π(t-0.5)|3})'); ok('delay', 'y=2sin({2πt|3}-{π|3})');
ok('right', 'y=2sin({2π(t-{x|2})|3})'); ok('right', 'y=2sin({2πt|3}-{2πx|6})');
ng('right', 'y=2sin({2πt|3}-{2πx|10})', /0\.3 s遅れて/); is('M8 ゴール', run('M8', 'y=2sin({2πt|3}-{2πx|10})').goal, true);
ok('left', 'y=2sin({2π(t+{x|2})|3})');
ok('goal', 'y=2sin({2πt|3}-{2πx|10})'); ok('goal', 'y=2sin({2π(t-0.3x)|3})');
ok('len4', 'y=2sin({2πt|3}-{2πx|4})');
is('M14', J.order(F(C('y=3sin({2πt|5}-{2πx|4})')), { A: 3, T: 5, L: 4 }).ok, true);

/* 誤答と返す言葉 */
ng('M1a', 'y=sin(t)', /付けずに/); ng('M1b', 'sin(t)', /先頭/);
ng('M3', 'y=sin({πt|10})', /跳ね返った/, { L: 10 }); ng('M3', 'y=sin(t)', /約0.54 m/, { L: 10 }); ng('M3', 'y=sin(t)', /6秒では/, { L: 6 });
ng('M3', 'y=sin(t)', /あと少し.*0\.08 m/, { L: 6.2 }); ng('M3', 'y=sin(t)', /あと少し.*0\.02 m/, { L: 6.3 }); ng('M3', 'y=sin(0.63t)', /あと少し/, { L: 10 }); ok('M3', 'y=sin(0.628t)', { L: 10 }); ok('M3', 'y=sin({3.14t|5})', { L: 10 });
ng('M4', 'y=sin({3πt|2})', /約1.33 s/); ng('M4', 'y=sin({4πt|3})', /2往復/); ng('M4', 'y=sin({360t|3})', /ラジアン/);
ng('M5', 'y=sin({2πt|3})', /1 m/);
ng('M6', 'y=2sin({2πt|3})', /0 m から/); ng('M6', 'y=2sin({2πt|3})+2', /中心/);
ng('delay', 'y=2sin({2πt|3})-0.5', /0.5 m下/); ng('delay', 'y=2sin({2πt|3}-0.5)', /約0.24 s/); ng('delay', 'y=2sin({2π(t+0.5)|3})', /早く/); ng('delay', 'y=2sin({2πt|3})', /同時/);
ng('right', 'y=2sin({2π(t-2x)|3})', /2 s遅れて/); ng('right', 'y=2sin({2π({x|2}-t)|3})', /原点/); ng('right', 'y=2sin({2π(t+{x|2})|3})', /左へ/);
ng('right', 'y=2sin(tx)', /形が変わ/); ng('right', 'y=2sin({2πt|3})', /水平/); ng('right', 'y=2sin(x)', /止まって/);
ng('left', 'y=2sin({2π(t-{x|2})|3})', /右へ/);
ng('goal', 'y=2sin({2πt|3}-{πx|10})', /20 mで1回/); ng('goal', 'y=2sin({2πt|3}-{4πx|10})', /5 mで1回/); ng('goal', 'y=2sin({2πt|3}-{2πx|6})', /6 m/);
is('M12 片方だけ✓', run('goal', 'y=2sin({2πt|3}-{4πx|10})').checks.map((c) => c.ok).join(), 'true,false');
is('M12 ✓なし', run('goal', 'y=2sin({2πt|3}-{2πx|6})').checks.map((c) => c.ok).join(), 'true,false');
ng('len4', 'y=2sin({2πt|3}-8πx)', /0.25 m/);

/* 文字式 */
const g = (e) => wave({ A: e.A, T: e.T, L: e['λ'] });
const L = (s, ls) => J.letters(C(s), ls || ['A', 'T', 'λ'], g);
is('一般式', L('y=Asin({2πt|T}-{2πx|λ})').ok, true);
is('くくった形', L('y=Asin(2π({t|T}-{x|λ}))').ok, true);
is('v の形', L('y=Asin({2π(t-{x|v})|T})').variant, 'v'); is('v の形', L('y=Asin({2π(t-{x|v})|T})').ok, true);
is('f の形', L('y=Asin(2πf(t-{x|v}))').ok, true);
is('段階1', L('y=2sin({2πt|3}-{2πx|λ})', ['λ']).ok, true); is('段階1は段階2を通らない', L('y=2sin({2πt|3}-{2πx|λ})', ['T', 'λ']).ok, false);
is('T と λ が逆', /T を変えたら、波長/.test(L('y=Asin({2πt|λ}-{2πx|T})').msg), true);
is('A なし', /A を変えても/.test(L('y=2sin({2πt|T}-{2πx|λ})').msg), true);
is('向きが逆', L('y=Asin({2πx|λ}-{2πt|T})').ok, false);

/* 定常波・図鑑 */
const f = (s) => F(C(s));
is('E3', J.E3(f('y=2sin({2πt|3}-{2πx|10})'), f('y=2sin({2πt|3}+{2πx|10})')).ok, true);
is('E3 同じ向き', J.E3(f('y=2sin({2πt|3}-{2πx|10})'), f('y=2sin({2πt|3}-{2πx|10})')).ok, false);
/* x の入れ方の4分類と、M8 の判定 */
WM.TRIES = { oa: { msg: 'ななめ' }, om: { msg: 'ゆれ幅' }, ia: { msg: '' }, im: { msg: '形が変わり続け' } };
const cell = (q) => { const r = toRow(q); return xCell(r, F(compile(r))); };
[['y=x+2sin({2πt|3})', 'oa'], ['y=2sin({2πt|3})-x', 'oa'], ['y=x2sin({2πt|3})', 'om'], ['y=2xsin({2πt|3})', 'om'], ['y={2sin({2πt|3})|x}', 'om'],
  ['y=2sin(x+{2πt|3})', 'ia'], ['y=2sin({2πt|3}-x)', 'ia'], ['y=2sin({2πt-x|3})', 'ia'], ['y=2sin({2πx+t|3})', 'ia'], ['y=2sin(x{2πt|3})', 'im'], ['y=2sin({2πt|x+3})', 'im'],
  ['y=2sin({2πx|3})', ''], ['y=xsin(t-x)', ''], ['y=2sin({2πt|3})', '']].forEach(([q, w]) => is('分類 ' + q, cell(q), w));
const m8 = (q, want) => { const r = toRow(q), c = compile(r); return J.M8(F(c), c, { want, cell: xCell(r, F(c)) }); };
is('M8 左', m8('y=2sin({2πt|3}+x)', 0).ok, true); is('M8 左の向き', m8('y=2sin({2πt|3}+x)', 0).dir, -1); is('M8 右', m8('y=2sin({2πt|3}-x)', 1).ok, true); is('M8 ゆっくり', m8('y=2sin({2πx+t|3})', 0).ok, true);
is('M8 逆', m8('y=2sin({2πt|3}+x)', 1).ok, false); is('M8 逆の言葉', m8('y=2sin({2πt|3}+x)', 1).msg, '左へ進んでいる。');
is('M8 外', /ななめ/.test(m8('y=x+2sin({2πt|3})', 0).msg), true); is('M8 掛ける', /形が変わり/.test(m8('y=2sin(x{2πt|3})', 0).msg), true); is('M8 止まる', /止まって/.test(m8('y=2sin({2πx|3})', 0).msg), true); is('M8 なし', /水平/.test(m8('y=2sin({2πt|3})', 0).msg), true);

/* 2πでくくった形（問い13） */
const fc = (q) => { const r = toRow(q), c = compile(r); return J.factor(F(c), c, { row: r }); };
[['y=2sin(2π({[t]|[3]}-{[x]|[6]}))', true], ['y=2sin(2π({t|3}-{x|6}))', true], ['y=2sin({2π(t-{x|2})|3})', /まだ2π/], ['y=2sin({2πt|3}-{2πx|6})', /まだ2π/], ['y=2sin(2π({t|3}-{x|2}))', /x\/2 ÷ 3/], ['y=2sin(2π({t|3}-{x|5}))', /x\/2 ÷ 3/], ['y=2sin(2π({2πt|3}-{x|6}))', /2πt ÷ 3/], ['y=2sin(2π({x|6}-{t|3}))', /2πt ÷ 3/], ['y=2sin(2π({t|3}-{0.5x|3}))', /簡単な分数/], ['y=2sin(2π({t|3}-{{x|2}|3}))', /簡単な分数/]]
  .forEach(([q, w]) => { const r = fc(q); is('くくる ' + q, w === true ? r.ok : !r.ok && w.test(r.msg), true); });
ok('goal', 'y=2sin(2π({t|3}-{x|10}))'); ok('len4', 'y=2sin(2π({t|3}-{x|4}))'); ng('goal', 'y=2sin(2π({t|3}-{x|6}))', /6 mで1回/); ng('goal', 'y=2sin(2π({t|3}+{x|10}))', /./); is('M14 周期違い', run('goal', 'y=2sin(2π({t|4}-{x|10}))').checks.map((c) => c.ok).join(), 'false,false');
ok('M3one', 'y=sin({2πt|10})', { L: 10 }); ok('M3one', 'y=sin(0.628t)', { L: 10 }); ng('M3one', 'y=sin(2πt)', /10往復/, { L: 10 }); ng('M3one', 'y=sin(πt)', /5往復/, { L: 10 }); ng('M3one', 'y=sin({πt|10})', /跳ね返った/, { L: 10 }); ng('M3one', 'y=sin(t)', /0.54 m/, { L: 10 });
is('M3 2πt は片方だけ✓', run('M3one', 'y=sin(2πt)', { L: 10 }).checks.map((c) => c.ok).join(), 'true,false');

console.log(bad ? `${n}件中 ${bad}件 失敗` : `${n}件すべて成功`);
process.exit(bad ? 1 : 0);
