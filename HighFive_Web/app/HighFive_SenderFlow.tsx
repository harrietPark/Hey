"use client"

import {FormEvent, useCallback, useEffect, useRef, useState} from "react"
import type {HandDetector, Hand} from "@tensorflow-models/hand-pose-detection"

import {evaluateGesturePose, type HighFive_GestureId, type HighFive_PoseResult} from "./HighFive_handPose"
import {convertHighFiveRecordingToWav, formatHighFiveDuration, HIGHFIVE_MAX_VOICE_MS} from "./HighFive_audio"
import type {HighFive_Identity} from "./HighFive_presenceContract"
import {buildHighFiveProductRelayInsert, type HighFive_ProductRelay, type HighFive_ProductRelayInsert} from "./HighFive_relayContract"
import {insertHighFiveProductRelay, uploadHighFiveVoiceNote} from "./HighFive_supabase"

type HighFive_Step = "capture" | "details" | "sending"
type HighFive_CameraState = "requesting" | "loading" | "ready" | "error"
type HighFive_VoiceState = "idle" | "recording" | "processing" | "ready" | "error"
type GestureOption = {id: HighFive_GestureId; label: string; emoji: string; note: string}

const GESTURES: GestureOption[] = [
  {id: "high-five", label: "High Five", emoji: "🖐️", note: "You got this."},
  {id: "finger-heart", label: "Finger Heart", emoji: "🫰", note: "A little love."},
  {id: "victory", label: "Peace", emoji: "✌️", note: "All good."},
  {id: "thumbs-up", label: "Thumbs Up", emoji: "👍", note: "Nice one."},
]
const EMOJI_CHOICES = ["💛", "✨", "🙌", "🔥", "😊", "🥹", "😂", "🥰", "😭", "💪", "🎉", "🍀", "🌈", "🫶", "💌", "⭐️", "🌸", "🚀"]
const HAND_CONNECTIONS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]]
const EMPTY_POSE: HighFive_PoseResult = {valid: false, message: "Raise one hand into view", tone: "idle", palmCenter: null, handScale: 0, extendedFingers: 0}

function drawHand(canvas: HTMLCanvasElement, hand: Hand | null, ready: boolean) {
  const context = canvas.getContext("2d")
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  if (!hand?.keypoints?.length) return
  context.lineCap = "round"; context.lineJoin = "round"
  context.strokeStyle = ready ? "rgba(255, 210, 88, .98)" : "rgba(255, 255, 255, .7)"
  context.lineWidth = Math.max(3, canvas.width * 0.006)
  context.shadowColor = ready ? "rgba(255, 193, 45, .9)" : "rgba(255, 255, 255, .4)"
  context.shadowBlur = ready ? 18 : 8
  for (const [from, to] of HAND_CONNECTIONS) {
    const a = hand.keypoints[from]; const b = hand.keypoints[to]
    context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke()
  }
  for (const point of hand.keypoints) {
    context.fillStyle = ready ? "#fff4b5" : "rgba(255,255,255,.92)"
    context.beginPath(); context.arc(point.x, point.y, Math.max(3, canvas.width * 0.007), 0, Math.PI * 2); context.fill()
  }
}

