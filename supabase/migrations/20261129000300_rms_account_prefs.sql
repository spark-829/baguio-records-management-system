-- My account menu and My settings (2026-11-29). Preferences live in cookies (no table); only these database parts:
--  a. rms_my_alerts_v2: the bell with the person's choices (to receive on/off, due soon on/off and days 1..14).
--     Late records are always included. rms_my_alerts stays for the previous app.
--  b. rms_search_records_v6: v5 (20261126000100) plus p_sort ('newest' default, 'due', 'updated'). v5 stays.
--  c. rms_my_activity: the signed-in person's own sign-ins and actions (last p_days days). Security definer, own rows
--     only, tracking numbers and office codes only, never subjects.
--  d. rms_log_event also accepts 'password_changed' and 'signout_others' (latest definition; was 20261121000100).
--  e. Index rms_audit_log (actor_id, created_at desc) for c.
-- Idempotent: create or replace, if not exists. No DROP or DELETE.

-- a. Bell v2 -------------------------------------------------------------------------------------
create or replace function public.rms_my_alerts_v2(
  p_limit int default 8, p_due_days int default 7, p_show_receive boolean default true, p_show_due boolean default true)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with s as (
    select public.rms_today() as today,
           least(greatest(coalesce(p_due_days, 7), 1), 14) as days,
           coalesce(p_show_receive, true) as show_receive,
           coalesce(p_show_due, true) as show_due
  ), mine as materialized (
    select r.id, r.tracking_no, r.subject, r.status, r.due_date, r.updated_at,
           (s.show_receive and r.status = 'forwarded') as to_receive,
           coalesce(r.due_date < s.today, false) as late,
           coalesce(s.show_due and r.due_date >= s.today and r.due_date <= s.today + s.days, false) as due_soon
      from public.rms_records r
     cross join s
     where r.deleted_at is null
       and r.current_office_id = (select public.rms_my_office())
       and r.status in ('registered', 'forwarded', 'received', 'under_action')
       and ((s.show_receive and r.status = 'forwarded')
            or r.due_date < s.today
            or (s.show_due and r.due_date >= s.today and r.due_date <= s.today + s.days))
  )
  select jsonb_build_object(
    'count', (select count(*) from mine),
    'to_receive', (select count(*) from mine where to_receive),
    'late', (select count(*) from mine where late),
    'due_soon', (select count(*) from mine where due_soon),
    'due_days', (select days from s),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc)
             from (select id, tracking_no, subject, status, due_date, to_receive, late, due_soon, updated_at
                     from mine order by updated_at desc
                    limit greatest(least(coalesce(p_limit, 8), 20), 0)) x), '[]'::jsonb))
$$;
revoke execute on function public.rms_my_alerts_v2(int, int, boolean, boolean) from public, anon;
grant execute on function public.rms_my_alerts_v2(int, int, boolean, boolean) to authenticated;

