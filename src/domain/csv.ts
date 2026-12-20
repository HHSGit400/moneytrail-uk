import { parseUkDate } from './dates'
import { parseUkAmount } from './money'
import {
  createId,
  type ColumnRole,
  type Transaction,
} from './types'

export interface CsvDocument {
  delimiter: ',' | ';' | '\t'
  rows: string[][]
  suggestedHeaderIndex: number
}

export interface CsvTable {
  headers: string[]
  rows: string[][]
}

export interface ImportResult {
  transactions: Transaction[]
  skipped: number
}

export function normHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[:*]+$/g, '')
}

export async function readCsvFile(file: File): Promise<string> {
  if (file.size > 5_000_000) {
    throw new Error('That CSV is larger than 5 MB. Export a shorter date range and try again.')
  }
  return decodeCsvBytes(new Uint8Array(await file.arrayBuffer()))
}

export function decodeCsvBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes)
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function parseCsvDocument(text: string): CsvDocument {
  const cleaned = text.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(cleaned)
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false

  const pushField = () => {
    row.push(field)
    field = ''
  }
  const pushRow = () => {
    if (row.some((cell) => cell.trim())) rows.push(row.map((cell) => cell.trim()))
    row = []
  }

  for (let index = 0; index < cleaned.length; index += 1) {
    const char = cleaned[index]
    if (inQuotes) {
      if (char === '"') {
        if (cleaned[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }
    if (char === '"') {
      inQuotes = true
      continue
    }
    if (char === delimiter) {
      pushField()
      continue
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && cleaned[index + 1] === '\n') index += 1
      pushField()
      pushRow()
      continue
    }
    field += char
  }

  if (field.length || row.length) {
    pushField()
    pushRow()
  }

  return {
    delimiter,
    rows,
    suggestedHeaderIndex: suggestHeaderIndex(rows),
  }
}

export function suggestHeaderIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 25)
  for (let index = 0; index < limit; index += 1) {
    if (looksLikeHeader(rows[index] ?? [])) return index
  }
  return 0
}

export function tableFrom(document: CsvDocument, headerIndex: number): CsvTable {
  const headers = document.rows[headerIndex] ?? []
  const width = headers.length
  const rows = document.rows
    .slice(headerIndex + 1)
    .map((row) => repairRow(row, width))
    .filter((row) => row.some((cell) => cell.trim()))
  return { headers, rows }
}

export function repairRow(cells: string[], width: number): string[] {
  const out = cells.map((cell) => cell.trim())
  if (width <= 0) return out
  while (out.length > width) {
    const index = out.findIndex(
      (cell, cellIndex) =>
        cellIndex < out.length - 1 && isAmountHead(cell) && isAmountTail(out[cellIndex + 1] ?? ''),
    )
    if (index === -1) break
    const head = out[index] ?? ''
    const tail = out[index + 1] ?? ''
    out.splice(index, 2, `${head},${tail}`)
  }
  if (out.length > width) {
    const head = out.slice(0, width - 1)
    const tail = out.slice(width - 1).join(',')
    return [...head, tail]
  }
  while (out.length < width) out.push('')
  return out
}

export function mappingIsUsable(mapping: ColumnRole[]): boolean {
  const roles = new Set(mapping)
  const hasDate = roles.has('date')
  const hasAmount = roles.has('amount') || roles.has('moneyIn') || roles.has('moneyOut')
  return hasDate && hasAmount
}

export function rowsToTransactions(
  table: CsvTable,
  mapping: ColumnRole[],
  sourceLabel: string,
  startOrder = 0,
): ImportResult {
  const transactions: Transaction[] = []
  let skipped = 0
  const source = sourceLabel.trim() || 'Imported statement'

  for (const row of table.rows) {
    const dateCell = firstValue(row, mapping, 'date')
    if (normHeader(dateCell) === 'date') {
      skipped += 1
      continue
    }
    const date = parseUkDate(dateCell)
    const amountPence = resolveAmount(row, mapping)
    if (!date || amountPence === null) {
      skipped += 1
      continue
    }
    const balanceRaw = firstValue(row, mapping, 'balance')
    const balancePence = balanceRaw ? parseUkAmount(balanceRaw) : null
    transactions.push({
      id: createId('tx'),
      order: startOrder + transactions.length,
      date,
      description: buildDescription(row, mapping).replace(/\s*\n\s*/g, ' ').trim() || 'Untitled entry',
      reference: firstValue(row, mapping, 'reference'),
      amountPence,
      balancePence,
      bucket: 'unassigned',
      note: '',
      sourceLabel: source,
      evidenceIds: [],
      dismissedFlags: [],
    })
  }

  return { transactions, skipped }
}

