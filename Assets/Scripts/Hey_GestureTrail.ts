import {Hey_RelayGesture} from "./Hey_RelayData"

type TrailParticle = {
  root: SceneObject
  material: Material
  phase: number
}

/** Sender-colored phantom trail and restrained gesture-specific success release. */
export class Hey_GestureTrail {
  public readonly root: SceneObject

  private readonly particles: TrailParticle[] = []
  private readonly ring: SceneObject
  private readonly ringMaterial: Material
  private readonly palmFocus: SceneObject
  private readonly palmFocusMaterial: Material
  private readonly palmGuideRing: SceneObject
  private readonly palmGuideMaterial: Material
  private readonly heartLeft: SceneObject
  private readonly heartLeftMaterial: Material
  private readonly heartRight: SceneObject
  private readonly heartRightMaterial: Material
  private readonly heartTipLeft: SceneObject
  private readonly heartTipLeftMaterial: Material
  private readonly heartTipRight: SceneObject
  private readonly heartTipRightMaterial: Material
  private readonly peaceLeft: SceneObject
  private readonly peaceLeftMaterial: Material
  private readonly peaceLeftHalo: SceneObject
  private readonly peaceLeftHaloMaterial: Material
  private readonly peaceRight: SceneObject
  private readonly peaceRightMaterial: Material
  private readonly peaceRightHalo: SceneObject
  private readonly peaceRightHaloMaterial: Material
  private readonly peaceTipLeft: SceneObject
  private readonly peaceTipLeftMaterial: Material
  private readonly peaceTipRight: SceneObject
  private readonly peaceTipRightMaterial: Material
  private readonly thumbTrace: SceneObject
  private readonly thumbTraceMaterial: Material
  private readonly thumbHalo: SceneObject
  private readonly thumbHaloMaterial: Material
  private readonly thumbTip: SceneObject
  private readonly thumbTipMaterial: Material
  private readonly atmosphereRoot: SceneObject
  private readonly atmosphereAsset: VFXAsset
  private gesture = Hey_RelayGesture.HighFive
  private progress = 0
  private elapsed = 0
  private releasing = false
  private handVisible = false
  private tint = new vec4(0.96, 0.78, 0.34, 1)
  private originLocal = new vec3(-18, -6, -14)

