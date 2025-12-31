import { z } from 'zod'
import type {
  BBox,
  WorkerAssignment,
  CritiqueIssue,
  CompletionCriteria,
  DecompositionStrategy,
  CadenceConfig,
  AgentRole,
  AgentPhase,
} from '@canvas/shared'

// ============================================================================
// Agent Context - What agents know about their task
// ============================================================================

export interface AgentContext {
  agentId: string
  role: AgentRole
  docId: string
  pageId: string
  userPrompt: string
  systemPrompt: string
  assignment?: WorkerAssignment
  critiques: CritiqueIssue[]
  iteration: number
  maxIterations: number
}

// ============================================================================
// Agent Plan - Output of planning phase
// ============================================================================

export const AgentPlanSchema = z.object({
  steps: z.array(
    z.object({
      description: z.string(),
      toolCalls: z.array(z.string()),
      estimatedShapes: z.number().optional(),
    })
  ),
  estimatedTotalShapes: z.number(),
  approach: z.string(),
})

export type AgentPlan = z.infer<typeof AgentPlanSchema>

// ============================================================================
// Agent Reflection - Output of reflect phase
// ============================================================================

export const AgentReflectionSchema = z.object({
  ready: z.boolean(),
  notes: z.string().optional(),
  issuesFound: z
    .array(
      z.object({
        description: z.string(),
        severity: z.enum(['note', 'warn', 'blocker']),
      })
    )
    .optional(),
})

export type AgentReflection = z.infer<typeof AgentReflectionSchema>

// ============================================================================
// Tool Call - What agents emit during execute phase
// ============================================================================

export interface ToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
}

// ============================================================================
// LEAD Plan - Decomposition output
// ============================================================================

export interface LeadPlan {
  strategy: DecompositionStrategy
  workerCount: number
  assignments: WorkerAssignment[]
  completionCriteria: CompletionCriteria
  styleGuidance: {
    primaryColors: string[]
    strokeWidths: number[]
    fonts: string[]
  }
}

// ============================================================================
// Critique Result
// ============================================================================

export interface CritiqueResult {
  issues: CritiqueIssue[]
  overallScore: number
  isComplete: boolean
  summary: string
  workerDirectives: Map<string, string[]>
}

// ============================================================================
// Orchestration State
// ============================================================================

export interface OrchestrationState {
  docId: string
  userPrompt: string
  status: 'planning' | 'executing' | 'reviewing' | 'complete' | 'failed'
  iteration: number
  leadPlan?: LeadPlan
  workers: Map<string, WorkerState>
  critiques: CritiqueResult[]
  transactionCount: number
  startedAt: string
  completedAt?: string
  error?: string
}

export interface WorkerState {
  agentId: string
  assignment: WorkerAssignment
  phase: AgentPhase
  ready: boolean
  plan?: AgentPlan
  reflection?: AgentReflection
}

// ============================================================================
// Orchestrator Config
// ============================================================================

export interface OrchestratorConfig {
  cadence: CadenceConfig
  maxWorkers: number
  workerTimeout: number
  defaultStyle: {
    stroke: string
    fill: string
    strokeWidth: number
  }
}

export const DEFAULT_ORCHESTRATOR_CONFIG: OrchestratorConfig = {
  cadence: {
    reviewEveryMs: 10000,
    maxIterations: 3,  // Reduced for faster iteration
    maxTotalTx: 500,
  },
  maxWorkers: 4,
  workerTimeout: 5000,  // 5 seconds instead of 60
  defaultStyle: {
    stroke: '#000000',
    fill: '#ffffff',
    strokeWidth: 2,
  },
}

