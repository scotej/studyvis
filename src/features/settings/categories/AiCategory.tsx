import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react'
import { toast } from 'sonner'

import { ScreenCapturePermissionOverlay } from '@/components/ScreenCapturePermissionOverlay'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Stepper } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  ALERT_THRESHOLD_MAX,
  ALERT_THRESHOLD_MIN,
  CaptureError,
  CONFIDENCE_FLOOR_MAX,
  DEFAULT_CTX_SIZE,
  effectiveIntervalSec,
  ERR_AI_DISABLED,
  ERR_ENGINE_NOT_INSTALLED,
  FALLBACK_SAMPLE_INTERVAL_SEC,
  getAiEnableReadiness,
  getAiPlatformSupported,
  readEngineInfo,
  useAiPlatformSupported,
  getDownloadRuntime,
  getEngineRuntime,
  getHfTokenRuntime,
  getModel,
  isBenchmarkStale,
  MAX_SAMPLE_INTERVAL_SEC,
  ModelPickerContainer,
  preacquireScreenStream,
  requestScreenCapturePermission,
  useModelStore,
  useSidecarStore,
  WARNING_THRESHOLD_MAX,
  WARNING_THRESHOLD_MIN,
  computeDeviceId,
  createAiComputeDeviceSelectionGuard,
  hydrateAiComputeDeviceSelection,
  isAiComputeDeviceSelection,
  persistAiComputeDeviceSelection,
  readCachedAiComputeDeviceSelection,
  type AiComputeDeviceSelection,
  type EngineInfo,
  type EngineProgressEvent,
  type ModelPickerContainerHandle,
} from '@/features/ai'
import {
  getModelUnavailableReason,
  MODEL_UNAVAILABLE_ERROR,
} from '@/features/ai/models'
import { useSessionStore } from '@/stores/sessionStore'
import {
  useSettingsStore,
  type CaptureDisplaysMode,
} from '@/stores/settingsStore'
import { strings } from '@/strings'

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// A3 — the off-task-sensitivity slider's lowest user-reachable value. The
// programmatic floor CONFIDENCE_FLOOR_MIN is 0, which is the special "gate
// disabled / trust every off-task call" value; exposing it on the slider would
// make a full drag-left jump discontinuously from "skip almost every off-task
// call" (0.05) to "count every off-task call" (0) — the opposite of the
// fewer-false-alarms direction the user is dragging toward. We keep 0 as the
// internal disable and start the UI at 0.05.
const CONFIDENCE_FLOOR_UI_MIN = 0.05

const CAPTURE_DISPLAYS: ReadonlyArray<{
  value: CaptureDisplaysMode
  label: string
}> = [
  {
    value: 'primary',
    label: strings.settings.ai.captureDisplays.options.primary,
  },
  { value: 'all', label: strings.settings.ai.captureDisplays.options.all },
]

