# ==============================================================================
# KRONOS Security Operations — Frontend + Nginx Static/Reverse-Proxy Dockerfile
# ==============================================================================

FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src

ARG VITE_WORKSPACE_MODE=connected
ARG VITE_API_BASE_URL=/api

ENV VITE_WORKSPACE_MODE=${VITE_WORKSPACE_MODE} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    NODE_OPTIONS="--max-old-space-size=1536"

RUN npm run build


FROM nginx:1.27-alpine AS runtime

RUN apk add --no-cache curl \
    && rm -f /etc/nginx/conf.d/default.conf

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.standalone.conf /etc/nginx/conf.d/default.conf

EXPOSE 80 443

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
