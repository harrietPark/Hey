import TrackedHand from "SpectaclesInteractionKit.lspkg/Providers/HandInputData/TrackedHand"
import WorldCameraFinderProvider from "SpectaclesInteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"

import {Hey_RelayGesture} from "./Hey_RelayData"

type LongFinger = {
  knuckle: vec3
  mid: vec3
  upper: vec3
  tip: vec3
}

export type Hey_GestureMatch = {
  matched: boolean
  confidence: number
  evidence: string
}

/**
 * Classifies the three non-contact Relay poses from normalized SIK hand joints.
 * High Five deliberately stays in Hey_Main because its production contract
 * is PalmState.Flat plus palm position/contact, not a static pose classifier.
 */
export class Hey_GestureRecognizer {
  private readonly worldCamera = WorldCameraFinderProvider.getInstance()

  public match(hand: TrackedHand, gesture: Hey_RelayGesture): Hey_GestureMatch {
    if (!hand || !hand.isTracked()) {
      return {matched: false, confidence: 0, evidence: "not-tracked"}
    }

    const palmCenter = hand.getPalmCenter()
    if (palmCenter === null) {
      return {matched: false, confidence: 0, evidence: "no-palm-center"}
    }

    const palmWidth = Math.max(hand.indexKnuckle.position.distance(hand.pinkyKnuckle.position), 0.01)
    const wrist = hand.wrist.position
    const index = this.longFinger(hand.indexKnuckle.position, hand.indexMidJoint.position,
      hand.indexUpperJoint.position, hand.indexTip.position)
    const middle = this.longFinger(hand.middleKnuckle.position, hand.middleMidJoint.position,
      hand.middleUpperJoint.position, hand.middleTip.position)
    const ring = this.longFinger(hand.ringKnuckle.position, hand.ringMidJoint.position,
      hand.ringUpperJoint.position, hand.ringTip.position)
    const pinky = this.longFinger(hand.pinkyKnuckle.position, hand.pinkyMidJoint.position,
      hand.pinkyUpperJoint.position, hand.pinkyTip.position)

    const indexExtended = this.isExtended(index, wrist)
    const middleExtended = this.isExtended(middle, wrist)
    const ringExtended = this.isExtended(ring, wrist)
    const pinkyExtended = this.isExtended(pinky, wrist)
    const indexFolded = this.isFolded(index, wrist)
    const middleFolded = this.isFolded(middle, wrist)
    const ringFolded = this.isFolded(ring, wrist)
    const pinkyFolded = this.isFolded(pinky, wrist)

    const thumbTip = hand.thumbTip.position
    const thumbKnuckle = hand.thumbKnuckle.position
    const thumbLengthRatio = thumbTip.distance(wrist) / Math.max(thumbKnuckle.distance(wrist), 0.01)
    const thumbExtended = thumbLengthRatio > 1.36
    const cameraUp = this.worldCamera.up()

    if (gesture === Hey_RelayGesture.FingerHeart) {
      const tipGap = thumbTip.distance(hand.indexTip.position) / palmWidth
      // Webcam landmarking often puts the thumb tip against the side of the
      // index fingertip instead of reporting coincident tips. Measure against
      // the complete distal index segment so both common finger-heart variants
      // resolve to the same normalized geometry.
      const thumbToIndexDistal = this.distancePointToSegment(
        thumbTip,
        hand.indexUpperJoint.position,
        hand.indexTip.position,
      ) / palmWidth
      const heartGap = Math.min(tipGap, thumbToIndexDistal)
      const curledBaseCount = Number(middleFolded) + Number(ringFolded) + Number(pinkyFolded)
      const extendedBaseCount = Number(middleExtended) + Number(ringExtended) + Number(pinkyExtended)
      const baseMakesHeart = curledBaseCount >= 2 && extendedBaseCount <= 1
      const indexMakesHeart = !indexExtended || heartGap < 0.48
      const matched = heartGap < 0.82 && baseMakesHeart && indexMakesHeart
      const proximityScore = this.clamp01((1.08 - heartGap) / 0.72)
      const poseScore = this.clamp01((curledBaseCount - 1) / 2)
      const confidence = matched
        ? 0.7 + 0.2 * proximityScore + 0.1 * poseScore
        : 0.55 * proximityScore * poseScore
      return {
        matched,
        confidence,
        evidence: `heartGap=${heartGap.toFixed(2)} tipGap=${tipGap.toFixed(2)}`
          + ` distalGap=${thumbToIndexDistal.toFixed(2)}`
          + ` curled=${curledBaseCount}/3 extended=${extendedBaseCount}/3`
          + ` indexExtended=${indexExtended}`,
      }
    }

    if (gesture === Hey_RelayGesture.Victory) {
      const tipSeparation = hand.indexTip.position.distance(hand.middleTip.position) / palmWidth
      const matched = indexExtended && middleExtended && ringFolded && pinkyFolded && tipSeparation > 0.42
      const confidence = matched ? 0.78 + 0.22 * this.clamp01((tipSeparation - 0.42) / 0.55) : 0
      return {
        matched,
        confidence,
        evidence: `spread=${tipSeparation.toFixed(2)} extended=${indexExtended}/${middleExtended}`
          + ` folded=${ringFolded}/${pinkyFolded}`,
      }
    }

    if (gesture === Hey_RelayGesture.ThumbsUp) {
      const thumbVector = thumbTip.sub(thumbKnuckle)
      const thumbLength = Math.max(Math.sqrt(thumbVector.dot(thumbVector)), 0.01)
      const thumbUp = thumbVector.dot(cameraUp) / thumbLength
      const longFingersFolded = indexFolded && middleFolded && ringFolded && pinkyFolded
      const matched = thumbExtended && thumbUp > 0.52 && longFingersFolded
      const confidence = matched ? 0.76 + 0.24 * this.clamp01((thumbUp - 0.52) / 0.42) : 0
      return {
        matched,
        confidence,
        evidence: `thumbUp=${thumbUp.toFixed(2)} thumbRatio=${thumbLengthRatio.toFixed(2)}`
          + ` folded=${longFingersFolded}`,
      }
    }

    return {matched: false, confidence: 0, evidence: "high-five-contact-owned-by-main"}
  }

