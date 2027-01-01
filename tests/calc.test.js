// Run with: node --test tests/
// Expected values are worked out by hand in the comments, not copied from the app's output.
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../js/calc.js');
const T = (date, pnl, x) => ({ trade_date: date, trade_time: '10:00', result: pnl > 0 ? 'win' : 'loss', pnl_pct: pnl, emotional: false, rule_violations: [], ...x });
const near = (a, b, e) => assert.ok(Math.abs(a - b) < (e || 1e-9), `${a} is not ${b}`);

test('results compound: +10% then -10% leaves the account 1% down', () => near(C.compound([10, -10]), -1));
test('curve: +10, -20, +5', () => {
  const c = C.curve([T('2026-01-03', 5), T('2026-01-01', 10), T('2026-01-02', -20)]); // given out of order on purpose
  near(c.net, -7.6);            // 1.10 * 0.80 * 1.05 = 0.924
  near(c.peak, 10); near(c.maxDD, 20); near(c.dd, 16); // (1.10 - 0.924) / 1.10 = 16%
  assert.deepEqual(c.pts.map(p => C.round(p.close)), [10, -12, -7.6]);
});
test('a loss can never take the account below zero', () => near(C.curve([T('2026-01-01', -150)]).net, -100));
test('stats: +2, -1, +3, -1', () => {
  const s = C.stats([T('2026-01-01', 2), T('2026-01-02', -1), T('2026-01-03', 3), T('2026-01-04', -1)]);
  near(s.winRate, 50); near(s.profitFactor, 2.5); near(s.expectancy, 0.75); near(s.avgWin, 2.5); near(s.avgLoss, 1); near(s.best, 3); near(s.worst, -1);
});
test('stats with no losses, and with no trades', () => {
  assert.equal(C.stats([T('2026-01-01', 2)]).profitFactor, null); const e = C.stats([]);
  assert.equal(e.winRate, null); assert.equal(e.expectancy, null); assert.equal(C.curve([]).net, 0);
});
test('streaks', () => { const s = C.streaks([1, 1, -1, -1, -1, 1].map((p, i) => T('2026-01-0' + (i + 1), p))); assert.deepEqual(s, { longestWin: 2, longestLoss: 3, currentWin: 1, currentLoss: 0 }); });
test('7 days means today and the 6 before it', () => {
  const l = ['2026-12-26', '2026-12-27', '2027-01-02', '2027-01-03'].map(d => T(d, 1));
  assert.deepEqual(C.inRange(l, '7', '2027-01-02').map(t => t.trade_date), ['2026-12-27', '2027-01-02']); assert.equal(C.inRange(l, 'all', '2027-01-02').length, 4);
});
test('days and months add up the same way', () => {
  const l = [T('2026-01-01', 1), T('2026-01-01', 1), T('2026-02-01', -1)], d = C.byDay(l), m = C.byMonth(l);
  near(d[0].net, 2.01); assert.equal(d[0].n, 2); assert.deepEqual(m.map(x => x.key), ['2026-01', '2026-02']);
  near(C.compound(d.map(x => x.net)), C.curve(l).net);
});
const full = { instrument: 'XAU/USD', strategy: 'Breakout', risk_reward: '1:2', story_lesson: 'a', story_why: 'b', story_feeling: 'calm', screenshot_url: 'https://x' };
test('a fully journaled trade by the rules scores 100', () => near(C.execution(T('2026-01-01', 1, full)).total, 100));
test('the execution score ignores profit', () => {
  const x = { ...full, emotional: true, rule_violations: ['Revenge trade'], q_exit: 40 };
  for (const p of [5, 0.1, -0.1, -9]) near(C.execution(T('2026-01-01', p, x)).total, C.execution(T('2026-01-01', 1, x)).total);
});
test('execution parts for a revenge trade', () => {
  const e = C.execution(T('2026-01-01', 1, { ...full, emotional: true, rule_violations: ['Revenge trade'] }));
  near(e.risk, 100); near(e.plan, 45); near(e.emotion, 30); near(e.journal, 100);
  near(e.total, (100 * 25 + 45 * 25 + 30 * 20 + 100 * 15) / 85);
});
test('journal completion counts 8 fields', () => { const j = C.journalCompletion({ instrument: 'A', strategy: 'B', trade_time: '00:00' }); near(j.score, 25); assert.equal(j.missing.length, 6); });
test('watchlist compliance', () => {
  const w = [{ instrument: 'xauusd', created_at: '2026-01-05T12:00:00' }];
  const l = [T('2026-01-01', 1, { instrument: 'XAU/USD' }), T('2026-01-05', 1, { instrument: 'XAU/USD' }), T('2026-01-06', 1, { instrument: 'EUR/USD' })];
  near(C.watchCompliance(l, w), 50);               // the first trade came before the watchlist existed
  assert.equal(C.watchCompliance(l, []), null); near(C.watchCompliance([T('2026-01-06', 1, { instrument: 'BTC/USDT' })], [{ instrument: 'BTCUSD', created_at: '2026-01-05T12:00:00' }]), 100);
});
test('an unmeasured part is left out, not counted as zero', () => { const s = C.executionScore([T('2026-01-01', 1, full)], []); near(s.total, 100); assert.ok(!s.measured.includes('watch')); });
test('weights add up to 100', () => assert.equal(C.sum(Object.values(C.WEIGHTS)), 100));
test('rank score', () => { const s = C.rankScore([T('2026-01-01', -1), T('2026-01-02', -3), T('2026-01-03', 1), T('2026-01-04', 1, { emotional: true })]); assert.deepEqual(s, { total: 4, discipline: 75, risk: 50, score: 65 }); });
test('position size: $1,000, 1%, 50 pips on EUR/USD', () => { const p = C.positionSize({ balance: 1000, riskPct: 1, entry: 1.085, stop: 1.08, contract: 100000 }); near(p.money, 10); near(p.units, 2000, 1e-6); near(p.lots, 0.02, 1e-9); });
test('position size: $10,000, 1%, $10 stop on gold', () => near(C.positionSize({ balance: 10000, riskPct: 1, entry: 2650, stop: 2640, contract: 100 }).lots, 0.1));
test('position size refuses a missing stop', () => { assert.equal(C.positionSize({ balance: 1000, riskPct: 1, entry: 1, stop: 1 }), null); assert.equal(C.positionSize({ balance: 1000, riskPct: 1, entry: 1, stop: NaN }), null); });
test('daily limits', () => {
  const d = [T('2026-01-01', -1), T('2026-01-01', -1.5)]; near(C.dayRisk(d, {}).lost, 2.485); // 0.99 * 0.985 = 0.97515
  assert.equal(C.dayRisk(d, { maxLoss: 3 }).loss, 'near'); assert.equal(C.dayRisk(d, { maxLoss: 2 }).loss, 'over'); assert.equal(C.dayRisk(d, { maxLoss: 5, maxTrades: 1 }).count, 'over'); assert.equal(C.dayRisk(d, {}).loss, null);
});

