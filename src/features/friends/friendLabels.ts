// The words that say how a friend is doing, extracted from FriendsListView so
// Settings → Friends renders the identical wording. Two surfaces describing the
// same friend with different words ("yesterday" here, "1 day ago" there) reads
// as two different facts.

import { strings } from '@/strings'

import type { FriendPresenceState } from './presence'

// Carries the full state in text, never color alone (DESIGN-SYSTEM §11):
// Available / Available · limited connection / Offline · seen … ago / Offline.
export function presenceLabel(
  presence: FriendPresenceState,
  now?: number
): string {
  const copy = strings.friends.list
  if (presence.state === 'online') {
    return presence.limited ? copy.availableLimited : copy.available
  }
  return formatOfflineSeen(presence.lastSeenAt, now)
}

// What the dialogue box says about a friend: what their state means for you,
// then the detail.
export function explainPresence(
  name: string,
  presence: FriendPresenceState,
  now?: number,
  availableDetail: string = strings.friends.list.explain.availableDetail
): { text: string; detail: string } {
  const copy = strings.friends.list.explain
  if (presence.state === 'online') {
    return presence.limited
      ? { text: copy.limited(name), detail: copy.limitedDetail }
      : { text: copy.available(name), detail: availableDetail }
  }
  const seen = seenAgo(presence.lastSeenAt, now)
  return {
    text: copy.offline(name),
    detail:
      seen === null
        ? copy.offlineDetail
        : seen.unit === 'now'
          ? copy.seenJustNow
          : seen.unit === 'minutes'
            ? copy.seenMinutesAgo(seen.n)
            : copy.seenHoursAgo(seen.n),
  }
}

function formatOfflineSeen(
  lastSeenAt: number | null,
  now: number | undefined
): string {
  const copy = strings.friends.list
  const seen = seenAgo(lastSeenAt, now)
  if (seen === null) return copy.offline
  if (seen.unit === 'now') return copy.offlineSeen.justNow
  return seen.unit === 'minutes'
    ? copy.offlineSeen.minutesAgo(seen.n)
    : copy.offlineSeen.hoursAgo(seen.n)
}

// Session-scoped recency: the presence map only lives while the app runs, so
// anything beyond a day is indistinguishable from "before I opened the app" —
// null, so the caller shows the plain label rather than a misleading large
// number.
function seenAgo(
  lastSeenAt: number | null,
  now: number | undefined
): { unit: 'now' } | { unit: 'minutes' | 'hours'; n: number } | null {
  if (lastSeenAt === null) return null
  const reference = now ?? Date.now()
  const deltaMs = Math.max(0, reference - lastSeenAt)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (deltaMs >= day) return null
  if (deltaMs < 2 * minute) return { unit: 'now' }
  if (deltaMs < hour)
    return { unit: 'minutes', n: Math.floor(deltaMs / minute) }
  return { unit: 'hours', n: Math.floor(deltaMs / hour) }
}

// Calendar-relative recency for "when did we last study together".
export function formatLastTogether(
  ts: number | null | undefined,
  now?: number
): string {
  const last = strings.friends.list.lastTogether
  if (!ts) return last.never
  // Compare local calendar dates without counting a DST day as 23 or 25 hours.
  const calendarDay = (time: number) => {
    const date = new Date(time)
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  }
  const days = Math.max(
    0,
    (calendarDay(now ?? Date.now()) - calendarDay(ts)) / 86_400_000
  )
  if (days === 0) return last.today
  if (days === 1) return last.yesterday
  if (days < 7) return last.daysAgo(days)
  if (days < 30) {
    const weeks = Math.max(1, Math.floor(days / 7))
    return last.weeksAgo(weeks)
  }
  if (days < 365) {
    const months = Math.max(1, Math.floor(days / 30))
    return last.monthsAgo(months)
  }
  const years = Math.max(1, Math.floor(days / 365))
  return last.yearsAgo(years)
}
