import { createDocId, createLogger, type Logger } from '@canvas/shared'
import { CanvasStore, type Snapshot, type Transaction } from '@canvas/core'
import { CanvasToolsAPI } from '@canvas/tools'
import { Orchestrator, type AgentLLM, type OrchestratorResult } from '@canvas/orchestrator'
import type { WebSocket } from 'ws'

// ============================================================================
// Room - A document with connected clients
// ============================================================================

export interface Room {
  docId: string
  store: CanvasStore
  tools: CanvasToolsAPI
  clients: Set<WebSocket>
  createdAt: string
  lastActivityAt: string
}

// ============================================================================
// Room Manager
// ============================================================================

export class RoomManager {
  private rooms: Map<string, Room> = new Map()
  private orchestrator: Orchestrator | null = null
  private logger: Logger

  constructor(llm: AgentLLM | null) {
    this.logger = createLogger({ component: 'RoomManager' })
    if (llm) {
      this.orchestrator = new Orchestrator(llm)
    }
  }

  // ============================================================================
  // Room Management
  // ============================================================================

  createRoom(docId?: string, title?: string): Room {
    const id = docId ?? createDocId()

    if (this.rooms.has(id)) {
      throw new Error(`Room ${id} already exists`)
    }

    const store = new CanvasStore(id)
    const tools = new CanvasToolsAPI(store)

    const room: Room = {
      docId: id,
      store,
      tools,
      clients: new Set(),
      createdAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
    }

    this.rooms.set(id, room)
    this.logger.info('Room created', { docId: id })

    return room
  }

  getRoom(docId: string): Room | undefined {
    return this.rooms.get(docId)
  }

  getOrCreateRoom(docId: string): Room {
    let room = this.rooms.get(docId)
    if (!room) {
      room = this.createRoom(docId)
    }
    return room
  }

  deleteRoom(docId: string): boolean {
    const room = this.rooms.get(docId)
    if (room) {
      // Disconnect all clients
      for (const client of room.clients) {
        client.close(1000, 'Room deleted')
      }
      this.rooms.delete(docId)
      this.logger.info('Room deleted', { docId })
      return true
    }
    return false
  }

  listRooms(): { docId: string; clientCount: number; createdAt: string }[] {
    return [...this.rooms.values()].map((room) => ({
      docId: room.docId,
      clientCount: room.clients.size,
      createdAt: room.createdAt,
    }))
  }

  // ============================================================================
  // Client Management
  // ============================================================================

  joinRoom(docId: string, client: WebSocket): Room {
    const room = this.getOrCreateRoom(docId)
    room.clients.add(client)
    room.lastActivityAt = new Date().toISOString()
    this.logger.debug('Client joined room', { docId, clients: room.clients.size })
    return room
  }

  leaveRoom(docId: string, client: WebSocket): void {
    const room = this.rooms.get(docId)
    if (room) {
      room.clients.delete(client)
      this.logger.debug('Client left room', { docId, clients: room.clients.size })
    }
  }

  // ============================================================================
  // Broadcasting
  // ============================================================================

  broadcast(room: Room, message: unknown, exclude?: WebSocket): void {
    const data = JSON.stringify(message)
    for (const client of room.clients) {
      if (client !== exclude && client.readyState === 1) {
        client.send(data)
      }
    }
  }

  broadcastTransaction(room: Room, transaction: Transaction): void {
    this.broadcast(room, {
      type: 'tx',
      revision: room.store.getRevision(),
      tx: transaction,
    })
  }

  // ============================================================================
  // Snapshot Access
  // ============================================================================

  getSnapshot(docId: string): Snapshot | null {
    const room = this.rooms.get(docId)
    return room ? room.store.getSnapshot() : null
  }

  getTransactionsSince(docId: string, revision: number): Transaction[] {
    const room = this.rooms.get(docId)
    return room ? room.store.getTransactionsSince(revision) : []
  }

  // ============================================================================
  // Agent Orchestration
  // ============================================================================

  async runAgents(docId: string, prompt: string): Promise<OrchestratorResult | null> {
    if (!this.orchestrator) {
      this.logger.error('Orchestrator not available - OPENAI_API_KEY not set')
      return null
    }

    const room = this.getOrCreateRoom(docId)

    this.logger.info('Starting agent orchestration', { docId, prompt })

    // Get or create the store from orchestrator
    let store = this.orchestrator.getStore(docId)
    if (!store) {
      store = this.orchestrator.createStore(docId)
    }

    // Subscribe to real-time transaction updates
    const unsubscribe = store.onTransaction((tx, snapshot) => {
      this.logger.debug('Broadcasting transaction', { 
        txId: tx.txId, 
        revision: snapshot.revision,
        shapes: Object.keys(snapshot.records.shapes).length 
      })
      this.broadcast(room, {
        type: 'snapshot',
        revision: snapshot.revision,
        snapshot: snapshot,
      })
    })

    try {
      // Run orchestrator
      const result = await this.orchestrator.run(prompt, docId)

      // Update room with orchestrator's store
      room.store = store
      room.tools = new CanvasToolsAPI(store)

      // Broadcast final snapshot
      this.broadcast(room, {
        type: 'snapshot',
        revision: store.getRevision(),
        snapshot: store.getSnapshot(),
      })

      return result
    } finally {
      // Cleanup listener
      unsubscribe()
    }
  }

  hasOrchestrator(): boolean {
    return this.orchestrator !== null
  }
}

