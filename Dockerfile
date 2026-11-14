# Builds the TypeScript match module, then runs Nakama.
# Nakama (Apache-2.0) and PostgreSQL are pulled at build time. Nothing here is a public deploy.
FROM node:22-alpine AS node-builder
WORKDIR /backend
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src
COPY server ./server
RUN node server/build.mjs

FROM registry.heroiclabs.com/heroiclabs/nakama:3.22.0
COPY --from=node-builder /backend/server/build/index.js /nakama/data/modules/build/index.js
COPY server/local.yml /nakama/data/local.yml
