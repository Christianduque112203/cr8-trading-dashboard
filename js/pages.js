// The pages a student sees.
const PAGES = { today: renderToday, brief: renderBrief, econ: renderEcon, mine: renderMine, log: renderLogForm, watch: renderWatchlist, tv: renderTv, calc: renderRiskCalc, rmc: renderRiskCenter, perf: renderPerf, risk: renderRiskPage, strat: renderStrat, behav: renderBehav, progress: renderProgress, score: renderScore, board: renderLeaderboard, market: renderMarket, news: renderNews, chal: renderChallenges, report: renderReport, prop: renderProp, sim: renderSim, profile: renderProfile, settings: renderSettings };
const RANGES = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '1 year'], ['all', 'All']];
const rangeSeg = () => `<div class="seg mini" role="group" aria-label="Period">${RANGES.map(([k, l]) => `<button data-range="${k}" aria-pressed="${state.range === k}">${l}</button>`).join('')}</div>`;
function bindRange(v, again) { v.querySelectorAll('[data-range]').forEach(b => { b.onclick = () => { state.range = b.dataset.range; again(); const x = v.querySelector(`[data-range="${state.range}"]`); if (x) x.focus(); }; }); }
const rangeWord = () => state.range === 'all' ? 'all your trades' : state.range === '365' ? 'the last year' : `the last ${state.range} days`;

// Today's plan comes first; the standing rules from the Risk center fill any gap.
function limitsFor(d) { const p = readDay(d), r = state.rules || {}; return { ...r, daily_loss: p.maxLoss > 0 ? +p.maxLoss : r.daily_loss, max_trades: p.maxTrades > 0 ? +p.maxTrades : r.max_trades }; }
const riskNow = (trades, d) => Calc.riskState(trades, state.open, limitsFor(d || localISODate()), d || localISODate(), prefs.week);

function workflow(d, trades) {
  const p = readDay(d), lim = limitsFor(d), set = lim.daily_loss > 0 && lim.max_trades > 0, t = trades.filter(x => x.trade_date === d), weak = t.filter(x => Calc.journalCompletion(x).score < 75), watching = (state.watch || []).filter(w => w.status === 'watching').length;
  return [
    { k: 'prep', name: 'Pre-market preparation', done: p.prep, tick: true, note: 'Sleep, screens, rules in front of you' },
    { k: 'econ', name: 'Economic calendar reviewed', done: p.econ, tick: true, go: 'econ', note: 'Know the news times before you enter' },
    { k: 'watch', name: 'Watchlist prepared', done: watching > 0, go: 'watch', note: watching ? `${plural(watching, 'setup')} waiting` : 'Add the setups you would take' },
    { k: 'bias', name: 'Market bias set', done: !!p.bias, go: 'brief', note: p.bias ? p.bias : 'Bullish, bearish or neutral' },
    { k: 'risk', name: 'Risk planned', done: set, go: 'brief', note: set ? `Stop at ${lim.daily_loss}% or ${plural(lim.max_trades, 'trade')}` : 'Set a loss limit and a trade limit' },
    { k: 'trade', name: 'Traded, or chose to wait', done: t.length > 0 || p.skip, skip: !t.length, note: t.length ? `${plural(t.length, 'trade')} logged` : p.skip ? 'You chose not to trade' : 'No setup is a valid answer' },
    { k: 'journal', name: 'Journal complete', done: (t.length > 0 && !weak.length) || (!t.length && p.skip), go: t.length ? 'mine' : null, note: t.length ? (weak.length ? `${plural(weak.length, 'trade')} missing details` : 'Every trade has its details') : 'Counts once you trade or skip' },
    { k: 'review', name: 'Post-market review', done: !!p.review.trim(), go: 'brief', note: p.review.trim() ? 'Written' : 'Two sentences are enough' }
  ];
}
function workflowHTML(d, trades) {
  const w = workflow(d, trades), n = w.filter(x => x.done).length;
  return `<section class="panel" aria-label="Today's workflow"><div class="ph"><h2>Today's workflow</h2><span class="small soft">${n} of ${w.length}</span></div><div class="steps" aria-hidden="true">${w.map(x => `<i class="${x.done ? 'on' : ''}"></i>`).join('')}</div><div class="rows wf">${w.map(x => `<div class="${x.done ? 'done' : ''}">${x.tick || x.skip ? `<button class="tick ${x.done ? 'on' : ''}" data-wf="${x.k}" aria-pressed="${x.done}" aria-label="${x.skip ? 'I chose not to trade today' : esc(x.name)}">${x.done ? ic('check', 's') : ''}</button>` : `<span class="tick still ${x.done ? 'on' : ''}">${x.done ? ic('check', 's') : ''}</span>`}<div><b>${x.name}</b><p>${esc(x.note)}</p></div>${x.go ? `<button class="btn-plain small" data-go="${x.go}" aria-label="Open ${esc(PAGE_NAME[x.go])}">Open</button>` : ''}</div>`).join('')}</div><div class="pb">${planNote()}</div></section>`;
}
function bindWorkflow(v, d, again) { v.querySelectorAll('[data-wf]').forEach(b => { b.onclick = () => { const k = b.dataset.wf === 'trade' ? 'skip' : b.dataset.wf; writeDay(d, { [k]: !readDay(d)[k] }); again(); const x = v.querySelector(`[data-wf="${b.dataset.wf}"]`); if (x) x.focus(); }; }); }

function riskNotice(d, trades) {
  const s = riskNow(trades, d), out = [], say = (k, over, near) => { if (s[k].level === 'over') out.push(over); else if (s[k].level === 'near') out.push(near); };
  say('day', `You are down ${r1(s.day.used)}% today. Your limit was ${s.day.max}%. Stop trading for the day.`, `You are down ${r1(s.day.used)}% today, close to your ${s.day.max}% limit.`);
  say('trades', `You took ${s.trades.used} trades today. Your plan was ${s.trades.max}.`, `That was your last planned trade today (${s.trades.max}).`);
  say('week', `You are down ${r1(s.week.used)}% this week. Your limit is ${s.week.max}%. Stop until next week.`, `You are down ${r1(s.week.used)}% this week, close to your ${s.week.max}% limit.`);
  say('drawdown', `Your account is ${r1(s.drawdown.used)}% below its high. Your limit is ${s.drawdown.max}%. Stop, and talk to your mentor.`, `Your account is ${r1(s.drawdown.used)}% below its high, close to your ${s.drawdown.max}% limit.`);
  say('open', `Your open positions risk ${r1(s.open.used)}% together. Your limit is ${s.open.max}%. Don't add another one.`, `Your open positions risk ${r1(s.open.used)}% together, close to your ${s.open.max}% limit.`);
  return out.length ? `<section class="panel alert ${['day', 'trades', 'week', 'drawdown', 'open'].some(k => s[k].level === 'over') ? 'over' : ''}" role="alert">${ic('risk')}<div>${out.map(x => `<p>${x}</p>`).join('')}</div></section>` : '';
}

// ===================== Account overview =====================
// cap: starting balance, 0 when there is none yet, null when dollars don't apply (one account out of several)
function metricsHTML(list, all, cap) {
  const part = cap === null; if (cap === undefined) cap = state.capital;
  const s = Calc.stats(list), c = Calc.curve(list), whole = Calc.curve(all), n = s.n, na = '\u2013';
  // Money needs a starting balance. The balance before this period = start x growth up to it.
  const first = list.length ? [...list].sort(byTime)[0] : null, before = first ? Calc.curve(all.filter(t => byTime(t, first) < 0)).net : whole.net, base = cap * (1 + before / 100);
  const m = (l, v, note, cls) => `<div class="m"><span>${l}</span><b class="${cls || ''}">${v}</b><small>${note}</small></div>`, addCap = part ? 'shown for all accounts together' : '<button class="linkish" data-go="profile">Add your balance</button>';
  return `<section class="panel metrics" aria-label="Account overview">
    ${m('Net result', cap ? signed(base * c.net / 100) : na, cap ? 'from your starting balance' : addCap, cap && n ? wl(c.net) : '')}
    ${m('Account equity', cap ? usd(cap * (1 + whole.net / 100)) : na, cap ? `started at ${usd(cap, 0)}` : addCap)}
    ${m('Account change', n ? pct(c.net) : na, n ? 'compounded' : 'no trades in this period', n ? wl(c.net) : '')}
    ${m('Highest equity', cap ? usd(cap * (1 + whole.peak / 100)) : n ? pct(c.peak) : na, n ? (c.dd > 0.004 ? `${r1(c.dd)}% below it now` : 'you are there now') : 'your best point')}
    ${m('Win rate', n ? r1(s.winRate) + '%' : na, n ? `${plural(s.wins, 'win')}, ${s.losses} ${s.losses === 1 ? 'loss' : 'losses'}` : 'share of trades won')}
    ${m('Profit factor', s.profitFactor == null ? na : r2(s.profitFactor).toFixed(2), s.profitFactor == null ? (n ? 'no losses yet' : 'gains divided by losses') : 'gains divided by losses')}
    ${m('Expectancy', n ? pct(s.expectancy) : na, 'average result per trade', n ? wl(s.expectancy) : '')}
    ${m('Max drawdown', n ? (c.maxDD > 0.004 ? '\u2212' + r1(c.maxDD) + '%' : '0%') : na, 'deepest drop from a high', c.maxDD > 0.004 ? 'down' : '')}
    ${m('Total trades', n, n ? `${s.followed} by your rules` : 'in this period')}
    ${m('Average win', s.avgWin == null ? na : pct(s.avgWin), 'per winning trade')}
    ${m('Average loss', s.avgLoss == null ? na : pct(-s.avgLoss), 'per losing trade')}
    ${m('Longest streaks', n ? `${s.longestWin} / ${s.longestLoss}` : na, 'wins in a row / losses in a row')}
  </section>`;
}

const CHART_TABS = [['equity', 'Equity'], ['cumulative', 'Cumulative'], ['daily', 'Daily'], ['drawdown', 'Drawdown'], ['monthly', 'Monthly'], ['spread', 'Wins and losses']];
function chartPanel(title) { return `<section class="panel chartp" aria-label="${title}"><div class="ph"><h2>${title}</h2><div class="seg mini" role="group" aria-label="Chart">${CHART_TABS.map(([k, l]) => `<button data-chart="${k}" aria-pressed="${state.chart === k}">${l}</button>`).join('')}</div></div><div class="pb"><p class="small soft" id="chNote"></p><div class="eq" id="chBox"></div><div id="chKey"></div></div></section>`; }
function drawChart(v, list, cap) {
  if (cap === undefined) cap = state.capital;
  const note = v.querySelector('#chNote'), key = v.querySelector('#chKey'), old = v.querySelector('#chBox'), box = Object.assign(document.createElement('div'), { className: 'eq', id: 'chBox' });
  old.replaceWith(box); key.innerHTML = '';
  v.querySelectorAll('[data-chart]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.chart === state.chart)); b.onclick = () => { state.chart = b.dataset.chart; drawChart(v, list, cap); }; });
  if (!list.length) { note.textContent = ''; box.innerHTML = state.mine.length ? `<div class="noshot tall"><h2>No trades in ${rangeWord()}</h2><p>Choose a longer period to see the chart.</p></div>` : empty('Your first candle goes here', 'Every trade you log becomes one candle: green for a win, red for a loss.', true); return; }
  const c = Calc.curve(list), days = Calc.byDay(list);
  if (state.chart === 'equity') { note.textContent = 'One candle per trade. Each opens where the last one closed. Tap a candle to open the trade.'; equityCandles(box, list); key.innerHTML = CANDLE_KEY; }
  if (state.chart === 'cumulative') { let f = 1; const pts = days.map(d => { f *= 1 + d.net / 100; const ch = (f - 1) * 100; return { label: niceDate(d.key, { day: 'numeric', month: 'short' }), y: cap ? cap * ch / 100 : ch, note: `${cap ? signed(cap * ch / 100) + ', ' : ''}${pct(ch)}<br><span class="soft">that day ${pct(d.net)}</span>` }; }); note.textContent = cap ? 'Profit and loss added up day by day, from your starting balance.' : 'Account change added up day by day.'; lineChart(box, pts, { money: !!cap, color: c.net >= 0 ? UP : DOWN, label: `Cumulative result, now ${pct(c.net)}` }); }
  if (state.chart === 'daily') { note.textContent = 'Result per trading day. Tap a bar to open the day.'; barChart(box, days.map(d => ({ label: niceDate(d.key, { day: 'numeric', month: 'short' }), y: d.net, day: d.key, note: `<b>${niceDate(d.key)}</b><br><span class="${wl(d.net)}">${pct(d.net)}</span> over ${plural(d.n, 'trade')}` })), { label: 'Result per day' }); }
  if (state.chart === 'drawdown') { note.textContent = `How far the account sat below its high point. Deepest: ${r1(c.maxDD)}%.`; lineChart(box, c.pts.map(p => ({ label: niceDate(p.t.trade_date, { day: 'numeric', month: 'short' }), y: -p.dd, note: p.dd > 0.004 ? `${r1(p.dd)}% below the high` : 'At the high point' })), { color: DOWN, label: `Drawdown, deepest ${r1(c.maxDD)}%` }); }
  if (state.chart === 'monthly') { note.textContent = 'Result per month, compounded.'; monthHeat(box, list); }
  if (state.chart === 'spread') {
    const edges = [[-1e9, -3, 'Under \u22123'], [-3, -2, '\u22123 to \u22122'], [-2, -1, '\u22122 to \u22121'], [-1, 0, '\u22121 to 0'], [0, 1, '0 to 1'], [1, 2, '1 to 2'], [2, 3, '2 to 3'], [3, 1e9, 'Over 3']], s = Calc.stats(list);
    note.textContent = `${plural(s.wins, 'win')} averaging ${s.avgWin == null ? '0%' : pct(s.avgWin)}, ${s.losses} ${s.losses === 1 ? 'loss' : 'losses'} averaging ${s.avgLoss == null ? '0%' : pct(-s.avgLoss)}. Trades grouped by size, in % of the account.`;
    barChart(box, edges.map(([lo, hi, l]) => { const k = list.filter(t => { const p = pnlOf(t); return hi <= 0 ? p >= lo && p < hi : p >= lo && p < hi; }).length; return { label: l, y: k, color: hi <= 0 ? DOWN : UP, note: `<b>${l}%</b><br>${plural(k, 'trade')}` }; }), { label: 'Trades by size of result', count: true, keepAll: true, wide: true });
  }
}

// ===================== Execution score =====================
const PART = { risk: ['Risk management', 'Write the risk:reward before you enter, and never move your stop or oversize.'], plan: ['Trading plan', 'Take only setups that pass your checklist, and exit where the plan said.'], emotion: ['Emotional discipline', 'After a loss, wait an hour before the next entry. Revenge trades cost the most here.'], journal: ['Journal completion', 'Add a screenshot, your reason for entry and how you felt.'], watch: ['Watchlist use', 'Put the pair on your watchlist before you trade it.'] };
const scoreOf = list => Calc.executionScore(list, state.watch);
function weakest(s) { return s.measured.slice().sort((a, b) => s.parts[a] - s.parts[b]); }
function scoreHTML(list) {
  const s = scoreOf(list);
  if (!s) return `<section class="panel pb"><h2>Execution score</h2><p class="soft mt6">Log a trade ${state.mine.length ? 'in this period ' : ''}to get your score. It measures how you trade, never how much you made.</p></section>`;
  const t = Math.round(s.total), order = weakest(s), low = order[0], top = order[order.length - 1];
  return `<section class="panel pb" aria-label="Execution score"><div class="between"><h2>Execution score</h2><button class="btn-plain small" data-go="score">Details</button></div><div class="bigscore"><b>${t}</b><span class="grade ${gradeOf(t)}">${gradeOf(t)}</span><p class="small soft">How you trade, not how much you made</p></div>${Object.keys(Calc.WEIGHTS).map(k => s.parts[k] == null ? `<div class="meter"><div><span>${PART[k][0]} <span class="small muted">${Calc.WEIGHTS[k]}%</span></span><span class="small muted">not measured yet</span></div><div class="bar"></div></div>` : meter(`${PART[k][0]} <span class="small muted">${Calc.WEIGHTS[k]}%</span>`, Math.round(s.parts[k]))).join('')}${s.parts[low] < 85 ? `<p class="tipline"><b>Work on: ${PART[low][0].toLowerCase()}.</b> ${PART[low][1]}</p>` : `<p class="tipline"><b>Strongest: ${PART[top][0].toLowerCase()}.</b> Nothing is weak right now. Keep it steady.</p>`}</section>`;
}

// ===================== Command Center =====================
function renderToday(v, trades) {
  const today = localISODate(), list = Calc.inRange(trades, state.range, today), st = Calc.streaks(trades), again = () => renderToday(v, state.mine);
  const tier = computeTier(state.mine, state.currentCode);
  v.innerHTML = `
    <div class="pagehead"><div><h1>Command Center</h1><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. ${esc(TRADING_QUOTES[Math.floor(Date.now() / 864e5) % TRADING_QUOTES.length])}</p></div>${rangeSeg()}</div>
    <div class="cc">
      <div class="a-note">${riskNotice(today, trades)}${st.currentLoss >= 3 ? `<section class="panel alert">${ic('risk')}<div><p><b>${st.currentLoss} losses in a row.</b> Step away, read your last few trades for a pattern, and come back with a clear head.</p></div></section>` : ''}${mentorNotes()}</div>
      <div class="a-metrics">${metricsHTML(list, trades)}</div>
      <div class="a-chart">${chartPanel('Performance')}</div>
      <div class="a-score">${scoreHTML(list)}</div>
      <div class="a-flow">${workflowHTML(today, trades)}</div>
      <div class="a-cal"><section class="panel" id="calBox"></section></div>
      <div class="a-last"><section class="panel"><div class="ph"><h2>Latest trades</h2>${trades.length ? '<button class="btn-plain small" data-go="mine">See all</button>' : ''}</div><div class="rows mt6">${trades.length ? trades.filter(t => !t.archived).slice(0, 4).map(tradeRow).join('') : '<p class="muted padx">Nothing logged yet.</p>'}</div></section>
        <section class="panel pb rankcard"><span class="gold">${tierMark(tier.currentIndex, 36, true)}</span><div><h2>${tier.name}</h2><p class="small soft">${tier.next ? `${tier.next.name} needs ${tier.next.minTrades} trades and a rank score of ${tier.next.minScore}. You have ${tier.total} and ${tier.score}.` : 'The top rank. Keep protecting it.'}</p></div></section></div>
    </div>${RISK_LINE}`;
  drawChart(v, list); renderCalendar(v.querySelector('#calBox'), trades); bindNotes(v); bindRows(v, trades); bindRange(v, again); bindWorkflow(v, today, again);
}

// ===================== Trading calendar =====================
function renderCalendar(box, trades) {
  const now = new Date(), today = localISODate(now), start = prefs.week;
  if (!state.cal) {
    const latest = trades.length ? [...trades].sort(byTime).pop().trade_date : today;
    const on = latest.slice(0, 7) < today.slice(0, 7) && now.getDate() <= 7 ? new Date(latest + 'T00:00:00') : now;
    state.cal = { y: on.getFullYear(), m: on.getMonth() };
  }
  const { y, m } = state.cal, mk = `${y}-${String(m + 1).padStart(2, '0')}`, month = trades.filter(t => t.trade_date.startsWith(mk)), days = Object.fromEntries(Calc.byDay(month).map(d => [d.key, d]));
  const last = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() - start + 7) % 7, top = Math.max(1, ...Object.values(days).map(d => Math.abs(d.net)));
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], s = Calc.stats(month), score = scoreOf(month), list = Object.values(days), best = list.slice().sort((a, b) => b.net - a.net)[0], worst = list.slice().sort((a, b) => a.net - b.net)[0];
  const by = prefs.calBy || ''; let cells = '';
  for (let i = 0; i < Math.ceil((lead + last) / 7) * 7; i++) {
    const n = i - lead + 1, key = `${mk}-${String(n).padStart(2, '0')}`, d = days[key], note = n >= 1 && n <= last && (() => { const p = readDay(key); return !!(p.note || p.review); })();
    if (n < 1 || n > last) cells += '<div class="day off"></div>';
    else if (!d) cells += `<button class="day ${key === today ? 'now' : ''}" data-day="${key}" aria-label="${niceDate(key)}, no trades${note ? ', has a note' : ''}"><span class="d">${n}</span>${note ? '<i class="nt"></i>' : ''}</button>`;
    else {
      const ex = Math.round(Calc.mean(d.trades.map(t => Calc.execution(t).total))), full = d.trades.every(t => Calc.journalCompletion(t).score >= 75), broke = d.trades.some(brokeRules);
      cells += `<button class="day ${by === 'exec' ? (ex >= 70 ? 'x' : 'l') : d.net > 0 ? 'w' : d.net < 0 ? 'l' : ''} ${key === today ? 'now' : ''}" style="--i:${by === 'exec' ? r2(ex >= 70 ? (ex - 60) / 40 : (70 - ex) / 70) : r2(Math.abs(d.net) / top)}" data-day="${key}" aria-label="${niceDate(key)}: ${pct(d.net)}, ${plural(d.n, 'trade')}, execution ${ex}${broke ? ', a rule was broken' : ''}${full ? '' : ', journal incomplete'}">${broke ? '<i class="rb"></i>' : ''}<span class="d">${n}</span><span class="p">${d.net > 0 ? '+' : d.net < 0 ? '\u2212' : ''}${Math.abs(r1(d.net))}%</span><span class="n">${plural(d.n, 'trade')}</span><span class="n">Exec ${ex}${full ? '' : ' <em>incomplete</em>'}</span>${note ? '<i class="nt"></i>' : ''}</button>`;
    }
    if (i % 7 === 6) { const wk = Object.values(days).filter(x => { const q = +x.key.slice(8); return q > n - 7 && q <= n; }); cells += `<div class="wk">${wk.length ? `<b class="${wl(Calc.compound(wk.map(x => x.net)))}">${pct(r1(Calc.compound(wk.map(x => x.net))))}</b><span class="muted">${plural(Calc.sum(wk.map(x => x.n)), 'trade')}</span>` : ''}</div>`; }
  }
  const fact = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  box.innerHTML = `<div class="ph"><h2>${new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><div class="calnav"><select id="calBy" aria-label="Color the days by"><option value="">Result</option><option value="exec" ${by === 'exec' ? 'selected' : ''}>Execution</option></select><button data-mv="-1" aria-label="Previous month">${ic('left', 's')}</button><button data-mv="1" aria-label="Next month" ${y === now.getFullYear() && m === now.getMonth() ? 'disabled' : ''}>${ic('right', 's')}</button></div></div>
    <div class="pb"><dl class="monthsum">${month.length ? fact('Result', `<span class="${wl(Calc.compound(month.map(pnlOf)))}">${pct(Calc.compound(month.map(pnlOf)))}</span>`) + fact('Trades', s.n) + fact('Win rate', r1(s.winRate) + '%') + fact('Execution', Math.round(score.total)) + fact('Best day', best.net > 0 ? `${pct(r1(best.net))}` : '\u2013') + fact('Worst day', worst.net < 0 ? `${pct(r1(worst.net))}` : '\u2013') : fact('Trades', 'None this month')}</dl>
    <div class="cal">${Array.from({ length: 7 }, (_, i) => `<span class="dow">${names[(i + start) % 7]}</span>`).join('')}<span class="dow wk">Week</span>${cells}</div>
    <div class="key"><span><i class="kr"></i>Broke a rule</span><span><i class="kn"></i>Has a note</span>${by === 'exec' ? '<span>Gold: execution 70 or more. Red: under 70.</span>' : ''}${month.length ? '<button class="linkish" id="calRep">Open this month\'s report</button>' : ''}</div></div>`;
  box.querySelector('#calBy').onchange = e => { prefs.calBy = e.target.value; savePrefs(); renderCalendar(box, trades); }; const rp = box.querySelector('#calRep'); if (rp) rp.onclick = () => { state.rm = mk; go('report'); };
  box.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => { const d = new Date(y, m + +b.dataset.mv, 1); state.cal = { y: d.getFullYear(), m: d.getMonth() }; renderCalendar(box, trades); box.querySelector(`[data-mv="${b.dataset.mv}"]`).focus(); }; });
  box.querySelectorAll('[data-day]').forEach(b => { b.onclick = () => openDay(b.dataset.day); });
}
// Everything that happened on one day
function openDay(d) {
  const t = state.mine.filter(x => x.trade_date === d).sort(byTime), p = readDay(d), ex = t.length ? Math.round(Calc.mean(t.map(x => Calc.execution(x).total))) : null, jr = t.length ? Math.round(Calc.mean(t.map(x => Calc.journalCompletion(x).score))) : null, net = Calc.compound(t.map(pnlOf));
  const f = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  const dlg = openDialog(dlgHead(niceDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), t.length ? plural(t.length, 'trade') : 'No trades') + `<div class="db">${t.length ? `<dl class="monthsum">${f('Result', `<span class="${wl(net)}">${pct(net)}</span>`)}${f('Execution', `${ex}, ${gradeOf(ex)}`)}${f('Journal', jr + '% filled in')}</dl><div class="rows boxed">${t.map(tradeRow).join('')}</div>` : ''}${p.bias || p.maxLoss || p.review ? `<dl class="says mt14">${p.bias ? `<dt>Bias that day</dt><dd>${esc(p.bias)}${p.why ? `: ${esc(p.why)}` : ''}</dd>` : ''}${p.maxLoss ? `<dt>Risk plan</dt><dd>Stop at ${esc(p.maxLoss)}%${p.maxTrades ? ` or ${plural(+p.maxTrades, 'trade')}` : ''}</dd>` : ''}${p.review ? `<dt>Review</dt><dd>${esc(p.review)}</dd>` : ''}</dl>` : ''}<div class="field mt14"><label for="dayNote">Note for this day</label><textarea id="dayNote" placeholder="What should you remember about this day?">${esc(p.note)}</textarea></div>${planNote()}</div>`, { width: 560, onClose: () => { const b = document.getElementById('calBox'); if (b) renderCalendar(b, state.mine); } });
  dlg.$('#dayNote').oninput = e => writeDay(d, { note: e.target.value });
  bindRows(dlg.el, t);
}

