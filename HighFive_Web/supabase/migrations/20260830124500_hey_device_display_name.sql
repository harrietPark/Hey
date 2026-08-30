alter table public.highfive_invites
  add column if not exists display_name text;

alter table public.highfive_invites
  drop constraint if exists highfive_invites_display_name_valid;

alter table public.highfive_invites
  add constraint highfive_invites_display_name_valid check (
    display_name is null
    or (
      char_length(display_name) between 1 and 40
      and display_name = btrim(display_name)
    )
  );

drop function if exists public.highfive_register_device(uuid);

create function public.highfive_register_device(p_device_id uuid)
returns table (
  device_id uuid,
  invitation_code text,
  receiver_code text,
  display_name text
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
    return query select
      registered.device_id,
      registered.code,
      registered.receiver_code,
      registered.display_name;
    return;
  end if;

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
      display_name,
      receiver_presence_style,
      receiver_presence_color,
      device_id
    ) values (
      generated_code,
      private_receiver_code,
      'Someone',
      null,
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
      return query select
        registered.device_id,
        registered.code,
        registered.receiver_code,
        registered.display_name;
      return;
    end if;
  end loop;

  raise exception 'Could not allocate a unique Hey invitation code';
end;
$$;

create or replace function public.highfive_set_device_display_name(
  p_device_id uuid,
  p_display_name text
)
returns table (
  device_id uuid,
  display_name text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_name text := btrim(coalesce(p_display_name, ''));
begin
  if p_device_id is null then
    return;
  end if;
  if char_length(normalized_name) < 1 or char_length(normalized_name) > 40 then
    raise exception 'Display name must contain between 1 and 40 characters';
  end if;

  return query
  update public.highfive_invites as invite
  set
    display_name = normalized_name,
    receiver_display_name = normalized_name
  where invite.device_id = p_device_id
  returning invite.device_id, invite.display_name;
end;
$$;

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
  select
    invite.code,
    invite.display_name as receiver_display_name,
    invite.receiver_presence_style,
    invite.receiver_presence_color
  from public.highfive_invites as invite
  where invite.code = upper(btrim(p_code))
  limit 1;
$$;

revoke all on function public.highfive_register_device(uuid) from public;
revoke all on function public.highfive_set_device_display_name(uuid, text) from public;
revoke all on function public.highfive_get_invite(text) from public;

grant execute on function public.highfive_register_device(uuid) to anon, authenticated;
grant execute on function public.highfive_set_device_display_name(uuid, text) to anon, authenticated;
grant execute on function public.highfive_get_invite(text) to anon, authenticated;

comment on column public.highfive_invites.display_name is
  'The name chosen by the Specs owner during first-launch onboarding.';
comment on function public.highfive_set_device_display_name(uuid, text) is
  'Persists the Specs owner name on the same private device record as its invitation code.';
