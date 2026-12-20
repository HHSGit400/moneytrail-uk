export const FUND_BUCKETS = [
  { id: 'personal', label: 'Personal funds' },
  { id: 'company', label: 'Company / agent funds' },
  { id: 'loan', label: 'Loan' },
  { id: 'internal', label: 'Internal transfer' },
  { id: 'unassigned', label: 'Unassigned' },
] as const

export type FundBucket = (typeof FUND_BUCKETS)[number]['id']

export const EVIDENCE_CATEGORIES = [
  { id: '01-bank-statements', label: 'Bank statements' },
  { id: '02-invoices', label: 'Invoices' },
  { id: '03-loans', label: 'Loans' },
  { id: '04-correspondence', label: 'Correspondence' },
  { id: '05-other', label: 'Other' },
] as const

export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number]['id']

export type FlagKind =
  | 'large-unexplained'
  | 'unassigned'
  | 'statement-gap'
  | 'unexplained-transfer'

export const FLAG_LABELS: Record<FlagKind, string> = {
  'large-unexplained': 'Large movement, no evidence',
  unassigned: 'Unassigned',
  'statement-gap': 'Statement gap',
  'unexplained-transfer': 'Unexplained transfer',
}

export type ColumnRole =
  | 'date'
  | 'description'
  | 'counterparty'
  | 'payer'
  | 'payee'
  | 'type'
  | 'amount'
  | 'moneyIn'
  | 'moneyOut'
  | 'balance'
  | 'reference'
  | 'skip'

export interface Transaction {
  id: string
  order: number
  date: string
  description: string
  reference: string
  amountPence: number
  balancePence: number | null
  bucket: FundBucket
  note: string
  sourceLabel: string
  evidenceIds: string[]
  dismissedFlags: FlagKind[]
}

export interface EvidenceFile {
  id: string
  category: EvidenceCategory
  filename: string
  mimeType: string
  note: string
  data: Uint8Array
}

export interface PackSettings {
  largeAmountPence: number
  gapDays: number
}

export interface Pack {
  title: string
  subject: string
  capacity: string
  purpose: string
  fictional: boolean
  settings: PackSettings
  transactions: Transaction[]
  evidence: EvidenceFile[]
}

export interface Flag {
  id: string
  kind: FlagKind
  transactionId: string
  message: string
  resolved: boolean
}

export function bucketLabel(id: FundBucket): string {
  return FUND_BUCKETS.find((bucket) => bucket.id === id)?.label ?? id
}

export function categoryLabel(id: EvidenceCategory): string {
  return EVIDENCE_CATEGORIES.find((category) => category.id === id)?.label ?? id
}

export function blankPack(): Pack {
  return {
    title: 'Source-of-funds pack',
    subject: '',
    capacity: '',
    purpose: '',
    fictional: false,
    settings: {
      largeAmountPence: 100_000,
      gapDays: 31,
    },
    transactions: [],
    evidence: [],
  }
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}
