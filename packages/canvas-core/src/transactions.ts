import { z } from 'zod'
import type { Provenance } from '@canvas/shared'
import { ProvenanceSchema } from '@canvas/shared'
import type { CanvasRecord } from './records.js'

// ============================================================================
// Record Patch - Partial update to a record
// ============================================================================

export const RecordPatchSchema = z.object({
  id: z.string(),
  patch: z.record(z.unknown()),
})

export type RecordPatch = z.infer<typeof RecordPatchSchema>

// ============================================================================
// Transaction - Atomic set of mutations
// ============================================================================

export const TransactionSchema = z.object({
  txId: z.string().startsWith('tx:'),
  opId: z.string().startsWith('op:'),
  agentId: z.string(),
  timestamp: z.string().datetime(),
  reason: z.string().optional(),
  adds: z.array(z.record(z.unknown())), // CanvasRecord[]
  updates: z.array(RecordPatchSchema),
  deletes: z.array(z.string()),
})

export type Transaction = z.infer<typeof TransactionSchema>

// ============================================================================
// Transaction Input - What callers provide (server generates txId)
// ============================================================================

export interface TransactionInput {
  opId: string
  agentId: string
  reason?: string
  adds: CanvasRecord[]
  updates: RecordPatch[]
  deletes: string[]
}

// ============================================================================
// Transaction Result
// ============================================================================

export interface TransactionResult {
  txId: string
  revision: number
  appliedAt: string
}

// ============================================================================
// Immutable fields that cannot be patched
// ============================================================================

export const IMMUTABLE_FIELDS = new Set(['id', 'typeName', 'shapeType', 'version'])

// ============================================================================
// Validate a patch doesn't touch immutable fields
// ============================================================================

export function validatePatch(patch: Record<string, unknown>): void {
  for (const key of Object.keys(patch)) {
    if (IMMUTABLE_FIELDS.has(key)) {
      throw new Error(`Cannot patch immutable field: ${key}`)
    }
  }
}

// ============================================================================
// Apply a patch to a record (shallow merge by default)
// ============================================================================

export function applyPatch<T extends Record<string, unknown>>(
  record: T,
  patch: Record<string, unknown>,
  mergeStrategy: 'shallow' | 'deep' = 'shallow'
): T {
  validatePatch(patch)

  if (mergeStrategy === 'shallow') {
    return { ...record, ...patch } as T
  }

  // Deep merge
  const result: Record<string, unknown> = { ...record }
  for (const [key, value] of Object.entries(patch)) {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      result[key] !== null &&
      typeof result[key] === 'object' &&
      !Array.isArray(result[key])
    ) {
      result[key] = { ...(result[key] as Record<string, unknown>), ...value }
    } else {
      result[key] = value
    }
  }
  return result as T
}

// ============================================================================
// Atomic Session - For grouping multiple operations
// ============================================================================

export interface AtomicSession {
  atomicId: string
  label: string
  startedAt: string
  stagedAdds: CanvasRecord[]
  stagedUpdates: RecordPatch[]
  stagedDeletes: string[]
}

export function createAtomicSession(atomicId: string, label: string): AtomicSession {
  return {
    atomicId,
    label,
    startedAt: new Date().toISOString(),
    stagedAdds: [],
    stagedUpdates: [],
    stagedDeletes: [],
  }
}

