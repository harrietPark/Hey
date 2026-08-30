import animate from "SpectaclesInteractionKit.lspkg/Utils/animate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"

import {Hey_RelayContent} from "./Hey_RelayData"

const CREAM = new vec4(0.98, 0.96, 0.9, 1)
const MUTED = new vec4(0.76, 0.74, 0.68, 1)
const SHADOW = new vec4(0.03, 0.025, 0.02, 0.58)

type Action = {root: SceneObject; text: Text}

export type Hey_ReplyCallbacks = {
  onVoiceStart: () => void
  onVoiceStop: () => void
  onVoiceSend: () => void
  onEmojiSend: (emoji: string) => void
  onTextStart: () => void
  onCancel: () => void
}

/** Calm, progressive spatial reply surface attached to revealed content. */
export class Hey_ReplyComposer {
  private readonly root: SceneObject
  private readonly replyAction: Action
  private readonly composerRoot: SceneObject
  private readonly title: Text
  private readonly status: Text
  private readonly voiceStart: Action
  private readonly emojiStart: Action
  private readonly textStart: Action
  private readonly voiceStop: Action
  private readonly voiceSend: Action
  private readonly cancel: Action
  private readonly emojiSend: Action
  private readonly emojiActions: Array<Action & {emoji: string}> = []
  private selectedEmoji = "💛"
  private open = false
  private busy = false

  constructor(host: SceneObject, callbacks: Hey_ReplyCallbacks) {
    this.root = global.scene.createSceneObject("Hey_ReplyExperience")
    this.root.setParent(host)
    this.root.getTransform().setLocalPosition(new vec3(0, -7.2, 1.25))
    this.replyAction = this.makeAction(
      this.root, "Hey_ReplyButton", "Reply", vec3.zero(), new vec2(18, 5.0),
      () => this.openComposer(), 52, "Primary",
    )

    this.composerRoot = global.scene.createSceneObject("Hey_ReplyComposer")
    this.composerRoot.setParent(this.root)
    this.title = this.makeText(this.composerRoot, "Hey_ReplyTitle", "", new vec3(0, 2.2, 0), new vec2(38, 3.2), 50, CREAM)
    this.status = this.makeText(this.composerRoot, "Hey_ReplyStatus", "", new vec3(0, -0.6, 0), new vec2(38, 2.8), 42, MUTED)
    this.voiceStart = this.makeAction(this.composerRoot, "Hey_ReplyVoice", "🎙 Voice", new vec3(-11.2, 0, 0), new vec2(10.4, 5.0), callbacks.onVoiceStart)
    this.emojiStart = this.makeAction(this.composerRoot, "Hey_ReplyEmoji", "😊 Emoji", new vec3(0, 0, 0), new vec2(10.4, 5.0), () => this.showEmojiPicker())
    this.textStart = this.makeAction(this.composerRoot, "Hey_ReplyMessage", "✎ Text", new vec3(11.2, 0, 0), new vec2(10.4, 5.0), callbacks.onTextStart)
    this.voiceStop = this.makeAction(this.composerRoot, "Hey_ReplyVoiceStop", "Stop", new vec3(8.7, -3.6, 0), new vec2(13.5, 4.7), callbacks.onVoiceStop, 48, "Primary")
    this.voiceSend = this.makeAction(this.composerRoot, "Hey_ReplyVoiceSend", "Send  ✨", new vec3(8.7, -3.6, 0), new vec2(13.5, 4.7), callbacks.onVoiceSend, 48, "Primary")
    this.cancel = this.makeAction(this.composerRoot, "Hey_ReplyCancel", "Cancel", new vec3(-8.7, -3.6, 0), new vec2(13.5, 4.7), callbacks.onCancel, 46, "Ghost")

    const emojis = ["💛", "✨", "🙌", "😂", "🫶", "🌸"]
    for (let index = 0; index < emojis.length; index++) {
      const emoji = emojis[index]
      const action = this.makeAction(
        this.composerRoot, `Hey_ReplyEmoji_${index + 1}`, emoji,
        new vec3(-15 + index * 6, 0.7, 0), new vec2(5.3, 4.8),
        () => this.selectEmoji(emoji), 78,
      )
      this.emojiActions.push({...action, emoji})
    }
    this.emojiSend = this.makeAction(
      this.composerRoot, "Hey_ReplyEmojiSend", "Send  ✨",
      new vec3(8.7, -3.8, 0), new vec2(13.5, 4.6),
      () => callbacks.onEmojiSend(this.selectedEmoji), 48, "Primary",
    )
    this.hide()
  }

  public showFor(_relay: Hey_RelayContent): void {
    this.root.enabled = true
    this.replyAction.root.enabled = true
    this.composerRoot.enabled = false
    this.animateState(this.root)
    this.open = false
    this.busy = false
  }

  public hide(): void {
    this.root.enabled = false
    this.open = false
    this.busy = false
  }

  public isEngaged(): boolean { return this.open || this.busy }

  public showRecording(durationMs: number): void {
    this.open = true
    this.busy = true
    this.title.text = "🎙  Recording"
    this.status.text = `●  ${this.duration(durationMs)}`
    this.hideAllActions()
    this.voiceStop.root.enabled = true
    this.cancel.root.enabled = true
  }

  public showVoiceReady(durationMs: number): void {
    this.open = true
    this.busy = true
    this.title.text = `🎙  Voice ready · ${this.duration(durationMs)}`
    this.status.text = ""
    this.hideAllActions()
    this.voiceSend.root.enabled = true
    this.cancel.root.enabled = true
  }

