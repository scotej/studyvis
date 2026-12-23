import { useCallback, useEffect, useRef, useState } from 'react'

import {
  AiResponseBubble,
  type AiResponseTone,
} from '@/components/AiResponseBubble'
import { AiTextBox } from '@/components/AiTextBox'
import { Sprite } from '@/components/Sprite'
import { Kbd } from '@/components/ui/kbd'
import { Skeleton } from '@/components/ui/skeleton'
import { strings } from '@/strings'

import { handleUserText, AiAgentError } from './aiAgent'
import {
  AI_DIALOG_BREAK_REQUEST,
  AI_DIALOG_BREAK_RESPONSE,
  AI_DIALOG_CONTEXT,
  AI_DIALOG_CONTEXT_REQUEST,
  AI_DIALOG_TOPIC_CHANGE,
  type AiDialogContextPayload,
  type BreakResponsePayload,
} from './aiDialogChannels'
import { logger, setLogContext } from '@/lib/log'

const log = logger.child('ai.dialog')

// V2-P7 — Floating Ctrl+] dialog hosted in a separate Tauri WebviewWindow.
// The OS-level window itself (transparent, alwaysOnTop, no decorations,
// fullScreenAuxiliary on macOS) is created by the Rust `toggle_ai_dialog`
// command; this component is what the window's React root mounts.
//
// Why separate window: NSWindowCollectionBehaviorFullScreenAuxiliary is
// what makes the dialog appear OVER macOS fullscreen apps. That bit can
// only be set on a real NSWindow; an in-app portal would inherit the
// main window's collection behavior and disappear when the user goes
// fullscreen on another app. (ARCHITECTURE.md §12.)
//
// Cross-window IPC: the dialog never touches stores in the main window —
// each Tauri WebviewWindow runs an isolated JS context. Instead the
// dialog requests its context on mount via the `ai-dialog:context-request`
// event and applies intents back via the `ai-dialog:*` event names
// declared in `aiDialogChannels.ts`. The main window's SessionView is the
// other half of the protocol.

// Upper bound on how long the dialog waits for a break-response from the
// main window. Long enough to absorb an audit-emit retry but short enough
// that an unresponsive main window can't pin the dialog in `pending`.
export const BREAK_REQUEST_TIMEOUT_MS = 15_000

export type AiDialogRuntime = {
  // Listen for an event targeted at this dialog window. Defaults to
  // `getCurrentWindow().listen` from @tauri-apps/api. Tests + Storybook
  // inject a stub.
  listen: <T>(
    event: string,
    handler: (payload: T) => void
  ) => Promise<() => void>
  // Emit a JS event to ANY listener (defaults to `emit` from
  // @tauri-apps/api/event — fan-out, not window-targeted).
  emit: (event: string, payload?: unknown) => Promise<void>
  // Close the current window. Defaults to `getCurrentWindow().close()`.
  // The shortcut-handler-driven toggle in Rust calls `destroy()` on its
  // side; this close path is for Esc + blur + the X button.
  close: () => Promise<void>
  now: () => number
}

export type AiDialogWindowProps = {
  // Initial context — Storybook + tests pre-populate this. In the live
  // dialog window, mount with `null` and the dialog requests context via
  // the IPC channel on mount.
  initialContext?: AiDialogContextPayload | null
  // Test seam — production wires Tauri's listen/emit + window.close. The
  // standalone window entrypoint (`ai-dialog-main.tsx`) injects the live
  // runtime; Storybook stories inject a noop runtime so they render
  // outside Tauri.
  runtime?: AiDialogRuntime
  // Test seam for the agent call — defaults to `aiAgent.handleUserText`.
  // Storybook variants inject canned replies so the bubble states render
  // without a sidecar.
  handle?: typeof handleUserText
  // Optional hook for stories that want to override the verdict text.
  forceState?: {
    text: string
    pending: boolean
    response: { text: string; tone: AiResponseTone } | null
  }
}

type DialogState = {
  text: string
  pending: boolean
  response: { text: string; tone: AiResponseTone } | null
}

const INITIAL_STATE: DialogState = {
  text: '',
  pending: false,
  response: null,
}

