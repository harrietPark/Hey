import {Billboard} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Billboard/Billboard"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {Frame} from "SpectaclesUIKit.lspkg/Scripts/Components/Frame/Frame"
import {
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"

import {Hey_RelayContent} from "./Hey_RelayData"

const FOCAL_DISTANCE_CM = 65
const FONT_SIZE_SCALE = 2.2
const EDITOR_TEXT_SCALE = 1.12
const CREAM = new vec4(0.98, 0.96, 0.9, 1)
const SOFT_YELLOW = new vec4(0.92, 0.87, 0.5, 1)
const MUTED_CREAM = new vec4(0.86, 0.84, 0.78, 1)
const CHARCOAL = new vec4(0.08, 0.075, 0.065, 0.78)
const REVEAL_CARD_POSITION = new vec3(0, -1.8, 1.4)

type TextRole = "Headline1" | "Subheadline" | "Body" | "Caption" | "Emoji" | "Cue"

const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Headline1: {size: 60, weight: 640},
  Subheadline: {size: 43, weight: 620},
  Body: {size: 28, weight: 540},
  Caption: {size: 25, weight: 520},
  Emoji: {size: 104, weight: 680},
  Cue: {size: 270, weight: 700},
}

type BurstParticle = {
  object: SceneObject
  text: Text
  direction: vec3
  distance: number
  size: number
  color: vec4
}

type MemorySpark = {
  object: SceneObject
  text: Text
  delay: number
}

type RelayAction = {
  root: SceneObject
  text: Text
}

type OnboardingPanelState = "loading" | "name-entry" | "name-confirm" | "invite" | "error"

