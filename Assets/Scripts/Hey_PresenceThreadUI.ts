import {Billboard} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Billboard/Billboard"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {DragInteractorEvent} from "SpectaclesInteractionKit.lspkg/Core/Interactor/InteractorEvent"
import {Hey_PresenceModel, Hey_PresenceThreadEntry} from "./Hey_PresenceStore"
import {getHey_PresenceColor} from "./Hey_RelayData"

const CREAM = new vec4(0.98, 0.96, 0.9, 1)
const MUTED = new vec4(0.78, 0.76, 0.7, 1)
const SHADOW = new vec4(0.03, 0.025, 0.02, 0.52)
const ROW_POOL_SIZE = 7
const ROW_STEP_CM = 6.0
const ROW_TOP_CM = 10.0
const VIEWPORT_TOP_CM = 12.4
const VIEWPORT_BOTTOM_CM = -14.0
const VIEWPORT_HEIGHT_CM = VIEWPORT_TOP_CM - VIEWPORT_BOTTOM_CM

type ThreadRow = {
  root: SceneObject
  dateHeader: Text
  gesture: Text
  message: Text
  time: Text
  interactable: Interactable
  entry: Hey_PresenceThreadEntry | null
}

type VoicePlaybackState = "loading" | "ready" | "playing" | "paused" | "finished" | "error"
/**
 * Lightweight, virtualized spatial memory trail attached to a selected Presence.
 * Owns view-only scrolling/date presentation; never mutates Relay history.
 */
@component
export class Hey_PresenceThreadUI extends BaseScriptComponent {
  private header!: Text
  private memoryLabel!: Text
  private memoryRibbon!: Text
  private empty!: Text
  private scrollHint!: Text
  private scrollInteractable!: Interactable
  private rows: ThreadRow[] = []
  private entries: Hey_PresenceThreadEntry[] = []
  private visibleSenderKey: string | null = null
  private accent = CREAM
  private scrollOffset = 0
  private maxScrollOffset = 0
  private scrollVelocity = 0
  private dragging = false
  private openElapsed = 0
  private voiceAction: ((entry: Hey_PresenceThreadEntry) => void) | null = null
  private voiceRelayId: string | null = null
  private voiceState: VoicePlaybackState = "ready"
  private voicePositionMs = 0

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    this.sceneObject.createComponent(Billboard.getTypeName())

    // No large glass panel: the selected Presence remains the anchor and this
    // narrow ribbon of type unfolds beside it like a memory trail.
    this.header = this.makeText("Hey_ThreadHeader", new vec3(-1.5, 16.2, 0.7), new vec2(36, 5), 112, CREAM)
    this.memoryLabel = this.makeText("Hey_ThreadMemoryLabel", new vec3(-1.5, 12.9, 0.7), new vec2(34, 2), 42, MUTED)
    this.memoryLabel.text = "MEMORIES"
    this.memoryRibbon = this.makeText("Hey_ThreadMemoryRibbon", new vec3(-17.3, -0.8, 0.68), new vec2(2.4, 27), 38, MUTED)
    this.memoryRibbon.text = "·\n│\n·\n│\n·\n│\n·"
    this.empty = this.makeText("Hey_ThreadEmpty", new vec3(0, 4, 0.7), new vec2(34, 8), 76, MUTED)
    this.empty.text = "No returned Heys yet"
    this.scrollHint = this.makeText("Hey_ThreadScrollHint", new vec3(18.1, -0.6, 0.85), new vec2(2.2, 18), 48, MUTED)
    this.scrollHint.text = "⋮"
    this.scrollHint.enabled = false

    const scrollSurface = global.scene.createSceneObject("Hey_ThreadScrollSurface")
    scrollSurface.setParent(this.sceneObject)
    scrollSurface.getTransform().setLocalPosition(new vec3(0, -0.7, 0.75))
    const collider = scrollSurface.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(39, VIEWPORT_HEIGHT_CM, 1.2)
    collider.shape = shape
    collider.debugDrawEnabled = false
    this.scrollInteractable = scrollSurface.createComponent(Interactable.getTypeName()) as Interactable
    this.scrollInteractable.targetingMode = 3
    this.scrollInteractable.enableInstantDrag = true
    this.scrollInteractable.isScrollable = true

