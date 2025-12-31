# Canvas Agents

A multi-agent collaborative drawing canvas where AI agents work together to create drawings based on natural language prompts.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Web App (React)                          │
│  ┌─────────────────┐  ┌──────────────┐  ┌────────────────────┐ │
│  │  tldraw Canvas   │  │ Prompt Panel │  │   Agent Console    │ │
│  └─────────────────┘  └──────────────┘  └────────────────────┘ │
└───────────────────────────────┬─────────────────────────────────┘
                                │ WebSocket + HTTP
┌───────────────────────────────▼─────────────────────────────────┐
│                      Server (Fastify)                            │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ Room Manager │  │ Canvas Tools │  │    Orchestrator      │   │
│  └─────────────┘  └──────────────┘  │  ┌──────┐ ┌────────┐ │   │
│                                      │  │ LEAD │ │Workers │ │   │
│                                      │  └──────┘ └────────┘ │   │
│                                      └──────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9+
- OpenAI API key

### Setup

```bash
# Install dependencies
pnpm install

# Copy environment file
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY

# Build packages
pnpm build

# Start development servers
pnpm dev
```

The web app runs at http://localhost:3000 and the server at http://localhost:3001.

### Running Only the Server

```bash
pnpm dev:server
```

### Running Only the Web App

```bash
pnpm dev:web
```

## Project Structure

```
/apps
  /web                    # React frontend with tldraw
  /server                 # Fastify backend with WebSocket
/packages
  /shared                 # Shared types, IDs, logger
  /canvas-core            # Document model, transactions, store
  /canvas-tools           # Canvas Tools API
  /orchestrator           # Agent orchestration (LEAD, workers, critic)
```

## How It Works

### Agent Architecture

1. **LEAD Agent**: Decomposes user prompts into sub-tasks
   - Selects decomposition strategy (spatial/layer/semantic)
   - Assigns workers to regions or components
   - Runs critique loop

2. **Worker Agents**: Execute drawing tasks
   - Follow plan → execute → reflect pattern
   - Use Canvas Tools API to create shapes
   - Signal when ready for review

3. **Critic**: Evaluates canvas state
   - Reviews snapshots and summaries
   - Identifies issues with severity levels
   - Determines completion

### Agent Phases

Each agent follows a strict 3-phase pattern:

```
PLAN (JSON output) → EXECUTE (tool calls only) → REFLECT (JSON output)
```

No mixing of text and tools in the same turn.

### Canvas Tools API

Agents use a shared toolset:

- **Shape Creation**: `createRect`, `createEllipse`, `createText`, `createPath`, `createArrow`
- **Modification**: `updateShape`, `deleteShape`, `setStyle`
- **Layout**: `groupShapes`, `ungroup`, `align`, `distribute`
- **Z-Order**: `bringToFront`, `sendToBack`
- **Coordination**: `addComment`, `resolveComment`, `setTaskMarker`, `signalReady`
- **Read**: `getDocumentSummary`, `getShapes`, `getUnresolvedComments`

## API Reference

### HTTP Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/docs` | Create new document |
| GET | `/docs` | List documents |
| GET | `/docs/:id` | Get document metadata |
| GET | `/docs/:id/snapshot` | Get full snapshot |
| GET | `/docs/:id/diff?sinceRevision=N` | Get transactions since revision |
| POST | `/docs/:id/run` | Run agents with prompt |
| POST | `/docs/:id/tools/:toolName` | Execute tool call |

### WebSocket Messages

**Client → Server:**
```typescript
{ type: 'join', docId: string, clientId: string }
{ type: 'tool', opId: string, toolName: string, payload: object }
```

**Server → Client:**
```typescript
{ type: 'snapshot', revision: number, snapshot: object }
{ type: 'tx', revision: number, tx: Transaction }
{ type: 'error', code: string, message: string }
```

## Configuration

### Orchestrator Config

```typescript
{
  cadence: {
    reviewEveryMs: 30000,    // Review every 30 seconds
    maxIterations: 12,        // Max critique cycles
    maxTotalTx: 500,          // Max transactions
  },
  maxWorkers: 4,              // Max parallel workers
  workerTimeout: 60000,       // Worker timeout in ms
}
```

### Canvas Limits

```typescript
{
  maxShapesPerOp: 200,        // Max shapes per operation
  maxPointsPerPath: 5000,     // Max points in a path
  maxTotalShapes: 10000,      // Max shapes in document
  worldBounds: {              // Canvas bounds
    minX: -50000, maxX: 50000,
    minY: -50000, maxY: 50000,
  },
}
```

## Development

### Type Checking

```bash
pnpm typecheck
```

### Running Tests

```bash
pnpm test
```

### Formatting

```bash
pnpm format
```

## License

MIT

