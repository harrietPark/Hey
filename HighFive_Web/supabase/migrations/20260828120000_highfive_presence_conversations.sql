create table if not exists public.highfive_invites (
  code text primary key,
  receiver_code text not null unique,
  receiver_display_name text not null,
  receiver_presence_style text not null,
  receiver_presence_color text not null,
  created_at timestamptz not null default now(),
  constraint highfive_invites_code_valid check (code ~ '^[A-Z0-9]{4,12}$'),
  constraint highfive_invites_receiver_name_valid check (
    char_length(receiver_display_name) between 1 and 40 and receiver_display_name = btrim(receiver_display_name)
  ),
  constraint highfive_invites_style_valid check (receiver_presence_style in ('drop', 'pebble', 'bloom', 'comet', 'muse')),
  constraint highfive_invites_color_valid check (receiver_presence_color in ('honey', 'rose', 'sage', 'lilac', 'sky'))
);

create table if not exists public.highfive_people (
  id uuid not null,
  invite_code text not null references public.highfive_invites(code) on delete cascade,
  display_name text not null,
  presence_style text not null,
  presence_color text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id, invite_code),
  constraint highfive_people_name_valid check (
    char_length(display_name) between 1 and 40 and display_name = btrim(display_name)
  ),
  constraint highfive_people_style_valid check (presence_style in ('drop', 'pebble', 'bloom', 'comet', 'muse')),
  constraint highfive_people_color_valid check (presence_color in ('honey', 'rose', 'sage', 'lilac', 'sky'))
);

alter table public.highfive_relays
  add column if not exists sender_id uuid,
  add column if not exists invite_code text,
  add column if not exists origin text not null default 'web';

alter table public.highfive_relays
  drop constraint if exists highfive_relays_origin_valid;
alter table public.highfive_relays
  add constraint highfive_relays_origin_valid check (origin in ('web', 'specs'));

create index if not exists highfive_relays_sender_conversation_idx
  on public.highfive_relays (invite_code, sender_id, created_at desc);

alter table public.highfive_invites enable row level security;
alter table public.highfive_people enable row level security;

revoke all on table public.highfive_invites from anon, authenticated;
revoke all on table public.highfive_people from anon, authenticated;
revoke select, insert, update, delete on table public.highfive_relays from anon, authenticated;

-- Public rebuilds intentionally start without demo people, invite codes, or
-- receiver capabilities. Register a device through the server route instead.

create or replace function public.highfive_get_invite(p_code text)
returns table (
  code text,
  receiver_display_name text,
  receiver_presence_style text,
  receiver_presence_color text
)
language sql
security definer
set search_path = pg_catalog, public
as $$
  select invite.code, invite.receiver_display_name, invite.receiver_presence_style, invite.receiver_presence_color
  from public.highfive_invites as invite
  where invite.code = upper(btrim(p_code))
    and upper(btrim(p_code)) ~ '^[A-Z0-9]{4,12}$'
  limit 1;
$$;

create or replace function public.highfive_upsert_presence(
  p_sender_id uuid,
  p_invite_code text,
  p_display_name text,
  p_presence_style text,
  p_presence_color text
)
returns table (
  sender_id uuid,
  display_name text,
  presence_style text,
  presence_color text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_code text := upper(btrim(p_invite_code));
  normalized_name text := btrim(p_display_name);
begin
  if p_sender_id is null
    or normalized_code !~ '^[A-Z0-9]{4,12}$'
    or char_length(normalized_name) not between 1 and 40
    or p_presence_style not in ('drop', 'pebble', 'bloom', 'comet', 'muse')
    or p_presence_color not in ('honey', 'rose', 'sage', 'lilac', 'sky')
    or not exists (select 1 from public.highfive_invites where code = normalized_code)
  then
    return;
  end if;

  insert into public.highfive_people (id, invite_code, display_name, presence_style, presence_color)
  values (p_sender_id, normalized_code, normalized_name, p_presence_style, p_presence_color)
  on conflict (id, invite_code) do update set
    display_name = excluded.display_name,
    presence_style = excluded.presence_style,
    presence_color = excluded.presence_color,
    updated_at = now();

  return query select person.id, person.display_name, person.presence_style, person.presence_color
  from public.highfive_people as person
  where person.id = p_sender_id and person.invite_code = normalized_code;
end;
$$;

create or replace function public.highfive_send_invite_relay(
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
    id, sender_name, receiver_code, gesture_type, message_text, emoji, sender_id, invite_code, origin
  ) values (
    p_id, person.display_name, invite.receiver_code, p_gesture_type, normalized_message, btrim(p_emoji), p_sender_id, normalized_code, 'web'
  )
  on conflict on constraint highfive_relays_pkey do nothing;

  return query
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.id = p_id
    and relay.sender_id = p_sender_id
    and relay.invite_code = normalized_code
    and relay.gesture_type = p_gesture_type
    and relay.message_text is not distinct from normalized_message
    and relay.emoji = btrim(p_emoji);
end;
$$;

create or replace function public.highfive_list_conversation(p_invite_code text, p_sender_id uuid)
returns table (
  id uuid,
  sender_id uuid,
  invite_code text,
  sender_name text,
  gesture_type text,
  message_text text,
  emoji text,
  origin text,
  created_at timestamptz,
  opened_at timestamptz
)
language sql
security definer
set search_path = pg_catalog, public
as $$
  select relay.id, relay.sender_id, relay.invite_code, relay.sender_name, relay.gesture_type,
    relay.message_text, relay.emoji, relay.origin, relay.created_at, relay.opened_at
  from public.highfive_relays as relay
  where relay.invite_code = upper(btrim(p_invite_code))
    and relay.sender_id = p_sender_id
    and upper(btrim(p_invite_code)) ~ '^[A-Z0-9]{4,12}$'
  order by relay.created_at asc
  limit 100;
$$;

revoke all on function public.highfive_get_invite(text) from public;
revoke all on function public.highfive_upsert_presence(uuid, text, text, text, text) from public;
revoke all on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) from public;
revoke all on function public.highfive_list_conversation(text, uuid) from public;
grant execute on function public.highfive_get_invite(text) to anon;
grant execute on function public.highfive_upsert_presence(uuid, text, text, text, text) to anon;
grant execute on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) to anon;
grant execute on function public.highfive_list_conversation(text, uuid) to anon;

comment on function public.highfive_send_invite_relay(uuid, uuid, text, text, text, text) is
  'Creates one idempotent web Relay from a paired anonymous Presence while resolving the private receiver code server-side.';
comment on function public.highfive_list_conversation(text, uuid) is
  'Returns only the Relay history belonging to one anonymous sender and invite pair.';