  constructor(parent: SceneObject, glowMaterialAsset: Material, atmosphereVfxAsset: VFXAsset) {
    this.root = global.scene.createSceneObject("Hey_GestureTrail")
    this.root.setParent(parent)
    const sphere = this.buildSphereMesh(5, 7)
    for (let index = 0; index < 5; index++) {
      const material = glowMaterialAsset.clone()
      material.mainPass.blendMode = BlendMode.Add
      material.mainPass.depthWrite = false
      material.mainPass.twoSided = true
      const root = this.addMesh(`Hey_GestureTrailParticle_${index + 1}`, sphere, material)
      root.getTransform().setLocalScale(new vec3(0.7, 0.7, 0.7))
      this.particles.push({root, material, phase: index * 0.73})
    }
    this.ringMaterial = glowMaterialAsset.clone()
    this.ringMaterial.mainPass.blendMode = BlendMode.Add
    this.ringMaterial.mainPass.depthWrite = false
    this.ringMaterial.mainPass.twoSided = true
    this.ring = this.addMesh("Hey_GestureSuccessWave", this.buildTorusMesh(), this.ringMaterial)

    this.palmFocusMaterial = glowMaterialAsset.clone()
    this.palmFocusMaterial.mainPass.blendMode = BlendMode.Add
    this.palmFocusMaterial.mainPass.depthWrite = false
    this.palmFocusMaterial.mainPass.twoSided = true
    this.palmFocus = this.addMesh(
      "Hey_GhostPalmContactCore",
      this.buildSphereMesh(8, 12),
      this.palmFocusMaterial,
    )
    this.palmFocus.getTransform().setLocalPosition(new vec3(0, -0.8, 0.7))

    this.palmGuideMaterial = glowMaterialAsset.clone()
    this.palmGuideMaterial.mainPass.blendMode = BlendMode.Add
    this.palmGuideMaterial.mainPass.depthWrite = false
    this.palmGuideMaterial.mainPass.twoSided = true
    this.palmGuideRing = this.addMesh(
      "Hey_GhostPalmGuideRing",
      this.buildTorusMesh(),
      this.palmGuideMaterial,
    )
    this.palmGuideRing.getTransform().setLocalPosition(new vec3(0, -0.8, 0.9))

    this.heartLeftMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.heartLeft = this.addMesh(
      "Hey_FingerHeartLightFragmentLeft",
      this.buildHeartFragmentMesh(true),
      this.heartLeftMaterial,
    )
    this.heartRightMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.heartRight = this.addMesh(
      "Hey_FingerHeartLightFragmentRight",
      this.buildHeartFragmentMesh(false),
      this.heartRightMaterial,
    )
    const fingertipMesh = this.buildSphereMesh(8, 12)
    this.heartTipLeftMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.heartTipLeft = this.addMesh(
      "Hey_FingerHeartThumbTipLight",
      fingertipMesh,
      this.heartTipLeftMaterial,
    )
    this.heartTipRightMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.heartTipRight = this.addMesh(
      "Hey_FingerHeartIndexTipLight",
      fingertipMesh,
      this.heartTipRightMaterial,
    )

    this.peaceLeftMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceLeft = this.addMesh(
      "Hey_PeaceIndexLightTrace",
      this.buildRibbonTraceMesh([
        new vec2(-0.25, -2.1),
        new vec2(-0.65, -0.4),
        new vec2(-1.25, 1.45),
        new vec2(-2.35, 3.55),
      ], 0.17, 2.0),
      this.peaceLeftMaterial,
    )
    this.peaceLeftHaloMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceLeftHalo = this.addMesh(
      "Hey_PeaceIndexLightHalo",
      this.buildRibbonTraceMesh([
        new vec2(-0.25, -2.1),
        new vec2(-0.65, -0.4),
        new vec2(-1.25, 1.45),
        new vec2(-2.35, 3.55),
      ], 0.34, 2.0),
      this.peaceLeftHaloMaterial,
    )
    this.peaceRightMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceRight = this.addMesh(
      "Hey_PeaceMiddleLightTrace",
      this.buildRibbonTraceMesh([
        new vec2(0.25, -2.1),
        new vec2(0.65, -0.35),
        new vec2(1.3, 1.5),
        new vec2(2.25, 3.35),
      ], 0.17, 2.0),
      this.peaceRightMaterial,
    )
    this.peaceRightHaloMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceRightHalo = this.addMesh(
      "Hey_PeaceMiddleLightHalo",
      this.buildRibbonTraceMesh([
        new vec2(0.25, -2.1),
        new vec2(0.65, -0.35),
        new vec2(1.3, 1.5),
        new vec2(2.25, 3.35),
      ], 0.34, 2.0),
      this.peaceRightHaloMaterial,
    )
    this.peaceTipLeftMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceTipLeft = this.addMesh("Hey_PeaceIndexTipLight", fingertipMesh, this.peaceTipLeftMaterial)
    this.peaceTipRightMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.peaceTipRight = this.addMesh("Hey_PeaceMiddleTipLight", fingertipMesh, this.peaceTipRightMaterial)

    this.thumbTraceMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.thumbTrace = this.addMesh(
      "Hey_ThumbsUpLightTrace",
      this.buildRibbonTraceMesh([
        new vec2(-0.65, -2.7),
        new vec2(-0.45, -1.15),
        new vec2(-0.1, 0.45),
        new vec2(0.45, 2.25),
        new vec2(0.68, 3.75),
      ], 0.22, 2.15),
      this.thumbTraceMaterial,
    )
    this.thumbHaloMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.thumbHalo = this.addMesh(
      "Hey_ThumbsUpLightHalo",
      this.buildRibbonTraceMesh([
        new vec2(-0.65, -2.7),
        new vec2(-0.45, -1.15),
        new vec2(-0.1, 0.45),
        new vec2(0.45, 2.25),
        new vec2(0.68, 3.75),
      ], 0.42, 2.15),
      this.thumbHaloMaterial,
    )
    this.thumbTipMaterial = this.makeAdditiveMaterial(glowMaterialAsset)
    this.thumbTip = this.addMesh(
      "Hey_ThumbsUpTipLight",
      fingertipMesh,
      this.thumbTipMaterial,
    )

    this.atmosphereRoot = global.scene.createSceneObject("Hey_GhostGestureAtmosphere")
    this.atmosphereRoot.setParent(this.root)
    this.atmosphereAsset = atmosphereVfxAsset.clone()
    const atmosphere = this.atmosphereRoot.createComponent("Component.VFXComponent") as VFXComponent
    atmosphere.asset = this.atmosphereAsset
    atmosphere.emitting = true
    atmosphere.cullingBoundsSize = new vec3(34, 34, 34)
    this.reset(Hey_RelayGesture.HighFive, this.tint)
  }

