import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { buildDemoCase } from './demo'
import { detectFlags } from './flags'
import { buildPackZip } from './exportPack'
import { totalsByBucket } from './ledger'

describe('fictional Oakbridge Widgets Ltd example', () => {
  const pack = buildDemoCase(new Date('2026-06-15T12:00:00Z'))

  it('is labelled fictional and separates the fund buckets', () => {
    expect(pack.fictional).toBe(true)
    expect(pack.subject).toBe('Oakbridge Widgets Ltd')
    expect(pack.title).toContain('fictional demo data')
    expect(pack.evidence.every((file) => file.filename.toLowerCase().includes('fictional'))).toBe(true)
    expect(pack.transactions).toHaveLength(14)

    const northwind = pack.transactions.find((transaction) => transaction.description.includes('Northwind'))
    expect(northwind).toMatchObject({ amountPence: 240_000, bucket: 'personal' })
    expect(northwind?.evidenceIds).toHaveLength(1)

    const timber = pack.transactions.find((transaction) => transaction.description.includes('Fictional Timber'))
    expect(timber).toMatchObject({ amountPence: -80_000, bucket: 'company' })

    const loan = pack.transactions.find((transaction) => transaction.description.includes('Director loan'))
    expect(loan).toMatchObject({ amountPence: 500_000, bucket: 'loan' })

    const totals = totalsByBucket(pack.transactions)
    expect(totals.find((total) => total.bucket === 'personal')?.inPence).toBe(240_000)
    expect(totals.find((total) => total.bucket === 'personal')?.outPence).toBe(1840 + 150_000 + 16_420)
    expect(totals.find((total) => total.bucket === 'company')?.inPence).toBe(360_000 + 120_000 + 150_000)
    expect(totals.find((total) => total.bucket === 'loan')?.inPence).toBe(500_000)
    expect(totals.find((total) => total.bucket === 'internal')?.netPence).toBe(0)
    expect(totals.find((total) => total.bucket === 'unassigned')?.inPence).toBe(254_000)
  })

  it('opens every kind of compliance flag and still exports a full pack', async () => {
    const flags = detectFlags(pack.transactions, pack.evidence, pack.settings)
    const openKinds = new Set(flags.filter((flag) => !flag.resolved).map((flag) => flag.kind))
    expect(openKinds).toEqual(
      new Set(['large-unexplained', 'unassigned', 'statement-gap', 'unexplained-transfer']),
    )

    const zip = await buildPackZip(pack, new Date('2026-06-15T12:00:00Z'))
    const loaded = await JSZip.loadAsync(zip.bytes)
    const names = Object.keys(loaded.files)
    expect(names).toEqual(expect.arrayContaining(['cover-summary.md', 'cover-summary.html', 'reconciled-ledger.csv']))
    for (const folder of ['01-bank-statements', '02-invoices', '03-loans', '04-correspondence', '05-other']) {
      expect(names.some((name) => name.startsWith(`${folder}/`) && !name.endsWith('/'))).toBe(true)
    }
    expect(names.some((name) => name.includes('..'))).toBe(false)

    const markdown = await loaded.file('cover-summary.md')!.async('string')
    const csv = await loaded.file('reconciled-ledger.csv')!.async('string')
    expect(markdown).toMatch(/Fictional demonstration data/)
    expect(markdown).toContain('https://money4u247.co.uk')
    expect(markdown).toContain('Personal funds')
    expect(markdown).toContain('Company / agent funds')
    expect(csv).toContain('Fund bucket')
    expect(csv).toContain('Northwind Studios')
    expect(csv).toContain('fictional-starling-statement.pdf')

    const pdfName = names.find((name) => name.endsWith('.pdf'))
    expect(pdfName).toBeTruthy()
    const pdf = await loaded.file(pdfName!)!.async('uint8array')
    expect(String.fromCharCode(pdf[0]!, pdf[1]!, pdf[2]!, pdf[3]!)).toBe('%PDF')
  })
})
