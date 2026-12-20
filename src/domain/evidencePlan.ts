import { numberedExportFilename } from './filenames'
import { EVIDENCE_CATEGORIES, type EvidenceCategory, type EvidenceFile } from './types'

export interface PlannedEvidence {
  id: string
  category: EvidenceCategory
  exportName: string
  path: string
}

export function planEvidenceExports(evidence: EvidenceFile[]): Map<string, PlannedEvidence> {
  const plan = new Map<string, PlannedEvidence>()
  for (const category of EVIDENCE_CATEGORIES) {
    const files = evidence
      .filter((file) => file.category === category.id)
      .slice()
      .sort((a, b) => a.filename.localeCompare(b.filename, 'en-GB') || a.id.localeCompare(b.id))
    files.forEach((file, index) => {
      const exportName = numberedExportFilename(index, file.filename)
      plan.set(file.id, {
        id: file.id,
        category: category.id,
        exportName,
        path: `${category.id}/${exportName}`,
      })
    })
  }
  return plan
}
