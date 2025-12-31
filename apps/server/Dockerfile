FROM node:20-alpine AS base

# Install pnpm
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

# Copy package files
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/canvas-core/package.json ./packages/canvas-core/
COPY packages/canvas-tools/package.json ./packages/canvas-tools/
COPY packages/orchestrator/package.json ./packages/orchestrator/
COPY apps/server/package.json ./apps/server/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server

# Build
RUN pnpm --filter @canvas/shared build && \
    pnpm --filter @canvas/core build && \
    pnpm --filter @canvas/tools build && \
    pnpm --filter @canvas/orchestrator build && \
    pnpm --filter @canvas/server build

# Production stage
FROM node:20-alpine AS production

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

# Copy built artifacts
COPY --from=base /app/package.json ./
COPY --from=base /app/pnpm-workspace.yaml ./
COPY --from=base /app/pnpm-lock.yaml ./
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/packages ./packages
COPY --from=base /app/apps/server ./apps/server

EXPOSE 3001

CMD ["node", "apps/server/dist/index.js"]

