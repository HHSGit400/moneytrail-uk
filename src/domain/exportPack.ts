import JSZip from 'jszip'
import { renderCoverHtml, renderCoverMarkdown, renderLedgerCsv } from './cover'
import { planEvidenceExports } from './evidencePlan'
import { slug } from './filenames'
import { EVIDENCE_CATEGORIES, type Pack } from './types'

export interface PackFile {
  path: string
  data: string | Uint8Array
}

export function assemblePackFiles(pack: Pack, preparedOn = new Date()): PackFile[] {
  const plan = planEvidenceExports(pack.evidence)
  const files: PackFile[] = [
    { path: 'cover-summary.md', data: renderCoverMarkdown(pack, preparedOn) },
    { path: 'cover-summary.html', data: renderCoverHtml(pack, preparedOn) },
    { path: 'reconciled-ledger.csv', data: renderLedgerCsv(pack) },
  ]
  for (const category of EVIDENCE_CATEGORIES) {
    const contents = pack.evidence.filter((file) => file.category === category.id)
    if (!contents.length) {
      files.push({ path: `${category.id}/`, data: '' })
    }
  }
  for (const file of pack.evidence) {
    const planned = plan.get(file.id)
    if (!planned) continue
    files.push({ path: planned.path, data: file.data })
  }
  return files
}

export function packZipFilename(pack: Pack): string {
  return `moneytrail-uk-${slug(pack.subject || pack.title)}.zip`
}

export async function buildPackZip(
  pack: Pack,
  preparedOn = new Date(),
): Promise<{ filename: string; bytes: Uint8Array; blob: Blob }> {
  const zip = new JSZip()
  for (const file of assemblePackFiles(pack, preparedOn)) {
    if (file.path.endsWith('/')) {
      zip.folder(file.path.slice(0, -1))
      continue
    }
    zip.file(file.path, file.data)
  }
  const bytes = await zip.generateAsync({ type: 'uint8array' })
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
  return { filename: packZipFilename(pack), bytes, blob }
}
