// Supabase access, outside market data, saved login and settings.
// ---- CONFIGURE THESE TWO LINES WITH YOUR SUPABASE DETAILS ----
const SUPABASE_URL = 'https://xnovywzbjuvgglkzudrv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhub3Z5d3pianV2Z2dsa3p1ZHJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI2MjI3MDYsImV4cCI6MjA5ODE5ODcwNn0.29EvIEd5u9Mn2xO0YMe1ozyYb29oLrd574PcM5kh4Jc';
// ----------------------------------------------------------------

// Lightweight Supabase REST client — no external library or CDN needed.
// Talks directly to your own Supabase project over plain fetch(), so nothing
// can block it the way third-party CDN scripts sometimes get blocked.
function createLiteClient(url, anonKey) {
  const restBase = url + '/rest/v1';
  const storageBase = url + '/storage/v1';
  const baseHeaders = {
    'apikey': anonKey,
    'Authorization': 'Bearer ' + anonKey
  };

  function buildQuery(table) {
    const filters = [];
    let selectCols = '*';
    let orderClause = null;
    let countMode = null;
    let headOnly = false;
    let singleMode = false;

    const builder = {
      select(cols, opts) {
        selectCols = cols || '*';
        if (opts && opts.count) countMode = opts.count;
        if (opts && opts.head) headOnly = true;
        return builder;
      },
      eq(col, val) {
        filters.push(`${col}=eq.${encodeURIComponent(val)}`);
        return builder;
      },
      order(col, opts) {
        const dir = (opts && opts.ascending === false) ? 'desc' : 'asc';
        orderClause = `${col}.${dir}`;
        return builder;
      },
      maybeSingle() {
        singleMode = true;
        return builder.then(undefined); // trigger execution via thenable below
      },
      insert(rowOrRows) {
        return (async () => {
          try {
            const res = await fetch(`${restBase}/${table}`, {
              method: 'POST',
              headers: { ...baseHeaders, 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
              body: JSON.stringify(rowOrRows)
            });
            if (!res.ok) {
              const errBody = await res.text();
              return { data: null, error: { message: errBody, status: res.status } };
            }
            const data = await res.json();
            return { data, error: null };
          } catch (e) {
            return { data: null, error: { message: e.message } };
          }
        })();
      },
      // Thenable: lets `await sb.from(t).select(...).eq(...)` work without an explicit exec() call
      then(resolve, reject) {
        return execute().then(resolve, reject);
      }
    };

    async function execute() {
      try {
        let queryUrl = `${restBase}/${table}?select=${encodeURIComponent(selectCols)}`;
        if (filters.length) queryUrl += '&' + filters.join('&');
        if (orderClause) queryUrl += `&order=${orderClause}`;

        const headers = { ...baseHeaders };
        if (countMode) headers['Prefer'] = `count=${countMode}`;

        const res = await fetch(queryUrl, {
          method: headOnly ? 'HEAD' : 'GET',
          headers
        });

        if (!res.ok && !headOnly) {
          const errBody = await res.text();
          return { data: null, error: { message: errBody, status: res.status }, count: null };
        }

        let count = null;
        const contentRange = res.headers.get('content-range');
        if (contentRange && contentRange.includes('/')) {
          const total = contentRange.split('/')[1];
          count = total === '*' ? null : parseInt(total, 10);
        }

        if (headOnly) return { data: null, error: null, count };

        const data = await res.json();
        if (singleMode) {
          return { data: data && data.length ? data[0] : null, error: null, count };
        }
        return { data, error: null, count };
      } catch (e) {
        return { data: null, error: { message: e.message }, count: null };
      }
    }

    return builder;
  }

  return {
    from(table) {
      return buildQuery(table);
    },
    async rpc(fnName, params) {
      try {
        const res = await fetch(`${restBase}/rpc/${fnName}`, {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify(params || {})
        });
        if (!res.ok) {
          const errBody = await res.text();
          return { data: null, error: { message: errBody, status: res.status } };
        }
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message } };
      }
    },
    storage: {
      from(bucket) {
        return {
          async upload(path, file) {
            try {
              const res = await fetch(`${storageBase}/object/${bucket}/${path}`, {
                method: 'POST',
                headers: { ...baseHeaders, 'Content-Type': file.type || 'application/octet-stream' },
                body: file
              });
              if (!res.ok) {
                const errBody = await res.text();
                return { data: null, error: { message: errBody, status: res.status } };
              }
              const data = await res.json();
              return { data, error: null };
            } catch (e) {
              return { data: null, error: { message: e.message } };
            }
          },
          getPublicUrl(path) {
            return { data: { publicUrl: `${storageBase}/object/public/${bucket}/${path}` } };
          }
        };
      }
    }
  };
}


