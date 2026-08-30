import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../HighFive_serverSupabase"
import {isHighFivePresenceColor, isHighFivePresenceStyle, type HighFive_Identity} from "../../HighFive_presenceContract"
import {enforceRateLimit, readJsonBody, requireSameOrigin, responseFromThrown} from "../../HighFive_security"

export const runtime = "nodejs"

function isPresenceRequest(value: unknown): value is HighFive_Identity & {invite_code: string} {
  if (!value || typeof value !== "object") return false
  const item = value as Record<string, unknown>
  return (
    typeof item.sender_id === "string" && /^[0-9a-f-]{36}$/i.test(item.sender_id) &&
    typeof item.invite_code === "string" && /^[A-Z0-9]{4,12}$/.test(item.invite_code) &&
    typeof item.display_name === "string" && item.display_name.length >= 1 && item.display_name.length <= 40 && item.display_name === item.display_name.trim() &&
    isHighFivePresenceStyle(item.presence_style) &&
    isHighFivePresenceColor(item.presence_color) &&
    Object.keys(item).every((key) => ["sender_id", "invite_code", "display_name", "presence_style", "presence_color"].includes(key))
  )
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request)
  if (originError) return originError
  const limited = await enforceRateLimit(request, "presence_update", 10, 60)
  if (limited) return limited

  let body: HighFive_Identity & {invite_code: string}
  try {
    const candidate = await readJsonBody(request)
    if (!isPresenceRequest(candidate)) {
      return NextResponse.json({error: "Check your name and Presence, then try again."}, {status: 400})
    }
    body = candidate
  } catch (error) {
    return responseFromThrown(error, "That Presence request wasn’t valid.")
  }

  try {
    const {data, error} = await getHighFiveServerSupabase().rpc("highfive_upsert_presence", {
      p_sender_id: body.sender_id,
      p_invite_code: body.invite_code,
      p_display_name: body.display_name,
      p_presence_style: body.presence_style,
      p_presence_color: body.presence_color,
    })
    if (error) throw error
    const identity = Array.isArray(data) ? data[0] as HighFive_Identity | undefined : undefined
    if (!identity) throw new Error("Supabase did not confirm the Presence.")
    return NextResponse.json({identity}, {status: 200})
  } catch (error) {
    console.error("[Hey] Presence save failed", {error})
    return NextResponse.json({error: "We couldn’t save your Presence. Please try again."}, {status: 502})
  }
}
