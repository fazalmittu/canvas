import { z } from 'zod'
import type { RecordId, Provenance, ShapeType, Style, Point } from '@canvas/shared'
import { ProvenanceSchema, ShapeTypeSchema, StyleSchema, PointSchema } from '@canvas/shared'

// ============================================================================
// Base Record - All records extend this
// ============================================================================

export const BaseRecordSchema = z.object({
  id: z.string(),
  typeName: z.enum(['shape', 'asset', 'page', 'meta', 'comment', 'taskMarker']),
  version: z.number().int().positive(),
  provenance: ProvenanceSchema.optional(),
})

export type BaseRecord = z.infer<typeof BaseRecordSchema>

// ============================================================================
// Page Record
// ============================================================================

export const PageRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('page:'),
  typeName: z.literal('page'),
  name: z.string(),
})

export type PageRecord = z.infer<typeof PageRecordSchema>

// ============================================================================
// Shape Props - Per shape type
// ============================================================================

export const RectPropsSchema = z.object({
  w: z.number().positive(),
  h: z.number().positive(),
})

export const EllipsePropsSchema = z.object({
  w: z.number().positive(),
  h: z.number().positive(),
})

export const ArrowPropsSchema = z.object({
  start: PointSchema,
  end: PointSchema,
  bend: z.number().optional(),
  arrowheadStart: z.enum(['none', 'arrow', 'triangle', 'diamond']).optional(),
  arrowheadEnd: z.enum(['none', 'arrow', 'triangle', 'diamond']).optional(),
})

export const PathPropsSchema = z.object({
  points: z.array(PointSchema).min(2).max(5000),
  closed: z.boolean().optional(),
})

export const TextPropsSchema = z.object({
  text: z.string(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  autoSize: z.boolean().optional(),
})

export const ImagePropsSchema = z.object({
  assetId: z.string().startsWith('asset:'),
  w: z.number().positive(),
  h: z.number().positive(),
  crop: z
    .object({
      x: z.number(),
      y: z.number(),
      w: z.number().positive(),
      h: z.number().positive(),
    })
    .optional(),
})

export const GroupPropsSchema = z.object({
  childIds: z.array(z.string().startsWith('shape:')),
})

export type RectProps = z.infer<typeof RectPropsSchema>
export type EllipseProps = z.infer<typeof EllipsePropsSchema>
export type ArrowProps = z.infer<typeof ArrowPropsSchema>
export type PathProps = z.infer<typeof PathPropsSchema>
export type TextProps = z.infer<typeof TextPropsSchema>
export type ImageProps = z.infer<typeof ImagePropsSchema>
export type GroupProps = z.infer<typeof GroupPropsSchema>

export type ShapeProps =
  | RectProps
  | EllipseProps
  | ArrowProps
  | PathProps
  | TextProps
  | ImageProps
  | GroupProps

// ============================================================================
// Shape Record
// ============================================================================

export const ShapeRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('shape:'),
  typeName: z.literal('shape'),
  pageId: z.string().startsWith('page:'),
  shapeType: ShapeTypeSchema,
  x: z.number().finite(),
  y: z.number().finite(),
  rotation: z.number().finite().default(0),
  props: z.record(z.unknown()), // Validated per shapeType
  style: StyleSchema.optional(),
  zIndex: z.number().finite(),
  locked: z.boolean().optional(),
  parentId: z.string().startsWith('shape:').optional(),
})

export type ShapeRecord = z.infer<typeof ShapeRecordSchema>

// ============================================================================
// Asset Record
// ============================================================================

export const AssetRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('asset:'),
  typeName: z.literal('asset'),
  kind: z.enum(['image', 'font']),
  src: z.string().url(),
  meta: z.object({
    w: z.number().positive(),
    h: z.number().positive(),
    mime: z.string(),
  }),
})

export type AssetRecord = z.infer<typeof AssetRecordSchema>

// ============================================================================
// Meta Record
// ============================================================================

export const MetaRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('meta:'),
  typeName: z.literal('meta'),
  docId: z.string().startsWith('doc:'),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  revision: z.number().int().nonnegative(),
})

export type MetaRecord = z.infer<typeof MetaRecordSchema>

// ============================================================================
// Comment Record (for agent critiques)
// ============================================================================

export const CommentRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('comment:'),
  typeName: z.literal('comment'),
  targetShapeId: z.string().startsWith('shape:').optional(),
  targetBBox: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      w: z.number().positive(),
      h: z.number().positive(),
    })
    .optional(),
  severity: z.enum(['note', 'warn', 'blocker']),
  text: z.string(),
  authorAgentId: z.string(),
  resolved: z.boolean().default(false),
  resolvedBy: z.string().optional(),
})

export type CommentRecord = z.infer<typeof CommentRecordSchema>

// ============================================================================
// Task Marker Record
// ============================================================================

export const TaskMarkerRecordSchema = BaseRecordSchema.extend({
  id: z.string().startsWith('task:'),
  typeName: z.literal('taskMarker'),
  bbox: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    w: z.number().positive(),
    h: z.number().positive(),
  }),
  ownerAgentId: z.string(),
  status: z.enum(['todo', 'doing', 'review', 'done']),
  description: z.string().optional(),
})

export type TaskMarkerRecord = z.infer<typeof TaskMarkerRecordSchema>

// ============================================================================
// Union of all records
// ============================================================================

export type CanvasRecord =
  | PageRecord
  | ShapeRecord
  | AssetRecord
  | MetaRecord
  | CommentRecord
  | TaskMarkerRecord

// ============================================================================
// Props validators by shape type
// ============================================================================

export const propsValidators: Record<ShapeType, z.ZodType<ShapeProps>> = {
  rect: RectPropsSchema,
  ellipse: EllipsePropsSchema,
  arrow: ArrowPropsSchema,
  path: PathPropsSchema,
  text: TextPropsSchema,
  image: ImagePropsSchema,
  group: GroupPropsSchema,
}

export function validateShapeProps(shapeType: ShapeType, props: unknown): ShapeProps {
  const validator = propsValidators[shapeType]
  return validator.parse(props)
}

