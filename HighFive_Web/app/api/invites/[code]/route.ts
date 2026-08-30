import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import type {HighFive_Invite} from "../../../HighFive_presenceContract"
import {enforceRateLimit} from "../../../HighFive_security"

export const runtime = "nodejs"

export async function GET(_request: Request, context: {params: Promise<{code: string}>}) {
  const limited = await enforceRateLimit(_request, "invite_lookup", 60, 60)
  if (limited) return limited
  const {code: rawCode} = await context.params
  const code = rawCode.trim().toUpperCase()
  if (!/^[A-Z0-9]{4,12}$/.test(code)) {
    return NextResponse.json({error: "That invite link doesn’t look right."}, {status: 400})
  }

  try {
    const {data, error} = await getHighFiveServerSupabase().rpc("highfive_get_invite", {p_code: code})
    if (error) throw error
    const value = Array.isArray(data) ? data[0] as HighFive_Invite | undefined : undefined
    if (!value) return NextResponse.json({error: "That invite has expired or doesn’t exist."}, {status: 404})
    const invite: HighFive_Invite = {
      code: value.code,
      receiver_display_name: typeof value.receiver_display_name === "string" && value.receiver_display_name.trim()
        ? value.receiver_display_name.trim()
        : null,
      receiver_presence_style: value.receiver_presence_style,
      receiver_presence_color: value.receiver_presence_color,
    }
    return NextResponse.json({invite})
  } catch (error) {
    console.error("[Hey] Invite lookup failed", {error})
    return NextResponse.json({error: "We couldn’t open this invite just now."}, {status: 502})
  }
}
