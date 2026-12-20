import { formatPeriod, formatUkDate } from './dates'
import { planEvidenceExports } from './evidencePlan'
import { detectFlags, summariseReadiness, type Readiness } from './flags'
import { csvText } from './filenames'
import { totalsByBucket, compareTransactions, type BucketTotal } from './ledger'
import { formatGBP, formatSignedGBP, penceToDecimal } from './money'
import {
  EVIDENCE_CATEGORIES,
  FLAG_LABELS,
  bucketLabel,
  type EvidenceCategory,
  type Flag,
  type Pack,
  type Transaction,
} from './types'

export const MONEY4U_LINE =
  'Want guided templates, cover letters and step-by-step UK bank-closure or account-freeze help without self-hosting? See the £39 DIY packs at [money4u247.co.uk](https://money4u247.co.uk).'

interface PlannedRow {
  id: string
  category: EvidenceCategory
  exportName: string
  path: string
  note: string
  filename: string
  linked: number
}

export interface CoverModel {
  pack: Pack
  preparedLabel: string
  periodLabel: string
  sources: string[]
  totals: BucketTotal[]
  flags: Flag[]
  readiness: Readiness
  highlights: Transaction[]
  sorted: Transaction[]
  evidenceByCategory: { id: EvidenceCategory; label: string; files: PlannedRow[] }[]
  byId: Map<string, PlannedRow>
}

export function buildCoverModel(pack: Pack, preparedOn = new Date()): CoverModel {
  const plan = planEvidenceExports(pack.evidence)
  const byId = new Map<string, PlannedRow>()
  for (const file of pack.evidence) {
    const planned = plan.get(file.id)
    if (!planned) continue
    const linked = pack.transactions.filter((transaction) =>
      transaction.evidenceIds.includes(file.id),
    ).length
    byId.set(file.id, {
      id: file.id,
      category: planned.category,
      exportName: planned.exportName,
      path: planned.path,
      note: file.note,
      filename: file.filename,
      linked,
    })
  }

  const flags = detectFlags(pack.transactions, pack.evidence, pack.settings)
  const readiness = summariseReadiness(pack.transactions, flags)
  const sorted = [...pack.transactions].sort(compareTransactions)
  const flagged = new Set(flags.map((flag) => flag.transactionId))
  const highlights = sorted
    .filter(
      (transaction) =>
        transaction.bucket === 'loan' ||
        Math.abs(transaction.amountPence) >= pack.settings.largeAmountPence ||
        flagged.has(transaction.id),
    )
    .slice(0, 80)

  const sources = [...new Set(sorted.map((transaction) => transaction.sourceLabel.trim()).filter(Boolean))]

  return {
    pack,
    preparedLabel: formatUkDate(preparedOn.toISOString().slice(0, 10), 'long'),
    periodLabel: formatPeriod(sorted.map((transaction) => transaction.date)),
    sources,
    totals: totalsByBucket(sorted),
    flags,
    readiness,
    highlights,
    sorted,
    evidenceByCategory: EVIDENCE_CATEGORIES.map((category) => ({
      id: category.id,
      label: category.label,
      files: [...byId.values()].filter((file) => file.category === category.id),
    })),
    byId,
  }
}

