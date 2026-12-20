/** A one-page text PDF. Helvetica WinAnsi, so a pound sign is written as octal 243. */
export function buildSimplePdf(lines: string[]): Uint8Array {
  const commands = lines
    .map((line, index) => {
      const y = 780 - index * 16
      return `BT /F1 11 Tf 48 ${y} Td (${pdfEscape(line)}) Tj ET`
    })
    .join('\n')
  const stream = `${commands}\n`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]

  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(byteLength(body))
    body += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`
  }
  const xrefStart = byteLength(body)
  let xref = `xref\n0 ${objects.length + 1}\n`
  xref += '0000000000 65535 f \n'
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return new TextEncoder().encode(body + xref + trailer)
}

function pdfEscape(line: string): string {
  return line
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/£/g, '\\243')
    .replace(/–/g, '\\226')
    .replace(/[^\x20-\x7E]/g, '?')
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}
