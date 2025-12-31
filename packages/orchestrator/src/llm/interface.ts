import type { ToolDefinition } from '@canvas/tools'
import type { ToolCall, AgentPlan, AgentReflection } from '../types.js'

// ============================================================================
// Agent Prompt - Input to LLM
// ============================================================================

export interface AgentPrompt {
  systemPrompt: string
  userPrompt: string
  conversationHistory?: ConversationMessage[]
  tools?: ToolDefinition[]
  responseFormat?: 'text' | 'json' | 'tool_calls'
}

export interface ConversationMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  toolCalls?: ToolCall[]
}

// ============================================================================
// Agent Response - Output from LLM
// ============================================================================

export interface AgentResponse {
  content?: string
  toolCalls?: ToolCall[]
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error'
  usage?: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

// ============================================================================
// LLM Interface - Provider abstraction
// ============================================================================

export interface AgentLLM {
  call(input: AgentPrompt): Promise<AgentResponse>
}

// ============================================================================
// Typed response parsers
// ============================================================================

export function parsePlanResponse(response: AgentResponse): AgentPlan | null {
  if (!response.content) return null

  try {
    // Try to extract JSON from the response
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/)
    const jsonStr = jsonMatch ? jsonMatch[1] : response.content

    const parsed = JSON.parse(jsonStr!)
    return parsed as AgentPlan
  } catch {
    return null
  }
}

export function parseReflectionResponse(response: AgentResponse): AgentReflection | null {
  if (!response.content) return null

  try {
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/)
    const jsonStr = jsonMatch ? jsonMatch[1] : response.content

    const parsed = JSON.parse(jsonStr!)
    return parsed as AgentReflection
  } catch {
    return null
  }
}