export function renderCoverMarkdown(pack: Pack, preparedOn = new Date()): string {
  const model = buildCoverModel(pack, preparedOn)
  const lines: string[] = ['# Source-of-funds pack', '']
  if (model.pack.fictional) {
    lines.push(
      '> Fictional demonstration data. This pack is not a real submission and must not be sent to a bank, broker, conveyancer, or accountant.',
      '',
    )
  }
  lines.push(
    'Prepared in the browser with MoneyTrail UK. Figures come from the imported statements and the notes added in the pack. Nothing in this file was uploaded by the app.',
    '',
    `| | |`,
    `| --- | --- |`,
    `| Subject | ${md(model.pack.subject || 'Not set')} |`,
    `| Capacity | ${md(model.pack.capacity || 'Not set')} |`,
    `| Purpose | ${md(model.pack.purpose || 'Not set')} |`,
    `| Period | ${md(model.periodLabel)} |`,
    `| Sources | ${md(model.sources.join('; ') || 'Not labelled')} |`,
    `| Entries | ${model.sorted.length} |`,
    `| Prepared | ${md(model.preparedLabel)} |`,
    '',
  )
  if (model.pack.fictional) {
    lines.push(
      'This demonstration follows a fictional director of Oakbridge Widgets Ltd. Personal funds, company receipts, a director\'s loan, and an internal transfer are separated so the export can be tried from start to finish. None of the people, firms, or amounts are real.',
      '',
    )
  }

  lines.push('## Totals by fund bucket', '')
  lines.push('| Fund bucket | Money in | Money out | Net | Entries |', '| --- | ---: | ---: | ---: | ---: |')
  for (const total of model.totals) {
    lines.push(
      `| ${md(bucketLabel(total.bucket))} | ${formatGBP(total.inPence)} | ${formatGBP(total.outPence)} | ${formatSignedGBP(total.netPence)} | ${total.count} |`,
    )
  }
  lines.push('')

  lines.push('## Pack readiness', '')
  lines.push(
    `Evidence is expected for credits, deposits, and transfers at or above ${formatGBP(model.pack.settings.largeAmountPence)}. A statement gap is longer than ${model.pack.settings.gapDays} days inside one source account.`,
    '',
    `| | |`,
    `| --- | ---: |`,
    `| Clear entries | ${model.readiness.clearTransactions} of ${model.sorted.length} |`,
    `| Open flags | ${model.readiness.open.length} |`,
    `| Resolved flags | ${model.readiness.resolved.length} |`,
    `| Readiness | ${model.readiness.percent}% |`,
    '',
  )

  lines.push('## Open flags', '')
  lines.push(...flagTable(model.flags.filter((flag) => !flag.resolved), model))
  lines.push('')
  if (model.readiness.resolved.length) {
    lines.push('## Resolved flags', '')
    lines.push(...flagTable(model.readiness.resolved, model))
    lines.push('')
  }

  lines.push('## Chronological highlights', '')
  lines.push(
    'Loans, movements at or above the evidence threshold, and anything still flagged or marked resolved.',
    '',
  )
  if (!model.highlights.length) {
    lines.push('No highlighted movements.')
  } else {
    lines.push(
      '| Date | Entry | Amount | Fund bucket | Evidence | Flags |',
      '| --- | --- | ---: | --- | --- | --- |',
    )
    for (const transaction of model.highlights) {
      lines.push(highlightRow(transaction, model))
    }
  }
  lines.push('', 'Every entry, in date order, is in `reconciled-ledger.csv`.', '')

  lines.push('## Evidence index', '')
  for (const category of model.evidenceByCategory) {
    lines.push(`### ${category.id}`, '', `**${category.label}**`, '')
    if (!category.files.length) {
      lines.push('No files in this category.', '')
      continue
    }
    lines.push('| # | File | Note | Linked entries |', '| --- | --- | --- | ---: |')
    category.files.forEach((file, index) => {
      lines.push(
        `| ${index + 1} | \`${file.path}\` | ${md(file.note || '–')} | ${file.linked} |`,
      )
    })
    lines.push('')
  }

  lines.push(
    '---',
    '',
    'Prepared for a bank, broker, conveyancer, or accountant to read alongside the original statements. It does not replace their own checks.',
    '',
    MONEY4U_LINE,
    '',
  )
  return lines.join('\n')
}

