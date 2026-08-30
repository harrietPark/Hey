import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import {enforceRateLimit, readJsonBody, responseFromThrown} from "../../../HighFive_security"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "lens_display_name", 10, 60)
  if (limited) return limited
  try {
    const body = await readJsonBody(request) as {deviceId?: unknown; displayName?: unknown}
    if (
      typeof body?.deviceId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.deviceId) ||
      typeof body.displayName !== "string" || body.displayName !== body.displayName.trim() ||
      body.displayName.length < 1 || body.displayName.length > 40
    ) {
      return NextResponse.json({error: "The device name was not valid."}, {status: 400})
    }
    const {data, error} = await getHighFiveServerSupabase().rpc("highfive_set_device_display_name", {
      p_device_id: body.deviceId,
      p_display_name: body.displayName,
    })
    if (error) throw error
    const identity = Array.isArray(data) ? data[0] : null
    if (!identity) return NextResponse.json({error: "The device name could not be saved."}, {status: 404})
    return NextResponse.json({identity})
  } catch (error) {
    return responseFromThrown(error, "The device name could not be saved.")
  }
}
