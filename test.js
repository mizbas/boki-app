// 実行: /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc test.js
load('data/accounts.js'); load('data/journal.js'); load('data/lessons.js'); load('data/closing.js'); load('data/books.js'); load('engine.js');
let bad = 0, cnt = 0; const ok = (c, m) => { cnt++; if (!c) { bad++; print('NG ' + m); } };
const tot = x => x.reduce((t, y) => t + y[1], 0);
const ids = new Set();
for (const q of B.journals) {
  ok(!ids.has(q.id), 'id重複 ' + q.id); ids.add(q.id);
  ok(q.ex && B.topics[q.topic], '項目不足 ' + q.id); ok(['', 'old', 'new'].includes(q.era), '範囲 ' + q.id);
  ok(tot(q.dr) === tot(q.cr) && tot(q.dr) > 0, '貸借不一致 ' + q.id);
  for (const [a] of [...q.dr, ...q.cr]) { ok(B.groupOf[a], '科目なし ' + q.id + ' ' + a); ok(!B.eraOnly[a] || B.eraOnly[a] === q.era, '範囲外の科目 ' + q.id + ' ' + a); }
  ok(!/[\d,]{4,}円|(^|[^¥\d,.])\d{1,3},\d{3}(?!株)/.test(q.text + q.ex), '¥なし金額 ' + q.id);
  for (const era of ['old', 'new']) if (B.inEra(q, era)) for (let s = 1; s < 30; s++) {
    const v = B.issue(q.id, era, s);
    ok(v.opts.length >= 6 && new Set(v.opts).size === v.opts.length, '選択肢の数 ' + q.id + ' ' + v.opts.length);
    for (const [a] of [...v.dr, ...v.cr]) ok(v.opts.includes(a), '正解が選択肢にない ' + q.id);
    ok(B.gradeJournal(v, v.dr.slice().reverse(), v.cr), '採点 ' + q.id);
    ok(!B.gradeJournal(v, v.cr, v.dr), '左右逆を正解にした ' + q.id);
    { const up = x => x.map(([a, n]) => [a, n + 1]); ok(!B.gradeJournal(v, v.dr, []) && !B.gradeJournal(v, [], v.cr) && !B.gradeJournal(v, v.dr, up(v.cr)) && !B.gradeJournal(v, up(v.dr), v.cr), '誤答を正解にした ' + q.id); }
  }
}
// 解説。金額の根拠があること、書いてある計算が合っていること
const calcs = (id, t) => { for (const m of t.matchAll(/[（¥\d][¥\d,.%×÷＋−（）か月年個株]*[×÷＋−][¥\d,.%×÷＋−（）か月年個株]*＝¥([\d,]+)/g)) {
  const x = m[0].split('＝')[0].replace(/[¥,年個株]|か月/g, '').replace(/([\d.]+)%/g, '($1/100)').replace(/[×÷＋−（）]/g, c => '*/+-()'['×÷＋−（）'.indexOf(c)]);
  let v; try { v = eval(x); } catch (e) { v = NaN; } ok(Math.abs(v - +m[1].replace(/,/g, '')) < 1e-6, '解説の計算 ' + id + ' ' + m[0]); } };
