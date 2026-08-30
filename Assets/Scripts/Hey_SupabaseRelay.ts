import {Hey_PresenceSnapshotRelay} from "./Hey_RelayData"

const relayProject = requireAsset(
  "../Hey_SupabaseProject_exjpbutsvaeyyrqzvakv.supabaseProject",
) as SupabaseProject

const PRESENCE_SNAPSHOT_RPC = "/rest/v1/rpc/highfive_receive_presence_snapshot"
const OPEN_RPC = "/rest/v1/rpc/highfive_open_relay"
const REPLY_RPC = "/rest/v1/rpc/highfive_send_specs_reply"
const HEY_API_BASE = "https://hey-topaz-delta.vercel.app"

export type Hey_DeviceRegistration = {
  deviceId: string
  invitationCode: string
  receiverCode: string
  displayName: string | null
}

/** Minimal Supabase transport for the development receiver-code contract. */
export class Hey_SupabaseRelay {
  private readonly supabaseModule = require("LensStudio:SupabaseModule") as SupabaseModule
  private readonly internetModule = require("LensStudio:InternetModule") as InternetModule

  async registerDevice(deviceId: string): Promise<Hey_DeviceRegistration> {
    const response = await this.postApp("/api/lens/register", {deviceId})
    const payload = await this.readPayload(response)
    if (!response.ok) {
      throw new Error(`device registration RPC failed (${response.status}): ${this.describe(payload)}`)
    }
    const value = payload?.registration
    if (!value
      || value.device_id !== deviceId
      || typeof value.invitation_code !== "string"
      || !/^[A-Z0-9]{6}$/.test(value.invitation_code)
      || typeof value.receiver_code !== "string"
      || value.receiver_code.length < 1
      || value.receiver_code.length > 40) {
      throw new Error("device registration RPC returned an invalid route")
    }
    return {
      deviceId: value.device_id,
      invitationCode: value.invitation_code,
      receiverCode: value.receiver_code,
      displayName: typeof value.display_name === "string" && value.display_name.trim().length > 0
        ? value.display_name.trim()
        : null,
    }
  }

  async setDeviceDisplayName(deviceId: string, displayName: string): Promise<string> {
    const response = await this.postApp("/api/lens/display-name", {deviceId, displayName})
    const payload = await this.readPayload(response)
    if (!response.ok) {
      throw new Error(`display name RPC failed (${response.status}): ${this.describe(payload)}`)
    }
    const value = payload?.identity
    if (!value
      || value.device_id !== deviceId
      || typeof value.display_name !== "string"
      || value.display_name.trim().length < 1
      || value.display_name.length > 40) {
      throw new Error("display name RPC returned an invalid device identity")
    }
    return value.display_name.trim()
  }

  async receivePresenceSnapshot(receiverCode: string, limit: number = 100): Promise<Hey_PresenceSnapshotRelay[]> {
    const response = await this.post(PRESENCE_SNAPSHOT_RPC, {
      p_receiver_code: receiverCode,
      p_limit: limit,
    })
    const payload = await this.readPayload(response)
    if (!response.ok) {
      throw new Error(`presence snapshot RPC failed (${response.status}): ${this.describe(payload)}`)
    }
    if (!Array.isArray(payload)) {
      throw new Error("presence snapshot RPC returned a non-array payload")
    }
    const relays: Hey_PresenceSnapshotRelay[] = []
    for (const value of payload) {
      if (!this.isPresenceSnapshotRelay(value)) {
        throw new Error("presence snapshot RPC returned an invalid Relay payload")
      }
      relays.push(value)
    }
    return relays
  }

  async markOpened(relayId: string, receiverCode: string): Promise<boolean> {
    const response = await this.post(OPEN_RPC, {
      p_id: relayId,
      p_receiver_code: receiverCode,
    })
    const payload = await this.readPayload(response)
    if (!response.ok) {
      throw new Error(`open RPC failed (${response.status}): ${this.describe(payload)}`)
    }
    return Array.isArray(payload)
      && payload.length === 1
      && payload[0] !== null
      && typeof payload[0].id === "string"
      && typeof payload[0].opened_at === "string"
  }

