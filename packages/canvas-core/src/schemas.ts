import { z } from 'zod'
import {
  PageRecordSchema,
  ShapeRecordSchema,
  AssetRecordSchema,
  MetaRecordSchema,
  CommentRecordSchema,
  TaskMarkerRecordSchema,
} from './records.js'

// ============================================================================
// Current schema version for migrations
// ============================================================================

export const CURRENT_SCHEMA_VERSION = 1

// ============================================================================
// Document schema
// ============================================================================

export const DocumentSchema = z.object({
  id: z.string().startsWith('doc:'),
  title: z.string(),
  schemaVersion: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export type Document = z.infer<typeof DocumentSchema>

// ============================================================================
// Snapshot schema - Full document state at a point in time
// ============================================================================

export const SnapshotSchema = z.object({
  docId: z.string().startsWith('doc:'),
  revision: z.number().int().nonnegative(),
  schemaVersion: z.number().int().positive(),
  createdAt: z.string().datetime(),
  records: z.object({
    pages: z.record(PageRecordSchema),
    shapes: z.record(ShapeRecordSchema),
    assets: z.record(AssetRecordSchema),
    meta: MetaRecordSchema.optional(),
    comments: z.record(CommentRecordSchema),
    taskMarkers: z.record(TaskMarkerRecordSchema),
  }),
})

export type Snapshot = z.infer<typeof SnapshotSchema>

// ============================================================================
// Empty snapshot factory
// ============================================================================

export function createEmptySnapshot(docId: string): Snapshot {
  return {
    docId,
    revision: 0,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    records: {
      pages: {},
      shapes: {},
      assets: {},
      meta: undefined,
      comments: {},
      taskMarkers: {},
    },
  }
}

