-- Admin Dashboard (Overview tab), "Records report": one call feeds the filtered report (4 KPIs, 6 visuals).
-- Counts only: no tracking numbers, subjects, names or people. SECURITY DEFINER on purpose, as in
-- rms_admin_dashboard_daily: under RLS the admin cannot see confidential records, so an invoker function would
-- undercount. Definitions copy rms_admin_dashboard_daily and rms_admin_flow_analytics (20261124000300):
-- finish = first completed/released/archived route; on time = finish Manila day <= due_date (rms_report_on_time);
-- open = the 4 open statuses; late = open and due_date < rms_today().
-- Period: the last p_days full Manila days, ending yesterday; previous = the p_days before that.
-- Filters: p_office = rms_offices.code matched on current_office_id (heat: the office that did the step);
-- p_tx = G2C/G2G/G2B, or 'none' for transaction_type is null. offices[] ignores p_office; by_tx[] ignores p_tx.
-- rms_admin_dashboard_daily stays (not dropped).

create index if not exists rms_routes_created_at_idx on public.rms_routes (created_at);
create index if not exists rms_routes_finished_idx on public.rms_routes (record_id, created_at)
  where status in ('completed', 'released', 'archived');

create or replace function public.rms_admin_dashboard_report(p_days int default 30, p_office text default null, p_tx text default null)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  v_days        int  := case when p_days in (7, 30, 90, 365) then p_days else 30 end;
  v_tx          text := case when p_tx in ('G2C', 'G2G', 'G2B', 'none') then p_tx end;
  v_grain       text;
  v_office      uuid;
  v_office_code text;
  v_office_name text;
  v_now         timestamptz := now();
  v_today       date := public.rms_today();
  v_from_d      date;
  v_to_d        date;
  v_pfrom_d     date;
  v_from        timestamptz;
  v_to          timestamptz;
  v_pfrom       timestamptz;
  v_out         jsonb;