const sb = createLiteClient(SUPABASE_URL, SUPABASE_ANON_KEY);


let state = { currentCode: null, currentNick: null, myId: null, capital: 0, tab: 'today', range: 'all', chart: 'equity', sub: 'rank', sortBy: 'score', imgFile: null, adminPass: null, mine: [], class: null, rules: null, open: [], plans: {}, deskOk: false, tasks: [], watch: [], news: [], doneIds: new Set() };

// Choices that belong to this device, not to the account
const PREF_DEFAULTS = { symbols: ['bitcoin', 'ethereum', 'solana'], sound: true, range: 'all', week: 0, closed: {} };
let prefs = { ...PREF_DEFAULTS };
try { prefs = { ...PREF_DEFAULTS, ...JSON.parse(localStorage.getItem('cr8_prefs') || '{}') }; } catch (e) { /* damaged settings fall back to the defaults */ }
function savePrefs() { try { localStorage.setItem('cr8_prefs', JSON.stringify(prefs)); } catch (e) { /* storage blocked */ } }
state.range = prefs.range;
const app = document.getElementById('app');

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// Only show images served over https, and never let a stored value break out of the tag.
function safeImg(u) {
  return /^https:\/\//i.test(String(u || '')) ? esc(u) : '';
}

// Calendar date on the trader's own clock. toISOString() is UTC, which is still "yesterday"
// in Manila until 8:00 AM.
function localISODate(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function localHHMM(d) {
  d = d || new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// Saved login. "Keep me signed in" uses localStorage (survives closing the browser);
// otherwise sessionStorage (cleared when the tab closes).
const SESSION_KEYS = ['cr8_code', 'cr8_nick', 'cr8_id'];
function readSaved(key) { return sessionStorage.getItem(key) || localStorage.getItem(key); }
function saveLogin(code, nick, id, keep) {
  clearLogin();
  const store = keep ? localStorage : sessionStorage;
  store.setItem('cr8_code', code);
  store.setItem('cr8_nick', nick || '');
  if (id) store.setItem('cr8_id', id);
}
function clearLogin() {
  SESSION_KEYS.forEach(k => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
}

function getInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

async function ensureMyId() {
  if (state.myId || !state.currentCode) return;
  const { data } = await sb.rpc('trader_login', { p_code: state.currentCode });
  if (data && data.public_id) {
    state.myId = data.public_id;
    sessionStorage.setItem('cr8_id', state.myId);
  }
}

// ===================== Daily plans =====================
// Plans live in the account. This device holds only the changes that have not reached it yet,
// so typing is never lost when the connection drops.
const EMPTY_DAY = { prep: false, econ: false, bias: '', why: '', maxLoss: '', maxTrades: '', skip: false, review: '', note: '' };
const planPrefix = () => `cr8_day_${state.myId || 'me'}_`;
let planPatch = {}, _planTimer = null, _planState = 'saved';
function loadPlanPatches() {
  planPatch = {};
  try {
    Object.keys(localStorage).filter(k => k.startsWith(planPrefix())).forEach(k => {
      const x = JSON.parse(localStorage.getItem(k) || '{}'), old = !x._edit; delete x._edit;
      // Plans from before accounts could hold them: only what was filled in, so it never blanks a saved one
      const p = old ? Object.fromEntries(Object.entries(x).filter(([f, v]) => f in EMPTY_DAY && v !== '' && v !== false)) : x;
      if (Object.keys(p).length) planPatch[k.slice(planPrefix().length)] = p; else localStorage.removeItem(k);
    });
  } catch (e) { /* storage blocked: changes are still sent, just not kept offline */ }
  _planState = Object.keys(planPatch).length ? 'waiting' : 'saved';
}
const readDay = d => ({ ...EMPTY_DAY, ...state.plans[d], ...planPatch[d] });
function writeDay(d, patch) {
  planPatch[d] = { ...planPatch[d], ...patch };
  try { localStorage.setItem(planPrefix() + d, JSON.stringify({ ...planPatch[d], _edit: 1 })); } catch (e) { /* sent below */ }
  paintPlanState('saving'); clearTimeout(_planTimer); _planTimer = setTimeout(pushPlans, 800);
}
async function pushPlans() {
  clearTimeout(_planTimer);
  if (!state.deskOk || !state.currentCode) { if (Object.keys(planPatch).length) paintPlanState('waiting'); return; }
  const code = state.currentCode; let ok = true;
  for (const d of Object.keys(planPatch)) {
    const sent = JSON.stringify(planPatch[d]), plan = { ...state.plans[d], ...planPatch[d] };
    const { error } = await sb.rpc('save_plan', { p_code: code, p_date: d, p_plan: plan });
    if (state.currentCode !== code) return;
    if (error) { ok = false; continue; }
    state.plans[d] = plan;
    if (JSON.stringify(planPatch[d]) === sent) { delete planPatch[d]; try { localStorage.removeItem(planPrefix() + d); } catch (e) { /* nothing kept */ } }
  }
  paintPlanState(Object.keys(planPatch).length ? (ok ? 'saving' : 'waiting') : 'saved');
  if (ok && Object.keys(planPatch).length) _planTimer = setTimeout(pushPlans, 800);
}
const PLAN_TEXT = { saved: 'Saved to your account.', saving: 'Saving…', waiting: 'Not saved to your account yet. It is kept on this device and will be sent when you are back online.' };
function paintPlanState(s) { _planState = s; document.querySelectorAll('.plansync').forEach(e => { e.textContent = PLAN_TEXT[s]; }); }
const planNote = () => `<p class="small muted plansync" role="status">${PLAN_TEXT[_planState]}</p>`;
addEventListener('online', pushPlans);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pushPlans(); });

// ===================== Screenshots =====================
// Phone photos are made smaller before they are sent. The limit in storage is 10 MB.
async function shrinkImage(f) {
  if (f.size < 1.5e6 || f.type === 'image/gif') return f;
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 2200 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
    return out && out.size < f.size ? out : f;
  } catch (e) { return f; }
}
async function uploadShot(file) {
  await ensureMyId();
  if (!state.myId) return { error: 'No connection right now. Try again in a moment.' };
  const f = await shrinkImage(file), ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif', 'image/avif': 'avif' })[f.type];
  if (!ext) return { error: 'That image type is not supported. Use PNG or JPG.' };
  if (f.size > 10485760) return { error: 'That image is over 10 MB. Use a smaller one.' };
  const path = `${state.myId}/${crypto.randomUUID()}.${ext}`, { error } = await sb.storage.from('trade-screenshots').upload(path, f);
  return error ? { error: 'A screenshot did not upload. Try again, or remove the image.' } : { url: sb.storage.from('trade-screenshots').getPublicUrl(path).data.publicUrl };
}

