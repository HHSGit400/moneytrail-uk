import { parseCsvDocument, rowsToTransactions, tableFrom } from './csv'
import { isoDaysBefore, isoToDmy, toIsoDate } from './dates'
import { formatGBP, penceToDecimal } from './money'
import { mappingForPreset } from './presets'
import { buildSimplePdf } from './pdf'
import {
  blankPack,
  createId,
  type EvidenceFile,
  type FundBucket,
  type Pack,
  type Transaction,
} from './types'

const STARLING_SOURCE = 'Starling personal (fictional)'
const LLOYDS_SOURCE = 'Lloyds business (fictional)'

interface Overlay {
  bucket: FundBucket
  note?: string
  evidenceKey?: 'statement' | 'invoice' | 'loan'
}

interface StarlingRow extends Overlay {
  daysAgo: number
  party: string
  reference: string
  type: string
  amountPence: number
  quoted?: boolean
}

interface LloydsRow extends Overlay {
  daysAgo: number
  type: string
  description: string
  debitPence: number
  creditPence: number
}

export function buildDemoCase(today = new Date()): Pack {
  const anchor = toIsoDate(today)
  const starlingRows: StarlingRow[] = [
    {
      daysAgo: 110,
      party: 'Northwind Studios',
      reference: 'DEMO-SAL',
      type: 'Faster Payment',
      amountPence: 240_000,
      quoted: true,
      bucket: 'personal',
      note: 'Fictional salary from Northwind Studios.',
      evidenceKey: 'statement',
    },
    {
      daysAgo: 107,
      party: 'Corner Market',
      reference: 'DEMO-CARD',
      type: 'Card Payment',
      amountPence: -1840,
      bucket: 'personal',
    },
    {
      daysAgo: 100,
      party: 'Savings pot',
      reference: 'DEMO-SAV1',
      type: 'Transfer',
      amountPence: -50_000,
      bucket: 'internal',
      note: 'Fictional move to savings.',
    },
    {
      daysAgo: 45,
      party: 'P. Example',
      reference: 'DEMO-FP',
      type: 'Faster Payment',
      amountPence: 250_000,
      bucket: 'unassigned',
    },
    {
      daysAgo: 22,
      party: 'Oakbridge Widgets Ltd',
      reference: 'DEMO-CAP',
      type: 'Transfer',
      amountPence: -150_000,
      bucket: 'personal',
      note: 'Fictional capital introduced to the company.',
    },
    {
      daysAgo: 16,
      party: 'Borough Council',
      reference: 'DEMO-CT',
      type: 'Direct Debit',
      amountPence: -16_420,
      bucket: 'personal',
      note: 'Fictional household bill.',
    },
    {
      daysAgo: 8,
      party: 'Savings pot',
      reference: 'DEMO-SAV2',
      type: 'Transfer',
      amountPence: 50_000,
      bucket: 'internal',
      note: 'Fictional savings returned to the current account.',
    },
  ]
  const lloydsRows: LloydsRow[] = [
    {
      daysAgo: 96,
      type: 'FPI',
      description: 'Harbour and Co invoice 1042',
      debitPence: 0,
      creditPence: 360_000,
      bucket: 'company',
      note: 'Fictional customer receipt.',
      evidenceKey: 'invoice',
    },
    {
      daysAgo: 94,
      type: 'FPI',
      description: 'Director loan from Alex Example',
      debitPence: 0,
      creditPence: 500_000,
      bucket: 'loan',
      note: "Fictional director's loan paid in.",
      evidenceKey: 'loan',
    },
    {
      daysAgo: 88,
      type: 'BP',
      description: 'Fictional Timber Ltd',
      debitPence: 80_000,
      creditPence: 0,
      bucket: 'company',
      note: 'Fictional stock purchase.',
    },
    {
      daysAgo: 28,
      type: 'FPI',
      description: 'Agency commission',
      debitPence: 0,
      creditPence: 120_000,
      bucket: 'company',
    },
    {
      daysAgo: 22,
      type: 'FPI',
      description: 'Capital introduced by Alex Example',
      debitPence: 0,
      creditPence: 150_000,
      bucket: 'company',
      note: 'Fictional capital introduced, matching the personal account transfer.',
    },
    {
      daysAgo: 14,
      type: 'SO',
      description: 'Loan repayment to Alex Example',
      debitPence: 25_000,
      creditPence: 0,
      bucket: 'loan',
      note: "Fictional part repayment of the director's loan.",
    },
    {
      daysAgo: 3,
      type: 'CR',
      description: 'Unlabelled cash receipt',
      debitPence: 0,
      creditPence: 4_000,
      bucket: 'unassigned',
    },
  ]

  const evidence = buildEvidence()
  const evidenceIds = new Map(evidence.map((file) => [file.key, file.file.id]))
  const starling = parseStarling(anchor, starlingRows).map((transaction, index) =>
    applyOverlay(transaction, starlingRows[index], evidenceIds),
  )
  const lloyds = parseLloyds(anchor, lloydsRows).map((transaction, index) =>
    applyOverlay(transaction, lloydsRows[index], evidenceIds),
  )

  const pack = blankPack()
  pack.title = 'Oakbridge Widgets Ltd – fictional demo data'
  pack.subject = 'Oakbridge Widgets Ltd'
  pack.capacity = 'Director (fictional)'
  pack.purpose = 'Fictional bank compliance review'
  pack.fictional = true
  pack.transactions = [...starling, ...lloyds]
  pack.evidence = evidence.map((item) => item.file)
  return pack
}

