import { daysBetween, formatUkDate } from './dates'
import { compareTransactions } from './ledger'
import { formatGBP } from './money'
import {
  FLAG_LABELS,
  type EvidenceFile,
  type Flag,
  type FlagKind,
  type PackSettings,
  type Transaction,
} from './types'

const TRANSFER_RE =
  /\b(transfers?|transferred|faster payments?|fps|chaps|bacs|trf|standing orders?)\b/i

export function isTransferLike(text: string): boolean {
  return TRANSFER_RE.test(text)
}

export interface Readiness {
  open: Flag[]
  resolved: Flag[]
  clearTransactions: number
  percent: number
}

export function detectFlags(
  transactions: Transaction[],
  evidence: EvidenceFile[],
  settings: PackSettings,
): Flag[] {
  const evidenceIds = new Set(evidence.map((file) => file.id))
  const sorted = [...transactions].sort(compareTransactions)
  const flags: Flag[] = []
  const previousBySource = new Map<string, Transaction>()

  for (const transaction of sorted) {
    const source = transaction.sourceLabel.trim() || 'This source'
    const previous = previousBySource.get(source)
    if (previous) {
      const gap = daysBetween(previous.date, transaction.date)
      if (gap > settings.gapDays) {
        flags.push(
          makeFlag(
            transaction,
            'statement-gap',
            `Gap of ${gap} days in ${source} between ${formatUkDate(previous.date)} and ${formatUkDate(transaction.date)}.`,
          ),
        )
      }
    }
    previousBySource.set(source, transaction)

    const linked = transaction.evidenceIds.some((id) => evidenceIds.has(id))
    const transfer = isTransferLike(`${transaction.description} ${transaction.reference}`)
    const absolute = Math.abs(transaction.amountPence)

    if (!linked && absolute >= settings.largeAmountPence && (transaction.amountPence > 0 || transfer)) {
      const kindWord = transaction.amountPence > 0 ? 'Credit or deposit' : 'Transfer'
      flags.push(
        makeFlag(
          transaction,
          'large-unexplained',
          `${kindWord} of ${formatGBP(absolute)} with no linked evidence.`,
        ),
      )
    }

    if (transaction.bucket === 'unassigned') {
      flags.push(
        makeFlag(transaction, 'unassigned', 'This entry is not separated into a fund bucket yet.'),
      )
    }

    if (transfer && !transaction.note.trim() && !linked) {
      flags.push(
        makeFlag(
          transaction,
          'unexplained-transfer',
          'Transfer-like entry with no note and no linked evidence.',
        ),
      )
    }
  }

  return flags
}

export function summariseReadiness(transactions: Transaction[], flags: Flag[]): Readiness {
  const open = flags.filter((flag) => !flag.resolved)
  const resolved = flags.filter((flag) => flag.resolved)
  const openIds = new Set(open.map((flag) => flag.transactionId))
  const clearTransactions = transactions.filter((transaction) => !openIds.has(transaction.id)).length
  const percent =
    transactions.length === 0 ? 0 : Math.round((clearTransactions / transactions.length) * 100)
  return { open, resolved, clearTransactions, percent }
}

export function flagLabel(kind: FlagKind): string {
  return FLAG_LABELS[kind]
}

function makeFlag(transaction: Transaction, kind: FlagKind, message: string): Flag {
  return {
    id: `${kind}:${transaction.id}`,
    kind,
    transactionId: transaction.id,
    message,
    resolved: transaction.dismissedFlags.includes(kind),
  }
}
