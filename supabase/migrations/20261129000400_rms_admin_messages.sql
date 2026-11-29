-- Help centre contact form (Vic, 2026-11-30): people write to the administrator inside the sign-in page and the
-- Help page instead of opening a mail program.
--  rms_admin_messages: admin-read, append-only except the handled fields, audit trigger.
--  rms_send_admin_message: anyone (signed in or not), validated, rate-limited, returns 'sent' | 'limit' | 'invalid'.
--  rms_admin_message_done: the administrator marks a message handled.
-- DPA: the form warns against record content and the app masks ID-like numbers; messages are capped at 1000 characters.
-- Idempotent: create ... if not exists, create or replace, DO blocks. No DROP or DELETE.

create table if not exists public.rms_admin_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references public.rms_profiles (id),
  name text check (name is null or char_length(name) <= 100),
  reply_to text check (reply_to is null or char_length(reply_to) <= 254),
  topic text not null check (topic in ('signin', 'account', 'document', 'problem', 'other')),
  message text not null check (char_length(message) between 5 and 1000),
  page text check (page is null or page in ('/login', '/help')),
  ip text,
  user_agent text,
  handled_at timestamptz,
  handled_by uuid references public.rms_profiles (id)
);
create index if not exists rms_admin_messages_open_idx on public.rms_admin_messages (created_at desc) where handled_at is null;
create index if not exists rms_admin_messages_user_idx on public.rms_admin_messages (user_id, created_at desc);
create index if not exists rms_admin_messages_ip_idx on public.rms_admin_messages (ip, created_at desc);

alter table public.rms_admin_messages enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rms_admin_messages' and policyname = 'rms_admin_messages_select') then
    create policy rms_admin_messages_select on public.rms_admin_messages for select to authenticated
      using ((select public.rms_my_role()) = 'admin');
  end if;
end $$;
-- No insert, update or delete policies: rows are written only by the two functions below.
revoke insert, update, delete on public.rms_admin_messages from anon, authenticated;

-- Only the handled fields may change, once; rows are never deleted.
create or replace function public.rms_admin_messages_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'messages to the administrator cannot be deleted'; end if;
  if old.handled_at is not null
     or new.id <> old.id or new.created_at <> old.created_at or new.user_id is distinct from old.user_id
     or new.name is distinct from old.name or new.reply_to is distinct from old.reply_to
     or new.topic <> old.topic or new.message <> old.message or new.page is distinct from old.page
     or new.ip is distinct from old.ip or new.user_agent is distinct from old.user_agent then
    raise exception 'only an open message can be marked handled';
  end if;
  return new;
end $$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'rms_admin_messages_guard' and tgrelid = 'public.rms_admin_messages'::regclass) then
    create trigger rms_admin_messages_guard before update or delete on public.rms_admin_messages
      for each row execute function public.rms_admin_messages_guard();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'rms_audit_admin_messages' and tgrelid = 'public.rms_admin_messages'::regclass) then
    create trigger rms_audit_admin_messages after insert or update or delete on public.rms_admin_messages
      for each row execute function public.rms_audit();
  end if;
end $$;

-- Anyone may write. Limits per hour: 5 per signed-in person, 5 per network address, 300 in all.
create or replace function public.rms_send_admin_message(
  p_topic text, p_message text, p_name text default null, p_reply_to text default null, p_page text default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_topic text := trim(coalesce(p_topic, ''));
  v_message text := trim(coalesce(p_message, ''));
  v_name text := nullif(trim(coalesce(p_name, '')), '');
  v_reply text := nullif(trim(coalesce(p_reply_to, '')), '');
  v_page text := trim(coalesce(p_page, ''));
  v_uid uuid := auth.uid();
  v_ip text := public.rms_client_ip();
begin
  if v_uid is not null and public.rms_my_role() is null then
    v_uid := null;
  end if;
  if v_topic not in ('signin', 'account', 'document', 'problem', 'other')
     or char_length(v_message) < 5 or char_length(v_message) > 1000
     or char_length(coalesce(v_name, '')) > 100 or char_length(coalesce(v_reply, '')) > 254 then
    return 'invalid';
  end if;
  if v_uid is null and (char_length(coalesce(v_name, '')) < 2 or char_length(coalesce(v_reply, '')) < 5) then
    return 'invalid';
  end if;
  if v_page not in ('/login', '/help') then v_page := null; end if;

  if v_uid is not null
     and (select count(*) from public.rms_admin_messages where user_id = v_uid and created_at > now() - interval '1 hour') >= 5 then
    return 'limit';
  end if;
  if v_ip is not null
     and (select count(*) from public.rms_admin_messages where ip = v_ip and created_at > now() - interval '1 hour') >= 5 then
    return 'limit';
  end if;
  if (select count(*) from public.rms_admin_messages where created_at > now() - interval '1 hour') >= 300 then
    return 'limit';
  end if;

  -- Signed-in people are known from their profile, so no name or contact is stored.
  insert into public.rms_admin_messages (user_id, name, reply_to, topic, message, page, ip, user_agent)
  values (
    v_uid,
    case when v_uid is null then v_name else null end,
    case when v_uid is null then v_reply else null end,
    v_topic, v_message, v_page, v_ip, left(public.rms_request_header('x-rms-user-agent'), 400)
  );
  return 'sent';
end $$;
revoke all on function public.rms_send_admin_message(text, text, text, text, text) from public;
grant execute on function public.rms_send_admin_message(text, text, text, text, text) to anon, authenticated;

create or replace function public.rms_admin_message_done(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.rms_my_role() is distinct from 'admin' then raise exception 'administrators only'; end if;
  update public.rms_admin_messages set handled_at = now(), handled_by = auth.uid()
  where id = p_id and handled_at is null;
end $$;
revoke all on function public.rms_admin_message_done(bigint) from public, anon;
grant execute on function public.rms_admin_message_done(bigint) to authenticated;
