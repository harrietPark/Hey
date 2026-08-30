alter table public.highfive_invites
  add column if not exists device_id uuid;

create unique index if not exists highfive_invites_device_id_unique
  on public.highfive_invites (device_id)
  where device_id is not null;

create or replace function public.highfive_register_device(p_device_id uuid)
returns table (
  device_id uuid,
  invitation_code text,
  receiver_code text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  generated_code text;
  private_receiver_code text;
  registered public.highfive_invites%rowtype;
  attempt integer;
begin
  if p_device_id is null then
    return;
  end if;

  select * into registered
  from public.highfive_invites as invite
  where invite.device_id = p_device_id
  limit 1;

  if registered.device_id is not null then
    return query select registered.device_id, registered.code, registered.receiver_code;
    return;
  end if;

  -- `HEY-` plus a canonical UUID is exactly 40 characters and remains private.
  -- Friends only ever see the six-character invitation code.
  private_receiver_code := 'HEY-' || p_device_id::text;

  for attempt in 1..24 loop
    select string_agg(
      substr(alphabet, 1 + floor(random() * char_length(alphabet))::integer, 1),
      ''
    ) into generated_code
    from generate_series(1, 6);

    insert into public.highfive_invites (
      code,
      receiver_code,
      receiver_display_name,
      receiver_presence_style,
      receiver_presence_color,
      device_id
    ) values (
      generated_code,
      private_receiver_code,
      'Your friend',
      'bloom',
      'honey',
      p_device_id
    )
    on conflict do nothing;

    select * into registered
    from public.highfive_invites as invite
    where invite.device_id = p_device_id
    limit 1;

    if registered.device_id is not null then
      return query select registered.device_id, registered.code, registered.receiver_code;
      return;
    end if;
  end loop;

  raise exception 'Could not allocate a unique Hey invitation code';
end;
$$;

revoke all on function public.highfive_register_device(uuid) from public;
grant execute on function public.highfive_register_device(uuid) to anon, authenticated;

comment on column public.highfive_invites.device_id is
  'Stable Lens-installation UUID. Null only for legacy invite rows created before per-device registration.';
comment on function public.highfive_register_device(uuid) is
  'Idempotently assigns one unique public invite code and private receiver route to a Lens installation without exposing either table directly.';
