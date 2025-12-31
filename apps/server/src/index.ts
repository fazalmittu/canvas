import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

// Load .env from monorepo root
const __dirname = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(__dirname, '../../../.env') })

import Fastify from 'fastify'
import cors from '@fastify/cors'
import websocket from '@fastify/websocket'
import { createLogger } from '@canvas/shared'
import { registerDocRoutes } from './routes/docs.js'
import { registerToolRoutes } from './routes/tools.js'
import { registerWebSocketHandler } from './ws/handler.js'
import { RoomManager } from './rooms/manager.js'
import { createOpenAIAdapter } from '@canvas/orchestrator'

const logger = createLogger({ component: 'Server' })

async function main() {
  const fastify = Fastify({
    logger: true,
  })

  // Register plugins
  await fastify.register(cors, {
    origin: true,
    credentials: true,
  })

  await fastify.register(websocket)

  // Create room manager
  const openaiKey = process.env.OPENAI_API_KEY
  if (!openaiKey) {
    logger.warn('OPENAI_API_KEY not set - agent features will be disabled')
  }

  const llm = openaiKey ? createOpenAIAdapter(openaiKey) : null
  const roomManager = new RoomManager(llm)

  // Register routes
  registerDocRoutes(fastify, roomManager)
  registerToolRoutes(fastify, roomManager)
  registerWebSocketHandler(fastify, roomManager)

  // Health check
  fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() }
  })

  // Start server
  const port = parseInt(process.env.PORT ?? '3001', 10)
  const host = process.env.HOST ?? '0.0.0.0'

  try {
    await fastify.listen({ port, host })
    logger.info(`Server running at http://${host}:${port}`)
  } catch (err) {
    logger.error('Failed to start server', { error: String(err) })
    process.exit(1)
  }
}

main()

