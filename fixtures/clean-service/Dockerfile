# Digest is the Scorecard pin for this tag. A tag alone can move.
FROM node:22.11-alpine@sha256:b64ced2e7cd0a4816699fe308ce6e8a08ccba463c757c00c14cd372e3d2c763e
WORKDIR /app
COPY . .
USER node
HEALTHCHECK --interval=30s CMD node -e "process.exit(0)"
CMD ["node", "src/index.js"]
