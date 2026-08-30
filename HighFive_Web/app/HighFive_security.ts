import "server-only"

import {createHmac, timingSafeEqual} from "node:crypto"
import {NextResponse} from "next/server"

import {getHighFiveServerSupabase} from "./HighFive_serverSupabase"

export const HIGHFIVE_JSON_BODY_LIMIT = 16 * 1024
export const HIGHFIVE_VOICE_BODY_LIMIT = 4 * 1024 * 1024
export const HIGHFIVE_VOICE_FORM_LIMIT = HIGHFIVE_VOICE_BODY_LIMIT + 64 * 1024

export type HighFive_VoiceUploadClaim = {
  relayId: string
  senderId: string
  inviteCode: string
  audioPath: string
  expiresAt: number
}

function getRateLimitSalt(): string {
  const salt = process.env.RATE_LIMIT_SALT
  if (!salt || salt.length < 32) {
    throw new Error("RATE_LIMIT_SALT must contain at least 32 characters.")
  }
  return salt
}

function hmac(value: string): Buffer {
  return createHmac("sha256", getRateLimitSalt()).update(value).digest()
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown"
}

export function rejectOversizedBody(request: Request, maxBytes: number): NextResponse | null {
  const raw = request.headers.get("content-length")
  if (!raw) return null
  const length = Number(raw)
  if (!Number.isSafeInteger(length) || length < 0) {
    return NextResponse.json({error: "The request size was not valid."}, {status: 400})
  }
  if (length > maxBytes) {
    return NextResponse.json({error: "That request is too large."}, {status: 413})
  }
  return null
}

export async function readJsonBody(request: Request, maxBytes = HIGHFIVE_JSON_BODY_LIMIT): Promise<unknown> {
  const oversized = rejectOversizedBody(request, maxBytes)
  if (oversized) throw oversized
  const text = await request.text()
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw NextResponse.json({error: "That request is too large."}, {status: 413})
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw NextResponse.json({error: "The request was not valid JSON."}, {status: 400})
  }
}

export function requireSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin")
  const expected = new URL(request.url).origin
  if (!origin || origin !== expected) {
    return NextResponse.json({error: "This request did not come from the Hey web app."}, {status: 403})
  }
  return null
}

export async function enforceRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<NextResponse | null> {
  const identifierHash = hmac(`${scope}:${clientAddress(request)}`).toString("hex")
  const {data, error} = await getHighFiveServerSupabase().rpc("highfive_take_rate_limit", {
    p_scope: scope,
    p_identifier_hash: identifierHash,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  })
  if (error) throw error
  const result = Array.isArray(data) ? data[0] as {allowed?: boolean; retry_after_seconds?: number} | undefined : undefined
  if (!result?.allowed) {
    const retryAfter = Math.max(1, Math.ceil(result?.retry_after_seconds ?? windowSeconds))
    return NextResponse.json(
      {error: "Too many requests. Please wait a moment and try again."},
      {status: 429, headers: {"Retry-After": String(retryAfter)}},
    )
  }
  return null
}

export function issueVoiceUploadToken(claim: Omit<HighFive_VoiceUploadClaim, "expiresAt">): string {
  const payload: HighFive_VoiceUploadClaim = {...claim, expiresAt: Date.now() + 10 * 60 * 1000}
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  return `${encoded}.${hmac(encoded).toString("base64url")}`
}

export function verifyVoiceUploadToken(token: string): HighFive_VoiceUploadClaim | null {
  const [encoded, signature, extra] = token.split(".")
  if (!encoded || !signature || extra) return null
  const provided = Buffer.from(signature, "base64url")
  const expected = hmac(encoded)
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null
  try {
    const claim = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as HighFive_VoiceUploadClaim
    if (!claim || typeof claim !== "object" || claim.expiresAt < Date.now()) return null
    return claim
  } catch {
    return null
  }
}

export function responseFromThrown(error: unknown, fallback: string): NextResponse {
  if (error instanceof NextResponse) return error
  console.error("[Hey] API request failed", {error})
  return NextResponse.json({error: fallback}, {status: 502})
}
