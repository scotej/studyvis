import {
  OnboardingStep,
  StepChoice,
  StepHelp,
} from '@/components/OnboardingStep'
import { strings } from '@/strings'

export type InterruptedSessionViewProps = {
  // Null when the session never declared one beyond the default label.
  studyTopic: string | null
  startedAt: number
  // The moment the record was read, captured once at boot. Passed in rather
  // than read here so this stays a pure render (and a story stays stable).
  now: number
  rejoining?: boolean
  onRejoin: () => void
  onEnd: () => void
}

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

function startedLine(startedAt: number, now: number): string {
  const elapsed = Math.max(0, now - startedAt)
  if (elapsed < MINUTE_MS) return strings.session.interrupted.startedJustNow
  if (elapsed < HOUR_MS) {
    return strings.session.interrupted.startedMinutesAgo(
      Math.floor(elapsed / MINUTE_MS)
    )
  }
  return strings.session.interrupted.startedHoursAgo(
    Math.round(elapsed / HOUR_MS)
  )
}

// #225 — the launch-time decision after StudyVis closed mid-session. A
// full-screen view rather than a banner: this is the first thing the app has
// to say, and the room it describes may be emptying while it is on screen.
// Presentational, so Storybook renders it without the keychain or a store.
export function InterruptedSessionView({
  studyTopic,
  startedAt,
  now,
  rejoining = false,
  onRejoin,
  onEnd,
}: InterruptedSessionViewProps) {
  const copy = strings.session.interrupted
  const started = startedLine(startedAt, now)
  return (
    <OnboardingStep
      ariaLabel={copy.ariaLabel}
      title={copy.heading}
      intro={<p>{copy.body}</p>}
      dialogue={
        <StepHelp
          sprite="sessions"
          text={copy.rejoinHelp}
          detail={copy.footnote}
        />
      }
    >
      <div className="flex max-w-3xl flex-col gap-0.5">
        <p className="text-xs font-semibold text-accent-value">
          {copy.eyebrow}
        </p>
        {studyTopic ? (
          <>
            <p className="text-lg font-semibold break-words text-text-primary">
              {studyTopic}
            </p>
            <p className="text-sm text-text-muted">{started}</p>
          </>
        ) : (
          <p className="text-base text-text-primary">{started}</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <StepChoice
          sprite="friends"
          label={rejoining ? copy.rejoining : copy.rejoinCta}
          help={copy.rejoinHelp}
          detail={copy.footnote}
          autoFocus
          onClick={onRejoin}
          disabled={rejoining}
        />
        <StepChoice
          sprite="door"
          label={copy.endCta}
          help={copy.endHelp}
          detail={copy.footnote}
          onClick={onEnd}
          disabled={rejoining}
        />
      </div>
    </OnboardingStep>
  )
}
