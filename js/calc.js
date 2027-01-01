// CR8 calculations. Every number shown in the app comes from this file.
// Definitions are written out in docs/calculations.md and checked by tests/calc.test.js.
// Nothing in here touches the screen, the network or storage.
(function (root) {
  'use strict';
  const RISK_LIMIT_PCT = 2;      // a loss bigger than this share of the account counts as poor risk control
  const MIN_RANKED_TRADES = 3;   // fewer than this and a trader is listed, but not ranked

  const pnlOf = t => Number(t.pnl_pct) || 0;
  const round = (n, d) => { const k = Math.pow(10, d == null ? 2 : d); return Math.round((n + Number.EPSILON) * k) / k; };
  const byTime = (a, b) => (a.trade_date + (a.trade_time || '')).localeCompare(b.trade_date + (b.trade_time || '')) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
  const sum = a => a.reduce((x, y) => x + y, 0);
  const mean = a => a.length ? sum(a) / a.length : null;
  const brokeRules = t => !!t.emotional || (t.rule_violations || []).length > 0;

  // ---- Account growth. Each result is a % of the account at that moment, so results compound. ----
  function compound(list) { return (list.reduce((f, p) => f * (1 + Math.max(-100, p) / 100), 1) - 1) * 100; }
  function curve(trades) {
    let f = 1, peak = 1, maxDD = 0;
    const pts = [...trades].sort(byTime).map(t => {
      const open = f; f *= 1 + Math.max(-100, pnlOf(t)) / 100; peak = Math.max(peak, f);
      const dd = (peak - f) / peak * 100; maxDD = Math.max(maxDD, dd);
      return { t, open: (open - 1) * 100, close: (f - 1) * 100, peak: (peak - 1) * 100, dd };
    });
    return { pts, net: (f - 1) * 100, peak: (peak - 1) * 100, maxDD, dd: (peak - f) / peak * 100 };
  }

  // ---- Trade statistics, in % of the account per trade ----
  function stats(trades) {
    const n = trades.length, win = trades.filter(t => t.result === 'win'), loss = trades.filter(t => t.result === 'loss');
    const gains = trades.map(pnlOf).filter(p => p > 0), drops = trades.map(pnlOf).filter(p => p < 0).map(p => -p);
    const gross = sum(gains), lost = sum(drops), s = streaks(trades);
    return { n, wins: win.length, losses: loss.length, winRate: n ? win.length / n * 100 : null,
      grossGain: gross, grossLoss: lost, profitFactor: lost > 0 ? gross / lost : null,
      avgWin: mean(gains), avgLoss: mean(drops), expectancy: n ? sum(trades.map(pnlOf)) / n : null,
      best: n ? Math.max(...trades.map(pnlOf)) : null, worst: n ? Math.min(...trades.map(pnlOf)) : null,
      longestWin: s.longestWin, longestLoss: s.longestLoss, followed: trades.filter(t => !brokeRules(t)).length };
  }
  function streaks(trades) {
    let w = 0, l = 0, longestWin = 0, longestLoss = 0;
    const list = [...trades].sort(byTime);
    list.forEach(t => { if (t.result === 'win') { w++; l = 0; } else { l++; w = 0; } longestWin = Math.max(longestWin, w); longestLoss = Math.max(longestLoss, l); });
    return { longestWin, longestLoss, currentWin: w, currentLoss: l };
  }

  // ---- Grouping by date ----
  const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // "7 days" means today and the 6 days before it
  function inRange(trades, range, today) {
    if (!range || range === 'all') return trades;
    const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() - (Number(range) - 1));
    const from = isoOf(d); return trades.filter(t => t.trade_date >= from && t.trade_date <= today);
  }
  function groupBy(trades, key) { const g = {}; trades.forEach(t => { const k = key(t); if (k != null && k !== '') (g[k] = g[k] || []).push(t); }); return g; }
  function byPeriod(trades, len) {
    const g = groupBy(trades, t => t.trade_date.slice(0, len));
    return Object.keys(g).sort().map(k => ({ key: k, trades: g[k].sort(byTime), n: g[k].length, net: compound(g[k].map(pnlOf)), wins: g[k].filter(t => t.result === 'win').length }));
  }
  const byDay = trades => byPeriod(trades, 10), byMonth = trades => byPeriod(trades, 7);

  // ---- Execution score: how well a trade was carried out. It never looks at profit or loss. ----
  const WEIGHTS = { risk: 25, plan: 25, emotion: 20, journal: 15, watch: 15 };
  const TENSE = ['fomo', 'rush', 'chas', 'hurry', 'impatient', 'anxious', 'nervous', 'fear', 'scared', 'worried', 'greed', 'revenge', 'angry', 'frustrat', 'tilt', 'mad', 'bored', 'forced', 'forcing'];
  function rewardRatio(t) { const m = String(t.risk_reward || '').match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/); return m && +m[1] > 0 ? m[2] / m[1] : null; }
  const clamp = n => Math.max(0, Math.min(100, n));
  function journalCompletion(t) {
    const time = String(t.trade_time || '').slice(0, 5);
    const parts = { instrument: t.instrument, setup: t.strategy, 'risk:reward': t.risk_reward, time: time && time !== '00:00', lesson: t.story_lesson, 'reason for entry': t.story_why || t.notes, feeling: t.story_feeling, screenshot: t.screenshot_url };
    const missing = Object.keys(parts).filter(k => !parts[k]);
    return { score: (8 - missing.length) / 8 * 100, missing };
  }
  function execution(t) {
    const v = t.rule_violations || [], rr = rewardRatio(t), rated = x => x != null && !isNaN(x);
    let risk = 100; if (rr == null) risk -= 20; else if (rr < 1) risk -= 20;
    if (v.includes('Over leveraged')) risk -= 40; if (v.includes('Moved stop loss')) risk -= 40;
    // The yes/no answer counts double; the checklist and exit rating count once each, when filled in
    const base = brokeRules(t) ? clamp(70 - 25 * Math.max(1, v.length)) : 100;
    const planParts = [base, base]; if (rated(t.setup_score)) planParts.push(Number(t.setup_score)); if (rated(t.q_exit)) planParts.push(Number(t.q_exit));
    let emo = 100; if (t.emotional) emo -= 35; if (v.includes('Revenge trade')) emo -= 35; if (v.includes('Entered early')) emo -= 15;
    const feel = String(t.story_feeling || '').toLowerCase(); if (TENSE.some(w => feel.includes(w))) emo -= 15;
    emo = clamp(emo); if (rated(t.q_patience)) emo = (emo + Number(t.q_patience)) / 2;
    const r = { risk: clamp(risk), plan: clamp(mean(planParts)), emotion: clamp(emo), journal: journalCompletion(t).score };
    r.total = (r.risk * 25 + r.plan * 25 + r.emotion * 20 + r.journal * 15) / 85;
    return r;
  }
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/USDT$/, 'USD');
  // Share of trades whose pair was on the watchlist on or before that day. Trades from before the
  // first watchlist entry are not counted. null = nothing to measure yet.
  function watchCompliance(trades, watch) {
    if (!watch || !watch.length) return null;
    const day = w => w.created_at ? isoOf(new Date(w.created_at)) : '', first = watch.map(day).sort()[0];
    const counted = trades.filter(t => t.trade_date >= first); if (!counted.length) return null;
    return counted.filter(t => watch.some(w => norm(w.instrument) && norm(w.instrument) === norm(t.instrument) && day(w) <= t.trade_date)).length / counted.length * 100;
  }
  function executionScore(trades, watch) {
    if (!trades.length) return null;
    const e = trades.map(execution), parts = { risk: mean(e.map(x => x.risk)), plan: mean(e.map(x => x.plan)), emotion: mean(e.map(x => x.emotion)), journal: mean(e.map(x => x.journal)), watch: watchCompliance(trades, watch) };
    const on = Object.keys(WEIGHTS).filter(k => parts[k] != null), w = sum(on.map(k => WEIGHTS[k]));
    return { total: sum(on.map(k => parts[k] * WEIGHTS[k])) / w, parts, measured: on };
  }
  const gradeOf = q => q >= 85 ? 'A' : q >= 70 ? 'B' : q >= 55 ? 'C' : 'D';

  // ---- Rank score, used by ranks and the leaderboard: 60% rules followed, 40% losses kept at the limit or less ----
  function rankScore(trades) {
    const losses = trades.filter(t => t.result === 'loss');
    return rankFromCounts({ total: trades.length, clean: trades.filter(t => !t.emotional).length, losses: losses.length, kept: losses.filter(t => Math.abs(pnlOf(t)) <= RISK_LIMIT_PCT).length });
  }
  // The same score from counts alone. The database sends only these four numbers for other students.
  function rankFromCounts({ total, clean, losses, kept }) {
    if (!total) return { total: 0, discipline: 0, risk: 0, score: 0 };
    const discipline = clean / total * 100, risk = losses ? kept / losses * 100 : 100;
    return { total, discipline: Math.round(discipline), risk: Math.round(risk), score: Math.round(discipline * 0.6 + risk * 0.4) };
  }

  // ---- Position size. contract = units in one lot; prices must be quoted in the account currency. ----
  function positionSize(o) {
    const money = o.balance * o.riskPct / 100, distance = Math.abs(o.entry - o.stop);
    if (!(o.balance > 0) || !(o.riskPct > 0) || !(o.entry > 0) || !(o.stop > 0) || !distance) return null;
    const units = money / distance; return { money, units, lots: units / (o.contract || 1), distance, distancePct: distance / o.entry * 100 };
  }

  // ---- Today's plan against what happened ----
  function dayRisk(dayTrades, plan) {
    const net = compound(dayTrades.map(pnlOf)), lost = Math.max(0, -net), n = dayTrades.length;
    const level = (used, max) => !(max > 0) ? null : used >= max ? 'over' : used >= max * 0.8 ? 'near' : 'ok';
    return { net, lost, n, loss: level(lost, Number(plan.maxLoss)), count: !(plan.maxTrades > 0) ? null : n > plan.maxTrades ? 'over' : n === Number(plan.maxTrades) ? 'near' : 'ok' };
  }

  const api = { RISK_LIMIT_PCT, MIN_RANKED_TRADES, WEIGHTS, pnlOf, round, byTime, sum, mean, brokeRules, compound, curve, stats, streaks, isoOf, inRange, groupBy, byDay, byMonth, rewardRatio, journalCompletion, execution, watchCompliance, executionScore, gradeOf, rankScore, rankFromCounts, positionSize, dayRisk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
