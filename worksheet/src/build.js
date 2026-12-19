/* 生徒用と教員用のワークシートを、この1ファイルから作る。
 * python3 figs.py && node build.js   （npm の docx が必要） */
const fs = require('fs');
const D = require('docx');
const FONT = { ascii: 'BIZ UDPゴシック', hAnsi: 'BIZ UDPゴシック', eastAsia: 'BIZ UDPゴシック', cs: 'BIZ UDPゴシック' };
const cm = (v) => Math.round(v * 567);
const R = (s) => new D.MathRun(s), FR = (a, b) => new D.MathFraction({ numerator: a.map(R), denominator: b.map(R) });
const none = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, NB = { top: none, bottom: none, left: none, right: none };

function build(teacher) {
  const T = (s, o) => new D.TextRun(Object.assign({ text: s }, o));
  const A = (s) => new D.TextRun({ text: teacher ? s : '', style: 'Kaitou' });
  const P = (c, o) => new D.Paragraph(Object.assign({ children: c, spacing: { before: 0, after: 40, line: 260, lineRule: D.LineRuleType.AUTO } }, o));
  const H = (s) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: [T(s)] });
  const img = (n, w, h) => new D.ImageRun({ type: 'png', data: fs.readFileSync(`${__dirname}/fig_${n}${teacher ? '_ans' : ''}.png`), transformation: { width: w * 37.8, height: h * 37.8 }, altText: { title: 'y-t図の軸', description: 'y-t図をかくための軸', name: n } });
  const cell = (c, w, o) => new D.TableCell(Object.assign({ children: c, width: { size: cm(w), type: D.WidthType.DXA }, borders: NB, margins: { top: 0, bottom: 0, left: 40, right: 40 } }, o));
  const rule = { style: D.BorderStyle.SINGLE, size: 4, color: '8FA3B0' };
  const lines = (n) => new D.Table({ width: { size: cm(17), type: D.WidthType.DXA }, columnWidths: [cm(17)], borders: { top: none, left: none, right: none, bottom: rule, insideHorizontal: rule, insideVertical: none }, rows: Array.from({ length: n }, () => new D.TableRow({ height: { value: cm(0.85), rule: D.HeightRule.EXACT }, children: [cell([P([T('')])], 17, { borders: { top: none, left: none, right: none, bottom: rule } })] })) });
  const row = (cells, ws, h) => new D.Table({ width: { size: cm(17), type: D.WidthType.DXA }, columnWidths: ws.map(cm), borders: Object.assign({ insideHorizontal: none, insideVertical: none }, NB), rows: [new D.TableRow(Object.assign({ children: cells }, h ? { height: { value: cm(h), rule: D.HeightRule.ATLEAST } } : {}))] });
  const box = { style: D.BorderStyle.SINGLE, size: 6, color: '16283A' };
  const why = teacher
    ? [P([A('原点の振動が、x = 1 m には遅れて届くから。')]), P([A('かっこの中で x を引くと、右の玉ほど振動が遅れる。原点の山が右の玉へ順に届いていくので、波は右へ進む。')])]
    : [lines(3)];
  return new D.Document({
    creator: '波の式ミッション', title: '波の式ミッション ワークシート',
    styles: {
      default: {
        document: { run: { font: FONT, size: 21 } },
        heading1: { run: { font: FONT, size: 30, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 60 }, keepNext: true } },
        heading2: { run: { font: FONT, size: 22, bold: true, color: '000000' }, paragraph: { spacing: { before: 140, after: 40 }, keepNext: true } },
      },
      characterStyles: [{ id: 'Kaitou', name: '解答', basedOn: 'DefaultParagraphFont', run: { color: 'D00000', font: FONT } }],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: cm(1.6), bottom: cm(1.4), left: cm(2), right: cm(2) } } },
      children: [
        new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [T('波動　波の式ミッション'), ...(teacher ? [new D.TextRun({ text: '　教員用', style: 'Kaitou' })] : [])] }),
        P([T('　　年　　組　　番　氏名　　　　　　　　　　　　　')], { alignment: D.AlignmentType.RIGHT }),
        H('① 線の動きを y-t図にかく（ミッション「y-t図をかく」）'),
        new D.Paragraph({ spacing: { before: 0, after: 40, line: 240, lineRule: D.LineRuleType.AUTO }, children: [new D.Math({ children: [R('y='), new D.MathFunction({ name: [R('sin')], children: [R('t')] })] }), T(' の線の高さを、t = 0 から10 sまでかこう。0になる点、山、谷に印を付けてから、曲線でつなぐ。')] }),
        P([img('a', 17, 5.6)]),
        P([T('図から読んだ1往復の時間（周期）　約'), teacher ? A(' 6 ') : T('　　　　'), T('s　　　アプリで拡大して読んだ値　'), teacher ? A(' 6.2〜6.3 ') : T('　　　　　'), T('s')]),
        H('② 出発点を変えた動きを、先に予想してかく（「最高点から出発」「最高点の半分から出発」）'),
        P([T('振幅2 m、周期3 sの動きをかいてから、アプリで式を作ろう。')]),
        row([
          cell([P([T('時刻0に、最高点から')]), P([img('b', 8.3, 5.2)])], 8.5),
          cell([P([T('時刻0に、最高点の半分から（2通りある）')]), P([img('c', 8.3, 5.2)])], 8.5),
        ], [8.5, 8.5]),
        H('③ 式で x を引いた波は、なぜ右へ進むのだろう（ミッション「原点の振動が届く」のあとに）'),
        P([T('原点と x = 1 m の玉の動きを比べて、自分の言葉で書こう。')]),
        ...why,
        H('④ たどり着いた波の式'),
        row([
          cell([new D.Paragraph({ spacing: { before: 60, after: 0, line: 240, lineRule: D.LineRuleType.AUTO }, children: teacher
            ? [new D.Math({ children: [R('y=A'), new D.MathFunction({ name: [R('sin')], children: [R('2π'), new D.MathRoundBrackets({ children: [FR(['t'], ['T']), R('−'), FR(['x'], ['λ'])] })] })] })]
            : [new D.Math({ children: [R('y=')] })] })], 9.5, { verticalAlign: D.VerticalAlign.CENTER }),
          cell([P([T('メモ', { size: 18 })])], 7.5, { borders: { top: box, bottom: box, left: box, right: box } }),
        ], [9.5, 7.5], 3.6),
      ],
    }],
  });
}
/* 数式の文字に、Word の数式フォントを付ける。教員用の④は「解答」スタイルの色にする */
async function finish(buf, teacher) {
  const z = await require('jszip').loadAsync(buf), name = 'word/document.xml';
  let x = await z.file(name).async('string'), n = 0;
  const font = (style) => `<w:rPr>${style ? '<w:rStyle w:val="Kaitou"/>' : ''}<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>`;
  x = x.replace(/<m:oMath>.*?<\/m:oMath>/gs, (m) => { n++; return m.replace(/<m:r><m:t>/g, `<m:r>${font(teacher && n === 2)}<m:t>`); });
  z.file(name, x);
  const out = new (require('jszip'))();                        // フォルダの項目を入れずに詰め直す
  for (const f of Object.values(z.files)) if (!f.dir) out.file(f.name, await f.async('nodebuffer'), { createFolders: false });
  return out.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
(async () => {
  for (const [t, n] of [[false, '波の式ワークシート_生徒用'], [true, '波の式ワークシート_教員用']]) fs.writeFileSync(`${__dirname}/../${n}.docx`, await finish(await D.Packer.toBuffer(build(t)), t));
})();
