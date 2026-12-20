import { useMemo, useRef, useState } from 'react'
import { useDialog } from './useDialog'
import {
  mappingIsUsable,
  parseCsvDocument,
  readCsvFile,
  rowsToTransactions,
  tableFrom,
} from '../domain/csv'
import { formatSignedGBP } from '../domain/money'
import { formatUkDate } from '../domain/dates'
import { initialMapping, mappingForPreset, PRESETS } from '../domain/presets'
import type { ColumnRole, Transaction } from '../domain/types'
import type { ImportMode } from '../usePack'

const ROLES: { id: ColumnRole; label: string }[] = [
  { id: 'skip', label: 'Skip' },
  { id: 'date', label: 'Date' },
  { id: 'description', label: 'Description' },
  { id: 'counterparty', label: 'Counterparty' },
  { id: 'type', label: 'Type' },
  { id: 'amount', label: 'Amount (signed)' },
  { id: 'moneyIn', label: 'Money in' },
  { id: 'moneyOut', label: 'Money out' },
  { id: 'balance', label: 'Balance' },
  { id: 'reference', label: 'Reference' },
  { id: 'payer', label: 'Payer' },
  { id: 'payee', label: 'Payee' },
]

export function ImportDialog({
  file,
  fictional,
  hasTransactions,
  onClose,
  onImport,
  onReplaceFile,
}: {
  file: { name: string; text: string }
  fictional: boolean
  hasTransactions: boolean
  onClose: () => void
  onImport: (transactions: Transaction[], mode: ImportMode) => void
  onReplaceFile: (file: { name: string; text: string }) => void
}) {
  const dialog = useDialog(onClose)
  const sent = useRef(false)
  const doc = useMemo(() => parseCsvDocument(file.text), [file.text])
  const [headerIndex, setHeaderIndex] = useState(doc.suggestedHeaderIndex)
  const safeIndex = Math.min(Math.max(headerIndex, 0), Math.max(doc.rows.length - 1, 0))
  const table = useMemo(() => tableFrom(doc, safeIndex), [doc, safeIndex])
  const headerKey = table.headers.join('\n')
  const detected = useMemo(() => initialMapping(table.headers).presetId, [headerKey, table.headers])
  const [presetId, setPresetId] = useState(detected)
  const [mapping, setMapping] = useState<ColumnRole[]>(() => mappingForPreset(detected, table.headers))
  const [source, setSource] = useState(() => sourceLabelFor(detected))
  const [replaceEntries, setReplaceEntries] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)

  const preview = useMemo(
    () => rowsToTransactions(table, mapping, source.trim() || 'Imported statement', 0),
    [table, mapping, source],
  )
  const usable = mappingIsUsable(mapping)

  function choosePreset(id: string) {
    setPresetId(id)
    setMapping(mappingForPreset(id, table.headers))
    setSource(sourceLabelFor(id))
  }

  return (
    <dialog ref={dialog.ref} className="sheet wide" onClose={dialog.onClose}>
      <form
        className="dialog-body"
        onSubmit={(event) => {
          event.preventDefault()
          if (!usable || preview.transactions.length === 0 || sent.current) return
          sent.current = true
          const mode: ImportMode = fictional ? 'replace-pack' : replaceEntries ? 'replace-entries' : 'append'
          onImport(preview.transactions, mode)
          onClose()
        }}
      >
        <div className="dialog-head">
          <div>
            <h2>Import a bank CSV</h2>
            <p className="quiet">{file.name}</p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <label className="field">
          <span>Source name</span>
          <input
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="Starling personal"
            autoComplete="off"
          />
        </label>
        <p className="quiet">Use a different source name for each account. Gaps are measured inside each one.</p>

        <div className="preset-row" role="group" aria-label="Bank format">
          <button
            type="button"
            className={presetId === 'generic' ? 'chip on' : 'chip'}
            onClick={() => choosePreset('generic')}
          >
            Generic
          </button>
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={presetId === preset.id ? 'chip on' : 'chip'}
              onClick={() => choosePreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {detected !== 'generic' ? (
          <p className="quiet">These columns look like {PRESETS.find((preset) => preset.id === detected)?.label}.</p>
        ) : (
          <p className="quiet">No bank preset matched. Map the columns yourself, or pick one above.</p>
        )}

        {doc.rows.length > 1 ? (
          <label className="field inline-field">
            <span>Header row</span>
            <input
              type="number"
              min={1}
              max={doc.rows.length}
              value={safeIndex + 1}
              onChange={(event) => {
                const nextIndex = Number(event.target.value) - 1
                const bounded = Math.min(Math.max(nextIndex, 0), Math.max(doc.rows.length - 1, 0))
                setHeaderIndex(bounded)
                const nextTable = tableFrom(doc, bounded)
                const next = initialMapping(nextTable.headers)
                setPresetId(next.presetId)
                setMapping(next.mapping)
                setSource(sourceLabelFor(next.presetId))
              }}
            />
          </label>
        ) : null}

        <div className="map-list">
          {table.headers.map((header, index) => (
            <label key={`${header}-${index}`} className="map-row">
              <span>{header || '(blank column)'}</span>
              <select
                value={mapping[index] ?? 'skip'}
                onChange={(event) => {
                  const role = event.target.value as ColumnRole
                  setPresetId('custom')
                  setMapping((current) => current.map((item, itemIndex) => (itemIndex === index ? role : item)))
                }}
              >
                {ROLES.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {!usable ? <p className="form-error">Map a date and an amount, or money in / money out.</p> : null}
        {preview.skipped > 0 ? (
          <p className="quiet">
            {preview.skipped} {preview.skipped === 1 ? 'row' : 'rows'} skipped because the date or amount was empty.
          </p>
        ) : null}

        {preview.transactions.length > 0 ? (
          <div className="preview-table">
            <p className="quiet">
              {Math.min(6, preview.transactions.length)} of {preview.transactions.length} entries
            </p>
            {preview.transactions.slice(0, 6).map((transaction) => (
              <div key={transaction.id} className="preview-row">
                <span>{formatUkDate(transaction.date)}</span>
                <span>{transaction.description}</span>
                <strong>{formatSignedGBP(transaction.amountPence)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="form-error">No entries could be read from this file.</p>
        )}

        {fictional ? (
          <p className="banner">
            Importing starts a fresh pack and removes the fictional example, including its sample files.
          </p>
        ) : null}
        {hasTransactions && !fictional ? (
          <label className="check">
            <input
              type="checkbox"
              checked={replaceEntries}
              onChange={(event) => setReplaceEntries(event.target.checked)}
            />
            Replace the entries already in this pack
          </label>
        ) : null}
        {readError ? <p className="form-error">{readError}</p> : null}

        <div className="dialog-actions">
          <label className="btn">
            Choose another file
            <input
              className="sr-only"
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={(event) => {
                const next = event.target.files?.[0]
                event.target.value = ''
                if (!next) return
                readCsvFile(next)
                  .then((text) => {
                    setReadError(null)
                    onReplaceFile({ name: next.name, text })
                  })
                  .catch((error: unknown) => {
                    setReadError(error instanceof Error ? error.message : 'That CSV could not be read.')
                  })
              }}
            />
          </label>
          <button type="submit" className="btn primary" disabled={!usable || preview.transactions.length === 0}>
            {fictional ? 'Replace example and import' : replaceEntries ? 'Replace entries' : 'Add to pack'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function sourceLabelFor(presetId: string): string {
  const label = PRESETS.find((preset) => preset.id === presetId)?.label
  return label ? `${label} account` : ''
}
