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
// Words are matched from their start, so "made" is not "mad" and "unsure" is not "sure". Tense feelings are checked first.
  const MOODS = [
    { key: 'angry', label: 'Angry or frustrated', tense: true, re: /\b(revenge|angry|anger|frustrat|tilt|mad\b|annoyed|emotional)/ },
    { key: 'fomo', label: 'FOMO or rushed', tense: true, re: /\b(fomo|rush|chas|hurry|impatient|missed|missing out)/ },
    { key: 'nervous', label: 'Nervous or unsure', tense: true, re: /\b(anxious|anxiety|nervous|fear(ful)?\b|afraid|scared|worried|worry|unsure|hesita|doubt)/ },
    { key: 'greedy', label: 'Greedy or overconfident', tense: true, re: /\b(greed|overconfiden|cocky|euphori)/ },
    { key: 'bored', label: 'Bored or forcing it', tense: true, re: /\b(bored|boredom|forced|forcing)/ },
    { key: 'tired', label: 'Tired', tense: false, re: /\b(tired|sleepy|exhausted|drained)/ },
    { key: 'calm', label: 'Calm and focused', tense: false, re: /\b(calm|confident|sure\b|clear|patient|focus|disciplined|relaxed|neutral|relieved|happy|satisfied)/ }];
  const moodOf = text => { const x = String(text || '').toLowerCase(); return x ? MOODS.find(m => m.re.test(x)) || null : null; };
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
    if (v.includes('Over leveraged')) risk -= 40; if (v.includes('Moved stop loss')) risk -= 40; else if (t.risk_kept === false) risk -= 30;
    // The yes/no answer counts double; the checklist and exit rating count once each, when filled in
    const base = brokeRules(t) ? clamp(70 - 25 * Math.max(1, v.length)) : 100;
    const planParts = [base, base]; if (rated(t.setup_score)) planParts.push(Number(t.setup_score)); if (rated(t.q_exit)) planParts.push(Number(t.q_exit));
    let emo = 100; if (t.emotional) emo -= 35; if (v.includes('Revenge trade')) emo -= 35; if (v.includes('Entered early')) emo -= 15;
    if ([t.story_feeling, t.feel_during].some(x => (moodOf(x) || {}).tense)) emo -= 15;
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

  // ---- R: the result measured against what was at risk. 1R = the distance from entry to the first stop. ----
  const pos = x => x != null && x !== '' && Number(x) > 0;
  function plannedR(o) {
    const e = Number(o.entry_price), s = Number(o.stop_loss), p = Number(o.take_profit), d = o.direction === 'short' ? -1 : 1;
    if (!o.direction || !pos(e) || !pos(s) || !pos(p) || (e - s) * d <= 0 || (p - e) * d <= 0) return null;
    return (p - e) * d / ((e - s) * d);
  }
  // From prices when they are all there (fees not included), otherwise from the % result and the % risked (fees included).
  function rMultiple(t) {
    const e = Number(t.entry_price), s = Number(t.stop_loss), x = Number(t.exit_price), d = t.direction === 'short' ? -1 : 1;
    if (t.direction && pos(e) && pos(s) && pos(x) && (e - s) * d > 0) return { r: (x - e) * d / ((e - s) * d), from: 'prices' };
    if (pos(t.risk_pct)) return { r: pnlOf(t) / Number(t.risk_pct), from: 'percent' };
    return null;
  }
  // Prices that can't be right for the chosen direction
  function priceProblem(o) {
    const e = Number(o.entry_price), s = Number(o.stop_loss), p = Number(o.take_profit), d = o.direction === 'short' ? -1 : 1, side = o.direction === 'short' ? ['above', 'below'] : ['below', 'above'];
    if (!o.direction || !pos(e)) return null;
    if (pos(s) && (e - s) * d <= 0) return { field: 'stop_loss', text: `A ${o.direction}'s stop loss goes ${side[0]} the entry.` };
    if (pos(p) && (p - e) * d <= 0) return { field: 'take_profit', text: `A ${o.direction}'s target goes ${side[1]} the entry.` };
    return null;
  }

  // ---- PHASE 3: what the trades have in common ----
  const stamp = (d, t) => { const x = String(t || '').slice(0, 5); if (!d || !/^\d\d:\d\d$/.test(x) || x === '00:00') return null; const n = new Date(`${d}T${x}:00`).getTime(); return isNaN(n) ? null : n; };
  const openedAt = t => stamp(t.trade_date, t.trade_time), closedAt = t => stamp(t.exit_date, t.exit_time);
  // Trade times are on the trader's own clock. Sessions are fixed in UTC: 9 PM in Manila is the New York morning.
  function sessionOf(t) { const n = openedAt(t); if (n == null) return null; const h = new Date(n).getUTCHours(); return h < 7 ? 'Asia' : h < 12 ? 'London' : h < 16 ? 'London and New York overlap' : h < 21 ? 'New York' : 'Sydney'; }

  function rStats(trades) {
    const r = trades.map(rMultiple).filter(Boolean).map(x => x.r), w = r.filter(x => x > 0), l = r.filter(x => x < 0);
    return { n: r.length, avg: mean(r), total: r.length ? sum(r) : null, avgWin: mean(w), avgLoss: mean(l), best: r.length ? Math.max(...r) : null, worst: r.length ? Math.min(...r) : null, list: r };
  }
  // How each trade ended, next to its plan. Prices only, so fees don't blur it.
  const ENDS = ['Reached the target', 'Closed before the target', 'Won, no target set', 'About even', 'Cut before the stop', 'Stopped out', 'Lost more than planned'];
  function exitType(t) {
    const x = rMultiple(t); if (!x || x.from !== 'prices') return null; const p = plannedR(t), r = x.r;
    if (r < -1.1) return ENDS[6]; if (r <= -0.9) return ENDS[5]; if (r < -0.05) return ENDS[4]; if (r <= 0.05) return ENDS[3];
    return p == null ? ENDS[2] : r >= p * 0.95 ? ENDS[0] : ENDS[1];
  }
  // Share of the planned reward that winning trades brought home
  function captured(trades) { const l = trades.map(t => { const x = rMultiple(t), p = plannedR(t); return x && x.from === 'prices' && p && x.r > 0.05 ? x.r / p * 100 : null; }).filter(x => x != null); return { n: l.length, pct: mean(l) }; }

  // Where the true win rate probably sits (Wilson interval, 95%). Few trades give a wide range.
  function winRange(wins, n) {
    if (!n) return null; const z = 1.96, p = wins / n, d = 1 + z * z / n, mid = p + z * z / (2 * n), half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return { low: clamp((mid - half) / d * 100), high: clamp((mid + half) / d * 100) };
  }
  const rolling = (trades, size, hit) => { const l = [...trades].sort(byTime); return l.length < size ? [] : l.slice(size - 1).map((_, i) => Math.round(l.slice(i, i + size).filter(hit).length / size * 100)); };

  // Results by what came just before
  function afterRun(trades) { const out = { win: [], one: [], more: [] }; let run = 0; [...trades].sort(byTime).forEach((t, i) => { if (i) out[run === 0 ? 'win' : run === 1 ? 'one' : 'more'].push(t); run = t.result === 'loss' ? run + 1 : 0; }); return out; }
  // Opened within an hour of a losing trade closing (or of its entry, when no exit time was logged)
  function quickAfterLoss(trades, minutes) {
    const l = [...trades].sort(byTime);
    return l.filter((t, i) => { const p = l[i - 1]; if (!p || p.result !== 'loss') return false; const a = openedAt(t), b = closedAt(p) == null ? openedAt(p) : closedAt(p); return a != null && b != null && a >= b && a - b <= (minutes || 60) * 6e4; });
  }
  function raisedRisk(trades) { const l = [...trades].sort(byTime); return l.filter((t, i) => { const p = l[i - 1]; return p && p.result === 'loss' && pos(t.risk_pct) && pos(p.risk_pct) && Number(t.risk_pct) > Number(p.risk_pct) * 1.25; }); }
  function orderInDay(trades) { const out = [[], [], [], []]; Object.values(groupBy(trades, t => t.trade_date)).forEach(d => d.sort(byTime).forEach((t, i) => out[Math.min(3, i)].push(t))); return out; }
  // Why an entry looks impulsive. Every reason is something the trader recorded.
  function impulsive(t) {
    const v = t.rule_violations || [], why = [], m = moodOf(t.story_feeling);
    if (v.includes('Entered early')) why.push('entered early'); if (v.includes('No clear setup')) why.push('no clear setup'); if (v.includes('Revenge trade')) why.push('revenge trade');
    if (t.setup_grade === 'C') why.push('C setup'); if (t.setup_score != null && Number(t.setup_score) < 40) why.push('checklist under 40%'); if (m && ['fomo', 'angry', 'bored'].includes(m.key)) why.push(m.label.toLowerCase());
    return why;
  }

  // ---- Patterns. Compares the average result of each condition with all trades, and measures the gap against
  // how much results usually jump around: gap / (spread / square root of trades). One lucky trade does not pass. ----
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MIN_PATTERN = 5;
  function patterns(trades) {
    const n = trades.length, base = mean(trades.map(pnlOf)), spread = n > 1 ? Math.sqrt(sum(trades.map(t => (pnlOf(t) - base) ** 2)) / (n - 1)) : 0; if (n < MIN_PATTERN * 2 || !spread) return { edges: [], leaks: [], base };
    const g = {}, add = (k, t) => { (g[k] = g[k] || []).push(t); }, up = x => String(x || '').trim().toUpperCase();
    trades.forEach(t => {
      const pair = up(t.instrument), set = String(t.strategy || '').trim(), ses = sessionOf(t), rr = rewardRatio(t), d = new Date(t.trade_date + 'T00:00:00');
      if (pair) add(pair, t); if (set) add(set, t); if (ses) add(`${ses} session`, t); add(DAYS[d.getDay()] + 's', t);
      if (pair && set) add(`${set} on ${pair}`, t); if (set && ses) add(`${set}, ${ses} session`, t); if (pair && t.direction) add(`${pair} ${t.direction}s`, t);
      if (rr != null) add(rr >= 2.5 ? 'Planned 1:2.5 or more' : rr >= 1.5 ? 'Planned 1:1.5 to 1:2.5' : 'Planned under 1:1.5', t);
      if (t.timeframe) add(`${t.timeframe} timeframe`, t); if (t.structure) add(`${t.structure} market`, t); if (t.setup_grade) add(`${t.setup_grade} setups`, t);
      add(brokeRules(t) ? 'Breaking a rule' : 'Following your rules', t);
    });
    const seen = new Set(), all = Object.entries(g).filter(([, l]) => l.length >= MIN_PATTERN && l.length < n).map(([name, l]) => { const avg = mean(l.map(pnlOf)); return { name, trades: l, n: l.length, avg, winRate: l.filter(t => t.result === 'win').length / l.length * 100, z: (avg - base) / (spread / Math.sqrt(l.length)) }; })
      .map(x => ({ ...x, solid: x.n >= 20 && Math.abs(x.z) >= 2.5 })).sort((a, b) => Math.abs(b.z) - Math.abs(a.z) || a.name.length - b.name.length)
      .filter(x => { const k = x.trades.map(t => t.id == null ? t.trade_date + t.trade_time + pnlOf(t) : t.id).sort().join(); if (seen.has(k)) return false; seen.add(k); return true; });
    return { base, edges: all.filter(x => x.avg > 0 && x.z >= 1).slice(0, 5), leaks: all.filter(x => x.avg < 0 && x.z <= -1).slice(0, 5) };
  }

  // Can this way of trading last? 30% reward against risk, 30% discipline, 20% steady results, 20% drawdown.
  function sustain(trades) {
    const s = stats(trades), p = trades.map(pnlOf), m = mean(p), sd = Math.sqrt(mean(p.map(x => (x - m) ** 2))), pay = s.avgLoss ? (s.avgWin || 0) / s.avgLoss : s.avgWin ? 3 : 1;
    const parts = { payoff: Math.round(clamp(pay / 2 * 100)), discipline: Math.round(trades.filter(t => !t.emotional).length / trades.length * 100), consistency: Math.round(clamp(100 - sd * 6)), drawdown: Math.round(clamp(100 - curve(trades).maxDD * 2.5)) };
    return { parts, score: Math.round(parts.payoff * .3 + parts.discipline * .3 + parts.consistency * .2 + parts.drawdown * .2) };
  }
  // The same length of time just before a period
  function periodBefore(trades, range, today) {
    if (!range || range === 'all') return []; const n = Number(range), d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() - n); const to = isoOf(d); d.setDate(d.getDate() - (n - 1)); const from = isoOf(d);
    return trades.filter(t => t.trade_date >= from && t.trade_date <= to);
  }
  // What pulled the execution score down, counted
  function scoreLeaks(trades) {
    const out = { risk: [], plan: [], emotion: [], journal: [] }, count = (k, text, f) => { const n = trades.filter(f).length; if (n) out[k].push({ text, n }); }, has = x => t => (t.rule_violations || []).includes(x);
    count('risk', 'No risk:reward written', t => rewardRatio(t) == null); count('risk', 'Planned reward smaller than the risk', t => { const r = rewardRatio(t); return r != null && r < 1; }); count('risk', 'Moved the stop loss', has('Moved stop loss')); count('risk', 'Over leveraged', has('Over leveraged')); count('risk', 'Did not keep to the risk plan', t => t.risk_kept === false && !has('Moved stop loss')(t));
    const v = {}; trades.forEach(t => (t.rule_violations || []).forEach(x => { v[x] = (v[x] || 0) + 1; })); Object.entries(v).forEach(([x, n]) => out.plan.push({ text: x, n })); count('plan', 'Broke a rule without naming it', t => t.emotional && !(t.rule_violations || []).length);
    count('emotion', 'Revenge trade', has('Revenge trade')); count('emotion', 'Entered early', has('Entered early')); count('emotion', 'Felt tense before or during', t => [t.story_feeling, t.feel_during].some(x => (moodOf(x) || {}).tense)); count('emotion', 'Patience rated under 50', t => t.q_patience != null && Number(t.q_patience) < 50);
    const m = {}; trades.forEach(t => journalCompletion(t).missing.forEach(x => { m[x] = (m[x] || 0) + 1; })); Object.entries(m).forEach(([x, n]) => out.journal.push({ text: `No ${x} filled in`, n }));
    Object.values(out).forEach(l => l.sort((a, b) => b.n - a.n)); return out;
  }

  // ---- Instruments. Forex, gold and silver use the standard contract. Index and oil contracts differ
  // by broker, so those are a starting point the trader has to check ("check: true"). ----
  const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'NZD', 'CAD', 'SGD', 'HKD', 'CNH', 'SEK', 'NOK', 'DKK', 'PLN', 'HUF', 'CZK', 'MXN', 'ZAR', 'TRY', 'PHP', 'THB'];
  function instrument(symbol) {
    const k = String(symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), b = k.slice(0, 3), q = k.slice(3, 6);
    if (k.length === 6 && CCY.includes(b) && CCY.includes(q) && b !== q) return { type: 'forex', base: b, quote: q, contract: 100000, pip: q === 'JPY' || q === 'HUF' ? 0.01 : 0.0001, unit: 'lots', step: 0.01 };
    if (/^(XAU(USD)?|GOLD)$/.test(k)) return { type: 'commodity', base: 'XAU', quote: 'USD', contract: 100, unit: 'lots', step: 0.01 };
    if (/^(XAG(USD)?|SILVER)$/.test(k)) return { type: 'commodity', base: 'XAG', quote: 'USD', contract: 5000, unit: 'lots', step: 0.01 };
    if (/^(USOIL|UKOIL|WTI|BRENT|XTIUSD|XBRUSD)$/.test(k)) return { type: 'commodity', quote: 'USD', contract: 1000, unit: 'lots', step: 0.01, check: true };
    if (/^(NAS100|US100|USTEC|NDX|US30|DJ30|US500|SPX500|SPX|US2000)(USD)?$/.test(k)) return { type: 'index', quote: 'USD', contract: 1, unit: 'lots', step: 0.01, check: true };
    if (/^(GER40|DE40|DAX)(EUR)?$/.test(k)) return { type: 'index', quote: 'EUR', contract: 1, unit: 'lots', step: 0.01, check: true };
    if (/^(UK100|FTSE)(GBP)?$/.test(k)) return { type: 'index', quote: 'GBP', contract: 1, unit: 'lots', step: 0.01, check: true };
    if (/^(JP225|JPN225|NIKKEI)(JPY)?$/.test(k)) return { type: 'index', quote: 'JPY', contract: 1, unit: 'lots', step: 0.01, check: true };
    const c = k.match(/^([A-Z0-9]{2,10})(USDT|USDC|USD)$/); if (c) return { type: 'crypto', base: c[1], quote: 'USD', contract: 1, unit: 'units', step: 0.0001 };
    return null;
  }

  // ---- Position size ----
  // rate = what 1 unit of the quote currency is worth in the account currency.
  // Loss on one lot = stop distance x contract x rate. Size = money at risk / that, rounded DOWN so the risk is never exceeded.
  function positionSize(o) {
    const money = o.balance * o.riskPct / 100, distance = Math.abs(o.entry - o.stop), contract = o.contract || 1, rate = o.rate == null ? 1 : o.rate;
    if (!(o.balance > 0) || !(o.riskPct > 0) || !(o.entry > 0) || !(o.stop > 0) || !distance || !(rate > 0) || !(contract > 0)) return null;
    const perLot = distance * contract * rate, raw = money / perLot, step = o.step || 0, lots = step ? round(Math.floor(raw / step + 1e-9) * step, 8) : raw, long = o.entry > o.stop;
    const gain = o.target > 0 ? (o.target - o.entry) * (long ? 1 : -1) : null;
    return { money, distance, distancePct: distance / o.entry * 100, raw, lots, units: lots * contract, risk: lots * perLot, perLot, smallest: step * perLot, long,
      profit: gain > 0 ? lots * gain * contract * rate : null, rr: gain > 0 ? gain / distance : null, wrongTarget: gain != null && gain <= 0,
      value: lots * contract * o.entry * rate, margin: o.leverage > 0 ? lots * contract * o.entry * rate / o.leverage : null, pipValue: o.pip ? o.pip * contract * rate : null, pips: o.pip ? distance / o.pip : null };
  }

  // ---- Risk rules ----
  const level = (used, max) => !(max > 0) ? null : used >= max - 1e-9 ? 'over' : used >= max * 0.8 - 1e-9 ? 'near' : 'ok';
  const weekStart = (iso, first) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - (d.getDay() - (first || 0) + 7) % 7); return isoOf(d); };
  // How much of each limit is used. limits: { daily_loss, weekly_loss, max_drawdown, max_open_risk, max_trades }, in % of the account.
  function riskState(trades, open, limits, today, firstDay) {
    const L = limits || {}, from = weekStart(today, firstDay), c = curve(trades), dayT = trades.filter(t => t.trade_date === today), weekT = trades.filter(t => t.trade_date >= from && t.trade_date <= today);
    const row = (used, max) => ({ used, max: max > 0 ? Number(max) : null, level: level(used, Number(max)) }), openRisk = sum((open || []).map(p => Number(p.risk_pct) || 0));
    const day = Math.max(0, -compound(dayT.map(pnlOf)));
    return { day: row(day, L.daily_loss), week: row(Math.max(0, -compound(weekT.map(pnlOf))), L.weekly_loss), drawdown: row(c.dd, L.max_drawdown), open: row(openRisk, L.max_open_risk),
      trades: { used: dayT.length, max: L.max_trades > 0 ? Number(L.max_trades) : null, level: !(L.max_trades > 0) ? null : dayT.length > L.max_trades ? 'over' : dayT.length === Number(L.max_trades) ? 'near' : 'ok' },
      worst: day + openRisk, weekFrom: from };   // today's loss if every open stop is hit as well
  }
  // Every recorded trade that went against the trader's own rules, newest first
  function ruleBreaks(trades, rules, firstDay) {
    const R = rules || {}, out = [], add = (t, kind, text) => out.push({ t, kind, text }), days = groupBy(trades, t => t.trade_date), p1 = n => round(n, 1);
    trades.forEach(t => {
      if (R.risk_per_trade > 0) { if (Number(t.risk_pct) > Number(R.risk_per_trade)) add(t, 'size', `Risked ${p1(Number(t.risk_pct))}%. Your limit is ${R.risk_per_trade}% per trade.`); else if (-pnlOf(t) > Number(R.risk_per_trade) * 1.1) add(t, 'size', `Lost ${p1(-pnlOf(t))}%. Your limit is ${R.risk_per_trade}% per trade.`); }
      const rr = rewardRatio(t); if (R.min_rr > 0 && rr != null && rr < Number(R.min_rr) - 1e-9) add(t, 'rr', `Planned 1:${round(rr, 2)}. Your minimum is 1:${R.min_rr}.`);
    });
    Object.values(days).forEach(list => { list.sort(byTime); let net = 1, hit = false; list.forEach((t, i) => {
      if (hit) add(t, 'day', `Taken after the ${R.daily_loss}% daily limit was reached.`); else if (R.max_trades > 0 && i >= R.max_trades) add(t, 'count', `Trade ${i + 1} of the day. Your limit is ${R.max_trades}.`);
      net *= 1 + pnlOf(t) / 100; if (R.daily_loss > 0 && (1 - net) * 100 >= Number(R.daily_loss) - 1e-9) hit = true; }); });
    if (R.weekly_loss > 0) Object.values(groupBy(trades, t => weekStart(t.trade_date, firstDay))).forEach(list => { list.sort(byTime); let net = 1, hit = false; list.forEach(t => { if (hit) add(t, 'week', `Taken after the ${R.weekly_loss}% weekly limit was reached.`); net *= 1 + pnlOf(t) / 100; if ((1 - net) * 100 >= Number(R.weekly_loss) - 1e-9) hit = true; }); });
    return out.sort((a, b) => byTime(b.t, a.t));
  }

  // ---- Today's plan against what happened ----
  function dayRisk(dayTrades, plan) {
    const net = compound(dayTrades.map(pnlOf)), lost = Math.max(0, -net), n = dayTrades.length;
    return { net, lost, n, loss: level(lost, Number(plan.maxLoss)), count: !(plan.maxTrades > 0) ? null : n > plan.maxTrades ? 'over' : n === Number(plan.maxTrades) ? 'near' : 'ok' };
  }

  const api = { RISK_LIMIT_PCT, MIN_RANKED_TRADES, WEIGHTS, pnlOf, round, byTime, sum, mean, brokeRules, compound, curve, stats, streaks, isoOf, inRange, groupBy, byDay, byMonth, rewardRatio, journalCompletion, execution, watchCompliance, executionScore, gradeOf, rankScore, rankFromCounts, plannedR, rMultiple, priceProblem, instrument, positionSize, riskState, ruleBreaks, weekStart, dayRisk, MOODS, ENDS, MIN_PATTERN, moodOf, sessionOf, rStats, exitType, captured, winRange, rolling, afterRun, quickAfterLoss, raisedRisk, orderInDay, impulsive, patterns, sustain, periodBefore, scoreLeaks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
