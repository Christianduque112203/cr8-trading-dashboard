-- PHASE 2. Only adds columns and tables. Every new column may be empty, so older trades stay valid.
alter table public.trades
  add column account text, add column asset_class text check (asset_class in ('forex','crypto','index','commodity','stock')),
  add column direction text check (direction in ('long','short')),
  add column entry_price numeric check (entry_price > 0 and entry_price < 1e12), add column exit_price numeric check (exit_price > 0 and exit_price < 1e12),
  add column stop_loss numeric check (stop_loss > 0 and stop_loss < 1e12), add column take_profit numeric check (take_profit > 0 and take_profit < 1e12),
  add column position_size numeric check (position_size > 0 and position_size < 1e15), add column size_unit text check (size_unit in ('lots','units','contracts')),
  add column risk_pct numeric check (risk_pct > 0 and risk_pct <= 100),
  add column commission numeric check (commission > -1e9 and commission < 1e9), add column funding numeric check (funding > -1e9 and funding < 1e9),
  add column exit_date date, add column exit_time time, add column timeframe text, add column structure text, add column setup_grade text check (setup_grade in ('A+','A','B','C')),
  add column confluences jsonb, add column exit_reason text, add column feel_during text, add column feel_after text,
  add column confidence int check (confidence between 1 and 5), add column risk_kept boolean, add column shots jsonb,
  add column archived boolean not null default false, add column updated_at timestamptz;

create table public.trade_edits (
  id bigint generated always as identity primary key, trade_id uuid not null references public.trades (id) on delete cascade,
  edited_at timestamptz not null default now(), before jsonb not null, after jsonb not null);
create index trade_edits_trade on public.trade_edits (trade_id, edited_at desc);
create table public.daily_plans (
  trader_code text not null references public.traders (code) on update cascade on delete cascade, plan_date date not null,
  plan jsonb not null, updated_at timestamptz not null default now(), primary key (trader_code, plan_date));
create table public.risk_rules (
  trader_code text primary key references public.traders (code) on update cascade on delete cascade,
  risk_per_trade numeric check (risk_per_trade > 0 and risk_per_trade <= 100), daily_loss numeric check (daily_loss > 0 and daily_loss <= 100),
  weekly_loss numeric check (weekly_loss > 0 and weekly_loss <= 100), max_drawdown numeric check (max_drawdown > 0 and max_drawdown <= 100),
  max_open_risk numeric check (max_open_risk > 0 and max_open_risk <= 100), max_trades int check (max_trades between 1 and 500),
  min_rr numeric check (min_rr > 0 and min_rr <= 100), updated_at timestamptz not null default now());
create table public.open_positions (
  id uuid primary key default gen_random_uuid(), trader_code text not null references public.traders (code) on update cascade on delete cascade,
  instrument text not null, direction text not null check (direction in ('long','short')), account text,
  entry_price numeric check (entry_price > 0 and entry_price < 1e12), stop_loss numeric check (stop_loss > 0 and stop_loss < 1e12), take_profit numeric check (take_profit > 0 and take_profit < 1e12),
  position_size numeric check (position_size > 0 and position_size < 1e15), size_unit text check (size_unit in ('lots','units','contracts')),
  risk_pct numeric not null check (risk_pct >= 0 and risk_pct <= 100), opened_on date not null default current_date, opened_at time, created_at timestamptz not null default now());
create index open_positions_trader on public.open_positions (trader_code);
create index if not exists trades_trader_date on public.trades (trader_code, trade_date desc);
alter table public.trade_edits enable row level security; alter table public.daily_plans enable row level security;
alter table public.risk_rules enable row level security; alter table public.open_positions enable row level security;
revoke all on public.trade_edits, public.daily_plans, public.risk_rules, public.open_positions from public, anon, authenticated;

-- What a student may write on a trade. Code, mentor review, archive and timestamps are not in the list.
create function private.trade_fields() returns text[] language sql immutable set search_path = '' as $$ select array[
  'trade_date','trade_time','instrument','strategy','risk_reward','result','pnl_pct','emotional','notes','screenshot_url','setup_score','rule_violations','q_patience','q_exit',
  'story_why','story_feeling','story_again','story_lesson','account','asset_class','direction','entry_price','exit_price','stop_loss','take_profit','position_size','size_unit','risk_pct',
  'commission','funding','exit_date','exit_time','timeframe','structure','setup_grade','confluences','exit_reason','feel_during','feel_after','confidence','risk_kept','shots'] $$;
create function private.own_shot(u text) returns boolean language sql immutable set search_path = '' as $$
  select u is null or (length(u) < 400 and starts_with(u, 'https://xnovywzbjuvgglkzudrv.supabase.co/storage/v1/object/public/trade-screenshots/')) $$;
