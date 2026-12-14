FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public ./public
COPY src ./src

ARG VITE_ROUTER_CUSTOMER_URL=""
ARG VITE_PUBLIC_API_BASE=""
ENV VITE_ROUTER_CUSTOMER_URL=$VITE_ROUTER_CUSTOMER_URL
ENV VITE_PUBLIC_API_BASE=$VITE_PUBLIC_API_BASE

RUN bun run build

FROM nginx:1.27-alpine
ENV APP_SLOT=unknown
ENV NGINX_ENVSUBST_FILTER=APP_SLOT

RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/app.conf /etc/nginx/templates/default.conf.template

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
