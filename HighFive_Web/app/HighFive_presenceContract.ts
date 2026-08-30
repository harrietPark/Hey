export const HIGHFIVE_PRESENCE_STYLES = ["drop", "pebble", "bloom", "comet", "muse"] as const
export const HIGHFIVE_PRESENCE_COLORS = ["honey", "rose", "sage", "lilac", "sky"] as const

export type HighFive_PresenceStyle = typeof HIGHFIVE_PRESENCE_STYLES[number]
export type HighFive_PresenceColor = typeof HIGHFIVE_PRESENCE_COLORS[number]

export type HighFive_Invite = {
  code: string
  receiver_display_name: string | null
  receiver_presence_style: HighFive_PresenceStyle
  receiver_presence_color: HighFive_PresenceColor
}

export function getHighFiveRecipientName(invite: HighFive_Invite): string | null {
  const name = typeof invite.receiver_display_name === "string"
    ? invite.receiver_display_name.trim()
    : ""
  return name.length > 0 ? name : null
}

export type HighFive_Identity = {
  sender_id: string
  display_name: string
  presence_style: HighFive_PresenceStyle
  presence_color: HighFive_PresenceColor
}

export function isHighFivePresenceStyle(value: unknown): value is HighFive_PresenceStyle {
  return typeof value === "string" && HIGHFIVE_PRESENCE_STYLES.includes(value as HighFive_PresenceStyle)
}

export function isHighFivePresenceColor(value: unknown): value is HighFive_PresenceColor {
  return typeof value === "string" && HIGHFIVE_PRESENCE_COLORS.includes(value as HighFive_PresenceColor)
}