create function private.check_trade(t public.trades) returns void language plpgsql stable set search_path = '' as $$
begin
  if t.trade_date is null or t.trade_date > current_date + 1 or t.trade_date < date '2000-01-01' then raise exception 'Check the date'; end if;
  if t.pnl_pct is null or not (t.pnl_pct >= -100 and t.pnl_pct <= 100000) then raise exception 'Check the result'; end if;
  if t.result is null or (t.result = 'win' and t.pnl_pct < 0) or (t.result = 'loss' and t.pnl_pct > 0) then raise exception 'Result and account change disagree'; end if;
  if t.exit_date is not null and (t.exit_date < t.trade_date or t.exit_date > current_date + 1) then raise exception 'The exit is before the entry'; end if;
  if jsonb_typeof(coalesce(t.rule_violations, '[]')) <> 'array' or jsonb_typeof(coalesce(t.confluences, '[]')) <> 'array' or jsonb_typeof(coalesce(t.shots, '{}')) <> 'object' then raise exception 'Wrong format'; end if;
  if not private.own_shot(t.screenshot_url) or exists (select 1 from jsonb_each_text(coalesce(t.shots, '{}')) s where s.key not in ('before','during','annotated') or not private.own_shot(s.value)) then raise exception 'Unknown screenshot'; end if;
  if length(to_jsonb(t)::text) > 40000 then raise exception 'Too long'; end if;
end $$;

-- Same name and inputs as before, so an older open page keeps working. An id sent by the page makes a repeated save harmless.
create or replace function public.add_trade(p_code text, p_trade jsonb) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare f text[] := private.trade_fields(); v jsonb; r public.trades; v_id uuid := coalesce(nullif(p_trade->>'id', '')::uuid, gen_random_uuid()); cols text;
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  if length(p_trade::text) > 40000 then raise exception 'Too long'; end if;
  if exists (select 1 from public.trades where id = v_id) then
    if exists (select 1 from public.trades where id = v_id and trader_code = p_code) then return v_id; end if;
    raise exception 'Try again';
  end if;
  select jsonb_object_agg(e.key, e.value) into v from jsonb_each(p_trade) e where e.key = any (f) and e.value <> 'null'::jsonb;
  r := jsonb_populate_record(null::public.trades, coalesce(v, '{}'));
  r.emotional := coalesce(r.emotional, false); r.rule_violations := coalesce(r.rule_violations, '[]'::jsonb);
  perform private.check_trade(r);
  select string_agg(quote_ident(c), ', ') into cols from unnest(f) c;
  execute format('insert into public.trades (id, trader_code, %s) select $1, $2, %s from jsonb_populate_record(null::public.trades, $3)', cols, cols) using v_id, p_code, to_jsonb(r);
  return v_id;
end $$;
-- Saves the change and keeps what was there before
create function public.update_trade(p_code text, p_id uuid, p_patch jsonb) returns setof public.trades language plpgsql volatile security definer set search_path = '' as $$
declare f text[] := private.trade_fields(); v jsonb; o public.trades; n public.trades; b jsonb; a jsonb; cols text;
begin
  select * into o from public.trades t where t.id = p_id and t.trader_code = p_code for update;
  if not found then raise exception 'Trade not found'; end if;
  if length(p_patch::text) > 40000 then raise exception 'Too long'; end if;
  select jsonb_object_agg(e.key, e.value) into v from jsonb_each(p_patch) e where e.key = any (f);
  n := jsonb_populate_record(o, coalesce(v, '{}'));
  n.emotional := coalesce(n.emotional, false); n.rule_violations := coalesce(n.rule_violations, '[]'::jsonb);
  perform private.check_trade(n);
  select jsonb_object_agg(k, to_jsonb(o)->k), jsonb_object_agg(k, to_jsonb(n)->k) into b, a from unnest(f) k where to_jsonb(o)->k is distinct from to_jsonb(n)->k;
  if b is not null then
    insert into public.trade_edits (trade_id, before, after) values (p_id, b, a);
    select string_agg(quote_ident(k), ', ') into cols from jsonb_object_keys(b) k;
    execute format('update public.trades t set (%s, updated_at) = (select %s, now() from jsonb_populate_record(null::public.trades, $1)) where t.id = $2', cols, cols) using to_jsonb(n), p_id;
  end if;
  return query select * from public.trades t where t.id = p_id;
end $$;
create function public.set_trade_archived(p_code text, p_id uuid, p_archived boolean) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.trades set archived = coalesce(p_archived, false) where id = p_id and trader_code = p_code;
  if not found then raise exception 'Trade not found'; end if; return true;
end $$;
create function public.my_trade_edits(p_code text, p_id uuid) returns table (edited_at timestamptz, before jsonb, after jsonb) language sql stable security definer set search_path = '' as $$
  select e.edited_at, e.before, e.after from public.trade_edits e join public.trades t on t.id = e.trade_id where e.trade_id = p_id and t.trader_code = p_code order by e.edited_at desc limit 50 $$;
