// Just enough of WebRTC to test a call in Node: streams that hold tracks,
// senders that swap them, and connections that record what they were told.

export class FakeTrack extends EventTarget {
  static next = 0
  readonly id = `track-${++FakeTrack.next}`
  readyState: 'live' | 'ended' = 'live'
  enabled = true
  contentHint = ''
  constraints: MediaTrackConstraints[] = []
  readonly kind: 'audio' | 'video'
  private readonly settings: MediaTrackSettings
  constructor(kind: 'audio' | 'video', settings: MediaTrackSettings = {}) {
    super()
    this.kind = kind
    this.settings = settings
  }
  stop() {
    this.readyState = 'ended'
  }
  // The device went away on its own.
  lose() {
    this.readyState = 'ended'
    this.dispatchEvent(new Event('ended'))
  }
  getSettings() {
    return this.settings
  }
  async applyConstraints(constraints: MediaTrackConstraints) {
    this.constraints.push(constraints)
  }
}

export class FakeStream {
  static next = 0
  readonly id = `stream-${++FakeStream.next}`
  private tracks: FakeTrack[]
  constructor(tracks: FakeTrack[] = []) {
    this.tracks = [...tracks]
  }
  getTracks() {
    return [...this.tracks]
  }
  getAudioTracks() {
    return this.tracks.filter((track) => track.kind === 'audio')
  }
  getVideoTracks() {
    return this.tracks.filter((track) => track.kind === 'video')
  }
  addTrack(track: FakeTrack) {
    if (!this.tracks.includes(track)) this.tracks.push(track)
  }
  removeTrack(track: FakeTrack) {
    this.tracks = this.tracks.filter((other) => other !== track)
  }
}

export class FakeSender {
  parameters = {
    encodings: [{} as Record<string, unknown>],
    codecs: [] as { mimeType: string }[],
    degradationPreference: undefined as string | undefined,
  }
  swaps: (FakeTrack | null)[] = []
  // Holds replaceTrack open until released, to test overlapping clicks.
  gate: Promise<void> = Promise.resolve()
  track: FakeTrack | null
  constructor(track: FakeTrack | null) {
    this.track = track
  }
  async replaceTrack(track: FakeTrack | null) {
    await this.gate
    this.swaps.push(track)
    this.track = track
  }
  getParameters() {
    return structuredClone(this.parameters)
  }
  async setParameters(next: FakeSender['parameters']) {
    this.parameters = next
  }
  get limits() {
    return this.parameters.encodings[0]!
  }
}

export class FakeConnection extends EventTarget {
  signalingState = 'stable'
  connectionState = 'connected'
  senders: FakeSender[] = []
  removed: FakeSender[] = []
  codecOrders: { mimeType: string }[][] = []
  addTrack(track: FakeTrack) {
    if (this.senders.some((sender) => sender.track === track)) {
      throw new DOMException('already added', 'InvalidAccessError')
    }
    const sender = new FakeSender(track)
    this.senders.push(sender)
    return sender
  }
  removeTrack(sender: FakeSender) {
    this.removed.push(sender)
    this.senders = this.senders.filter((other) => other !== sender)
  }
  getSenders() {
    return this.senders
  }
  getReceivers() {
    return []
  }
  getTransceivers() {
    return this.senders.map((sender) => ({
      sender,
      setCodecPreferences: (codecs: { mimeType: string }[]) => {
        this.codecOrders.push(codecs)
      },
    }))
  }
  signal(state: RTCSignalingState) {
    this.signalingState = state
    this.dispatchEvent(new Event('signalingstatechange'))
  }
  sender(kind: 'audio' | 'video', index = 0) {
    return this.senders.filter((sender) => sender.track?.kind === kind)[index]
  }
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