function detectDelimiter(text: string): ',' | ';' | '\t' {
  const lines = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 12)
  const score: Record<',' | ';' | '\t', number> = { ',': 0, ';': 0, '\t': 0 }
  for (const line of lines) {
    let inQuotes = false
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index]
      if (char === '"') {
        if (inQuotes && line[index + 1] === '"') {
          index += 1
          continue
        }
        inQuotes = !inQuotes
        continue
      }
      if (!inQuotes && (char === ',' || char === ';' || char === '\t')) score[char] += 1
    }
  }
  const ranked = ([',', ';', '\t'] as const).slice().sort((a, b) => score[b] - score[a])
  return score[ranked[0]] === 0 ? ',' : ranked[0]
}

function looksLikeHeader(cells: string[]): boolean {
  const norms = cells.map(normHeader)
  const hasDate = norms.some((cell) => cell === 'date' || cell.endsWith(' date') || cell.startsWith('date '))
  const hasAmount = norms.some(
    (cell) =>
      cell.includes('amount') ||
      cell.includes('debit') ||
      cell.includes('credit') ||
      cell === 'value' ||
      cell.includes('paid in') ||
      cell.includes('paid out') ||
      cell.includes('money in') ||
      cell.includes('money out'),
  )
  return hasDate && hasAmount
}

function compactAmount(cell: string): string {
  return cell.replace(/[\s£]/g, '')
}

function isAmountHead(cell: string): boolean {
  return /^[(]?-?\d{1,3}$/.test(compactAmount(cell))
}

function isAmountTail(cell: string): boolean {
  return /^\d{3}(?:\.\d{2})?\)?(?:cr|dr)?$/i.test(compactAmount(cell))
}

function valuesFor(row: string[], mapping: ColumnRole[], role: ColumnRole): string[] {
  const values: string[] = []
  mapping.forEach((mapped, index) => {
    if (mapped === role) {
      const value = (row[index] ?? '').trim()
      if (value) values.push(value)
    }
  })
  return values
}

function firstValue(row: string[], mapping: ColumnRole[], role: ColumnRole): string {
  return valuesFor(row, mapping, role)[0] ?? ''
}

function buildDescription(row: string[], mapping: ColumnRole[]): string {
  const type = firstValue(row, mapping, 'type')
  const payer = firstValue(row, mapping, 'payer')
  const payee = firstValue(row, mapping, 'payee')
  const counterparty = firstValue(row, mapping, 'counterparty')
  let who = ''
  if (payer && payee) who = `${payer} to ${payee}`
  else who = counterparty || payer || payee
  const description = valuesFor(row, mapping, 'description').join(' – ')
  const parts = [type, who, description].map((part) => part.trim()).filter(Boolean)
  const unique: string[] = []
  for (const part of parts) {
    if (!unique.some((existing) => existing.toLowerCase() === part.toLowerCase())) unique.push(part)
  }
  return unique.join(' – ')
}

function resolveAmount(row: string[], mapping: ColumnRole[]): number | null {
  const signedRaw = firstValue(row, mapping, 'amount')
  if (signedRaw.trim()) return parseUkAmount(signedRaw)

  const moneyIn = firstValue(row, mapping, 'moneyIn')
  const moneyOut = firstValue(row, mapping, 'moneyOut')
  if (!moneyIn.trim() && !moneyOut.trim()) return null
  const credit = moneyIn.trim() ? parseUkAmount(moneyIn) : 0
  const debit = moneyOut.trim() ? parseUkAmount(moneyOut) : 0
  if (credit === null || debit === null) return null
  return Math.abs(credit) - Math.abs(debit)
}
