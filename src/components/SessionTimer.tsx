import { Timer } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useCursorRow } from '@/components/cursor'
import { CursorScope } from '@/components/CursorScope'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  CUSTOM_REST_MAX,
  CUSTOM_REST_MIN,
  CUSTOM_WORK_MAX,
  CUSTOM_WORK_MIN,
  clampCustomMinutes,
  type PomodoroPhase,
  type PomodoroPreset,
  type PomodoroStartArgs,
} from '@/lib/pomodoro-types'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type SessionTimerProps = {
  phase: PomodoroPhase
  preset: PomodoroPreset | null
  endsAt: number | null
  iAmBroadcaster: boolean
  // Optional broadcaster display name for the "broadcaster: <name>" label.
  // When `iAmBroadcaster` is true this is "you"; otherwise the resolved
  // peer display name (or a fallback).
  broadcasterName: string | null
  onStart: (args: PomodoroStartArgs) => void
  onStop: () => void
  className?: string
  now?: () => number
}

const PHASE_LABEL: Record<Exclude<PomodoroPhase, 'idle'>, string> = strings
  .pomodoro.phaseLabels

// Bottom-bar timer per the V1-P9 prompt + DESIGN-SYSTEM.md §4 inventory.
// Idle: a "Pomodoro" button that opens a menu of presets with a Start button.
// Active: the button is a small game clock (phase and mm:ss), and the menu says
// who drives the timer and, for that person, offers Stop.
export function SessionTimer({
  phase,
  preset,
  endsAt,
  iAmBroadcaster,
  broadcasterName,
  onStart,
  onStop,
  className,
  now = wallClockNow,
}: SessionTimerProps) {
  const [open, setOpen] = useState(false)
  const [pickedPreset, setPickedPreset] = useState<PomodoroPreset>(
    preset ?? '25/5'
  )
  // N5 — custom-split inputs, kept as raw strings so a half-typed value (an
  // empty box, a leading digit) doesn't snap. Clamped to the bounds only at
  // start-time via `clampCustomMinutes`.
  const [customWork, setCustomWork] = useState('45')
  const [customRest, setCustomRest] = useState('15')
  const remaining = useRemainingMs(endsAt, now)
  const active = phase !== 'idle'
  const phaseLabel = active
    ? PHASE_LABEL[phase as Exclude<PomodoroPhase, 'idle'>]
    : null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className={cn('data-[state=open]:edge-border-strong', className)}
          aria-label={
            active
              ? strings.pomodoro.triggerAriaLabel(
                  phaseLabel ?? '',
                  formatMs(remaining)
                )
              : strings.pomodoro.triggerIdleAriaLabel
          }
        >
          <Timer aria-hidden="true" />
          {active ? (
            <span className="flex items-baseline gap-1.5">
              <span>{phaseLabel}</span>
              <span className="text-base leading-none font-bold text-text-primary tabular-nums">
                {formatMs(remaining)}
              </span>
            </span>
          ) : (
            <span>{strings.pomodoro.label}</span>
          )}
          <span
            aria-hidden="true"
            className={cn(
              'pixel-chevron ml-0.5',
              open ? '-rotate-90' : 'rotate-90'
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-80"
        role="dialog"
        aria-label={strings.pomodoro.controlsAriaLabel}
      >
        {active ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-4">
              <Sprite name="timer" size="lg" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-secondary">
                  {strings.pomodoro.activeTitle(
                    phaseLabel ?? '',
                    preset ?? '25/5'
                  )}
                </p>
                <p className="text-3xl font-bold text-text-primary tabular-nums">
                  {formatMs(remaining)}
                </p>
                <p className="mt-1 text-xs break-words text-text-muted">
                  {iAmBroadcaster
                    ? strings.pomodoro.drivingSelf
                    : strings.pomodoro.drivenBy(
                        broadcasterName ?? strings.session.broadcasterFallback
                      )}
                </p>
              </div>
            </div>
            {/* Single-driver model: only the broadcaster can stop the shared
                timer. For receivers the stop() controller call is a no-op the
                broadcaster's next tick would resurrect within 5s, so we show
                a read-only active view (title + "driven by") instead. */}
            {iAmBroadcaster && (
              <Button
                variant="destructive"
                size="sm"
                className="self-end"
                onClick={() => {
                  onStop()
                  setOpen(false)
                }}
              >
                {strings.pomodoro.stopCta}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="px-1 text-lg font-bold text-text-primary">
              {strings.pomodoro.startTitle}
            </p>
            <CursorScope>
              <RadioGroup
                className="gap-0"
                aria-label={strings.pomodoro.presetLegend}
                value={pickedPreset}
                onValueChange={(value) =>
                  setPickedPreset(value as PomodoroPreset)
                }
              >
                <PresetRadio
                  value="25/5"
                  label={strings.pomodoro.presets['25/5'].label}
                  hint={strings.pomodoro.presets['25/5'].hint}
                />
                <PresetRadio
                  value="50/10"
                  label={strings.pomodoro.presets['50/10'].label}
                  hint={strings.pomodoro.presets['50/10'].hint}
                />
                <PresetRadio
                  value="custom"
                  label={strings.pomodoro.presets.custom.label}
                  hint={strings.pomodoro.presets.custom.hint}
                />
              </RadioGroup>
            </CursorScope>
            {pickedPreset === 'custom' ? (
              <CustomDurationFields
                work={customWork}
                rest={customRest}
                onWorkChange={setCustomWork}
                onRestChange={setCustomRest}
              />
            ) : null}
            <Button
              size="sm"
              className="mt-1 self-end"
              onClick={() => {
                onStart(startArgsFor(pickedPreset, customWork, customRest))
                setOpen(false)
              }}
            >
              {strings.pomodoro.startCta}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

// A menu row: the gold cursor hangs in its left padding, like in a dropdown.
function PresetRadio({
  value,
  label,
  hint,
}: {
  value: PomodoroPreset
  label: string
  hint: string
}) {
  const id = `pomodoro-preset-${value}`
  const { rowProps } = useCursorRow()
  return (
    <label
      htmlFor={id}
      {...rowProps}
      className="flex cursor-pointer items-center gap-3 py-2 pr-1 pl-5 [--cursor-x:3px] data-[current]:pixel-cursor"
    >
      <RadioGroupItem id={id} value={value} />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-text-primary tabular-nums">
          {label}
        </span>
        <span className="text-xs text-text-muted">{hint}</span>
      </span>
    </label>
  )
}

// N5 — the two numeric inputs revealed by the "Custom" preset. Raw-string
// state lives in the parent so a half-typed value never snaps; clamping to
// the bounds happens at start-time.
function CustomDurationFields({
  work,
  rest,
  onWorkChange,
  onRestChange,
}: {
  work: string
  rest: string
  onWorkChange: (value: string) => void
  onRestChange: (value: string) => void
}) {
  const copy = strings.pomodoro.custom
  return (
    <div className="flex flex-col gap-1.5 pr-1 pl-13">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="pomodoro-custom-work" className="text-xs">
            {copy.workLabel}
          </Label>
          <Input
            id="pomodoro-custom-work"
            type="number"
            inputMode="numeric"
            min={CUSTOM_WORK_MIN}
            max={CUSTOM_WORK_MAX}
            value={work}
            onChange={(e) => onWorkChange(e.target.value)}
            aria-label={copy.workAriaLabel}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="pomodoro-custom-rest" className="text-xs">
            {copy.restLabel}
          </Label>
          <Input
            id="pomodoro-custom-rest"
            type="number"
            inputMode="numeric"
            min={CUSTOM_REST_MIN}
            max={CUSTOM_REST_MAX}
            value={rest}
            onChange={(e) => onRestChange(e.target.value)}
            aria-label={copy.restAriaLabel}
          />
        </div>
      </div>
      <p className="text-xs text-text-muted">
        {copy.bounds(
          CUSTOM_WORK_MIN,
          CUSTOM_WORK_MAX,
          CUSTOM_REST_MIN,
          CUSTOM_REST_MAX
        )}
      </p>
    </div>
  )
}

// N5 — build the controller start arg from the picked preset + the raw
// custom-input strings. Clamps the custom split to bounds so an out-of-range
// or non-numeric entry can never reach the broadcast.
function startArgsFor(
  preset: PomodoroPreset,
  workInput: string,
  restInput: string
): PomodoroStartArgs {
  if (preset !== 'custom') return { preset }
  const { workMin, restMin } = clampCustomMinutes(
    Number(workInput),
    Number(restInput)
  )
  return {
    preset: 'custom',
    workMs: workMin * 60_000,
    restMs: restMin * 60_000,
  }
}

// Returns ms remaining until `endsAt` (or 0 when null). Drives a 1-second
// tick so the countdown updates in the bottom-bar without re-rendering the
// whole SessionView. Tracks `now` rather than the derived `remaining` so
// the effect body never calls setState synchronously.
const wallClockNow = () => Date.now()

function useRemainingMs(endsAt: number | null, now: () => number): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (endsAt == null) return
    const handle = setInterval(() => setTick((tick) => tick + 1), 1000)
    return () => clearInterval(handle)
  }, [endsAt])
  if (endsAt == null) return 0
  return Math.max(0, endsAt - now())
}

function formatMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
