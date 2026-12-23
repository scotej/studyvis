// The words that sum up one past session, shared by its row in Settings →
// Sessions and by the delete prompt, so both describe it the same way.

import { formatLastTogether } from '@/features/friends'
import type { SessionRecord } from '@/lib/db/sessions'
import { strings } from '@/strings'

export type SessionFacts = {
  // How long ago, and the date under it.
  when: string
  date: string | null
  // The full date and time, for accessible names and the dialogue box.
  startedAt: string
  // The topic and who was there. Either one alone takes the first line.
  title: string
  detail: string | null
  length: string | null
  score: string | null
}

export function sessionFacts(
  session: SessionRecord,
  now: number = Date.now()
): SessionFacts {
  const copy = strings.settings.sessions
  const started = session.started_at
  const length =
    session.total_minutes === null ? null : formatLength(session.total_minutes)
  const score = formatScore(session)
  const company = formatCompany(session.peer_pubkeys)
  const topic = session.declared_topic?.trim() || null
  const known = length !== null || score !== null
  return {
    when: started === null ? copy.missing : formatWhen(started, now),
    date: started === null ? null : formatDate(started, now),
    startedAt: started === null ? copy.missing : formatStartedAt(started),
    title:
      topic ??
      company ??
      (known ? copy.missing : strings.settings.sessions.meta.unknown),
    detail: topic === null ? null : company,
    length,
    score,
  }
}

function formatStartedAt(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// "3 hours ago" on the day itself, then the same calendar words as Friends.
function formatWhen(ts: number, now: number): string {
  const copy = strings.settings.sessions.when
  const minutes = Math.floor(Math.max(0, now - ts) / 60_000)
  if (minutes < 1) return copy.justNow
  if (minutes < 60) return copy.minutesAgo(minutes)
  if (new Date(ts).toDateString() === new Date(now).toDateString()) {
    return copy.hoursAgo(Math.floor(minutes / 60))
  }
  return formatLastTogether(ts, now)
}

function formatDate(ts: number, now: number): string {
  const date = new Date(ts)
  const thisYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleString(undefined, {
    year: thisYear ? undefined : 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatLength(minutes: number): string {
  const { meta } = strings.settings.sessions
  if (minutes < 60) return meta.minutes(minutes)
  return meta.hours(Math.floor(minutes / 60), minutes % 60)
}

// I83 — a scored session shows its score; a session that recorded AI as ON
// and still has no score says so. A row with ai_enabled 0 or NULL adds
// nothing, because "AI was off" and "we never recorded it" are not claims
// this list should invent.
function formatScore(session: SessionRecord): string | null {
  const { meta } = strings.settings.sessions
  if (session.score != null) return meta.score(session.score)
  return session.ai_enabled === 1 ? meta.notMeasured : null
}

function formatCompany(raw: string | null): string | null {
  const { meta } = strings.settings.sessions
  const peers = decodePeers(raw)
  if (peers === null) return null
  if (peers.length === 0) return meta.solo
  return peers.length === 1 ? meta.oneFriend : meta.manyFriends(peers.length)
}

function decodePeers(raw: string | null): string[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string')
    }
  } catch {
    // Malformed JSON is not evidence of a solo session. The report layer (V2)
    // will attempt its own recovery; history keeps the list metadata honest.
  }
  return null
}
