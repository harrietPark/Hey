"use client"

import {useCallback, useEffect, useMemo, useRef, useState} from "react"
import Link from "next/link"

import HighFive_Presence from "./HighFive_Presence"
import HighFive_SenderFlow from "./HighFive_SenderFlow"
import {
  HIGHFIVE_PRESENCE_COLORS,
  HIGHFIVE_PRESENCE_STYLES,
  isHighFivePresenceColor,
  isHighFivePresenceStyle,
  getHighFiveRecipientName,
  type HighFive_Identity,
  type HighFive_Invite,
  type HighFive_PresenceColor,
  type HighFive_PresenceStyle,
} from "./HighFive_presenceContract"
import type {HighFive_ProductRelay, HighFive_GestureType} from "./HighFive_relayContract"
import {formatHighFiveDuration} from "./HighFive_audio"
import {buildHighFiveExchangeGroups, getHighFiveExchangeStatus} from "./HighFive_history"

type HeyPhase = "loading" | "error" | "identity" | "conversation" | "send"

const GESTURES: Record<HighFive_GestureType, {name: string; emoji: string}> = {
  high_five: {name: "High Five", emoji: "🖐️"},
  finger_heart: {name: "Finger Heart", emoji: "🫰"},
  peace: {name: "Peace", emoji: "✌️"},
  thumbs_up: {name: "Thumbs Up", emoji: "👍"},
}

const STYLE_NAMES: Record<HighFive_PresenceStyle, string> = {
  drop: "Heart presence",
  pebble: "Star presence",
  bloom: "Square presence",
  comet: "Triangle presence",
  muse: "Cloud presence",
}

const COLOR_NAMES: Record<HighFive_PresenceColor, string> = {
  honey: "Honey",
  rose: "Rose",
  sage: "Sage",
  lilac: "Lilac",
  sky: "Sky",
}

function identityStorageKey(code: string) {
  return `hey_presence_v1:${code}`
}

function readStoredIdentity(code: string): HighFive_Identity | null {
  try {
    const raw = window.localStorage.getItem(identityStorageKey(code))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<HighFive_Identity>
    if (
      typeof value.sender_id === "string" && /^[0-9a-f-]{36}$/i.test(value.sender_id) &&
      typeof value.display_name === "string" && value.display_name.trim().length > 0 &&
      isHighFivePresenceStyle(value.presence_style) && isHighFivePresenceColor(value.presence_color)
    ) return value as HighFive_Identity
  } catch {}
  return null
}

function getAnonymousSenderId() {
  const key = "hey_anonymous_sender_id_v1"
  const current = window.localStorage.getItem(key)
  if (current && /^[0-9a-f-]{36}$/i.test(current)) return current
  const created = crypto.randomUUID()
  window.localStorage.setItem(key, created)
  return created
}

function relativeTime(value: string) {
  const date = new Date(value)
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return "Just now"
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return date.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})
  return date.toLocaleDateString([], {month: "short", day: "numeric"})
}

function HighFive_VoicePlayer({url, durationMs}: {url: string; durationMs: number | null}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [positionMs, setPositionMs] = useState(0)
  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    try {
      if (audio.paused) await audio.play()
      else audio.pause()
    } catch {
      setFailed(true); setPlaying(false)
    }
  }
  return <div className={`hey-voice-player ${playing ? "is-playing" : ""}`}>
    <audio ref={audioRef} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => {setPlaying(false); setPositionMs(0)}} onTimeUpdate={(event) => setPositionMs(event.currentTarget.currentTime * 1000)} onError={() => setFailed(true)} />
    <button type="button" onClick={toggle} disabled={failed} aria-label={playing ? "Pause voice note" : "Play voice note"}>{failed ? "!" : playing ? "Ⅱ" : "▶"}</button>
    <span><strong>{failed ? "Voice note unavailable" : playing ? "Playing voice note" : "Voice note"}</strong><small>{formatHighFiveDuration(positionMs)} / {formatHighFiveDuration(durationMs ?? 0)}</small></span>
    <i><b style={{width: `${durationMs ? Math.min(100, positionMs / durationMs * 100) : 0}%`}} /></i>
  </div>
}