-- b. Search v6 = v5 + p_sort ----------------------------------------------------------------------
create or replace function public.rms_search_records_v6(
  p_q text default null,
  p_person text default null,
  p_direction public.rms_direction default null,
  p_status public.rms_status default null,
  p_office_code text default null,
  p_doc_type text default null,
  p_from date default null,
  p_to date default null,
  p_overdue boolean default false,
  p_limit int default 50,
  p_exclude_confidential boolean default false,
  p_tx text default null,
  p_box_code text default null,
  p_intake text default null,
  p_open boolean default false,
  p_here boolean default false,
  p_priority public.rms_priority default null,
  p_sort text default 'newest'
)
returns table (
  id uuid, tracking_no text, direction public.rms_direction, subject text, status public.rms_status,
  priority public.rms_priority, confidentiality public.rms_confidentiality, document_type text,
  current_office text, origin_office text, sender text, recipient text, created_by_name text,
  created_at timestamptz, due_date date, ai_summary text, rank real,
  sender_name text, sender_org text, recipient_name text, recipient_org text,
  transaction_type text, reference_no text, intake_window boolean
)
language sql stable security invoker set search_path = '' as $$
  with a as (
    select left(p_q, 200) as q, left(p_person, 100) as person, left(p_doc_type, 100) as doc_type,
           left(p_office_code, 20) as office_code, left(p_tx, 40) as tx, left(p_box_code, 40) as box_code,
           case when p_sort in ('due', 'updated') then p_sort else 'newest' end as sort_key
  ), q as (
    select case when nullif(trim(a.q), '') is null then null
           else websearch_to_tsquery('english', a.q) || websearch_to_tsquery('simple', a.q) end as tsq
      from a
  )
  select r.id, r.tracking_no, r.direction, r.subject, r.status, r.priority, r.confidentiality,
         dt.name, co.code, oo.code,
         concat_ws(', ', r.sender_name, r.sender_org), concat_ws(', ', r.recipient_name, r.recipient_org),
         p.full_name, r.created_at, r.due_date, r.ai_summary,
         case when q.tsq is null then 0 else ts_rank(r.search, q.tsq) end::real,
         r.sender_name, r.sender_org, r.recipient_name, r.recipient_org,
         r.transaction_type, r.reference_no, r.intake_window
  from public.rms_records r
  cross join a
  cross join q
  join public.rms_document_types dt on dt.id = r.document_type_id
  join public.rms_offices co on co.id = r.current_office_id
  join public.rms_offices oo on oo.id = r.origin_office_id
  left join public.rms_profiles p on p.id = r.created_by
  where r.deleted_at is null
    and (not p_exclude_confidential or r.confidentiality <> 'confidential')
    and (q.tsq is null or r.search @@ q.tsq or r.subject ilike '%' || a.q || '%' or r.tracking_no ilike a.q || '%'
         or lower(r.reference_no) like lower(btrim(a.q)) || '%')
    and (a.person is null or concat_ws(' ', r.sender_name, r.sender_org, r.recipient_name, r.recipient_org, p.full_name) ilike '%' || a.person || '%'
         or exists (select 1 from public.rms_routes rt join public.rms_profiles ap on ap.id = rt.acted_by
                    where rt.record_id = r.id and ap.full_name ilike '%' || a.person || '%'))
    and (p_direction is null or r.direction = p_direction)
    and (p_status is null or r.status = p_status)
    and (a.office_code is null or co.code = upper(a.office_code) or (not p_here and oo.code = upper(a.office_code)))
    and (a.doc_type is null or dt.name ilike '%' || a.doc_type || '%')
    and (p_from is null or r.created_at >= (p_from::timestamp at time zone 'Asia/Manila'))
    and (p_to is null or r.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila'))
    and (not p_overdue or (r.due_date < public.rms_today() and r.status not in ('completed', 'released', 'archived')))
    and (a.tx is null or r.transaction_type = a.tx)
    and (a.box_code is null or r.box_id = (select b.id from public.rms_boxes b where b.code = upper(trim(a.box_code))))
    and (p_intake is null
         or (p_intake = 'window' and r.intake_window)
         or (p_intake = 'desk' and r.direction = 'incoming' and not coalesce(r.intake_window, false)))
    and (not p_open or r.status not in ('completed', 'released', 'archived'))
    and (p_priority is null or r.priority = p_priority)
  -- Text searches stay best match first (rank is 0 for every row without text); then the person's chosen order.
  order by 17 desc,
           case when a.sort_key = 'due' then r.status in ('completed', 'released', 'archived') end asc,
           case when a.sort_key = 'due' then r.due_date end asc nulls last,
           case when a.sort_key = 'updated' then r.updated_at end desc nulls last,
           r.created_at desc
  limit least(greatest(p_limit, 1), 200)
$$;
revoke execute on function public.rms_search_records_v6 from public, anon;
grant execute on function public.rms_search_records_v6 to authenticated;

-- c. My recent activity ---------------------------------------------------------------------------
create index if not exists rms_audit_log_actor_created_idx on public.rms_audit_log (actor_id, created_at desc);

create or replace function public.rms_my_activity(p_limit int default 50, p_days int default 30)
returns table (at timestamptz, kind text, tracking_no text, office text, ip text, user_agent text)
language sql stable security definer set search_path = '' as $$
  with me as (
    select auth.uid() as uid,
           now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90)) as since
     where auth.uid() is not null
       and public.rms_my_role() is not null
  ), acc as (
    select a.created_at as at_, a.event as kind_, r.tracking_no as tn_, null::text as office_,
           a.ip as ip_, a.user_agent as ua_
      from me
      join public.rms_access_log a on a.user_id = me.uid and a.created_at >= me.since
      left join public.rms_records r on r.id = a.record_id
     where a.event in ('login_success', 'login_failed', 'account_locked', 'logout', 'idle_logout',
                       'mfa_verified', 'view_record', 'download')
  ), aud as (
    select l.created_at as at_,
           case
             when l.table_name = 'rms_records' then 'registered'
             when l.table_name = 'rms_routes' then
               case l.new_data ->> 'status' when 'forwarded' then 'forwarded' when 'received' then 'received' else 'route_other' end
             else l.table_name
           end as kind_,
           r.tracking_no as tn_,
           o.code as office_,
           l.ip as ip_, l.user_agent as ua_
      from me
      join public.rms_audit_log l on l.actor_id = me.uid and l.created_at >= me.since
      -- CASE casts only the rows of these two tables, whose ids are always uuids
      left join public.rms_records r on r.id = case l.table_name
             when 'rms_records' then l.row_id::uuid
             when 'rms_routes' then (l.new_data ->> 'record_id')::uuid end
      left join public.rms_offices o on o.id = case
             when l.table_name = 'rms_routes' and l.new_data ->> 'status' = 'forwarded'
             then (l.new_data ->> 'to_office_id')::uuid end
     where (l.table_name in ('rms_records', 'rms_routes') and l.action = 'INSERT')
        or l.table_name in ('password_changed', 'signout_others')
  )
  select x.at_, x.kind_, x.tn_, x.office_, x.ip_, x.ua_
    from (select * from acc union all select * from aud) x
   order by x.at_ desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;
revoke execute on function public.rms_my_activity(int, int) from public, anon;
grant execute on function public.rms_my_activity(int, int) to authenticated;

-- d. App events: account changes ------------------------------------------------------------------
create or replace function public.rms_log_event(p_table text, p_row_id text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.rms_my_role() is null then
    raise exception 'not an RMS user';
  end if;
  if p_table not in ('ai_chat', 'ai_intake', 'ai_summary', 'ai_search', 'export_csv', 'password_changed', 'signout_others') then
    raise exception 'unknown event';
  end if;
  insert into public.rms_audit_log (table_name, row_id, action, new_data, actor_id)
  values (p_table, left(p_row_id, 100), 'INSERT', p_data, auth.uid());
end $$;
revoke execute on function public.rms_log_event from public, anon;
grant execute on function public.rms_log_event to authenticated;
