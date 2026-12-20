import { normHeader } from './csv'
import type { ColumnRole } from './types'

export interface BankPreset {
  id: string
  label: string
  signature: string[]
  columns: Partial<Record<ColumnRole, string[]>>
}

const ROLE_ORDER: ColumnRole[] = [
  'date',
  'amount',
  'moneyIn',
  'moneyOut',
  'balance',
  'description',
  'counterparty',
  'payer',
  'payee',
  'reference',
  'type',
]

export const PRESETS: BankPreset[] = [
  {
    id: 'starling',
    label: 'Starling',
    signature: ['counter party', 'amount (gbp)'],
    columns: {
      date: ['date'],
      counterparty: ['counter party'],
      reference: ['reference'],
      type: ['type'],
      amount: ['amount (gbp)', 'amount'],
      balance: ['balance (gbp)', 'balance'],
    },
  },
  {
    id: 'monzo',
    label: 'Monzo',
    signature: ['local amount'],
    columns: {
      date: ['date'],
      type: ['type'],
      counterparty: ['name'],
      description: ['description'],
      amount: ['amount'],
      reference: ['transaction id'],
      balance: ['balance'],
    },
  },
  {
    id: 'barclays',
    label: 'Barclays',
    signature: ['subcategory', 'memo'],
    columns: {
      date: ['date'],
      description: ['memo', 'description'],
      amount: ['amount'],
      moneyIn: ['money in'],
      moneyOut: ['money out'],
      balance: ['balance'],
      reference: ['number'],
      type: ['subcategory'],
    },
  },
  {
    id: 'lloyds',
    label: 'Lloyds',
    signature: ['debit amount', 'credit amount'],
    columns: {
      date: ['transaction date', 'date'],
      type: ['transaction type', 'type'],
      description: ['transaction description', 'description'],
      moneyOut: ['debit amount'],
      moneyIn: ['credit amount'],
      balance: ['balance'],
    },
  },
  {
    id: 'natwest',
    label: 'NatWest',
    signature: ['value', 'account name'],
    columns: {
      date: ['date'],
      type: ['type'],
      description: ['description'],
      amount: ['value'],
      balance: ['balance'],
    },
  },
  {
    id: 'hsbc',
    label: 'HSBC',
    signature: ['paid out', 'paid in'],
    columns: {
      date: ['date'],
      type: ['type'],
      description: ['description'],
      moneyOut: ['paid out'],
      moneyIn: ['paid in'],
      balance: ['balance'],
    },
  },
  {
    id: 'revolut',
    label: 'Revolut',
    signature: ['completed date', 'started date'],
    columns: {
      date: ['completed date', 'started date', 'date'],
      type: ['type'],
      description: ['description'],
      amount: ['amount'],
      balance: ['balance'],
    },
  },
  {
    id: 'wise',
    label: 'Wise',
    signature: ['payment reference', 'running balance'],
    columns: {
      date: ['date'],
      amount: ['amount'],
      description: ['description'],
      reference: ['payment reference'],
      balance: ['running balance', 'balance'],
      payer: ['payer name'],
      payee: ['payee name'],
    },
  },
]

const GLOBAL_SYNONYMS: Partial<Record<ColumnRole, string[]>> = {
  date: ['completed date', 'transaction date', 'booking date', 'posted date', 'date', 'posted', 'started date'],
  description: ['transaction description', 'description', 'narrative', 'details', 'memo'],
  counterparty: ['counter party', 'counterparty', 'name'],
  payer: ['payer name'],
  payee: ['payee name'],
  amount: ['amount (gbp)', 'amount gbp', 'transaction amount', 'value', 'amount'],
  moneyIn: ['paid in', 'money in', 'credit amount', 'credit'],
  moneyOut: ['paid out', 'money out', 'debit amount', 'debit'],
  balance: ['balance (gbp)', 'running balance', 'running bal', 'balance'],
  reference: ['payment reference', 'reference', 'transaction id'],
  type: ['transaction type', 'type'],
}

export function mapHeaders(
  headers: string[],
  synonyms: Partial<Record<ColumnRole, string[]>>,
): ColumnRole[] {
  const mapping: ColumnRole[] = headers.map(() => 'skip')
  const used = new Set<number>()
  const norms = headers.map(normHeader)
  for (const role of ROLE_ORDER) {
    for (const synonym of synonyms[role] ?? []) {
      const index = norms.findIndex((header, headerIndex) => header === synonym && !used.has(headerIndex))
      if (index >= 0) {
        mapping[index] = role
        used.add(index)
        break
      }
    }
  }
  return mapping
}

export function autoMapping(headers: string[]): ColumnRole[] {
  return mapHeaders(headers, GLOBAL_SYNONYMS)
}

export function detectPreset(headers: string[]): string | null {
  const norms = new Set(headers.map(normHeader))
  const matches = PRESETS.filter((preset) => preset.signature.every((header) => norms.has(header)))
  if (!matches.length) return null
  matches.sort((a, b) => {
    const byLength = b.signature.length - a.signature.length
    if (byLength) return byLength
    return PRESETS.indexOf(a) - PRESETS.indexOf(b)
  })
  return matches[0]?.id ?? null
}

export function mappingForPreset(presetId: string, headers: string[]): ColumnRole[] {
  if (presetId === 'generic') return autoMapping(headers)
  const preset = PRESETS.find((item) => item.id === presetId)
  if (!preset) return autoMapping(headers)
  return mapHeaders(headers, preset.columns)
}

export function initialMapping(headers: string[]): { presetId: string; mapping: ColumnRole[] } {
  const presetId = detectPreset(headers) ?? 'generic'
  return { presetId, mapping: mappingForPreset(presetId, headers) }
}
