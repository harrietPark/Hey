import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "../../../HighFive_serverSupabase"
import {enforceRateLimit, readJsonBody, responseFromThrown} from "../../../HighFive_security"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "lens_register", 10, 60)
  if (limited) return limited
  try {
    const body = await readJsonBody(request) as {deviceId?: unknown}
    if (typeof body?.deviceId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.deviceId)) {
      return NextResponse.json({error: "The device identity was not valid."}, {status: 400})
    }
    const {data, error} = await getHighFiveServerSupabase().rpc("highfive_register_device", {
      p_device_id: body.deviceId,
    })
    if (error) throw error
    const registration = Array.isArray(data) ? data[0] : null
    if (!registration) return NextResponse.json({error: "The device could not be registered."}, {status: 502})
    return NextResponse.json({registration})
  } catch (error) {
    return responseFromThrown(error, "The device could not be registered.")
  }
}
