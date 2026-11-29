-- Role review follow-up 2026-11-29 (Vic: "yes" to a masked audit view). Idempotent. No DROP or DELETE.
-- Administrators no longer read the raw audit entries of confidential records, even straight from the API.
-- The audit rows themselves are never changed (the hash chain stays intact); only what an admin can read is.
--
-- * rms_audit_touches_confidential(): true when an audit entry belongs to a confidential record (the record row,
--   its routing steps, files, copy requests, deliveries, downloads, AI summary, or an assistant question that
--   read it). A record that is confidential now, or was confidential in that entry, counts.
-- * rms_audit_select: auditors read everything; admins read every entry except those.
-- * rms_audit_entries(): what the Audit log page reads. Admins get those entries with the contents replaced by
--   {tracking_no or record_id, confidentiality, masked}, so they still see who did what and when.

create or replace function public.rms_audit_touches_confidential(p_table text, p_row_id text, p_old jsonb, p_new jsonb)
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  with d as (
    select coalesce(p_new, p_old) as j,
           case when p_row_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_row_id::uuid end as row_uuid
  ), ids as (
    select case when d.j ->> 'record_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (d.j ->> 'record_id')::uuid end as rec,
           case when d.j ->> 'source_record_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (d.j ->> 'source_record_id')::uuid end as src
    from d
  )
  select case
    when p_table = 'rms_records' then
      coalesce(p_old ->> 'confidentiality', '') = 'confidential'
      or coalesce(p_new ->> 'confidentiality', '') = 'confidential'
      or exists (select 1 from public.rms_records r, d where r.id = d.row_uuid and r.confidentiality = 'confidential')
    when p_table = 'ai_summary' then
      exists (select 1 from public.rms_records r, d where r.id = d.row_uuid and r.confidentiality = 'confidential')
    when p_table = 'ai_chat' then
      exists (select 1 from public.rms_records r, d
              where r.confidentiality = 'confidential'
                and r.tracking_no in (select jsonb_array_elements_text(case when jsonb_typeof(d.j -> 'records') = 'array' then d.j -> 'records' else '[]'::jsonb end)))
    else
      exists (select 1 from public.rms_records r, ids where r.confidentiality = 'confidential' and r.id in (ids.rec, ids.src))
  end
$function$;
revoke all on function public.rms_audit_touches_confidential(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.rms_audit_touches_confidential(text, text, jsonb, jsonb) to authenticated;

alter policy rms_audit_select on public.rms_audit_log
  using (
    (select public.rms_is_auditor())
    or ((select public.rms_my_role()) = 'admin' and not public.rms_audit_touches_confidential(table_name, row_id, old_data, new_data))
  );

create or replace function public.rms_audit_entries(p_table text default null, p_limit int default 50)
returns table(id bigint, table_name text, row_id text, action text, old_data jsonb, new_data jsonb, actor_id uuid, created_at timestamptz, ip text)
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  v_auditor boolean := public.rms_is_auditor();
begin
  if public.rms_my_role() is distinct from 'admin' and not v_auditor then raise exception 'admins and auditors only'; end if;
  return query
    with top as (
      select a.id, a.table_name, a.row_id, a.action, a.old_data, a.new_data, a.actor_id, a.created_at, a.ip
      from public.rms_audit_log a
      where p_table is null or a.table_name = left(p_table, 60)
      order by a.created_at desc
      limit least(greatest(coalesce(p_limit, 50), 1), 500)
    ), marked as (
      select t.*, (not v_auditor and public.rms_audit_touches_confidential(t.table_name, t.row_id, t.old_data, t.new_data)) as hide
      from top t
    )
    select m.id, m.table_name, m.row_id, m.action,
           case when m.hide and m.old_data is not null then jsonb_strip_nulls(jsonb_build_object(
             'tracking_no', coalesce(m.new_data, m.old_data) ->> 'tracking_no',
             'record_id', coalesce(m.new_data, m.old_data) ->> 'record_id',
             'confidentiality', 'confidential', 'masked', true)) else m.old_data end,
           case when m.hide and m.new_data is not null then jsonb_strip_nulls(jsonb_build_object(
             'tracking_no', coalesce(m.new_data, m.old_data) ->> 'tracking_no',
             'record_id', coalesce(m.new_data, m.old_data) ->> 'record_id',
             'confidentiality', 'confidential', 'masked', true)) else m.new_data end,
           m.actor_id, m.created_at, m.ip
    from marked m
    order by m.created_at desc;
end $function$;
revoke all on function public.rms_audit_entries(text, int) from public, anon;
grant execute on function public.rms_audit_entries(text, int) to authenticated;
