// Mentor admin and start-up.
// ===================== Mentor admin =====================
function renderAdmin() {
  gate(`<button id="backLink" class="btn-plain" style="margin-left:-14px">${ic('left', 's')}Back to log in</button><h1 style="margin:6px 0 18px">Mentor admin</h1><label for="gatePass">Admin password</label><input id="gatePass" type="password" autocomplete="current-password" /><p id="gateMsg" class="err" role="status"></p><button id="gateBtn" class="btn-gold btn-cut full" style="margin-top:14px;min-height:52px;font-size:17px">Open admin</button>`);
  document.getElementById('backLink').onclick = renderLogin;
  const tryUnlock = async () => {
    const pass = document.getElementById('gatePass').value, msg = document.getElementById('gateMsg'), b = document.getElementById('gateBtn');
    if (!pass) { msg.textContent = 'Enter the admin password.'; return; }
    b.disabled = true; const { data, error } = await sb.rpc('verify_admin_password', { p_admin_password: pass }); b.disabled = false;
    if (error) { msg.textContent = error.status === 429 ? 'Too many wrong tries. Wait 15 minutes, then try again.' : 'No connection right now. Check your internet and try again.'; return; }
    if (data !== true) { msg.textContent = 'That password is not right.'; return; }
    state.adminPass = pass; state.adminTab = 'overview'; renderAdminPanel(); // the password stays in memory only
  };
  document.getElementById('gateBtn').onclick = tryUnlock;
  document.getElementById('gatePass').onkeydown = e => { if (e.key === 'Enter') tryUnlock(); };
}
const ADMIN_NAV = [['overview', 'Students', 'profile'], ['homework', 'Homework', 'note'], ['announce', 'Announcements', 'bell'], ['issue', 'Issue a code', 'key']];
function renderAdminPanel() {
  const cur = state.adminTab;
  app.innerHTML = `<div class="desk" style="padding-bottom:24px"><aside class="rail admin"><img class="logo" src="cr8-logo.png" alt="CR8 Trading" /><nav aria-label="Admin">${ADMIN_NAV.map(([k, l, i]) => `<button data-atab="${k}" ${k === cur ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}</nav><div class="ft"><button class="btn-plain full" data-adminout style="justify-content:flex-start">${ic('out')}Leave admin</button></div></aside>
  <header class="top"><img class="logo" src="cr8-mark.png" alt="CR8 Trading" /><div class="who"><button class="btn-plain small" data-adminout>Leave admin</button></div></header>
  <main class="view"><div class="adminseg">${segBar(ADMIN_NAV, cur, 'atab')}</div><div id="adminContent"><p class="muted">Loading…</p></div></main></div>`;
  app.querySelectorAll('[data-adminout]').forEach(b => { b.onclick = () => { state.adminPass = null; renderLogin(); }; });
  app.querySelectorAll('[data-atab]').forEach(b => { b.onclick = () => { state.adminTab = b.dataset.atab; renderAdminPanel(); }; });
  renderAdminContent();
}
const ADMIN_ERR = 'That didn\'t save. Leave admin, unlock it again, then retry.';

async function renderAdminContent() {
  const box = document.getElementById('adminContent'); if (!box) return;
  const tab = state.adminTab, P = { p_admin_password: state.adminPass }, $ = s => box.querySelector(s);

  if (tab === 'homework') {
    const [{ data: traders }, { data: list }, { data: dones }] = await Promise.all([sb.rpc('admin_traders', P), sb.rpc('admin_assignments', P), sb.rpc('admin_assignment_done', P)]);
    if (state.adminTab !== tab) return;
    const nick = {}, cnt = {}; (traders || []).forEach(t => { nick[t.code] = t.nickname; }); (dones || []).forEach(d => { cnt[d.assignment_id] = (cnt[d.assignment_id] || 0) + 1; });
    const row = a => { const fb = String(a.title).startsWith(FEEDBACK_PREFIX); return `<div style="display:flex;justify-content:space-between;gap:14px;align-items:flex-start;padding:13px 16px"><div style="min-width:0"><b>${esc(a.title)}</b>${a.detail ? `<p class="soft small" style="white-space:pre-wrap">${esc(a.detail)}</p>` : ''}<p class="small muted">${a.target_code ? 'For ' + esc(nick[a.target_code] || 'a student') : 'For everyone'}. ${fb ? (cnt[a.id] ? 'Read.' : 'Not read yet.') : a.target_code ? (cnt[a.id] ? 'Done.' : 'Not done yet.') : `Done by ${cnt[a.id] || 0} of ${(traders || []).length}.`}</p></div><button class="btn-plain small" data-del="${esc(a.id)}">Remove</button></div>`; };
    const hw = (list || []).filter(a => !String(a.title).startsWith(FEEDBACK_PREFIX)), fb = (list || []).filter(a => String(a.title).startsWith(FEEDBACK_PREFIX));
    box.innerHTML = `<div class="pagehead"><h1>Homework</h1></div><div class="cols"><div class="stack"><section class="panel"><div class="ph" style="padding-bottom:10px"><h2>Active homework</h2></div>${hw.length ? `<div class="rows" style="border-top:1px solid var(--line)">${hw.map(row).join('')}</div>` : '<p class="muted" style="padding:0 16px 16px">None yet.</p>'}</section>${fb.length ? `<section class="panel"><div class="ph" style="padding-bottom:10px"><h2>Trade feedback you sent</h2></div><div class="rows" style="border-top:1px solid var(--line)">${fb.map(row).join('')}</div></section>` : ''}</div>
      <section class="panel pb"><h2 style="margin-bottom:12px">Assign homework</h2><div class="field"><label for="hwTitle">Task</label><input id="hwTitle" placeholder="Log 5 trades, wins and losses" /></div><div class="field"><label for="hwDetail">Details, if needed</label><textarea id="hwDetail"></textarea></div><div class="field"><label for="hwTarget">For</label><select id="hwTarget"><option value="">Everyone</option>${(traders || []).map(t => `<option value="${esc(t.code)}">${esc(t.nickname)}</option>`).join('')}</select></div><button id="hwPost" class="btn-gold full">Assign</button><p id="hwMsg" class="err" role="status"></p></section></div>`;
    $('#hwPost').onclick = async () => {
      const title = $('#hwTitle').value.trim(), msg = $('#hwMsg'); if (!title) { msg.textContent = 'Write the task first.'; return; }
      const { error } = await sb.rpc('post_assignment', { p_target_code: $('#hwTarget').value, p_title: title, p_detail: $('#hwDetail').value.trim() || null, ...P });
      if (error) { msg.textContent = ADMIN_ERR; return; } toast('Homework assigned'); renderAdminContent();
    };
    box.querySelectorAll('[data-del]').forEach(b => { b.onclick = async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Remove for good?'; b.classList.add('flag'); setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Remove'; b.classList.remove('flag'); } }, 4000); return; } const { error } = await sb.rpc('delete_assignment', { p_id: b.dataset.del, ...P }); if (error) { toast(ADMIN_ERR); return; } renderAdminContent(); }; });
    return;
  }
  if (tab === 'announce') {
    const { data: list } = await sb.from('announcements').select('*').order('created_at', { ascending: false });
    if (state.adminTab !== tab) return;
    box.innerHTML = `<div class="pagehead"><div><h1>Announcements</h1><p>Every student sees the newest one on their Today page.</p></div></div><div class="cols"><section class="panel">${(list || []).length ? `<div class="rows">${list.map((a, i) => `<div style="padding:14px 16px"><p>${esc(a.message)}</p><p class="small muted">${new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}${i ? '' : ', showing now'}</p></div>`).join('')}</div>` : '<p class="muted" style="padding:16px">Nothing posted yet.</p>'}</section><section class="panel pb"><div class="field"><label for="announceText">New announcement</label><textarea id="announceText" style="min-height:110px"></textarea></div><button id="postAnnounceBtn" class="btn-gold full">Post to all students</button><p id="announceMsg" class="err" role="status"></p></section></div>`;
    $('#postAnnounceBtn').onclick = async () => { const text = $('#announceText').value.trim(); if (!text) { $('#announceMsg').textContent = 'Write a message first.'; return; } const { error } = await sb.rpc('post_announcement', { p_message: text, ...P }); if (error) { $('#announceMsg').textContent = ADMIN_ERR; return; } toast('Posted to all students'); renderAdminContent(); };
    return;
  }
  if (tab === 'issue') {
    box.innerHTML = `<div class="pagehead"><div><h1>Issue a code</h1><p>One code per student. It works as their password.</p></div></div><section class="panel pb" style="max-width:520px"><div class="field"><label for="adminNick">Student nickname</label><input id="adminNick" placeholder="IronHand" /></div><button id="generateBtn" class="btn-gold full">Create code</button><p id="adminMsg" class="err" role="status"></p><div id="newCode"></div></section>`;
    $('#generateBtn').onclick = async () => {
      const nick = $('#adminNick').value.trim(), msg = $('#adminMsg'), b = $('#generateBtn'); if (!nick) { msg.textContent = 'Enter a nickname first.'; return; }
      msg.textContent = ''; b.disabled = true;
      const { data } = await sb.rpc('admin_traders', P), taken = new Set((data || []).map(t => t.code)); let code;
      do { const bytes = new Uint8Array(15); crypto.getRandomValues(bytes); code = 'CR8-' + Array.from(bytes, x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''); } while (taken.has(code));
      const { error } = await sb.rpc('create_trader', { p_code: code, p_nickname: nick, ...P }); b.disabled = false;
      if (error) { msg.textContent = ADMIN_ERR; return; }
      $('#adminNick').value = '';
      $('#newCode').innerHTML = `<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)"><p class="soft">Code for ${esc(nick)}</p><p class="code">${esc(code)}</p><button id="cpCode" style="margin-top:10px">Copy welcome message</button></div>`;
      $('#cpCode').onclick = () => copyText(`Welcome to the CR8 trading journal, ${nick}!\n\nOpen: ${location.origin}\nYour code: ${code}\n\nYour code is your password, so keep it private. Log your first trade today, even an old one. It takes under a minute.`, $('#cpCode'));
    };
    return;
  }

  const [{ data: traders, error }, { data: trades }] = await Promise.all([sb.rpc('admin_traders', P), sb.rpc('admin_trades', P)]);
  if (state.adminTab !== tab) return;
  if (error) { box.innerHTML = '<div class="noshot" style="padding:44px"><h2 style="color:var(--ivory)">Students didn\'t load</h2><p>Check your connection, or leave admin and unlock it again.</p></div>'; return; }
  if (!traders || !traders.length) { box.innerHTML = '<div class="pagehead"><h1>Students</h1></div><div class="noshot" style="padding:44px"><h2 style="color:var(--ivory)">No students yet</h2><p>Issue a code to add the first one.</p></div>'; return; }
  const ago = n => localISODate(new Date(Date.now() - n * 864e5)), w1 = ago(7);
  const rows = traders.map(tr => {
    const t = (trades || []).filter(x => x.trader_code === tr.code).sort((a, b) => byTime(b, a)), s = computeScore(trades || [], tr.code), last = t[0] ? t[0].trade_date : null, week = t.filter(x => x.trade_date >= w1).length, wait = t.filter(x => !x.reviewed).length;
    const vc = {}; t.forEach(x => (x.rule_violations || []).forEach(r => { vc[r] = (vc[r] || 0) + 1; })); const top = Object.entries(vc).sort((a, b) => b[1] - a[1])[0];
    let losing = 0; while (losing < t.length && t[losing].result === 'loss') losing++;
    const q = t.length ? Math.round(Calc.mean(t.map(x => Calc.execution(x).total))) : null;
    const status = !t.length ? 'Never logged' : last < w1 ? 'Inactive' : week >= 3 ? 'Active' : 'Low activity', struggling = t.length >= 5 && (s.discipline < 50 || s.risk < 50);
    return { tr, t, s, last, wait, top, losing, q, status, struggling, tier: computeTier(trades || [], tr.code), p: (struggling ? 100 : 0) + (!t.length ? 60 : 0) + (status === 'Inactive' ? 50 : 0) + (losing >= 3 ? 40 : 0) + (wait ? 30 : 0) + (status === 'Low activity' ? 20 : 0) };
  }).sort((a, b) => b.p - a.p || b.t.length - a.t.length);
  const f = state.af = state.af || 'all', hit = { all: () => true, review: r => r.wait, quiet: r => r.status === 'Inactive' || r.status === 'Never logged', help: r => r.struggling || r.losing >= 3 };
  const n = k => rows.filter(hit[k]).length, waiting = rows.reduce((a, r) => a + r.wait, 0), fig = (l, x, t) => `<div class="fig"><span>${l}</span><b>${x}</b><small>${t}</small></div>`;
  const note = r => [r.struggling && `${r.s.discipline < 50 ? 'Breaks rules in most trades' : 'Most losses are bigger than ' + RISK_LIMIT_PCT + '%'}.`, r.losing >= 3 && `${r.losing} losses in a row.`, r.top && `Breaks most: ${esc(r.top[0].toLowerCase())}, ${r.top[1]} ${r.top[1] === 1 ? 'time' : 'times'}.`].filter(Boolean).join(' ');
  box.innerHTML = `<div class="pagehead"><div><h1>Students</h1><p>Whoever needs you most is at the top.</p></div></div>
    <section class="panel" style="margin-bottom:16px"><div class="figs adminfigs">${fig('Students', rows.length, `${rows.filter(r => r.t.length).length} have logged a trade`)}${fig('Active this week', rows.filter(r => r.status === 'Active').length, '3 or more trades in 7 days')}${fig('Gone quiet', n('quiet'), 'Nothing in 7 days')}${fig('Trades to review', waiting, waiting ? `from ${plural(n('review'), 'student')}` : 'All caught up')}</div></section>
    ${classHTML(trades || [], rows)}
    ${segBar([['all', `All ${rows.length}`], ['review', `To review ${n('review')}`], ['quiet', `Gone quiet ${n('quiet')}`], ['help', `Needs help ${n('help')}`]], f, 'af')}
    <section class="panel"><div class="rows">${rows.filter(hit[f]).map(r => `<div class="stu" data-stu="${esc(r.tr.code)}"><div class="r1"><span class="${r.t.length ? 'gold' : 'muted'}" title="${r.tier.name}">${tierMark(r.tier.currentIndex, 32)}</span><div><b>${esc(r.tr.nickname)}</b><div class="small muted">${r.last ? 'Last trade ' + niceDate(r.last, { day: 'numeric', month: 'short' }) : 'No trades yet'}</div></div><span class="status ${r.status === 'Active' ? 'Active' : r.status === 'Low activity' ? '' : 'warn'}">${r.status}</span></div>
      <div class="r2"><div><span>Trades</span><b>${r.t.length}</b></div><div><span>Discipline</span><b class="${r.t.length && r.s.discipline < 50 ? 'flag' : ''}">${r.t.length ? r.s.discipline + '%' : '\u2013'}</b></div><div><span>Risk control</span><b class="${r.t.length && r.s.risk < 50 ? 'flag' : ''}">${r.t.length ? r.s.risk + '%' : '\u2013'}</b></div><div><span>Grade</span><b>${r.q == null ? '\u2013' : gradeOf(r.q)}</b></div></div>
      <div class="r3">${r.t.length ? `<button data-review="${esc(r.tr.code)}" class="${r.wait ? 'btn-gold' : ''}">${r.wait ? `Review ${r.wait}` : 'See trades'}</button>` : ''}${r.t.length ? `<button data-prep="${esc(r.tr.code)}">1-on-1 prep</button>` : ''}${r.status === 'Inactive' || !r.t.length ? `<button data-nudge="${esc(r.tr.code)}">Copy check-in</button>` : ''}<button class="btn-icon btn-plain" data-more="${esc(r.tr.code)}" aria-label="More for ${esc(r.tr.nickname)}">${ic('more')}</button></div>${note(r) ? `<p class="wide small soft" style="margin-top:10px">${note(r)}</p>` : ''}</div>`).join('') || '<p class="muted" style="padding:20px 16px">No one in this group.</p>'}</div></section>`;
  const find = c => rows.find(r => r.tr.code === c);
  box.querySelectorAll('[data-af]').forEach(b => { b.onclick = () => { state.af = b.dataset.af; renderAdminContent(); }; });
  box.querySelectorAll('[data-review]').forEach(b => { b.onclick = () => openAdminReview(find(b.dataset.review)); });
  box.querySelectorAll('[data-prep]').forEach(b => { b.onclick = () => openPrep(find(b.dataset.prep)); });
  box.querySelectorAll('[data-nudge]').forEach(b => { b.onclick = () => { const r = find(b.dataset.nudge), first = r.tr.nickname.split(' ')[0]; copyText(r.t.length ? `Hi ${first}! Your CR8 journal has been quiet for over a week. Are you taking a break from trading, or just not logging? Either is fine, tell me where you're at so I can help. If you traded, log your latest one:\n${location.origin}` : `Hi ${first}! I don't see a trade in your CR8 journal yet. Log just one today, even an old one or a loss. It takes under a minute, and it gives us something real to work on in your next session. Anything blocking you?\n${location.origin}`, b); }; });
  box.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => openStudentMenu(find(b.dataset.more)); });
}
// What the whole class struggles with, to choose the next lesson or announcement
function classHTML(trades, rows) {
  const on = rows.filter(r => r.t.length); if (trades.length < 5 || on.length < 2) return '';
  const g = {}; trades.forEach(t => (t.rule_violations || []).forEach(v => { (g[v] = g[v] || { n: 0, who: new Set() }).n++; g[v].who.add(t.trader_code); }));
  const top = Object.entries(g).sort((a, b) => b[1].who.size - a[1].who.size || b[1].n - a[1].n).slice(0, 4), miss = {}; trades.forEach(t => Calc.journalCompletion(t).missing.forEach(k => { miss[k] = (miss[k] || 0) + 1; })); const gaps = Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `<section class="panel pb" style="margin-bottom:16px"><h2>What the class struggles with</h2><p class="small soft cardnote">From ${plural(trades.length, 'trade')} by ${plural(on.length, 'student')}. Use it to choose your next lesson.</p><div class="cols even"><div><h3 style="margin-bottom:6px">Rules broken</h3>${top.length ? top.map(([v, x]) => meter(esc(v), x.who.size / on.length * 100, `${x.who.size} of ${plural(on.length, 'student')}, ${x.n} ${x.n === 1 ? 'time' : 'times'}`, 'bad')).join('') : '<p class="muted">None logged.</p>'}</div><div><h3 style="margin-bottom:6px">Left empty most</h3>${gaps.length ? gaps.map(([k, n]) => meter(k[0].toUpperCase() + k.slice(1), n / trades.length * 100, `${Math.round(n / trades.length * 100)}% of trades`, 'low')).join('') : '<p class="muted">Every field is filled in.</p>'}</div></div></section>`;
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); const old = btn.innerHTML; btn.innerHTML = ic('check', 's') + 'Copied'; setTimeout(() => { if (btn.isConnected) btn.innerHTML = old; }, 2200); }
  catch (e) { const d = openDialog(dlgHead('Copy this message') + `<div class="db"><textarea style="min-height:180px">${esc(text)}</textarea></div>`, { width: 480 }); d.$('textarea').select(); }
}

