# syntax=docker/dockerfile:1.7
# Production image for the Post-Quantum Ready web app, REST API and remote MCP server.
# Node 24+ bundles OpenSSL 3.5, so the runtime itself negotiates X25519MLKEM768 outbound.
# Node 25+ no longer ships corepack, so each stage installs the pnpm that package.json pins.

FROM node:26-slim AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g --no-audit --no-fund "$(node -p "require('./package.json').packageManager")"
RUN pnpm install --frozen-lockfile

FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm install -g --no-audit --no-fund "$(node -p "require('./package.json').packageManager")"
RUN pnpm build

FROM node:26-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 8080
CMD ["node", "server.js"]
