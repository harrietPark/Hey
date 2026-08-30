/**
 * One stable sender rendered as a compact, living Presence Constellation.
 * Web styles become constellation personalities, never literal avatars.
 */
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractableManipulation} from "SpectaclesInteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import {Hey_PresenceColor, Hey_PresenceStyle} from "./Hey_RelayData"
import {Hey_PresenceNameUI} from "./Hey_PresenceNameUI"

type PresenceCallbacks = {
  onSelected: (senderKey: string) => void
  onMoved: (senderKey: string, position: vec3) => void
}
type Palette = {dominant: vec4; secondary: vec4; highlight: vec4}
type Personality = {
  label: "CALM" | "COMPACT" | "RADIAL" | "FLOWING" | "ASYMMETRIC"
  layoutScale: vec3
  floatAmplitude: number
  floatSpeed: number
  lateralAmplitude: number
  starScale: number
  linkAlpha: number
  particleRate: number
}
type StarVisual = {
  root: SceneObject
  material: Material
  haloRoot: SceneObject | null
  haloMaterial: Material | null
  basePosition: vec3
  baseScale: number
  phase: number
  tint: vec4
}

const MIN_STARS = 4
const MAX_STARS = 12
const MAX_LINKS = 13
const ATMOSPHERE_PARTICLES_MAX = 8
let sharedStarMesh: RenderMesh | null = null

export class Hey_PresenceVisual {
  public readonly root: SceneObject
  public readonly senderKey: string
  private readonly visualRoot: SceneObject
  private readonly starsRoot: SceneObject
  private readonly linksRoot: SceneObject
  private readonly atmosphereRoot: SceneObject
  private readonly nameRoot: SceneObject
  private readonly nameUI: Hey_PresenceNameUI
  private readonly atmosphereAsset: VFXAsset
  private readonly linkMaterial: Material
  private readonly linkVisual: RenderMeshVisual
  private readonly stars: StarVisual[] = []
  private readonly points: vec3[]
  private readonly palette: Palette
  private readonly personality: Personality
  private readonly phase: number
  private unreadCount = 0
  private historyCount = 0
  private growthAmount = 0
  private displayedStarCount = MIN_STARS
  private pendingStarCount = MIN_STARS
  private historyInitialized = false
  private focused = false
  private threadOpen = false
  private threadOpenAmount = 0
  private approachAmount = 0
  private wakeAmount = 0
  private celebrationAmount = 0
  private memoryPulseAmount = 0
  private memoryHighlightIndex = 0
  private grabbed = false
  private selectionTriggeredForInteraction = false
  private manipulationStartPosition: vec3 | null = null
  private settleAmount = 0
  private arrivalReturnPosition: vec3 | null = null
  private arrivalReturnStart: vec3 | null = null
  private arrivalReturnProgress = 0

