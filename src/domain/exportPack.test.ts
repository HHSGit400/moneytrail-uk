import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { assemblePackFiles, buildPackZip } from './exportPack'
import { blankPack, type Pack, type Transaction } from './types'

function tx(partial: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    order: 0,
    date: '2024-04-03',
    description: '=HYPERLINK("http://example.test") salary',
    reference: 'REF',
    amountPence: 10_000,
    balancePence: 10_000,
    bucket: 'personal',
    note: 'Fictional salary',
    sourceLabel: 'Test account',
    evidenceIds: ['e1'],
    dismissedFlags: [],
    ...partial,
  }
}

function samplePack(): Pack {
  const pack = blankPack()
  pack.subject = 'Example Subject'
  pack.capacity = 'Director'
  pack.purpose = 'Bank review'
  pack.fictional = true
  pack.transactions = [tx()]
  pack.evidence = [
    {
      id: 'e1',
      category: '01-bank-statements',
      filename: '../My Statement (Final).PDF',
      mimeType: 'application/pdf',
      note: 'Fictional statement',
      data: Uint8Array.from([37, 80, 68, 70]),
    },
  ]
  return pack
}

describe('pack export', () => {
  it('builds the cover, the ledger, and sanitised evidence paths', async () => {
    const prepared = new Date('2026-01-15T12:00:00Z')
    const files = assemblePackFiles(samplePack(), prepared)
    const paths = files.map((file) => file.path)
    expect(paths).toContain('cover-summary.md')
    expect(paths).toContain('cover-summary.html')
    expect(paths).toContain('reconciled-ledger.csv')
    expect(paths).toContain('01-bank-statements/01-my-statement-final.pdf')
    expect(paths.filter((path) => path.includes('..'))).toEqual([])
    for (const folder of ['02-invoices/', '03-loans/', '04-correspondence/', '05-other/']) {
      expect(paths).toContain(folder)
    }

    const markdown = String(files.find((file) => file.path === 'cover-summary.md')?.data)
    const html = String(files.find((file) => file.path === 'cover-summary.html')?.data)
    const csv = String(files.find((file) => file.path === 'reconciled-ledger.csv')?.data)
    expect(markdown).toContain('Fictional demonstration data')
    expect(markdown).toContain('https://money4u247.co.uk')
    expect(markdown).toContain('£39 DIY packs')
    expect(markdown).toContain('Personal funds')
    expect(markdown).toContain('Example Subject')
    expect(markdown).toContain('15 January 2026')
    expect(markdown).toContain('01-bank-statements/01-my-statement-final.pdf')
    expect(html).toContain('money4u247.co.uk')
    expect(html).toContain('Personal funds')
    expect(csv).toContain('Fund bucket')
    expect(csv).toContain('Personal funds')
    expect(csv).toContain('01-bank-statements/01-my-statement-final.pdf')
    expect(csv).toContain("'=HYPERLINK")
    expect(csv.charCodeAt(0)).toBe(0xfeff)

    const zip = await buildPackZip(samplePack(), prepared)
    expect(zip.filename).toBe('moneytrail-uk-example-subject.zip')
    const loaded = await JSZip.loadAsync(zip.bytes)
    expect(Object.keys(loaded.files)).toContain('cover-summary.md')
    expect(Object.keys(loaded.files)).toContain('01-bank-statements/01-my-statement-final.pdf')
    expect(Object.keys(loaded.files).some((name) => name.startsWith('05-other/'))).toBe(true)
  })
})