// A student's trades: account on top, unreviewed trades first
function openAdminReview(r) {
  const list = [...r.t].sort((a, b) => (!!a.reviewed - !!b.reviewed) || byTime(b, a));
  const d = openDialog(dlgHead(esc(r.tr.nickname), `${plural(r.t.length, 'trade')}, ${pct(equityOf(r.t).net)} in total, discipline ${r.s.discipline}%`) + `<div class="db"><div class="eq" id="arEq" style="margin-top:0"></div>${CANDLE_KEY}</div><div class="rows" id="arList" style="border-top:1px solid var(--line)"></div>`, { width: 820, onClose: () => renderAdminContent() });
  const mentor = { code: r.tr.code, nick: r.tr.nickname, onReviewed: () => paint() };
  function paint() {
    d.$('#arList').innerHTML = list.map(t => `<div style="display:flex;align-items:center;gap:4px;padding-right:12px;flex-wrap:wrap"><div style="flex:1 1 260px;min-width:0">${tradeRow(t)}</div><div style="display:flex;gap:4px;margin-left:auto"><button class="small ${t.reviewed ? 'btn-plain' : ''}" data-mark="${esc(t.id)}">${t.reviewed ? '<span class="tag ok">Reviewed</span>' : 'Mark reviewed'}</button><button class="small btn-plain" data-deltrade="${esc(t.id)}">Delete</button></div></div>`).join('');
    bindRows(d.el, list, mentor);
    d.$$('[data-mark]').forEach(b => { b.onclick = async () => { const t = list.find(x => String(x.id) === b.dataset.mark), v = !t.reviewed; b.disabled = true; const { error } = await sb.rpc('set_trade_reviewed', { p_trade_id: t.id, p_reviewed: v, p_admin_password: state.adminPass }); if (error) { b.disabled = false; toast(ADMIN_ERR); return; } t.reviewed = v; paint(); }; });
    d.$$('[data-deltrade]').forEach(b => { b.onclick = async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Delete for good?'; b.classList.add('flag'); setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Delete'; b.classList.remove('flag'); } }, 4000); return; } const { error } = await sb.rpc('delete_trade', { p_trade_id: b.dataset.deltrade, p_admin_password: state.adminPass }); if (error) { toast(ADMIN_ERR); return; } list.splice(list.findIndex(x => String(x.id) === b.dataset.deltrade), 1); paint(); }; });
  }
  paint(); equityCandles(d.$('#arEq'), r.t, { height: 220, mentor });
}
// Everything needed for one 1-on-1, from what the student recorded
function openPrep(r) {
  const nick = r.tr.nickname, today = localISODate(), all = r.t, last = Calc.inRange(all, '30', today), use = last.length >= 3 ? last : all, before = last.length >= 3 ? Calc.periodBefore(all, '30', today) : [], pts = Calc.talkingPoints(use), good = Calc.strengths(use);
  const num = l => { if (!l.length) return null; const s = Calc.stats(l); return { n: l.length, rules: Math.round(s.followed / s.n * 100), exec: Math.round(Calc.mean(l.map(t => Calc.execution(t).total))), net: Calc.curve(l).net, dd: Calc.curve(l).maxDD }; }, a = num(use), b = before.length >= 3 ? num(before) : null, was = (k, u) => b ? `was ${u === 'p' ? pct(r1(b[k])) : Math.round(b[k]) + (u || '')}` : '';
  const top = pts.slice(0, 4), text = () => [`1-on-1 prep: ${nick}`, a ? `${last.length >= 3 ? 'Last 30 days' : 'All trades'}: ${plural(a.n, 'trade')}, ${a.rules}% by the rules, execution ${a.exec}, account ${pct(a.net)}` : 'No trades logged yet', good.length ? '\nStart with: ' + good[0] : '', ...top.map((p, i) => `\n${i + 1}. ${p.title}\n${p.why}\nAsk: ${p.ask}`)].filter(Boolean).join('\n');
  const d = openDialog(dlgHead(`1-on-1 with ${esc(nick)}`, a ? (last.length >= 3 ? 'From the last 30 days' : 'From every trade so far') : 'No trades yet', all.length ? `<button id="ppCopy" aria-label="Copy this prep as text">${ic('note', 's')}<span>Copy</span></button>` : '') + `<div class="db">${a ? `<section class="metrics" style="border:1px solid var(--line);margin-bottom:20px">${tile('Trades', a.n, b ? `was ${b.n}` : '')}${tile('By the rules', a.rules + '%', was('rules', '%'), a.rules < 50 ? 'flag' : '')}${tile('Execution', a.exec, was('exec'))}${tile('Account', pct(r1(a.net)), was('net', 'p'), wl(a.net))}${tile('Drawdown', r1(a.dd) + '%', was('dd', '%'))}${tile('To review', all.filter(t => !t.reviewed).length, 'trades')}</section>
    ${good.length ? `<h2>Start with what went well</h2><ul class="todo" style="margin:8px 0 22px">${good.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<h2>Talk about</h2>${top.length ? top.map((p, i) => `<div class="pat"><b>${esc(p.title)}</b><p class="small soft">${esc(minus(p.why))}</p><p class="mt6">Ask: ${esc(p.ask)}</p>${p.trades.length ? `<div class="rows boxed mt6">${p.trades.slice(-3).reverse().map(tradeRow).join('')}</div>` : ''}</div>`).join('') : '<p class="soft mt6">Nothing stands out in what was recorded. Ask about the next goal, and look at one trade together.</p>'}${a.n < 10 ? `<p class="small muted mt14">Based on ${plural(a.n, 'trade')}. Treat it as a start for the talk, not a verdict.</p>` : ''}` : `<p class="soft">${esc(nick)} has not logged a trade. Start there: open the journal together and log one old trade, even a loss.</p>`}</div>`, { width: 720 });
  bindRows(d.el, all, { code: r.tr.code, nick, onReviewed: () => {} }); const c = d.$('#ppCopy'); if (c) c.onclick = () => copyText(text(), c);
}
function openStudentMenu(r) {
  const d = openDialog(dlgHead(esc(r.tr.nickname), r.tier.name) + `<div class="db"><p class="small muted">Trader code</p><p class="code" style="font-size:17px">${esc(r.tr.code)}</p><button id="smCopy" class="full" style="margin:10px 0 24px">Copy code</button><h2>Delete this student</h2><p class="small soft" style="margin:4px 0 12px">Removes their account, ${plural(r.t.length, 'trade')}, watchlist and homework. This can't be undone. Type their code to confirm.</p><label class="sr" for="smConfirm">Trader code</label><input id="smConfirm" autocomplete="off" placeholder="Trader code" /><button id="smDel" class="btn-danger full" style="margin-top:10px">Delete student</button><p id="smMsg" class="err" role="status"></p></div>`, { width: 440 });
  d.$('#smCopy').onclick = () => copyText(r.tr.code, d.$('#smCopy'));
  d.$('#smDel').onclick = async () => {
    if (d.$('#smConfirm').value.trim().toUpperCase() !== r.tr.code.toUpperCase()) { d.$('#smMsg').textContent = 'The code doesn\'t match. Type it exactly.'; return; }
    const { error } = await sb.rpc('delete_student', { p_trader_code: r.tr.code, p_admin_password: state.adminPass }); if (error) { d.$('#smMsg').textContent = ADMIN_ERR; return; }
    d.close(); toast('Student deleted'); renderAdminContent();
  };
}

// ===================== Start =====================
async function init() {
  const saved = readSaved('cr8_code');
  if (!saved) { renderLogin(); return; }
  state.currentCode = saved; state.currentNick = readSaved('cr8_nick'); state.myId = readSaved('cr8_id');
  const { data: me, error } = await sb.rpc('trader_login', { p_code: saved });
  if (!error && !me) { logOut(); return; }          // the mentor changed or removed this code
  if (me) { state.myId = me.public_id; state.currentNick = me.nickname; state.capital = Number(me.starting_capital) || 0; }
  await renderDashboard();
}
(async () => {
  const intro = document.getElementById('cr8-loader'), started = Date.now();
  let seen = false; try { seen = sessionStorage.getItem('cr8_intro') === '1'; sessionStorage.setItem('cr8_intro', '1'); } catch (e) { /* storage blocked */ }
  const hide = () => { if (intro.isConnected) { intro.classList.add('out'); setTimeout(() => intro.remove(), 350); } };
  setTimeout(hide, 6000);                            // never let the intro block the page
  try { await init(); } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="noshot" style="padding:80px 20px;border:0"><h1 style="color:var(--ivory)">The journal didn\'t open</h1><p>Check your internet connection, then try again.</p><button id="reload">Try again</button></div>';
    document.getElementById('reload').onclick = () => location.reload();
  }
  setTimeout(hide, seen ? 0 : Math.max(0, 1000 - (Date.now() - started)));
})();
