import { useEffect, useRef, useState } from 'react'

import { moveCursor, onRowClick, useCursorRow } from '@/components/cursor'
import { CursorScope } from '@/components/CursorScope'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Friend } from '@/lib/db/friends'
import { strings } from '@/strings'

import { invitableFriends } from './invitableFriends'

// #47 A2 — the mid-session online-friends picker. hostSession() flips the
// store to 'active' synchronously and Home unmounts the FriendsList (the only
// other Invite surface), so without this the first Invite click locked the
// host into a 1:1 session — even though the host-enforced 4-user cap, the
// "session is full" copy, and inviteToCurrentSession's active-host branch all
// assume mid-session invites work (PLAN §5's "2–4 user mesh sessions").
// Pure view: friends/presence/session state are injected so Storybook and
// tests need no stores.

export type SessionInviteCopy = {
  dialogTitle: string
  dialogDescription: string
  full: string
  emptyOnline: string
  listAriaLabel: string
  rowCta: string
  sendingLabel: string
  invitedLabel: string
  rowInviteAriaLabel: (name: string) => string
  sendingAriaLabel: (name: string) => string
  invitedAriaLabel: (name: string) => string
}

const SESSION_COPY: SessionInviteCopy = {
  ...strings.session.invite,
  full: strings.session.full,
}

export type SessionInviteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  friends: ReadonlyArray<Friend>
  isOnline: (edPubkeyHex: string) => boolean
  // ed_pubkey_hex of every peer currently in the session (from signed-hello
  // bindings) — they're filtered out of the picker.
  inSessionEdPubkeys: ReadonlySet<string>
  // Live remote-peer count is at MAX_REMOTE_PEERS: show the full-session
  // notice instead of rows the host cap would reject anyway.
  full: boolean
  // True means the envelope was sent; an unconfirmed ACK is still a send.
  // False leaves the row available for another attempt.
  onInvite: (friend: Friend) => Promise<boolean>
  error?: string | null
  // Its own words when the room is a call.
  copy?: SessionInviteCopy
}

export function SessionInviteDialog({
  open,
  onOpenChange,
  friends,
  isOnline,
  inSessionEdPubkeys,
  full,
  onInvite,
  error,
  copy = SESSION_COPY,
}: SessionInviteDialogProps) {
  // Per-open invited set so a row flips to "Invited" after the click but a
  // reopened dialog starts fresh (an invite may have expired meanwhile).
  // Same adjust-state-on-prop-change pattern as TopicGateModal.
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set())
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set())
  const [wasOpen, setWasOpen] = useState(open)
  const generation = useRef(0)
  const opener = useRef<HTMLElement | null>(null)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setInvited(new Set())
      setSending(new Set())
    }
  }

  useEffect(
    () => () => {
      generation.current += 1
    },
    [open]
  )

  const rows = invitableFriends(friends, isOnline, inSessionEdPubkeys)

  const handleInvite = async (friend: Friend) => {
    const ed = friend.ed_pubkey_hex
    const startedIn = generation.current
    setSending((cur) => new Set(cur).add(ed))
    try {
      const sent = await onInvite(friend)
      if (sent && generation.current === startedIn) {
        setInvited((cur) => new Set(cur).add(ed))
      }
    } catch {
      // The caller reports send errors; keep the row available for a retry.
    } finally {
      if (generation.current === startedIn) {
        setSending((cur) => {
          const next = new Set(cur)
          next.delete(ed)
          return next
        })
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="session-invite-description"
        // There is no trigger inside the dialog for Radix to go back to.
        onOpenAutoFocus={() => {
          const active = document.activeElement
          opener.current = active instanceof HTMLElement ? active : null
        }}
        onCloseAutoFocus={(event) => {
          if (!opener.current?.isConnected) return
          event.preventDefault()
          opener.current.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{copy.dialogTitle}</DialogTitle>
          <DialogDescription id="session-invite-description">
            {copy.dialogDescription}
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-status-alerted">
            {error}
          </p>
        ) : null}
        {full ? (
          <p className="text-sm text-text-primary">{copy.full}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-text-primary">{copy.emptyOnline}</p>
        ) : (
          <CursorScope>
            <ul
              className="flex max-h-75 flex-col overflow-y-auto pl-5 -ml-5"
              aria-label={copy.listAriaLabel}
              onKeyDown={(event) => {
                if (moveCursor(event)) event.preventDefault()
              }}
            >
              {rows.map((friend) => (
                <InviteRow
                  key={friend.ed_pubkey_hex}
                  name={
                    friend.display_name?.trim() ||
                    strings.friends.addDialog.defaultFriendName
                  }
                  invited={invited.has(friend.ed_pubkey_hex)}
                  sending={sending.has(friend.ed_pubkey_hex)}
                  onInvite={() => void handleInvite(friend)}
                  copy={copy}
                />
              ))}
            </ul>
          </CursorScope>
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteRow({
  name,
  invited,
  sending,
  onInvite,
  copy,
}: {
  name: string
  invited: boolean
  sending: boolean
  onInvite: () => void
  copy: SessionInviteCopy
}) {
  const { rowProps } = useCursorRow()
  return (
    <li
      {...rowProps}
      onClick={onRowClick}
      className="group/row flex min-h-12.5 items-center justify-between gap-5"
    >
      <span
        data-cursor-name
        // The arrow keys move between rows by focusing the name. Tab goes
        // straight to the button.
        tabIndex={-1}
        className="flex min-w-0 items-center gap-3 text-base font-medium text-text-primary outline-none [--cursor-x:-15px] group-data-[current]/row:pixel-cursor"
      >
        <Avatar aria-hidden="true">
          <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className="truncate">{name}</span>
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={invited || sending}
        onClick={onInvite}
        aria-label={
          sending
            ? copy.sendingAriaLabel(name)
            : invited
              ? copy.invitedAriaLabel(name)
              : copy.rowInviteAriaLabel(name)
        }
      >
        {invited ? <span aria-hidden="true" className="pixel-tick" /> : null}
        {sending
          ? copy.sendingLabel
          : invited
            ? copy.invitedLabel
            : copy.rowCta}
      </Button>
    </li>
  )
}
