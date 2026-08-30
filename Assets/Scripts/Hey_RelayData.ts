export enum Hey_RelayGesture {
  HighFive = 0,
  FingerHeart = 1,
  Victory = 2,
  ThumbsUp = 3,
}

export type Hey_RelayContent = {
  id?: string
  senderKey: string
  senderId?: string
  gesture: Hey_RelayGesture
  gestureName: string
  cueEmoji: string
  sender: string
  receivedTime: string
  createdAt?: string
  message: string
  emoji: string
  instruction: string
  hasVoiceNote: boolean
  contentType: "text" | "emoji" | "voice"
  audioPath?: string
  audioDurationMs?: number
  inviteCode?: string
  replyToMessageId?: string
  presenceStyle: Hey_PresenceStyle
  presenceColor: Hey_PresenceColor
}

export type Hey_PresenceStyle = "drop" | "pebble" | "bloom" | "comet" | "muse"
export type Hey_PresenceColor = "honey" | "rose" | "sage" | "lilac" | "sky"

export type Hey_StoredRelay = {
  id: string
  sender_name: string
  receiver_code: string
  gesture_type: string
  message_text: string | null
  emoji: string
  created_at: string
  opened_at: string | null
  sender_key?: string
  sender_id?: string | null
  invite_code?: string | null
  origin?: string
  presence_style?: string
  presence_color?: string
  content_type?: string
  audio_path?: string | null
  audio_duration_ms?: number | null
  reply_to_message_id?: string | null
}

export type Hey_PresenceSnapshotRelay = Hey_StoredRelay & {
  sender_key: string
  sender_id: string | null
  invite_code: string | null
  origin: string
  presence_style: string
  presence_color: string
}

type GesturePresentation = {
  gesture: Hey_RelayGesture
  gestureName: string
  cueEmoji: string
  instruction: string
}

const STORED_GESTURE_PRESENTATION: {[gestureType: string]: GesturePresentation} = {
  high_five: {
    gesture: Hey_RelayGesture.HighFive,
    gestureName: "High Five",
    cueEmoji: "🖐️",
    instruction: "Meet the palm",
  },
  finger_heart: {
    gesture: Hey_RelayGesture.FingerHeart,
    gestureName: "Finger Heart",
    cueEmoji: "🫰",
    instruction: "Make a finger heart and hold",
  },
  peace: {
    gesture: Hey_RelayGesture.Victory,
    gestureName: "Peace",
    cueEmoji: "✌️",
    instruction: "Make a V sign and hold",
  },
  thumbs_up: {
    gesture: Hey_RelayGesture.ThumbsUp,
    gestureName: "Thumbs Up",
    cueEmoji: "👍",
    instruction: "Give a thumbs up and hold",
  },
}

export function getHey_RelayContentFromStored(
  stored: Hey_StoredRelay,
): Hey_RelayContent | null {
  const presentation = STORED_GESTURE_PRESENTATION[stored.gesture_type]
  if (!presentation) {
    return null
  }
  return {
    id: stored.id,
    senderKey: stored.sender_key || legacySenderKey(stored.sender_name),
    senderId: stored.sender_id || undefined,
    gesture: presentation.gesture,
    gestureName: presentation.gestureName,
    cueEmoji: presentation.cueEmoji,
    sender: sanitizeSenderName(stored.sender_name),
    receivedTime: formatHey_RelativeTime(stored.created_at),
    createdAt: stored.created_at,
    message: stored.message_text || "",
    emoji: stored.emoji.trim() || "✨",
    instruction: presentation.instruction,
    hasVoiceNote: stored.content_type === "voice" && typeof stored.audio_path === "string",
    contentType: stored.content_type === "voice"
      ? "voice"
      : stored.content_type === "emoji" ? "emoji" : "text",
    audioPath: stored.audio_path || undefined,
    audioDurationMs: stored.audio_duration_ms || undefined,
    inviteCode: stored.invite_code || undefined,
    replyToMessageId: stored.reply_to_message_id || undefined,
    presenceStyle: normalizePresenceStyle(stored.presence_style),
    presenceColor: normalizePresenceColor(stored.presence_color),
  }
}

export function normalizePresenceStyle(value: string | undefined): Hey_PresenceStyle {
  if (value === "pebble" || value === "bloom" || value === "comet" || value === "muse") {
    return value
  }
  return "drop"
}

export function normalizePresenceColor(value: string | undefined): Hey_PresenceColor {
  if (value === "rose" || value === "sage" || value === "lilac" || value === "sky") {
    return value
  }
  return "honey"
}

export function getHey_PresenceColor(value: Hey_PresenceColor): vec4 {
  switch (value) {
    case "rose": return new vec4(0.96, 0.56, 0.66, 0.94)
    case "sage": return new vec4(0.55, 0.78, 0.63, 0.94)
    case "lilac": return new vec4(0.69, 0.58, 0.92, 0.94)
    case "sky": return new vec4(0.48, 0.75, 0.94, 0.94)
    default: return new vec4(0.96, 0.78, 0.34, 0.94)
  }
}

export function formatHey_RelativeTime(createdAt: string, nowMs: number = Date.now()): string {
  const date = new Date(createdAt)
  if (isNaN(date.getTime())) {
    return "Just now"
  }
  const ageMs = Math.max(0, nowMs - date.getTime())
  const minuteMs = 60 * 1000
  const hourMs = 60 * minuteMs
  const dayMs = 24 * hourMs
  if (ageMs < minuteMs) {
    return "Just now"
  }
  if (ageMs < hourMs) {
    return `${Math.floor(ageMs / minuteMs)} min ago`
  }
  if (ageMs < dayMs) {
    const hours = Math.floor(ageMs / hourMs)
    return `${hours} hr${hours === 1 ? "" : "s"} ago`
  }
  if (ageMs < 7 * dayMs) {
    return `${Math.floor(ageMs / dayMs)}d ago`
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  return `${months[date.getMonth()]} ${date.getDate()}`
}

function sanitizeSenderName(senderName: string): string {
  const trimmed = senderName.trim()
  return trimmed.length > 0 ? trimmed : "Someone"
}

function legacySenderKey(senderName: string): string {
  return `legacy:${sanitizeSenderName(senderName).toLowerCase()}`
}