// ---- Phase 2 ----
test('rank score from counts equals the score from trades', () => {
  const l = [T('2026-01-01', 1), T('2026-01-02', -1, { emotional: true }), T('2026-01-03', -3), T('2026-01-04', 2)];
  assert.deepEqual(C.rankFromCounts({ total: 4, clean: 3, losses: 2, kept: 1 }), C.rankScore(l)); assert.equal(C.rankScore(l).score, 65); // 75*.6 + 50*.4
});
test('R from prices, long and short', () => {
  near(C.rMultiple({ direction: 'long', entry_price: 100, stop_loss: 95, exit_price: 110 }).r, 2);      // +10 on a risk of 5
  near(C.rMultiple({ direction: 'short', entry_price: 100, stop_loss: 104, exit_price: 106 }).r, -1.5); // -6 on a risk of 4
  near(C.plannedR({ direction: 'short', entry_price: 1.1, stop_loss: 1.11, take_profit: 1.07 }), 3, 1e-6);
});
test('R falls back to the % risked, and is never made up', () => {
  const r = C.rMultiple({ pnl_pct: -1.1, risk_pct: 1 }); near(r.r, -1.1); assert.equal(r.from, 'percent');
  assert.equal(C.rMultiple({ pnl_pct: 3 }), null); assert.equal(C.rMultiple({ pnl_pct: 3, direction: 'long', entry_price: 100, stop_loss: 105, exit_price: 110 }), null);
});
test('a stop on the wrong side is caught', () => {
  assert.equal(C.priceProblem({ direction: 'long', entry_price: 100, stop_loss: 101 }).field, 'stop_loss'); assert.equal(C.priceProblem({ direction: 'short', entry_price: 100, take_profit: 101 }).field, 'take_profit');
  assert.equal(C.priceProblem({ direction: 'long', entry_price: 100, stop_loss: 99, take_profit: 102 }), null);
});
test('instruments are recognised, and unknown ones are not guessed', () => {
  assert.equal(C.instrument('usd/jpy').pip, 0.01); assert.equal(C.instrument('EURUSD').contract, 100000); assert.equal(C.instrument('XAU/USD').contract, 100); assert.equal(C.instrument('XAGUSD').contract, 5000);
  assert.equal(C.instrument('BTC/USDT').type, 'crypto'); assert.equal(C.instrument('NAS100').check, true); assert.equal(C.instrument('GER40').quote, 'EUR'); assert.equal(C.instrument('ABC'), null); assert.equal(C.instrument(''), null);
});
test('size: EUR/USD, $10,000, 1%, 50 pips', () => { // $100 / (0.0050 x 100,000) = 0.20 lots, $10 a pip per lot
  const r = C.positionSize({ balance: 10000, riskPct: 1, entry: 1.1, stop: 1.095, target: 1.11, contract: 100000, pip: 0.0001, step: 0.01, leverage: 100 });
  near(r.lots, 0.2); near(r.risk, 100, 1e-6); near(r.pips, 50, 1e-6); near(r.pipValue, 10); near(r.profit, 200, 1e-6); near(r.rr, 2, 1e-6); near(r.margin, 220, 1e-6); // 20,000 x 1.10 / 100
});
test('size: USD/JPY for a dollar account', () => { // 150.00 to 149.50, rate 1/150. One lot loses 0.5 x 100,000 / 150 = $333.33; $100 buys 0.3, rounded down to 0.30
  const r = C.positionSize({ balance: 10000, riskPct: 1, entry: 150, stop: 149.5, contract: 100000, rate: 1 / 150, step: 0.01, pip: 0.01 }); near(r.lots, 0.3); near(r.pipValue, 6.6666667, 1e-6);
});
test('size: EUR/GBP for a dollar account needs the GBP rate', () => { // 0.0040 x 100,000 x 1.25 = $500 a lot; $50 is 0.10
  near(C.positionSize({ balance: 5000, riskPct: 1, entry: 0.86, stop: 0.856, contract: 100000, rate: 1.25, step: 0.01 }).lots, 0.1);
});
test('size: gold, index and crypto', () => {
  near(C.positionSize({ balance: 5000, riskPct: 1, entry: 2650, stop: 2640, contract: 100, step: 0.01 }).lots, 0.05);      // $50 / (10 x 100)
  near(C.positionSize({ balance: 10000, riskPct: 1, entry: 20000, stop: 19950, contract: 1, step: 0.01 }).lots, 2);        // $100 / 50 points
  near(C.positionSize({ balance: 1000, riskPct: 2, entry: 50000, stop: 49000, contract: 1, step: 0.0001 }).units, 0.02);   // $20 / $1,000
});
test('size is rounded down, never up', () => { const r = C.positionSize({ balance: 1000, riskPct: 1, entry: 2650, stop: 2643, contract: 100, step: 0.01 }); near(r.lots, 0.01); near(r.risk, 7); }); // 0.0142 raw
test('size too small for the smallest lot is 0', () => { const r = C.positionSize({ balance: 100, riskPct: 1, entry: 2650, stop: 2640, contract: 100, step: 0.01 }); assert.equal(r.lots, 0); near(r.smallest, 10); });
test('a target on the losing side gives no profit', () => assert.equal(C.positionSize({ balance: 1000, riskPct: 1, entry: 100, stop: 95, target: 90 }).wrongTarget, true));
test('risk state: day, week, drawdown and open risk', () => {
  const l = [T('2026-12-28', -2), T('2027-01-01', -1), T('2027-01-02', -1), T('2027-01-02', -1, { trade_time: '12:00' })]; // 28 Dec is a Monday, 2 Jan a Saturday
  const s = C.riskState(l, [{ risk_pct: 1 }, { risk_pct: '0.5' }], { daily_loss: 2, weekly_loss: 5, max_drawdown: 20, max_open_risk: 1.5, max_trades: 2 }, '2027-01-02', 1);
  near(s.day.used, 1.99); assert.equal(s.day.level, 'near'); near(s.week.used, 4.910698, 1e-5); assert.equal(s.week.level, 'near'); // 1 - .98*.99^3
  assert.equal(s.drawdown.level, 'ok'); assert.equal(s.open.level, 'over'); assert.equal(s.trades.level, 'near'); near(s.worst, 3.49); assert.equal(s.weekFrom, '2026-12-28');
});
test('no rules, no levels', () => { const s = C.riskState([T('2027-01-02', -5)], [], null, '2027-01-02'); assert.equal(s.day.level, null); assert.equal(s.trades.max, null); assert.deepEqual(C.ruleBreaks([T('2027-01-02', -5)], null), []); });
test('rule breaks are found on the right trades', () => {
  const l = [T('2027-01-01', -2, { id: 1, trade_time: '09:00', risk_pct: 2 }), T('2027-01-01', -1, { id: 2, trade_time: '10:00' }), T('2027-01-01', 1, { id: 3, trade_time: '11:00', risk_reward: '1:1' }), T('2027-01-02', 1, { id: 4, risk_reward: '1:3' })];
  const b = C.ruleBreaks(l, { risk_per_trade: 1, daily_loss: 2.5, min_rr: 2, max_trades: 5 }).map(x => x.kind + x.t.id).sort();
  assert.deepEqual(b, ['day3', 'rr3', 'size1']); // down 2% then 2.98%, so only trade 3 came after the limit
  assert.deepEqual(C.ruleBreaks(l, { max_trades: 2 }).map(x => x.t.id), [3]);
});

