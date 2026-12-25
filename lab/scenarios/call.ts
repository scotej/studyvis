// Alice calls Bob from Calls: lobby, call, camera off and on, a shared screen
// twice, a hidden window, and out again.
//
// Beyond "it connects", this pins the structural costs a call promises: what is
// encoded, at what size, in which codec, and that switching something off stops
// the device and the encoder instead of sending black. Those don't depend on how
// fast the machine is, so they can fail a build. CPU and memory can't.

import type { LabMachine } from '../src/machine'
import { countRollbacks, onboard, pairViaContactCard } from '../src/flows'
import { scenario } from '../src/scenario'

type SentVideo = {
  width: number
  height: number
  codec: string
  frames: number
  screen: boolean
}

const FRIEND_VIDEO = '[data-testid="call-tile"] video:not(.-scale-x-100)'
const OWN_VIDEO = '[data-testid="call-tile"] video.-scale-x-100'
const STAGE_VIDEO = '[data-testid="call-stage-video"]'

scenario('call', async ({ lab, step, check, ui }) => {
  const painted = (machine: LabMachine, selector: string) =>
    ui.evaluate<number>(
      machine.page(),
      `document.querySelector(${JSON.stringify(selector)})?.getVideoPlaybackQuality().totalVideoFrames ?? -1`
    )
  const moving = async (machine: LabMachine, selector: string) => {
    const before = await painted(machine, selector)
    if (before < 0) return false
    await new Promise((resolve) => setTimeout(resolve, 400))
    return (await painted(machine, selector)) > before
  }
  // Every video this machine is encoding for someone right now.
  const sent = (machine: LabMachine) =>
    ui.evaluate<SentVideo[]>(
      machine.page(),
      `Promise.all(window.__callConnections.map(async (connection) => {
        const report = await connection.getStats()
        const live = new Set(connection.getSenders().flatMap((s) => s.track ? [s.track.id] : []))
        return [...report.values()]
          .filter((s) => s.type === 'outbound-rtp' && s.kind === 'video')
          .filter((s) => live.has(report.get(s.mediaSourceId)?.trackIdentifier))
          .map((s) => ({
            width: s.frameWidth ?? 0,
            height: s.frameHeight ?? 0,
            codec: report.get(s.codecId)?.mimeType ?? '',
            frames: s.framesEncoded ?? 0,
            screen: s.contentType === 'screenshare',
          }))
      })).then((lists) => lists.flat())`
    )
  const connectionState = (machine: LabMachine) =>
    ui.evaluate<{ sending: string[]; mediaSections: number }>(
      machine.page(),
      `(() => {
        const open = window.__callConnections.filter((pc) => pc.connectionState === 'connected')
        return {
          sending: open.flatMap((pc) => pc.getSenders()).flatMap((s) => s.track ? [s.track.kind] : []),
          mediaSections: open.reduce((n, pc) => n + pc.getTransceivers().length, 0),
        }
      })()`
    )
  const setHidden = (machine: LabMachine, hidden: boolean) =>
    ui.evaluate(
      machine.page(),
      `(() => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true, get: () => ${hidden ? "'hidden'" : "'visible'"},
        })
        document.dispatchEvent(new Event('visibilitychange'))
      })()`
    )
  const pressed = async (machine: LabMachine, name: string) =>
    (await machine
      .page()
      .getByRole('button', { name, exact: true })
      .getAttribute('aria-pressed')) === 'true'

  step('two paired machines')
  const alice = await lab.addMachine({ name: 'alice' })
  const bob = await lab.addMachine({ name: 'bob' })
  await Promise.all([
    onboard(alice, { displayName: 'Alice' }),
    onboard(bob, { displayName: 'Bob' }),
  ])
  // This reloads the page, so it comes before pairing. Afterwards it would leave
  // them holding connections to a page that is gone.
  const rollbacks = new Map([
    [alice, await countRollbacks(alice)],
    [bob, await countRollbacks(bob)],
  ])
  await pairViaContactCard(alice, bob)

  step('the lobby shows alice to herself and sends nothing')
  await ui.click(alice.page(), 'Calls', { exact: true })
  await ui.click(alice.page(), 'Call Bob', { timeoutMs: 30_000 })
  await ui.waitForText(alice.page(), 'Ready to join?')
  await ui.until(() => moving(alice, OWN_VIDEO), {
    label: 'the lobby preview to move',
  })
  const peers = await ui.evaluate<{ sendingTracks: number }[]>(
    alice.page(),
    'window.__lab.peers()'
  )
  check(
    'no camera or voice leaves the lobby',
    peers.every((peer) => peer.sendingTracks === 0)
  )

  step('a lobby that is out of sight lets go of the camera')
  await ui.evaluate(
    alice.page(),
    `(window.__camera = document.querySelector(${JSON.stringify(OWN_VIDEO)}).srcObject.getVideoTracks()[0]).readyState`
  )
  await setHidden(alice, true)
  await ui.until(
    async () =>
      (await ui.evaluate(alice.page(), 'window.__camera.readyState')) ===
      'ended',
    { label: 'the lobby camera to stop behind a hidden window' }
  )
  await setHidden(alice, false)
  await ui.until(() => moving(alice, OWN_VIDEO), {
    label: 'the preview to come back with the window',
  })
  check('the preview is back', true)

  step('bob accepts, gets a lobby of his own, and joins')
  await ui.click(alice.page(), 'Start call')
  await ui.waitForText(alice.page(), "You're the only one here")
  await ui.waitForText(bob.page(), 'invites you to a call', 30_000)
  await ui.click(bob.page(), 'Accept the invite from Alice')
  await ui.waitForText(bob.page(), 'Alice invited you to a call.')
  // With both cameras already open, both sides have something to send at once.
  await ui.until(() => moving(bob, OWN_VIDEO), {
    label: "bob's lobby preview to move",
  })
  await ui.click(bob.page(), 'Join now')
  for (const [machine, friend] of [
    [alice, 'Bob'],
    [bob, 'Alice'],
  ] as const) {
    await ui.until(() => moving(machine, FRIEND_VIDEO), {
      label: `${machine.name} to see ${friend} move`,
      timeoutMs: 30_000,
    })
    await machine
      .page()
      .getByRole('figure', { name: new RegExp(`^${friend}( Speaking)?$`) })
      .waitFor({ state: 'visible', timeout: 10_000 })
    await ui.evaluate(
      machine.page(),
      `(window.__callConnections = window.__lab.mediaTransports().map((t) => t.connection)).length`
    )
  }
  check(
    'both microphones are on, as the lobby said',
    (await pressed(alice, 'Microphone')) && (await pressed(bob, 'Microphone'))
  )
  for (const machine of [alice, bob]) {
    check(
      `${machine.name} never had to roll an offer back`,
      (await rollbacks.get(machine)!()) === 0
    )
  }
  const voices = await ui.evaluate<string[]>(
    bob.page(),
    `[...document.querySelectorAll('audio')].map((a) => a.paused ? 'paused' : a.srcObject.getAudioTracks()[0]?.readyState)`
  )
  check('one voice plays', voices.length === 1 && voices[0] === 'live')
  await ui.until(
    async () => (await sent(alice)).some((video) => video.width === 640),
    { label: 'the camera to reach full size', timeoutMs: 30_000 }
  )
  const [face] = await sent(alice)
  check(
    'a face is sent once, at 640x360',
    (await sent(alice)).length === 1 && face?.height === 360
  )

  step('camera off releases the camera and stops the encoder')
  const before = await connectionState(alice)
  await ui.evaluate(
    alice.page(),
    `(window.__camera = document.querySelector(${JSON.stringify(OWN_VIDEO)}).srcObject.getVideoTracks()[0]).readyState`
  )
  await ui.click(alice.page(), 'Camera', { exact: true })
  await bob
    .page()
    .locator('[data-testid="call-tile"][data-camera-off="true"]')
    .waitFor({ state: 'visible', timeout: 10_000 })
  check(
    'the camera device is off, not blacked out',
    (await ui.evaluate(alice.page(), 'window.__camera.readyState')) === 'ended'
  )
  await ui.until(async () => (await sent(alice)).length === 0, {
    label: 'alice to stop encoding',
  })
  check(
    'her voice still goes out',
    (await connectionState(alice)).sending.join() === 'audio'
  )
  await ui.click(alice.page(), 'Camera', { exact: true })
  await ui.until(() => moving(bob, FRIEND_VIDEO), {
    label: 'bob to see alice again',
  })
  check(
    'turning it back on reused the same connection slot',
    (await connectionState(alice)).mediaSections === before.mediaSections
  )

  step('alice presents: one screen, in H.264, and faces shrink to thumbnails')
  await ui.click(alice.page(), 'Present your screen', { exact: true })
  await ui.waitForText(alice.page(), 'You are presenting your screen')
  await ui.waitForText(bob.page(), 'Alice is presenting', 20_000)
  await ui.until(() => moving(bob, STAGE_VIDEO), {
    label: "bob to see alice's screen move",
    timeoutMs: 20_000,
  })
  await ui.until(
    async () => {
      const videos = await sent(alice)
      return (
        videos.length === 2 &&
        videos.some((video) => !video.screen && video.width <= 320)
      )
    },
    { label: 'the face to shrink beside the screen' }
  )
  // A Chromium built without the licensed codecs has nothing better than VP8.
  const hasH264 = await ui.evaluate<boolean>(
    alice.page(),
    `RTCRtpSender.getCapabilities('video').codecs.some((c) => c.mimeType === 'video/H264')`
  )
  const codec = (await sent(alice)).find((video) => video.screen)?.codec
  check(
    `the screen is sent as ${codec}`,
    codec === (hasH264 ? 'video/H264' : 'video/VP8')
  )
  check(
    "bob's face shrinks too",
    (await sent(bob)).every((video) => video.width <= 320)
  )
  const sharing = await connectionState(alice)

  step('stopping and presenting again reuses the same slot')
  await ui.click(alice.page(), 'Stop presenting')
  await bob
    .page()
    .locator(STAGE_VIDEO)
    .waitFor({ state: 'detached', timeout: 10_000 })
  await ui.click(alice.page(), 'Present your screen', { exact: true })
  await ui.until(() => moving(bob, STAGE_VIDEO), {
    label: 'bob to see the second share move',
    timeoutMs: 20_000,
  })
  check(
    'a second share adds nothing to the connection',
    (await connectionState(alice)).mediaSections === sharing.mediaSections
  )

  step('a hidden window is sent sound and no pictures')
  await setHidden(bob, true)
  await ui.until(async () => (await sent(alice)).length === 0, {
    label: 'alice to stop sending pictures to a hidden window',
  })
  check(
    'alice keeps sending her voice',
    (await connectionState(alice)).sending.join() === 'audio'
  )
  await setHidden(bob, false)
  await ui.until(() => moving(bob, STAGE_VIDEO), {
    label: 'the screen to come back with the window',
  })
  check('the screen is back', true)

  step('leaving is instant and leaves nothing running')
  const leftAt = Date.now()
  await ui.click(bob.page(), 'Leave', { exact: true })
  // Back to the page each of them started from: Friends for bob, Calls for alice.
  await ui.waitForText(bob.page(), 'Add friend')
  const leaveMs = Date.now() - leftAt
  check(`bob is out in ${leaveMs} ms`, leaveMs < 1_000)
  await ui.click(alice.page(), 'Leave', { exact: true })
  await ui.waitForText(alice.page(), 'New call')
  for (const machine of [alice, bob]) {
    await ui.until(
      async () => (await connectionState(machine)).sending.length === 0,
      { label: `${machine.name} to stop sending`, timeoutMs: 10_000 }
    )
  }
  check(
    'nothing was saved and no report opened',
    ![...alice.backend.calls].some(({ cmd }) => cmd.startsWith('sessions_')) &&
      !(await ui.isVisible(alice.page(), 'Report'))
  )

  check(
    'no page errors or unhandled IPC',
    [alice, bob].every(
      (machine) =>
        machine.pageErrors.length === 0 && machine.backend.unhandled.size === 0
    )
  )
})
