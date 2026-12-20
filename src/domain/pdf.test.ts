import { describe, expect, it } from 'vitest'
import { buildSimplePdf } from './pdf'

describe('buildSimplePdf', () => {
  it('builds a PDF that contains the fictional marker', () => {
    const pdf = buildSimplePdf(['FICTIONAL SAMPLE – NOT A REAL STATEMENT', 'Oakbridge Widgets Ltd'])
    const text = new TextDecoder().decode(pdf)
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('FICTIONAL SAMPLE')
    expect(text).toContain('%%EOF')
  })
})
