import {HandInputData} from "SpectaclesInteractionKit.lspkg/Providers/HandInputData/HandInputData"
import TrackedHand, {PalmState} from "SpectaclesInteractionKit.lspkg/Providers/HandInputData/TrackedHand"
import WorldCameraFinderProvider from "SpectaclesInteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"

import {Hey_GestureRecognizer} from "./Hey_GestureRecognizer"
import {
  formatHey_RelativeTime,
  getHey_PresenceColor,
  Hey_RelayContent,
  Hey_RelayGesture,
  Hey_PresenceSnapshotRelay,
} from "./Hey_RelayData"
import {Hey_GestureTrail} from "./Hey_GestureTrail"
import {Hey_PresenceModel, Hey_PresenceStore, Hey_PresenceThreadEntry} from "./Hey_PresenceStore"
import {Hey_PresenceThreadUI} from "./Hey_PresenceThreadUI"
import {Hey_PresenceVisual} from "./Hey_PresenceVisual"
import {Hey_RelayUI} from "./Hey_RelayUI"
import {Hey_SupabaseRelay} from "./Hey_SupabaseRelay"
import {Hey_ReplyComposer} from "./Hey_ReplyComposer"
import {Hey_RecordedVoice, Hey_VoiceRecorder} from "./Hey_VoiceRecorder"

const waitingPalmPrefab = requireAsset("../GeneratedMeshes/Hey_WaitingPalm.glb") as ObjectPrefab
const fingerHeartPrefab = requireAsset("../GeneratedMeshes/Hey_FingerHeartHand.glb") as ObjectPrefab
const victoryPrefab = requireAsset("../GeneratedMeshes/Hey_VictoryHand.glb") as ObjectPrefab
const thumbsUpPrefab = requireAsset("../GeneratedMeshes/Hey_ThumbsUpHand.glb") as ObjectPrefab
const hologramCoreMaterial = requireAsset("../Materials/Hey_HologramCore.mat") as Material
const hologramGlowMaterial = requireAsset("../Materials/Hey_HologramGlow.mat") as Material
const ghostGestureMaterial = requireAsset("../Materials/Hey_GhostGesture.mat") as Material
const presenceAtmosphereVfx = requireAsset("../VFX/Hey_PresenceAtmosphere.graphVfx") as VFXAsset
const impactTrack = requireAsset("../GeneratedSFX/Hey_Impact.wav") as AudioTrackAsset
const revealTrack = requireAsset("../GeneratedSFX/Hey_Reveal.wav") as AudioTrackAsset
const incomingPingTrack = requireAsset("../GeneratedSFX/Hey_IncomingPing.wav") as AudioTrackAsset
const fingerHeartTrack = requireAsset("../GeneratedSFX/Hey_FingerHeartPluck.wav") as AudioTrackAsset
const peaceTrack = requireAsset("../GeneratedSFX/Hey_PeaceChime.wav") as AudioTrackAsset
const thumbsUpTrack = requireAsset("../GeneratedSFX/Hey_ThumbsUpPop.wav") as AudioTrackAsset
const threadOpenTrack = requireAsset("../GeneratedSFX/Hey_ThreadOpen.wav") as AudioTrackAsset

const FAR_PROXIMITY_CM = 42
const VERY_CLOSE_CM = 16
const VERY_CLOSE_EXIT_CM = 18.5
const TRACKING_VISUAL_GRACE_SECONDS = 0.16
const EDITOR_TRACKING_VISUAL_GRACE_SECONDS = 0.38
const MAX_SWEPT_SAMPLE_GAP_SECONDS = 0.18
const MAX_SWEPT_TRAVEL_CM = 28
// A webcam palm can be much farther from the camera than the virtual target.
// Compare their projected centers in Editor so perspective scale does not make
// a visually aligned, small hand appear tens of centimeters misaligned.
const EDITOR_SCREEN_HALF_WIDTH = 0.22
const EDITOR_SCREEN_HALF_HEIGHT = 0.28
const EDITOR_STRIKE_MAX_DEPTH_CM = 55
const SPECS_GESTURE_DEPTH_CM = 96
const EDITOR_STRIKE_ARM_SECONDS = 0.08
const EDITOR_STRIKE_MIN_FORWARD_CM = 3.2
const EDITOR_STRIKE_MIN_FORWARD_STEP_CM = 0.1
const EDITOR_STRIKE_MAX_FORWARD_STEP_CM = 7
const EDITOR_STRIKE_MIN_FORWARD_FRAMES = 2
const EDITOR_STRIKE_MAX_SECONDS = 2.0
const GESTURE_HOLD_SECONDS = 0.46
const GESTURE_LOST_GRACE_SECONDS = 0.12
const REMOTE_POLL_SECONDS = 4
const REMOTE_OPEN_RETRY_SECONDS = 3
const REMOTE_OPEN_RETRY_MAX_SECONDS = 15
const REMOTE_NEXT_RELAY_SECONDS = 0.45
const RELATIVE_TIME_REFRESH_SECONDS = 10
const MEMORY_FLIGHT_START_SECONDS = 6.5
const REVEAL_COMPLETE_SECONDS = 8.8
const HOLOGRAM_YELLOW = new vec4(0.96, 0.84, 0.36, 0.9)
const HOLOGRAM_HOT_YELLOW = new vec4(1.0, 0.95, 0.65, 0.98)
const DEVICE_ID_STORAGE_KEY = "hey_device_id_v1"
const INVITATION_CODE_STORAGE_KEY = "hey_invitation_code_v1"
const RECEIVER_CODE_STORAGE_KEY = "hey_receiver_code_v1"
const DISPLAY_NAME_STORAGE_KEY = "hey_display_name_v1"
const ONBOARDING_COMPLETE_STORAGE_KEY = "hey_onboarding_complete_v1"
type ProximityState = "NO_HAND" | "FAR" | "APPROACH" | "VERY_CLOSE"
type RelayState =
  | "WAITING"
  | "NOTIFICATION"
  | "GESTURE_INTERACTION"
  | "SUCCESS"
  | "REVEAL"
  | "COMPLETE"
type PalmSample = {
  handName: "left" | "right"
  position: vec3
  distance: number
  interactionDistance: number
  editorContactMetric: number
  editorScreenMetric: number
  screenDeltaX: number
  screenDeltaY: number
  deltaX: number
  deltaY: number
  lateralDistance: number
  depthDistance: number
  motionPosition: vec3
}

type PreviousPalmSample = {
  position: vec3
  time: number
}

type GestureVisual = {
  wrapper: SceneObject
  core: SceneObject
  glow: SceneObject
  coreMaterial: Material
  glowMaterial: Material
  ghostPresentation: boolean
}

/**
 * Hey_Main owns the continuous Relay queue and real palm-contact contract.
 * Editor Preview uses SIK's spatial palm injection to drive these same hand APIs.
 */
@component
export class Hey_Main extends BaseScriptComponent {
  @ui.label('<span style="color: #FBBF24;">Hey — receiver</span>')
  @ui.separator

  @ui.label('<span style="color: #60A5FA;">References</span>')
  @ui.group_start("References")
  @input
  @hint("World-space point that the tracked palm must reach")
  targetAnchor!: SceneObject

  @input
  @hint("Unit-scale authored wrapper that receives the generated palm prefab")
  palmVisualSlot!: SceneObject

  @input
  @hint("World-space UI component that owns waiting and revealed text")
  relayUI!: Hey_RelayUI

  @input
  @hint("Identity world that owns one movable Presence per sender")
  presenceRoot!: SceneObject

  @input
  @hint("Lightweight read-memory timeline shown beside a selected Presence")
  threadUI!: Hey_PresenceThreadUI

  @input
  @hint("Audio From Microphone asset used for short Specs voice replies")
  microphoneTrack!: AudioTrackAsset

  @input
  @hint("Internet module used to resolve remote voice-note URLs")
  internetModule!: InternetModule

  @input
  @hint("Remote Media module used to decode downloaded voice notes")
  remoteMediaModule!: RemoteMediaModule
  @ui.group_end

  @ui.separator
  @ui.label('<span style="color: #60A5FA;">Contact</span>')
  @ui.group_start("Contact")
  private relayTypeIndex: number = 0

  @input
  @hint("Maximum palm-center distance from the target that counts as contact, in centimeters")
  @widget(new SliderWidget(6, 20, 0.5))
  contactRadiusCm: number = 12

  @input
  @hint("Show any physics debug shapes beneath this component; currently no collider is needed")
  debugColliders: boolean = false
  @ui.group_end

  @ui.separator
  @ui.label('<span style="color: #60A5FA;">Editor Webcam Preview</span>')
  @ui.group_start("Editor Webcam Preview")
  @input
  @label("Gesture Distance (cm)")
  @hint("Editor webcam only. Smaller values place the unread gesture nearer to the webcam. Production Specs stays at 96 cm.")
  @widget(new SliderWidget(30, 100, 1))
  editorGestureDepthCm: number = 45

  @input
  @label("Gesture Visual Scale")
  @hint("Editor webcam only. Increase this if the virtual gesture still looks smaller than your real tracked hand.")
  @widget(new SliderWidget(0.8, 2.5, 0.05))
  editorGestureVisualScale: number = 1.3

  @input
  @label("Message Card Scale")
  @hint("Editor Preview only. Scales the compact reveal/message card. Production Specs remains 1.0.")
  @widget(new SliderWidget(0.2, 1.8, 0.05))
  editorMessageCardScale: number = 0.3

  @input
  @label("Message Card Depth Offset (cm)")
  @hint("Editor Preview only. Negative moves the reveal card farther away; positive moves it closer. The gesture contact target does not move.")
  @widget(new SliderWidget(-18, 18, 1))
  editorMessageCardCloserCm: number = -4
  @ui.group_end

  @ui.separator
  @ui.label('<span style="color: #F59E0B;">Editor Capture</span>')
  @ui.group_start("Editor Capture")
  @input
  @label("Enable Capture Controls")
  @hint("Editor Preview only. Has no effect on production Specs.")
  editorCaptureMode: boolean = true

  @input
  @label("Real Success Test (writes opened_at)")
  @hint("OFF is Visual Only and never writes to Supabase. Turn ON only for an intentional end-to-end acknowledgement test.")
  editorCaptureRealSuccessTest: boolean = false

  @input
  @label("Replay Gesture Arrival")
  @hint("Editor Preview only. Toggle on to replay the current Relay's waiting/materialization state.")
  editorCaptureReplayArrival: boolean = false

  @input
  @label("Force Gesture Success")
  @hint("Editor Preview only. Calls the same post-recognition success path as a real gesture.")
  editorCaptureForceSuccess: boolean = false

  @input
  @label("Replay Message Reveal")
  @hint("Editor Preview only. Re-enters the real reveal sequence for the current Relay.")
  editorCaptureReplayReveal: boolean = false

  @input
  @label("Replay Memory Return")
  @hint("Editor Preview only. Re-enters reveal, then advances to the existing memory-flight transition.")
  editorCaptureReplayMemoryReturn: boolean = false

  @input
  @label("Reset Capture State")
  @hint("Editor Preview only. Restores the saved Relay to its waiting beauty-shot state.")
  editorCaptureResetState: boolean = false
  @ui.group_end

  private readonly handInput = HandInputData.getInstance()
  private readonly worldCamera = WorldCameraFinderProvider.getInstance()
  private readonly gestureRecognizer = new Hey_GestureRecognizer()
  private readonly remoteRelay = new Hey_SupabaseRelay()
  private readonly presenceStore = new Hey_PresenceStore()
  private readonly presenceVisuals: {[senderKey: string]: Hey_PresenceVisual} = {}
  private relay!: Hey_RelayContent
  private relayState: RelayState = "WAITING"
  private leftHand!: TrackedHand
  private rightHand!: TrackedHand
  private palmVisualWrapper: SceneObject | null = null
  private palmCore: SceneObject | null = null
  private palmGlow: SceneObject | null = null
  private activeGesturePresentationScale = 1
  private coreMaterial: Material | null = null
  private glowMaterial: Material | null = null
  private gestureVisuals: GestureVisual[] = []
  private impactAudio: AudioComponent | null = null
  private revealAudio: AudioComponent | null = null
  private voiceNoteAudio: AudioComponent | null = null
  private incomingPingAudio: AudioComponent | null = null
  private fingerHeartAudio: AudioComponent | null = null
  private peaceAudio: AudioComponent | null = null
  private thumbsUpAudio: AudioComponent | null = null
  private threadOpenAudio: AudioComponent | null = null
  private gestureTrail: Hey_GestureTrail | null = null
  private contactConsumed = false
  private unlockCount = 0
  private feedbackElapsed = -1
  private handFeedbackComplete = false
  private revealCuePlayed = false
  private voiceNotePlayed = false
  private visualElapsed = 0
  private proximity = 0
  private proximityState: ProximityState = "NO_HAND"
  private lastVisualDistance: number | null = null
  private lastTrackedAt = -1
  private previousLeftPalm: PreviousPalmSample | null = null
  private previousRightPalm: PreviousPalmSample | null = null
  private nextEditorTelemetryAt = 0
  private editorStrikeHandName: "left" | "right" | null = null
  private editorStrikeAlignSeconds = 0
  private editorStrikeElapsed = 0
  private editorStrikeArmed = false
  private editorStrikeBaselineWrist: vec3 | null = null
  private editorStrikePreviousWrist: vec3 | null = null
  private editorStrikeForwardFrames = 0
  private editorStrikeForwardProgressCm = 0
  private gestureHoldSeconds = 0
  private gestureLostSeconds = 0
  private gestureMatchHandName: "left" | "right" | null = null
  private nextGestureTelemetryAt = 0
  private receivePollEvent!: DelayedCallbackEvent
  private openRetryEvent!: DelayedCallbackEvent
  private replyConfirmationEvent!: DelayedCallbackEvent
  private remoteFetchInFlight = false
  private activeRemoteRelayId: string | null = null
  private remoteOpenInFlight = false
  private remoteOpened = false
  private remoteOpenAttempts = 0
  private hasLoggedEmptyQueue = false
  private activeRemoteCreatedAt: string | null = null
  private nextRelativeTimeRefreshAt = 0
  private completionStarted = false
  private selectedPresenceKey: string | null = null
  private activePresenceKey: string | null = null
  private hasLoadedPresenceSnapshot = false
  private readonly handledIncomingRelayIds: {[relayId: string]: boolean} = {}
  private readonly pendingIncomingRelayIds: string[] = []
  private lastPresenceVisibleCount = -1
  private lastPresenceSuppressedCount = -1
  private activeGestureColor = HOLOGRAM_YELLOW
  private activeGestureHotColor = HOLOGRAM_HOT_YELLOW
  private ghostMaterialElapsed = 0
  private memoryFlightStarted = false
  private memoryFlightAbsorbed = false
  private appliedEditorGestureDepthCm = -1
  private appliedEditorGestureVisualScale = -1
  private appliedEditorMessageCardScale = -1
  private appliedEditorMessageCardCloserCm = -1
  private replyComposer: Hey_ReplyComposer | null = null
  private voiceRecorder: Hey_VoiceRecorder | null = null
  private pendingVoiceReply: Hey_RecordedVoice | null = null
  private pendingVoiceReplyId: string | null = null
  private pendingEmojiReplyId: string | null = null
  private pendingEmojiReplyValue: string | null = null
  private incomingVoiceLoadToken = 0
  private incomingVoiceReady = false
  private incomingVoiceAutoplayPending = false
  private voicePlaybackMode: "incoming" | "history" | null = null
  private historyVoiceRelayId: string | null = null
  private historyVoiceReady = false
  private pendingTextReply = ""
  private editorCaptureRelay: Hey_RelayContent | null = null
  private editorCaptureVisualOnlyActive = false
  private editorCaptureSequenceComplete = false
  private editorCaptureWasEnabled = false
  private editorCapturePendingStage: "arrival" | "success" | "reveal" | "memory-return" | null = null
  private editorCaptureWaitingForRelayLogged = false
  private deviceId: string | null = null
  private invitationCode: string | null = null
  private receiverCode: string | null = null
  private displayName: string | null = null
  private pendingOnboardingName = ""
  private onboardingNameSaveInFlight = false
  private deviceRegistrationInFlight = false
  private experienceStarted = false