function HighFive_RelayBody({relay, className = ""}: {relay: HighFive_ProductRelay; className?: string}) {
  return <div className={className}>
    {relay.content_type === "voice" && relay.audio_url && <HighFive_VoicePlayer url={relay.audio_url} durationMs={relay.audio_duration_ms} />}
    {relay.content_type === "voice" && !relay.audio_url && <p className="hey-voice-unavailable">Voice note unavailable</p>}
    {relay.message_text && <blockquote>“{relay.message_text}” <span>{relay.emoji}</span></blockquote>}
    {!relay.message_text && relay.content_type !== "voice" && <p className="hey-emoji-only">{relay.emoji}</p>}
  </div>
}

function HighFive_ReplyBlock({relay, receiverName, isNew}: {relay: HighFive_ProductRelay; receiverName: string | null; isNew: boolean}) {
  const marker = relay.content_type === "voice" ? "🎙️" : relay.content_type === "emoji" ? relay.emoji : "↩"
  return <article className={`hey-exchange-reply ${isNew ? "is-new" : ""}`}>
    <header className="hey-exchange-reply-head">
      <span className="hey-exchange-reply-marker" aria-hidden="true">{marker}</span>
      <span className="hey-exchange-reply-meta"><strong>{receiverName ? `${receiverName} replied` : "A reply arrived"}</strong><small>{receiverName ? `From ${receiverName}’s Specs` : "From Specs"}</small></span>
      <time>{relativeTime(relay.created_at)}</time>
    </header>
    <HighFive_RelayBody relay={relay} className="hey-exchange-reply-body" />
  </article>
}

