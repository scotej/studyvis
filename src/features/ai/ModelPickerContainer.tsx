// Container for `ModelPicker` that owns:
//  * subscribing to `model:progress` events from Rust
//  * downloading and selecting models independently from benchmarking
//  * driving sidecar_stop + benchmark for "Benchmark" / "Re-benchmark"
//  * persisting benchmark results to `useModelStore`
//  * keychain-token round-trips
//
// The presenter (`ModelPicker.tsx`) stays pure; this file is the only
// place that touches Tauri command runtimes.

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

import { ModelGuide } from './ModelGuide'
import {
  ModelPicker,
  type DownloadPhase,
  type ModelPickerProps,
  type PickerStateForModel,
} from './ModelPicker'
import {
  downloadFraction,
  emptyPickerState,
  progressEventToPhase,
} from './picker-helpers'
import {
  isBenchmarkStale,
  runBenchmark,
  useBenchmarkActivity,
  type BenchmarkProgress,
} from './benchmark'
import { ERR_ENGINE_NOT_INSTALLED } from './sidecar'
import {
  getDownloadRuntime,
  specToFileRequests,
  type ProgressEvent,
} from './download'
import { getHfTokenRuntime } from './hfToken'
import {
  SUPPORTED_MODELS,
  getModelUnavailableReason,
  type ModelSpec,
} from './models'
import { useModelStore } from './modelStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

type CardState = PickerStateForModel

type CardUpdate = Partial<Omit<CardState, 'spec'>>

type DownloadAttempt = {
  id: string
  cancelled: boolean
  nativeStarted: boolean
  nativeSettled: boolean
  finished: Promise<void>
  finish: () => void
  owner: symbol
  cancellation: Promise<void> | null
  cancelInFlight: Promise<void> | null
}

const activeDownloadAttempts = new Map<string, DownloadAttempt>()

function cancelDownloadAttempt(
  modelId: string,
  attempt: DownloadAttempt
): Promise<void> {
  if (attempt.cancelInFlight) return attempt.cancelInFlight
  const request = getDownloadRuntime().cancelDownload(modelId, attempt.id)
  attempt.cancellation = request
  attempt.cancelInFlight = request
  void request.then(
    () => {
      if (attempt.cancelInFlight === request) attempt.cancelInFlight = null
    },
    () => {
      if (attempt.cancelInFlight === request) attempt.cancelInFlight = null
    }
  )
  return request
}

export type ModelPickerContainerProps = {
  onBusyChange?: (busy: boolean) => void
}

export type ModelPickerContainerHandle = {
  benchmarkSelected: () => boolean
}

export const ModelPickerContainer = forwardRef<
  ModelPickerContainerHandle,
  ModelPickerContainerProps
