/**
 * Hey_PresenceStore owns the data-only grouping of Relay rows into people.
 * It never touches the scene, hand tracking, or Supabase acknowledgement path.
 */
import {
  getHey_RelayContentFromStored,
  Hey_PresenceColor,
  Hey_PresenceSnapshotRelay,
  Hey_PresenceStyle,
  Hey_RelayContent,
  normalizePresenceColor,
  normalizePresenceStyle,
} from "./Hey_RelayData"

export type Hey_PresenceThreadEntry = {
  relayId: string
  gestureName: string
  cueEmoji: string
  message: string
  emoji: string
  createdAt: string
  openedAt: string
  contentType: "text" | "emoji" | "voice"
  audioPath?: string
  audioDurationMs?: number
  origin?: "web" | "specs"
}

export type Hey_PresenceModel = {
  key: string
  senderId?: string
  displayName: string
  style: Hey_PresenceStyle
  color: Hey_PresenceColor
  unread: Hey_RelayContent[]
  history: Hey_PresenceThreadEntry[]
  firstSeenAt: string
}

export type Hey_PresenceIngestResult = {
  newPresenceKeys: string[]
  newUnreadRelayIds: string[]
}

export class Hey_PresenceStore {
  private readonly contacts: {[senderKey: string]: Hey_PresenceModel} = {}
  private readonly rowsById: {[relayId: string]: Hey_PresenceSnapshotRelay} = {}

  public ingest(rows: Hey_PresenceSnapshotRelay[]): Hey_PresenceIngestResult {
    const result: Hey_PresenceIngestResult = {newPresenceKeys: [], newUnreadRelayIds: []}
    for (const row of rows) {
      const relay = getHey_RelayContentFromStored(row)
      if (!relay) {
        console.warn(`[Hey_PresenceStore] Unsupported gesture ignored id=${row.id.slice(0, 8)} type=${row.gesture_type}`)
        continue
      }
      const existed = this.rowsById[row.id] !== undefined
      this.rowsById[row.id] = row
      let contact = this.contacts[row.sender_key]
      if (!contact) {
        contact = {
          key: row.sender_key,
          senderId: row.sender_id || undefined,
          displayName: relay.sender,
          style: normalizePresenceStyle(row.presence_style),
          color: normalizePresenceColor(row.presence_color),
          unread: [],
          history: [],
          firstSeenAt: row.created_at,
        }
        this.contacts[row.sender_key] = contact
        result.newPresenceKeys.push(row.sender_key)
      } else {
        contact.displayName = relay.sender
        contact.style = normalizePresenceStyle(row.presence_style)
        contact.color = normalizePresenceColor(row.presence_color)
      }
      if (!existed && row.opened_at === null) {
        result.newUnreadRelayIds.push(row.id)
      }
    }
    this.rebuildQueues()
    return result
  }

  public all(): Hey_PresenceModel[] {
    return Object.keys(this.contacts)
      .map((key) => this.contacts[key])
      .sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt))
  }

  public get(senderKey: string): Hey_PresenceModel | null {
    return this.contacts[senderKey] || null
  }

  public getOldestUnread(senderKey?: string): Hey_RelayContent | null {
    if (senderKey) {
      const contact = this.contacts[senderKey]
      return contact && contact.unread.length > 0 ? contact.unread[0] : null
    }
    let oldest: Hey_RelayContent | null = null
    for (const contact of this.all()) {
      const candidate = contact.unread[0]
      if (!candidate) continue
      if (!oldest || (candidate.createdAt || "").localeCompare(oldest.createdAt || "") < 0) {
        oldest = candidate
      }
    }
    return oldest
  }

  public getUnreadById(relayId: string): Hey_RelayContent | null {
    const row = this.rowsById[relayId]
    if (!row || row.opened_at !== null || row.origin !== "web") return null
    return getHey_RelayContentFromStored(row)
  }

  public markOpened(relayId: string, openedAt: string): void {
    const row = this.rowsById[relayId]
    if (!row || row.opened_at !== null) return
    row.opened_at = openedAt
    this.rebuildQueues()
  }

  public storedRelay(relayId: string): Hey_PresenceSnapshotRelay | null {
    return this.rowsById[relayId] || null
  }

  /**
   * Adds a confirmed Specs reply to the in-session memory trail without
   * changing the remote receive/query contract. The web remains the source of
   * truth; this only lets the wearer immediately revisit what they just sent.
   */
  public appendReplyHistory(senderKey: string, entry: Hey_PresenceThreadEntry): void {
    const contact = this.contacts[senderKey]
    if (!contact || contact.history.some((item) => item.relayId === entry.relayId)) return
    contact.history.push(entry)
    contact.history.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  private rebuildQueues(): void {
    for (const contact of this.all()) {
      contact.unread = []
      contact.history = []
    }
    const rows = Object.keys(this.rowsById)
      .map((id) => this.rowsById[id])
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
    for (const row of rows) {
      const contact = this.contacts[row.sender_key]
      const relay = getHey_RelayContentFromStored(row)
      if (!contact || !relay) continue
      if (row.opened_at === null) {
        contact.unread.push(relay)
      } else {
        contact.history.push({
          relayId: row.id,
          gestureName: relay.gestureName,
          cueEmoji: relay.cueEmoji,
          message: relay.message,
          emoji: relay.emoji,
          createdAt: row.created_at,
          openedAt: row.opened_at,
          contentType: relay.contentType,
          audioPath: relay.audioPath,
          audioDurationMs: relay.audioDurationMs,
          origin: row.origin === "specs" ? "specs" : "web",
        })
      }
    }
    for (const contact of this.all()) {
      contact.history.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
  }
}
