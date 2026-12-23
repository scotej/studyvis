import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { strings } from '@/strings'

// The import confirm sheet is intentionally its own presentational surface (not
// a tab inside AddFriendDialogView) so a deep-linked card arriving mid-flow has
// somewhere to land. `outcome` is fully derived by the container from the card
// bytes; this component only renders and reports intent.
export type ContactImportOutcome =
  | {
      kind: 'confirm'
      name: string
      shortId: string
      fingerprint: string
      // true on the remote (paste/link/deep-link) path: the safety number must
      // be affirmed before Add is enabled. false on the QR path, where physical
      // presence already authenticates the exchange.
      requireAck: boolean
    }
  | { kind: 'error'; message: string }
  | { kind: 'added'; name: string }

export type ContactImportViewProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  outcome: ContactImportOutcome | null
  acked: boolean
  onAckChange: (value: boolean) => void
  saving: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ContactImportView({
  open,
  onOpenChange,
  outcome,
  acked,
  onAckChange,
  saving,
  onConfirm,
  onCancel,
}: ContactImportViewProps) {
  const copy = strings.friends.addDialog.importCard
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {outcome?.kind === 'added' ? (
          <AddedPanel name={outcome.name} onClose={onCancel} />
        ) : outcome?.kind === 'error' ? (
          <ErrorPanel message={outcome.message} onClose={onCancel} />
        ) : outcome?.kind === 'confirm' ? (
          <ConfirmPanel
            outcome={outcome}
            acked={acked}
            onAckChange={onAckChange}
            saving={saving}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
            </DialogHeader>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ConfirmPanel({
  outcome,
  acked,
  onAckChange,
  saving,
  onConfirm,
  onCancel,
}: {
  outcome: Extract<ContactImportOutcome, { kind: 'confirm' }>
  acked: boolean
  onAckChange: (value: boolean) => void
  saving: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const copy = strings.friends.addDialog.importCard
  const common = strings.common.actions
  const canAdd = !saving && (!outcome.requireAck || acked)
  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{copy.title}</DialogTitle>
      </DialogHeader>

      <div className="flex items-center gap-5">
        <div className="pixel-notch flex shrink-0 bg-bg-sunk p-4 [--step:3px]">
          <Sprite name="identity" size="lg" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <DialogDescription className="text-base break-words text-text-primary">
            {copy.body(outcome.name)}
          </DialogDescription>
          <p className="text-sm text-text-muted">
            {copy.idLabel}{' '}
            <span className="font-mono text-text-secondary">
              {outcome.shortId}
            </span>
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold text-accent-value">
          {copy.fingerprintLabel}
        </h3>
        <p
          className="font-mono text-xl text-text-primary tabular-nums"
          aria-label={`${copy.fingerprintLabel}: ${outcome.fingerprint}`}
        >
          {outcome.fingerprint}
        </p>
        <p className="text-sm text-text-secondary">
          {copy.fingerprintInstruction}
        </p>
      </div>

      {outcome.requireAck ? (
        <label className="flex items-center gap-3 text-base text-text-primary">
          <Checkbox
            checked={acked}
            onCheckedChange={(v) => onAckChange(v === true)}
          />
          <span>{copy.fingerprintConfirmLabel}</span>
        </label>
      ) : null}

      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          {common.cancel}
        </Button>
        <Button onClick={onConfirm} disabled={!canAdd} aria-disabled={!canAdd}>
          {copy.addCta}
        </Button>
      </DialogFooter>
    </div>
  )
}

function AddedPanel({ name, onClose }: { name: string; onClose: () => void }) {
  const copy = strings.friends.addDialog.importCard
  return (
    <div className="flex flex-col gap-5">
      <div
        role="status"
        className="flex flex-col items-center gap-1 pt-4 text-center"
      >
        <Sprite name="friends" size="xl" className="mb-4" />
        <DialogTitle className="pr-0">{copy.addedTitle(name)}</DialogTitle>
        <p className="text-sm text-text-secondary">{copy.addedBody}</p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {copy.closeCta}
        </Button>
      </DialogFooter>
    </div>
  )
}

function ErrorPanel({
  message,
  onClose,
}: {
  message: string
  onClose: () => void
}) {
  const copy = strings.friends.addDialog.importCard
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-5">
        <Sprite name="warning" size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <DialogTitle>{copy.errorTitle}</DialogTitle>
          <p role="alert" className="text-sm text-status-alerted">
            {message}
          </p>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {copy.closeCta}
        </Button>
      </DialogFooter>
    </div>
  )
}