  onAwake(): void {
    this.receivePollEvent = this.createEvent("DelayedCallbackEvent")
    this.receivePollEvent.bind(() => this.fetchNextRemoteRelay())
    this.openRetryEvent = this.createEvent("DelayedCallbackEvent")
    this.openRetryEvent.bind(() => this.markActiveRemoteRelayOpened())
    this.replyConfirmationEvent = this.createEvent("DelayedCallbackEvent")
    this.replyConfirmationEvent.bind(() => this.replyComposer?.releaseAfterSent())
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
    this.createEvent("OnDestroyEvent").bind(() => {
      this.receivePollEvent.cancel()
      this.openRetryEvent.cancel()
      this.replyConfirmationEvent.cancel()
      this.voiceRecorder?.cancel()
      this.stopIncomingVoiceIfActive()
    })
  }

  private onStart(): void {
    if (!this.targetAnchor || !this.palmVisualSlot || !this.relayUI || !this.presenceRoot || !this.threadUI) {
      console.error("[Hey_Main] Required @input not wired (targetAnchor / palmVisualSlot / relayUI / presenceRoot / threadUI)")
      return
    }

    this.leftHand = this.handInput.getHand("left")
    this.rightHand = this.handInput.getHand("right")
    this.buildGestureVisuals()
    this.gestureTrail = new Hey_GestureTrail(
      this.targetAnchor,
      hologramGlowMaterial,
      presenceAtmosphereVfx,
    )
    this.gestureTrail.hide()

    this.impactAudio = this.createLowLatencyAudio(impactTrack, 0.9)
    this.revealAudio = this.createLowLatencyAudio(revealTrack, 0.72)
    this.voiceNoteAudio = this.sceneObject.createComponent("Component.AudioComponent") as AudioComponent
    this.voiceNoteAudio.volume = 0.92
    this.voiceNoteAudio.playbackMode = Audio.PlaybackMode.LowPower
    this.incomingPingAudio = this.createLowLatencyAudio(incomingPingTrack, 0.46)
    this.fingerHeartAudio = this.createLowLatencyAudio(fingerHeartTrack, 0.64)
    this.peaceAudio = this.createLowLatencyAudio(peaceTrack, 0.56)
    this.thumbsUpAudio = this.createLowLatencyAudio(thumbsUpTrack, 0.58)
    this.threadOpenAudio = this.createLowLatencyAudio(threadOpenTrack, 0.42)

    try {
      this.voiceRecorder = new Hey_VoiceRecorder(this.microphoneTrack)
    } catch (error) {
      console.warn(`[Hey_Main] VOICE_REPLY_UNAVAILABLE ${this.errorMessage(error)}`)
    }
    this.replyComposer = new Hey_ReplyComposer(this.relayUI.replyHostObject(), {
      onVoiceStart: () => this.startVoiceReply(),
      onVoiceStop: () => this.stopVoiceReply(),
      onVoiceSend: () => this.sendVoiceReply(),
      onEmojiSend: (emoji) => this.sendEmojiReply(emoji),
      onTextStart: () => this.startTextReply(),
      onCancel: () => this.cancelReply(),
    })
    this.relayUI.setVoiceAction(() => this.toggleIncomingVoice())
    this.threadUI.setVoiceAction((entry) => this.toggleHistoryVoice(entry))
    this.relayUI.setOnboardingAction(() => this.handleOnboardingAction())
    this.relayUI.setOnboardingNameEntryAction(() => this.startOnboardingNameInput())
    this.relayUI.setOnboardingNameConfirmActions(
      () => this.confirmOnboardingName(),
      () => this.retryOnboardingName(),
    )

    this.relayUI.showIdle()
    this.threadUI.hideThread()
    this.disableAllGestureVisuals()
    if (this.debugColliders) {
      this.setColliderDebugAll(this.sceneObject, true)
    }

    this.disarmEditorCaptureControlsAfterPreviewStart()
    this.initializeDeviceRoute()
  }

  private disarmEditorCaptureControlsAfterPreviewStart(): void {
    if (!global.deviceInfoSystem.isEditor()) return
    const hadStaleControl = this.editorCaptureReplayArrival
      || this.editorCaptureForceSuccess
      || this.editorCaptureReplayReveal
      || this.editorCaptureReplayMemoryReturn
      || this.editorCaptureResetState
    this.editorCaptureReplayArrival = false
    this.editorCaptureForceSuccess = false
    this.editorCaptureReplayReveal = false
    this.editorCaptureReplayMemoryReturn = false
    this.editorCaptureResetState = false
    this.editorCapturePendingStage = null
    this.editorCaptureWaitingForRelayLogged = false
    if (hadStaleControl) {
      console.log("[Hey_Main] EDITOR_CAPTURE_CONTROLS_DISARMED reason=preview-start")
    }
  }

  private async initializeDeviceRoute(): Promise<void> {
    if (this.deviceRegistrationInFlight) return
    this.deviceRegistrationInFlight = true
    // The invite card is an independent movable Frame, so active gesture
    // placement cannot pull it away from the user's chosen position.
    this.relayUI.placeOnboardingAt(this.worldCamera.screenSpaceToWorldSpace(0.5, 0.52, 80))
    this.relayUI.showDeviceSetupLoading()
    const store = global.persistentStorageSystem.store
    let deviceId = store.getString(DEVICE_ID_STORAGE_KEY)
    if (!this.isUuid(deviceId)) {
      deviceId = crypto.randomUUID()
      store.putString(DEVICE_ID_STORAGE_KEY, deviceId)
    }
    this.deviceId = deviceId

    const cachedInvitationCode = store.getString(INVITATION_CODE_STORAGE_KEY)
    const cachedReceiverCode = store.getString(RECEIVER_CODE_STORAGE_KEY)
    const cachedDisplayName = this.normalizedDisplayName(store.getString(DISPLAY_NAME_STORAGE_KEY))
    const cachedOnboardingComplete = store.getString(ONBOARDING_COMPLETE_STORAGE_KEY) === "true"
    // A valid local name is the installation's already-confirmed identity.
    // Set it before the network request so a temporary sync failure can never
    // send the wearer through name entry/confirmation again.
    this.displayName = cachedDisplayName
    const hasCachedRoute = /^[A-Z0-9]{6}$/.test(cachedInvitationCode)
      && cachedReceiverCode.length >= 1
      && cachedReceiverCode.length <= 40

    try {
      const registration = await this.remoteRelay.registerDevice(deviceId)
      this.invitationCode = registration.invitationCode
      this.receiverCode = registration.receiverCode
      store.putString(INVITATION_CODE_STORAGE_KEY, registration.invitationCode)
      store.putString(RECEIVER_CODE_STORAGE_KEY, registration.receiverCode)
      const registeredName = this.normalizedDisplayName(registration.displayName || "")
      if (registeredName) {
        this.displayName = registeredName
        store.putString(DISPLAY_NAME_STORAGE_KEY, registeredName)
      } else if (cachedDisplayName) {
        try {
          this.displayName = await this.remoteRelay.setDeviceDisplayName(deviceId, cachedDisplayName)
          store.putString(DISPLAY_NAME_STORAGE_KEY, this.displayName)
          console.log(`[Hey_Main] DEVICE_NAME_RESTORED nameLength=${this.displayName.length}`)
        } catch (nameError) {
          // Keep receiving with the persisted identity. Registration is
          // retried on later launches; onboarding must remain one-time.
          this.displayName = cachedDisplayName
          console.warn(
            `[Hey_Main] DEVICE_NAME_SYNC_DEFERRED nameLength=${cachedDisplayName.length}`
            + ` reason=${this.errorMessage(nameError)}`,
          )
        }
      }
      console.log(
        `[Hey_Main] DEVICE_ROUTE_READY device=${deviceId.slice(0, 8)}`
        + ` invite=${registration.invitationCode} persisted=true`,
      )
    } catch (error) {
      if (!hasCachedRoute) {
        this.deviceRegistrationInFlight = false
        this.relayUI.showOnboardingError()
        console.warn(`[Hey_Main] DEVICE_ROUTE_ERROR ${this.errorMessage(error)}`)
        return
      }
      this.invitationCode = cachedInvitationCode
      this.receiverCode = cachedReceiverCode
      this.displayName = cachedDisplayName
      console.warn(
        `[Hey_Main] DEVICE_ROUTE_CACHED invite=${cachedInvitationCode}`
        + ` reason=${this.errorMessage(error)}`,
      )
    }
    this.deviceRegistrationInFlight = false
    if (!this.displayName) {
      this.relayUI.showNameEntry()
      return
    }
    console.log(
      `[Hey_Main] ONBOARDING_NAME_SKIPPED saved=true`
      + ` source=${cachedDisplayName ? "local" : "device-record"}`,
    )
    if (!this.invitationCode) return

    this.relayUI.showOnboarding(this.invitationCode)
    // A persisted device name proves that this installation already completed
    // the one-time name confirmation. Migrate existing installs that pre-date
    // the explicit completion key, then start receiving with Invite collapsed.
    if (cachedOnboardingComplete || this.displayName !== null) {
      store.putString(ONBOARDING_COMPLETE_STORAGE_KEY, "true")
      this.relayUI.collapseOnboarding()
      this.enterExperience()
      console.log("[Hey_Main] ONBOARDING_RESUMED collapsed=true receiving=true")
    }
  }

  private startOnboardingNameInput(): void {
    try {
      require("LensStudio:TextInputModule")
      this.pendingOnboardingName = ""
      const options = new TextInputSystem.KeyboardOptions()
      options.enablePreview = true
      options.keyboardType = TextInputSystem.KeyboardType.Text
      options.returnKeyType = TextInputSystem.ReturnKeyType.Send
      options.initialText = ""
      options.initialSelectedRange = vec2.zero()
      options.onTextChanged = (text) => {
        this.pendingOnboardingName = text.slice(0, 40)
      }
      options.onReturnKeyPressed = () => {
        const candidate = this.normalizedDisplayName(this.pendingOnboardingName)
        global.textInputSystem.dismissKeyboard()
        if (candidate) {
          this.pendingOnboardingName = candidate
          this.relayUI.showNameConfirmation(candidate)
        } else {
          this.relayUI.showNameEntry("Please enter a name first.")
        }
      }
      options.onKeyboardStateChanged = (isOpen) => {
        console.log(`[Hey_Main] ONBOARDING_NAME_KEYBOARD ${isOpen ? "OPEN" : "CLOSED"}`)
      }
      options.onError = (_error, description) => {
        this.relayUI.showNameEntry("Name input isn’t available right now.")
        console.warn(`[Hey_Main] ONBOARDING_NAME_KEYBOARD_ERROR ${description}`)
      }
      global.textInputSystem.requestKeyboard(options)
    } catch (error) {
      this.relayUI.showNameEntry("Name input isn’t available right now.")
      console.warn(`[Hey_Main] ONBOARDING_NAME_KEYBOARD_ERROR ${this.errorMessage(error)}`)
    }
  }

  private retryOnboardingName(): void {
    if (this.onboardingNameSaveInFlight) return
    global.textInputSystem.dismissKeyboard()
    this.relayUI.showNameEntry()
    this.startOnboardingNameInput()
  }

  private async confirmOnboardingName(): Promise<void> {
    if (this.onboardingNameSaveInFlight) return
    const candidate = this.normalizedDisplayName(this.pendingOnboardingName)
    if (!candidate || !this.deviceId) {
      this.relayUI.showNameEntry("Please enter your name again.")
      return
    }
    this.onboardingNameSaveInFlight = true
    this.relayUI.showNameConfirmation(candidate, "Saving…", false)
    try {
      const savedName = await this.remoteRelay.setDeviceDisplayName(this.deviceId, candidate)
      this.displayName = savedName
      global.persistentStorageSystem.store.putString(DISPLAY_NAME_STORAGE_KEY, savedName)
      global.persistentStorageSystem.store.putString(ONBOARDING_COMPLETE_STORAGE_KEY, "true")
      console.log(`[Hey_Main] DEVICE_NAME_READY nameLength=${savedName.length} persisted=true`)
      if (this.invitationCode) this.relayUI.showOnboarding(this.invitationCode)
    } catch (error) {
      this.relayUI.showNameConfirmation(candidate, "Couldn’t save. Try again.", true)
      console.warn(`[Hey_Main] DEVICE_NAME_ERROR ${this.errorMessage(error)}`)
    } finally {
      this.onboardingNameSaveInFlight = false
    }
  }

  private handleOnboardingAction(): void {
    if (!this.invitationCode || !this.receiverCode) {
      this.initializeDeviceRoute()
      return
    }
    global.persistentStorageSystem.store.putString(ONBOARDING_COMPLETE_STORAGE_KEY, "true")
    this.relayUI.collapseOnboarding()
    this.enterExperience()
  }

  private enterExperience(): void {
    if (this.experienceStarted || !this.receiverCode) return
    this.experienceStarted = true
    this.transitionTo("WAITING", "device-route-ready")
    this.fetchNextRemoteRelay()
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  }

  private normalizedDisplayName(value: string): string | null {
    const normalized = value.trim()
    return normalized.length >= 1 && normalized.length <= 40 ? normalized : null
  }

  private requireReceiverCode(): string {
    if (!this.receiverCode) throw new Error("This Spectacles installation is not registered yet")
    return this.receiverCode
  }

