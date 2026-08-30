alter table public.highfive_relays
  add column if not exists content_type text not null default 'text',
  add column if not exists audio_path text,
  add column if not exists audio_duration_ms integer,
  add column if not exists reply_to_message_id uuid references public.highfive_relays(id) on delete set null;

alter table public.highfive_relays
  drop constraint if exists highfive_relays_content_type_valid;
alter table public.highfive_relays
  add constraint highfive_relays_content_type_valid
  check (content_type in ('text', 'emoji', 'voice'));

alter table public.highfive_relays
  drop constraint if exists highfive_relays_audio_metadata_valid;
alter table public.highfive_relays
  add constraint highfive_relays_audio_metadata_valid check (
    (content_type <> 'voice' and audio_path is null and audio_duration_ms is null)
    or
    (content_type = 'voice'
      and audio_path is not null
      and audio_path !~ '\.\.'
      and audio_path ~ '^[A-Za-z0-9/_-]+\.wav$'
      and audio_duration_ms between 100 and 20000)
  );

create index if not exists highfive_relays_reply_to_idx
  on public.highfive_relays (reply_to_message_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hey-voice-notes', 'hey-voice-notes', true, 4194304, array['audio/wav'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists hey_voice_notes_anon_insert on storage.objects;
create policy hey_voice_notes_anon_insert
on storage.objects
for insert
to anon
with check (
  bucket_id = 'hey-voice-notes'
  and name ~ '^(web|specs)/[A-Z0-9]{4,12}/[0-9a-f-]{36}/[0-9a-f-]{36}\.wav$'
  and lower(storage.extension(name)) = 'wav'
);

revoke select, insert, update, delete on table public.highfive_relays from anon, authenticated;

drop function if exists public.highfive_send_invite_relay(uuid, uuid, text, text, text, text);
create function public.highfive_send_invite_relay(
  p_id uuid,
  p_sender_id uuid,
  p_invite_code text,
  p_gesture_type text,
  p_message_text text,
  p_emoji text
)
returns table (
  id uuid,
  sender_id uuid,
  invite_code text,
  sender_name text,
  gesture_type text,
  message_text text,
  emoji text,
  origin text,
  content_type text,
  audio_path text,
  audio_duration_ms integer,
  reply_to_message_id uuid,
  created_at timestamptz,
  opened_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_code text := upper(btrim(p_invite_code));
  normalized_message text := nullif(btrim(p_message_text), '');
  person public.highfive_people%rowtype;
  invite public.highfive_invites%rowtype;
begin
  if p_id is null or p_sender_id is null
    or normalized_code !~ '^[A-Z0-9]{4,12}$'
    or p_gesture_type not in ('high_five', 'finger_heart', 'peace', 'thumbs_up')
    or normalized_message is not null and char_length(normalized_message) > 280
    or p_emoji is null or char_length(btrim(p_emoji)) not between 1 and 32
  then
    return;
  end if;

  select * into person from public.highfive_people
  where highfive_people.id = p_sender_id and highfive_people.invite_code = normalized_code;
  select * into invite from public.highfive_invites where highfive_invites.code = normalized_code;
  if person.id is null or invite.code is null then return; end if;

  insert into public.highfive_relays (
    id, sender_name, receiver_code, gesture_type, message_text, emoji,
    sender_id, invite_code, origin, content_type
  ) values (
    p_id, person.display_name, invite.receiver_code, p_gesture_type, normalized_message,
    btrim(p_emoji), p_sender_id, normalized_code, 'web',
    case when normalized_message is null then 'emoji' else 'text' end
  )
  on conflict on constraint highfive_relays_pkey do nothing;

  return query
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.content_type, relay.audio_path,
    relay.audio_duration_ms, relay.reply_to_message_id, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.id = p_id
    and relay.sender_id = p_sender_id
    and relay.invite_code = normalized_code
    and relay.gesture_type = p_gesture_type
    and relay.message_text is not distinct from normalized_message
    and relay.emoji = btrim(p_emoji)
    and relay.origin = 'web';
end;
$$;

create or replace function public.highfive_send_invite_voice_relay(
  p_id uuid,
  p_sender_id uuid,
  p_invite_code text,
  p_gesture_type text,
  p_message_text text,
  p_emoji text,
  p_audio_path text,
  p_audio_duration_ms integer
)
returns table (
  id uuid,
  sender_id uuid,
  invite_code text,
  sender_name text,
  gesture_type text,
  message_text text,
  emoji text,
  origin text,
  content_type text,
  audio_path text,
  audio_duration_ms integer,
  reply_to_message_id uuid,
  created_at timestamptz,
  opened_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_code text := upper(btrim(p_invite_code));
  normalized_message text := nullif(btrim(p_message_text), '');
  normalized_audio_path text := btrim(p_audio_path);
  person public.highfive_people%rowtype;
  invite public.highfive_invites%rowtype;
begin
  if p_id is null or p_sender_id is null
    or normalized_code !~ '^[A-Z0-9]{4,12}$'
    or p_gesture_type not in ('high_five', 'finger_heart', 'peace', 'thumbs_up')
    or normalized_message is not null and char_length(normalized_message) > 280
    or p_emoji is null or char_length(btrim(p_emoji)) not between 1 and 32
    or normalized_audio_path ~ '\.\.'
    or normalized_audio_path !~ '^web/[A-Z0-9]{4,12}/[0-9a-f-]{36}/[0-9a-f-]{36}\.wav$'
    or p_audio_duration_ms not between 100 and 20000
  then
    return;
  end if;

  select * into person from public.highfive_people
  where highfive_people.id = p_sender_id and highfive_people.invite_code = normalized_code;
  select * into invite from public.highfive_invites where highfive_invites.code = normalized_code;
  if person.id is null or invite.code is null then return; end if;

  insert into public.highfive_relays (
    id, sender_name, receiver_code, gesture_type, message_text, emoji,
    sender_id, invite_code, origin, content_type, audio_path, audio_duration_ms
  ) values (
    p_id, person.display_name, invite.receiver_code, p_gesture_type, normalized_message,
    btrim(p_emoji), p_sender_id, normalized_code, 'web', 'voice',
    normalized_audio_path, p_audio_duration_ms
  )
  on conflict on constraint highfive_relays_pkey do nothing;

  return query
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.content_type, relay.audio_path,
    relay.audio_duration_ms, relay.reply_to_message_id, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.id = p_id
    and relay.sender_id = p_sender_id
    and relay.invite_code = normalized_code
    and relay.gesture_type = p_gesture_type
    and relay.audio_path = normalized_audio_path
    and relay.origin = 'web';
end;
$$;

create or replace function public.highfive_send_specs_reply(
  p_id uuid,
  p_receiver_code text,
  p_reply_to_message_id uuid,
  p_content_type text,
  p_message_text text,
  p_emoji text,
  p_audio_path text,
  p_audio_duration_ms integer
)
returns table (
  id uuid,
  sender_id uuid,
  invite_code text,
  sender_name text,
  gesture_type text,
  message_text text,
  emoji text,
  origin text,
  content_type text,
  audio_path text,
  audio_duration_ms integer,
  reply_to_message_id uuid,
  created_at timestamptz,
  opened_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_receiver text := btrim(p_receiver_code);
  normalized_message text := nullif(btrim(p_message_text), '');
  normalized_emoji text := coalesce(nullif(btrim(p_emoji), ''), '✨');
  normalized_audio_path text := nullif(btrim(p_audio_path), '');
  original public.highfive_relays%rowtype;
  invite public.highfive_invites%rowtype;
begin
  if p_id is null or p_reply_to_message_id is null
    or char_length(normalized_receiver) not between 1 and 40
    or p_content_type not in ('text', 'emoji', 'voice')
    or normalized_message is not null and char_length(normalized_message) > 280
    or char_length(normalized_emoji) not between 1 and 32
  then
    return;
  end if;

  select * into original from public.highfive_relays
  where highfive_relays.id = p_reply_to_message_id
    and highfive_relays.receiver_code = normalized_receiver
    and highfive_relays.origin = 'web'
    and highfive_relays.sender_id is not null
    and highfive_relays.invite_code is not null;
  if original.id is null then return; end if;

  select * into invite from public.highfive_invites
  where highfive_invites.code = original.invite_code
    and highfive_invites.receiver_code = normalized_receiver;
  if invite.code is null then return; end if;

  if p_content_type = 'text' and normalized_message is null then return; end if;
  if p_content_type = 'voice' and (
    normalized_audio_path is null
    or normalized_audio_path ~ '\.\.'
    or normalized_audio_path !~ '^specs/[A-Z0-9]{4,12}/[0-9a-f-]{36}/[0-9a-f-]{36}\.wav$'
    or p_audio_duration_ms not between 100 and 20000
  ) then return; end if;
  if p_content_type <> 'voice' and (normalized_audio_path is not null or p_audio_duration_ms is not null) then return; end if;

  insert into public.highfive_relays (
    id, sender_name, receiver_code, gesture_type, message_text, emoji,
    sender_id, invite_code, origin, content_type, audio_path, audio_duration_ms,
    reply_to_message_id
  ) values (
    p_id, invite.receiver_display_name, normalized_receiver, original.gesture_type,
    normalized_message, normalized_emoji, original.sender_id, original.invite_code,
    'specs', p_content_type, normalized_audio_path, p_audio_duration_ms,
    original.id
  )
  on conflict on constraint highfive_relays_pkey do nothing;

  return query
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.content_type, relay.audio_path,
    relay.audio_duration_ms, relay.reply_to_message_id, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.id = p_id
    and relay.origin = 'specs'
    and relay.reply_to_message_id = original.id
    and relay.sender_id = original.sender_id
    and relay.invite_code = original.invite_code;
end;
$$;

drop function if exists public.highfive_list_conversation(text, uuid);
create function public.highfive_list_conversation(p_invite_code text, p_sender_id uuid)
returns table (
  id uuid,
  sender_id uuid,
  invite_code text,
  sender_name text,
  gesture_type text,
  message_text text,
  emoji text,
  origin text,
  content_type text,
  audio_path text,
  audio_duration_ms integer,
  reply_to_message_id uuid,
  created_at timestamptz,
  opened_at timestamptz
)
language sql
security definer
set search_path = pg_catalog, public
as $$
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.content_type, relay.audio_path,
    relay.audio_duration_ms, relay.reply_to_message_id, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.invite_code = upper(btrim(p_invite_code))
    and relay.sender_id = p_sender_id
    and upper(btrim(p_invite_code)) ~ '^[A-Z0-9]{4,12}$'
  order by relay.created_at asc
  limit 160;
$$;

drop function if exists public.highfive_receive_presence_snapshot(text, integer);
create function public.highfive_receive_presence_snapshot(
  p_receiver_code text,
  p_limit integer default 100
)
returns table (
  id uuid,
  sender_key text,
  sender_id uuid,
  sender_name text,
  receiver_code text,
  gesture_type text,
  message_text text,
  emoji text,
  created_at timestamptz,
  opened_at timestamptz,
  invite_code text,
  origin text,
  presence_style text,
  presence_color text,
  content_type text,
  audio_path text,
  audio_duration_ms integer,
  reply_to_message_id uuid
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with selected as (
    select relay.*
    from public.highfive_relays as relay
    where relay.receiver_code = btrim(p_receiver_code)
      and char_length(btrim(p_receiver_code)) between 1 and 40
      and relay.origin = 'web'
    order by
      case when relay.opened_at is null then 0 else 1 end,
      case when relay.opened_at is null then relay.created_at end asc,
      case when relay.opened_at is not null then relay.created_at end desc
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  )
  select
    relay.id,
    coalesce(relay.sender_id::text, 'legacy:' || lower(btrim(coalesce(nullif(relay.sender_name, ''), 'someone')))) as sender_key,
    relay.sender_id,
    coalesce(nullif(btrim(relay.sender_name), ''), 'Someone') as sender_name,
    relay.receiver_code,
    relay.gesture_type,
    relay.message_text,
    relay.emoji,
    relay.created_at,
    relay.opened_at,
    relay.invite_code,
    relay.origin,
    coalesce(person.presence_style, 'drop') as presence_style,
    coalesce(person.presence_color, 'honey') as presence_color,
    relay.content_type,
    relay.audio_path,
    relay.audio_duration_ms,
    relay.reply_to_message_id
  from selected as relay
  left join public.highfive_people as person
    on person.id = relay.sender_id and person.invite_code = relay.invite_code
  order by relay.created_at asc;
$$;

create or replace function public.highfive_receive_next_relay(p_receiver_code text)
returns table (
  id uuid,
  sender_name text,
  receiver_code text,
  gesture_type text,
  message_text text,
  emoji text,
  created_at timestamptz,
  opened_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select relay.id, relay.sender_name, relay.receiver_code, relay.gesture_type,
    relay.message_text, relay.emoji, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.receiver_code = btrim(p_receiver_code)
    and char_length(btrim(p_receiver_code)) between 1 and 40
    and relay.opened_at is null
    and relay.origin = 'web'
  order by relay.created_at asc
  limit 1;
$$;

revoke all on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) from public;
revoke all on function public.highfive_send_invite_voice_relay(uuid, uuid, text, text, text, text, text, integer) from public;
revoke all on function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) from public;
revoke all on function public.highfive_list_conversation(text, uuid) from public;
revoke all on function public.highfive_receive_presence_snapshot(text, integer) from public;

grant execute on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) to anon;
grant execute on function public.highfive_send_invite_voice_relay(uuid, uuid, text, text, text, text, text, integer) to anon;
grant execute on function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) to anon;
grant execute on function public.highfive_list_conversation(text, uuid) to anon;
grant execute on function public.highfive_receive_presence_snapshot(text, integer) to anon;

comment on function public.highfive_send_specs_reply(uuid, text, uuid, text, text, text, text, integer) is
  'Creates one idempotent Specs reply scoped to the original web Relay and its paired anonymous sender.';
comment on function public.highfive_list_conversation(text, uuid) is
  'Returns the bidirectional Relay history for exactly one invite and anonymous sender pair.';
