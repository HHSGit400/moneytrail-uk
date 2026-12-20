export function slug(value: string, fallback = 'pack'): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

/** Numbered, path-safe export name. `../My Statement (Final).PDF` → `01-my-statement-final.pdf`. */
export function numberedExportFilename(index: number, original: string): string {
  const base = original.split(/[/\\]/).pop() || 'file'
  const dot = base.lastIndexOf('.')
  const rawExt = dot > 0 ? base.slice(dot).toLowerCase() : ''
  const ext = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : ''
  const stemSource = dot > 0 ? base.slice(0, dot) : base
  const stem =
    stemSource
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'file'
  return `${String(index + 1).padStart(2, '0')}-${stem}${ext}`
}

export function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

/** Keep spreadsheet formula injection out of text columns. */
export function csvText(value: string): string {
  const singleLine = value.replace(/\r?\n/g, ' ').trim()
  const guarded = /^[=+@]/.test(singleLine) ? `'${singleLine}` : singleLine
  return csvEscape(guarded)
}
