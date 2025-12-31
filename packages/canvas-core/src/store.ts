import { createTxId, createPageId, type RecordId } from '@canvas/shared'
import type {
  CanvasRecord,
  PageRecord,
  ShapeRecord,
  AssetRecord,
  CommentRecord,
  TaskMarkerRecord,
} from './records.js'
import type { Snapshot } from './schemas.js'
import { createEmptySnapshot, CURRENT_SCHEMA_VERSION } from './schemas.js'
import type { Transaction, TransactionInput, TransactionResult, RecordPatch } from './transactions.js'
import { applyPatch, validatePatch } from './transactions.js'

// ============================================================================
// Store Configuration
// ============================================================================

export interface StoreConfig {
  maxShapesPerOp: number
  maxPointsPerPath: number
  maxTotalShapes: number
  worldBounds: { minX: number; maxX: number; minY: number; maxY: number }
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  maxShapesPerOp: 200,
  maxPointsPerPath: 5000,
  maxTotalShapes: 10000,
  worldBounds: { minX: -50000, maxX: 50000, minY: -50000, maxY: 50000 },
}

// ============================================================================
// Canvas Store - The heart of the document model
// ============================================================================

export type TransactionListener = (tx: Transaction, snapshot: Snapshot) => void

export class CanvasStore {
  private snapshot: Snapshot
  private transactionLog: Transaction[] = []
  private opIdToTxId: Map<string, string> = new Map()
  private config: StoreConfig
  private listeners: TransactionListener[] = []

  constructor(docId: string, config: Partial<StoreConfig> = {}) {
    this.snapshot = createEmptySnapshot(docId)
    this.config = { ...DEFAULT_STORE_CONFIG, ...config }

    // Create default page
    const defaultPageId = createPageId()
    this.snapshot.records.pages[defaultPageId] = {
      id: defaultPageId,
      typeName: 'page',
      version: CURRENT_SCHEMA_VERSION,
      name: 'Page 1',
    }
  }

  // ============================================================================
  // Getters
  // ============================================================================

  getDocId(): string {
    return this.snapshot.docId
  }

  getRevision(): number {
    return this.snapshot.revision
  }

  getSnapshot(): Snapshot {
    return structuredClone(this.snapshot)
  }

  getTransactionLog(): Transaction[] {
    return [...this.transactionLog]
  }

  getTransactionsSince(revision: number): Transaction[] {
    return this.transactionLog.filter((_, idx) => idx >= revision)
  }

  // ============================================================================
  // Record Access
  // ============================================================================

  getPages(): PageRecord[] {
    return Object.values(this.snapshot.records.pages)
  }

  getDefaultPageId(): RecordId<'page'> {
    const pages = this.getPages()
    if (pages.length === 0) {
      throw new Error('No pages in document')
    }
    return pages[0]!.id as RecordId<'page'>
  }

  getShape(id: string): ShapeRecord | undefined {
    return this.snapshot.records.shapes[id]
  }

  getShapes(query?: {
    ids?: string[]
    shapeTypes?: string[]
    pageId?: string
    limit?: number
  }): ShapeRecord[] {
    let shapes = Object.values(this.snapshot.records.shapes)

    if (query?.ids) {
      const idSet = new Set(query.ids)
      shapes = shapes.filter((s) => idSet.has(s.id))
    }

    if (query?.shapeTypes) {
      const typeSet = new Set(query.shapeTypes)
      shapes = shapes.filter((s) => typeSet.has(s.shapeType))
    }

    if (query?.pageId) {
      shapes = shapes.filter((s) => s.pageId === query.pageId)
    }

    if (query?.limit) {
      shapes = shapes.slice(0, query.limit)
    }

    return shapes
  }

  getAsset(id: string): AssetRecord | undefined {
    return this.snapshot.records.assets[id]
  }

  getAssets(): AssetRecord[] {
    return Object.values(this.snapshot.records.assets)
  }

  getComments(): CommentRecord[] {
    return Object.values(this.snapshot.records.comments)
  }

  getUnresolvedComments(): CommentRecord[] {
    return this.getComments().filter((c) => !c.resolved)
  }

  getTaskMarkers(): TaskMarkerRecord[] {
    return Object.values(this.snapshot.records.taskMarkers)
  }

