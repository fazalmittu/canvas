import { useState, useCallback, KeyboardEvent } from 'react'
import { useCanvasStore } from '../store/canvas'

export function PromptPanel() {
  const [prompt, setPrompt] = useState('')
  const { runAgents, isRunning, isConnected } = useCanvasStore()

  const handleSubmit = useCallback(async () => {
    if (!prompt.trim() || isRunning || !isConnected) return
    await runAgents(prompt.trim())
    setPrompt('')
  }, [prompt, runAgents, isRunning, isConnected])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        handleSubmit()
      }
    },
    [handleSubmit]
  )

  return (
    <div className="p-4">
      <h2 className="text-sm font-semibold text-canvas-muted uppercase tracking-wide mb-3">
        Prompt
      </h2>
      <div className="space-y-3">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Describe what you want the agents to draw..."
          disabled={isRunning || !isConnected}
          className="w-full h-28 px-3 py-2 bg-canvas-bg border border-canvas-border rounded-lg
                     text-canvas-text placeholder:text-canvas-muted resize-none
                     focus:outline-none focus:ring-2 focus:ring-canvas-accent focus:border-transparent
                     disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-canvas-muted">
            {isConnected ? '⌘+Enter to run' : 'Connecting...'}
          </span>
          <button
            onClick={handleSubmit}
            disabled={!prompt.trim() || isRunning || !isConnected}
            className="px-4 py-2 bg-canvas-accent text-white font-medium rounded-lg
                       hover:bg-blue-500 transition-colors
                       disabled:opacity-50 disabled:cursor-not-allowed
                       flex items-center gap-2"
          >
            {isRunning ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Running...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                Run Agents
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

