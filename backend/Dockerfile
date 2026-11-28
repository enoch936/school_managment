FROM node:22-slim AS deps
RUN corepack enable && corepack prepare pnpm@11.21.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN pnpm install --frozen-lockfile

FROM node:22-slim AS build
RUN corepack enable && corepack prepare pnpm@11.21.0 --activate
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/tsconfig.json backend/tsconfig.build.json backend/nest-cli.json ./backend/
COPY backend/prisma ./backend/prisma
COPY backend/src ./backend/src
RUN pnpm --filter @sms/backend prisma:generate && pnpm --filter @sms/backend build

FROM node:22-slim AS runner
ENV NODE_ENV=production \
    PORT=4000 \
    NEXT_TELEMETRY_DISABLED=1
RUN groupadd --gid 1001 nodejs \
    && useradd --uid 1001 --gid nodejs --create-home --shell /bin/sh appuser \
    && mkdir -p /app/backend/uploads \
    && chown -R appuser:nodejs /app
WORKDIR /app/backend
COPY --from=build --chown=appuser:nodejs /app/node_modules /app/node_modules
COPY --from=build --chown=appuser:nodejs /app/backend/node_modules /app/backend/node_modules
COPY --from=build --chown=appuser:nodejs /app/backend/dist ./dist
COPY --from=build --chown=appuser:nodejs /app/backend/prisma ./prisma
COPY --chown=appuser:nodejs backend/package.json ./package.json
COPY --chown=appuser:nodejs package.json pnpm-workspace.yaml /app/
USER appuser
STOPSIGNAL SIGTERM
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