  constructor(
    parent: SceneObject,
    senderKey: string,
    displayName: string,
    style: Hey_PresenceStyle,
    color: Hey_PresenceColor,
    index: number,
    glowMaterialAsset: Material,
    atmosphereAsset: VFXAsset,
    callbacks: PresenceCallbacks,
  ) {
    this.senderKey = senderKey
    this.phase = this.stablePhase(senderKey, index)
    this.palette = this.paletteFor(color)
    this.personality = this.personalityFor(style)
    this.points = this.patternFor(style)
    this.root = global.scene.createSceneObject("Hey_Presence_" + this.safeName(displayName) + "_" + index)
    this.root.setParent(parent)
    this.root.getTransform().setLocalPosition(this.loadPosition(senderKey) || this.defaultPosition(index))

    this.visualRoot = global.scene.createSceneObject("Hey_PresenceConstellation")
    this.visualRoot.setParent(this.root)
    this.linksRoot = global.scene.createSceneObject("Hey_ConstellationLinks")
    this.linksRoot.setParent(this.visualRoot)
    this.linkMaterial = this.additiveMaterial(glowMaterialAsset)
    this.linkMaterial.mainPass.baseColor = this.withAlpha(this.palette.secondary, this.personality.linkAlpha)
    this.linkVisual = this.linksRoot.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    this.linkVisual.clearMaterials()
    this.linkVisual.addMaterial(this.linkMaterial)

    this.starsRoot = global.scene.createSceneObject("Hey_ConstellationStars")
    this.starsRoot.setParent(this.visualRoot)
    this.buildStars(glowMaterialAsset)

    this.atmosphereRoot = global.scene.createSceneObject("Hey_ConstellationAtmosphere")
    this.atmosphereRoot.setParent(this.visualRoot)
    this.atmosphereAsset = atmosphereAsset.clone()
    this.atmosphereAsset.properties.particleColorA = this.withAlpha(this.palette.dominant, 0.16)
    this.atmosphereAsset.properties.particleColorB = this.withAlpha(this.palette.secondary, 0.10)
    this.atmosphereAsset.playRate = this.personality.particleRate
    const atmosphere = this.atmosphereRoot.createComponent("Component.VFXComponent") as VFXComponent
    atmosphere.asset = this.atmosphereAsset
    atmosphere.emitting = true
    atmosphere.cullingBoundsSize = new vec3(38, 38, 38)

    this.nameRoot = global.scene.createSceneObject("Hey_PresenceName")
    this.nameRoot.setParent(this.root)
    this.nameRoot.getTransform().setLocalPosition(new vec3(0, -11.2, 3.4))
    this.nameUI = this.nameRoot.createComponent(Hey_PresenceNameUI.getTypeName()) as Hey_PresenceNameUI
    this.nameUI.setIdentity(displayName, this.palette.dominant)
    this.setVisibleStarCount(MIN_STARS)
    this.attachManipulation(callbacks)
    console.log(
      "[Hey_PresenceVisual] CONSTELLATION_READY senderKey=" + senderKey
      + " webStyle=" + style + " personality=" + this.personality.label + " color=" + color
      + " starsMin=" + MIN_STARS + " starsMax=" + MAX_STARS
      + " linksMax=" + MAX_LINKS + " atmosphereParticlesMax=" + ATMOSPHERE_PARTICLES_MAX,
    )
  }

  public setUnreadCount(count: number): void {
    const previous = this.unreadCount
    this.unreadCount = Math.max(0, count)
    if (this.unreadCount > previous) this.wakeAmount = 1
  }

  public setHistoryCount(count: number): void {
    const nextHistory = Math.max(0, count)
    const nextGrowth = this.clamp01(Math.log(nextHistory + 1) / Math.log(17))
    const nextStars = Math.max(MIN_STARS, Math.min(
      MAX_STARS,
      MIN_STARS + Math.floor(nextGrowth * (MAX_STARS - MIN_STARS) + 0.001),
    ))
    if (!this.historyInitialized) {
      this.historyInitialized = true
      this.historyCount = nextHistory
      this.growthAmount = nextGrowth
      this.pendingStarCount = nextStars
      this.setVisibleStarCount(nextStars)
      this.logGrowth()
      return
    }
    if (nextHistory === this.historyCount && nextStars === this.pendingStarCount) return
    this.historyCount = nextHistory
    this.growthAmount = nextGrowth
    this.pendingStarCount = nextStars
    if (nextStars < this.displayedStarCount) this.setVisibleStarCount(nextStars)
    this.logGrowth()
  }

  public setFocused(focused: boolean): void {
    this.focused = focused
    this.nameUI.setFocused(focused || this.threadOpen)
  }
  public setThreadOpen(open: boolean): void {
    this.threadOpen = open
    this.nameUI.setFocused(open || this.focused)
  }
  public setApproach(amount: number): void { this.approachAmount = this.clamp01(amount) }
  public notifyArrival(): void {
    this.wakeAmount = 1
    this.memoryHighlightIndex = 0
  }
  public celebrate(): void { this.celebrationAmount = 1 }