begin
  if public.rms_my_role() is distinct from 'admin' then raise exception 'admins only'; end if;
  v_grain := case v_days when 365 then 'month' when 90 then 'week' else 'day' end;
  if p_office is not null and p_office ~ '^[A-Za-z0-9-]{1,20}$' then
    select o.id, o.code, o.name into v_office, v_office_code, v_office_name
      from public.rms_offices o where o.code = upper(p_office);
  end if;
  v_from_d  := v_today - v_days;          -- first day of the period
  v_to_d    := v_today - 1;               -- last day of the period (yesterday)
  v_pfrom_d := v_today - 2 * v_days;      -- first day of the previous period
  v_from    := v_from_d::timestamp  at time zone 'Asia/Manila';
  v_to      := v_today::timestamp   at time zone 'Asia/Manila';   -- Manila midnight today (exclusive)
  v_pfrom   := v_pfrom_d::timestamp at time zone 'Asia/Manila';
  with
  live as materialized (
    select r.id, r.created_at, r.status, r.due_date, r.current_office_id, r.transaction_type
      from public.rms_records r where r.deleted_at is null),
  fin as materialized (                                    -- uses rms_routes_finished_idx
    select rt.record_id, min(rt.created_at) as fin_at
      from public.rms_routes rt
     where rt.status in ('completed', 'released', 'archived') group by rt.record_id),
  rec as materialized (
    select l.id, l.created_at, l.status, l.due_date, l.current_office_id, l.transaction_type, f.fin_at,
           l.status in ('registered', 'forwarded', 'received', 'under_action') as is_open,
           -- when the record stopped being open (open-over-time line): first finish, never before creation
           -- (back-dated seed rows); a closed record with no finish step counts as closed at creation
           case when f.fin_at is not null then greatest(f.fin_at, l.created_at)
                when l.status not in ('registered', 'forwarded', 'received', 'under_action') then l.created_at end as closed_at,
           (v_office is null or l.current_office_id = v_office) as office_ok,
           (v_tx is null or (v_tx = 'none' and l.transaction_type is null) or l.transaction_type = v_tx) as tx_ok
      from live l left join fin f on f.record_id = l.id),
  sel as materialized (select * from rec where office_ok and tx_ok),
  k as (
    select count(*) filter (where created_at >= v_from  and created_at < v_to)   as logged,
           count(*) filter (where created_at >= v_pfrom and created_at < v_from) as prev_logged,
           count(*) filter (where fin_at >= v_from  and fin_at < v_to)   as finished,
           count(*) filter (where fin_at >= v_pfrom and fin_at < v_from) as prev_finished,
           count(*) filter (where fin_at >= v_from  and fin_at < v_to   and (fin_at at time zone 'Asia/Manila')::date <= due_date) as on_time,
           count(*) filter (where fin_at >= v_from  and fin_at < v_to   and due_date is not null) as with_due,
           count(*) filter (where fin_at >= v_pfrom and fin_at < v_from and (fin_at at time zone 'Asia/Manila')::date <= due_date) as prev_on_time,
           count(*) filter (where fin_at >= v_pfrom and fin_at < v_from and due_date is not null) as prev_with_due,
           count(*) filter (where is_open) as open_now,
           count(*) filter (where is_open and due_date < v_today) as open_late_now,
           count(*) filter (where created_at < v_from and (closed_at is null or closed_at >= v_from)) as open_start,
           count(*) filter (where created_at >= v_to) as today_logged,
           count(*) filter (where fin_at >= v_to) as today_finished
      from sel),
  bk as (
    select g::date as b, greatest(g::date, v_from_d) as start_d
      from generate_series(date_trunc(v_grain, v_from_d::timestamp), date_trunc(v_grain, v_to_d::timestamp),
                           ('1 ' || v_grain)::interval) g),
  ev as (                                                  -- one row per logged / finished / closed event in the period
    select date_trunc(v_grain, created_at at time zone 'Asia/Manila')::date as b, 1 as logged, 0 as finished, 1 as delta
      from sel where created_at >= v_from and created_at < v_to
    union all
    select date_trunc(v_grain, fin_at at time zone 'Asia/Manila')::date, 0, 1, 0
      from sel where fin_at >= v_from and fin_at < v_to
    union all
    select date_trunc(v_grain, closed_at at time zone 'Asia/Manila')::date, 0, 0, -1
      from sel where closed_at >= v_from and closed_at < v_to),
  ev_b as (select b, sum(logged) as logged, sum(finished) as finished, sum(delta) as delta from ev group by b),
  ser as (
    select bk.b, bk.start_d, coalesce(e.logged, 0) as logged, coalesce(e.finished, 0) as finished,
           (select open_start from k) + sum(coalesce(e.delta, 0)) over (order by bk.b) as open_end
      from bk left join ev_b e on e.b = bk.b),
  rec_tx as materialized (select * from rec where tx_ok),
  office_n as (
    select current_office_id as office_id,
           count(*) filter (where is_open) as open_n,
           count(*) filter (where is_open and due_date < v_today) as late_n,
           count(*) filter (where created_at >= v_from and created_at < v_to) as logged_n,
           count(*) filter (where fin_at >= v_from and fin_at < v_to) as finished_n
      from rec_tx group by current_office_id),
  office_rows as (
    select o.code, o.name, coalesce(n.open_n, 0) as open_n, coalesce(n.late_n, 0) as late_n,
           coalesce(n.logged_n, 0) as logged_n, coalesce(n.finished_n, 0) as finished_n
      from public.rms_offices o left join office_n n on n.office_id = o.id
     where o.is_active or coalesce(n.open_n, 0) + coalesce(n.logged_n, 0) + coalesce(n.finished_n, 0) > 0),
  tx_n as (
    select transaction_type as tx,
           count(*) filter (where created_at >= v_from and created_at < v_to) as logged_n,
           count(*) filter (where is_open) as open_n
      from rec where office_ok group by transaction_type),
  tx_rows as (
    select v.ord, v.tx, coalesce(n.logged_n, 0) as logged_n, coalesce(n.open_n, 0) as open_n
      from (values (1, 'G2C'), (2, 'G2G'), (3, 'G2B'), (4, null::text)) v(ord, tx)
      left join tx_n n on n.tx is not distinct from v.tx),
  lp as materialized (select id, status from sel where created_at >= v_from and created_at < v_to),
  rk as (
    select lp.id,
           case lp.status when 'registered' then 1 when 'forwarded' then 2 when 'received' then 3
                          when 'under_action' then 4 else 5 end as now_rank,
           greatest(
             case lp.status when 'registered' then 1 when 'forwarded' then 2 when 'received' then 3
                            when 'under_action' then 4 else 5 end,
             coalesce(max(case rt.status when 'registered' then 1 when 'forwarded' then 2 when 'received' then 3
                                         when 'under_action' then 4 when 'completed' then 5 when 'released' then 5
                                         when 'archived' then 5 end), 1)) as reached
      from lp left join public.rms_routes rt on rt.record_id = lp.id
     group by lp.id, lp.status),
  fun as (
    select s.ord, s.stage,
           count(rk.id) filter (where rk.reached >= s.ord) as reached_n,
           count(rk.id) filter (where rk.now_rank = s.ord) as now_n
      from (values (1, 'registered'), (2, 'forwarded'), (3, 'received'), (4, 'under_action'), (5, 'finished')) s(ord, stage)
      left join rk on true
     group by s.ord, s.stage),
  hr as (                                                  -- uses rms_routes_created_at_idx
    select extract(isodow from (rt.created_at at time zone 'Asia/Manila'))::int as dow,
           extract(hour  from (rt.created_at at time zone 'Asia/Manila'))::int as h
      from public.rms_routes rt join rec_tx x on x.id = rt.record_id
     where rt.created_at >= v_from and rt.created_at < v_to
       and (v_office is null
            or (case when rt.status = 'forwarded' then rt.from_office_id else rt.to_office_id end) = v_office)),
  heat as (
    select dow, case when h < 7 then 0 when h >= 19 then 13 else h - 6 end as band, count(*) as n
      from hr group by 1, 2)
  select jsonb_build_object(
    'as_of', v_now, 'today', to_char(v_today, 'YYYY-MM-DD'), 'days', v_days, 'grain', v_grain,
    'period', jsonb_build_object('from', to_char(v_from_d, 'YYYY-MM-DD'), 'to', to_char(v_to_d, 'YYYY-MM-DD')),
    'prev',   jsonb_build_object('from', to_char(v_pfrom_d, 'YYYY-MM-DD'), 'to', to_char(v_from_d - 1, 'YYYY-MM-DD')),
    'filter', jsonb_build_object(
       'office', case when v_office is null then null else jsonb_build_object('code', v_office_code, 'name', v_office_name) end,
       'tx', v_tx),
    'kpi', (select to_jsonb(k) from k),
    'series', coalesce((select jsonb_agg(jsonb_build_object(
                 'start', to_char(start_d, 'YYYY-MM-DD'), 'logged', logged, 'finished', finished,
                 'open_end', greatest(open_end, 0)) order by b) from ser), '[]'::jsonb),
    'offices', coalesce((select jsonb_agg(jsonb_build_object(
                 'code', code, 'name', name, 'open', open_n, 'open_late', late_n, 'logged', logged_n, 'finished', finished_n)
                 order by open_n desc, name) from office_rows), '[]'::jsonb),
    'by_tx', coalesce((select jsonb_agg(jsonb_build_object('tx', tx, 'logged', logged_n, 'open', open_n) order by ord)
                 from tx_rows), '[]'::jsonb),
    'funnel', coalesce((select jsonb_agg(jsonb_build_object('stage', stage, 'reached', reached_n, 'now', now_n) order by ord)
                 from fun), '[]'::jsonb),
    'heat', jsonb_build_object(
       'max', coalesce((select max(n) from heat), 0),
       'cells', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'band', band, 'n', n)) from heat), '[]'::jsonb)),
    'password_help_open', (select count(*) from public.rms_password_help where handled_at is null)
  ) into v_out;
  return v_out;
end
$$;
comment on function public.rms_admin_dashboard_report(int, text, text) is
  'Admin Dashboard records report: filtered counts for the last p_days (7/30/90/365) Manila days. Admin only, counts only.';
revoke execute on function public.rms_admin_dashboard_report(int, text, text) from public, anon;
grant execute on function public.rms_admin_dashboard_report(int, text, text) to authenticated;
