// Presentational half of Settings → Friends (#101). Every value it renders is
// derived on the device — the friends row, the live presence map, and local
// session history — so the pane can answer "who is this, really?" and "how
// much have we actually studied?" without storing anything new.
//
// Split out from FriendsCategory for the same reason FriendsListView is split
// from FriendsList: the container needs Tauri to say anything at all, and
// Storybook (plus the axe-core gate that rides on it) needs the populated
// states this pane only reaches with real data behind it.

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type Ref,
} from 'react'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { CursorIdle } from '@/components/CursorScope'
import { onRowClick } from '@/components/cursor'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatLastTogether,
  presenceLabel,
  shortPubkey,
  type FriendPresenceState,
} from '@/features/friends'
import type { PartnerStudyTotals } from '@/features/stats/statsData'
import type { Friend } from '@/lib/db/friends'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type FriendDetail = {
  friend: Friend
  // Null when the caller has no presence subscription to read (Storybook, or
  // a host that never threaded the map down). Rendering "Offline" in that
  // case would be a claim the pane cannot back up, so the row is dropped.
  presence: FriendPresenceState | null
  // pairFingerprint(me, friend) — the Signal-style safety number both sides
  // compute identically. Null until the local identity has loaded.
  safetyNumber: string | null
  study: PartnerStudyTotals
}

export type StudyHistoryStatus = 'loading' | 'ready' | 'error'

export type FriendsCategoryViewProps = {
  details: ReadonlyArray<FriendDetail>
  // Only "Studied together" and "Last together" depend on this; everything else
  // renders immediately from the friends row itself.
  studyStatus: StudyHistoryStatus
  onRemove: (friend: Friend, opener: HTMLButtonElement) => void
  now?: number
  // ed_pubkey_hex of a panel to render already open. Storybook uses it to keep
  // the expanded content inside the axe-core gate, exactly as Disclosure's
  // defaultOpen does.
  defaultExpanded?: string
  headingRef?: Ref<HTMLHeadingElement>
}

export function FriendsCategoryView({
  details,
  studyStatus,
  onRemove,
  now,
  defaultExpanded,
  headingRef,
}: FriendsCategoryViewProps) {
  const copy = strings.settings.friends
  // Without a presence subscription there is nothing to put under Status, and
  // an empty column would look like a fault.
  const hasPresence = details.some((detail) => detail.presence !== null)
  const columns = [
    { label: copy.columns.name },
    ...(hasPresence ? [{ label: copy.columns.status }] : []),
    { label: copy.columns.studied, numeric: true },
    { label: copy.columns.actions, numeric: true },
  ]
  return (
    // The page title already says "Friends", so the heading that takes the
    // focus back can't be seen; the outline goes around its list instead.
    <div className="relative outline-offset-2 outline-accent-cursor has-[h3:focus-visible]:outline-2">
      <SettingsSection
        heading={copy.heading}
        headingRef={headingRef}
        hideHeading
      >
        {details.length === 0 ? (
          <>
            <CursorIdle text={copy.emptyHelp} />
            <SettingsRow label={copy.emptyLabel} help={copy.emptyHelp} />
          </>
        ) : (
          <>
            {studyStatus === 'error' ? (
              <p className="pb-3 text-sm text-status-alerted">
                {copy.detail.studiedError}
              </p>
            ) : null}
            <RecordTable aria-label={copy.heading} columns={columns}>
              <RecordGroup>
                {details.map((detail, index) => (
                  <FriendEntry
                    key={detail.friend.ed_pubkey_hex}
                    detail={detail}
                    shaded={index % 2 === 1}
                    columnCount={columns.length}
                    studyStatus={studyStatus}
                    onRemove={onRemove}
                    now={now}
                    defaultOpen={
                      defaultExpanded === detail.friend.ed_pubkey_hex
                    }
                  />
                ))}
              </RecordGroup>
            </RecordTable>
          </>
        )}
      </SettingsSection>
    </div>
  )
}

type FriendEntryProps = {
  detail: FriendDetail
  // Every second friend. A friend's open details take a table row of their own,
  // so counting rows would lose the pattern.
  shaded: boolean
  columnCount: number
  studyStatus: StudyHistoryStatus
  onRemove: (friend: Friend, opener: HTMLButtonElement) => void
  now?: number
  defaultOpen: boolean
}

