import type {HighFive_GestureId} from "./HighFive_handPose"

export const HIGHFIVE_GESTURE_TYPES = [
  "high_five",
  "finger_heart",
  "peace",
  "thumbs_up",
] as const

export type HighFive_GestureType = typeof HIGHFIVE_GESTURE_TYPES[number]

export type HighFive_ProductRelay = {
  id: string
  sender_id: string
  invite_code: string
  sender_name: string
  gesture_type: HighFive_GestureType
  message_text: string | null
  emoji: string
  origin: "web" | "specs"
  content_type: "text" | "emoji" | "voice"
  audio_path: string | null
  audio_url?: string | null
  audio_duration_ms: number | null
  reply_to_message_id: string | null
  created_at: string
  opened_at: string | null
}

export type HighFive_ProductRelayInsert = {
  id: string
  sender_id: string
  invite_code: string
  gesture_type: HighFive_GestureType
  message_text: string | null
  emoji: string
  voice_upload_token?: string
  audio_duration_ms?: number
}

export const HIGHFIVE_WEB_GESTURE_TO_RELAY: Record<HighFive_GestureId, HighFive_GestureType> = {
  "high-five": "high_five",
  "finger-heart": "finger_heart",
  victory: "peace",
  "thumbs-up": "thumbs_up",
}

export function buildHighFiveProductRelayInsert(draft: {
  id?: string
  senderId: string
  inviteCode: string
  gesture: HighFive_GestureId
  messageText: string
  emoji: string
  voiceUploadToken?: string
  audioDurationMs?: number
}): HighFive_ProductRelayInsert {
  const senderId = draft.senderId.trim()
  const inviteCode = draft.inviteCode.trim().toUpperCase()
  const emoji = draft.emoji.trim()
  const messageText = draft.messageText.trim()

  if (!senderId) throw new Error("Your identity is missing. Reopen the invite and try again.")
  if (!inviteCode) throw new Error("This invite is missing. Reopen the invite and try again.")
  if (!emoji) throw new Error("Choose an emoji before sending.")

  return {
    id: draft.id ?? crypto.randomUUID(),
    sender_id: senderId,
    invite_code: inviteCode,
    gesture_type: HIGHFIVE_WEB_GESTURE_TO_RELAY[draft.gesture],
    message_text: messageText || null,
    emoji,
    ...(draft.voiceUploadToken ? {
      voice_upload_token: draft.voiceUploadToken,
      audio_duration_ms: draft.audioDurationMs,
    } : {}),
  }
}