  public reset(gesture: Hey_RelayGesture, tint: vec4): void {
    this.gesture = gesture
    this.tint = tint
    this.progress = 0
    this.elapsed = 0
    this.releasing = false
    this.handVisible = false
    this.root.enabled = true
    this.ring.enabled = false
    this.ring.getTransform().setLocalScale(vec3.one())
    for (const particle of this.particles) particle.root.enabled = true
    const isHighFive = gesture === Hey_RelayGesture.HighFive
    const isFingerHeart = gesture === Hey_RelayGesture.FingerHeart
    const isPeace = gesture === Hey_RelayGesture.Victory
    const isThumbsUp = gesture === Hey_RelayGesture.ThumbsUp
    this.palmFocus.enabled = isHighFive
    this.palmGuideRing.enabled = isHighFive
    this.heartLeft.enabled = isFingerHeart
    this.heartRight.enabled = isFingerHeart
    this.heartTipLeft.enabled = isFingerHeart
    this.heartTipRight.enabled = isFingerHeart
    // The old V-shaped ribbons read as tracking/debug lines. Keep their
    // objects internal for compatibility, but never render them.
    this.peaceLeft.enabled = false
    this.peaceLeftHalo.enabled = false
    this.peaceRight.enabled = false
    this.peaceRightHalo.enabled = false
    this.peaceTipLeft.enabled = isPeace
    this.peaceTipRight.enabled = isPeace
    // Recognition still uses the prefab carrier; the technical upward trace is hidden.
    this.thumbTrace.enabled = false
    this.thumbHalo.enabled = false
    this.thumbTip.enabled = isThumbsUp
    this.atmosphereRoot.enabled = true
    const partner = this.relatedHue(tint)
    this.atmosphereAsset.properties.particleColorA = new vec4(tint.x, tint.y, tint.z, 0.17)
    this.atmosphereAsset.properties.particleColorB = new vec4(partner.x, partner.y, partner.z, 0.12)
    this.atmosphereAsset.playRate = 0.48
    this.applyTint(0.12)
  }

  /** Starts the emotional trace at the sender Presence and ends at the gesture. */
  public setOrigin(worldOrigin: vec3): void {
    this.originLocal = this.root.getTransform().getInvertedWorldTransform().multiplyPoint(worldOrigin)
  }

  public setProgress(progress: number): void {
    if (!this.releasing) this.progress = Math.max(0, Math.min(progress, 1))
  }

  public setHighFiveInteraction(handVisible: boolean, progress: number): void {
    this.handVisible = handVisible
    this.setProgress(progress)
  }

  public release(): void {
    this.releasing = true
    this.elapsed = 0
    this.ring.enabled = this.gesture === Hey_RelayGesture.HighFive
  }

  public hide(): void {
    this.root.enabled = false
  }