  private onUpdate(): void {
    if (!this.targetAnchor || !this.relayUI) {
      return
    }

    const deltaTime = getDeltaTime()
    if (this.voiceRecorder?.isRecording()) {
      const reachedLimit = this.voiceRecorder.update(deltaTime)
      this.replyComposer?.showRecording(this.voiceRecorder.durationMs())
      if (reachedLimit) this.stopVoiceReply()
    }
    if (this.voiceNoteAudio?.isPlaying()) {
      if (this.voicePlaybackMode === "history" && this.historyVoiceRelayId) {
        this.threadUI.setVoicePlaybackState(
          this.historyVoiceRelayId,
          "playing",
          this.voiceNoteAudio.position * 1000,
        )
      } else if (this.voicePlaybackMode === "incoming") {
        this.relayUI.setVoicePlaybackState("playing", this.voiceNoteAudio.position * 1000)
      }
    }
    this.visualElapsed += deltaTime
    for (const senderKey of Object.keys(this.presenceVisuals)) {
      this.presenceVisuals[senderKey].update(this.visualElapsed, deltaTime)
    }
    if (this.selectedPresenceKey && this.threadUI.isShowing(this.selectedPresenceKey)) {
      const selected = this.presenceVisuals[this.selectedPresenceKey]
      if (selected) this.threadUI.placeAt(selected.worldPosition().add(new vec3(24, 12, 3)))
    }
    this.threadUI.updateAnimation(deltaTime)
    this.gestureTrail?.update(this.visualElapsed, deltaTime)
    this.updateEditorCaptureControls()
    if (this.editorCaptureSequenceComplete) {
      return
    }
    if (this.activeRemoteRelayId === null) {
      return
    }

    this.applyEditorGestureTuningIfChanged()
    this.updateRelativeTimeIfNeeded()

    if (!this.contactConsumed) {
      if (this.relay.gesture === Hey_RelayGesture.HighFive) {
        const closestPalm = this.getClosestFlatPalmSample()
        this.updateProximityFeedback(closestPalm, deltaTime)
        this.tryContact(closestPalm, deltaTime)
      } else {
        this.updateGestureMatch(deltaTime)
      }
      return
    }

    this.updateFeedback(deltaTime)
  }

  private resetRelayContent(relay: Hey_RelayContent, source: string): void {
    this.relayTypeIndex = relay.gesture
    this.relay = relay
    this.transitionTo("NOTIFICATION", source)
    this.contactConsumed = false
    this.unlockCount = 0
    this.feedbackElapsed = -1
    this.handFeedbackComplete = false
    this.revealCuePlayed = false
    this.voiceNotePlayed = false
    this.completionStarted = false
    this.memoryFlightStarted = false
    this.memoryFlightAbsorbed = false
    this.proximity = 0
    this.proximityState = "NO_HAND"
    this.lastVisualDistance = null
    this.lastTrackedAt = -1
    this.previousLeftPalm = null
    this.previousRightPalm = null
    this.gestureHoldSeconds = 0
    this.gestureLostSeconds = 0
    this.gestureMatchHandName = null
    this.nextGestureTelemetryAt = this.visualElapsed
    this.ghostMaterialElapsed = 0
    this.resetEditorStrike()
    this.replyComposer?.hide()
    this.pendingVoiceReply = null
    this.pendingVoiceReplyId = null
    this.pendingEmojiReplyId = null
    this.pendingEmojiReplyValue = null
    this.pendingTextReply = ""

    for (let visualIndex = 0; visualIndex < this.gestureVisuals.length; visualIndex++) {
      const visual = this.gestureVisuals[visualIndex]
      visual.wrapper.enabled = visualIndex === this.relayTypeIndex
      // Recognition still uses the same internal models/transforms. Rendering
      // now keeps one faint, sender-coloured carrier for every active gesture
      // so the required pose remains unmistakable behind its poetic light cue.
      visual.core.enabled = visualIndex === this.relayTypeIndex
      visual.glow.enabled = false
      visual.wrapper.getTransform().setLocalPosition(vec3.zero())
      visual.wrapper.getTransform().setLocalRotation(quat.quatIdentity())
      visual.wrapper.getTransform().setLocalScale(vec3.one())
      const carrierScale = this.gestureCarrierScale(visualIndex)
      visual.core.getTransform().setLocalScale(new vec3(carrierScale, carrierScale, carrierScale))
      visual.glow.getTransform().setLocalPosition(new vec3(0, 0, 0.12))
      visual.glow.getTransform().setLocalScale(new vec3(102.2, 102.2, 102.2))
      visual.coreMaterial.mainPass.baseColor = visual.ghostPresentation
        ? new vec4(
          HOLOGRAM_YELLOW.x,
          HOLOGRAM_YELLOW.y,
          HOLOGRAM_YELLOW.z,
          this.gestureCarrierCoherence(visualIndex),
        )
        : HOLOGRAM_YELLOW
      visual.glowMaterial.mainPass.baseColor = visual.ghostPresentation
        ? new vec4(0, 0, 0, 0)
        : new vec4(1.0, 0.9, 0.46, 0.055)
    }

    const selectedVisual = this.gestureVisuals[this.relayTypeIndex]
    if (selectedVisual) {
      this.palmVisualWrapper = selectedVisual.wrapper
      this.palmCore = selectedVisual.core
      this.palmGlow = selectedVisual.glow
      this.coreMaterial = selectedVisual.coreMaterial
      this.glowMaterial = selectedVisual.glowMaterial
    }

    if (this.palmVisualWrapper) {
      const transform = this.palmVisualWrapper.getTransform()
      transform.setLocalPosition(vec3.zero())
      transform.setLocalRotation(quat.quatIdentity())
      transform.setLocalScale(new vec3(
        this.activeGesturePresentationScale,
        this.activeGesturePresentationScale,
        this.activeGesturePresentationScale,
      ))
    }
    if (this.palmCore) {
      const carrierScale = this.gestureCarrierScale(this.relayTypeIndex)
      this.palmCore.getTransform().setLocalScale(new vec3(carrierScale, carrierScale, carrierScale))
    }
    if (this.palmGlow) {
      this.palmGlow.getTransform().setLocalPosition(new vec3(0, 0, 0.12))
      this.palmGlow.getTransform().setLocalScale(new vec3(102.2, 102.2, 102.2))
    }
    const selectedUsesGhostPresentation = selectedVisual?.ghostPresentation === true
    if (this.coreMaterial) {
      this.coreMaterial.mainPass.baseColor = selectedUsesGhostPresentation
        ? new vec4(
          HOLOGRAM_YELLOW.x,
          HOLOGRAM_YELLOW.y,
          HOLOGRAM_YELLOW.z,
          this.gestureCarrierCoherence(this.relayTypeIndex),
        )
        : HOLOGRAM_YELLOW
    }
    if (this.glowMaterial) {
      this.glowMaterial.mainPass.baseColor = selectedUsesGhostPresentation
        ? new vec4(0, 0, 0, 0)
        : new vec4(1.0, 0.9, 0.46, 0.055)
    }

    const senderColor = getHey_PresenceColor(this.relay.presenceColor)
    this.activeGestureColor = senderColor
    this.activeGestureHotColor = this.lightenColor(senderColor, 0.48)
    if (this.coreMaterial) {
      this.coreMaterial.mainPass.baseColor = selectedUsesGhostPresentation
        ? new vec4(
          senderColor.x,
          senderColor.y,
          senderColor.z,
          this.gestureCarrierCoherence(this.relayTypeIndex),
        )
        : this.activeGestureColor
    }
    if (this.glowMaterial) {
      this.glowMaterial.mainPass.baseColor = selectedUsesGhostPresentation
        ? new vec4(0, 0, 0, 0)
        : new vec4(senderColor.x, senderColor.y, senderColor.z, 0.09)
    }
    this.relayUI.setAccentColor(senderColor)
    this.relayUI.showNotification(this.relay)
    this.prepareIncomingVoice(relay)
    if (this.activePresenceKey) {
      const originPresence = this.presenceVisuals[this.activePresenceKey]
      if (originPresence) this.gestureTrail?.setOrigin(originPresence.emissionWorldPosition())
    }
    this.gestureTrail?.reset(this.relay.gesture, senderColor)
    this.applyGesturePresentationScale(this.activeGesturePresentationScale)
    console.log(
      `[Hey_Main] RELAY_NOTIFICATION_READY gesture=${this.relay.gestureName}`
      + ` source=${source} unlockCount=0 requiresPhysicalGesture=true`,
    )
  }

  private async fetchNextRemoteRelay(): Promise<void> {
    const receiverCode = this.receiverCode
    if (!this.experienceStarted || !receiverCode || this.remoteFetchInFlight) {
      return
    }
    this.remoteFetchInFlight = true
    try {
      const rows = await this.remoteRelay.receivePresenceSnapshot(receiverCode, 100)
      for (const row of rows) {
        if (row.receiver_code !== receiverCode) {
          throw new Error("presence snapshot returned a Relay for a different receiver code")
        }
      }
      const ingest = this.presenceStore.ingest(rows)
      this.ensurePresenceVisuals()
      this.updatePresenceUnreadCounts()
      const isInitialSnapshot = !this.hasLoadedPresenceSnapshot
      if (isInitialSnapshot) {
        const queuedCount = this.queueInitialIncomingNotifications(rows)
        console.log(
          `[Hey_Main] INCOMING_NOTIFICATION_BASELINE rows=${rows.length}`
          + ` popupCount=${queuedCount}`,
        )
      } else {
        const queuedCount = this.queueNewIncomingNotifications(ingest.newUnreadRelayIds)
        if (queuedCount > 0) this.incomingPingAudio?.play(1)
      }
      for (const senderKey of ingest.newPresenceKeys) this.presenceVisuals[senderKey]?.notifyArrival()
      this.hasLoadedPresenceSnapshot = true
      const hasUnread = this.presenceStore.getOldestUnread() !== null
      if (!hasUnread && !this.hasLoggedEmptyQueue) {
        this.hasLoggedEmptyQueue = true
        console.log(`[Hey_Main] REMOTE_QUEUE_EMPTY receiverCode=${receiverCode}`)
      } else if (hasUnread) {
        this.hasLoggedEmptyQueue = false
      }
      this.yieldCompletedEditorCaptureToInbox()
      if (this.activeRemoteRelayId === null && this.relayState === "WAITING") {
        this.activateNextIncomingNotification()
      }
      console.log(
        `[Hey_Main] PRESENCE_SNAPSHOT contacts=${this.presenceStore.all().length}`
        + ` rows=${rows.length} newUnread=${ingest.newUnreadRelayIds.length}`
        + ` pendingPopups=${this.pendingIncomingRelayIds.length}`,
      )
    } catch (error) {
      console.log(`[Hey_Main] REMOTE_FETCH_ERROR ${this.errorMessage(error)}`)
    } finally {
      this.remoteFetchInFlight = false
      if (this.experienceStarted) this.receivePollEvent.reset(REMOTE_POLL_SECONDS)
    }
  }

  private ensurePresenceVisuals(): void {
    const allContacts = this.presenceStore.all()
    const contacts = allContacts.filter((model) => this.shouldRenderPresence(model))
    for (let index = 0; index < contacts.length; index++) {
      const model = contacts[index]
      const existing = this.presenceVisuals[model.key]
      if (existing) {
        existing.setDisplayName(model.displayName)
        continue
      }
      const visual = new Hey_PresenceVisual(
        this.presenceRoot,
        model.key,
        model.displayName,
        model.style,
        model.color,
        index,
        hologramCoreMaterial,
        presenceAtmosphereVfx,
        {
          onSelected: (senderKey) => this.onPresenceSelected(senderKey),
          onMoved: (senderKey, position) => this.onPresenceMoved(senderKey, position),
        },
      )
      this.presenceVisuals[model.key] = visual
      console.log(
        `[Hey_Main] PRESENCE_CREATED senderKey=${model.key}`
        + ` style=${model.style} color=${model.color}`,
      )
    }
    const suppressedCount = allContacts.length - contacts.length
    if (contacts.length !== this.lastPresenceVisibleCount
      || suppressedCount !== this.lastPresenceSuppressedCount) {
      this.lastPresenceVisibleCount = contacts.length
      this.lastPresenceSuppressedCount = suppressedCount
      console.log(
        `[Hey_Main] PRESENCE_RENDER_SET visible=${contacts.length}`
        + ` suppressed=${suppressedCount} total=${allContacts.length}`,
      )
    }
  }

  private shouldRenderPresence(model: Hey_PresenceModel): boolean {
    if (model.unread.length > 0) return true
    if (!model.senderId) return false
    return !/(^|[\s_-])(test|e2e|demo|debug|sample|placeholder)([\s_-]|$)/i.test(model.displayName)
  }

  private updatePresenceUnreadCounts(): void {
    for (const model of this.presenceStore.all()) {
      const visual = this.presenceVisuals[model.key]
      visual?.setUnreadCount(model.unread.length)
      visual?.setHistoryCount(model.history.length)
    }
  }

  private queueNewIncomingNotifications(relayIds: string[]): number {
    let queued = 0
    for (const relayId of relayIds) {
      if (this.handledIncomingRelayIds[relayId]) continue
      this.handledIncomingRelayIds[relayId] = true
      const row = this.presenceStore.storedRelay(relayId)
      if (!row || row.origin !== "web" || row.opened_at !== null) continue
      if (this.activeRemoteRelayId === relayId || this.pendingIncomingRelayIds.indexOf(relayId) >= 0) continue
      this.pendingIncomingRelayIds.push(relayId)
      this.presenceVisuals[row.sender_key]?.notifyArrival()
      queued += 1
      console.log(
        `[Hey_Main] INCOMING_NOTIFICATION_QUEUED id=${relayId.slice(0, 8)}`
        + ` senderKey=${row.sender_key} gesture=${row.gesture_type} source=poll`,
      )
    }
    return queued
  }

  private queueInitialIncomingNotifications(rows: Hey_PresenceSnapshotRelay[]): number {
    for (const row of rows) this.handledIncomingRelayIds[row.id] = true
    const unread = rows
      .filter((row) => row.origin === "web" && row.opened_at === null)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
    let queued = 0
    for (const row of unread) {
      if (this.activeRemoteRelayId === row.id || this.pendingIncomingRelayIds.indexOf(row.id) >= 0) continue
      if (!this.presenceStore.getUnreadById(row.id)) continue
      this.pendingIncomingRelayIds.push(row.id)
      queued += 1
      console.log(
        `[Hey_Main] INCOMING_NOTIFICATION_QUEUED id=${row.id.slice(0, 8)}`
        + ` senderKey=${row.sender_key} gesture=${row.gesture_type} source=initial-snapshot`,
      )
    }
    return queued
  }

