/** Parse a UK money cell to integer pence. Blank cells are null. */
export function parseUkAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null
  let value = String(raw).replace(/\u00a0/g, '').trim()
  if (!value || value === '-' || value === '–' || value === '—') return null
  value = value.replace(/\s+/g, '')

  let negative = false
  if (value.startsWith('(') && value.endsWith(')')) {
    negative = true
    value = value.slice(1, -1)
  }

  const suffix = value.match(/(cr|dr)$/i)
  if (suffix) {
    if (suffix[1].toLowerCase() === 'dr') negative = true
    value = value.slice(0, -2)
  }

  if (value.startsWith('+')) value = value.slice(1)
  if (value.startsWith('-') || value.startsWith('−') || value.startsWith('–')) {
    negative = true
    value = value.slice(1)
  }

  value = value.replace(/£/g, '').replace(/gbp/gi, '').replace(/,/g, '')
  if (!/^\d+(\.\d+)?$/.test(value)) return null

  const [whole, fraction = ''] = value.split('.')
  if (whole.length > 12) return null
  const digits = (fraction + '00').slice(0, 2)
  let pence = Number(whole) * 100 + Number(digits)
  if (fraction[2] && Number(fraction[2]) >= 5) pence += 1
  if (!Number.isSafeInteger(pence)) return null
  return negative ? -pence : pence
}

export function penceToDecimal(pence: number): string {
  const sign = pence < 0 ? '-' : ''
  const absolute = Math.abs(Math.trunc(pence))
  const pounds = Math.floor(absolute / 100)
  const rem = absolute % 100
  return `${sign}${pounds}.${String(rem).padStart(2, '0')}`
}

/** £1,250.50 or -£12.40 */
export function formatGBP(pence: number): string {
  const sign = pence < 0 ? '-' : ''
  const absolute = Math.abs(Math.trunc(pence))
  const pounds = Math.floor(absolute / 100)
  const rem = absolute % 100
  return `${sign}£${pounds.toLocaleString('en-GB')}.${String(rem).padStart(2, '0')}`
}

/** +£1,250.50 or −£12.40 */
export function formatSignedGBP(pence: number): string {
  if (pence > 0) return `+${formatGBP(pence)}`
  if (pence < 0) return `−${formatGBP(Math.abs(pence))}`
  return formatGBP(0)
}
