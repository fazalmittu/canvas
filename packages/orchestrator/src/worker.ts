import { createOpId, createLogger, type Logger } from '@canvas/shared'
import { CanvasToolsAPI, ALL_TOOLS } from '@canvas/tools'
import type { AgentLLM, ConversationMessage } from './llm/interface.js'
import { parsePlanResponse, parseReflectionResponse } from './llm/interface.js'
import type { AgentContext, AgentPlan, AgentReflection, ToolCall } from './types.js'

// ============================================================================
// Worker Agent
// ============================================================================

export class WorkerAgent {
  private llm: AgentLLM
  private tools: CanvasToolsAPI
  private context: AgentContext
  private logger: Logger
  private conversationHistory: ConversationMessage[] = []
  private plan: AgentPlan | null = null

  constructor(llm: AgentLLM, tools: CanvasToolsAPI, context: AgentContext) {
    this.llm = llm
    this.tools = tools
    this.context = context
    this.logger = createLogger({ agentId: context.agentId })
  }

  // ============================================================================
  // Plan Phase
  // ============================================================================

  async runPlanPhase(): Promise<AgentPlan | null> {
    this.logger.info('Starting plan phase')

    const systemPrompt = this.buildPlanSystemPrompt()
    const userPrompt = this.buildPlanUserPrompt()

    const response = await this.llm.call({
      systemPrompt,
      userPrompt,
      responseFormat: 'json',
    })

    this.plan = parsePlanResponse(response)

    if (this.plan) {
      this.logger.info('Plan created', {
        steps: this.plan.steps.length,
        estimatedShapes: this.plan.estimatedTotalShapes,
      } as Record<string, unknown>)

      // Add to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: JSON.stringify(this.plan),
      })
    } else {
      this.logger.warn('Failed to parse plan from response')
    }

    return this.plan
  }

  private buildPlanSystemPrompt(): string {
    return `You are a drawing agent worker. Your job is to plan how to draw your assigned task.

You will receive:
- A goal describing what to draw
- Constraints you must follow
- An optional bounding box or layer assignment

You must output a JSON plan with this structure:
{
  "steps": [
    {
      "description": "What this step accomplishes",
      "toolCalls": ["toolName1", "toolName2"],
      "estimatedShapes": 5
    }
  ],
  "estimatedTotalShapes": 20,
  "approach": "Brief description of your overall approach"
}

DO NOT include any tool calls in this phase. Only plan.
DO NOT include any text outside the JSON.`
  }

  private buildPlanUserPrompt(): string {
    const assignment = this.context.assignment
    if (!assignment) {
      return `Goal: ${this.context.userPrompt}`
    }

    let prompt = `Goal: ${assignment.goal}\n\n`
    prompt += `Constraints:\n${assignment.constraints.map((c) => `- ${c}`).join('\n')}\n\n`

    if (assignment.bbox) {
      prompt += `Bounding Box: x=${assignment.bbox.x}, y=${assignment.bbox.y}, w=${assignment.bbox.w}, h=${assignment.bbox.h}\n`
    }

    if (assignment.layer) {
      prompt += `Layer: ${assignment.layer}\n`
    }

    if (assignment.styleGuidance) {
      prompt += `\nStyle Guidance: ${assignment.styleGuidance}\n`
    }

    // Include critiques if any
    if (this.context.critiques.length > 0) {
      prompt += `\nPrevious Issues to Address:\n`
      for (const critique of this.context.critiques) {
        prompt += `- [${critique.severity}] ${critique.description}\n`
      }
    }

    return prompt
  }

  // ============================================================================
  // Execute Phase
  // ============================================================================

  async runExecutePhase(): Promise<ToolCall[]> {
    this.logger.info('Starting execute phase')

    if (!this.plan) {
      this.logger.error('No plan available for execution')
      return []
    }

    const allToolCalls: ToolCall[] = []

    // Execute plan step by step
    for (const step of this.plan.steps) {
      this.logger.debug(`Executing step: ${step.description}`)

      const response = await this.llm.call({
        systemPrompt: this.buildExecuteSystemPrompt(),
        userPrompt: this.buildExecuteUserPrompt(step.description),
        conversationHistory: this.conversationHistory,
        tools: ALL_TOOLS,
        responseFormat: 'tool_calls',
      })

      console.log('[Worker] Execute response:', JSON.stringify({
        finishReason: response.finishReason,
        hasToolCalls: !!response.toolCalls,
        toolCallCount: response.toolCalls?.length ?? 0,
        content: response.content?.slice(0, 200),
      }))

      if (response.toolCalls && response.toolCalls.length > 0) {
        for (const toolCall of response.toolCalls) {
          const result = await this.executeToolCall(toolCall)
          allToolCalls.push(toolCall)

          // Add to conversation history
          this.conversationHistory.push({
            role: 'assistant',
            content: '',
            toolCalls: [toolCall],
          })
          this.conversationHistory.push({
            role: 'tool',
            toolCallId: toolCall.id,
            content: JSON.stringify(result),
          })
        }
      }
    }

    this.logger.info('Execute phase complete', { toolCalls: allToolCalls.length })
    return allToolCalls
  }

  private buildExecuteSystemPrompt(): string {
    return `You are a drawing agent worker in the EXECUTE phase. 
Use the available tools to draw shapes on the canvas.

RULES:
- Only output tool calls, no text
- Use the pageId: ${this.context.pageId}
- Stay within your assigned constraints
- Create shapes step by step
- Each tool call should accomplish one clear action

IMPORTANT - ALWAYS USE COLORS:
When creating shapes, ALWAYS include the "style" parameter with fill and stroke colors.
Example: { "style": { "fill": "#FF5733", "stroke": "#000000", "strokeWidth": 2 } }

Common colors for a sunset:
- Sky gradient: "#87CEEB" (light blue), "#FF7F50" (coral), "#FF4500" (orange red)
- Sun: "#FFD700" (gold), "#FFA500" (orange) 
- Clouds: "#FFC0CB" (pink), "#FFE4E1" (misty rose)
- Ground/silhouettes: "#1a1a1a" (dark), "#2d2d2d" (charcoal)`
  }

  private buildExecuteUserPrompt(stepDescription: string): string {
    return `Execute this step: ${stepDescription}

Use the appropriate drawing tools to accomplish this.`
  }

  private async executeToolCall(toolCall: ToolCall): Promise<unknown> {
    const opId = createOpId()
    const baseArgs = {
      opId,
      agentId: this.context.agentId,
      pageId: this.context.pageId,
    }

    const args = { ...baseArgs, ...toolCall.arguments } as Record<string, unknown>

    this.logger.debug(`Executing tool: ${toolCall.name}`, { args })

    // Route to appropriate tool method
    // Using 'as unknown as' to bypass strict type checking for dynamic tool routing
    switch (toolCall.name) {
      case 'createRect':
        return this.tools.createRect(args as unknown as Parameters<typeof this.tools.createRect>[0])
      case 'createEllipse':
        return this.tools.createEllipse(args as unknown as Parameters<typeof this.tools.createEllipse>[0])
      case 'createText':
        return this.tools.createText(args as unknown as Parameters<typeof this.tools.createText>[0])
      case 'createPath':
        return this.tools.createPath(args as unknown as Parameters<typeof this.tools.createPath>[0])
      case 'createArrow':
        return this.tools.createArrow(args as unknown as Parameters<typeof this.tools.createArrow>[0])
      case 'updateShape':
        return this.tools.updateShape(args as unknown as Parameters<typeof this.tools.updateShape>[0])
      case 'deleteShape':
        return this.tools.deleteShape(args as unknown as Parameters<typeof this.tools.deleteShape>[0])
      case 'setStyle':
        return this.tools.setStyle(args as unknown as Parameters<typeof this.tools.setStyle>[0])
      case 'groupShapes':
        return this.tools.groupShapes(args as unknown as Parameters<typeof this.tools.groupShapes>[0])
      case 'ungroup':
        return this.tools.ungroup(args as unknown as Parameters<typeof this.tools.ungroup>[0])
      case 'align':
        return this.tools.align(args as unknown as Parameters<typeof this.tools.align>[0])
      case 'distribute':
        return this.tools.distribute(args as unknown as Parameters<typeof this.tools.distribute>[0])
      case 'bringToFront':
        return this.tools.bringToFront(args as unknown as Parameters<typeof this.tools.bringToFront>[0])
      case 'sendToBack':
        return this.tools.sendToBack(args as unknown as Parameters<typeof this.tools.sendToBack>[0])
      case 'addComment':
        return this.tools.addComment(args as unknown as Parameters<typeof this.tools.addComment>[0])
      case 'resolveComment':
        return this.tools.resolveComment(args as unknown as Parameters<typeof this.tools.resolveComment>[0])
      case 'signalReady':
        return this.tools.signalReady(args as unknown as Parameters<typeof this.tools.signalReady>[0])
      case 'getDocumentSummary':
        return this.tools.getDocumentSummary()
      case 'getShapes':
        return this.tools.getShapes(toolCall.arguments as Parameters<typeof this.tools.getShapes>[0])
      case 'getUnresolvedComments':
        return this.tools.getUnresolvedComments()
      default:
        this.logger.warn(`Unknown tool: ${toolCall.name}`)
        return { status: 'error', error: `Unknown tool: ${toolCall.name}` }
    }
  }

  // ============================================================================
  // Reflect Phase
  // ============================================================================

  async runReflectPhase(): Promise<AgentReflection> {
    this.logger.info('Starting reflect phase')

    // Get current document state
    const summary = this.tools.getDocumentSummary()
    const comments = this.tools.getUnresolvedComments()

    const summaryResult = summary.status === 'ok' ? summary.result : null
    const commentsResult = comments.status === 'ok' ? comments.result : []

    const response = await this.llm.call({
      systemPrompt: this.buildReflectSystemPrompt(),
      userPrompt: this.buildReflectUserPrompt(summaryResult, commentsResult),
      responseFormat: 'json',
    })

    const reflection = parseReflectionResponse(response) ?? {
      ready: true,
      notes: 'Unable to parse reflection, assuming ready',
    }

    // Signal ready if reflection says so
    if (reflection.ready) {
      this.tools.signalReady({
        opId: createOpId(),
        agentId: this.context.agentId,
      })
    }

    this.logger.info('Reflect phase complete', { ready: reflection.ready })
    return reflection
  }

  private buildReflectSystemPrompt(): string {
    return `You are a drawing agent worker in the REFLECT phase.
Review your work and determine if you are ready for review.

Output a JSON object:
{
  "ready": true/false,
  "notes": "Optional notes about what was done or issues found",
  "issuesFound": [
    { "description": "...", "severity": "note|warn|blocker" }
  ]
}

Set ready=true if you believe your assigned task is complete.
Set ready=false if you need to do more work.

DO NOT include any text outside the JSON.`
  }

  private buildReflectUserPrompt(
    summary: unknown,
    comments: unknown[]
  ): string {
    let prompt = `Review your work:\n\n`
    prompt += `Document Summary:\n${JSON.stringify(summary, null, 2)}\n\n`

    if (comments && comments.length > 0) {
      prompt += `Unresolved Comments:\n`
      for (const comment of comments) {
        const c = comment as { severity: string; text: string }
        prompt += `- [${c.severity}] ${c.text}\n`
      }
    }

    prompt += `\nYour original goal: ${this.context.assignment?.goal ?? this.context.userPrompt}\n`
    prompt += `\nDid you complete your assigned task?`

    return prompt
  }

  // ============================================================================
  // Full Run
  // ============================================================================

  async run(): Promise<{ plan: AgentPlan | null; toolCalls: ToolCall[]; reflection: AgentReflection }> {
    const plan = await this.runPlanPhase()
    const toolCalls = await this.runExecutePhase()
    const reflection = await this.runReflectPhase()

    return { plan, toolCalls, reflection }
  }
}