  private yieldCompletedEditorCaptureToInbox(): void {
    if (!global.deviceInfoSystem.isEditor()
      || !this.editorCaptureSequenceComplete
      || this.pendingIncomingRelayIds.length === 0) {
      return
    }
    this.restoreEditorCaptureWaiting("editor-capture-yield-to-inbox")
    console.log(
      `[Hey_Main] EDITOR_CAPTURE_YIELDED pendingPopups=${this.pendingIncomingRelayIds.length}`
      + " activeRelayRestored=true",
    )
  }

  private activateNextIncomingNotification(): void {
    while (this.pendingIncomingRelayIds.length > 0) {
      const relayId = this.pendingIncomingRelayIds[0]
      const relay = this.presenceStore.getUnreadById(relayId)
      if (!relay) {
        this.pendingIncomingRelayIds.shift()
        continue
      }
      this.activateRelay(relay, "incoming-popup")
      return
    }
  }

  private onPresenceMoved(senderKey: string, position: vec3): void {
    // The active gesture is a temporary world-space encounter near the wearer,
    // not a child/follower of the sender's Presence. Moving a Presence only
    // changes the subtle visual origin trace; the interaction target stays put.
    if (this.activePresenceKey === senderKey) {
      const presence = this.presenceVisuals[senderKey]
      this.gestureTrail?.setOrigin(presence ? presence.emissionWorldPosition() : position)
    }
    if (this.threadUI.isShowing(senderKey)) this.threadUI.placeAt(position.add(new vec3(24, 12, 3)))
    console.log(
      `[Hey_Main] PRESENCE_MOVED senderKey=${senderKey}`
      + ` position=${position.x.toFixed(1)},${position.y.toFixed(1)},${position.z.toFixed(1)}`,
    )
  }

  private onPresenceSelected(senderKey: string): void {
    const model = this.presenceStore.get(senderKey)
    if (!model || this.relayState === "SUCCESS" || this.relayState === "REVEAL") return
    console.log(
      `[Hey_Main] PRESENCE_SELECTED senderKey=${senderKey}`
      + ` unread=${model.unread.length} history=${model.history.length}`,
    )
    if (this.threadUI.isShowing(senderKey)) {
      if (this.voicePlaybackMode === "history") this.stopHistoryVoicePlayback()
      this.threadUI.hideThread()
      this.presenceVisuals[senderKey]?.setThreadOpen(false)
      return
    }
    this.selectedPresenceKey = senderKey
    this.focusPresence(senderKey)
    // A Presence is always the entry point to returned/read memories. Unread
    // Relays remain independent near-user gesture encounters and are not
    // consumed, opened, or replaced merely by selecting the person.
    this.showPresenceThread(senderKey)
  }

  private activateRelay(relay: Hey_RelayContent | null, source: string): void {
    if (!relay || !relay.id || this.activeRemoteRelayId !== null) return
    try {
      this.activeRemoteRelayId = relay.id
      this.activePresenceKey = relay.senderKey
      this.selectedPresenceKey = relay.senderKey
      this.activeRemoteCreatedAt = relay.createdAt || null
      this.nextRelativeTimeRefreshAt = this.visualElapsed + RELATIVE_TIME_REFRESH_SECONDS
      this.remoteOpened = false
      this.remoteOpenInFlight = false
      this.remoteOpenAttempts = 0
      this.focusPresence(relay.senderKey)
      this.placeActiveGestureNearWearer(relay.senderKey)
      this.threadUI.hideThread()
      for (const key of Object.keys(this.presenceVisuals)) this.presenceVisuals[key].setThreadOpen(false)
      this.resetRelayContent(relay, source)
      for (let index = this.pendingIncomingRelayIds.length - 1; index >= 0; index--) {
        if (this.pendingIncomingRelayIds[index] === relay.id) this.pendingIncomingRelayIds.splice(index, 1)
      }
    } catch (error) {
      this.activeRemoteRelayId = null
      this.activeRemoteCreatedAt = null
      this.activePresenceKey = null
      this.remoteOpened = false
      this.remoteOpenInFlight = false
      this.contactConsumed = false
      this.disableAllGestureVisuals()
      this.gestureTrail?.hide()
      this.relayUI.showIdle()
      this.transitionTo("WAITING", "notification-activation-failed")
      throw error
    }
    console.log(
      `[Hey_Main] REMOTE_RELAY_LOADED id=${relay.id.slice(0, 8)}`
      + ` senderKey=${relay.senderKey} gesture=${relay.gestureName} source=${source}`,
    )
  }

  private deactivateCurrentRelay(reason: string): void {
    if (this.activeRemoteRelayId === null || this.contactConsumed) return
    if (this.activePresenceKey) this.presenceVisuals[this.activePresenceKey]?.releaseArrival()
    console.log(`[Hey_Main] RELAY_FOCUS_RELEASED id=${this.activeRemoteRelayId.slice(0, 8)} reason=${reason}`)
    this.activeRemoteRelayId = null
    this.activeRemoteCreatedAt = null
    this.activePresenceKey = null
    this.remoteOpened = false
    this.remoteOpenInFlight = false
    this.openRetryEvent.cancel()
    this.contactConsumed = false
    this.disableAllGestureVisuals()
    this.gestureTrail?.hide()
    this.relayUI.showIdle()
    this.transitionTo("WAITING", reason)
  }

  private focusPresence(senderKey: string): void {
    for (const key of Object.keys(this.presenceVisuals)) {
      this.presenceVisuals[key].setFocused(key === senderKey)
    }
  }

  private placeActiveGestureNearWearer(senderKey: string): void {
    // Capture a comfortable world-space encounter point once when this Relay
    // becomes active. It remains world anchored after placement, even if the
    // sender Presence is grabbed or continues its ambient float.
    const isEditor = global.deviceInfoSystem.isEditor()
    const screenY = isEditor ? 0.62 : 0.49
    const depthCm = isEditor
      ? Math.max(30, Math.min(100, this.editorGestureDepthCm))
      : SPECS_GESTURE_DEPTH_CM
    const visualScale = isEditor
      ? Math.max(0.8, Math.min(2.5, this.editorGestureVisualScale))
      : 1
    const messageCardScale = isEditor
      ? Math.max(0.2, Math.min(1.8, this.editorMessageCardScale))
      : 1
    const messageCardDepthOffsetCm = isEditor
      ? Math.max(-18, Math.min(18, this.editorMessageCardCloserCm))
      : 0
    this.activeGesturePresentationScale = visualScale
    this.applyGesturePresentationScale(visualScale)
    this.relayUI.setEditorPreviewTuning(messageCardScale, messageCardDepthOffsetCm)
    if (isEditor) {
      this.appliedEditorGestureDepthCm = depthCm
      this.appliedEditorGestureVisualScale = visualScale
      this.appliedEditorMessageCardScale = messageCardScale
      this.appliedEditorMessageCardCloserCm = messageCardDepthOffsetCm
    }
    const gesturePosition = this.worldCamera.screenSpaceToWorldSpace(0.68, screenY, depthCm)
    this.targetAnchor.getTransform().setWorldPosition(gesturePosition)
    this.relayUI.placeAt(gesturePosition)
    const presence = this.presenceVisuals[senderKey]
    const presencePosition = presence?.worldPosition()
    const gestureOrigin = presence?.emissionWorldPosition()
    if (gestureOrigin) this.gestureTrail?.setOrigin(gestureOrigin)
    const separation = presencePosition ? gesturePosition.distance(presencePosition) : -1
    console.log(
      `[Hey_Main] GESTURE_PRESENTED_NEAR_USER senderKey=${senderKey}`
      + ` depthCm=${depthCm} visualScale=${visualScale.toFixed(2)}`
      + ` cardScale=${messageCardScale.toFixed(2)}`
      + ` cardDepthOffsetCm=${messageCardDepthOffsetCm.toFixed(1)}`
      + ` screen=0.68,${screenY.toFixed(2)}`
      + ` world=${gesturePosition.x.toFixed(1)},${gesturePosition.y.toFixed(1)},${gesturePosition.z.toFixed(1)}`
      + ` presenceSeparationCm=${separation.toFixed(1)}`,
    )
  }

  private applyGesturePresentationScale(scale: number): void {
    const uniformScale = new vec3(scale, scale, scale)
    for (const visual of this.gestureVisuals) {
      visual.wrapper.getTransform().setLocalScale(uniformScale)
    }
    this.gestureTrail?.root.getTransform().setLocalScale(uniformScale)
  }

  private applyEditorGestureTuningIfChanged(): void {
    if (!global.deviceInfoSystem.isEditor() || !this.activePresenceKey) return
    const depthCm = Math.max(30, Math.min(100, this.editorGestureDepthCm))
    const visualScale = Math.max(0.8, Math.min(2.5, this.editorGestureVisualScale))
    const messageCardScale = Math.max(0.2, Math.min(1.8, this.editorMessageCardScale))
    const messageCardDepthOffsetCm = Math.max(-18, Math.min(18, this.editorMessageCardCloserCm))
    if (
      Math.abs(depthCm - this.appliedEditorGestureDepthCm) < 0.01
      && Math.abs(visualScale - this.appliedEditorGestureVisualScale) < 0.001
      && Math.abs(messageCardScale - this.appliedEditorMessageCardScale) < 0.001
      && Math.abs(messageCardDepthOffsetCm - this.appliedEditorMessageCardCloserCm) < 0.01
    ) {
      return
    }
    this.placeActiveGestureNearWearer(this.activePresenceKey)
  }

  private updateEditorCaptureControls(): void {
    if (!global.deviceInfoSystem.isEditor()) return
    if (!this.editorCaptureMode) {
      if (this.editorCaptureWasEnabled
        && (this.editorCaptureVisualOnlyActive || this.editorCaptureSequenceComplete)) {
        this.restoreEditorCaptureWaiting("editor-capture-disabled")
      }
      this.editorCapturePendingStage = null
      this.editorCaptureWaitingForRelayLogged = false
      this.editorCaptureWasEnabled = false
      return
    }
    this.editorCaptureWasEnabled = true

    // Inspector booleans act as momentary capture buttons. Resetting the field
    // immediately prevents a held/ticked control from firing every frame.
    if (this.editorCaptureResetState) {
      this.editorCaptureResetState = false
      this.editorCapturePendingStage = null
      this.editorCaptureWaitingForRelayLogged = false
      this.restoreEditorCaptureWaiting("editor-capture-reset")
      return
    }
    if (this.editorCaptureReplayArrival) {
      this.editorCaptureReplayArrival = false
      this.editorCapturePendingStage = "arrival"
    }
    if (this.editorCaptureForceSuccess) {
      this.editorCaptureForceSuccess = false
      this.editorCapturePendingStage = "success"
    }
    if (this.editorCaptureReplayReveal) {
      this.editorCaptureReplayReveal = false
      this.editorCapturePendingStage = "reveal"
    }
    if (this.editorCaptureReplayMemoryReturn) {
      this.editorCaptureReplayMemoryReturn = false
      this.editorCapturePendingStage = "memory-return"
    }

    const pendingStage = this.editorCapturePendingStage
    if (!pendingStage) return
    if (pendingStage === "arrival") {
      if (!this.ensureEditorCaptureRelay()) {
        this.logEditorCaptureWaitingForRelay(pendingStage)
        return
      }
      this.restoreEditorCaptureWaiting("editor-capture-arrival")
      this.activePresenceKey && this.presenceVisuals[this.activePresenceKey]?.notifyArrival()
      console.log("[Hey_Main] EDITOR_CAPTURE_REPLAY stage=gesture-arrival")
      this.editorCapturePendingStage = null
      this.editorCaptureWaitingForRelayLogged = false
      return
    }
    if (this.startEditorCaptureSuccess(pendingStage)) {
      this.editorCapturePendingStage = null
      this.editorCaptureWaitingForRelayLogged = false
    } else {
      this.logEditorCaptureWaitingForRelay(pendingStage)
    }
  }

  private logEditorCaptureWaitingForRelay(stage: string): void {
    if (this.editorCaptureWaitingForRelayLogged) return
    this.editorCaptureWaitingForRelayLogged = true
    console.log(`[Hey_Main] EDITOR_CAPTURE_WAITING_FOR_RELAY stage=${stage}`)
  }

  private startEditorCaptureSuccess(stage: "success" | "reveal" | "memory-return"): boolean {
    if (!this.ensureEditorCaptureRelay()) return false
    // Always begin from the same waiting state so every take is deterministic.
    this.restoreEditorCaptureWaiting(`editor-capture-${stage}-prepare`)
    this.editorCaptureVisualOnlyActive = !this.editorCaptureRealSuccessTest
    this.editorCaptureSequenceComplete = false
    this.consumeRelaySuccess("right", `editor-capture-${stage}`, 1)

    if (stage === "reveal") {
      this.feedbackElapsed = Math.max(this.feedbackElapsed, 0.11)
    } else if (stage === "memory-return") {
      // Keep the real reveal animation. Once it finishes, the existing
      // updateFeedback gate immediately begins the standard memory flight.
      this.feedbackElapsed = MEMORY_FLIGHT_START_SECONDS
    }
    console.log(
      `[Hey_Main] EDITOR_CAPTURE_TRIGGER stage=${stage}`
      + ` mode=${this.editorCaptureVisualOnlyActive ? "visual-only" : "real-success-test"}`
      + ` gesture=${this.relay.gestureName}`,
    )
    return true
  }

  private ensureEditorCaptureRelay(): boolean {
    if (!global.deviceInfoSystem.isEditor() || !this.editorCaptureMode) return false
    if (this.activeRemoteRelayId !== null && this.activePresenceKey && this.relay) {
      this.editorCaptureRelay = {...this.relay}
      return true
    }

    const available = this.selectedPresenceKey
      ? this.presenceStore.getOldestUnread(this.selectedPresenceKey)
      : this.presenceStore.getOldestUnread()
    if (available) {
      this.activateRelay(available, "editor-capture-existing-relay")
      this.editorCaptureRelay = {...available}
      return this.activeRemoteRelayId !== null
    }

    return false
  }

  private restoreEditorCaptureWaiting(reason: string): void {
    if (!this.ensureEditorCaptureRelay() || !this.editorCaptureRelay) return
    const relay = this.editorCaptureRelay
    this.openRetryEvent.cancel()
    this.replyConfirmationEvent.cancel()
    this.stopIncomingVoiceIfActive()
    this.threadUI.hideThread()
    for (const key of Object.keys(this.presenceVisuals)) {
      this.presenceVisuals[key].setThreadOpen(false)
    }
    this.updatePresenceUnreadCounts()

    this.activeRemoteRelayId = relay.id || null
    this.activeRemoteCreatedAt = relay.createdAt || null
    this.activePresenceKey = relay.senderKey
    this.selectedPresenceKey = relay.senderKey
    this.remoteOpened = false
    this.remoteOpenInFlight = false
    this.remoteOpenAttempts = 0
    this.editorCaptureVisualOnlyActive = false
    this.editorCaptureSequenceComplete = false
    this.completionStarted = false
    this.focusPresence(relay.senderKey)
    this.placeActiveGestureNearWearer(relay.senderKey)
    this.relayUI.showIdle()
    this.resetRelayContent(relay, reason)
    console.log(
      `[Hey_Main] EDITOR_CAPTURE_RESET id=${this.activeRemoteRelayId.slice(0, 8)}`
      + ` gesture=${relay.gestureName} supabaseWrite=false`,
    )
  }

