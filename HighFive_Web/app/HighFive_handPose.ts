export type HighFive_GestureId = "high-five" | "finger-heart" | "victory" | "thumbs-up"

export type HighFive_Point = {
  x: number
  y: number
  z?: number
  score?: number
  name?: string
}

export type HighFive_PoseResult = {
  valid: boolean
  message: string
  tone: "idle" | "adjust" | "ready"
  palmCenter: {x: number; y: number} | null
  handScale: number
  extendedFingers: number
}

const LONG_FINGERS = [
  {mcp: 5, pip: 6, dip: 7, tip: 8},
  {mcp: 9, pip: 10, dip: 11, tip: 12},
  {mcp: 13, pip: 14, dip: 15, tip: 16},
  {mcp: 17, pip: 18, dip: 19, tip: 20},
]

const EMPTY_RESULT: HighFive_PoseResult = {
  valid: false,
  message: "Raise one hand into view",
  tone: "idle",
  palmCenter: null,
  handScale: 0,
  extendedFingers: 0,
}

function distance(a: HighFive_Point, b: HighFive_Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function angle(a: HighFive_Point, b: HighFive_Point, c: HighFive_Point): number {
  const ab = {x: a.x - b.x, y: a.y - b.y}
  const cb = {x: c.x - b.x, y: c.y - b.y}
  const denominator = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y)
  if (denominator < 0.0001) return 0
  const cosine = Math.max(-1, Math.min(1, (ab.x * cb.x + ab.y * cb.y) / denominator))
  return Math.acos(cosine) * 180 / Math.PI
}

function isLongFingerExtended(points: HighFive_Point[], joints: typeof LONG_FINGERS[number]): boolean {
  const pipAngle = angle(points[joints.mcp], points[joints.pip], points[joints.dip])
  const dipAngle = angle(points[joints.pip], points[joints.dip], points[joints.tip])
  const wrist = points[0]
  return pipAngle > 150
    && dipAngle > 142
    && distance(points[joints.tip], wrist) > distance(points[joints.pip], wrist) * 1.13
}

function adjustment(
  message: string,
  palmCenter: {x: number; y: number},
  handScale: number,
  extendedFingers: number,
): HighFive_PoseResult {
  return {valid: false, message, tone: "adjust", palmCenter, handScale, extendedFingers}
}

/**
 * Classifies a single MediaPipe hand using relative landmark geometry, so the
 * detector works for either hand and does not depend on skin tone.
 */
export function evaluateGesturePose(
  gesture: HighFive_GestureId,
  points: HighFive_Point[] | null,
  frameWidth: number,
  frameHeight: number,
): HighFive_PoseResult {
  if (!points || points.length < 21 || frameWidth <= 0 || frameHeight <= 0) {
    return {...EMPTY_RESULT}
  }

  const palmIndices = [0, 5, 9, 13, 17]
  const palmCenter = palmIndices.reduce(
    (sum, index) => ({x: sum.x + points[index].x, y: sum.y + points[index].y}),
    {x: 0, y: 0},
  )
  palmCenter.x /= palmIndices.length
  palmCenter.y /= palmIndices.length

  const fingerExtended = LONG_FINGERS.map((finger) => isLongFingerExtended(points, finger))
  const extendedFingers = fingerExtended.filter(Boolean).length
  const palmWidth = Math.max(distance(points[5], points[17]), 1)
  const thumbLength = distance(points[2], points[4]) / palmWidth
  const thumbAngle = angle(points[1], points[2], points[4])
  const thumbExtended = thumbAngle > 138 && thumbLength > 0.68
  const thumbSpread = distance(points[4], points[5]) > palmWidth * 0.54 && thumbExtended

  const wrist = points[0]
  const handReach = Math.max(...[4, 8, 12, 16, 20].map((index) => distance(wrist, points[index])))
  const handScale = handReach / frameHeight
  const guideCenter = {x: frameWidth * 0.5, y: frameHeight * 0.5}
  const centerDistance = distance(palmCenter, guideCenter) / Math.min(frameWidth, frameHeight)

  let matches = false
  let poseMessage = "Match your hand to the guide"

  if (gesture === "high-five") {
    matches = extendedFingers === 4 && thumbSpread
    poseMessage = "Open your palm and spread your fingers"
  } else if (gesture === "victory") {
    const fingersMatch = fingerExtended[0] && fingerExtended[1] && !fingerExtended[2] && !fingerExtended[3]
    const fingersSeparated = distance(points[8], points[12]) > palmWidth * 0.42
    matches = fingersMatch && fingersSeparated
    poseMessage = "Raise your index and middle fingers in a V"
  } else if (gesture === "thumbs-up") {
    const thumbPointsUp = points[4].y < points[2].y - palmWidth * 0.42
      && points[4].y < palmCenter.y - palmWidth * 0.58
    matches = extendedFingers === 0 && thumbExtended && thumbPointsUp
    poseMessage = "Fold your fingers and point your thumb up"
  } else {
    const heartTipsMeet = distance(points[4], points[8]) < palmWidth * 0.72
    const heartTipsRaised = points[4].y < palmCenter.y && points[8].y < palmCenter.y
    const otherFingersFolded = !fingerExtended[1] && !fingerExtended[2] && !fingerExtended[3]
    matches = !fingerExtended[0] && otherFingersFolded && heartTipsMeet && heartTipsRaised
    poseMessage = "Cross your thumb and index finger into a tiny heart"
  }

  if (!matches) return adjustment(poseMessage, palmCenter, handScale, extendedFingers)

  const minimumScale = gesture === "finger-heart" || gesture === "thumbs-up" ? 0.13 : gesture === "victory" ? 0.2 : 0.22
  if (handScale < minimumScale) {
    return adjustment("Come a little closer", palmCenter, handScale, extendedFingers)
  }
  if (handScale > 0.74) {
    return adjustment("Move a little farther back", palmCenter, handScale, extendedFingers)
  }
  if (centerDistance > 0.22) {
    return adjustment("Move your hand into the guide", palmCenter, handScale, extendedFingers)
  }

  return {
    valid: true,
    message: "Perfect — hold it there",
    tone: "ready",
    palmCenter,
    handScale,
    extendedFingers,
  }
}

export function evaluateHighFivePose(
  points: HighFive_Point[] | null,
  frameWidth: number,
  frameHeight: number,
): HighFive_PoseResult {
  return evaluateGesturePose("high-five", points, frameWidth, frameHeight)
}
