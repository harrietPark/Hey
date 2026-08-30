import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../HighFive_serverSupabase"
import {
  enforceRateLimit,
  HIGHFIVE_VOICE_FORM_LIMIT,
  issueVoiceUploadToken,
  rejectOversizedBody,
  requireSameOrigin,
} from "../../HighFive_security"

export const runtime = "nodejs"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const originError = requireSameOrigin(request)
  if (originError) return originError
  const oversized = rejectOversizedBody(request, HIGHFIVE_VOICE_FORM_LIMIT)
  if (oversized) return oversized
  const limited = await enforceRateLimit(request, "voice_upload", 5, 10 * 60)
  if (limited) return limited

  try {
    const form = await request.formData()
    const relayId = String(form.get("relayId") ?? "")
    const senderId = String(form.get("senderId") ?? "")
    const inviteCode = String(form.get("inviteCode") ?? "").trim().toUpperCase()
    const audio = form.get("audio")
    if (!UUID.test(relayId) || !UUID.test(senderId) || !/^[A-Z0-9]{4,12}$/.test(inviteCode) || !(audio instanceof File)) {
      return NextResponse.json({error: "That voice note could not be prepared."}, {status: 400})
    }
    if (audio.type !== "audio/wav" || audio.size < 48 || audio.size > 4 * 1024 * 1024) {
      return NextResponse.json({error: "Voice notes must be short WAV recordings."}, {status: 400})
    }

    const supabase = getHighFiveServerSupabase()
    const {data: person, error: personError} = await supabase
      .from("highfive_people")
      .select("id")
      .eq("id", senderId)
      .eq("invite_code", inviteCode)
      .maybeSingle()
    if (personError) throw personError
    if (!person) return NextResponse.json({error: "This sender is not paired with that invite."}, {status: 403})

    const audioPath = `web/${inviteCode}/${senderId}/${relayId}.wav`
    const bytes = new Uint8Array(await audio.arrayBuffer())
    const {error} = await supabase.storage
      .from("hey-voice-notes")
      .upload(audioPath, bytes, {contentType: "audio/wav", upsert: false})
    if (error && !/already exists|duplicate/i.test(error.message)) throw error
    const voiceUploadToken = issueVoiceUploadToken({relayId, senderId, inviteCode, audioPath})
    return NextResponse.json({voiceUploadToken}, {status: 201})
  } catch (error) {
    console.error("[Hey] Voice-note upload failed", {error})
    return NextResponse.json({error: "We couldn’t upload that voice note. Please try again."}, {status: 502})
  }
}
