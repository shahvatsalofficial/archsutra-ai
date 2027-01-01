FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214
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
