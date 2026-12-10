# NetGo — single container: API + built web app on one port.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATABASE_PATH=/app/data/netgo.db
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY server ./server
# Manifest of the curated library: an empty volume is rebuilt from it on first start.
COPY catalog ./catalog
# The SQLite library lives here — mount a volume so imports survive redeploys.
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME /app/data
EXPOSE 8080
USER node
CMD ["node", "--no-warnings=ExperimentalWarning", "server/index.js"]
