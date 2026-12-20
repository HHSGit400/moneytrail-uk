import { describe, expect, it } from 'vitest'
import {
  decodeCsvBytes,
  mappingIsUsable,
  parseCsvDocument,
  repairRow,
  rowsToTransactions,
  tableFrom,
} from './csv'
import { detectPreset, initialMapping, mappingForPreset, PRESETS } from './presets'

function load(csv: string, preset?: string) {
  const doc = parseCsvDocument(csv)
  const table = tableFrom(doc, doc.suggestedHeaderIndex)
  const detected = detectPreset(table.headers)
  const mapping = mappingForPreset(preset ?? detected ?? 'generic', table.headers)
  return { doc, table, detected, mapping, ...rowsToTransactions(table, mapping, 'Test', 0) }
}

describe('UK bank presets', () => {
  it('ships the eight one-click presets', () => {
    expect(PRESETS.map((preset) => preset.id)).toEqual([
      'starling',
      'monzo',
      'barclays',
      'lloyds',
      'natwest',
      'hsbc',
      'revolut',
      'wise',
    ])
  })

  it.each([
    {
      id: 'starling',
      csv: `Date,Counter Party,Reference,Type,Amount (GBP),Balance (GBP)
03/04/2024,Northwind Studios,REF1,Faster Payment,"£1,250.50","£2,000.00"
04/04/2024,Corner Market,REF2,Card Payment,-12.40,1987.60`,
      description: /Northwind Studios/,
    },
    {
      id: 'monzo',
      csv: `Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description
tx_1,2024-04-03,09:00:00,Faster payment,Northwind Studios,,Income,1250.50,GBP,1250.50,GBP,,,,"Salary"
tx_2,2024-04-04,10:00:00,Card payment,Corner Market,,Shopping,-12.40,GBP,-12.40,GBP,,,,`,
      description: /Faster payment – Northwind Studios – Salary/,
      balance: null,
    },
    {
      id: 'barclays',
      csv: `Number,Date,Account,Amount,Subcategory,Memo
1,03/04/2024,00-00-00 00000000,"1,250.50",Income,Northwind Studios salary
2,04/04/2024,00-00-00 00000000,-12.40,Shopping,Corner Market`,
      description: /Northwind Studios salary/,
      balance: null,
    },
    {
      id: 'lloyds',
      csv: `Transaction Date,Transaction Type,Sort Code,Account Number,Transaction Description,Debit Amount,Credit Amount,Balance
03/04/2024,FPI,00-00-00,00000000,Northwind Studios,,1250.50,2000.00
04/04/2024,DEB,00-00-00,00000000,Corner Market,12.40,,1987.60`,
      description: /Northwind Studios/,
    },
    {
      id: 'natwest',
      csv: `Date,Type,Description,Value,Balance,Account Name,Account Number
03/04/2024,Credit,Northwind Studios,1250.50,2000.00,Fictional,00000000
04/04/2024,Debit,Corner Market,-12.40,1987.60,Fictional,00000000`,
      description: /Northwind Studios/,
    },
    {
      id: 'hsbc',
      csv: `Date,Type,Description,Paid out,Paid in,Balance
03/04/2024,CR,Northwind Studios,,1250.50,2000.00
04/04/2024,DR,Corner Market,12.40,,1987.60`,
      description: /Northwind Studios/,
    },
    {
      id: 'revolut',
      csv: `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
Transfer,Current,2024-04-02,2024-04-03,Northwind Studios,1250.50,0,GBP,COMPLETED,2000.00
Card,Current,2024-04-04,2024-04-04,Corner Market,-12.40,0,GBP,COMPLETED,1987.60`,
      description: /Northwind Studios/,
    },
    {
      id: 'wise',
      csv: `TransferWise ID,Date,Amount,Currency,Description,Payment Reference,Running Balance,Payer Name,Payee Name
TW1,03-04-2024,1250.50,GBP,Salary,INV-1,2000.00,Northwind Studios,Alex Example
TW2,04-04-2024,-12.40,GBP,Groceries,CARD-2,1987.60,Alex Example,Corner Market`,
      description: /Northwind Studios to Alex Example – Salary/,
    },
  ])('parses $id exports as UK dates with signed amounts', ({ id, csv, description, balance }) => {
    const result = load(csv)
    expect(result.detected).toBe(id)
    expect(mappingIsUsable(result.mapping)).toBe(true)
    expect(result.transactions).toHaveLength(2)
    expect(result.transactions[0]?.date).toBe('2024-04-03')
    expect(result.transactions[0]?.amountPence).toBe(125050)
    expect(result.transactions[1]?.date).toBe('2024-04-04')
    expect(result.transactions[1]?.amountPence).toBe(-1240)
    expect(result.transactions[0]?.description).toMatch(description)
    expect(result.transactions[0]?.balancePence).toBe(balance === undefined ? 200000 : balance)
  })

  it('uses separate debit and credit columns', () => {
    const result = load(`Transaction Date,Transaction Type,Sort Code,Account Number,Transaction Description,Debit Amount,Credit Amount,Balance
03/04/2024,FPI,00-00-00,00000000,Customer receipt,,1250.50,2000.00
04/04/2024,DEB,00-00-00,00000000,Supplier,12.40,,1987.60`)
    expect(result.detected).toBe('lloyds')
    expect(result.transactions[0]?.amountPence).toBe(125050)
    expect(result.transactions[1]?.amountPence).toBe(-1240)
  })

  it('maps a generic export when no bank preset matches', () => {
    const result = load(`Posted,Narrative,Money in,Money out,Running bal
03/04/2024,Salary,"1,250.50",,2000.00
04/04/2024,Groceries,,12.40,1987.60`)
    expect(result.detected).toBeNull()
    expect(result.transactions[0]?.description).toBe('Salary')
    expect(result.transactions[0]?.amountPence).toBe(125050)
    expect(result.transactions[1]?.amountPence).toBe(-1240)
    expect(result.transactions[0]?.balancePence).toBe(200000)
  })

  it('repairs unquoted thousands separators', () => {
    expect(repairRow(['03/04/2024', 'Salary', '£1', '250.50', '£2', '000.00'], 4)).toEqual([
      '03/04/2024',
      'Salary',
      '£1,250.50',
      '£2,000.00',
    ])
    const result = load(`Date,Description,Amount,Balance
03/04/2024,Salary,£1,250.50,£2,000.00`)
    expect(result.transactions[0]?.amountPence).toBe(125050)
    expect(result.transactions[0]?.balancePence).toBe(200000)
  })

  it('finds the header under a preamble and keeps quoted commas', () => {
    const preamble = load(`Fictional statement export
Account,00000000

Date,Description,Amount,Balance
03/04/2024,Salary,100.00,100.00`)
    expect(preamble.doc.suggestedHeaderIndex).toBe(2)
    expect(preamble.transactions[0]?.amountPence).toBe(10000)

    const quoted = load(`Date;Description;Amount
03/04/2024;"Salary, bonus";100.00`)
    expect(quoted.doc.delimiter).toBe(';')
    expect(quoted.transactions[0]?.description).toBe('Salary, bonus')
    expect(quoted.transactions[0]?.amountPence).toBe(10000)
  })

  it('keeps a quoted line break inside one description', () => {
    const result = load(`Date,Description,Amount
03/04/2024,"Line one
Line two",10.00`)
    expect(result.transactions).toHaveLength(1)
    expect(result.transactions[0]?.description).toBe('Line one Line two')
    expect(result.transactions[0]?.amountPence).toBe(1000)
  })

  it('decodes a Windows-1252 pound sign and leaves UTF-8 alone', () => {
    const latin1 = Uint8Array.from(
      'Date,Description,Amount\n03/04/2024,Rent,\u00a312.50\n',
      (char) => char.charCodeAt(0),
    )
    const decoded = decodeCsvBytes(latin1)
    expect(decoded).toContain('£12.50')
    expect(load(decoded).transactions[0]?.amountPence).toBe(1250)

    const utf8 = new TextEncoder().encode('Date,Description,Amount\n03/04/2024,Salary,£10.00\n')
    expect(decodeCsvBytes(utf8)).toContain('£10.00')
  })

  it('lets a chosen preset override the mapper', () => {
    const doc = parseCsvDocument(`Date,Description,Paid out,Paid in,Balance
03/04/2024,Salary,,10.00,10.00`)
    const table = tableFrom(doc, 0)
    const mapping = mappingForPreset('hsbc', table.headers)
    expect(initialMapping(table.headers).presetId).toBe('hsbc')
    expect(mappingIsUsable(mapping)).toBe(true)
    expect(rowsToTransactions(table, mapping, 'HSBC', 0).transactions[0]?.amountPence).toBe(1000)
  })
})
