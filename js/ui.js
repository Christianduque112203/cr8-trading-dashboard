// Shared building blocks: names, icons, charts, dialogs, login and the page frame.
const FEEDBACK_PREFIX = 'Feedback: ';
const { RISK_LIMIT_PCT, MIN_RANKED_TRADES, pnlOf, byTime, brokeRules, gradeOf } = Calc;
const equityOf = Calc.curve;
const computeScore = (trades, code) => Calc.rankScore(trades.filter(t => t.trader_code === code));

const TIERS = [
  { name: 'Retail', minTrades: 0, minScore: 0 },
  { name: 'Developing', minTrades: 10, minScore: 60 },
  { name: 'Professional', minTrades: 25, minScore: 70 },
  { name: 'Institution', minTrades: 50, minScore: 78 },
  { name: 'Portfolio Manager', minTrades: 90, minScore: 84 },
  { name: 'Fund Manager', minTrades: 140, minScore: 88 },
  { name: 'Legacy', minTrades: 200, minScore: 92 }
];
const computeTier = (trades, code) => tierOf(computeScore(trades, code));
function tierOf(s) {
  let currentIndex = 0;
  TIERS.forEach((tier, i) => { if (s.total >= tier.minTrades && s.score >= tier.minScore) currentIndex = i; });
  return { ...TIERS[currentIndex], currentIndex, total: s.total, score: s.score, next: TIERS[currentIndex + 1] || null };
}

const r1 = n => Calc.round(n, 1), r2 = n => Calc.round(n, 2);
const pct = n => { const v = r2(n); return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v) + '%'; };
const rText = r => { const v = r2(r); return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v) + 'R'; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const wl = n => n > 0 ? 'up' : n < 0 ? 'down' : 'soft';
const usd = (n, d) => (n < 0 ? '\u2212' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const signed = n => (n > 0 ? '+' : '') + usd(n);
const niceDate = (iso, opts) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', opts || { day: 'numeric', month: 'short', year: 'numeric' });
const gradeTag = t => { const q = Math.round(Calc.execution(t).total); return `<span class="grade ${gradeOf(q)}" title="${q} out of 100">${gradeOf(q)}</span>`; };

const sessionOfTrade = Calc.sessionOf;

function computeBadges(trades, code) {
  const t = trades.filter(tr => tr.trader_code === code).sort(byTime);
  const total = t.length;
  const net = t.reduce((a, tr) => a + pnlOf(tr), 0);
  const losses = t.filter(tr => tr.result === 'loss');
  let run = 0, bestRun = 0, lossRun = 0, reset = false, cum = 0, dipped = false;
  t.forEach(tr => {
    run = tr.emotional ? 0 : run + 1; bestRun = Math.max(bestRun, run);
    if (lossRun >= 3 && !tr.emotional) reset = true;
    lossRun = tr.result === 'loss' ? lossRun + 1 : 0;
    cum += pnlOf(tr); if (cum < 0) dipped = true;
  });
  const rr = t.map(tr => String(tr.risk_reward || '').match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/)).filter(m => m && +m[1] > 0).map(m => m[2] / m[1]);
  const uniq = k => new Set(t.map(tr => (tr[k] || '').trim().toUpperCase()).filter(Boolean)).size;
  const hours = t.map(tr => String(tr.trade_time || '').slice(0, 5)).filter(x => x && x !== '00:00').map(x => parseInt(x, 10));
  const graded = t.filter(tr => Calc.execution(tr).total >= 80).length;
  const b = (id, mark, name, desc, unlocked) => ({ id, mark, name, desc, unlocked });
  return [
    b('first', '1', 'First blood', 'Log your first trade', total >= 1),
    b('ten', '10', 'Committed', 'Log 10 trades', total >= 10),
    b('twentyfive', '25', 'Grinder', 'Log 25 trades', total >= 25),
    b('fifty', '50', 'Veteran', 'Log 50 trades', total >= 50),
    b('hundred', '100', 'Institution', 'Log 100 trades', total >= 100),
    b('streak5', 'link', 'Iron will', 'Follow your rules 5 trades in a row', bestRun >= 5),
    b('discipline10', 'shield', 'Disciplined mind', 'Follow your rules 10 trades in a row', bestRun >= 10),
    b('streak10', 'peak', 'Unstoppable', 'Follow your rules 20 trades in a row', bestRun >= 20),
    b('fulldiscipline', 'check', 'Rule follower', 'No broken rules across 20 or more trades', total >= 20 && t.every(tr => !tr.emotional)),
    b('capitalguard', 'lock', 'Capital guard', `Keep 10 losses at ${RISK_LIMIT_PCT}% or less, with none bigger`, losses.length >= 10 && losses.every(tr => Math.abs(pnlOf(tr)) <= RISK_LIMIT_PCT)),
    b('riskmanager', 'calc', 'Risk manager', 'Average 1:2 or better across 5 trades', rr.length >= 5 && rr.reduce((a, x) => a + x, 0) / rr.length >= 2),
    b('sharpshooter', 'target', 'Sharpshooter', 'Score 80 or more on 10 trades', graded >= 10),
    b('comeback', 'reset', 'Clear head', 'Follow your rules right after 3 losses in a row', reset),
    b('phoenix', 'recover', 'Phoenix', 'Climb back above zero after a drawdown', dipped && net > 0),
    b('greengain', 'up', 'In profit', 'Be up overall after 10 or more trades', total >= 10 && net > 0),
    b('consistency', 'today', 'Consistency', 'Log trades on 5 different days', new Set(t.map(tr => tr.trade_date)).size >= 5),
    b('diversified', 'market', 'Diversified', 'Trade 3 different instruments', uniq('instrument') >= 3),
    b('strategist', 'branch', 'Strategist', 'Use 3 different setups', uniq('strategy') >= 3),
    b('earlyriser', 'sun', 'Early riser', 'Log a trade taken before 7 AM', hours.some(h => h < 7)),
    b('nightowl', 'moon', 'Night owl', 'Log a trade taken after 9 PM', hours.some(h => h >= 21))
  ];
}