// The master AI gate controls live capture and scoring, not model setup.
// Downloads, selection, engine setup, and optional benchmarks remain available
// while AI is off. Side-effects (permission seed on enable, sidecar stop on
// disable) are orchestrated here so the settings store stays in the `@/stores`
// layer with no `@/features/ai` import.
export function AiCategory() {
  const aiFeaturesEnabled = useSettingsStore((s) => s.values.aiFeaturesEnabled)
  const aiPlatformSupported = useAiPlatformSupported()
  const setAiFeaturesEnabled = useSettingsStore((s) => s.setAiFeaturesEnabled)
  const warningThreshold = useSettingsStore((s) => s.values.warningThreshold)
  const alertThreshold = useSettingsStore((s) => s.values.alertThreshold)
  const sampleIntervalSec = useSettingsStore((s) => s.values.sampleIntervalSec)
  const offTaskConfidenceFloor = useSettingsStore(
    (s) => s.values.offTaskConfidenceFloor
  )
  const setWarningThreshold = useSettingsStore((s) => s.setWarningThreshold)
  const setAlertThreshold = useSettingsStore((s) => s.setAlertThreshold)
  const setOffTaskConfidenceFloor = useSettingsStore(
    (s) => s.setOffTaskConfidenceFloor
  )
  const setSampleIntervalSec = useSettingsStore((s) => s.setSampleIntervalSec)
  const debugLogEnabled = useSettingsStore((s) => s.values.debugLogEnabled)
  const setDebugLogEnabled = useSettingsStore((s) => s.setDebugLogEnabled)
  const sessionTimelineEnabled = useSettingsStore(
    (s) => s.values.sessionTimelineEnabled
  )
  const setSessionTimelineEnabled = useSettingsStore(
    (s) => s.setSessionTimelineEnabled
  )
  const captureDisplays = useSettingsStore((s) => s.values.captureDisplays)
  const setCaptureDisplays = useSettingsStore((s) => s.setCaptureDisplays)
  const engineAutoInstall = useSettingsStore((s) => s.values.engineAutoInstall)
  const setEngineAutoInstall = useSettingsStore((s) => s.setEngineAutoInstall)
  const sessionActive = useSessionStore((s) => s.status === 'active')
  const copy = strings.settings.ai

  const activeModelId = useModelStore((s) => s.activeModelId)
  const modelStatus = useModelStore((s) => s.status)
  const modelRecords = useModelStore((s) => s.records)
  const modelUnavailableReason = getModelUnavailableReason(activeModelId)
  const activeBenchmark = activeModelId
    ? (modelRecords[activeModelId]?.benchmark ?? null)
    : null
  const measuredSampleInterval =
    activeBenchmark && !isBenchmarkStale(activeBenchmark)
      ? activeBenchmark.sampleIntervalSec
      : undefined
  const hasMeasuredFloor =
    typeof measuredSampleInterval === 'number' && measuredSampleInterval >= 1
  const measuredFloor = hasMeasuredFloor
    ? (measuredSampleInterval as number)
    : FALLBACK_SAMPLE_INTERVAL_SEC

  const sidecarStatus = useSidecarStore((s) => s.status)
  const sidecarLastError = useSidecarStore((s) => s.lastError)

  const [permissionOverlayOpen, setPermissionOverlayOpen] = useState(false)
  const permissionLifetime = useRef({ active: true })
  const permissionRequest = useRef(0)
  useLayoutEffect(() => {
    const operation = { active: true }
    permissionLifetime.current = operation
    return () => {
      operation.active = false
    }
  }, [sessionActive])
  const handlePermissionOpenChange = useCallback((next: boolean) => {
    if (!next) permissionRequest.current++
    setPermissionOverlayOpen(next)
  }, [])
  const [benchmarkWarningOpen, setBenchmarkWarningOpen] = useState(false)
  const [modelSetupBusy, setModelSetupBusy] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [tokenPresent, setTokenPresent] = useState<boolean | null>(null)
  const [engineInfo, setEngineInfo] = useState<EngineInfo | null>(null)
  const [engineProgress, setEngineProgress] =
    useState<EngineProgressEvent | null>(null)
  const [installingEngine, setInstallingEngine] = useState(false)
  const [computeDevice, setComputeDevice] = useState<AiComputeDeviceSelection>(
    readCachedAiComputeDeviceSelection
  )
  const [savingComputeDevice, setSavingComputeDevice] = useState(false)
  const [computeDeviceSaveError, setComputeDeviceSaveError] = useState(false)
  const computeDeviceSelectionGuardRef = useRef(
    createAiComputeDeviceSelectionGuard()
  )
  const modelPickerSectionRef = useRef<HTMLDivElement>(null)
  const modelPickerRef = useRef<ModelPickerContainerHandle>(null)

  const refreshEngineInfo = useCallback(async () => {
    try {
      setEngineInfo(await readEngineInfo())
    } catch {
      setEngineInfo(null)
    }
  }, [])

  // Engine setup remains visible while AI is off, so keep presence and live
  // install progress current for the whole time this settings pane is open.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot engine presence check: refreshEngineInfo awaits the Tauri command before any setState fires (same suppression as refreshTokenPresence above).
    void refreshEngineInfo()
    let unlisten: (() => void) | null = null
    let disposed = false
    void getEngineRuntime()
      .subscribeProgress((event) => {
        if (event.phase === 'done' || event.phase === 'failed') {
          setEngineProgress(null)
          void refreshEngineInfo()
        } else {
          setEngineProgress(event)
        }
      })
      .then((fn) => {
        if (disposed) fn()
        else unlisten = fn
      })
      .catch(() => {})
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [refreshEngineInfo])

  // The canonical hardware choice lives in a dedicated Tauri store so it can
  // be read by Rust before llama-server starts. localStorage is only the
  // synchronous benchmark-fingerprint mirror used before this hydration lands.
  useEffect(() => {
    let disposed = false
    const hydrationOperation =
      computeDeviceSelectionGuardRef.current.hydrationSnapshot()
    void hydrateAiComputeDeviceSelection().then((selection) => {
      if (
        !disposed &&
        computeDeviceSelectionGuardRef.current.isCurrent(hydrationOperation)
      ) {
        setComputeDevice(selection)
      }
    })
    return () => {
      disposed = true
    }
  }, [])

  const refreshTokenPresence = useCallback(async () => {
    try {
      setTokenPresent(await getHfTokenRuntime().present())
    } catch {
      setTokenPresent(null)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot keychain presence check: refreshTokenPresence awaits the Tauri command before any setState fires (same suppression as SessionsCategory / useIdentity.refresh).
    void refreshTokenPresence()
  }, [refreshTokenPresence])

  // One-shot OS permission seed (V2-P3 carryover): never call captureScreen()
  // to probe — `requestScreenCapturePermission` is the dedicated seed.
  const seedScreenPermission = useCallback(async () => {
    try {
      await requestScreenCapturePermission()
    } catch (err) {
      if (err instanceof CaptureError && err.code === 'screen_capture_denied') {
        setPermissionOverlayOpen(true)
        return
      }
      // Any other failure (no video track, getDisplayMedia odd in the
      // webview) is not a reason to undo the toggle: screen recording is
      // only needed once a session starts, which is where the loop asks
      // again. Keep AI on so the model picker stays available.
      toast(copy.permissions.pickModelFirstBody)
    }
  }, [copy.permissions.pickModelFirstBody])

  const applyToggle = useCallback(
    async (next: boolean) => {
      if (next && !getAiPlatformSupported()) return
      const unavailable = getModelUnavailableReason(
        useModelStore.getState().activeModelId
      )
      if (next && unavailable) {
        toast.info(unavailable)
        modelPickerSectionRef.current?.scrollIntoView({ block: 'start' })
        return
      }
      // V2-P9 gesture fix — when a session is already running, flipping AI
      // on fires sampleLoop's boot() from a useEffect the instant
      // aiFeaturesEnabled lands, with no gesture of its own to acquire the
      // long-lived screen stream. THIS click is the only gesture available,
      // so pre-acquire (stashed for boot() to consume) before any of the
      // slower `setAiFeaturesEnabled` IPC round-trips below can eat the
      // transient-activation window. Must run before any `await`.
      if (next && sessionActive) {
        void preacquireScreenStream()
      }
      setToggling(true)
      try {
        await setAiFeaturesEnabled(next)
        if (next) {
          // The pre-acquire above already covers the mid-session case;
          // seeding again here would be a second getDisplayMedia() call
          // with no gesture left to satisfy it.
          if (!sessionActive) await seedScreenPermission()
        } else {
          // V2-P1 carryover: terminate the llama-server child + unwind the
          // health-poll loop the moment the gate closes. Records + on-disk
          // model files are intentionally NOT touched — the toggle is a
          // runtime gate, not an uninstall.
          await useSidecarStore.getState().stop()
        }
      } finally {
        setToggling(false)
      }
    },
    [seedScreenPermission, setAiFeaturesEnabled, sessionActive]
  )

  const handleToggle = useCallback(
    (next: boolean) => {
      if (!next) {
        void applyToggle(false)
        return
      }

      if (!getAiPlatformSupported()) return
      const unavailable = getModelUnavailableReason(
        useModelStore.getState().activeModelId
      )
      if (unavailable) {
        toast.info(unavailable)
        modelPickerSectionRef.current?.scrollIntoView({ block: 'start' })
        return
      }

      if (
        modelSetupBusy ||
        (!aiFeaturesEnabled &&
          (sidecarStatus === 'starting' ||
            sidecarStatus === 'running' ||
            sidecarStatus === 'stopping'))
      ) {
        toast.info(copy.enable.benchmarkBusyToast)
        return
      }

      const readiness = getAiEnableReadiness({
        status: modelStatus,
        activeModelId,
        records: modelRecords,
      })
      if (readiness === 'loading') {
        toast.info(copy.enable.loadingToast)
        return
      }
      if (readiness === 'error') {
        toast.error(copy.enable.modelErrorToast)
        return
      }
      if (readiness === 'no-model') {
        toast.info(copy.enable.pickModelFirstToast)
        modelPickerSectionRef.current?.scrollIntoView({ block: 'start' })
        return
      }
      if (readiness === 'unbenchmarked') {
        setBenchmarkWarningOpen(true)
        return
      }
      void applyToggle(true)
    },
    [
      activeModelId,
      aiFeaturesEnabled,
      applyToggle,
      copy.enable,
      modelRecords,
      modelSetupBusy,
      modelStatus,
      sidecarStatus,
    ]
  )

  const handleBenchmarkFirst = useCallback(() => {
    setBenchmarkWarningOpen(false)
    modelPickerSectionRef.current?.scrollIntoView({ block: 'start' })
    modelPickerRef.current?.benchmarkSelected()
  }, [])

  const handleEnableAnyway = useCallback(() => {
    setBenchmarkWarningOpen(false)
    // This callback is the user's click. applyToggle pre-acquires the screen
    // stream synchronously before its first await when a session is active.
    void applyToggle(true)
  }, [applyToggle])

  const handleRetryPermission = useCallback(async () => {
    if (!getAiPlatformSupported()) return
    const unavailable = getModelUnavailableReason(
      useModelStore.getState().activeModelId
    )
    if (unavailable) {
      toast.info(unavailable)
      return
    }
    const operation = permissionLifetime.current
    const request = ++permissionRequest.current
    const isCurrent = () =>
      operation.active &&
      request === permissionRequest.current &&
      getAiPlatformSupported() &&
      !getModelUnavailableReason(useModelStore.getState().activeModelId)
    try {
      await requestScreenCapturePermission()
      if (!isCurrent()) return
      setPermissionOverlayOpen(false)
      toast.success(copy.permissions.grantedToast)
    } catch (err) {
      if (!isCurrent()) return
      if (err instanceof CaptureError && err.code === 'screen_capture_denied') {
        // #402 — Retry closes the overlay before invoking us (the session
        // caller needs that contract). Restore guidance after another denial.
        setPermissionOverlayOpen(true)
        return
      }
      toast.error(
        err instanceof Error
          ? err.message
          : copy.permissions.requestErrorFallback
      )
    }
  }, [copy.permissions])

  const handleForgetToken = useCallback(async () => {
    try {
      await getHfTokenRuntime().clear()
      await refreshTokenPresence()
      toast.success(copy.hfToken.removedToast)
    } catch (err) {
      toast.error(
        err instanceof Error
          ? `${copy.hfToken.removeErrorPrefix}${err.message}`
          : copy.hfToken.removeErrorPrefix.replace(/: $/, '.')
      )
    }
  }, [refreshTokenPresence, copy.hfToken])

  const handleRestartSidecar = useCallback(async () => {
    const unavailable = getModelUnavailableReason(
      useModelStore.getState().activeModelId
    )
    if (unavailable) {
      toast.info(unavailable)
      return
    }
    if (!activeModelId) {
      toast.error(copy.sidecar.pickModelFirstToast)
      return
    }
    setRestarting(true)
    try {
      const paths = await getDownloadRuntime().paths(activeModelId)
      const port = await useSidecarStore.getState().start({
        modelPath: paths.model_path,
        mmprojPath: paths.mmproj_path,
        ctxSize: DEFAULT_CTX_SIZE,
      })
      if (port === null) {
        const error = useSidecarStore.getState().lastError
        toast.error(
          error === ERR_AI_DISABLED
            ? copy.sidecar.enableAiFirstToast
            : error === ERR_ENGINE_NOT_INSTALLED
              ? strings.ai.picker.engineMissing
              : error || copy.sidecar.restartErrorFallback
        )
        return
      }
      toast.success(copy.sidecar.restartedToast)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : copy.sidecar.restartErrorFallback
      )
    } finally {
      setRestarting(false)
    }
  }, [activeModelId, copy.sidecar])

  // Reinstall stops a running sidecar first (Rust side does it too — Windows
  // can't swap loaded DLLs), so mid-session it would kill the live AI loop;
  // the button is locked during sessions like the model picker's actions.
  const handleInstallEngine = useCallback(async () => {
    setInstallingEngine(true)
    try {
      await getEngineRuntime().install()
      await refreshEngineInfo()
      toast.success(copy.engine.installedToast)
    } catch {
      // The row's note shows the persisted last_error after refresh; the
      // toast stays calm instead of relaying a raw backend string.
      await refreshEngineInfo()
      toast.error(copy.engine.installErrorFallback)
    } finally {
      setInstallingEngine(false)
    }
  }, [copy.engine, refreshEngineInfo])

  const handleComputeDeviceChange = useCallback(
    async (value: string) => {
      if (!isAiComputeDeviceSelection(value) || value === computeDevice) return
      const previous = computeDevice
      const persistOperation =
        computeDeviceSelectionGuardRef.current.markUserChoice()
      setComputeDevice(value)
      setComputeDeviceSaveError(false)
      setSavingComputeDevice(true)
      try {
        await persistAiComputeDeviceSelection(value)
      } catch {
        if (
          computeDeviceSelectionGuardRef.current.isCurrent(persistOperation)
        ) {
          setComputeDevice(previous)
          setComputeDeviceSaveError(true)
        }
      } finally {
        if (
          computeDeviceSelectionGuardRef.current.isCurrent(persistOperation)
        ) {
          setSavingComputeDevice(false)
        }
      }
    },
    [computeDevice]
  )

  const engineBusy =
    installingEngine ||
    engineProgress !== null ||
    (engineInfo?.installing ?? false)

  const engineStatusText = (() => {
    if (engineProgress) {
      if (engineProgress.phase === 'verifying') return copy.engine.helpVerifying
      if (engineProgress.phase === 'extracting')
        return copy.engine.helpExtracting
      return engineProgress.total_bytes > 0
        ? copy.engine.helpDownloading(
            formatMb(engineProgress.bytes_received),
            formatMb(engineProgress.total_bytes)
          )
        : copy.engine.helpDownloadingIndeterminate(
            formatMb(engineProgress.bytes_received)
          )
    }
    if (!engineInfo) return copy.engine.helpMissingManual
    if (engineInfo.support_error === 'macos_ai_requires_14')
      return copy.engine.helpMacosVersion
    if (!engineInfo.supported) return copy.engine.helpUnsupported
    if (engineInfo.installing) return copy.engine.helpExtracting
    if (engineInfo.installed) {
      return engineInfo.source === 'bundled'
        ? copy.engine.helpBundled(engineInfo.version)
        : copy.engine.helpManaged(engineInfo.version)
    }
    if (engineInfo.last_error)
      return copy.engine.helpInstallError(engineInfo.last_error)
    return engineAutoInstall
      ? copy.engine.helpMissingAuto
      : copy.engine.helpMissingManual
  })()

  const selectedDeviceId = computeDeviceId(computeDevice)
  const engineDevices = engineInfo?.devices ?? []
  const selectedDeviceUnavailable =
    selectedDeviceId !== null &&
    !engineDevices.some((device) => device.id === selectedDeviceId)
  const computeDeviceLabel =
    computeDevice === 'auto'
      ? copy.hardware.auto
      : selectedDeviceId === null
        ? copy.hardware.cpu
        : (engineDevices.find((device) => device.id === selectedDeviceId)
            ?.label ?? copy.hardware.unavailableOption(selectedDeviceId))
  const computeDeviceStatus = (() => {
    if (computeDeviceSaveError) return copy.hardware.saveError
    if (engineInfo?.device_error) return copy.hardware.detectionFailed
    if (!engineInfo?.installed) return copy.hardware.engineMissing
    if (selectedDeviceUnavailable) return copy.hardware.selectedUnavailable
    if (engineDevices.length === 0) return copy.hardware.noneFound
    return null
  })()
  const computeDeviceDisabled =
    savingComputeDevice ||
    engineBusy ||
    modelSetupBusy ||
    sidecarStatus === 'starting' ||
    sidecarStatus === 'running' ||
    sidecarStatus === 'stopping'

  // Clamp the displayed value through the SAME function the loop uses so the
  // slider can't show a value below `min` (a stale override saved on a faster
  // model, then switched to a slower one) and what the user sees matches
  // what the loop will actually run.
  const effectiveInterval = effectiveIntervalSec(
    measuredFloor,
    sampleIntervalSec
  )

  const engineLocked = sessionActive && aiFeaturesEnabled
  const engineDownloadPercent =
    engineProgress?.phase === 'downloading' && engineProgress.total_bytes > 0
      ? Math.round(
          (engineProgress.bytes_received / engineProgress.total_bytes) * 100
        )
      : null
  const confidenceFloor = Math.max(
    CONFIDENCE_FLOOR_UI_MIN,
    offTaskConfidenceFloor
  )

  // Why the switch can't do what it says, if it can't.
  const supportNote =
    aiPlatformSupported === null
      ? copy.enable.checkingHelp
      : aiPlatformSupported === false && !engineInfo
        ? copy.enable.supportCheckFailedHelp
        : aiFeaturesEnabled && aiPlatformSupported === false
          ? copy.enable.unavailablePreferenceHelp
          : null

  return (
    <>
      <SettingsSection heading={copy.heading} hideHeading>
        <SettingsRow
          label={copy.enable.label}
          help={copy.enable.help}
          note={
            <>
              {supportNote ? <p>{supportNote}</p> : null}
              {!aiFeaturesEnabled || aiPlatformSupported !== true ? (
                <p>
                  {copy.enable.noChecksNote}
                  {!aiFeaturesEnabled && aiPlatformSupported !== false
                    ? ` ${copy.enable.asksForAccessNote}`
                    : null}
                </p>
              ) : !modelUnavailableReason ? (
                // D5 — only meaningful while AI can sample.
                <p>{copy.screenIndicatorNote}</p>
              ) : null}
            </>
          }
          control={
            <Switch
              checked={aiFeaturesEnabled}
              disabled={
                toggling ||
                (!aiFeaturesEnabled &&
                  (modelSetupBusy || aiPlatformSupported !== true))
              }
              onCheckedChange={(checked) => void handleToggle(Boolean(checked))}
              aria-label={copy.enable.ariaLabel}
            />
          }
        />
        {modelUnavailableReason ? (
          <p role="status" className="pb-1.5 text-sm text-status-warning">
            {modelUnavailableReason}
          </p>
        ) : null}
        {aiFeaturesEnabled &&
        (sidecarStatus === 'errored' ||
          (sidecarStatus === 'idle' && sidecarLastError !== null)) ? (
          <SettingsRow
            label={copy.sidecar.label}
            note={
              <span className="text-status-alerted select-text">
                {sidecarLastError === MODEL_UNAVAILABLE_ERROR
                  ? strings.ai.picker.unavailableReason
                  : sidecarLastError
                    ? copy.sidecar.helpLastError(sidecarLastError)
                    : copy.sidecar.helpExhausted}
              </span>
            }
            help={copy.sidecar.help}
            control={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRestartSidecar()}
                disabled={
                  restarting || !activeModelId || !!modelUnavailableReason
                }
              >
                {copy.sidecar.restartCta}
              </Button>
            }
          />
        ) : null}
        <dl
          aria-label={copy.facts.ariaLabel}
          className="grid grid-cols-[3fr_4fr_3fr_5fr] gap-x-6 py-1.5"
        >
          {copy.facts.rows.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-0.5">
              <dt className="text-xs text-text-muted">{fact.label}</dt>
              <dd className="text-sm text-balance text-text-primary">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </SettingsSection>

      <div ref={modelPickerSectionRef}>
        <ModelPickerContainer
          ref={modelPickerRef}
          onBusyChange={setModelSetupBusy}
        />
      </div>

      {aiFeaturesEnabled ? (
        <>
          <SettingsSection heading={copy.headings.checks}>
            <SettingsRow
              label={copy.sampleInterval.label}
              help={
                hasMeasuredFloor
                  ? copy.sampleInterval.helpMeasured(
                      measuredFloor,
                      MAX_SAMPLE_INTERVAL_SEC
                    )
                  : copy.sampleInterval.helpDefault(
                      measuredFloor,
                      MAX_SAMPLE_INTERVAL_SEC
                    )
              }
              control={
                <SliderControl
                  value={effectiveInterval}
                  valueText={copy.sampleInterval.value(effectiveInterval)}
                  min={measuredFloor}
                  // Keep the Radix range valid when a slow model's measured
                  // floor exceeds the ceiling (min must never be > max).
                  max={Math.max(measuredFloor, MAX_SAMPLE_INTERVAL_SEC)}
                  step={1}
                  onValueChange={(v) =>
                    void setSampleIntervalSec(v <= measuredFloor ? null : v)
                  }
                  aria-label={copy.sampleInterval.ariaLabel}
                />
              }
            />
            <SettingsRow
              label={copy.warnAfter.label}
              help={copy.warnAfter.help}
              control={
                <SliderControl
                  value={warningThreshold}
                  valueText={copy.checks(warningThreshold)}
                  min={WARNING_THRESHOLD_MIN}
                  max={WARNING_THRESHOLD_MAX}
                  step={1}
                  onValueChange={(v) => {
                    void setWarningThreshold(v)
                    // Keep the invariant warning < alert visible immediately.
                    if (v >= alertThreshold) {
                      void setAlertThreshold(
                        Math.min(v + 1, ALERT_THRESHOLD_MAX)
                      )
                    }
                  }}
                  aria-label={copy.warnAfter.ariaLabel}
                />
              }
            />
            <SettingsRow
              label={copy.alertAfter.label}
              help={copy.alertAfter.help}
              control={
                <SliderControl
                  value={alertThreshold}
                  valueText={copy.checks(alertThreshold)}
                  min={ALERT_THRESHOLD_MIN}
                  max={ALERT_THRESHOLD_MAX}
                  step={1}
                  onValueChange={(v) => {
                    const floored = Math.max(v, warningThreshold + 1)
                    void setAlertThreshold(
                      Math.min(floored, ALERT_THRESHOLD_MAX)
                    )
                  }}
                  aria-label={copy.alertAfter.ariaLabel}
                />
              }
            />
            <SettingsRow
              label={copy.confidenceFloor.label}
              help={copy.confidenceFloor.help}
              control={
                <SliderControl
                  // Clamped up to the UI min so a 0 persisted by an older
                  // build (or a hand-edited settings.json) can't park the
                  // thumb past the slider's left edge.
                  value={confidenceFloor}
                  valueText={copy.confidenceFloor.value(
                    Math.round(confidenceFloor * 100)
                  )}
                  min={CONFIDENCE_FLOOR_UI_MIN}
                  max={CONFIDENCE_FLOOR_MAX}
                  step={0.05}
                  onValueChange={(v) => void setOffTaskConfidenceFloor(v)}
                  aria-label={copy.confidenceFloor.ariaLabel}
                />
              }
            />
          </SettingsSection>

          <SettingsSection heading={copy.headings.records}>
            <SettingsRow
              label={copy.captureDisplays.label}
              note={copy.captureDisplays.note}
              help={copy.captureDisplays.help}
              control={
                <Stepper
                  value={captureDisplays}
                  onValueChange={(mode) => void setCaptureDisplays(mode)}
                  options={CAPTURE_DISPLAYS}
                  aria-label={copy.captureDisplays.ariaLabel}
                />
              }
            />
            <SettingsRow
              label={copy.sessionTimeline.label}
              note={copy.sessionTimeline.note}
              help={copy.sessionTimeline.help}
              control={
                <Switch
                  checked={sessionTimelineEnabled}
                  onCheckedChange={(checked) =>
                    void setSessionTimelineEnabled(Boolean(checked))
                  }
                  aria-label={copy.sessionTimeline.ariaLabel}
                />
              }
            />
            <SettingsRow
              label={copy.diagnostics.label}
              note={copy.diagnostics.note}
              help={copy.diagnostics.help}
              control={
                <Switch
                  checked={debugLogEnabled}
                  onCheckedChange={(checked) =>
                    void setDebugLogEnabled(Boolean(checked))
                  }
                  aria-label={copy.diagnostics.ariaLabel}
                />
              }
            />
          </SettingsSection>
        </>
      ) : null}

      <SettingsSection heading={copy.headings.engine}>
        <SettingsRow
          label={copy.engine.label}
          help={
            engineLocked
              ? copy.engine.helpLockedDuringSession
              : copy.engine.help
          }
          note={
            // Progress is conveyed as text and a meter (no spinner,
            // DESIGN-SYSTEM §10); the live region announces phase changes.
            <>
              <span role="status" aria-live="polite">
                {engineStatusText}
              </span>
              {engineDownloadPercent != null ? (
                <span className="flex w-72 items-center gap-3 pt-1">
                  <Progress
                    value={engineDownloadPercent}
                    aria-label={copy.engine.progressAriaLabel}
                  />
                  <span className="shrink-0 text-text-primary tabular-nums">
                    {engineDownloadPercent}%
                  </span>
                </span>
              ) : null}
            </>
          }
          control={
            engineInfo?.supported === false ? undefined : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleInstallEngine()}
                disabled={engineBusy || modelSetupBusy || engineLocked}
                aria-label={copy.engine.installAria}
              >
                {engineInfo?.installed
                  ? copy.engine.reinstallCta
                  : copy.engine.installCta}
              </Button>
            )
          }
        />
        <SettingsRow
          label={copy.engine.auto.label}
          note={copy.engine.auto.note}
          help={copy.engine.auto.help}
          control={
            <Switch
              checked={engineAutoInstall}
              onCheckedChange={(checked) =>
                void setEngineAutoInstall(Boolean(checked))
              }
              aria-label={copy.engine.auto.ariaLabel}
            />
          }
        />
        <SettingsRow
          label={copy.hardware.label}
          help={copy.hardware.help}
          note={
            <span
              role="status"
              aria-live="polite"
              className={
                computeDeviceSaveError ? 'text-status-alerted' : undefined
              }
            >
              {computeDeviceStatus}
            </span>
          }
          control={
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={computeDeviceDisabled}
                  aria-label={copy.hardware.ariaLabel(computeDeviceLabel)}
                  className="max-w-72 min-w-46 justify-between gap-3"
                >
                  <span className="truncate">{computeDeviceLabel}</span>
                  <span
                    aria-hidden="true"
                    className="pixel-chevron rotate-90"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup
                  value={computeDevice}
                  onValueChange={(value) =>
                    void handleComputeDeviceChange(value)
                  }
                >
                  <DropdownMenuRadioItem value="auto">
                    {copy.hardware.auto}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="cpu">
                    {copy.hardware.cpu}
                  </DropdownMenuRadioItem>
                  {selectedDeviceUnavailable ? (
                    <DropdownMenuRadioItem value={computeDevice}>
                      {computeDeviceLabel}
                    </DropdownMenuRadioItem>
                  ) : null}
                  {engineDevices.map((device) => (
                    <DropdownMenuRadioItem
                      key={device.id}
                      value={`device:${device.id}`}
                    >
                      {device.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
        {aiFeaturesEnabled && tokenPresent ? (
          <SettingsRow
            label={copy.hfToken.label}
            note={copy.hfToken.note}
            help={copy.hfToken.help}
            control={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleForgetToken()}
              >
                {copy.hfToken.forgetCta}
              </Button>
            }
          />
        ) : null}
      </SettingsSection>

      <Dialog
        open={benchmarkWarningOpen}
        onOpenChange={setBenchmarkWarningOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.benchmarkWarning.title}</DialogTitle>
          </DialogHeader>
          <div className="flex items-start gap-5">
            <span className="pixel-notch flex size-27 shrink-0 items-center justify-center bg-bg-sunk">
              <Sprite name="ai" size="lg" />
            </span>
            <DialogDescription asChild>
              <div className="flex flex-col gap-3">
                <div>
                  <p className="text-base font-medium text-text-primary">
                    {copy.benchmarkWarning.without.label}
                  </p>
                  <p>
                    {copy.benchmarkWarning.without.detail(
                      (activeModelId && getModel(activeModelId)?.displayName) ||
                        copy.benchmarkWarning.fallbackModelName,
                      FALLBACK_SAMPLE_INTERVAL_SEC
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-base font-medium text-text-primary">
                    {copy.benchmarkWarning.withOne.label}
                  </p>
                  <p>{copy.benchmarkWarning.withOne.detail}</p>
                </div>
              </div>
            </DialogDescription>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBenchmarkWarningOpen(false)}
            >
              {copy.benchmarkWarning.keepOffCta}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleEnableAnyway}
              disabled={toggling || aiPlatformSupported !== true}
            >
              {copy.benchmarkWarning.enableAnywayCta}
            </Button>
            <Button type="button" onClick={handleBenchmarkFirst}>
              {copy.benchmarkWarning.benchmarkFirstCta}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ScreenCapturePermissionOverlay
        open={permissionOverlayOpen}
        onOpenChange={handlePermissionOpenChange}
        onRetry={() => void handleRetryPermission()}
      />
    </>
  )
}

// A slider with its value beside it. The value ends at the page's right edge,
// where every other control does.
function SliderControl({
  value,
  valueText,
  onValueChange,
  ...props
}: Omit<
  ComponentProps<typeof Slider>,
  'value' | 'onValueChange' | 'defaultValue'
> & {
  value: number
  valueText: string
  onValueChange: (value: number) => void
}) {
  return (
    <div className="flex h-8.5 w-72 items-center gap-4">
      <Slider
        value={[value]}
        onValueChange={([next]) => onValueChange(next)}
        {...props}
      />
      <span className="w-18 shrink-0 text-right text-sm font-semibold text-accent-value tabular-nums">
        {valueText}
      </span>
    </div>
  )
}