// ===================== Daily briefing =====================
function renderBrief(v, trades) {
  const d = localISODate(), p = readDay(d), again = () => renderBrief(v, state.mine), past = Calc.byDay(trades).filter(x => x.key < d).pop(), recent = Calc.inRange(trades, '30', d), s = scoreOf(recent.length >= 3 ? recent : trades), low = s && weakest(s)[0], next = getNextSessionEvent(), watching = (state.watch || []).filter(w => w.status === 'watching');
  const pick = x => `<button type="button" data-bias="${x}" aria-pressed="${p.bias === x}">${x}</button>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Daily briefing</h1><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. Five minutes here before the first chart.</p></div></div>${riskNotice(d, trades)}
  <div class="cols even"><div class="stack">
    <section class="panel pb"><h2>Where things stand</h2><dl class="says mt6">
      <dt>Markets</dt><dd>${getMarketStatus().map(m => `${m.name} ${m.open ? 'open' : 'closed'}`).join(', ')}${getMarketStatus()[0].open && next ? `. ${next.name} ${next.kind} in ${next.hours ? next.hours + ' h ' : ''}${next.minutes} min` : ''}.</dd>
      <dt>Your last trading day</dt><dd>${past ? `${niceDate(past.key, { weekday: 'long', day: 'numeric', month: 'short' })}: <span class="${wl(past.net)}">${pct(past.net)}</span> over ${plural(past.n, 'trade')}${past.trades.some(brokeRules) ? '. A rule was broken.' : '. All by your rules.'}` : 'None yet.'}</dd>
      <dt>Focus for today</dt><dd class="lesson">${low ? PART[low][1] : 'Log your first trade, win or loss.'}</dd></dl></section>
    <section class="panel"><div class="ph"><h2>Setups you are waiting for</h2><button class="btn-plain small" data-go="watch">Watchlist</button></div><div class="rows mt6">${watching.length ? watching.map(w => `<div class="padx py"><b>${esc(w.instrument || 'Setup')}</b> ${w.bias ? `<span class="${w.bias === 'long' ? 'up' : 'down'}">${esc(w.bias)}</span>` : ''}<p class="small soft">${esc([w.setup, w.trigger_note && 'waiting for ' + w.trigger_note].filter(Boolean).join(', '))}</p></div>`).join('') : '<p class="muted padx py">None. Without a setup written down, there is nothing to take today.</p>'}</div></section>
    ${workflowHTML(d, trades)}</div>
  <div class="stack"><section class="panel pb"><h2 class="mb12">Plan the day</h2>
      <span class="lab">Market bias</span><div class="qlpair three ql">${['Bullish', 'Neutral', 'Bearish'].map(pick).join('')}</div>
      <div class="field mt14"><label for="bfWhy">Why?</label><textarea id="bfWhy" data-d="why" placeholder="Gold held the Asian low and the 4-hour trend is up.">${esc(p.why)}</textarea></div>
      <div class="two"><div class="field"><label for="bfLoss">Stop if I am down (%)</label><input id="bfLoss" data-d="maxLoss" type="number" inputmode="decimal" min="0" step="0.5" placeholder="${esc((state.rules || {}).daily_loss || 2)}" value="${esc(p.maxLoss)}" /></div><div class="field"><label for="bfMax">Most trades today</label><input id="bfMax" data-d="maxTrades" type="number" inputmode="numeric" min="1" step="1" placeholder="${esc((state.rules || {}).max_trades || 3)}" value="${esc(p.maxTrades)}" /></div></div>
      <p class="small soft">${state.rules && (state.rules.daily_loss || state.rules.max_trades) ? 'Leave these empty to use your standing rules from the <button class="linkish" data-go="rmc">Risk center</button>. ' : ''}You get a warning at 80% of your loss limit, and again when you reach it.</p></section>
    <section class="panel pb"><h2 class="mb12">After the market</h2><div class="field"><label for="bfRev">Review of the day</label><textarea id="bfRev" data-d="review" placeholder="What did I do well? What will I change tomorrow?">${esc(p.review)}</textarea></div>${planNote()}</section></div></div>`;
  v.querySelectorAll('[data-d]').forEach(e => { e.oninput = () => writeDay(d, { [e.dataset.d]: e.value }); if (e.tagName === 'INPUT' || e.id === 'bfRev') e.onchange = again; });
  v.querySelectorAll('[data-bias]').forEach(b => { b.onclick = () => { writeDay(d, { bias: readDay(d).bias === b.dataset.bias ? '' : b.dataset.bias }); again(); v.querySelector(`[data-bias="${b.dataset.bias}"]`).focus(); }; });
  bindWorkflow(v, d, again);
}

// ===================== Outside data: TradingView, framed so it can't reach this page =====================
const tvFrame = (kind, cfg, title) => `<iframe class="tv" title="${title}" loading="lazy" referrerpolicy="origin" allow="fullscreen" src="https://www.tradingview-widget.com/embed-widget/${kind}/?locale=en#${encodeURIComponent(JSON.stringify(cfg))}"></iframe>`;
function renderEcon(v) {
  const p = readDay(localISODate());
  v.innerHTML = `<div class="pagehead"><div><h1>Economic calendar</h1><p>Medium and high impact events. Live from TradingView, in your own time zone.</p></div><button id="ecDone" class="${p.econ ? '' : 'btn-gold'}">${p.econ ? ic('check', 's') + 'Reviewed today' : 'Mark as reviewed'}</button></div><section class="panel tvbox">${tvFrame('events', { colorTheme: 'dark', isTransparent: false, width: '100%', height: '100%', importanceFilter: '0,1', countryFilter: 'us,eu,gb,jp,au,ca,ch,nz,cn' }, 'Economic calendar by TradingView')}</section><p class="small muted mt6">If this stays empty, your browser or network is blocking TradingView. <a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noopener">Open it on TradingView</a>.</p>`;
  v.querySelector('#ecDone').onclick = () => { writeDay(localISODate(), { econ: !readDay(localISODate()).econ }); renderEcon(v); };
}
const TV_LIST = [['OANDA:XAUUSD', 'Gold'], ['FX:EURUSD', 'EUR/USD'], ['FX:GBPUSD', 'GBP/USD'], ['FX:USDJPY', 'USD/JPY'], ['BINANCE:BTCUSDT', 'BTC'], ['BINANCE:ETHUSDT', 'ETH'], ['BINANCE:SOLUSDT', 'SOL'], ['OANDA:NAS100USD', 'Nasdaq 100']];
function renderTv(v) {
  const s = state.tv = state.tv || 'OANDA:XAUUSD', list = TV_LIST.some(x => x[0] === s) ? TV_LIST : [...TV_LIST, [s, s.split(':')[1]]];
  let zone = 'Etc/UTC'; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || zone; } catch (e) { /* keep UTC */ }
  v.innerHTML = `<div class="pagehead"><div><h1>Charts</h1><p>Live charts from TradingView. Search any symbol inside the chart.</p></div></div>${segBar(list, s, 'tv')}<section class="panel tvbox big">${tvFrame('advanced-chart', { symbol: s, interval: '60', theme: 'dark', style: '1', timezone: zone, width: '100%', height: '100%', allow_symbol_change: true, hide_side_toolbar: false, backgroundColor: 'rgba(18, 17, 15, 1)' }, 'Live chart by TradingView')}</section><p class="small muted mt6">Drawings are not saved here. <a href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(s)}" target="_blank" rel="noopener">Open this chart on TradingView</a>.</p>`;
  v.querySelectorAll('[data-tv]').forEach(b => { b.onclick = () => { state.tv = b.dataset.tv; renderTv(v); }; });
}