// ===================== Drawn icons =====================
const ICONS = {
  today: '<path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  mine: '<path d="M5 3h11v14H5zM5 3v14M8 7h5M8 10h5"/>',
  charts: '<path d="M5 3v3M5 12v4M3.5 6h3v6h-3zM10 6v2M10 14v3M8.5 8h3v6h-3zM15 2v2M15 10v3M13.500 4h3v6h-3z"/>',
  watch: '<path d="M2 10l4-4.500h8l4 4.500-4 4.500H6z"/><path d="M8 8h4v4H8z"/>',
  calc: '<path d="M10 3v14M6 17h8M3 6h14M3 6l-1.500 5h4zM17 6l-2.500 5h4z"/>',
  progress: '<path d="M3 17v-4h3.500v4zM8.300 17V9h3.500v8zM13.500 17V4H17v13z"/>',
  board: '<path d="M3 17v-6h4.500v6M7.500 17V5h5v12M12.500 17V9H17v8z"/>',
  market: '<path d="M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM2.500 10h15M10 2.500c-4 4-4 11 0 15M10 2.500c4 4 4 11 0 15"/>',
  profile: '<path d="M7 3h6v6H7zM3 17v-5h14v5"/>',
  more: '<path d="M3 6h14M3 10h14M3 14h14"/>',
  out: '<path d="M8 3H3v14h5M8 10h9M14 7l3 3-3 3"/>',
  share: '<path d="M10 12V3M7 6l3-3 3 3M4 10v7h12v-7"/>',
  save: '<path d="M10 3v9M7 9l3 3 3-3M4 14v3h12v-3"/>',
  close: '<path d="M5 5l10 10M15 5L5 15"/>',
  check: '<path d="M4 10.500l4 4 8-9"/>',
  flag: '<path d="M5 17V3h10l-3 4 3 4H5"/>',
  left: '<path d="M12 4l-6 6 6 6"/>', right: '<path d="M8 4l6 6-6 6"/>',
  camera: '<path d="M3 6h3l1.500-2h5L14 6h3v10H3zM8 9h4v4H8z"/>',
  plane: '<path d="M17.500 3L2.500 9l5 2 2 5.500zM7.500 11l10-8"/>',
  insta: '<path d="M3 3h14v14H3zM7 7h6v6H7zM14.500 5.500v0"/>',
  mail: '<path d="M2.500 4.500h15v11h-15zM2.500 5l7.500 6 7.500-6"/>',
  note: '<path d="M3 4h14v9H9l-4 4v-4H3z"/>',
  link: '<path d="M8 6H3v6h5M12 8h5v6h-5M6 9h5M9 11h5"/>',
  shield: '<path d="M10 2.500l6.500 2V10c0 4-3 6-6.500 7.500C6.500 16 3.500 14 3.500 10V4.500zM7 10l2.200 2.200L13 8"/>',
  peak: '<path d="M2 16l6-11 3 5 2-3 5 9z"/>',
  lock: '<path d="M4 9h12v8H4zM6.500 9V5.500l1.500-2h4l1.500 2V9M10 12v2"/>',
  target: '<path d="M4 10a6 6 0 1012 0 6 6 0 10-12 0M10 2v4M10 14v4M2 10h4M14 10h4"/>',
  reset: '<path d="M16 10a6 6 0 11-2-4.500M14.500 2v4h-4"/>',
  recover: '<path d="M2 6l4 7 3-3 3 4 6-11M14 3h4v4"/>',
  up: '<path d="M4 16L16 4M8 4h8v8"/>',
  branch: '<path d="M4 3v14M4 10h6l4-5M10 10l4 5M14 3h3v3M14 17h3v-3"/>',
  sun: '<path d="M2 15h16M5 15a5 5 0 0110 0M10 3v4M3.500 6.500L6 9M16.500 6.500L14 9"/>',
  moon: '<path d="M15.500 12.500A6.500 6.500 0 018 4.300 6.500 6.500 0 1015.500 12.500z"/>',
  brief: '<path d="M3 4h14v12H3zM6 8h5M6 11h8M14 7v2"/>', econ: '<path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4M6.500 13h2M11 13h3"/>',
  tv: '<path d="M4 3v3M4 12v3M2.500 6h3v6h-3zM10 5v2M10 13v3M8.500 7h3v6h-3zM16 3v2M16 11v3M14.500 5h3v6h-3z"/>', perf: '<path d="M3 3v14h14M6 13l3-4 3 2 5-6"/>', risk: '<path d="M10 3l8 14H2zM10 8v4M10 14.500v.5"/>',
  chal: '<path d="M5 17V3h10l-3 4 3 4H5"/>', report: '<path d="M4 2.500h12v15H4zM7 13v-3M10 13V7M13 13V9"/>', prop: '<path d="M3 17h14M4.500 17V8M8 17V8M12 17V8M15.500 17V8M2.500 8L10 3l7.500 5z"/>', sim: '<path d="M3 15c4 0 5-9 14-11M3 15c5 0 7-3 14-4M3 15c5 0 8 1 14 2"/>',
  rmc: '<path d="M10 2.500l6.500 2V10c0 4-3 6-6.500 7.500C6.500 16 3.500 14 3.500 10V4.500zM10 6.500v4M10 13v.5"/>', edit: '<path d="M4 13.500V16h2.500L16 6.500 13.500 4zM11.500 6l2.500 2.500"/>', box: '<path d="M3 4h14v4H3zM4.500 8v8h11V8M8 11h4"/>',
  strat: '<path d="M3 10h4l3-5 3 10 2-5h2"/>', behav: '<path d="M7 17v-3H5v-3l-1.500-1L5 7c0-3 2-4.500 5-4.500S16 5 16 8c0 2.500-1.500 4-2.500 5v4"/>', score: '<path d="M10 3a7 7 0 107 7M10 3v7l5-3"/>', news: '<path d="M3 8v4h3l8 4V4L6 8zM17 8v4"/>',
  settings: '<path d="M3 6h8M15 6h2M3 14h2M9 14h8M11 4h4v4h-4zM5 12h4v4H5z"/>', down: '<path d="M5 8l5 5 5-5"/>', skip: '<path d="M4 10h12"/>', link2: '<path d="M8 4h8v8M16 4L6 14"/>',
  bell: '<path d="M3 8v4h3l8 4V4L6 8zM17 8v4"/>',
  key: '<path d="M3 8h6v5H3zM9 10.500h8v3M14 10.500v2"/>'
};
const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 20 20" aria-hidden="true">${ICONS[n] || ''}</svg>`;
// Rank insignia: one more rising candle per rank
function tierMark(i, size, tight) {
  const n = i + 1, w = 34, bw = 3, gap = 1.800, x0 = (w - (n * bw + (n - 1) * gap)) / 2;
  let s = '', topY = 30;
  for (let k = 0; k < n; k++) { const h = 7 + k * 2, y = 24 - k * 2.600 - h + 3; topY = Math.min(topY, y); s += `<rect x="${r2(x0 + k * (bw + gap))}" y="${r2(y)}" width="${bw}" height="${h}"/>`; }
  if (tight) { const tw = n * bw + (n - 1) * gap, th = 27 - topY; return `<svg viewBox="${r2(x0)} ${r2(topY)} ${r2(tw)} ${r2(th)}" height="${size}" width="${Math.round(size * tw / th)}" fill="currentColor" aria-hidden="true">${s}</svg>`; }
  return `<svg viewBox="0 0 34 30" width="${size || 34}" height="${Math.round((size || 34) * 30 / 34)}" fill="currentColor" aria-hidden="true">${s}</svg>`;
}

