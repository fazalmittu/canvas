import { useState, useEffect, useCallback } from 'react'
import { CanvasEditor } from './components/CanvasEditor'
import { PromptPanel } from './components/PromptPanel'
import { AgentConsole } from './components/AgentConsole'
import { useCanvasStore } from './store/canvas'

export default function App() {
  const [showConsole, setShowConsole] = useState(true)
  const { docId, connect, isConnected, isLoading, error } = useCanvasStore()

  useEffect(() => {
    // Create or join a document on load
    const initDoc = async () => {
      const urlParams = new URLSearchParams(window.location.search)
      const existingDocId = urlParams.get('doc')

      if (existingDocId) {
        await connect(existingDocId)
      } else {
        // Create new document
        try {
          const response = await fetch('/api/docs', { method: 'POST' })
          const data = await response.json()
          await connect(data.docId)
          // Update URL
          window.history.pushState({}, '', `?doc=${data.docId}`)
        } catch (e) {
          console.error('Failed to create document', e)
        }
      }
    }

    initDoc()
  }, [connect])

  const handleToggleConsole = useCallback(() => {
    setShowConsole((prev) => !prev)
  }, [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-canvas-bg">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-canvas-accent mx-auto mb-4" />
          <p className="text-canvas-muted">Connecting to canvas...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-canvas-bg">
        <div className="text-center">
          <div className="text-canvas-error text-xl mb-2">Connection Error</div>
          <p className="text-canvas-muted">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-canvas-accent text-white rounded-lg hover:bg-blue-500 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-canvas-bg">
      {/* Main Canvas Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="h-14 px-4 flex items-center justify-between border-b border-canvas-border bg-canvas-surface">
          <div className="flex items-center gap-3">
            <svg className="w-8 h-8" viewBox="0 0 100 100">
              <rect x="10" y="10" width="80" height="80" rx="8" fill="#1a1a1a" stroke="#60a5fa" strokeWidth="3"/>
              <circle cx="35" cy="35" r="10" fill="#4ade80"/>
              <rect x="50" y="50" width="30" height="30" rx="4" fill="#fbbf24"/>
              <line x1="25" y1="70" x2="45" y2="45" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round"/>
            </svg>
            <span className="font-semibold text-lg">Canvas Agents</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm">
              <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-canvas-success' : 'bg-canvas-error'}`} />
              <span className="text-canvas-muted font-mono text-xs">
                {docId ? docId.slice(4, 12) : 'No doc'}
              </span>
            </div>
            <button
              onClick={handleToggleConsole}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                showConsole
                  ? 'bg-canvas-accent text-white'
                  : 'bg-canvas-surface border border-canvas-border text-canvas-text hover:bg-canvas-border'
              }`}
            >
              Console
            </button>
          </div>
        </header>

        {/* Canvas */}
        <div className="flex-1 relative">
          <CanvasEditor />
        </div>
      </div>

      {/* Side Panel */}
      <div
        className={`flex flex-col border-l border-canvas-border bg-canvas-surface transition-all duration-300 ${
          showConsole ? 'w-96' : 'w-0 overflow-hidden'
        }`}
      >
        {/* Prompt Panel */}
        <div className="border-b border-canvas-border">
          <PromptPanel />
        </div>

        {/* Agent Console */}
        <div className="flex-1 overflow-hidden">
          <AgentConsole />
        </div>
      </div>
    </div>
  )
}

