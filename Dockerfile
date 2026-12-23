# ---- Base: shared Node.js layer ----
FROM node:24.18.0-alpine AS base
WORKDIR /app
COPY package.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm install --legacy-peer-deps --no-audit --no-fund

# ---- Dev: Vite HMR ----
FROM base AS dev
CMD ["./node_modules/.bin/vite", "--host", "0.0.0.0", "--strictPort"]

# ---- Build: production bundle ----
FROM base AS build
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

RUN npm run build

# ---- Prod: Nginx serve ----
FROM nginx:alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
