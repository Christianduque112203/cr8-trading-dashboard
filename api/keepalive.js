// CR8 keep-alive: Vercel Cron calls this daily so the Supabase free project
// never sits idle long enough to be auto-paused (which breaks trader login).
// The anon key below is the same public key already shipped in index.html.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://xnovywzbjuvgglkzudrv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhub3Z5d3pianV2Z2dsa3p1ZHJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI2MjI3MDYsImV4cCI6MjA5ODE5ODcwNn0.29EvIEd5u9Mn2xO0YMe1ozyYb29oLrd574PcM5kh4Jc';

module.exports = async (req, res) => {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_stats`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e), at: new Date().toISOString() });
  }
};