  /** Called when the returning memory fragment reaches this constellation. */
  public remember(): void {
    if (this.pendingStarCount > this.displayedStarCount) {
      this.setVisibleStarCount(this.pendingStarCount)
      this.memoryHighlightIndex = this.displayedStarCount - 1
    } else {
      this.memoryHighlightIndex = this.displayedStarCount > 0
        ? (this.historyCount + Math.floor(this.phase * 10)) % this.displayedStarCount
        : 0
    }
    this.memoryPulseAmount = 1
    this.celebrationAmount = 0.82
    console.log(
      "[Hey_PresenceVisual] MEMORY_REMEMBERED senderKey=" + this.senderKey
      + " history=" + this.historyCount + " star=" + (this.memoryHighlightIndex + 1)
      + "/" + this.displayedStarCount,
    )
  }

  public setDisplayName(displayName: string): void {
    this.nameUI.setIdentity(displayName, this.palette.dominant)
  }

  public presentNear(worldPosition: vec3): void {
    if (this.grabbed) {
      this.notifyArrival()
      return
    }
    if (this.arrivalReturnPosition === null) {
      this.arrivalReturnPosition = this.root.getTransform().getWorldPosition()
    }
    this.arrivalReturnStart = null
    this.arrivalReturnProgress = 0
    this.root.getTransform().setWorldPosition(worldPosition)
    this.notifyArrival()
  }

  public releaseArrival(): void {
    if (this.arrivalReturnPosition === null || this.grabbed) return
    this.arrivalReturnStart = this.root.getTransform().getWorldPosition()
    this.arrivalReturnProgress = 0.001
  }

  public update(time: number, deltaTime: number): void {
    this.wakeAmount = Math.max(0, this.wakeAmount - deltaTime * 0.52)
    this.celebrationAmount = Math.max(0, this.celebrationAmount - deltaTime * 1.16)
    this.memoryPulseAmount = Math.max(0, this.memoryPulseAmount - deltaTime * 0.62)
    this.settleAmount = Math.max(0, this.settleAmount - deltaTime * 1.8)
    this.threadOpenAmount += ((this.threadOpen ? 1 : 0) - this.threadOpenAmount)
      * (1 - Math.pow(0.012, deltaTime))
    this.updateArrivalReturn(deltaTime)
    const idleFloat = Math.sin(time * this.personality.floatSpeed + this.phase) * this.personality.floatAmplitude
    const lateral = Math.sin(time * this.personality.floatSpeed * 0.61 + this.phase * 1.7)
      * this.personality.lateralAmplitude
    const breathing = 1 + 0.012 * Math.sin(time * this.personality.floatSpeed * 0.83 + this.phase)
    const wakeBloom = this.wakeAmount * 0.08 * Math.sin((1 - this.wakeAmount) * Math.PI)
    const happyBloom = this.celebrationAmount * 0.07 * Math.sin((1 - this.celebrationAmount) * Math.PI)
    const settle = this.settleAmount * 0.018 * Math.sin((1 - this.settleAmount) * Math.PI * 2)
    const scale = breathing + wakeBloom + happyBloom + settle
    this.visualRoot.getTransform().setLocalPosition(this.grabbed ? vec3.zero() : new vec3(
      lateral - this.threadOpenAmount * 1.8,
      idleFloat + happyBloom * 4 + this.threadOpenAmount * 0.8,
      0,
    ))
    this.visualRoot.getTransform().setLocalScale(new vec3(
      this.personality.layoutScale.x * scale,
      this.personality.layoutScale.y * scale,
      this.personality.layoutScale.z * scale,
    ))
    this.visualRoot.getTransform().setLocalRotation(quat.fromEulerAngles(
      Math.sin(time * 0.12 + this.phase) * 0.025,
      Math.sin(time * 0.10 + this.phase * 0.6) * 0.05,
      lateral * 0.005 + this.approachAmount * 0.025,
    ))
    const unreadPulse = this.unreadCount > 0 ? 0.5 + 0.5 * Math.sin(time * 1.12 + this.phase) : 0
    const brightness = this.clamp01(
      this.approachAmount * 0.34 + (this.focused ? 0.16 : 0)
      + this.wakeAmount * 0.28 + this.memoryPulseAmount * 0.48,
    )
    const tightness = this.grabbed ? 0.955 : 1
    this.linksRoot.getTransform().setLocalScale(new vec3(tightness, tightness, tightness))
    this.updateStars(time, tightness, unreadPulse, brightness)
    const linkHot = this.mixColor(
      this.palette.secondary,
      this.palette.highlight,
      brightness * 0.7 + this.memoryPulseAmount * 0.3,
    )
    const linkAlpha = this.personality.linkAlpha
      + unreadPulse * (this.unreadCount > 0 ? 0.025 : 0)
      + (this.focused ? 0.035 : 0) + (this.grabbed ? 0.055 : 0)
      + this.memoryPulseAmount * 0.11
    this.linkMaterial.mainPass.baseColor = this.withAlpha(linkHot, Math.min(0.28, linkAlpha))
    const atmosphereScale = this.grabbed ? 0.82 : 1
    this.atmosphereRoot.getTransform().setLocalScale(new vec3(atmosphereScale, atmosphereScale, atmosphereScale))
    this.atmosphereAsset.playRate = this.personality.particleRate
      * (1 + (this.unreadCount > 0 ? 0.18 : 0) + this.approachAmount * 0.22)
  }