function applyTextRole(text: Text, role: TextRole): void {
  const previewScale = global.deviceInfoSystem.isEditor() ? EDITOR_TEXT_SCALE : 1
  text.size = TYPE_SCALE[role].size * FONT_SIZE_SCALE * (FOCAL_DISTANCE_CM / 110) * previewScale
  ;(text as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
}

/** Shared spatial UI for every Relay gesture. */
@component
export class Hey_RelayUI extends BaseScriptComponent {
  private onboardingRoot!: SceneObject
  private onboardingFrame!: Frame
  private onboardingExpandedRoot!: SceneObject
  private onboardingNameEntryRoot!: SceneObject
  private onboardingNameConfirmRoot!: SceneObject
  private onboardingCollapseAction!: RelayAction
  private onboardingCollapsedAction!: RelayAction
  private onboardingCodeText!: Text
  private onboardingBodyText!: Text
  private onboardingAction!: RelayAction
  private onboardingNamePromptText!: Text
  private onboardingConfirmedNameText!: Text
  private onboardingConfirmationStatusText!: Text
  private onboardingNameEntryAction!: RelayAction
  private onboardingNameConfirmAction!: RelayAction
  private onboardingNameRetryAction!: RelayAction
  private onboardingCallback: (() => void) | null = null
  private onboardingNameEntryCallback: (() => void) | null = null
  private onboardingNameConfirmCallback: (() => void) | null = null
  private onboardingNameRetryCallback: (() => void) | null = null
  private onboardingFrameReady = false
  private onboardingExpanded = true
  private onboardingPanelState: OnboardingPanelState = "loading"
  private onboardingCode = "••••••"
  private onboardingBody = "Getting your invite ready…"
  private onboardingActionLabel = "Continue"
  private onboardingActionEnabled = false
  private onboardingNamePrompt = "Enter your name to continue."
  private onboardingConfirmedName = ""
  private onboardingConfirmationStatus = "Looks good?"
  private onboardingConfirmationActionsEnabled = true
  private waitingRoot!: SceneObject
  private revealRoot!: SceneObject
  private burstRoot!: SceneObject
  private senderText!: Text
  private timeText!: Text
  private messageText!: Text
  private emojiText!: Text
  private voiceText!: Text
  private voiceRoot!: SceneObject
  private voiceAction: (() => void) | null = null
  private voiceDurationMs = 0
  private burstParticles: BurstParticle[] = []
  private memoryTrailRoot!: SceneObject
  private memorySparks: MemorySpark[] = []
  private revealAnimating = false
  private revealElapsed = 0
  private revealStarted = false
  private burstLogged = false
  private matchProgress = 0
  private memoryFlightActive = false
  private memoryFlightComplete = false
  private memoryFlightElapsed = 0
  private memoryFlightStart = vec3.zero()
  private memoryFlightControl = vec3.zero()
  private memoryFlightEnd = vec3.zero()
  private accentColor = SOFT_YELLOW
  private editorPreviewScale = 1
  private editorPreviewDepthOffsetCm = 0

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    this.sceneObject.createComponent(Billboard.getTypeName())
    this.buildOnboardingCard()
    this.buildWaitingCard()
    this.buildRevealCard()
    this.buildEmojiBurst()
    this.buildMemoryTrail()
    this.showIdle()
    this.createEvent("UpdateEvent").bind(() => this.updateVisuals())
    console.log("[Hey_RelayUI] VISUAL_STYLE_READY style=companion-cream-yellow layout=quiet-spatial-notification")
  }

  public setOnboardingAction(callback: (() => void) | null): void {
    this.onboardingCallback = callback
  }

  public setOnboardingNameEntryAction(callback: (() => void) | null): void {
    this.onboardingNameEntryCallback = callback
  }

  public setOnboardingNameConfirmActions(
    confirmCallback: (() => void) | null,
    retryCallback: (() => void) | null,
  ): void {
    this.onboardingNameConfirmCallback = confirmCallback
    this.onboardingNameRetryCallback = retryCallback
  }

  public showDeviceSetupLoading(): void {
    this.onboardingPanelState = "loading"
    this.onboardingCode = "••••••"
    this.onboardingBody = "Getting your invite ready…"
    this.onboardingActionLabel = "Continue"
    this.onboardingActionEnabled = false
    this.onboardingExpanded = true
    this.onboardingRoot.enabled = true
    this.applyOnboardingState()
  }

  public showOnboarding(invitationCode: string): void {
    this.onboardingPanelState = "invite"
    this.onboardingCode = invitationCode
    this.onboardingBody = "Share this code with a friend\nso they can send you a gesture."
    this.onboardingActionLabel = "Continue"
    this.onboardingActionEnabled = true
    this.onboardingExpanded = true
    this.onboardingRoot.enabled = true
    this.applyOnboardingState()
  }

  public showOnboardingError(): void {
    this.onboardingPanelState = "error"
    this.onboardingCode = "Not ready"
    this.onboardingBody = "We couldn’t create your invite.\nCheck your connection and try again."
    this.onboardingActionLabel = "Try again"
    this.onboardingActionEnabled = true
    this.onboardingExpanded = true
    this.onboardingRoot.enabled = true
    this.applyOnboardingState()
  }

  public showNameEntry(message: string = "Enter your name to continue."): void {
    this.onboardingPanelState = "name-entry"
    this.onboardingNamePrompt = message
    this.onboardingExpanded = true
    this.onboardingRoot.enabled = true
    this.applyOnboardingState()
  }

  public showNameConfirmation(
    displayName: string,
    status: string = "Looks good?",
    actionsEnabled: boolean = true,
  ): void {
    this.onboardingPanelState = "name-confirm"
    this.onboardingConfirmedName = displayName
    this.onboardingConfirmationStatus = status
    this.onboardingConfirmationActionsEnabled = actionsEnabled
    this.onboardingExpanded = true
    this.onboardingRoot.enabled = true
    this.applyOnboardingState()
  }

  public collapseOnboarding(): void {
    if (this.onboardingPanelState !== "invite") return
    this.onboardingExpanded = false
    this.applyOnboardingState()
  }

  public expandOnboarding(): void {
    this.onboardingExpanded = true
    this.applyOnboardingState()
  }

  public placeOnboardingAt(worldPosition: vec3): void {
    this.onboardingRoot.getTransform().setWorldPosition(worldPosition)
  }

  public showIdle(): void {
    this.waitingRoot.enabled = false
    this.revealRoot.enabled = false
    this.revealRoot.getTransform().setLocalPosition(vec3.zero())
    this.revealRoot.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
    this.setWaitingScale(1)
    this.revealAnimating = false
    this.revealElapsed = 0
    this.revealStarted = false
    this.burstLogged = false
    this.matchProgress = 0
    this.memoryFlightActive = false
    this.memoryFlightComplete = false
    this.memoryFlightElapsed = 0
    this.memoryTrailRoot.enabled = false
    this.resetBurst(false)
  }

  public showNotification(relay: Hey_RelayContent): void {
    // The Presence already carries the person's name. Keep only the event copy
    // beside the gesture so identity remains anchored in the aura.
    this.senderText.text = `sent you a ${relay.gestureName}`
    this.updateRelativeTime(relay.receivedTime)
    this.messageText.text = relay.message
    this.messageText.getSceneObject().enabled = relay.message.trim().length > 0
    this.emojiText.text = relay.emoji
    this.voiceDurationMs = relay.audioDurationMs || 0
    this.voiceText.text = relay.hasVoiceNote
      ? `🎙  Voice note · ${this.formatDuration(this.voiceDurationMs)}     ▶`
      : ""
    this.voiceRoot.enabled = relay.hasVoiceNote
    this.configureBurst(relay.emoji)
    this.waitingRoot.enabled = true
    this.setWaitingScale(1)
    this.revealRoot.enabled = false
    this.revealRoot.getTransform().setLocalPosition(vec3.zero())
    this.revealRoot.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
    this.matchProgress = 0
    this.revealAnimating = false
    this.revealElapsed = 0
    this.revealStarted = false
    this.burstLogged = false
    this.memoryFlightActive = false
    this.memoryFlightComplete = false
    this.memoryFlightElapsed = 0
    this.memoryTrailRoot.enabled = false
    this.resetBurst(false)
  }

  public updateRelativeTime(relativeTime: string): void {
    this.timeText.text = relativeTime
  }

  public setAccentColor(color: vec4): void {
    this.accentColor = color
    this.timeText.textFill.color = color
    this.emojiText.textFill.color = color
    this.voiceText.textFill.color = color
    for (const particle of this.burstParticles) {
      particle.color = new vec4(color.x, color.y, color.z, particle.color.w)
    }
    for (const spark of this.memorySparks) {
      spark.text.textFill.color = new vec4(color.x, color.y, color.z, 0.72)
    }
  }

  public placeAt(worldPosition: vec3): void {
    this.sceneObject.getTransform().setWorldPosition(worldPosition)
  }

  /**
   * Editor webcam tuning only. Scaling the persistent card also enlarges every
   * UIKit interaction target. Negative local Z moves the card farther away;
   * positive local Z brings it closer without moving the gesture target.
   */
  public setEditorPreviewTuning(scale: number, depthOffsetCm: number): void {
    this.editorPreviewScale = global.deviceInfoSystem.isEditor()
      ? Math.max(0.2, Math.min(1.8, scale))
      : 1
    this.editorPreviewDepthOffsetCm = global.deviceInfoSystem.isEditor()
      ? Math.max(-18, Math.min(18, depthOffsetCm))
      : 0
    if (!this.revealAnimating && !this.memoryFlightActive) {
      this.setWaitingScale(1)
      if (this.revealRoot.enabled) {
        this.revealRoot.getTransform().setLocalPosition(this.revealCardPosition())
        this.setRevealScale(1)
      }
    }
  }

  public hostObject(): SceneObject { return this.sceneObject }

  /** Reply states live inside the reveal card so the focal point never moves. */
  public replyHostObject(): SceneObject { return this.revealRoot }

  public setVoiceAction(callback: (() => void) | null): void {
    this.voiceAction = callback
  }

  public setVoicePlaybackState(
    state: "loading" | "ready" | "playing" | "paused" | "finished" | "error",
    positionMs: number = 0,
  ): void {
    if (state === "error") {
      this.voiceText.text = "Voice note unavailable"
      return
    }
    if (state === "loading") {
      this.voiceText.text = "Loading voice note…"
      return
    }
    if (state === "finished") {
      this.voiceText.text = `↻  Replay · ${this.formatDuration(this.voiceDurationMs)}`
      return
    }
    if (state === "ready") {
      this.voiceText.text = `🎙  Voice note · ${this.formatDuration(this.voiceDurationMs)}     ▶`
      return
    }
    const label = state === "playing" ? "🎙  Playing" : "▶  Resume"
    this.voiceText.text = `${label} · ${this.formatDuration(positionMs)} / ${this.formatDuration(this.voiceDurationMs)}`
  }

  public setMatching(progress: number, active: boolean): void {
    if (this.revealStarted) {
      return
    }
    this.matchProgress += (Math.max(0, Math.min(progress, 1)) - this.matchProgress) * 0.34
    const pulse = active ? 1 + this.matchProgress * 0.012 : 1
    this.setWaitingScale(pulse)
  }

  public beginReveal(): void {
    if (this.revealStarted) {
      return
    }
    this.revealStarted = true
    this.revealRoot.enabled = true
    this.revealAnimating = true
    this.revealElapsed = 0
    this.burstLogged = false
    this.revealRoot.getTransform().setLocalPosition(vec3.zero())
    this.revealRoot.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
    this.resetBurst(true)
  }

  public isRevealComplete(): boolean {
    return this.revealStarted && !this.revealAnimating
  }

  public beginMemoryFlight(destinationWorld: vec3): void {
    if (!this.isRevealComplete() || this.memoryFlightActive || this.memoryFlightComplete) return
    const transform = this.sceneObject.getTransform()
    this.memoryFlightStart = this.revealRoot.getTransform().getLocalPosition()
    this.memoryFlightEnd = transform.getInvertedWorldTransform().multiplyPoint(destinationWorld)
    this.memoryFlightControl = this.memoryFlightStart.add(this.memoryFlightEnd)
      .uniformScale(0.5)
      .add(new vec3(0, 17, 3))
    this.memoryFlightElapsed = 0
    this.memoryFlightActive = true
    this.memoryTrailRoot.enabled = true
    for (const spark of this.memorySparks) {
      spark.object.enabled = true
      spark.object.getTransform().setLocalPosition(this.memoryFlightStart)
      spark.object.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
    }
    console.log(
      "[Hey_RelayUI] MEMORY_FLIGHT_STARTED"
      + ` destinationLocal=${this.memoryFlightEnd.x.toFixed(1)},${this.memoryFlightEnd.y.toFixed(1)},${this.memoryFlightEnd.z.toFixed(1)}`,
    )
  }

  public isMemoryFlightComplete(): boolean {
    return this.memoryFlightComplete
  }

  private buildWaitingCard(): void {
    this.waitingRoot = global.scene.createSceneObject("Hey_ContextLabel")
    this.waitingRoot.setParent(this.sceneObject)
    this.waitingRoot.getTransform().setLocalPosition(new vec3(0, 9.6, 0.8))
    const content = this.makeColumn("Hey_ContextContent", this.waitingRoot, new vec3(0, 0, 0.3), 29, 5.7, 0.15)
    this.senderText = this.addText(content, "Hey_ContextText", "", "Body", 29, 3.1, CREAM)
    this.timeText = this.addText(content, "Hey_ContextTime", "", "Caption", 29, 2.1, MUTED_CREAM)
  }

  private buildOnboardingCard(): void {
    this.onboardingRoot = global.scene.createSceneObject("HighFive_Onboarding")
    this.onboardingRoot.createComponent("Component.Canvas")
    this.onboardingFrame = this.onboardingRoot.createComponent(Frame.getTypeName()) as Frame
    this.onboardingFrame.autoShowHide = false
    this.onboardingFrame.autoScaleContent = false
    this.onboardingFrame.allowScaling = false
    this.onboardingFrame.allowTranslation = true
    this.onboardingFrame.onInitialized.add(() => {
      this.onboardingFrame.margin = 1
      this.onboardingFrame.innerSize = new vec2(34, 28.5)
      this.onboardingFrame.syncScaleBaseline()
      this.buildOnboardingContent(this.onboardingFrame.content)
      this.onboardingFrameReady = true
      this.applyOnboardingState()
      console.log("[Hey_RelayUI] ONBOARDING_MOVABLE_READY interaction=frame-grab")
    })
  }

  private buildOnboardingContent(parent: SceneObject): void {
    this.onboardingExpandedRoot = global.scene.createSceneObject("HighFive_OnboardingExpanded")
    this.onboardingExpandedRoot.setParent(parent)
    this.makeStandaloneText(
      this.onboardingExpandedRoot, "HighFive_OnboardingTitle", "Welcome to Hey 👋",
      new vec3(0, 10.4, 0.9), new vec2(32, 5), 80, CREAM,
    )
    this.makeStandaloneText(
      this.onboardingExpandedRoot, "HighFive_OnboardingCodeLabel", "Your invite code",
      new vec3(0, 5.7, 0.9), new vec2(32, 3), 44, MUTED_CREAM,
    )
    this.onboardingCodeText = this.makeStandaloneText(
      this.onboardingExpandedRoot, "HighFive_OnboardingCode", "••••••",
      new vec3(0, 1.5, 0.9), new vec2(32, 4.8), 96, SOFT_YELLOW,
    )
    this.onboardingBodyText = this.makeStandaloneText(
      this.onboardingExpandedRoot, "HighFive_OnboardingBody", "Getting your invite ready…",
      new vec3(0, -3.8, 0.9), new vec2(32, 6), 44, MUTED_CREAM,
    )
    this.onboardingAction = this.makeAction(
      this.onboardingExpandedRoot, "HighFive_OnboardingContinue", "Continue",
      new vec3(0, -10.1, 1), new vec2(11, 4.3),
      () => this.onboardingCallback?.(), "Primary",
    )
    this.onboardingCollapseAction = this.makeAction(
      this.onboardingExpandedRoot, "HighFive_OnboardingCollapse", "−",
      new vec3(13.5, 10.4, 1.05), new vec2(4.2, 4.2),
      () => this.collapseOnboarding(), "Ghost",
    )
    this.onboardingCollapsedAction = this.makeAction(
      parent, "HighFive_OnboardingExpand", "Invite",
      new vec3(0, 0, 1), new vec2(3.0, 1.35),
      () => this.expandOnboarding(), "Ghost", 20,
    )
    // UIKit keeps a minimum capsule height internally. Scale this compact-only
    // control so its visible width and height both become genuinely smaller.
    this.onboardingCollapsedAction.root.getTransform().setLocalScale(new vec3(0.68, 0.68, 0.68))
    // The movable Frame already supplies the compact rectangular plate. Keep
    // the nested Button as the interaction target only so a second capsule is
    // not rendered on top of the rectangle.
    const collapsedButtonMesh = this.onboardingCollapsedAction.root.getComponent(
      "Component.RenderMeshVisual",
    ) as RenderMeshVisual | null
    if (collapsedButtonMesh) collapsedButtonMesh.enabled = false

    this.onboardingNameEntryRoot = global.scene.createSceneObject("HighFive_OnboardingNameEntry")
    this.onboardingNameEntryRoot.setParent(parent)
    this.makeStandaloneText(
      this.onboardingNameEntryRoot, "HighFive_OnboardingNameWelcome", "Welcome to Hey 👋",
      new vec3(0, 7.2, 0.9), new vec2(32, 5), 80, CREAM,
    )
    this.makeStandaloneText(
      this.onboardingNameEntryRoot, "HighFive_OnboardingNameQuestion", "What should we call you?",
      new vec3(0, 1.5, 0.9), new vec2(32, 4.4), 58, CREAM,
    )
    this.onboardingNamePromptText = this.makeStandaloneText(
      this.onboardingNameEntryRoot, "HighFive_OnboardingNamePrompt", "Enter your name to continue.",
      new vec3(0, -2.5, 0.9), new vec2(30, 3), 36, MUTED_CREAM,
    )
    this.onboardingNameEntryAction = this.makeAction(
      this.onboardingNameEntryRoot, "HighFive_OnboardingEnterName", "Enter name",
      new vec3(0, -7.2, 1), new vec2(13, 4.3),
      () => this.onboardingNameEntryCallback?.(), "Primary",
    )

    this.onboardingNameConfirmRoot = global.scene.createSceneObject("HighFive_OnboardingNameConfirm")
    this.onboardingNameConfirmRoot.setParent(parent)
    this.onboardingConfirmedNameText = this.makeStandaloneText(
      this.onboardingNameConfirmRoot, "HighFive_OnboardingConfirmedName", "",
      new vec3(0, 5.3, 0.9), new vec2(31, 5.2), 86, CREAM,
    )
    this.onboardingConfirmationStatusText = this.makeStandaloneText(
      this.onboardingNameConfirmRoot, "HighFive_OnboardingNameStatus", "Looks good?",
      new vec3(0, 0.8, 0.9), new vec2(31, 3.2), 44, MUTED_CREAM,
    )
    this.onboardingNameConfirmAction = this.makeAction(
      this.onboardingNameConfirmRoot, "HighFive_OnboardingNameYes", "Yes",
      new vec3(-6.2, -5.3, 1), new vec2(9.5, 4.3),
      () => this.onboardingNameConfirmCallback?.(), "Primary",
    )
    this.onboardingNameRetryAction = this.makeAction(
      this.onboardingNameConfirmRoot, "HighFive_OnboardingNameRetry", "Try again",
      new vec3(6.2, -5.3, 1), new vec2(10.8, 4.3),
      () => this.onboardingNameRetryCallback?.(), "Ghost",
    )
  }

  private applyOnboardingState(): void {
    if (!this.onboardingFrameReady) return
    this.onboardingCodeText.text = this.onboardingCode
    this.onboardingBodyText.text = this.onboardingBody
    this.onboardingAction.text.text = this.onboardingActionLabel
    this.onboardingAction.root.enabled = this.onboardingActionEnabled
    this.onboardingNamePromptText.text = this.onboardingNamePrompt
    this.onboardingConfirmedNameText.text = this.onboardingConfirmedName
    this.onboardingConfirmationStatusText.text = this.onboardingConfirmationStatus
    this.onboardingNameConfirmAction.root.enabled = this.onboardingConfirmationActionsEnabled
    this.onboardingNameRetryAction.root.enabled = this.onboardingConfirmationActionsEnabled
    const invitePanelVisible = this.onboardingPanelState === "loading"
      || this.onboardingPanelState === "invite"
      || this.onboardingPanelState === "error"
    this.onboardingExpandedRoot.enabled = invitePanelVisible && this.onboardingExpanded
    this.onboardingCollapseAction.root.enabled = this.onboardingPanelState === "invite"
      && this.onboardingExpanded
    this.onboardingNameEntryRoot.enabled = this.onboardingPanelState === "name-entry"
    this.onboardingNameConfirmRoot.enabled = this.onboardingPanelState === "name-confirm"
    this.onboardingCollapsedAction.root.enabled = this.onboardingPanelState === "invite"
      && !this.onboardingExpanded
    this.onboardingFrame.margin = this.onboardingExpanded ? 1 : 0.2
    this.onboardingFrame.cornerRadius = this.onboardingExpanded ? 3.2 : 0.25
    if (this.onboardingPanelState === "name-entry") {
      this.onboardingFrame.innerSize = new vec2(34, 22)
    } else if (this.onboardingPanelState === "name-confirm") {
      this.onboardingFrame.innerSize = new vec2(34, 19)
    } else {
      this.onboardingFrame.innerSize = this.onboardingExpanded
        ? new vec2(34, 28.5)
        : new vec2(3, 1.15)
    }
    this.onboardingFrame.syncScaleBaseline()
    console.log(
      `[Hey_RelayUI] ONBOARDING_${this.onboardingExpanded ? "EXPANDED" : "COLLAPSED"}`
      + ` state=${this.onboardingPanelState}`,
    )
  }

  private buildRevealCard(): void {
    this.revealRoot = global.scene.createSceneObject("Hey_RevealCard")
    this.revealRoot.setParent(this.sceneObject)
    // One persistent Specs-native interaction zone. The BackPlate is created
    // first so hierarchy sorting paints every content/control child above it.
    const plate = this.revealRoot.createComponent(BackPlate.getTypeName()) as BackPlate
    // Webcam imagery is visually busy, so Preview gets the higher-contrast
    // plate treatment. Production Specs retains the quieter dark glass style.
    plate.style = global.deviceInfoSystem.isEditor() ? "default" : "dark"
    plate.size = new vec2(46, 24)
    plate.interactionPlanePadding = new vec2(1.2, 1.2)

    const content = this.makeColumn(
      "Hey_RevealContent",
      this.revealRoot,
      new vec3(0, 3.5, 0.8),
      42,
      12.4,
      0.65,
    )
    this.emojiText = this.addText(content, "Hey_EmojiText", "", "Emoji", 18, 4.6, SOFT_YELLOW)
    this.messageText = this.addText(content, "Hey_MessageText", "", "Headline1", 42, 4.5, CREAM)
    this.voiceText = this.addText(content, "Hey_VoiceText", "", "Body", 38, 3.3, SOFT_YELLOW)
    this.voiceRoot = this.voiceText.getSceneObject()
    const collider = this.voiceRoot.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(35, 3.2, 1.2)
    collider.shape = shape
    collider.debugDrawEnabled = false
    const interactable = this.voiceRoot.createComponent(Interactable.getTypeName()) as Interactable
    interactable.targetingMode = 3
    interactable.onTriggerStart.add(() => this.voiceAction?.())
  }

  private updateVisuals(): void {
    if (this.revealAnimating) this.updateRevealPop()
    if (this.memoryFlightActive) this.updateMemoryFlight()
  }

  private updateRevealPop(): void {
    if (!this.revealAnimating) {
      return
    }
    this.revealElapsed += getDeltaTime()
    const notificationT = this.clamp01(this.revealElapsed / 0.18)
    const notificationScale = Math.max(0.01, 1 - this.easeIn(notificationT))
    this.setWaitingScale(notificationScale)
    if (notificationT >= 1) {
      this.waitingRoot.enabled = false
    }
    const burstT = Math.min(this.revealElapsed / 0.9, 1)
    this.updateBurst(burstT)
    const revealT = this.clamp01((this.revealElapsed - 0.1) / 0.72)
    const eased = 1 - Math.pow(1 - revealT, 3)
    const overshoot = 1 + 0.065 * Math.sin(Math.PI * revealT) * (1 - revealT)
    const scale = Math.max(0.01, eased * overshoot)
    this.revealRoot.getTransform().setLocalPosition(this.revealCardPosition().uniformScale(eased))
    this.setRevealScale(scale)
    if (burstT >= 1 && !this.burstLogged) {
      this.burstLogged = true
      console.log(`[Hey_RelayUI] EMOJI_BURST_COMPLETE particles=${this.burstParticles.length}`)
    }
    if (revealT >= 1 && burstT >= 1) {
      this.revealAnimating = false
      this.revealRoot.getTransform().setLocalPosition(this.revealCardPosition())
      this.setRevealScale(1)
      console.log("[Hey_RelayUI] REVEAL_POP_COMPLETE origin=gesture-point")
    }
  }

  private updateMemoryFlight(): void {
    this.memoryFlightElapsed += getDeltaTime()
    // Slow enough to read as a memory travelling through the room, while still
    // short enough that the queue resumes promptly after acknowledgement.
    const t = this.clamp01(this.memoryFlightElapsed / 2.1)
    const eased = t * t * (3 - 2 * t)
    const position = this.quadraticBezier(
      this.memoryFlightStart,
      this.memoryFlightControl,
      this.memoryFlightEnd,
      eased,
    )
    this.revealRoot.getTransform().setLocalPosition(position)
    const readableToMemory = 1 - 0.88 * this.easeIn(this.clamp01((t - 0.06) / 0.94))
    const pulse = 1 + 0.05 * Math.sin(Math.PI * t)
    const scale = Math.max(0.08, readableToMemory * pulse)
    this.setRevealScale(scale)

    for (let index = 0; index < this.memorySparks.length; index++) {
      const spark = this.memorySparks[index]
      const sparkT = this.clamp01(t - spark.delay)
      const sparkPosition = this.quadraticBezier(
        this.memoryFlightStart,
        this.memoryFlightControl,
        this.memoryFlightEnd,
        Math.max(0, sparkT - 0.055),
      )
      spark.object.getTransform().setLocalPosition(sparkPosition)
      const visibility = Math.sin(Math.PI * this.clamp01(sparkT * 1.35))
      const sparkScale = Math.max(0.01, visibility * (0.22 + index * 0.035))
      spark.object.getTransform().setLocalScale(new vec3(sparkScale, sparkScale, sparkScale))
      spark.text.textFill.color = new vec4(
        this.accentColor.x,
        this.accentColor.y,
        this.accentColor.z,
        0.72 * visibility,
      )
    }

    if (t >= 1) {
      this.memoryFlightActive = false
      this.memoryFlightComplete = true
      this.revealRoot.enabled = false
      this.memoryTrailRoot.enabled = false
      console.log("[Hey_RelayUI] MEMORY_FLIGHT_COMPLETE absorbedBy=presence")
    }
  }

  private buildMemoryTrail(): void {
    this.memoryTrailRoot = global.scene.createSceneObject("Hey_MemoryFlightTrail")
    this.memoryTrailRoot.setParent(this.sceneObject)
    const symbols = ["✦", "·", "✧", "·"]
    for (let index = 0; index < symbols.length; index++) {
      const object = global.scene.createSceneObject(`Hey_MemorySpark_${index + 1}`)
      object.setParent(this.memoryTrailRoot)
      const text = object.createComponent("Component.Text") as Text
      text.text = symbols[index]
      text.size = index % 2 === 0 ? 56 : 44
      text.depthTest = true
      text.horizontalAlignment = HorizontalAlignment.Center
      text.verticalAlignment = VerticalAlignment.Center
      text.layoutRect = Rect.create(-2, 2, -2, 2)
      text.textFill.color = new vec4(
        this.accentColor.x,
        this.accentColor.y,
        this.accentColor.z,
        0.72,
      )
      this.memorySparks.push({object, text, delay: 0.025 + index * 0.035})
    }
    this.memoryTrailRoot.enabled = false
  }

  private quadraticBezier(start: vec3, control: vec3, end: vec3, t: number): vec3 {
    const inverse = 1 - t
    return start.uniformScale(inverse * inverse)
      .add(control.uniformScale(2 * inverse * t))
      .add(end.uniformScale(t * t))
  }

  private makeColumn(name: string, parent: SceneObject, position: vec3, width: number, height: number, gap: number): SceneObject {
    const root = global.scene.createSceneObject(name)
    root.setParent(parent)
    root.getTransform().setLocalPosition(position)
    const layout = root.createComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.autoDiscoverItemsOnStart = false
    layout.width = width
    layout.height = height
    layout.direction = FlexDirection.Column
    layout.justifyContent = FlexJustify.Center
    layout.alignItems = FlexAlign.Stretch
    layout.rowGap = gap
    return root
  }

  private addText(parent: SceneObject, name: string, value: string, role: TextRole,
    width: number, height: number, color: vec4): Text {
    const object = global.scene.createSceneObject(name)
    object.setParent(parent)
    const text = this.makeText(object, `${name}_Component`, value, role, width, height, color)
    const item = object.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = height
    item.alignSelf = FlexAlignSelf.Stretch
    const layout = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.addItems([item])
    return text
  }

  private makeText(parent: SceneObject, name: string, value: string, role: TextRole,
    width: number, height: number, color: vec4): Text {
    const text = parent.createComponent("Component.Text") as Text
    text.text = value
    text.depthTest = true
    text.textFill.color = color
    text.outlineSettings.enabled = true
    text.outlineSettings.fill.color = CHARCOAL
    text.outlineSettings.size = 0.1
    text.dropshadowSettings.enabled = true
    text.dropshadowSettings.fill.color = new vec4(0.03, 0.025, 0.02, 0.48)
    text.dropshadowSettings.offset = new vec2(0.055, -0.055)
    applyTextRole(text, role)
    text.horizontalAlignment = HorizontalAlignment.Center
    text.verticalAlignment = VerticalAlignment.Center
    text.horizontalOverflow = HorizontalOverflow.Overflow
    text.verticalOverflow = VerticalOverflow.Overflow
    text.layoutRect = Rect.create(-width / 2, width / 2, -height / 2, height / 2)
    return text
  }

  private makeStandaloneText(parent: SceneObject, name: string, value: string,
    position: vec3, size: vec2, fontSize: number, color: vec4): Text {
    const object = global.scene.createSceneObject(name)
    object.setParent(parent)
    object.getTransform().setLocalPosition(position)
    const text = object.createComponent("Component.Text") as Text
    text.text = value
    text.size = fontSize
    text.depthTest = true
    text.textFill.color = color
    text.outlineSettings.enabled = true
    text.outlineSettings.fill.color = CHARCOAL
    text.outlineSettings.size = 0.08
    text.horizontalAlignment = HorizontalAlignment.Center
    text.verticalAlignment = VerticalAlignment.Center
    text.horizontalOverflow = HorizontalOverflow.Overflow
    text.verticalOverflow = VerticalOverflow.Overflow
    text.layoutRect = Rect.create(-size.x / 2, size.x / 2, -size.y / 2, size.y / 2)
    return text
  }

  private makeAction(parent: SceneObject, name: string, label: string,
    position: vec3, size: vec2, callback: () => void,
    style: "Primary" | "Secondary" | "Ghost", fontSize: number = 48): RelayAction {
    const root = global.scene.createSceneObject(name)
    root.setParent(parent)
    root.getTransform().setLocalPosition(position)
    const text = this.makeStandaloneText(
      root, `${name}_Text`, label, new vec3(0, 0, 0.12), size, fontSize, CREAM,
    )
    const button = root.createComponent(Button.getTypeName()) as Button
    button.size = new vec3(size.x, size.y, 1)
    button.setVariant({theme: "SnapOS3", shape: "Capsule", style})
    button.opacity = global.deviceInfoSystem.isEditor() ? 0.98 : 0.9
    button.onTriggerUp.add(callback)
    return {root, text}
  }

  private buildEmojiBurst(): void {
    this.burstRoot = global.scene.createSceneObject("Hey_EmojiBurst")
    this.burstRoot.setParent(this.sceneObject)
    this.burstRoot.getTransform().setLocalPosition(vec3.zero())
    const directions = [
      new vec3(-1, 0.2, 0.1), new vec3(-0.64, 0.78, -0.04),
      new vec3(-0.16, 1, 0.08), new vec3(0.5, 0.86, -0.05),
      new vec3(1, 0.18, 0.08), new vec3(0.7, -0.68, -0.04),
      new vec3(0, -1, 0.08), new vec3(-0.72, -0.66, -0.04),
    ]
    for (let index = 0; index < directions.length; index++) {
      const object = global.scene.createSceneObject(`Hey_EmojiBurst_${(index + 1).toString().padStart(2, "0")}`)
      object.setParent(this.burstRoot)
      const text = object.createComponent("Component.Text") as Text
      text.depthTest = false
      text.horizontalAlignment = HorizontalAlignment.Center
      text.verticalAlignment = VerticalAlignment.Center
      text.horizontalOverflow = HorizontalOverflow.Overflow
      text.verticalOverflow = VerticalOverflow.Overflow
      text.layoutRect = Rect.create(-3, 3, -3, 3)
      text.size = index % 3 === 1 ? 52 : 62
      text.dropshadowSettings.enabled = true
      text.dropshadowSettings.fill.color = new vec4(0.08, 0.06, 0.01, 0.28)
      text.dropshadowSettings.offset = new vec2(0.04, -0.04)
      const color = index % 3 === 1 ? SOFT_YELLOW : CREAM
      this.burstParticles.push({
        object,
        text,
        direction: directions[index].normalize(),
        distance: 10 + (index % 4) * 1.55,
        size: 0.68 + (index % 3) * 0.14,
        color,
      })
    }
    this.resetBurst(false)
  }

  private configureBurst(emoji: string): void {
    const values = [emoji, "✨", emoji, "✦", emoji, "✨", emoji, "✨"]
    for (let index = 0; index < this.burstParticles.length; index++) {
      this.burstParticles[index].text.text = values[index]
    }
  }

  private resetBurst(enabled: boolean): void {
    this.burstRoot.enabled = enabled
    for (const particle of this.burstParticles) {
      particle.object.enabled = enabled
      particle.object.getTransform().setLocalPosition(vec3.zero())
      particle.object.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
      particle.text.textFill.color = particle.color
    }
  }

  private updateBurst(value: number): void {
    const t = this.clamp01(value)
    const visibility = Math.pow(1 - t, 1.15)
    const pop = Math.sin(Math.PI * Math.min(t / 0.86, 1))
    for (let index = 0; index < this.burstParticles.length; index++) {
      const particle = this.burstParticles[index]
      const stagger = (index % 3) * 0.028
      const particleT = this.clamp01((t - stagger) / (1 - stagger))
      const particleTravel = 1 - Math.pow(1 - particleT, 3)
      const position = particle.direction.uniformScale(particle.distance * particleTravel)
      position.z += 0.65 + 1.6 * particleTravel
      particle.object.getTransform().setLocalPosition(position)
      const particleScale = Math.max(0.01, pop * particle.size * (1 - 0.2 * particleT))
      particle.object.getTransform().setLocalScale(new vec3(particleScale, particleScale, particleScale))
      particle.text.textFill.color = new vec4(
        particle.color.x,
        particle.color.y,
        particle.color.z,
        particle.color.w * visibility,
      )
      if (particleT >= 1) {
        particle.object.enabled = false
      }
    }
  }

  private revealCardPosition(): vec3 {
    return REVEAL_CARD_POSITION.add(new vec3(0, 0, this.editorPreviewDepthOffsetCm))
  }

  private setWaitingScale(scale: number): void {
    const value = Math.max(0.01, scale * this.editorPreviewScale)
    this.waitingRoot.getTransform().setLocalScale(new vec3(value, value, value))
  }

  private setRevealScale(scale: number): void {
    const value = Math.max(0.01, scale * this.editorPreviewScale)
    this.revealRoot.getTransform().setLocalScale(new vec3(value, value, value))
  }

  private clamp01(value: number): number {
    return Math.max(0, Math.min(value, 1))
  }

  private formatDuration(milliseconds: number): string {
    const seconds = Math.max(0, Math.round(milliseconds / 1000))
    return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`
  }

  private easeIn(value: number): number {
    const t = this.clamp01(value)
    return t * t * t
  }
}