  async sendReply(input: {
    id: string
    receiverCode: string
    replyToMessageId: string
    contentType: "text" | "emoji" | "voice"
    messageText?: string
    emoji?: string
    audioPath?: string
    audioDurationMs?: number
  }): Promise<string> {
    const response = await this.post(REPLY_RPC, {
      p_id: input.id,
      p_receiver_code: input.receiverCode,
      p_reply_to_message_id: input.replyToMessageId,
      p_content_type: input.contentType,
      p_message_text: input.messageText || "",
      p_emoji: input.emoji || "✨",
      p_audio_path: input.audioPath || null,
      p_audio_duration_ms: input.audioDurationMs || null,
    })
    const payload = await this.readPayload(response)
    if (!response.ok) throw new Error(`reply RPC failed (${response.status}): ${this.describe(payload)}`)
    if (!Array.isArray(payload) || payload.length !== 1 || typeof payload[0]?.id !== "string") {
      throw new Error("reply RPC did not confirm message creation")
    }
    return payload[0].id
  }

  async getVoicePlaybackUrl(receiverCode: string, relayId: string): Promise<string> {
    const response = await this.postApp("/api/lens/voice-url", {receiverCode, relayId})
    const payload = await this.readPayload(response)
    if (!response.ok || typeof payload?.audioUrl !== "string") {
      throw new Error(`voice URL request failed (${response.status}): ${this.describe(payload)}`)
    }
    return payload.audioUrl
  }

  async sendVoiceReply(input: {
    id: string
    receiverCode: string
    replyToMessageId: string
    bytes: Uint8Array
    audioDurationMs: number
  }): Promise<string> {
    const response = await this.internetModule.fetch(HEY_API_BASE + "/api/lens/voice-replies", {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        "X-Hey-Receiver-Code": input.receiverCode,
        "X-Hey-Relay-Id": input.id,
        "X-Hey-Reply-To": input.replyToMessageId,
        "X-Hey-Audio-Duration-Ms": String(input.audioDurationMs),
      },
      body: input.bytes,
    })
    const payload = await this.readPayload(response)
    if (!response.ok || payload?.id !== input.id) {
      throw new Error(`voice reply failed (${response.status}): ${this.describe(payload)}`)
    }
    return input.id
  }

  private post(path: string, body: {[key: string]: string | number | null}): Promise<Response> {
    return this.supabaseModule.performSupabaseRequest(relayProject.url + path, {
      method: "POST",
      headers: {
        apikey: relayProject.publicToken,
        Authorization: `Bearer ${relayProject.publicToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
  }

  private postApp(path: string, body: {[key: string]: string | number | null}): Promise<Response> {
    return this.internetModule.fetch(HEY_API_BASE + path, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body),
    })
  }

  private async readPayload(response: Response): Promise<any> {
    const body = await response.text()
    if (body.length === 0) {
      return null
    }
    try {
      return JSON.parse(body)
    } catch (_error) {
      return body
    }
  }

  private isPresenceSnapshotRelay(value: any): value is Hey_PresenceSnapshotRelay {
    return value !== null
      && typeof value === "object"
      && typeof value.id === "string"
      && typeof value.sender_key === "string"
      && (value.sender_id === null || typeof value.sender_id === "string")
      && typeof value.sender_name === "string"
      && typeof value.receiver_code === "string"
      && typeof value.gesture_type === "string"
      && (value.message_text === null || typeof value.message_text === "string")
      && typeof value.emoji === "string"
      && typeof value.created_at === "string"
      && (value.opened_at === null || typeof value.opened_at === "string")
      && (value.invite_code === null || typeof value.invite_code === "string")
      && typeof value.origin === "string"
      && typeof value.presence_style === "string"
      && typeof value.presence_color === "string"
      && (value.content_type === undefined || typeof value.content_type === "string")
      && (value.audio_path === undefined || value.audio_path === null || typeof value.audio_path === "string")
      && (value.audio_duration_ms === undefined || value.audio_duration_ms === null || typeof value.audio_duration_ms === "number")
      && (value.reply_to_message_id === undefined || value.reply_to_message_id === null || typeof value.reply_to_message_id === "string")
  }

  private describe(payload: any): string {
    const value = typeof payload === "string" ? payload : JSON.stringify(payload)
    return value.length <= 180 ? value : value.slice(0, 180) + "…"
  }
}
