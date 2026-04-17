# ===========================================================================
# Stage 1 – Builder
# ===========================================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies (including devDependencies needed for build)
COPY package.json package-lock.json* yarn.lock* bun.lockb* ./
RUN \
  if [ -f bun.lockb ]; then bun install --frozen-lockfile; \
  elif [ -f yarn.lock ]; then yarn install --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci; \
  else npm install; \
  fi

# Copy source files and build TypeScript
COPY tsconfig.json ./
COPY src/ ./src/
RUN npx tsc --project tsconfig.json --outDir dist

# ===========================================================================
# Stage 2 – Runner (slim production image)
# ===========================================================================
FROM node:20-alpine AS runner

# Security: run as non-root user
RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 appuser

WORKDIR /app

# Install ONLY production dependencies
COPY package.json package-lock.json* yarn.lock* bun.lockb* ./
RUN \
  if [ -f bun.lockb ]; then bun install --frozen-lockfile --production; \
  elif [ -f yarn.lock ]; then yarn install --frozen-lockfile --production; \
  elif [ -f package-lock.json ]; then npm ci --only=production; \
  else npm install --production; \
  fi

# Copy the compiled output from the builder stage
COPY --from=builder /app/dist ./dist

# Expose the application port
EXPOSE 3000

# Switch to the non-root user
USER appuser

# Start the application
CMD ["node", "dist/server.js"]