// ===================== Charts (drawn here, no outside library) =====================
const UP = '#7fb58c', DOWN = '#d27263', INK = '#8d8676', GRID = '#24211c';
function mountChart(el, draw) {
  if (!el) return;
  let w = 0;
  const go = () => { const nw = Math.floor(el.clientWidth); if (nw > 0 && nw !== w) { w = nw; draw(nw); } };
  go();
  if (window.ResizeObserver) new ResizeObserver(go).observe(el);
}
function niceTicks(lo, hi) {
  const span = hi - lo || 1, raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(r2(v)); return out;
}

// The account as candles: each trade opens where the last one closed.
function equityCandles(el, trades, opts) {
  const o = { height: 300, ...opts };
  mountChart(el, W => {
    const all = equityOf(trades).pts;
    const H = W < 520 ? Math.min(o.height, 230) : o.height, R = 46, T = 10, B = 20;
    const max = Math.max(8, Math.floor((W - R) / 7));
    const pts = all.slice(-max);
    const hidden = all.length - pts.length;
    let lo = Math.min(0, ...pts.map(p => Math.min(p.open, p.close))), hi = Math.max(0, ...pts.map(p => Math.max(p.close, p.peak)));
    const pad = (hi - lo || 1) * .08; lo -= pad; hi += pad;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const slot = Math.min(30, (W - R) / pts.length), bw = Math.max(3, Math.min(16, slot * .64));
    const x = i => i * slot + slot / 2;
    const grid = niceTicks(lo, hi).map(v => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#5a5346' : '#24211c'}"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" fill="#8d8676" font-size="13" style="font-stretch:84%">${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v)}%</text>`).join('');
    const peak = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i) - slot / 2} ${y(p.peak)}H${x(i) + slot / 2}`).join('');
    const bodies = pts.map((p, i) => {
      const up = p.close >= p.open, top = Math.min(y(p.open), y(p.close)), h = Math.max(2, Math.abs(y(p.open) - y(p.close)));
      const body = up ? `<rect x="${x(i) - bw / 2}" y="${top}" width="${bw}" height="${h}" fill="${UP}"/>`
        : `<rect x="${x(i) - bw / 2 + .75}" y="${top + .75}" width="${Math.max(1, bw - 1.5)}" height="${Math.max(1, h - 1.5)}" fill="#12110f" stroke="${DOWN}" stroke-width="1.5"/>`;
      return body + (brokeRules(p.t) ? `<rect x="${x(i) - bw / 2}" y="${H - B + 6}" width="${bw}" height="4" fill="#f3eee1"/>` : '');
    }).join('');
    const hits = pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${x(i) - slot / 2}" y="0" width="${slot}" height="${H}" fill="transparent"/>`).join('');
    const e = equityOf(trades);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Account change over ${plural(trades.length, 'trade')}: now ${pct(e.net)}, deepest drop ${r2(e.maxDD)}%">${grid}<path d="${peak}" fill="none" stroke="#8d8676" stroke-width="1.250" stroke-dasharray="3 3"/>${bodies}${hits}</svg><div class="tip" hidden></div>${hidden ? `<p class="small muted">Showing your last ${pts.length} trades.</p>` : ''}`;
    const tip = el.querySelector('.tip');
    el.querySelectorAll('.hit').forEach(h => {
      const p = pts[+h.dataset.i];
      h.onmouseenter = () => {
        tip.hidden = false;
        tip.innerHTML = `<b>${esc(p.t.instrument || 'Trade')}</b> <span class="${wl(pnlOf(p.t))}">${pct(pnlOf(p.t))}</span><br><span class="soft">${niceDate(p.t.trade_date)}, total ${pct(p.close)}</span>${brokeRules(p.t) ? '<br><span class="ivory">Broke a rule</span>' : ''}`;
        tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(+h.dataset.i) - tip.offsetWidth / 2)) + 'px';
        tip.style.top = Math.max(0, Math.min(y(p.open), y(p.close)) - tip.offsetHeight - 10) + 'px';
      };
      h.onmouseleave = () => { tip.hidden = true; };
      h.onclick = () => openTradeDetail(p.t, o.mentor);
    });
  });
}
const CANDLE_KEY = `<div class="key"><span><i class="kw"></i>Win</span><span><i class="kl"></i>Loss</span><span><i class="kf"></i>Broke a rule</span><span><i class="kh"></i>Your high point</span></div>`;

