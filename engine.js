// 画面に依存しない処理。出題、採点、復習日の計算、模試の組み立て。
var B = B || {};
(() => {
const parse = t => t.split(/,(?=[^,]+:\d+)/).map(x => { const i = x.lastIndexOf(':'); return [x.slice(0, i), +x.slice(i + 1)]; });
B.journals = B.journalSrc.trim().split('\n').map(l => {
  const [id, topic, era, text, dr, cr, ex] = l.split('|');
  return { id, topic, era, text, dr: parse(dr), cr: parse(cr), ex };
});
B.byId = {};
for (const q of [...B.journals, ...B.books]) B.byId[q.id] = q;
B.yen = n => n.toLocaleString('en-US');
B.inEra = (q, era) => !q.era || q.era === era;
B.rand = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
B.shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 金額を同じ倍率で変える。利率・月数・数量は変わらないので答えも同じ倍率になる。
B.scale = (q, k) => {
  const t = s => s.replace(/¥([\d,]+)/g, (_, d) => '¥' + B.yen(+d.replace(/,/g, '') * k));
  const e = x => x.map(([a, v]) => [a, v * k]);
  return { ...q, text: t(q.text), ex: t(q.ex), dr: e(q.dr), cr: e(q.cr) };
};
B.scalesFor = q => {
  const all = [...(q.text + q.ex).matchAll(/¥([\d,]+)/g)].map(m => +m[1].replace(/,/g, '')).concat(q.dr.map(x => x[1]), q.cr.map(x => x[1]));
  return [1, 2, 3, 1.5, 0.5].filter(k => all.every(v => Number.isInteger(v * k) && (k >= 1 || v * k >= 100)));
};
const clashes = (a, b) => B.clash.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
B.choices = (q, era, r) => {
  const ans = [...new Set([...q.dr, ...q.cr].map(x => x[0]))];
  const ok = a => !ans.includes(a) && B.groupOf[a] && (!B.eraOnly[a] || B.eraOnly[a] === era) && !ans.some(b => clashes(a, b)) && !/A銀行|B銀行/.test(a);
  const near = B.shuffle(ans.flatMap(a => (B.near[a] || '').split(' ')).filter(ok), r);
  const topic = B.shuffle(B.journals.filter(x => x.topic === q.topic && B.inEra(x, era)).flatMap(x => [...x.dr, ...x.cr].map(y => y[0])).filter(ok), r);
  const out = [...ans], size = Math.max(6, ans.length + 1);
  for (const a of [...new Set([...near, ...topic, '雑費', '借入金', '未収入金', '売上', '給料', '土地'].filter(ok))]) { if (out.length >= size) break; if (!out.some(b => clashes(a, b))) out.push(a); }
  return out.sort((a, b) => B.order.indexOf(a) - B.order.indexOf(b));
};
// 解説。それぞれの科目が、増えたのか減ったのか、なぜその側に書くのか
B.why = (dr, cr) => {
  const has = (x, f) => x.some(([a]) => f(a)), names = [...new Set([...dr.map(x => 'd' + x[0]), ...cr.map(x => 'c' + x[0])])], pl = a => /収益|費用/.test(B.groupOf[a]);
  return names.map(k => {
    const d = k[0] === 'd', a = k.slice(1), g = B.groupOf[a], other = d ? cr : dr, side = d ? '借方' : '貸方';
    let kind = g, move;
    if (a === '現金過不足') { kind = '仮の科目'; move = has(other, x => x === '現金') ? (d ? '不足を記録' : '過剰を記録') : d ? '過剰の記録を消す' : '不足の記録を消す'; }
    else if (a === '損益') { kind = '集計の科目'; move = has(other, x => x === '繰越利益剰余金') ? (d ? '利益を移す' : '損失を移す') : d ? '費用を集める' : '収益を集める'; }
    else if (pl(a) && has(other, x => x === '損益')) move = '損益へ移す';
    else if (/引当金$|累計額$/.test(a)) { kind = '資産から引く科目'; move = d ? '減った' : '増えた'; }
    else move = (g === '資産' || g === '費用') === d ? '増えた' : '減った';
    return { a, side, kind, move, mean: B.mean[a] };
  });
};
// 解説の文を「科目の理由」と「金額の計算」に分ける
B.exOf = q => { const [why, sum] = q.ex.split('##'); return { why, sum: sum || (q.dr.length + q.cr.length > 2 ? '問題文の金額を、それぞれそのまま使います。' : `問題文の¥${B.yen(q.dr[0][1])}をそのまま使います。`) }; };
// 出題用に、金額と選択肢を決める
B.issue = (id, era, seed) => {
  const r = B.rand(seed), q = B.byId[id], ks = B.scalesFor(q), v = B.scale(q, ks[Math.floor(r() * ks.length)]);
  v.opts = B.choices(q, era, r); return v;
};

const sum = rows => { const m = {}; for (const [a, v] of rows) if (a || v) m[a] = (m[a] || 0) + v; return m; };
const same = (x, y) => { const k = Object.keys(x); return k.length === Object.keys(y).length && k.every(a => x[a] === y[a]); };
B.gradeJournal = (q, dr, cr) => same(sum(q.dr), sum(dr)) && same(sum(q.cr), sum(cr));
// 間違いの種類に合わせた一言
B.hint = (q, dr, cr) => {
  const D = sum(dr), C = sum(cr), a = sum(q.dr), b = sum(q.cr), t = o => Object.values(o).reduce((x, y) => x + y, 0), ks = o => Object.keys(o).sort().join();
  if (!Object.keys(D).length && !Object.keys(C).length) return '';
  // 金額か科目が抜けているときは、合計を比べる前にそれを伝える
  const rows = [...dr, ...cr].filter(([x, v]) => x || v), noAmt = rows.some(([x, v]) => x && !v), noAcc = rows.some(([x, v]) => !x && v);
  if (noAmt && ks(D) === ks(a) && ks(C) === ks(b)) return '科目は合っています。金額が入っていない行がありました。';
  if (noAmt) return rows.every(([, v]) => !v) ? '金額が入っていませんでした。仕訳には科目と金額の両方が必要です。' : '金額が入っていない行がありました。';
  if (noAcc) return '科目を選んでいない行がありました。';
  if (!Object.keys(D).length || !Object.keys(C).length) return `${Object.keys(D).length ? '貸方' : '借方'}に何も入っていません。仕訳は左右の両方に書きます。`;
  if (same(D, b) && same(C, a)) return '科目と金額は合っています。借方と貸方が逆です。';
  if (ks(D) === ks(a) && ks(C) === ks(b)) return '科目は合っています。金額を確かめてください。';
  if (t(D) !== t(C)) return `借方の合計が${B.yen(t(D))}、貸方の合計が${B.yen(t(C))}で、左右が合っていません。`;
  return '左右の合計は合っています。科目を確かめてください。';
};

B.num = s => { const t = String(s ?? '').normalize('NFKC').replace(/[,¥\s]/g, ''); return /^\d+$/.test(t) ? +t : t === '' ? 0 : NaN; };
B.isCell = c => c !== null && typeof c === 'object';
B.cellOk = (c, v) => 'n' in c ? B.num(v) === c.n : 's' in c ? v === c.s : !!v === c.c;
// 帳簿問題の採点。空欄が正解の欄は母数に入れず、余計に書いたときだけ減点する
B.gradeBook = (q, get) => {
  let ok = 0, all = 0;
  q.tables.forEach((t, ti) => t.rows.forEach((row, ri) => {
    const cells = row.map((c, ci) => [c, ci]).filter(x => B.isCell(x[0])).map(([c, ci]) => [c, get(ti, ri, ci)]);
    if (t.byRow) { if (cells.length) { all++; if (cells.every(([c, v]) => B.cellOk(c, v))) ok++; } return; }
    for (const [c, v] of cells) { const good = B.cellOk(c, v); if (c.n === 0) { if (!good) all++; } else { all++; if (good) ok++; } }
  }));
  return { ok, all };
};

// 復習。間違えた問題は翌日、正解のたびに間隔をのばす
const gaps = [1, 3, 7, 14, 30];
B.day = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
B.addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return B.day(new Date(y, m - 1, d + n)); };
B.daysTo = (from, to) => { const p = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(to) - p(from)) / 864e5); };
B.learn = (rec, good, today) => {
  const r = rec ? { ...rec } : { n: 0, ok: 0, box: null, due: null };
  r.n++; if (good) r.ok++;
  r.last = good ? 1 : 0;
  if (!good) { r.box = 0; r.due = B.addDays(today, 1); }
  else if (r.box != null && r.due <= today) { r.box++; if (r.box >= gaps.length) { r.box = null; r.due = null; } else r.due = B.addDays(today, gaps[r.box]); }
  return r;
};
// 苦手。分野ごとに直近10回の成績を見る。3回以上解いて正解が7割未満なら苦手とする
// 分野の成績がない古い記録は、問題ごとの最後の結果から作る
B.seedTopic = (q, k) => B.journals.filter(x => x.topic === k && q[x.id]).map(x => q[x.id].last).slice(-10);
B.weakTopics = (t, era) => Object.keys(B.topics).map(k => {
  const h = t[k] || [];
  return { k, n: h.length, ok: h.filter(Boolean).length };
}).filter(x => x.n >= 3 && x.ok / x.n < .7 && B.journals.some(j => j.topic === x.k && B.inEra(j, era))).sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n).slice(0, 3);
// 苦手な分野から順番に取る。分野の中では、間違えたまま、まだ解いていない、正解率の低い順
B.weakSet = (q, t, era, r, size = 10) => {
  const rank = x => { const s = q[x.id]; return !s ? 1 : !s.last ? 0 : 2 + s.ok / s.n; };
  const ls = B.weakTopics(t, era).map(w => B.shuffle(B.journals.filter(x => x.topic === w.k && B.inEra(x, era)), r).sort((a, b) => rank(a) - rank(b))), out = [];
  while (out.length < size && ls.some(l => l.length)) for (const l of ls) if (l.length && out.length < size) out.push(l.shift().id);
  return B.shuffle(out, r);
};
B.eraFor = date => date && date < '2027-04-01' ? 'old' : 'new';

