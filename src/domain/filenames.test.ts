import { describe, expect, it } from 'vitest'
import { planEvidenceExports } from './evidencePlan'
import { csvText, numberedExportFilename } from './filenames'
import type { EvidenceFile } from './types'

describe('numberedExportFilename', () => {
  it('strips paths and numbers a sanitised name', () => {
    expect(numberedExportFilename(0, '../My Statement (Final).PDF')).toBe('01-my-statement-final.pdf')
    expect(numberedExportFilename(0, '..\\secret.pdf')).toBe('01-secret.pdf')
    expect(numberedExportFilename(0, '../My Statement (Final).PDF')).not.toContain('/')
  })
})

describe('planEvidenceExports', () => {
  it('numbers files inside each category', () => {
    const plan = planEvidenceExports([
      evidence('b', '02-invoices', 'B invoice.PDF'),
      evidence('a', '02-invoices', 'A invoice.PDF'),
      evidence('s', '01-bank-statements', 'Statement.pdf'),
    ])
    expect(plan.get('a')?.path).toBe('02-invoices/01-a-invoice.pdf')
    expect(plan.get('b')?.path).toBe('02-invoices/02-b-invoice.pdf')
    expect(plan.get('s')?.path).toBe('01-bank-statements/01-statement.pdf')
  })
})

describe('csvText', () => {
  it('guards spreadsheet formulas and quotes commas', () => {
    expect(csvText('=HYPERLINK("http://example.test")')).toBe(`"'=HYPERLINK(""http://example.test"")"`)
    expect(csvText('Harbour and Co')).toBe('Harbour and Co')
  })
})

function evidence(id: string, category: EvidenceFile['category'], filename: string): EvidenceFile {
  return { id, category, filename, mimeType: 'application/pdf', note: '', data: new Uint8Array() }
}
