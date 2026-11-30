# ECHO PROTOCOL: static site + tiny zero-dependency Node server.
# Build context is this folder, so the image works when a platform (Dokploy,
# Coolify, Fly, plain docker) is pointed at mythos-game-1/ on its own.
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

# Only what the browser needs plus the server; no install step, no dependencies.
COPY package.json server.js index.html ./
COPY styles ./styles
COPY src ./src
COPY vendor ./vendor
COPY docs ./docs

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