  public update(time: number, deltaTime: number): void {
    if (!this.root.enabled) return
    if (this.releasing) {
      this.elapsed += deltaTime
      this.updateRelease()
      return
    }
    this.elapsed += deltaTime
    const pulse = 0.5 + 0.5 * Math.sin(time * (1.5 + this.progress * 4))
    this.applyTint(0.035 + this.progress * 0.085 + pulse * this.progress * 0.04)
    const arrival = Math.min(this.elapsed / 0.95, 1)
    for (let index = 0; index < this.particles.length; index++) {
      const particle = this.particles[index]
      const restingU = (index + 1) / (this.particles.length + 1)
      const u = Math.min(restingU + 0.018 * Math.sin(time * 0.48 + particle.phase), 1)
      particle.root.enabled = arrival >= restingU * 0.82
      particle.root.getTransform().setLocalPosition(this.curvedTracePoint(u))
      const scale = 0.10 + this.progress * 0.10 + pulse * 0.025
      particle.root.getTransform().setLocalScale(new vec3(scale, scale, scale))
    }
    this.updatePalmFocus(time, pulse, arrival)
    this.updateFingerHeart(time, pulse, arrival)
    this.updatePeace(time, pulse, arrival)
    this.updateThumbsUp(time, pulse, arrival)
  }

