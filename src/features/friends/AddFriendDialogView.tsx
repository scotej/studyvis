// Pure presentational surface for the add-a-friend dialog: the default
// ContactCard mode (show my code as QR + copyable link, paste/scan theirs)
// and the legacy 12-word host/join tabs, with the F1/F5 connection-status
// hints. All pairing state arrives via the `AddFriendPhase` discriminated
// union from the AddFriendDialog container — no trystero, no stores here.

import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import type { SpriteName } from '@/design/sprites'
import { cn } from '@/lib/utils'
// The QR encoder (qrcode) and scanner (jsqr) are moderate vendor deps used
// only inside this pairing dialog, never on a launch path. Lazy-load them so
// both land in a chunk fetched when the dialog opens, out of the cold-start
// bundle. PairQrCode already renders its own Skeleton while generating, so the
// Suspense fallbacks below match its shape and the two chain seamlessly.
const PairQrCode = lazy(() =>
  import('@/components/PairQrCode').then((m) => ({ default: m.PairQrCode }))
)
const PairQrScanner = lazy(() =>
  import('@/components/PairQrScanner').then((m) => ({
    default: m.PairQrScanner,
  }))
)
import { strings } from '@/strings'

import { PAIR_WORD_COUNT } from './pair'
import { decodePairLink, encodePairLink, interpretImportText } from './pairLink'
import { PairWordInput } from './PairWordInput'
import {
  isBip39Word,
  pairCodeChecksumValid,
  pairWordsAreComplete,
  sanitizePairWordInput,
  tokenizePairWords,
} from './wordlist'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

// Down the columns, like the recovery words: 1 to 4, 5 to 8, 9 to 12.
const WORD_GRID = 'grid grid-flow-col grid-rows-4 gap-x-8 gap-y-1.5'

export type AddFriendTab = 'host' | 'join'
export type AddFriendMode = 'card' | 'legacy'
export type ImportSource = 'qr' | 'remote'

export type AddFriendPhase =
  | { kind: 'idle' }
  | {
      kind: 'host-waiting'
      words: string[]
      peerArrived: boolean
      longWait?: boolean
      // F1 — set when the long wait elapsed AND no signaling relay is reachable
      // (read from the live socket map, not trystero's onJoinError, which never
      // fires on blocked relays). Blames the user's own network, not the friend.
      networkTrouble?: boolean
      // F5 — peer arrived but no direct link formed within the stall window;
      // also where a trystero handshake/decrypt error (onJoinError) lands.
      linkStalled?: boolean
    }
  | {
      kind: 'join-progress'
      peerArrived: boolean
      longWait?: boolean
      networkTrouble?: boolean
      linkStalled?: boolean
    }
  | { kind: 'success'; name: string }
  | { kind: 'error'; message: string }

export type AddFriendDialogViewProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  // 'card' is the primary, offline ContactCard surface; 'legacy' is the retained
  // 12-word live-pairing flow for a friend who is still on an older build.
  mode: AddFriendMode
  onModeChange: (mode: AddFriendMode) => void
  missingDisplayName: boolean
  // Card surface. `myCardLink` is null while it is being built (needs a keyring
  // signature); `cardBuildError` marks a build failure.
  myCardLink: string | null
  cardBuildError: boolean
  onCopyCard: () => Promise<boolean>
  // Hands raw scanned/pasted/typed text up to the container, which routes it
  // (contact card → import confirm; legacy code → the word flow). `source`
  // decides whether the safety number is required downstream.
  onImportText: (text: string, source: ImportSource) => void
  // Legacy surface (unchanged 12-word live pairing).
  tab: AddFriendTab
  onTabChange: (tab: AddFriendTab) => void
  phase: AddFriendPhase
  onStartHost: () => void
  onJoinSubmit: (words: string[]) => void
  onCopyLink: (words: string[]) => Promise<boolean>
  // F10 — words to prefill into the legacy Enter-code form (from an OS deep
  // link). Prefill only; never auto-submits.
  initialWords?: string[]
  onCancel: () => void
}

