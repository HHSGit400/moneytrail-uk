import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog, type ConfirmRequest } from './components/ConfirmDialog'
import { EmptyState } from './components/EmptyState'
import { ImportDialog } from './components/ImportDialog'
import { SummaryDialog } from './components/SummaryDialog'
import { TransactionDialog } from './components/TransactionDialog'
import { Workspace } from './components/Workspace'
import { readCsvFile } from './domain/csv'
import { renderCoverHtml } from './domain/cover'
import { buildPackZip } from './domain/exportPack'
import type { Transaction } from './domain/types'
import { usePack, type ImportMode } from './usePack'

interface CsvSession {
  id: number
  name: string
  text: string
}

export function App() {
  const model = usePack()
  const csvRef = useRef<HTMLInputElement>(null)
  const [csvSession, setCsvSession] = useState<CsvSession | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [summary, setSummary] = useState<{ html: string; print: boolean } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    document.title = model.pack.subject ? `MoneyTrail UK – ${model.pack.subject}` : 'MoneyTrail UK'
  }, [model.pack.subject])

  useEffect(() => {
    if (!toast) return
    const handle = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(handle)
  }, [toast])

  const hasEntries = model.pack.transactions.length > 0 || model.pack.evidence.length > 0
  const selected = model.pack.transactions.find((transaction) => transaction.id === selectedId) ?? null

  async function acceptCsv(file: File) {
    try {
      const text = await readCsvFile(file)
      setFileError(null)
      setCsvSession({ id: Date.now(), name: file.name, text })
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'That CSV could not be read.')
    }
  }

  function requestDemo() {
    if (!hasEntries && !model.pack.subject.trim()) {
      model.loadDemo()
      return
    }
    setConfirm({
      title: 'Load the fictional example?',
      body: 'This replaces the pack saved in this browser. Oakbridge Widgets Ltd is made up and is not a real submission.',
      confirmLabel: 'Load example',
      onConfirm: () => model.loadDemo(),
    })
  }

  function requestClear() {
    setConfirm({
      title: 'Clear this pack?',
      body: 'Entries, evidence, and notes saved in this browser will be removed. A zip you already downloaded stays where you saved it.',
      confirmLabel: 'Clear pack',
      tone: 'danger',
      onConfirm: () => {
        void model.clear()
      },
    })
  }

  function openSummary(print: boolean) {
    setSummary({ html: renderCoverHtml(model.pack, new Date()), print })
  }

  async function exportZip() {
    try {
      const result = await buildPackZip(model.pack, new Date())
      const url = URL.createObjectURL(result.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = result.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setToast('Pack downloaded. It stays on this device until you move the zip yourself.')
    } catch {
      setToast('The pack could not be built. Try again.')
    }
  }

  function importRows(transactions: Transaction[], mode: ImportMode) {
    const replacingExample = model.pack.fictional
    model.importTransactions(transactions, mode)
    setToast(
      replacingExample
        ? 'The fictional example was replaced with your CSV.'
        : 'Entries added. They start as unassigned until you separate them.',
    )
  }

  if (!model.hydrated) {
    return (
      <div className="boot">
        <span className="mark" aria-hidden="true">
          M
        </span>
        <p>Opening the pack saved on this device…</p>
      </div>
    )
  }

  return (
    <div className="app">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            M
          </span>
          <span>
            <strong>MoneyTrail</strong> UK
          </span>
        </div>
        <div className="top-actions">
          <span className="local-pill">On this device only</span>
          {hasEntries ? (
            <>
              <button type="button" className="btn" onClick={requestDemo} data-testid="load-demo">
                Load fictional example
              </button>
              <button type="button" className="btn danger" onClick={requestClear}>
                Clear pack
              </button>
            </>
          ) : null}
        </div>
      </header>

      <input
        ref={csvRef}
        className="sr-only"
        type="file"
        accept=".csv,text/csv,text/plain"
        aria-label="Import a bank CSV"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void acceptCsv(file)
        }}
      />

      <main id="content" className="page">
        {model.persistError ? <p className="banner">{model.persistError}</p> : null}
        {hasEntries ? (
          <Workspace
            pack={model.pack}
            totals={model.totals}
            flags={model.flags}
            readiness={model.readiness}
            onDetails={model.setDetails}
            onSettings={model.setSettings}
            onOpen={setSelectedId}
            onImport={() => csvRef.current?.click()}
            onExport={() => void exportZip()}
            onPreview={() => openSummary(false)}
            onPrint={() => openSummary(true)}
            onAddEvidence={model.addEvidence}
            onUpdateEvidence={model.updateEvidence}
            onRemoveEvidence={model.removeEvidence}
          />
        ) : (
          <EmptyState
            onImport={() => csvRef.current?.click()}
            onDemo={requestDemo}
            onDrop={(file) => void acceptCsv(file)}
            error={fileError}
          />
        )}
      </main>

      <footer className="footer">
        <p>MoneyTrail UK is free software under the AGPL-3.0 licence. Your files stay in this browser.</p>
        <p>
          Want guided templates, cover letters and step-by-step UK bank-closure or account-freeze help without
          self-hosting? See the £39 DIY packs at{' '}
          <a href="https://money4u247.co.uk" target="_blank" rel="noreferrer">
            money4u247.co.uk
          </a>
          .
        </p>
      </footer>

      {csvSession ? (
        <ImportDialog
          key={csvSession.id}
          file={csvSession}
          fictional={model.pack.fictional}
          hasTransactions={model.pack.transactions.length > 0}
          onClose={() => setCsvSession(null)}
          onImport={importRows}
          onReplaceFile={(file) => setCsvSession({ id: Date.now(), name: file.name, text: file.text })}
        />
      ) : null}
      {summary ? (
        <SummaryDialog html={summary.html} printOnOpen={summary.print} onClose={() => setSummary(null)} />
      ) : null}
      {selected ? (
        <TransactionDialog
          key={selected.id}
          transaction={selected}
          flags={model.flags}
          evidence={model.pack.evidence}
          onChange={(patch) => model.updateTransaction(selected.id, patch)}
          onRemove={() => model.removeTransaction(selected.id)}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
      {confirm ? <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} /> : null}
      {toast ? (
        <p className="toast" role="status">
          {toast}
        </p>
      ) : null}
    </div>
  )
}
