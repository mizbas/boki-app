{
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const main = $('#main'), root = document.documentElement, KEY = 'boki.v1', yen = B.yen;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// ---- 記録 ----
const blank = () => ({ when: '', date: '', les: {}, q: {}, bk: {}, days: {}, mocks: [], mock: null, draft: {}, t: {}, v: 5 });
// 第5版で中身を差し替えた帳簿問題。前の版の点数と途中の入力は引き継がない
const renewed = /^(b1[6-9]|c[679][wfa])$/;
// 読み込んだ記録は、知っている項目だけを型を確かめて取り込む
const clean = o => {
  const s = blank(), num = v => Number.isFinite(v) ? v : 0, dt = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  if (!o || typeof o !== 'object') return s;
  if (['old', 'new'].includes(o.when)) s.when = o.when;
  s.date = dt(o.date) || '';
  for (const l of B.lessons) if (o.les?.[l.id]) s.les[l.id] = 1;
  for (const q of B.journals) { const r = o.q?.[q.id]; if (r) s.q[q.id] = { n: num(r.n), ok: num(r.ok), box: Number.isInteger(r.box) ? Math.min(4, Math.max(0, r.box)) : null, due: dt(r.due), last: r.last ? 1 : 0 }; }
  for (const k of Object.keys(B.topics)) { const h = Array.isArray(o.t?.[k]) ? o.t[k].slice(-10).map(x => x ? 1 : 0) : B.seedTopic(s.q, k); if (h.length) s.t[k] = h; }
  for (const q of B.books) if (Number.isFinite(o.bk?.[q.id]) && (o.v >= 5 || !renewed.test(q.id))) s.bk[q.id] = o.bk[q.id];
  for (const q of B.books) { const d = o.draft?.[q.id]; if ((o.v >= 5 || !renewed.test(q.id)) && d && typeof d === 'object') s.draft[q.id] = Object.fromEntries(Object.entries(d).filter(([k, v]) => /^\d+-\d+-\d+$/.test(k) && (v === true || (typeof v === 'string' && v.length < 40)))); }
  for (const [d, n] of Object.entries(o.days || {})) if (dt(d)) s.days[d] = num(n);
  if (Array.isArray(o.mocks)) s.mocks = o.mocks.filter(m => m && dt(m.d)).map(m => ({ d: m.d, s: num(m.s) })).slice(-30);
  const m = o.mock;
  if (m && ['old', 'new'].includes(m.era) && Number.isInteger(m.seed) && Number.isFinite(m.end) && B.mockSame(m)) s.mock = { era: m.era, seed: m.seed, end: m.end, ids: m.ids, ans: m.ans && typeof m.ans === 'object' ? m.ans : {} };
  return s;
};
let st = blank(), canSave = true;
try { st = clean(JSON.parse(localStorage.getItem(KEY))); } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { canSave = false; } };
const era = () => st.when || 'new';
const today = () => B.day();
const due = () => B.journals.filter(q => B.inEra(q, era()) && st.q[q.id]?.due && st.q[q.id].due <= today()).sort((a, b) => st.q[a.id].due < st.q[b.id].due ? -1 : 1).map(q => q.id);
const lessons = () => B.lessons.filter(l => B.inEra(l, era()));
const seed = () => Math.floor(Math.random() * 2 ** 31);
const wrongs = () => B.journals.filter(q => B.inEra(q, era()) && st.q[q.id] && !st.q[q.id].last);
const learned = (id, good) => { const k = B.byId[id].topic; st.t[k] = [...(st.t[k] || []), good ? 1 : 0].slice(-10); st.q[id] = B.learn(st.q[id], good, today()); st.days[today()] = (st.days[today()] || 0) + 1; save(); };

// ---- 部品 ----
const circle = good => good
  ? '<svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><path d="M58 9C28 5 9 27 10 52c1 26 23 41 45 38 24-3 38-24 34-46C86 23 70 10 47 12"/></svg>'
  : '<svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 58 41 82C52 52 66 32 90 14"/></svg>';