export function AddFriendDialogView({
  open,
  onOpenChange,
  mode,
  onModeChange,
  missingDisplayName,
  myCardLink,
  cardBuildError,
  onCopyCard,
  onImportText,
  tab,
  onTabChange,
  phase,
  onStartHost,
  onJoinSubmit,
  onCopyLink,
  initialWords,
  onCancel,
}: AddFriendDialogViewProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Wider than the primitive's max-w-lg so the QR code and the words
          beside it fit side by side. Every sub-surface fits the 1024×640
          window minimum; the max-h + overflow guard is for text that grows.
          The dialog is fixed-centered, so without it overflow clips equally
          off both screen edges with nothing to scroll (title, footer and
          close button all become unreachable). */}
      <DialogContent className="max-h-[calc(100vh-4rem)] max-w-3xl overflow-y-auto">
        {missingDisplayName ? (
          <MissingDisplayNamePanel onCancel={onCancel} />
        ) : mode === 'legacy' ? (
          <LegacyStep
            tab={tab}
            onTabChange={onTabChange}
            phase={phase}
            onStartHost={onStartHost}
            onJoinSubmit={onJoinSubmit}
            onCancel={onCancel}
            onCopyLink={onCopyLink}
            initialWords={initialWords}
            onBack={() => onModeChange('card')}
          />
        ) : (
          <CardSurface
            myCardLink={myCardLink}
            cardBuildError={cardBuildError}
            onCopyCard={onCopyCard}
            onImportText={onImportText}
            onCancel={onCancel}
            onUseLegacy={() => onModeChange('legacy')}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MissingDisplayNamePanel({ onCancel }: { onCancel: () => void }) {
  const copy = strings.friends.addDialog.missingName
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-5">
        <Sprite name="identity" size="lg" />
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.body}</DialogDescription>
        </DialogHeader>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {copy.cta}
        </Button>
      </DialogFooter>
    </div>
  )
}