// ---- Phase 3 ----
const P = (r, x) => ({ trade_date: '2027-01-01', trade_time: '10:00', direction: 'long', entry_price: 100, stop_loss: 90, exit_price: 100 + r * 10, result: r > 0 ? 'win' : 'loss', pnl_pct: r, rule_violations: [], ...x });
test('R statistics skip trades without prices', () => { const s = C.rStats([P(2), P(-1), P(3), T('2027-01-01', 5)]); assert.equal(s.n, 3); near(s.avg, 4 / 3); near(s.total, 4); near(s.avgWin, 2.5); near(s.avgLoss, -1); assert.equal(C.rStats([]).avg, null); });
test('how a trade ended', () => {
  const t = { take_profit: 130 }; // planned 3R
  assert.deepEqual([3, 2.9, 1.5, 0, -0.5, -1, -1.4].map(r => C.ENDS.indexOf(C.exitType(P(r, t)))), [0, 0, 1, 3, 4, 5, 6]); assert.equal(C.exitType(P(2)), C.ENDS[2]); assert.equal(C.exitType({ pnl_pct: 1, risk_pct: 1 }), null);
  const c = C.captured([P(3, t), P(1.5, t), P(-1, t)]); assert.equal(c.n, 2); near(c.pct, 75); // 100% and 50%
});
test('win rate range (Wilson): 6 of 10 is 31% to 83%', () => { const r = C.winRange(6, 10); near(r.low, 31.27, .01); near(r.high, 83.18, .01); const all = C.winRange(5, 5); near(all.low, 56.55, .01); near(all.high, 100, .01); assert.equal(C.winRange(0, 0), null); });
test('feelings: whole words, tense ones first', () => {
  const k = x => (C.moodOf(x) || {}).key; assert.equal(k('I made a clear plan'), 'calm'); assert.equal(k('unsure'), 'nervous'); assert.equal(k('Calm at first, then FOMO'), 'fomo'); assert.equal(k('so mad'), 'angry'); assert.equal(k('overconfident'), 'greedy'); assert.equal(k('fearless'), undefined); assert.equal(k(''), undefined);
});
test('a made-up word no longer costs points', () => { assert.equal(C.execution({ ...full, story_feeling: 'made a calm entry' }).emotion, 100); assert.equal(C.execution({ ...full, feel_during: 'nervous' }).emotion, 85); });
test('breaking the risk plan costs 30, and is not charged twice with a moved stop', () => { assert.equal(C.execution({ ...full, risk_kept: false }).risk, 70); assert.equal(C.execution({ ...full, risk_kept: false, rule_violations: ['Moved stop loss'] }).risk, 60); assert.equal(C.execution({ ...full, risk_kept: true }).risk, 100); });
const at = (time, pnl, x) => T('2027-01-04', pnl, { trade_time: time, id: time, ...x });
test('after wins and losses', () => { const a = C.afterRun([at('09:00', 1), at('10:00', -1), at('11:00', -1), at('12:00', 1), at('13:00', 1)]); assert.deepEqual([a.win, a.one, a.more].map(l => l.map(t => t.id)), [['10:00', '13:00'], ['11:00'], ['12:00']]); });
test('quick after a loss counts from the exit when there is one', () => {
  const x = { exit_date: '2027-01-04', exit_time: '11:30' };
  assert.deepEqual(C.quickAfterLoss([at('09:00', -1, x), at('12:00', 1)]).map(t => t.id), ['12:00']);  // 30 min after the exit
  assert.deepEqual(C.quickAfterLoss([at('09:00', -1), at('12:00', 1)]), []);                          // 3 h after the entry
  assert.deepEqual(C.quickAfterLoss([at('09:00', 1), at('09:10', 1)]), []);                           // after a win
});
test('risk raised after a loss', () => assert.deepEqual(C.raisedRisk([at('09:00', -1, { risk_pct: 1 }), at('10:00', 1, { risk_pct: 2 }), at('11:00', -1, { risk_pct: 1 }), at('12:00', -1, { risk_pct: 1.2 })]).map(t => t.id), ['10:00']));
test('order within the day', () => assert.deepEqual(C.orderInDay([at('09:00', 1), at('10:00', 1), at('11:00', 1), at('12:00', 1), at('13:00', 1)]).map(l => l.length), [1, 1, 1, 2]));
test('impulsive entries name their reasons', () => { assert.deepEqual(C.impulsive({ rule_violations: ['Entered early'], setup_grade: 'C', story_feeling: 'FOMO' }), ['entered early', 'C setup', 'fomo or rushed']); assert.deepEqual(C.impulsive({ rule_violations: ['Moved stop loss'], setup_score: 80 }), []); });
test('patterns find a real gap and ignore an even one', () => {
  const l = []; for (let i = 0; i < 24; i++) l.push(T('2027-01-0' + (4 + (i >> 1) % 4), i % 2 ? 1 : -1, { id: 'e' + i, instrument: 'EURUSD', strategy: 'A' })); for (let i = 0; i < 24; i++) l.push(T('2027-01-0' + (4 + i % 4), 2, { id: 'g' + i, instrument: 'GOLD', strategy: 'B' }));
  const p = C.patterns(l); assert.equal(p.edges[0].name, 'B'); assert.equal(p.edges[0].solid, true); assert.equal(p.edges.filter(e => e.n === 24 && e.avg === 2).length, 1); // pair and setup hold the same trades, so only one is listed
  assert.deepEqual(C.patterns(l.slice(0, 24)).edges, []); assert.deepEqual(C.patterns(l.slice(0, 6)).edges, []);
});
test('the period before', () => { const l = ['2026-12-19', '2026-12-20', '2026-12-26', '2026-12-27', '2027-01-02'].map(d => T(d, 1)); assert.deepEqual(C.periodBefore(l, '7', '2027-01-02').map(t => t.trade_date), ['2026-12-20', '2026-12-26']); assert.deepEqual(C.periodBefore(l, 'all', '2027-01-02'), []); });
test('score leaks are counted', () => { const k = C.scoreLeaks([{ ...full, rule_violations: ['Revenge trade'], emotional: true, risk_reward: null }, { ...full, story_feeling: 'nervous' }]); assert.deepEqual(k.risk, [{ text: 'No risk:reward written', n: 1 }]); assert.deepEqual(k.plan, [{ text: 'Revenge trade', n: 1 }]); assert.equal(k.emotion.length, 2); });
test('rolling share', () => assert.deepEqual(C.rolling([1, 1, -1, 1, -1, -1].map((p, i) => T('2027-01-0' + (i + 1), p)), 5, t => t.result === 'win'), [60, 40]));
test('sessions are read in UTC', () => { const d = new Date('2027-01-04T00:00:00'), h = Math.round(13 - d.getTimezoneOffset() / 60) % 24; assert.equal(C.sessionOf(T('2027-01-04', 1, { trade_time: String((h + 24) % 24).padStart(2, '0') + ':00' })), 'London and New York overlap'); });

