# Docker soketinin önündeki kapı: resmî nginx ve izin listesi
FROM nginx:1.30-alpine AS proxy
COPY docker-proxy.conf /etc/nginx/nginx.conf
# Kendi container'larımız izlenmez
LABEL log-triage.ignore="true"
ENTRYPOINT ["nginx", "-g", "daemon off;"]
CMD []

FROM node:24-slim AS app
ENV NODE_ENV=production DATA_DIR=/data PANEL_HOST=0.0.0.0 DOCKER_HOST=tcp://docker-proxy:2375
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src src
COPY public public
COPY evals/results evals/results
RUN mkdir /data && chown node:node /data
LABEL log-triage.ignore="true"
USER node
VOLUME /data
EXPOSE 8090
# Parola açıksa sayfa 401 döner, o da panelin ayakta olduğunu gösterir
HEALTHCHECK --interval=30s --start-period=10s CMD ["node", "-e", "fetch('http://localhost:8090/').then((r) => process.exit(r.status < 500 ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/main.ts"]
