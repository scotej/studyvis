import { createPortal } from 'react-dom'
import { PlusIcon } from 'lucide-react'

import { onRowClick, useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { SettingsRow } from '@/components/SettingsRow'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import type { SpriteName } from '@/design/sprites'
import type { Friend } from '@/lib/db/friends'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import {
  explainPresence,
  formatLastTogether,
  presenceLabel,
} from './friendLabels'
import type { FriendPresenceState } from './presence'
import { shortPubkey } from './shortPubkey'

// What the button on an available friend does, and what the dialogue box says
// about it. Calls shows the same rows with its own.
export type FriendAction = {
  label: string
  ariaLabel: (name: string) => string
  availableDetail: string
}

const INVITE_ACTION: FriendAction = {
  label: strings.friends.list.inviteCta,
  ariaLabel: strings.friends.list.inviteAriaLabel,
  availableDetail: strings.friends.list.explain.availableDetail,
}

export type FriendsListViewProps = {
  friends: ReadonlyArray<Friend>
  // I74 — the row renders richer state than a boolean: online (direct),
  // online-limited (relay heartbeats only — sessions likely won't connect),
  // and offline with session-scoped last-seen recency.
  presenceOf: (edPubkeyHex: string) => FriendPresenceState
  onAddFriend: () => void
  onInvite: (friend: Friend) => void
  action?: FriendAction
  // I74 — deep-link into Settings → Network from the limited-connection hint.
  // Optional so Storybook can render the hint without a live settings shell.
  onOpenNetworkSettings?: () => void
  now?: number
}

// The rows of the Friends page. HomeShell owns the title, the sidebar and the
// dialogue box that explains the friend with the cursor.
export function FriendsListView({
  friends,
  presenceOf,
  onAddFriend,
  onInvite,
  action = INVITE_ACTION,
  onOpenNetworkSettings,
  now,
}: FriendsListViewProps) {
  if (friends.length === 0) return <NoFriendsYet onAddFriend={onAddFriend} />

  const states = new Map(
    friends.map((friend) => [
      friend.ed_pubkey_hex,
      presenceOf(friend.ed_pubkey_hex),
    ])
  )
  const anyLimited = [...states.values()].some(
    (s) => s.state === 'online' && s.limited
  )
  const copy = strings.friends.list

  return (
    <>
      {anyLimited ? (
        <LimitedConnectionHint onOpen={onOpenNetworkSettings} />
      ) : null}
      <div>
        {/* The rows say the same to a screen reader, so the headings are only
            for the eye. */}
        <div
          aria-hidden="true"
          className={cn(COLUMNS, 'pb-1 text-xs font-semibold text-text-muted')}
        >
          <span>{copy.nameHeading}</span>
          <span>{copy.lastTogetherHeading}</span>
        </div>
        <ul className="flex flex-col">
          {friends.map((friend) => (
            <FriendRow
              key={friend.ed_pubkey_hex}
              friend={friend}
              presence={
                states.get(friend.ed_pubkey_hex) ?? {
                  state: 'offline',
                  lastSeenAt: null,
                }
              }
              now={now}
              onInvite={() => onInvite(friend)}
              action={action}
            />
          ))}
        </ul>
      </div>
    </>
  )
}

// Shared by the headings and the rows, so the columns line up.
const COLUMNS =
  'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_6rem] items-center gap-x-5'

const FIRST_STEPS: ReadonlyArray<{ sprite: SpriteName; label: string }> = [
  { sprite: 'key', label: strings.friends.list.emptySteps.swap },
  { sprite: 'mail', label: strings.friends.list.emptySteps.invite },
  { sprite: 'book', label: strings.friends.list.emptySteps.study },
]

// U4 — with no friends there is one thing to do, so this button is the only
// "Add friend" on the page: HomeShell drops the one in the sidebar until there
// is a list for it to sit beside.
function NoFriendsYet({ onAddFriend }: { onAddFriend: () => void }) {
  const copy = strings.friends.list
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8">
      <ol
        aria-label={copy.emptySteps.ariaLabel}
        className="flex items-start gap-2"
      >
        {FIRST_STEPS.map((step, index) => (
          <li key={step.sprite} className="flex items-start gap-2">
            {index > 0 ? (
              <span
                aria-hidden="true"
                className="pixel-chevron mt-6 text-text-off"
              />
            ) : null}
            <span className="flex w-36 flex-col items-center gap-3 text-center text-base font-medium text-text-primary">
              <Sprite name={step.sprite} size="lg" />
              {step.label}
            </span>
          </li>
        ))}
      </ol>
      <Button size="lg" onClick={onAddFriend}>
        <PlusIcon /> {copy.addCta}
      </Button>
    </div>
  )
}

