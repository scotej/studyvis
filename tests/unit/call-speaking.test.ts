import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { voiceLevel, watchSpeaking } from '@/features/call/speaking'

let levels: Record<string, number>
let hidden: boolean
let marks: [string, boolean][]
let stop: () => void

const voice = (audioLevel: number) => ({
  getSynchronizationSources: () =>
    [{ audioLevel }] as RTCRtpSynchronizationSource[],
})

beforeEach(() => {
  vi.useFakeTimers()
  levels = {}
  hidden = false
  marks = []
  stop = watchSpeaking({
    voices: () =>
      Object.entries(levels).map(([id, level]) => [id, voice(level)] as const),
    onChange: (id, speaking) => marks.push([id, speaking]),
    isHidden: () => hidden,
    now: () => Date.now(),
  })
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})

test('marks a voice, holds through a pause, then lets go', () => {
  levels.bo = 0.1
  vi.advanceTimersByTime(250)
  expect(marks).toEqual([['bo', true]])
  levels.bo = 0
  vi.advanceTimersByTime(500)
  expect(marks).toHaveLength(1)
  vi.advanceTimersByTime(500)
  expect(marks.at(-1)).toEqual(['bo', false])
})

test('room noise is not talking, in either way an engine counts', () => {
  // Chromium's exact value, and WebKit's nearest power of ten for the same.
  levels.exact = 0.008
  levels.rounded = 0.01
  vi.advanceTimersByTime(1000)
  expect(marks).toEqual([])
})

test('someone who mutes for a moment gets the mark back', () => {
  levels.bo = 0.1
  vi.advanceTimersByTime(250)
  // The mute cleared the mark elsewhere, between two looks.
  marks = []
  vi.advanceTimersByTime(250)
  expect(marks).toEqual([['bo', true]])
})

test('does no work while the window is hidden', () => {
  hidden = true
  levels.bo = 0.1
  vi.advanceTimersByTime(1000)
  expect(marks).toEqual([])
})

test('Linux reports no level', () => {
  expect(voiceLevel({ getSynchronizationSources: () => [] })).toBe(0)
})