// European Central Bank reference rates, one value per working day. Used only to size positions.
const _fx = {};
async function fxRate(from, to) {
  if (from === to) return { rate: 1 };
  const k = from + to; if (_fx[k]) return _fx[k];
  try { const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`); if (!r.ok) throw 0; const j = await r.json(); if (!(j.rates[to] > 0)) throw 0; return (_fx[k] = { rate: j.rates[to], date: j.date }); } catch (e) { return null; }
}

// The class, already summed up by the database: no codes, ids, balances or trade details of other students.
async function fetchClass() {
  const { data, error } = await sb.rpc('class_summary', { p_code: state.currentCode, p_today: localISODate() });
  return error ? null : data;
}

// Short sounds made in the browser, no audio files
let _audioCtx = null;
function getAudioCtx() {
  if (!prefs.sound) return null;
  if (!_audioCtx) {
    try { _audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { return null; }
  }
  if (_audioCtx.state === 'suspended') _audioCtx.resume();
  return _audioCtx;
}
function playTone(freq, startTime, duration, ctx, type, gainPeak) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ctx.currentTime + startTime);
  gain.gain.linearRampToValueAtTime(gainPeak || 0.12, ctx.currentTime + startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startTime);
  osc.stop(ctx.currentTime + startTime + duration);
}
function playWinChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(523.25, 0,    0.18, ctx, 'sine', 0.1);  // C5
  playTone(659.25, 0.08, 0.22, ctx, 'sine', 0.1);  // E5
  playTone(783.99, 0.16, 0.3,  ctx, 'sine', 0.12); // G5
}
function playBadgeChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(440,    0,    0.12, ctx, 'triangle', 0.1);
  playTone(659.25, 0.1,  0.2,  ctx, 'triangle', 0.12);
}
function playRankUpFanfare() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(392,    0,    0.15, ctx, 'sine', 0.1);   // G4
  playTone(523.25, 0.12, 0.15, ctx, 'sine', 0.1);   // C5
  playTone(659.25, 0.24, 0.15, ctx, 'sine', 0.1);   // E5
  playTone(783.99, 0.36, 0.4,  ctx, 'sine', 0.14);  // G5 (held)
  playTone(1046.5, 0.36, 0.4,  ctx, 'triangle', 0.08); // C6 shimmer
}

let _marketInterval = null;
// NYSE full-day closures, New York dates. Add each new year's list from nyse.com.
const NYSE_HOLIDAYS = ['2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24'];
// Forex desks shut on Christmas Day and New Year's Day.
function isForexHoliday(d) {
  const md = (d.getUTCMonth() + 1) + '-' + d.getUTCDate();
  return md === '12-25' || md === '1-1';
}

function getMarketStatus() {
  const now = new Date();
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const day = now.getUTCDay();

  // Forex: closed roughly Fri 21:00 UTC to Sun 21:00 UTC
  const forexOpen = !isForexHoliday(now) && !((day === 6) || (day === 0 && utcHour < 21) || (day === 5 && utcHour >= 21));

  // Crypto: always trades
  const cryptoOpen = true;

  // NYSE: 9:30am-4:00pm US/Eastern, Mon-Fri (holidays listed above)
  // US/Eastern is UTC-5 (EST) or UTC-4 (EDT) — use Intl to get the real local hour reliably.
  const nyParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false, weekday: 'short'
  }).formatToParts(now);
  const nyHour = parseInt(nyParts.find(p => p.type === 'hour').value, 10);
  const nyMinute = parseInt(nyParts.find(p => p.type === 'minute').value, 10);
  const nyWeekday = nyParts.find(p => p.type === 'weekday').value;
  const nyTimeDecimal = nyHour + nyMinute / 60;
  const nyDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
  const nyseOpen = !NYSE_HOLIDAYS.includes(nyDate) && !['Sat', 'Sun'].includes(nyWeekday) && nyTimeDecimal >= 9.5 && nyTimeDecimal < 16;

  return [
    { name: 'Forex', open: forexOpen },
    { name: 'Crypto', open: cryptoOpen },
    { name: 'NYSE', open: nyseOpen },
    { name: 'NASDAQ', open: nyseOpen }          // same trading hours and holidays as NYSE
  ];
}
function getNextSessionEvent() {
  const sessions = [
    { name: 'Sydney',   open: 21, close: 6 },
    { name: 'Tokyo',    open: 0,  close: 9 },
    { name: 'London',   open: 7,  close: 16 },
    { name: 'New York', open: 12, close: 21 }
  ];
  const now = new Date();
  const nowMs = now.getTime();

  // Build candidate event times (in ms) for each session's next open and next close,
  // checking today and tomorrow so we always find the nearest upcoming one.
  const candidates = [];
  sessions.forEach(s => {
    [s.open, s.close].forEach((hour, idx) => {
      const kind = idx === 0 ? 'opens' : 'closes';
      for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
        const eventDate = new Date(Date.UTC(
          now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset,
          Math.floor(hour), Math.round((hour % 1) * 60), 0
        ));
        if (eventDate.getTime() > nowMs) {
          candidates.push({ name: s.name, kind, time: eventDate.getTime() });
        }
      }
    });
  });

  candidates.sort((a, b) => a.time - b.time);
  const next = candidates[0];
  if (!next) return null;

  const diffMs = next.time - nowMs;
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return { name: next.name, kind: next.kind, hours, minutes };
}
function getSessionStatus() {
  // Session hours in UTC (approximate standard forex hours)
  const sessions = [
    { name: 'Sydney',   open: 21, close: 6 },
    { name: 'Tokyo',    open: 0,  close: 9 },
    { name: 'London',   open: 7,  close: 16 },
    { name: 'New York', open: 12, close: 21 }
  ];
  const now = new Date();
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const day = now.getUTCDay(); // 0 = Sunday, 6 = Saturday

  // Forex market is closed over the weekend (roughly Fri 21:00 UTC to Sun 21:00 UTC)
  const weekendClosed = isForexHoliday(now) || (day === 6) || (day === 0 && utcHour < 21) || (day === 5 && utcHour >= 21);

  return sessions.map(s => {
    let isOpen;
    if (s.open < s.close) {
      isOpen = utcHour >= s.open && utcHour < s.close;
    } else {
      // Session spans midnight (e.g. Sydney 21:00 -> 06:00)
      isOpen = utcHour >= s.open || utcHour < s.close;
    }
    if (weekendClosed) isOpen = false;
    return { name: s.name, open: isOpen };
  });
}

// Live crypto price ticker (CoinGecko public API — no key required, CORS-friendly)
let _cryptoPrices = null;
let _cryptoInterval = null;
const COINS = { bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL', binancecoin: 'BNB', ripple: 'XRP', cardano: 'ADA', dogecoin: 'DOGE', polkadot: 'DOT', chainlink: 'LINK', 'avalanche-2': 'AVAX', tron: 'TRX', litecoin: 'LTC', 'shiba-inu': 'SHIB', uniswap: 'UNI', near: 'NEAR', sui: 'SUI', aptos: 'APT', pepe: 'PEPE' };
let _pxAt = null, _pxState = 'loading';   // when CoinGecko last updated, and whether it is answering

// Crypto Fear & Greed Index (alternative.me public API — no key required)
let _fearGreed = null;
let _fearGreedInterval = null;

async function fetchFearGreed() {
  try {
    const res = await fetch('https://api.alternative.me/fng/?limit=1');
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.data && data.data[0]) {
      _fearGreed = { value: parseInt(data.data[0].value, 10), label: data.data[0].value_classification };
      renderMarketViews();
    }
  } catch (e) { /* offline — keep last known value */ }
}

const TRADING_QUOTES = [
  'Protect capital.',
  'Risk first. Profit second.',
  'Patience pays professionals.',
  'Trade probabilities, not predictions.',
  'The market rewards discipline, not intelligence.',
  'Plan the trade. Trade the plan.',
  'Cut losses fast. Let winners run.',
  'Your only job is risk management.',
  'No setup, no trade.',
  'Consistency beats intensity.',
  'The best traders are the best losers.',
  'Emotion is the enemy of edge.'
];

// Global crypto market pulse: trending searches, top movers, and market-wide stats.
// All from CoinGecko's free public endpoints — no key required.
let _marketPulse = { trending: null, gainers: null, losers: null, global: null };
let _marketPulseInterval = null;

async function fetchMarketPulse() {
  try {
    const [trendingRes, marketsRes, globalRes] = await Promise.all([
      fetch('https://api.coingecko.com/api/v3/search/trending'),
      fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h'),
      fetch('https://api.coingecko.com/api/v3/global')
    ]);

    if (trendingRes.ok) {
      const data = await trendingRes.json();
      _marketPulse.trending = (data.coins || []).slice(0, 5).map(c => ({
        symbol: c.item.symbol.toUpperCase(),
        rank: c.item.market_cap_rank
      }));
    }

    if (marketsRes.ok) {
      const data = await marketsRes.json();
      const withChange = data.filter(c => c.price_change_percentage_24h != null);
      const sorted = [...withChange].sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h);
      _marketPulse.gainers = sorted.slice(0, 3).map(c => ({ symbol: c.symbol.toUpperCase(), change: c.price_change_percentage_24h }));
      _marketPulse.losers = sorted.slice(-3).reverse().map(c => ({ symbol: c.symbol.toUpperCase(), change: c.price_change_percentage_24h }));
    }

    if (globalRes.ok) {
      const data = await globalRes.json();
      const g = data.data;
      if (g) {
        _marketPulse.global = {
          marketCap: g.total_market_cap ? g.total_market_cap.usd : null,
          marketCapChange: g.market_cap_change_percentage_24h_usd,
          btcDominance: g.market_cap_percentage ? g.market_cap_percentage.btc : null,
          ethDominance: g.market_cap_percentage ? g.market_cap_percentage.eth : null
        };
      }
    }

    renderMarketViews();
  } catch (e) { /* offline or rate-limited — keep last known values */ }
}
function formatMarketCap(v) {
  if (v == null) return '—';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
  return '$' + v.toLocaleString();
}
async function fetchCryptoPrices() {
  try {
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.keys(COINS).join(',')}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    _cryptoPrices = Object.keys(COINS).filter(id => data[id] && data[id].usd != null).map(id => ({ id, symbol: COINS[id], price: data[id].usd, change: data[id].usd_24h_change }));
    _pxAt = Math.max(...Object.values(data).map(x => x.last_updated_at || 0)) * 1000 || Date.now();
    _pxState = 'ok';
  } catch (e) { _pxState = _cryptoPrices ? 'stale' : 'down'; }   // keep the last real prices, and say they are old
  renderMarketViews();
}
function formatPrice(p) {
  if (p >= 1000) return p.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (p >= 1) return p.toFixed(2);
  return p >= 0.01 ? p.toFixed(4) : String(Number(p.toPrecision(3)).toFixed(8)).replace(/0+$/, '');
}

let _classInterval = null;
async function refreshClass() {
  if (!state.currentCode) return;
  const c = await fetchClass();
  if (c) { state.class = c; renderMarketViews(); }   // on failure the last good numbers stay
}