// I74 — one hint for the whole list (not per row): the remedy is global
// (configure a TURN relay), and repeating it per friend would drown the list.
// The words are a note, not an explanation for the dialogue box, because they
// have to be seen before anyone points at anything.
function LimitedConnectionHint({ onOpen }: { onOpen?: () => void }) {
  const copy = strings.friends.list.limitedHint
  return (
    // role="status": the hint appears/disappears with live presence state,
    // so screen readers need the polite announcement (DESIGN §11).
    <div role="status">
      <SettingsRow
        label={copy.label}
        note={<p className="text-pretty">{copy.body}</p>}
        help={copy.help}
        control={
          onOpen ? (
            <Button variant="outline" size="sm" onClick={onOpen}>
              {copy.cta}
            </Button>
          ) : null
        }
      />
    </div>
  )
}

type FriendRowProps = {
  friend: Friend
  presence: FriendPresenceState
  now?: number
  onInvite: () => void
  action: FriendAction
}

function FriendRow({
  friend,
  presence,
  now,
  onInvite,
  action,
}: FriendRowProps) {
  const { slot, rowProps } = useCursorRow()
  const copy = strings.friends.list
  const name = friend.display_name?.trim() || shortPubkey(friend.ed_pubkey_hex)
  const online = presence.state === 'online'
  const explain = explainPresence(name, presence, now, action.availableDetail)
  return (
    <li
      {...rowProps}
      onClick={onRowClick}
      className={cn(COLUMNS, 'group/row min-h-15 py-1.5')}
    >
      <div className="flex min-w-0 flex-col">
        <button
          type="button"
          data-cursor-name
          // Invite is the tab stop. The name takes focus from the arrow keys,
          // and is its own stop only when there is nobody to invite.
          tabIndex={online ? -1 : 0}
          className="flex w-fit max-w-full items-center gap-2.5 text-left text-base leading-snug font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
        >
          <PresenceDot
            online={online}
            limited={presence.state === 'online' && presence.limited}
          />
          <span className="truncate">{name}</span>
        </button>
        <span className="pl-6 text-xs text-text-muted">
          {presenceLabel(presence, now)}
        </span>
      </div>
      <span className="truncate text-sm text-text-primary">
        <span className="sr-only">{copy.lastTogetherHeading}: </span>
        {formatLastTogether(friend.last_studied_with, now)}
      </span>
      {online ? (
        // U1 — always in view, so the way into a session can be found at first
        // look and reached by touch.
        <Button
          variant="outline"
          size="sm"
          onClick={onInvite}
          aria-label={action.ariaLabel(name)}
          className="justify-self-end"
        >
          {action.label}
        </Button>
      ) : null}
      {slot ? createPortal(<DialogueText {...explain} />, slot) : null}
    </li>
  )
}

// Solid when they're online and hollow when they aren't, so the state never
// rests on color alone. The words under the name say it too.
function PresenceDot({
  online,
  limited,
}: {
  online: boolean
  limited: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pixel-ring size-3.5 shrink-0',
        online
          ? limited
            ? 'edge-status-warning [--ring-fill:var(--status-warning)]'
            : 'edge-status-online [--ring-fill:var(--status-online)]'
          : 'edge-status-offline [--ring-fill:var(--bg-base)]'
      )}
    />
  )
}
