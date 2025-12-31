import { createLogger, createOpId, createAgentId, type Logger, type BBox } from '@canvas/shared'
import { CanvasStore } from '@canvas/core'
import { CanvasToolsAPI } from '@canvas/tools'
import type { AgentLLM } from './llm/interface.js'
import type { AgentContext, LeadPlan, CritiqueResult, OrchestratorConfig } from './types.js'
import { WorkerAgent } from './worker.js'
import { Critic } from './critic.js'
import { CadenceController } from './cadence.js'
import { createLeadPlan } from './planner.js'

// ============================================================================
// LEAD Agent - Orchestrates workers and critique loop
// ============================================================================

export class LeadAgent {
  private llm: AgentLLM
  private store: CanvasStore
  private tools: CanvasToolsAPI
  private config: OrchestratorConfig
  private logger: Logger
  private agentId: string
  private critic: Critic
  private cadence: CadenceController

  private plan: LeadPlan | null = null
  private workers: WorkerAgent[] = []
  private critiques: CritiqueResult[] = []

  constructor(
    llm: AgentLLM,
    store: CanvasStore,
    config: OrchestratorConfig
  ) {
    this.llm = llm
    this.store = store
    this.tools = new CanvasToolsAPI(store)
    this.config = config
    this.agentId = createAgentId()
    this.logger = createLogger({ agentId: this.agentId, role: 'lead' })
    this.critic = new Critic(llm)
    this.cadence = new CadenceController(config.cadence)
  }

  // ============================================================================
  // Run the full orchestration loop
  // ============================================================================

  async run(userPrompt: string): Promise<{
    success: boolean
    iterations: number
    finalCritique: CritiqueResult | null
    error?: string
  }> {
    this.logger.info('Starting orchestration', { prompt: userPrompt })

    try {
      // Phase 1: Planning
      await this.planPhase(userPrompt)

      if (!this.plan) {
        throw new Error('Failed to create plan')
      }

      // Create workers based on plan
      this.createWorkers()

      // Phase 2: Execute + Review loop
      let isComplete = false
      while (!isComplete && !this.cadence.shouldStop(this.store.getTransactionLog().length)) {
        // Run all workers in parallel
        await this.runWorkerPhase()

        // Wait for all workers to signal ready (with timeout)
        await this.waitForWorkers()

        // Run critique
        const critique = await this.runCritiquePhase(userPrompt)
        this.critiques.push(critique)

        this.cadence.recordReview()

        if (critique.isComplete) {
          this.logger.info('Completion criteria met!')
          isComplete = true
        } else {
          // Distribute directives to workers for next iteration
          this.updateWorkersWithCritique(critique)
        }
      }

      // Phase 3: Final polish (if max iterations reached)
      if (!isComplete) {
        this.logger.warn('Max iterations reached, running final polish')
        await this.runFinalPolish()
      }

      const finalCritique = this.critiques[this.critiques.length - 1] ?? null

      return {
        success: isComplete,
        iterations: this.cadence.getIteration(),
        finalCritique,
      }
    } catch (error) {
      this.logger.error('Orchestration failed', { error: String(error) })
      return {
        success: false,
        iterations: this.cadence.getIteration(),
        finalCritique: null,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }

  // ============================================================================
  // Planning Phase
  // ============================================================================

  private async planPhase(userPrompt: string): Promise<void> {
    this.logger.info('Running plan phase')

    // Define target canvas area
    const targetBBox: BBox = {
      x: 0,
      y: 0,
      w: 1000,
      h: 800,
    }

    this.plan = await createLeadPlan(
      userPrompt,
      targetBBox,
      this.config.maxWorkers,
      this.llm
    )

    this.logger.info('Plan created', {
      strategy: this.plan.strategy,
      workers: this.plan.workerCount,
    })

    // Create task markers for each assignment
    for (const assignment of this.plan.assignments) {
      if (assignment.bbox) {
        this.tools.setTaskMarker({
          opId: createOpId(),
          agentId: this.agentId,
          bbox: assignment.bbox,
          status: 'todo',
          description: assignment.goal,
        })
      }
    }
  }

  // ============================================================================
  // Create Workers
  // ============================================================================

  private createWorkers(): void {
    if (!this.plan) return

    const pageId = this.store.getDefaultPageId()

    for (const assignment of this.plan.assignments) {
      const context: AgentContext = {
        agentId: assignment.workerId,
        role: 'worker',
        docId: this.store.getDocId(),
        pageId,
        userPrompt: assignment.goal,
        systemPrompt: '', // Set in worker
        assignment,
        critiques: [],
        iteration: 0,
        maxIterations: this.config.cadence.maxIterations,
      }

      const worker = new WorkerAgent(this.llm, this.tools, context)
      this.workers.push(worker)
    }

    this.logger.info(`Created ${this.workers.length} workers`)
  }

  // ============================================================================
  // Worker Phase
  // ============================================================================

  private async runWorkerPhase(): Promise<void> {
    this.logger.info('Running worker phase')

    // Clear ready signals
    this.tools.clearReadySignals()

    // Run all workers in parallel
    const results = await Promise.all(
      this.workers.map(async (worker) => {
        try {
          return await worker.run()
        } catch (error) {
          this.logger.error('Worker failed', { error: String(error) })
          return null
        }
      })
    )

    this.logger.info('Worker phase complete', {
      successful: results.filter((r) => r !== null).length,
    })
  }

  // ============================================================================
  // Wait for Workers
  // ============================================================================

  private async waitForWorkers(): Promise<void> {
    const startTime = Date.now()
    const timeout = this.config.workerTimeout

    while (Date.now() - startTime < timeout) {
      const readyAgents = this.tools.getReadyAgents()
      if (readyAgents.length >= this.workers.length) {
        this.logger.debug('All workers signaled ready')
        return
      }

      // Small delay before checking again
      await new Promise((resolve) => setTimeout(resolve, 100))
    }

    this.logger.warn('Worker timeout reached, proceeding with available results')
  }

  // ============================================================================
  // Critique Phase
  // ============================================================================

  private async runCritiquePhase(userPrompt: string): Promise<CritiqueResult> {
    this.logger.info('Running critique phase')

    const critique = await this.critic.critique(
      this.store,
      this.plan!,
      userPrompt
    )

    // Add comments for issues
    for (const issue of critique.issues) {
      this.tools.addComment({
        opId: createOpId(),
        agentId: this.agentId,
        severity: issue.severity,
        text: issue.description,
        targetShapeId: issue.targetShapeId,
        targetBBox: issue.targetBBox,
      })
    }

    this.logger.info('Critique complete', {
      score: critique.overallScore,
      issues: critique.issues.length,
      isComplete: critique.isComplete,
    })

    return critique
  }

  // ============================================================================
  // Update Workers with Critique
  // ============================================================================

  private updateWorkersWithCritique(critique: CritiqueResult): void {
    // This would update worker contexts with new critiques
    // For now, workers will pick up comments from the canvas
    this.logger.debug('Workers updated with critique directives')
  }

  // ============================================================================
  // Final Polish
  // ============================================================================

  private async runFinalPolish(): Promise<void> {
    this.logger.info('Running final polish')

    // Run one more worker iteration focused on cleanup
    await this.runWorkerPhase()
    await this.waitForWorkers()
  }

  // ============================================================================
  // Getters
  // ============================================================================

  getPlan(): LeadPlan | null {
    return this.plan
  }

  getCritiques(): CritiqueResult[] {
    return [...this.critiques]
  }

  getIteration(): number {
    return this.cadence.getIteration()
  }
}