create function public.admin_trade_edits(p_trade_id uuid, p_admin_password text) returns table (edited_at timestamptz, before jsonb, after jsonb) language plpgsql volatile security definer set search_path = '' as $$
begin if private.admin_gate(p_admin_password) then return query select e.edited_at, e.before, e.after from public.trade_edits e where e.trade_id = p_trade_id order by e.edited_at desc limit 50; end if; end $$;

-- Plans, risk rules and open positions, in one call
create function public.my_desk(p_code text) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  return json_build_object(
    'rules', (select to_json(r) from (select risk_per_trade, daily_loss, weekly_loss, max_drawdown, max_open_risk, max_trades, min_rr from public.risk_rules where trader_code = p_code) r),
    'positions', (select coalesce(json_agg(p), '[]'::json) from (select id, instrument, direction, account, entry_price, stop_loss, take_profit, position_size, size_unit, risk_pct, opened_on, opened_at from public.open_positions where trader_code = p_code order by created_at) p),
    'plans', (select coalesce(json_object_agg(d.plan_date, d.plan), '{}'::json) from (select plan_date, plan from public.daily_plans where trader_code = p_code order by plan_date desc limit 400) d));
end $$;
create function public.save_plan(p_code text, p_date date, p_plan jsonb) returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb;
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  if p_date is null or p_date > current_date + 2 or p_date < date '2000-01-01' or jsonb_typeof(p_plan) is distinct from 'object' or length(p_plan::text) > 20000 then raise exception 'Check the plan'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into v from jsonb_each(p_plan) where key in ('prep','econ','bias','why','maxLoss','maxTrades','skip','review','note') and jsonb_typeof(value) in ('string','boolean','number');
  insert into public.daily_plans (trader_code, plan_date, plan) values (p_code, p_date, v) on conflict (trader_code, plan_date) do update set plan = excluded.plan, updated_at = now();
  return true;
end $$;
create function public.save_risk_rules(p_code text, p_rules jsonb) returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.risk_rules;
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  r := jsonb_populate_record(null::public.risk_rules, p_rules); r.trader_code := p_code; r.updated_at := now();
  insert into public.risk_rules values (r.*) on conflict (trader_code) do update set risk_per_trade = excluded.risk_per_trade, daily_loss = excluded.daily_loss, weekly_loss = excluded.weekly_loss,
    max_drawdown = excluded.max_drawdown, max_open_risk = excluded.max_open_risk, max_trades = excluded.max_trades, min_rr = excluded.min_rr, updated_at = now();
  return true;
end $$;
create function public.save_position(p_code text, p_position jsonb) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare r public.open_positions; v_id uuid;
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  if length(p_position::text) > 3000 then raise exception 'Too long'; end if;
  if nullif(p_position->>'id', '') is not null then   -- only the risk, stop and target of an open position change
    update public.open_positions o set risk_pct = coalesce((p_position->>'risk_pct')::numeric, o.risk_pct), stop_loss = coalesce((p_position->>'stop_loss')::numeric, o.stop_loss), take_profit = coalesce((p_position->>'take_profit')::numeric, o.take_profit)
      where o.id = (p_position->>'id')::uuid and o.trader_code = p_code returning o.id into v_id;
    if v_id is null then raise exception 'Position not found'; end if; return v_id;
  end if;
  if (select count(*) from public.open_positions where trader_code = p_code) >= 50 then raise exception 'Too many open positions'; end if;
  r := jsonb_populate_record(null::public.open_positions, p_position);
  if length(btrim(coalesce(r.instrument, ''))) = 0 or coalesce(r.opened_on, current_date) > current_date + 1 then raise exception 'Check the position'; end if;
  insert into public.open_positions (trader_code, instrument, direction, account, entry_price, stop_loss, take_profit, position_size, size_unit, risk_pct, opened_on, opened_at)
    values (p_code, btrim(r.instrument), r.direction, r.account, r.entry_price, r.stop_loss, r.take_profit, r.position_size, r.size_unit, r.risk_pct, coalesce(r.opened_on, current_date), r.opened_at) returning id into v_id;
  return v_id;
end $$;
create function public.remove_position(p_code text, p_id uuid) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin delete from public.open_positions where id = p_id and trader_code = p_code; return found; end $$;

revoke all on function private.trade_fields(), private.own_shot(text), private.check_trade(public.trades) from public, anon, authenticated;
revoke all on function public.update_trade(text, uuid, jsonb), public.set_trade_archived(text, uuid, boolean), public.my_trade_edits(text, uuid), public.admin_trade_edits(uuid, text), public.my_desk(text), public.save_plan(text, date, jsonb), public.save_risk_rules(text, jsonb), public.save_position(text, jsonb), public.remove_position(text, uuid) from public, authenticated;
grant execute on function public.update_trade(text, uuid, jsonb), public.set_trade_archived(text, uuid, boolean), public.my_trade_edits(text, uuid), public.admin_trade_edits(uuid, text), public.my_desk(text), public.save_plan(text, date, jsonb), public.save_risk_rules(text, jsonb), public.save_position(text, jsonb), public.remove_position(text, uuid) to anon;
