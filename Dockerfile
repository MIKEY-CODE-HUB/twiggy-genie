FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Syntax validation and Prisma generation require no database access.
RUN DATABASE_URL=postgresql://localhost/build_only npm run build && npm run data:validate

FROM base
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 COOKIE_SECURE=true
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package*.json /app/prisma.config.js ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY --from=build /app/shared ./shared
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/data/official ./data/official
COPY --from=build /app/frontend/dist ./frontend/dist
RUN chmod -R a+rX data src scripts shared prisma frontend
USER node
RUN node scripts/validate.js
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh","-c","node scripts/release.js && exec node src/server.js"]
