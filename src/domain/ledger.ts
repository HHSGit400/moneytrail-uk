import { FUND_BUCKETS, type FundBucket, type Transaction } from './types'

export interface BucketTotal {
  bucket: FundBucket
  inPence: number
  outPence: number
  netPence: number
  count: number
}

export function compareTransactions(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  return a.order - b.order
}

export function totalsByBucket(transactions: Transaction[]): BucketTotal[] {
  const totals = new Map<FundBucket, BucketTotal>()
  for (const bucket of FUND_BUCKETS) {
    totals.set(bucket.id, { bucket: bucket.id, inPence: 0, outPence: 0, netPence: 0, count: 0 })
  }
  for (const transaction of transactions) {
    const row = totals.get(transaction.bucket)
    if (!row) continue
    row.count += 1
    row.netPence += transaction.amountPence
    if (transaction.amountPence >= 0) row.inPence += transaction.amountPence
    else row.outPence += Math.abs(transaction.amountPence)
  }
  return FUND_BUCKETS.map((bucket) => totals.get(bucket.id)!)
}
