FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY server/ ./server/
COPY shared/ ./shared/
COPY web/ ./web/
COPY tools/cache.mjs ./tools/cache.mjs
ARG REVISION
LABEL org.opencontainers.image.source="https://github.com/DonnyRZ/kite-battle" \
      org.opencontainers.image.revision="$REVISION"
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data REVISION=$REVISION
RUN test -n "$REVISION" && node tools/cache.mjs && \
    mkdir -p /data && chown 10101:10101 /data && chmod 0700 /data
USER 10101:10101
EXPOSE 8080
CMD ["node", "server/index.js"]
