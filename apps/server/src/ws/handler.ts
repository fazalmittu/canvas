import type { FastifyInstance } from 'fastify'
import type { WebSocket } from 'ws'
import { createOpId, createLogger } from '@canvas/shared'
import type { RoomManager } from '../rooms/manager.js'

const logger = createLogger({ component: 'WebSocket' })

interface JoinMessage {
  type: 'join'
  docId: string
  clientId: string
}

interface ToolMessage {
  type: 'tool'
  opId: string
  agentId: string
  toolName: string
  payload: Record<string, unknown>
}

type ClientMessage = JoinMessage | ToolMessage

export function registerWebSocketHandler(fastify: FastifyInstance, roomManager: RoomManager) {
  fastify.register(async (fastify) => {
    fastify.get('/ws', { websocket: true }, (socket: WebSocket, req) => {
      let currentDocId: string | null = null
      let clientId: string | null = null

      logger.debug('WebSocket connection opened')

      socket.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString()) as ClientMessage

          switch (message.type) {
            case 'join': {
              currentDocId = message.docId
              clientId = message.clientId

              const room = roomManager.joinRoom(currentDocId, socket)

              // Send current snapshot
              socket.send(
                JSON.stringify({
                  type: 'snapshot',
                  revision: room.store.getRevision(),
                  snapshot: room.store.getSnapshot(),
                })
              )

              logger.info('Client joined', { docId: currentDocId, clientId })
              break
            }

            case 'tool': {
              if (!currentDocId) {
                socket.send(JSON.stringify({ type: 'error', code: 'NOT_JOINED', message: 'Must join a room first' }))
                return
              }

              const room = roomManager.getRoom(currentDocId)
              if (!room) {
                socket.send(JSON.stringify({ type: 'error', code: 'ROOM_NOT_FOUND', message: 'Room not found' }))
                return
              }

              const args = {
                ...message.payload,
                opId: message.opId ?? createOpId(),
                agentId: message.agentId ?? clientId ?? 'ws-client',
              }

              let result: unknown

              try {
                // Execute tool (simplified - in production use a proper router)
                const tools = room.tools
                switch (message.toolName) {
                  case 'createRect':
                    result = tools.createRect(args as Parameters<typeof tools.createRect>[0])
                    break
                  case 'createEllipse':
                    result = tools.createEllipse(args as Parameters<typeof tools.createEllipse>[0])
                    break
                  case 'createText':
                    result = tools.createText(args as Parameters<typeof tools.createText>[0])
                    break
                  case 'updateShape':
                    result = tools.updateShape(args as Parameters<typeof tools.updateShape>[0])
                    break
                  case 'deleteShape':
                    result = tools.deleteShape(args as Parameters<typeof tools.deleteShape>[0])
                    break
                  default:
                    socket.send(JSON.stringify({ type: 'error', code: 'UNKNOWN_TOOL', message: `Unknown tool: ${message.toolName}` }))
                    return
                }

                // Send result back to caller
                socket.send(
                  JSON.stringify({
                    type: 'toolResult',
                    opId: message.opId,
                    result,
                  })
                )

                // Broadcast transaction to other clients
                const txLog = room.store.getTransactionLog()
                const lastTx = txLog[txLog.length - 1]
                if (lastTx) {
                  roomManager.broadcast(
                    room,
                    {
                      type: 'tx',
                      revision: room.store.getRevision(),
                      tx: lastTx,
                    },
                    socket
                  )
                }
              } catch (error) {
                socket.send(
                  JSON.stringify({
                    type: 'error',
                    code: 'TOOL_ERROR',
                    message: error instanceof Error ? error.message : String(error),
                  })
                )
              }
              break
            }

            default:
              socket.send(JSON.stringify({ type: 'error', code: 'UNKNOWN_MESSAGE', message: 'Unknown message type' }))
          }
        } catch (error) {
          logger.error('Failed to process message', { error: String(error) })
          socket.send(JSON.stringify({ type: 'error', code: 'PARSE_ERROR', message: 'Failed to parse message' }))
        }
      })

      socket.on('close', () => {
        if (currentDocId) {
          roomManager.leaveRoom(currentDocId, socket)
          logger.debug('Client disconnected', { docId: currentDocId, clientId })
        }
      })

      socket.on('error', (error) => {
        logger.error('WebSocket error', { error: String(error) })
      })
    })
  })
}

