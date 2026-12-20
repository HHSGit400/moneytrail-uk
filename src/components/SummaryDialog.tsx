import { useRef } from 'react'
import { useDialog } from './useDialog'

export function SummaryDialog({
  html,
  printOnOpen,
  onClose,
}: {
  html: string
  printOnOpen: boolean
  onClose: () => void
}) {
  const dialog = useDialog(onClose)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const printed = useRef(false)

  return (
    <dialog ref={dialog.ref} className="sheet wide" onClose={dialog.onClose}>
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            <h2>Pack summary</h2>
            <p className="quiet">This is the cover page included in the zip.</p>
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn primary"
              data-testid="print-summary"
              onClick={() => {
                frameRef.current?.contentWindow?.focus()
                frameRef.current?.contentWindow?.print()
              }}
            >
              Print / Save PDF Summary
            </button>
          </div>
        </div>
        <iframe
          ref={frameRef}
          title="Pack summary"
          className="summary-frame"
          srcDoc={html}
          onLoad={() => {
            if (!printOnOpen || printed.current) return
            printed.current = true
            frameRef.current?.contentWindow?.focus()
            frameRef.current?.contentWindow?.print()
          }}
        />
        <p className="quiet export-note">
          Want guided templates, cover letters and step-by-step UK bank-closure or account-freeze help
          without self-hosting? See the £39 DIY packs at{' '}
          <a href="https://money4u247.co.uk" target="_blank" rel="noreferrer">
            money4u247.co.uk
          </a>
          .
        </p>
      </div>
    </dialog>
  )
}
