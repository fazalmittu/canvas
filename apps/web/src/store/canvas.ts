import { create } from 'zustand'

interface AgentLog {
  id: string
  timestamp: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  agentId?: string
  data?: unknown
}

interface CanvasState {
  // Connection state
  docId: string | null
  isConnected: boolean
  isLoading: boolean
  error: string | null

  // Document state
  revision: number
  snapshot: unknown | null

  // Agent state
  isRunning: boolean
  currentPrompt: string | null
  iterations: number
  logs: AgentLog[]

  // WebSocket
  ws: WebSocket | null

  // Actions
  connect: (docId: string) => Promise<void>
  disconnect: () => void
  runAgents: (prompt: string) => Promise<void>
  addLog: (log: Omit<AgentLog, 'id' | 'timestamp'>) => void
  clearLogs: () => void
  setSnapshot: (snapshot: unknown, revision: number) => void
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  // Initial state
  docId: null,
  isConnected: false,
  isLoading: false,
  error: null,
  revision: 0,
  snapshot: null,
  isRunning: false,
  currentPrompt: null,
  iterations: 0,
  logs: [],
  ws: null,

  connect: async (docId: string) => {
    set({ isLoading: true, error: null })

    try {
      // Connect WebSocket
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${wsProtocol}//${window.location.host}/ws`
      const ws = new WebSocket(wsUrl)

      ws.onopen = () => {
        // Join the room
        ws.send(JSON.stringify({
          type: 'join',
          docId,
          clientId: `client-${Date.now()}`,
        }))
      }

      ws.onmessage = (event) => {
        const message = JSON.parse(event.data)

        switch (message.type) {
          case 'snapshot':
            const shapeCount = message.snapshot?.records?.shapes 
              ? Object.keys(message.snapshot.records.shapes).length 
              : 0
            console.log('[Store] WebSocket snapshot received:', {
              revision: message.revision,
              shapeCount,
            })
            set({
              snapshot: message.snapshot,
              revision: message.revision,
              isConnected: true,
              isLoading: false,
            })
            get().addLog({
              level: 'info',
              message: `Document updated (revision ${message.revision}, ${shapeCount} shapes)`,
            })
            break

          case 'tx':
            set({ revision: message.revision })
            get().addLog({
              level: 'debug',
              message: `Transaction applied (revision ${message.revision})`,
              agentId: message.tx?.agentId,
            })
            break

          case 'error':
            get().addLog({
              level: 'error',
              message: message.message,
            })
            break
        }
      }

      ws.onerror = () => {
        set({ error: 'WebSocket connection failed', isLoading: false })
      }

      ws.onclose = () => {
        set({ isConnected: false })
        get().addLog({
          level: 'warn',
          message: 'Disconnected from server',
        })
      }

      set({ ws, docId })
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Connection failed',
        isLoading: false,
      })
    }
  },

  disconnect: () => {
    const { ws } = get()
    if (ws) {
      ws.close()
    }
    set({ ws: null, isConnected: false, docId: null })
  },

  runAgents: async (prompt: string) => {
    const { docId, addLog } = get()
    if (!docId) {
      addLog({ level: 'error', message: 'No document connected' })
      return
    }

    set({ isRunning: true, currentPrompt: prompt, iterations: 0 })
    addLog({ level: 'info', message: `Starting agents: "${prompt}"` })

    try {
      const response = await fetch(`/api/docs/${docId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      })

      const result = await response.json()

      if (result.success) {
        addLog({
          level: 'info',
          message: `Agents completed in ${result.iterations} iterations`,
        })
      } else {
        addLog({
          level: 'error',
          message: result.error || 'Agent run failed',
        })
      }

      set({ iterations: result.iterations })

      // Refresh snapshot
      const snapshotResponse = await fetch(`/api/docs/${docId}/snapshot`)
      const snapshotData = await snapshotResponse.json()
      console.log('[Store] Received snapshot after agent run:', {
        hasSnapshot: !!snapshotData.snapshot,
        revision: snapshotData.snapshot?.revision,
        shapeCount: snapshotData.snapshot?.records?.shapes ? Object.keys(snapshotData.snapshot.records.shapes).length : 0,
      })
      set({ snapshot: snapshotData.snapshot, revision: snapshotData.snapshot?.revision ?? 0 })

    } catch (error) {
      addLog({
        level: 'error',
        message: error instanceof Error ? error.message : 'Failed to run agents',
      })
    } finally {
      set({ isRunning: false })
    }
  },

  addLog: (log) => {
    const newLog: AgentLog = {
      ...log,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    }
    set((state) => ({
      logs: [...state.logs.slice(-99), newLog], // Keep last 100 logs
    }))
  },

  clearLogs: () => {
    set({ logs: [] })
  },

  setSnapshot: (snapshot, revision) => {
    set({ snapshot, revision })
  },
}))