  private isEditorVisualOnlyCapture(): boolean {
    return global.deviceInfoSystem.isEditor() && this.editorCaptureVisualOnlyActive
  }

  private completeEditorVisualCapture(): void {
    const senderKey = this.activePresenceKey
    if (!senderKey || !this.editorCaptureRelay) return
    this.transitionTo("COMPLETE", "editor-capture-visual-complete")
    this.disableAllGestureVisuals()
    this.gestureTrail?.hide()
    this.relayUI.showIdle()
    this.replyComposer?.hide()
    this.stopIncomingVoiceIfActive()
    this.editorCaptureSequenceComplete = true
    this.feedbackElapsed = -1
    this.handFeedbackComplete = false
    this.memoryFlightStarted = false
    this.memoryFlightAbsorbed = true
    this.presenceVisuals[senderKey]?.celebrate()
    this.presenceVisuals[senderKey]?.releaseArrival()
    this.showEditorCaptureThread(senderKey)
    console.log(
      `[Hey_Main] EDITOR_CAPTURE_COMPLETE id=${this.activeRemoteRelayId?.slice(0, 8) || "none"}`
      + " thread=transient supabaseWrite=false replayable=true",
    )
  }

  private showEditorCaptureThread(senderKey: string): void {
    const model = this.presenceStore.get(senderKey)
    const presence = this.presenceVisuals[senderKey]
    const relay = this.editorCaptureRelay
    if (!model || !presence || !relay) return
    const now = new Date().toISOString()
    const captureEntry: Hey_PresenceThreadEntry = {
      relayId: relay.id || "editor-capture-memory",
      gestureName: relay.gestureName,
      cueEmoji: relay.cueEmoji,
      message: relay.message,
      emoji: relay.emoji,
      createdAt: relay.createdAt || now,
      openedAt: now,
      contentType: relay.contentType,
      audioPath: relay.audioPath,
      audioDurationMs: relay.audioDurationMs,
      origin: "web",
    }
    const captureModel: Hey_PresenceModel = {
      ...model,
      unread: model.unread.filter((item) => item.id !== relay.id),
      history: [
        captureEntry,
        ...model.history.filter((item) => item.relayId !== captureEntry.relayId),
      ],
    }
    this.selectedPresenceKey = senderKey
    this.focusPresence(senderKey)
    this.threadUI.placeAt(presence.worldPosition().add(new vec3(24, 12, 3)))
    this.threadUI.showThread(captureModel)
    presence.setThreadOpen(true)
  }

  private showPresenceThread(senderKey: string): void {
    const model = this.presenceStore.get(senderKey)
    const presence = this.presenceVisuals[senderKey]
    if (!model || !presence) return
    if (this.voicePlaybackMode === "history") this.stopHistoryVoicePlayback()
    this.threadUI.placeAt(presence.worldPosition().add(new vec3(24, 12, 3)))
    this.threadUI.showThread(model)
    for (const key of Object.keys(this.presenceVisuals)) {
      this.presenceVisuals[key].setThreadOpen(key === senderKey)
    }
    this.threadOpenAudio?.play(1)
  }

  private stopHistoryVoicePlayback(): void {
    this.stopIncomingVoiceIfActive()
    if (this.historyVoiceRelayId) {
      this.threadUI.setVoicePlaybackState(this.historyVoiceRelayId, "ready")
    }
    this.historyVoiceRelayId = null
    this.historyVoiceReady = false
    this.voicePlaybackMode = null
  }

  private prepareIncomingVoice(relay: Hey_RelayContent): void {
    const token = ++this.incomingVoiceLoadToken
    this.incomingVoiceReady = false
    this.incomingVoiceAutoplayPending = false
    this.voicePlaybackMode = null
    this.stopIncomingVoiceIfActive()
    if (!relay.hasVoiceNote || !relay.audioPath) {
      this.relayUI.setVoiceAction(null)
      return
    }
    this.relayUI.setVoiceAction(() => this.toggleIncomingVoice())
    this.relayUI.setVoicePlaybackState("loading")
    if (!this.internetModule || !this.remoteMediaModule) {
      this.relayUI.setVoicePlaybackState("error")
      console.warn("[Hey_Main] VOICE_NOTE_LOAD_ERROR remote media inputs are not configured")
      return
    }
    this.remoteRelay.getVoicePlaybackUrl(this.requireReceiverCode(), relay.id).then((url) => {
      if (token !== this.incomingVoiceLoadToken || !this.remoteMediaModule || !this.internetModule) return
      const resource = this.internetModule.makeResourceFromUrl(url)
      this.remoteMediaModule.loadResourceAsAudioTrackAsset(
        resource,
        (track) => {
          if (token !== this.incomingVoiceLoadToken || !this.voiceNoteAudio) return
          this.voiceNoteAudio.audioTrack = track
          this.voiceNoteAudio.setOnFinish(() => {
            if (this.voicePlaybackMode === "incoming") {
              this.relayUI.setVoicePlaybackState("finished")
            }
            console.log(`[Hey_Main] VOICE_NOTE_FINISHED id=${relay.id?.slice(0, 8) || "unknown"}`)
          })
          this.incomingVoiceReady = true
          this.relayUI.setVoicePlaybackState("ready")
          console.log(`[Hey_Main] VOICE_NOTE_READY id=${relay.id?.slice(0, 8) || "unknown"} durationMs=${relay.audioDurationMs || 0}`)
          if (this.incomingVoiceAutoplayPending && this.relayState === "REVEAL") {
            this.playIncomingVoice(true)
          }
        },
        (message) => {
          if (token !== this.incomingVoiceLoadToken) return
          this.incomingVoiceReady = false
          this.relayUI.setVoicePlaybackState("error")
          console.warn(`[Hey_Main] VOICE_NOTE_LOAD_ERROR ${message}`)
        },
      )
    }).catch((error) => {
      if (token !== this.incomingVoiceLoadToken) return
      this.incomingVoiceReady = false
      this.relayUI.setVoicePlaybackState("error")
      console.warn(`[Hey_Main] VOICE_NOTE_URL_ERROR ${this.errorMessage(error)}`)
    })
  }

  private toggleIncomingVoice(): void {
    if (!this.relay.hasVoiceNote || !this.voiceNoteAudio) return
    if (!this.incomingVoiceReady) {
      this.incomingVoiceAutoplayPending = true
      this.relayUI.setVoicePlaybackState("loading")
      return
    }
    this.voicePlaybackMode = "incoming"
    if (this.voiceNoteAudio.isPlaying()) {
      this.voiceNoteAudio.pause()
      this.relayUI.setVoicePlaybackState("paused", this.voiceNoteAudio.position * 1000)
      console.log(`[Hey_Main] VOICE_NOTE_PAUSED position=${this.voiceNoteAudio.position.toFixed(2)}`)
    } else if (this.voiceNoteAudio.isPaused()) {
      this.voiceNoteAudio.resume()
      console.log(`[Hey_Main] VOICE_NOTE_RESUMED position=${this.voiceNoteAudio.position.toFixed(2)}`)
    } else {
      this.voiceNoteAudio.play(1)
      console.log(`[Hey_Main] VOICE_NOTE_PLAY id=${this.relay.id?.slice(0, 8) || "unknown"}`)
    }
  }

  private playIncomingVoice(autoplay: boolean): void {
    if (!this.relay.hasVoiceNote || !this.voiceNoteAudio) return
    if (!this.incomingVoiceReady) {
      this.incomingVoiceAutoplayPending = true
      this.relayUI.setVoicePlaybackState("loading")
      return
    }
    this.incomingVoiceAutoplayPending = false
    this.voicePlaybackMode = "incoming"
    try {
      this.voiceNoteAudio.play(1)
      console.log(
        `[Hey_Main] VOICE_NOTE_${autoplay ? "AUTOPLAY" : "PLAY"}`
        + ` id=${this.relay.id?.slice(0, 8) || "unknown"}`,
      )
    } catch (error) {
      this.relayUI.setVoicePlaybackState("ready")
      console.warn(`[Hey_Main] VOICE_NOTE_AUTOPLAY_FALLBACK ${this.errorMessage(error)}`)
    }
  }

  private toggleHistoryVoice(entry: Hey_PresenceThreadEntry): void {
    if (!entry.audioPath || !this.voiceNoteAudio) {
      this.threadUI.setVoicePlaybackState(entry.relayId, "error")
      return
    }
    if (this.historyVoiceRelayId === entry.relayId && this.historyVoiceReady) {
      this.voicePlaybackMode = "history"
      if (this.voiceNoteAudio.isPlaying()) {
        this.voiceNoteAudio.pause()
        this.threadUI.setVoicePlaybackState(entry.relayId, "paused", this.voiceNoteAudio.position * 1000)
      } else if (this.voiceNoteAudio.isPaused()) {
        this.voiceNoteAudio.resume()
      } else {
        this.voiceNoteAudio.play(1)
      }
      return
    }

    const token = ++this.incomingVoiceLoadToken
    this.stopIncomingVoiceIfActive()
    this.historyVoiceRelayId = entry.relayId
    this.historyVoiceReady = false
    this.voicePlaybackMode = "history"
    this.threadUI.setVoicePlaybackState(entry.relayId, "loading")
    if (!this.internetModule || !this.remoteMediaModule) {
      this.threadUI.setVoicePlaybackState(entry.relayId, "error")
      return
    }
    this.remoteRelay.getVoicePlaybackUrl(this.requireReceiverCode(), entry.relayId).then((url) => {
      if (token !== this.incomingVoiceLoadToken || !this.remoteMediaModule || !this.internetModule) return
      const resource = this.internetModule.makeResourceFromUrl(url)
      this.remoteMediaModule.loadResourceAsAudioTrackAsset(
        resource,
        (track) => {
          if (token !== this.incomingVoiceLoadToken || !this.voiceNoteAudio) return
          this.voiceNoteAudio.audioTrack = track
          this.voiceNoteAudio.setOnFinish(() => {
            if (this.historyVoiceRelayId === entry.relayId) {
              this.threadUI.setVoicePlaybackState(entry.relayId, "finished")
            }
            console.log(`[Hey_Main] HISTORY_VOICE_FINISHED id=${entry.relayId.slice(0, 8)}`)
          })
          this.historyVoiceReady = true
          this.voicePlaybackMode = "history"
          this.threadUI.setVoicePlaybackState(entry.relayId, "ready")
          this.voiceNoteAudio.play(1)
          console.log(`[Hey_Main] HISTORY_VOICE_PLAY id=${entry.relayId.slice(0, 8)}`)
        },
        (message) => {
          if (token !== this.incomingVoiceLoadToken) return
          this.historyVoiceReady = false
          this.threadUI.setVoicePlaybackState(entry.relayId, "error")
          console.warn(`[Hey_Main] HISTORY_VOICE_LOAD_ERROR ${message}`)
        },
      )
    }).catch((error) => {
      if (token !== this.incomingVoiceLoadToken) return
      this.historyVoiceReady = false
      this.threadUI.setVoicePlaybackState(entry.relayId, "error")
      console.warn(`[Hey_Main] HISTORY_VOICE_URL_ERROR ${this.errorMessage(error)}`)
    })
  }

  private startVoiceReply(): void {
    try {
      if (!this.voiceRecorder) throw new Error("Microphone recording is unavailable")
      this.stopIncomingVoiceIfActive()
      this.pendingVoiceReply = null
      this.pendingVoiceReplyId = null
      this.voiceRecorder.start()
      this.replyComposer?.showRecording(0)
      console.log(`[Hey_Main] VOICE_REPLY_RECORDING_STARTED replyTo=${this.activeRemoteRelayId?.slice(0, 8) || "none"}`)
    } catch (error) {
      this.replyComposer?.showError(this.errorMessage(error))
      console.warn(`[Hey_Main] VOICE_REPLY_RECORDING_ERROR ${this.errorMessage(error)}`)
    }
  }

  private stopVoiceReply(): void {
    if (!this.voiceRecorder?.isRecording()) return
    try {
      this.pendingVoiceReply = this.voiceRecorder.stop()
      this.pendingVoiceReplyId = null
      this.replyComposer?.showVoiceReady(this.pendingVoiceReply.durationMs)
      console.log(`[Hey_Main] VOICE_REPLY_RECORDING_READY durationMs=${this.pendingVoiceReply.durationMs} bytes=${this.pendingVoiceReply.bytes.length}`)
    } catch (error) {
      this.pendingVoiceReply = null
      this.replyComposer?.showError(this.errorMessage(error))
      console.warn(`[Hey_Main] VOICE_REPLY_RECORDING_ERROR ${this.errorMessage(error)}`)
    }
  }

  private cancelReply(): void {
    this.voiceRecorder?.cancel()
    global.textInputSystem.dismissKeyboard()
    this.pendingVoiceReply = null
    this.pendingVoiceReplyId = null
    this.pendingTextReply = ""
    if (this.activeRemoteRelayId) this.replyComposer?.showFor(this.relay)
    else this.replyComposer?.hide()
    console.log("[Hey_Main] REPLY_CANCELLED")
  }

  private stopIncomingVoiceIfActive(): void {
    const audio = this.voiceNoteAudio
    if (!audio || isNull(audio) || !audio.audioTrack || isNull(audio.audioTrack)) return
    if (audio.isPlaying() || audio.isPaused()) audio.stop(false)
  }

  private startTextReply(): void {
    try {
      require("LensStudio:TextInputModule")
      this.stopIncomingVoiceIfActive()
      this.pendingTextReply = ""
      this.replyComposer?.showTextEntry("")
      const options = new TextInputSystem.KeyboardOptions()
      options.enablePreview = true
      options.keyboardType = TextInputSystem.KeyboardType.Text
      options.returnKeyType = TextInputSystem.ReturnKeyType.Send
      options.initialText = ""
      options.initialSelectedRange = vec2.zero()
      options.onTextChanged = (text) => {
        this.pendingTextReply = text.slice(0, 280)
        this.replyComposer?.showTextEntry(this.pendingTextReply)
      }
      options.onReturnKeyPressed = () => {
        const message = this.pendingTextReply.trim()
        global.textInputSystem.dismissKeyboard()
        if (message.length > 0) this.sendTextReply(message)
        else this.replyComposer?.showError("Write something first")
      }
      options.onKeyboardStateChanged = (isOpen) => {
        console.log(`[Hey_Main] TEXT_REPLY_KEYBOARD ${isOpen ? "OPEN" : "CLOSED"}`)
      }
      options.onError = (_error, description) => {
        this.replyComposer?.showError("Message input isn’t available right now")
        console.warn(`[Hey_Main] TEXT_REPLY_KEYBOARD_ERROR ${description}`)
      }
      global.textInputSystem.requestKeyboard(options)
    } catch (error) {
      this.replyComposer?.showError("Message input isn’t available right now")
      console.warn(`[Hey_Main] TEXT_REPLY_KEYBOARD_ERROR ${this.errorMessage(error)}`)
    }
  }

