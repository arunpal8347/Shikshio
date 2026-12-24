FROM node:20-alpine

WORKDIR /app

# Copy root & package files
COPY server/package*.json ./server/
COPY web/package*.json ./web/

RUN cd server && npm ci --omit=dev
RUN cd web && npm ci

# Copy application source
COPY server ./server
COPY web ./web

# Build production web frontend so server serves compiled assets
RUN cd web && npm run build

WORKDIR /app/server
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/v1/health || exit 1

CMD ["node", "src/server.js"]
