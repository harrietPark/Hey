import "./HighFive_handsRuntime.js"

type HighFive_MediaPipeGlobal = typeof globalThis & {
  Hands: typeof import("@mediapipe/hands").Hands
  HAND_CONNECTIONS: typeof import("@mediapipe/hands").HAND_CONNECTIONS
  VERSION: string
}

const mediaPipeGlobal = globalThis as HighFive_MediaPipeGlobal

export const Hands = mediaPipeGlobal.Hands
export const HAND_CONNECTIONS = mediaPipeGlobal.HAND_CONNECTIONS
export const VERSION = mediaPipeGlobal.VERSION