  private async sendEmojiReply(emoji: string): Promise<void> {
    const replyTo = this.activeRemoteRelayId
    if (!replyTo) return
    this.replyComposer?.showSending("Sending your signal…")
    const id = this.pendingEmojiReplyId && this.pendingEmojiReplyValue === emoji
      ? this.pendingEmojiReplyId
      : crypto.randomUUID()
    this.pendingEmojiReplyId = id
    this.pendingEmojiReplyValue = emoji
    try {
      await this.remoteRelay.sendReply({
        id,
        receiverCode: this.requireReceiverCode(),
        replyToMessageId: replyTo,
        contentType: "emoji",
        emoji,
      })
      this.pendingEmojiReplyId = null
      this.pendingEmojiReplyValue = null
      this.appendLocalReplyHistory(id, "emoji", "", emoji)
      this.replyComposer?.showSent()
      this.replyConfirmationEvent.reset(1.15)
      console.log(`[Hey_Main] REPLY_SENT id=${id.slice(0, 8)} type=emoji replyTo=${replyTo.slice(0, 8)}`)
    } catch (error) {
      this.replyComposer?.showError("Couldn’t send. Try again.")
      console.warn(`[Hey_Main] REPLY_SEND_ERROR type=emoji ${this.errorMessage(error)}`)
    }
  }

  private async sendTextReply(message: string): Promise<void> {
    const replyTo = this.activeRemoteRelayId
    if (!replyTo) return
    const id = crypto.randomUUID()
    this.replyComposer?.showSending("Sending…")
    try {
      await this.remoteRelay.sendReply({
        id,
        receiverCode: this.requireReceiverCode(),
        replyToMessageId: replyTo,
        contentType: "text",
        messageText: message,
        emoji: "✨",
      })
      this.pendingTextReply = ""
      this.appendLocalReplyHistory(id, "text", message, "")
      this.replyComposer?.showSent()
      this.replyConfirmationEvent.reset(1.15)
      console.log(`[Hey_Main] REPLY_SENT id=${id.slice(0, 8)} type=text replyTo=${replyTo.slice(0, 8)}`)
    } catch (error) {
      this.replyComposer?.showError("Couldn’t send. Try again.")
      console.warn(`[Hey_Main] REPLY_SEND_ERROR type=text ${this.errorMessage(error)}`)
    }
  }

  private async sendVoiceReply(): Promise<void> {
    const replyTo = this.activeRemoteRelayId
    const voice = this.pendingVoiceReply
    if (!replyTo || !voice) {
      this.replyComposer?.showError("This reply is missing its sender. Try another message.")
      return
    }
    this.replyComposer?.showSending("Uploading your voice…")
    const id = this.pendingVoiceReplyId || crypto.randomUUID()
    this.pendingVoiceReplyId = id
    if (!this.relay.senderId || !this.relay.inviteCode) {
      this.replyComposer?.showError("This reply is missing its sender. Try another message.")
      return
    }
    try {
      await this.remoteRelay.sendVoiceReply({
        id,
        receiverCode: this.requireReceiverCode(),
        replyToMessageId: replyTo,
        bytes: voice.bytes,
        audioDurationMs: voice.durationMs,
      })
      this.pendingVoiceReply = null
      this.pendingVoiceReplyId = null
      this.appendLocalReplyHistory(id, "voice", "", "🎙️", "private", voice.durationMs)
      this.replyComposer?.showSent()
      this.replyConfirmationEvent.reset(1.15)
      console.log(`[Hey_Main] REPLY_SENT id=${id.slice(0, 8)} type=voice replyTo=${replyTo.slice(0, 8)} durationMs=${voice.durationMs}`)
    } catch (error) {
      this.replyComposer?.showVoiceError("Couldn’t send your voice. Try again.")
      console.warn(`[Hey_Main] REPLY_SEND_ERROR type=voice ${this.errorMessage(error)}`)
    }
  }

  private appendLocalReplyHistory(
    id: string,
    contentType: "text" | "emoji" | "voice",
    message: string,
    emoji: string,
    audioPath?: string,
    audioDurationMs?: number,
  ): void {
    if (!this.activePresenceKey) return
    const now = new Date().toISOString()
    this.presenceStore.appendReplyHistory(this.activePresenceKey, {
      relayId: id,
      gestureName: this.relay.gestureName,
      cueEmoji: this.relay.cueEmoji,
      message,
      emoji,
      createdAt: now,
      openedAt: now,
      contentType,
      audioPath,
      audioDurationMs,
      origin: "specs",
    })
    this.presenceVisuals[this.activePresenceKey]?.setHistoryCount(
      this.presenceStore.get(this.activePresenceKey)?.history.length || 0,
    )
  }

  private async markActiveRemoteRelayOpened(): Promise<void> {
    const relayId = this.activeRemoteRelayId
    if (relayId === null || this.remoteOpened || this.remoteOpenInFlight) {
      return
    }
    this.remoteOpenInFlight = true
    this.remoteOpenAttempts += 1
    let succeeded = false
    try {
      succeeded = await this.remoteRelay.markOpened(relayId, this.requireReceiverCode())
      if (!succeeded) {
        throw new Error("open RPC did not return the matching Relay")
      }
      this.remoteOpened = true
      this.presenceStore.markOpened(relayId, new Date().toISOString())
      this.updatePresenceUnreadCounts()
      console.log(
        `[Hey_Main] REMOTE_RELAY_OPENED id=${relayId.slice(0, 8)}`
        + ` attempts=${this.remoteOpenAttempts} unlockCount=${this.unlockCount}`,
      )
      this.tryCompleteActiveRelay()
    } catch (error) {
      console.log(
        `[Hey_Main] REMOTE_OPEN_ERROR id=${relayId.slice(0, 8)}`
        + ` attempt=${this.remoteOpenAttempts} ${this.errorMessage(error)}`,
      )
    } finally {
      this.remoteOpenInFlight = false
    }
    if (!succeeded && this.activeRemoteRelayId === relayId) {
      const retrySeconds = Math.min(
        REMOTE_OPEN_RETRY_SECONDS * Math.max(1, this.remoteOpenAttempts),
        REMOTE_OPEN_RETRY_MAX_SECONDS,
      )
      this.openRetryEvent.reset(retrySeconds)
    }
  }

