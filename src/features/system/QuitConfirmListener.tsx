import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
// Imported from the module rather than the feature barrel: the barrel pulls
// SessionView and Report, and this listener mounts at the app root.
import { retainSessionRecoveryForQuit } from '@/features/session/recovery'
import { leaveBeforeQuit } from '@/features/system/quitLeave'
import { useSessionStore } from '@/stores/sessionStore'
import { strings } from '@/strings'

export const QUIT_REQUESTED_EVENT = 'quit-requested'

// N4 — app-wide guard for the Rust "quit-requested" event. The Rust side
// prevents the quit and emits this whenever the user tries to leave (window
// close with minimize-to-tray off, tray Quit, macOS Cmd+Q) WHILE its
// SessionActiveFlag is set. When a session is live we show a confirm whose
// confirm path invokes `app_quit()`; cancel just closes (the quit was already
// prevented, so cancel = do nothing).
//
// Stale-flag semantics: the JS store is the source of truth for "is a session
// actually live right now." If the event arrives but our store reports no
// active session — the Rust flag drifted (e.g. the frontend crashed
// mid-session and relaunched into a fresh `idle` store, or a teardown's
// session_set_active(false) lost the race) — there is nothing to protect, so
// we honor the quit immediately via app_quit() rather than trapping the user
// behind a phantom confirm.
export function QuitConfirmListener() {
  const [open, setOpen] = useState(false)
  const isHost = useSessionStore((state) => state.isHost)
  const inCall = useSessionStore((state) => state.kind === 'call')
  const title = inCall
    ? strings.call.quitConfirm.title
    : strings.session.quitConfirm.title
  const body = inCall
    ? strings.call.quitConfirm.body
    : isHost
      ? strings.session.quitConfirm.hostBody
      : strings.session.quitConfirm.body

  useEffect(() => {
    let cancelled = false
    let unlisten: UnlistenFn | null = null

    void (async () => {
      try {
        const off = await listen(QUIT_REQUESTED_EVENT, () => {
          if (useSessionStore.getState().status === 'active') {
            setOpen(true)
          } else {
            void invoke('app_quit').catch(() => {})
          }
        })
        if (cancelled) {
          off()
          return
        }
        unlisten = off
      } catch {
        // Outside a Tauri runtime (Vitest, Storybook, web preview) the event
        // bridge is absent; the quit-confirm simply never fires.
      }
    })()

    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  // #47 A1 — persist the session (leave handler: audit flush + sessions row +
  // markStudied) before quitting; app_quit alone is QuitFlag::arm + exit(0)
  // and would drop the whole record. leaveBeforeQuit bounds the wait so a
  // hung teardown can't block the quit; the leave handler is idempotent, so
  // racing another local leave request is safe.
  const confirmQuit = () => {
    setOpen(false)
    void (async () => {
      // #225 — the leave handler below clears the launch-time recovery record
      // on every other ending. Quitting mid-session is the one the user is
      // meant to be able to walk back into, so keep it.
      retainSessionRecoveryForQuit()
      await leaveBeforeQuit(useSessionStore.getState().leave)
      await invoke('app_quit').catch(() => {})
    })()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            {strings.session.quitConfirm.cancelCta}
          </Button>
          <Button type="button" variant="destructive" onClick={confirmQuit}>
            {strings.session.quitConfirm.confirmCta}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