const seen = new Set();
for (const q of B.journals) {
  ok(!seen.has(q.text), '同じ問題文 ' + q.id); seen.add(q.text); calcs(q.id, q.ex);
  const yen = new Set([...(q.text + q.ex).matchAll(/¥([\d,]+)/g)].map(m => +m[1].replace(/,/g, '')));
  for (const [a, v] of [...q.dr, ...q.cr]) ok(yen.has(v), '金額の説明なし ' + q.id + a + v);
  ok(q.ex.includes('##') || q.dr.length + q.cr.length > 2 || q.text.includes('¥' + B.yen(q.dr[0][1])), '計算の説明なし ' + q.id);
  for (const x of B.why(q.dr, q.cr)) ok(x.mean && x.kind && x.move, '考え方 ' + q.id + x.a);
}
for (const a of B.order) ok(B.mean[a], '科目の意味 ' + a); for (const a in B.mean) ok(B.groupOf[a], '余分な意味 ' + a);
for (const q of B.books) for (const e of typeof q.ex === 'string' ? [q.ex] : q.ex.map(x => x.calc)) { calcs(q.id, e); ok(/。/.test(e), '解説が短い ' + q.id); }
{ const w = (d, c, a, s, m) => ok(B.why(d.map(x => [x, 1]), c.map(x => [x, 1])).some(x => x.a === a && x.side === s && x.move === m), '増減 ' + a + m);
  w(['現金'], ['売掛金'], '売掛金', '貸方', '減った'); w(['仕入'], ['買掛金'], '買掛金', '貸方', '増えた'); w(['減価償却費'], ['備品減価償却累計額'], '備品減価償却累計額', '貸方', '増えた');
  w(['現金過不足'], ['現金'], '現金過不足', '借方', '不足を記録'); w(['通信費'], ['現金過不足'], '現金過不足', '貸方', '不足の記録を消す'); w(['現金過不足'], ['売掛金'], '現金過不足', '借方', '過剰の記録を消す'); w(['損益'], ['繰越利益剰余金'], '損益', '借方', '利益を移す'); w(['売上'], ['損益'], '売上', '借方', '損益へ移す'); }
