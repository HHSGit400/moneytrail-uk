import { describe, expect, it } from 'vitest'
import { totalsByBucket } from './ledger'
import type { Transaction } from './types'

function tx(partial: Partial<Transaction> & Pick<Transaction, 'bucket' | 'amountPence'>): Transaction {
  return {
    id: partial.bucket + String(partial.amountPence),
    order: 0,
    date: '2024-04-03',
    description: 'Entry',
    reference: '',
    balancePence: null,
    note: '',
    sourceLabel: 'Test',
    evidenceIds: [],
    dismissedFlags: [],
    ...partial,
  }
}

describe('totalsByBucket', () => {
  it('keeps every fund bucket, including empty ones', () => {
    const totals = totalsByBucket([
      tx({ bucket: 'personal', amountPence: 10_000 }),
      tx({ bucket: 'personal', amountPence: -4_000 }),
      tx({ bucket: 'company', amountPence: 25_000 }),
      tx({ bucket: 'loan', amountPence: -2_500 }),
      tx({ bucket: 'internal', amountPence: 500 }),
      tx({ bucket: 'internal', amountPence: -500 }),
      tx({ bucket: 'unassigned', amountPence: 900 }),
    ])
    expect(totals.map((total) => total.bucket)).toEqual([
      'personal',
      'company',
      'loan',
      'internal',
      'unassigned',
    ])
    const personal = totals.find((total) => total.bucket === 'personal')
    expect(personal).toMatchObject({ inPence: 10_000, outPence: 4_000, netPence: 6_000, count: 2 })
    expect(totals.find((total) => total.bucket === 'internal')).toMatchObject({
      inPence: 500,
      outPence: 500,
      netPence: 0,
      count: 2,
    })
    expect(totals.find((total) => total.bucket === 'company')?.netPence).toBe(25_000)
  })
})
