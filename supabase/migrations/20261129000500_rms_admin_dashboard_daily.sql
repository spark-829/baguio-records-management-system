-- Admin Dashboard (Overview tab): daily counts for 2 x 28 Manila days before today, in one call.
-- Counts only: no names, no record details. SECURITY DEFINER on purpose. Under RLS the admin cannot see
-- confidential records (rms_records_select), so an invoker function would undercount; rms_admin_security_summary
-- returns the same kind of counts the same way. Definitions copy rms_admin_security_summary and
-- rms_admin_flow_analytics (20261124000300_rms_admin_hub) so the figures agree across pages.
-- Window: rms_today() - 2*days .. rms_today() - 1 (today excluded), oldest first, zero-filled.
create or replace function public.rms_admin_dashboard_daily(p_days int default 28)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  v_days  int := case when p_days in (14, 28) then p_days else 28 end;
  v_now   timestamptz := now();
  v_today date := public.rms_today();
  v_first date;
  v_split date;
  v_from  timestamptz;
  v_to    timestamptz;
  v_out   jsonb;
begin
  if public.rms_my_role() is distinct from 'admin' then raise exception 'admins only'; end if;
  v_first := v_today - 2 * v_days;
  v_split := v_today - v_days;                               -- first day of the current window
  v_from  := v_first::timestamp at time zone 'Asia/Manila';  -- Manila midnight of the first day
  v_to    := v_today::timestamp at time zone 'Asia/Manila';  -- Manila midnight today (exclusive)
  with
  cal as (select v_first + g as day from generate_series(0, 2 * v_days - 1) g),
  ev as materialized (                                       -- uses rms_access_log_event_created_idx
    select a.event, a.user_id,
           (a.created_at at time zone 'Asia/Manila')::date as day,
           public.rms_after_hours(a.created_at) as after_hours,
           coalesce(r.confidentiality = 'confidential', false) as confidential
      from public.rms_access_log a left join public.rms_records r on r.id = a.record_id
     where a.event in ('login_success', 'login_failed', 'view_record', 'download')
       and a.created_at >= v_from and a.created_at < v_to),
  ev_d as (
    select day,
           count(distinct user_id) filter (where event = 'login_success') as signed_in,
           count(*) filter (where event = 'login_failed') as login_failed,
           count(*) filter (where event = 'view_record' and confidential) as confidential_opened,
           count(*) filter (where event = 'download') as downloads,
           count(*) filter (where event = 'view_record' and after_hours) as after_hours
      from ev group by day),
  live as materialized (select id, created_at, status, due_date from public.rms_records where deleted_at is null),
  logged_d as (
    select (created_at at time zone 'Asia/Manila')::date as day, count(*) as logged
      from live where created_at >= v_from group by 1),
  fin as materialized (
    select rt.record_id, min(rt.created_at) as fin_at
      from public.rms_routes rt join live l on l.id = rt.record_id
     where rt.status in ('completed','released','archived') group by rt.record_id),
  fin_rec as materialized (
    select f.fin_at, (f.fin_at at time zone 'Asia/Manila')::date as day, l.due_date,
           (f.fin_at at time zone 'Asia/Manila')::date <= l.due_date as on_time   -- same rule as rms_report_on_time
      from fin f join live l on l.id = f.record_id where f.fin_at >= v_from),
  fin_d as (
    select day, count(*) as finished,
           count(*) filter (where on_time) as finished_on_time,
           count(*) filter (where due_date is not null) as finished_with_due
      from fin_rec group by day)
  select jsonb_build_object(
    'as_of', v_now, 'days', v_days,
    'open_now', (select count(*) from live where status in ('registered','forwarded','received','under_action')),  -- = open_rows
    'today', jsonb_build_object(
       'logged',   (select count(*) from live where created_at >= v_to),
       'finished', (select count(*) from fin_rec where fin_at >= v_to)),
    'signed_in_people',      (select count(distinct user_id) from ev where event = 'login_success' and day >= v_split),
    'prev_signed_in_people', (select count(distinct user_id) from ev where event = 'login_success' and day <  v_split),
    'password_help_open', (select count(*) from public.rms_password_help where handled_at is null),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
        'day', to_char(c.day, 'YYYY-MM-DD'),
        'signed_in', coalesce(e.signed_in, 0), 'login_failed', coalesce(e.login_failed, 0),
        'confidential_opened', coalesce(e.confidential_opened, 0), 'downloads', coalesce(e.downloads, 0),
        'after_hours', coalesce(e.after_hours, 0),
        'logged', coalesce(lg.logged, 0), 'finished', coalesce(f.finished, 0),
        'finished_on_time', coalesce(f.finished_on_time, 0), 'finished_with_due', coalesce(f.finished_with_due, 0)) order by c.day)
      from cal c
      left join ev_d e on e.day = c.day
      left join logged_d lg on lg.day = c.day
      left join fin_d f on f.day = c.day), '[]'::jsonb)
  ) into v_out;
  return v_out;
end
$$;
comment on function public.rms_admin_dashboard_daily(int) is 'Admin Dashboard: daily counts for 2 x p_days (14 or 28) Manila days before today. Admin only, counts only.';
revoke execute on function public.rms_admin_dashboard_daily(int) from public, anon;
grant execute on function public.rms_admin_dashboard_daily(int) to authenticated;
