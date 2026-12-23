// Model picker UI per ARCHITECTURE.md §8 / DESIGN-SYSTEM.md §4 inventory.
// Renders one row per model (quant variants of the same model collapse
// into a single row with a quant stepper) with independent download,
// selection, and benchmark affordances. The facts people compare sit in
// columns; what a model is for goes to the dialogue box. The gated-token
// paste flow renders inline for any gated tier (none currently — the Gemma
// GGUF mirror was ungated upstream).
//
// All side-effects flow through injected `pickerActions` so unit tests and
// Storybook can drive the UI without Tauri (`__setDownloadRuntime` /
// `__setBenchmarkRuntime` mock the Rust side; the picker itself is pure
// presentation + a single async coordinator).

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Trash2Icon } from 'lucide-react'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Stepper } from '@/components/ui/radio-group'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import { isBenchmarkStale, type BenchmarkResult } from './benchmark'
import {
  type ModelSpec,
  getModelUnavailableReason,
  modelCardGroups,
  tierLabel,
  totalDownloadBytes,
} from './models'
import type { ModelRecord } from './modelStore'

export type DownloadPhase =
  | 'idle'
  | 'starting'
  | 'downloading-model'
  | 'downloading-mmproj'
  | 'verifying'
  | 'benchmark-starting'
  | 'benchmark-loading-image'
  | 'benchmark-running'
  | 'removing'
  | 'cancelling'
  | 'failed'

export type PickerStateForModel = {
  spec: ModelSpec
  installState: { modelExists: boolean; mmprojExists: boolean }
  record: ModelRecord | null
  // Active phase for this card, if any.
  phase: DownloadPhase
  // Current download progress (0..1) when a download is in flight; null
  // when in 'idle' / 'verifying' / benchmark phases.
  downloadProgress: number | null
  // Sample ordinal during benchmark (1..N), undefined otherwise.
  benchmarkSampleIndex?: number
  benchmarkSampleTotal?: number
  // The latest error string for this card. Cleared on next user action.
  errorMessage: string | null
}

export type PickerActions = {
  // Download and verify an uninstalled model. Benchmarking is a separate,
  // optional action after the files are ready.
  onDownload: (spec: ModelSpec) => void
  // Choose an installed model for live AI without requiring a benchmark.
  onActivate: (spec: ModelSpec) => void
  // Measure an installed model (first benchmark or re-benchmark).
  onBenchmark: (spec: ModelSpec) => void
  // Triggered when the user clicks "Cancel" mid-download.
  onCancel: (spec: ModelSpec) => void
  // Triggered when the user clicks the trash button to remove an installed
  // (but not benchmarked or partially-installed) model.
  onRemove: (spec: ModelSpec) => void
  // Triggered when the user submits the HF token paste field.
  onSaveHfToken: (token: string) => void
  onClearHfToken: () => void
}

export type ModelPickerProps = {
  // Observation-only state. Derived in the parent so unit tests can pin
  // every state cleanly without juggling reducers in the picker itself.
  perModel: Record<string, PickerStateForModel>
  activeModelId?: string | null
  hfTokenPresent: boolean
  // Surfaces the "What model should I pick?" guide as a sibling render.
  guide: ReactNode
  actions: PickerActions
  // Settings is reachable during a live session (#47 B2), but the picker's
  // mutating actions share the sample loop's sidecar: stopping it for a
  // re-benchmark silently kills live focus detection (the loop has no
  // restart path and the AI chip keeps saying "active"), a benchmark run
  // concurrent with loop ticks contaminates the measured p95, and removing
  // a model deletes files a running llama-server holds open. Download /
  // model changes are disabled while a live AI loop owns the sidecar.
  actionsLocked?: boolean
  benchmarkBusy?: boolean
  className?: string
}

function formatBytesGB(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}

// A4 — compact human size for the "X downloaded" resume note. Sub-GB partials
// (interrupted early) read better in MB.
function formatBytesHuman(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  return `${Math.max(0, Math.round(bytes / 1024 ** 2))} MB`
}

function formatBenchmark(result: BenchmarkResult): string {
  return strings.ai.picker.speedSummary(result.p95Sec)
}

