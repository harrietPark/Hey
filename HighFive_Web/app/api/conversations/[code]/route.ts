import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import type {HighFive_ProductRelay} from "../../../HighFive_relayContract"
import {enforceRateLimit} from "../../../HighFive_security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request, context: {params: Promise<{code: string}>}) {
  const limited = await enforceRateLimit(request, "conversation_refresh", 120, 60)
  if (limited) return limited
  const {code: rawCode} = await context.params
  const code = rawCode.trim().toUpperCase()
  const senderId = new URL(request.url).searchParams.get("senderId")?.trim() ?? ""
  if (!/^[A-Z0-9]{4,12}$/.test(code) || !/^[0-9a-f-]{36}$/i.test(senderId)) {
    return NextResponse.json({error: "This conversation link isn’t valid."}, {status: 400})
  }

  try {
    const {data, error} = await getHighFiveServerSupabase().rpc("highfive_list_conversation", {
      p_invite_code: code,
      p_sender_id: senderId,
    })
    if (error) throw error
    const supabase = getHighFiveServerSupabase()
    const relays = await Promise.all(((Array.isArray(data) ? data : []) as HighFive_ProductRelay[]).map(async (relay) => {
      let audioUrl: string | null = null
      if (relay.audio_path) {
        const {data: signed, error: signedError} = await supabase.storage
          .from("hey-voice-notes")
          .createSignedUrl(relay.audio_path, 300)
        if (!signedError) audioUrl = signed.signedUrl
      }
      const {audio_path: _privatePath, ...safeRelay} = relay
      void _privatePath
      return {
        ...safeRelay,
        content_type: relay.content_type ?? (relay.audio_path ? "voice" : relay.message_text ? "text" : "emoji"),
        audio_url: audioUrl,
      }
    }))
    return NextResponse.json({relays}, {
      headers: {"Cache-Control": "no-store, max-age=0"},
    })
  } catch (error) {
    console.error("[Hey] Conversation lookup failed", {error})
    return NextResponse.json({error: "We couldn’t refresh this conversation."}, {status: 502})
  }
}