// 模試。仕訳15問（分野が偏らないように選ぶ）、帳簿2問、決算1問
B.makeMock = (era, seed) => {
  const r = B.rand(seed), pool = B.shuffle(B.journals.filter(q => B.inEra(q, era)), r), by = {};
  for (const q of pool) (by[q.topic] ||= []).push(q);
  const topics = B.shuffle(Object.keys(by), r), pick = [];
  // 本番型を6割ほど混ぜる
  const take = a => { const i = r() < .6 ? a.findIndex(q => q.id[0] === 'x') : -1; return i < 0 ? a.pop() : a.splice(i, 1)[0]; };
  while (pick.length < 15) for (const t of topics) if (by[t].length && pick.length < 15) pick.push(take(by[t]));
  // 第2問は（1）勘定記入、（2）それ以外
  const b = B.shuffle(B.books.filter(q => q.part === 2 && B.inEra(q, era)), r), second = [b.find(q => q.kan), b.find(q => !q.kan)];
  const third = B.shuffle(B.books.filter(q => q.part === 3 && q.full && B.inEra(q, era)), r)[0];
  return { era, seed, j: B.shuffle(pick, r).map(q => q.id), b: second.map(q => q.id), c: third.id };
};
// ほかの学習アプリの記録か。名札があるか、問題の番号が1つも合わないもの
B.foreign = o => !!o.app || (Object.keys(o.q).length > 0 && !Object.keys(o.q).some(k => B.byId[k]));
// 途中の模試を復元してよいか。問題を足したり直したりすると、同じ seed でも別の問題が出る
B.mockIds = (era, seed) => { const m = B.makeMock(era, seed); return [...m.j, ...m.b, m.c].join(' '); };
B.mockSame = m => m.ids === B.mockIds(m.era, m.seed);
// 配点。2027年4月からの45・25・30点は商工会議所の発表（https://www.kentei.ne.jp/51504）
B.points = era => era === 'new' ? [45, 25, 30] : [45, 20, 35];
B.mockScore = (jOk, books, third, era) => {
  const P = B.points(era), p = [jOk * 3, Math.round(P[1] * books.reduce((t, x) => t + x.ok / x.all, 0) / books.length), Math.round(P[2] * third.ok / third.all)];
  return { p, total: p[0] + p[1] + p[2] };
};

