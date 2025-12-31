import OpenAI from 'openai'
import type { AgentLLM, AgentPrompt, AgentResponse, ConversationMessage } from './interface.js'
import { toOpenAIFunctions } from '@canvas/tools'
import type { ToolCall } from '../types.js'

// ============================================================================
// OpenAI GPT Adapter
// ============================================================================

export interface OpenAIConfig {
  apiKey: string
  model?: string
  temperature?: number
  maxTokens?: number
}

export class OpenAIGPTAdapter implements AgentLLM {
  private client: OpenAI
  private model: string
  private temperature: number
  private maxTokens: number

  constructor(config: OpenAIConfig) {
    this.client = new OpenAI({ apiKey: config.apiKey })
    this.model = config.model ?? 'gpt-4o'
    this.temperature = config.temperature ?? 0.7
    this.maxTokens = config.maxTokens ?? 4096
  }

  async call(input: AgentPrompt): Promise<AgentResponse> {
    const messages = this.buildMessages(input)

    const requestBody: OpenAI.ChatCompletionCreateParams = {
      model: this.model,
      messages,
      temperature: this.temperature,
      max_tokens: this.maxTokens,
    }

    // Add tools if provided and expecting tool calls
    if (input.tools && input.responseFormat === 'tool_calls') {
      requestBody.tools = toOpenAIFunctions(input.tools) as OpenAI.ChatCompletionTool[]
      // Force the model to use tools
      requestBody.tool_choice = 'required'
    }

    // Add JSON response format if requested
    if (input.responseFormat === 'json') {
      requestBody.response_format = { type: 'json_object' }
    }

    try {
      console.log('[OpenAI] Request:', JSON.stringify({
        model: requestBody.model,
        toolCount: requestBody.tools?.length ?? 0,
        toolChoice: requestBody.tool_choice,
        messageCount: requestBody.messages?.length ?? 0,
      }))
      
      const response = await this.client.chat.completions.create(requestBody)
      const parsed = this.parseResponse(response)
      
      console.log('[OpenAI] Response:', JSON.stringify({
        finishReason: parsed.finishReason,
        hasContent: !!parsed.content,
        toolCallCount: parsed.toolCalls?.length ?? 0,
        contentPreview: parsed.content?.slice(0, 100),
      }))
      
      return parsed
    } catch (error) {
      console.error('[OpenAI] Error:', error)
      return {
        content: error instanceof Error ? error.message : 'Unknown error',
        finishReason: 'error',
      }
    }
  }

  private buildMessages(input: AgentPrompt): OpenAI.ChatCompletionMessageParam[] {
    const messages: OpenAI.ChatCompletionMessageParam[] = []

    // System prompt
    messages.push({
      role: 'system',
      content: input.systemPrompt,
    })

    // Conversation history
    if (input.conversationHistory) {
      for (const msg of input.conversationHistory) {
        messages.push(this.convertMessage(msg))
      }
    }

    // User prompt
    messages.push({
      role: 'user',
      content: input.userPrompt,
    })

    return messages
  }

  private convertMessage(msg: ConversationMessage): OpenAI.ChatCompletionMessageParam {
    switch (msg.role) {
      case 'system':
        return { role: 'system', content: msg.content }
      case 'user':
        return { role: 'user', content: msg.content }
      case 'assistant':
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          return {
            role: 'assistant',
            content: msg.content || null,
            tool_calls: msg.toolCalls.map((tc) => ({
              id: tc.id,
              type: 'function' as const,
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.arguments),
              },
            })),
          }
        }
        return { role: 'assistant', content: msg.content }
      case 'tool':
        return {
          role: 'tool',
          tool_call_id: msg.toolCallId!,
          content: msg.content,
        }
      default:
        return { role: 'user', content: msg.content }
    }
  }

  private parseResponse(response: OpenAI.ChatCompletion): AgentResponse {
    const choice = response.choices[0]
    if (!choice) {
      return { finishReason: 'error', content: 'No response from model' }
    }

    const message = choice.message
    const toolCalls: ToolCall[] = []

    if (message.tool_calls) {
      for (const tc of message.tool_calls) {
        if (tc.type === 'function') {
          toolCalls.push({
            id: tc.id,
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments),
          })
        }
      }
    }

    return {
      content: message.content ?? undefined,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      finishReason: this.mapFinishReason(choice.finish_reason),
      usage: response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : undefined,
    }
  }

  private mapFinishReason(
    reason: string | null
  ): 'stop' | 'tool_calls' | 'length' | 'error' {
    switch (reason) {
      case 'stop':
        return 'stop'
      case 'tool_calls':
        return 'tool_calls'
      case 'length':
        return 'length'
      default:
        return 'error'
    }
  }
}

// ============================================================================
// Factory function
// ============================================================================

export function createOpenAIAdapter(apiKey: string, options?: Partial<OpenAIConfig>): AgentLLM {
  return new OpenAIGPTAdapter({ apiKey, ...options })
}

