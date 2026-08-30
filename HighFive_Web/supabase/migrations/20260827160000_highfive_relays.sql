create table public.highfive_relays (
  id uuid primary key,
  sender_name text not null,
  receiver_code text not null,
  gesture_type text not null,
  message_text text,
  emoji text not null,
  created_at timestamptz not null default now(),
  opened_at timestamptz,

  constraint highfive_relays_sender_name_length
    check (char_length(sender_name) between 1 and 40),
  constraint highfive_relays_sender_name_trimmed
    check (sender_name = btrim(sender_name)),
  constraint highfive_relays_receiver_code_length
    check (char_length(receiver_code) between 1 and 40),
  constraint highfive_relays_receiver_code_trimmed
    check (receiver_code = btrim(receiver_code)),
  constraint highfive_relays_gesture_type_valid
    check (gesture_type in ('high_five', 'finger_heart', 'peace', 'thumbs_up')),
  constraint highfive_relays_message_text_length
    check (message_text is null or char_length(message_text) between 1 and 280),
  constraint highfive_relays_message_text_trimmed
    check (message_text is null or message_text = btrim(message_text)),
  constraint highfive_relays_emoji_length
    check (char_length(emoji) between 1 and 32),
  constraint highfive_relays_unopened_timestamp_order
    check (opened_at is null or opened_at >= created_at)
);

create index highfive_relays_receiver_created_idx
  on public.highfive_relays (receiver_code, created_at desc);

alter table public.highfive_relays enable row level security;

revoke all on table public.highfive_relays from public, anon, authenticated;
grant insert (id, sender_name, receiver_code, gesture_type, message_text, emoji)
  on table public.highfive_relays to anon;

create policy "Development web senders can create unopened relays"
  on public.highfive_relays
  for insert
  to anon
  with check (opened_at is null);

comment on table public.highfive_relays is
  'High Five Relay shared message envelope. Web insert only in the backend foundation iteration.';
