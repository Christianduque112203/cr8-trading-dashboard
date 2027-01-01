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
