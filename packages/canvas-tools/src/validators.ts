import { z } from 'zod'
import { StyleSchema, PointSchema, BBoxSchema } from '@canvas/shared'

// ============================================================================
// Common Input Schemas
// ============================================================================

export const ProvenanceInputSchema = z.object({
  opId: z.string().startsWith('op:'),
  agentId: z.string(),
  reason: z.string().optional(),
})

export type ProvenanceInput = z.infer<typeof ProvenanceInputSchema>

// ============================================================================
// Read Tool Inputs
// ============================================================================

export const GetShapesQuerySchema = z.object({
  ids: z.array(z.string()).optional(),
  shapeTypes: z.array(z.string()).optional(),
  pageId: z.string().optional(),
  bbox: BBoxSchema.optional(),
  limit: z.number().positive().optional(),
})

export type GetShapesQuery = z.infer<typeof GetShapesQuerySchema>

export const RenderPreviewParamsSchema = z.object({
  mode: z.enum(['full', 'bbox', 'page']),
  bbox: BBoxSchema.optional(),
  pageId: z.string().optional(),
  scale: z.number().positive().max(4).optional(),
  bg: z.enum(['transparent', 'white']).optional(),
})

export type RenderPreviewParams = z.infer<typeof RenderPreviewParamsSchema>

// ============================================================================
// Write Tool Inputs
// ============================================================================

export const CreateShapeInputSchema = ProvenanceInputSchema.extend({
  shapeType: z.enum(['rect', 'ellipse', 'arrow', 'path', 'text', 'image', 'group']),
  pageId: z.string().startsWith('page:'),
  x: z.number().finite(),
  y: z.number().finite(),
  rotation: z.number().finite().optional(),
  props: z.record(z.unknown()),
  style: StyleSchema.optional(),
  zIndex: z.number().finite().optional(),
})

export type CreateShapeInput = z.infer<typeof CreateShapeInputSchema>

export const UpdateShapeInputSchema = ProvenanceInputSchema.extend({
  id: z.string().startsWith('shape:'),
  patch: z.record(z.unknown()),
  mergeStrategy: z.enum(['shallow', 'deep']).optional(),
})

export type UpdateShapeInput = z.infer<typeof UpdateShapeInputSchema>

export const DeleteShapeInputSchema = ProvenanceInputSchema.extend({
  id: z.string().startsWith('shape:'),
})

export type DeleteShapeInput = z.infer<typeof DeleteShapeInputSchema>

export const CreateTextInputSchema = ProvenanceInputSchema.extend({
  pageId: z.string().startsWith('page:'),
  x: z.number().finite(),
  y: z.number().finite(),
  text: z.string().min(1),
  style: StyleSchema.optional(),
  box: z.object({ w: z.number().positive(), h: z.number().positive() }).optional(),
})

export type CreateTextInput = z.infer<typeof CreateTextInputSchema>

export const CreatePathInputSchema = ProvenanceInputSchema.extend({
  pageId: z.string().startsWith('page:'),
  points: z.array(PointSchema).min(2),
  style: StyleSchema.optional(),
  closed: z.boolean().optional(),
})

export type CreatePathInput = z.infer<typeof CreatePathInputSchema>

export const CreateRectInputSchema = ProvenanceInputSchema.extend({
  pageId: z.string().startsWith('page:'),
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().positive(),
  h: z.number().positive(),
  style: StyleSchema.optional(),
})

export type CreateRectInput = z.infer<typeof CreateRectInputSchema>

export const CreateEllipseInputSchema = ProvenanceInputSchema.extend({
  pageId: z.string().startsWith('page:'),
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().positive(),
  h: z.number().positive(),
  style: StyleSchema.optional(),
})

export type CreateEllipseInput = z.infer<typeof CreateEllipseInputSchema>

export const CreateArrowInputSchema = ProvenanceInputSchema.extend({
  pageId: z.string().startsWith('page:'),
  start: PointSchema,
  end: PointSchema,
  style: StyleSchema.optional(),
  bend: z.number().optional(),
  arrowheadStart: z.enum(['none', 'arrow', 'triangle', 'diamond']).optional(),
  arrowheadEnd: z.enum(['none', 'arrow', 'triangle', 'diamond']).optional(),
})

export type CreateArrowInput = z.infer<typeof CreateArrowInputSchema>

export const GroupShapesInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(2),
})

export type GroupShapesInput = z.infer<typeof GroupShapesInputSchema>

export const UngroupInputSchema = ProvenanceInputSchema.extend({
  groupId: z.string().startsWith('shape:'),
})

export type UngroupInput = z.infer<typeof UngroupInputSchema>

export const AlignInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(2),
  mode: z.enum(['left', 'right', 'top', 'bottom', 'centerX', 'centerY']),
})

export type AlignInput = z.infer<typeof AlignInputSchema>

export const DistributeInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(3),
  axis: z.enum(['x', 'y']),
})

export type DistributeInput = z.infer<typeof DistributeInputSchema>

export const SetStyleInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(1),
  stylePatch: StyleSchema,
})

export type SetStyleInput = z.infer<typeof SetStyleInputSchema>

export const BringToFrontInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(1),
})

export type BringToFrontInput = z.infer<typeof BringToFrontInputSchema>

export const SendToBackInputSchema = ProvenanceInputSchema.extend({
  ids: z.array(z.string().startsWith('shape:')).min(1),
})

export type SendToBackInput = z.infer<typeof SendToBackInputSchema>

// ============================================================================
// Coordination Tool Inputs
// ============================================================================

export const AddCommentInputSchema = ProvenanceInputSchema.extend({
  targetShapeId: z.string().startsWith('shape:').optional(),
  targetBBox: BBoxSchema.optional(),
  severity: z.enum(['note', 'warn', 'blocker']),
  text: z.string().min(1),
})

export type AddCommentInput = z.infer<typeof AddCommentInputSchema>

export const ResolveCommentInputSchema = ProvenanceInputSchema.extend({
  commentId: z.string().startsWith('comment:'),
})

export type ResolveCommentInput = z.infer<typeof ResolveCommentInputSchema>

export const SetTaskMarkerInputSchema = ProvenanceInputSchema.extend({
  bbox: BBoxSchema,
  status: z.enum(['todo', 'doing', 'review', 'done']),
  description: z.string().optional(),
})

export type SetTaskMarkerInput = z.infer<typeof SetTaskMarkerInputSchema>

export const SignalReadyInputSchema = ProvenanceInputSchema.extend({})

export type SignalReadyInput = z.infer<typeof SignalReadyInputSchema>

