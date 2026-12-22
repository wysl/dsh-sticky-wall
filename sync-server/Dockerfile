FROM node:22-alpine

ENV NODE_ENV=production \
    DSH_HOME=/tmp/dsh-home \
    PORT=17895

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

COPY server.mjs ./
COPY sql ./sql
COPY scripts ./scripts
COPY vendor ./vendor

RUN mkdir -p /tmp/dsh-home/dsh-todo \
 && chown -R node:node /app /tmp/dsh-home

USER node
EXPOSE 17895

CMD ["node", "server.mjs"]
