export type Hey_RecordedVoice = {
  bytes: Uint8Array
  durationMs: number
  sampleRate: number
}

/** Captures short mono PCM16 clips from Lens Studio's microphone provider. */
export class Hey_VoiceRecorder {
  private readonly provider: MicrophoneAudioProvider
  private readonly frameBuffer: Int16Array
  private frames: Int16Array[] = []
  private samples = 0
  private recording = false
  private elapsedMs = 0

  constructor(track: AudioTrackAsset) {
    if (!track || !track.control || !track.control.isOfType("Provider.MicrophoneAudioProvider")) {
      throw new Error("Audio From Microphone asset is not configured")
    }
    this.provider = track.control as MicrophoneAudioProvider
    this.frameBuffer = new Int16Array(Math.max(256, this.provider.maxFrameSize))
  }

  public start(): void {
    if (this.recording) return
    this.frames = []
    this.samples = 0
    this.elapsedMs = 0
    this.recording = true
    this.provider.start()
  }

  public update(deltaTime: number): boolean {
    if (!this.recording) return false
    this.elapsedMs += deltaTime * 1000
    const shape = this.provider.getAudioFramePCM16(this.frameBuffer)
    const count = Math.max(0, Math.min(this.frameBuffer.length, Math.floor(shape.x)))
    if (count > 0) {
      const copy = new Int16Array(count)
      copy.set(this.frameBuffer.subarray(0, count))
      this.frames.push(copy)
      this.samples += count
    }
    return this.elapsedMs >= 20000
  }

  public stop(): Hey_RecordedVoice {
    if (!this.recording) throw new Error("Voice recording is not active")
    this.recording = false
    this.provider.stop()
    if (this.samples <= 0) {
      this.frames = []
      throw new Error("No microphone audio was captured. Check microphone permission and try again.")
    }
    const sampleRate = Math.max(8000, Math.round(this.provider.sampleRate || 16000))
    const bytes = this.toWav(this.frames, this.samples, sampleRate)
    const durationMs = Math.max(100, Math.min(20000, Math.round(this.samples / sampleRate * 1000)))
    this.frames = []
    this.samples = 0
    return {bytes, durationMs, sampleRate}
  }

  public cancel(): void {
    if (this.recording) this.provider.stop()
    this.recording = false
    this.frames = []
    this.samples = 0
    this.elapsedMs = 0
  }

  public isRecording(): boolean { return this.recording }
  public durationMs(): number { return Math.min(20000, Math.round(this.elapsedMs)) }

  private toWav(frames: Int16Array[], sampleCount: number, sampleRate: number): Uint8Array {
    const bytes = new Uint8Array(44 + sampleCount * 2)
    const view = new DataView(bytes.buffer)
    const writeText = (offset: number, value: string) => {
      for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index))
    }
    writeText(0, "RIFF")
    view.setUint32(4, 36 + sampleCount * 2, true)
    writeText(8, "WAVEfmt ")
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeText(36, "data")
    view.setUint32(40, sampleCount * 2, true)
    let offset = 44
    for (const frame of frames) {
      for (let index = 0; index < frame.length; index++) {
        view.setInt16(offset, frame[index], true)
        offset += 2
      }
    }
    return bytes
  }
}
