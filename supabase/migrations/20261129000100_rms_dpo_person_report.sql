-- Role review follow-up 2026-11-29 (Vic: "do it"): the Data Privacy Officer (head of the City Legal Office)
-- may run "who viewed this person's records" for Data Privacy Act requests. Idempotent. No DROP or DELETE.
-- Only the person report opens to the DPO; the full access log and audit log stay admin and auditor only.

create or replace function public.rms_is_dpo()
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce(public.rms_my_role() = 'dept_head', false)
     and exists (
       select 1 from public.rms_profiles p
       join public.rms_offices o on o.id = p.office_id and o.is_active
       where p.id = (select auth.uid()) and p.is_active and o.code = 'CLO'
     )
$function$;
revoke all on function public.rms_is_dpo() from public, anon;
grant execute on function public.rms_is_dpo() to authenticated;

-- Latest rms_person_access_report: adds the DPO. Admins still see confidential subjects as "(confidential)"
-- (20261126000600); auditors and the DPO see them, since answering the request needs the record.
create or replace function public.rms_person_access_report(p_person text)
returns table(tracking_no text, subject text, record_id uuid, event text, accessed_by text, ip text, accessed_at timestamptz)
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  v_full boolean := public.rms_is_auditor() or public.rms_is_dpo();
begin
  if public.rms_my_role() is distinct from 'admin' and not v_full then raise exception 'admins, auditors and the Data Privacy Officer only'; end if;
  if length(coalesce(trim(p_person), '')) < 3 then raise exception 'enter at least 3 letters of the name'; end if;
  return query
    select r.tracking_no,
           case when r.confidentiality = 'confidential' and not v_full then '(confidential)' else r.subject end,
           r.id, coalesce(a.detail ->> 'via', a.event), coalesce(pr.full_name, a.email), a.ip, a.created_at
    from public.rms_records r
    join public.rms_access_log a on a.record_id = r.id
    left join public.rms_profiles pr on pr.id = a.user_id
    where concat_ws(' ', r.sender_name, r.sender_org, r.recipient_name, r.recipient_org) ilike '%' || trim(left(p_person, 100)) || '%'
    order by a.created_at desc
    limit 500;
end $function$;