  private updateRelease(): void {
    const t = Math.min(this.elapsed / 0.7, 1)
    const eased = 1 - Math.pow(1 - t, 3)
    const ringScale = 1 + eased * 5.2
    this.ring.getTransform().setLocalScale(new vec3(ringScale, ringScale, ringScale))
    this.ringMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, 0.30 * (1 - t))
    this.palmFocusMaterial.mainPass.baseColor = new vec4(
      this.tint.x,
      this.tint.y,
      this.tint.z,
      0.32 * (1 - t),
    )
    const hot = this.relatedHue(this.tint)
    this.palmGuideMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, 0.42 * (1 - t))
    const focusScale = 1.7 + eased * 1.8
    this.palmFocus.getTransform().setLocalScale(new vec3(focusScale, focusScale, 0.16))
    const guideScale = 2.7 + eased * 3.2
    this.palmGuideRing.getTransform().setLocalScale(new vec3(guideScale, guideScale, guideScale))
    this.atmosphereAsset.playRate = 1.2 + 0.8 * (1 - t)
    if (this.gesture === Hey_RelayGesture.FingerHeart) {
      const heartScale = 0.54 + 0.34 * Math.sin(Math.PI * Math.min(t * 1.35, 1)) + eased * 0.18
      this.heartLeft.getTransform().setLocalPosition(new vec3(-0.025 * (1 - eased), 2.25, 0.9))
      this.heartRight.getTransform().setLocalPosition(new vec3(0.025 * (1 - eased), 2.25, 0.9))
      this.heartLeft.getTransform().setLocalScale(new vec3(heartScale, heartScale, heartScale))
      this.heartRight.getTransform().setLocalScale(new vec3(heartScale, heartScale, heartScale))
      const hot = this.relatedHue(this.tint)
      const alpha = 0.56 * (1 - t * t * t)
      this.heartLeftMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, alpha)
      this.heartRightMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, alpha)
      const tipAlpha = 0.32 * (1 - t)
      this.heartTipLeftMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, tipAlpha)
      this.heartTipRightMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, tipAlpha)
    }
    if (this.gesture === Hey_RelayGesture.Victory) {
      const shimmer = 0.48 * (1 - t * t)
      const lift = eased * 0.52
      this.peaceTipLeft.getTransform().setLocalPosition(new vec3(-2.0 - eased * 0.16, 5.25 + lift, 1.0))
      this.peaceTipRight.getTransform().setLocalPosition(new vec3(1.95 + eased * 0.16, 5.1 + lift, 1.0))
      this.peaceTipLeftMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, shimmer * 0.55)
      this.peaceTipRightMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, shimmer * 0.55)
    }
    if (this.gesture === Hey_RelayGesture.ThumbsUp) {
      const lift = eased * 2.3
      this.thumbTip.getTransform().setLocalPosition(new vec3(-1.5, 5.4 + lift, 1.0))
      const alpha = 0.52 * (1 - t * t)
      this.thumbTipMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, alpha * 0.82)
    }
    for (let index = 0; index < this.particles.length; index++) {
      const particle = this.particles[index]
      const restingU = (index + 1) / (this.particles.length + 1)
      particle.root.getTransform().setLocalPosition(this.curvedTracePoint(restingU * (1 - eased)))
      const scale = Math.max(0.01, (1 - t) * 0.75)
      particle.root.getTransform().setLocalScale(new vec3(scale, scale, scale))
      particle.material.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, 0.30 * (1 - t))
    }
    if (t >= 1) this.root.enabled = false
  }

  private updatePalmFocus(time: number, pulse: number, arrival: number): void {
    if (this.gesture !== Hey_RelayGesture.HighFive) return
    const wake = this.handVisible ? 1 : 0
    const coherence = Math.min(1, this.progress + wake * 0.12)
    const focusScale = 1.05 + coherence * 0.58 + pulse * (0.06 + coherence * 0.10)
    this.palmFocus.getTransform().setLocalScale(new vec3(focusScale, focusScale, 0.18))
    this.palmFocusMaterial.mainPass.baseColor = new vec4(
      this.tint.x,
      this.tint.y,
      this.tint.z,
      arrival * (0.15 + coherence * 0.19 + pulse * (0.015 + coherence * 0.045)),
    )

    // The ring contracts toward the physical contact point as the real palm nears.
    const ringScale = 4.05 - coherence * 1.65 + 0.08 * Math.sin(time * 1.25)
    this.palmGuideRing.getTransform().setLocalScale(new vec3(ringScale, ringScale, ringScale))
    const hot = this.relatedHue(this.tint)
    this.palmGuideMaterial.mainPass.baseColor = new vec4(
      hot.x,
      hot.y,
      hot.z,
      arrival * (0.19 + wake * 0.065 + coherence * 0.28),
    )
    this.atmosphereAsset.playRate = 0.48 + wake * 0.22 + coherence * 0.58
  }

  private updateFingerHeart(time: number, pulse: number, arrival: number): void {
    if (this.gesture !== Hey_RelayGesture.FingerHeart) return
    const coherence = this.progress
    const separation = 0.12 + (1 - coherence) * 0.14
    const breathing = 1 + 0.025 * Math.sin(time * 1.25)
    const heartScale = breathing * (0.42 + coherence * 0.12)
    this.heartLeft.getTransform().setLocalPosition(new vec3(-separation, 2.25, 0.9))
    this.heartRight.getTransform().setLocalPosition(new vec3(separation, 2.25, 0.9))
    this.heartLeft.getTransform().setLocalScale(new vec3(heartScale, heartScale, heartScale))
    this.heartRight.getTransform().setLocalScale(new vec3(heartScale, heartScale, heartScale))

    const hot = this.relatedHue(this.tint)
    const fragmentAlpha = arrival * (0.24 + coherence * 0.32 + pulse * coherence * 0.06)
    this.heartLeftMaterial.mainPass.baseColor = new vec4(
      this.tint.x,
      this.tint.y,
      this.tint.z,
      fragmentAlpha,
    )
    this.heartRightMaterial.mainPass.baseColor = new vec4(
      hot.x,
      hot.y,
      hot.z,
      fragmentAlpha,
    )

    // Only the two meaningful fingertips receive landmarks; the anatomical hand
    // remains a nearly invisible carrier behind the heart-in-the-making.
    const tipSpread = 0.18 - coherence * 0.08
    this.heartTipLeft.getTransform().setLocalPosition(new vec3(-tipSpread, 2.72, 1.0))
    this.heartTipRight.getTransform().setLocalPosition(new vec3(tipSpread, 2.72, 1.0))
    const tipScale = 0.15 + coherence * 0.07 + pulse * 0.015
    this.heartTipLeft.getTransform().setLocalScale(new vec3(tipScale, tipScale, tipScale))
    this.heartTipRight.getTransform().setLocalScale(new vec3(tipScale, tipScale, tipScale))
    const tipAlpha = arrival * (0.18 + coherence * 0.28)
    this.heartTipLeftMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, tipAlpha)
    this.heartTipRightMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, tipAlpha)
    this.atmosphereAsset.playRate = 0.44 + coherence * 0.7
  }

  private updatePeace(time: number, pulse: number, arrival: number): void {
    if (this.gesture !== Hey_RelayGesture.Victory) return
    const coherence = this.progress
    const hot = this.relatedHue(this.tint)
    const spread = (1 - coherence) * 0.12
    const alpha = arrival * (0.18 + coherence * 0.32 + pulse * coherence * 0.05)
    const tipScale = 0.16 + coherence * 0.10 + pulse * 0.015
    this.peaceTipLeft.getTransform().setLocalPosition(new vec3(-2.0 - spread, 5.25, 1.0))
    this.peaceTipRight.getTransform().setLocalPosition(new vec3(1.95 + spread, 5.1, 1.0))
    this.peaceTipLeft.getTransform().setLocalScale(new vec3(tipScale, tipScale, tipScale))
    this.peaceTipRight.getTransform().setLocalScale(new vec3(tipScale, tipScale, tipScale))
    this.peaceTipLeftMaterial.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, alpha)
    this.peaceTipRightMaterial.mainPass.baseColor = new vec4(hot.x, hot.y, hot.z, alpha)
    this.atmosphereAsset.playRate = 0.43 + coherence * 0.62
  }

  private updateThumbsUp(time: number, pulse: number, arrival: number): void {
    if (this.gesture !== Hey_RelayGesture.ThumbsUp) return
    const coherence = this.progress
    const hot = this.relatedHue(this.tint)
    const rise = coherence * 0.42
    const tipY = 5.4 + rise
    this.thumbTip.getTransform().setLocalPosition(new vec3(-1.5, tipY, 1.0))
    const tipScale = 0.18 + coherence * 0.12 + pulse * 0.018
    this.thumbTip.getTransform().setLocalScale(new vec3(tipScale, tipScale, tipScale))
    this.thumbTipMaterial.mainPass.baseColor = new vec4(
      hot.x,
      hot.y,
      hot.z,
      arrival * (0.20 + coherence * 0.34),
    )
    this.atmosphereAsset.playRate = 0.42 + coherence * 0.68
  }

  private applyTint(alpha: number): void {
    for (const particle of this.particles) {
      particle.material.mainPass.baseColor = new vec4(this.tint.x, this.tint.y, this.tint.z, alpha)
    }
  }

  private relatedHue(color: vec4): vec4 {
    return new vec4(
      Math.min(1, color.x * 0.72 + 0.38),
      Math.min(1, color.y * 0.68 + 0.18),
      Math.min(1, color.z * 0.82 + 0.26),
      1,
    )
  }

  private makeAdditiveMaterial(asset: Material): Material {
    const material = asset.clone()
    material.mainPass.blendMode = BlendMode.Add
    material.mainPass.depthWrite = false
    material.mainPass.twoSided = true
    return material
  }

  private curvedTracePoint(u: number): vec3 {
    const t = Math.max(0, Math.min(u, 1))
    const inverse = 1 - t
    const midpoint = this.originLocal.uniformScale(0.5).add(new vec3(0, 5.5, 2.5))
    return this.originLocal.uniformScale(inverse * inverse)
      .add(midpoint.uniformScale(2 * inverse * t))
  }

  private addMesh(name: string, mesh: RenderMesh, material: Material): SceneObject {
    const root = global.scene.createSceneObject(name)
    root.setParent(this.root)
    const visual = root.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    visual.mesh = mesh
    visual.clearMaterials()
    visual.addMaterial(material)
    return root
  }

  private buildSphereMesh(verticalSegments: number, radialSegments: number): RenderMesh {
    const vertices: number[] = []
    const indices: number[] = []
    for (let y = 0; y <= verticalSegments; y++) {
      const theta = y / verticalSegments * Math.PI
      for (let radial = 0; radial <= radialSegments; radial++) {
        const phi = radial / radialSegments * Math.PI * 2
        const normal = new vec3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi))
        vertices.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z)
      }
    }
    for (let y = 0; y < verticalSegments; y++) {
      for (let radial = 0; radial < radialSegments; radial++) {
        const a = y * (radialSegments + 1) + radial
        const b = a + radialSegments + 1
        indices.push(a, a + 1, b + 1, a, b + 1, b)
      }
    }
    return this.makeMesh(vertices, indices)
  }

  private buildTorusMesh(): RenderMesh {
    const vertices: number[] = []
    const indices: number[] = []
    const segments = 28
    const sides = 5
    for (let segment = 0; segment <= segments; segment++) {
      const u = segment / segments * Math.PI * 2
      for (let side = 0; side <= sides; side++) {
        const v = side / sides * Math.PI * 2
        const radius = 1.2 + Math.cos(v) * 0.12
        const normal = new vec3(Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v))
        vertices.push(Math.cos(u) * radius, Math.sin(u) * radius, Math.sin(v) * 0.12, normal.x, normal.y, normal.z)
      }
    }
    for (let segment = 0; segment < segments; segment++) {
      for (let side = 0; side < sides; side++) {
        const a = segment * (sides + 1) + side
        const b = a + sides + 1
        indices.push(a, a + 1, b + 1, a, b + 1, b)
      }
    }
    return this.makeMesh(vertices, indices)
  }

  private buildHeartFragmentMesh(left: boolean): RenderMesh {
    const vertices: number[] = []
    const indices: number[] = []
    const segments = 18
    const visualScale = 1.7
    const width = 0.10 * visualScale
    const sign = left ? -1 : 1
    for (let index = 0; index <= segments; index++) {
      const t = index / segments
      const inverse = 1 - t
      const x = sign * (
        inverse * inverse * inverse * 0.12
        + 3 * inverse * inverse * t * 2.75
        + 3 * inverse * t * t * 3.05
        + t * t * t * 0.12
      )
      const y = inverse * inverse * inverse * 1.65
        + 3 * inverse * inverse * t * 3.05
        + 3 * inverse * t * t * 0.10
        + t * t * t * -2.45
      const nextT = Math.min(1, t + 0.01)
      const nextInverse = 1 - nextT
      const nextX = sign * (
        nextInverse * nextInverse * nextInverse * 0.12
        + 3 * nextInverse * nextInverse * nextT * 2.75
        + 3 * nextInverse * nextT * nextT * 3.05
        + nextT * nextT * nextT * 0.12
      )
      const nextY = nextInverse * nextInverse * nextInverse * 1.65
        + 3 * nextInverse * nextInverse * nextT * 3.05
        + 3 * nextInverse * nextT * nextT * 0.10
        + nextT * nextT * nextT * -2.45
      const tangentX = nextX - x
      const tangentY = nextY - y
      const length = Math.max(0.0001, Math.sqrt(tangentX * tangentX + tangentY * tangentY))
      const normalX = -tangentY / length
      const normalY = tangentX / length
      vertices.push(
        x * visualScale + normalX * width, y * visualScale + normalY * width, 0, 0, 0, 1,
        x * visualScale - normalX * width, y * visualScale - normalY * width, 0, 0, 0, 1,
      )
      if (index < segments) {
        const base = index * 2
        indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
      }
    }
    return this.makeMesh(vertices, indices)
  }

  private buildRibbonTraceMesh(points: vec2[], width: number, visualScale: number = 1): RenderMesh {
    const vertices: number[] = []
    const indices: number[] = []
    for (let index = 0; index < points.length; index++) {
      const previous = points[Math.max(0, index - 1)]
      const next = points[Math.min(points.length - 1, index + 1)]
      const tangentX = next.x - previous.x
      const tangentY = next.y - previous.y
      const length = Math.max(0.0001, Math.sqrt(tangentX * tangentX + tangentY * tangentY))
      const normalX = -tangentY / length
      const normalY = tangentX / length
      const taper = 0.58 + 0.42 * (index / Math.max(1, points.length - 1))
      vertices.push(
        (points[index].x + normalX * width * taper) * visualScale,
        (points[index].y + normalY * width * taper) * visualScale,
        0, 0, 0, 1,
        (points[index].x - normalX * width * taper) * visualScale,
        (points[index].y - normalY * width * taper) * visualScale,
        0, 0, 0, 1,
      )
      if (index < points.length - 1) {
        const base = index * 2
        indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
      }
    }
    return this.makeMesh(vertices, indices)
  }

  private makeMesh(vertices: number[], indices: number[]): RenderMesh {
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
}