  private longFinger(knuckle: vec3, mid: vec3, upper: vec3, tip: vec3): LongFinger {
    return {knuckle, mid, upper, tip}
  }

  private isExtended(finger: LongFinger, wrist: vec3): boolean {
    const pipStraight = this.straightness(finger.knuckle, finger.mid, finger.upper)
    const dipStraight = this.straightness(finger.mid, finger.upper, finger.tip)
    const tipRatio = finger.tip.distance(wrist) / Math.max(finger.mid.distance(wrist), 0.01)
    return pipStraight > 0.73 && dipStraight > 0.68 && tipRatio > 1.17
  }

  private isFolded(finger: LongFinger, wrist: vec3): boolean {
    const pipStraight = this.straightness(finger.knuckle, finger.mid, finger.upper)
    const tipRatio = finger.tip.distance(wrist) / Math.max(finger.mid.distance(wrist), 0.01)
    return pipStraight < 0.64 || tipRatio < 1.08
  }

  /** 1 is straight, 0 is a right-angle-or-tighter bend. */
  private straightness(start: vec3, joint: vec3, end: vec3): number {
    const incoming = start.sub(joint)
    const outgoing = end.sub(joint)
    const denominator = Math.max(
      Math.sqrt(incoming.dot(incoming)) * Math.sqrt(outgoing.dot(outgoing)),
      0.0001,
    )
    const cosine = incoming.dot(outgoing) / denominator
    return this.clamp01((-cosine + 0.05) / 0.95)
  }

  private distancePointToSegment(point: vec3, start: vec3, end: vec3): number {
    const segment = end.sub(start)
    const lengthSquared = segment.dot(segment)
    if (lengthSquared <= 0.0001) {
      return point.distance(start)
    }
    const projection = Math.max(0, Math.min(point.sub(start).dot(segment) / lengthSquared, 1))
    return point.distance(start.add(segment.uniformScale(projection)))
  }

  private clamp01(value: number): number {
    return Math.max(0, Math.min(value, 1))
  }
}
