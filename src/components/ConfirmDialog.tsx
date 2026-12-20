import { useDialog } from './useDialog'

export interface ConfirmRequest {
  title: string
  body: string
  confirmLabel: string
  tone?: 'danger' | 'default'
  onConfirm: () => void
}

export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const dialog = useDialog(onClose)

  return (
    <dialog ref={dialog.ref} className="sheet" onClose={dialog.onClose}>
      <form
        className="dialog-body"
        onSubmit={(event) => {
          event.preventDefault()
          request.onConfirm()
          onClose()
        }}
      >
        <h2>{request.title}</h2>
        <p>{request.body}</p>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={request.tone === 'danger' ? 'btn danger-fill' : 'btn primary'}>
            {request.confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
