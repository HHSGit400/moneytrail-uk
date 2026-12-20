import { useMemo, useState } from 'react'
import { compareTransactions } from '../domain/ledger'
import { formatGBP, formatSignedGBP } from '../domain/money'
import { formatUkDate } from '../domain/dates'
import {
  EVIDENCE_CATEGORIES,
  FUND_BUCKETS,
  bucketLabel,
  type EvidenceCategory,
  type EvidenceFile,
  type Flag,
  type FlagKind,
  type FundBucket,
  type Pack,
} from '../domain/types'
import type { BucketTotal } from '../domain/ledger'
import type { Readiness } from '../domain/flags'

const SHORT_FLAG: Record<FlagKind, string> = {
  'large-unexplained': 'No evidence',
  unassigned: 'Unassigned',
  'statement-gap': 'Gap',
  'unexplained-transfer': 'Transfer',
}

const MAX_EVIDENCE_BYTES = 20 * 1024 * 1024

export function Workspace({
  pack,
  totals,
  flags,
  readiness,
  onDetails,
  onSettings,
  onOpen,
  onImport,
  onExport,
  onPreview,
  onPrint,
  onAddEvidence,
  onUpdateEvidence,
  onRemoveEvidence,
}: {
  pack: Pack
  totals: BucketTotal[]
  flags: Flag[]
  readiness: Readiness
  onDetails: (patch: Partial<Pick<Pack, 'subject' | 'capacity' | 'purpose'>>) => void
  onSettings: (patch: Partial<Pack['settings']>) => void
  onOpen: (id: string) => void
  onImport: () => void
  onExport: () => void
  onPreview: () => void
  onPrint: () => void
  onAddEvidence: (items: Array<Omit<EvidenceFile, 'id'>>) => void
  onUpdateEvidence: (id: string, patch: Partial<Pick<EvidenceFile, 'category' | 'note'>>) => void
  onRemoveEvidence: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [bucket, setBucket] = useState<FundBucket | 'all'>('all')
  const [flagFilter, setFlagFilter] = useState<'all' | 'open' | 'resolved' | 'clear'>('all')
  const [category, setCategory] = useState<EvidenceCategory>('01-bank-statements')
  const [evidenceError, setEvidenceError] = useState<string | null>(null)

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const sorted = [...pack.transactions].sort(compareTransactions).filter((transaction) => {
      if (bucket !== 'all' && transaction.bucket !== bucket) return false
      const mine = flags.filter((flag) => flag.transactionId === transaction.id)
      const open = mine.some((flag) => !flag.resolved)
      const resolved = mine.some((flag) => flag.resolved)
      if (flagFilter === 'open' && !open) return false
      if (flagFilter === 'resolved' && !resolved) return false
      if (flagFilter === 'clear' && open) return false
      if (!needle) return true
      const haystack = [
        transaction.description,
        transaction.reference,
        transaction.note,
        transaction.sourceLabel,
        bucketLabel(transaction.bucket),
        formatSignedGBP(transaction.amountPence),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })
    let running = 0
    return sorted.map((transaction) => {
      running += transaction.amountPence
      return { transaction, running }
    })
  }, [pack.transactions, flags, query, bucket, flagFilter])

  const filteredNet = rows.reduce((sum, row) => sum + row.transaction.amountPence, 0)

  async function takeFiles(list: FileList | File[]) {
    const files = [...list]
    const accepted: Array<Omit<EvidenceFile, 'id'>> = []
    const rejected: string[] = []
    for (const file of files) {
      if (file.size > MAX_EVIDENCE_BYTES) {
        rejected.push(`${file.name} is larger than 20 MB`)
        continue
      }
      const data = new Uint8Array(await file.arrayBuffer())
      accepted.push({
        category,
        filename: file.name,
        mimeType: file.type || guessMime(file.name),
        note: '',
        data,
      })
    }
    if (accepted.length) onAddEvidence(accepted)
    setEvidenceError(rejected.length ? rejected.join('. ') : null)
  }

  return (
    <div className="stack">
      {pack.fictional ? (
        <p className="banner" data-testid="fictional-banner">
          Fictional demonstration. Oakbridge Widgets Ltd, Alex Example, and every figure in this pack are made
          up. Do not send it to a bank.
        </p>
      ) : null}

      <section className="card">
        <h2>{pack.title || 'Source-of-funds pack'}</h2>
        <div className="details">
          <label className="field">
            <span>Subject</span>
            <input
              data-testid="subject"
              value={pack.subject}
              autoComplete="off"
              placeholder="Person or company"
              onChange={(event) => onDetails({ subject: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Capacity</span>
            <input
              value={pack.capacity}
              autoComplete="off"
              placeholder="Director, sole trader, investor"
              onChange={(event) => onDetails({ capacity: event.target.value })}
            />
          </label>
          <label className="field">
            <span>What this pack is for</span>
            <input
              value={pack.purpose}
              autoComplete="off"
              placeholder="Bank review, broker check, conveyancing"
              onChange={(event) => onDetails({ purpose: event.target.value })}
            />
          </label>
        </div>
      </section>

      <section className="card" data-testid="readiness">
        <div className="readiness-head">
          <div>
            <h2>Pack readiness</h2>
            <p data-testid="readiness-count">
              {readiness.clearTransactions} of {pack.transactions.length} entries are clear
            </p>
          </div>
          <strong className={readiness.percent === 100 ? 'pct good' : 'pct'}>{readiness.percent}%</strong>
        </div>
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${readiness.percent}%` }} />
        </div>
        <p className="quiet" aria-live="polite">
          {readiness.open.length} open {readiness.open.length === 1 ? 'flag' : 'flags'} · {readiness.resolved.length}{' '}
          resolved
        </p>
        {readiness.open.length > 0 ? (
          <ul className="open-flags">
            {readiness.open.slice(0, 4).map((flag) => {
              const transaction = pack.transactions.find((item) => item.id === flag.transactionId)
              return (
                <li key={flag.id}>
                  <button type="button" onClick={() => onOpen(flag.transactionId)}>
                    <strong>{SHORT_FLAG[flag.kind]}</strong>
                    <span>
                      {transaction ? formatUkDate(transaction.date) : ''} · {flag.message}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p>No open flags.</p>
        )}
        <div className="settings">
          <label className="field">
            <span>Flag credits and transfers from (£)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={pack.settings.largeAmountPence / 100}
              onChange={(event) => {
                const pounds = Number(event.target.value)
                if (Number.isFinite(pounds) && pounds >= 0) {
                  onSettings({ largeAmountPence: Math.round(pounds * 100) })
                }
              }}
            />
          </label>
          <label className="field">
            <span>Flag gaps longer than (days)</span>
            <input
              type="number"
              min={1}
              max={3650}
              step={1}
              value={pack.settings.gapDays}
              onChange={(event) => {
                const days = Number(event.target.value)
                if (Number.isFinite(days) && days >= 1) onSettings({ gapDays: Math.round(days) })
              }}
            />
          </label>
        </div>
        <p className="quiet">Gaps are measured inside each source account, not across accounts.</p>
      </section>

      <section className="buckets" aria-label="Totals by fund bucket">
        {totals.map((total) => (
          <article key={total.bucket} className="bucket" data-bucket={total.bucket} data-testid={`bucket-${total.bucket}`}>
            <h3>{bucketLabel(total.bucket)}</h3>
            <p className="net">{formatSignedGBP(total.netPence)}</p>
            <p>
              In {formatGBP(total.inPence)}
              <br />
              Out {formatGBP(total.outPence)}
            </p>
            <p className="quiet">
              {total.count} {total.count === 1 ? 'entry' : 'entries'}
            </p>
          </article>
        ))}
      </section>

      <div className="toolbar">
        <label className="search">
          <span className="sr-only">Search the money trail</span>
          <input
            type="search"
            value={query}
            placeholder="Search description, note, source"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Fund bucket</span>
          <select value={bucket} onChange={(event) => setBucket(event.target.value as FundBucket | 'all')}>
            <option value="all">All buckets</option>
            {FUND_BUCKETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Flag status</span>
          <select
            value={flagFilter}
            onChange={(event) => setFlagFilter(event.target.value as 'all' | 'open' | 'resolved' | 'clear')}
          >
            <option value="all">All entries</option>
            <option value="open">Open flags</option>
            <option value="resolved">Resolved</option>
            <option value="clear">Clear</option>
          </select>
        </label>
        <button type="button" className="btn" onClick={onImport} data-testid="import-more">
          Import another CSV
        </button>
        <button type="button" className="btn" onClick={onPreview} data-testid="preview-summary">
          Preview summary
        </button>
        <button type="button" className="btn" onClick={onPrint}>
          Print / Save PDF Summary
        </button>
        <button type="button" className="btn primary" onClick={onExport} data-testid="export-zip">
          Export pack (.zip)
        </button>
      </div>

      <div className="workspace">
        <section className="card ledger-card" data-testid="ledger">
          <div className="section-head">
            <h2>Money trail</h2>
            <p className="quiet">
              {rows.length} shown · oldest first · filtered net {formatSignedGBP(filteredNet)}
            </p>
          </div>
          <div className="ledger-head">
            <span>Date</span>
            <span>Entry</span>
            <span>Bucket</span>
            <span>Flags</span>
            <span>Amount</span>
            <span>Running</span>
          </div>
          {rows.length === 0 ? <p>Nothing matches this filter.</p> : null}
          <div className="ledger" role="list">
            {rows.map(({ transaction, running }) => {
              const mine = flags.filter((flag) => flag.transactionId === transaction.id && !flag.resolved)
              const resolved = flags.some(
                (flag) => flag.transactionId === transaction.id && flag.resolved,
              )
              return (
                <div key={transaction.id} role="listitem">
                  <button
                    type="button"
                    className="ledger-row"
                    onClick={() => onOpen(transaction.id)}
                  >
                    <span className="date">{formatUkDate(transaction.date)}</span>
                    <span className="who">
                      <span className="desc">{transaction.description}</span>
                      <span className="meta">
                        {transaction.sourceLabel}
                        {transaction.reference ? ` · ${transaction.reference}` : ''}
                        {transaction.balancePence !== null
                          ? ` · Statement balance ${formatGBP(transaction.balancePence)}`
                          : ''}
                        {transaction.evidenceIds.length
                          ? ` · ${transaction.evidenceIds.length} evidence`
                          : ''}
                      </span>
                      {transaction.note ? <span className="note">{transaction.note}</span> : null}
                    </span>
                    <span className={`pill bucket-pill bucket-${transaction.bucket}`}>
                      {bucketLabel(transaction.bucket)}
                    </span>
                    <span className="flag-pills">
                      {mine.map((flag) => (
                        <span key={flag.id} className="pill open">
                          {SHORT_FLAG[flag.kind]}
                        </span>
                      ))}
                      {mine.length === 0 && resolved ? <span className="pill resolved">Resolved</span> : null}
                    </span>
                    <span className={transaction.amountPence >= 0 ? 'amt in' : 'amt out'}>
                      {formatSignedGBP(transaction.amountPence)}
                    </span>
                    <span className="run">
                      <span className="run-label">Running</span>
                      {formatSignedGBP(running)}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </section>

        <section className="card" data-testid="evidence">
          <div className="section-head">
            <h2>Evidence</h2>
            <p className="quiet">{pack.evidence.length} files · numbered in the zip</p>
          </div>
          <label className="field">
            <span>Save into</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as EvidenceCategory)}
            >
              {EVIDENCE_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.label}
                </option>
              ))}
            </select>
          </label>
          <label
            className="drop"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              if (event.dataTransfer.files.length) void takeFiles(event.dataTransfer.files)
            }}
          >
            <input
              aria-label="Add evidence files"
              type="file"
              multiple
              onChange={(event) => {
                if (event.target.files?.length) void takeFiles(event.target.files)
                event.target.value = ''
              }}
            />
            <span>Drop statements, invoices, loan letters, or screenshots</span>
          </label>
          {evidenceError ? <p className="form-error">{evidenceError}</p> : null}
          <ul className="evidence-list">
            {pack.evidence.map((file) => {
              const links = pack.transactions.filter((transaction) =>
                transaction.evidenceIds.includes(file.id),
              ).length
              return (
                <li key={file.id}>
                  <div className="evidence-top">
                    <strong>{file.filename}</strong>
                    <span className="quiet">{formatBytes(file.data.byteLength)}</span>
                  </div>
                  <label className="field">
                    <span className="sr-only">Category for {file.filename}</span>
                    <select
                      value={file.category}
                      onChange={(event) =>
                        onUpdateEvidence(file.id, { category: event.target.value as EvidenceCategory })
                      }
                    >
                      {EVIDENCE_CATEGORIES.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="quiet">
                    Linked to {links} {links === 1 ? 'entry' : 'entries'}
                  </p>
                  <div className="row-actions">
                    <button type="button" className="btn" onClick={() => viewEvidence(file)}>
                      View
                    </button>
                    <button type="button" className="btn danger" onClick={() => onRemoveEvidence(file.id)}>
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          {pack.evidence.length === 0 ? (
            <p className="quiet">Nothing attached yet. Files stay in this browser.</p>
          ) : null}
        </section>
      </div>
    </div>
  )
}

function viewEvidence(file: EvidenceFile) {
  const blob = new Blob([new Uint8Array(file.data)], { type: file.mimeType || 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function guessMime(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'application/pdf'
  if (ext === 'png') return 'image/png'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'html' || ext === 'htm') return 'text/html'
  if (ext === 'txt' || ext === 'csv') return 'text/plain'
  return 'application/octet-stream'
}
