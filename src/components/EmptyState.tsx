interface EmptyStateProps {
  onImport: () => void
  onDemo: () => void
  onDrop: (file: File) => void
  error: string | null
}

export function EmptyState({ onImport, onDemo, onDrop, error }: EmptyStateProps) {
  return (
    <section className="hero">
      <div className="hero-copy">
        <p className="kicker">UK source-of-funds packs</p>
        <h1>Turn a bank export into a pack a reviewer can follow.</h1>
        <p className="lede">
          MoneyTrail UK lines up the money, separates personal funds from company funds, loans, and
          internal transfers, and shows what still needs evidence.
        </p>
        <div className="hero-actions">
          <button type="button" className="btn primary" onClick={onImport} data-testid="import-csv">
            Import a bank CSV
          </button>
          <button type="button" className="btn" onClick={onDemo} data-testid="load-demo">
            Load fictional example
          </button>
        </div>
        <p className="example-name">Oakbridge Widgets Ltd – fictional demo data</p>
        {error ? <p className="form-error">{error}</p> : null}
        <label
          className="drop hero-drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = event.dataTransfer.files[0]
            if (file) onDrop(file)
          }}
        >
          <input
            aria-label="Import a bank CSV"
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onDrop(file)
              event.target.value = ''
            }}
          />
          <span>Or drop a CSV here</span>
        </label>
      </div>
      <ol className="steps">
        <li>
          <span>1</span>
          Import a UK bank or broker CSV
        </li>
        <li>
          <span>2</span>
          Separate personal, company, loan, and internal funds
        </li>
        <li>
          <span>3</span>
          Attach evidence and clear the flags
        </li>
        <li>
          <span>4</span>
          Export a zip and a print-ready summary
        </li>
      </ol>
    </section>
  )
}