export function AiDialogWindow({
  initialContext = null,
  runtime,
  handle = handleUserText,
  forceState,
}: AiDialogWindowProps) {
  const [context, setContext] = useState<AiDialogContextPayload | null>(
    initialContext
  )
  const [state, setState] = useState<DialogState>(INITIAL_STATE)
  // Outstanding break-request nonces awaiting a verdict from the main
  // window. Map nonce → resolver so a late response from a previous
  // request doesn't surface as the current dialog reply.
  const pendingNonces = useRef<
    Map<string, (resp: BreakResponsePayload) => void>
  >(new Map())

  const effective = forceState ?? state

  // The floating dialog is a separate JS realm with its own logger module.
  // Mirror only the bounded session correlation key; the full topic remains
  // UI/agent context and never becomes ambient diagnostic metadata.
  useEffect(() => {
    setLogContext({ sess: context?.sessionKey })
    return () => setLogContext({ sess: undefined })
  }, [context?.sessionKey])

  // Context exchange + break-response listener. The dialog requests its
  // context on mount and re-listens for any future broadcasts (e.g. the
  // topic changed after another open).
  useEffect(() => {
    if (!runtime) return
    let cancelled = false
    const unlistens: Array<() => void> = []
    // Snapshot the ref's current Map so the cleanup function operates on
    // the same instance the effect saw at mount time. The lint rule
    // (`react-hooks/exhaustive-deps`) catches the case where `.current`
    // changes between mount and unmount; with a ref-stable Map that's
    // never reassigned, the snapshot is identical, but the rule fires
    // pre-emptively anyway.
    const nonces = pendingNonces.current

    // Register a listener with cancellation-safety: if the effect tore
    // down before `runtime.listen()` resolved, immediately call the
    // returned unlisten — pushing it into `unlistens` after the cleanup
    // ran would leak the subscription.
    const registerListener = async <T,>(
      eventName: string,
      handler: (payload: T) => void
    ): Promise<void> => {
      const off = await runtime.listen<T>(eventName, (payload) => {
        if (cancelled) return
        handler(payload)
      })
      if (cancelled) {
        off()
        return
      }
      unlistens.push(off)
    }

    void (async () => {
      await registerListener<AiDialogContextPayload>(
        AI_DIALOG_CONTEXT,
        (payload) => setContext(payload)
      )

      await registerListener<BreakResponsePayload>(
        AI_DIALOG_BREAK_RESPONSE,
        (payload) => {
          const resolver = nonces.get(payload.nonce)
          if (!resolver) return
          nonces.delete(payload.nonce)
          resolver(payload)
        }
      )

      // Now that we're listening, ask for context.
      try {
        await runtime.emit(AI_DIALOG_CONTEXT_REQUEST, {})
      } catch (err) {
        log.warn('emit.failed', { event: 'context_request', err })
      }
    })()

    return () => {
      cancelled = true
      // Reject every in-flight break-request so the submit() promise
      // resolves rather than leaking a stuck `pending: true` UI on a
      // component that's about to unmount.
      for (const [nonce, resolver] of nonces) {
        resolver({
          nonce,
          verdict: 'denied',
          reason: strings.ai.dialog.closedReason,
        })
      }
      nonces.clear()
      for (const off of unlistens) off()
    }
  }, [runtime])

  // Close-on-blur + close-on-Esc. The window builder sets focused=true on
  // creation, and the OS hands focus to whatever the user clicks on after,
  // including the main window — so a blur means "the user moved on" and
  // is the click-outside-closes signal (DOM events outside the window
  // never reach this JS context). Esc is a DOM-side keyboard fallback
  // for the same intent.
  useEffect(() => {
    if (!runtime) return
    let cancelled = false
    let offBlur: (() => void) | null = null

    void (async () => {
      const off = await runtime.listen('tauri://blur', () => {
        if (cancelled) return
        void runtime.close()
      })
      if (cancelled) {
        off()
        return
      }
      offBlur = off
    })()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        void runtime.close()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => {
      cancelled = true
      offBlur?.()
      window.removeEventListener('keydown', onKey)
    }
  }, [runtime])

  const submit = useCallback(async () => {
    if (effective.pending) return
    const trimmed = state.text.trim()
    if (trimmed.length === 0) return
    if (!context) {
      setState((s) => ({
        ...s,
        response: {
          text: strings.ai.dialog.contextMissing,
          tone: 'error',
        },
      }))
      return
    }
    setState({
      text: trimmed,
      pending: true,
      response: null,
    })

    try {
      const reply = await handle({
        text: trimmed,
        declaredTopic: context.declaredTopic,
        modelId: context.modelId,
        recentAuditKinds: context.recentAuditKinds,
      })

      if (reply.intent === 'topic_change') {
        try {
          await runtime?.emit(AI_DIALOG_TOPIC_CHANGE, {
            new_topic: reply.payload.new_topic,
          })
        } catch (err) {
          log.warn('emit.failed', {
            event: 'topic_change',
            newTopicLength: reply.payload.new_topic.length,
            err,
          })
        }
        setState({
          text: '',
          pending: false,
          response: { text: reply.reply_text, tone: 'neutral' },
        })
        return
      }

      if (reply.intent === 'break_request') {
        if (!runtime) {
          setState({
            text: '',
            pending: false,
            response: {
              text: strings.ai.dialog.breakNeedsApp,
              tone: 'error',
            },
          })
          return
        }
        const nonce = generateNonce(runtime.now())
        // Hard timeout so a dropped emit or an unresponsive main window
        // doesn't pin the dialog in `pending: true` forever. The cleanup
        // effect also rejects this promise on unmount; both paths clean
        // up the nonce entry.
        const verdict = await new Promise<BreakResponsePayload>((resolve) => {
          const timeoutHandle = window.setTimeout(() => {
            if (!pendingNonces.current.has(nonce)) return
            pendingNonces.current.delete(nonce)
            resolve({
              nonce,
              verdict: 'denied',
              reason: strings.ai.dialog.timeout,
            })
          }, BREAK_REQUEST_TIMEOUT_MS)
          pendingNonces.current.set(nonce, (payload) => {
            window.clearTimeout(timeoutHandle)
            resolve(payload)
          })
          void runtime
            .emit(AI_DIALOG_BREAK_REQUEST, {
              nonce,
              requested_duration_sec: reply.payload.duration_sec,
              ai_recommendation: reply.payload.recommendation,
              ai_reasoning: reply.payload.reasoning,
            })
            .catch((err) => {
              log.warn('emit.failed', { event: 'break_request', nonce, err })
              if (!pendingNonces.current.has(nonce)) return
              pendingNonces.current.delete(nonce)
              window.clearTimeout(timeoutHandle)
              resolve({
                nonce,
                verdict: 'denied',
                reason: strings.ai.dialog.timeoutFallback,
              })
            })
        })
        setState({
          text: '',
          pending: false,
          response: {
            text: verdict.reason,
            tone: verdict.verdict === 'approved' ? 'approved' : 'denied',
          },
        })
        return
      }

      // question | unknown — purely informational.
      setState({
        text: '',
        pending: false,
        response: { text: reply.reply_text, tone: 'neutral' },
      })
    } catch (err) {
      let text: string = strings.ai.dialog.catchFallback
      if (err instanceof AiAgentError) {
        text = err.message
      } else if (err instanceof Error) {
        text = err.message
      }
      setState((s) => ({
        ...s,
        pending: false,
        response: { text, tone: 'error' },
      }))
    }
  }, [context, effective.pending, handle, runtime, state.text])

  const copy = strings.ai.dialog
  return (
    // No background and no padding: the frame is the whole window, and the
    // desktop shows through its stepped corners (ai_dialog.rs).
    <div
      data-testid="ai-dialog-window"
      className="flex h-screen w-screen items-center justify-center bg-transparent"
    >
      <div
        // The caps are the size of the window, for hosts that are larger.
        className="pixel-box flex h-full max-h-55 w-full max-w-115 animate-in flex-col gap-3 px-2.5 pb-1 fade-in-0"
      >
        <header className="flex shrink-0 items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-text-primary">{copy.header}</h1>
          <span className="flex items-center gap-1.5 text-xs text-text-muted">
            <Kbd>{copy.hintKey}</Kbd> {copy.hintAction}
          </span>
        </header>
        <AiTextBox
          value={effective.text}
          onChange={(next) => setState((s) => ({ ...s, text: next }))}
          onSubmit={submit}
          pending={effective.pending}
          className="shrink-0"
        />
        {effective.response ? (
          // A long answer scrolls here, because the window can't grow. The tab
          // stop lets the arrow keys scroll it.
          <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto py-0.5">
            <AiResponseBubble
              text={effective.response.text}
              tone={effective.response.tone}
            />
          </div>
        ) : (
          <div className="flex items-center gap-3.5 py-0.5">
            <Sprite name="ai" size="md" />
            {effective.pending ? (
              <div aria-hidden="true" className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-4/5 bg-bg-selection" />
                <Skeleton className="h-4 w-1/2 bg-bg-selection" />
              </div>
            ) : (
              <p className="text-sm text-text-muted">{copy.idle}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function generateNonce(seed: number): string {
  // Web-Crypto is available in WebViews; fall back to Math.random for
  // Storybook / test contexts where the API may not be wired up.
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `${seed}-${Math.floor(Math.random() * 1e9)}`
}
