import { z } from 'zod'
import type { RecordId } from './ids.js'

// ============================================================================
// Provenance - Tracks who made what change and why
// ============================================================================

export const ProvenanceSchema = z.object({
  agentId: z.string(),
  opId: z.string(),
  reason: z.string().optional(),
  timestamp: z.string().datetime(),
})

export type Provenance = z.infer<typeof ProvenanceSchema>

// ============================================================================
// Shape Types - Limited scope per TDD
// ============================================================================

export const ShapeTypeSchema = z.enum([
  'rect',
  'ellipse',
  'arrow',
  'path',
  'text',
  'image',
  'group',
])

export type ShapeType = z.infer<typeof ShapeTypeSchema>

// ============================================================================
// Style - Common styling for shapes
// ============================================================================

export const StyleSchema = z.object({
  stroke: z.string().optional(),
  fill: z.string().optional(),
  strokeWidth: z.number().positive().optional(),
  opacity: z.number().min(0).max(1).optional(),
  font: z.string().optional(),
  fontSize: z.number().positive().optional(),
})

export type Style = z.infer<typeof StyleSchema>

// ============================================================================
// Bounding Box
// ============================================================================

export const BBoxSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().positive(),
  h: z.number().positive(),
})

export type BBox = z.infer<typeof BBoxSchema>

// ============================================================================
// Point
// ============================================================================

export const PointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
})

export type Point = z.infer<typeof PointSchema>

// ============================================================================
// Agent Role
// ============================================================================

export const AgentRoleSchema = z.enum(['lead', 'worker'])

export type AgentRole = z.infer<typeof AgentRoleSchema>

// ============================================================================
// Agent Phase
// ============================================================================

export const AgentPhaseSchema = z.enum(['plan', 'execute', 'reflect'])

export type AgentPhase = z.infer<typeof AgentPhaseSchema>

// ============================================================================
// Task Status
// ============================================================================

export const TaskStatusSchema = z.enum(['todo', 'doing', 'review', 'done'])

export type TaskStatus = z.infer<typeof TaskStatusSchema>

// ============================================================================
// Comment Severity
// ============================================================================

export const CommentSeveritySchema = z.enum(['note', 'warn', 'blocker'])

export type CommentSeverity = z.infer<typeof CommentSeveritySchema>

// ============================================================================
// Document Metadata
// ============================================================================

export interface DocumentMeta {
  id: RecordId<'doc'>
  title: string
  createdAt: string
  updatedAt: string
  schemaVersion: number
  headRevision: number
}

// ============================================================================
// Worker Assignment
// ============================================================================

export const WorkerAssignmentSchema = z.object({
  workerId: z.string(),
  goal: z.string(),
  constraints: z.array(z.string()),
  bbox: BBoxSchema.optional(),
  layer: z.string().optional(),
  styleGuidance: z.string().optional(),
})

export type WorkerAssignment = z.infer<typeof WorkerAssignmentSchema>

// ============================================================================
// Critique Issue
// ============================================================================

export const CritiqueIssueSchema = z.object({
  id: z.string(),
  severity: CommentSeveritySchema,
  description: z.string(),
  targetShapeId: z.string().optional(),
  targetBBox: BBoxSchema.optional(),
  assignedTo: z.string().optional(),
  resolved: z.boolean().default(false),
})

export type CritiqueIssue = z.infer<typeof CritiqueIssueSchema>

// ============================================================================
// Completion Criteria
// ============================================================================

export const CompletionCriteriaSchema = z.object({
  requiredElements: z.array(z.string()),
  minFontSize: z.number().optional(),
  maxBBox: BBoxSchema.optional(),
  allowedColors: z.array(z.string()).optional(),
  allowedStrokeWidths: z.array(z.number()).optional(),
})

export type CompletionCriteria = z.infer<typeof CompletionCriteriaSchema>

// ============================================================================
// Decomposition Strategy
// ============================================================================

export const DecompositionStrategySchema = z.enum(['spatial', 'layer', 'semantic'])

export type DecompositionStrategy = z.infer<typeof DecompositionStrategySchema>

// ============================================================================
// Cadence Config
// ============================================================================

export const CadenceConfigSchema = z.object({
  reviewEveryMs: z.number().positive().optional(),
  reviewEveryTx: z.number().positive().optional(),
  maxIterations: z.number().positive().default(12),
  maxTotalTx: z.number().positive().default(500),
})

export type CadenceConfig = z.infer<typeof CadenceConfigSchema>

