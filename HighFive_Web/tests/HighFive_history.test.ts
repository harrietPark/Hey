import assert from "node:assert/strict"
import test from "node:test"

import {
  buildHighFiveExchangeGroups,
  buildHighFiveExchanges,
  getHighFiveExchangeStatus,
} from "../app/HighFive_history"
import type {HighFive_ProductRelay} from "../app/HighFive_relayContract"

function relay(overrides: Partial<HighFive_ProductRelay> = {}): HighFive_ProductRelay {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    sender_id: "20000000-0000-4000-8000-000000000001",
    invite_code: "ABC123",
    sender_name: "Alex",
    gesture_type: "finger_heart",
    message_text: null,
    emoji: "🫰",
    origin: "web",
    content_type: "emoji",
    audio_path: null,
    audio_url: null,
    audio_duration_ms: null,
    reply_to_message_id: null,
    created_at: "2026-08-28T10:00:00.000Z",
    opened_at: null,
    ...overrides,
  }
}

test("derives waiting, returned, and replied exchange states", () => {
  const waiting = buildHighFiveExchanges([relay()])[0]
  const returned = buildHighFiveExchanges([relay({opened_at: "2026-08-28T10:01:00.000Z"})])[0]
  const replied = buildHighFiveExchanges([
    relay(),
    relay({id: "30000000-0000-4000-8000-000000000001", origin: "specs", sender_name: "Sam", reply_to_message_id: "10000000-0000-4000-8000-000000000001", created_at: "2026-08-28T10:02:00.000Z"}),
  ])[0]

  assert.equal(getHighFiveExchangeStatus(waiting), "waiting")
  assert.equal(getHighFiveExchangeStatus(returned), "returned")
  assert.equal(getHighFiveExchangeStatus(replied), "replied")
})

test("nests multiple Specs replies in chronological order", () => {
  const exchanges = buildHighFiveExchanges([
    relay(),
    relay({id: "30000000-0000-4000-8000-000000000002", origin: "specs", content_type: "voice", emoji: "🎙️", reply_to_message_id: "10000000-0000-4000-8000-000000000001", created_at: "2026-08-28T10:04:00.000Z"}),
    relay({id: "30000000-0000-4000-8000-000000000001", origin: "specs", content_type: "text", message_text: "Hey back", emoji: "✨", reply_to_message_id: "10000000-0000-4000-8000-000000000001", created_at: "2026-08-28T10:03:00.000Z"}),
  ])

  assert.equal(exchanges.length, 1)
  assert.deepEqual(exchanges[0].replies.map((item) => item.content_type), ["text", "voice"])
  assert.equal(exchanges[0].activityAt, "2026-08-28T10:04:00.000Z")
})

test("keeps an orphan Specs reply as a standalone incoming exchange", () => {
  const exchanges = buildHighFiveExchanges([
    relay({id: "30000000-0000-4000-8000-000000000001", origin: "specs", sender_name: "Sam", content_type: "emoji", emoji: "💜", reply_to_message_id: "90000000-0000-4000-8000-000000000001"}),
  ])

  assert.equal(exchanges.length, 1)
  assert.equal(exchanges[0].sent, null)
  assert.equal(exchanges[0].replies[0].emoji, "💜")
})

test("moves an old gesture with a new reply into today's group", () => {
  const groups = buildHighFiveExchangeGroups([
    relay(),
    relay({id: "30000000-0000-4000-8000-000000000001", origin: "specs", sender_name: "Sam", reply_to_message_id: "10000000-0000-4000-8000-000000000001", created_at: "2026-08-29T09:00:00.000Z"}),
    relay({id: "10000000-0000-4000-8000-000000000002", gesture_type: "high_five", emoji: "🖐️", created_at: "2026-08-28T12:00:00.000Z"}),
  ], new Date("2026-08-29T12:00:00.000Z"))

  assert.equal(groups[0].label, "Today")
  assert.equal(groups[0].exchanges[0].sent?.gesture_type, "finger_heart")
  assert.equal(groups[1].label, "Yesterday")
})
