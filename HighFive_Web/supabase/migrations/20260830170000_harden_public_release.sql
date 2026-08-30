-- Public-release security boundary. Browser and registration calls now arrive
-- through the Next.js server with a Supabase secret key. Only receiver-code
-- capability RPCs remain callable by the anonymous Specs runtime.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.highfive_rate_limits (
  scope text not null,
  identifier_hash text not null,
  window_started_at timestamptz not null,
  request_count integer not null,
  updated_at timestamptz not null,
  primary key (scope, identifier_hash),
  constraint highfive_rate_limits_scope_valid check (
    char_length(scope) between 1 and 64 and scope ~ '^[a-z0-9_]+$'
  ),
  constraint highfive_rate_limits_hash_valid check (
    identifier_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint highfive_rate_limits_count_valid check (request_count >= 1)
);

revoke all on table private.highfive_rate_limits from public, anon, authenticated;

create or replace function public.highfive_take_rate_limit(
  p_scope text,
  p_identifier_hash text,
  p_window_seconds integer,
  p_limit integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_at timestamptz := clock_timestamp();
  state private.highfive_rate_limits%rowtype;
  window_interval interval;
begin
  if p_scope is null or p_scope !~ '^[a-z0-9_]{1,64}$'
    or p_identifier_hash is null or p_identifier_hash !~ '^[0-9a-f]{64}$'
    or p_window_seconds not between 1 and 3600
    or p_limit not between 1 and 10000
  then
    raise exception 'Invalid rate-limit request' using errcode = '22023';
  end if;

  window_interval := p_window_seconds * interval '1 second';

  insert into private.highfive_rate_limits as limits (
    scope, identifier_hash, window_started_at, request_count, updated_at
  ) values (
    p_scope, p_identifier_hash, now_at, 1, now_at
  )
  on conflict (scope, identifier_hash) do update set
    window_started_at = case
      when limits.window_started_at <= now_at - window_interval then now_at
      else limits.window_started_at
    end,
    request_count = case
      when limits.window_started_at <= now_at - window_interval then 1
      else limits.request_count + 1
    end,
    updated_at = now_at
  returning * into state;

  allowed := state.request_count <= p_limit;
  remaining := greatest(0, p_limit - state.request_count);
  retry_after_seconds := greatest(
    1,
    ceil(extract(epoch from (state.window_started_at + window_interval - now_at)))::integer
  );
  return next;
end;
$$;

-- The historical receiver-code and raw-send RPCs are no longer used.
drop function if exists public.highfive_receive_next_relay(text);
drop function if exists public.highfive_send_relay(uuid, text, text, text, text, text);

-- Voice objects are private. Only the server role uploads, deletes, and signs.
update storage.buckets
set
  public = false,
  file_size_limit = 4194304,
  allowed_mime_types = array['audio/wav']
where id = 'hey-voice-notes';

drop policy if exists hey_voice_notes_anon_insert on storage.objects;

-- Pin every retained SECURITY DEFINER function to an empty search path.
alter function public.highfive_open_relay(uuid, text) set search_path = '';
alter function public.highfive_get_invite(text) set search_path = '';
alter function public.highfive_upsert_presence(uuid, text, text, text, text) set search_path = '';
alter function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) set search_path = '';
alter function public.highfive_send_invite_voice_relay(uuid, uuid, text, text, text, text, text, integer) set search_path = '';
alter function public.highfive_list_conversation(text, uuid) set search_path = '';
alter function public.highfive_receive_presence_snapshot(text, integer) set search_path = '';
alter function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) set search_path = '';
alter function public.highfive_register_device(uuid) set search_path = '';
alter function public.highfive_set_device_display_name(uuid, text) set search_path = '';

-- Remove PostgreSQL's default PUBLIC function execution grant for future work.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges in schema public revoke execute on functions from authenticated;

-- Web and registration functions are server-only.
revoke all on function public.highfive_get_invite(text) from public, anon, authenticated;
revoke all on function public.highfive_upsert_presence(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.highfive_send_invite_voice_relay(uuid, uuid, text, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.highfive_list_conversation(text, uuid) from public, anon, authenticated;
revoke all on function public.highfive_register_device(uuid) from public, anon, authenticated;
revoke all on function public.highfive_set_device_display_name(uuid, text) from public, anon, authenticated;
revoke all on function public.highfive_take_rate_limit(text, text, integer, integer) from public, anon, authenticated;

grant execute on function public.highfive_get_invite(text) to service_role;
grant execute on function public.highfive_upsert_presence(uuid, text, text, text, text) to service_role;
grant execute on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) to service_role;
grant execute on function public.highfive_send_invite_voice_relay(uuid, uuid, text, text, text, text, text, integer) to service_role;
grant execute on function public.highfive_list_conversation(text, uuid) to service_role;
grant execute on function public.highfive_register_device(uuid) to service_role;
grant execute on function public.highfive_set_device_display_name(uuid, text) to service_role;
grant execute on function public.highfive_take_rate_limit(text, text, integer, integer) to service_role;

-- Specs retains only operations scoped by its unguessable receiver capability.
revoke all on function public.highfive_receive_presence_snapshot(text, integer) from public, authenticated;
revoke all on function public.highfive_open_relay(uuid, text) from public, authenticated;
revoke all on function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) from public, authenticated;
grant execute on function public.highfive_receive_presence_snapshot(text, integer) to anon, service_role;
grant execute on function public.highfive_open_relay(uuid, text) to anon, service_role;
grant execute on function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) to anon, service_role;

comment on function public.highfive_take_rate_limit(text, text, integer, integer) is
  'Atomically enforces a fixed-window limit for a server-hashed client identifier.';
