import type { FastifyInstance } from 'fastify'
import { createOpId, isOk } from '@canvas/shared'
import type { RoomManager } from '../rooms/manager.js'

export function registerToolRoutes(fastify: FastifyInstance, roomManager: RoomManager) {
  // Execute a tool call on a document
  fastify.post<{
    Params: { id: string; toolName: string }
    Body: Record<string, unknown>
  }>('/docs/:id/tools/:toolName', async (request, reply) => {
    const { id, toolName } = request.params
    const payload = request.body ?? {}

    const room = roomManager.getRoom(id)
    if (!room) {
      return reply.status(404).send({ error: 'Document not found' })
    }

    // Add required fields if not present
    const opId = (payload.opId as string) ?? createOpId()
    const agentId = (payload.agentId as string) ?? 'http-client'

    const args = {
      ...payload,
      opId,
      agentId,
    }

    // Route to appropriate tool
    let result: unknown

    try {
      switch (toolName) {
        // Read tools
        case 'getDocumentSummary':
          result = room.tools.getDocumentSummary()
          break
        case 'getShapes':
          result = room.tools.getShapes(payload as Parameters<typeof room.tools.getShapes>[0])
          break
        case 'getShape':
          result = room.tools.getShape(payload.id as string)
          break
        case 'getComments':
          result = room.tools.getComments()
          break
        case 'getUnresolvedComments':
          result = room.tools.getUnresolvedComments()
          break
        case 'getTaskMarkers':
          result = room.tools.getTaskMarkers()
          break
        case 'diffSince':
          result = room.tools.diffSince(payload.revision as number)
          break

        // Write tools
        case 'createRect':
          result = room.tools.createRect(args as Parameters<typeof room.tools.createRect>[0])
          break
        case 'createEllipse':
          result = room.tools.createEllipse(args as Parameters<typeof room.tools.createEllipse>[0])
          break
        case 'createText':
          result = room.tools.createText(args as Parameters<typeof room.tools.createText>[0])
          break
        case 'createPath':
          result = room.tools.createPath(args as Parameters<typeof room.tools.createPath>[0])
          break
        case 'createArrow':
          result = room.tools.createArrow(args as Parameters<typeof room.tools.createArrow>[0])
          break
        case 'createShape':
          result = room.tools.createShape(args as Parameters<typeof room.tools.createShape>[0])
          break
        case 'updateShape':
          result = room.tools.updateShape(args as Parameters<typeof room.tools.updateShape>[0])
          break
        case 'deleteShape':
          result = room.tools.deleteShape(args as Parameters<typeof room.tools.deleteShape>[0])
          break
        case 'setStyle':
          result = room.tools.setStyle(args as Parameters<typeof room.tools.setStyle>[0])
          break
        case 'groupShapes':
          result = room.tools.groupShapes(args as Parameters<typeof room.tools.groupShapes>[0])
          break
        case 'ungroup':
          result = room.tools.ungroup(args as Parameters<typeof room.tools.ungroup>[0])
          break
        case 'align':
          result = room.tools.align(args as Parameters<typeof room.tools.align>[0])
          break
        case 'distribute':
          result = room.tools.distribute(args as Parameters<typeof room.tools.distribute>[0])
          break
        case 'bringToFront':
          result = room.tools.bringToFront(args as Parameters<typeof room.tools.bringToFront>[0])
          break
        case 'sendToBack':
          result = room.tools.sendToBack(args as Parameters<typeof room.tools.sendToBack>[0])
          break
        case 'addComment':
          result = room.tools.addComment(args as Parameters<typeof room.tools.addComment>[0])
          break
        case 'resolveComment':
          result = room.tools.resolveComment(args as Parameters<typeof room.tools.resolveComment>[0])
          break
        case 'setTaskMarker':
          result = room.tools.setTaskMarker(args as Parameters<typeof room.tools.setTaskMarker>[0])
          break
        case 'signalReady':
          result = room.tools.signalReady(args as Parameters<typeof room.tools.signalReady>[0])
          break

        default:
          return reply.status(400).send({ error: `Unknown tool: ${toolName}` })
      }

      // Broadcast to other clients if this was a write operation
      const writeTools = [
        'createRect', 'createEllipse', 'createText', 'createPath', 'createArrow',
        'createShape', 'updateShape', 'deleteShape', 'setStyle', 'groupShapes',
        'ungroup', 'align', 'distribute', 'bringToFront', 'sendToBack',
        'addComment', 'resolveComment', 'setTaskMarker',
      ]

      if (writeTools.includes(toolName)) {
        const txLog = room.store.getTransactionLog()
        const lastTx = txLog[txLog.length - 1]
        if (lastTx) {
          roomManager.broadcastTransaction(room, lastTx)
        }
      }

      return result
    } catch (error) {
      return reply.status(500).send({
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
        docRevision: room.store.getRevision(),
      })
    }
  })
}