function applyOverlay(
  transaction: Transaction,
  overlay: Overlay | undefined,
  evidenceIds: Map<string, string>,
): Transaction {
  if (!overlay) return transaction
  const evidenceId = overlay.evidenceKey ? evidenceIds.get(overlay.evidenceKey) : undefined
  return {
    ...transaction,
    bucket: overlay.bucket,
    note: overlay.note ?? '',
    evidenceIds: evidenceId ? [evidenceId] : [],
  }
}

function parseStarling(anchor: string, rows: StarlingRow[]): Transaction[] {
  let balance = 150_000
  const lines = ['Date,Counter Party,Reference,Type,Amount (GBP),Balance (GBP)']
  for (const row of rows) {
    balance += row.amountPence
    const amount = row.quoted ? formatGBP(row.amountPence) : penceToDecimal(row.amountPence)
    lines.push(
      [
        isoToDmy(isoDaysBefore(anchor, row.daysAgo)),
        row.party,
        row.reference,
        row.type,
        csvField(amount),
        penceToDecimal(balance),
      ].join(','),
    )
  }
  return parseWithPreset(lines.join('\n'), 'starling', STARLING_SOURCE, rows.length)
}

function parseLloyds(anchor: string, rows: LloydsRow[]): Transaction[] {
  let balance = 0
  const lines = [
    'Transaction Date,Transaction Type,Sort Code,Account Number,Transaction Description,Debit Amount,Credit Amount,Balance',
  ]
  for (const row of rows) {
    balance += row.creditPence - row.debitPence
    lines.push(
      [
        isoToDmy(isoDaysBefore(anchor, row.daysAgo)),
        row.type,
        '00-00-00',
        '00000000',
        csvField(row.description),
        row.debitPence ? penceToDecimal(row.debitPence) : '',
        row.creditPence ? penceToDecimal(row.creditPence) : '',
        penceToDecimal(balance),
      ].join(','),
    )
  }
  return parseWithPreset(lines.join('\n'), 'lloyds', LLOYDS_SOURCE, rows.length)
}

function parseWithPreset(csv: string, presetId: string, source: string, expected: number): Transaction[] {
  const document = parseCsvDocument(csv)
  const table = tableFrom(document, document.suggestedHeaderIndex)
  const mapping = mappingForPreset(presetId, table.headers)
  const result = rowsToTransactions(table, mapping, source, presetId === 'lloyds' ? 100 : 0)
  if (result.transactions.length !== expected) {
    throw new Error(
      `Fictional ${source} CSV parsed ${result.transactions.length} rows, expected ${expected}.`,
    )
  }
  return result.transactions
}

