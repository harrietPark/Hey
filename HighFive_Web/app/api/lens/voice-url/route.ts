import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import {enforceRateLimit, readJsonBody, responseFromThrown} from "../../../HighFive_security"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "lens_voice_playback", 120, 60)
  if (limited) return limited
  try {
    const body = await readJsonBody(request) as {receiverCode?: unknown; relayId?: unknown}
    if (
      typeof body?.receiverCode !== "string" || body.receiverCode.length < 1 || body.receiverCode.length > 40 ||
      typeof body.relayId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.relayId)
    ) {
      return NextResponse.json({error: "The voice request was not valid."}, {status: 400})
    }
    const supabase = getHighFiveServerSupabase()
    const {data: relay, error} = await supabase
      .from("highfive_relays")
      .select("audio_path")
      .eq("id", body.relayId)
      .eq("receiver_code", body.receiverCode)
      .eq("content_type", "voice")
      .maybeSingle()
    if (error) throw error
    if (!relay?.audio_path) return NextResponse.json({error: "That voice note is not available."}, {status: 404})
    const {data: signed, error: signedError} = await supabase.storage
      .from("hey-voice-notes")
      .createSignedUrl(relay.audio_path, 300)
    if (signedError) throw signedError
    return NextResponse.json({audioUrl: signed.signedUrl, expiresIn: 300})
  } catch (error) {
    return responseFromThrown(error, "That voice note could not be loaded.")
  }
}