function phaseLabel(state: PickerStateForModel): string {
  const phases = strings.ai.picker.phases
  switch (state.phase) {
    case 'idle':
      return phases.idle
    case 'starting':
      return phases.starting
    case 'downloading-model':
      return phases.downloadingModel
    case 'downloading-mmproj':
      return phases.downloadingProjector
    case 'verifying':
      return phases.verifying
    case 'benchmark-starting':
      return phases.loading
    case 'benchmark-loading-image':
      return phases.preparingBenchmark
    case 'benchmark-running': {
      const i = state.benchmarkSampleIndex ?? 0
      const n = state.benchmarkSampleTotal ?? 0
      return n > 0 ? phases.runningSample(i, n) : phases.benchmarking
    }
    case 'removing':
      return phases.removing
    case 'cancelling':
      return phases.cancelling
    case 'failed':
      return state.errorMessage ?? phases.failedFallback
  }
}

function classifyPhase(p: DownloadPhase): {
  busy: boolean
  downloading: boolean
  cancelling: boolean
  cancellable: boolean
} {
  switch (p) {
    case 'idle':
    case 'failed':
      return {
        busy: false,
        downloading: false,
        cancelling: false,
        cancellable: false,
      }
    case 'cancelling':
      return {
        busy: true,
        downloading: false,
        cancelling: true,
        cancellable: true,
      }
    case 'downloading-model':
    case 'downloading-mmproj':
      return {
        busy: true,
        downloading: true,
        cancelling: false,
        cancellable: true,
      }
    case 'starting':
    case 'verifying':
      return {
        busy: true,
        downloading: false,
        cancelling: false,
        cancellable: true,
      }
    case 'benchmark-starting':
    case 'benchmark-loading-image':
    case 'benchmark-running':
    case 'removing':
      return {
        busy: true,
        downloading: false,
        cancelling: false,
        cancellable: false,
      }
  }
}

export function ModelPicker({
  perModel,
  activeModelId = null,
  hfTokenPresent,
  guide,
  actions,
  actionsLocked = false,
  benchmarkBusy = false,
  className,
}: ModelPickerProps) {
  const copy = strings.ai.picker
  const groups = modelCardGroups().map((group) =>
    group.map(
      (spec) =>
        perModel[spec.id] ??
        ({
          spec,
          installState: { modelExists: false, mmprojExists: false },
          record: null,
          phase: 'idle' as const,
          downloadProgress: null,
          errorMessage: null,
        } satisfies PickerStateForModel)
    )
  )
  const lead = leadGroup(groups, activeModelId)
  return (
    <div
      role="group"
      aria-label={copy.ariaLabel}
      className={cn('flex flex-col', className)}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] gap-x-5">
        {/* The heading's line doubles as the column headings. Each row repeats
            them for screen readers, next to its own numbers. */}
        <header className="col-span-full mb-1 grid grid-cols-subgrid items-end text-xs">
          <h3 className="font-semibold text-accent-value">{copy.heading}</h3>
          {[
            copy.dataLabels.download,
            copy.dataLabels.ram,
            copy.dataLabels.speed,
          ].map((label) => (
            <span
              key={label}
              aria-hidden="true"
              className="text-right text-text-muted"
            >
              {label}
            </span>
          ))}
        </header>
        {actionsLocked ? (
          <p className="col-span-full py-1 text-sm text-text-secondary">
            {getModelUnavailableReason(activeModelId)
              ? copy.unavailableSelectionLocked
              : copy.lockedDuringSession}
          </p>
        ) : null}
        {groups.map((states) => (
          <ModelCard
            key={states[0].spec.id}
            states={states}
            activeModelId={activeModelId}
            hfTokenPresent={hfTokenPresent}
            lead={states === lead}
            actions={actions}
            actionsLocked={actionsLocked}
            benchmarkBusy={benchmarkBusy}
          />
        ))}
      </div>

      {guide}
    </div>
  )
}

function isVariantInstalled(s: PickerStateForModel): boolean {
  return s.installState.modelExists && s.installState.mmprojExists
}

