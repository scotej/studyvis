// Who is talking, read from the level the browser already measures for each
// incoming voice. No AudioContext, so nothing extra is decoded or mixed.

const POLL_MS = 250
// Keeps the mark on through the gaps between words.
const HOLD_MS = 700

// About -38 dBov. WebKit reports whole powers of ten, so its steps are 1, 0.1
// and 0.01, and the limit has to sit just above 0.01 to mean the same as the
// exact value Chromium gives. WebKitGTK reports nothing, so no mark is drawn.
export const SPEAKING_LEVEL = 0.012

type Voice = Pick<RTCRtpReceiver, 'getSynchronizationSources'>

export type SpeakingWatchArgs = {
  // Friends whose microphone is on, with the receiver of their voice.
  voices: () => Iterable<readonly [string, Voice]>
  onChange: (peerId: string, speaking: boolean) => void
  isHidden?: () => boolean
  now?: () => number
}

export function voiceLevel(voice: Voice): number {
  let level = 0
  for (const source of voice.getSynchronizationSources()) {
    level = Math.max(level, source.audioLevel ?? 0)
  }
  return level
}

export function watchSpeaking({
  voices,
  onChange,
  isHidden = () => document.visibilityState === 'hidden',
  now = () => performance.now(),
}: SpeakingWatchArgs): () => void {
  const heardAt = new Map<string, number>()

  const poll = () => {
    if (isHidden()) return
    const time = now()
    for (const [peerId, voice] of voices()) {
      if (voiceLevel(voice) < SPEAKING_LEVEL) continue
      heardAt.set(peerId, time)
      // Every time, because a quick mute and unmute clears the mark without
      // this noticing. The store ignores a change that isn't one.
      onChange(peerId, true)
    }
    for (const [peerId, at] of heardAt) {
      if (time - at < HOLD_MS) continue
      heardAt.delete(peerId)
      onChange(peerId, false)
    }
  }

  const timer = setInterval(poll, POLL_MS)
  return () => clearInterval(timer)
}