export default function HighFive_SenderFlow({identity, inviteCode, recipientName, onSent}: {
  identity: HighFive_Identity
  inviteCode: string
  recipientName: string | null
  onSent: (relay: HighFive_ProductRelay) => void
}) {
  const [step, setStep] = useState<HighFive_Step>("capture")
  const [selectedGesture, setSelectedGesture] = useState<HighFive_GestureId>("high-five")
  const [cameraState, setCameraState] = useState<HighFive_CameraState>("requesting")
  const [cameraError, setCameraError] = useState("")
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const [pose, setPose] = useState<HighFive_PoseResult>(EMPTY_POSE)
  const [holdProgress, setHoldProgress] = useState(0)
  const [captured, setCaptured] = useState(false)
  const [message, setMessage] = useState("")
  const [emoji, setEmoji] = useState("💛")
  const [sendError, setSendError] = useState("")
  const [voiceState, setVoiceState] = useState<HighFive_VoiceState>("idle")
  const [voiceDurationMs, setVoiceDurationMs] = useState(0)
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null)
  const [voiceError, setVoiceError] = useState("")
  const [voicePreviewUrl, setVoicePreviewUrl] = useState("")

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const detectorRef = useRef<HandDetector | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const validSinceRef = useRef<number | null>(null)
  const didCaptureRef = useRef(false)
  const selectedGestureRef = useRef<HighFive_GestureId>("high-five")
  const sendInFlightRef = useRef(false)
  const pendingRelayRef = useRef<HighFive_ProductRelayInsert | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const voiceStreamRef = useRef<MediaStream | null>(null)
  const voiceChunksRef = useRef<Blob[]>([])
  const voiceStartedAtRef = useRef(0)
  const voiceTimerRef = useRef<number | null>(null)
  const voiceCancelledRef = useRef(false)
  const voicePreviewUrlRef = useRef("")
  const activeGesture = GESTURES.find((gesture) => gesture.id === selectedGesture) ?? GESTURES[0]

  const stopCamera = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    detectorRef.current?.dispose(); detectorRef.current = null
  }, [])
  const resetCapture = useCallback(() => {
    setPose(EMPTY_POSE); setHoldProgress(0); setCaptured(false)
    validSinceRef.current = null; didCaptureRef.current = false
  }, [])
  const chooseGesture = (gesture: HighFive_GestureId) => {
    pendingRelayRef.current = null; selectedGestureRef.current = gesture; setSelectedGesture(gesture); resetCapture()
  }

  useEffect(() => {
    if (step !== "capture") return
    let cancelled = false
    async function initializeCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access needs a secure browser window.")
        setCameraState("requesting")
        const stream = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: "user", width: {ideal: 1280}, height: {ideal: 720}}})
        if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) throw new Error("The camera view could not be prepared.")
        video.srcObject = stream; await video.play(); setCameraState("loading")
        const handPoseDetection = await import("@tensorflow-models/hand-pose-detection")
        const detector = await handPoseDetection.createDetector(handPoseDetection.SupportedModels.MediaPipeHands, {runtime: "mediapipe", solutionPath: "/mediapipe/hands", modelType: "lite", maxHands: 1})
        if (cancelled) { detector.dispose(); return }
        detectorRef.current = detector; setCameraState("ready")
        const detectFrame = async () => {
          if (cancelled || didCaptureRef.current || !videoRef.current || !detectorRef.current) return
          const activeVideo = videoRef.current
          if (activeVideo.readyState >= 2) {
            const canvas = canvasRef.current
            if (canvas && (canvas.width !== activeVideo.videoWidth || canvas.height !== activeVideo.videoHeight)) {canvas.width = activeVideo.videoWidth; canvas.height = activeVideo.videoHeight}
            const hands = await detectorRef.current.estimateHands(activeVideo, {flipHorizontal: true})
            const hand = hands[0] ?? null
            const result = evaluateGesturePose(selectedGestureRef.current, hand?.keypoints ?? null, activeVideo.videoWidth, activeVideo.videoHeight)
            setPose(result); if (canvasRef.current) drawHand(canvasRef.current, hand, result.valid)
            const now = performance.now()
            if (result.valid) {
              validSinceRef.current ??= now
              const progress = Math.min(1, (now - validSinceRef.current) / 700)
              setHoldProgress(progress)
              if (progress >= 1) {didCaptureRef.current = true; setCaptured(true); window.setTimeout(() => setStep("details"), 650); return}
            } else {validSinceRef.current = null; setHoldProgress(0)}
          }
          frameRef.current = requestAnimationFrame(detectFrame)
        }
        frameRef.current = requestAnimationFrame(detectFrame)
      } catch (caught) {
        if (!cancelled) {setCameraError(caught instanceof Error ? caught.message : "Allow camera access, then try again."); setCameraState("error")}
      }
    }
    initializeCamera()
    return () => {cancelled = true; stopCamera()}
  }, [cameraAttempt, step, stopCamera])

  useEffect(() => () => stopCamera(), [stopCamera])
  useEffect(() => () => {
    if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current)
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop())
    if (mediaRecorderRef.current?.state === "recording") {
      voiceCancelledRef.current = true
      mediaRecorderRef.current.stop()
    }
    if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current)
  }, [])

  const clearVoiceTimer = () => {
    if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current)
    voiceTimerRef.current = null
  }
  const cancelVoice = () => {
    voiceCancelledRef.current = true
    clearVoiceTimer()
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop()
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop())
    voiceStreamRef.current = null
    mediaRecorderRef.current = null
    voiceChunksRef.current = []
    if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current)
    voicePreviewUrlRef.current = ""
    setVoicePreviewUrl("")
    setVoiceBlob(null); setVoiceDurationMs(0); setVoiceError(""); setVoiceState("idle")
    pendingRelayRef.current = null
  }
  const stopVoice = () => {
    if (mediaRecorderRef.current?.state !== "recording") return
    clearVoiceTimer()
    setVoiceState("processing")
    mediaRecorderRef.current.stop()
  }
  const startVoice = async () => {
    if (voiceState === "recording" || voiceState === "processing") return
    setVoiceError(""); setVoiceBlob(null); setVoiceDurationMs(0)
    voiceCancelledRef.current = false
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Voice recording needs a secure, modern browser.")
      }
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, channelCount: 1}, video: false})
      voiceStreamRef.current = stream
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = preferred ? new MediaRecorder(stream, {mimeType: preferred}) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      voiceChunksRef.current = []
      recorder.ondataavailable = (event) => {if (event.data.size > 0) voiceChunksRef.current.push(event.data)}
      recorder.onerror = () => {
        clearVoiceTimer(); setVoiceState("error"); setVoiceError("That recording stopped unexpectedly. Try again.")
      }
      recorder.onstop = async () => {
        clearVoiceTimer()
        stream.getTracks().forEach((track) => track.stop())
        voiceStreamRef.current = null
        mediaRecorderRef.current = null
        if (voiceCancelledRef.current) return
        try {
          const recorded = new Blob(voiceChunksRef.current, {type: recorder.mimeType})
          const wav = await convertHighFiveRecordingToWav(recorded)
          if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current)
          const previewUrl = URL.createObjectURL(wav)
          voicePreviewUrlRef.current = previewUrl
          setVoicePreviewUrl(previewUrl)
          setVoiceBlob(wav); setVoiceState("ready"); setVoiceError("")
          pendingRelayRef.current = null
        } catch (error) {
          console.error("[Hey] Voice conversion failed", error)
          setVoiceState("error"); setVoiceError("We couldn’t prepare that recording. Try again.")
        }
      }
      voiceStartedAtRef.current = performance.now()
      recorder.start(250)
      setVoiceState("recording")
      voiceTimerRef.current = window.setInterval(() => {
        const duration = Math.min(HIGHFIVE_MAX_VOICE_MS, performance.now() - voiceStartedAtRef.current)
        setVoiceDurationMs(duration)
        if (duration >= HIGHFIVE_MAX_VOICE_MS) stopVoice()
      }, 100)
    } catch (error) {
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop())
      voiceStreamRef.current = null
      setVoiceState("error")
      setVoiceError(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Microphone access is off. Allow it in your browser, then try again."
        : error instanceof Error ? error.message : "We couldn’t start the microphone.")
    }
  }
  const retryCamera = () => {stopCamera(); resetCapture(); setCameraState("requesting"); setCameraError(""); setCameraAttempt((value) => value + 1)}
  const retakeGesture = () => {pendingRelayRef.current = null; resetCapture(); setCameraState("requesting"); setStep("capture")}
  const sendGesture = async (event: FormEvent) => {
    event.preventDefault()
    if (step === "sending" || sendInFlightRef.current) return
    sendInFlightRef.current = true; setSendError(""); setStep("sending")
    try {
      let relay = pendingRelayRef.current
      if (!relay) {
        const relayId = crypto.randomUUID()
        let voiceUploadToken: string | undefined
        if (voiceBlob) {
          const uploaded = await uploadHighFiveVoiceNote({relayId, senderId: identity.sender_id, inviteCode, wav: voiceBlob})
          voiceUploadToken = uploaded.voiceUploadToken
        }
        relay = buildHighFiveProductRelayInsert({
          id: relayId,
          senderId: identity.sender_id,
          inviteCode,
          gesture: selectedGesture,
          messageText: message,
          emoji,
          voiceUploadToken,
          audioDurationMs: voiceUploadToken ? Math.max(100, Math.min(HIGHFIVE_MAX_VOICE_MS, Math.round(voiceDurationMs))) : undefined,
        })
      }
      pendingRelayRef.current = relay
      const created = await insertHighFiveProductRelay(relay)
      pendingRelayRef.current = null; onSent(created)
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : "We couldn’t send that Hey. Please try again."); setStep("details")
    } finally {sendInFlightRef.current = false}
  }

  return <main className="highfive-shell hey-send-shell">
    <header className="highfive-brand hey-send-header"><div className="highfive-brand-copy"><strong>Hey :)</strong><small>{recipientName ? `For ${recipientName}` : "Send a gesture"}</small></div></header>
    <section className="hey-send-panel highfive-card" aria-live="polite">
      {step === "capture" && <div className="highfive-stage highfive-capture-stage">
        <h1>Send a gesture</h1>
        <p className="highfive-lead">Choose what you’d send if they were right in front of you.</p>
        <div className="highfive-gesture-tabs" role="group" aria-label="Choose a gesture to detect">{GESTURES.map((gesture) => <button className={gesture.id === selectedGesture ? "is-selected" : ""} type="button" key={gesture.id} onClick={() => chooseGesture(gesture.id)} aria-pressed={gesture.id === selectedGesture} disabled={captured}><span aria-hidden="true">{gesture.emoji}</span><strong>{gesture.label}</strong><small>{gesture.note}</small></button>)}</div>
        <div className="highfive-capture-copy"><div><span aria-hidden="true">{activeGesture.emoji}</span><div><strong>Show us your gesture</strong><p>Hold your hand up to the camera and make the gesture.</p></div></div></div>
        <div className={`highfive-camera highfive-camera-${pose.tone} ${captured ? "is-captured" : ""}`}><video ref={videoRef} playsInline muted aria-label="Live camera preview" /><canvas ref={canvasRef} aria-hidden="true" /><div className={`highfive-gesture-guide highfive-guide-${selectedGesture}`} aria-hidden="true"><span>{activeGesture.emoji}</span></div>
          {(cameraState === "requesting" || cameraState === "loading") && <div className="highfive-camera-cover"><span className="highfive-spinner" /><strong>{cameraState === "requesting" ? "Opening your camera…" : "Getting gestures ready…"}</strong></div>}
          {cameraState === "error" && <div className="highfive-camera-cover highfive-camera-error"><span>!</span><strong>Camera needs your permission</strong><p>{cameraError}</p><button type="button" onClick={retryCamera}>Try again</button></div>}
          {captured && <div className="highfive-captured-overlay"><span>{activeGesture.emoji}</span><strong>Gesture detected</strong></div>}
        </div>
        {cameraState === "ready" && !captured && <div className={`highfive-live-feedback is-${pose.tone}`}><span className="highfive-feedback-dot" /><strong>{pose.message || "Looking for your gesture…"}</strong><div className="highfive-hold-track" aria-label={`${Math.round(holdProgress * 100)}% detected`}><span style={{width: `${holdProgress * 100}%`}} /></div></div>}
      </div>}
      {(step === "details" || step === "sending") && <form className="highfive-stage highfive-form-stage" onSubmit={sendGesture} aria-busy={step === "sending"}>
        <button className="highfive-back" type="button" onClick={retakeGesture} disabled={step === "sending"}>‹ Choose a different gesture</button>
        <h1>Got it! ✨</h1>
        <h2 className="highfive-form-section-title">Make it theirs.</h2>
        <label className="highfive-field"><span>Add a little note <em>· optional</em></span><textarea value={message} onChange={(event) => {pendingRelayRef.current = null; setMessage(event.target.value)}} placeholder="A few words, if you want..." maxLength={120} rows={3} disabled={step === "sending"} /><small>{message.length}/120</small></label>
        <section className={`highfive-voice is-${voiceState}`} aria-label="Voice note">
          <div className="highfive-voice-heading"><div><strong>Leave a voice note</strong><small>Optional</small></div><time>{formatHighFiveDuration(voiceDurationMs)}</time></div>
          {voiceState === "idle" && <button type="button" className="highfive-voice-record" onClick={startVoice} disabled={step === "sending"}><span>🎙</span> Record voice</button>}
          {voiceState === "recording" && <div className="highfive-voice-live"><i /><strong>Recording…</strong><button type="button" onClick={stopVoice}>Stop</button><button type="button" onClick={cancelVoice}>Cancel</button></div>}
          {voiceState === "processing" && <p className="highfive-voice-processing"><span className="highfive-button-spinner" /> Preparing your voice…</p>}
          {voiceState === "ready" && voicePreviewUrl && <div className="highfive-voice-ready"><audio controls preload="metadata" src={voicePreviewUrl} /><button type="button" onClick={cancelVoice} disabled={step === "sending"}>Remove</button></div>}
          {voiceState === "error" && <div className="highfive-voice-retry"><p role="alert">{voiceError}</p><button type="button" onClick={startVoice}>Try again</button><button type="button" onClick={cancelVoice}>Cancel</button></div>}
          <small>Up to 20 seconds. You can preview it before sending.</small>
        </section>
        <fieldset className="highfive-emoji-field" disabled={step === "sending"}><legend>Pick the feeling</legend><div className="highfive-emoji-options">{EMOJI_CHOICES.map((choice) => <button className={emoji === choice ? "is-selected" : ""} type="button" key={choice} onClick={() => {pendingRelayRef.current = null; setEmoji(choice)}} aria-label={`Choose ${choice}`} aria-pressed={emoji === choice}>{choice}</button>)}</div></fieldset>
        <button className="highfive-primary" type="submit" disabled={step === "sending" || voiceState === "recording" || voiceState === "processing"}>{step === "sending" ? <><span className="highfive-button-spinner" /> Sending…</> : "Send gesture"}</button>
        {sendError && <p className="highfive-voice-error" role="alert">{sendError}</p>}
        <p className="highfive-form-hint">{recipientName
          ? `A note is optional — the gesture is enough. It stays hidden until ${recipientName} returns it.`
          : "A note is optional — the gesture is enough. It stays hidden until they return it."}</p>
      </form>}
    </section>
  </main>
}
