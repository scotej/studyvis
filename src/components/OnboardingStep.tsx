import { type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'

import {
  CursorScopeContext,
  moveCursor,
  useCursorRow,
} from '@/components/cursor'
import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { DialogueText } from '@/components/DialogueBox'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import type { SpriteName } from '@/design/sprites'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type OnboardingStepAction = {
  label: string
  onClick: () => void
  type?: 'submit' | 'button'
  disabled?: boolean
  busy?: boolean
  ariaDescribedby?: string
  // For a step that can't be undone.
  destructive?: boolean
}

export type OnboardingStepProgress = {
  current: number
  total: number
}

export type OnboardingStepProps = {
  children?: ReactNode
  progress?: OnboardingStepProgress
  ariaLabel?: string
  // The h1, at the top left. Leave it out when the step draws its own.
  title?: ReactNode
  // What the person must know before they choose, under the title.
  intro?: ReactNode
  // Where the step explains itself: a DialogueBox, or StepHelp when the step
  // has rows.
  dialogue?: ReactNode
  // The step itself sits in the middle of the space above the dialogue box.
  // One that fills the page starts under its title.
  align?: 'center' | 'start'
  primaryAction?: OnboardingStepAction
  secondaryAction?: OnboardingStepAction
}

// The same margin as PageShell, which the cursor hangs in.
const GUTTER = 'px-8 [scrollbar-gutter:stable_both-edges]'

// One thing to do, on a page with no sidebar (DESIGN-SYSTEM.md §8.1, §12):
// onboarding, recovery, an identity that won't load, an interrupted session.
// The title and the dialogue box stay put; only what is between them scrolls,
// so a warning in the box is always in view.
export function OnboardingStep({
  children,
  progress,
  ariaLabel,
  title,
  intro,
  dialogue,
  align = 'center',
  primaryAction,
  secondaryAction,
}: OnboardingStepProps) {
  const maxWidth = tokens.sizes.pageMaxWidth
  return (
    <CursorScope>
      <main
        data-slot="onboarding-step"
        aria-label={ariaLabel}
        className="flex h-full bg-bg-base text-text-secondary"
      >
        {/* In a tall window the step keeps its shape in the middle, so the
            title, the choices and the box still read as one thing. */}
        <div className="my-auto flex h-full max-h-200 w-full flex-col">
          <div className={cn('shrink-0 overflow-hidden', GUTTER)}>
            <header
              className="mx-auto flex min-h-18 w-full items-center justify-between gap-6"
              style={{ maxWidth }}
            >
              {title ? (
                <h1 className="py-3 text-2xl font-bold tracking-tight text-text-primary">
                  {title}
                </h1>
              ) : (
                <span />
              )}
              {progress ? (
                <ProgressBlocks
                  current={progress.current}
                  total={progress.total}
                />
              ) : null}
            </header>
          </div>
          <div
            onKeyDown={(event) => {
              if (moveCursor(event)) event.preventDefault()
            }}
            className={cn('min-h-0 flex-1 overflow-y-auto', GUTTER)}
          >
            <div
              className="mx-auto flex min-h-full w-full flex-col gap-6 pt-1 pb-3"
              style={{ maxWidth }}
            >
              {intro ? (
                <div className="flex max-w-3xl flex-col gap-3 text-base">
                  {intro}
                </div>
              ) : null}
              <div
                className={cn(
                  'flex flex-1 flex-col gap-6',
                  align === 'center' && 'justify-center'
                )}
              >
                {children}
              </div>
            </div>
          </div>
          <div className={cn('shrink-0 overflow-hidden pt-3 pb-6', GUTTER)}>
            <div className="mx-auto w-full" style={{ maxWidth }}>
              {dialogue}
              {primaryAction || secondaryAction ? (
                <StepFooter>
                  {secondaryAction ? (
                    <StepAction action={secondaryAction} variant="outline" />
                  ) : null}
                  {primaryAction ? (
                    <StepAction action={primaryAction} variant="default" />
                  ) : null}
                </StepFooter>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    </CursorScope>
  )
}

// Tabbing into the buttons takes the gold with it, so a row lets go of the
// cursor.
function StepFooter({ children }: { children: ReactNode }) {
  const scope = useContext(CursorScopeContext)
  return (
    <footer
      data-slot="onboarding-actions"
      onFocus={() => {
        if (scope?.currentId) scope.release(scope.currentId)
      }}
      className="mt-4 flex w-full items-center justify-end gap-3"
    >
      {children}
    </footer>
  )
}

function StepAction({
  action,
  variant,
}: {
  action: OnboardingStepAction
  variant: 'default' | 'outline'
}) {
  const inert = action.disabled || action.busy
  return (
    <Button
      variant={action.destructive ? 'destructive' : variant}
      type={action.type ?? 'button'}
      onClick={action.onClick}
      disabled={inert}
      aria-disabled={inert ? true : undefined}
      aria-describedby={action.ariaDescribedby}
      className="min-w-24"
    >
      {action.label}
    </Button>
  )
}

// The dialogue box of a step with rows. It explains the row with the cursor, and
// says `text` until there is one.
export function StepHelp({
  sprite,
  text,
  detail,
}: {
  sprite: SpriteName
  text: string
  detail?: string
}) {
  return (
    <CursorHelp
      sprite={sprite}
      idle={<DialogueText text={text} detail={detail} />}
    />
  )
}

export type StepChoiceProps = {
  label: string
  // What happens if you take it. Shown in the dialogue box while the cursor is
  // on the choice; `detail` is the quieter line under it.
  help: string
  detail?: string
  sprite?: SpriteName
  autoFocus?: boolean
  disabled?: boolean
  onClick: () => void
}

// A large menu row: one of the ways on from a step. The whole row is the
// button.
export function StepChoice({
  label,
  help,
  detail,
  sprite,
  ...props
}: StepChoiceProps) {
  const { slot, rowProps } = useCursorRow()
  return (
    <div data-slot="step-choice" className="group/row" {...rowProps}>
      <button
        type="button"
        data-cursor-name
        aria-disabled={props.disabled || undefined}
        className="flex min-h-18 w-full items-center gap-5 text-left text-xl font-semibold text-text-primary outline-none group-data-[current]/row:pixel-cursor disabled:text-text-disabled"
        {...props}
      >
        {sprite ? <Sprite name={sprite} size="lg" /> : null}
        {label}
      </button>
      {slot
        ? createPortal(<DialogueText text={help} detail={detail} />, slot)
        : null}
    </div>
  )
}

function ProgressBlocks({ current, total }: OnboardingStepProgress) {
  const blocks = Array.from({ length: total }, (_, i) => i)
  return (
    <ol
      data-slot="onboarding-progress"
      aria-label={strings.onboarding.step.progressAriaLabel(current, total)}
      className="flex shrink-0 items-center gap-1.5"
    >
      {blocks.map((i) => (
        <li
          key={i}
          aria-hidden
          className={cn(
            'size-3',
            i < current ? 'bg-accent-default' : 'edge-border-default'
          )}
        />
      ))}
    </ol>
  )
}
