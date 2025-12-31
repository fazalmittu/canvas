import type { Snapshot } from './schemas.js'
import type { Transaction } from './transactions.js'
import { CanvasStore } from './store.js'

// ============================================================================
// Replay transactions onto a snapshot to produce a new snapshot
// ============================================================================

export function replayTransactions(
  baseSnapshot: Snapshot,
  transactions: Transaction[]
): Snapshot {
  const store = CanvasStore.fromSnapshot(baseSnapshot)

  for (const tx of transactions) {
    store.applyTransaction({
      opId: tx.opId,
      agentId: tx.agentId,
      reason: tx.reason ?? undefined,
      adds: tx.adds as unknown as import('./records.js').CanvasRecord[],
      updates: tx.updates,
      deletes: tx.deletes,
    })
  }

  return store.getSnapshot()
}

// ============================================================================
// Compute a hash of a snapshot for comparison
// ============================================================================

export async function computeSnapshotHash(snapshot: Snapshot): Promise<string> {
  const json = JSON.stringify(snapshot, Object.keys(snapshot).sort())
  const encoder = new TextEncoder()
  const data = encoder.encode(json)

  // Use SubtleCrypto if available (browser/modern Node)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  }

  // Fallback: simple hash for environments without SubtleCrypto
  let hash = 0
  for (let i = 0; i < json.length; i++) {
    const char = json.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, '0')
}

// ============================================================================
// Diff two snapshots
// ============================================================================

export interface SnapshotDiff {
  addedShapes: string[]
  removedShapes: string[]
  modifiedShapes: string[]
  addedComments: string[]
  removedComments: string[]
  revisionDelta: number
}

export function diffSnapshots(before: Snapshot, after: Snapshot): SnapshotDiff {
  const beforeShapeIds = new Set(Object.keys(before.records.shapes))
  const afterShapeIds = new Set(Object.keys(after.records.shapes))

  const beforeCommentIds = new Set(Object.keys(before.records.comments))
  const afterCommentIds = new Set(Object.keys(after.records.comments))

  const addedShapes: string[] = []
  const removedShapes: string[] = []
  const modifiedShapes: string[] = []

  for (const id of afterShapeIds) {
    if (!beforeShapeIds.has(id)) {
      addedShapes.push(id)
    } else {
      const beforeShape = before.records.shapes[id]
      const afterShape = after.records.shapes[id]
      if (JSON.stringify(beforeShape) !== JSON.stringify(afterShape)) {
        modifiedShapes.push(id)
      }
    }
  }

  for (const id of beforeShapeIds) {
    if (!afterShapeIds.has(id)) {
      removedShapes.push(id)
    }
  }

  const addedComments = [...afterCommentIds].filter((id) => !beforeCommentIds.has(id))
  const removedComments = [...beforeCommentIds].filter((id) => !afterCommentIds.has(id))

  return {
    addedShapes,
    removedShapes,
    modifiedShapes,
    addedComments,
    removedComments,
    revisionDelta: after.revision - before.revision,
  }
}