// 電卓。押した順に計算する（卓上電卓と同じ）。has＝数字が入っている、neu＝次の数字で書き直す
B.calcNew = () => ({ a: null, op: '', s: '0', neu: true, has: false, ex: '' });
const calcOps = { '÷': (a, b) => a / b, '×': (a, b) => a * b, '−': (a, b) => a - b, '＋': (a, b) => a + b };
B.calcFmt = s => { s = String(s); if (/e-/.test(s)) s = (+s).toFixed(10).replace(/\.?0+$/, ''); return s.replace(/^(-?)(\d+)/, (_, m, d) => m + d.replace(/\B(?=(\d{3})+$)/g, ',')); };
const tidy = v => String(+v.toPrecision(12));
B.calcKey = (c, x) => {
  if (x === 'C') return Object.assign(c, B.calcNew());
  if (x[0] === '#') { if (!c.op) c.ex = ''; return Object.assign(c, { s: x.slice(1), neu: true, has: true }); }
  if (/^[\d.]+$/.test(x)) {
    if (c.neu) { c.s = ''; c.neu = false; if (!c.op) c.ex = ''; }
    c.has = true;
    if (!(x === '.' && c.s.includes('.')) && (c.s + x).replace('.', '').length <= 12) c.s = (c.s + x).replace(/^0+(?=\d)/, '').replace(/^\./, '0.');
  } else if (x === '←') { if (c.has) c.s = c.neu ? '0' : c.s.slice(0, -1) || '0'; }
  else if (x === '%') { c.s = tidy(/[＋−]/.test(c.op) ? c.a * c.s / 100 : c.s / 100); c.neu = c.has = true; }
  else {
    const from = c.a;
    if (c.op && c.has) c.a = calcOps[c.op](c.a, +c.s); else if (!c.op && (c.has || c.a === null)) c.a = +c.s;
    if (!Number.isFinite(c.a)) return Object.assign(c, B.calcNew(), { ex: '0では割れません' });
    c.ex = x !== '＝' ? `${B.calcFmt(tidy(c.a))} ${x}` : c.op && c.has ? `${B.calcFmt(tidy(from))} ${c.op} ${B.calcFmt(c.s)} ＝` : c.op ? '' : c.ex;
    c.op = x === '＝' ? '' : x; c.s = tidy(c.a); c.neu = true; c.has = false;
  }
  return c;
};
// 答えの欄に入れられる値（0以上の整数に丸める）。入れられないときは null
B.calcVal = c => { const v = c.op && c.has ? calcOps[c.op](c.a, +c.s) : +c.s; return Number.isFinite(v) && v >= 0 && v < 1e12 ? Math.round(+v.toPrecision(12)) : null; };
})();
