import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import {
  enforceRateLimit,
  HIGHFIVE_VOICE_BODY_LIMIT,
  rejectOversizedBody,
} from "../../../HighFive_security"

export const runtime = "nodejs"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const oversized = rejectOversizedBody(request, HIGHFIVE_VOICE_BODY_LIMIT)
  if (oversized) return oversized
  const limited = await enforceRateLimit(request, "voice_upload", 5, 10 * 60)
  if (limited) return limited

  const receiverCode = request.headers.get("x-hey-receiver-code")?.trim() ?? ""
  const relayId = request.headers.get("x-hey-relay-id")?.trim() ?? ""
  const replyTo = request.headers.get("x-hey-reply-to")?.trim() ?? ""
  const durationMs = Number(request.headers.get("x-hey-audio-duration-ms"))
  if (
    receiverCode.length < 1 || receiverCode.length > 40 || !UUID.test(relayId) || !UUID.test(replyTo) ||
    !Number.isInteger(durationMs) || durationMs < 100 || durationMs > 20000 ||
    request.headers.get("content-type")?.split(";")[0]?.trim() !== "audio/wav"
  ) {
    return NextResponse.json({error: "The voice reply metadata was not valid."}, {status: 400})
  }

  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.byteLength < 48 || bytes.byteLength > HIGHFIVE_VOICE_BODY_LIMIT) {
    return NextResponse.json({error: "Voice replies must be short WAV recordings."}, {status: 400})
  }

  const supabase = getHighFiveServerSupabase()
  let audioPath: string | null = null
  try {
    const {data: original, error: originalError} = await supabase
      .from("highfive_relays")
      .select("sender_id, invite_code")
      .eq("id", replyTo)
      .eq("receiver_code", receiverCode)
      .eq("origin", "web")
      .maybeSingle()
    if (originalError) throw originalError
    if (!original?.sender_id || !original.invite_code) {
      return NextResponse.json({error: "The original Relay does not match this device."}, {status: 403})
    }

    audioPath = `specs/${original.invite_code}/${original.sender_id}/${relayId}.wav`
    const {error: uploadError} = await supabase.storage
      .from("hey-voice-notes")
      .upload(audioPath, bytes, {contentType: "audio/wav", upsert: false})
    if (uploadError && !/already exists|duplicate/i.test(uploadError.message)) throw uploadError

    const {data, error} = await supabase.rpc("highfive_send_specs_reply", {
      p_id: relayId,
      p_receiver_code: receiverCode,
      p_reply_to_message_id: replyTo,
      p_content_type: "voice",
      p_message_text: "",
      p_emoji: "🎙️",
      p_audio_path: audioPath,
      p_audio_duration_ms: durationMs,
    })
    if (error) throw error
    const created = Array.isArray(data) ? data[0] as {id?: string} | undefined : undefined
    if (created?.id !== relayId) throw new Error("Supabase did not confirm voice reply creation.")
    return NextResponse.json({id: relayId}, {status: 201})
  } catch (error) {
    if (audioPath) {
      const {error: cleanupError} = await supabase.storage.from("hey-voice-notes").remove([audioPath])
      if (cleanupError) console.error("[Hey] Specs voice cleanup failed", {error: cleanupError})
    }
    console.error("[Hey] Specs voice reply failed", {error})
    return NextResponse.json({error: "The voice reply could not be sent."}, {status: 502})
  }
}
