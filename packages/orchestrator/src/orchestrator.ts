import { createDocId, createLogger, type Logger } from '@canvas/shared'
import { CanvasStore } from '@canvas/core'
import type { AgentLLM } from './llm/interface.js'
import { LeadAgent } from './lead.js'
import type { OrchestratorConfig, OrchestrationState, LeadPlan, CritiqueResult } from './types.js'
import { DEFAULT_ORCHESTRATOR_CONFIG } from './types.js'

// ============================================================================
// Orchestrator - Top-level entry point
// ============================================================================

export interface OrchestratorResult {
  docId: string
  success: boolean
  iterations: number
  plan: LeadPlan | null
  critiques: CritiqueResult[]
  snapshot: ReturnType<CanvasStore['getSnapshot']>
  transactionCount: number
  error?: string
}

export class Orchestrator {
  private llm: AgentLLM
  private config: OrchestratorConfig
  private logger: Logger
  private stores: Map<string, CanvasStore> = new Map()
  private state: OrchestrationState | null = null

  constructor(llm: AgentLLM, config: Partial<OrchestratorConfig> = {}) {
    this.llm = llm
    this.config = { ...DEFAULT_ORCHESTRATOR_CONFIG, ...config }
    this.logger = createLogger({ component: 'Orchestrator' })
  }

  // ============================================================================
  // Run a new drawing task
  // ============================================================================

  async run(userPrompt: string, existingDocId?: string): Promise<OrchestratorResult> {
    const docId = existingDocId ?? createDocId()
    this.logger.info('Starting orchestration', { docId, prompt: userPrompt })

    // Get or create store
    let store = this.stores.get(docId)
    if (!store) {
      store = new CanvasStore(docId)
      this.stores.set(docId, store)
    }

    // Initialize state
    this.state = {
      docId,
      userPrompt,
      status: 'planning',
      iteration: 0,
      workers: new Map(),
      critiques: [],
      transactionCount: 0,
      startedAt: new Date().toISOString(),
    }

    try {
      // Create and run LEAD agent
      const lead = new LeadAgent(this.llm, store, this.config)
      const result = await lead.run(userPrompt)

      this.state.status = result.success ? 'complete' : 'failed'
      this.state.completedAt = new Date().toISOString()
      this.state.leadPlan = lead.getPlan() ?? undefined
      this.state.critiques = lead.getCritiques()
      this.state.iteration = result.iterations

      return {
        docId,
        success: result.success,
        iterations: result.iterations,
        plan: lead.getPlan(),
        critiques: lead.getCritiques(),
        snapshot: store.getSnapshot(),
        transactionCount: store.getTransactionLog().length,
        error: result.error,
      }
    } catch (error) {
      this.state.status = 'failed'
      this.state.error = error instanceof Error ? error.message : String(error)
      this.state.completedAt = new Date().toISOString()

      return {
        docId,
        success: false,
        iterations: this.state.iteration,
        plan: null,
        critiques: [],
        snapshot: store.getSnapshot(),
        transactionCount: store.getTransactionLog().length,
        error: this.state.error,
      }
    }
  }

  // ============================================================================
  // Store Management
  // ============================================================================

  getStore(docId: string): CanvasStore | undefined {
    return this.stores.get(docId)
  }

  createStore(docId?: string): CanvasStore {
    const id = docId ?? createDocId()
    const store = new CanvasStore(id)
    this.stores.set(id, store)
    return store
  }

  deleteStore(docId: string): boolean {
    return this.stores.delete(docId)
  }

  // ============================================================================
  // State Access
  // ============================================================================

  getState(): OrchestrationState | null {
    return this.state ? { ...this.state } : null
  }

  getConfig(): OrchestratorConfig {
    return { ...this.config }
  }
}