    for (let index = 0; index < ROW_POOL_SIZE; index++) {
      const root = global.scene.createSceneObject(`Hey_ThreadRow_${index + 1}`)
      root.setParent(scrollSurface)
      const dateHeader = this.makeChildText(root, "Hey_ThreadDateHeader", new vec3(1.8, 2.35, 0), new vec2(34, 1.8), 46, MUTED)
      const gesture = this.makeChildText(root, "Hey_ThreadGesture", new vec3(-15.5, -0.3, 0), new vec2(4.5, 4.8), 104, CREAM)
      const message = this.makeChildText(root, "Hey_ThreadMessage", new vec3(2, 0.45, 0), new vec2(29, 3.5), 78, CREAM)
      const time = this.makeChildText(root, "Hey_ThreadTime", new vec3(2, -2.0, 0), new vec2(29, 2.3), 54, MUTED)
      const messageRoot = message.getSceneObject()
      const messageCollider = messageRoot.createComponent("Physics.ColliderComponent") as ColliderComponent
      const messageShape = Shape.createBoxShape()
      messageShape.size = new vec3(29, 4.4, 1.2)
      messageCollider.shape = messageShape
      messageCollider.debugDrawEnabled = false
      const messageInteractable = messageRoot.createComponent(Interactable.getTypeName()) as Interactable
      messageInteractable.targetingMode = 3
      dateHeader.horizontalAlignment = HorizontalAlignment.Left
      message.horizontalAlignment = HorizontalAlignment.Left
      time.horizontalAlignment = HorizontalAlignment.Left
      root.enabled = false
      this.rows.push({
        root,
        dateHeader,
        gesture,
        message,
        time,
        interactable: messageInteractable,
        entry: null,
      })
    }

