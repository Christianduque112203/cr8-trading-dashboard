-- 1. Private copy of every table as it was before this work (not reachable from the app)
create table private.backup_20270102_traders         as table public.traders;
create table private.backup_20270102_trades          as table public.trades;
create table private.backup_20270102_watchlist       as table public.watchlist;
create table private.backup_20270102_assignments     as table public.assignments;
create table private.backup_20270102_assignment_done as table public.assignment_done;
create table private.backup_20270102_announcements   as table public.announcements;
alter table private.backup_20270102_traders         enable row level security;
alter table private.backup_20270102_trades          enable row level security;
alter table private.backup_20270102_watchlist       enable row level security;
alter table private.backup_20270102_assignments     enable row level security;
alter table private.backup_20270102_assignment_done enable row level security;
alter table private.backup_20270102_announcements   enable row level security;

-- 2. Limit wrong admin passwords: 10 per address in 15 minutes
create table private.admin_attempts (id bigint generated always as identity primary key, ip text not null, at timestamptz not null default now());
create index admin_attempts_ip_at on private.admin_attempts (ip, at);
alter table private.admin_attempts enable row level security;

create function private.client_ip() returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(btrim(split_part(h->>'x-forwarded-for', ',', 1)), ''), 'unknown')
  from (select nullif(current_setting('request.headers', true), '')::json h) x
$$;

-- 'ok', 'wrong' or 'wait'. Failures must be kept, so callers set a status instead of raising (raising would undo the record).
create function private.admin_check(p text) returns text language plpgsql security definer set search_path = '' as $$
declare v_ip text := coalesce(private.client_ip(), 'unknown'); v_ok boolean;
begin
  perform pg_advisory_xact_lock(hashtext('admin:' || v_ip));
  if (select count(*) from private.admin_attempts a where a.ip = v_ip and a.at > now() - interval '15 minutes') >= 10 then
    perform set_config('response.status', '429', true); return 'wait';
  end if;
  select s.password_hash = extensions.crypt(coalesce(p, ''), s.password_hash) into v_ok from private.admin_settings s where s.id = 1;
  if coalesce(v_ok, false) then
    delete from private.admin_attempts a where a.ip = v_ip; return 'ok';
  end if;
  insert into private.admin_attempts (ip) values (v_ip);
  delete from private.admin_attempts a where a.at < now() - interval '1 day';
  return 'wrong';
end $$;
create function private.admin_gate(p text) returns boolean language plpgsql security definer set search_path = '' as $$
declare r text := private.admin_check(p);
begin
  if r = 'wrong' then perform set_config('response.status', '401', true); end if;
  return r = 'ok';
end $$;
revoke all on function private.client_ip(), private.admin_check(text), private.admin_gate(text) from public, anon, authenticated;

create or replace function public.verify_admin_password(p_admin_password text) returns boolean language sql volatile security definer set search_path = '' as $$ select private.admin_check(p_admin_password) = 'ok' $$;