for (const a in B.near) { ok(B.groupOf[a], 'near ' + a); for (const b of B.near[a].split(' ')) ok(B.groupOf[b], 'near先 ' + b); }
for (const l of B.lessons) { for (const j of l.js) { ok(B.byId[j], l.id + ' ' + j); ok(!l.era || !B.byId[j].era || l.era === B.byId[j].era, 'レッスンの範囲 ' + l.id + j); } for (const q of l.qs) ok(q.length === 3 && q[1].length >= 2 && new Set(q[1]).size === q[1].length, '確認問題 ' + l.id); }
B.scenarios.forEach(sc => {
  const r = B.closing(sc), net = Object.values(r.cur).reduce((a, b) => a + b, 0), re = -r.tb['繰越利益剰余金'];
  print(sc.name, '繰越利益剰余金', re, '当期純利益', r.net);
  ok(net === 0, '整理後の貸借 ' + sc.name); ok(re > 0, '繰越利益剰余金がマイナス ' + sc.name); ok(r.net > 0, '純利益 ' + sc.name);
  for (const e of r.entries) { ok(tot(e.dr) === tot(e.cr), '整理仕訳 ' + e.text); for (const [a, v] of [...e.dr, ...e.cr]) { ok(B.groupOf[a], '科目 ' + a); ok(Number.isInteger(v) && v > 0, '金額 ' + sc.name + a + v); } }
  for (const a in r.cur) { const g = B.groupOf[a], neg = /引当金$|累計額$/.test(a) || ['負債', '純資産', '収益'].includes(g); ok(r.cur[a] === 0 || (r.cur[a] < 0) === neg, '残高の向き ' + sc.name + a + r.cur[a]); }
});
for (const q of B.books) {
  ok(!ids.has(q.id), 'id重複 ' + q.id); ids.add(q.id);
  const right = (t, r, c) => { const x = q.tables[t].rows[r][c]; return 'n' in x ? (x.n ? B.yen(x.n) : '') : 's' in x ? x.s : x.c; };
  const g = B.gradeBook(q, right); ok(g.ok === g.all && g.all > 3, '満点にならない ' + q.id); ok(B.gradeBook(q, () => '').ok < g.all, '空で満点 ' + q.id);
  for (const t of q.tables) { const w = t.head.length; t.rows.forEach(r => ok(r.length === w, '列数 ' + q.id + t.cap)); if (t.head2) ok(t.head2.reduce((a, b) => a + b[1], 0) === w, '見出し ' + q.id);
    t.rows.forEach(r => r.forEach(c => { if (B.isCell(c) && 'n' in c) ok(Number.isInteger(c.n) && c.n >= 0, '数値 ' + q.id + c.n); if (B.isCell(c) && 'o' in c) ok(new Set(c.o).size === c.o.length, '選択肢重複 ' + q.id); })); }
  if (q.check) { const k = q.check; ok(k.ta === k.right && k.ta === k.assets, `貸借対照表 ${q.id} ${k.ta} ${k.right} ${k.assets}`); ok(k.cost === k.rev, `損益計算書 ${q.id} ${k.cost} ${k.rev}`); }
  if (/w$/.test(q.id)) { const s = q.tables[0].rows, col = c => s.slice(0, -1).reduce((t, r) => t + (B.isCell(r[c]) ? r[c].n : +r[c] || 0), 0), last = s[s.length - 1]; for (let c = 1; c < 9; c++) ok(col(c) === (last[c].n ?? last[c]), `精算表の合計 ${q.id} ${c}`); }
}
for (const era of ['old', 'new']) for (let s = 0; s < 400; s++) { const m = B.makeMock(era, s); ok(new Set(m.j).size === 15 && new Set(m.b).size === 2 && [...m.j, ...m.b, m.c].every(i => B.inEra(B.byId[i], era)), '模試 ' + s); ok(B.byId[m.b[0]].kan && !B.byId[m.b[1]].kan && B.byId[m.c].full, '模試の構成 ' + s); }
ok(!B.foreign({ q: {} }) && !B.foreign({ q: { g01: {} } }) && B.foreign({ q: { '111a': {} } }) && B.foreign({ app: 'jstqb', q: {} }), '別のアプリの記録');
ok(B.mockSame({ era: 'new', seed: 7, ids: B.mockIds('new', 7) }) && !B.mockSame({ era: 'new', seed: 7 }) && !B.mockSame({ era: 'new', seed: 7, ids: B.mockIds('new', 8) }), '途中の模試の照合');
ok(B.mockScore(15, [{ ok: 5, all: 5 }, { ok: 3, all: 3 }], { ok: 9, all: 9 }, 'new').total === 100, '満点'); ok(B.mockScore(15, [{ ok: 5, all: 5 }, { ok: 3, all: 3 }], { ok: 9, all: 9 }, 'old').total === 100, '満点 旧');
let r = B.learn(null, false, '2026-12-31'); ok(r.due === '2027-01-01' && r.box === 0, '復習1'); r = B.learn(r, true, '2027-01-01'); ok(r.due === '2027-01-04', '復習2'); ok(B.learn(r, true, '2027-01-02').box === r.box, '早い復習では進めない');
for (const d of ['2027-01-04', '2027-01-11', '2027-01-25', '2027-02-24']) r = B.learn(r, true, d); ok(r.due === null, '復習卒業 ' + JSON.stringify(r));
ok(B.eraFor('2027-03-31') === 'old' && B.eraFor('2027-04-01') === 'new' && B.eraFor('') === 'new', '範囲の切替');
ok(B.num('１，２００') === 1200 && B.num('¥1,200') === 1200 && isNaN(B.num('12a')) && B.daysTo('2026-12-23', '2027-02-28') === 67, '数字');
print(`仕訳${B.journals.length}問（共通${B.journals.filter(q => !q.era).length} 旧${B.journals.filter(q => q.era === 'old').length} 新${B.journals.filter(q => q.era === 'new').length}） 帳簿${B.books.filter(q => q.part === 2).length}問 決算${B.closingBooks.length}問 レッスン${B.lessons.length}本`);
{ // 間違えたときの一言
  const q = B.byId.h03, v = 450000, h = (d, c, w) => ok(B.hint(q, d, c).includes(w) && (w === '左右の合計は' || !B.hint(q, d, c).includes('合計は合って')), '一言 ' + w + ' → ' + B.hint(q, d, c));
  h([['売上', 0]], [], '金額が入っていません'); h([['売上', 0]], [['現金', 0]], '金額が入っていません'); h([['損益', 0]], [['繰越利益剰余金', 0]], '科目は合っています');
  h([['損益', v]], [['繰越利益剰余金', 0]], '科目は合っています'); h([['売上', v]], [['現金', 0]], '金額が入っていない行'); h([['', v]], [['現金', v]], '科目を選んでいない'); h([['損益', v]], [], '貸方に何も'); h([], [['現金', v]], '借方に何も');
  h([['売上', v]], [['現金', v]], '左右の合計は'); h([['売上', v]], [['現金', 1]], '左右が合っていません'); h([['繰越利益剰余金', v]], [['損益', v]], '逆です'); ok(B.hint(q, [], []) === '', '一言 空');
}
{ // 苦手
  const js = k => B.journals.filter(q => q.topic === k && B.inEra(q, 'new')), [a, b, c] = Object.keys(B.topics).filter(k => js(k).length >= 5), r = B.rand(3), rec = l => ({ n: 1, ok: l, last: l });
  ok(!B.weakTopics({}, 'new').length && !B.weakSet({}, {}, 'new', r).length, '苦手 記録なし');
  ok(!B.weakTopics({ [a]: [0, 0] }, 'new').length, '苦手 2回では判定しない');
  const w = B.weakTopics({ [a]: [1, 0, 0], [b]: [0, 0, 0, 1], [c]: [1, 1, 1, 0] }, 'new'); ok(w.map(x => x.k).join() === [b, a].join(), '苦手の順番');
  const miss = js(a)[2].id, set = B.weakSet({ [miss]: rec(0) }, { [a]: [0, 0, 1] }, 'new', r, 3); ok(set.length === 3 && set.includes(miss) && set.every(i => B.byId[i].topic === a), '苦手の出題');
  const ten = B.weakSet({}, { [a]: [0, 0, 0], [b]: [0, 0, 0] }, 'new', r); ok(new Set(ten).size === ten.length && ten.some(i => B.byId[i].topic === a) && ten.some(i => B.byId[i].topic === b), '苦手の重なり');
  ok(B.weakTopics({ [a]: B.seedTopic(Object.fromEntries(js(a).slice(0, 3).map(q => [q.id, rec(0)])), a) }, 'new')[0]?.k === a, '前の版の記録からの判定');
}
const cp = (...k) => { const c = B.calcNew(); k.forEach(x => B.calcKey(c, x)); return c; };
const cv = (want, ...k) => ok(B.calcVal(cp(...k)) === want, '電卓 ' + k.join('') + ' → ' + B.calcVal(cp(...k)));
cv(40000, '#3000000', '×', '2', '%', '×', '8', '÷', '1', '2'); cv(500000, '#550000', '÷', '1', '.', '1', '＝'); cv(110000, '#100000', '＋', '1', '0', '%', '＝');
cv(90000, '1', '00', '0', '00', '−', '1', '0', '%'); cv(12, '1', '2', '3', '←'); cv(7, '5', '＋', '×', '←', '−', '＝', 'C', '7'); cv(8, '5', '＋', '3'); cv(5, '5', '＋'); cv(6, '5', '＋', '−', '＋', '1', '＝'); cv(null, '1', '−', '5'); cv(33333, '#100000', '÷', '3');
cv(100000, '#100000', '÷', '3', '＝', '×', '3', '＝'); cv(9, '2', '＋', '3', '＝', '9'); cv(0, '7', '÷', '0', '＝'); cv(45, '#30', '4', '5');
ok(B.calcFmt('1234567.50') === '1,234,567.50' && B.calcFmt('0.') === '0.' && B.calcFmt('-1200') === '-1,200' && B.calcFmt('1e-7') === '0.0000001', '電卓の表示');
for (const q of B.books.filter(q => /^c\d+f$/.test(q.id))) for (const t of q.tables.filter(t => /^貸借/.test(t.cap))) {
  const names = t.rows.map(r => r[0]).filter(a => a !== '減価償却累計額'), g = v => v === '' ? 0 : v.n ?? v;
  ok(new Set(names).size === names.length, '同じ科目が2行 ' + q.id);
  ok(t.rows.slice(0, -1).reduce((x, r) => x + g(r[r.length - 1]), 0) === g(t.rows[t.rows.length - 1].slice(-1)[0]), '貸借対照表の合計 ' + q.id + t.cap);
}
// 答えの控え。うっかり変えたり消したりしたら失敗にする。答えを意図して変えたときは、確かめてから HASH を書き換える
{ const HASH = -1352803412; let h = 0;
  for (const c of JSON.stringify([B.journals.map(q => [q.id, q.dr, q.cr]), B.scenarios.map(s => B.closing(s).entries.map(e => [e.dr, e.cr]))])) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0;
  ok(h === HASH, '答えが変わった（今の値 ' + h + '）'); }
print(bad ? `失敗 ${bad} / ${cnt}` : `成功 ${cnt}件`);
if (bad) throw 'test NG'; // この jsc は quit(1) でも 0 で終わるので、例外で失敗にする