export function renderCoverHtml(pack: Pack, preparedOn = new Date()): string {
  const model = buildCoverModel(pack, preparedOn)
  const banner = model.pack.fictional
    ? '<p class="banner">Fictional demonstration data. This pack is not a real submission and must not be sent to a bank, broker, conveyancer, or accountant.</p>'
    : ''
  const fictionNote = model.pack.fictional
    ? '<p>This demonstration follows a fictional director of Oakbridge Widgets Ltd. Personal funds, company receipts, a director\'s loan, and an internal transfer are separated so the export can be tried from start to finish. None of the people, firms, or amounts are real.</p>'
    : ''
  const totals = model.totals
    .map(
      (total) => `<div class="total"><span>${escapeHtml(bucketLabel(total.bucket))}</span><strong>${escapeHtml(formatSignedGBP(total.netPence))}</strong><small>In ${escapeHtml(formatGBP(total.inPence))} · Out ${escapeHtml(formatGBP(total.outPence))}</small></div>`,
    )
    .join('')
  const openFlags = flagHtml(model.flags.filter((flag) => !flag.resolved), model)
  const resolvedFlags = model.readiness.resolved.length
    ? `<h2>Resolved flags</h2>${flagHtml(model.readiness.resolved, model)}`
    : ''
  const highlights = model.highlights.length
    ? `<table><thead><tr><th>Date</th><th>Entry</th><th>Amount</th><th>Fund bucket</th><th>Evidence</th><th>Flags</th></tr></thead><tbody>${model.highlights
        .map((transaction) => highlightHtml(transaction, model))
        .join('')}</tbody></table>`
    : '<p>No highlighted movements.</p>'
  const evidence = model.evidenceByCategory
    .map((category) => {
      const rows = category.files.length
        ? `<table><thead><tr><th>#</th><th>File</th><th>Note</th><th>Linked entries</th></tr></thead><tbody>${category.files
            .map(
              (file, index) =>
                `<tr><td>${index + 1}</td><td><code>${escapeHtml(file.path)}</code></td><td>${escapeHtml(file.note || '–')}</td><td>${file.linked}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '<p>No files in this category.</p>'
      return `<section><h3><code>${escapeHtml(category.id)}</code> ${escapeHtml(category.label)}</h3>${rows}</section>`
    })
    .join('')

  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Source-of-funds pack – MoneyTrail UK</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; background: #f4f5f8; color: #14171f; font: 15px/1.5 "Segoe UI", "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 840px; margin: 0 auto; padding: 28px 16px 64px; }
  article { background: #fff; border: 1px solid #e3e6ee; border-radius: 18px; padding: 28px 22px; }
  h1 { font-size: 30px; line-height: 1.1; letter-spacing: -0.03em; margin: 0 0 8px; }
  h2 { font-size: 18px; margin: 28px 0 8px; }
  h3 { font-size: 15px; margin: 18px 0 6px; }
  p { margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 4px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #e6e8ef; vertical-align: top; }
  th { font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; color: #5d6472; }
  td:nth-child(3), .num { text-align: right; white-space: nowrap; }
  code { font-size: 12px; }
  .kicker { color: #5428e0; font-weight: 700; font-size: 13px; margin: 0 0 6px; }
  .banner { background: #fff4e8; border: 1px solid #f0d7b8; color: #7a3e08; padding: 12px 14px; border-radius: 12px; }
  .meta { margin: 12px 0; }
  .meta th { width: 34%; text-transform: none; letter-spacing: 0; font-size: 14px; }
  .totals { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; }
  .total { border: 1px solid #e3e6ee; border-radius: 12px; padding: 10px 12px; }
  .total span, .total small { display: block; color: #5d6472; }
  .total strong { display: block; font-size: 18px; margin: 2px 0; }
  .total small { font-size: 12px; }
  .foot { margin-top: 28px; color: #5d6472; font-size: 13px; }
  a { color: #3b1d9a; }
  @media print {
    body { background: white; }
    main { max-width: none; padding: 0; }
    article { border: 0; border-radius: 0; padding: 0; }
    a { color: inherit; text-decoration: none; }
  }
</style>
</head>
<body>
<main>
<article>
<p class="kicker">MoneyTrail UK</p>
<h1>Source-of-funds pack</h1>
${banner}
<p>Prepared in the browser with MoneyTrail UK. Figures come from the imported statements and the notes added in the pack. Nothing in this file was uploaded by the app.</p>
<table class="meta">
<tbody>
<tr><th>Subject</th><td>${escapeHtml(model.pack.subject || 'Not set')}</td></tr>
<tr><th>Capacity</th><td>${escapeHtml(model.pack.capacity || 'Not set')}</td></tr>
<tr><th>Purpose</th><td>${escapeHtml(model.pack.purpose || 'Not set')}</td></tr>
<tr><th>Period</th><td>${escapeHtml(model.periodLabel)}</td></tr>
<tr><th>Sources</th><td>${escapeHtml(model.sources.join('; ') || 'Not labelled')}</td></tr>
<tr><th>Entries</th><td>${model.sorted.length}</td></tr>
<tr><th>Prepared</th><td>${escapeHtml(model.preparedLabel)}</td></tr>
</tbody>
</table>
${fictionNote}
<h2>Totals by fund bucket</h2>
<div class="totals">${totals}</div>
<h2>Pack readiness</h2>
<p>Evidence is expected for credits, deposits, and transfers at or above ${escapeHtml(formatGBP(model.pack.settings.largeAmountPence))}. A statement gap is longer than ${model.pack.settings.gapDays} days inside one source account.</p>
<table class="meta">
<tbody>
<tr><th>Clear entries</th><td>${model.readiness.clearTransactions} of ${model.sorted.length}</td></tr>
<tr><th>Open flags</th><td>${model.readiness.open.length}</td></tr>
<tr><th>Resolved flags</th><td>${model.readiness.resolved.length}</td></tr>
<tr><th>Readiness</th><td>${model.readiness.percent}%</td></tr>
</tbody>
</table>
<h2>Open flags</h2>
${openFlags}
${resolvedFlags}
<h2>Chronological highlights</h2>
<p>Loans, movements at or above the evidence threshold, and anything still flagged or marked resolved.</p>
${highlights}
<p>Every entry, in date order, is in <code>reconciled-ledger.csv</code>.</p>
<h2>Evidence index</h2>
${evidence}
<div class="foot">
<p>Prepared for a bank, broker, conveyancer, or accountant to read alongside the original statements. It does not replace their own checks.</p>
<p>Want guided templates, cover letters and step-by-step UK bank-closure or account-freeze help without self-hosting? See the £39 DIY packs at <a href="https://money4u247.co.uk">money4u247.co.uk</a>.</p>
</div>
</article>
</main>
</body>
</html>`
}

export function renderLedgerCsv(pack: Pack): string {
  const model = buildCoverModel(pack)
  const header = [
    'Date',
    'Description',
    'Reference',
    'Amount (GBP)',
    'Direction',
    'Balance (GBP)',
    'Fund bucket',
    'Source',
    'Notes',
    'Linked evidence',
    'Flags',
    'Flag status',
  ]
  const lines = [header.join(',')]
  for (const transaction of model.sorted) {
    const mine = model.flags.filter((flag) => flag.transactionId === transaction.id)
    const open = mine.filter((flag) => !flag.resolved)
    const resolved = mine.filter((flag) => flag.resolved)
    const statusParts = []
    if (open.length) statusParts.push(`Open: ${open.map((flag) => FLAG_LABELS[flag.kind]).join('; ')}`)
    if (resolved.length) {
      statusParts.push(`Resolved: ${resolved.map((flag) => FLAG_LABELS[flag.kind]).join('; ')}`)
    }
    const status = statusParts.join(' | ') || 'Clear'
    const evidence = transaction.evidenceIds
      .map((id) => model.byId.get(id)?.path)
      .filter((path): path is string => Boolean(path))
      .join('; ')
    lines.push(
      [
        transaction.date,
        csvText(transaction.description),
        csvText(transaction.reference),
        penceToDecimal(transaction.amountPence),
        transaction.amountPence > 0 ? 'In' : transaction.amountPence < 0 ? 'Out' : 'Zero',
        transaction.balancePence === null ? '' : penceToDecimal(transaction.balancePence),
        csvText(bucketLabel(transaction.bucket)),
        csvText(transaction.sourceLabel),
        csvText(transaction.note),
        csvText(evidence),
        csvText(mine.map((flag) => FLAG_LABELS[flag.kind]).join('; ')),
        csvText(status),
      ].join(','),
    )
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

function flagTable(flags: Flag[], model: CoverModel): string[] {
  if (!flags.length) return ['No open flags.']
  const lines = ['| Date | Entry | Flag | Detail |', '| --- | --- | --- | --- |']
  for (const flag of flags) {
    const transaction = model.sorted.find((item) => item.id === flag.transactionId)
    lines.push(
      `| ${transaction?.date ?? ''} | ${md(transaction?.description ?? '')} | ${md(FLAG_LABELS[flag.kind])} | ${md(flag.message)} |`,
    )
  }
  return lines
}

function highlightRow(transaction: Transaction, model: CoverModel): string {
  return `| ${transaction.date} | ${md(transaction.description)} | ${formatSignedGBP(transaction.amountPence)} | ${md(bucketLabel(transaction.bucket))} | ${md(evidencePaths(transaction, model) || '–')} | ${md(flagLabels(transaction, model) || 'Clear')} |`
}

function highlightHtml(transaction: Transaction, model: CoverModel): string {
  return `<tr><td>${escapeHtml(formatUkDate(transaction.date))}</td><td>${escapeHtml(transaction.description)}</td><td class="num">${escapeHtml(formatSignedGBP(transaction.amountPence))}</td><td>${escapeHtml(bucketLabel(transaction.bucket))}</td><td>${escapeHtml(evidencePaths(transaction, model) || '–')}</td><td>${escapeHtml(flagLabels(transaction, model) || 'Clear')}</td></tr>`
}

function flagHtml(flags: Flag[], model: CoverModel): string {
  if (!flags.length) return '<p>No open flags.</p>'
  const rows = flags
    .map((flag) => {
      const transaction = model.sorted.find((item) => item.id === flag.transactionId)
      return `<tr><td>${escapeHtml(transaction ? formatUkDate(transaction.date) : '')}</td><td>${escapeHtml(transaction?.description ?? '')}</td><td>${escapeHtml(FLAG_LABELS[flag.kind])}</td><td>${escapeHtml(flag.message)}</td></tr>`
    })
    .join('')
  return `<table><thead><tr><th>Date</th><th>Entry</th><th>Flag</th><th>Detail</th></tr></thead><tbody>${rows}</tbody></table>`
}

function evidencePaths(transaction: Transaction, model: CoverModel): string {
  return transaction.evidenceIds
    .map((id) => model.byId.get(id)?.path)
    .filter((path): path is string => Boolean(path))
    .join('; ')
}

function flagLabels(transaction: Transaction, model: CoverModel): string {
  return model.flags
    .filter((flag) => flag.transactionId === transaction.id)
    .map((flag) => `${flag.resolved ? 'Resolved' : 'Open'}: ${FLAG_LABELS[flag.kind]}`)
    .join('; ')
}

function md(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