  private updateRelativeTimeIfNeeded(): void {
    if (this.activeRemoteCreatedAt === null || this.visualElapsed < this.nextRelativeTimeRefreshAt) {
      return
    }
    this.nextRelativeTimeRefreshAt = this.visualElapsed + RELATIVE_TIME_REFRESH_SECONDS
    this.relayUI.updateRelativeTime(formatHey_RelativeTime(this.activeRemoteCreatedAt))
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message
    }
    return String(error)
  }

  private updateGestureMatch(deltaTime: number): void {
    const hands: Array<{hand: TrackedHand; name: "left" | "right"}> = [
      {hand: this.rightHand, name: "right"},
      {hand: this.leftHand, name: "left"},
    ]
    let best: {handName: "left" | "right"; confidence: number; evidence: string} | null = null
    let bestAttempt: {handName: "left" | "right"; confidence: number; evidence: string} | null = null
    for (const entry of hands) {
      const result = this.gestureRecognizer.match(entry.hand, this.relay.gesture)
      if (result.evidence !== "not-tracked"
        && (bestAttempt === null || result.confidence > bestAttempt.confidence)) {
        bestAttempt = {handName: entry.name, confidence: result.confidence, evidence: result.evidence}
      }
      if (result.matched && (best === null || result.confidence > best.confidence)) {
        best = {handName: entry.name, confidence: result.confidence, evidence: result.evidence}
      }
    }

    if (global.deviceInfoSystem.isEditor()
      && bestAttempt
      && this.visualElapsed >= this.nextGestureTelemetryAt) {
      this.nextGestureTelemetryAt = this.visualElapsed + 0.75
      console.log(
        `[Hey_Main] EDITOR_GESTURE_EVIDENCE gesture=${this.relay.gestureName}`
        + ` hand=${bestAttempt.handName} matched=${best !== null}`
        + ` confidence=${bestAttempt.confidence.toFixed(2)} ${bestAttempt.evidence}`,
      )
    }

    if (best) {
      if (this.gestureMatchHandName !== best.handName) {
        this.gestureHoldSeconds = 0
        this.gestureMatchHandName = best.handName
      }
      this.gestureLostSeconds = 0
      this.gestureHoldSeconds += deltaTime
      const progress = this.clamp01(this.gestureHoldSeconds / GESTURE_HOLD_SECONDS)
      this.relayUI.setMatching(progress, true)
      this.updateGestureVisualMatching(progress, true)
      this.gestureTrail?.setProgress(progress)
      if (this.activePresenceKey) this.presenceVisuals[this.activePresenceKey]?.setApproach(progress)
      if (this.relayState !== "GESTURE_INTERACTION") {
        this.transitionTo("GESTURE_INTERACTION", `matched-${best.handName}`)
        console.log(
          `[Hey_Main] MATCHING gesture=${this.relay.gestureName}`
          + ` hand=${best.handName} holdSeconds=${GESTURE_HOLD_SECONDS.toFixed(2)}`,
        )
      }
      if (progress >= 1) {
        this.consumeRelaySuccess(best.handName, "joint-pose-hold", best.confidence)
      }
      return
    }

    this.gestureLostSeconds += deltaTime
    if (this.gestureLostSeconds <= GESTURE_LOST_GRACE_SECONDS) {
      this.relayUI.setMatching(this.gestureHoldSeconds / GESTURE_HOLD_SECONDS, true)
      this.updateGestureVisualMatching(this.gestureHoldSeconds / GESTURE_HOLD_SECONDS, true)
      return
    }

    if (this.relayState === "GESTURE_INTERACTION") {
      console.log(`[Hey_Main] MATCH_LOST gesture=${this.relay.gestureName}`)
    }
    this.transitionTo("NOTIFICATION", "gesture-lost")
    this.gestureHoldSeconds = 0
    this.gestureMatchHandName = null
    this.relayUI.setMatching(0, false)
    this.updateGestureVisualMatching(0, false)
    this.gestureTrail?.setProgress(0)
    if (this.activePresenceKey) this.presenceVisuals[this.activePresenceKey]?.setApproach(0)
  }

  private updateGestureVisualMatching(progress: number, active: boolean): void {
    if (!this.palmCore || !this.palmGlow || !this.coreMaterial || !this.glowMaterial) {
      return
    }
    const amount = active ? this.clamp01(progress) : 0
    const pulse = 0.5 + 0.5 * Math.sin(this.visualElapsed * (2.2 + amount * 6.5))
    const carrierBaseScale = this.gestureCarrierScale(this.relayTypeIndex)
    const coreScale = carrierBaseScale * (1 + amount * (0.035 + 0.035 * pulse))
    const glowScale = 102.2 + amount * (4.5 + 3.5 * pulse)
    this.palmCore.getTransform().setLocalScale(new vec3(coreScale, coreScale, coreScale))
    this.palmGlow.getTransform().setLocalScale(new vec3(glowScale, glowScale, glowScale))
    const selectedVisual = this.gestureVisuals[this.relayTypeIndex]
    if (selectedVisual?.ghostPresentation) {
      const ghostColor = this.lerpColor(
        this.activeGestureColor,
        this.activeGestureHotColor,
        amount * (0.58 + 0.22 * pulse),
      )
      this.coreMaterial.mainPass.baseColor = new vec4(
        ghostColor.x,
        ghostColor.y,
        ghostColor.z,
        this.gestureCarrierCoherence(this.relayTypeIndex)
          + amount * (0.16 + 0.045 * pulse),
      )
      this.glowMaterial.mainPass.baseColor = new vec4(0, 0, 0, 0)
      return
    }
    this.coreMaterial.mainPass.baseColor = this.lerpColor(
      this.activeGestureColor,
      this.activeGestureHotColor,
      amount * (0.7 + 0.3 * pulse),
    )
    this.glowMaterial.mainPass.baseColor = new vec4(
      this.activeGestureHotColor.x,
      this.activeGestureHotColor.y,
      this.activeGestureHotColor.z,
      0.055 + amount * (0.28 + 0.18 * pulse),
    )
  }

  /**
   * Visual-only approach feedback. This observes the same SIK palm centers as the
   * contact detector, but deliberately cannot consume or reveal the Relay.
   */
  private updateProximityFeedback(sample: PalmSample | null, deltaTime: number): void {
    this.ghostMaterialElapsed += deltaTime
    if (sample) {
      this.lastVisualDistance = sample.interactionDistance
      this.lastTrackedAt = this.visualElapsed
    }

    const hasVisualGrace = !sample && this.lastVisualDistance !== null
      && this.visualElapsed - this.lastTrackedAt <= this.trackingVisualGraceSeconds()
    const distance = sample ? sample.interactionDistance : (hasVisualGrace ? this.lastVisualDistance : null)
    const rawProximity = distance === null
      ? 0
      : this.clamp01((FAR_PROXIMITY_CM - distance) / (FAR_PROXIMITY_CM - this.contactRadiusCm))
    const smoothing = 1 - Math.pow(0.002, deltaTime)
    this.proximity += (rawProximity - this.proximity) * smoothing
    this.relayUI.setMatching(this.proximity, sample !== null && this.proximity > 0.08)
    this.gestureTrail?.setHighFiveInteraction(sample !== null, this.proximity)
    if (this.activePresenceKey) this.presenceVisuals[this.activePresenceKey]?.setApproach(this.proximity)

    const pulseSpeed = 1.8 + this.proximity * 6.2
    const pulse = 0.5 + 0.5 * Math.sin(this.visualElapsed * pulseSpeed)
    const coreScale = 1 + 0.008 * pulse + 0.03 * this.proximity * pulse
    const glowScale = 1.022 + 0.035 * this.proximity + 0.028 * pulse * this.proximity

    this.palmCore?.getTransform().setLocalScale(new vec3(100 * coreScale, 100 * coreScale, 100 * coreScale))
    this.palmGlow?.getTransform().setLocalScale(new vec3(100 * glowScale, 100 * glowScale, 100 * glowScale))

    if (this.palmGlow) {
      this.palmGlow.getTransform().setLocalPosition(new vec3(0, 0, 0.12 + 0.18 * this.proximity))
    }

    if (this.coreMaterial) {
      const materialization = this.easeOut(this.clamp01(this.ghostMaterialElapsed / 1.35))
      const handWake = sample !== null ? 0.13 : 0
      const coherence = this.clamp01(
        0.02 + materialization * 0.30 + handWake
        + this.proximity * (0.45 + 0.10 * pulse),
      )
      const colorMix = this.proximity * (0.58 + 0.25 * pulse)
      const ghostColor = this.lerpColor(this.activeGestureColor, this.activeGestureHotColor, colorMix)
      this.coreMaterial.mainPass.baseColor = new vec4(
        ghostColor.x,
        ghostColor.y,
        ghostColor.z,
        coherence,
      )
    }

    // High Five uses a single translucent carrier. Its former opaque/additive
    // duplicate is intentionally kept as an empty transform helper.
    if (this.glowMaterial) this.glowMaterial.mainPass.baseColor = new vec4(0, 0, 0, 0)

    this.updateProximityState(distance, sample)
    if (sample !== null && this.proximity > 0.08 && this.relayState === "NOTIFICATION") {
      this.transitionTo("GESTURE_INTERACTION", "palm-approaching")
    } else if (sample === null && this.relayState === "GESTURE_INTERACTION") {
      this.transitionTo("NOTIFICATION", "palm-lost")
    }
    this.logEditorPalmAlignment(sample)
  }

  private getClosestFlatPalmSample(): PalmSample | null {
    let closest: PalmSample | null = null
    const targetPosition = this.targetAnchor.getTransform().getWorldPosition()
    const hands: Array<{hand: TrackedHand; name: "left" | "right"}> = [
      {hand: this.rightHand, name: "right"},
      {hand: this.leftHand, name: "left"},
    ]

    for (const entry of hands) {
      const hand = entry.hand
      if (!hand || !hand.isTracked() || hand.palmState !== PalmState.Flat) {
        continue
      }
      const palmCenter = hand.getPalmCenter()
      if (palmCenter === null) {
        continue
      }
      const distance = palmCenter.distance(targetPosition)
      const delta = palmCenter.sub(targetPosition)
      const isEditor = global.deviceInfoSystem.isEditor()
      const palmScreen = isEditor
        ? this.worldCamera.worldSpaceToScreenSpace(palmCenter.x, palmCenter.y, palmCenter.z)
        : vec2.zero()
      const targetScreen = isEditor
        ? this.worldCamera.worldSpaceToScreenSpace(targetPosition.x, targetPosition.y, targetPosition.z)
        : vec2.zero()
      const screenDeltaX = palmScreen.x - targetScreen.x
      const screenDeltaY = palmScreen.y - targetScreen.y
      const editorScreenMetric = isEditor
        ? Math.max(
          Math.abs(screenDeltaX) / EDITOR_SCREEN_HALF_WIDTH,
          Math.abs(screenDeltaY) / EDITOR_SCREEN_HALF_HEIGHT,
        )
        : 0
      const editorContactMetric = isEditor
        ? Math.max(editorScreenMetric, Math.abs(delta.z) / EDITOR_STRIKE_MAX_DEPTH_CM)
        : 0
      const interactionDistance = isEditor
        ? editorContactMetric * this.contactRadiusCm
        : distance
      if (closest === null || interactionDistance < closest.interactionDistance) {
        closest = {
          handName: entry.name,
          position: palmCenter,
          distance,
          interactionDistance,
          editorContactMetric,
          editorScreenMetric,
          screenDeltaX,
          screenDeltaY,
          deltaX: delta.x,
          deltaY: delta.y,
          lateralDistance: Math.sqrt(delta.x * delta.x + delta.y * delta.y),
          depthDistance: Math.abs(delta.z),
          motionPosition: new vec3(hand.wrist.position.x, hand.wrist.position.y, hand.wrist.position.z),
        }
      }
    }
    return closest
  }

  private updateProximityState(distance: number | null, sample: PalmSample | null): void {
    let next: ProximityState = "NO_HAND"
    if (distance !== null) {
      const veryCloseThreshold = this.proximityState === "VERY_CLOSE" ? VERY_CLOSE_EXIT_CM : VERY_CLOSE_CM
      if (distance <= veryCloseThreshold) {
        next = "VERY_CLOSE"
      } else if (distance < FAR_PROXIMITY_CM) {
        next = "APPROACH"
      } else {
        next = "FAR"
      }
    }

    if (next === this.proximityState) {
      return
    }
    this.proximityState = next
    const distanceLabel = distance === null ? "none" : distance.toFixed(1)
    const axes = sample
      ? ` dxCm=${sample.deltaX.toFixed(1)} dyCm=${sample.deltaY.toFixed(1)} depthCm=${sample.depthDistance.toFixed(1)}`
        + (global.deviceInfoSystem.isEditor() ? ` overlapMetric=${sample.editorContactMetric.toFixed(2)}` : "")
      : ""
    console.log(`[Hey_Main] PROXIMITY state=${next} distanceCm=${distanceLabel}${axes}`)

  }

  private logEditorPalmAlignment(sample: PalmSample | null): void {
    if (!sample || !global.deviceInfoSystem.isEditor() || this.visualElapsed < this.nextEditorTelemetryAt) {
      return
    }
    this.nextEditorTelemetryAt = this.visualElapsed + 0.75
    console.log(
      `[Hey_Main] EDITOR_PALM_ALIGNMENT hand=${sample.handName}`
      + ` dxCm=${sample.deltaX.toFixed(1)} dyCm=${sample.deltaY.toFixed(1)}`
      + ` depthCm=${sample.depthDistance.toFixed(1)}`
      + ` screenDx=${sample.screenDeltaX.toFixed(3)} screenDy=${sample.screenDeltaY.toFixed(3)}`
      + ` screenMetric=${sample.editorScreenMetric.toFixed(2)}`
      + ` overlapMetric=${sample.editorContactMetric.toFixed(2)}`,
    )
  }

  private tryContact(sample: PalmSample | null, deltaTime: number): boolean {
    if (!sample) {
      if (this.visualElapsed - this.lastTrackedAt > this.trackingVisualGraceSeconds()) {
        this.resetEditorStrike()
      }
      return false
    }

    const isEditor = global.deviceInfoSystem.isEditor()
    if (isEditor) {
      return this.tryEditorForwardStrikeContact(sample, deltaTime)
    }

    const previous = sample.handName === "left" ? this.previousLeftPalm : this.previousRightPalm
    let contactMetric = sample.distance / this.contactRadiusCm
    let detection = "direct"

    if (contactMetric > 1 && previous) {
      const sampleGap = this.visualElapsed - previous.time
      const travel = previous.position.distance(sample.position)
      if (sampleGap <= MAX_SWEPT_SAMPLE_GAP_SECONDS && travel <= MAX_SWEPT_TRAVEL_CM) {
        contactMetric = this.distancePointToSegment(
          this.targetAnchor.getTransform().getWorldPosition(),
          previous.position,
          sample.position,
        ) / this.contactRadiusCm
        detection = "swept"
      }
    }

    const stored: PreviousPalmSample = {position: sample.position, time: this.visualElapsed}
    if (sample.handName === "left") {
      this.previousLeftPalm = stored
    } else {
      this.previousRightPalm = stored
    }

    if (contactMetric > 1) {
      return false
    }

    this.consumeContact(sample.handName, sample.distance, detection, contactMetric)
    return true
  }

  /**
   * Editor webcam depth can jump even when a palm is held still, so overlap alone
   * must never unlock the Relay. A flat palm first aligns and arms, then its stable
   * wrist must make a camera-relative forward strike. Production keeps the direct
   * 8 cm palm-center contract above and never uses this bridge.
   */
  private tryEditorForwardStrikeContact(sample: PalmSample, deltaTime: number): boolean {
    const planarMetric = sample.editorScreenMetric
    const isAligned = planarMetric <= 1 && sample.depthDistance <= EDITOR_STRIKE_MAX_DEPTH_CM
    if (!isAligned) {
      this.resetEditorStrike()
      return false
    }

    if (this.editorStrikeHandName !== sample.handName) {
      this.resetEditorStrike()
      this.editorStrikeHandName = sample.handName
      this.editorStrikeBaselineWrist = sample.motionPosition
      this.editorStrikePreviousWrist = sample.motionPosition
    }

    if (!this.editorStrikeArmed) {
      this.editorStrikeAlignSeconds += deltaTime
      this.editorStrikeBaselineWrist = sample.motionPosition
      this.editorStrikePreviousWrist = sample.motionPosition
      if (this.editorStrikeAlignSeconds < EDITOR_STRIKE_ARM_SECONDS) {
        return false
      }

      this.editorStrikeArmed = true
      this.editorStrikeElapsed = 0
      console.log(
        `[Hey_Main] EDITOR_HIGH_FIVE_ARMED hand=${sample.handName}`
        + ` dxCm=${sample.deltaX.toFixed(1)} dyCm=${sample.deltaY.toFixed(1)}`
        + " action=move-open-palm-forward",
      )
      return false
    }

    this.editorStrikeElapsed += deltaTime
    if (this.editorStrikeElapsed > EDITOR_STRIKE_MAX_SECONDS) {
      this.resetEditorStrike()
      return false
    }

    const cameraForward = this.worldCamera.forward()
    const cameraRight = this.worldCamera.right()
    const cameraUp = this.worldCamera.up()
    const previousWrist = this.editorStrikePreviousWrist!
    const baselineWrist = this.editorStrikeBaselineWrist!
    const frameDelta = sample.motionPosition.sub(previousWrist)
    const forwardStep = -frameDelta.dot(cameraForward)
    this.editorStrikePreviousWrist = sample.motionPosition

    // Accumulate small positive forward steps instead of requiring consecutive
    // perfect depth frames. Webcam depth estimates often wobble between frames;
    // the aligned flat palm still has to make a deliberate forward movement.
    if (
      forwardStep >= EDITOR_STRIKE_MIN_FORWARD_STEP_CM
      && forwardStep <= EDITOR_STRIKE_MAX_FORWARD_STEP_CM
    ) {
      this.editorStrikeForwardFrames += 1
      this.editorStrikeForwardProgressCm += forwardStep
    } else {
      this.editorStrikeForwardProgressCm = Math.max(
        0,
        this.editorStrikeForwardProgressCm + Math.max(forwardStep, -0.35),
      )
    }

    const strikeDelta = sample.motionPosition.sub(baselineWrist)
    let forwardTravel = -strikeDelta.dot(cameraForward)
    if (forwardTravel < 0) {
      // Treat a small wind-up away from the webcam as the new strike start.
      this.editorStrikeBaselineWrist = sample.motionPosition
      forwardTravel = 0
    }

    const lateralTravel = Math.abs(strikeDelta.dot(cameraRight))
    const verticalTravel = Math.abs(strikeDelta.dot(cameraUp))
    const effectiveForwardTravel = Math.max(forwardTravel, this.editorStrikeForwardProgressCm)
    const isForwardDominant = effectiveForwardTravel >= lateralTravel * 0.55
      && effectiveForwardTravel >= verticalTravel * 0.42
    const isRealStrike = effectiveForwardTravel >= EDITOR_STRIKE_MIN_FORWARD_CM
      && this.editorStrikeForwardFrames >= EDITOR_STRIKE_MIN_FORWARD_FRAMES
      && isForwardDominant
    if (!isRealStrike) {
      return false
    }

    const contactMetric = Math.max(planarMetric, sample.depthDistance / EDITOR_STRIKE_MAX_DEPTH_CM)
    console.log(
      `[Hey_Main] EDITOR_HIGH_FIVE_STRIKE hand=${sample.handName}`
      + ` forwardCm=${effectiveForwardTravel.toFixed(1)}`
      + ` lateralCm=${lateralTravel.toFixed(1)}`
      + ` verticalCm=${verticalTravel.toFixed(1)}`,
    )
    this.consumeContact(sample.handName, sample.distance, "editor-webcam-forward-strike", contactMetric)
    return true
  }

  private resetEditorStrike(): void {
    this.editorStrikeHandName = null
    this.editorStrikeAlignSeconds = 0
    this.editorStrikeElapsed = 0
    this.editorStrikeArmed = false
    this.editorStrikeBaselineWrist = null
    this.editorStrikePreviousWrist = null
    this.editorStrikeForwardFrames = 0
    this.editorStrikeForwardProgressCm = 0
  }

  private consumeContact(handName: string, distance: number, detection: string, contactMetric: number): void {
    console.log(
      `[Hey_Main] HIGH_FIVE_CONTACT hand=${handName} distanceCm=${distance.toFixed(2)}`
      + ` detection=${detection} contactMetric=${contactMetric.toFixed(2)}`,
    )
    this.consumeRelaySuccess(handName, detection, this.clamp01(1 - Math.max(contactMetric - 1, 0)))
  }

  private consumeRelaySuccess(handName: string, detection: string, confidence: number): void {
    if (this.contactConsumed) {
      return
    }

    this.contactConsumed = true
    this.transitionTo("SUCCESS", detection)
    this.unlockCount += 1
    this.feedbackElapsed = 0
    this.handFeedbackComplete = false
    this.revealCuePlayed = false
    this.voiceNotePlayed = false
    this.playGestureSuccessAudio()
    this.gestureTrail?.release()
    if (this.activePresenceKey) this.presenceVisuals[this.activePresenceKey]?.celebrate()
    this.relayUI.beginReveal()
    if (this.isEditorVisualOnlyCapture()) {
      // The normal completion state expects an acknowledgement before cleanup.
      // Visual capture supplies that state locally without touching the store or
      // RPC, then diverts completion into a transient capture-only thread view.
      this.remoteOpened = true
      this.openRetryEvent.cancel()
      console.log(
        `[Hey_Main] EDITOR_CAPTURE_ACK_SKIPPED id=${this.activeRemoteRelayId?.slice(0, 8) || "fixture"}`
        + " mode=visual-only supabaseWrite=false",
      )
    } else {
      this.markActiveRemoteRelayOpened()
    }

    console.log(
      `[Hey_Main] GESTURE_SUCCESS gesture=${this.relay.gestureName}`
      + ` hand=${handName} detection=${detection} confidence=${confidence.toFixed(2)}`,
    )
    console.log(
      `[Hey_Main] SUCCESS gesture=${this.relay.gestureName}`
      + ` unlockCount=${this.unlockCount}`,
    )
  }

  private updateFeedback(deltaTime: number): void {
    if (this.feedbackElapsed < 0 || !this.palmVisualWrapper) {
      return
    }

    this.feedbackElapsed += deltaTime
    if (!this.revealCuePlayed && this.feedbackElapsed >= 0.1) {
      this.revealCuePlayed = true
      this.transitionTo("REVEAL", "reveal-cue")
      this.revealAudio?.play(1)
      this.replyComposer?.showFor(this.relay)
      if (this.relay.hasVoiceNote) this.playIncomingVoice(true)
      console.log(
        `[Hey_Main] REVEALED gesture=${this.relay.gestureName}`
        + ` unlockCount=${this.unlockCount} voiceNote=${this.relay.hasVoiceNote}`,
      )
    }
    if (
      !this.memoryFlightStarted
      && this.feedbackElapsed >= MEMORY_FLIGHT_START_SECONDS
      && this.relayUI.isRevealComplete()
      && this.activePresenceKey
      && !this.replyComposer?.isEngaged()
      && !this.voiceNoteAudio?.isPlaying()
    ) {
      const presence = this.presenceVisuals[this.activePresenceKey]
      if (presence) {
        this.memoryFlightStarted = true
        this.replyComposer?.hide()
        this.relayUI.beginMemoryFlight(presence.emissionWorldPosition())
        console.log(
          `[Hey_Main] MEMORY_FLIGHT gesture=${this.relay.gestureName}`
          + ` senderKey=${this.activePresenceKey}`,
        )
      }
    }
    if (
      this.memoryFlightStarted
      && !this.memoryFlightAbsorbed
      && this.relayUI.isMemoryFlightComplete()
    ) {
      this.memoryFlightAbsorbed = true
      if (this.activePresenceKey) {
        const visual = this.presenceVisuals[this.activePresenceKey]
        if (this.isEditorVisualOnlyCapture()) {
          const model = this.presenceStore.get(this.activePresenceKey)
          visual?.setHistoryCount((model?.history.length || 0) + 1)
          visual?.setUnreadCount(Math.max(0, (model?.unread.length || 1) - 1))
        }
        visual?.remember()
      }
      console.log("[Hey_Main] MEMORY_ABSORBED thread=sender-presence")
    }

    let scale = 0
    let recoil = 0
    let tilt = 0
    if (this.feedbackElapsed < 0.08) {
      const t = this.feedbackElapsed / 0.08
      scale = 1 + 0.18 * this.easeOut(t)
      recoil = -0.9 * t
      tilt = -0.055 * t
    } else if (this.feedbackElapsed < 0.2) {
      const t = (this.feedbackElapsed - 0.08) / 0.12
      scale = 1.18 + (0.9 - 1.18) * this.easeOut(t)
      recoil = -0.9 + (-3.2 + 0.9) * this.easeOut(t)
      tilt = -0.055 + 0.16 * Math.sin(Math.PI * t)
    } else if (this.feedbackElapsed < 0.42) {
      const t = (this.feedbackElapsed - 0.2) / 0.22
      scale = 0.9 + 0.12 * Math.sin(Math.PI * t) * (1 - 0.35 * t)
      recoil = -3.2 * (1 - this.easeOut(t))
      tilt = 0.075 * Math.sin(Math.PI * t) * (1 - t)
    } else if (this.feedbackElapsed < 0.72) {
      const t = (this.feedbackElapsed - 0.42) / 0.3
      scale = 0.94 * (1 - this.easeIn(t))
    }

    const wrapperTransform = this.palmVisualWrapper.getTransform()
    wrapperTransform.setLocalPosition(new vec3(0, 0, recoil))
    wrapperTransform.setLocalRotation(quat.fromEulerAngles(tilt, 0, -tilt * 0.6))
    const presentationScale = scale * this.activeGesturePresentationScale
    wrapperTransform.setLocalScale(new vec3(
      presentationScale,
      presentationScale,
      presentationScale,
    ))

    const impactT = this.clamp01(this.feedbackElapsed / 0.34)
    if (this.coreMaterial) {
      const impactColor = this.lerpColor(
        this.activeGestureHotColor,
        this.activeGestureColor,
        impactT,
      )
      const selectedUsesGhostPresentation = this.gestureVisuals[this.relayTypeIndex]?.ghostPresentation === true
      this.coreMaterial.mainPass.baseColor = new vec4(
        impactColor.x,
        impactColor.y,
        impactColor.z,
        selectedUsesGhostPresentation
          ? Math.max(0.01, 1 - this.easeIn(this.clamp01(this.feedbackElapsed / 0.55)))
          : impactColor.w,
      )
    }
    if (this.glowMaterial) {
      const selectedUsesGhostPresentation = this.gestureVisuals[this.relayTypeIndex]?.ghostPresentation === true
      this.glowMaterial.mainPass.baseColor = selectedUsesGhostPresentation
        ? new vec4(0, 0, 0, 0)
        : new vec4(
          this.activeGestureHotColor.x,
          this.activeGestureHotColor.y,
          this.activeGestureHotColor.z,
          0.62 * (1 - impactT),
        )
    }

    if (!this.handFeedbackComplete && this.feedbackElapsed >= 0.72) {
      this.handFeedbackComplete = true
      this.palmVisualWrapper.enabled = false
      console.log("[Hey_Main] HAND_FEEDBACK_COMPLETE")
    }

    this.tryCompleteActiveRelay()
  }

  private tryCompleteActiveRelay(): void {
    if (this.completionStarted
      || this.relayState !== "REVEAL"
      || !this.remoteOpened
      || !this.relayUI.isRevealComplete()
      || !this.memoryFlightStarted
      || !this.relayUI.isMemoryFlightComplete()
      || this.feedbackElapsed < REVEAL_COMPLETE_SECONDS) {
      return
    }
    this.completionStarted = true
    if (this.isEditorVisualOnlyCapture()) {
      this.completeEditorVisualCapture()
    } else {
      this.completeActiveRelay()
    }
  }

  private completeActiveRelay(): void {
    const completedId = this.activeRemoteRelayId
    const completedPresenceKey = this.activePresenceKey
    if (completedId === null) {
      return
    }
    this.transitionTo("COMPLETE", "reveal-finished-and-open-confirmed")
    this.disableAllGestureVisuals()
    this.gestureTrail?.hide()
    this.relayUI.showIdle()
    this.replyComposer?.hide()
    this.voiceRecorder?.cancel()
    this.pendingVoiceReply = null
    this.pendingVoiceReplyId = null
    this.pendingEmojiReplyId = null
    this.pendingEmojiReplyValue = null
    this.pendingTextReply = ""
    this.stopIncomingVoiceIfActive()
    this.incomingVoiceLoadToken += 1
    this.incomingVoiceReady = false
    this.incomingVoiceAutoplayPending = false
    this.voicePlaybackMode = null
    this.replyConfirmationEvent.cancel()
    this.activeRemoteRelayId = null
    this.activeRemoteCreatedAt = null
    this.remoteOpened = false
    this.remoteOpenInFlight = false
    this.remoteOpenAttempts = 0
    this.contactConsumed = false
    this.completionStarted = false
    this.feedbackElapsed = -1
    this.handFeedbackComplete = false
    this.memoryFlightStarted = false
    this.memoryFlightAbsorbed = false
    if (completedPresenceKey) {
      this.presenceVisuals[completedPresenceKey]?.setApproach(0)
      this.presenceVisuals[completedPresenceKey]?.celebrate()
      this.presenceVisuals[completedPresenceKey]?.releaseArrival()
    }
    this.activePresenceKey = null
    this.openRetryEvent.cancel()
    this.transitionTo("WAITING", "ready-for-next-relay")
    if (completedPresenceKey) this.showPresenceThread(completedPresenceKey)
    console.log(`[Hey_Main] RELAY_COMPLETE id=${completedId.slice(0, 8)} nextPollSeconds=${REMOTE_NEXT_RELAY_SECONDS}`)
    this.receivePollEvent.reset(REMOTE_NEXT_RELAY_SECONDS)
  }

  private transitionTo(next: RelayState, reason: string): void {
    if (this.relayState === next) {
      return
    }
    const previous = this.relayState
    this.relayState = next
    console.log(`[Hey_Main] STATE ${previous}->${next} reason=${reason}`)
  }

  private disableAllGestureVisuals(): void {
    for (const visual of this.gestureVisuals) {
      visual.wrapper.enabled = false
    }
  }

  private buildGestureVisuals(): void {
    const prefabs = [waitingPalmPrefab, fingerHeartPrefab, victoryPrefab, thumbsUpPrefab]
    const names = ["WaitingPalm", "FingerHeart", "Victory", "ThumbsUp"]
    for (let index = 0; index < prefabs.length; index++) {
      const wrapper = index === 0
        ? this.palmVisualSlot
        : global.scene.createSceneObject(`Hey_GestureVisual_${names[index]}`)
      if (index !== 0) {
        wrapper.setParent(this.targetAnchor)
        wrapper.getTransform().setLocalPosition(vec3.zero())
      }

      const ghostPresentation = true
      const coreMaterial = ghostPresentation
        ? ghostGestureMaterial.clone()
        : hologramCoreMaterial.clone()
      // Ghost carriers add only light to the room. Normal alpha blending made
      // the translucent mesh read as a dark mannequin silhouette in Preview.
      coreMaterial.mainPass.blendMode = ghostPresentation ? BlendMode.Add : BlendMode.Normal
      coreMaterial.mainPass.depthWrite = !ghostPresentation
      coreMaterial.mainPass.twoSided = true
      coreMaterial.mainPass.baseColor = ghostPresentation
        ? new vec4(HOLOGRAM_YELLOW.x, HOLOGRAM_YELLOW.y, HOLOGRAM_YELLOW.z, 0.01)
        : HOLOGRAM_YELLOW

      const glowMaterial = hologramGlowMaterial.clone()
      glowMaterial.mainPass.blendMode = BlendMode.Add
      glowMaterial.mainPass.depthWrite = false
      glowMaterial.mainPass.twoSided = true
      glowMaterial.mainPass.baseColor = new vec4(1.0, 0.9, 0.46, 0.055)

      const core = prefabs[index].instantiate(wrapper)
      core.name = `Hey_${names[index]}_HologramCoreHand`
      this.applyMaterialRecursive(core, coreMaterial)

      const glow = ghostPresentation
        ? global.scene.createSceneObject(`Hey_${names[index]}_LegacyGlowTransform`)
        : prefabs[index].instantiate(wrapper)
      if (ghostPresentation) {
        glow.setParent(wrapper)
      } else {
        glow.name = `Hey_${names[index]}_HologramGlowHand`
        glow.getTransform().setLocalPosition(new vec3(0, 0, 0.12))
        glow.getTransform().setLocalScale(new vec3(102.2, 102.2, 102.2))
        this.applyMaterialRecursive(glow, glowMaterial)
      }

      wrapper.enabled = false
      this.gestureVisuals.push({wrapper, core, glow, coreMaterial, glowMaterial, ghostPresentation})
    }
    console.log(
      "[Hey_Main] GESTURE_VISUALS_READY family=sender-colored-ghost-light"
      + " highFive=palm-trace fingerHeart=readable-ghost-pose+heart"
      + " peace=readable-ghost-v+tip-glows thumbsUp=readable-ghost-thumb+tip-glow traces=hidden",
    )
  }

  private gestureCarrierScale(_gestureIndex: number): number {
    // All four authored hand assets share approximately the same native height.
    // A unit 100 carrier therefore keeps their notification silhouettes in the
    // same comfortable zone as High Five while preserving pose-specific width.
    return 100
  }

  private gestureCarrierCoherence(gestureIndex: number): number {
    if (gestureIndex === Hey_RelayGesture.FingerHeart) return 0.13
    if (gestureIndex === Hey_RelayGesture.Victory) return 0.17
    if (gestureIndex === Hey_RelayGesture.ThumbsUp) return 0.17
    return 0.01
  }

  private applyMaterialRecursive(object: SceneObject, material: Material): void {
    const visual = object.getComponent("Component.RenderMeshVisual") as RenderMeshVisual | null
    if (visual) {
      visual.clearMaterials()
      visual.addMaterial(material)
    }
    for (let index = 0; index < object.getChildrenCount(); index++) {
      this.applyMaterialRecursive(object.getChild(index), material)
    }
  }

  private clamp01(value: number): number {
    return Math.max(0, Math.min(value, 1))
  }

  private trackingVisualGraceSeconds(): number {
    return global.deviceInfoSystem.isEditor()
      ? EDITOR_TRACKING_VISUAL_GRACE_SECONDS
      : TRACKING_VISUAL_GRACE_SECONDS
  }

  private clamp(value: number, minimum: number, maximum: number): number {
    return Math.max(minimum, Math.min(value, maximum))
  }

  private distancePointToSegment(point: vec3, start: vec3, end: vec3): number {
    const segment = end.sub(start)
    const lengthSquared = segment.dot(segment)
    if (lengthSquared <= 0.0001) {
      return point.distance(start)
    }

    const projection = this.clamp(point.sub(start).dot(segment) / lengthSquared, 0, 1)
    return point.distance(start.add(segment.uniformScale(projection)))
  }

  private easeOut(value: number): number {
    return 1 - Math.pow(1 - this.clamp01(value), 3)
  }

  private easeIn(value: number): number {
    const t = this.clamp01(value)
    return t * t * t
  }

  private lerpColor(from: vec4, to: vec4, value: number): vec4 {
    const t = this.clamp01(value)
    return new vec4(
      from.x + (to.x - from.x) * t,
      from.y + (to.y - from.y) * t,
      from.z + (to.z - from.z) * t,
      from.w + (to.w - from.w) * t,
    )
  }

  private lightenColor(color: vec4, amount: number): vec4 {
    return new vec4(
      color.x + (1 - color.x) * amount,
      color.y + (1 - color.y) * amount,
      color.z + (1 - color.z) * amount,
      1,
    )
  }

  private createLowLatencyAudio(track: AudioTrackAsset, volume: number): AudioComponent {
    return this.createAudio(track, volume, Audio.PlaybackMode.LowLatency)
  }

  private playGestureSuccessAudio(): void {
    if (this.relay.gesture === Hey_RelayGesture.FingerHeart) {
      this.fingerHeartAudio?.play(1)
    } else if (this.relay.gesture === Hey_RelayGesture.Victory) {
      this.peaceAudio?.play(1)
    } else if (this.relay.gesture === Hey_RelayGesture.ThumbsUp) {
      this.thumbsUpAudio?.play(1)
    } else {
      this.impactAudio?.play(1)
    }
  }

  private createAudio(track: AudioTrackAsset, volume: number, playbackMode: Audio.PlaybackMode): AudioComponent {
    const audio = this.sceneObject.createComponent("Component.AudioComponent") as AudioComponent
    audio.audioTrack = track
    audio.volume = volume
    audio.playbackMode = playbackMode
    return audio
  }

  private setColliderDebugAll(object: SceneObject, enabled: boolean): void {
    const collider = object.getComponent("Physics.ColliderComponent") as ColliderComponent | null
    if (collider) {
      collider.debugDrawEnabled = enabled
    }
    const body = object.getComponent("Physics.BodyComponent") as ColliderComponent | null
    if (body) {
      body.debugDrawEnabled = enabled
    }
    for (let index = 0; index < object.getChildrenCount(); index++) {
      this.setColliderDebugAll(object.getChild(index), enabled)
    }
  }
}