  public worldPosition(): vec3 { return this.root.getTransform().getWorldPosition() }
  public emissionWorldPosition(): vec3 {
    const anchor = this.stars[0]
    return anchor ? anchor.root.getTransform().getWorldPosition() : this.worldPosition()
  }

  private attachManipulation(callbacks: PresenceCallbacks): void {
    const collider = this.root.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(25, 24, 22)
    collider.shape = shape
    collider.debugDrawEnabled = false
    const interactable = this.root.createComponent(Interactable.getTypeName()) as Interactable
    interactable.targetingMode = 3
    const manipulation = this.root.createComponent(
      InteractableManipulation.getTypeName(),
    ) as InteractableManipulation
    manipulation.setCanTranslate(true)
    manipulation.setCanRotate(false)
    manipulation.setCanScale(false)
    manipulation.useFilter = true
    interactable.onHoverEnter.add(() => {
      this.selectionTriggeredForInteraction = false
      this.approachAmount = Math.max(this.approachAmount, 0.35)
    })
    interactable.onHoverExit.add(() => {
      if (!this.grabbed) this.approachAmount = 0
    })
    interactable.onTriggerStart.add(() => {
      this.selectionTriggeredForInteraction = true
      callbacks.onSelected(this.senderKey)
    })
    manipulation.onManipulationStart.add(() => {
      this.grabbed = true
      this.manipulationStartPosition = this.root.getTransform().getWorldPosition()
      this.approachAmount = 0.72
      this.arrivalReturnPosition = null
      this.arrivalReturnStart = null
      this.arrivalReturnProgress = 0
    })
    manipulation.onManipulationEnd.add(() => {
      this.grabbed = false
      this.approachAmount = 0
      this.settleAmount = 1
      const position = this.root.getTransform().getWorldPosition()
      const movedDistance = this.manipulationStartPosition
        ? position.sub(this.manipulationStartPosition).length
        : Number.POSITIVE_INFINITY
      this.savePosition(this.senderKey, position)
      callbacks.onMoved(this.senderKey, position)
      // InteractableManipulation can consume the normal onTriggerStart path in
      // Editor Preview. Treat a release with negligible travel as selection,
      // while preserving intentional grab/move behavior for real movement.
      if (!this.selectionTriggeredForInteraction && movedDistance <= 2.5) {
        callbacks.onSelected(this.senderKey)
      }
      this.selectionTriggeredForInteraction = false
      this.manipulationStartPosition = null
    })
  }