function csvField(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function buildEvidence(): { key: string; file: EvidenceFile }[] {
  return [
    {
      key: 'statement',
      file: file(
        '01-bank-statements',
        'fictional-starling-statement.pdf',
        'application/pdf',
        'Fictional sample statement. Not a real document.',
        buildSimplePdf([
          'FICTIONAL SAMPLE – NOT A REAL STATEMENT',
          'MoneyTrail UK demonstration file',
          'Account: Starling personal (fictional)',
          'Account holder: Alex Example',
          'This PDF was generated in the browser to show an evidence file.',
          'Oakbridge Widgets Ltd is not a real company.',
          'Do not send this file to a bank.',
        ]),
      ),
    },
    {
      key: 'invoice',
      file: file(
        '02-invoices',
        'fictional-harbour-invoice.html',
        'text/html',
        'Fictional sample invoice. Not a real document.',
        text(
          fictionalHtml('Invoice 1042 – Harbour and Co', [
            'From: Harbour and Co (fictional customer)',
            'To: Oakbridge Widgets Ltd (fictional company)',
            'Description: Fictional supply of widgets',
            'Amount: £3,600.00',
            'Status: Marked paid in this demonstration only.',
          ]),
        ),
      ),
    },
    {
      key: 'loan',
      file: file(
        '03-loans',
        'fictional-director-loan.html',
        'text/html',
        'Fictional sample loan note. Not a real document.',
        text(
          fictionalHtml("Director's loan note", [
            'Lender: Alex Example (fictional director)',
            'Borrower: Oakbridge Widgets Ltd (fictional company)',
            'Amount lent: £5,000.00',
            'This note exists only so the loan bucket has a linked document.',
          ]),
        ),
      ),
    },
    {
      key: 'letter',
      file: file(
        '04-correspondence',
        'fictional-bank-query.txt',
        'text/plain',
        'Fictional sample letter. Not a real document.',
        text(
          [
            'FICTIONAL SAMPLE – NOT A REAL DOCUMENT',
            '',
            'From: Alex Example (fictional director)',
            'To: Example Bank compliance team',
            'Subject: Fictional source-of-funds reply',
            '',
            'This letter is made up so MoneyTrail UK can show a correspondence file.',
            'Oakbridge Widgets Ltd is not a real company. Do not send this letter.',
          ].join('\n'),
        ),
      ),
    },
    {
      key: 'note',
      file: file(
        '05-other',
        'fictional-note.html',
        'text/html',
        'Fictional sample note. Not a real document.',
        text(
          fictionalHtml('Note on the savings pot', [
            'The savings movements in the fictional Starling account are internal transfers.',
            'They are labelled so the pack can show that bucket separately from salary and the company receipts.',
          ]),
        ),
      ),
    },
  ]
}

function file(
  category: EvidenceFile['category'],
  filename: string,
  mimeType: string,
  note: string,
  data: Uint8Array,
): EvidenceFile {
  return { id: createId('evidence'), category, filename, mimeType, note, data }
}

function text(value: string): Uint8Array {
  return new TextEncoder().encode(value)
}

function fictionalHtml(title: string, paragraphs: string[]): string {
  const body = paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n')
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: "Segoe UI", sans-serif; margin: 40px; color: #14171f; line-height: 1.5; }
  .banner { background: #fff4e8; border: 1px solid #e7c8a1; padding: 12px 14px; border-radius: 10px; font-weight: 700; }
</style>
</head>
<body>
<p class="banner">FICTIONAL SAMPLE – NOT A REAL DOCUMENT</p>
<h1>${escapeHtml(title)}</h1>
${body}
<p>Generated by MoneyTrail UK for the fictional Oakbridge Widgets Ltd demonstration. Do not send this file to a bank, broker, conveyancer, or accountant.</p>
</body>
</html>`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