const amt = (k, v = '', lab = '金額', dis = '') => `<input class="amt" inputmode="numeric" autocomplete="off" data-k="${k}" aria-label="${lab}" placeholder="金額" value="${esc(v)}" ${dis}>`;
const slipForm = (v, ans, rows = 2) => {
  const n = Math.max(rows, ans?.[0]?.length || 0, ans?.[1]?.length || 0);
  const col = (s, name) => `<div><h3>${name}</h3>${Array.from({ length: n }, (_, i) => {
    const a = ans?.[s]?.[i] || ['', ''];
    return `<div class="line"><select data-k="${s}-${i}-a" aria-label="${name}${i + 1}行目の科目"><option value="">科目</option>${v.opts.map(o => `<option ${o === a[0] ? 'selected' : ''}>${o}</option>`).join('')}</select>${amt(`${s}-${i}-v`, a[1], `${name}${i + 1}行目の金額`)}</div>`; }).join('')}<div class="sum"><span>合計</span><output></output></div></div>`;
  return `<div class="cap">振替伝票</div><div class="je">${col(0, '借方')}${col(1, '貸方')}</div>${n < 5 ? '<button type="button" class="quiet" data-do="addrow">行を増やす</button>' : ''}`;
};
const readSlip = el => [0, 1].map(s => $$(`select[data-k^="${s}-"]`, el).map((x, i) => [x.value, $(`[data-k="${s}-${i}-v"]`, el).value]));
// 借方と貸方の合計。そろったら印を付ける
const sums = () => ($$('.je', main).forEach(j => { const t = [0, 1].map(i => $$(`[data-k^="${i}-"].amt`, j).reduce((x, e) => x + (B.num(e.value) || 0), 0)); $$('.sum output', j).forEach((o, i) => o.textContent = t[i] ? yen(t[i]) : ''); j.classList.toggle('even', t[0] > 0 && t[0] === t[1]); }), subs());
const rowsOf = a => a.map(([x, v]) => [x, B.num(v)]).filter(([x, v]) => x || v);
const entry = (dr, cr) => `<table class="slip"><thead><tr><th>借方</th><th>貸方</th></tr></thead><tbody>${Array.from({ length: Math.max(dr.length, cr.length) }, (_, i) =>
  `<tr>${[dr[i], cr[i]].map(x => `<td>${x ? `<span class="en"><span>${x[0]}</span><span>${yen(x[1])}</span></span>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
// 解説。科目、増減と左右、金額の順に見せる
const whyTable = (dr, cr) => `<table class="why"><thead><tr><th>科目</th><th>増減</th><th>側</th></tr></thead><tbody>${B.why(dr, cr).map(x => `<tr><td><b>${x.a}</b><small>${x.mean}</small></td><td>${x.kind}<br>${x.move}</td><td>${x.side}</td></tr>`).join('')}</tbody></table>`;
const explain = v => { const e = B.exOf(v); return `<div class="ex"><h3>科目の選び方</h3><p>${e.why}</p><h3>増減と、書く側</h3>${whyTable(v.dr, v.cr)}<h3>金額</h3><p>${e.sum}</p></div>`; };
const text = t => t.split('//').join('<br>');
// 電卓を開いているとき、押すと電卓に入る金額
const nums = t => t.replace(/¥\d[\d,]*/g, m => `<span class="num">${m}</span>`);
// 模試では分野名を出さない（答えのヒントになるため）
const problem = (v, extra = '', exam) => `<div class="top"><span>${exam ? '' : B.topics[v.topic]}</span><span>${extra}</span></div><p class="q">${nums(text(v.text))}</p>`;
const result = (v, dr, cr, good) => `<div class="res" role="status">${circle(good)}<h2>${good ? '正解' : '不正解'}</h2>${good || !B.hint(v, dr, cr) ? '' : `<p style="padding-right:84px">${B.hint(v, dr, cr)}</p>`}${entry(v.dr, v.cr)}${explain(v)}${good ? '' : '<p class="small">「間違えた問題」に入れました。ホームからいつでも解き直せます。</p>'}</div>`;

const bookHTML = (q, ans = {}, graded) => {
  // 欄の名前（行の科目＋列の見出し）。読み上げと、電卓の「入力先」に使う
  const nameOf = (t, k) => {
    const [, r, c] = k.split('-').map(Number), str = x => typeof x === 'string' && x, m = t.head.length / 2;
    // 左右に分かれた勘定の表は、同じ側の日付や摘要だけを見る
    if (t.head[0] && t.head[0] === t.head[m]) { const from = c < m ? 0 : m; return [t.cap, t.rows[r].slice(from, from + m).find(str), t.head[from + m - 1], c === from + m - 1 ? '' : t.head[c]].filter(Boolean).join(' '); }
    let g = '', n = 0; for (const [h, w] of t.head2 || []) { if (c >= n && c < n + w) g = h; n += w; }
    return [t.rows[r].find(x => str(x) && !/^[\d/]+$/.test(x)) || t.cap, g, t.head[c]].filter(Boolean).join(' ');
  };
  const inner = (c, k, t) => {
    if (!B.isCell(c)) return typeof c === 'number' ? `<span class="num">${yen(c)}</span>` : c;
    const v = ans[k], good = graded && B.cellOk(c, v), dis = graded ? 'disabled' : '', cls = graded ? (good ? (c.n === 0 || c.c === false ? '' : 'good') : 'bad') : '';
    const fix = graded && !good ? `<span class="fix">${'n' in c ? (c.n ? yen(c.n) : '空欄') : 's' in c ? c.s : c.c ? '記入する' : '記入しない'}</span>` : '';
    if ('n' in c) return amt(k, v ?? '', nameOf(t, k), dis).replace('class="amt"', `class="amt ${cls}"`).replace('placeholder="金額"', '') + fix;
    if ('s' in c) return `<select class="${cls}" data-k="${k}" ${dis} aria-label="${nameOf(t, k)}"><option value="">選ぶ</option>${c.o.slice().sort().map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>${fix}`;
    return `<input type="checkbox" class="${cls}" data-k="${k}" ${v ? 'checked' : ''} ${dis} aria-label="${nameOf(t, k)}に記入する">${fix}`;
  };
  const cell = (c, k, t) => `<td${typeof c === 'number' ? ' class="r"' : ''}>${inner(c, k, t)}</td>`;
  const narrow = matchMedia('(max-width:640px)').matches;
  const wrap = x => `<div class="tbl"><div class="hd" aria-hidden="true"></div><div class="scroll">${x}</div></div>`;
  const plain = (t, ti) => `<table class="bk ${t.cls || ''}"><caption>${t.cap}</caption><thead>${t.head2 ? `<tr>${t.head2.map(([h, n]) => `<th colspan="${n}">${n > 1 ? `<span class="g">${h}</span>` : h}</th>`).join('')}</tr>` : ''}<tr>${t.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, ri) => `<tr>${r.map((c, ci) => cell(c, `${ti}-${ri}-${ci}`, t)).join('')}</tr>`).join('')}</tbody></table>`;
  // ここから、スマホで横に動かさずに入力するための形
  // 1. 左右に分かれた表は、借方と貸方を上下に分ける
  const half = (t, ti, from, m, side) => `<table class="bk half${m}"><caption>${t.cap}　${side}</caption><thead><tr>${t.head.slice(from, from + m).map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, ri) => r.slice(from, from + m).every(c => c === '') ? '' : `<tr>${r.slice(from, from + m).map((c, i) => cell(c, `${ti}-${ri}-${from + i}`, t)).join('')}</tr>`).join('')}</tbody></table>`;
  // 2. 精算表は、修正記入、損益計算書、貸借対照表を順に切り替える
  const steps = (t, ti) => {
    const gs = t.head2.slice(2).map(([h], i) => {
      let bad = 0;
      const body = t.rows.map((r, ri) => {
        const cs = [3 + i * 2, 4 + i * 2]; if (cs.every(c => r[c] === '')) return '';
        if (graded) bad += cs.filter(c => B.isCell(r[c]) && !B.cellOk(r[c], ans[`${ti}-${ri}-${c}`])).length;
        const tb = [1, 2].map(c => typeof r[c] === 'number' ? `残高 ${'借貸'[c - 1]} ${yen(r[c])}` : '').join('');
        return `<tr><td>${r[0]}<small data-r="${ti}-${ri}" data-tb="${tb}" data-fix="${i ? 1 : ''}">${tb}</small></td>${cs.map(c => cell(r[c], `${ti}-${ri}-${c}`, t)).join('')}</tr>`; }).join('');
      return { h, bad, body }; });
    return `<div class="steps"><h2>${t.cap}</h2><div class="tabs">${gs.map((g, i) => `<button type="button" data-do="step" data-i="${i}" aria-pressed="${!i}">${g.h}${graded ? `<small>${g.bad ? `間違い${g.bad}` : '全部正解'}</small>` : ''}</button>`).join('')}</div>${gs.map((g, i) => `<div class="step" ${i ? 'hidden' : ''}>${wrap(`<table class="bk st"><caption>${g.h}</caption><thead><tr><th>科目</th><th>借方</th><th>貸方</th></tr></thead><tbody>${g.body}</tbody></table>`)}${gs[i + 1] ? `<button type="button" class="btn" data-do="step" data-i="${i + 1}">次は${gs[i + 1].h}</button>` : ''}</div>`).join('')}</div>`;
  };
  // 3. そのほかの横に長い表は、1行を1つのまとまりにして縦に並べる
  const cards = (t, ti) => {
    const n = /\bdt\b/.test(t.cls) || t.head[0] === '日付' ? 2 : 1, list = [];
    t.rows.forEach((r, ri) => { if (list.length && r.slice(0, n).every(c => c === '')) list[list.length - 1].push(ri); else list.push([ri]); });
    let at = 0; const g2 = t.head2 ? t.head2.map(([h, w]) => [h, (at += w) - w, w]).filter(g => g[1] >= n) : t.head.slice(1).join() === '借方,金額,貸方,金額' ? [['借方', 1, 2], ['貸方', 3, 2]] : null;
    const one = (ri, c) => inner(t.rows[ri][c], `${ti}-${ri}-${c}`, t);
    return `<div class="cards"><h2>${t.cap}</h2>${list.map(rs => {
      const r = t.rows[rs[0]], name = r.slice(0, n).filter(c => typeof c === 'string' && c).map(c => /^\d+$/.test(c) ? c + '日' : c).join('　');
      const body = g2 ? (t.head2 ? `<div class="gl gh w${g2[0][2]}"><span></span>${t.head.slice(g2[0][1], g2[0][1] + g2[0][2]).map(h => `<span>${h}</span>`).join('')}</div>` : '') + g2.map(([h, from, w]) => rs.filter(ri => t.rows[ri].slice(from, from + w).some(c => c !== '')).map((ri, i) => `<div class="gl w${w}"><span>${i ? '' : h}</span>${t.rows[ri].slice(from, from + w).map((_, c) => `<div>${one(ri, from + c)}</div>`).join('')}</div>`).join('')).join('')
        : `<div class="fs">${r.map((c, i) => c === '' || (i < n && !B.isCell(c)) ? '' : c.c !== undefined ? `<label class="chk">${one(rs[0], i)}<span>${t.head[i]}</span></label>` : `<div class="fd"><span>${t.head[i] || '摘要'}</span>${typeof c === 'string' ? `<span class="tx">${c}</span>` : one(rs[0], i)}</div>`).join('')}</div>`;
      return `<section class="card"><h3>${name}</h3>${body}</section>`; }).join('')}</div>`;
  };
  const asks = t => t.rows.some(r => r.some(B.isCell));
  const table = (t, ti) => {
    const m = t.head.length / 2;
    if (narrow && asks(t)) {
      if (t.head2?.[1]?.[0] === '残高試算表') return steps(t, ti);
      if (t.head.length > 3 && (t.head[0] === t.head[m] || t.head.join() === '借方,金額,貸方,金額')) return `<div class="halves">${half(t, ti, 0, m, '借方')}${half(t, ti, m, m, '貸方')}</div>`;
      if (t.head.length > 3) return cards(t, ti);
    }
    return wrap(plain(t, ti));
  };
  // 問題文と、入力欄のない最初の資料は、入力中も上に出しておけるように1つにまとめる
  let first = q.tables.findIndex(asks), open = 0;
  let out = `<div class="src"><div class="q">${nums(q.text)}</div>${q.tables.slice(0, first).map((t, i) => `<div class="scroll">${plain(t, i)}</div>`).join('')}</div>`;
  q.tables.forEach((t, i) => { if (i < first) return; if ((t.pair || 0) !== open) { if (open) out += '</div>'; if (t.pair) out += '<div class="pair">'; open = t.pair || 0; } out += table(t, i); });
  return out + (open ? '</div>' : '');
};
const tools = '<div class="tools"><button type="button" class="btn" data-do="peek">問題を見る</button><button type="button" class="btn" data-do="calc">電卓</button></div>';
// 精算表の科目の下に、残高と、自分が入れた修正の金額を出す
const subs = () => $$('small[data-r]', main).forEach(e => { const f = e.dataset.fix ? [3, 4].map(c => $(`[data-k="${e.dataset.r}-${c}"]`, e.closest('.steps'))?.value).map((v, i) => v ? `修正 ${'借貸'[i]} ${v}` : '') : []; e.innerHTML = [e.dataset.tb, ...f].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(''); });
const bookEx = q => typeof q.ex === 'string' ? `<div class="ex">${q.ex[0] === '<' ? q.ex : `<p>${q.ex}</p>`}</div>` : `<p>決算整理仕訳は次のとおりです。</p><ol class="facts">${q.ex.map(e => `<li>${e.calc}${entry(e.dr, e.cr)}<details><summary>科目の増減を見る</summary>${whyTable(e.dr, e.cr)}</details></li>`).join('')}</ol>`;
const readBook = el => { const a = {}; $$('[data-k]', el).forEach(x => { const v = x.type === 'checkbox' ? x.checked : x.value; if (v) a[x.dataset.k] = v; }); return a; };
const getter = a => (t, r, c) => a[`${t}-${r}-${c}`] ?? '';

const ask = (msg, yes) => new Promise(done => { const d = $('#ask'); $('#askText').textContent = msg; $('#askYes').textContent = yes; $('#askYes').onclick = () => { d.close(); done(true); }; $('#askNo').onclick = () => d.close(); d.onclose = () => done(false); d.showModal(); });
const put = (html, keep) => { root.classList.remove('peek'); srcAt = 0; main.innerHTML = html; if (!keep) { scrollTo(0, 0); const h = $('h1', main); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } sums(); calcSync(true); };
// 帳簿の表は、下へ動かしても列の見出しが残るように、見出しの写しを上に固定する
const headSync = () => {
  const top = Math.max(0, ...[$('header'), $('.bar2', main), $('.src, [data-f=mock] .q', main)].map(e => { const c = e && getComputedStyle(e); return c?.position === 'sticky' ? parseFloat(c.top) + e.offsetHeight : 0; }));
  let high = 0;
  $$('.tbl', main).forEach(w => {
    const s = $('.scroll', w), t = $('table', s), hd = $('.hd', w), box = document.createElement('div'), c = t.cloneNode(false);
    c.innerHTML = `<colgroup>${[...t.tHead.rows[t.tHead.rows.length - 1].cells].map(x => `<col style="width:${x.getBoundingClientRect().width}px">`).join('')}</colgroup>${t.tHead.outerHTML}`;
    c.style.cssText = `table-layout:fixed;max-width:none;width:${t.offsetWidth}px`; box.append(c); hd.replaceChildren(box); hd.style.top = top + 'px';
    const move = () => { box.scrollLeft = s.scrollLeft; }; s.onscroll = move; move();
    high = Math.max(high, c.offsetHeight);
    const lead = [...t.rows[t.rows.length - 1].cells].filter(x => getComputedStyle(x).position === 'sticky').reduce((n, x) => n + x.offsetWidth, 4) + 'px'; s.style.scrollPaddingLeft = lead; w.style.setProperty('--lead', lead);
  });
  root.style.scrollPaddingTop = high || top > 60 ? top + high + 8 + 'px' : ''; headShow();
};
// 出す直前に幅を測り直す（書体の読み込みや入力で列の幅が変わるため）
const headShow = () => $$('.hd', main).forEach(h => { const t = $('.scroll table', h.parentNode), y = parseFloat(h.style.top); const was = h.classList.contains('on'), on = h.classList.toggle('on', t.tHead.getBoundingClientRect().top < y && t.getBoundingClientRect().bottom > y + h.firstChild.offsetHeight + 40); if (on && !was) headSync(); });
addEventListener('scroll', headShow, { passive: true }); addEventListener('resize', () => headSync());

// ---- 連続して解く ----
let run = null;
const start = (ids, title, back, lesson) => { run = { ids, i: 0, title, back, lesson, miss: [], cur: null, done: null }; if (location.hash === '#play') play(); else location.hash = 'play'; };
const play = () => {
  if (!run) { location.hash = 'home'; return; }
  if (run.done) { run.i++; run.done = null; } // 採点後に別の画面から戻ったときも、次の問題へ進む
  if (run.i >= run.ids.length) return finish();
  run.cur = B.issue(run.ids[run.i], era(), seed());
  put(`<div class="desk"><div class="wrap"><h1>${run.title}</h1><form class="paper" data-f="slip">${problem(run.cur, `${run.i + 1} / ${run.ids.length}`)}${slipForm(run.cur)}<div class="acts"><button class="btn main">答え合わせ</button></div></form></div></div>`);
};
const check = f => {
  if (run.done) return play();
  const a = readSlip(f), dr = rowsOf(a[0]), cr = rowsOf(a[1]), now = JSON.stringify(a), told = f.dataset.warn === now; // 注意は、同じ内容でもう一度押したときだけ飛ばす
  $('.err', f)?.remove();
  if ([...dr, ...cr].some(([x, v]) => !x !== !v) && !told) { f.dataset.warn = now; $('.acts', f).insertAdjacentHTML('beforebegin', '<p class="err" role="alert">科目か金額が入っていない行があります。このまま採点するなら、もう一度押してください。</p>'); return; }
  if (!dr.length && !cr.length && !told) { f.dataset.warn = now; $('.acts', f).insertAdjacentHTML('beforebegin', '<p class="err" role="alert">まだ何も入っていません。分からなければ、もう一度押すと答えを見られます。</p>'); return; }
  const good = B.gradeJournal(run.cur, dr, cr); run.done = true; if (!good) run.miss.push(run.cur.id);
  learned(run.cur.id, good);
  $$('select,input', f).forEach(x => x.disabled = true); $('[data-do=addrow]', f)?.remove(); $('.err', f)?.remove();
  $('.acts', f).insertAdjacentHTML('beforebegin', result(run.cur, dr, cr, good)); calcSync();
  const b = $('.acts .btn', f); b.textContent = location.hash !== '#play' ? '続けて10問解く' : run.i + 1 < run.ids.length ? '次の問題' : '結果を見る';
  $('.acts', f).classList.add('next'); if ($('#rest')) $('#rest').innerHTML = rest(); // ホームの一覧にもすぐ反映する
  $('.res', f).scrollIntoView({ block: 'nearest' }); b.focus({ preventScroll: true });
};
const finish = () => {
  const r = run, n = r.ids.length, ok = n - r.miss.length;
  if (r.lesson) { st.les[r.lesson] = 1; save(); }
  const list = lessons(), nx = r.lesson && list[list.findIndex(l => l.id === r.lesson) + 1];
  put(`<div class="wrap read"><h1>${n}問中${ok}問正解</h1><p>${r.miss.length ? '間違えた問題は明日の復習に入れました。ホームの「間違えた問題」から、今すぐ解き直すこともできます。' : '全問正解です。'}</p>
  ${r.miss.length ? `<ul class="list">${[...new Set(r.miss)].map(id => `<li><div class="row"><span class="t">${text(B.byId[id].text)}</span></div></li>`).join('')}</ul>` : ''}
  <div class="acts">${r.miss.length ? '<button class="btn main" data-do="again">間違えた問題をもう一度</button>' : ''}${nx ? `<a class="btn ${r.miss.length ? '' : 'main'}" href="#lesson-${nx.id}">次のレッスンへ</a>` : ''}<a class="btn" href="#${r.back}">戻る</a></div></div>`);
};

// ---- 画面 ----
const whenForm = () => `<fieldset class="seg"><legend class="small">試験を受けるのはいつですか？ 出題範囲が変わります。</legend>
  ${[['old', '2027年3月まで（手形あり）'], ['new', '2027年4月から、またはまだ決めていない']].map(([v, t]) => `<label><input type="radio" name="when" id="when-${v}" value="${v}" ${st.when === v ? 'checked' : ''}>${t}</label>`).join('')}</fieldset>`;
// ほかの勉強アプリ
const APPS = [['テスト仕様書ドリル', 'JSTQB Foundation Level', 'https://mizbas.github.io/jstqb-app/'], ['クラウド構成ドリル', 'AWS クラウドプラクティショナー', 'https://mizbas.github.io/aws-app/']];
const appList = () => `<ul class="list">${APPS.map(([n, s, u]) => `<li><a href="${u}"><span class="t"><b>${n}</b><small>${s}</small></span><span class="v">開く</span></a></li>`).join('')}</ul>`;
const apps = () => put(`<div class="wrap read"><h1>ほかの勉強アプリ</h1>${appList()}</div>`);
const home = () => {
  const d = due(), ls = lessons();
  const day = +today().replace(/-/g, ''), learnt = [...new Set(ls.filter(l => st.les[l.id]).flatMap(l => l.js))].filter(i => B.inEra(B.byId[i], era()));
  const pool = learnt.length ? learnt : ['g01', 'z02', 'e06', 'e04', 'd03'];
  const id = d[0] || pool[day % pool.length];
  run = { ids: [id], i: 0, title: '今日の1問', back: 'home', miss: [], cur: B.issue(id, era(), day), done: null };
  const left = st.date ? B.daysTo(today(), st.date) : null;
  const first = !st.when || !(Object.keys(st.q).length || Object.keys(st.les).length);
  put(`${first ? `<section class="wrap"><div class="read"><h1>はじめての方へ</h1><p>日商簿記3級の勉強が、最初から模擬試験までできます。登録はいりません。記録はこの端末に残ります。</p>${whenForm()}<div class="acts"><a class="btn main" href="#lesson-${ls[0].id}">レッスン1から始める</a></div><p class="small">簿記を習ったことがある方は、下の問題から始められます。</p></div></section>` : ''}<div class="desk"><div class="wrap"><h1>今日の1問</h1><form class="paper" data-f="slip">${problem(run.cur, left > 0 ? `試験まで${left}日` : left === 0 ? '試験は今日です' : '日商簿記3級')}${slipForm(run.cur)}<div class="acts"><button class="btn main">答え合わせ</button></div></form></div></div>
  <div class="wrap">${canSave ? '' : '<p class="err">このブラウザでは記録を保存できません。プライベートモードを解除してください。</p>'}<div id="rest">${rest()}</div></div>`);
};
// ホームの下半分。1問解くたびに作り直す
const rest = () => {
  const d = due(), ls = lessons(), next = ls.find(l => !st.les[l.id]), n = ls.filter(l => st.les[l.id]).length;
  const wr = wrongs().length, wk = B.weakTopics(st.t, era()), all = B.journals.filter(q => B.inEra(q, era())), done = all.filter(q => st.q[q.id]?.last).length;
  return `<div class="cols"><section><h2>今日やること</h2><ul class="list">
    ${d.length ? `<li><button class="row" data-do="review"><span class="t"><b>今日の復習</b><small>忘れたころにもう一度出しています</small></span><span class="v pen">${d.length}問</span></button></li>` : ''}
    <li>${wr ? `<button class="row" data-do="wrong"><span class="t"><b>間違えた問題</b><small>正解するまでここに残ります</small></span><span class="v pen">${wr}問</span></button>` : '<div class="row"><span class="t"><b>間違えた問題</b><small>今はありません。間違えるとここに入り、いつでも解き直せます。</small></span></div>'}</li>
    <li>${wk.length ? `<button class="row" data-do="weak"><span class="t"><b>苦手を重点的に解く</b><small>${wk.map(x => B.topics[x.k]).join('、')}</small></span><span class="v pen">10問</span></button>` : `<div class="row"><span class="t"><b>苦手な分野</b><small>${Object.values(st.t).some(h => h.length >= 3) ? '今のところ見つかっていません。' : '同じ分野を3問以上解くと、自動で見つけます。'}</small></span></div>`}</li>
    ${next ? `<li><a href="#lesson-${next.id}"><span class="t"><b>${next.title}</b><small>${n ? '次のレッスン' : '最初のレッスン'}</small></span><span class="v">${n} / ${ls.length}本</span></a></li>` : ''}
    <li><button class="row" data-do="mix"><span class="t"><b>仕訳を10問解く</b><small>いろいろな分野から出します</small></span><span class="v">今日 ${st.days[today()] || 0}問</span></button></li></ul>
  <h2>ほかの勉強アプリ</h2>${appList()}</section>
  <section><h2>いまの成績</h2><div class="tee" role="group" aria-label="仕訳${all.length}問のうち、できた${done}問、残り${all.length - done}問"><p>仕訳 ${all.length}問</p><div><span>できた</span><b>${done}</b></div><div><span>残り</span><b>${all.length - done}</b></div></div>
  <h2>試験の形</h2><p>3級は60分で3題以内、70%以上で合格です。このアプリでは、次のように対応しています。</p><ul class="list">
    <li><a href="#drill"><span class="t"><b>第1問</b><small>仕訳</small></span><span class="v">${B.points(era())[0]}点</span></a></li><li><a href="#books"><span class="t"><b>第2問</b><small>帳簿、勘定記入、語句</small></span><span class="v">${B.points(era())[1]}点</span></a></li><li><a href="#books"><span class="t"><b>第3問</b><small>決算</small></span><span class="v">${B.points(era())[2]}点</span></a></li></ul></section></div>`;
};
const lessonList = () => {
  const ls = lessons(), parts = [...new Set(ls.map(l => l.part))];
  put(`<div class="wrap"><h1>レッスン</h1><p>上から順に読むと、3級の範囲を一通り学べます。${ls.filter(l => st.les[l.id]).length} / ${ls.length}本が終わっています。</p><div class="cols">${parts.map(p => `<section><h2>${p}</h2><ul class="list">${ls.filter(l => l.part === p).map(l => `<li><a href="#lesson-${l.id}"><span class="t"><b>${l.title}</b></span>${l.era === 'new' ? '<span class="v">新範囲</span>' : ''}${st.les[l.id] ? '<span class="han">済</span>' : ''}</a></li>`).join('')}</ul></section>`).join('')}</div></div>`);
};
let quiz = {};
const lesson = id => {
  const l = lessons().find(x => x.id === id); if (!l) { location.hash = 'lessons'; return; }
  const js = l.js.filter(i => B.inEra(B.byId[i], era())); quiz = { l, js, left: l.qs.length };
  put(`<div class="wrap read"><a href="#lessons">レッスン一覧</a><h1 style="margin-top:10px">${l.title}</h1><div class="body">${l.body}</div><h2>確認</h2>
  ${l.qs.map((q, i) => `<div class="qz" data-q="${i}"><p>${q[0]}</p><div class="pick">${B.shuffle(q[1], Math.random).map(o => `<button data-do="pick">${o}</button>`).join('')}</div></div>`).join('')}
  <div class="acts" id="after">${js.length ? `<button class="btn main" data-do="lessonjs">仕訳を${js.length}問解く</button>` : ''}</div></div>`);
  if (era() === 'old') $$('[data-era=new]', main).forEach(x => x.remove());
};
const pick = b => {
  const box = b.closest('.qz'); if (box.dataset.done) return; box.dataset.done = 1;
  const q = quiz.l.qs[+box.dataset.q], good = b.textContent === q[1][0];
  $$('button', box).forEach(x => { x.disabled = true; if (x.textContent === q[1][0]) x.className = 'yes'; else if (x === b) x.className = 'no'; });
  box.insertAdjacentHTML('beforeend', `<p role="status"><b class="${good ? '' : 'err'}">${good ? '正解。' : '不正解。'}</b>${q[2]}</p>`);
  if (!--quiz.left && !quiz.js.length) { st.les[quiz.l.id] = 1; save(); const ls = lessons(), nx = ls[ls.indexOf(quiz.l) + 1]; $('#after').innerHTML = nx ? `<a class="btn main" href="#lesson-${nx.id}">次のレッスンへ</a>` : '<a class="btn main" href="#books">帳簿と決算を解く</a>'; }
};
const drill = () => {
  const js = B.journals.filter(q => B.inEra(q, era()));
  const rows = Object.keys(B.topics).map(t => { const qs = js.filter(q => q.topic === t), seen = qs.filter(q => st.q[q.id]), ok = seen.filter(q => st.q[q.id].last).length; return { t, n: qs.length, seen: seen.length, ok }; }).filter(x => x.n);
  const wrong = wrongs().length, wk = B.weakTopics(st.t, era()), isWeak = t => wk.some(x => x.k === t);
  put(`<div class="wrap"><h1>仕訳ドリル</h1><p class="read">全部で${js.length}問。金額は出すたびに変わります。横棒は、最後に解いたとき正解だった問題の割合です。本番型は、計算や請求書の読み取りが入った、試験に近い難しさの問題です。</p>
  <div class="acts"><button class="btn main" data-do="mix">いろいろな分野から10問</button><button class="btn" data-do="hard">本番型を10問</button>${wk.length ? '<button class="btn" data-do="weak">苦手を重点的に10問</button>' : ''}${wrong ? `<button class="btn" data-do="wrong">間違えた問題（${wrong}問）</button>` : ''}</div>
  <ul class="list cols">${rows.map(x => `<li><button class="row" data-do="topic" data-t="${x.t}"><span class="t"><b>${B.topics[x.t]}</b>${isWeak(x.t) ? '<em>苦手</em>' : ''}<span class="bar" style="display:block"><i style="width:${x.ok / x.n * 100}%"></i></span></span><span class="v">${x.ok} / ${x.n}問</span></button></li>`).join('')}</ul></div>`);
};
const books = () => {
  const l = (p, full = 0) => `<ul class="list">${B.books.filter(q => q.part === p && (q.full || 0) === full && B.inEra(q, era())).map(q => `<li><a href="#book-${q.id}"><span class="t"><b>${q.title}</b></span><span class="v ${!st.draft[q.id] && st.bk[q.id] === 100 ? 'pen' : ''}">${st.draft[q.id] ? '途中' : q.id in st.bk ? st.bk[q.id] + '%' : ''}</span></a></li>`).join('')}</ul>`;
  const low = B.books.filter(q => B.inEra(q, era()) && st.bk[q.id] < 80).sort((a, b) => st.bk[a.id] - st.bk[b.id]).slice(0, 5);
  put(`<div class="wrap"><h1>帳簿・決算</h1><p class="read">表を埋める問題です。途中でやめても、入力した内容は残ります。右の数字は、最後に解いたときの正答率です。</p>${low.length ? `<h2>もう一度解きたい問題</h2><ul class="list read">${low.map(q => `<li><a href="#book-${q.id}"><span class="t"><b>${q.title}</b><small>80%未満だった問題</small></span><span class="v pen">${st.bk[q.id]}%</span></a></li>`).join('')}</ul>` : ''}<div class="cols"><section><h2>第2問の対策</h2>${l(2)}</section><section><h2>第3問の対策（決算・基本）</h2>${l(3)}<h2>第3問の対策（決算・本番型）</h2>${l(3, 1)}</section></div></div>`);
};
let bk = null;
const book = id => {
  const q = B.byId[id]; if (!q?.tables || !B.inEra(q, era())) { location.hash = 'books'; return; }
  bk = q;
  put(`<div class="wrap"><a href="#books">問題一覧</a><h1 style="margin-top:10px">${q.title}</h1><form data-f="book"><div id="bk">${bookHTML(q, st.draft[q.id])}</div>${tools}<div class="acts"><button class="btn main">答え合わせ</button>${st.draft[q.id] ? '<button type="button" class="btn" data-do="fresh">入力を消して最初から</button>' : ''}</div></form></div>`);
};
const checkBook = f => {
  const a = readBook(f), g = B.gradeBook(bk, getter(a)), p = Math.round(g.ok / g.all * 100);
  root.classList.remove('peek'); $('.tools', f)?.remove(); st.bk[bk.id] = p; delete st.draft[bk.id]; st.days[today()] = (st.days[today()] || 0) + 1; save();
  $('#bk').innerHTML = `<div class="res" role="status"><h2>${g.all}か所中${g.ok}か所正解</h2></div>${bookHTML(bk, a, true)}<h2>解説</h2>${bookEx(bk)}`;
  $('.acts', f).innerHTML = `<button type="button" class="btn main" data-do="redo">もう一度解く</button><a class="btn" href="#books">問題一覧へ</a>`;
  sums(); calcSync(); scrollTo(0, 0);
};

// ---- 模擬試験 ----
let mk = null, tick = 0;
const build = m => { const x = B.makeMock(m.era, m.seed); return { ...x, js: x.j.map((id, i) => B.issue(id, m.era, (m.seed + i * 7919) | 0)), bs: x.b.map(i => B.byId[i]), cs: B.byId[x.c] }; };
const mock = () => {
  if (st.mock) return mockRun();
  put(`<div class="wrap read"><h1>模擬試験</h1><p>60分、100点満点です。70点以上で合格とします。始めるたびに問題の組み合わせが変わります。</p>
  <ul class="list"><li><div class="row"><span class="t"><b>第1問</b><small>仕訳15問</small></span><span class="v">45点</span></div></li><li><div class="row"><span class="t"><b>第2問</b><small>勘定記入1題と、帳簿や語句から1題</small></span><span class="v">${B.points(era())[1]}点</span></div></li><li><div class="row"><span class="t"><b>第3問</b><small>決算1題</small></span><span class="v">${B.points(era())[2]}点</span></div></li></ul>
  <p class="small">試験時間と合格基準は日商簿記3級と同じです。${era() === 'new' ? '各問の配点は、商工会議所が発表した2027年4月からのものです。' : '各問の配点は、2027年3月までの試験の目安です。'}第2問と第3問の中の細かい配点は公表されていないので、正解した欄の割合で計算します。</p>
  <div class="acts"><button class="btn main" data-do="mockstart">60分で始める</button></div>
  ${st.mocks.length ? `<h2>これまでの点数</h2><ul class="list">${st.mocks.slice().reverse().map(m => `<li><div class="row"><span class="t">${m.d.replace(/-/g, '/')}</span>${m.s >= 70 ? '<span class="han">合格</span>' : ''}<span class="v">${m.s}点</span></div></li>`).join('')}</ul>` : ''}</div>`);
};
const mockRun = (tab = 0) => {
  if (!mk || mk.seed !== st.mock.seed) mk = build(st.mock);
  if (Date.now() >= st.mock.end) return mockEnd(true);
  mk.tab = tab; const a = st.mock.ans, has = k => k in a && JSON.stringify(a[k]).replace(/[\[\]{}",]/g, '');
  const tabs = [...mk.js.map((_, i) => `${i + 1}`), '第2問(1)', '第2問(2)', '第3問'];
  const body = tab < 15 ? `<form class="paper" data-f="mock" style="border:1px solid var(--rule)">${problem(mk.js[tab], `第1問 ${tab + 1} / 15`, true)}${slipForm(mk.js[tab], a[tab])}</form>`
    : `<form data-f="mock"><h2 style="margin-top:0">${(tab < 17 ? mk.bs[tab - 15] : mk.cs).title}</h2>${bookHTML(tab < 17 ? mk.bs[tab - 15] : mk.cs, a[tab])}${tools}</form>`;
  put(`<div class="wrap"><div class="bar2"><span class="time" role="timer" aria-label="残り時間"></span><button class="btn main" data-do="mockend">採点する</button></div><h1 hidden>模擬試験</h1>
  <div class="nums">${tabs.map((t, i) => `<button data-do="tab" data-i="${i}" class="${has(i) ? 'has' : ''}" ${i === tab ? 'aria-current="true"' : ''}>${t}</button>`).join('')}</div>${body}
  <div class="acts">${tab ? `<button class="btn" data-do="tab" data-i="${tab - 1}">前へ</button>` : ''}${tab < 17 ? `<button class="btn main" data-do="tab" data-i="${tab + 1}">次へ</button>` : ''}</div></div>`);
  const now = $('.nums [aria-current]'), box = now.parentNode; box.scrollLeft = now.offsetLeft - box.offsetLeft - (box.clientWidth - now.offsetWidth) / 2;
  clearInterval(tick); const show = () => { const e = $('.time'); if (!e || !st.mock) return clearInterval(tick); const s = Math.max(0, Math.ceil((st.mock.end - Date.now()) / 1000)); e.textContent = `残り ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!s) mockEnd(true); }; show(); tick = setInterval(show, 1000);
};
const mockSave = () => { const f = $('[data-f=mock]'); if (f && st.mock) { st.mock.ans[mk.tab] = mk.tab < 15 ? readSlip(f) : readBook(f); save(); } };
const mockEnd = late => {
  clearInterval(tick); mockSave(); if (!mk || mk.seed !== st.mock.seed) mk = build(st.mock);
  const a = st.mock.ans, sl = i => Array.isArray(a[i]) ? a[i] : [[], []];
  const js = mk.js.map((v, i) => { const [d, c] = sl(i).map(rowsOf), good = B.gradeJournal(v, d, c); learned(v.id, good); return { v, d, c, good }; });
  const bs = [...mk.bs, mk.cs].map((q, i) => ({ q, a: a[15 + i] || {}, g: B.gradeBook(q, getter(a[15 + i] || {})) }));
  bs.forEach(x => st.bk[x.q.id] = Math.round(x.g.ok / x.g.all * 100));
  const r = B.mockScore(js.filter(x => x.good).length, bs.slice(0, 2).map(x => x.g), bs[2].g, mk.era), P = B.points(mk.era);
  st.mocks.push({ d: today(), s: r.total }); st.mocks = st.mocks.slice(-30); st.mock = null; mk = null; save();
  put(`<div class="wrap"><h1>${late ? '時間になりました。' : ''}${r.total >= 70 ? '合格点です' : '合格まであと' + (70 - r.total) + '点'}</h1><p class="score">${r.total}<small>点</small></p>
  <ul class="list read" style="margin-top:20px">${['第1問', '第2問', '第3問'].map((t, i) => `<li><div class="row"><span class="t"><b>${t}</b></span><span class="v">${r.p[i]} / ${P[i]}点</span></div></li>`).join('')}</ul>
  <h2>第1問の答え</h2>${js.map((x, i) => `<details><summary>${i + 1}　${x.good ? '正解' : '<b class="err">不正解</b>'}　${B.topics[x.v.topic]}</summary><div class="read"><p style="margin-top:8px">${text(x.v.text)}</p>${x.good ? '' : `<p class="small">あなたの答え</p>${x.d.length || x.c.length ? entry(x.d.map(([n, v]) => [esc(n), v]), x.c.map(([n, v]) => [esc(n), v])) : '<p>未記入</p>'}<p class="small">正しい答え</p>`}${entry(x.v.dr, x.v.cr)}${explain(x.v)}</div></details>`).join('')}
  ${bs.map((x, i) => `<h2>${i < 2 ? `第2問(${i + 1})` : '第3問'}　${x.q.title}</h2><details><summary>${x.g.all}か所中${x.g.ok}か所正解。答えと解説を見る</summary>${bookHTML(x.q, x.a, true)}${bookEx(x.q)}</details>`).join('')}
  <div class="acts"><a class="btn main" href="#drill">仕訳ドリルへ</a><a class="btn" href="#home">ホームへ</a></div></div>`);
};

const prefs = () => put(`<div class="wrap read"><h1>設定</h1>${whenForm()}
  <p><label for="date">受験日</label><input type="date" id="date" value="${st.date}"></p>
  <h2>出題範囲について</h2><p>日商簿記3級は、2027年4月1日の試験から範囲が変わります。紙の手形と小切手を使う取引がなくなり、売上原価をその都度記録する方法、固定資産の除却と廃棄、定率法が加わります。このアプリは、商工会議所が2026年7月31日に公表した区分表に合わせています。受験前に<a href="https://www.kentei.ne.jp/bookkeeping/exam-list">公式の出題区分表</a>も確認してください。</p>
  <p>2級と1級は準備中です。</p>
  <h2>記録を別の端末へ移す</h2><p>この端末の記録をコピーし、移したい端末でこの画面を開いて貼り付けます。貼り付けた側の記録は置き換わります。</p>
  <textarea id="data" rows="4" aria-label="記録のデータ" placeholder="ここに貼り付ける"></textarea><div class="acts"><button class="btn" data-do="export">記録をコピー</button><button class="btn" data-do="import">貼り付けた記録を読み込む</button></div><p id="msg" role="status"></p>
  <h2>記録を消す</h2><button class="btn" data-do="wipe">すべての記録を消す</button>
  <p class="small" style="margin-top:28px">問題と解説はすべて自作で、難しさと形式は商工会議所が公開しているサンプル問題を参考にしています。日本商工会議所とは関係のない、個人が作ったアプリです。解説は公式資料と照らし合わせて確認していますが、専門家の監修は受けていません。</p></div>`);

const NAV = [['home', 'ホーム'], ['lessons', 'レッスン'], ['drill', '仕訳'], ['books', '帳簿・決算'], ['mock', '模試']];
const ICON = { home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', lessons: 'M12 6c-2-1.6-5-2-8-2v14c3 0 6 .4 8 2 2-1.6 5-2 8-2V4c-3 0-6 .4-8 2zm0 0v14', drill: 'M4 5h16v14H4zM4 9.500h16M12 9.500V19', books: 'M4 4h16v16H4zM4 9h16M4 14.500h16M10 4v16', mock: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4.500l3 1.500M9.500 2.500h5' };
const route = () => {
  const h = location.hash.slice(1) || 'home', [p, id] = h.split('-');
  $('#nav').innerHTML = NAV.map(([k, t]) => `<a href="#${k}" ${k === p || k === p + 's' ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>${t}</a>`).join('');
  if (p !== 'mock') clearInterval(tick);
  if (p !== 'play') calcOn = false; // 続けて解くあいだは、開いた電卓を閉じない
  ({ home, lessons: lessonList, lesson: () => lesson(id), drill, books, book: () => book(id), mock, prefs, apps, play })[p]?.() ?? ($('h1', main) || home());
};
const mixIds = () => { const js = B.shuffle(B.journals.filter(q => B.inEra(q, era())), Math.random); return js.sort((a, b) => (st.q[a.id]?.last === 0 ? 0 : st.q[a.id] ? 2 : 1) - (st.q[b.id]?.last === 0 ? 0 : st.q[b.id] ? 2 : 1)).slice(0, 25).sort(() => Math.random() - .5).slice(0, 10).map(q => q.id); };

// ---- 電卓 ----
const cal = B.calcNew(), calc = $('#calc'), fab = $('#fab');
let calcOn = false, tipped = false, dest = null; // dest＝「入れる」で書き込む欄
calc.innerHTML = '<div class="top"><output><small></small><b>0</b></output><button type="button" class="put" data-c="put">入れる</button><button type="button" class="x" data-c="x" aria-label="電卓を閉じる">閉じる</button></div><div class="keys">'
  + ['7', '8', '9', '÷', 'C', '4', '5', '6', '×', '←', '1', '2', '3', '−', '%', '0', '00', '.', '＋', '＝'].map(x => `<button type="button" data-c="${x}" ${{ C: 'aria-label="すべて消す"', '←': 'aria-label="1文字消す"' }[x] || ''} class="${/[\d.]/.test(x) ? '' : x === '＝' ? 'eq' : 'op'}">${x}</button>`).join('') + '</div>';
const calcDraw = () => {
  $('small', calc).textContent = cal.ex || (!tipped && !cal.has ? '問題の金額を押すと入ります' : dest ? '入力先 ' + dest.getAttribute('aria-label').replace(/の金額$/, '') : '');
  $('b', calc).textContent = B.calcFmt(cal.s);
  $('.put', calc).disabled = !dest || !(cal.has || cal.a !== null) || B.calcVal(cal) === null;
};
const setDest = x => { dest?.classList.remove('dest'); dest = x || null; if (calcOn) dest?.classList.add('dest'); };
// 問題が画面の外にあるあいだは、電卓のボタンを隠す
const seen = new IntersectionObserver(l => fab.classList.toggle('off', !l[l.length - 1].isIntersecting), { rootMargin: '-60px 0px -90px' });
// 画面が変わるたびに、電卓とボタンの出し入れをそろえる
const calcSync = fresh => {
  const f = $('form[data-f]', main), xs = f ? $$('.amt:not(:disabled)', f).filter(x => x.offsetParent) : [], can = !!f && !$('.res', f), open = can && calcOn;
  if (fresh) { B.calcKey(cal, 'C'); seen.disconnect(); fab.classList.remove('off'); if (f) seen.observe(f); }
  calc.hidden = !open; fab.hidden = !can || open; root.classList.toggle('calc-on', open);
  xs.forEach(x => x.inputMode = open ? 'none' : 'numeric'); // 電卓があるときは端末のキーボードを出さない
  if (!xs.includes(dest)) setDest(xs.find(x => !x.value) || xs[0]); else setDest(dest);
  if (!open) dest?.classList.remove('dest');
  root.style.setProperty('--calc', open ? calc.offsetHeight + 'px' : '0px');
  calcDraw(); headSync();
};
// 問題を上に出し入れすると表の位置がずれるので、見ていた欄を同じ高さに戻す
let srcAt = 0;
const hold = fn => {
  const box = $('.src', main); if (!box || innerWidth > 759) return fn();
  const see = $$('form [data-k]', main).find(x => { const r = x.getBoundingClientRect(); return x.offsetParent && r.bottom > 60 && r.top < innerHeight - 130; });
  const y = see?.getBoundingClientRect().top; if (root.matches('.peek,.calc-on')) srcAt = box.scrollTop;
  fn(); box.scrollTop = srcAt;
  const low = getComputedStyle(box).position === 'sticky' ? parseFloat(getComputedStyle(box).top) + box.offsetHeight + 56 : 0;
  if (see) scrollBy(0, see.getBoundingClientRect().top - Math.max(y, low)); else if (low) box.nextElementSibling.scrollIntoView();
  headSync();
};
const calcToggle = on => hold(() => {
  const had = document.activeElement === dest; document.activeElement?.blur?.();
  calcOn = on; calcSync();
  if (on) { calc.focus({ preventScroll: true }); if (had) dest.scrollIntoView({ block: 'nearest' }); } else fab.focus({ preventScroll: true });
});
const calcPress = x => {
  if (x === 'x') return calcToggle(false);
  if (x === 'put') {
    const v = B.calcVal(cal); if ($('.put', calc).disabled) return;
    B.calcKey(cal, '＝'); if (Math.abs(+cal.s - v) > 1e-6) cal.ex = '四捨五入して入れました';
    dest.value = yen(v); dest.dispatchEvent(new Event('change', { bubbles: true })); dest.scrollIntoView({ block: 'nearest' });
  } else B.calcKey(cal, x);
  calcDraw();
};
fab.addEventListener('click', () => calcToggle(true));
calc.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; calcPress(b.dataset.c); if (calcOn && e.detail) calc.focus({ preventScroll: true }); });
calc.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target !== calc && /^(Enter| )$/.test(e.key))) return;
  const x = { '/': '÷', '*': '×', '-': '−', '+': '＋', '=': '＝', Enter: '＝', Backspace: '←', Delete: 'C', Escape: 'x' }[e.key] || (/^[\d.%]$/.test(e.key) ? e.key : '');
  if (x) { e.preventDefault(); calcPress(x); }
});
main.addEventListener('focusin', e => { if (e.target.matches('.amt')) { setDest(e.target); if (calcOn) tipped = true; calcDraw(); } });
main.addEventListener('click', e => { const n = calcOn && !calc.hidden && e.target.closest('.num'); if (n) { tipped = true; calcPress('#' + n.textContent.replace(/\D/g, '')); calc.focus({ preventScroll: true }); } });

// ---- 操作 ----
const acts = {
  addrow: b => { const f = b.closest('form'), a = readSlip(f), v = f.dataset.f === 'mock' ? mk.js[mk.tab] : run.cur, n = a[0].length + 1; const box = document.createElement('div'); box.innerHTML = slipForm(v, a, n); $('.je', f).replaceWith($('.je', box)); if (n >= 5) b.remove(); sums(); calcSync(); },
  review: () => start(due().slice(0, 20), '今日の復習', 'home'),
  calc: () => calcToggle(true),
  peek: b => hold(() => { b.textContent = root.classList.toggle('peek') ? '問題を閉じる' : '問題を見る'; headSync(); }),
  step: b => { const s = b.closest('.steps'), i = +b.dataset.i; $$('.step', s).forEach((x, n) => x.hidden = n !== i); $$('.tabs button', s).forEach((x, n) => x.setAttribute('aria-pressed', n === i)); calcSync(); s.scrollIntoView(); },
  mix: () => start(mixIds(), '仕訳10問', location.hash === '#drill' ? 'drill' : 'home'),
  wrong: () => start(B.shuffle(wrongs(), Math.random).slice(0, 20).map(q => q.id), '間違えた問題', location.hash === '#drill' ? 'drill' : 'home'),
  weak: () => start(B.weakSet(st.q, st.t, era(), Math.random), '苦手を10問', location.hash === '#drill' ? 'drill' : 'home'),
  hard: () => start(B.shuffle(B.journals.filter(q => q.id[0] === 'x' && B.inEra(q, era())), Math.random).slice(0, 10).map(q => q.id), '本番型10問', 'drill'),
  topic: b => start(B.shuffle(B.journals.filter(q => q.topic === b.dataset.t && B.inEra(q, era())), Math.random).map(q => q.id), B.topics[b.dataset.t], 'drill'),
  again: () => start([...new Set(run.miss)], 'もう一度', run.back, run.lesson),
  lessonjs: () => start(quiz.js, quiz.l.title, 'lessons', quiz.l.id),
  pick, redo: () => book(bk.id), fresh: async () => { if (await ask('この問題に入れた内容を消しますか？', '消す')) { delete st.draft[bk.id]; save(); book(bk.id); } },
  mockstart: () => { const e = era(), n = seed(); st.mock = { era: e, seed: n, ids: B.mockIds(e, n), end: Date.now() + 36e5, ans: {} }; mk = null; save(); mockRun(); },
  tab: b => { mockSave(); mockRun(+b.dataset.i); },
  mockend: async () => { mockSave(); const n = 18 - Object.values(st.mock.ans).filter(x => JSON.stringify(x).replace(/[\[\]{}",]/g, '')).length; if (await ask(n ? `まだ${n}題が空欄です。採点しますか？` : '採点しますか？', '採点する') && st.mock) mockEnd(); },
  export: async () => { const t = JSON.stringify(st); $('#data').value = t; try { await navigator.clipboard.writeText(t); $('#msg').textContent = 'コピーしました。'; } catch { $('#data').select(); $('#msg').textContent = '上の文字をすべて選んでコピーしてください。'; } },
  import: async () => { let o; try { o = JSON.parse($('#data').value); if (!o || !o.q || typeof o.q !== 'object' || B.foreign(o)) throw 0; } catch { $('#msg').textContent = '読み込めませんでした。このアプリの記録か、コピーした文字が途中で切れていないか確認してください。'; return; } if (await ask('この端末の記録を、貼り付けた記録に置き換えますか？', '置き換える')) { st = clean(o); mk = null; save(); prefs(); $('#msg').textContent = '読み込みました。'; } },
  wipe: async () => { if (await ask('学習記録と設定をすべて消します。元に戻せません。', '消す')) { st = blank(); mk = null; save(); prefs(); } }
};
main.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) acts[b.dataset.do](b); });
main.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (f.dataset.f === 'slip') { if (location.hash !== '#play' && run.done) acts.mix(); else check(f); } else if (f.dataset.f === 'book') checkBook(f); });
main.addEventListener('input', e => { const x = e.target; if (!x.matches('.amt') || e.isComposing) return; const end = x.selectionStart === x.value.length, t = x.value.normalize('NFKC').replace(/\D/g, '').slice(0, 12), v = t ? yen(+t) : ''; if (v !== x.value) { const back = x.value.length - x.selectionStart; x.value = v; const p = end ? v.length : Math.max(0, v.length - back); x.setSelectionRange(p, p); } });
main.addEventListener('input', sums); main.addEventListener('change', sums);
main.addEventListener('compositionend', e => { const x = e.target; if (x.matches('.amt')) { const t = x.value.normalize('NFKC').replace(/\D/g, '').slice(0, 12); x.value = t ? yen(+t) : ''; } });
main.addEventListener('change', e => {
  const x = e.target;
  if (x.name === 'when') { st.when = x.value; save(); if (location.hash === '#prefs') return; home(); }
  else if (x.id === 'date') { st.date = /^\d{4}-\d{2}-\d{2}$/.test(x.value) ? x.value : ''; if (st.date) st.when = B.eraFor(st.date); save(); $$('[name=when]').forEach(r => r.checked = r.value === st.when); }
  else if (x.closest('[data-f=mock]')) mockSave();
  else if (x.closest('[data-f=book]')) { const a = readBook(x.form); if (Object.keys(a).length) st.draft[bk.id] = a; else delete st.draft[bk.id]; save(); }
});
// Enterは送信ではなく次の欄へ
main.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('.amt')) { e.preventDefault(); const f = $$('select,input,button:not([data-do])', e.target.form); f[f.indexOf(e.target) + 1]?.focus(); } });
addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