export default function HighFive_Companion({inviteCode}: {inviteCode: string}) {
  const [phase, setPhase] = useState<HeyPhase>("loading")
  const [invite, setInvite] = useState<HighFive_Invite | null>(null)
  const [identity, setIdentity] = useState<HighFive_Identity | null>(null)
  const [name, setName] = useState("")
  const [style, setStyle] = useState<HighFive_PresenceStyle>("drop")
  const [color, setColor] = useState<HighFive_PresenceColor>("honey")
  const [relays, setRelays] = useState<HighFive_ProductRelay[]>([])
  const [error, setError] = useState("")
  const [identityBusy, setIdentityBusy] = useState(false)
  const [identityCelebrating, setIdentityCelebrating] = useState(false)
  const [historyError, setHistoryError] = useState("")
  const [returnedRelayId, setReturnedRelayId] = useState<string | null>(null)
  const [justSentRelayId, setJustSentRelayId] = useState<string | null>(null)
  const [newReplyRelayId, setNewReplyRelayId] = useState<string | null>(null)
  const relaySnapshotRef = useRef<Map<string, string | null> | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadInvite() {
      try {
        const response = await fetch(`/api/invites/${encodeURIComponent(inviteCode)}`, {cache: "no-store"})
        const body = await response.json() as {invite?: HighFive_Invite; error?: string}
        if (!response.ok || !body.invite) throw new Error(body.error || "We couldn’t open this invite.")
        if (cancelled) return
        setInvite(body.invite)
        const stored = readStoredIdentity(body.invite.code)
        if (stored) {
          setIdentity(stored)
          setPhase("conversation")
        } else {
          setPhase("identity")
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "We couldn’t open this invite.")
          setPhase("error")
        }
      }
    }
    loadInvite()
    return () => { cancelled = true }
  }, [inviteCode])

  const loadConversation = useCallback(async (quiet = false) => {
    if (!identity || !invite) return
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(invite.code)}?senderId=${encodeURIComponent(identity.sender_id)}`, {cache: "no-store"})
      const body = await response.json() as {relays?: HighFive_ProductRelay[]; error?: string}
      if (!response.ok || !body.relays) throw new Error(body.error || "We couldn’t refresh this conversation.")

      const nextSnapshot = new Map(body.relays.map((relay) => [relay.id, relay.opened_at]))
      if (relaySnapshotRef.current) {
        const newlyReturned = [...body.relays].reverse().find((relay) => relay.opened_at && relaySnapshotRef.current?.get(relay.id) === null)
        if (newlyReturned) {
          setReturnedRelayId(newlyReturned.id)
          window.setTimeout(() => setReturnedRelayId((current) => current === newlyReturned.id ? null : current), 4200)
        }
        const newReply = [...body.relays].reverse().find((relay) => relay.origin === "specs" && !relaySnapshotRef.current?.has(relay.id))
        if (newReply) {
          setNewReplyRelayId(newReply.id)
          window.setTimeout(() => setNewReplyRelayId((current) => current === newReply.id ? null : current), 4200)
        }
      }
      relaySnapshotRef.current = nextSnapshot
      setRelays(body.relays)
      setHistoryError("")
    } catch (loadError) {
      if (!quiet) setHistoryError(loadError instanceof Error ? loadError.message : "We couldn’t refresh this conversation.")
    }
  }, [identity, invite])

  useEffect(() => {
    if (phase !== "conversation" || !identity || !invite) return
    loadConversation()
    const interval = window.setInterval(() => loadConversation(true), 3000)
    return () => window.clearInterval(interval)
  }, [phase, identity, invite, loadConversation])

  const saveIdentity = async () => {
    if (!invite || !name.trim() || identityBusy) return
    setIdentityBusy(true)
    setIdentityCelebrating(false)
    setError("")
    const candidate: HighFive_Identity = {
      sender_id: identity?.sender_id ?? getAnonymousSenderId(),
      display_name: name.trim(),
      presence_style: style,
      presence_color: color,
    }
    try {
      const response = await fetch("/api/presences", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({...candidate, invite_code: invite.code}),
      })
      const body = await response.json() as {identity?: HighFive_Identity; error?: string}
      if (!response.ok || !body.identity) throw new Error(body.error || "We couldn’t save your Presence.")
      window.localStorage.setItem(identityStorageKey(invite.code), JSON.stringify(body.identity))
      setIdentity(body.identity)
      relaySnapshotRef.current = null
      setIdentityCelebrating(true)
      await new Promise<void>((resolve) => window.setTimeout(resolve, 420))
      setPhase("conversation")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "We couldn’t save your Presence.")
    } finally {
      setIdentityBusy(false)
      setIdentityCelebrating(false)
    }
  }

  const onRelaySent = (relay: HighFive_ProductRelay) => {
    setRelays((current) => [...current.filter((item) => item.id !== relay.id), relay].sort((a, b) => a.created_at.localeCompare(b.created_at)))
    relaySnapshotRef.current?.set(relay.id, relay.opened_at)
    setJustSentRelayId(relay.id)
    window.setTimeout(() => setJustSentRelayId((current) => current === relay.id ? null : current), 3500)
    setPhase("conversation")
  }

  const groupedExchanges = useMemo(() => buildHighFiveExchangeGroups(relays), [relays])

  if (phase === "loading") return <main className="hey-loading"><span className="hey-loader" /><p>Opening your hey…</p></main>
  if (phase === "error" || !invite) return <main className="hey-loading hey-error"><span>:(</span><h1>This hey got a little lost.</h1><p>{error}</p><Link href="/">Try another invite</Link></main>

  const recipientName = getHighFiveRecipientName(invite)
  const recipientSpace = recipientName ? `${recipientName}’s space` : "their space"

  if (phase === "identity") {
    return (
      <main className="hey-onboarding-shell">
        <header className="hey-wordmark"><strong>Hey :)</strong><small>Say it without saying it.</small></header>
        <section className="hey-onboarding-grid">
          <div className={`hey-onboarding-preview hey-color-${color} ${identityCelebrating ? "is-confirming" : ""}`}>
            <div className="hey-onboarding-presence-stage">
              <div className="hey-preview-orbit" />
              <HighFive_Presence style={style} color={color} mood="attention" label="Your Presence preview" />
            </div>
            <strong aria-live="polite">{name.trim() || "You"}</strong><span>in {recipientSpace}</span>
          </div>
          <div className="hey-onboarding-form">
            <p className="hey-kicker">Your little Presence</p>
            <h1>How should you appear<br />in {recipientSpace}?</h1>
            <label className="hey-name-field"><span>Your name</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoFocus placeholder="Your name" autoComplete="name" /></label>
            <fieldset className="hey-presence-picker"><legend>Choose your little presence</legend><div>{HIGHFIVE_PRESENCE_STYLES.map((item) => <button type="button" key={item} className={style === item ? "is-selected" : ""} onClick={() => setStyle(item)} aria-label={STYLE_NAMES[item]} aria-pressed={style === item}><HighFive_Presence style={item} color={color} size="small" /></button>)}</div></fieldset>
            <fieldset className="hey-color-picker"><legend>Choose your glow</legend><div>{HIGHFIVE_PRESENCE_COLORS.map((item) => <button type="button" key={item} className={`hey-swatch hey-color-${item} ${color === item ? "is-selected" : ""}`} onClick={() => setColor(item)} aria-label={COLOR_NAMES[item]} aria-pressed={color === item} />)}</div></fieldset>
            {error && <p className="hey-inline-error" role="alert">{error}</p>}
            <button className={`hey-primary hey-identity-submit ${identityBusy ? "is-busy" : ""}`} onClick={saveIdentity} disabled={!name.trim() || identityBusy}>{identityBusy ? "Making your Presence…" : "That’s me :)"}</button>
          </div>
        </section>
      </main>
    )
  }

  if (phase === "send" && identity) {
    return <HighFive_SenderFlow identity={identity} inviteCode={invite.code} recipientName={recipientName} onSent={onRelaySent} />
  }

  const latest = relays[relays.length - 1]
  const latestOutgoing = [...relays].reverse().find((relay) => relay.origin === "web")
  const presenceMood = returnedRelayId || newReplyRelayId ? "returned" : latestOutgoing && !latestOutgoing.opened_at ? "waiting" : "idle"
  return (
    <main className="hey-conversation-shell">
      <div className="hey-ambient hey-ambient-one" /><div className="hey-ambient hey-ambient-two" />
      <header className="hey-conversation-header"><Link href="/" aria-label="Hey home"><strong>Hey :)</strong></Link><button type="button" aria-label={`Edit your Presence, ${identity?.display_name}`} onClick={() => {setName(identity?.display_name ?? ""); setStyle(identity?.presence_style ?? "drop"); setColor(identity?.presence_color ?? "honey"); setPhase("identity")}}><HighFive_Presence style={identity?.presence_style ?? "drop"} color={identity?.presence_color ?? "honey"} size="small" /><span><small>You</small>{identity?.display_name}</span></button></header>
      <section className="hey-conversation">
        <div className="hey-conversation-hero">
          <div className={`hey-conversation-presence-stage hey-color-${invite.receiver_presence_color}`}>
            <i aria-hidden="true" /><i aria-hidden="true" />
            <HighFive_Presence style={invite.receiver_presence_style} color={invite.receiver_presence_color} mood={presenceMood} label={recipientName ? `${recipientName}'s Presence` : "Recipient Presence"} />
          </div>
          <p className="hey-kicker">{recipientName ? `In ${recipientSpace}` : "A shared space"}</p><h1>{recipientName ?? "Send a gesture"}</h1>
          <p className="hey-hero-status">{latestOutgoing
            ? latestOutgoing.opened_at
              ? recipientName ? `${recipientName} is here.` : "Your gesture was returned."
              : recipientName ? `A gesture is waiting in ${recipientSpace}.` : "Your gesture is waiting."
            : latest?.origin === "specs"
              ? recipientName ? `${recipientName} sent something back.` : "Something came back from Specs."
              : recipientName ? `Leave a little gesture in ${recipientSpace}.` : "Send a gesture."}</p>
        </div>

        <div className="hey-timeline" aria-live="polite">
          {historyError && <p className="hey-inline-error">{historyError}</p>}
          {groupedExchanges.length === 0 ? <div className="hey-empty"><div className="hey-empty-gestures" aria-hidden="true"><span>🖐️</span><span>🫰</span><span>👍</span><span>✌️</span></div><h2>Nothing here yet.</h2><p>{recipientName ? `Your first gesture will wait here for ${recipientName}.` : "Your first gesture will wait here."}</p></div> : groupedExchanges.map((group) => (
            <section className="hey-day" key={group.label}><h2>{group.label}</h2>{group.exchanges.map((exchange) => {
              const sent = exchange.sent
              if (!sent) return <article className="hey-exchange is-orphan" key={exchange.key}>
                <div className="hey-exchange-orphan-label"><span aria-hidden="true">↩</span><div><strong>{recipientName ? `${recipientName} sent something back` : "Something came back"}</strong><small>Incoming from Specs</small></div><time>{relativeTime(exchange.activityAt)}</time></div>
                <div className="hey-exchange-replies is-orphan">{exchange.replies.map((reply) => <HighFive_ReplyBlock key={reply.id} relay={reply} receiverName={recipientName} isNew={reply.id === newReplyRelayId} />)}</div>
              </article>

              const gesture = GESTURES[sent.gesture_type]
              const status = getHighFiveExchangeStatus(exchange)
              const celebrating = sent.id === returnedRelayId
              const hasNewReply = exchange.replies.some((reply) => reply.id === newReplyRelayId)
              return <article className={`hey-exchange is-${status} ${celebrating ? "is-celebrating" : ""} ${sent.id === justSentRelayId ? "is-new" : ""}`} key={exchange.key}>
                <header className="hey-exchange-head">
                  <div className="hey-exchange-gesture" aria-hidden="true">{gesture.emoji}<i /></div>
                  <div className="hey-exchange-summary">
                    <div className="hey-exchange-title-row"><p>You sent a {gesture.name}</p><span className={`hey-exchange-status is-${status}`}>{status === "waiting" ? "Waiting" : status === "returned" ? "Returned" : "Replied"}</span></div>
                    <time>{relativeTime(sent.created_at)}</time>
                  </div>
                </header>
                <HighFive_RelayBody relay={sent} className="hey-exchange-body" />
                {status !== "replied" && <p className={`hey-exchange-state is-${status}`}><i />{status === "waiting" ? recipientName ? `Waiting for ${recipientName}…` : "Waiting…" : `Returned · ${relativeTime(sent.opened_at!)}`}</p>}
                {exchange.replies.length > 0 && <div className={`hey-exchange-replies ${hasNewReply ? "has-new-reply" : ""}`}>{exchange.replies.map((reply) => <HighFive_ReplyBlock key={reply.id} relay={reply} receiverName={recipientName} isNew={reply.id === newReplyRelayId} />)}</div>}
                {celebrating && <div className="hey-return-sparks" aria-hidden="true"><i /><i /><i /><i /></div>}
              </article>
            })}</section>
          ))}
        </div>
      </section>
      <div className="hey-send-dock"><button className="hey-primary" onClick={() => setPhase("send")}>Send a Hey <span>+</span></button><small>You don’t open a message. You return the gesture.</small></div>
    </main>
  )
}