// Line or area over time. Points: { label, y, note }
function lineChart(el, pts, o) {
  mountChart(el, W => {
    const H = W < 520 ? 230 : o.height || 300, R = o.money ? 68 : 50, T = 12, B = 24, ys = pts.map(p => p.y);
    let lo = Math.min(0, ...ys, ...(o.range || [])), hi = Math.max(0, ...ys, ...(o.range || [])); const pad = (hi - lo || 1) * .08; if (hi > 0) hi += pad; if (lo < 0) lo -= pad; if (hi === lo) hi = 1;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B), x = i => pts.length < 2 ? (W - R) / 2 : 3 + i * (W - R - 6) / (pts.length - 1);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y(p.y))}`).join(''), last = pts.length - 1, marks = last < 1 ? [0] : W < 520 ? [0, last] : [0, Math.round(last / 2), last];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.label)}">${niceTicks(lo, hi).map(v => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#5a5346' : GRID}"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" fill="${INK}" font-size="13">${o.money ? usd(v, 0) : (v < 0 ? '\u2212' : '') + Math.abs(v) + '%'}</text>`).join('')}<path d="${d}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z" fill="${o.color}" opacity=".13"/><path d="${d}" fill="none" stroke="${o.color}" stroke-width="2"/>${[...new Set(marks)].map(i => `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === last ? 'end' : 'middle'}" fill="${INK}" font-size="13">${esc(pts[i].label)}</text>`).join('')}<line class="cur" y1="${T}" y2="${H - B}" stroke="#6d6759" visibility="hidden"/><rect class="cap" width="${W - R}" height="${H}" fill="transparent"/></svg><div class="tip" hidden></div>`;
    const tip = el.querySelector('.tip'), cur = el.querySelector('.cur'), cap = el.querySelector('.cap');
    const show = e => { const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(last, Math.round((e.clientX - r.left - 3) / ((W - R - 6) / Math.max(1, last))))), p = pts[i]; tip.hidden = false; cur.setAttribute('visibility', 'visible'); cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); tip.innerHTML = `<b>${esc(p.label)}</b><br>${p.note}`; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(0, y(p.y) - tip.offsetHeight - 12) + 'px'; };
    cap.onpointermove = show; cap.onpointerdown = show; cap.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
  });
}
// Bars above and below zero. Items: { label, y, note, day }
function barChart(el, items, o) {
  mountChart(el, W => {
    const H = W < 520 ? 230 : o.height || 300, R = 50, T = 12, B = 24, list = o.keepAll ? items : items.slice(-Math.max(8, Math.floor((W - R) / 9)));
    let lo = Math.min(0, ...list.map(i => i.y)), hi = Math.max(0, ...list.map(i => i.y)); const pad = (hi - lo || 1) * .08; if (hi > 0) hi += pad; if (lo < 0) lo -= pad;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B), slot = Math.min(o.wide ? 120 : 44, (W - R) / list.length), bw = Math.max(4, slot * .66), x = i => i * slot + slot / 2, every = o.keepAll ? 1 : Math.ceil(list.length / (W < 520 ? 3 : 7));
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.label)}">${niceTicks(lo, hi).filter(v => !o.count || v % 1 === 0).map(v => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#5a5346' : GRID}"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" fill="${INK}" font-size="13">${o.count ? v : (v < 0 ? '\u2212' : '') + Math.abs(v) + '%'}</text>`).join('')}${o.mark && o.mark > lo ? `<line x1="0" x2="${W - R}" y1="${y(o.mark)}" y2="${y(o.mark)}" stroke="#cda349" stroke-dasharray="4 4"/>` : ''}${list.map((b, i) => { const c = b.color || (b.y >= 0 ? UP : DOWN), h = Math.max(b.y ? 2 : 0, Math.abs(y(b.y) - y(0))); return `<rect x="${r1(x(i) - bw / 2)}" y="${r1(Math.min(y(b.y), y(0)))}" width="${r1(bw)}" height="${r1(h)}" fill="${c}"/>${i % every === 0 ? `<text x="${i === 0 && !o.keepAll ? 0 : r1(x(i))}" y="${H - 4}" text-anchor="${i === 0 && !o.keepAll ? 'start' : 'middle'}" fill="${INK}" font-size="13">${esc(b.label)}</text>` : ''}<rect class="hit" data-i="${i}" x="${r1(x(i) - slot / 2)}" width="${r1(slot)}" height="${H}" fill="transparent"/>`; }).join('')}</svg><div class="tip" hidden></div>`;
    const tip = el.querySelector('.tip');
    el.querySelectorAll('.hit').forEach(h => { const i = +h.dataset.i, b = list[i]; h.onpointerenter = () => { tip.hidden = false; tip.innerHTML = b.note; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(0, Math.min(y(b.y), y(0)) - tip.offsetHeight - 10) + 'px'; }; h.onpointerleave = () => { tip.hidden = true; }; if (b.day) { h.style.cursor = 'pointer'; h.onclick = () => openDay(b.day); } else h.style.cursor = 'default'; });
  });
}
// Year by month grid
function monthHeat(el, trades) {
  const m = Object.fromEntries(Calc.byMonth(trades).map(x => [x.key, x])), years = [...new Set(Object.keys(m).map(k => k.slice(0, 4)))].sort().reverse(), top = Math.max(1, ...Object.values(m).map(x => Math.abs(x.net)));
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  el.innerHTML = `<div class="heat"><table><thead><tr><th scope="col">Year</th>${M.map(x => `<th scope="col">${x}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${years.map(y => `<tr><th scope="row">${y}</th>${M.map((_, i) => { const x = m[`${y}-${String(i + 1).padStart(2, '0')}`]; return x ? `<td style="--i:${r2(Math.abs(x.net) / top)}" class="${x.net >= 0 ? 'hw' : 'hl'}" title="${plural(x.n, 'trade')}"><b>${pct(r1(x.net))}</b></td>` : '<td></td>'; }).join('')}<td class="tot"><b class="${wl(Calc.compound(trades.filter(t => t.trade_date.startsWith(y)).map(pnlOf)))}">${pct(r1(Calc.compound(trades.filter(t => t.trade_date.startsWith(y)).map(pnlOf))))}</b></td></tr>`).join('')}</tbody></table></div>`;
}

// Spread of simulated outcomes: a band with its middle line
function bandChart(el, pts, label) {
  mountChart(el, W => {
    const H = W < 520 ? 230 : 280, R = 54, T = 12, B = 24, all = pts.flatMap(p => [p.low, p.high]); let lo = Math.min(0, ...all), hi = Math.max(0, ...all); const pad = (hi - lo || 1) * .08; if (hi > 0) hi += pad; if (lo < 0) lo -= pad; if (hi === lo) hi = 1;
    const y = v => r1(T + (hi - v) / (hi - lo) * (H - T - B)), last = pts.length - 1, x = i => r1(2 + i * (W - R - 4) / Math.max(1, last)), line = k => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p[k])}`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(label)}: middle ${pct(r1(pts[last].mid))}, 8 of 10 between ${pct(r1(pts[last].low))} and ${pct(r1(pts[last].high))}">${niceTicks(lo, hi).map(v => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#5a5346' : GRID}"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" fill="${INK}" font-size="13">${v < 0 ? '\u2212' : ''}${Math.abs(v)}%</text>`).join('')}<path d="${line('high')}${pts.slice().reverse().map((p, i) => `L${x(last - i)} ${y(p.low)}`).join('')}Z" fill="#cda349" opacity=".2"/><path d="${line('mid')}" fill="none" stroke="#f4dc92" stroke-width="2"/><text x="2" y="${H - 5}" fill="${INK}" font-size="13">Start</text><text x="${W - R}" y="${H - 5}" text-anchor="end" fill="${INK}" font-size="13">${pts[last].trade} trades</text><line class="cur" y1="${T}" y2="${H - B}" stroke="#8d8676" visibility="hidden"/><rect class="cap" width="${W - R}" height="${H}" fill="transparent"/></svg><div class="tip" hidden></div>`;
    const tip = el.querySelector('.tip'), cur = el.querySelector('.cur'), cap = el.querySelector('.cap'), show = e => { const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(last, Math.round((e.clientX - b.left) / ((W - R) / Math.max(1, last))))), p = pts[i]; cur.setAttribute('visibility', 'visible'); cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); tip.hidden = false; tip.innerHTML = `<b>After ${plural(p.trade, 'trade')}</b><br>Middle ${pct(r1(p.mid))}<br><span class="soft">${pct(r1(p.low))} to ${pct(r1(p.high))}</span>`; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = '4px'; };
    cap.onpointermove = show; cap.onpointerdown = show; cap.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
  });
}

// A 0 to 100% trend line
function trendLine(el, values, label, unit) {
  const u = unit == null ? '%' : unit;
  mountChart(el, W => {
    const H = 170, R = 42, T = 8, B = 10, y = v => T + (100 - v) / 100 * (H - T - B), step = values.length > 1 ? (W - R - 8) / (values.length - 1) : 0, x = i => 4 + i * step;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${r2(x(i))} ${r2(y(v))}`).join(''), last = values.length - 1;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" width="100%" role="img" aria-label="${esc(label)}: now ${values[last]}${u}">${[0, 50, 100].map(v => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2721"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" fill="#8d8676" font-size="13">${v}${u}</text>`).join('')}<path d="${d}" fill="none" stroke="#cda349" stroke-width="2"/><rect x="${x(last) - 4}" y="${y(values[last]) - 4}" width="8" height="8" fill="#f4dc92"/></svg>`;
  });
}
const meter = (label, val, note, cls) => `<div class="meter"><div><span>${label}</span><b class="num">${note != null ? note : val}</b></div><div class="bar ${cls || ''}"><i style="width:${Math.max(0, Math.min(100, val))}%"></i></div></div>`;
const empty = (title, text, btn) => `<div class="noshot tall"><h2>${title}</h2><p>${text}</p>${btn ? `<button class="btn-gold" data-go="log" style="margin-top:8px">${ic('plus')}Log a trade</button>` : ''}</div>`;

