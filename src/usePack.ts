import { useEffect, useMemo, useState } from 'react'
import { buildDemoCase } from './domain/demo'
import { detectFlags, summariseReadiness } from './domain/flags'
import { totalsByBucket } from './domain/ledger'
import {
  blankPack,
  createId,
  type EvidenceFile,
  type Pack,
  type PackSettings,
  type Transaction,
} from './domain/types'
import { clearStoredPack, loadStoredPack, saveStoredPack } from './storage'

export type ImportMode = 'append' | 'replace-entries' | 'replace-pack'

export type TransactionPatch = Partial<
  Pick<Transaction, 'bucket' | 'note' | 'sourceLabel' | 'evidenceIds' | 'dismissedFlags'>
>

export function usePack() {
  const [pack, setPack] = useState<Pack>(blankPack)
  const [hydrated, setHydrated] = useState(false)
  const [allowSave, setAllowSave] = useState(false)
  const [persistError, setPersistError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadStoredPack()
      .then((saved) => {
        if (cancelled) return
        if (saved) setPack(saved)
        setAllowSave(true)
        setHydrated(true)
      })
      .catch(() => {
        if (cancelled) return
        setPersistError(
          'The pack saved in this browser could not be opened. You can still build a new one and export it.',
        )
        setHydrated(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated || !allowSave) return
    const handle = window.setTimeout(() => {
      saveStoredPack(pack).catch(() => {
        setAllowSave(false)
        setPersistError('This browser could not save the pack on this device. Export a zip so you keep a copy.')
      })
    }, 250)
    return () => window.clearTimeout(handle)
  }, [pack, hydrated, allowSave])

  const flags = useMemo(
    () => detectFlags(pack.transactions, pack.evidence, pack.settings),
    [pack.transactions, pack.evidence, pack.settings],
  )
  const readiness = useMemo(() => summariseReadiness(pack.transactions, flags), [pack.transactions, flags])
  const totals = useMemo(() => totalsByBucket(pack.transactions), [pack.transactions])

  function setDetails(patch: Partial<Pick<Pack, 'title' | 'subject' | 'capacity' | 'purpose'>>) {
    setPack((current) => ({ ...current, ...patch }))
  }

  function setSettings(patch: Partial<PackSettings>) {
    setPack((current) => ({
      ...current,
      settings: {
        largeAmountPence: clamp(
          patch.largeAmountPence ?? current.settings.largeAmountPence,
          0,
          100_000_000_00,
        ),
        gapDays: clamp(patch.gapDays ?? current.settings.gapDays, 1, 3650),
      },
    }))
  }

  function updateTransaction(id: string, patch: TransactionPatch) {
    setPack((current) => ({
      ...current,
      transactions: current.transactions.map((transaction) =>
        transaction.id === id ? { ...transaction, ...patch } : transaction,
      ),
    }))
  }

  function removeTransaction(id: string) {
    setPack((current) => ({
      ...current,
      transactions: current.transactions.filter((transaction) => transaction.id !== id),
    }))
  }

  function addEvidence(items: Array<Omit<EvidenceFile, 'id'>>) {
    setPack((current) => ({
      ...current,
      evidence: [...current.evidence, ...items.map((item) => ({ ...item, id: createId('evidence') }))],
    }))
  }

  function updateEvidence(id: string, patch: Partial<Pick<EvidenceFile, 'category' | 'note'>>) {
    setPack((current) => ({
      ...current,
      evidence: current.evidence.map((file) => (file.id === id ? { ...file, ...patch } : file)),
    }))
  }

  function removeEvidence(id: string) {
    setPack((current) => ({
      ...current,
      evidence: current.evidence.filter((file) => file.id !== id),
      transactions: current.transactions.map((transaction) => ({
        ...transaction,
        evidenceIds: transaction.evidenceIds.filter((evidenceId) => evidenceId !== id),
      })),
    }))
  }

  function importTransactions(incoming: Transaction[], mode: ImportMode) {
    setPack((current) => {
      const ordered = incoming.map((transaction, index) => ({ ...transaction, order: index }))
      if (current.fictional || mode === 'replace-pack') {
        return { ...blankPack(), fictional: false, transactions: ordered }
      }
      if (mode === 'replace-entries') return { ...current, transactions: ordered }
      const start = current.transactions.reduce((max, transaction) => Math.max(max, transaction.order), -1) + 1
      return {
        ...current,
        transactions: [
          ...current.transactions,
          ...incoming.map((transaction, index) => ({ ...transaction, order: start + index })),
        ],
      }
    })
  }

  function loadDemo() {
    setAllowSave(true)
    setPack(buildDemoCase(new Date()))
  }

  function clear() {
    setAllowSave(true)
    setPack(blankPack())
    return clearStoredPack().catch(() => {
      setPersistError('This browser could not clear the saved pack.')
    })
  }

  return {
    pack,
    hydrated,
    persistError,
    flags,
    readiness,
    totals,
    setDetails,
    setSettings,
    updateTransaction,
    removeTransaction,
    addEvidence,
    updateEvidence,
    removeEvidence,
    importTransactions,
    loadDemo,
    clear,
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}