>(function ModelPickerContainer({ onBusyChange }, ref) {
  const records = useModelStore((s) => s.records)
  const activeModelId = useModelStore((s) => s.activeModelId)
  const hydrate = useModelStore((s) => s.hydrate)
  const recordInstalled = useModelStore((s) => s.recordInstalled)
  const selectModel = useModelStore((s) => s.selectModel)
  const recordBenchmark = useModelStore((s) => s.recordBenchmark)
  const recordInterruptedDownload = useModelStore(
    (s) => s.recordInterruptedDownload
  )
  const forget = useModelStore((s) => s.forget)
  const status = useModelStore((s) => s.status)
  const modelError = useModelStore((s) => s.error)
  const retryPersist = useModelStore((s) => s.retryPersist)
  const [retryingState, setRetryingState] = useState(false)
  // Settings is reachable mid-session (#47 B2). Model setup is safe while AI
  // is off, but locks once the live loop owns the shared sidecar.
  const sessionActive = useSessionStore((s) => s.status === 'active')
  const aiFeaturesEnabled = useSettingsStore((s) => s.values.aiFeaturesEnabled)
  const actionsLocked = sessionActive && aiFeaturesEnabled

  const [cards, setCards] = useState<Record<string, CardState>>(() =>
    emptyPickerState()
  )
  const [hfTokenPresent, setHfTokenPresent] = useState(false)
  const [hfTokenChecked, setHfTokenChecked] = useState(false)

  const benchmarkActivity = useBenchmarkActivity()
  const benchmarkModelId = benchmarkActivity.modelId
  const setupBusy =
    benchmarkModelId !== null ||
    Object.values(cards).some(
      (card) => card.phase !== 'idle' && card.phase !== 'failed'
    )

  useEffect(() => {
    onBusyChange?.(setupBusy)
  }, [onBusyChange, setupBusy])

  useEffect(
    () => () => {
      onBusyChange?.(false)
    },
    [onBusyChange]
  )

  // A4 — the latest `bytes_received` seen on a 'downloading' event per model.
  // The Rust terminal failed/cancelled events hardcode bytes_received: 0 (they
  // report the all-files summary, not the in-flight byte count), so we stash
  // the running value from the streaming events and use it when the download
  // ends abnormally. This is the same offset the Rust side Range-resumes from
  // (the running count includes any prior resume offset), so the "X
  // downloaded" resume label stays honest.
  const lastDownloadBytes = useRef<Record<string, number>>({})
  const downloadAttempts = useRef(activeDownloadAttempts)
  const downloadOwner = useRef(Symbol())
  const mounted = useRef(true)

  const updateCard = useCallback((modelId: string, patch: CardUpdate) => {
    if (!mounted.current) return
    setCards((prev) => {
      const existing =
        prev[modelId] ??
        ({
          ...emptyPickerState()[modelId],
        } satisfies CardState)
      return { ...prev, [modelId]: { ...existing, ...patch } }
    })
  }, [])

  useEffect(() => {
    mounted.current = true
    const owner = downloadOwner.current
    return () => {
      mounted.current = false
      for (const [modelId, attempt] of activeDownloadAttempts) {
        if (attempt.owner !== owner || attempt.nativeSettled) continue
        attempt.cancelled = true
        if (attempt.nativeStarted && !attempt.nativeSettled) {
          attempt.cancellation = cancelDownloadAttempt(modelId, attempt)
          void attempt.cancellation.catch(() => {})
        }
      }
    }
  }, [])

  // Notify the settings gate in the originating click before async work can
  // yield. The derived setupBusy effect keeps it accurate after that first
  // transition, including when several cards have work in flight.
  const startCardWork = useCallback(
    (modelId: string, patch: CardUpdate) => {
      onBusyChange?.(true)
      updateCard(modelId, patch)
    },
    [onBusyChange, updateCard]
  )

  // Hydrate persistent records once on mount.
  //
  // I83 — retry on `'error'` too, not only `'loading'`. A LazyStore read of
  // models.json can fail transiently (an AV scanner holding the file, a
  // partial write from a previous run), and `status: 'error'` used to be
  // terminal for the whole process: `activeModelId` stayed null, so no AI ran
  // for any session until the app was restarted, and this — the one surface
  // that could re-read it — refused to try. `hydrate()` early-returns only on
  // `'ready'`, and this effect's deps re-run it on a status CHANGE rather than
  // in a loop, so a persistent failure costs one attempt per visit here.
  useEffect(() => {
    if (status !== 'ready') void hydrate()
  }, [status, hydrate])

  // Recheck the cards after hydration or a successful Retry, so an earlier
  // metadata failure cannot leave installed files displayed as absent.
  useEffect(() => {
    if (status !== 'ready') return
    let cancelled = false
    void (async () => {
      const runtime = getDownloadRuntime()
      for (const spec of SUPPORTED_MODELS) {
        try {
          const state = await runtime.installState(spec.id)
          if (cancelled) return
          updateCard(spec.id, {
            installState: {
              modelExists: state.model.exists,
              mmprojExists: state.mmproj.exists,
            },
          })
        } catch {
          // command may not be wired yet (Storybook / unit env); ignore
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [status, updateCard])

  // Probe HF-token presence once. A thrown invoke (Storybook, a locked
  // keychain/Secret Service, or an unavailable native runtime) is treated as
  // "no token" here; the save path surfaces the actionable native error.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const present = await getHfTokenRuntime().present()
        if (!cancelled) setHfTokenPresent(present)
      } catch {
        if (!cancelled) setHfTokenPresent(false)
      } finally {
        if (!cancelled) setHfTokenChecked(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // A4 — record an interruption from the last streaming byte count we saw for
  // this model. No-op when we never observed any bytes (the picker keeps the
  // plain "Download"/"Re-download" CTA rather than fabricating a resume label).
  const recordPartialFromLastSeen = useCallback(
    (modelId: string) => {
      const bytes = lastDownloadBytes.current[modelId]
      if (typeof bytes === 'number' && bytes > 0) {
        void recordInterruptedDownload(modelId, bytes).catch(() => {})
      }
    },
    [recordInterruptedDownload]
  )

  const handleProgress = useCallback(
    (evt: ProgressEvent) => {
      const attempt = downloadAttempts.current.get(evt.model_id)
      if (
        !attempt?.nativeStarted ||
        attempt.nativeSettled ||
        evt.download_id !== attempt.id
      )
        return
      if (attempt.cancelled) {
        // Cancellation can reach Rust before model_download has registered its
        // flag. A first transfer event closes that transition race (#387).
        attempt.cancellation = cancelDownloadAttempt(evt.model_id, attempt)
        void attempt.cancellation.catch(() => {})
        return
      }
      const next = progressEventToPhase(evt)
      if (next) {
        // A4 — only the streaming 'downloading' events carry a real byte
        // count; stash the running value so a later terminal failed/cancelled
        // event (which reports 0) can record an honest resume offset.
        if (evt.phase === 'downloading' && evt.bytes_received > 0) {
          lastDownloadBytes.current[evt.model_id] = evt.bytes_received
        }
        const fraction = downloadFraction(evt)
        updateCard(evt.model_id, {
          phase: next,
          downloadProgress: fraction,
          errorMessage: null,
        })
        return
      }
      if (evt.phase === 'failed') {
        updateCard(evt.model_id, {
          phase: 'failed',
          downloadProgress: null,
          errorMessage: evt.error ?? 'Download failed.',
        })
        // A4 — the backend keeps the `.tmp` on a stream/write error, so the
        // next download Range-resumes. The terminal event itself carries
        // bytes_received: 0 (it's the all-files summary), so use the running
        // count stashed from the last 'downloading' event. Record the partial
        // so the picker reads as "Resume download".
        recordPartialFromLastSeen(evt.model_id)
        return
      }
      if (evt.phase === 'cancelled') {
        updateCard(evt.model_id, {
          phase: 'idle',
          downloadProgress: null,
          errorMessage: null,
        })
        // A4 — cancel also keeps the `.tmp` (Rust comment), so a cancelled
        // download is resumable too. Same byte-count caveat as 'failed'.
        recordPartialFromLastSeen(evt.model_id)
        return
      }
      if (evt.phase === 'done' && evt.file === 'all') {
        // The whole download finished (the terminal all-files summary); any
        // stale partial marker is cleared by recordInstalled. Drop the running
        // byte count so a future download of the same model starts its resume
        // accounting clean. Per-file 'done' events (file === 'model'/'mmproj')
        // are NOT terminal — the next file's 'downloading' events will refresh
        // the running count — so we leave the stash alone for those.
        delete lastDownloadBytes.current[evt.model_id]
      }
      // 'done' is otherwise handled by the in-flight download coordinator,
      // which records the install and returns the card to idle.
    },
    [updateCard, recordPartialFromLastSeen]
  )

  // Subscribe to download progress events. Cleanup on unmount.
  useEffect(() => {
    let unlisten: (() => void) | null = null
    let cancelled = false
    void (async () => {
      try {
        const fn = await getDownloadRuntime().subscribeProgress(handleProgress)
        if (cancelled) {
          fn()
          return
        }
        unlisten = fn
      } catch {
        // Storybook / unit harness without Tauri events: silently skip.
      }
    })()
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [handleProgress])

  const refreshInstallState = useCallback(
    async (spec: ModelSpec) => {
      try {
        const state = await getDownloadRuntime().installState(spec.id)
        updateCard(spec.id, {
          installState: {
            modelExists: state.model.exists,
            mmprojExists: state.mmproj.exists,
          },
        })
      } catch {
        // ignore — idle state is a safe fallback
      }
    },
    [updateCard]
  )

  const runBenchmarkFor = useCallback(
    async (spec: ModelSpec) => {
      const unavailable = getModelUnavailableReason(spec.id)
      if (unavailable) {
        toast.info(unavailable)
        return
      }

      // Never let the benchmark process coexist with enabled AI. Even outside
      // a session, one could start while the multi-minute benchmark owns the
      // singleton sidecar. Benchmarking during an AI-off session is safe and
      // is the intended "Benchmark first" path.
      if (useSettingsStore.getState().values.aiFeaturesEnabled) {
        updateCard(spec.id, {
          phase: 'idle',
          downloadProgress: null,
          errorMessage: null,
        })
        toast.info(strings.ai.picker.benchmarkWhileAiEnabled)
        return
      }
      const runtime = getDownloadRuntime()
      startCardWork(spec.id, {
        phase: 'benchmark-starting',
        downloadProgress: null,
        errorMessage: null,
      })
      try {
        const paths = await runtime.paths(spec.id)
        const result = await runBenchmark(spec, {
          modelPath: paths.model_path,
          mmprojPath: paths.mmproj_path,
          onProgress: (p: BenchmarkProgress) => {
            const phase = benchmarkPhaseToCard(p)
            updateCard(spec.id, {
              phase,
              benchmarkSampleIndex: p.phase === 'sample' ? p.index : undefined,
              benchmarkSampleTotal: p.phase === 'sample' ? p.total : undefined,
            })
          },
        })
        await recordBenchmark(spec.id, result)
        updateCard(spec.id, {
          phase: 'idle',
          downloadProgress: null,
          benchmarkSampleIndex: undefined,
          benchmarkSampleTotal: undefined,
          errorMessage: null,
        })
        toast.success(
          strings.ai.picker.readyToast(spec.displayName, result.p95Sec)
        )
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err)
        // I73 — the bare engine_not_installed sentinel would otherwise land
        // on the card verbatim; the engine row is the fix, name it.
        const message =
          raw === ERR_ENGINE_NOT_INSTALLED
            ? strings.ai.picker.engineMissing
            : raw
        updateCard(spec.id, {
          phase: 'failed',
          downloadProgress: null,
          errorMessage: message,
        })
      }
    },
    [updateCard, startCardWork, recordBenchmark]
  )

  const runDownload = useCallback(
    async (spec: ModelSpec) => {
      const unavailable = getModelUnavailableReason(spec.id)
      if (unavailable) {
        toast.info(unavailable)
        return
      }

      const runtime = getDownloadRuntime()
      const previous = downloadAttempts.current.get(spec.id)
      if (previous?.nativeStarted) {
        startCardWork(spec.id, {
          phase: 'cancelling',
          downloadProgress: null,
          errorMessage: null,
        })
        await previous.finished
        if (!mounted.current) return
      }
      let finish!: () => void
      const finished = new Promise<void>((resolve) => {
        finish = resolve
      })
      const attempt: DownloadAttempt = {
        id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
        cancelled: false,
        nativeStarted: false,
        nativeSettled: false,
        finished,
        finish,
        owner: downloadOwner.current,
        cancellation: null,
        cancelInFlight: null,
      }
      downloadAttempts.current.set(spec.id, attempt)
      try {
        const stillCurrent = () =>
          downloadAttempts.current.get(spec.id) === attempt
        const cancelled = () => attempt.cancelled || !stillCurrent()
        startCardWork(spec.id, {
          phase: 'starting',
          downloadProgress: 0,
          errorMessage: null,
        })

        // 1) HEAD-check both URLs to fail fast on size mismatch / auth errors
        // before committing to the full download.
        const files = specToFileRequests(spec)
        try {
          for (const file of files) {
            if (cancelled()) return
            const head = await runtime.headCheck(file.url, spec.gated)
            if (cancelled()) return
            if (head.status === 401 || head.status === 403) {
              throw new Error(
                spec.gated
                  ? strings.ai.picker.hfRejectedDetailed(
                      head.status,
                      spec.hfRepo
                    )
                  : strings.ai.picker.hfRejected(head.status)
              )
            }
            if (head.status >= 400) {
              throw new Error(
                strings.ai.picker.headBadUrl(file.url, head.status)
              )
            }
            if (
              head.content_length != null &&
              head.content_length !== file.size_bytes
            ) {
              throw new Error(
                strings.ai.picker.sizeMismatch(
                  head.content_length,
                  file.kind,
                  file.size_bytes
                )
              )
            }
          }
        } catch (err) {
          if (cancelled()) return
          const message = err instanceof Error ? err.message : String(err)
          updateCard(spec.id, {
            phase: 'failed',
            downloadProgress: null,
            errorMessage: message,
          })
          return
        }

        // 2) Kick off the actual download. Progress events flip phase via the
        // listener installed in useEffect above.
        if (cancelled()) return
        attempt.nativeStarted = true
        try {
          await runtime.startDownload(spec.id, files, spec.gated, attempt.id)
          attempt.nativeSettled = true
        } catch (err) {
          attempt.nativeSettled = true
          await attempt.cancellation?.catch(() => {})
          if (!stillCurrent()) return
          recordPartialFromLastSeen(spec.id)
          const message = err instanceof Error ? err.message : String(err)
          if (message === 'cancelled' || attempt.cancelled) {
            updateCard(spec.id, {
              phase: 'idle',
              downloadProgress: null,
              errorMessage: null,
            })
          } else {
            updateCard(spec.id, {
              phase: 'failed',
              downloadProgress: null,
              errorMessage: message,
            })
          }
          await refreshInstallState(spec)
          return
        }

        // Native success means both verified files are installed. Persist that
        // result even if Settings closes or a late cancellation loses the race.
        await recordInstalled(spec.id)

        // First install becomes the selected model, but never switch models as
        // an in-flight download finishes while AI is enabled. That would bypass
        // the unbenchmarked enable warning. A later model stays installed until
        // the user explicitly clicks "Use model."
        let selected = false
        const modelState = useModelStore.getState()
        const aiEnabled = useSettingsStore.getState().values.aiFeaturesEnabled
        if (!modelState.activeModelId && !aiEnabled) {
          await selectModel(spec.id)
          selected = true
        }

        await attempt.cancellation?.catch(() => {})
        await refreshInstallState(spec)
        updateCard(spec.id, {
          phase: 'idle',
          downloadProgress: null,
          errorMessage: null,
        })
        toast.success(
          selected
            ? strings.ai.picker.installedAndSelectedToast(spec.displayName)
            : strings.ai.picker.installedToast(spec.displayName)
        )
      } finally {
        if (downloadAttempts.current.get(spec.id) === attempt)
          downloadAttempts.current.delete(spec.id)
        attempt.finish()
      }
    },
    [
      updateCard,
      startCardWork,
      recordPartialFromLastSeen,
      refreshInstallState,
      recordInstalled,
      selectModel,
    ]
  )

  const onDownload = useCallback(
    (spec: ModelSpec) => {
      void runDownload(spec).catch((err) => {
        const message = err instanceof Error ? err.message : String(err)
        updateCard(spec.id, {
          phase: 'failed',
          downloadProgress: null,
          errorMessage: message,
        })
        toast.error(strings.ai.picker.saveStateError(message))
      })
    },
    [runDownload, updateCard]
  )

  const onBenchmark = useCallback(
    (spec: ModelSpec) => {
      void runBenchmarkFor(spec)
    },
    [runBenchmarkFor]
  )

  useImperativeHandle(
    ref,
    () => ({
      benchmarkSelected: () => {
        const selectedId = useModelStore.getState().activeModelId
        const selected = SUPPORTED_MODELS.find((spec) => spec.id === selectedId)
        if (!selected || getModelUnavailableReason(selected.id)) return false
        onBenchmark(selected)
        return true
      },
    }),
    [onBenchmark]
  )

  const onActivate = useCallback(
    (spec: ModelSpec) => {
      void (async () => {
        const unavailable = getModelUnavailableReason(spec.id)
        if (unavailable) {
          toast.info(unavailable)
          return
        }
        const sessionOwnsSidecar =
          useSessionStore.getState().status === 'active' &&
          useSettingsStore.getState().values.aiFeaturesEnabled
        if (sessionOwnsSidecar) {
          toast.info(strings.ai.picker.modelChangesWhileAiRunning)
          return
        }

        try {
          const existingRecord = useModelStore.getState().records[spec.id]
          if (!existingRecord || existingRecord.installedAt == null) {
            await recordInstalled(spec.id)
          }
          const benchmark =
            useModelStore.getState().records[spec.id]?.benchmark ?? null
          const settings = useSettingsStore.getState()
          if (
            settings.values.aiFeaturesEnabled &&
            (!benchmark || isBenchmarkStale(benchmark))
          ) {
            toast.info(strings.ai.picker.selectUnbenchmarkedTurnAiOff)
            return
          }
          await selectModel(spec.id)
          toast.success(strings.ai.picker.selectedToast(spec.displayName))
        } catch (err) {
          toast.error(
            strings.ai.picker.selectErrorToast(
              spec.displayName,
              err instanceof Error ? err.message : String(err)
            )
          )
        }
      })()
    },
    [recordInstalled, selectModel]
  )

  const onCancel = useCallback(
    (spec: ModelSpec) => {
      const attempt = downloadAttempts.current.get(spec.id)
      if (!attempt || attempt.nativeSettled) return
      attempt.cancelled = true
      if (!attempt.nativeStarted) {
        updateCard(spec.id, {
          phase: 'idle',
          downloadProgress: null,
          errorMessage: null,
        })
        return
      }
      updateCard(spec.id, { phase: 'cancelling' })
      attempt.cancellation = cancelDownloadAttempt(spec.id, attempt)
      void attempt.cancellation.catch((err) => {
        if (downloadAttempts.current.get(spec.id) !== attempt) return
        const message = err instanceof Error ? err.message : String(err)
        updateCard(spec.id, { phase: 'cancelling', errorMessage: message })
      })
    },
    [updateCard]
  )

  const onRemove = useCallback(
    (spec: ModelSpec) => {
      void (async () => {
        if (
          useModelStore.getState().activeModelId === spec.id &&
          !getModelUnavailableReason(spec.id) &&
          useSettingsStore.getState().values.aiFeaturesEnabled
        ) {
          toast.info(strings.ai.picker.removeActiveTurnAiOff)
          return
        }
        startCardWork(spec.id, {
          phase: 'removing',
          downloadProgress: null,
          errorMessage: null,
        })
        try {
          await getDownloadRuntime().remove(spec.id)
          await refreshInstallState(spec)
          await forget(spec.id)
          updateCard(spec.id, {
            phase: 'idle',
            downloadProgress: null,
            errorMessage: null,
          })
          toast.success(strings.ai.picker.removedToast(spec.displayName))
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          updateCard(spec.id, {
            phase: 'failed',
            downloadProgress: null,
            errorMessage: message,
          })
          toast.error(
            strings.ai.picker.removeErrorToast(spec.displayName, message)
          )
        }
      })()
    },
    [forget, refreshInstallState, startCardWork, updateCard]
  )

  const onSaveHfToken = useCallback((token: string) => {
    void (async () => {
      try {
        await getHfTokenRuntime().save(token)
        setHfTokenPresent(true)
        toast.success(strings.settings.ai.hfToken.savedToast)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        toast.error(`${strings.settings.ai.hfToken.saveErrorPrefix}${message}`)
      }
    })()
  }, [])

  const onClearHfToken = useCallback(() => {
    void (async () => {
      try {
        await getHfTokenRuntime().clear()
        setHfTokenPresent(false)
        toast.success(strings.settings.ai.hfToken.removedToast)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        toast.error(
          `${strings.settings.ai.hfToken.removeErrorPrefix}${message}`
        )
      }
    })()
  }, [])

  // Reproject `cards` with the latest record from useModelStore.
  const perModel: Record<string, PickerStateForModel> = Object.fromEntries(
    SUPPORTED_MODELS.map((spec) => {
      const card = cards[spec.id] ?? emptyPickerState()[spec.id]
      return [
        spec.id,
        {
          ...card,
          ...(benchmarkModelId === spec.id && benchmarkActivity.progress
            ? {
                phase: benchmarkPhaseToCard(benchmarkActivity.progress),
                benchmarkSampleIndex:
                  benchmarkActivity.progress.phase === 'sample'
                    ? benchmarkActivity.progress.index
                    : undefined,
                benchmarkSampleTotal:
                  benchmarkActivity.progress.phase === 'sample'
                    ? benchmarkActivity.progress.total
                    : undefined,
              }
            : {}),
          record: records[spec.id] ?? null,
        },
      ]
    })
  )

  const props: ModelPickerProps = {
    perModel,
    activeModelId,
    hfTokenPresent: hfTokenChecked ? hfTokenPresent : false,
    guide: <ModelGuide records={records} />,
    actions: {
      onDownload,
      onActivate,
      onBenchmark,
      onCancel,
      onRemove,
      onSaveHfToken,
      onClearHfToken,
    },
    actionsLocked,
    benchmarkBusy: benchmarkModelId !== null,
  }

  return (
    <div className="flex flex-col gap-4">
      {modelError ? (
        <div role="alert" className="flex items-center justify-between gap-5">
          <p className="min-w-0 text-sm break-words text-status-alerted select-text">
            {status === 'error'
              ? strings.ai.picker.loadStateError(modelError)
              : strings.ai.picker.unsavedState(modelError)}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={retryingState}
            onClick={() => {
              setRetryingState(true)
              void (status === 'error' ? hydrate() : retryPersist())
                .catch(() => {})
                .finally(() => setRetryingState(false))
            }}
          >
            {status === 'error'
              ? strings.common.actions.retry
              : strings.ai.picker.retrySaveCta}
          </Button>
        </div>
      ) : null}
      {status !== 'error' ? <ModelPicker {...props} /> : null}
    </div>
  )
})

function benchmarkPhaseToCard(p: BenchmarkProgress): DownloadPhase {
  switch (p.phase) {
    case 'starting-sidecar':
      return 'benchmark-starting'
    case 'loading-image':
      return 'benchmark-loading-image'
    case 'warmup':
    case 'sample':
      return 'benchmark-running'
    case 'done':
      return 'idle'
  }
}
