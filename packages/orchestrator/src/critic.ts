import { createLogger, createId, type Logger } from '@canvas/shared'
import type { CanvasStore } from '@canvas/core'
import type { AgentLLM } from './llm/interface.js'
import type { CritiqueResult, LeadPlan } from './types.js'
import type { CritiqueIssue } from '@canvas/shared'

// ============================================================================
// Critic - Evaluates canvas state and produces critique
// ============================================================================

export class Critic {
  private llm: AgentLLM
  private logger: Logger

  constructor(llm: AgentLLM) {
    this.llm = llm
    this.logger = createLogger({ component: 'Critic' })
  }

  // ============================================================================
  // Run Critique
  // ============================================================================

  async critique(
    store: CanvasStore,
    leadPlan: LeadPlan,
    userPrompt: string,
    previewImage?: string // Base64 PNG
  ): Promise<CritiqueResult> {
    this.logger.info('Running critique')

    const summary = store.getDocumentSummary()
    const shapes = store.getShapes()
    const unresolvedComments = store.getUnresolvedComments()

    const response = await this.llm.call({
      systemPrompt: this.buildSystemPrompt(leadPlan),
      userPrompt: this.buildUserPrompt(userPrompt, summary, shapes.length, unresolvedComments, previewImage),
      responseFormat: 'json',
    })

    try {
      const parsed = JSON.parse(response.content ?? '{}')
      return this.parseResponse(parsed, leadPlan)
    } catch (e) {
      this.logger.error('Failed to parse critique response', { error: String(e) })
      return {
        issues: [],
        overallScore: 50,
        isComplete: false,
        summary: 'Failed to generate critique',
        workerDirectives: new Map(),
      }
    }
  }

  private buildSystemPrompt(leadPlan: LeadPlan): string {
    return `You are a critique agent reviewing a collaborative drawing.

Your job is to:
1. Evaluate overall quality and completeness
2. Identify issues that need fixing
3. Provide specific directives for workers to address

Completion Criteria:
${JSON.stringify(leadPlan.completionCriteria, null, 2)}

Style Guidelines:
- Primary colors: ${leadPlan.styleGuidance.primaryColors.join(', ')}
- Stroke widths: ${leadPlan.styleGuidance.strokeWidths.join(', ')}

Output a JSON object:
{
  "overallScore": 0-100,
  "isComplete": true/false,
  "summary": "Brief summary of the current state",
  "issues": [
    {
      "description": "What's wrong",
      "severity": "note|warn|blocker",
      "targetShapeId": "optional shape id",
      "assignedTo": "optional worker id"
    }
  ],
  "workerDirectives": {
    "worker-id": ["directive 1", "directive 2"]
  }
}

severity levels:
- note: minor improvement suggestion
- warn: should be fixed but not blocking
- blocker: must be fixed before completion`
  }

  private buildUserPrompt(
    userPrompt: string,
    summary: ReturnType<CanvasStore['getDocumentSummary']>,
    shapeCount: number,
    unresolvedComments: ReturnType<CanvasStore['getUnresolvedComments']>,
    previewImage?: string
  ): string {
    let prompt = `Original Request: ${userPrompt}\n\n`

    prompt += `Document Summary:\n`
    prompt += `- Total shapes: ${summary.totalShapes}\n`
    prompt += `- Shape types: ${JSON.stringify(summary.shapeCounts)}\n`
    prompt += `- Bounding box: ${summary.boundingBox ? JSON.stringify(summary.boundingBox) : 'empty'}\n`
    prompt += `- Unresolved comments: ${summary.unresolvedComments}\n\n`

    if (unresolvedComments.length > 0) {
      prompt += `Existing Issues:\n`
      for (const comment of unresolvedComments) {
        prompt += `- [${comment.severity}] ${comment.text}\n`
      }
      prompt += '\n'
    }

    if (previewImage) {
      prompt += `[A preview image of the canvas is attached for visual review]\n\n`
    }

    prompt += `Evaluate the current state and provide your critique.`

    return prompt
  }

  private parseResponse(parsed: Record<string, unknown>, leadPlan: LeadPlan): CritiqueResult {
    const issues: CritiqueIssue[] = []

    if (Array.isArray(parsed.issues)) {
      for (const issue of parsed.issues) {
        if (typeof issue === 'object' && issue !== null) {
          issues.push({
            id: createId('critique'),
            severity: (issue as Record<string, unknown>).severity as 'note' | 'warn' | 'blocker' ?? 'note',
            description: String((issue as Record<string, unknown>).description ?? 'Unknown issue'),
            targetShapeId: (issue as Record<string, unknown>).targetShapeId as string | undefined,
            assignedTo: (issue as Record<string, unknown>).assignedTo as string | undefined,
            resolved: false,
          })
        }
      }
    }

    const workerDirectives = new Map<string, string[]>()
    if (typeof parsed.workerDirectives === 'object' && parsed.workerDirectives !== null) {
      for (const [workerId, directives] of Object.entries(parsed.workerDirectives as Record<string, unknown>)) {
        if (Array.isArray(directives)) {
          workerDirectives.set(workerId, directives.map(String))
        }
      }
    }

    // Check completion criteria
    const hasBlockers = issues.some((i) => i.severity === 'blocker')
    const meetsCompletion = this.checkCompletionCriteria(leadPlan, parsed)

    return {
      issues,
      overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : 50,
      isComplete: !hasBlockers && meetsCompletion && parsed.isComplete === true,
      summary: String(parsed.summary ?? 'No summary provided'),
      workerDirectives,
    }
  }

  private checkCompletionCriteria(leadPlan: LeadPlan, parsed: Record<string, unknown>): boolean {
    // For now, trust the LLM's assessment
    // In production, you'd add more rigorous checks here
    return parsed.isComplete === true
  }
}