function CardSurface({
  myCardLink,
  cardBuildError,
  onCopyCard,
  onImportText,
  onCancel,
  onUseLegacy,
}: {
  myCardLink: string | null
  cardBuildError: boolean
  onCopyCard: () => Promise<boolean>
  onImportText: (text: string, source: ImportSource) => void
  onCancel: () => void
  onUseLegacy: () => void
}) {
  const card = strings.friends.addDialog.card
  const [scanning, setScanning] = useState(false)
  const [copied, setCopied] = useState(false)
  const [pasteValue, setPasteValue] = useState('')
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current)
    },
    []
  )

  const handleCopy = useCallback(async () => {
    const ok = await onCopyCard()
    if (!ok) return
    setCopied(true)
    if (copiedTimer.current !== null) clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), 1500)
  }, [onCopyCard])

  const handlePasteClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) throw new Error('empty clipboard')
      onImportText(text, 'remote')
    } catch {
      toast.error(card.pasteFailed)
    }
  }, [card.pasteFailed, onImportText])

  const handleAddTyped = useCallback(() => {
    if (!pasteValue.trim()) return
    onImportText(pasteValue, 'remote')
  }, [pasteValue, onImportText])

  const handleScanDecode = useCallback(
    (text: string) => {
      setScanning(false)
      onImportText(text, 'qr')
    },
    [onImportText]
  )

  const handleScanError = useCallback(() => {
    setScanning(false)
    toast.error(card.cameraFailed)
  }, [card.cameraFailed])

  if (scanning) {
    return (
      <div className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{card.addHeading}</DialogTitle>
          <DialogDescription>{card.scanHint}</DialogDescription>
        </DialogHeader>
        {/* Capped width: the scanner preview is a full-width square, and at
            the widened dialog an uncapped square alone would outgrow the
            640px window minimum. 384px is plenty for camera aiming. */}
        <div className="mx-auto w-full max-w-sm">
          <Suspense
            fallback={<Skeleton className="aspect-square w-full bg-bg-sunk" />}
          >
            <PairQrScanner
              onDecode={handleScanDecode}
              onError={handleScanError}
              label={card.scanAria}
              accept={(text) => interpretImportText(text) !== null}
            />
          </Suspense>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setScanning(false)}>
            {strings.common.actions.cancel}
          </Button>
        </DialogFooter>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{card.title}</DialogTitle>
        <DialogDescription>{card.description}</DialogDescription>
      </DialogHeader>

      {/* The picture on the left, and on the right the two halves of the swap:
          give yours, take theirs. The QR is 288 because the card is a dense
          ~200-char byte-mode payload, so more px-per-module keeps it scannable
          from a laptop camera across a desk, and that is also as tall as the
          words beside it. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-6">
        {cardBuildError ? (
          <div className="flex size-72 flex-col items-center justify-center gap-4 p-6 text-center">
            <Sprite name="warning" size="lg" />
            <p role="alert" className="text-sm text-status-alerted">
              {card.codeError}
            </p>
          </div>
        ) : myCardLink ? (
          <Suspense fallback={<Skeleton className="size-72 bg-bg-sunk" />}>
            <PairQrCode value={myCardLink} label={card.qrAlt} size={288} />
          </Suspense>
        ) : (
          <div
            className="relative size-72"
            aria-busy="true"
            aria-label={card.codeBuilding}
          >
            <Skeleton className="size-full bg-bg-sunk" />
            <p className="absolute inset-0 flex items-center justify-center text-xs text-text-muted">
              {card.codeBuilding}
            </p>
          </div>
        )}

        <div className="flex min-w-0 flex-col justify-between gap-6">
          <section className="flex flex-col items-start gap-1">
            <PartHeading>{card.yourCodeHeading}</PartHeading>
            <p className="text-sm text-text-secondary">
              {card.yourCodeCaption}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void handleCopy()}
              disabled={cardBuildError || !myCardLink}
              aria-label={card.copyAriaLabel}
            >
              <CopyLabel
                copied={copied}
                idle={card.copyCta}
                done={card.copiedCta}
              />
            </Button>
          </section>

          <section className="flex flex-col gap-1">
            <PartHeading>{card.addHeading}</PartHeading>
            <p className="text-sm text-text-secondary">{card.addBody}</p>
            <Textarea
              value={pasteValue}
              onChange={(e) => setPasteValue(e.target.value)}
              aria-label={card.inputAriaLabel}
              rows={2}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="mt-2 max-h-24 resize-none font-mono text-xs"
            />
            <div className="mt-1 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScanning(true)}
              >
                {card.scanCta}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handlePasteClipboard()}
              >
                {card.pasteCta}
              </Button>
              <Button
                type="button"
                size="sm"
                className="ml-auto"
                onClick={handleAddTyped}
                disabled={!pasteValue.trim()}
              >
                {card.addCta}
              </Button>
            </div>
          </section>
        </div>
      </div>

      <DialogFooter className="items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-3"
          onClick={onUseLegacy}
        >
          {card.legacyLink}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          {strings.common.actions.cancel}
        </Button>
      </DialogFooter>
    </div>
  )
}

// A small heading over one part of a dialog.
function PartHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-semibold text-accent-value">{children}</h3>
}

function CopyLabel({
  copied,
  idle,
  done,
}: {
  copied: boolean
  idle: string
  done: string
}) {
  return copied ? (
    <>
      <span aria-hidden="true" className="pixel-tick" /> {done}
    </>
  ) : (
    <>
      <CopyIcon /> {idle}
    </>
  )
}

function LegacyStep({
  tab,
  onTabChange,
  phase,
  onStartHost,
  onJoinSubmit,
  onCancel,
  onCopyLink,
  initialWords,
  onBack,
}: {
  tab: AddFriendTab
  onTabChange: (tab: AddFriendTab) => void
  phase: AddFriendPhase
  onStartHost: () => void
  onJoinSubmit: (words: string[]) => void
  onCancel: () => void
  onCopyLink: (words: string[]) => Promise<boolean>
  initialWords?: string[]
  onBack: () => void
}) {
  const pair = strings.friends.addDialog.pair
  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{pair.title}</DialogTitle>
        <DialogDescription>
          {pair.description(PAIR_WORD_COUNT)}
        </DialogDescription>
      </DialogHeader>

      {phase.kind === 'success' ? (
        <SuccessPanel name={phase.name} />
      ) : (
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as AddFriendTab)}>
          <TabsList>
            <TabsTrigger value="host">{pair.tabs.generate}</TabsTrigger>
            <TabsTrigger value="join">{pair.tabs.enter}</TabsTrigger>
          </TabsList>
          <TabsContent value="host" className="mt-3">
            <HostPanel
              phase={phase}
              onStart={onStartHost}
              onCancel={onCancel}
              onCopyLink={onCopyLink}
              onBack={onBack}
            />
          </TabsContent>
          <TabsContent value="join" className="mt-3">
            <JoinPanel
              key={`join-${(initialWords ?? []).join('-')}`}
              phase={phase}
              onSubmit={onJoinSubmit}
              onCancel={onCancel}
              onBack={onBack}
              initialWords={initialWords}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

// The way back to the ContactCard on the left, the way on at the right.
function LegacyFooter({
  onBack,
  children,
}: {
  onBack: () => void
  children: ReactNode
}) {
  return (
    <DialogFooter className="items-center">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mr-auto -ml-3"
        onClick={onBack}
      >
        <span aria-hidden="true" className="pixel-chevron rotate-180" />
        {strings.common.actions.back}
      </Button>
      {children}
    </DialogFooter>
  )
}

// Where a pairing stands: a picture, the news, and what to do about it.
function PairStatus({
  sprite,
  children,
}: {
  sprite: SpriteName
  children: ReactNode
}) {
  return (
    <div className="flex items-center gap-4">
      <Sprite name={sprite} size="md" />
      <div className="flex min-w-0 flex-col gap-0.5">{children}</div>
    </div>
  )
}

function HostPanel({
  phase,
  onStart,
  onCancel,
  onCopyLink,
  onBack,
}: {
  phase: AddFriendPhase
  onStart: () => void
  onCancel: () => void
  onCopyLink: (words: string[]) => Promise<boolean>
  onBack: () => void
}) {
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const host = strings.friends.addDialog.host

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current)
    },
    []
  )

  if (phase.kind === 'host-waiting') {
    const words = phase.words
    const handleCopy = async () => {
      const ok = await onCopyLink(words)
      if (!ok) return
      setCopied(true)
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopied(false), 1500)
    }
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-6">
          <Suspense fallback={<Skeleton className="size-56 bg-bg-sunk" />}>
            <PairQrCode value={encodePairLink(words)} label={host.qrAlt} />
          </Suspense>
          <div className="flex min-w-0 flex-col items-start justify-between gap-3">
            <p className="text-sm text-text-secondary">{host.qrCaption}</p>
            <ol aria-label={host.codeAriaLabel} className={WORD_GRID}>
              {words.map((word, index) => (
                <li key={index} className="flex items-baseline gap-3">
                  <span className="w-5 text-right text-xs text-text-muted tabular-nums">
                    {index + 1}
                  </span>
                  <span className="font-mono text-sm text-text-primary">
                    {word}
                  </span>
                </li>
              ))}
            </ol>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              aria-label={host.copyAriaLabel}
            >
              <CopyLabel
                copied={copied}
                idle={host.copyCta}
                done={host.copiedCta}
              />
            </Button>
            <p className="text-xs text-text-muted">{host.freshnessNote}</p>
          </div>
        </div>
        <HostStatusLine phase={phase} />
        <ErrorBanner phase={phase} />
        <LegacyFooter onBack={onBack}>
          <Button variant="outline" onClick={onCancel}>
            {strings.common.actions.cancel}
          </Button>
        </LegacyFooter>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-text-secondary">
        {host.introBody(PAIR_WORD_COUNT)}
      </p>
      <ErrorBanner phase={phase} />
      <LegacyFooter onBack={onBack}>
        <Button onClick={onStart}>{host.generateCta}</Button>
      </LegacyFooter>
    </div>
  )
}

function HostStatusLine({ phase }: { phase: AddFriendPhase }) {
  const host = strings.friends.addDialog.host
  if (phase.kind !== 'host-waiting') return null
  // F5 — peer arrived but no direct link formed: the most actionable failure.
  if (phase.linkStalled) {
    return (
      <PairStatus sprite="warning">
        <p
          className="text-sm text-status-warning"
          aria-live="polite"
          role="alert"
        >
          {host.linkStalled}
        </p>
      </PairStatus>
    )
  }
  if (phase.peerArrived) {
    return (
      <PairStatus sprite="friends">
        <p className="text-base text-text-primary" aria-live="polite">
          {host.connected}
        </p>
      </PairStatus>
    )
  }
  return (
    <PairStatus sprite="network">
      <p className="text-base text-text-primary" aria-live="polite">
        {host.waiting}
      </p>
      {/* F1 — a network join error blames the user's own connection, not the
          friend; it takes precedence over the friend-blaming still-waiting hint. */}
      {phase.networkTrouble ? (
        <p className="text-sm text-status-warning" role="alert">
          {host.networkTrouble}
        </p>
      ) : phase.longWait ? (
        <p className="text-sm text-text-muted">{host.stillWaiting}</p>
      ) : null}
    </PairStatus>
  )
}

