import { useDialog } from './useDialog'
import { formatSignedGBP } from '../domain/money'
import { formatUkDate } from '../domain/dates'
import { FLAG_LABELS, FUND_BUCKETS, type EvidenceFile, type Flag, type FlagKind, type Transaction } from '../domain/types'
import type { TransactionPatch } from '../usePack'

export function TransactionDialog({
  transaction,
  flags,
  evidence,
  onChange,
  onRemove,
  onClose,
}: {
  transaction: Transaction
  flags: Flag[]
  evidence: EvidenceFile[]
  onChange: (patch: TransactionPatch) => void
  onRemove: () => void
  onClose: () => void
}) {
  const dialog = useDialog(onClose)
  const mine = flags.filter((flag) => flag.transactionId === transaction.id)

  function toggleFlag(kind: FlagKind) {
    const dismissed = transaction.dismissedFlags.includes(kind)
      ? transaction.dismissedFlags.filter((flag) => flag !== kind)
      : [...transaction.dismissedFlags, kind]
    onChange({ dismissedFlags: dismissed })
  }

  function toggleEvidence(id: string) {
    const evidenceIds = transaction.evidenceIds.includes(id)
      ? transaction.evidenceIds.filter((evidenceId) => evidenceId !== id)
      : [...transaction.evidenceIds, id]
    onChange({ evidenceIds })
  }

  return (
    <dialog ref={dialog.ref} className="sheet" onClose={dialog.onClose}>
      <form
        className="dialog-body"
        onSubmit={(event) => {
          event.preventDefault()
          onClose()
        }}
      >
        <div className="dialog-head">
          <div>
            <p className="kicker">{formatUkDate(transaction.date, 'long')}</p>
            <h2 className={transaction.amountPence >= 0 ? 'amt in' : 'amt out'}>
              {formatSignedGBP(transaction.amountPence)}
            </h2>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="lede-small">{transaction.description}</p>

        <fieldset className="segments">
          <legend>Fund bucket</legend>
          <div className="segment-row">
            {FUND_BUCKETS.map((bucket) => (
              <button
                key={bucket.id}
                type="button"
                role="radio"
                aria-checked={transaction.bucket === bucket.id}
                className={transaction.bucket === bucket.id ? 'seg on' : 'seg'}
                onClick={() => onChange({ bucket: bucket.id })}
              >
                {bucket.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span>Source</span>
          <input
            value={transaction.sourceLabel}
            autoComplete="off"
            onChange={(event) => onChange({ sourceLabel: event.target.value })}
          />
        </label>
        <label className="field">
          <span>Note</span>
          <textarea
            value={transaction.note}
            rows={3}
            placeholder="Where this money came from, or why it moved"
            onChange={(event) => onChange({ note: event.target.value })}
          />
        </label>

        <fieldset className="link-list">
          <legend>Linked evidence</legend>
          {evidence.length === 0 ? (
            <p className="quiet">Add files in the evidence panel, then link them here.</p>
          ) : (
            evidence.map((file) => (
              <label key={file.id} className="check">
                <input
                  type="checkbox"
                  checked={transaction.evidenceIds.includes(file.id)}
                  onChange={() => toggleEvidence(file.id)}
                />
                <span>
                  {file.filename}
                  <small>{file.category}</small>
                </span>
              </label>
            ))
          )}
        </fieldset>

        {mine.length > 0 ? (
          <ul className="flag-list">
            {mine.map((flag) => (
              <li key={flag.id}>
                <div>
                  <strong>{FLAG_LABELS[flag.kind]}</strong>
                  <p>{flag.message}</p>
                </div>
                <button type="button" className="btn" onClick={() => toggleFlag(flag.kind)}>
                  {flag.resolved ? 'Reopen' : 'Mark resolved'}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="quiet">No open flags on this entry.</p>
        )}

        <div className="dialog-actions spread">
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onRemove()
              onClose()
            }}
          >
            Remove entry
          </button>
          <button type="submit" className="btn primary">
            Done
          </button>
        </div>
      </form>
    </dialog>
  )
}
