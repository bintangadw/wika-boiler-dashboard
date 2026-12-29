# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend ./backend
COPY src/config ./src/config
COPY --from=builder /app/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "backend/server.js"]