function emptyWords(): string[] {
  return Array.from({ length: PAIR_WORD_COUNT }, () => '')
}

function fillWords(source: string[] | undefined): string[] {
  return Array.from({ length: PAIR_WORD_COUNT }, (_, i) =>
    sanitizePairWordInput(source?.[i] ?? '')
  )
}

function JoinPanel({
  phase,
  onSubmit,
  onCancel,
  onBack,
  initialWords,
}: {
  phase: AddFriendPhase
  onSubmit: (words: string[]) => void
  onCancel: () => void
  onBack: () => void
  initialWords?: string[]
}) {
  // F10 — initialized from the deep-link words (prefill ONLY: the user reviews
  // and presses Connect, so a page firing the scheme can never start a pairing
  // without an explicit click). `initialWords` is latched by AddFriendDialog on
  // the open transition and won't change while the dialog stays open, so the
  // `key` LegacyStep derives from it is stable — a late re-delivery can't
  // remount this panel and discard a half-typed code. Seeded once at mount.
  const [words, setWords] = useState<string[]>(() => fillWords(initialWords))
  const allInWordlist = pairWordsAreComplete(words, PAIR_WORD_COUNT)
  // Connect is gated on the BIP39 checksum, not just per-word validity, so a
  // slip onto a different-but-valid word is caught here instead of silently
  // landing both devices in different rooms.
  const valid = allInWordlist && pairCodeChecksumValid(words)
  const inProgress = phase.kind === 'join-progress'
  const join = strings.friends.addDialog.join

  const handleClear = useCallback(() => {
    setWords(emptyWords())
  }, [])

  const handlePasteCode = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText()
      const decoded = decodePairLink(text) ?? tokenizePairWords(text)
      if (decoded.length === 0) throw new Error('nothing to paste')
      setWords(
        Array.from({ length: PAIR_WORD_COUNT }, (_, i) =>
          sanitizePairWordInput(decoded[i] ?? '')
        )
      )
    } catch {
      toast.error(join.pasteFailed)
    }
  }, [join.pasteFailed])

  const [scanning, setScanning] = useState(false)

  const handleScanDecode = useCallback(
    (text: string) => {
      setScanning(false)
      const decoded = decodePairLink(text)
      if (!decoded) {
        toast.error(join.scanNotRecognized)
        return
      }
      const filled = Array.from(
        { length: PAIR_WORD_COUNT },
        (_, i) => decoded[i] ?? ''
      )
      setWords(filled)
      // A real pairing QR always carries a valid checksum, so connect straight
      // away; on the off chance it doesn't, just fill and let the user submit.
      if (pairCodeChecksumValid(filled)) onSubmit(filled)
    },
    [join.scanNotRecognized, onSubmit]
  )

  const handleScanError = useCallback(() => {
    setScanning(false)
    toast.error(join.cameraFailed)
  }, [join.cameraFailed])

  if (inProgress) {
    return (
      <div className="flex flex-col gap-5">
        {phase.linkStalled ? (
          <PairStatus sprite="warning">
            <p
              className="text-sm text-status-warning"
              aria-live="polite"
              role="alert"
            >
              {join.linkStalled}
            </p>
          </PairStatus>
        ) : (
          <PairStatus sprite={phase.peerArrived ? 'friends' : 'network'}>
            <p className="text-base text-text-primary" aria-live="polite">
              {phase.peerArrived ? join.connected : join.searching}
            </p>
            {/* F1 network-trouble hint outranks the still-searching one. */}
            {!phase.peerArrived && phase.networkTrouble ? (
              <p className="text-sm text-status-warning" role="alert">
                {join.networkTrouble}
              </p>
            ) : !phase.peerArrived && phase.longWait ? (
              <p className="text-sm text-text-muted">{join.stillSearching}</p>
            ) : null}
          </PairStatus>
        )}
        <LegacyFooter onBack={onBack}>
          <Button variant="outline" onClick={onCancel}>
            {strings.common.actions.cancel}
          </Button>
        </LegacyFooter>
      </div>
    )
  }

  if (scanning) {
    return (
      <div className="flex flex-col gap-4">
        {/* 288, like the friend code's QR: a full-width square would outgrow
            the 640px window minimum. */}
        <div className="grid grid-cols-[18rem_minmax(0,1fr)] items-center gap-6">
          <Suspense
            fallback={<Skeleton className="aspect-square w-full bg-bg-sunk" />}
          >
            <PairQrScanner
              onDecode={handleScanDecode}
              onError={handleScanError}
              label={join.scanAria}
            />
          </Suspense>
          <p className="text-base text-text-primary">{join.scanHint}</p>
        </div>
        <LegacyFooter onBack={onBack}>
          <Button variant="outline" onClick={() => setScanning(false)}>
            {strings.common.actions.cancel}
          </Button>
        </LegacyFooter>
      </div>
    )
  }

  const filledCount = words.filter((w) => w.length > 0).length
  const validCount = words.filter((w) => w.length > 0 && isBip39Word(w)).length

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        onSubmit(words)
      }}
    >
      <p className="text-sm text-text-secondary">
        {join.hint(PAIR_WORD_COUNT)}
      </p>
      <PairWordInput
        values={words}
        onChange={setWords}
        count={PAIR_WORD_COUNT}
        autoFocus
        disabled={inProgress}
      />
      <div className="flex items-center justify-between gap-3">
        <p
          className={cn(
            'text-xs tabular-nums',
            valid ? 'text-status-focused' : 'text-text-muted'
          )}
        >
          {join.validCount(validCount, PAIR_WORD_COUNT)}
          {filledCount > 0 && filledCount > validCount
            ? ` · ${join.notInWordlist(filledCount - validCount)}`
            : ''}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setScanning(true)}
          >
            {join.scanCta}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handlePasteCode()}
          >
            {join.pasteCta}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            disabled={filledCount === 0}
          >
            {join.clearCta}
          </Button>
        </div>
      </div>
      {allInWordlist && !valid ? (
        <p className="text-sm text-status-alerted" role="alert">
          {join.checksumHint}
        </p>
      ) : null}
      <ErrorBanner phase={phase} />
      <LegacyFooter onBack={onBack}>
        <Button variant="outline" onClick={onCancel}>
          {strings.common.actions.cancel}
        </Button>
        <Button type="submit" disabled={!valid} aria-disabled={!valid}>
          {join.connectCta}
        </Button>
      </LegacyFooter>
    </form>
  )
}

function SuccessPanel({ name }: { name: string }) {
  const success = strings.friends.addDialog.success
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-1 py-8 text-center"
    >
      <Sprite name="friends" size="xl" className="mb-4" />
      <p className="text-lg font-bold text-text-primary">
        {success.title(name)}
      </p>
      <p className="text-sm text-text-secondary">{success.body}</p>
    </div>
  )
}

function ErrorBanner({ phase }: { phase: AddFriendPhase }) {
  if (phase.kind !== 'error') return null
  return (
    <p role="alert" className="text-sm text-status-alerted">
      {phase.message}
    </p>
  )
}
