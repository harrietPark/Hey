drop policy if exists "Development web senders can create unopened relays"
  on public.highfive_relays;

revoke insert on table public.highfive_relays from anon, authenticated;

create or replace function public.highfive_send_relay(
  p_id uuid,
  p_sender_name text,
  p_receiver_code text,
  p_gesture_type text,
  p_message_text text,
  p_emoji text
)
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
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_id is null
    or p_sender_name is null
    or char_length(p_sender_name) not between 1 and 40
    or p_sender_name <> btrim(p_sender_name)
    or p_receiver_code is null
    or char_length(p_receiver_code) not between 1 and 40
    or p_receiver_code <> btrim(p_receiver_code)
    or p_gesture_type not in ('high_five', 'finger_heart', 'peace', 'thumbs_up')
    or (p_message_text is not null and (
      char_length(p_message_text) not between 1 and 280
      or p_message_text <> btrim(p_message_text)
    ))
    or p_emoji is null
    or char_length(p_emoji) not between 1 and 32
  then
    raise exception 'Invalid Relay payload' using errcode = '22023';
  end if;

  insert into public.highfive_relays (
    id,
    sender_name,
    receiver_code,
    gesture_type,
    message_text,
    emoji
  ) values (
    p_id,
    p_sender_name,
    p_receiver_code,
    p_gesture_type,
    p_message_text,
    p_emoji
  )
  on conflict (id) do nothing;

  return query
  select
    relay.id,
    relay.sender_name,
    relay.receiver_code,
    relay.gesture_type,
    relay.message_text,
    relay.emoji,
    relay.created_at,
    relay.opened_at
  from public.highfive_relays as relay
  where relay.id = p_id
    and relay.sender_name = p_sender_name
    and relay.receiver_code = p_receiver_code
    and relay.gesture_type = p_gesture_type
    and relay.message_text is not distinct from p_message_text
    and relay.emoji = p_emoji;
end;
$$;

revoke all on function public.highfive_send_relay(uuid, text, text, text, text, text)
  from public;
grant execute on function public.highfive_send_relay(uuid, text, text, text, text, text)
  to anon;

comment on function public.highfive_send_relay(uuid, text, text, text, text, text) is
  'Validated, idempotent public Relay creation boundary. Direct table INSERT remains blocked.';
