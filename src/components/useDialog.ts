import { useEffect, useRef } from 'react'

/**
 * Opens a native dialog on mount.
 * The effect must not call dialog.close() on cleanup. Chrome fires that
 * close event after the cleanup returns, so React StrictMode's extra
 * effect pass treats it as the user dismissing the dialog it just reopened.
 */
export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return { ref, onClose }
}