    // Bind SIK subscriptions at OnStart, after InteractionManager init.
    // MouseInteractor supplies the same drag path in Editor Preview.
    this.createEvent("OnStartEvent").bind(() => {
      this.scrollInteractable.onDragStart.add(() => {
        if (!this.sceneObject.enabled || this.maxScrollOffset <= 0) return
        this.dragging = true
        this.scrollVelocity = 0
      })
      this.scrollInteractable.onDragUpdate.add((event: DragInteractorEvent) => this.onScrollDrag(event))
      this.scrollInteractable.onDragEnd.add(() => this.endScrollDrag())
      this.scrollInteractable.onTriggerCanceled.add(() => this.endScrollDrag())
      for (const row of this.rows) {
        row.interactable.onTriggerStart.add(() => {
          if (row.entry?.contentType === "voice") this.voiceAction?.(row.entry)
        })
      }
    })
    this.hideThread()
  }

  public showThread(model: Hey_PresenceModel): void {
    this.visibleSenderKey = model.key
    this.header.text = model.displayName
    this.accent = getHey_PresenceColor(model.color)
    this.header.textFill.color = this.accent
    this.memoryLabel.textFill.color = this.withAlpha(this.accent, 0.72)
    this.memoryRibbon.textFill.color = this.withAlpha(this.accent, 0.46)
    this.entries = model.history.slice()
    this.scrollOffset = 0
    this.scrollVelocity = 0
    this.dragging = false
    this.openElapsed = 0
    this.maxScrollOffset = Math.max(
      0,
      this.entries.length * ROW_STEP_CM - VIEWPORT_HEIGHT_CM + 2.2,
    )
    this.empty.text = "No returned Heys yet"
    this.empty.enabled = this.entries.length === 0
    this.scrollHint.enabled = this.entries.length > 5
    this.renderRows()
    this.sceneObject.enabled = true
    this.sceneObject.getTransform().setLocalScale(new vec3(0.01, 0.01, 0.01))
    console.log(
      `[Hey_PresenceThreadUI] THREAD_OPEN senderKey=${model.key}`
      + ` entries=${this.entries.length} scrollable=${this.maxScrollOffset > 0}`,
    )
  }

  public hideThread(): void {
    this.visibleSenderKey = null
    this.dragging = false
    this.scrollVelocity = 0
    this.sceneObject.enabled = false
  }

  public isShowing(senderKey: string): boolean {
    return this.sceneObject.enabled && this.visibleSenderKey === senderKey
  }

  public isVisible(): boolean { return this.sceneObject.enabled }

  public placeAt(worldPosition: vec3): void {
    this.sceneObject.getTransform().setWorldPosition(worldPosition)
  }

  public setVoiceAction(callback: ((entry: Hey_PresenceThreadEntry) => void) | null): void {
    this.voiceAction = callback
  }

  public setVoicePlaybackState(
    relayId: string | null,
    state: VoicePlaybackState,
    positionMs: number = 0,
  ): void {
    this.voiceRelayId = relayId
    this.voiceState = state
    this.voicePositionMs = positionMs
    if (this.sceneObject.enabled) this.renderRows()
  }

  public updateAnimation(deltaTime: number): void {
    if (!this.sceneObject.enabled) return
    this.openElapsed += deltaTime
    const current = this.sceneObject.getTransform().getLocalScale().x
    const next = current + (1 - current) * (1 - Math.pow(0.001, deltaTime))
    this.sceneObject.getTransform().setLocalScale(new vec3(next, next, next))
    if (this.openElapsed < 0.9) this.renderRows()
    if (!this.dragging && Math.abs(this.scrollVelocity) > 0.02) {
      this.scrollOffset = this.clamp(this.scrollOffset + this.scrollVelocity * deltaTime, 0, this.maxScrollOffset)
      this.scrollVelocity *= Math.pow(0.018, deltaTime)
      if (this.scrollOffset <= 0 || this.scrollOffset >= this.maxScrollOffset) this.scrollVelocity = 0
      this.renderRows()
    }
  }

  private onScrollDrag(event: DragInteractorEvent): void {
    if (!this.dragging || this.maxScrollOffset <= 0) return
    const delta = event.planecastDragVector || event.dragVector
    const deltaY = delta ? delta.y : 0
    if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.0001) return
    this.scrollOffset = this.clamp(this.scrollOffset + deltaY, 0, this.maxScrollOffset)
    const deltaTime = Math.max(1 / 120, getDeltaTime())
    const instantaneousVelocity = deltaY / deltaTime
    this.scrollVelocity = this.scrollVelocity * 0.68
      + this.clamp(instantaneousVelocity, -65, 65) * 0.32
    this.renderRows()
  }

  private endScrollDrag(): void {
    if (!this.dragging) return
    this.dragging = false
    console.log(
      `[Hey_PresenceThreadUI] THREAD_SCROLL senderKey=${this.visibleSenderKey || "none"}`
      + ` offset=${this.scrollOffset.toFixed(1)}/${this.maxScrollOffset.toFixed(1)}`,
    )
  }

  private renderRows(): void {
    if (this.entries.length === 0) {
      for (const row of this.rows) row.root.enabled = false
      return
    }
    const firstIndex = Math.max(0, Math.floor(this.scrollOffset / ROW_STEP_CM) - 1)
    for (let poolIndex = 0; poolIndex < this.rows.length; poolIndex++) {
      const row = this.rows[poolIndex]
      const entryIndex = firstIndex + poolIndex
      const entry = this.entries[entryIndex]
      if (!entry) {
        row.entry = null
        row.root.enabled = false
        continue
      }
      const y = ROW_TOP_CM - entryIndex * ROW_STEP_CM + this.scrollOffset
      const visible = y >= VIEWPORT_BOTTOM_CM && y <= VIEWPORT_TOP_CM
      row.root.enabled = visible
      row.entry = visible ? entry : null
      if (!visible) continue
      const stagger = this.clamp((this.openElapsed - poolIndex * 0.055) / 0.34, 0, 1)
      const reveal = 1 - Math.pow(1 - stagger, 3)
      row.root.getTransform().setLocalPosition(new vec3(2.2 * (1 - reveal), y, 0))
      row.root.getTransform().setLocalScale(new vec3(Math.max(0.01, reveal), Math.max(0.01, reveal), 1))
      const previous = entryIndex > 0 ? this.entries[entryIndex - 1] : null
      this.updateRow(row, entry, previous, this.rowFade(y) * reveal)
    }
  }

  private updateRow(
    row: ThreadRow,
    entry: Hey_PresenceThreadEntry,
    previous: Hey_PresenceThreadEntry | null,
    fade: number,
  ): void {
    const isNewDateGroup = previous === null
      || this.dateGroupKey(previous.createdAt) !== this.dateGroupKey(entry.createdAt)
    row.dateHeader.text = isNewDateGroup ? this.dateHeader(entry.createdAt) : ""
    row.gesture.text = entry.cueEmoji || this.gestureSymbol(entry.gestureName)
    row.message.text = entry.contentType === "voice"
      ? this.voiceLabel(entry)
      : `${entry.message}${entry.emoji ? `  ${entry.emoji}` : ""}`
    row.time.text = this.dateAndTime(entry.createdAt)
    row.dateHeader.textFill.color = this.withAlpha(this.accent, fade * 0.76)
    row.gesture.textFill.color = this.withAlpha(this.accent, fade)
    row.message.textFill.color = this.withAlpha(CREAM, fade)
    row.time.textFill.color = this.withAlpha(MUTED, fade * 0.92)
  }

  private voiceLabel(entry: Hey_PresenceThreadEntry): string {
    const duration = this.duration(entry.audioDurationMs || 0)
    if (!entry.audioPath) return `🎙  Voice note · ${duration}  Unavailable`
    if (this.voiceRelayId !== entry.relayId) return `🎙  Voice note · ${duration}    ▶ Play`
    if (this.voiceState === "loading") return `🎙  Voice note · ${duration}    Loading…`
    if (this.voiceState === "playing") {
      return `🎙  ${this.duration(this.voicePositionMs)} / ${duration}    Ⅱ Pause`
    }
    if (this.voiceState === "paused") return `🎙  Voice note · ${duration}    ▶ Resume`
    if (this.voiceState === "finished") return `🎙  Voice note · ${duration}    ↻ Replay`
    if (this.voiceState === "error") return `🎙  Voice note · ${duration}    Couldn’t play`
    return `🎙  Voice note · ${duration}    ▶ Play`
  }

  private gestureSymbol(name: string): string {
    if (name === "Finger Heart") return "🫰"
    if (name === "Peace") return "✌"
    if (name === "Thumbs Up") return "👍"
    return "🖐"
  }

  private duration(milliseconds: number): string {
    const seconds = Math.max(0, Math.round(milliseconds / 1000))
    return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`
  }

  private dateAndTime(value: string): string {
    const date = this.parseDate(value)
    if (!date) return value
    return `${this.relativeDateLabel(date)} · ${this.clockTime(date)}`
  }

  private dateHeader(value: string): string {
    const date = this.parseDate(value)
    if (!date) return "MEMORY"
    return this.relativeDateLabel(date).toUpperCase()
  }

  private relativeDateLabel(date: Date): string {
    const today = this.startOfDay(new Date())
    const day = this.startOfDay(date)
    const dayDifference = Math.round((today.getTime() - day.getTime()) / (24 * 60 * 60 * 1000))
    if (dayDifference === 0) return "Today"
    if (dayDifference === 1) return "Yesterday"
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    const year = date.getFullYear()
    return year === today.getFullYear()
      ? `${months[date.getMonth()]} ${date.getDate()}`
      : `${months[date.getMonth()]} ${date.getDate()}, ${year}`
  }

  private clockTime(date: Date): string {
    const rawHour = date.getHours()
    const hour = rawHour % 12 || 12
    const minutes = date.getMinutes().toString().padStart(2, "0")
    return `${hour}:${minutes} ${rawHour >= 12 ? "PM" : "AM"}`
  }

  private dateGroupKey(value: string): string {
    const date = this.parseDate(value)
    if (!date) return value
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
  }

  private parseDate(value: string): Date | null {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? new Date(parsed) : null
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate())
  }

  private rowFade(y: number): number {
    const fromBottom = this.clamp((y - VIEWPORT_BOTTOM_CM) / 2.8, 0, 1)
    const fromTop = this.clamp((VIEWPORT_TOP_CM - y) / 2.8, 0, 1)
    return Math.max(0.08, Math.min(fromBottom, fromTop))
  }

  private makeText(name: string, position: vec3, size: vec2, fontSize: number, color: vec4): Text {
    const root = global.scene.createSceneObject(name)
    root.setParent(this.sceneObject)
    root.getTransform().setLocalPosition(position)
    return this.makeChildText(root, `${name}_Text`, vec3.zero(), size, fontSize, color)
  }

  private makeChildText(parent: SceneObject, name: string, position: vec3,
    size: vec2, fontSize: number, color: vec4): Text {
    const root = global.scene.createSceneObject(name)
    root.setParent(parent)
    root.getTransform().setLocalPosition(position)
    const text = root.createComponent("Component.Text") as Text
    text.text = ""
    text.size = fontSize
    // The memory trail stays readable against real room surfaces while its
    // world transform and Billboard still make it a spatial object.
    text.depthTest = false
    text.textFill.color = color
    text.outlineSettings.enabled = true
    text.outlineSettings.fill.color = SHADOW
    text.outlineSettings.size = 0.08
    text.horizontalAlignment = HorizontalAlignment.Center
    text.verticalAlignment = VerticalAlignment.Center
    text.horizontalOverflow = HorizontalOverflow.Ellipsis
    text.verticalOverflow = VerticalOverflow.Overflow
    text.layoutRect = Rect.create(-size.x / 2, size.x / 2, -size.y / 2, size.y / 2)
    return text
  }

  private withAlpha(color: vec4, alpha: number): vec4 {
    return new vec4(color.x, color.y, color.z, this.clamp(alpha, 0, 1))
  }

  private clamp(value: number, minimum: number, maximum: number): number {
    return Math.max(minimum, Math.min(value, maximum))
  }
}
