import { useEffect, useRef } from 'react'
import { useCanvasStore } from '../store/canvas'

export function AgentConsole() {
  const { logs, clearLogs, iterations, isRunning, currentPrompt } = useCanvasStore()
  const scrollRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs])

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'error':
        return 'text-canvas-error'
      case 'warn':
        return 'text-canvas-warning'
      case 'info':
        return 'text-canvas-success'
      case 'debug':
        return 'text-canvas-muted'
      default:
        return 'text-canvas-text'
    }
  }

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'error':
        return '✕'
      case 'warn':
        return '⚠'
      case 'info':
        return '●'
      case 'debug':
        return '○'
      default:
        return '·'
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-canvas-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-canvas-muted uppercase tracking-wide">
            Console
          </h2>
          {isRunning && (
            <span className="px-2 py-0.5 text-xs bg-canvas-accent/20 text-canvas-accent rounded-full animate-pulse">
              Running
            </span>
          )}
          {!isRunning && iterations > 0 && (
            <span className="px-2 py-0.5 text-xs bg-canvas-success/20 text-canvas-success rounded-full">
              {iterations} iterations
            </span>
          )}
        </div>
        <button
          onClick={clearLogs}
          className="text-xs text-canvas-muted hover:text-canvas-text transition-colors"
        >
          Clear
        </button>
      </div>

      {/* Current task */}
      {currentPrompt && (
        <div className="px-4 py-2 bg-canvas-bg/50 border-b border-canvas-border">
          <span className="text-xs text-canvas-muted">Task: </span>
          <span className="text-xs text-canvas-text">{currentPrompt}</span>
        </div>
      )}

      {/* Logs */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-2 space-y-1 font-mono text-xs">
        {logs.length === 0 ? (
          <div className="text-canvas-muted text-center py-8">
            No logs yet. Run agents to see activity.
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="flex items-start gap-2 px-2 py-1 rounded hover:bg-canvas-bg/50 group"
            >
              <span className={`${getLevelColor(log.level)} flex-shrink-0`}>
                {getLevelIcon(log.level)}
              </span>
              <span className="text-canvas-muted flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                {new Date(log.timestamp).toLocaleTimeString()}
              </span>
              <span className="text-canvas-text flex-1">{log.message}</span>
              {log.agentId && (
                <span className="text-canvas-muted flex-shrink-0">
                  [{log.agentId.slice(6, 14)}]
                </span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Stats footer */}
      <div className="px-4 py-2 border-t border-canvas-border bg-canvas-bg/50 flex items-center justify-between text-xs text-canvas-muted">
        <span>{logs.length} log entries</span>
        <span>
          {logs.filter((l) => l.level === 'error').length} errors
          {' · '}
          {logs.filter((l) => l.level === 'warn').length} warnings
        </span>
      </div>
    </div>
  )
}

