import assert from "node:assert/strict";
import {access, readFile} from "node:fs/promises";
import test from "node:test";

test("starts with invite-first Hey companion routing", async () => {
  const source = await readFile(new URL("../app/HighFive_SenderFlow.tsx", import.meta.url), "utf8");
  const companion = await readFile(new URL("../app/HighFive_Companion.tsx", import.meta.url), "utf8");
  const root = await readFile(new URL("../app/HighFive_RootInvite.tsx", import.meta.url), "utf8");
  const presence = await readFile(new URL("../app/HighFive_Presence.tsx", import.meta.url), "utf8");
  const inviteRoute = await readFile(new URL("../app/invite/[code]/page.tsx", import.meta.url), "utf8");
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  const history = await readFile(new URL("../app/HighFive_history.ts", import.meta.url), "utf8");

  assert.match(layout, /Hey :\) — Say it without saying it\./);
  assert.match(source, /useState<HighFive_Step>\("capture"\)/);
  assert.match(companion, /How should you appear/);
  assert.doesNotMatch(companion, /A gesture waiting for you/);
  assert.doesNotMatch(companion, /Return the gesture/);
  assert.doesNotMatch(companion, /hey-invite-charm/);
  assert.doesNotMatch(companion, /phase === "landing"|setPhase\("landing"\)/);
  assert.match(companion, /getHighFiveRecipientName\(invite\)/);
  assert.match(companion, /recipientName \? `In \$\{recipientSpace\}` : "A shared space"/);
  assert.match(companion, /A reply arrived/);
  assert.match(companion, /From Specs/);
  assert.match(companion, /Leave a little gesture in/);
  assert.match(companion, /hey-empty-gestures/);
  assert.match(companion, /Edit your Presence/);
  assert.doesNotMatch(companion, /aria-label="Hey home">←/);
  assert.match(presence, /hey-presence-body/);
  assert.match(presence, /hey-presence-detail/);
  assert.doesNotMatch(presence, /😊|😎|🤖|👻|👽/);
  assert.match(companion, /Send a Hey/);
  assert.match(companion, /hey-exchange-replies/);
  assert.match(companion, /hey-exchange-status/);
  assert.match(companion, /Incoming from Specs/);
  assert.doesNotMatch(companion, /hey-relay is-reply|returned your/);
  assert.match(history, /reply_to_message_id/);
  assert.match(history, /activityAt/);
  assert.match(root, /Have an invite\?/);
  assert.match(root, /Enter invite code/);
  assert.match(inviteRoute, /HighFive_Companion/);
  assert.doesNotMatch(inviteRoute, /HighFive_RootInvite/);
  assert.match(source, /High Five/);
  assert.match(source, /Finger Heart/);
  assert.match(source, /Thumbs Up/);
  assert.doesNotMatch(source, /Development Receiver Code|Development receiver code|Relay ID/);
  assert.doesNotMatch(source, /StepDots|Step [1-4] of 4|Preview Gesture/);
  assert.doesNotMatch(source, /codex-preview|Building your site|react-loading-skeleton/i);
});

test("keeps webcam detection and secure server Relay sending inside the conversation", async () => {
  const source = await readFile(new URL("../app/HighFive_SenderFlow.tsx", import.meta.url), "utf8");
  const relayClient = await readFile(new URL("../app/HighFive_supabase.ts", import.meta.url), "utf8");
  const relayRoute = await readFile(new URL("../app/api/relays/route.ts", import.meta.url), "utf8");
  const voiceRoute = await readFile(new URL("../app/api/voice-notes/route.ts", import.meta.url), "utf8");
  assert.match(source, /getUserMedia/);
  assert.match(source, /Gesture detected/);
  assert.match(source, /Send a gesture/);
  assert.match(source, /Got it!/);
  assert.match(source, /Make it theirs/);
  assert.match(source, /Pick the feeling/);
  assert.match(source, /Send gesture/);
  assert.match(source, /insertHighFiveProductRelay/);
  assert.match(source, /MediaRecorder/);
  assert.match(source, /convertHighFiveRecordingToWav/);
  assert.match(source, /<strong>Leave a voice note<\/strong><small>Optional<\/small>/);
  assert.doesNotMatch(source, /<span>Leave a voice note/);
  assert.doesNotMatch(source, /service.role|service_role/i);
  assert.match(relayClient, /fetch\("\/api\/relays"/);
  assert.doesNotMatch(relayClient, /NEXT_PUBLIC_SUPABASE/);
  assert.doesNotMatch(relayRoute, /highfive_send_relay/);
  assert.match(relayRoute, /highfive_send_invite_relay/);
  assert.match(relayRoute, /verifyVoiceUploadToken/);
  assert.match(relayRoute, /Orphaned voice cleanup failed/);
  assert.match(relayRoute, /status: 201/);
  assert.doesNotMatch(relayRoute, /service.role|service_role/i);
  assert.match(voiceRoute, /hey-voice-notes/);
  assert.match(voiceRoute, /issueVoiceUploadToken/);
  assert.doesNotMatch(voiceRoute, /service.role|service_role|NEXT_PUBLIC_SUPABASE/i);

  const secureSendMigration = await readFile(
    new URL("../supabase/migrations/20260827220000_secure_highfive_send_rpc.sql", import.meta.url),
    "utf8",
  );
  const conflictFixMigration = await readFile(
    new URL("../supabase/migrations/20260827220500_fix_highfive_send_rpc_conflict.sql", import.meta.url),
    "utf8",
  );
  assert.match(secureSendMigration, /revoke insert on table public\.highfive_relays from anon/);
  assert.match(secureSendMigration, /security definer/);
  assert.match(conflictFixMigration, /on conflict on constraint highfive_relays_pkey do nothing/);

  const conversationMigration = await readFile(
    new URL("../supabase/migrations/20260828120000_highfive_presence_conversations.sql", import.meta.url),
    "utf8",
  );
  assert.match(conversationMigration, /highfive_list_conversation/);
  assert.match(conversationMigration, /revoke select, insert, update, delete on table public\.highfive_relays/);

  const bidirectionalMigration = await readFile(
    new URL("../supabase/migrations/20260829100000_hey_bidirectional_voice.sql", import.meta.url),
    "utf8",
  );
  assert.match(bidirectionalMigration, /highfive_send_specs_reply/);
  assert.match(bidirectionalMigration, /reply_to_message_id/);
  assert.match(bidirectionalMigration, /revoke select, insert, update, delete on table public\.highfive_relays/);

  const hardeningMigration = await readFile(
    new URL("../supabase/migrations/20260830170000_harden_public_release.sql", import.meta.url),
    "utf8",
  );
  assert.match(hardeningMigration, /public = false/);
  assert.match(hardeningMigration, /drop function if exists public\.highfive_send_relay/);
  assert.match(hardeningMigration, /highfive_take_rate_limit/);
  assert.match(hardeningMigration, /grant execute on function public\.highfive_receive_presence_snapshot.*to anon/s);
  assert.match(hardeningMigration, /grant execute on function public\.highfive_get_invite\(text\) to service_role/);

  await access(new URL("../public/mediapipe/hands/hand_landmark_lite.tflite", import.meta.url));
  await access(new URL("../public/mediapipe/hands/hands_solution_simd_wasm_bin.wasm", import.meta.url));
});
