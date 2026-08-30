# Hey shared data contract

This is the compatibility boundary between the companion web, Supabase, and the Specs Lens. Historical `highfive_*` identifiers remain stable even though the product is Hey.

## Relay envelope

| Field | Meaning |
| --- | --- |
| `id` | Client-generated UUID and idempotency key |
| `sender_id` | Anonymous browser sender UUID |
| `invite_code` | Public pairing code |
| `receiver_code` | Private device capability; never returned to browser clients |
| `gesture_type` | `high_five`, `finger_heart`, `peace`, or `thumbs_up` |
| `origin` | `web` or `specs` |
| `content_type` | `text`, `emoji`, or `voice` |
| `audio_path` | Private storage path; never returned in browser conversation responses |
| `opened_at` | Written only after the matching physical gesture succeeds |

Browser routes resolve the invite and sender pair using the server role. The legacy raw receiver-code web send function is removed.

## Voice contract

Web uploads return a short-lived, HMAC-protected upload token. Relay creation verifies the token and resolves the storage path on the server. Specs voice replies upload through one receiver-authenticated server route. Playback URLs expire after five minutes and are issued only after the server validates the conversation or receiver capability.

## Anonymous Specs functions

Only these database functions remain executable by `anon`:

- `highfive_receive_presence_snapshot(receiver_code, limit)`
- `highfive_open_relay(id, receiver_code)`
- `highfive_send_specs_reply(..., receiver_code, ...)`

All are `SECURITY DEFINER`, pinned to an empty search path, and scoped by the private receiver capability. Tables, storage writes, browser functions, registration functions, and rate-limit functions are not anonymously accessible.