create or replace function public.admin_assignment_done(p_admin_password text) returns setof public.assignment_done language plpgsql volatile security definer set search_path = '' as $$
begin if private.admin_gate(p_admin_password) then return query select * from public.assignment_done; end if; end $$;
create or replace function public.admin_assignments(p_admin_password text) returns setof public.assignments language plpgsql volatile security definer set search_path = '' as $$
begin if private.admin_gate(p_admin_password) then return query select * from public.assignments a order by a.created_at desc; end if; end $$;
create or replace function public.admin_traders(p_admin_password text) returns setof public.traders language plpgsql volatile security definer set search_path = '' as $$
begin if private.admin_gate(p_admin_password) then return query select * from public.traders t order by t.created_at; end if; end $$;
create or replace function public.admin_trades(p_admin_password text) returns setof public.trades language plpgsql volatile security definer set search_path = '' as $$
begin if private.admin_gate(p_admin_password) then return query select * from public.trades t order by t.trade_date desc; end if; end $$;
create or replace function public.create_trader(p_code text, p_nickname text, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.admin_gate(p_admin_password) then return false; end if;
  if length(coalesce(p_code, '')) < 15 or length(btrim(coalesce(p_nickname, ''))) not between 1 and 60 then raise exception 'Invalid code or nickname'; end if;
  insert into public.traders (code, nickname) values (p_code, p_nickname); return true;
end $$;
create or replace function public.delete_assignment(p_id uuid, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.admin_gate(p_admin_password) then return false; end if;
  delete from public.assignment_done where assignment_id = p_id; delete from public.assignments where id = p_id; return true;
end $$;
create or replace function public.delete_student(p_trader_code text, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.admin_gate(p_admin_password) then return false; end if;
  delete from public.trades where trader_code = p_trader_code; delete from public.watchlist where trader_code = p_trader_code;
  delete from public.assignment_done where trader_code = p_trader_code; delete from public.traders where code = p_trader_code; return true;
end $$;
create or replace function public.delete_trade(p_trade_id uuid, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin if not private.admin_gate(p_admin_password) then return false; end if; delete from public.trades where id = p_trade_id; return true; end $$;
create or replace function public.post_announcement(p_message text, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin if not private.admin_gate(p_admin_password) then return false; end if; insert into public.announcements (message) values (p_message); return true; end $$;
create or replace function public.post_assignment(p_target_code text, p_title text, p_detail text, p_admin_password text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not private.admin_gate(p_admin_password) then return null; end if;
  insert into public.assignments (target_code, title, detail) values (nullif(p_target_code, ''), p_title, p_detail) returning id into new_id; return new_id;
end $$;
create or replace function public.set_trade_reviewed(p_trade_id uuid, p_reviewed boolean, p_admin_password text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin if not private.admin_gate(p_admin_password) then return false; end if; update public.trades set reviewed = p_reviewed where id = p_trade_id; return true; end $$;

-- 3. Student functions that never checked the code, or had no fixed search path
create or replace function public.add_watchlist(p_trader_code text, p_instrument text, p_bias text, p_setup text, p_trigger_note text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not exists (select 1 from public.traders where code = p_trader_code) then raise exception 'Invalid trader code'; end if;
  if length(concat(p_instrument, p_bias, p_setup, p_trigger_note)) > 3000 then raise exception 'Too long'; end if;
  insert into public.watchlist (trader_code, instrument, bias, setup, trigger_note) values (p_trader_code, p_instrument, p_bias, p_setup, p_trigger_note) returning id into new_id; return new_id;
end $$;
create or replace function public.set_watchlist_status(p_id uuid, p_trader_code text, p_status text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('watching', 'taken', 'skipped') then raise exception 'Invalid status'; end if;
  update public.watchlist set status = p_status where id = p_id and trader_code = p_trader_code;
  if not found then raise exception 'Setup not found'; end if; return true;
end $$;
create or replace function public.set_assignment_done(p_assignment_id uuid, p_trader_code text, p_done boolean) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.traders where code = p_trader_code) then raise exception 'Invalid trader code'; end if;
  if not exists (select 1 from public.assignments a where a.id = p_assignment_id and (a.target_code is null or a.target_code = p_trader_code)) then raise exception 'Task not found'; end if;
  if p_done then insert into public.assignment_done (assignment_id, trader_code) values (p_assignment_id, p_trader_code) on conflict (assignment_id, trader_code) do nothing;
  else delete from public.assignment_done where assignment_id = p_assignment_id and trader_code = p_trader_code; end if;
  return true;
end $$;
create or replace function public.set_trader_capital(p_trader_code text, p_capital numeric) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_capital is null or not (p_capital >= 0 and p_capital <= 1000000000) then raise exception 'Invalid amount'; end if;
  update public.traders set starting_capital = p_capital where code = p_trader_code;
  if not found then raise exception 'Invalid trader code'; end if; return true;
end $$;

-- 4. Class data for signed-in students only, already summed up. No ids, no balances, no trade details of other students.
create function public.class_summary(p_code text, p_today date) returns json language plpgsql stable security definer set search_path = '' as $$
declare v_day date := case when p_today between current_date - 1 and current_date + 1 then p_today else current_date end;
begin
  if not exists (select 1 from public.traders where code = p_code) then raise exception 'Invalid trader code'; end if;
  return json_build_object(
    'board', (select coalesce(json_agg(b), '[]'::json) from (
        select tr.nickname, tr.code = p_code as me, count(*)::int as total, (count(*) filter (where not t.emotional))::int as clean,
               (count(*) filter (where t.result = 'loss'))::int as losses, (count(*) filter (where t.result = 'loss' and abs(t.pnl_pct) <= 2))::int as kept
        from public.trades t join public.traders tr on tr.code = t.trader_code group by tr.code, tr.nickname) b),
    'feed', (select coalesce(json_agg(f), '[]'::json) from (select t.instrument, t.result from public.trades t order by t.created_at desc nulls last limit 8) f),
    'today', (select json_build_object('trades', count(*), 'clean', count(*) filter (where not t.emotional)) from public.trades t where t.trade_date = v_day),
    'top', (select json_build_object('name', x.k, 'count', x.n) from (select upper(t.instrument) k, count(*) n from public.trades t where t.trade_date = v_day and t.instrument is not null group by 1 order by 2 desc, 1 limit 1) x),
    'capital', (select json_build_object('total', case when count(*) >= 3 then sum(tr.starting_capital) end, 'traders', count(*)) from public.traders tr where tr.starting_capital > 0));
end $$;
revoke all on function public.class_summary(text, date) from public, authenticated;
grant execute on function public.class_summary(text, date) to anon;

-- 5. Screenshots: images only, 10 MB at most, and only into a real student's folder
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','image/heic','image/heif','image/avif'] where id = 'trade-screenshots';
create function public.is_trader_folder(p_folder text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.traders where public_id = p_folder) $$;
revoke all on function public.is_trader_folder(text) from public, authenticated;
grant execute on function public.is_trader_folder(text) to anon;
drop policy "Anyone can upload screenshots" on storage.objects;
create policy "Students upload screenshots to their own folder" on storage.objects for insert to anon
  with check (bucket_id = 'trade-screenshots' and array_length(storage.foldername(name), 1) = 1 and public.is_trader_folder((storage.foldername(name))[1]));
