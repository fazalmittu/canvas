import type { FastifyInstance } from 'fastify'
import { createDocId } from '@canvas/shared'
import type { RoomManager } from '../rooms/manager.js'

export function registerDocRoutes(fastify: FastifyInstance, roomManager: RoomManager) {
  // Create new document
  fastify.post('/docs', async (request, reply) => {
    const body = request.body as { title?: string } | undefined
    const docId = createDocId()

    const room = roomManager.createRoom(docId, body?.title)

    return {
      docId: room.docId,
      createdAt: room.createdAt,
    }
  })

  // List documents
  fastify.get('/docs', async () => {
    return { docs: roomManager.listRooms() }
  })

  // Get document metadata
  fastify.get<{ Params: { id: string } }>('/docs/:id', async (request, reply) => {
    const { id } = request.params
    const room = roomManager.getRoom(id)

    if (!room) {
      return reply.status(404).send({ error: 'Document not found' })
    }

    const summary = room.store.getDocumentSummary()

    return {
      ...summary,
      createdAt: room.createdAt,
      lastActivityAt: room.lastActivityAt,
    }
  })

  // Get document snapshot
  fastify.get<{ Params: { id: string } }>('/docs/:id/snapshot', async (request, reply) => {
    const { id } = request.params
    const snapshot = roomManager.getSnapshot(id)

    if (!snapshot) {
      return reply.status(404).send({ error: 'Document not found' })
    }

    return { snapshot }
  })

  // Get transactions since revision
  fastify.get<{
    Params: { id: string }
    Querystring: { sinceRevision?: string }
  }>('/docs/:id/diff', async (request, reply) => {
    const { id } = request.params
    const sinceRevision = parseInt(request.query.sinceRevision ?? '0', 10)

    const room = roomManager.getRoom(id)
    if (!room) {
      return reply.status(404).send({ error: 'Document not found' })
    }

    const transactions = roomManager.getTransactionsSince(id, sinceRevision)

    return {
      transactions,
      currentRevision: room.store.getRevision(),
    }
  })

  // Delete document
  fastify.delete<{ Params: { id: string } }>('/docs/:id', async (request, reply) => {
    const { id } = request.params
    const deleted = roomManager.deleteRoom(id)

    if (!deleted) {
      return reply.status(404).send({ error: 'Document not found' })
    }

    return { deleted: true }
  })

  // Run agents on document
  fastify.post<{
    Params: { id: string }
    Body: { prompt: string }
  }>('/docs/:id/run', async (request, reply) => {
    const { id } = request.params
    const { prompt } = request.body

    if (!prompt) {
      return reply.status(400).send({ error: 'Prompt is required' })
    }

    if (!roomManager.hasOrchestrator()) {
      return reply.status(503).send({ error: 'Agent orchestration not available - OPENAI_API_KEY not set' })
    }

    const result = await roomManager.runAgents(id, prompt)

    if (!result) {
      return reply.status(500).send({ error: 'Failed to run agents' })
    }

    return {
      success: result.success,
      docId: result.docId,
      iterations: result.iterations,
      transactionCount: result.transactionCount,
      error: result.error,
    }
  })
}

