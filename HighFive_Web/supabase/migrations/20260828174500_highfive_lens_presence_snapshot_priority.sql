create or replace function public.highfive_receive_presence_snapshot(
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
  presence_color text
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
    order by
      case when relay.opened_at is null then 0 else 1 end,
      case when relay.opened_at is null then relay.created_at end asc,
      case when relay.opened_at is not null then relay.created_at end desc
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  )
  select
    relay.id,
    coalesce(
      relay.sender_id::text,
      'legacy:' || lower(btrim(coalesce(nullif(relay.sender_name, ''), 'someone')))
    ) as sender_key,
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
    coalesce(person.presence_color, 'honey') as presence_color
  from selected as relay
  left join public.highfive_people as person
    on person.id = relay.sender_id
   and person.invite_code = relay.invite_code
  order by relay.created_at asc;
$$;

revoke all on function public.highfive_receive_presence_snapshot(text, integer) from public;
grant execute on function public.highfive_receive_presence_snapshot(text, integer) to anon;

comment on function public.highfive_receive_presence_snapshot(text, integer) is
  'Returns a bounded receiver-code-scoped Presence snapshot, prioritizing oldest unread Relays before recent opened history. Direct table SELECT remains revoked.';