  private buildStars(glowMaterialAsset: Material): void {
    const mesh = this.getSharedStarMesh()
    const tones = [this.palette.dominant, this.palette.secondary, this.palette.highlight]
    for (let index = 0; index < MAX_STARS; index++) {
      const root = global.scene.createSceneObject("Hey_ConstellationStar_" + (index + 1))
      root.setParent(this.starsRoot)
      const tint = tones[index % tones.length]
      const material = this.additiveMaterial(glowMaterialAsset)
      material.mainPass.baseColor = this.withAlpha(tint, index === 0 ? 0.88 : 0.60)
      const visual = root.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      visual.mesh = mesh
      visual.clearMaterials()
      visual.addMaterial(material)
      this.stars.push({
        root, material, haloRoot:null, haloMaterial:null,
        basePosition: this.points[index],
        baseScale: this.personality.starScale
          * (index === 0 ? 1.22 : index === 3 ? 1.08 : 0.78 + (index % 4) * 0.07),
        phase: this.phase + index * 1.37,
        tint,
      })
    }
  }

  private updateStars(time: number, tightness: number, unreadPulse: number, brightness: number): void {
    for (let index = 0; index < this.displayedStarCount; index++) {
      const star = this.stars[index]
      const driftAmount = this.grabbed ? 0 : 1
      const drift = new vec3(
        Math.sin(time * 0.24 + star.phase) * 0.13 * driftAmount,
        Math.sin(time * 0.19 + star.phase * 1.3) * 0.16 * driftAmount,
        Math.cos(time * 0.21 + star.phase * 0.7) * 0.12 * driftAmount,
      )
      star.root.getTransform().setLocalPosition(star.basePosition.uniformScale(tightness).add(drift))
      const anchorUnread = index === 0 && this.unreadCount > 0 ? unreadPulse * 0.16 : 0
      const memoryHot = index === this.memoryHighlightIndex ? this.memoryPulseAmount : 0
      const reveal = memoryHot > 0 ? Math.max(0.08, Math.min(1, (1 - this.memoryPulseAmount) * 4.2)) : 1
      const pulse = 1 + 0.045 * Math.sin(time * (0.72 + index * 0.025) + star.phase)
        + anchorUnread + memoryHot * 0.24 * Math.sin((1 - memoryHot) * Math.PI)
      const scale = star.baseScale * pulse * reveal
      star.root.getTransform().setLocalScale(new vec3(scale, scale, scale))
      const hot = this.mixColor(star.tint, this.palette.highlight, brightness * 0.48 + memoryHot * 0.72)
      const baseAlpha = index === 0 ? 0.88 : index === 3 ? 0.72 : 0.56
      star.material.mainPass.baseColor = this.withAlpha(
        hot,
        Math.min(1, baseAlpha + brightness * 0.18 + anchorUnread + memoryHot * 0.28),
      )
      if (star.haloRoot && star.haloMaterial) {
        const haloScale = 1.82 + anchorUnread * 0.65 + memoryHot * 0.9
        star.haloRoot.getTransform().setLocalScale(new vec3(haloScale, haloScale, haloScale))
        star.haloMaterial.mainPass.baseColor = this.withAlpha(
          hot,
          0.075 + anchorUnread * 0.10 + brightness * 0.055 + memoryHot * 0.16,
        )
      }
    }
  }

  private setVisibleStarCount(count: number): void {
    this.displayedStarCount = Math.max(MIN_STARS, Math.min(MAX_STARS, count))
    for (let index = 0; index < this.stars.length; index++) {
      this.stars[index].root.enabled = index < this.displayedStarCount
    }
    this.rebuildLinks()
  }

  private rebuildLinks(): void {
    const pairs: Array<[number, number]> = []
    for (let index = 0; index < this.displayedStarCount - 1; index++) pairs.push([index, index + 1])
    const extra = Math.min(2, Math.floor(this.growthAmount * 3))
    if (extra >= 1 && this.displayedStarCount >= 6) {
      pairs.push([0, Math.floor(this.displayedStarCount * 0.56)])
    }
    if (extra >= 2 && this.displayedStarCount >= 9) pairs.push([2, this.displayedStarCount - 2])
    this.linkVisual.mesh = this.buildLinkMesh(pairs.slice(0, MAX_LINKS))
  }

