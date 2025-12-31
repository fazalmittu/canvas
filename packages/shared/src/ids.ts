import { ulid } from 'ulid'

export type RecordId<T extends string = string> = `${T}:${string}`

export function createId<T extends string>(prefix: T): RecordId<T> {
  return `${prefix}:${ulid()}`
}

export function createShapeId(): RecordId<'shape'> {
  return createId('shape')
}

export function createPageId(): RecordId<'page'> {
  return createId('page')
}

export function createAssetId(): RecordId<'asset'> {
  return createId('asset')
}

export function createDocId(): RecordId<'doc'> {
  return createId('doc')
}

export function createTxId(): RecordId<'tx'> {
  return createId('tx')
}

export function createOpId(): RecordId<'op'> {
  return createId('op')
}

export function createAgentId(): RecordId<'agent'> {
  return createId('agent')
}

export function createAtomicId(): RecordId<'atomic'> {
  return createId('atomic')
}

export function parseIdPrefix<T extends string>(id: RecordId<T>): T {
  const colonIndex = id.indexOf(':')
  if (colonIndex === -1) {
    throw new Error(`Invalid record ID format: ${id}`)
  }
  return id.slice(0, colonIndex) as T
}

export function validateId<T extends string>(id: string, expectedPrefix: T): id is RecordId<T> {
  return id.startsWith(`${expectedPrefix}:`) && id.length > expectedPrefix.length + 1
}