  public showTextEntry(value: string): void {
    this.open = true
    this.busy = true
    this.title.text = "✎  Message"
    this.status.text = value.length > 0 ? value : "Keyboard open"
    this.hideAllActions()
    this.cancel.root.enabled = true
  }

  public showSending(label: string = "Sending…"): void {
    this.busy = true
    this.title.text = ""
    this.status.text = label
    this.hideAllActions()
  }

  public showSent(): void {
    this.title.text = ""
    this.status.text = "Sent  ✨"
    this.busy = false
    this.hideAllActions()
  }

  public releaseAfterSent(): void {
    this.open = false
    this.busy = false
    this.root.enabled = false
  }

  public showError(message: string): void {
    this.open = true
    this.busy = false
    this.title.text = "Try again"
    this.status.text = message
    this.showMethodChoices()
  }

  public showVoiceError(message: string): void {
    this.open = true
    this.busy = false
    this.title.text = "Voice ready"
    this.status.text = message
    this.hideAllActions()
    this.voiceSend.root.enabled = true
    this.cancel.root.enabled = true
  }

  private openComposer(): void {
    this.replyAction.root.enabled = false
    // Enable the next controls after the Reply pinch has fully released. This
    // prevents the same release event from activating a newly revealed method.
    this.composerRoot.enabled = false
    this.open = true
    this.busy = false
    this.title.text = ""
    this.status.text = ""
    this.showMethodChoices()
    animate({
      duration: 0.32,
      easing: "ease-out-quad",
      update: () => {},
      ended: () => {
        this.composerRoot.enabled = true
        this.animateState(this.composerRoot)
      },
    })
  }

  private showEmojiPicker(): void {
    this.title.text = ""
    this.status.text = ""
    this.hideAllActions()
    for (const action of this.emojiActions) action.root.enabled = true
    this.cancel.root.enabled = true
  }

  private selectEmoji(emoji: string): void {
    this.selectedEmoji = emoji
    this.status.text = `${emoji}  ready`
    for (const action of this.emojiActions) {
      action.text.textFill.color = action.emoji === emoji ? CREAM : MUTED
      action.root.getTransform().setLocalScale(action.emoji === emoji
        ? new vec3(1.08, 1.08, 1.08)
        : vec3.one())
    }
    this.emojiSend.root.enabled = true
  }

  private showMethodChoices(): void {
    this.hideAllActions()
    this.voiceStart.root.enabled = true
    this.emojiStart.root.enabled = true
    this.textStart.root.enabled = true
    this.cancel.root.enabled = false
  }

  private hideAllActions(): void {
    this.voiceStart.root.enabled = false
    this.emojiStart.root.enabled = false
    this.textStart.root.enabled = false
    this.voiceStop.root.enabled = false
    this.voiceSend.root.enabled = false
    this.emojiSend.root.enabled = false
    this.cancel.root.enabled = false
    for (const action of this.emojiActions) action.root.enabled = false
  }

  private makeAction(parent: SceneObject, name: string, label: string, position: vec3,
    size: vec2, callback: () => void, fontSize: number = 48,
    style: "Primary" | "Secondary" | "Ghost" = "Secondary"): Action {
    const root = global.scene.createSceneObject(name)
    root.setParent(parent)
    root.getTransform().setLocalPosition(position)
    const text = this.makeText(root, `${name}_Text`, label, vec3.zero(), size, fontSize, CREAM)
    const button = root.createComponent(Button.getTypeName()) as Button
    button.size = new vec3(size.x, size.y, 1)
    button.setVariant({theme: "SnapOS3", shape: "Capsule", style})
    const previewBoost = global.deviceInfoSystem.isEditor()
    button.opacity = style === "Ghost"
      ? (previewBoost ? 0.86 : 0.72)
      : (previewBoost ? 0.98 : 0.9)
    button.onTriggerUp.add(callback)
    return {root, text}
  }

  private makeText(parent: SceneObject, name: string, value: string, position: vec3,
    size: vec2, fontSize: number, color: vec4): Text {
    const object = global.scene.createSceneObject(name)
    object.setParent(parent)
    object.getTransform().setLocalPosition(position.add(new vec3(0, 0, 0.1)))
    const text = object.createComponent("Component.Text") as Text
    text.text = value
    text.size = fontSize
    text.depthTest = true
    text.textFill.color = color
    text.outlineSettings.enabled = true
    text.outlineSettings.fill.color = SHADOW
    text.outlineSettings.size = 0.08
    text.horizontalAlignment = HorizontalAlignment.Center
    text.verticalAlignment = VerticalAlignment.Center
    text.horizontalOverflow = HorizontalOverflow.Overflow
    text.verticalOverflow = VerticalOverflow.Overflow
    text.layoutRect = Rect.create(-size.x / 2, size.x / 2, -size.y / 2, size.y / 2)
    return text
  }

  private animateState(target: SceneObject): void {
    target.getTransform().setLocalScale(new vec3(0.94, 0.94, 0.94))
    animate({
      duration: 0.16,
      easing: "ease-out-quad",
      update: (value: number) => {
        const scale = 0.94 + value * 0.06
        target.getTransform().setLocalScale(new vec3(scale, scale, scale))
      },
    })
  }

  private duration(milliseconds: number): string {
    const seconds = Math.max(0, Math.round(milliseconds / 1000))
    return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`
  }
}
