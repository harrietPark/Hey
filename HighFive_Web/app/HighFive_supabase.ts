import type {HighFive_ProductRelay, HighFive_ProductRelayInsert} from "./HighFive_relayContract"

export async function insertHighFiveProductRelay(relay: HighFive_ProductRelayInsert): Promise<HighFive_ProductRelay> {
  let response: Response
  try {
    response = await fetch("/api/relays", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(relay),
    })
  } catch (error) {
    console.error("[Hey] Relay request failed before a response was received", {relayId: relay.id, error})
    throw new Error("We couldn’t reach Hey. Your message is still here—try again.")
  }

  const body = await response.json().catch(() => ({})) as {relay?: HighFive_ProductRelay; error?: string}
  if (!response.ok || !body.relay) {
    console.error("[Hey] Relay send was rejected", {relayId: relay.id, status: response.status, body})
    throw new Error(body.error || "We couldn’t send that Hey. Please try again.")
  }
  return body.relay
}

export async function uploadHighFiveVoiceNote(input: {
  relayId: string
  senderId: string
  inviteCode: string
  wav: Blob
}): Promise<{voiceUploadToken: string}> {
  const body = new FormData()
  body.set("relayId", input.relayId)
  body.set("senderId", input.senderId)
  body.set("inviteCode", input.inviteCode)
  body.set("audio", input.wav, `${input.relayId}.wav`)
  let response: Response
  try {
    response = await fetch("/api/voice-notes", {method: "POST", body})
  } catch (error) {
    console.error("[Hey] Voice upload failed before a response was received", {relayId: input.relayId, error})
    throw new Error("We couldn’t upload that voice note. Your recording is still here—try again.")
  }
  const result = await response.json().catch(() => ({})) as {voiceUploadToken?: string; error?: string}
  if (!response.ok || !result.voiceUploadToken) {
    console.error("[Hey] Voice upload was rejected", {relayId: input.relayId, status: response.status, result})
    throw new Error(result.error || "We couldn’t upload that voice note. Please try again.")
  }
  return {voiceUploadToken: result.voiceUploadToken}
}
