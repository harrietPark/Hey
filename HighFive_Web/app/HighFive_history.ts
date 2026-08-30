import type {HighFive_ProductRelay} from "./HighFive_relayContract"

export type HighFive_ExchangeStatus = "waiting" | "returned" | "replied"

export type HighFive_Exchange = {
  key: string
  sent: HighFive_ProductRelay | null
  replies: HighFive_ProductRelay[]
  activityAt: string
}

export type HighFive_ExchangeGroup = {
  label: string
  exchanges: HighFive_Exchange[]
}

function latestTimestamp(values: string[]) {
  return [...values].sort((a, b) => Date.parse(b) - Date.parse(a))[0]
}

export function getHighFiveExchangeStatus(exchange: HighFive_Exchange): HighFive_ExchangeStatus {
  if (exchange.replies.length > 0) return "replied"
  return exchange.sent?.opened_at ? "returned" : "waiting"
}

export function buildHighFiveExchanges(relays: HighFive_ProductRelay[]): HighFive_Exchange[] {
  const exchanges = new Map<string, HighFive_Exchange>()

  for (const relay of relays) {
    if (relay.origin !== "web") continue
    exchanges.set(relay.id, {
      key: relay.id,
      sent: relay,
      replies: [],
      activityAt: relay.created_at,
    })
  }

  for (const relay of relays) {
    if (relay.origin !== "specs") continue
    const parent = relay.reply_to_message_id ? exchanges.get(relay.reply_to_message_id) : undefined
    if (parent) {
      parent.replies.push(relay)
      continue
    }

    const orphanKey = `orphan:${relay.reply_to_message_id ?? relay.id}`
    const orphan = exchanges.get(orphanKey)
    if (orphan) orphan.replies.push(relay)
    else exchanges.set(orphanKey, {key: orphanKey, sent: null, replies: [relay], activityAt: relay.created_at})
  }

  const result = [...exchanges.values()]
  for (const exchange of result) {
    exchange.replies.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    exchange.activityAt = latestTimestamp([
      ...(exchange.sent ? [exchange.sent.created_at] : []),
      ...exchange.replies.map((reply) => reply.created_at),
    ])
  }

  return result.sort((a, b) => Date.parse(b.activityAt) - Date.parse(a.activityAt))
}

export function highFiveExchangeDayLabel(value: string, now = new Date()) {
  const date = new Date(value)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const key = date.toDateString()
  if (key === now.toDateString()) return "Today"
  if (key === yesterday.toDateString()) return "Yesterday"
  return date.toLocaleDateString([], {month: "long", day: "numeric"})
}

export function buildHighFiveExchangeGroups(relays: HighFive_ProductRelay[], now = new Date()): HighFive_ExchangeGroup[] {
  const groups: HighFive_ExchangeGroup[] = []
  for (const exchange of buildHighFiveExchanges(relays)) {
    const label = highFiveExchangeDayLabel(exchange.activityAt, now)
    const group = groups.find((item) => item.label === label)
    if (group) group.exchanges.push(exchange)
    else groups.push({label, exchanges: [exchange]})
  }
  return groups
}