  private buildLinkMesh(pairs: Array<[number, number]>): RenderMesh {
    const vertices: number[] = []
    const indices: number[] = []
    for (let pairIndex = 0; pairIndex < pairs.length; pairIndex++) {
      const start = this.points[pairs[pairIndex][0]]
      const end = this.points[pairs[pairIndex][1]]
      const middle = start.add(end).uniformScale(0.5).add(new vec3(
        0,
        Math.sin(this.phase + pairIndex * 0.9) * 0.38,
        Math.cos(this.phase * 0.7 + pairIndex) * 0.82,
      ))
      let previous = start
      for (let segment = 1; segment <= 3; segment++) {
        const t = segment / 3
        const inv = 1 - t
        const next = start.uniformScale(inv * inv)
          .add(middle.uniformScale(2 * inv * t))
          .add(end.uniformScale(t * t))
        this.appendTubeSegment(vertices, indices, previous, next, 0.065)
        previous = next
      }
    }
    const builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
    ])
    builder.topology = MeshTopology.Triangles
    builder.indexType = MeshIndexType.UInt16
    builder.appendVerticesInterleaved(vertices)
    builder.appendIndices(indices)
    builder.updateMesh()
    return builder.getMesh()
  }

  private appendTubeSegment(
    vertices: number[],
    indices: number[],
    start: vec3,
    end: vec3,
    radius: number,
  ): void {
    const direction = end.sub(start)
    if (direction.length < 0.001) return
    const forward = direction.normalize()
    let side = forward.cross(vec3.up())
    if (side.length < 0.01) side = forward.cross(vec3.right())
    side = side.normalize().uniformScale(radius)
    const up = side.cross(forward).normalize().uniformScale(radius)
    const corners = [side.add(up), side.sub(up), side.uniformScale(-1).sub(up), side.uniformScale(-1).add(up)]
    const base = vertices.length / 6
    for (let endIndex = 0; endIndex < 2; endIndex++) {
      const center = endIndex === 0 ? start : end
      for (const corner of corners) {
        const position = center.add(corner)
        const normal = corner.normalize()
        vertices.push(position.x, position.y, position.z, normal.x, normal.y, normal.z)
      }
    }
    for (let sideIndex = 0; sideIndex < 4; sideIndex++) {
      const next = (sideIndex + 1) % 4
      indices.push(
        base + sideIndex, base + next, base + 4 + next,
        base + sideIndex, base + 4 + next, base + 4 + sideIndex,
      )
    }
  }

  private getSharedStarMesh(): RenderMesh {
    if (sharedStarMesh) return sharedStarMesh
    const verticalSegments = 10
    const radialSegments = 14
    const vertices: number[] = []
    const indices: number[] = []
    for (let yIndex = 0; yIndex <= verticalSegments; yIndex++) {
      const theta = yIndex / verticalSegments * Math.PI
      for (let radial = 0; radial <= radialSegments; radial++) {
        const phi = radial / radialSegments * Math.PI * 2
        const normal = new vec3(
          Math.sin(theta) * Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta) * Math.sin(phi),
        )
        vertices.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z)
      }
    }
    for (let yIndex = 0; yIndex < verticalSegments; yIndex++) {
      for (let radial = 0; radial < radialSegments; radial++) {
        const a = yIndex * (radialSegments + 1) + radial
        const b = a + radialSegments + 1
        indices.push(a, a + 1, b + 1, a, b + 1, b)
      }
    }
    const builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
    ])
    builder.topology = MeshTopology.Triangles
    builder.indexType = MeshIndexType.UInt16
    builder.appendVerticesInterleaved(vertices)
    builder.appendIndices(indices)
    builder.updateMesh()
    sharedStarMesh = builder.getMesh()
    return sharedStarMesh
  }

  private patternFor(style: Hey_PresenceStyle): vec3[] {
    if (style === "pebble") return [
      new vec3(-3.9,0.8,-1.2), new vec3(-1.8,3.8,1.9), new vec3(1.2,4.5,-2.1),
      new vec3(4.1,2,1.4), new vec3(3,-1.6,-2.3), new vec3(0.2,-4,2.2),
      new vec3(-3.2,-2.8,0.5), new vec3(-1,0.1,-3.1), new vec3(2,0,3.2),
      new vec3(4.8,-0.8,0), new vec3(-4.7,2.9,2.5), new vec3(0,-5.7,-1.2),
    ]
    if (style === "bloom") return [
      new vec3(0,0.3,0.7), new vec3(-2.7,3.6,-1.5), new vec3(1.1,5,1.8),
      new vec3(4.3,2.4,-2), new vec3(4.7,-1.7,1.6), new vec3(1.5,-4.7,-2.2),
      new vec3(-2.7,-4.1,2), new vec3(-5,-0.7,-1.5), new vec3(-4.5,3,2.7),
      new vec3(0.5,6.6,-2.6), new vec3(5.9,1.2,2.8), new vec3(-0.2,-6.4,1.4),
    ]
    if (style === "comet") return [
      new vec3(-5.7,-2.5,-0.6), new vec3(-3.8,-0.3,1.8), new vec3(-1.7,1.4,-2.1),
      new vec3(0.5,2.5,1.2), new vec3(2.8,3.8,-1.4), new vec3(5.5,5.1,2),
      new vec3(3.2,0.6,3.1), new vec3(0.8,-1.7,-2.6), new vec3(-1.8,-3.3,2.4),
      new vec3(-4.2,-4.6,-1.8), new vec3(6.4,2,-2.8), new vec3(7.1,5.9,0.2),
    ]
    if (style === "muse") return [
      new vec3(-4.5,1.9,-1), new vec3(-1.7,4.5,2.1), new vec3(1.9,3.6,-2.4),
      new vec3(4.7,0.8,1.5), new vec3(2.7,-2.8,2.8), new vec3(-0.8,-4.5,-1.7),
      new vec3(-4.9,-2.1,2), new vec3(-1.1,0.4,-3.3), new vec3(1.3,0,3.5),
      new vec3(5.7,-2.3,-1.2), new vec3(-3.2,5.8,-2.6), new vec3(0.7,-6,1.7),
    ]
    return [
      new vec3(-4.7,0.2,-1), new vec3(-2.5,4.1,1.8), new vec3(1.8,5.1,-1.9),
      new vec3(4.8,1.7,2.2), new vec3(3.4,-2.8,-2), new vec3(-0.2,-5,2.3),
      new vec3(-4.5,-2.7,0.7), new vec3(-0.7,0.1,-3.2), new vec3(2,0.2,3.3),
      new vec3(5.8,-0.6,-0.5), new vec3(-4.3,4.9,2.7), new vec3(0.2,-6.4,-1.3),
    ]
  }

  private personalityFor(style: Hey_PresenceStyle): Personality {
    switch (style) {
      case "pebble": return {label:"COMPACT",layoutScale:new vec3(1.34,1.34,1.30),floatAmplitude:1.45,floatSpeed:0.62,lateralAmplitude:0.40,starScale:0.82,linkAlpha:0.043,particleRate:0.88}
      case "bloom": return {label:"RADIAL",layoutScale:new vec3(1.50,1.46,1.50),floatAmplitude:1.65,floatSpeed:0.50,lateralAmplitude:0.46,starScale:0.78,linkAlpha:0.038,particleRate:0.82}
      case "comet": return {label:"FLOWING",layoutScale:new vec3(1.52,1.34,1.43),floatAmplitude:1.85,floatSpeed:0.58,lateralAmplitude:0.52,starScale:0.76,linkAlpha:0.036,particleRate:0.96}
      case "muse": return {label:"ASYMMETRIC",layoutScale:new vec3(1.46,1.43,1.51),floatAmplitude:1.5,floatSpeed:0.44,lateralAmplitude:0.55,starScale:0.79,linkAlpha:0.034,particleRate:0.74}
      default: return {label:"CALM",layoutScale:new vec3(1.44,1.44,1.44),floatAmplitude:1.42,floatSpeed:0.48,lateralAmplitude:0.38,starScale:0.80,linkAlpha:0.039,particleRate:0.78}
    }
  }

  private paletteFor(color: Hey_PresenceColor): Palette {
    switch (color) {
      case "rose": return {dominant:new vec4(1,0.48,0.68,1),secondary:new vec4(0.72,0.53,1,1),highlight:new vec4(1,0.79,0.69,1)}
      case "sage": return {dominant:new vec4(0.42,0.92,0.68,1),secondary:new vec4(0.36,0.88,0.95,1),highlight:new vec4(0.93,0.88,0.53,1)}
      case "lilac": return {dominant:new vec4(0.72,0.54,1,1),secondary:new vec4(0.45,0.68,1,1),highlight:new vec4(1,0.62,0.84,1)}
      case "sky": return {dominant:new vec4(0.39,0.73,1,1),secondary:new vec4(0.33,0.91,0.98,1),highlight:new vec4(1,0.58,0.80,1)}
      default: return {dominant:new vec4(1,0.76,0.29,1),secondary:new vec4(1,0.52,0.48,1),highlight:new vec4(1,0.90,0.68,1)}
    }
  }

  private additiveMaterial(asset: Material): Material {
    const material = asset.clone()
    material.mainPass.blendMode = BlendMode.Add
    material.mainPass.depthWrite = false
    material.mainPass.twoSided = true
    return material
  }

  private defaultPosition(index: number): vec3 {
    const column = index % 4
    const row = Math.floor(index / 4)
    return new vec3((column - 1.5) * 36, -16 + row * 32, -105 - (row % 2) * 10)
  }

  private updateArrivalReturn(deltaTime: number): void {
    if (this.arrivalReturnProgress <= 0 || !this.arrivalReturnStart || !this.arrivalReturnPosition) return
    this.arrivalReturnProgress = Math.min(1, this.arrivalReturnProgress + deltaTime / 0.85)
    const t = 1 - Math.pow(1 - this.arrivalReturnProgress, 3)
    this.root.getTransform().setWorldPosition(vec3.lerp(this.arrivalReturnStart, this.arrivalReturnPosition, t))
    if (this.arrivalReturnProgress >= 1) {
      this.root.getTransform().setWorldPosition(this.arrivalReturnPosition)
      this.arrivalReturnPosition = null
      this.arrivalReturnStart = null
      this.arrivalReturnProgress = 0
    }
  }

  private logGrowth(): void {
    const links = Math.min(
      MAX_LINKS,
      Math.max(0, this.pendingStarCount - 1) + Math.min(2, Math.floor(this.growthAmount * 3)),
    )
    console.log(
      "[Hey_PresenceVisual] RELATIONSHIP_GROWTH senderKey=" + this.senderKey
      + " history=" + this.historyCount + " growth=" + this.growthAmount.toFixed(2)
      + " stars=" + this.pendingStarCount + " links=" + links,
    )
  }

  private storageKey(key: string): string {
    return "Hey_PresencePosition_" + key.replace(/[^a-zA-Z0-9_-]/g, "_")
  }
  private loadPosition(key: string): vec3 | null {
    const store = global.persistentStorageSystem.store
    const name = this.storageKey(key)
    return store && store.has(name) ? store.getVec3(name) : null
  }
  private savePosition(key: string, position: vec3): void {
    const store = global.persistentStorageSystem.store
    if (store) store.putVec3(this.storageKey(key), position)
  }
  private stablePhase(key: string, index: number): number {
    let hash = 17 + index * 31
    for (let i = 0; i < key.length; i++) hash = (hash * 33 + key.charCodeAt(i)) % 10007
    return hash / 10007 * Math.PI * 2
  }
  private withAlpha(color: vec4, alpha: number): vec4 {
    return new vec4(color.x, color.y, color.z, alpha)
  }
  private mixColor(a: vec4, b: vec4, amount: number): vec4 {
    const t = this.clamp01(amount)
    return new vec4(
      a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t,
    )
  }
  private clamp01(value: number): number { return Math.max(0, Math.min(value, 1)) }
  private safeName(value: string): string {
    const safe = value.replace(/[^a-zA-Z0-9_-]/g, "_")
    return safe.length > 0 ? safe : "Someone"
  }
}
