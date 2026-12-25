import { useEffect, useId, useState } from 'react'

import { Sprite } from '@/components/Sprite'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identityStore'
import { strings } from '@/strings'

import { isCallInvite } from './envelope'
import type { ValidInvite } from './inbox'
import {
  usePendingInvitesStore,
  type PendingInviteEntry,
} from './pendingInvitesStore'

export type PendingInvitesViewProps = {
  entries: ReadonlyArray<PendingInviteEntry>
  now: number
  onAccept: (entry: PendingInviteEntry) => void
  onDismiss: (entry: PendingInviteEntry) => void
}

function senderName(invite: ValidInvite): string {
  return (
    invite.payload.our_display_name?.trim() ||
    strings.friends.inbox.senderFallback
  )
}

// Something good that is waiting, so it sits above the page with a sparkle.
// Home, Settings and the report all show it. The gutter is PageShell's, so the
// block shares the left and right edge of the title under it.
export function PendingInvitesView({
  entries,
  now,
  onAccept,
  onDismiss,
}: PendingInvitesViewProps) {
  const headingId = useId()
  if (entries.length === 0) return null
  // A lone invite says it all in its own words, so the heading and the count
  // stay for screen readers only.
  const alone = entries.length === 1
  return (
    <section
      aria-labelledby={headingId}
      className="shrink-0 overflow-hidden px-8 pt-4 [scrollbar-gutter:stable_both-edges]"
    >
      <div
        className="pixel-notch mx-auto flex items-start gap-4 bg-bg-surface py-2 pr-4 pl-5 [--step:3px]"
        style={{ maxWidth: tokens.sizes.pageMaxWidth }}
      >
        <Sprite name="mail" size="md" className="mt-1" />
        <div className="min-w-0 flex-1">
          <div
            className={cn('flex items-center gap-2.5 py-1', alone && 'sr-only')}
          >
            <h2
              id={headingId}
              className="text-xs font-semibold text-accent-value"
            >
              {strings.friends.inbox.pending.listAriaLabel}
            </h2>
            <Badge
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="tabular-nums"
            >
              <span className="sr-only">
                {strings.friends.inbox.pending.listAriaLabel}
              </span>{' '}
              {entries.length}
            </Badge>
            <span aria-hidden="true" className="pixel-sparkle" />
          </div>
          {/* Three rows and the top of a fourth: enough to see that there are
              more, without pushing the page out of a 640px window. */}
          <ul className="flex max-h-44 flex-col overflow-y-auto">
            {entries.map((entry) => (
              <PendingInviteRow
                key={entry.key}
                entry={entry}
                now={now}
                sparkle={alone}
                onAccept={() => onAccept(entry)}
                onDismiss={() => onDismiss(entry)}
              />
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function PendingInviteRow({
  entry,
  now,
  sparkle,
  onAccept,
  onDismiss,
}: {
  entry: PendingInviteEntry
  now: number
  sparkle: boolean
  onAccept: () => void
  onDismiss: () => void
}) {
  const copy = strings.friends.inbox
  const name = senderName(entry.invite)
  const minutesLeft = Math.max(
    1,
    Math.ceil((entry.invite.payload.expires_at - now) / 60_000)
  )
  return (
    <li className="flex min-h-12.5 shrink-0 items-center justify-between gap-5">
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2.5">
          <span className="truncate text-base font-medium text-text-primary">
            {isCallInvite(entry.invite.payload)
              ? copy.callBody(name)
              : copy.inviteBody(name)}
          </span>
          {sparkle ? (
            <span aria-hidden="true" className="pixel-sparkle" />
          ) : null}
        </span>
        <span className="text-xs text-text-muted">
          {copy.pending.expiresIn(minutesLeft)}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onDismiss}
          aria-label={copy.pending.dismissAriaLabel(name)}
        >
          {copy.pending.dismissCta}
        </Button>
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={onAccept}
          aria-label={copy.pending.acceptAriaLabel(name)}
        >
          {copy.acceptAction}
        </Button>
      </span>
    </li>
  )
}

export type PendingInvitesProps = {
  onAccept: (invite: ValidInvite) => void
}

export function PendingInvites({ onAccept }: PendingInvitesProps) {
  const pending = usePendingInvitesStore((s) => s.pending)
  const pendingIdentityEdPubkeyHex = usePendingInvitesStore(
    (s) => s.identityEdPubkeyHex
  )
  const identityEdPubkeyHex = useIdentityStore(
    (s) => s.identity?.ed_pubkey_hex ?? null
  )
  const [now, setNow] = useState(() => Date.now())

  const activeIdentity = identityEdPubkeyHex?.toLowerCase() ?? null
  const entries =
    activeIdentity && pendingIdentityEdPubkeyHex === activeIdentity
      ? pending
      : []

  useEffect(() => {
    if (entries.length === 0) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reseed the display clock when the inbox changes from empty to non-empty
    setNow(Date.now())
    const id = setInterval(() => {
      setNow(Date.now())
      usePendingInvitesStore.getState().prune()
    }, 10_000)
    return () => clearInterval(id)
  }, [entries.length])

  return (
    <PendingInvitesView
      entries={entries}
      now={now}
      onAccept={(entry) => {
        const state = usePendingInvitesStore.getState()
        if (
          !activeIdentity ||
          state.identityEdPubkeyHex !== activeIdentity ||
          !state.pending.some(
            (candidate) =>
              candidate.key === entry.key &&
              candidate.invite.payload.sig === entry.invite.payload.sig
          )
        ) {
          return
        }
        onAccept(entry.invite)
      }}
      onDismiss={(entry) => {
        const state = usePendingInvitesStore.getState()
        if (
          activeIdentity &&
          state.identityEdPubkeyHex === activeIdentity &&
          state.pending.some(
            (candidate) =>
              candidate.key === entry.key &&
              candidate.invite.payload.sig === entry.invite.payload.sig
          )
        ) {
          state.remove(entry.key)
        }
      }}
    />
  )
}
