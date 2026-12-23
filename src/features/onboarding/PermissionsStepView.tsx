import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { onRowClick, useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import {
  OnboardingStep,
  StepHelp,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import type { SpriteName } from '@/design/sprites'
import { isMacLikePlatform } from '@/lib/utils'
import { strings } from '@/strings'

export type PermissionId = 'camera' | 'microphone' | 'notifications'

export type PermissionState = 'unknown' | 'granted' | 'denied' | 'requesting'

export type PermissionsState = Record<PermissionId, PermissionState>

export type PermissionsStepViewProps = {
  state: PermissionsState
  progress?: OnboardingStepProgress
  onGrant: (id: PermissionId) => void
  onOpenSettings: (id: PermissionId) => void
  onContinue: () => void
  onBack?: () => void
}

const ROWS: Array<{
  id: PermissionId
  title: string
  description: string
  detail?: string
  sprite: SpriteName
}> = [
  {
    id: 'camera',
    title: strings.onboarding.permissions.rows.camera.title,
    description: strings.onboarding.permissions.rows.camera.description,
    sprite: 'camera',
  },
  {
    id: 'microphone',
    title: strings.onboarding.permissions.rows.microphone.title,
    description: strings.onboarding.permissions.rows.microphone.description,
    detail: strings.onboarding.permissions.headphonesHint,
    sprite: 'microphone',
  },
  {
    id: 'notifications',
    title: strings.onboarding.permissions.rows.notifications.title,
    description: strings.onboarding.permissions.rows.notifications.description,
    sprite: 'notifications',
  },
]

export function PermissionsStepView({
  state,
  progress,
  onGrant,
  onOpenSettings,
  onContinue,
  onBack,
}: PermissionsStepViewProps) {
  const anyDenied = ROWS.some((r) => state[r.id] === 'denied')
  // A camera/mic grant flipped on in System Settings only takes effect after a
  // relaunch (macOS TCC is process-cached), so the deep-linked denied state
  // needs an explicit reopen hint the generic note doesn't give.
  const mediaDeniedOnMac =
    isMacLikePlatform() &&
    ROWS.some((r) => r.id !== 'notifications' && state[r.id] === 'denied')

  return (
    <OnboardingStep
      ariaLabel={strings.onboarding.permissions.ariaLabel}
      progress={progress}
      title={strings.onboarding.permissions.heading}
      intro={<p>{strings.onboarding.permissions.privacyNote}</p>}
      dialogue={
        <StepHelp
          sprite="shield"
          text={strings.onboarding.permissions.body}
          // The note under the rows says the same once something is denied.
          detail={
            anyDenied ? undefined : strings.onboarding.permissions.bodyDetail
          }
        />
      }
      secondaryAction={
        onBack
          ? { label: strings.common.actions.back, onClick: onBack }
          : undefined
      }
      primaryAction={{
        label: strings.common.actions.continue,
        onClick: onContinue,
      }}
    >
      <ul
        className="flex w-full flex-col gap-2"
        aria-label={strings.onboarding.permissions.listAriaLabel}
      >
        {ROWS.map((row) => (
          <PermissionRow
            key={row.id}
            id={row.id}
            title={row.title}
            description={row.description}
            detail={row.detail}
            sprite={row.sprite}
            state={state[row.id]}
            onGrant={() => onGrant(row.id)}
            onOpenSettings={() => onOpenSettings(row.id)}
          />
        ))}
      </ul>

      {mediaDeniedOnMac ? (
        <p role="status" className="text-sm">
          {strings.onboarding.permissions.reopenHint}
        </p>
      ) : anyDenied ? (
        <p role="status" className="text-sm">
          {strings.onboarding.permissions.denialNote}
        </p>
      ) : null}
    </OnboardingStep>
  )
}

function PermissionRow({
  id,
  title,
  description,
  detail,
  sprite,
  state,
  onGrant,
  onOpenSettings,
}: {
  id: PermissionId
  title: string
  description: string
  detail?: ReactNode
  sprite: SpriteName
  state: PermissionState
  onGrant: () => void
  onOpenSettings: () => void
}) {
  const { slot, rowProps } = useCursorRow()
  const granted = state === 'granted'
  const requesting = state === 'requesting'
  const denied = state === 'denied'
  // A hard-denied camera/mic grant won't re-prompt from getUserMedia, so the
  // denied state routes to System Settings instead of a no-op retry. The
  // deep-link is macOS-only (matching system_open_screen_capture_settings), so
  // off-mac and notifications fall back to "Try again".
  const deniedRoutesToSettings =
    denied && id !== 'notifications' && isMacLikePlatform()

  return (
    <li
      data-permission={id}
      data-state={state}
      {...rowProps}
      onClick={onRowClick}
      className="group/row flex min-h-18 items-center gap-5 data-[current]:pixel-cursor"
    >
      <Sprite name={sprite} size="lg" />
      <span className="flex-1">
        <button
          type="button"
          data-cursor-name
          // As in SettingsRow: the control is the tab stop, and the name is one
          // only when there is nothing else here to focus.
          tabIndex={granted ? 0 : -1}
          className="min-h-8 text-left text-lg font-medium text-text-primary outline-none group-data-[current]/row:font-semibold"
        >
          {title}
        </button>
      </span>
      <div className="flex shrink-0 items-center">
        {granted ? (
          <span
            className="flex items-center gap-2 text-sm font-semibold text-status-focused"
            aria-label={strings.onboarding.permissions.grantedAriaLabel(title)}
          >
            <span aria-hidden className="pixel-tick" />
            {strings.onboarding.permissions.grantedLabel}
          </span>
        ) : deniedRoutesToSettings ? (
          <Button variant="outline" size="sm" onClick={onOpenSettings}>
            {strings.onboarding.permissions.openSettingsCta}
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={onGrant}
            disabled={requesting}
            aria-disabled={requesting ? true : undefined}
          >
            {denied
              ? strings.onboarding.permissions.tryAgainCta
              : strings.onboarding.permissions.grantCta}
          </Button>
        )}
      </div>
      {slot
        ? createPortal(
            <DialogueText text={description} detail={detail} />,
            slot
          )
        : null}
    </li>
  )
}