// ===================== Dialogs =====================
function openDialog(html, o) {
  const d = document.createElement('dialog');
  d.innerHTML = html;
  const opt = o || {};
  if (opt.width) d.style.width = `min(${opt.width}px, 100vw)`;
  document.body.appendChild(d);
  const close = () => { d.close(); };
  d.addEventListener('close', () => { d.remove(); if (opt.onClose) opt.onClose(); });
  d.addEventListener('cancel', e => { if (opt.guard && opt.guard()) e.preventDefault(); });
  d.addEventListener('mousedown', e => { if (e.target === d && !(opt.guard && opt.guard())) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
  d.querySelectorAll('[data-close]').forEach(b => { b.onclick = close; });
  d.showModal();
  d.scrollTop = 0;
  return { el: d, close, $: s => d.querySelector(s), $$: s => d.querySelectorAll(s) };
}
const dlgHead = (title, sub, extra) => `<div class="dh"><div><h2>${title}</h2>${sub ? `<p class="small soft">${sub}</p>` : ''}</div>${extra || ''}<button class="btn-icon btn-plain" data-close aria-label="Close">${ic('close')}</button></div>`;
function toast(text) {
  document.querySelectorAll('.saved').forEach(e => e.remove());
  const t = document.createElement('div'); t.className = 'saved'; t.setAttribute('role', 'status'); t.innerHTML = ic('check') + esc(text);
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}

const SOCIAL = `<div class="social">
  <a href="https://t.me/CR8TORCRYPTO" target="_blank" rel="noopener" title="CR8TOR on Telegram" aria-label="CR8TOR on Telegram">${ic('plane')}</a>
  <a href="https://www.instagram.com/cr8trading" target="_blank" rel="noopener" title="CR8 Trading on Instagram" aria-label="CR8 Trading on Instagram">${ic('insta')}</a>
  <a href="mailto:cr8trading01@gmail.com" title="Email CR8 Trading" aria-label="Email CR8 Trading">${ic('mail')}</a></div>`;
const CONTACTS = `<p class="soft">Telegram: <a href="https://t.me/CR8TORCRYPTO" target="_blank" rel="noopener">@CR8TORCRYPTO</a>, <a href="https://t.me/nikitatrades" target="_blank" rel="noopener">@nikitatrades</a>, <a href="https://t.me/indigoETH" target="_blank" rel="noopener">@indigoETH</a><br>Instagram: <a href="https://www.instagram.com/cr8trading" target="_blank" rel="noopener">@cr8trading</a><br>Email: <a href="mailto:cr8trading01@gmail.com">cr8trading01@gmail.com</a></p>`;
const RISK_LINE = '<p class="disc">Trading involves risk. Past performance does not guarantee future results.</p>';

// ===================== Login =====================
function stopLive() { [_marketInterval, _cryptoInterval, _fearGreedInterval, _marketPulseInterval, _classInterval].forEach(i => i && clearInterval(i)); _marketInterval = _cryptoInterval = _fearGreedInterval = _marketPulseInterval = _classInterval = null; }
function gate(html) { stopLive(); document.querySelectorAll('dialog').forEach(d => d.remove()); app.innerHTML = `<div class="gate"><div class="art" role="img" aria-label="CR8 Trading. Create. Refine. Elevate."></div><div class="in">${html}</div></div>`; scrollTo(0, 0); }

function renderLogin() {
  gate(`
    <h1>Trading journal</h1>
    <p class="soft" style="margin:6px 0 22px">Enter the code your mentor gave you.</p>
    <label for="loginCode">Trader code</label>
    <input id="loginCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CR8-" />
    <p id="loginMsg" class="err" role="status"></p>
    <label class="keep"><input type="checkbox" id="keepSignedIn" checked /> Keep me signed in on this device</label>
    <button id="loginBtn" class="btn-gold btn-cut full" style="min-height:52px;font-size:17px">Open my journal</button>
    <div class="facts2" id="loginFacts"></div>
    <div class="links"><button id="adminLink">Mentor admin</button><button id="termsLink">Terms and disclaimer</button></div>
    ${SOCIAL}
    <p class="disc mt14">Trading involves risk. Past performance does not guarantee future results.</p>`);
  const input = document.getElementById('loginCode'), msg = document.getElementById('loginMsg'), btn = document.getElementById('loginBtn');
  const fail = t => { msg.textContent = t; btn.disabled = false; input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); };
  input.oninput = () => { const s = input.selectionStart, e = input.selectionEnd; input.value = input.value.toUpperCase(); input.setSelectionRange(s, e); msg.textContent = ''; };
  async function attemptLogin() {
    const code = input.value.trim().toUpperCase();
    if (!code) return fail('Enter your trader code.');
    btn.disabled = true; btn.textContent = 'Opening…';
    const { data, error } = await sb.rpc('trader_login', { p_code: code });
    btn.textContent = 'Open my journal';
    if (error) return fail('No connection right now. Check your internet and try again.');
    if (!data) return fail('That code isn\'t recognized. Check for typos, or ask your mentor for a new one.');
    state.currentCode = code; state.currentNick = data.nickname; state.myId = data.public_id; state.capital = Number(data.starting_capital) || 0; state.tab = 'today';
    saveLogin(code, data.nickname, data.public_id, document.getElementById('keepSignedIn').checked);
    await renderDashboard();
  }
  btn.onclick = attemptLogin;
  input.onkeydown = e => { if (e.key === 'Enter') attemptLogin(); };
  document.getElementById('adminLink').onclick = renderAdmin;
  document.getElementById('termsLink').onclick = renderTerms;

  const facts = {};
  const paint = () => { const el = document.getElementById('loginFacts'); if (el) el.innerHTML = [...getMarketStatus().map(m => `${m.name} ${m.open ? 'open' : 'closed'}`), facts.fg, facts.px, facts.st].filter(Boolean).map(x => `<span>${x}</span>`).join(''); };
  paint();
  sb.rpc('public_stats', {}).then(({ data }) => { if (data && data.traders) { facts.st = `${data.traders} CR8 traders`; paint(); } });
  fetchFearGreed().then(() => { if (_fearGreed) { facts.fg = `Fear and greed ${_fearGreed.value}`; paint(); } });
  fetchCryptoPrices().then(() => { const p = (_cryptoPrices || []).filter(c => c.symbol === 'BTC' || c.symbol === 'ETH'); if (p.length) { facts.px = p.map(c => `${c.symbol} $${formatPrice(c.price)}`).join(', '); paint(); } });
}

function renderTerms() {
  gate(`<button id="backToLoginBtn" class="btn-plain" style="margin-left:-14px">${ic('left', 's')}Back to log in</button><h1 style="margin-top:6px">Terms of use and educational disclaimer</h1><div class="prose"><h2>1. Educational Purpose Only</h2><p>CR8 Trading Journal is a personal trade-tracking and journaling tool built for the educational benefit of CR8 Trading's students and mentorship community. It is designed to help traders record, reflect on, and improve their own trading process. Nothing in this application — including but not limited to trade statistics, rank progression, leaderboard standing, badges, the Institutional Pulse panel, Market Pulse data, Fear &amp; Greed index, sentiment indicators, or any other feature — constitutes financial, investment, legal, or tax advice.</p><h2>2. No Trading Recommendations</h2><p>This platform does not recommend, endorse, or advise for or against any specific trade, position, instrument, or strategy. Any market data, momentum indicators, or contextual information shown is provided purely for informational and educational purposes. All trading decisions are made solely at your own discretion and risk.</p><h2>3. Risk Disclosure</h2><p>Trading financial instruments, including but not limited to forex, cryptocurrency, equities, and derivatives, involves substantial risk of loss and is not suitable for all individuals. Past performance — whether your own historical results shown in this app, or general market data — does not guarantee or indicate future results. You should never trade with money you cannot afford to lose, and you should independently assess your own financial situation and risk tolerance, or consult a licensed financial advisor, before making any trading decisions.</p><h2>4. Self-Reported Data</h2><p>All trade data, capital figures, and statistics within this application are self-reported by individual students. CR8 Trading does not verify, audit, or guarantee the accuracy of any user-submitted information, including the "CR8 Total Real-Time Capital" figure or any individual trader's reported account size.</p><h2>5. Third-Party Market Data</h2><p>Live market data (including cryptocurrency prices, the Fear &amp; Greed Index, trending assets, and global market statistics) is sourced from third-party public data providers. CR8 Trading makes no warranty as to the accuracy, completeness, or timeliness of this data and is not responsible for any decisions made based on it.</p><h2>6. No Liability</h2><p>CR8 Trading, its mentors, and affiliates accept no liability for any losses, damages, or consequences — direct or indirect — arising from the use of this application or reliance on any information presented within it. Use of this platform is entirely at your own risk.</p><h2>7. Acceptance</h2><p>By using CR8 Trading Journal, you acknowledge that you have read, understood, and agree to this disclaimer, and that you are using this platform for personal educational and journaling purposes only.</p></div>`);
  document.getElementById('backToLoginBtn').onclick = renderLogin;
}

// ===================== Page frame =====================
const GROUPS = [
  ['command', 'Command', [['today', 'Today'], ['brief', 'Daily briefing'], ['econ', 'Economic calendar']]],
  ['execution', 'Execution', [['mine', 'Trade journal'], ['watch', 'Watchlist'], ['rmc', 'Risk center'], ['calc', 'Position calculator'], ['prop', 'Prop firm tracker'], ['tv', 'Charts']]],
  ['intelligence', 'Intelligence', [['perf', 'Performance'], ['risk', 'Risk analytics'], ['strat', 'Strategy'], ['behav', 'Behavior'], ['sim', 'Risk simulator']]],
  ['development', 'Development', [['progress', 'Progress'], ['score', 'Execution score'], ['chal', 'Challenges'], ['report', 'Monthly report'], ['board', 'Leaderboard']]],
  ['resources', 'Resources', [['market', 'Market overview'], ['news', 'Announcements']]],
  ['account', 'Account', [['profile', 'Profile'], ['settings', 'Settings']]]
];
const PAGE_NAME = Object.fromEntries(GROUPS.flatMap(g => g[2]));

async function loadDesk() {
  await ensureMyId();
  const quiet = p => p.catch(() => ({ data: null })), me = { p_code: state.currentCode };
  const [cls, mine, tasks, dones, ann, watch, desk] = await Promise.all([
    quiet(fetchClass().then(data => ({ data }))), sb.rpc('my_trades', me),
    quiet(sb.rpc('my_assignments', me)), quiet(sb.rpc('my_assignment_done', me)),
    quiet((async () => sb.from('announcements').select('*').order('created_at', { ascending: false }))()),
    quiet(sb.rpc('my_watchlist', me)), quiet(sb.rpc('my_desk', me))
  ]);
  state.loadErr = !!(mine && mine.error);
  state.mine = ((mine && mine.data) || []).map(t => ({ ...t, trader_code: state.currentCode })).sort((a, b) => byTime(b, a));
  state.class = cls.data || state.class;
  state.deskOk = !!desk.data;
  if (desk.data) { state.rules = desk.data.rules; state.open = desk.data.positions; state.plans = desk.data.plans; }
  loadPlanPatches(); pushPlans();
  state.watch = watch.data || [];
  state.doneIds = new Set((dones.data || []).map(d => d.assignment_id));
  state.tasks = (tasks.data || [])
    .filter(a => !a.target_code || a.target_code === state.currentCode)
    .filter(a => !(state.doneIds.has(a.id) && String(a.title || '').startsWith(FEEDBACK_PREFIX)))
    .sort((a, b) => state.doneIds.has(a.id) - state.doneIds.has(b.id));
  state.news = ann.data || []; state.ann = state.news[0] || null;
}

async function renderDashboard() {
  if (!document.querySelector('.desk')) app.innerHTML = '<p class="soft" style="padding:40px 20px;text-align:center">Opening your journal…</p>';
  await loadDesk();
  if (!state.currentCode) return;
  const tier = computeTier(state.mine, state.currentCode);
  // v2 keys: scoring changed, so the first visit sets a new baseline instead of a false "rank up"
  const tierKey = 'cr8_tier_v2_' + (state.myId || ''), badgeKey = 'cr8_badges_v2_' + (state.myId || '');
  const last = localStorage.getItem(tierKey), badges = computeBadges(state.mine, state.currentCode).filter(b => b.unlocked);
  const seen = JSON.parse(localStorage.getItem(badgeKey) || 'null');
  localStorage.setItem(tierKey, String(tier.currentIndex)); localStorage.setItem(badgeKey, JSON.stringify(badges.map(b => b.id)));
  renderShell();
  if (last !== null && tier.currentIndex > +last) showTierUpCelebration(tier);
  else if (seen) { const fresh = badges.find(b => !seen.includes(b.id)); if (fresh) { playBadgeChime(); toast(`Badge unlocked: ${fresh.name}`); } }
}

function go(tab, sub) { if (tab !== 'log' || state.tab === 'log') state.edit = state.fromPos = null; state.tab = tab; if (sub) state.sub = sub; renderShell(); scrollTo(0, 0); }
function logOut() {
  clearLogin(); state.myId = state.currentCode = state.currentNick = null; state.tab = 'today'; state.mine = []; state.class = state.rules = null; state.open = []; state.plans = {}; state.deskOk = false; planPatch = {}; state.edit = state.fromPos = state.jr = state.calc = state.an = state.sim = state.rm = state.cm = null; state.acct = ''; state.watch = []; state.capital = 0;
  renderLogin();
}

const ANALYTICS = ['perf', 'risk', 'strat', 'behav'];
function renderShell() {
  const cur = PAGE_NAME[state.tab] || state.tab === 'log' ? state.tab : 'today'; state.tab = cur;
  const pend = (state.tasks || []).filter(a => !state.doneIds.has(a.id)).length, badge = { today: pend, watch: (state.watch || []).filter(w => w.status === 'watching').length };
  const item = ([id, label]) => `<button data-go="${id}" ${cur === id ? 'aria-current="page"' : ''}>${ic(id)}<span>${label}</span>${badge[id] ? `<em title="${id === 'today' ? 'To do from your mentor' : 'Watching'}">${badge[id]}</em>` : ''}</button>`;
  const group = ([id, label, items]) => { const on = items.some(i => i[0] === cur), open = on || !prefs.closed[id]; return `<section><h2><button data-grp="${id}" aria-expanded="${open}">${label}${ic('down', 's')}</button></h2><div ${open ? '' : 'hidden'}>${items.map(item).join('')}</div></section>`; };
  const tab = (id, label, on, icon) => `<button data-go="${id}" ${on ? 'aria-current="page"' : ''}>${ic(icon || id)}<span>${label}</span></button>`;
  const keep = document.querySelector('.rail nav') ? document.querySelector('.rail').scrollTop : 0;
  app.innerHTML = `<div class="desk">
    <aside class="rail">
      <img class="logo" src="cr8-logo.png" alt="CR8 Trading" />
      <button class="btn-gold btn-cut" data-go="log">${ic('plus')}Log a trade</button>
      <nav aria-label="Main">${GROUPS.map(group).join('')}</nav>
      <div class="ft"><div class="me"><div class="ava">${esc(getInitials(state.currentNick))}</div><div>${esc(state.currentNick)}<div class="small muted">${computeTier(state.mine, state.currentCode).name}</div></div><button class="btn-icon btn-plain" id="logoutBtn" aria-label="Log out" title="Log out">${ic('out')}</button></div></div>
    </aside>
    <header class="top"><img class="logo" src="cr8-mark.png" alt="CR8 Trading" /><div class="who"><span class="small soft">${esc(state.currentNick)}</span><button class="ava" data-go="profile" aria-label="Your profile">${esc(getInitials(state.currentNick))}</button></div></header>
    <div class="strip" id="strip" role="region" aria-label="Markets" tabindex="0"></div>
    <main class="view" id="view"></main>
    ${cur === 'log' ? '' : `<button class="btn-gold btn-cut fab" data-go="log">${ic('plus')}Log</button>`}
    <nav class="tabbar" aria-label="Main">${tab('today', 'Today', cur === 'today')}${tab('mine', 'Journal', cur === 'mine')}${tab('watch', 'Watchlist', cur === 'watch')}${tab('perf', 'Analytics', ANALYTICS.includes(cur))}<button id="moreBtn" ${!['today', 'mine', 'watch', 'log', ...ANALYTICS].includes(cur) ? 'aria-current="page"' : ''}>${ic('more')}<span>More</span></button></nav>
  </div>`;
  document.querySelector('.rail').scrollTop = keep;
  document.getElementById('logoutBtn').onclick = logOut;
  document.getElementById('moreBtn').onclick = openMore;
  app.querySelectorAll('[data-grp]').forEach(b => { b.onclick = () => { const open = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', String(!open)); b.closest('section').lastElementChild.hidden = open; prefs.closed[b.dataset.grp] = open; savePrefs(); }; });
  const v = document.getElementById('view');
  if (state.loadErr && !['market', 'econ', 'tv', 'calc', 'settings', 'board', 'news'].includes(cur)) { v.innerHTML = `<div class="noshot tall"><h2>Your trades didn't load</h2><p>They're still saved. Check your connection and try again.</p><button id="retry">Try again</button></div>`; document.getElementById('retry').onclick = renderDashboard; }
  else PAGES[cur](v, state.mine);
  startLive();
}
// One listener covers every navigation button, wherever it is drawn
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && state.currentCode) { const d = b.closest('dialog'); if (d) d.close(); go(b.dataset.go, b.dataset.sub); } });

function openMore() {
  const shown = new Set(['today', 'mine', 'watch', 'perf']);
  const d = openDialog(dlgHead(esc(state.currentNick), computeTier(state.mine, state.currentCode).name) + `<div class="db more">${GROUPS.map(([, l, items]) => { const list = items.filter(i => !shown.has(i[0])); return list.length ? `<h3>${l}</h3><div class="grid2">${list.map(([id, n]) => `<button data-go="${id}">${ic(id)}<span>${n}</span></button>`).join('')}</div>` : ''; }).join('')}<div class="between mt14">${SOCIAL}<button id="moreOut">${ic('out', 's')}Log out</button></div></div>`, { width: 460 });
  d.$('#moreOut').onclick = () => { d.close(); logOut(); };
}
