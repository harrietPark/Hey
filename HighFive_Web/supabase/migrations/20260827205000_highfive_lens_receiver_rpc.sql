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
set search_path = ''
as $$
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
  where relay.receiver_code = btrim(p_receiver_code)
    and char_length(btrim(p_receiver_code)) between 1 and 40
    and relay.opened_at is null
  order by relay.created_at asc
  limit 1;
$$;

create or replace function public.highfive_open_relay(
  p_id uuid,
  p_receiver_code text
)
returns table (
  id uuid,
  opened_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  update public.highfive_relays as relay
  set opened_at = coalesce(relay.opened_at, now())
  where relay.id = p_id
    and relay.receiver_code = btrim(p_receiver_code)
    and char_length(btrim(p_receiver_code)) between 1 and 40
  returning relay.id, relay.opened_at;
$$;

revoke all on function public.highfive_receive_next_relay(text) from public;
revoke all on function public.highfive_open_relay(uuid, text) from public;
grant execute on function public.highfive_receive_next_relay(text) to anon;
grant execute on function public.highfive_open_relay(uuid, text) to anon;

comment on function public.highfive_receive_next_relay(text) is
  'Development receiver-code queue read for the SPECS Lens. Does not grant table SELECT.';
comment on function public.highfive_open_relay(uuid, text) is
  'Idempotently marks one receiver-code-matched Relay opened after gesture success.';
