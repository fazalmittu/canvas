export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogContext {
  docId?: string
  agentId?: string
  opId?: string
  txId?: string
  revision?: number
  toolName?: string
  durationMs?: number
  [key: string]: unknown
}

export interface Logger {
  debug(message: string, context?: LogContext): void
  info(message: string, context?: LogContext): void
  warn(message: string, context?: LogContext): void
  error(message: string, context?: LogContext): void
  child(context: LogContext): Logger
}

function formatMessage(level: LogLevel, message: string, context?: LogContext): string {
  const timestamp = new Date().toISOString()
  const contextStr = context ? ` ${JSON.stringify(context)}` : ''
  return `[${timestamp}] ${level.toUpperCase()}: ${message}${contextStr}`
}

class ConsoleLogger implements Logger {
  private baseContext: LogContext

  constructor(baseContext: LogContext = {}) {
    this.baseContext = baseContext
  }

  private mergeContext(context?: LogContext): LogContext {
    return { ...this.baseContext, ...context }
  }

  debug(message: string, context?: LogContext): void {
    console.debug(formatMessage('debug', message, this.mergeContext(context)))
  }

  info(message: string, context?: LogContext): void {
    console.info(formatMessage('info', message, this.mergeContext(context)))
  }

  warn(message: string, context?: LogContext): void {
    console.warn(formatMessage('warn', message, this.mergeContext(context)))
  }

  error(message: string, context?: LogContext): void {
    console.error(formatMessage('error', message, this.mergeContext(context)))
  }

  child(context: LogContext): Logger {
    return new ConsoleLogger(this.mergeContext(context))
  }
}

export function createLogger(context?: LogContext): Logger {
  return new ConsoleLogger(context)
}

export const logger = createLogger()

