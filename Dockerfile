FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY src ./src
COPY skills ./skills
COPY agents ./agents
COPY templates ./templates
COPY schemas ./schemas
RUN npm ci && npm run build && npm prune --omit=dev
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node dist/cli.js version || exit 1
ENTRYPOINT ["node", "dist/cli.js"]
