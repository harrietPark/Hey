import {Billboard} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Billboard/Billboard"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"

const NAME_WIDTH_CM = 17
const NAME_HEIGHT_CM = 4.8
const SOFT_SHADOW = new vec4(0.025, 0.02, 0.018, 0.42)

/**
 * Passive, backplate-free identity text resting beneath one Presence constellation.
 * It owns only the world-space name treatment; Presence state stays in Main/Visual.
 */
@component
export class Hey_PresenceNameUI extends BaseScriptComponent {
  private nameText!: Text
  private accent = new vec4(1, 0.8, 0.38, 1)
  private focused = false

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    this.sceneObject.createComponent(Billboard.getTypeName())

    const layout = this.sceneObject.createComponent(FlexLayout.getTypeName()) as FlexLayout
    layout.autoDiscoverItemsOnStart = false
    layout.width = NAME_WIDTH_CM
    layout.height = NAME_HEIGHT_CM
    layout.direction = FlexDirection.Column
    layout.justifyContent = FlexJustify.Center
    layout.alignItems = FlexAlign.Stretch

    const textRoot = global.scene.createSceneObject("Hey_PresenceNameText")
    textRoot.setParent(this.sceneObject)
    this.nameText = textRoot.createComponent("Component.Text") as Text
    this.nameText.text = "Someone"
    this.nameText.depthTest = true
    this.nameText.horizontalAlignment = HorizontalAlignment.Center
    this.nameText.verticalAlignment = VerticalAlignment.Center
    this.nameText.horizontalOverflow = HorizontalOverflow.Ellipsis
    this.nameText.verticalOverflow = VerticalOverflow.Overflow
    this.nameText.layoutRect = Rect.create(
      -NAME_WIDTH_CM / 2,
      NAME_WIDTH_CM / 2,
      -NAME_HEIGHT_CM / 2,
      NAME_HEIGHT_CM / 2,
    )
    this.nameText.outlineSettings.enabled = true
    this.nameText.outlineSettings.fill.color = SOFT_SHADOW
    this.nameText.outlineSettings.size = 0.065
    this.nameText.dropshadowSettings.enabled = true
    this.nameText.dropshadowSettings.fill.color = new vec4(0.025, 0.02, 0.018, 0.28)
    this.nameText.dropshadowSettings.offset = new vec2(0.035, -0.035)

    const item = textRoot.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = NAME_HEIGHT_CM
    item.alignSelf = FlexAlignSelf.Stretch
    layout.addItems([item])
  }

  public setIdentity(displayName: string, accent: vec4): void {
    const compact = this.compactName(displayName)
    this.accent = accent
    this.nameText.text = compact
    this.nameText.size = compact.length > 13 ? 52 : compact.length > 8 ? 62 : 72
    ;(this.nameText as Text & {weight?: number}).weight = 600
    this.applyVisualState()
  }

  public setFocused(focused: boolean): void {
    this.focused = focused
    this.applyVisualState()
  }

  private applyVisualState(): void {
    const alpha = this.focused ? 0.94 : 0.58
    this.nameText.textFill.color = new vec4(
      0.86 + this.accent.x * 0.14,
      0.84 + this.accent.y * 0.13,
      0.80 + this.accent.z * 0.16,
      alpha,
    )
    const scale = this.focused ? 1.04 : 1
    this.sceneObject.getTransform().setLocalScale(new vec3(scale, scale, scale))
  }

  private compactName(value: string): string {
    const trimmed = value.trim() || "Someone"
    return trimmed.length > 16 ? `${trimmed.slice(0, 15)}…` : trimmed
  }
}
