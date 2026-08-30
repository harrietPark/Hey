import type {HighFive_PresenceColor, HighFive_PresenceStyle} from "./HighFive_presenceContract"

export default function HighFive_Presence({
  style,
  color,
  mood = "idle",
  size = "large",
  label,
}: {
  style: HighFive_PresenceStyle
  color: HighFive_PresenceColor
  mood?: "idle" | "waiting" | "sending" | "returned" | "attention"
  size?: "small" | "medium" | "large"
  label?: string
}) {
  return (
    <div
      className={`hey-presence hey-presence-${style} hey-color-${color} hey-mood-${mood} hey-size-${size}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div className="hey-presence-shadow" />
      <div className="hey-presence-body">
        <span className="hey-presence-shine" />
        <span className="hey-presence-core" />
        <span className="hey-presence-face"><b /><b /><em /></span>
      </div>
      <span className="hey-presence-detail" />
      <span className="hey-presence-spark hey-presence-spark-one" />
      <span className="hey-presence-spark hey-presence-spark-two" />
    </div>
  )
}