  // ============================================================================
  // Apply Transaction
  // ============================================================================

  applyTransaction(input: TransactionInput): TransactionResult {
    // Idempotency check
    const existingTxId = this.opIdToTxId.get(input.opId)
    if (existingTxId) {
      const existingTx = this.transactionLog.find((t) => t.txId === existingTxId)
      if (existingTx) {
        return {
          txId: existingTxId,
          revision: this.snapshot.revision,
          appliedAt: existingTx.timestamp,
        }
      }
    }

    // Validate limits
    this.validateLimits(input)

    // Generate transaction
    const txId = createTxId()
    const timestamp = new Date().toISOString()

    const transaction: Transaction = {
      txId,
      opId: input.opId,
      agentId: input.agentId,
      timestamp,
      reason: input.reason,
      adds: input.adds as unknown as Record<string, unknown>[],
      updates: input.updates,
      deletes: input.deletes,
    }

    // Apply adds
    for (const record of input.adds) {
      this.addRecord(record)
    }

    // Apply updates
    for (const update of input.updates) {
      this.updateRecord(update.id, update.patch)
    }

    // Apply deletes
    for (const id of input.deletes) {
      this.deleteRecord(id)
    }

    // Update revision
    this.snapshot.revision += 1
    this.snapshot.records.meta = {
      id: `meta:${this.snapshot.docId}`,
      typeName: 'meta',
      version: CURRENT_SCHEMA_VERSION,
      docId: this.snapshot.docId,
      createdAt: this.snapshot.createdAt,
      updatedAt: timestamp,
      revision: this.snapshot.revision,
    }

    // Store transaction
    this.transactionLog.push(transaction)
    this.opIdToTxId.set(input.opId, txId)

    // Notify listeners (for real-time updates)
    this.notifyListeners(transaction)

    return {
      txId,
      revision: this.snapshot.revision,
      appliedAt: timestamp,
    }
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private validateLimits(input: TransactionInput): void {
    // Max shapes per operation
    const shapeAdds = input.adds.filter((r) => r.typeName === 'shape')
    if (shapeAdds.length > this.config.maxShapesPerOp) {
      throw new Error(
        `Cannot add ${shapeAdds.length} shapes in one operation (max: ${this.config.maxShapesPerOp})`
      )
    }

    // Total shapes limit
    const currentShapeCount = Object.keys(this.snapshot.records.shapes).length
    if (currentShapeCount + shapeAdds.length > this.config.maxTotalShapes) {
      throw new Error(
        `Cannot exceed ${this.config.maxTotalShapes} total shapes (current: ${currentShapeCount})`
      )
    }

    // Validate path points
    for (const record of shapeAdds) {
      if (record.typeName === 'shape' && (record as ShapeRecord).shapeType === 'path') {
        const props = (record as ShapeRecord).props as { points?: unknown[] }
        if (props.points && props.points.length > this.config.maxPointsPerPath) {
          throw new Error(
            `Path has ${props.points.length} points (max: ${this.config.maxPointsPerPath})`
          )
        }
      }
    }

    // Validate world bounds
    for (const record of shapeAdds) {
      if (record.typeName === 'shape') {
        const shape = record as ShapeRecord
        if (
          shape.x < this.config.worldBounds.minX ||
          shape.x > this.config.worldBounds.maxX ||
          shape.y < this.config.worldBounds.minY ||
          shape.y > this.config.worldBounds.maxY
        ) {
          throw new Error(`Shape position (${shape.x}, ${shape.y}) is outside world bounds`)
        }
      }
    }
  }

  private addRecord(record: CanvasRecord): void {
    switch (record.typeName) {
      case 'page':
        this.snapshot.records.pages[record.id] = record
        break
      case 'shape':
        this.snapshot.records.shapes[record.id] = record
        break
      case 'asset':
        this.snapshot.records.assets[record.id] = record
        break
      case 'comment':
        this.snapshot.records.comments[record.id] = record
        break
      case 'taskMarker':
        this.snapshot.records.taskMarkers[record.id] = record
        break
      case 'meta':
        this.snapshot.records.meta = record
        break
    }
  }

  private updateRecord(id: string, patch: Record<string, unknown>): void {
    validatePatch(patch)

    if (id.startsWith('page:')) {
      const record = this.snapshot.records.pages[id]
      if (record) {
        this.snapshot.records.pages[id] = applyPatch(record, patch)
      }
    } else if (id.startsWith('shape:')) {
      const record = this.snapshot.records.shapes[id]
      if (record) {
        this.snapshot.records.shapes[id] = applyPatch(record, patch)
      }
    } else if (id.startsWith('asset:')) {
      const record = this.snapshot.records.assets[id]
      if (record) {
        this.snapshot.records.assets[id] = applyPatch(record, patch)
      }
    } else if (id.startsWith('comment:')) {
      const record = this.snapshot.records.comments[id]
      if (record) {
        this.snapshot.records.comments[id] = applyPatch(record, patch)
      }
    } else if (id.startsWith('task:')) {
      const record = this.snapshot.records.taskMarkers[id]
      if (record) {
        this.snapshot.records.taskMarkers[id] = applyPatch(record, patch)
      }
    }
  }

  private deleteRecord(id: string): void {
    if (id.startsWith('page:')) {
      delete this.snapshot.records.pages[id]
    } else if (id.startsWith('shape:')) {
      delete this.snapshot.records.shapes[id]
    } else if (id.startsWith('asset:')) {
      delete this.snapshot.records.assets[id]
    } else if (id.startsWith('comment:')) {
      delete this.snapshot.records.comments[id]
    } else if (id.startsWith('task:')) {
      delete this.snapshot.records.taskMarkers[id]
    }
  }

  // ============================================================================
  // Transaction Listeners
  // ============================================================================

  onTransaction(listener: TransactionListener): () => void {
    this.listeners.push(listener)
    return () => {
      const idx = this.listeners.indexOf(listener)
      if (idx >= 0) this.listeners.splice(idx, 1)
    }
  }

  private notifyListeners(tx: Transaction): void {
    for (const listener of this.listeners) {
      try {
        listener(tx, this.getSnapshot())
      } catch (e) {
        console.error('Transaction listener error:', e)
      }
    }
  }

  // ============================================================================
  // Load from Snapshot
  // ============================================================================

  static fromSnapshot(snapshot: Snapshot, config: Partial<StoreConfig> = {}): CanvasStore {
    const store = new CanvasStore(snapshot.docId, config)
    store.snapshot = structuredClone(snapshot)
    return store
  }

  // ============================================================================
  // Document Summary
  // ============================================================================

  getDocumentSummary(): {
    docId: string
    revision: number
    pages: { id: string; name: string; shapeCount: number }[]
    shapeCounts: Record<string, number>
    totalShapes: number
    totalAssets: number
    unresolvedComments: number
    boundingBox: { minX: number; minY: number; maxX: number; maxY: number } | null
  } {
    const shapes = Object.values(this.snapshot.records.shapes)
    const shapeCounts: Record<string, number> = {}

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    for (const shape of shapes) {
      shapeCounts[shape.shapeType] = (shapeCounts[shape.shapeType] ?? 0) + 1
      minX = Math.min(minX, shape.x)
      minY = Math.min(minY, shape.y)
      maxX = Math.max(maxX, shape.x)
      maxY = Math.max(maxY, shape.y)
    }

    const pages = Object.values(this.snapshot.records.pages).map((page) => ({
      id: page.id,
      name: page.name,
      shapeCount: shapes.filter((s) => s.pageId === page.id).length,
    }))

    return {
      docId: this.snapshot.docId,
      revision: this.snapshot.revision,
      pages,
      shapeCounts,
      totalShapes: shapes.length,
      totalAssets: Object.keys(this.snapshot.records.assets).length,
      unresolvedComments: this.getUnresolvedComments().length,
      boundingBox:
        shapes.length > 0 ? { minX, minY, maxX, maxY } : null,
    }
  }

  // ============================================================================
  // Next zIndex helper
  // ============================================================================

  getNextZIndex(pageId: string): number {
    const shapes = this.getShapes({ pageId })
    if (shapes.length === 0) return 1
    return Math.max(...shapes.map((s) => s.zIndex)) + 1
  }
}

