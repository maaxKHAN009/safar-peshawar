# Multi-stage Dockerfile for Google Cloud Run (BuildSprint 2026)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.server.json vite.config.ts ./
COPY shared ./shared
COPY server ./server
COPY client ./client

RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist-client ./dist-client
COPY --from=builder /app/dist-server ./dist-server

EXPOSE 8080
CMD ["node", "dist-server/server/index.js"]
