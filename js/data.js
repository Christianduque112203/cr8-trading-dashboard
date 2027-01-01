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


let state = { currentCode: null, currentNick: null, myId: null, capital: 0, tab: 'today', range: 'all', chart: 'equity', sub: 'rank', sortBy: 'score', imgFile: null, adminPass: null, mine: [], all: [], traders: [], tasks: [], watch: [], news: [], doneIds: new Set() };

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

function unaliasMe(rows, field) {
  return (rows || []).map(r => (state.myId && r[field] === state.myId) ? { ...r, [field]: state.currentCode } : r);
}

async function fetchCommunityTraders() {
  await ensureMyId();
  const { data, error } = await sb.rpc('community_traders', {});
  if (error) { console.error(error); return []; }
  return unaliasMe(data, 'code');
}

async function fetchCommunityTrades() {
  await ensureMyId();
  const { data, error } = await sb.rpc('community_trades', {});
  if (error) { console.error(error); return null; }
  return unaliasMe(data, 'trader_code');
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

let _classPulse = null;
let _classPulseInterval = null;
async function fetchClassPulse() {
  try {
    const today = localISODate();
    const [trades, traders] = await Promise.all([fetchCommunityTrades(), fetchCommunityTraders()]);
    if (!trades) return;

    const totalCapital = (traders || []).reduce((a, t) => a + (Number(t.starting_capital) || 0), 0);
    const capitalContributors = (traders || []).filter(t => Number(t.starting_capital) > 0).length;

    const todayTrades = trades.filter(t => t.trade_date === today);
    const totalToday = todayTrades.length;
    const winsToday = todayTrades.filter(t => t.result === 'win').length;
    const avgWinRate = totalToday ? Math.round((winsToday / totalToday) * 100) : null;
    const disciplinedToday = todayTrades.filter(t => !t.emotional).length;
    const avgDiscipline = totalToday ? Math.round((disciplinedToday / totalToday) * 100) : null;

    // Most-traded instrument today
    const instrumentCounts = {};
    todayTrades.forEach(t => {
      if (t.instrument) {
        const key = t.instrument.toUpperCase();
        instrumentCounts[key] = (instrumentCounts[key] || 0) + 1;
      }
    });
    const topInstrumentEntry = Object.entries(instrumentCounts).sort((a, b) => b[1] - a[1])[0];
    const topInstrument = topInstrumentEntry ? { name: topInstrumentEntry[0], count: topInstrumentEntry[1] } : null;

    // Top score uses the same discipline and risk formula as the leaderboard
    const nickOf = {};
    (traders || []).forEach(tr => nickOf[tr.code] = tr.nickname);
    const topPerformer = [...new Set(trades.map(t => t.trader_code))].map(code => ({ code, nickname: nickOf[code] || 'A trader', ...Calc.rankScore(trades.filter(t => t.trader_code === code)) }))
      .filter(r => r.total >= Calc.MIN_RANKED_TRADES).map(r => ({ ...r, blend: r.score })).sort((a, b) => b.blend - a.blend)[0] || null;

    _classPulse = { totalToday, avgWinRate, avgDiscipline, topInstrument, topPerformer, totalCapital, capitalContributors };
    renderMarketViews();
  } catch (e) { /* fail silently, non-critical */ }
}

