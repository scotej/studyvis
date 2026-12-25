// What the call view draws. Room membership and names stay in sessionStore; this
// holds the pictures and the small per-friend states that change often, so one
// friend's change re-renders one tile.

import { create } from 'zustand'

import type { CallMedia } from './callMedia'

export type CallPeer = {
  stream: MediaStream | null
  screen: MediaStream | null
  cameraOff: boolean
  micOn: boolean
  speaking: boolean
}

export type CallControls = {
  media: CallMedia
  toggleMic: () => void
  toggleCamera: () => void
  // Must run inside the click: getDisplayMedia needs the live user gesture.
  togglePresenting: () => void
  leave: () => Promise<void>
}

export type CallState = {
  controls: CallControls | null
  presenting: boolean
  peers: Record<string, CallPeer>
  // Friends who are presenting, the newest last.
  presenters: string[]
}

export const NEW_CALL_PEER: CallPeer = {
  stream: null,
  screen: null,
  cameraOff: false,
  micOn: false,
  speaking: false,
}

const INITIAL: CallState = {
  controls: null,
  presenting: false,
  peers: {},
  presenters: [],
}

export const useCallStore = create<CallState>(() => INITIAL)

export function resetCallStore(): void {
  useCallStore.setState(INITIAL)
}

export function patchCallPeer(peerId: string, patch: Partial<CallPeer>): void {
  useCallStore.setState((state) => {
    const current = state.peers[peerId] ?? NEW_CALL_PEER
    const keys = Object.keys(patch) as (keyof CallPeer)[]
    if (
      state.peers[peerId] &&
      keys.every((key) => Object.is(current[key], patch[key]))
    ) {
      return state
    }
    const next = { ...current, ...patch }
    const presenters =
      (next.screen !== null) === state.presenters.includes(peerId)
        ? state.presenters
        : next.screen
          ? [...state.presenters, peerId]
          : state.presenters.filter((id) => id !== peerId)
    return { peers: { ...state.peers, [peerId]: next }, presenters }
  })
}

export function dropCallPeer(peerId: string): void {
  useCallStore.setState((state) => {
    if (!state.peers[peerId]) return state
    const peers = { ...state.peers }
    delete peers[peerId]
    return {
      peers,
      presenters: state.presenters.filter((id) => id !== peerId),
    }
  })
}
