FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && chown -R node:node .next
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/concurrently", "-k", "node --import tsx server/main.ts", "node_modules/.bin/next start -H 0.0.0.0"]