function renderNews(v) {
  const l = state.news || [];
  v.innerHTML = `<div class="pagehead"><div><h1>Announcements</h1><p>From your CR8 mentors.</p></div></div>${l.length ? `<section class="panel"><div class="rows">${l.map(a => `<article class="padx py"><p class="small muted">${new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p><p class="wide">${esc(a.message)}</p></article>`).join('')}</div></section>` : empty('No announcements yet', 'News from your mentors will appear here.')}`;
}
function renderSettings(v) {
  const on = prefs.symbols;
  v.innerHTML = `<div class="pagehead"><div><h1>Settings</h1><p>These apply to this device.</p></div></div><div class="cols even"><section class="panel pb"><h2>Coins in the market strip</h2><p class="small soft mb12">Choose up to 8.</p><div class="chips">${Object.entries(COINS).map(([id, s]) => `<button data-coin="${id}" aria-pressed="${on.includes(id)}">${s}</button>`).join('')}</div></section>
  <div class="stack"><section class="panel pb"><h2 class="mb12">Display</h2><div class="field"><label for="stRange">Period shown first</label><select id="stRange">${RANGES.map(([k, l]) => `<option value="${k}" ${prefs.range === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label for="stWeek">Calendar week starts on</label><select id="stWeek"><option value="0" ${prefs.week === 0 ? 'selected' : ''}>Sunday</option><option value="1" ${prefs.week === 1 ? 'selected' : ''}>Monday</option></select></div><label class="keep"><input type="checkbox" id="stSound" ${prefs.sound ? 'checked' : ''} /> Play a sound for wins, badges and new ranks</label></section>
  <section class="panel pb"><h2>Your data</h2><p class="small soft mb12">Download every trade as a spreadsheet file (CSV).</p><button id="stCsv">${ic('save', 's')}Export my trades</button></section></div></div>`;
  v.querySelectorAll('[data-coin]').forEach(b => { b.onclick = () => { const id = b.dataset.coin; if (prefs.symbols.includes(id)) prefs.symbols = prefs.symbols.filter(x => x !== id); else if (prefs.symbols.length >= 8) { toast('That\'s the limit of 8. Remove one first.'); return; } else prefs.symbols = [...prefs.symbols, id]; savePrefs(); b.setAttribute('aria-pressed', String(prefs.symbols.includes(id))); paintStrip(); }; });
  v.querySelector('#stRange').onchange = e => { prefs.range = state.range = e.target.value; savePrefs(); toast('Saved'); };
  v.querySelector('#stWeek').onchange = e => { prefs.week = +e.target.value; savePrefs(); toast('Saved'); };
  v.querySelector('#stSound').onchange = e => { prefs.sound = e.target.checked; savePrefs(); if (prefs.sound) playWinChime(); };
  v.querySelector('#stCsv').onclick = () => exportTrades(state.mine);
}
// A cell that starts with = + - or @ could run as a formula in Excel, so text cells get a leading apostrophe
function exportTrades(list) {
  if (!list.length) { toast('No trades to export yet.'); return; }
  const cols = [['Date', 'trade_date'], ['Time', 'trade_time'], ['Instrument', 'instrument'], ['Setup', 'strategy'], ['Risk:reward', 'risk_reward'], ['Result', 'result'], ['Account change %', t => pnlOf(t)], ['Followed rules', t => brokeRules(t) ? 'No' : 'Yes'], ['Broken rules', t => (t.rule_violations || []).join('; ')], ['Execution score', t => Math.round(Calc.execution(t).total)], ['R-multiple', t => { const r = Calc.rMultiple(t); return r ? r2(r.r) : ''; }], ['Account', 'account'], ['Market', 'asset_class'], ['Direction', 'direction'], ['Entry price', 'entry_price'], ['Exit price', 'exit_price'], ['Stop loss', 'stop_loss'], ['Target', 'take_profit'], ['Size', 'position_size'], ['Size unit', 'size_unit'], ['Planned risk %', 'risk_pct'], ['Commission', 'commission'], ['Swap or funding', 'funding'], ['Exit date', 'exit_date'], ['Exit time', 'exit_time'], ['Timeframe', 'timeframe'], ['Market structure', 'structure'], ['Setup quality', 'setup_grade'], ['Checklist', t => (t.confluences || []).join('; ')], ['Reason for exit', 'exit_reason'], ['Feeling during', 'feel_during'], ['Feeling after', 'feel_after'], ['Confidence', 'confidence'], ['Kept to risk plan', t => t.risk_kept == null ? '' : t.risk_kept ? 'Yes' : 'No'], ['Setup checklist %', 'setup_score'], ['Patience', 'q_patience'], ['Exit to plan', 'q_exit'], ['Reason for entry', t => t.story_why || t.notes], ['Feeling before', 'story_feeling'], ['Take again', 'story_again'], ['Lesson', 'story_lesson'], ['Screenshot', 'screenshot_url'], ['Mentor reviewed', t => t.reviewed ? 'Yes' : 'No'], ['Archived', t => t.archived ? 'Yes' : 'No']];
  const cell = x => { if (typeof x === 'number') return x; let s = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = '\ufeff' + [cols.map(c => cell(c[0])), ...[...list].sort(byTime).map(t => cols.map(c => cell(typeof c[1] === 'function' ? c[1](t) : t[c[1]])))].map(r => r.join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `cr8-journal-${localISODate()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ===================== Mentor notes =====================
function mentorNotes() {
  const pending = (state.tasks || []).filter(a => !state.doneIds.has(a.id)).length;
  const ann = state.ann && localStorage.getItem('cr8_ann_seen') !== String(state.ann.id) ? state.ann : null;
  if (!(state.tasks || []).length && !ann) return '';
  return `<section class="panel note" aria-label="From your mentor">
    <div class="ph"><h2>From your mentor</h2>${pending ? `<span class="small soft">${pending} to do</span>` : ''}</div>
    <div class="rows" style="margin-top:8px">
      ${ann ? `<div class="item"><span class="win">${ic('bell')}</span><div><b>${esc(ann.message)}</b><br><button class="linkish" id="annOk">Got it</button></div></div>` : ''}
      ${state.tasks.map(a => { const done = state.doneIds.has(a.id); return `<div class="item ${done ? 'done' : ''}"><button class="tick ${done ? 'on' : ''}" data-task="${esc(a.id)}" aria-pressed="${done}" aria-label="Mark done: ${esc(a.title)}">${done ? ic('check', 's') : ''}</button><div><b>${esc(a.title)}</b>${a.detail ? `<p>${esc(a.detail)}</p>` : ''}</div></div>`; }).join('')}
    </div></section>`;
}
function bindNotes(root) {
  const ok = root.querySelector('#annOk'); if (ok) ok.onclick = () => { localStorage.setItem('cr8_ann_seen', String(state.ann.id)); renderShell(); };
  root.querySelectorAll('[data-task]').forEach(b => { b.onclick = async () => {
    b.disabled = true;
    const { error } = await sb.rpc('set_assignment_done', { p_assignment_id: b.dataset.task, p_trader_code: state.currentCode, p_done: b.getAttribute('aria-pressed') !== 'true' });
    if (error) { b.disabled = false; toast('That didn\'t save. Try again.'); return; }
    await loadDesk(); renderShell();
  }; });
}

// ===================== Journal =====================
const tradeRow = t => `<button class="tl" data-trade="${esc(t.id)}"><i class="cd ${pnlOf(t) > 0 ? 'w' : 'l'}"></i><span class="a">${esc(t.instrument || 'Trade')}</span><span class="b num ${wl(pnlOf(t))}">${pct(pnlOf(t))}</span><span class="c">${niceDate(t.trade_date, { day: 'numeric', month: 'short' })}${brokeRules(t) ? ', <span class="flag">broke a rule</span>' : ''}${t.story_lesson ? `: ${esc(t.story_lesson)}` : ''}</span><span class="e">${gradeTag(t)}</span></button>`;
function bindRows(root, trades, mentor) {
  root.querySelectorAll('[data-trade]').forEach(b => { b.onclick = () => { const t = trades.find(x => String(x.id) === b.dataset.trade); if (t) openTradeDetail(t, mentor); }; });
}

function renderMine(v, trades) {
  const q = state.jr = state.jr || { show: 'all', find: '', sort: 'date', dir: -1, per: 'all', market: '', dir2: '', account: '' };
  const COLS = [['date', 'Date'], ['instrument', 'Pair'], ['strategy', 'Setup'], ['pnl', 'Result', 1], ['r', 'R', 1], ['rr', 'Planned', 1], ['rules', 'Rules'], ['grade', 'Grade'], ['lesson', 'Lesson'], ['rev', 'Mentor']];
  const R = t => { const x = Calc.rMultiple(t); return x ? x.r : null; }, market = t => t.asset_class || (Calc.instrument(t.instrument) || {}).type || '';
  const val = { date: t => t.trade_date + (t.trade_time || ''), instrument: t => (t.instrument || '').toUpperCase(), strategy: t => (t.strategy || '').toLowerCase(), rr: t => Calc.rewardRatio(t) || -1, r: t => { const x = R(t); return x == null ? -1e9 : x; }, pnl: pnlOf, rules: t => brokeRules(t) ? 1 : 0, grade: t => Calc.execution(t).total, lesson: t => (t.story_lesson || '').toLowerCase(), rev: t => t.reviewed ? 1 : 0 };
  if (!trades.length) { v.innerHTML = `<div class="pagehead"><h1>Trade journal</h1></div>${empty('No trades yet', 'Log your first trade and it will appear here with its grade and lesson.', true)}`; return; }
  const has = k => [...new Set(trades.map(k).filter(Boolean))], accs = has(t => t.account), mk = has(market), dirs = has(t => t.direction), arch = trades.some(t => t.archived);
  if (q.show === 'arch' && !arch) q.show = 'all';
  const pick = (k, l, opts) => `<label class="sr" for="jf_${k}">${l}</label><select id="jf_${k}" data-jf="${k}"><option value="">${l}: all</option>${opts.map(([a, b]) => `<option value="${esc(a)}" ${q[k] === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Trade journal</h1><p id="jSum"></p></div><button id="jCsv">${ic('save', 's')}Export CSV</button></div>
    <div class="filters"><div class="find"><label class="sr" for="jFind">Find a pair, setup or note</label><input id="jFind" type="search" placeholder="Find a pair, setup or note" value="${esc(q.find)}" /></div>
    <div class="seg mini" role="group" aria-label="Show">${[['all', 'All'], ['win', 'Wins'], ['loss', 'Losses'], ['broke', 'Broke a rule'], ['rev', 'Reviewed'], ...(arch ? [['arch', 'Archived']] : [])].map(([k, l]) => `<button data-show="${k}">${l}</button>`).join('')}</div>
    <div class="picks">${pick('per', 'Period', RANGES.slice(0, 4))}${mk.length > 1 ? pick('market', 'Market', MARKETS.filter(m => mk.includes(m[0]))) : ''}${dirs.length ? pick('dir2', 'Direction', [['long', 'Long'], ['short', 'Short']]) : ''}${accs.length > 1 ? pick('account', 'Account', accs.map(a => [a, a])) : ''}</div></div>
    <section class="panel" style="overflow:hidden"><table class="tt"><thead><tr id="jHead"></tr></thead><tbody id="jBody"></tbody></table><div class="rows tlist hastable" id="jList"></div><div id="jNone"></div></section>${RISK_LINE}`;
  const $ = s => v.querySelector(s);
  let shown = trades;
  function paint() {
    const f = q.find.trim().toLowerCase(), base = Calc.inRange(trades, q.per || 'all', localISODate()), hay = t => [t.instrument, t.strategy, t.story_lesson, t.story_why, t.exit_reason, t.account, t.timeframe, t.structure, ...(t.rule_violations || [])].join(' ').toLowerCase();
    const list = base.filter(t => (q.show === 'arch' ? t.archived : !t.archived) && (['all', 'arch'].includes(q.show) || (q.show === 'broke' ? brokeRules(t) : q.show === 'rev' ? t.reviewed : t.result === q.show)) && (!q.market || market(t) === q.market) && (!q.dir2 || t.direction === q.dir2) && (!q.account || t.account === q.account) && (!f || hay(t).includes(f)))
      .sort((a, b) => { const x = val[q.sort](a), y = val[q.sort](b); return (x > y ? 1 : x < y ? -1 : 0) * q.dir || byTime(b, a); });
    shown = list;
    const net = Calc.compound(list.map(pnlOf)), rs = list.map(R).filter(x => x != null);
    $('#jSum').textContent = (list.length ? `${plural(list.length, 'trade')}, ${pct(net)} in total${rs.length ? `, ${rText(Calc.mean(rs))} on average${rs.length < list.length ? ` over the ${rs.length} with prices or risk filled in` : ''}` : ''}` : 'No trades match') + (q.show === 'arch' ? '. Archived trades still count in your statistics and rank.' : '');
    v.querySelectorAll('[data-show]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === q.show)));
    $('#jHead').innerHTML = COLS.map(([k, l, r]) => `<th scope="col" class="${r ? 'r' : ''}" ${q.sort === k ? `aria-sort="${q.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${k}">${l}${q.sort === k ? (q.dir > 0 ? ' \u2191' : ' \u2193') : ''}</button></th>`).join('');
    $('#jBody').innerHTML = list.map(t => { const r = R(t); return `<tr data-row="${esc(t.id)}"><td class="num">${niceDate(t.trade_date, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td><button class="open">${esc(t.instrument || 'Trade')}</button>${t.direction ? `<span class="small muted"> ${t.direction}</span>` : ''}</td><td class="soft">${esc(t.strategy || '\u2013')}</td><td class="r num ${wl(pnlOf(t))}" style="font-weight:600;font-size:16px">${pct(pnlOf(t))}</td><td class="r num ${r == null ? 'muted' : wl(r)}">${r == null ? '\u2013' : rText(r1(r))}</td><td class="r num soft">${esc(t.risk_reward || '\u2013')}</td><td>${brokeRules(t) ? `<span class="tag bad" title="${esc((t.rule_violations || []).join(', '))}">${ic('flag', 's')}Broke ${(t.rule_violations || []).length || 1}</span>` : `<span class="tag">${ic('check', 's')}Followed</span>`}</td><td>${gradeTag(t)}</td><td class="les"><div>${esc(t.story_lesson || t.notes || '')}</div></td><td>${t.reviewed ? '<span class="tag ok">Reviewed</span>' : ''}</td></tr>`; }).join('');
    $('#jList').innerHTML = list.map(tradeRow).join('');
    $('#jNone').innerHTML = list.length ? '' : '<p class="muted" style="padding:24px 16px">No trades match. Clear the search or choose All.</p>';
    v.querySelectorAll('[data-sort]').forEach(b => { b.onclick = () => { const k = b.dataset.sort; if (q.sort === k) q.dir *= -1; else { q.sort = k; q.dir = ['instrument', 'strategy', 'lesson'].includes(k) ? 1 : -1; } paint(); v.querySelector(`[data-sort="${k}"]`).focus(); }; });
    v.querySelectorAll('[data-row]').forEach(r => { r.onclick = () => openTradeDetail(trades.find(t => String(t.id) === r.dataset.row)); });
    bindRows(v, trades);
  }
  $('#jCsv').onclick = () => exportTrades(shown);
  $('#jFind').oninput = e => { q.find = e.target.value; paint(); };
  v.querySelectorAll('[data-jf]').forEach(e => { e.onchange = () => { q[e.dataset.jf] = e.value; paint(); }; });
  v.querySelectorAll('[data-show]').forEach(b => { b.onclick = () => { q.show = b.dataset.show; paint(); }; });
  paint();
}

// ===================== One trade =====================
const FIELD_NAME = { trade_date: 'Entry date', trade_time: 'Entry time', instrument: 'Pair', strategy: 'Setup', risk_reward: 'Planned risk:reward', result: 'Result', pnl_pct: 'Account change %', emotional: 'Broke rules', notes: 'Notes', screenshot_url: 'Main screenshot', setup_score: 'Setup checklist', rule_violations: 'Broken rules', q_patience: 'Patience', q_exit: 'Exit to plan', story_why: 'Reason for entry', story_feeling: 'Feeling before', story_again: 'Take it again', story_lesson: 'Lesson', account: 'Account', asset_class: 'Market', direction: 'Direction', entry_price: 'Entry price', exit_price: 'Exit price', stop_loss: 'Stop loss', take_profit: 'Target', position_size: 'Size', size_unit: 'Size unit', risk_pct: 'Planned risk %', commission: 'Commission', funding: 'Swap or funding', exit_date: 'Exit date', exit_time: 'Exit time', timeframe: 'Timeframe', structure: 'Market structure', setup_grade: 'Setup quality', confluences: 'Checklist', exit_reason: 'Reason for exit', feel_during: 'Feeling during', feel_after: 'Feeling after', confidence: 'Confidence', risk_kept: 'Kept to risk plan', shots: 'Other screenshots' };
function editsHTML(list) {
  const show = (k, x) => x == null || x === '' || (Array.isArray(x) && !x.length) ? 'empty' : k === 'screenshot_url' || k === 'shots' ? 'image' : typeof x === 'boolean' ? (x ? 'yes' : 'no') : Array.isArray(x) ? x.join(', ') : /_time$/.test(k) ? String(x).slice(0, 5) : String(x);
  return list.length ? list.map(e => `<div class="part"><p class="small muted">${new Date(e.edited_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>${Object.keys(e.before).filter(k => !(k === 'notes' && 'story_why' in e.before)).map(k => `<p class="wide"><b>${FIELD_NAME[k] || esc(k)}:</b> <s class="muted">${esc(show(k, e.before[k]))}</s> ${esc(show(k, e.after[k]))}</p>`).join('')}</div>`).join('') : '<p class="muted">No edits.</p>';
}
function heldFor(t) {
  const a = String(t.trade_time || '').slice(0, 5), b = String(t.exit_time || '').slice(0, 5); if (!t.exit_date) return null;
  if (!b || !a || a === '00:00') { const d = Math.round((new Date(t.exit_date) - new Date(t.trade_date)) / 864e5); return d ? plural(d, 'day') : 'Same day'; }
  const m = Math.round((new Date(`${t.exit_date}T${b}`) - new Date(`${t.trade_date}T${a}`)) / 6e4); return m < 0 ? null : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor(m % 1440 / 60)} h`;
}
const factList = l => l.filter(([, b, keep]) => b || keep).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b || '\u2013')}</dd></div>`).join('');
function openTradeDetail(t, mentor) {
  const q = Calc.execution(t), total = Math.round(q.total), jc = Calc.journalCompletion(t), g = gradeOf(total), s = sessionOfTrade(t), img = safeImg(t.screenshot_url), R = Calc.rMultiple(t), fees = (Number(t.commission) || 0) + (Number(t.funding) || 0), extra = [['before', 'Before the entry'], ['during', 'While open'], ['annotated', 'With notes drawn']].filter(([k]) => safeImg((t.shots || {})[k])), num = x => x == null ? null : big(x);
  const say = (l, x, c) => x ? `<dt>${l}</dt><dd class="${c || ''}">${esc(x)}</dd>` : '';
  const story = say('Lesson', t.story_lesson, 'lesson') + say('Why this trade', t.story_why || t.notes) + say('Why it was closed there', t.exit_reason) + say('Feeling before', t.story_feeling) + say('Feeling while it was open', t.feel_during) + say('Feeling after', t.feel_after) + say('Would take it again', t.story_again);
  const shareable = !mentor;
  let dlg;
  const draft = () => mentor && ['#fbGood', '#fbFix', '#fbTask'].some(i => dlg && dlg.$(i) && dlg.$(i).value.trim());
  dlg = openDialog(`${dlgHead(`${esc(t.instrument || 'Trade')} <span class="num ${wl(pnlOf(t))}">${pct(pnlOf(t))}</span>`, `${niceDate(t.trade_date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${String(t.trade_time || '').slice(0, 5) !== '00:00' && t.trade_time ? `, ${esc(String(t.trade_time).slice(0, 5))}` : ''}${s ? `, ${s} session` : ''}`, shareable ? `<button id="tdEdit" aria-label="Edit this trade">${ic('edit', 's')}<span>Edit</span></button><button id="shareTrade" aria-label="Make a share card">${ic('share', 's')}<span>Share card</span></button>` : '')}
    <div class="db"><div class="split"><div>
      ${img ? `<a href="${img}" target="_blank" rel="noopener"><img class="shot" src="${img}" alt="Chart screenshot for ${esc(t.instrument || 'this trade')}" /></a>` : `<div class="noshot">${ic('camera')}No chart screenshot</div>`}${extra.length ? `<div class="thumbs">${extra.map(([k, l]) => `<a href="${safeImg(t.shots[k])}" target="_blank" rel="noopener"><img src="${safeImg(t.shots[k])}" alt="" loading="lazy" /><span class="small muted">${l}</span></a>`).join('')}</div>` : ''}
      <dl class="says" style="margin-top:16px">${story || '<dd class="muted">No notes on this trade.</dd>'}</dl>
      ${(t.rule_violations || []).length ? `<h3 style="margin-bottom:6px">Broken rules</h3><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-bottom:14px">${t.rule_violations.map(x => `<span class="tag bad">${ic('flag', 's')}${esc(x)}</span>`).join('')}</div>` : ''}
      <h3 style="margin:22px 0 0">The money side</h3><dl class="facts">${factList([['Result', `${t.result === 'win' ? 'Win' : 'Loss'}, ${pct(pnlOf(t))}`], ['R-multiple', R ? rText(R.r) + (R.from === 'percent' ? ', from % risked' : '') : null], ['Planned risk:reward', t.risk_reward, 1], ['Risk planned', t.risk_pct != null ? +t.risk_pct + '%' : null], ['Direction', t.direction === 'long' ? 'Long' : t.direction === 'short' ? 'Short' : null], ['Entry', num(t.entry_price)], ['Exit', num(t.exit_price)], ['Stop loss', num(t.stop_loss)], ['Target', num(t.take_profit)], ['Size', t.position_size != null ? `${+t.position_size} ${t.size_unit || ''}` : null], ['Fees paid', fees ? r2(fees).toLocaleString('en-US') : null], ['Held for', heldFor(t)], ['Account', t.account]])}</dl>
    </div><div>
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px"><span class="grade ${g}" style="min-width:58px;height:58px;font-size:32px">${g}</span><div><h2>${total} out of 100</h2><p class="small soft">How well it was executed, win or lose</p></div></div>
      ${[['Risk management', q.risk], ['Trading plan', q.plan], ['Emotional discipline', q.emotion], ['Journal completion', q.journal]].map(([l, x]) => meter(l, Math.round(x), null, x < 50 ? 'bad' : x < 70 ? 'low' : '')).join('')}${jc.missing.length ? `<p class="small muted">Not filled in: ${jc.missing.join(', ')}.</p>` : ''}${t.result === 'loss' && -pnlOf(t) > RISK_LIMIT_PCT ? `<p class="small flag mt6">This loss was bigger than ${RISK_LIMIT_PCT}% of the account.</p>` : ''}
      <dl class="facts" style="margin-top:16px">${factList([['Rules', brokeRules(t) ? 'Broken' : 'Followed'], ['Kept to risk plan', t.risk_kept == null ? null : t.risk_kept ? 'Yes' : 'No'], ['Setup', t.strategy, 1], ['Setup quality', t.setup_grade], ['Setup checklist', t.setup_score != null ? t.setup_score + '%' : null], ['Confidence', t.confidence ? t.confidence + ' of 5' : null], ['Timeframe', t.timeframe], ['Market structure', t.structure], ['Mentor review', t.reviewed ? 'Done' : 'Not yet']])}</dl>
      ${mentor ? '' : `<div class="acts mt14"><button id="tdArch">${ic('box', 's')}${t.archived ? 'Move back to journal' : 'Archive'}</button></div>`}${t.updated_at ? '<button id="tdHist" class="btn-plain small" style="padding-left:0">See what was edited</button><div id="tdHistBox"></div>' : ''}
      ${mentor ? `<div style="margin-top:22px"><h2 style="margin-bottom:10px">Your feedback to ${esc(mentor.nick)}</h2>
        <div class="field"><label for="fbGood">What did they do well?</label><textarea id="fbGood"></textarea></div><div class="field"><label for="fbFix">What is the one thing to fix?</label><textarea id="fbFix"></textarea></div><div class="field"><label for="fbTask">Task for the next trade</label><textarea id="fbTask"></textarea></div>
        <button id="fbSend" class="btn-gold full">Send feedback and mark reviewed</button><p id="fbMsg" class="err" role="status"></p></div>` : ''}
    </div></div></div>`, { guard: draft });
  if (dlg.$('#tdHist')) dlg.$('#tdHist').onclick = async () => { const b = dlg.$('#tdHist'); b.disabled = true; const { data, error } = mentor ? await sb.rpc('admin_trade_edits', { p_trade_id: t.id, p_admin_password: state.adminPass }) : await sb.rpc('my_trade_edits', { p_code: state.currentCode, p_id: t.id }); b.disabled = false; if (error) { toast('The history didn\'t load. Try again.'); return; } b.remove(); dlg.$('#tdHistBox').innerHTML = editsHTML(data || []); };
  if (!mentor) {
    dlg.$('#shareTrade').onclick = () => openShareCard(t);
    dlg.$('#tdEdit').onclick = () => { dlg.close(); state.tab = ''; state.edit = t; go('log'); };
    dlg.$('#tdArch').onclick = async () => { const b = dlg.$('#tdArch'), x = !t.archived; b.disabled = true; const { error } = await sb.rpc('set_trade_archived', { p_code: state.currentCode, p_id: t.id, p_archived: x }); if (error) { b.disabled = false; toast('That didn\'t save. Try again.'); return; } t.archived = x; dlg.close(); toast(x ? 'Archived. It still counts in your statistics.' : 'Back in your journal'); renderShell(); };
  }
  if (mentor) dlg.$('#fbSend').onclick = async () => {
    const x = i => dlg.$(i).value.trim(), msg = dlg.$('#fbMsg'), btn = dlg.$('#fbSend');
    const detail = [x('#fbGood') && 'Did well: ' + x('#fbGood'), x('#fbFix') && 'Fix: ' + x('#fbFix'), x('#fbTask') && 'Next trade: ' + x('#fbTask')].filter(Boolean).join('\n');
    if (!detail) { msg.textContent = 'Write at least one line of feedback first.'; return; }
    btn.disabled = true; msg.textContent = '';
    const { error } = await sb.rpc('post_assignment', { p_target_code: mentor.code, p_title: FEEDBACK_PREFIX + (t.instrument || 'Trade') + ', ' + niceDate(t.trade_date, { day: 'numeric', month: 'short' }), p_detail: detail, p_admin_password: state.adminPass });
    if (error) { btn.disabled = false; msg.textContent = 'Feedback was not sent. Unlock the admin panel again, then retry.'; return; }
    const { error: e2 } = await sb.rpc('set_trade_reviewed', { p_trade_id: t.id, p_reviewed: true, p_admin_password: state.adminPass });
    if (e2) { msg.textContent = 'Feedback sent, but the trade was not marked reviewed. Mark it from the list.'; return; }
    t.reviewed = true; dlg.close(); toast('Feedback sent'); mentor.onReviewed();
  };
}

// ===================== Share card =====================
async function drawShareCard(t) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), g = gradeOf(Math.round(Calc.execution(t).total)), up = pnlOf(t) > 0;
  try { await Promise.all([600, 500].map(w => document.fonts.load(`${w} 60px Saira`))); } catch (e) { /* falls back to the system font */ }
  const font = (w, s) => { x.font = `${w} ${s}px Saira, "Segoe UI", sans-serif`; };
  x.fillStyle = '#080706'; x.fillRect(0, 0, W, H);
  // the two gold blades from the CR8 artwork
  const blade = (x0, w, a) => { const gr = x.createLinearGradient(x0, H, W, 870); gr.addColorStop(0, 'rgba(205,163,73,.1)'); gr.addColorStop(.6, `rgba(244,220,146,${a})`); gr.addColorStop(1, 'rgba(205,163,73,.2)'); x.strokeStyle = gr; x.lineWidth = w; x.beginPath(); x.moveTo(x0, H); x.lineTo(x0 + 500, H - 609); x.stroke(); };
  x.fillStyle = '#12110f'; x.beginPath(); x.moveTo(800, H); x.lineTo(W, 1009); x.lineTo(W, H); x.fill(); blade(692, 5, .95); blade(742, 2, .5);
  const logo = new Image(); await new Promise(r => { logo.onload = logo.onerror = r; logo.src = 'cr8-logo.png'; });
  if (logo.naturalWidth) x.drawImage(logo, 80, 80, 300, 300 * logo.naturalHeight / logo.naturalWidth);
  // the trade as one candle
  const ch = Math.max(90, Math.min(300, 90 + Math.abs(pnlOf(t)) * 45)), cy = 640 - ch;
  if (up) { x.fillStyle = '#7fb58c'; x.fillRect(890, cy, 84, ch); } else { x.save(); x.beginPath(); x.rect(890, cy, 84, ch); x.clip(); x.strokeStyle = '#4a2b25'; x.lineWidth = 5; for (let k = -ch; k < 84 + ch; k += 18) { x.beginPath(); x.moveTo(890 + k, cy + ch); x.lineTo(890 + k + ch, cy); x.stroke(); } x.restore(); x.strokeStyle = '#d27263'; x.lineWidth = 6; x.strokeRect(893, cy + 3, 78, ch - 6); }
  x.fillStyle = '#b3ab9a'; font(500, 34); x.fillText('Execution grade', 80, 372);
  x.fillStyle = g === 'A' || g === 'B' ? '#f4dc92' : '#f3eee1'; font(600, 300); x.fillText(g, 68, 640);
  const gw = x.measureText(g).width; x.fillStyle = '#f3eee1'; font(600, 84); x.fillText(pct(pnlOf(t)), 68 + gw + 50, 582); x.fillStyle = '#b3ab9a'; font(500, 34); x.fillText('on the account', 68 + gw + 52, 636);
  const text = (t.story_lesson || '').trim();
  if (text) {
    x.fillStyle = '#b3ab9a'; font(500, 34); x.fillText('What I learned', 80, 762);
    let size = 66, lines;
    for (; size >= 34; size -= 4) { font(600, size); lines = []; let l = ''; text.split(/\s+/).forEach(w => { if (x.measureText(l + ' ' + w).width > W - 170 && l) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; }); lines.push(l); if (lines.length * size * 1.25 <= 290) break; }
    const max = Math.max(1, Math.floor(290 / (size * 1.25))); if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = lines[max - 1].replace(/\W*\w*$/, '') + '…'; }
    x.fillStyle = '#f3eee1'; lines.forEach((l, i) => x.fillText(l, 78, 788 + size + i * size * 1.25));
  }
  x.fillStyle = '#f4dc92'; font(600, 36); x.fillText('cr8trading.com', 80, 1238);
  x.fillStyle = '#b3ab9a'; font(500, 27); x.fillText('Education only, not financial advice.', 80, 1284);
  return c;
}
async function openShareCard(t) {
  const c = await drawShareCard(t), name = `cr8-trade-${t.trade_date}.png`;
  const d = openDialog(dlgHead('Share card', 'Grade, lesson and % result. Your name and the pair are left out.') + `<div class="db"><img class="shot" alt="Your trade card" src="${c.toDataURL('image/png')}" /><div style="display:flex;gap:8px;margin-top:14px"><button class="btn-gold" id="scSave" style="flex:1">${ic('save', 's')}Save image</button><button id="scShare" style="flex:1" hidden>${ic('share', 's')}Share</button></div><p class="small muted" style="margin-top:10px">Read your lesson once more before you post it. Everyone will see it.</p></div>`, { width: 460 });
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  d.$('#scSave').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { const b = d.$('#scShare'); b.hidden = false; b.onclick = () => navigator.share({ files: [file] }).catch(() => {}); }
}

// ===================== Log or edit a trade =====================
const RULES = ['Entered early', 'Moved stop loss', 'Over leveraged', 'Revenge trade', 'No clear setup', 'Ignored higher timeframe'];
const CHECKS = ['Clear market structure', 'Liquidity / key level present', 'Volume confirmation', 'Higher timeframe aligned', 'Risk properly defined'];
const MARKETS = [['forex', 'Forex'], ['crypto', 'Crypto'], ['commodity', 'Gold and commodities'], ['index', 'Indices'], ['stock', 'Stocks']];
const UNITS = [['lots', 'Lots'], ['units', 'Units or coins'], ['contracts', 'Contracts']];
const FRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', 'Daily', 'Weekly'], STRUCTURE = ['Uptrend', 'Downtrend', 'Range', 'Reversal', 'Unclear'];
const SHOTS = [['before', 'Before the entry'], ['during', 'While it was open'], ['main', 'After the exit, main chart'], ['annotated', 'With your notes drawn on it']];
const numOf = x => { const s = String(x == null ? '' : x).replace(/[\s%$]/g, '').replace(/^(\d{1,3})(,\d{3})+(?=\.|$)/, m => m.replace(/,/g, '')).replace(',', '.'); return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : null; };
const BLANK = { instrument: '', result: null, pnl: '', followed: null, lesson: '', date: '', time: '', strategy: '', rr: '', violations: [], checks: [], patience: null, exit: null, why: '', feeling: '', again: null,
  account: '', market: '', dir: null, entry: '', exitPrice: '', stop: '', target: '', size: '', unit: '', riskPct: '', fee: '', funding: '', exitDate: '', exitTime: '', timeframe: '', structure: '', setupGrade: null, exitWhy: '', feelDuring: '', feelAfter: '', confidence: null, riskKept: null, urls: {} };
function formFromTrade(t) {
  const s = x => x == null ? '' : String(x), hm = x => { const v = s(x).slice(0, 5); return v === '00:00' ? '' : v; }, n = t.confluences || [];
  return { ...BLANK, instrument: s(t.instrument), result: t.result, pnl: s(Math.abs(pnlOf(t))), followed: brokeRules(t) ? 'no' : 'yes', lesson: s(t.story_lesson), date: t.trade_date, time: hm(t.trade_time), strategy: s(t.strategy), rr: s(t.risk_reward), violations: [...(t.rule_violations || [])], checks: [...n], oldScore: n.length ? null : t.setup_score, patience: t.q_patience, exit: t.q_exit, why: s(t.story_why || t.notes), feeling: s(t.story_feeling), again: t.story_again,
    account: s(t.account), market: s(t.asset_class), dir: t.direction, entry: s(t.entry_price), exitPrice: s(t.exit_price), stop: s(t.stop_loss), target: s(t.take_profit), size: s(t.position_size), unit: s(t.size_unit), riskPct: s(t.risk_pct), fee: s(t.commission), funding: s(t.funding), exitDate: s(t.exit_date), exitTime: hm(t.exit_time), timeframe: s(t.timeframe), structure: s(t.structure), setupGrade: t.setup_grade, exitWhy: s(t.exit_reason), feelDuring: s(t.feel_during), feelAfter: s(t.feel_after), confidence: t.confidence == null ? null : String(t.confidence), riskKept: t.risk_kept == null ? null : t.risk_kept ? 'yes' : 'no',
    urls: { ...(t.shots || {}), ...(t.screenshot_url ? { main: t.screenshot_url } : {}) } };
}
function renderLogForm(v, myTrades) {
  const edit = state.edit, from = state.fromPos, draftKey = 'cr8_draft_' + (state.myId || 'me'), fresh = { ...BLANK, date: localISODate(), time: localHHMM(), id: crypto.randomUUID() };
  let d = edit ? formFromTrade(edit) : { ...fresh }, restored = false;
  if (!edit && from) d = { ...fresh, posId: from.id, instrument: from.instrument, dir: from.direction, entry: from.entry_price || '', stop: from.stop_loss || '', target: from.take_profit || '', size: from.position_size || '', unit: from.size_unit || '', riskPct: from.risk_pct > 0 ? from.risk_pct : '', account: from.account || '', date: from.opened_on, time: String(from.opened_at || '').slice(0, 5), exitDate: localISODate(), exitTime: localHHMM() };
  else if (!edit) try { const s = JSON.parse(localStorage.getItem(draftKey) || 'null'); if (s) { d = { ...fresh, ...s, urls: {} }; restored = true; } } catch (e) { /* ignore a damaged draft */ }
  const files = {}, saveDraft = () => { if (edit) return; try { localStorage.setItem(draftKey, JSON.stringify(d)); } catch (e) { /* storage full or blocked */ } };
  const clearDraft = () => { try { localStorage.removeItem(draftKey); } catch (e) { /* nothing to clear */ } };
  const counts = {}; myTrades.forEach(t => { const k = (t.instrument || '').trim().toUpperCase(); if (k) counts[k] = (counts[k] || 0) + 1; });
  const pairs = [...new Set([...Object.keys(counts).sort((a, b) => counts[b] - counts[a]), 'BTC/USDT', 'XAU/USD', 'EUR/USD', 'ETH/USDT'])].slice(0, 5), uniq = k => [...new Set(myTrades.map(t => t[k]).filter(Boolean))].slice(0, 20);
  const pick = (g, val, label, cls) => `<button type="button" class="${cls || ''}" data-group="${g}" data-value="${esc(val)}" aria-pressed="false">${label}</button>`;
  const tick = (g, l, cls) => `<button type="button" class="tickrow ${cls || ''}" data-multi="${g}" data-value="${esc(l)}" aria-pressed="false"><span class="bx">${ic('check', 's')}</span>${esc(l)}</button>`;
  const err = k => `<p class="err" data-err="${k}"></p>`;
  const inp = (k, l, ph, x) => `<div class="field"><label for="ql_${k}">${l}</label><input id="ql_${k}" data-f="${k}" placeholder="${ph || ''}" autocomplete="off" ${x || ''} />${err(k)}</div>`, nin = (k, l, ph) => inp(k, l, ph, 'inputmode="decimal"');
  const sel = (k, l, opts) => `<div class="field"><label for="ql_${k}">${l}</label><select id="ql_${k}" data-f="${k}"><option value="">Not set</option>${opts.map(o => Array.isArray(o) ? `<option value="${o[0]}">${o[1]}</option>` : `<option>${o}</option>`).join('')}</select></div>`;
  const area = (k, l, ph) => `<div class="field"><label for="ql_${k}">${l}</label><textarea id="ql_${k}" data-f="${k}" placeholder="${ph || ''}"></textarea></div>`;
  const list = (id, a) => `<datalist id="${id}">${a.map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
  v.innerHTML = `<div class="pagehead"><div><h1>${edit ? 'Edit trade' : 'Log a trade'}</h1><p>${edit ? 'The earlier version stays in the trade\'s history, where you and your mentor can see it.' : from ? `Closing your ${esc(from.instrument)} position. Add how it ended.` : restored ? 'Your unfinished trade is still here. <a href="#" id="qlClear">Start over</a>' : 'Five answers, under a minute. Add the rest if you have time.'}</p></div>${edit ? '<button id="qlCancel">Cancel</button>' : ''}</div>
  <div class="logwrap ${edit ? 'solo' : ''}"><div class="ql">
    <div class="field"><label for="qlInstrument">What did you trade?</label><input id="qlInstrument" data-f="instrument" placeholder="XAU/USD" autocomplete="off" autocapitalize="characters" /><div class="chips">${pairs.map(p => `<button type="button" data-pair="${esc(p)}">${esc(p)}</button>`).join('')}</div>${err('instrument')}</div>
    <div class="field"><span class="lab">How did it close?</span><div class="qlpair">${pick('result', 'win', 'Win', 'up')}${pick('result', 'loss', 'Loss', 'down')}</div>${err('result')}</div>
    <div class="field"><label for="qlPnl">Account change, after fees</label><div class="pnl"><span class="sign" id="qlSign"></span><input id="qlPnl" data-f="pnl" inputmode="decimal" placeholder="1.5" autocomplete="off" /><span class="pct">%</span></div>${err('pnl')}</div>
    <div class="field"><span class="lab">Did you follow your rules?</span><div class="qlpair">${pick('followed', 'yes', 'Yes')}${pick('followed', 'no', 'No', 'no')}</div>${err('followed')}</div>
    <div class="field" id="qlRules" hidden><span class="lab">Which rules did you break?</span>${RULES.map(r => tick('violations', r, 'rule')).join('')}</div>
    <div class="field"><label for="qlLesson">One lesson from this trade</label><textarea id="qlLesson" data-f="lesson" placeholder="Waited for the retest and the entry was cleaner."></textarea>${err('lesson')}</div>
    <details data-sec="prices"><summary>Prices, size and risk</summary><div>
      <span class="lab">Direction</span><div class="qlpair" style="margin-bottom:16px">${pick('dir', 'long', 'Long')}${pick('dir', 'short', 'Short')}</div>
      <div class="two">${nin('entry', 'Entry price', '2650')}${nin('exitPrice', 'Exit price', '2670')}${nin('stop', 'Stop loss, as first set', '2640')}${nin('target', 'Target', '2680')}</div>
      <p class="small soft rline" id="qlR" aria-live="polite"></p>
      <div class="two">${nin('size', 'Position size', '0.05')}${sel('unit', 'Counted in', UNITS)}${nin('riskPct', 'Risk you planned (%)', '1')}${inp('rr', 'Planned risk:reward', '1:2')}${nin('fee', 'Commission', '0')}${nin('funding', 'Swap or funding', '0')}</div>
      <p class="small muted" style="margin:-6px 0 16px">Commission and swap in your account currency. Type what you paid as a positive number.</p>
      <div class="two">${sel('market', 'Market', MARKETS)}${inp('account', 'Trading account', 'FTMO 10k', 'list="dlAcc"')}</div>${list('dlAcc', uniq('account'))}</div></details>
    <details data-sec="shots"><summary>Screenshots and timing</summary><div>
      <div class="shots">${SHOTS.map(([k, l]) => `<div class="slot" data-slot="${k}"><span class="lab">${l}</span><div class="ph2"></div><label class="up"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,image/avif" data-shot="${k}" ${k === 'main' ? 'id="imgInput"' : ''} /><span>Choose image</span></label></div>`).join('')}</div>${err('shots')}
      <div class="two"><div class="field"><label for="qlDate">Entry date</label><input type="date" id="qlDate" data-f="date" />${err('date')}</div><div class="field"><label for="qlTime">Entry time</label><input type="time" id="qlTime" data-f="time" /></div><div class="field"><label for="qlXDate">Exit date</label><input type="date" id="qlXDate" data-f="exitDate" />${err('exitDate')}</div><div class="field"><label for="qlXTime">Exit time</label><input type="time" id="qlXTime" data-f="exitTime" /></div></div></div></details>
    <details data-sec="setup"><summary>Setup and market</summary><div><div class="two">${inp('strategy', 'Setup', 'Breakout', 'list="dlSet"')}${sel('timeframe', 'Timeframe', FRAMES)}</div>${list('dlSet', uniq('strategy'))}${sel('structure', 'Market structure', STRUCTURE)}
      <span class="lab">Quality of the setup</span><div class="qlpair four" style="margin-bottom:16px">${['A+', 'A', 'B', 'C'].map(x => pick('setupGrade', x, x)).join('')}</div>
      <span class="lab">What was true before you entered?</span>${CHECKS.map(c => tick('checks', c)).join('')}<div class="mt14"></div>${area('why', 'Why did you enter?')}${area('exitWhy', 'Why did you get out there?', 'Target hit. Or: closed early at the London high.')}</div></details>
    <details data-sec="mind"><summary>Mindset and execution</summary><div>
      ${inp('feeling', 'Feeling before the entry', 'Calm', 'list="dlFeel"')}${inp('feelDuring', 'Feeling while it was open', 'Nervous', 'list="dlFeel"')}${inp('feelAfter', 'Feeling after the exit', 'Relieved', 'list="dlFeel"')}${list('dlFeel', ['Calm', 'Confident', 'Focused', 'Nervous', 'FOMO', 'Impatient', 'Frustrated', 'Angry', 'Greedy', 'Relieved', 'Bored', 'Tired'])}
      <span class="lab">Confidence in this trade</span><div class="qlpair five" style="margin-bottom:16px">${[1, 2, 3, 4, 5].map(x => pick('confidence', String(x), x)).join('')}</div>
      <span class="lab">Did you keep to your risk plan?</span><div class="qlpair" style="margin-bottom:16px">${pick('riskKept', 'yes', 'Yes')}${pick('riskKept', 'no', 'No', 'no')}</div>
      <div class="field"><label for="qlPatience">Patience: <b id="qlPatienceVal"></b></label><input type="range" id="qlPatience" data-r="patience" min="0" max="100" step="5" /></div><div class="field"><label for="qlExit">Exit went to plan: <b id="qlExitVal"></b></label><input type="range" id="qlExit" data-r="exit" min="0" max="100" step="5" /></div>
      <span class="lab">Would you take it again?</span><div class="qlpair three" style="margin-bottom:16px">${pick('again', 'Yes', 'Yes')}${pick('again', 'No', 'No')}${pick('again', 'With changes', 'With changes')}</div></div></details>
    <button type="button" id="submitTrade" class="btn-gold btn-cut full" style="margin-top:18px;min-height:54px;font-size:17px">${edit ? 'Save changes' : 'Save trade'}</button><p id="submitMsg" class="soft" role="status" style="margin-top:8px"></p>
  </div>${edit ? '' : '<aside class="preview panel" aria-label="Preview"><div class="pb"><h2>Where this trade lands</h2><p class="small soft" id="pvText" style="min-height:42px;margin-top:2px"></p><div class="eq" id="pvChart"></div><div id="pvWarn"></div></div></aside>'}</div>`;
  const $ = s => v.querySelector(s), $$ = s => v.querySelectorAll(s);
  const setErr = (k, t) => { const e = $(`[data-err="${k}"]`); if (e) e.textContent = t || ''; };
  const numPnl = () => parseFloat(String(d.pnl).replace(',', '.').replace(/[+\-−%\s]/g, ''));
  const prices = () => ({ direction: d.dir, entry_price: numOf(d.entry), exit_price: numOf(d.exitPrice), stop_loss: numOf(d.stop), take_profit: numOf(d.target), risk_pct: numOf(d.riskPct) });
  let pvKey = null;
  function preview() {
    const p = prices(), plan = Calc.plannedR(p), got = Calc.rMultiple({ ...p, risk_pct: null }), bad = Calc.priceProblem(p);
    $('#qlR').innerHTML = bad ? `<span class="flag">${bad.text}</span>` : [plan && `Planned <b>1:${r2(plan)}</b>.`, got && `Ended at <b class="${wl(got.r)}">${rText(got.r)}</b>, where 1R is what you risked.`, got && d.result && ((d.result === 'win') !== (got.r >= 0)) && Math.abs(got.r) > .05 && `<span class="flag">These prices show a ${got.r > 0 ? 'win' : 'loss'}, but you chose ${d.result === 'win' ? 'Win' : 'Loss'}. Check both.</span>`].filter(Boolean).join(' ') || 'Choose a direction and add entry, stop and exit to see your R.';
    if (edit) return;
    const n = numPnl(), ready = d.result && !isNaN(n), val = ready ? (d.result === 'loss' ? -n : n) : null, net = equityOf(myTrades).net;
    const key = [val, d.followed].join(); if (key === pvKey) return; pvKey = key;
    $('#pvText').textContent = ready ? `Your account change goes from ${pct(net)} to ${pct(((1 + net / 100) * (1 + val / 100) - 1) * 100)}.` : 'Choose win or loss and enter the % to see your next candle.';
    const l = [...myTrades]; if (ready) l.push({ id: '_new', instrument: d.instrument || 'This trade', trade_date: '9999-12-31', trade_time: '', result: d.result, pnl_pct: val, emotional: d.followed === 'no' });
    const box = $('#pvChart'); box.replaceWith(Object.assign(document.createElement('div'), { className: 'eq', id: 'pvChart' }));
    if (l.length) { equityCandles($('#pvChart'), l, { height: 260 }); $('#pvChart').style.pointerEvents = 'none'; }
    const cap = (state.rules && state.rules.risk_per_trade) || RISK_LIMIT_PCT;
    $('#pvWarn').innerHTML = ready && val < -cap ? `<p class="flag" style="margin-top:10px">This loss is bigger than ${cap}% of your account${cap === RISK_LIMIT_PCT || val < -RISK_LIMIT_PCT ? ', so it lowers your rank score' : ', the limit you set'}. Use the position calculator before the next one.</p>` : '';
  }
  function paint() {
    $$('[data-group]').forEach(b => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.value)));
    $$('[data-multi]').forEach(b => b.setAttribute('aria-pressed', String(d[b.dataset.multi].includes(b.dataset.value))));
    $$('[data-pair]').forEach(b => b.setAttribute('aria-pressed', String(d.instrument.trim().toUpperCase() === b.dataset.pair)));
    $('#qlSign').textContent = d.result === 'win' ? '+' : d.result === 'loss' ? '\u2212' : '';
    $('#qlRules').hidden = d.followed !== 'no';
    $('#qlPatienceVal').textContent = d.patience == null ? 'not rated' : d.patience; $('#qlExitVal').textContent = d.exit == null ? 'not rated' : d.exit;
    preview();
  }
  // Known instruments fill in their market and unit, until the trader chooses something else
  function guess() { const i = Calc.instrument(d.instrument); if (!i) return; [['market', i.type], ['unit', i.unit]].forEach(([k, x]) => { if (!d[k] || d['_' + k]) { d[k] = x; d['_' + k] = true; $(`[data-f="${k}"]`).value = x; } }); }
  $$('[data-f]').forEach(el => { el.value = d[el.dataset.f] == null ? '' : d[el.dataset.f]; el.oninput = () => { const k = el.dataset.f; d[k] = el.value; if (k === 'market' || k === 'unit') d['_' + k] = false; if (k === 'instrument') guess(); setErr(k); saveDraft(); paint(); }; });
  $$('[data-r]').forEach(el => { el.value = d[el.dataset.r] == null ? 50 : d[el.dataset.r]; el.oninput = () => { d[el.dataset.r] = parseInt(el.value, 10); saveDraft(); paint(); }; });
  const MUST = ['result', 'followed'];   // the other choices can be cleared by pressing them again
  $$('[data-group]').forEach(b => { b.onclick = () => { const g = b.dataset.group, x = b.dataset.value; d[g] = d[g] === x && !MUST.includes(g) ? null : x; if (g === 'followed' && x === 'yes') d.violations = []; setErr(g); saveDraft(); paint(); }; });
  $$('[data-multi]').forEach(b => { b.onclick = () => { const l = d[b.dataset.multi], x = b.dataset.value; d[b.dataset.multi] = l.includes(x) ? l.filter(y => y !== x) : [...l, x]; if (b.dataset.multi === 'checks') d.oldScore = null; saveDraft(); paint(); }; });
  $$('[data-pair]').forEach(b => { b.onclick = () => { d.instrument = b.dataset.pair; $('#qlInstrument').value = d.instrument; guess(); setErr('instrument'); saveDraft(); paint(); }; });
  if ($('#qlClear')) $('#qlClear').onclick = e => { e.preventDefault(); clearDraft(); renderLogForm(v, myTrades); };
  if ($('#qlCancel')) $('#qlCancel').onclick = () => go('mine');
  function slot(k) {
    const s = $(`[data-slot="${k}"]`), box = s.querySelector('.ph2'), url = files[k] ? URL.createObjectURL(files[k]) : safeImg(d.urls[k]);
    box.innerHTML = url ? `<img class="shot" alt="" src="${url}" /><button type="button" class="btn-plain small">Remove</button>` : ic('camera'); s.querySelector('.up span').textContent = url ? 'Change image' : 'Choose image';
    if (url) box.querySelector('button').onclick = () => { delete files[k]; delete d.urls[k]; s.querySelector('input').value = ''; slot(k); };
  }
  $$('[data-shot]').forEach(i => { i.onchange = e => { const f = e.target.files[0]; setErr('shots'); if (!f) return; if (!/^image\//.test(f.type)) { setErr('shots', 'That file is not an image.'); i.value = ''; return; } files[i.dataset.shot] = f; slot(i.dataset.shot); }; });
  SHOTS.forEach(([k]) => slot(k)); if (from) { guess(); $('[data-sec=prices]').open = true; } paint();

  function validate() {
    const n = numPnl(), raw = String(d.pnl).trim(), bad = Calc.priceProblem(prices()), key = { entry_price: 'entry', stop_loss: 'stop', take_profit: 'target' };
    const pos = k => !String(d[k]).trim() || numOf(d[k]) > 0 ? '' : 'Use a number above 0.', any = k => !String(d[k]).trim() || numOf(d[k]) != null ? '' : 'Use a number.';
    const errs = {
      instrument: d.instrument.trim() ? '' : 'Add the pair or coin you traded.',
      result: d.result ? '' : 'Choose win or loss.',
      pnl: !/^[+\-−]?\s*\d*[.,]?\d+\s*%?$/.test(raw) ? 'Enter the % change to your account, like 1.5.' : d.result === 'win' && /^[\-−]/.test(raw) ? 'You chose Win but typed a negative number.' : n > 100 && d.result === 'loss' ? 'A loss can\'t be more than 100% of the account.' : '',
      followed: d.followed ? '' : 'Choose yes or no. An honest no helps you more than a yes.',
      lesson: d.lesson.trim() ? '' : 'Write one short sentence.',
      entry: pos('entry'), exitPrice: pos('exitPrice'), stop: pos('stop'), target: pos('target'), size: pos('size'), fee: any('fee'), funding: any('funding'),
      riskPct: pos('riskPct') || (numOf(d.riskPct) > 100 ? 'Risk is a % of the account, so 100 at most.' : ''),
      rr: !d.rr.trim() || /^\d+(\.\d+)?\s*:\s*\d+(\.\d+)?$/.test(d.rr.trim()) ? '' : 'Use the format 1:2.',
      date: !d.date ? 'Add the date.' : d.date > localISODate() ? 'This date is in the future.' : '',
      exitDate: d.exitDate && d.date && (d.exitDate < d.date || (d.exitDate === d.date && d.exitTime && d.time && d.exitTime < d.time)) ? 'The exit is before the entry.' : d.exitDate > localISODate() ? 'This date is in the future.' : ''
    };
    if (bad && !errs[key[bad.field]]) errs[key[bad.field]] = bad.text;
    Object.keys(errs).forEach(k => setErr(k, errs[k]));
    const first = Object.keys(errs).find(k => errs[k]);
    if (first) { const el = $(`[data-err="${first}"]`), box = el.closest('details'); if (box) box.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return null; }
    return d.result === 'loss' ? -n || 0 : n;
  }
  const btn = $('#submitTrade');
  btn.onclick = async () => {
    const msg = $('#submitMsg'), change = validate();
    if (change === null) { msg.textContent = 'Check the answers marked above.'; return; }
    btn.disabled = true; msg.textContent = Object.keys(files).length ? 'Sending your screenshots…' : 'Saving…';
    const fail = t => { btn.disabled = false; msg.textContent = t; };
    for (const k of Object.keys(files)) { const r = await uploadShot(files[k]); if (r.error) return fail(r.error + ' The trade is not saved yet.'); d.urls[k] = r.url; delete files[k]; }
    msg.textContent = 'Saving…';
    const text = x => (x && String(x).trim()) || null, plan = Calc.plannedR(prices()), { main, ...shots } = d.urls;
    const payload = { trade_date: d.date, trade_time: d.time || '00:00', instrument: d.instrument.trim().toUpperCase(), strategy: text(d.strategy), risk_reward: d.rr.trim().replace(/\s/g, '') || (plan ? '1:' + r2(plan) : null), result: d.result, pnl_pct: change, emotional: d.followed === 'no', rule_violations: d.violations,
      notes: text(d.why), story_why: text(d.why), story_feeling: text(d.feeling), story_again: d.again, story_lesson: text(d.lesson), screenshot_url: main || null, shots: Object.keys(shots).length ? shots : null,
      setup_score: d.checks.length ? Math.round(d.checks.length / CHECKS.length * 100) : d.oldScore == null ? null : d.oldScore, confluences: d.checks.length ? d.checks : null, q_patience: d.patience, q_exit: d.exit,
      account: text(d.account), asset_class: d.market || null, direction: d.dir, entry_price: numOf(d.entry), exit_price: numOf(d.exitPrice), stop_loss: numOf(d.stop), take_profit: numOf(d.target), position_size: numOf(d.size), size_unit: numOf(d.size) ? d.unit || null : null, risk_pct: numOf(d.riskPct), commission: numOf(d.fee), funding: numOf(d.funding),
      exit_date: d.exitDate || null, exit_time: d.exitDate && d.exitTime ? d.exitTime : null, timeframe: d.timeframe || null, structure: d.structure || null, setup_grade: d.setupGrade, exit_reason: text(d.exitWhy), feel_during: text(d.feelDuring), feel_after: text(d.feelAfter), confidence: d.confidence ? +d.confidence : null, risk_kept: d.riskKept == null ? null : d.riskKept === 'yes' };
    const { error } = edit ? await sb.rpc('update_trade', { p_code: state.currentCode, p_id: edit.id, p_patch: payload }) : await sb.rpc('add_trade', { p_code: state.currentCode, p_trade: { id: d.id, ...payload } });
    if (error) { console.error(error); return fail(`The ${edit ? 'changes' : 'trade'} did not save. Your answers are still here, so check your connection and try again.`); }
    if (d.posId) { const r = await sb.rpc('remove_position', { p_code: state.currentCode, p_id: d.posId }); if (r.error) toast('Trade saved. The open position is still listed, so remove it in the Risk center.'); }
    if (!edit) { clearDraft(); if (payload.result === 'win') playWinChime(); }
    const was = edit && edit.id; state.edit = state.fromPos = null; state.cal = null; state.tab = was ? 'mine' : 'today'; scrollTo(0, 0); if (!d.posId || !document.querySelector('.saved')) toast(was ? 'Changes saved' : 'Trade saved');
    await renderDashboard(); if (was) { const t = state.mine.find(x => x.id === was); if (t && state.tab === 'mine') openTradeDetail(t); }
  };
}
// ===================== Intelligence =====================
const segBar = (items, cur, attr) => `<div class="seg" role="group">${items.map(([k, l]) => `<button data-${attr}="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
const card = (title, note, body) => `<section class="panel pb"><h2>${title}</h2>${note ? `<p class="small soft cardnote">${note}</p>` : '<div class="mb12"></div>'}${body}</section>`;
const ANA = [['perf', 'Performance'], ['risk', 'Risk'], ['strat', 'Strategy'], ['behav', 'Behavior']];
const anaNav = cur => `<div class="seg onlyphone" role="group" aria-label="Analytics">${ANA.map(([k, l]) => `<button data-go="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
const accounts = () => [...new Set(state.mine.map(t => t.account).filter(Boolean))].sort();
// Trades for the chosen period and account
function anaList() { if (state.acct && !accounts().includes(state.acct)) state.acct = ''; const mine = state.acct ? state.mine.filter(t => t.account === state.acct) : state.mine; return { mine, list: Calc.inRange(mine, state.range, localISODate()) }; }
// Shared frame for the four analytics pages. views: [[key, label, need, body(list)]]
function anaPage(v, id, title, text, views) {
  const at = state.an = state.an || {}, cur = views.find(x => x[0] === at[id]) || views[0], [key, , need, body] = cur, { mine, list } = anaList(), accs = accounts(), again = () => { if (state.tab === id) PAGES[id](v, state.mine); };
  const few = list.length < need ? (mine.length < need ? empty(`${views.length > 1 ? cur[1] : title} needs ${plural(need, 'trade')}`, `You have logged ${mine.length}${state.acct ? ` on ${esc(state.acct)}` : ''}.`, true) : `<div class="noshot tall"><h2>Not enough trades in ${rangeWord()}</h2><p>This page needs ${need}, and there ${list.length === 1 ? 'is' : 'are'} ${list.length}. Choose a longer period.</p></div>`) : '';
  v.innerHTML = `${anaNav(id)}<div class="pagehead"><div><h1>${title}</h1><p>${text}${!few && list.length < 20 ? ' Treat this as an early sign until you have about 20 trades.' : ''}</p></div><div class="picks">${accs.length > 1 ? `<label class="sr" for="anAcc">Account</label><select id="anAcc"><option value="">All accounts</option>${accs.map(a => `<option ${state.acct === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}${rangeSeg()}</div></div>${views.length > 1 ? segBar(views, key, 'an') : ''}${few || body(list)}${RISK_LINE}`;
  bindRange(v, again); const a = v.querySelector('#anAcc'); if (a) a.onchange = () => { state.acct = a.value; again(); };
  v.querySelectorAll('[data-an]').forEach(b => { b.onclick = () => { at[id] = b.dataset.an; again(); v.querySelector(`[data-an="${b.dataset.an}"]`).focus(); }; });
  return few ? null : { list, key };
}
const DIM = `Dimmed rows have fewer than ${Calc.MIN_PATTERN} trades, too few to trust.`, rCell = l => { const r = Calc.rStats(l); return r.n ? `<td class="${wl(r.avg)}"${r.n < l.length ? ` title="from ${r.n} of ${l.length} trades"` : ''}>${rText(r.avg)}</td>` : '<td class="muted">\u2013</td>'; };
const statTable = (head, rows, note) => { const any = rows.some(([, l]) => Calc.rStats(l).n); return `<div class="scrollx"><table class="st"><thead><tr><th scope="col">${head}</th><th scope="col">Trades</th><th scope="col">Win rate</th><th scope="col">Expectancy</th>${any ? '<th scope="col">Average R</th>' : ''}<th scope="col">Profit factor</th><th scope="col">Max drawdown</th><th scope="col">Result</th></tr></thead><tbody>${rows.map(([name, l]) => { const s = Calc.stats(l), c = Calc.curve(l); return `<tr class="${l.length < Calc.MIN_PATTERN ? 'few' : ''}"><th scope="row">${esc(name)}</th><td>${s.n}</td><td>${Math.round(s.winRate)}%</td><td class="${wl(s.expectancy)}">${pct(s.expectancy)}</td>${any ? rCell(l) : ''}<td>${s.profitFactor == null ? '\u2013' : r2(s.profitFactor).toFixed(2)}</td><td>${c.maxDD > 0.004 ? '\u2212' + r1(c.maxDD) + '%' : '0%'}</td><td class="${wl(c.net)}"><b>${pct(c.net)}</b></td></tr>`; }).join('')}</tbody></table></div><p class="small muted mt6">${note || DIM}${any && rows.some(([, l]) => Calc.rStats(l).n < l.length) ? ' Average R uses only the trades with prices or planned risk.' : ''}</p>`; };
const miniTable = (rows, head) => { const any = rows.some(([, l]) => Calc.rStats(l).n); return `<div class="scrollx"><table class="st mini"><thead><tr><th scope="col">${head || ''}</th><th scope="col">Trades</th><th scope="col">Win rate</th><th scope="col">Per trade</th>${any ? '<th scope="col">R</th>' : ''}</tr></thead><tbody>${rows.map(([n, x]) => { const s = Calc.stats(x); return `<tr class="${s.n < Calc.MIN_PATTERN ? 'few' : ''}"><th scope="row">${esc(n)}</th><td>${s.n}</td><td>${s.n ? Math.round(s.winRate) + '%' : '\u2013'}</td><td class="${s.n ? wl(s.expectancy) : ''}">${s.n ? pct(s.expectancy) : '\u2013'}</td>${any ? rCell(x) : ''}</tr>`; }).join('')}</tbody></table></div>`; };
const grouped = (list, key) => Object.entries(Calc.groupBy(list, key)).sort((a, b) => Calc.curve(b[1]).net - Calc.curve(a[1]).net);
const inOrder = (list, key, order) => { const g = Calc.groupBy(list, key); return order.filter(k => g[k]).map(k => [k, g[k]]); };
const tile = (a, b, n, k) => `<div class="m"><span>${a}</span><b class="${k || ''}">${b}</b><small>${n}</small></div>`;
const rangeText = (w, n) => { const r = Calc.winRange(w, n); return `${Math.round(r.low)} to ${Math.round(r.high)}%`; };
const need = (title, text) => `<div class="noshot tall"><h2>${title}</h2><p>${text}</p></div>`;

function renderPerf(v) {
  const on = anaPage(v, 'perf', 'Performance', 'What your account did, and why.', [['main', 'Overview', 2, list => {
    const u = Calc.sustain(list), s = Calc.stats(list), { mine } = anaList(), P5 = u.parts;
    return `<div class="stack">${metricsHTML(list, mine, state.acct ? null : state.capital)}${chartPanel('Results')}<div class="cols even">${card('Win rate trend', `Win rate over your last 5 trades, moving forward one trade at a time. You won ${s.wins} of ${s.n}, so your true win rate is probably somewhere from ${rangeText(s.wins, s.n)}.${s.n < 50 ? ' More trades make that range smaller.' : ''}`, list.length >= 5 ? '<div id="cWin"></div>' : '<p class="muted">Needs 5 trades.</p>')}${card(`Sustainability ${u.score}: ${u.score >= 75 ? 'sustainable' : u.score >= 50 ? 'developing' : 'fragile'}`, u.score >= 75 ? 'Your approach can survive the long game. Keep doing what works.' : u.score >= 50 ? 'Promising. Strengthen your weakest bar to make it last.' : 'This approach can blow up over time. Start with the red bars.', [['Reward against risk', P5.payoff], ['Discipline', P5.discipline], ['Consistency', P5.consistency], ['Drawdown control', P5.drawdown]].map(([x, y]) => meter(x, y, null, y < 45 ? 'bad' : y < 70 ? 'low' : '')).join(''))}</div></div>`;
  }], ['r', 'R and exits', 1, list => {
    const r = Calc.rStats(list), ends = Calc.groupBy(list, Calc.exitType), c = Calc.captured(list), withEnd = Calc.sum(Object.values(ends).map(l => l.length)), early = (ends[Calc.ENDS[1]] || []).length, late = (ends[Calc.ENDS[6]] || []).length;
    if (r.n < 3) return need('R needs 3 trades with prices', `${r.n ? `You have ${r.n}. ` : ''}Add the direction, entry, stop and exit when you log, under "Prices, size and risk". You can also open an old trade and press Edit.`);
    return `<div class="stack"><section class="panel metrics">${tile('Average R', rText(r.avg), 'per trade', wl(r.avg))}${tile('Total R', rText(r1(r.total)), `over ${plural(r.n, 'trade')}`, wl(r.total))}${tile('Average win', r.avgWin == null ? '\u2013' : rText(r.avgWin), 'when it works')}${tile('Average loss', r.avgLoss == null ? '\u2013' : rText(r.avgLoss), r.avgLoss != null && r.avgLoss < -1.1 ? 'bigger than 1R' : 'should stay near \u22121R', r.avgLoss < -1.1 ? 'down' : '')}${tile('Best and worst', `${rText(r1(r.best))} / ${rText(r1(r.worst))}`, 'single trades')}${tile('Target captured', c.n ? Math.round(c.pct) + '%' : '\u2013', c.n ? `of the planned reward, ${plural(c.n, 'win')}` : 'add a target to see this')}</section>
      ${r.n < list.length ? `<p class="small muted">${plural(list.length - r.n, 'trade')} in this period ${list.length - r.n === 1 ? 'has' : 'have'} no prices or planned risk, so ${list.length - r.n === 1 ? 'it is' : 'they are'} not counted here.</p>` : ''}
      <div class="cols even">${card('Spread of results', '1R is what you put at risk. A healthy spread has its losses stacked at \u22121R and a tail to the right.', '<div class="eq" id="rSpread"></div>')}${card('How your trades end', withEnd ? '' : 'Needs entry, stop and exit prices.', withEnd ? `<table class="st mini"><thead><tr><th scope="col">Ending</th><th scope="col">Trades</th><th scope="col">Share</th><th scope="col">Average R</th></tr></thead><tbody>${Calc.ENDS.filter(k => ends[k]).map(k => `<tr><th scope="row">${k}</th><td>${ends[k].length}</td><td>${Math.round(ends[k].length / withEnd * 100)}%</td>${rCell(ends[k])}</tr>`).join('')}</tbody></table>${late ? `<p class="tipline"><b>${plural(late, 'loss').replace('losss', 'losses')} went past the stop.</b> Check if the stop was moved, or if it was slippage.</p>` : early > withEnd * .25 ? `<p class="tipline"><b>${early} wins were closed before the target.</b> Write down why each time, under "Why did you get out there?".</p>` : ''}` : '')}</div></div>`;
  }], ['acc', 'Accounts', 1, list => {
    const g = grouped(list, t => t.account || 'No account written'), named = g.filter(x => x[0] !== 'No account written');
    if (!named.length) return need('No accounts written down yet', 'Type a name like "FTMO 10k" or "Personal" in "Trading account" when you log. Each account then gets its own results here.');
    const planned = l => { const x = l.filter(t => t.risk_pct > 0).map(t => +t.risk_pct); return x.length ? r2(Calc.mean(x)) + '%' : '\u2013'; }, fees = l => { const x = l.filter(t => t.commission != null || t.funding != null); return x.length ? r2(Calc.sum(x.map(t => (+t.commission || 0) + (+t.funding || 0)))).toLocaleString('en-US') : '\u2013'; }, openR = a => { const x = state.open.filter(p => (p.account || 'No account written') === a); return x.length ? r1(Calc.sum(x.map(p => +p.risk_pct))) + '%' : '\u2013'; };
    return `<div class="stack">${card('Results by account', '', statTable('Account', g))}${card('Risk and cost by account', '', `<div class="scrollx"><table class="st mini"><thead><tr><th scope="col">Account</th><th scope="col">Average planned risk</th><th scope="col">Biggest loss</th><th scope="col">Open risk now</th><th scope="col">Fees logged</th></tr></thead><tbody>${g.map(([a, l]) => `<tr><th scope="row">${esc(a)}</th><td>${planned(l)}</td><td>${Calc.stats(l).worst < 0 ? pct(Calc.stats(l).worst) : '\u2013'}</td><td>${openR(a)}</td><td>${fees(l)}</td></tr>`).join('')}</tbody></table></div><p class="small muted mt6">Fees are in each account's own currency, as you typed them.</p>`)}
      <section class="panel pb"><h2>Equity side by side</h2><p class="small soft cardnote">Every chart uses the same scale, so you can compare the heights.</p><div class="multi">${g.slice(0, 8).map(([a, l], i) => `<div><div class="between"><h3>${esc(a)}</h3><b class="num ${wl(Calc.curve(l).net)}">${pct(Calc.curve(l).net)}</b></div><div class="eq" data-acc="${i}"></div></div>`).join('')}</div>${g.length > 8 ? '<p class="small muted">Showing 8 accounts. The table above has all of them.</p>' : ''}</section></div>`;
  }]]);
  if (!on) return; const { list, key } = on;
  if (key === 'main') { drawChart(v, list, state.acct ? 0 : state.capital); if (list.length >= 5) trendLine(v.querySelector('#cWin'), Calc.rolling(list, 5, t => t.result === 'win'), 'Win rate'); }
  if (key === 'r' && v.querySelector('#rSpread')) { const e = [[-1e9, -1.1, '< \u22121'], [-1.1, -.05, '\u22121\u20130'], [-.05, 1, '0\u20131'], [1, 2, '1\u20132'], [2, 3, '2\u20133'], [3, 1e9, '3+']], r = Calc.rStats(list).list; barChart(v.querySelector('#rSpread'), e.map(([a, b, l], i) => { const k = r.filter(x => (i < 1 || x >= a) && x < b).length; return { label: l, y: k, color: i < 2 ? DOWN : UP, note: `<b>${l}R</b><br>${plural(k, 'trade')}` }; }), { label: 'Trades by R', count: true, keepAll: true, wide: true, height: 260 }); }
  if (key === 'acc') { const g = grouped(list, t => t.account || 'No account written').slice(0, 8), cs = g.map(([, l]) => Calc.curve(l)), ys = cs.flatMap(c => c.pts.map(p => p.close)), span = [Math.min(0, ...ys), Math.max(0, ...ys)]; v.querySelectorAll('[data-acc]').forEach(el => { const c = cs[+el.dataset.acc]; lineChart(el, [{ label: 'Start', y: 0, note: 'Before the first trade' }, ...c.pts.map(p => ({ label: niceDate(p.t.trade_date, { day: 'numeric', month: 'short' }), y: p.close, note: `${pct(p.close)} in total` }))], { height: 200, range: span, color: '#cda349', label: `${g[+el.dataset.acc][0]}, now ${pct(c.net)}` }); }); }
}
function renderRiskPage(v) {
  const on = anaPage(v, 'risk', 'Risk analytics', 'Protect the account first. Growth comes second.', [['main', 'Risk', 2, list => {
    const c = Calc.curve(list), s = Calc.stats(list), losses = list.filter(t => pnlOf(t) < 0), over = losses.filter(t => -pnlOf(t) > RISK_LIMIT_PCT), days = Calc.byDay(list), worst = days.slice().sort((a, b) => a.net - b.net)[0], kept = losses.length ? Math.round((losses.length - over.length) / losses.length * 100) : 100;
    const back = c.dd > 0.004 ? c.dd / (100 - c.dd) * 100 : 0, plan = list.filter(t => t.risk_pct > 0), steps = plan.length ? inOrder(plan, t => t.risk_pct <= .5 ? 'Up to 0.5%' : t.risk_pct <= 1 ? 'Up to 1%' : t.risk_pct <= 2 ? 'Up to 2%' : 'Over 2%', ['Up to 0.5%', 'Up to 1%', 'Up to 2%', 'Over 2%']) : [];
    return `<div class="stack"><section class="panel metrics">${tile('Max drawdown', c.maxDD > 0.004 ? '\u2212' + r1(c.maxDD) + '%' : '0%', 'deepest drop from a high', c.maxDD > 0.004 ? 'down' : '')}${tile('Drawdown now', c.dd > 0.004 ? '\u2212' + r1(c.dd) + '%' : '0%', back ? `needs +${r1(back)}% to recover` : 'at your high point')}${tile('Biggest loss', s.worst < 0 ? pct(s.worst) : '\u2013', 'on one trade', s.worst < -RISK_LIMIT_PCT ? 'down' : '')}${tile('Worst day', worst.net < 0 ? pct(r1(worst.net)) : '\u2013', worst.net < 0 ? niceDate(worst.key, { day: 'numeric', month: 'short' }) : 'no losing day')}${tile('Losses in a row', s.longestLoss, 'longest run')}${tile(`Losses within ${RISK_LIMIT_PCT}%`, kept + '%', `${losses.length - over.length} of ${losses.length}`)}</section>
      <div class="cols even">${card('Drawdown', 'How far the account sat below its high point.', '<div class="eq" id="rkDD"></div>')}${card('Size of each loss', `The line is the ${RISK_LIMIT_PCT}% limit your rank score uses. Tap a bar to open its day.`, losses.length ? '<div class="eq" id="rkL"></div>' : '<p class="muted">No losses in this period.</p>')}</div>
      ${card('By planned risk', plan.length ? `From the ${plan.length} of ${plural(list.length, 'trade')} where you wrote your planned risk.` : '', plan.length ? miniTable(steps, 'Risked') : '<p class="muted">Fill in "Risk you planned" when you log to compare small and big positions.</p>')}
      ${over.length ? `<section class="panel"><div class="ph"><h2>Losses over ${RISK_LIMIT_PCT}%</h2><span class="small soft">${over.length}</span></div><div class="rows mt6">${over.sort((a, b) => pnlOf(a) - pnlOf(b)).slice(0, 8).map(tradeRow).join('')}</div></section>` : ''}</div>`;
  }]]);
  if (!on) return; const l = on.list;
  drawDD(v.querySelector('#rkDD'), l); bindRows(v, l);
  const bx = v.querySelector('#rkL'); if (bx) barChart(bx, [...l].sort(byTime).filter(t => pnlOf(t) < 0).map(t => ({ label: niceDate(t.trade_date, { day: 'numeric', month: 'short' }), y: pnlOf(t), day: t.trade_date, color: -pnlOf(t) > RISK_LIMIT_PCT ? DOWN : '#6f5049', note: `<b>${esc(t.instrument || 'Trade')}</b> ${pct(pnlOf(t))}<br><span class="soft">${niceDate(t.trade_date)}</span>` })), { label: 'Size of each loss', height: 260, mark: -RISK_LIMIT_PCT });
}
function drawDD(el, list) { const c = Calc.curve(list); lineChart(el, c.pts.map(p => ({ label: niceDate(p.t.trade_date, { day: 'numeric', month: 'short' }), y: -p.dd, note: p.dd > 0.004 ? `${r1(p.dd)}% below the high` : 'At the high point' })), { color: DOWN, height: 260, label: `Drawdown, deepest ${r1(c.maxDD)}%` }); }

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], SESS = ['Asia', 'London', 'London and New York overlap', 'New York', 'Sydney'], HELD = ['Under 15 minutes', '15 to 60 minutes', '1 to 4 hours', '4 to 24 hours', 'Over a day'];
function heldBucket(t) { const a = String(t.trade_time || '').slice(0, 5), b = String(t.exit_time || '').slice(0, 5); if (!t.exit_date || !a || !b || a === '00:00') return null; const m = (new Date(`${t.exit_date}T${b}`) - new Date(`${t.trade_date}T${a}`)) / 6e4; return m < 0 ? null : HELD[m < 15 ? 0 : m < 60 ? 1 : m < 240 ? 2 : m < 1440 ? 3 : 4]; }
function renderStrat(v) {
  const opt = (title, head, rows, hint) => rows.length ? card(title, '', miniTable(rows, head)) : card(title, '', `<p class="muted">${hint}</p>`);
  const on = anaPage(v, 'strat', 'Strategy', 'Which setups, pairs and hours actually pay.', [['setup', 'Setups', 4, list => {
    const g = grouped(list, t => (t.strategy || '').trim() || null), ok = g.filter(x => x[1].length >= Calc.MIN_PATTERN).map(([k, l]) => ({ k, l, s: Calc.stats(l) })).sort((a, b) => b.s.expectancy - a.s.expectancy), best = ok[0], worst = ok[ok.length - 1], none = list.filter(t => !(t.strategy || '').trim());
    const big = (x, title, cls) => `<section class="panel pb"><p class="small soft">${title}</p><h2 style="font-size:22px;margin:2px 0 6px">${esc(x.k)}</h2><p><b class="num ${wl(x.s.expectancy)}">${pct(x.s.expectancy)}</b> per trade over ${plural(x.s.n, 'trade')}</p><p class="small muted mt6">Won ${Math.round(x.s.winRate)}%. The true rate is probably ${rangeText(x.s.wins, x.s.n)}.</p></section>`;
    return `<div class="stack">${ok.length > 1 ? `<div class="cols even">${big(best, 'Best setup')}${big(worst, 'Weakest setup')}</div>` : `<p class="small muted">Your best and weakest setup appear when two setups have ${Calc.MIN_PATTERN} trades each.</p>`}${card('By setup', '', statTable('Setup', none.length ? [...g, ['Not recorded', none]] : g))}
      <div class="cols even">${opt('By setup quality', 'Your rating', inOrder(list, t => t.setup_grade, ['A+', 'A', 'B', 'C']), 'Rate a setup A+ to C when you log, and see if your best ones really pay more.')}${opt('By market structure', 'Market', inOrder(list, t => t.structure, STRUCTURE), 'Choose the market structure when you log to compare trends and ranges.')}${opt('By timeframe', 'Timeframe', inOrder(list, t => t.timeframe, FRAMES), 'Choose the timeframe when you log to compare them.')}${opt('By planned risk:reward', 'Planned', inOrder(list, t => { const r = Calc.rewardRatio(t); return r == null ? null : r < 1.5 ? 'Under 1:1.5' : r < 2.5 ? '1:1.5 to 1:2.5' : '1:2.5 or more'; }, ['Under 1:1.5', '1:1.5 to 1:2.5', '1:2.5 or more']), 'Write the planned risk:reward when you log to compare targets.')}</div></div>`;
  }], ['ses', 'Sessions', 4, list => {
    const ses = inOrder(list, sessionOfTrade, SESS), miss = list.filter(t => !sessionOfTrade(t)).length;
    return `<div class="stack">${card('By market session', `From your entry time, converted from your own clock.${miss && ses.length ? ` ${plural(miss, 'trade')} without a time left out.` : ''}`, ses.length ? statTable('Session', ses) : '<p class="muted">Add a time to your trades to see this.</p>')}<div class="cols even">${card('By day of the week', '', miniTable(inOrder(list, t => WEEK[(new Date(t.trade_date + 'T00:00:00').getDay() + 6) % 7], WEEK), 'Day'))}${opt('By time held', 'Held for', inOrder(list, heldBucket, HELD), 'Add the exit date and time when you log to compare quick trades with long ones.')}</div></div>`;
  }], ['mkt', 'Pairs', 4, list => `<div class="stack">${card('By pair', '', statTable('Pair', grouped(list, t => (t.instrument || 'Not recorded').toUpperCase())))}<div class="cols even">${opt('Long against short', 'Direction', inOrder(list, t => t.direction === 'long' ? 'Long' : t.direction === 'short' ? 'Short' : null, ['Long', 'Short']), 'Choose long or short when you log to compare them.')}${card('By market', '', miniTable(grouped(list, t => { const k = t.asset_class || (Calc.instrument(t.instrument) || {}).type; return (MARKETS.find(m => m[0] === k) || [0, 'Other'])[1]; }), 'Market'))}</div></div>`],
  ['pat', 'Patterns', 10, list => {
    const p = Calc.patterns(list), row = x => `<div class="pat"><div class="between"><b>${esc(x.name)}</b><b class="num ${wl(x.avg)}">${pct(x.avg)}</b></div><p class="small muted">${plural(x.n, 'trade')}, ${Math.round(x.winRate)}% won. ${x.solid ? '<span class="tag ok">Holding up</span>' : 'Early sign, keep checking'}</p></div>`;
    return `<div class="stack"><p class="soft" style="max-width:70ch">Your average trade makes ${pct(p.base)}. These conditions sit furthest from it, after allowing for how much your results jump around. With this many conditions checked, some will stand out by luck alone, so test one before you change your plan.</p><div class="cols even">${card('Where you do better', '', p.edges.length ? p.edges.map(row).join('') : '<p class="muted">Nothing stands out yet. That is normal with few trades.</p>')}${card('Where you leak', p.leaks.length ? 'Trade these less, smaller, or not at all until you know why.' : '', p.leaks.length ? p.leaks.map(row).join('') : '<p class="muted">No clear leak so far.</p>')}</div></div>`;
  }]]);
  return on;
}
const MOOD_AT = [['story_feeling', 'Before'], ['feel_during', 'During'], ['feel_after', 'After']];
function renderBehav(v) {
  const on = anaPage(v, 'behav', 'Behavior', 'What happens to your results when your head changes.', [['disc', 'Discipline', 2, list => {
    const ok = list.filter(t => !brokeRules(t)), bad = list.filter(brokeRules), a = Calc.stats(ok), b = Calc.stats(bad), vio = {}; list.forEach(t => (t.rule_violations || []).forEach(x => { (vio[x] = vio[x] || []).push(t); })); const imp = list.filter(t => Calc.impulsive(t).length), rest = list.filter(t => !Calc.impulsive(t).length), why = {}; imp.forEach(t => Calc.impulsive(t).forEach(x => { why[x] = (why[x] || 0) + 1; }));
    return `<div class="stack">${card('Discipline trend', 'Share of your last 5 trades that followed your rules.', list.length >= 5 ? '<div id="cDisc"></div>' : '<p class="muted">Needs 5 trades.</p>')}<div class="cols even">
      ${card('With and without your rules', a.n >= 5 && b.n >= 5 ? (a.expectancy > b.expectancy ? `Following your rules was worth ${pct(a.expectancy - b.expectancy).replace('+', '')} more per trade.` : `Breaking rules has not cost you so far, but ${b.n} trades are too few to call it safe.`) : 'The same trader, with and without the rules.', miniTable([['Followed the rules', ok], ['Broke a rule', bad]]))}
      ${card('What each broken rule cost', '', Object.keys(vio).length ? miniTable(Object.entries(vio).sort((x, y) => y[1].length - x[1].length), 'Rule') : '<p class="muted">None logged. If that\'s honest, it\'s excellent.</p>')}
      ${card('Impulsive entries', imp.length ? `${imp.length} of ${plural(list.length, 'trade')}. Most often: ${Object.entries(why).sort((x, y) => y[1] - x[1]).slice(0, 2).map(x => esc(x[0])).join(', ')}.` : 'None found in what you recorded.', `${miniTable([['Impulsive', imp], ['Planned', rest]])}<p class="small muted mt6">Counts trades you marked as entered early, no clear setup or revenge, rated C, under 40% on the checklist, or entered feeling rushed, angry or bored.</p>`)}
      ${card('By confidence', '', list.some(t => t.confidence) ? miniTable(inOrder(list, t => t.confidence ? `${t.confidence} of 5` : null, [1, 2, 3, 4, 5].map(x => `${x} of 5`)), 'How sure you were') : '<p class="muted">Rate your confidence when you log, and see if being sure pays.</p>')}</div></div>`;
  }], ['feel', 'Feelings', 2, list => `<div class="stack"><p class="soft">Read from the words you wrote. A trade with no feeling written is left out.</p><div class="cols even">${MOOD_AT.map(([k, l]) => { const rows = inOrder(list, t => (Calc.moodOf(t[k]) || {}).label, Calc.MOODS.map(m => m.label)), other = list.filter(t => t[k] && !Calc.moodOf(t[k])).length; return card(`${l} the trade`, other ? `${plural(other, 'trade')} used words the app does not know, so ${other === 1 ? 'it is' : 'they are'} not here.` : '', rows.length ? miniTable(rows, 'Feeling') : `<p class="muted">Nothing written yet. Add how you felt ${l.toLowerCase()} the trade when you log.</p>`); }).join('')}</div></div>`],
  ['loss', 'After losses', 2, list => {
    const a = Calc.afterRun(list), quick = Calc.quickAfterLoss(list), up = Calc.raisedRisk(list), days = Calc.byDay(list), calm = days.filter(d => d.n <= 2).flatMap(d => d.trades), busy = days.filter(d => d.n >= 3).flatMap(d => d.trades), ord = Calc.orderInDay(list), sig = [...new Set([...quick, ...up, ...list.filter(t => (t.rule_violations || []).includes('Revenge trade'))])].sort((x, y) => byTime(y, x));
    return `<div class="stack"><div class="cols even">${card('The next trade', 'Results of the trade right after a win or a loss.', miniTable([['After a win', a.win], ['After one loss', a.one], ['After two or more losses', a.more]]))}
      ${card('Revenge signals', sig.length ? 'Looks for hurry and bigger size after a loss.' : 'None found in what you recorded.', `${miniTable([['Within an hour of a loss', quick], ['Risk raised after a loss', up], ['You marked it as revenge', list.filter(t => (t.rule_violations || []).includes('Revenge trade'))]])}<p class="small muted mt6">Uses the times and planned risk you log, so add both to every trade.</p>`)}
      ${card('Overtrading', 'Quiet days against busy days.', miniTable([['Days with 1 or 2 trades', calm], ['Days with 3 or more', busy]]))}
      ${card('Which trade of the day', 'If the later ones lose, set a trade limit in the Risk center.', miniTable([['First', ord[0]], ['Second', ord[1]], ['Third', ord[2]], ['Fourth and later', ord[3]]].filter(x => x[1].length)))}</div>
      ${sig.length ? `<section class="panel"><div class="ph"><h2>Trades to look at again</h2><span class="small soft">${sig.length}</span></div><div class="rows mt6">${sig.slice(0, 8).map(tradeRow).join('')}</div></section>` : ''}</div>`;
  }]]);
  if (on && on.key === 'disc' && on.list.length >= 5) trendLine(v.querySelector('#cDisc'), Calc.rolling(on.list, 5, t => !brokeRules(t)), 'Discipline');
  if (on) bindRows(v, on.list);
}

// ===================== Execution score page =====================
function renderScore(v) {
  const today = localISODate(), list = Calc.inRange(state.mine, state.range, today), s = scoreOf(list), again = () => renderScore(v), old = Calc.periodBefore(state.mine, state.range, today), was = old.length >= 3 ? scoreOf(old) : null;
  const head = `<div class="pagehead"><div><h1>Execution score</h1><p>How well you carry out your trades. Profit and loss play no part.</p></div>${rangeSeg()}</div>`;
  if (!s) { v.innerHTML = head + (state.mine.length ? `<div class="noshot tall"><h2>No trades in ${rangeWord()}</h2><p>Choose a longer period.</p></div>` : empty('Your score starts with one trade', 'It measures risk, plan, emotion, journaling and watchlist use.', true)); bindRange(v, again); return; }
  const t = Math.round(s.total), low = weakest(s), leaks = Calc.scoreLeaks(list), sorted = [...list].sort(byTime), ex = sorted.map(x => Calc.execution(x).total), roll = ex.length >= 5 ? ex.map((_, i) => i < 4 ? null : Math.round(Calc.mean(ex.slice(i - 4, i + 1)))).filter(x => x != null) : [], months = Calc.byMonth(list).reverse().slice(0, 12), K = Object.keys(Calc.WEIGHTS), d = was ? t - Math.round(was.total) : 0;
  const strong = low.filter(k => s.parts[k] >= 85).reverse(), weak = low.filter(k => s.parts[k] < 85), lost = k => Math.round(Calc.WEIGHTS[k] * (100 - s.parts[k]) / Calc.sum(s.measured.map(x => Calc.WEIGHTS[x])));
  const proof = k => (leaks[k] || []).slice(0, 2).map(x => `${esc(x.text)}: ${x.n} of ${plural(list.length, 'trade')}`).join('. ');
  v.innerHTML = `${head}<div class="cols"><div class="stack"><section class="panel pb"><div class="bigscore"><b>${t}</b><span class="grade ${gradeOf(t)}">${gradeOf(t)}</span><p class="soft">from ${plural(list.length, 'trade')}${was ? `<br><span class="small">${d ? `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} from` : 'Same as'} the ${RANGES.find(r => r[0] === state.range)[1]} before` : ''}${was ? '</span>' : ''}</p></div>${K.map(k => `<div class="part"><div class="between"><h3>${PART[k][0]}</h3><span class="small muted">${Calc.WEIGHTS[k]}% of the score</span></div>${s.parts[k] == null ? '<p class="small soft">Not measured yet, so it is left out. Add a pair to your watchlist to start.</p>' : `<div class="bar mt6 ${s.parts[k] < 55 ? 'bad' : s.parts[k] < 70 ? 'low' : ''}"><i data-w="${s.parts[k]}"></i></div><p class="small soft mt6"><b class="ivory">${Math.round(s.parts[k])}.</b> ${was && was.parts[k] != null ? `Was ${Math.round(was.parts[k])}. ` : ''}${proof(k) ? proof(k) + '.' : s.parts[k] >= 85 ? 'Strong. Keep doing this.' : PART[k][1]}</p>`}</div>`).join('')}</section>
    ${card('Over time', 'Average of your last 5 trades. Watchlist use is not included here.', roll.length ? '<div id="exT"></div>' : '<p class="muted">Needs 5 trades.</p>')}</div>
    <div class="stack">${card('What to work on', weak.length ? 'Biggest gain first.' : '', `<ol class="todo">${weak.sort((a, b) => lost(b) - lost(a)).slice(0, 3).map(k => `<li><b>${PART[k][0]}</b>${lost(k) ? `, costs you ${plural(lost(k), 'point')}` : ''}<br><span class="soft">${PART[k][1]}</span></li>`).join('') || '<li>Nothing is weak right now. Keep it steady.</li>'}</ol>`)}${card('What is strong', '', strong.length ? `<ul class="todo">${strong.map(k => `<li><b>${PART[k][0]}</b>, ${Math.round(s.parts[k])}</li>`).join('')}</ul>` : '<p class="muted">No part is at 85 yet. The one closest is ' + PART[low[low.length - 1]][0].toLowerCase() + `, at ${Math.round(s.parts[low[low.length - 1]])}.</p>`)}</div></div>
    <div class="mt14">${card('By month', '', `<div class="scrollx"><table class="st"><thead><tr><th scope="col">Month</th><th scope="col">Trades</th>${[['Risk'], ['Plan'], ['Emotion'], ['Journal'], ['Watchlist']].map(x => `<th scope="col">${x}</th>`).join('')}<th scope="col">Score</th></tr></thead><tbody>${months.map(m => { const q = scoreOf(m.trades), x = Math.round(q.total); return `<tr><th scope="row">${new Date(m.key + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</th><td>${m.n}</td>${K.map(k => `<td class="${q.parts[k] != null && q.parts[k] < 55 ? 'flag' : ''}">${q.parts[k] == null ? '\u2013' : Math.round(q.parts[k])}</td>`).join('')}<td><b>${x}</b> <span class="grade ${gradeOf(x)}">${gradeOf(x)}</span></td></tr>`; }).join('')}</tbody></table></div>`)}</div>
    <div class="mt14">${card('How it is worked out', '', '<p class="small soft" style="max-width:80ch">Each trade is scored on risk management, plan, emotional discipline and how completely it was journaled. Watchlist use is the share of trades whose pair was on your watchlist first. The five are then weighted. It is separate from your rank score, which uses rules followed and losses kept small.</p>')}</div>`;
  bindRange(v, again); paintBars(v); if (roll.length) trendLine(v.querySelector('#exT'), roll, 'Execution score', '');
}
const paintBars = v => v.querySelectorAll('[data-w]').forEach(e => { e.style.width = Math.max(0, Math.min(100, e.dataset.w)) + '%'; });

// ===================== Risk center =====================
const RULE_FIELDS = [['risk_per_trade', 'Most to risk on one trade (%)', '1'], ['daily_loss', 'Stop for the day at (%)', '3'], ['weekly_loss', 'Stop for the week at (%)', '6'], ['max_drawdown', 'Deepest drawdown allowed (%)', '10'], ['max_open_risk', 'Most open risk at once (%)', '3'], ['max_trades', 'Most trades in a day', '3'], ['min_rr', 'Smallest risk:reward, 1 to', '2']];
const big = x => Number(x).toLocaleString('en-US', { maximumFractionDigits: 8 });
// Live price, only for the coins the app already has real prices for
function priceOf(symbol) { const i = Calc.instrument(symbol), c = i && i.type === 'crypto' && _pxState === 'ok' && (_cryptoPrices || []).find(x => x.symbol === i.base); return c ? c.price : null; }
function renderRiskCenter(v) {
  const today = localISODate(), trades = state.mine, again = () => { if (state.tab === 'rmc') renderRiskCenter(v); }, rules = state.rules || {}, s = riskNow(trades, today), cap = state.capital, eq = cap * (1 + Calc.curve(trades).net / 100), none = !Object.values(rules).some(x => x > 0);
  if (!state.deskOk) { v.innerHTML = '<div class="pagehead"><h1>Risk center</h1></div><div class="noshot tall"><h2>Your risk rules didn\'t load</h2><p>They are still saved. Check your connection and try again.</p><button id="rcRetry">Try again</button></div>'; v.querySelector('#rcRetry').onclick = renderDashboard; return; }
  const money = p => cap ? `, ${usd(eq * p / 100)}` : '';
  const gauge = (label, x, unit, note) => `<div class="gz ${x.level || ''}"><div class="between"><span>${label}</span><b class="num">${unit ? r1(x.used) + unit : x.used}${x.max ? ` <small>of ${r1(x.max)}${unit}</small>` : ''}</b></div><div class="bar"><i style="width:${x.max ? Math.min(100, x.used / x.max * 100) : 0}%"></i></div><p class="small muted">${x.max ? note : 'No limit set yet'}</p></div>`;
  const left = (x, u) => x.level === 'over' ? 'Limit reached' : `${u === '%' ? r1(x.max - x.used) + '% left' + money(x.max - x.used) : plural(x.max - x.used, 'trade') + ' left'}`;
  const breaks = Calc.ruleBreaks(trades, rules, prefs.week), from = new Date(); from.setDate(from.getDate() - 29); const recent = Object.values(Calc.groupBy(breaks.filter(b => b.t.trade_date >= localISODate(from)).map(b => ({ ...b, trade_date: b.t.trade_date })), b => b.t.id)).map(l => ({ t: l[0].t, text: l.map(x => x.text).join(' ') }));
  const pos = p => { const px = priceOf(p.instrument), r = px && Calc.rMultiple({ direction: p.direction, entry_price: p.entry_price, stop_loss: p.stop_loss, exit_price: px }); return `<div class="op"><div class="between"><div><b>${esc(p.instrument)}</b> <span class="${p.direction === 'long' ? 'up' : 'down'}">${p.direction}</span><p class="small muted">${[p.entry_price && `in at ${big(p.entry_price)}`, p.stop_loss && `stop ${big(p.stop_loss)}`, p.take_profit && `target ${big(p.take_profit)}`, p.position_size && `${+p.position_size} ${p.size_unit || ''}`, p.account && esc(p.account)].filter(Boolean).join(', ') || `opened ${niceDate(p.opened_on, { day: 'numeric', month: 'short' })}`}</p>${px ? `<p class="small soft">CoinGecko $${formatPrice(px)}${r ? `, <span class="${wl(r.r)}">${rText(r.r)}</span> right now` : ''}</p>` : ''}</div><div style="text-align:right"><b class="num" style="font-size:19px">${r1(+p.risk_pct)}%</b><p class="small muted">at risk${money(+p.risk_pct)}</p></div></div><div class="acts"><button data-close-pos="${esc(p.id)}">Close and log</button>${+p.risk_pct > 0 ? `<button class="btn-plain small" data-safe="${esc(p.id)}">Stop is at entry</button>` : '<span class="tag ok">No risk left</span>'}<button class="btn-plain small" data-drop="${esc(p.id)}">Remove</button></div></div>`; };
  const f = (id, l, ph, x) => `<div class="field"><label for="${id}">${l}</label><input id="${id}" placeholder="${ph}" autocomplete="off" ${x || 'inputmode="decimal"'} /></div>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Risk center</h1><p>Your limits, and how much of them you have used. This page never places or closes a trade.</p></div><button data-go="calc">${ic('calc', 's')}Size a position</button></div>${riskNotice(today, trades)}
  <div class="cols"><div class="stack">
    <section class="panel pb"><div class="between"><h2>Right now</h2><span class="small soft">${cap ? `Equity ${usd(eq)}` : '<button class="linkish" data-go="profile">Add your balance to see dollars</button>'}</span></div><div class="gauges">
      ${gauge('Lost today', s.day, '%', left(s.day, '%'))}${gauge('Trades today', s.trades, '', s.trades.max ? (s.trades.used >= s.trades.max ? 'Limit reached' : left(s.trades)) : '')}${gauge('Lost this week', s.week, '%', left(s.week, '%'))}${gauge('Open risk', s.open, '%', left(s.open, '%'))}${gauge('Below your high', s.drawdown, '%', left(s.drawdown, '%'))}
      <div class="gz"><div class="between"><span>If every stop is hit</span><b class="num">${r1(s.worst) > 0 ? '\u2212' : ''}${r1(s.worst)}%</b></div><p class="small muted" style="margin-top:10px">Today's loss plus all open risk${money(s.worst)}</p></div></div></section>
    <section class="panel"><div class="ph"><h2>Open positions</h2><span class="small soft">${state.open.length || ''}</span></div>${state.open.length ? `<div class="rows mt6">${state.open.map(pos).join('')}</div>` : '<p class="muted padx py">None recorded. Add a trade while it is open, so its risk is counted here.</p>'}
      <details class="padx" id="opAdd"><summary>Add an open position</summary><div><div class="two">${f('opI', 'Pair', 'XAU/USD', 'autocapitalize="characters"')}<div class="field"><label for="opD">Direction</label><select id="opD"><option value="long">Long</option><option value="short">Short</option></select></div>${f('opE', 'Entry price', '2650')}${f('opS', 'Stop loss', '2640')}${f('opT', 'Target', '2680')}${f('opR', 'Risk (% of account)', rules.risk_per_trade || '1')}</div><p id="opMsg" class="err" role="status"></p><button id="opSave" class="btn-gold full">Add position</button></div></details></section>
    <section class="panel"><div class="ph"><h2>Trades outside your rules</h2><span class="small soft">last 30 days</span></div>${none ? '<p class="muted padx py">Set your rules first. Then every trade that breaks one is listed here.</p>' : recent.length ? `<div class="rows mt6">${recent.slice(0, 12).map(b => `<button class="tl wrapc" data-trade="${esc(b.t.id)}"><i class="cd ${pnlOf(b.t) > 0 ? 'w' : 'l'}"></i><span class="a">${esc(b.t.instrument || 'Trade')}</span><span class="b num ${wl(pnlOf(b.t))}">${pct(pnlOf(b.t))}</span><span class="c">${niceDate(b.t.trade_date, { day: 'numeric', month: 'short' })}: ${b.text}</span></button>`).join('')}</div>${recent.length > 12 ? `<p class="small muted padx py">And ${recent.length - 12} more.</p>` : ''}` : '<p class="muted padx py">None. Every recorded trade kept to your limits.</p>'}</section>
  </div>
  <section class="panel pb"><h2>Your rules</h2><p class="small soft cardnote">You get a warning at 80% of a limit, and again when you reach it. Leave one empty to switch it off.</p>${RULE_FIELDS.map(([k, l, ph]) => `<div class="rulef"><label for="rr_${k}">${l}</label><input id="rr_${k}" data-rule="${k}" inputmode="decimal" autocomplete="off" placeholder="${ph}" value="${rules[k] == null ? '' : +rules[k]}" /></div>`).join('')}<button id="rrSave" class="btn-gold full mt14">Save my rules</button><p id="rrMsg" class="err" role="status"></p><p class="small muted mt6">The grey numbers are examples, not advice. Agree on yours with your mentor. Your rank score still uses ${RISK_LIMIT_PCT}% per loss for everyone.</p></section></div>${RISK_LINE}`;
  const $ = q => v.querySelector(q), byId = id => state.open.find(p => p.id === id);
  bindRows(v, trades);
  $('#rrSave').onclick = async () => {
    const out = {}, msg = $('#rrMsg'), b = $('#rrSave'); msg.textContent = '';
    for (const [k, l] of RULE_FIELDS) { const raw = $(`[data-rule="${k}"]`).value.trim(), n = numOf(raw); if (!raw) { out[k] = null; continue; } if (!(n > 0) || n > (k === 'max_trades' ? 500 : 100) || (k === 'max_trades' && n % 1)) { msg.textContent = `Check "${l}".`; $(`[data-rule="${k}"]`).focus(); return; } out[k] = n; }
    if (out.risk_per_trade && out.daily_loss && out.risk_per_trade > out.daily_loss) { msg.textContent = 'One trade can lose more than your whole day allows. Lower the first number or raise the second.'; return; }
    b.disabled = true; const { error } = await sb.rpc('save_risk_rules', { p_code: state.currentCode, p_rules: out }); b.disabled = false;
    if (error) { msg.textContent = 'That didn\'t save. Check your connection and try again.'; return; }
    state.rules = out; toast('Rules saved'); again();
  };
  $('#opSave').onclick = async () => {
    const x = i => $(i).value.trim(), msg = $('#opMsg'), p = { instrument: x('#opI').toUpperCase(), direction: $('#opD').value, entry_price: numOf(x('#opE')), stop_loss: numOf(x('#opS')), take_profit: numOf(x('#opT')), risk_pct: numOf(x('#opR')) }, bad = Calc.priceProblem(p);
    if (!p.instrument) { msg.textContent = 'Add the pair.'; return; } if (!(p.risk_pct >= 0 && p.risk_pct <= 100)) { msg.textContent = 'Add the risk as a % of your account.'; return; } if (bad) { msg.textContent = bad.text; return; }
    await openPosition(p, $('#opSave'), msg, again);
  };
  v.querySelectorAll('[data-close-pos]').forEach(b => { b.onclick = () => { state.fromPos = byId(b.dataset.closePos); go('log'); }; });
  v.querySelectorAll('[data-safe]').forEach(b => { b.onclick = async () => { const p = byId(b.dataset.safe), patch = { id: p.id, risk_pct: 0 }; b.disabled = true; const { error } = await sb.rpc('save_position', { p_code: state.currentCode, p_position: patch }); if (error) { b.disabled = false; toast('That didn\'t save. Try again.'); return; } p.risk_pct = 0; again(); }; });
  v.querySelectorAll('[data-drop]').forEach(b => { b.onclick = async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Remove without logging?'; b.classList.add('flag'); setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Remove'; b.classList.remove('flag'); } }, 4000); return; } const { error } = await sb.rpc('remove_position', { p_code: state.currentCode, p_id: b.dataset.drop }); if (error) { toast('That didn\'t save. Try again.'); return; } state.open = state.open.filter(p => p.id !== b.dataset.drop); again(); }; });
}
async function openPosition(p, btn, msg, done) {
  p = { ...p, opened_on: localISODate(), opened_at: localHHMM() }; msg.textContent = ''; btn.disabled = true;
  const { data, error } = await sb.rpc('save_position', { p_code: state.currentCode, p_position: p }); btn.disabled = false;
  if (error) { msg.textContent = 'That didn\'t save. Check your connection and try again.'; return; }
  state.open = [...state.open, { ...p, id: data }]; toast('Position added'); done();
}

// ===================== Position calculator =====================
const ACC_CCY = ['USD', 'EUR', 'GBP', 'AUD', 'JPY', 'SGD', 'PHP'];
function renderRiskCalc(v) {
  const eq = state.capital ? r2(state.capital * (1 + Calc.curve(state.mine).net / 100)) : '', rule = (state.rules || {}).risk_per_trade;
  const s = state.calc = state.calc || { sym: '', ccy: 'USD', acc: String(eq), risk: String(rule || 1), entry: '', stop: '', target: '', lev: '', contract: '', rate: '' };
  const f = (k, l, ph, x) => `<div class="field"><label for="c_${k}">${l}</label><input id="c_${k}" data-k="${k}" ${x || 'inputmode="decimal"'} autocomplete="off" placeholder="${ph}" value="${esc(s[k])}" /></div>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Position calculator</h1><p>Decide what you can lose first. The size follows.</p></div></div><div class="cols even"><section class="panel pb">
    <div class="field"><label for="c_sym">Pair, coin or index</label><input id="c_sym" data-k="sym" list="dlSym" autocapitalize="characters" autocomplete="off" placeholder="XAU/USD" value="${esc(s.sym)}" /><datalist id="dlSym">${['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CAD', 'USD/CHF', 'NZD/USD', 'EUR/GBP', 'EUR/JPY', 'GBP/JPY', 'XAU/USD', 'XAG/USD', 'USOIL', 'NAS100', 'US30', 'US500', 'GER40', 'UK100', 'JP225', 'BTC/USDT', 'ETH/USDT', 'SOL/USDT'].map(x => `<option value="${x}"></option>`).join('')}</datalist><p class="small muted mt6" id="cSpec"></p></div>
    <div class="two">${f('acc', 'Account size now', '1000')}<div class="field"><label for="c_ccy">Account currency</label><select id="c_ccy" data-k="ccy">${ACC_CCY.map(c => `<option ${s.ccy === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>${f('risk', 'Risk on this trade (%)', '1')}${f('lev', 'Leverage, if any', '100')}${f('entry', 'Entry price', '2650')}${f('stop', 'Stop loss price', '2640')}${f('target', 'Target price, if any', '2680')}<div class="field" id="cCon"><label for="c_contract">Units in one lot</label><input id="c_contract" data-k="contract" inputmode="decimal" autocomplete="off" value="${esc(s.contract)}" /></div></div>
    <div class="field" id="cRateBox" hidden><label for="c_rate" id="cRateL"></label><input id="c_rate" data-k="rate" inputmode="decimal" autocomplete="off" value="${esc(s.rate)}" /><p class="small muted mt6" id="cRateN"></p></div></section>
    <section class="panel pb" id="calcResult" aria-live="polite"></section></div>${RISK_LINE}`;
  const $ = q => v.querySelector(q), out = $('#calcResult');
  let rate = null, need = '', ask = 0;
  const say = (h, p) => { out.innerHTML = `<h2>${h}</h2><p class="soft" style="margin-top:4px">${p}</p>`; };
  const cash = n => s.ccy === 'USD' ? usd(n) : `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${s.ccy}`;
  // What 1 unit of the quote currency is worth in the account currency
  function findRate(i) {
    const q = i.quote, pair = i.base === s.ccy && q !== s.ccy, k = q + s.ccy;
    if (q === s.ccy) { need = ''; rate = { rate: 1 }; } else if (pair) { need = ''; const e = numOf(s.entry); rate = e > 0 ? { rate: 1 / e } : null; }
    else if (need !== k) { need = k; rate = null; s.rate = ''; $('#c_rate').value = ''; const me = ++ask; fxRate(q, s.ccy).then(r => { if (me !== ask || !$('#c_rate')) return; if (!s.rate && r) { rate = r; s.rate = String(+r.rate.toPrecision(6)); $('#c_rate').value = s.rate; } $('#cRateN').textContent = r ? `European Central Bank rate from ${niceDate(r.date)}. Change it if your broker shows another.` : 'The rate did not load. Type the one your broker shows.'; calc(); }); }
    else rate = numOf(s.rate) > 0 ? { rate: numOf(s.rate) } : null;
    $('#cRateBox').hidden = !need; if (need) $('#cRateL').textContent = `1 ${q} in ${s.ccy}`;
  }
  function calc() {
    const i = Calc.instrument(s.sym), spec = $('#cSpec');
    $('#cCon').hidden = !i || i.type === 'crypto';
    if (!i) { $('#cRateBox').hidden = true; need = ''; spec.textContent = s.sym.trim() ? 'This one is not known here, so no size is worked out. Try a name like EUR/USD, XAU/USD, NAS100 or BTC/USDT.' : ''; say('Your size appears here', 'Choose what you are trading, then fill in your account, entry and stop.'); return; }
    if (s.specOf !== s.sym) { s.specOf = s.sym; s.contract = String(i.contract); $('#c_contract').value = s.contract; }
    spec.innerHTML = i.type === 'forex' ? 'Forex. One standard lot is 100,000 units.' : i.type === 'crypto' ? `Crypto, sized in coins.${/USDT|USDC/.test(s.sym.toUpperCase()) ? ' A stablecoin dollar is counted as 1 US dollar.' : ''}` : i.check ? '<span class="flag">Brokers use different contracts here. Check how much one lot is at yours and correct "Units in one lot" if needed.</span>' : `One standard lot is ${i.contract.toLocaleString('en-US')} ounces. A few brokers differ, so check yours.`;
    findRate(i);
    const o = { balance: numOf(s.acc), riskPct: numOf(s.risk), entry: numOf(s.entry), stop: numOf(s.stop), target: numOf(s.target), leverage: numOf(s.lev), contract: i.type === 'crypto' ? 1 : numOf(s.contract), step: i.step, pip: i.pip };
    if (!(o.balance > 0) || !(o.riskPct > 0) || !(o.entry > 0) || !(o.stop > 0)) return say('Your size appears here', 'Fill in your account, risk, entry and stop.');
    if (o.riskPct > 100) return say('Risk can\'t be more than 100%', 'Most traders stay near 1%.');
    if (o.entry === o.stop) return say('Entry and stop are the same', 'Set a stop loss at a different price.');
    if (!(o.contract > 0)) return say('How big is one lot?', 'Fill in the units in one lot. Your broker lists it under contract size.');
    if (!rate) return say('One more number', `Add what 1 ${i.quote} is worth in ${s.ccy}.`);
    const r = Calc.positionSize({ ...o, rate: rate.rate }), lots = i.unit === 'lots', n = lots ? r.lots.toFixed(2) : r.lots.toLocaleString('en-US', { maximumFractionDigits: 4 });
    if (!r.lots) return say('Too small to trade safely', `The smallest size, ${i.step} ${i.unit}, would risk ${cash(r.smallest)}. You allowed ${cash(r.money)}. Use a closer stop only if the chart supports it, or skip this trade.`);
    const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, real = r.risk / o.balance * 100, open = riskNow(state.mine).open, tooMuch = open.max && open.used + real > open.max + 1e-9;
    out.innerHTML = `<p class="soft">Position size for a ${r.long ? 'long' : 'short'}</p><p style="font-size:42px;font-weight:600;line-height:1.15;font-stretch:90%" class="win">${n} ${lots ? 'lots' : esc(i.base)}</p><p class="small muted">${lots ? `${r.units.toLocaleString('en-US', { maximumFractionDigits: 2 })} units. ` : ''}Rounded down, so you never risk more than you chose.</p>
      <dl class="facts" style="margin-top:16px">${row('If the stop is hit, you lose', `${cash(r.risk)}, ${r2(real)}%`)}${row('Distance to the stop', `${r.pips ? r1(r.pips) + ' pips' : formatPrice(r.distance)}, ${r2(r.distancePct)}%`)}${r.profit != null ? row('If the target is hit, you make', cash(r.profit)) + row('Risk:reward', '1:' + r2(r.rr)) : ''}${r.pipValue ? row('One pip on one lot', cash(r.pipValue)) : ''}${row('Full size of the position', cash(r.value))}${r.margin ? row('Margin needed', cash(r.margin)) : ''}</dl>
      ${r.wrongTarget ? `<p class="flag mt14">Your target is on the losing side of the entry for a ${r.long ? 'long' : 'short'}.</p>` : ''}${o.riskPct > (rule || RISK_LIMIT_PCT) ? `<p class="flag mt14">${o.riskPct}% is above ${rule ? `your own ${+rule}% rule` : `the ${RISK_LIMIT_PCT}% limit your rank score uses`}.</p>` : ''}${r.margin > o.balance ? '<p class="flag mt14">The margin is more than your account holds, so a broker would refuse this size.</p>' : ''}${tooMuch ? `<p class="flag mt14">With your open positions this makes ${r1(open.used + real)}% at risk. Your limit is ${r1(open.max)}%.</p>` : ''}
      <p class="small muted mt14">Spread, commission and slippage are not included. They make the real loss a little bigger.</p>${state.deskOk ? '<button id="cOpen" class="full mt14">I took this trade: count its risk</button><p id="cMsg" class="err" role="status"></p>' : ''}`;
    if ($('#cOpen')) $('#cOpen').onclick = () => openPosition({ instrument: s.sym.trim().toUpperCase(), direction: r.long ? 'long' : 'short', entry_price: o.entry, stop_loss: o.stop, take_profit: r.profit != null ? o.target : null, position_size: r.lots, size_unit: i.unit, risk_pct: r2(real) }, $('#cOpen'), $('#cMsg'), () => go('rmc'));
  }
  v.querySelectorAll('[data-k]').forEach(e => { e.oninput = () => { s[e.dataset.k] = e.value; calc(); }; });
  calc();
}

async function renderWatchlist(v) {
  v.innerHTML = `<div class="pagehead"><div><h1>Watchlist</h1><p>Write the setup down before you take it.</p></div></div><div class="cols"><div class="stack" id="wlOut"><p class="muted">Loading…</p></div><section class="panel pb"><h2 style="margin-bottom:12px">Add a setup</h2><div class="two"><div class="field"><label for="wlInstrument">Pair</label><input id="wlInstrument" placeholder="EUR/USD" autocapitalize="characters" /></div><div class="field"><label for="wlBias">Direction</label><select id="wlBias"><option value="long">Long</option><option value="short">Short</option></select></div></div><div class="field"><label for="wlSetup">Setup</label><input id="wlSetup" placeholder="Order block retest" /></div><div class="field"><label for="wlTrigger">What are you waiting for?</label><input id="wlTrigger" placeholder="Break of London high, then a retest" /></div><button id="wlAdd" class="btn-gold full">Add to watchlist</button><p id="wlMsg" class="err" role="status"></p></section></div>`;
  const $ = s => v.querySelector(s);
  async function load() {
    const { data, error } = await sb.rpc('my_watchlist', { p_code: state.currentCode });
    const out = $('#wlOut'); if (!out) return;
    if (error) { out.innerHTML = '<p class="muted">Your watchlist didn\'t load. Check your connection and open this page again.</p>'; return; }
    state.watch = data || [];
    const items = state.watch, on = items.filter(i => i.status === 'watching'), off = items.filter(i => i.status !== 'watching');
    const row = i => `<div style="padding:14px 16px"><div style="display:flex;justify-content:space-between;gap:12px"><div><h3 style="font-size:16px">${esc(i.instrument || 'Setup')}${i.bias ? ` <span class="${i.bias === 'long' ? 'up' : 'down'}" style="font-weight:500">${esc(i.bias)}</span>` : ''}</h3>${i.setup ? `<p class="soft">${esc(i.setup)}</p>` : ''}</div>${i.status !== 'watching' ? `<span class="tag ${i.status === 'taken' ? 'ok' : ''}">${i.status === 'taken' ? 'Taken' : 'Skipped'}</span>` : ''}</div>${i.trigger_note ? `<p class="small muted" style="margin-top:4px">Waiting for: ${esc(i.trigger_note)}</p>` : ''}<div style="display:flex;gap:8px;margin-top:10px">${i.status === 'watching' ? `<button data-wl="${esc(i.id)}" data-st="taken">I took it</button><button data-wl="${esc(i.id)}" data-st="skipped">Skip</button>` : `<button class="btn-plain small" style="padding:0;min-height:32px" data-wl="${esc(i.id)}" data-st="watching">Watch again</button>`}</div></div>`;
    out.innerHTML = `<section class="panel"><div class="ph" style="padding-bottom:12px"><h2>Watching</h2><span class="small soft">${on.length}</span></div>${on.length ? `<div class="rows" style="border-top:1px solid var(--line)">${on.map(row).join('')}</div>` : '<p class="muted" style="padding:0 16px 18px">Nothing here. Add the next setup you plan to take.</p>'}</section>${off.length ? `<section class="panel"><div class="ph" style="padding-bottom:12px"><h2>Past setups</h2><span class="small soft">${off.length}</span></div><div class="rows" style="border-top:1px solid var(--line)">${off.map(row).join('')}</div></section>` : ''}`;
    out.querySelectorAll('[data-wl]').forEach(b => { b.onclick = async () => { b.disabled = true; const { error: e } = await sb.rpc('set_watchlist_status', { p_id: b.dataset.wl, p_trader_code: state.currentCode, p_status: b.dataset.st }); if (e) { b.disabled = false; toast('That didn\'t save. Try again.'); return; } load(); }; });
  }
  $('#wlAdd').onclick = async () => {
    const x = i => $(i).value.trim(), msg = $('#wlMsg'), b = $('#wlAdd');
    if (!x('#wlInstrument') && !x('#wlSetup')) { msg.textContent = 'Add a pair or a setup first.'; return; }
    b.disabled = true; msg.textContent = '';
    const { error } = await sb.rpc('add_watchlist', { p_trader_code: state.currentCode, p_instrument: x('#wlInstrument') || null, p_bias: $('#wlBias').value, p_setup: x('#wlSetup') || null, p_trigger_note: x('#wlTrigger') || null });
    b.disabled = false; if (error) { msg.textContent = 'That didn\'t save. Check your connection and try again.'; return; }
    ['#wlInstrument', '#wlSetup', '#wlTrigger'].forEach(i => { $(i).value = ''; }); load();
  };
  load();
}

// ===================== Progress: rank, badges, records, Trader DNA =====================
function renderProgress(v, trades) {
  const sub = state.sub = ['rank', 'growth', 'badges', 'bests', 'dna'].includes(state.sub) ? state.sub : 'rank';
  const s = computeScore(state.mine, state.currentCode), tier = computeTier(state.mine, state.currentCode), badges = computeBadges(state.mine, state.currentCode), got = badges.filter(b => b.unlocked).length;
  const views = {
    rank: () => `<div class="stack"><section class="panel pb"><div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;margin-bottom:18px"><span class="gold">${tierMark(tier.currentIndex, 64, true)}</span><div><h1>${tier.name}</h1><p class="soft">${tier.next ? `${tier.next.name} needs ${tier.next.minTrades} trades and a score of ${tier.next.minScore}.` : 'You hold the top rank.'}</p></div></div><div style="overflow-x:auto"><div class="rankline" style="min-width:600px">${TIERS.map((t, i) => `<div class="rk ${i <= tier.currentIndex ? 'got' : ''} ${i === tier.currentIndex ? 'me' : ''}">${tierMark(i, 40)}${t.name}<br><span class="small muted" style="font-weight:400">${t.minTrades ? t.minTrades + ' trades' : 'Start'}</span></div>`).join('')}</div></div></section>
      <div class="cols even">${card(s.total ? `Your rank score is ${s.score}` : 'Your rank score', 'Profit plays no part in it. You control both halves.', `${meter('Rules followed, 60% of the score', s.discipline, s.discipline + '%')}${meter(`Losses kept at ${RISK_LIMIT_PCT}% or less, 40% of the score`, s.risk, s.risk + '%', s.total && s.risk < 60 ? 'bad' : '')}`)}
      ${card('Next rank', '', tier.next ? `${meter('Trades logged', s.total / tier.next.minTrades * 100, `${s.total} of ${tier.next.minTrades}`)}${meter('Score', s.score / tier.next.minScore * 100, `${s.score} of ${tier.next.minScore}`)}` : '<p class="soft">Nothing above this one.</p>')}</div></div>`,
    badges: () => `<p class="soft" style="margin-bottom:14px">${got} of ${badges.length} unlocked.</p><div class="badges">${badges.map(b => `<div class="bdg ${b.unlocked ? 'on' : ''}"><div class="med">${ICONS[b.mark] ? ic(b.mark) : b.mark}</div><h3>${esc(b.name)}</h3><p>${esc(b.desc)}${b.unlocked ? '' : '<span class="sr"> (locked)</span>'}</p></div>`).join('')}</div>`,
    bests: () => recordsHTML(trades), dna: () => dnaHTML(trades), growth: () => growthHTML(trades)
  };
  v.innerHTML = `<div class="pagehead"><h1>Progress</h1></div>${segBar([['rank', 'Rank'], ['growth', 'Growth'], ['badges', 'Badges'], ['bests', 'Records'], ['dna', 'Trader DNA']], sub, 'pt')}${views[sub]()}`;
  const gt = v.querySelector('#grT'); if (gt) trendLine(gt, Calc.byMonth(trades).map(x => Math.round(scoreOf(x.trades).total)), 'Execution score by month', '');
  v.querySelectorAll('[data-pt]').forEach(b => { b.onclick = () => { state.sub = b.dataset.pt; renderProgress(v, trades); v.querySelector(`[data-pt="${b.dataset.pt}"]`).focus(); }; });
}
// Month by month, so progress shows even when the account is flat
function growthHTML(trades) {
  const m = Calc.byMonth(trades); if (m.length < 2) return `<div class="noshot tall"><h2>Growth needs two months of trades</h2><p>${m.length ? 'You have one so far. Come back next month to compare.' : 'Log your first trade to start.'}</p></div>`;
  const rows = m.map(x => { const s = Calc.stats(x.trades); return { k: x.key, n: x.n, exec: Math.round(scoreOf(x.trades).total), rules: Math.round(s.followed / s.n * 100), jr: Math.round(Calc.mean(x.trades.map(t => Calc.journalCompletion(t).score))), net: x.net, dd: Calc.curve(x.trades).maxDD }; }), a = rows[0], z = rows[rows.length - 1], d = (k, l) => { const c = z[k] - a[k]; return tile(l, z[k] + (k === 'exec' ? '' : '%'), `${c ? `${c > 0 ? 'up' : 'down'} ${Math.abs(c)}` : 'same'} since ${new Date(a.k + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`, c < 0 ? 'flag' : ''); };
  return `<div class="stack"><section class="panel metrics" style="grid-template-columns:repeat(3,1fr)">${d('exec', 'Execution')}${d('rules', 'Followed rules')}${d('jr', 'Journal filled in')}</section>${card('Execution score by month', 'This is the line to grow. The account follows it, slowly.', '<div id="grT"></div>')}${card('Every month', '', `<div class="scrollx"><table class="st"><thead><tr>${['Month', 'Trades', 'Execution', 'Followed rules', 'Journal', 'Max drawdown', 'Account'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.slice().reverse().map(x => `<tr class="${x.n < Calc.MIN_PATTERN ? 'few' : ''}"><th scope="row">${monthName(x.k)}</th><td>${x.n}</td><td><b>${x.exec}</b></td><td>${x.rules}%</td><td>${x.jr}%</td><td>${x.dd > .004 ? '\u2212' + r1(x.dd) + '%' : '0%'}</td><td class="${wl(x.net)}">${pct(x.net)}</td></tr>`).join('')}</tbody></table></div><p class="small muted mt6">${DIM}</p>`)}</div>`;
}
function recordsHTML(trades) {
  if (!trades.length) return empty('No records yet', 'Your first trade sets them all.', true);
  const by = [...trades].sort((a, b) => pnlOf(b) - pnlOf(a)), best = by[0], worst = by[by.length - 1], weeks = {};
  trades.forEach(t => { const d = new Date(t.trade_date + 'T00:00:00'); d.setDate(d.getDate() - d.getDay()); const k = localISODate(d); (weeks[k] = weeks[k] || []).push(pnlOf(t)); });
  const wk = Object.entries(weeks).map(([k, l]) => [k, Calc.compound(l)]).sort((a, b) => b[1] - a[1])[0];
  let run = 0, top = 0; [...trades].sort(byTime).forEach(t => { run = t.emotional ? 0 : run + 1; top = Math.max(top, run); });
  const q = Math.round(trades.reduce((a, t) => a + Calc.execution(t).total, 0) / trades.length), st = Calc.streaks(trades);
  const rec = [['Longest run by your rules', plural(top, 'trade'), 'The record worth chasing'], ['Average grade', `${gradeOf(q)}, ${q} out of 100`, 'Across every trade'], ['Best week', pct(wk[1]), 'Week of ' + niceDate(wk[0], { day: 'numeric', month: 'short' })], ['Biggest win', pnlOf(best) > 0 ? pct(pnlOf(best)) : '\u2013', pnlOf(best) > 0 ? `${esc(best.instrument || 'Trade')}, ${niceDate(best.trade_date)}` : 'No wins yet'], ['Biggest loss', pnlOf(worst) < 0 ? pct(pnlOf(worst)) : '\u2013', pnlOf(worst) < 0 ? `${esc(worst.instrument || 'Trade')}, ${niceDate(worst.trade_date)}` : 'No losses yet'], ['Longest win streak', plural(st.longestWin, 'trade'), 'Nice, but not the goal']];
  return `<section class="panel"><div class="rows">${rec.map(([l, x, n]) => `<div style="display:flex;justify-content:space-between;gap:16px;align-items:baseline;padding:14px 16px"><div><h3 style="font-size:15px">${l}</h3><p class="small muted">${n}</p></div><b class="num" style="font-size:22px;text-align:right">${x}</b></div>`).join('')}</div></section>`;
}
function dnaHTML(trades) {
  if (trades.length < 5) return empty('Trader DNA unlocks at 5 trades', `You have logged ${trades.length}.`, true);
  const n = trades.length, rate = (l, f) => Math.round(l.filter(f).length / l.length * 100), win = rate(trades, t => t.result === 'win'), disc = rate(trades, t => !t.emotional), q = Math.round(trades.reduce((a, t) => a + Calc.execution(t).total, 0) / n);
  const best = key => { const g = {}; trades.forEach(t => { const k = key(t); if (k) (g[k] = g[k] || []).push(t); }); return Object.entries(g).filter(([, l]) => l.length >= 3).map(([k, l]) => ({ k, w: rate(l, t => t.result === 'win'), c: l.length })).sort((a, b) => b.w - a.w)[0]; };
  const bi = best(t => (t.instrument || '').toUpperCase()), bs = best(sessionOfTrade), vc = {}; trades.forEach(t => (t.rule_violations || []).forEach(x => { vc[x] = (vc[x] || 0) + 1; })); const tv = Object.entries(vc).sort((a, b) => b[1] - a[1])[0];
  const [name, text, icon] = disc >= 80 && win >= 55 ? ['The disciplined sniper', 'You wait, you strike, you follow your rules. Precision over frequency.', 'target'] : disc >= 80 ? ['The process master', 'Your discipline is strong. Give the results time to follow it.', 'shield'] : win >= 60 && disc < 60 ? ['The gifted gambler', 'You win often, but your discipline lags. Picture the same results with control.', 'branch'] : n >= 40 && q >= 70 ? ['The grinder', 'High volume, solid execution. You show up and put in the reps.', 'peak'] : win < 45 && disc >= 65 ? ['The student', 'Disciplined, and still finding your edge. That order is the right one.', 'mine'] : ['The developing trader', 'Your style is still forming. Keep logging and it will sharpen.', 'progress'];
  return `<div class="cols even"><section class="panel pb"><div class="bdg on" style="background:none;padding:0"><div class="med" style="width:72px;height:72px">${ic(icon)}</div></div><h1>${name}</h1><p class="soft" style="margin:6px 0 20px;max-width:44ch">${text}</p>${meter('Discipline', disc, disc + '%')}${meter('Average grade', q, q)}${meter('Win rate', win, win + '%', win < 50 ? 'low' : '')}</section>
  <section class="panel pb"><h2 style="margin-bottom:8px">What defines you</h2><dl class="says" style="margin:0"><dt>Your strongest pair</dt><dd>${bi ? `${esc(bi.k)}, ${bi.w}% won over ${bi.c} trades` : 'Log 3 trades on one pair to find it'}</dd><dt>Your best session</dt><dd>${bs ? `${bs.k}, ${bs.w}% won over ${bs.c} trades` : 'Add times to your trades to find it'}</dd><dt>The rule that catches you</dt><dd class="${tv ? 'flag' : ''}">${tv ? `${esc(tv[0])}, broken ${tv[1] === 1 ? 'once' : tv[1] + ' times'}` : 'None so far. Clean discipline.'}</dd></dl><p class="small muted">This changes with every trade you log.</p></section></div>`;
}

// ===================== Leaderboard =====================
function renderLeaderboard(v) {
  const key = ['score', 'discipline', 'risk'].includes(state.sortBy) ? state.sortBy : 'score';
  if (!state.class) { v.innerHTML = '<div class="pagehead"><h1>Leaderboard</h1></div><div class="noshot tall"><h2>The leaderboard didn\'t load</h2><p>Check your connection and try again.</p><button id="lbRetry">Try again</button></div>'; v.querySelector('#lbRetry').onclick = async () => { await refreshClass(); if (state.tab === 'board') renderLeaderboard(v); }; return; }
  const rows = state.class.board.map(r => { const s = Calc.rankFromCounts(r); return { me: r.me, nick: r.nickname || 'Trader', ...s, tier: tierOf(s) }; });
  const ranked = rows.filter(r => r.total >= MIN_RANKED_TRADES).sort((a, b) => b[key] - a[key] || b.total - a.total), rest = rows.filter(r => r.total < MIN_RANKED_TRADES);
  const row = (r, i) => `<div class="lb ${i === 0 ? 'top1' : ''} ${r.me ? 'me' : ''}"><span class="pos num">${i == null ? '' : i + 1}</span><span class="${i == null ? 'muted' : 'gold'}" title="${r.tier.name}">${tierMark(r.tier.currentIndex, 32)}</span><div style="min-width:0"><b>${esc(r.nick)}</b>${r.me ? ' <span class="gold">you</span>' : ''}<div class="small muted">${r.tier.name}, ${plural(r.total, 'trade')}</div></div>${i == null ? `<span class="small muted" style="grid-column:4 / -1;white-space:nowrap;text-align:right">${MIN_RANKED_TRADES - r.total} more to rank</span>` : `<div class="x num">${r.discipline}%<small>discipline</small></div><div class="x num">${r.risk}%<small>risk control</small></div><div class="x num">${r.total}<small>trades</small></div><span class="sc">${r[key]}${key === 'score' ? '' : '%'}</span>`}</div>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Leaderboard</h1><p>Ranked by discipline and risk control, never by profit. Trade details stay private.</p></div></div>${segBar([['score', 'Overall'], ['discipline', 'Discipline'], ['risk', 'Risk control']], key, 'lb')}${ranked.length ? `<section class="panel"><div class="rows">${ranked.map(row).join('')}</div></section>` : empty('No one is ranked yet', `Log ${MIN_RANKED_TRADES} trades to take the first spot.`, true)}${rest.length ? `<h2 style="margin:24px 0 10px">Not ranked yet</h2><section class="panel"><div class="rows">${rest.map(r => row(r, null)).join('')}</div></section>` : ''}`;
  v.querySelectorAll('[data-lb]').forEach(b => { b.onclick = () => { state.sortBy = b.dataset.lb; renderLeaderboard(v); v.querySelector(`[data-lb="${b.dataset.lb}"]`).focus(); }; });
}

// ===================== Market =====================
const SESSIONS = [['Sydney', 21, 6], ['Tokyo', 0, 9], ['London', 7, 16], ['New York', 12, 21]];
function renderMarket(v) {
  v.innerHTML = `<div class="pagehead"><div><h1>Market overview</h1><p>Context, not a signal. Your own rules decide the trade.</p></div></div><div class="stack"><section class="panel pb" id="mSess"></section><div class="cols even"><div class="stack"><section class="panel" id="mPx"></section><section class="panel pb" id="mMove"></section><section class="panel" id="mFeed"></section></div><div class="stack"><section class="panel pb" id="mMood"></section><section class="panel pb" id="mClass"></section></div></div></div>`;
  paintMarket();
}
function paintStrip() {
  const el = document.getElementById('strip'); if (!el) return;
  const at = el.scrollLeft, hhmm = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const coins = prefs.symbols.map(id => (_cryptoPrices || []).find(c => c.id === id)).filter(Boolean);
  const src = _pxState === 'ok' ? `CoinGecko, ${hhmm(new Date(_pxAt))}` : _pxState === 'stale' ? `CoinGecko not answering, prices from ${hhmm(new Date(_pxAt))}` : _pxState === 'down' ? 'CoinGecko not answering, no prices' : 'Loading prices';
  el.innerHTML = getMarketStatus().map(m => `<span class="${m.open ? 'on' : ''}"><i class="dot"></i>${m.name} ${m.open ? 'open' : 'closed'}</span>`).join('') + coins.map(c => `<button data-sym="${c.symbol}" title="Open the ${c.symbol} chart">${c.symbol} <b>$${formatPrice(c.price)}</b>${c.change != null ? ` <span class="${wl(c.change)}">${pct(r1(c.change))}</span>` : ''}</button>`).join('') + `<span class="sp"><i class="dot ${_pxState === 'ok' ? 'live' : 'bad'}"></i>${src}</span><span>${hhmm(new Date())} your time</span>`;
  el.scrollLeft = at;
  el.querySelectorAll('[data-sym]').forEach(b => { b.onclick = () => { state.tv = `BINANCE:${b.dataset.sym}USDT`; go('tv'); }; });
}
function renderMarketViews() { paintStrip(); if (state.tab === 'market' && document.getElementById('mSess')) paintMarket(); }
function paintMarket() {
  const $ = id => document.getElementById(id), now = new Date(), off = -now.getTimezoneOffset() / 60, here = (now.getHours() + now.getMinutes() / 60) / 24 * 100, open = Object.fromEntries(getSessionStatus().map(s => [s.name, s.open])), next = getNextSessionEvent();
  const clock = h => { const d = ((h + off) % 24 + 24) % 24, hh = Math.floor(d), mm = Math.round((d - hh) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };
  const closed = !getMarketStatus()[0].open;
  $('mSess').innerHTML = `<h2>Forex sessions on your clock</h2><p class="small soft">${closed ? 'The forex market is closed right now.' : next ? `${next.name} ${next.kind} in ${next.hours ? next.hours + ' h ' : ''}${next.minutes} min.` : ''}</p><div class="sess">${SESSIONS.map(([n, o, c]) => { const s = ((o + off) % 24 + 24) % 24, e = ((c + off) % 24 + 24) % 24, seg = (a, b) => `<i style="left:${a / 24 * 100}%;width:${(b - a) / 24 * 100}%"></i>`; return `<div class="row ${open[n] ? 'open' : ''}"><span>${n}</span><div class="trk" title="${clock(o)} to ${clock(c)}">${e > s ? seg(s, e) : seg(s, 24) + (e ? seg(0, e) : '')}</div></div>`; }).join('')}<div style="position:absolute;left:84px;right:0;top:0;bottom:0;pointer-events:none"><div class="nowl ${here > 80 ? 'r' : ''}" style="left:${here}%"><b>${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</b></div></div></div><p class="small muted" style="margin-top:10px">${SESSIONS.map(([n, o, c]) => `${n} ${clock(o)} to ${clock(c)}`).join(', ')}</p>`;
  $('mPx').innerHTML = `<div class="ph"><h2>Crypto prices</h2><span class="small muted">24 hours, CoinGecko${_pxState === 'stale' ? ', not updating' : ''}</span></div>${_cryptoPrices && _cryptoPrices.length ? `<div class="rows" style="padding:8px 0 6px">${_cryptoPrices.map(c => `<div class="pr"><b>${c.symbol}</b><span class="num">$${formatPrice(c.price)}</span><span class="num ${wl(c.change || 0)}">${c.change == null ? '\u2013' : pct(c.change)}</span></div>`).join('')}</div>` : '<p class="muted" style="padding:8px 16px 16px">Prices are not available right now. They refresh every 30 seconds.</p>'}`;
  const p = _marketPulse, mv = l => (l || []).map(c => `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${esc(c.symbol)}</span><span class="num ${wl(c.change)}">${pct(r1(c.change))}</span></div>`).join('');
  $('mMove').innerHTML = `<h2>Movers today</h2>${p.gainers && p.gainers.length ? `<div class="two" style="gap:24px;margin-top:8px"><div><p class="small muted">Rising</p>${mv(p.gainers)}</div><div><p class="small muted">Falling</p>${mv(p.losers)}</div></div>` : '<p class="muted" style="margin-top:6px">Not available right now.</p>'}${p.trending && p.trending.length ? `<p class="small muted" style="margin-top:12px">Most searched</p><p>${p.trending.map(t => esc(t.symbol)).join(', ')}</p>` : ''}${p.global ? `<dl class="facts" style="margin-top:12px"><div><dt>Total crypto value</dt><dd>${formatMarketCap(p.global.marketCap)}${p.global.marketCapChange != null ? ` <span class="num ${wl(p.global.marketCapChange)}">${pct(r1(p.global.marketCapChange))}</span>` : ''}</dd></div><div><dt>Bitcoin's share</dt><dd>${p.global.btcDominance ? r1(p.global.btcDominance) + '%' : '\u2013'}</dd></div></dl>` : ''}`;
  const maj = (_cryptoPrices || []).filter(c => c.symbol === 'BTC' || c.symbol === 'ETH'), avg = maj.length ? maj.reduce((a, c) => a + (c.change || 0), 0) / maj.length : null, vol = _cryptoPrices && _cryptoPrices.length ? _cryptoPrices.reduce((a, c) => a + Math.abs(c.change || 0), 0) / _cryptoPrices.length : null;
  $('mMood').innerHTML = `<h2>Market mood</h2>${_fearGreed ? `<div class="fg"><i style="left:${_fearGreed.value}%"></i></div><p><b>${_fearGreed.value} out of 100</b>, ${esc(_fearGreed.label.toLowerCase())}</p>` : '<p class="muted" style="margin-top:6px">The fear and greed index is not available right now.</p>'}${avg != null ? `<dl class="facts" style="margin-top:12px"><div><dt>BTC and ETH, 24 hours</dt><dd>${avg >= 1.5 ? 'Rising' : avg <= -1.5 ? 'Falling' : 'Flat'}, ${pct(r1(avg))}</dd></div><div><dt>How much coins are moving</dt><dd>${vol >= 4 ? 'A lot' : vol >= 1.5 ? 'Normal' : 'Little'}, ${r1(vol)}% on average</dd></div></dl>` : ''}`;
  const k = state.class, lead = k && k.board.map(r => ({ nick: r.nickname, ...Calc.rankFromCounts(r) })).filter(r => r.total >= MIN_RANKED_TRADES).sort((a, b) => b.score - a.score || b.total - a.total)[0];
  $('mClass').innerHTML = `<h2>CR8 traders today</h2>${k ? `<dl class="facts" style="margin-top:6px">${[['Trades logged', k.today.trades], ['Followed the rules', k.today.trades ? Math.round(k.today.clean / k.today.trades * 100) + '%' : '\u2013'], ['Most traded', k.top ? esc(k.top.name) : '\u2013'], ['Top score', lead ? `${esc(lead.nick)}, ${lead.score}` : '\u2013'], ['Combined capital', k.capital.total > 0 ? '$' + Math.round(k.capital.total).toLocaleString() : '\u2013'], ['Traders who added theirs', k.capital.traders]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>` : '<p class="muted" style="margin-top:6px">Not available right now.</p>'}`;
  const feed = k ? k.feed : [];
  $('mFeed').innerHTML = `<div class="ph"><h2>Latest from the class</h2></div><p class="small muted padx">Names stay private.</p><div class="rows" style="padding:8px 0 6px">${feed.length ? feed.map(t => `<div style="display:flex;gap:12px;align-items:center;padding:9px 16px"><i class="cd ${t.result === 'win' ? 'w' : 'l'}" style="height:18px;grid-row:auto"></i><span>A ${t.result === 'win' ? 'win' : 'loss'} on <b>${esc(t.instrument || 'a trade')}</b></span></div>`).join('') : '<p class="muted" style="padding:4px 16px 12px">No trades to show.</p>'}</div>`;
}
function startLive() {
  paintStrip();
  if (_marketInterval) return;                       // timers already running
  _marketInterval = setInterval(renderMarketViews, 30000);
  fetchCryptoPrices(); _cryptoInterval = setInterval(fetchCryptoPrices, 30000);
  fetchFearGreed(); _fearGreedInterval = setInterval(fetchFearGreed, 3600000);
  fetchMarketPulse(); _marketPulseInterval = setInterval(fetchMarketPulse, 90000);
  _classInterval = setInterval(refreshClass, 60000);
}

// ===================== Profile =====================
async function renderProfile(v, trades) {
  v.innerHTML = `<div class="pagehead"><h1>${esc(state.currentNick)}</h1></div><p class="muted">Loading…</p>`;
  const { data: me } = await sb.rpc('trader_login', { p_code: state.currentCode });
  if (state.tab !== 'profile' || !v.isConnected) return;
  const cap = me && me.starting_capital != null ? Number(me.starting_capital) : 0, joined = me && me.created_at ? new Date(me.created_at) : null;
  const days = [...new Set(trades.map(t => t.trade_date))].sort(); let gap = 0;
  days.forEach((d, i) => { const n = days[i + 1] || localISODate(); gap = Math.max(gap, Math.round((new Date(n) - new Date(d)) / 864e5)); });
  state.capital = cap; const net = equityOf(trades).net, money = cap * net / 100;
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(state.currentNick)}</h1><p>${computeTier(state.mine, state.currentCode).name}</p></div></div><div class="cols even"><section class="panel pb"><h2>Your account</h2><dl class="facts" style="margin-top:6px">${[['Joined', joined ? joined.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '\u2013'], ['Trades logged', trades.length], ['Days traded', days.length], ['Longest break', plural(gap, 'day')], ['Trader code', esc(state.currentCode)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="small muted" style="margin-top:10px">Your code is your password. Don't share it or show it on a screenshot.</p><button style="margin-top:16px" id="pfOut">${ic('out', 's')}Log out</button></section>
  <div class="stack"><section class="panel pb"><h2>Starting balance</h2><p class="small soft" style="margin:2px 0 14px">What the account held before the first trade you logged here. It turns your % results into dollars, and adds to CR8's combined total.</p><label for="capitalInput">Starting balance ($)</label><div class="inrow"><input type="number" id="capitalInput" min="0" step="1" value="${cap || ''}" placeholder="1000" /><button id="saveCapitalBtn" class="btn-gold">Save</button></div><p id="capitalMsg" class="err" role="status"></p>${cap > 0 ? `<p style="margin-top:14px" class="soft">Net result so far, before deposits and withdrawals</p><p class="num ${wl(money)}" style="font-size:30px;font-weight:600;line-height:1.2">${money < 0 ? '\u2212' : '+'}$${Math.abs(money).toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>` : ''}</section><section class="panel pb"><h2 style="margin-bottom:6px">Contact CR8</h2>${CONTACTS}</section></div></div>${RISK_LINE}`;
  document.getElementById('pfOut').onclick = logOut;
  document.getElementById('saveCapitalBtn').onclick = async () => {
    const x = parseFloat(document.getElementById('capitalInput').value), msg = document.getElementById('capitalMsg');
    if (isNaN(x) || x < 0) { msg.textContent = 'Enter an amount of 0 or more.'; return; }
    const { error } = await sb.rpc('set_trader_capital', { p_trader_code: state.currentCode, p_capital: x });
    if (error) { msg.textContent = 'That didn\'t save. Check your connection and try again.'; return; }
    toast('Starting balance saved'); renderProfile(v, trades);
  };
}

function showTierUpCelebration(tier) {
  playRankUpFanfare();
  openDialog(`<div class="db" style="text-align:center;padding:40px 28px 28px"><div class="gold" style="display:grid;place-items:center">${tierMark(tier.currentIndex, 96, true)}</div><h1 style="margin-top:18px">You're now ${tier.name}</h1><p class="soft" style="margin:8px auto 22px;max-width:34ch">You earned it with discipline and controlled risk, not with luck.</p><button class="btn-gold btn-cut" data-close style="min-width:160px">Keep going</button></div>`, { width: 420 });
}

// ===================== Challenges =====================
const minus = s => String(s).replace(/-(?=\d)/g, '\u2212');
const monthName = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const shiftMonth = (m, n) => { const d = new Date(m + '-01T00:00:00'); d.setMonth(d.getMonth() + n); return localISODate(d).slice(0, 7); };
const myPlans = () => Object.fromEntries([...new Set([...Object.keys(state.plans), ...Object.keys(planPatch)])].map(d => [d, readDay(d)]));
function renderChallenges(v) {
  const now = localISODate().slice(0, 7), m = state.cm = state.cm || now, c = Calc.challenges(state.mine, myPlans(), state.watch, m), got = c.filter(x => x.done).length, first = state.mine.length ? [...state.mine].sort(byTime)[0].trade_date.slice(0, 7) : now;
  const icon = { plan: 'brief', review: 'note', clean: 'link', stop: 'shield', full: 'mine', watch: 'watch', calm: 'moon' }, open = { plan: 'brief', review: 'brief', clean: 'mine', stop: 'mine', full: 'mine', watch: 'watch', calm: 'mine' };
  v.innerHTML = `<div class="pagehead"><div><h1>Challenges</h1><p>Seven habits to build each month. They fill in by themselves from your journal. None of them rewards profit or trading more often.</p></div><div class="calnav"><button id="cmB" aria-label="Previous month" ${m <= first ? 'disabled' : ''}>${ic('left', 's')}</button><button id="cmN" aria-label="Next month" ${m >= now ? 'disabled' : ''}>${ic('right', 's')}</button></div></div>
    <section class="panel"><div class="ph"><h2>${monthName(m)}</h2><span class="small soft">${got} of ${c.length} done</span></div><div class="rows mt6">${c.map(x => `<div class="chal ${x.done ? 'done' : ''}"><span class="${x.done ? 'gold' : 'muted'}">${ic(icon[x.key])}</span><div><div class="between"><b>${x.name}</b><span class="num small ${x.done ? 'gold' : 'soft'}">${x.done ? 'Done' : `${x.have} of ${x.goal}`}</span></div><p class="small muted">${x.text}</p><div class="bar mt6"><i data-w="${x.have / x.goal * 100}"></i></div></div>${m === now && !x.done ? `<button class="btn-plain small" data-go="${open[x.key]}" aria-label="Open ${PAGE_NAME[open[x.key]]}">Open</button>` : ''}</div>`).join('')}</div></section>${RISK_LINE}`;
  paintBars(v); [['#cmB', -1], ['#cmN', 1]].forEach(([i, n]) => { v.querySelector(i).onclick = () => { state.cm = shiftMonth(m, n); renderChallenges(v); }; });
}

// ===================== Monthly report =====================
function renderReport(v) {
  const now = localISODate().slice(0, 7), months = [...new Set(state.mine.map(t => t.trade_date.slice(0, 7)))].sort().reverse();
  if (!months.length) { v.innerHTML = `<div class="pagehead"><h1>Monthly report</h1></div>${empty('Your first report starts with one trade', 'Each month gets its own page, with what went well and what to fix.', true)}`; return; }
  const m = state.rm = months.includes(state.rm) ? state.rm : months.includes(now) ? now : months[0], list = state.mine.filter(t => t.trade_date.startsWith(m)).sort(byTime), prev = state.mine.filter(t => t.trade_date.startsWith(shiftMonth(m, -1)));
  const s = Calc.stats(list), c = Calc.curve(list), r = Calc.rStats(list), sc = scoreOf(list), old = prev.length >= 3 ? { s: Calc.stats(prev), c: Calc.curve(prev), sc: scoreOf(prev) } : null, rules = Math.round(s.followed / s.n * 100), by = [...list].sort((a, b) => pnlOf(b) - pnlOf(a)), days = Calc.byDay(list), good = Calc.strengths(list), fix = Calc.talkingPoints(list).slice(0, 3), ch = Calc.challenges(state.mine, myPlans(), state.watch, m), plans = Object.entries(myPlans()).filter(([d]) => d.startsWith(m)).map(x => x[1]), lessons = list.filter(t => t.story_lesson).slice(-8).reverse();
  const vs = (a, b, u) => old ? (Math.abs(a - b) < .05 ? 'same as last month' : `${u === '%' ? pct(r1(b)) : Math.round(b)} last month`) : '', pick = t => `<button class="tl" data-trade="${esc(t.id)}"><i class="cd ${pnlOf(t) > 0 ? 'w' : 'l'}"></i><span class="a">${esc(t.instrument || 'Trade')}</span><span class="b num ${wl(pnlOf(t))}">${pct(pnlOf(t))}</span><span class="c">${niceDate(t.trade_date, { day: 'numeric', month: 'short' })}${t.story_lesson ? `: ${esc(t.story_lesson)}` : ''}</span><span class="e">${gradeTag(t)}</span></button>`;
  v.innerHTML = `<div class="printhead"><img src="cr8-logo.png" alt="CR8 Trading" /></div><div class="pagehead"><div><h1>${monthName(m)}</h1><p>${esc(state.currentNick)}'s trading report${m === now ? ', so far' : ''}</p></div><div class="picks noprint"><label class="sr" for="rpM">Month</label><select id="rpM">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthName(x)}</option>`).join('')}</select><button id="rpPrint">${ic('save', 's')}Save as PDF</button></div></div>
    <div class="stack report"><section class="panel metrics">${tile('Account change', pct(c.net), vs(c.net, old && old.c.net, '%') || 'compounded', wl(c.net))}${tile('Execution score', `${Math.round(sc.total)} <span class="grade ${gradeOf(Math.round(sc.total))}">${gradeOf(Math.round(sc.total))}</span>`, vs(sc.total, old && old.sc.total) || 'how you traded')}${tile('Followed rules', rules + '%', `${s.followed} of ${plural(s.n, 'trade')}`)}${tile('Win rate', r1(s.winRate) + '%', `${plural(s.wins, 'win')}, ${s.losses} ${s.losses === 1 ? 'loss' : 'losses'}`)}${tile('Average R', r.n ? rText(r.avg) : '\u2013', r.n ? `from ${plural(r.n, 'trade')}` : 'needs prices', r.n ? wl(r.avg) : '')}${tile('Max drawdown', c.maxDD > .004 ? '\u2212' + r1(c.maxDD) + '%' : '0%', vs(-c.maxDD, old && -old.c.maxDD, '%') || 'deepest drop')}</section>
    <section class="panel pb"><h2>The month in candles</h2><div class="eq" id="rpEq"></div>${CANDLE_KEY}</section>
    <div class="cols even">${card('What went well', '', good.length ? `<ul class="todo">${good.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">Nothing stands out yet. Log every trade, and this fills in.</p>')}${card('What to fix', '', fix.length ? `<ol class="todo">${fix.map(x => `<li><b>${esc(x.title)}</b><br><span class="soft">${esc(minus(x.why))}</span><br><span class="small muted">Ask yourself: ${esc(x.ask)}</span></li>`).join('')}</ol>` : '<p class="muted">Nothing found in what you recorded.</p>')}</div>
    <div class="cols even"><section class="panel"><div class="ph"><h2>Best and worst trade</h2></div><div class="rows mt6">${by.length > 1 ? pick(by[0]) + pick(by[by.length - 1]) : pick(by[0])}</div></section>${card('Habits', '', `<dl class="facts">${factList([['Days traded', String(days.length)], ['Days with a plan', String(plans.filter(p => p.bias && p.maxLoss > 0).length), 1], ['Days reviewed', String(plans.filter(p => String(p.review).trim()).length), 1], ['Challenges done', `${ch.filter(x => x.done).length} of ${ch.length}`], ['Trades with a screenshot', `${list.filter(t => t.screenshot_url).length} of ${s.n}`], ['Reviewed by your mentor', `${list.filter(t => t.reviewed).length} of ${s.n}`]])}</dl>`)}</div>
    ${card('By setup', '', statTable('Setup', grouped(list, t => (t.strategy || 'Not recorded').trim())))}
    ${card('Execution, part by part', '', Object.keys(Calc.WEIGHTS).filter(k => sc.parts[k] != null).map(k => meter(PART[k][0], Math.round(sc.parts[k]), `${Math.round(sc.parts[k])}${old && old.sc.parts[k] != null ? ` <span class="small muted">was ${Math.round(old.sc.parts[k])}</span>` : ''}`, sc.parts[k] < 55 ? 'bad' : sc.parts[k] < 70 ? 'low' : '')).join(''))}
    ${lessons.length ? card('Lessons you wrote', '', `<ul class="todo">${lessons.map(t => `<li>${esc(t.story_lesson)} <span class="small muted">${niceDate(t.trade_date, { day: 'numeric', month: 'short' })}</span></li>`).join('')}</ul>`) : ''}</div>${RISK_LINE}`;
  equityCandles(v.querySelector('#rpEq'), list, { height: 240 }); bindRows(v, list);
  v.querySelector('#rpM').onchange = e => { state.rm = e.target.value; renderReport(v); }; v.querySelector('#rpPrint').onclick = () => { const t = document.title; document.title = `CR8 report ${m} ${state.currentNick}`; print(); document.title = t; };
}

// ===================== Prop firm tracker. The rules typed here stay on this device. =====================
const propList = () => (prefs.props && prefs.props[state.myId]) || [];
function saveProps(l) { prefs.props = { ...prefs.props, [state.myId]: l }; savePrefs(); }
function renderProp(v) {
  const today = localISODate(), list = propList(), accs = accounts();
  const view = p => {
    const t = state.mine.filter(x => p.account ? x.account === p.account : true), c = Calc.propCheck(t, { ...p, today }), run = c.status === 'running', lab = { passed: 'Target reached', failed: c.why === 'daily' ? 'Daily limit broken' : 'Maximum loss broken', running: 'In progress' }[c.status];
    const g = (l, used, max, note, good) => max > 0 ? `<div class="gz ${good ? '' : used >= max - 1e-9 ? 'over' : used >= max * .8 ? 'near' : ''}"><div class="between"><span>${l}</span><b class="num">${r1(used)}% <small>of ${r1(+max)}%</small></b></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, used / max * 100))}%"></i></div><p class="small muted">${note}</p></div>` : '';
    return `<section class="panel pb"><div class="between"><div><h2>${esc(p.name)}</h2><p class="small muted">${p.account ? `Trades on "${esc(p.account)}"` : 'All your trades'} since ${niceDate(p.start)}: ${c.n}</p></div><span class="tag ${c.status === 'passed' ? 'ok' : c.status === 'failed' ? 'bad' : ''}">${lab}</span></div>${c.status === 'failed' ? `<p class="flag mt14">${c.why === 'daily' ? `Lost ${r1(c.worstDay)}% on ${niceDate(c.t.trade_date)}.` : `Fell ${r1(c.worstDrop)}% ${p.trailing ? 'below the high' : 'below the start'} on ${niceDate(c.t.trade_date)}.`}</p>` : ''}<div class="gauges">${g('Profit target', Math.max(0, c.gain), p.target, c.status === 'passed' ? 'Reached' : run ? `${r1(c.toTarget)}% to go. Now at ${pct(r1(c.gain))}.` : `Stopped at ${pct(r1(c.gain))}`, true)}${g('Lost today', c.usedToday, p.daily, run ? `${r1(c.leftToday)}% left today` : `Worst day ${r1(c.worstDay)}%`)}${g(p.trailing ? 'Below the high' : 'Below the start', c.usedTotal, p.total, run ? `${r1(c.leftTotal)}% left` : `Deepest ${r1(c.worstDrop)}%`)}${p.minDays > 0 ? `<div class="gz"><div class="between"><span>Trading days</span><b class="num">${c.days} <small>of ${p.minDays}</small></b></div><p class="small muted" style="margin-top:10px">${c.daysLeft ? `${plural(c.daysLeft, 'day')} to go` : 'Enough days'}</p></div>` : ''}</div><div class="acts mt14">${run ? `<button data-odds="${p.id}">See my odds</button>` : ''}<button class="btn-plain small" data-delp="${p.id}">Remove</button></div></section>`;
  };
  const f = (id, l, ph, x) => `<div class="field"><label for="${id}">${l}</label><input id="${id}" placeholder="${ph}" autocomplete="off" ${x || 'inputmode="decimal"'} /></div>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Prop firm tracker</h1><p>Checks the trades you logged against your firm's rules.</p></div></div><div class="cols"><div class="stack">${list.length ? list.map(view).join('') : '<div class="noshot tall"><h2>No evaluation yet</h2><p>Add your challenge or funded account, and its rules, to see how much room you have left.</p></div>'}<p class="small muted">Only closed trades you logged count. Your firm also counts open trades, fees and swaps, and its own numbers always decide.</p></div>
    <section class="panel pb"><h2 class="mb12">Add an evaluation</h2>${f('ppN', 'Name', 'FTMO step 1', '')}<div class="field"><label for="ppA">Trades to count</label><select id="ppA"><option value="">All my trades</option>${accs.map(a => `<option>${esc(a)}</option>`).join('')}</select></div><div class="field"><label for="ppS">Start date</label><input type="date" id="ppS" value="${today}" max="${today}" /></div><div class="two">${f('ppT', 'Profit target (%)', 'from your firm')}${f('ppD', 'Daily loss limit (%)', 'from your firm')}${f('ppM', 'Maximum loss (%)', 'from your firm')}${f('ppX', 'Minimum trading days', 'if any')}</div><div class="field"><label for="ppR">Maximum loss is counted from</label><select id="ppR"><option value="">The starting balance</option><option value="1">The highest balance (trailing)</option></select></div><p id="ppMsg" class="err" role="status"></p><button id="ppGo" class="btn-gold full">Add</button><p class="small muted mt6">Copy the numbers from your firm's own page, because rules differ and change. They are saved on this device only.</p></section></div>${RISK_LINE}`;
  const $ = q => v.querySelector(q);
  $('#ppGo').onclick = () => { const x = i => $(i).value.trim(), n = i => x(i) ? numOf(x(i)) : 0, o = { id: crypto.randomUUID(), name: x('#ppN'), account: $('#ppA').value, start: $('#ppS').value, target: n('#ppT'), daily: n('#ppD'), total: n('#ppM'), minDays: n('#ppX'), trailing: !!$('#ppR').value }, msg = $('#ppMsg'); if (!o.name) { msg.textContent = 'Give it a name.'; return; } if (!o.start) { msg.textContent = 'Add the start date.'; return; } if ([o.target, o.daily, o.total, o.minDays].some(k => k == null || k < 0 || k > 1000)) { msg.textContent = 'Use plain numbers, like 10.'; return; } if (!o.target && !o.daily && !o.total) { msg.textContent = 'Add at least one rule.'; return; } saveProps([...list, o]); toast('Evaluation added'); renderProp(v); };
  v.querySelectorAll('[data-delp]').forEach(b => { b.onclick = () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Remove this tracker?'; b.classList.add('flag'); return; } saveProps(list.filter(p => p.id !== b.dataset.delp)); renderProp(v); }; });
  v.querySelectorAll('[data-odds]').forEach(b => { b.onclick = () => { const p = list.find(x => x.id === b.dataset.odds), c = Calc.propCheck(state.mine.filter(x => p.account ? x.account === p.account : true), { ...p, today }); state.sim = { ...simStart(), target: c.toTarget ? String(r1(c.toTarget)) : '', daily: String(p.daily || ''), total: c.leftTotal != null ? String(r1(c.leftTotal)) : '', trailing: p.trailing ? '1' : '' }; go('sim'); }; });
}

// ===================== Risk simulator =====================
function simStart() { const r = Calc.rStats(state.mine), s = Calc.stats(state.mine); return { src: r.n >= 20 ? 'mine' : 'own', win: r.n >= 5 ? String(Math.round(s.winRate)) : '50', avgWin: r.avgWin ? String(r2(r.avgWin)) : '2', avgLoss: r.avgLoss ? String(r2(-r.avgLoss)) : '1', risk: String((state.rules || {}).risk_per_trade || 1), trades: '100', perDay: '2', target: '', daily: '', total: '', trailing: '' }; }
function renderSim(v) {
  const s = state.sim = state.sim || simStart(), rs = Calc.rStats(state.mine), can = rs.n >= 20; if (!can) s.src = 'own';
  const f = (k, l, ph) => `<div class="field"><label for="sm_${k}">${l}</label><input id="sm_${k}" data-k="${k}" inputmode="decimal" autocomplete="off" placeholder="${ph || ''}" value="${esc(s[k])}" /></div>`;
  v.innerHTML = `<div class="pagehead"><div><h1>Risk simulator</h1><p>Plays your next trades 2,000 times in random order. Use it to choose a risk you can survive.</p></div></div><div class="cols even"><section class="panel pb"><div class="field"><label for="sm_src">Use results from</label><select id="sm_src" data-k="src"><option value="own">Numbers I type</option><option value="mine" ${can ? '' : 'disabled'} ${s.src === 'mine' ? 'selected' : ''}>My own ${rs.n} trades with R</option></select>${can ? '' : `<p class="small muted mt6">Your own results can be used from 20 trades with prices. You have ${rs.n}.</p>`}</div>
    <div class="two" id="smOwn" ${s.src === 'mine' ? 'hidden' : ''}>${f('win', 'Win rate (%)')}<div></div>${f('avgWin', 'Average win (R)')}${f('avgLoss', 'Average loss (R)')}</div><div class="two">${f('risk', 'Risk per trade (%)')}${f('trades', 'How many trades')}</div>
    <details ${s.target || s.total || s.daily ? 'open' : ''}><summary>Add prop firm rules</summary><div><div class="two">${f('target', 'Profit target (%)', 'if any')}${f('total', 'Maximum loss (%)', 'if any')}${f('daily', 'Daily loss limit (%)', 'if any')}${f('perDay', 'Trades per day')}</div><div class="field"><label for="sm_trailing">Maximum loss is counted from</label><select id="sm_trailing" data-k="trailing"><option value="">The starting balance</option><option value="1" ${s.trailing ? 'selected' : ''}>The highest balance (trailing)</option></select></div></div></details></section><section class="panel pb" id="smOut" aria-live="polite"></section></div>${RISK_LINE}`;
  const out = v.querySelector('#smOut'); let timer;
  function run() {
    const n = k => s[k] === '' ? 0 : numOf(s[k]), o = { riskPct: n('risk'), trades: n('trades'), perDay: Math.max(1, Math.round(n('perDay') || 2)), target: n('target'), total: n('total'), daily: n('daily'), trailing: !!s.trailing, seed: 20270102, runs: 2000 }; if (s.src === 'mine') o.list = rs.list; else Object.assign(o, { winRate: n('win'), avgWin: n('avgWin'), avgLoss: n('avgLoss') });
    const bad = !(o.riskPct > 0 && o.riskPct <= 100) ? 'Risk per trade has to be between 0 and 100%.' : !(o.trades >= 1 && o.trades <= 500 && o.trades % 1 === 0) ? 'Choose 1 to 500 trades.' : [o.target, o.total, o.daily].some(x => x == null || x < 0) ? 'Use plain numbers for the rules.' : s.src !== 'mine' && !(o.winRate >= 0 && o.winRate <= 100) ? 'Win rate has to be 0 to 100%.' : s.src !== 'mine' && !(o.avgWin > 0 && o.avgLoss > 0) ? 'Average win and loss have to be above 0.' : '';
    if (bad) { out.innerHTML = `<h2>Check the numbers</h2><p class="soft mt6">${bad}</p>`; return; }
    const r = Calc.simulate(o), sd = s.src === 'mine' ? Math.sqrt(Calc.mean(rs.list.map(x => (x - rs.avg) ** 2)) / rs.n) : 0, worse = sd ? Calc.simulate({ ...o, list: rs.list.map(x => x - sd), runs: 1000 }) : null, end = r.bands[r.bands.length - 1], rules = o.target || o.total || o.daily, edge = s.src === 'mine' ? rs.avg : o.winRate / 100 * o.avgWin - (1 - o.winRate / 100) * o.avgLoss, pc = x => x > 0 && x < 1 ? 'under 1%' : x < 100 && x > 99 ? 'over 99%' : Math.round(x) + '%';
    out.innerHTML = `<h2>${rules && o.target ? `${pc(r.hit)} reach the target` : `Middle result ${pct(r1(end.mid))}`}</h2><p class="small soft cardnote">Simulated, not a forecast. ${rules ? `${pc(r.bust)} break a loss rule and ${pc(r.open)} finish ${plural(o.trades, 'trade')} without either.` : `After ${plural(o.trades, 'trade')}, 8 of 10 runs end between ${pct(r1(end.low))} and ${pct(r1(end.high))}.`}</p><div class="eq" id="smFan"></div><div class="key"><span><i class="kfan"></i>8 of 10 runs</span><span><i class="kmid"></i>Middle run</span></div>
      <dl class="facts mt14">${factList([['Edge per trade', rText(edge)], ['Runs that end in a loss', pc(r.lost)], ['Usual worst drawdown', r1(r.drawdown) + '%'], ['Bad-luck drawdown', `${r1(r.badDrawdown)}% or more, 1 run in 10`], ['Usual longest losing run', plural(r.streak, 'trade')], ['Bad-luck losing run', `${plural(r.badStreak, 'trade')} or more, 1 run in 10`]])}</dl>${worse ? `<p class="tipline"><b>${plural(rs.n, 'trade')} can flatter you.</b> If your real edge is a little lower, at ${rText(rs.avg - sd)} per trade, ${o.target ? `${pc(worse.hit)} reach the target and ${pc(worse.bust)} break a loss rule` : `the middle result is ${pct(r1(worse.bands[worse.bands.length - 1].mid))}`}.</p>` : ''}${edge <= 0 ? '<p class="flag mt14">With these numbers each trade loses on average. No position size can fix that.</p>' : ''}${r.badDrawdown > 20 && !rules ? '<p class="flag mt14">One run in ten falls more than 20%. Try a smaller risk and compare.</p>' : ''}<p class="small muted mt14">It assumes the future looks like these numbers and that each trade is independent. Real markets and real emotions are rougher.</p>`;
    bandChart(out.querySelector('#smFan'), r.bands, `Simulated account change over ${o.trades} trades`);
  }
  v.querySelectorAll('[data-k]').forEach(e => { e.oninput = () => { s[e.dataset.k] = e.value; if (e.dataset.k === 'src') v.querySelector('#smOwn').hidden = s.src === 'mine'; clearTimeout(timer); timer = setTimeout(() => { if (out.isConnected) run(); }, 250); }; });
  run();
}