// A screen has one main button (DESIGN-SYSTEM.md §4), so only one model's next
// step gets it: try a failed one again, measure the one in use, use one that is
// installed, finish one that was started, or download the default. None while
// something is running.
function leadGroup(
  groups: PickerStateForModel[][],
  activeModelId: string | null
): PickerStateForModel[] | undefined {
  const usable = groups.filter(
    ([first]) => !getModelUnavailableReason(first.spec.id)
  )
  const has = (test: (state: PickerStateForModel) => boolean) =>
    usable.find((group) => group.some(test))

  if (has((s) => classifyPhase(s.phase).busy)) return undefined
  const failed = has((s) => s.phase === 'failed')
  if (failed) return failed
  const isActive = (s: PickerStateForModel) =>
    s.spec.id === activeModelId && isVariantInstalled(s)
  const active = has(isActive)
  if (active) {
    const benchmark = active.find(isActive)?.record?.benchmark
    return benchmark && !isBenchmarkStale(benchmark) ? undefined : active
  }
  return (
    has(isVariantInstalled) ??
    has(
      (s) =>
        s.record?.interruptedDownload != null ||
        s.installState.modelExists ||
        s.installState.mmprojExists
    ) ??
    has((s) => s.spec.defaultTier === 'balanced')
  )
}

