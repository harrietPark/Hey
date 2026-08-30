import assert from "node:assert/strict"
import test from "node:test"

import {buildHighFiveProductRelayInsert, HIGHFIVE_WEB_GESTURE_TO_RELAY} from "../app/HighFive_relayContract"

test("maps all four web gestures to the shared Relay vocabulary", () => {
  assert.deepEqual(HIGHFIVE_WEB_GESTURE_TO_RELAY, {
    "high-five": "high_five",
    "finger-heart": "finger_heart",
    victory: "peace",
    "thumbs-up": "thumbs_up",
  })
})

test("builds the invite Relay without exposing a receiver code", () => {
  assert.deepEqual(buildHighFiveProductRelayInsert({
    id: "126eb622-5fab-45a6-80f2-771807408886",
    senderId: "226eb622-5fab-45a6-80f2-771807408886",
    inviteCode: " abc123 ",
    gesture: "finger-heart",
    messageText: " Miss you ",
    emoji: "🫰",
  }), {
    id: "126eb622-5fab-45a6-80f2-771807408886",
    sender_id: "226eb622-5fab-45a6-80f2-771807408886",
    invite_code: "ABC123",
    gesture_type: "finger_heart",
    message_text: "Miss you",
    emoji: "🫰",
  })
})

test("adds only validated voice metadata to the existing gesture Relay", () => {
  assert.deepEqual(buildHighFiveProductRelayInsert({
    id: "126eb622-5fab-45a6-80f2-771807408886",
    senderId: "226eb622-5fab-45a6-80f2-771807408886",
    inviteCode: "ABC123",
    gesture: "high-five",
    messageText: "Hear this",
    emoji: "🎙️",
    voiceUploadToken: "opaque-upload-token",
    audioDurationMs: 4200,
  }), {
    id: "126eb622-5fab-45a6-80f2-771807408886",
    sender_id: "226eb622-5fab-45a6-80f2-771807408886",
    invite_code: "ABC123",
    gesture_type: "high_five",
    message_text: "Hear this",
    emoji: "🎙️",
    voice_upload_token: "opaque-upload-token",
    audio_duration_ms: 4200,
  })
})
