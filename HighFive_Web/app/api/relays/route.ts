import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../HighFive_serverSupabase"
import {
  enforceRateLimit,
  readJsonBody,
  requireSameOrigin,
  responseFromThrown,
  verifyVoiceUploadToken,
} from "../../HighFive_security"
import {
  HIGHFIVE_GESTURE_TYPES,
  type HighFive_GestureType,
  type HighFive_ProductRelay,
} from "../../HighFive_relayContract"

export const runtime = "nodejs"

type RelayRequest = {
  id: string
  sender_id: string
  invite_code: string
  gesture_type: HighFive_GestureType
  message_text: string | null
  emoji: string
  voice_upload_token?: string
  audio_duration_ms?: number
}

function isRelayRequest(value: unknown): value is RelayRequest {
  if (!value || typeof value !== "object") return false
  const relay = value as Record<string, unknown>
  return (
    typeof relay.id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(relay.id) &&
    typeof relay.sender_id === "string" && /^[0-9a-f-]{36}$/i.test(relay.sender_id) &&
    typeof relay.invite_code === "string" && /^[A-Z0-9]{4,12}$/.test(relay.invite_code) &&
    typeof relay.gesture_type === "string" && HIGHFIVE_GESTURE_TYPES.includes(relay.gesture_type as HighFive_GestureType) &&
    (relay.message_text === null || (
      typeof relay.message_text === "string" && relay.message_text.length >= 1 && relay.message_text.length <= 280 && relay.message_text === relay.message_text.trim()
    )) &&
    typeof relay.emoji === "string" && relay.emoji.length >= 1 && relay.emoji.length <= 32 &&
    (relay.voice_upload_token === undefined || (
      typeof relay.voice_upload_token === "string" && relay.voice_upload_token.length <= 4096 &&
      typeof relay.audio_duration_ms === "number" && relay.audio_duration_ms >= 100 && relay.audio_duration_ms <= 20000
    )) &&
    Object.keys(relay).every((key) => [
      "id", "sender_id", "invite_code", "gesture_type", "message_text", "emoji", "voice_upload_token", "audio_duration_ms",
    ].includes(key))
  )
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request)
  if (originError) return originError
  const limited = await enforceRateLimit(request, "relay_send", 20, 60)
  if (limited) return limited

  let relay: RelayRequest
  try {
    const body = await readJsonBody(request)
    if (!isRelayRequest(body)) {
      return NextResponse.json({error: "Check the Relay details and try again."}, {status: 400})
    }
    relay = body
  } catch (error) {
    return responseFromThrown(error, "The Relay request was not valid JSON.")
  }

  const claim = relay.voice_upload_token ? verifyVoiceUploadToken(relay.voice_upload_token) : null
  if (relay.voice_upload_token && (
    !claim || claim.relayId !== relay.id || claim.senderId !== relay.sender_id || claim.inviteCode !== relay.invite_code
  )) {
    return NextResponse.json({error: "That voice upload is no longer valid. Please record it again."}, {status: 400})
  }

  const supabase = getHighFiveServerSupabase()
  try {
    const rpcName = claim ? "highfive_send_invite_voice_relay" : "highfive_send_invite_relay"
    const rpcArgs: Record<string, unknown> = {
      p_id: relay.id,
      p_sender_id: relay.sender_id,
      p_invite_code: relay.invite_code,
      p_gesture_type: relay.gesture_type,
      p_message_text: relay.message_text,
      p_emoji: relay.emoji,
    }
    if (claim) {
      rpcArgs.p_audio_path = claim.audioPath
      rpcArgs.p_audio_duration_ms = relay.audio_duration_ms
    }
    const {data, error} = await supabase.rpc(rpcName, rpcArgs)
    if (error) throw error
    const created = Array.isArray(data) ? data[0] as HighFive_ProductRelay | undefined : undefined
    if (!created) throw new Error("Supabase did not confirm Relay creation.")
    const {audio_path: _privatePath, ...safeRelay} = created
    void _privatePath
    return NextResponse.json({relay: safeRelay}, {status: 201})
  } catch (error) {
    if (claim) {
      const {error: cleanupError} = await supabase.storage.from("hey-voice-notes").remove([claim.audioPath])
      if (cleanupError) console.error("[Hey] Orphaned voice cleanup failed", {error: cleanupError})
    }
    console.error("[Hey] Relay creation failed", {error})
    return NextResponse.json(
      {error: "We couldn’t send that Relay. Your message is still here—please try again."},
      {status: 502},
    )
  }
}