function ModelCard({
  states,
  activeModelId,
  hfTokenPresent,
  lead,
  actions,
  actionsLocked,
  benchmarkBusy,
}: {
  // One entry per quant variant, registry order; single-quant models pass
  // exactly one. Every entry shares displayName/tier — only the files and
  // footprint differ.
  states: PickerStateForModel[]
  activeModelId: string | null
  hfTokenPresent: boolean
  // This row's next step is the main action of the page.
  lead: boolean
  actions: PickerActions
  actionsLocked: boolean
  benchmarkBusy: boolean
}) {
  const copy = strings.ai.picker
  const { inScope, slot, rowProps } = useCursorRow()
  const actionsRef = useRef<HTMLDivElement>(null)
  // The user's explicit quant choice; null until they touch the stepper.
  const [chosenId, setChosenId] = useState<string | null>(null)
  // A variant with active work pins the row to it (switching away would
  // hide a live progress bar); otherwise the explicit choice wins, then an
  // installed variant, then the family default (first in registry order).
  const busyVariant = states.find((s) => classifyPhase(s.phase).busy)
  const state =
    busyVariant ??
    states.find((s) => s.spec.id === chosenId) ??
    states.find((s) => s.spec.id === activeModelId) ??
    states.find(isVariantInstalled) ??
    states[0]
  const { spec, installState, record, phase, errorMessage } = state
  const isInstalled = isVariantInstalled(state)
  const unavailableReason = getModelUnavailableReason(spec.id)
  const hasOwnedState =
    spec.id === activeModelId ||
    record != null ||
    installState.modelExists ||
    installState.mmprojExists
  const isPartial =
    !isInstalled && (installState.modelExists || installState.mmprojExists)
  // A4 — a known partial download (the Rust backend kept the `.tmp` and will
  // Range-resume it). Only honest when not already installed; don't fabricate
  // a Resume label without recorded partial state.
  const interrupted =
    !isInstalled && record?.interruptedDownload != null
      ? record.interruptedDownload
      : null
  const phaseClass = classifyPhase(phase)
  const busy = phaseClass.busy
  const benchmark = record?.benchmark ?? null
  const isActive = isInstalled && spec.id === activeModelId
  const tokenPasteOpen =
    !unavailableReason && spec.gated && !hfTokenPresent && !busy && !isInstalled
  if (unavailableReason && !hasOwnedState) return null

  const otherInstalled = states.filter(
    (s) => s !== state && isVariantInstalled(s)
  )
  const otherInUse = otherInstalled.find((s) => s.spec.id === activeModelId)
  const alsoInstalled = otherInstalled.filter((s) => s !== otherInUse)
  const recommended =
    lead &&
    spec.defaultTier === 'balanced' &&
    phase === 'idle' &&
    !isInstalled &&
    !isPartial &&
    !interrupted
  // Only a benchmark leaves the row with nothing to press or to focus.
  const hasActions = !busy || phaseClass.cancellable

  const about = unavailableReason ?? spec.blurb
  const technical = copy.technicalDetail(spec.quantLabel, spec.license)

  // Like onRowClick, but it never steps the quantization: a stray click on a
  // row must not change what its button downloads.
  function onClick(event: MouseEvent<HTMLElement>) {
    const target = event.target as Element
    // A click in the dialogue box bubbles here through the portal.
    if (!event.currentTarget.contains(target)) return
    const hit = target.closest('button, input, label, [role="radiogroup"]')
    if (hit && !hit.matches('[data-cursor-name]')) return
    if (window.getSelection()?.toString()) return
    actionsRef.current?.querySelector('button')?.focus()
  }

  return (
    <article
      data-slot="model-card"
      data-tier={spec.defaultTier}
      data-installed={isInstalled || undefined}
      data-busy={busy || undefined}
      {...rowProps}
      onClick={onClick}
      className="group/row col-span-full grid min-h-12.5 grid-cols-subgrid items-center py-1.5"
      aria-labelledby={`model-${spec.id}-name`}
    >
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h4 id={`model-${spec.id}-name`}>
            <button
              type="button"
              data-cursor-name
              tabIndex={hasActions ? -1 : 0}
              className="min-h-7 text-left text-base leading-snug font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
            >
              {spec.displayName}
            </button>
          </h4>
          {unavailableReason ? (
            <Badge variant="destructive">{copy.unavailableLabel}</Badge>
          ) : null}
          {isActive && !unavailableReason ? (
            <Badge>{copy.pills.active}</Badge>
          ) : isInstalled ? (
            <Badge variant="secondary">{copy.pills.installed}</Badge>
          ) : null}
          {isPartial ? (
            <Badge variant="secondary">{copy.pills.incomplete}</Badge>
          ) : null}
          {recommended ? (
            <Badge variant="secondary">{copy.pills.recommended}</Badge>
          ) : null}
          {spec.gated ? <Badge variant="cost">{copy.pills.gated}</Badge> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-text-muted">
          <span>
            {!unavailableReason
              ? tierLabel(spec.defaultTier)
              : spec.id === activeModelId
                ? copy.previouslySelected
                : null}
          </span>
          {states.length > 1 ? (
            <Stepper
              value={spec.id}
              onValueChange={setChosenId}
              options={states.map((variant) => ({
                value: variant.spec.id,
                label: variant.spec.quantLabel,
              }))}
              disabled={busyVariant != null}
              aria-label={copy.quantPicker.ariaLabel(spec.displayName)}
              className="h-7 w-36 text-xs"
            />
          ) : null}
        </div>
      </div>

      <dl className="col-span-3 grid grid-cols-subgrid text-right text-sm tabular-nums">
        <div className="relative">
          <dt className="sr-only">{copy.dataLabels.download}</dt>
          <dd>{formatBytesGB(totalDownloadBytes(spec))}</dd>
        </div>
        <div className="relative">
          <dt className="sr-only">{copy.dataLabels.ram}</dt>
          <dd>{spec.ramRequiredGB} GB</dd>
        </div>
        <div className="relative">
          <dt className="sr-only">{copy.dataLabels.speed}</dt>
          <dd>
            {benchmark ? (
              copy.speedValue(benchmark.p95Sec)
            ) : (
              <>
                <span aria-hidden="true" className="text-text-muted">
                  —
                </span>
                <span className="sr-only">{copy.notMeasured}</span>
              </>
            )}
          </dd>
        </div>
      </dl>

      <div ref={actionsRef} className="flex items-center justify-end gap-2">
        <CardActions
          state={state}
          isInstalled={isInstalled}
          isActive={isActive}
          benchmark={benchmark}
          isPartial={isPartial}
          canResume={interrupted != null}
          hfTokenPresent={hfTokenPresent}
          lead={lead}
          actions={actions}
          actionsLocked={actionsLocked}
          benchmarkBusy={benchmarkBusy}
        />
      </div>

      {/* Status: it stays in view whatever the cursor is on. */}
      <div className="col-span-full flex flex-col gap-1 pt-0.5 text-xs text-text-muted empty:hidden">
        {unavailableReason || !inScope ? <p>{about}</p> : null}
        {inScope ? null : <p>{technical}</p>}
        {unavailableReason && benchmark ? (
          <p>{copy.historicalBenchmark}</p>
        ) : unavailableReason || busy ? null : isInstalled && !benchmark ? (
          <p>{copy.notBenchmarked}</p>
        ) : benchmark && isBenchmarkStale(benchmark) ? (
          // Measured on an older engine build/flags (e.g. pre-Metal-offload
          // CPU numbers on Apple Silicon): still shown, but not presented as
          // current — the Re-benchmark button is the fix.
          <p>{copy.staleBenchmark}</p>
        ) : null}
        {otherInUse ? (
          <p>{copy.quantPicker.otherInUse(otherInUse.spec.quantLabel)}</p>
        ) : null}
        {alsoInstalled.length > 0 ? (
          <p>
            {copy.quantPicker.alsoInstalled(
              alsoInstalled.map((s) => s.spec.quantLabel).join(', ')
            )}
          </p>
        ) : null}
        {interrupted && !busy ? (
          <p>
            {unavailableReason
              ? copy.interruptedKept
              : copy.resumeNote(formatBytesHuman(interrupted.bytesReceived))}
          </p>
        ) : null}
        {busy ? <WorkProgress state={state} /> : null}
        {(phase === 'failed' || phase === 'cancelling') && errorMessage ? (
          <p
            role="alert"
            className="text-sm break-words text-status-alerted select-text"
          >
            {errorMessage}
          </p>
        ) : null}
        {tokenPasteOpen ? (
          <HfTokenPaste
            repoSlug={spec.hfRepo}
            onSave={actions.onSaveHfToken}
            onClear={hfTokenPresent ? actions.onClearHfToken : undefined}
          />
        ) : null}
      </div>
      {slot
        ? createPortal(
            // One string: the box makes a headline of its first sentence.
            <DialogueText
              text={
                benchmark
                  ? `${about} ${technical} ${formatBenchmark(benchmark)}.`
                  : `${about} ${technical}`
              }
            />,
            slot
          )
        : null}
    </article>
  )
}

// What is running, with a meter when there is a number to show and a
// placeholder bar when there isn't.
function WorkProgress({ state }: { state: PickerStateForModel }) {
  const copy = strings.ai.picker
  const { phase, downloadProgress, spec } = state
  const samples = state.benchmarkSampleTotal ?? 0
  const percent =
    classifyPhase(phase).downloading && downloadProgress != null
      ? Math.round(downloadProgress * 100)
      : null
  return (
    <div className="flex min-h-7 items-center gap-4 text-sm text-text-secondary">
      <span className="shrink-0">{phaseLabel(state)}</span>
      {percent != null ? (
        <>
          <Progress
            value={percent}
            aria-label={copy.downloadProgressAriaLabel(spec.displayName)}
          />
          <span className="shrink-0 text-text-primary tabular-nums">
            {percent}%
          </span>
        </>
      ) : phase === 'benchmark-running' && samples > 0 ? (
        <Progress
          // The sample in the label is the one running now, so it isn't done.
          value={((state.benchmarkSampleIndex ?? 1) - 1) * (100 / samples)}
          aria-label={copy.benchmarkProgressAriaLabel(spec.displayName)}
        />
      ) : (
        <Skeleton className="h-1.5 w-full bg-border-subtle" />
      )}
    </div>
  )
}

function CardActions({
  state,
  isInstalled,
  isActive,
  benchmark,
  isPartial,
  canResume,
  hfTokenPresent,
  lead,
  actions,
  actionsLocked,
  benchmarkBusy,
}: {
  state: PickerStateForModel
  isInstalled: boolean
  isActive: boolean
  benchmark: BenchmarkResult | null
  isPartial: boolean
  // A4 — a partial download is known on disk; the primary action resumes it
  // (backend Range-resumes) rather than reading as a fresh download.
  canResume: boolean
  hfTokenPresent: boolean
  lead: boolean
  actions: PickerActions
  actionsLocked: boolean
  benchmarkBusy: boolean
}) {
  const copy = strings.ai.picker
  const { spec, phase } = state
  const phaseClass = classifyPhase(phase)
  const blocksGated = spec.gated && !hfTokenPresent
  const nextStep = lead ? 'default' : 'outline'

  if (getModelUnavailableReason(spec.id)) {
    return (
      <RemoveButton
        spec={spec}
        onRemove={actions.onRemove}
        disabled={phaseClass.busy}
      />
    )
  }

  // Downloads have a real Rust cancellation path. Benchmarks do not, so they
  // show progress without the old misleading Cancel button.
  if (phaseClass.busy && !phaseClass.cancellable) return null

  if (phaseClass.cancellable) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => actions.onCancel(spec)}
        disabled={phaseClass.cancelling}
      >
        {copy.cancelCta}
      </Button>
    )
  }

  if (isInstalled) {
    return (
      <>
        {!isActive ? (
          <Button
            variant={nextStep}
            size="sm"
            onClick={() => actions.onActivate(spec)}
            disabled={actionsLocked}
          >
            {copy.useModelCta}
          </Button>
        ) : null}
        <Button
          variant={isActive ? nextStep : 'outline'}
          size="sm"
          onClick={() => actions.onBenchmark(spec)}
          disabled={actionsLocked || benchmarkBusy}
        >
          {benchmark ? copy.reBenchmarkCta : copy.benchmarkCta}
        </Button>
        <RemoveButton
          spec={spec}
          onRemove={actions.onRemove}
          disabled={actionsLocked}
        />
      </>
    )
  }

  return (
    <>
      <Button
        variant={nextStep}
        size="sm"
        onClick={() => actions.onDownload(spec)}
        disabled={blocksGated || actionsLocked}
      >
        {canResume
          ? copy.resumeCta
          : isPartial
            ? copy.reDownloadCta
            : copy.downloadCta}
      </Button>
      {isPartial ? (
        <RemoveButton
          spec={spec}
          onRemove={actions.onRemove}
          disabled={actionsLocked}
        />
      ) : null}
    </>
  )
}