function FriendEntry({
  detail,
  shaded,
  columnCount,
  studyStatus,
  onRemove,
  now,
  defaultOpen,
}: FriendEntryProps) {
  const copy = strings.settings.friends
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  const { friend, presence } = detail
  const name = friend.display_name?.trim()
  const short = shortPubkey(friend.ed_pubkey_hex)
  return (
    <Fragment>
      <RecordRow
        onClick={onRowClick}
        help={copy.rowHelp(name || short)}
        className={
          shaded ? 'bg-bg-band even:bg-bg-band' : 'even:bg-transparent'
        }
        name={
          <span className="flex items-center gap-3">
            <Avatar>
              <AvatarFallback>{(name || short).slice(0, 1)}</AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-col">
              {name ? (
                <span className="max-w-44 truncate xl:max-w-72" title={name}>
                  {name}
                </span>
              ) : null}
              {/* Key material renders mono everywhere else in the app
                  (Identity pane, pairing dialogs). Without a name it is the
                  only thing to call them by. */}
              <span
                className={cn(
                  'font-mono',
                  name ? 'text-xs font-normal text-text-muted' : 'text-sm'
                )}
              >
                {short}
              </span>
            </span>
          </span>
        }
      >
        {presence ? (
          <RecordCell className="align-middle">
            {presenceLabel(presence, now)}
          </RecordCell>
        ) : null}
        <RecordCell numeric className="align-middle whitespace-nowrap">
          <StudiedTogether study={detail.study} status={studyStatus} />
        </RecordCell>
        <RecordCell className="align-middle">
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen((prev) => !prev)}
              aria-expanded={open}
              // Only while the panel is mounted — a dangling aria-controls id is
              // invalid (same reason SettingsLayout drops its rail's).
              aria-controls={open ? panelId : undefined}
              // The visible row label must appear in the accessible name (WCAG
              // 2.5.3) — for a nameless friend that's the fingerprint, which
              // also keeps the buttons distinguishable to a screen reader.
              aria-label={
                open
                  ? copy.detail.hideAriaLabel(name || short)
                  : copy.detail.showAriaLabel(name || short)
              }
            >
              {copy.detail.toggleCta}
              <span
                aria-hidden="true"
                className={cn('pixel-chevron', open && 'rotate-90')}
              />
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={(event) => onRemove(friend, event.currentTarget)}
              aria-label={copy.removeAriaLabel(name || short)}
            >
              {copy.removeCta}
            </Button>
          </div>
        </RecordCell>
      </RecordRow>
      {open ? (
        <tr className={shaded ? 'bg-bg-band' : undefined}>
          {/* max-w-0 keeps the long key out of the column widths, so nothing
              moves sideways when the details open. */}
          <td
            id={panelId}
            colSpan={columnCount}
            className="max-w-0 pr-3 pb-3 pl-14"
          >
            <FriendPanel
              detail={detail}
              studyStatus={studyStatus}
              name={name || short}
              now={now}
            />
          </td>
        </tr>
      ) : null}
    </Fragment>
  )
}

function StudiedTogether({
  study,
  status,
}: {
  study: PartnerStudyTotals
  status: StudyHistoryStatus
}) {
  const copy = strings.settings.friends.detail
  if (status === 'loading') {
    return (
      <span
        role="status"
        aria-label={copy.studiedLoading}
        className="flex justify-end"
      >
        <Skeleton className="h-4 w-20 bg-bg-head" />
      </span>
    )
  }
  // The line above the table says why.
  if (status === 'error') return copy.studiedUnknown
  if (study.sessions === 0) {
    return <span className="text-text-muted">{copy.studiedNone}</span>
  }
  return (
    <>
      {formatDuration(study.minutes)}
      <span className="block text-xs text-text-muted">
        {copy.studiedSessions(study.sessions)}
      </span>
    </>
  )
}

// What the table has no room for. Each fact is a row of its own, so the gold
// cursor and the dialogue box explain it.
function FriendPanel({
  detail,
  studyStatus,
  name,
  now,
}: {
  detail: FriendDetail
  studyStatus: StudyHistoryStatus
  name: string
  now?: number
}) {
  const copy = strings.settings.friends.detail
  const { friend, safetyNumber, study } = detail
  return (
    <>
      <SettingsRow
        label={copy.safetyNumberLabel}
        help={copy.safetyNumberHelp(name)}
        note={copy.safetyNumberNote}
        control={
          safetyNumber ? (
            <div className="flex items-center gap-1">
              <code className="font-mono text-base font-medium text-text-primary select-all">
                {safetyNumber}
              </code>
              <CopyButton
                value={safetyNumber}
                ariaLabel={copy.safetyNumberCopyAriaLabel(name)}
              />
            </div>
          ) : (
            <span className="text-sm text-text-muted">
              {copy.safetyNumberPending}
            </span>
          )
        }
      />
      <SettingsRow
        label={copy.publicKeyLabel}
        note={copy.publicKeyNote}
        help={copy.publicKeyHelp}
        control={
          <div className="flex items-center gap-1">
            <code className="font-mono text-2xs break-all text-text-primary select-all">
              {friend.ed_pubkey_hex}
            </code>
            <CopyButton
              value={friend.ed_pubkey_hex}
              ariaLabel={copy.publicKeyCopyAriaLabel(name)}
            />
          </div>
        }
      />
      <SettingsRow
        label={copy.addedLabel}
        help={copy.addedHelp}
        control={
          <span className="text-sm text-text-primary">
            {formatAdded(friend.paired_at)}
          </span>
        }
      />
      {studyStatus === 'ready' && study.sessions > 0 ? (
        <SettingsRow
          label={copy.lastTogetherLabel}
          help={copy.lastTogetherHelp}
          control={
            <span className="text-sm text-text-primary">
              {formatLastTogether(study.lastAt, now)}
            </span>
          }
        />
      ) : null}
    </>
  )
}

function CopyButton({
  value,
  ariaLabel,
}: {
  value: string
  ariaLabel: string
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [])

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(strings.common.errors.copyToClipboard)
    }
  }, [value])

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      // The glyph, not its hover area, lines up with the values under it.
      className="-mr-1.5 shrink-0"
      onClick={() => void handleCopy()}
      aria-label={ariaLabel}
    >
      {copied ? (
        <span aria-hidden="true" className="pixel-tick" />
      ) : (
        <CopyIcon />
      )}
    </Button>
  )
}

function formatAdded(ts: number | null): string {
  if (ts === null) return strings.settings.friends.detail.addedUnknown
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
}

function formatDuration(minutes: number): string {
  const copy = strings.settings.friends.detail
  if (minutes < 60) return copy.durationMinutes(minutes)
  return copy.durationHours(Math.floor(minutes / 60), minutes % 60)
}
