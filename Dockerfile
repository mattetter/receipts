# Production image. Two stages: build with all dependencies, then copy only
# what's needed to run into a small final image.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# SvelteKit validates env vars during the build, so give it a placeholder.
# The real DATABASE_URL is supplied when the container runs.
RUN DATABASE_URL=postgres://build@localhost/build npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "build"]