function RemoveButton({
  spec,
  onRemove,
  disabled,
}: {
  spec: ModelSpec
  onRemove: (spec: ModelSpec) => void
  disabled: boolean
}) {
  return (
    <Button
      variant="destructive"
      size="icon-sm"
      aria-label={strings.ai.picker.removeAriaLabel(spec.displayName)}
      onClick={() => onRemove(spec)}
      disabled={disabled}
    >
      <Trash2Icon />
    </Button>
  )
}

function HfTokenPaste({
  repoSlug,
  onSave,
  onClear,
}: {
  repoSlug: string
  onSave: (token: string) => void
  // V2-P9 wires the "Forget" affordance from Settings → AI; the form here
  // only renders for un-installed gated models, so this branch never fires
  // in V2-P2 — kept for symmetry / future extension.
  onClear?: () => void
}) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // Focus the field once it appears so the user can paste straight away.
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      const trimmed = value.trim()
      if (trimmed.length > 0) {
        onSave(trimmed)
        setValue('')
      }
    },
    [onSave, value]
  )

  return (
    <form className="flex flex-col gap-2 py-1.5" onSubmit={handleSubmit}>
      <Label htmlFor="hf-token">{strings.ai.tokenPaste.heading}</Label>
      <p className="max-w-prose text-xs text-text-muted">
        {strings.ai.tokenPaste.bodyBeforeRepo}
        <span className="font-mono">huggingface.co/{repoSlug}</span>
        {strings.ai.tokenPaste.bodyAfterRepo}
        <span className="font-mono">{strings.ai.tokenPaste.bodyTokensUrl}</span>
        {strings.ai.tokenPaste.bodyAfterTokensUrl}
      </p>
      <div className="flex items-center gap-2">
        <Input
          id="hf-token"
          ref={inputRef}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={strings.ai.tokenPaste.placeholder}
          className="flex-1 font-mono"
        />
        <Button type="submit" variant="default" size="sm">
          {strings.ai.tokenPaste.saveCta}
        </Button>
        {onClear ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClear}
            aria-label={strings.ai.tokenPaste.forgetAriaLabel}
          >
            {strings.ai.tokenPaste.forgetCta}
          </Button>
        ) : null}
      </div>
    </form>
  )
}
