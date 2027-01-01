-- The app connects as anon and nothing else. Name that role instead of "everyone".
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'public' loop
    execute format('revoke all on function %s from public, authenticated', f.s);
    if f.n not in ('community_traders', 'community_trades') then execute format('grant execute on function %s to anon', f.s); end if;
  end loop; end $$;
