import { describe, expect, it } from 'vitest'
import { detectFlags, summariseReadiness } from './flags'
import type { EvidenceFile, PackSettings, Transaction } from './types'

const settings: PackSettings = { largeAmountPence: 100_000, gapDays: 31 }

function tx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'amountPence'>): Transaction {
  return {
    order: 0,
    description: 'Entry',
    reference: '',
    balancePence: null,
    bucket: 'personal',
    note: '',
    sourceLabel: 'Test account',
    evidenceIds: [],
    dismissedFlags: [],
    ...partial,
  }
}

function evidence(id: string): EvidenceFile {
  return {
    id,
    category: '05-other',
    filename: 'note.txt',
    mimeType: 'text/plain',
    note: '',
    data: new Uint8Array(),
  }
}

describe('detectFlags', () => {
  it('flags large credits and transfers with no evidence, including the threshold boundary', () => {
    const flags = detectFlags(
      [
        tx({ id: 'exact', date: '2024-04-01', amountPence: 100_000, description: 'Customer receipt' }),
        tx({ id: 'under', date: '2024-04-02', amountPence: 99_999, description: 'Small receipt' }),
        tx({
          id: 'noted',
          date: '2024-04-03',
          amountPence: 150_000,
          description: 'Invoice',
          note: 'Explained, but still no file',
        }),
        tx({
          id: 'filed',
          date: '2024-04-04',
          amountPence: 150_000,
          description: 'Invoice',
          evidenceIds: ['file'],
        }),
      ],
      [evidence('file')],
      settings,
    )
    const open = flags.filter((flag) => !flag.resolved && flag.kind === 'large-unexplained')
    expect(open.map((flag) => flag.transactionId).sort()).toEqual(['exact', 'noted'])
  })

  it('flags transfer-like entries that have neither a note nor evidence', () => {
    const flags = detectFlags(
      [
        tx({ id: 'bare', date: '2024-05-01', amountPence: -50_000, description: 'Faster payment to savings' }),
        tx({
          id: 'noted',
          date: '2024-05-02',
          amountPence: -50_000,
          description: 'Transfer to savings',
          note: 'Move to savings',
        }),
        tx({
          id: 'filed',
          date: '2024-05-03',
          amountPence: -50_000,
          description: 'CHAPS transfer',
          evidenceIds: ['file'],
        }),
        tx({
          id: 'large',
          date: '2024-05-04',
          amountPence: -150_000,
          description: 'BACS transfer',
        }),
        tx({ id: 'card', date: '2024-05-05', amountPence: -20_000, description: 'Card payment at the market' }),
      ],
      [evidence('file')],
      settings,
    )
    const unexplained = flags.filter((flag) => flag.kind === 'unexplained-transfer').map((flag) => flag.transactionId)
    expect(unexplained.sort()).toEqual(['bare', 'large'])
    const large = flags.filter((flag) => flag.kind === 'large-unexplained').map((flag) => flag.transactionId)
    expect(large).toEqual(['large'])
  })

  it('flags unassigned entries and counts a dismissal as resolved', () => {
    const flags = detectFlags(
      [
        tx({ id: 'open', date: '2024-06-01', amountPence: 4000, bucket: 'unassigned' }),
        tx({
          id: 'accepted',
          date: '2024-06-02',
          amountPence: 4000,
          bucket: 'unassigned',
          dismissedFlags: ['unassigned'],
        }),
        tx({ id: 'personal', date: '2024-06-03', amountPence: 4000, bucket: 'personal' }),
      ],
      [],
      settings,
    )
    const readiness = summariseReadiness(
      [
        tx({ id: 'open', date: '2024-06-01', amountPence: 4000, bucket: 'unassigned' }),
        tx({
          id: 'accepted',
          date: '2024-06-02',
          amountPence: 4000,
          bucket: 'unassigned',
          dismissedFlags: ['unassigned'],
        }),
        tx({ id: 'personal', date: '2024-06-03', amountPence: 4000, bucket: 'personal' }),
      ],
      flags,
    )
    expect(readiness.open.map((flag) => flag.transactionId)).toEqual(['open'])
    expect(readiness.resolved.map((flag) => flag.transactionId)).toEqual(['accepted'])
    expect(readiness.clearTransactions).toBe(2)
    expect(readiness.percent).toBe(67)
  })

  it('measures statement gaps inside each source account', () => {
    const flags = detectFlags(
      [
        tx({ id: 'a1', date: '2024-01-01', amountPence: -100, sourceLabel: 'Account A' }),
        tx({ id: 'b1', date: '2024-01-20', amountPence: -100, sourceLabel: 'Account B' }),
        tx({ id: 'b2', date: '2024-02-10', amountPence: -100, sourceLabel: 'Account B' }),
        tx({ id: 'a2', date: '2024-03-15', amountPence: -100, sourceLabel: 'Account A' }),
        tx({ id: 'edge', date: '2024-02-01', amountPence: -100, sourceLabel: 'Account C', order: 2 }),
        tx({ id: 'c1', date: '2024-01-01', amountPence: -100, sourceLabel: 'Account C', order: 1 }),
      ],
      [],
      settings,
    )
    const gaps = flags.filter((flag) => flag.kind === 'statement-gap')
    expect(gaps.map((flag) => flag.transactionId)).toEqual(['a2'])
    expect(gaps[0]?.message).toContain('Account A')
    expect(gaps[0]?.message).toContain('74 days')
  })

  it('does not flag a gap of exactly the threshold', () => {
    const flags = detectFlags(
      [
        tx({ id: 'start', date: '2024-01-01', amountPence: -100 }),
        tx({ id: 'month', date: '2024-02-01', amountPence: -100 }),
        tx({ id: 'over', date: '2024-03-05', amountPence: -100 }),
      ],
      [],
      settings,
    )
    expect(flags.filter((flag) => flag.kind === 'statement-gap').map((flag) => flag.transactionId)).toEqual(['over'])
  })
})
