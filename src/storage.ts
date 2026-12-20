import { blankPack, EVIDENCE_CATEGORIES, FUND_BUCKETS, type EvidenceFile, type FundBucket, type Pack, type Transaction } from './domain/types'

const DB_NAME = 'moneytrail-uk'
const STORE = 'pack'
const KEY = 'current'

export async function loadStoredPack(): Promise<Pack | null> {
  const db = await openDb()
  try {
    const value = await idbRequest(db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY))
    if (!value) return null
    return revivePack(value)
  } finally {
    db.close()
  }
}

export async function saveStoredPack(pack: Pack): Promise<void> {
  const db = await openDb()
  try {
    await idbRequest(db.transaction(STORE, 'readwrite').objectStore(STORE).put(pack, KEY))
  } finally {
    db.close()
  }
}

export async function clearStoredPack(): Promise<void> {
  const db = await openDb()
  try {
    await idbRequest(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(KEY))
  } finally {
    db.close()
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function revivePack(value: unknown): Pack | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<Pack>
  if (!Array.isArray(record.transactions) || !Array.isArray(record.evidence)) return null
  const base = blankPack()
  const settings = record.settings ?? base.settings
  return {
    title: text(record.title, base.title),
    subject: text(record.subject, ''),
    capacity: text(record.capacity, ''),
    purpose: text(record.purpose, ''),
    fictional: Boolean(record.fictional),
    settings: {
      largeAmountPence: clamp(settings.largeAmountPence, 0, 100_000_000_00, base.settings.largeAmountPence),
      gapDays: clamp(settings.gapDays, 1, 3650, base.settings.gapDays),
    },
    transactions: record.transactions
      .map((item, index) => reviveTransaction(item, index))
      .filter((item): item is Transaction => item !== null),
    evidence: record.evidence
      .map((item) => reviveEvidence(item))
      .filter((item): item is EvidenceFile => item !== null),
  }
}

function reviveTransaction(value: unknown, index: number): Transaction | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<Transaction>
  if (typeof record.date !== 'string' || typeof record.amountPence !== 'number') return null
  const bucket = FUND_BUCKETS.some((item) => item.id === record.bucket)
    ? (record.bucket as FundBucket)
    : 'unassigned'
  return {
    id: text(record.id, `tx-${index}`),
    order: typeof record.order === 'number' ? record.order : index,
    date: record.date,
    description: text(record.description, 'Untitled entry'),
    reference: text(record.reference, ''),
    amountPence: Math.trunc(record.amountPence),
    balancePence: typeof record.balancePence === 'number' ? Math.trunc(record.balancePence) : null,
    bucket,
    note: text(record.note, ''),
    sourceLabel: text(record.sourceLabel, 'Imported statement'),
    evidenceIds: Array.isArray(record.evidenceIds) ? record.evidenceIds.filter((id) => typeof id === 'string') : [],
    dismissedFlags: Array.isArray(record.dismissedFlags)
      ? record.dismissedFlags.filter((flag) => typeof flag === 'string')
      : [],
  } as Transaction
}

function reviveEvidence(value: unknown): EvidenceFile | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<EvidenceFile>
  const data = asBytes(record.data)
  if (!data || typeof record.filename !== 'string') return null
  const category = EVIDENCE_CATEGORIES.some((item) => item.id === record.category)
    ? record.category
    : '05-other'
  return {
    id: text(record.id, `evidence-${record.filename}`),
    category: category ?? '05-other',
    filename: record.filename,
    mimeType: text(record.mimeType, 'application/octet-stream'),
    note: text(record.note, ''),
    data,
  }
}

function asBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  return null
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? Math.round(value) : fallback
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}