// ---- Phases 4 to 6 ----
test('challenges count this month only, and never profit', () => {
  const l = [1, 2, 3, 4].map(i => T(`2027-01-0${i}`, i % 2 ? 1 : -1, { instrument: 'GOLD' })).concat(T('2026-12-31', 1)), plans = { '2027-01-01': { bias: 'Bullish', maxLoss: '2', review: 'ok' }, '2027-01-02': { bias: 'Bullish' }, '2026-12-30': { bias: 'x', maxLoss: '1' } };
  const c = Object.fromEntries(C.challenges(l, plans, [{ instrument: 'gold', created_at: '2027-01-03T12:00:00Z' }], '2027-01').map(x => [x.key, x.have]));
  assert.equal(c.clean, 4); assert.equal(c.plan, 1); assert.equal(c.review, 1); assert.equal(c.watch, 2); assert.equal(c.stop, 0); assert.equal(c.calm, 1); // one trade followed the loss on 2 Jan, a day later
  assert.deepEqual(C.challenges(l.map(t => ({ ...t, pnl_pct: t.pnl_pct * 5 })), plans, [], '2027-01').map(x => x.have), C.challenges(l, plans, [], '2027-01').map(x => x.have));
});
test('talking points put a losing run first and carry their trades', () => {
  const v = { rule_violations: ['Revenge trade'] }, l = [T('2027-01-01', 1), T('2027-01-02', -3, v), T('2027-01-03', -1, v), T('2027-01-04', -1)], p = C.talkingPoints(l);
  assert.match(p[0].title, /revenge trade/); assert.equal(p[0].trades.length, 2); assert.ok(p.some(x => /run of 3 losses/.test(x.title) && x.trades.length === 3)); assert.ok(p.some(x => /bigger than 2%/.test(x.title) && /worst was -3%/.test(x.why))); assert.deepEqual(C.talkingPoints([]), []);
});
test('strengths need evidence', () => { assert.deepEqual(C.strengths([T('2027-01-01', 1)]), []); assert.ok(C.strengths([1, 2, 3, 4, 5].map(i => T('2027-01-0' + i, -1))).includes('Kept all 5 losses at 2% or less.')); });
test('prop check: pass, daily fail, total fail, trailing', () => {
  const r = { target: 5, daily: 5, total: 10 };
  const a = C.propCheck([T('2027-01-01', 3), T('2027-01-02', 2)], r); assert.equal(a.status, 'passed'); near(a.gain, 5.06);              // 1.03 x 1.02
  assert.equal(C.propCheck([T('2027-01-01', 3), T('2027-01-02', 2)], { ...r, minDays: 3 }).status, 'running');                            // target met, one day short
  const b = C.propCheck([T('2027-01-01', -3), T('2027-01-01', -2.5, { trade_time: '12:00' }), T('2027-01-02', 9)], r); assert.equal(b.why, 'daily'); near(b.worstDay, 5.425); assert.equal(b.n, 3); // 1 - .97 x .975
  const c = C.propCheck([1, 2, 3].map(i => T('2027-01-0' + i, -4)), r); assert.equal(c.why, 'total');                                      // 11.5% down after the third
  const up = [T('2027-01-01', 4), T('2027-01-02', -4), T('2027-01-03', -4)]; assert.equal(C.propCheck(up, { total: 8 }).status, 'running'); assert.equal(C.propCheck(up, { total: 8, trailing: true }).why, 'total'); // 4.2% below start, 8.2% below the high
  near(C.propCheck([T('2027-01-02', -2)], { daily: 5, today: '2027-01-02' }).leftToday, 3); near(C.propCheck([T('2027-01-01', -2)], { daily: 5, today: '2027-01-02' }).leftToday, 5);
});
test('simulator: certain results come out exactly', () => {
  const w = C.simulate({ winRate: 100, avgWin: 1, avgLoss: 1, riskPct: 1, trades: 10, runs: 50 }); near(w.bands[w.bands.length - 1].mid, 10.4622, 1e-3); assert.equal(w.lost, 0); // 1.01^10
  const b = C.simulate({ winRate: 0, avgWin: 1, avgLoss: 1, riskPct: 2, trades: 10, runs: 50, total: 5 }); assert.equal(b.bust, 100); assert.equal(b.streak, 3); // 5.9% down after 3
  assert.equal(C.simulate({ winRate: 100, avgWin: 1, riskPct: 1, trades: 20, runs: 50, target: 5 }).hit, 100);
});
test('simulator: a fair coin matches the known answer', () => { // equal steps up and down: reach +5R before -10R with chance 10 / 15 = 67%
  const s = C.simulate({ winRate: 50, avgWin: 1, avgLoss: 1, riskPct: .01, trades: 3000, runs: 3000, target: .05, total: .1, perDay: 3000, seed: 7 }); near(s.hit, 66.7, 3); near(s.hit + s.bust + s.open, 100);
  assert.deepEqual(C.simulate({ list: [2, -1], riskPct: 1, trades: 30, runs: 100, seed: 3 }), C.simulate({ list: [2, -1], riskPct: 1, trades: 30, runs: 100, seed: 3 }));
});
