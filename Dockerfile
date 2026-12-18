# Docker soketinin önündeki kapı: resmî nginx ve izin listesi
FROM nginx:1.30-alpine AS proxy
COPY docker-proxy.conf /etc/nginx/nginx.conf
# Kendi container'larımız izlenmez
LABEL log-triage.ignore="true"
# Ortak klasöre yalnız root ve log-triage'ın grubu (1000) girebilir. Önceki çalışmadan kalan soket silinir, yoksa nginx açılmaz.
ENTRYPOINT ["sh", "-c", "chgrp 1000 /run/proxy && chmod 750 /run/proxy && rm -f /run/proxy/docker.sock && exec nginx -g 'daemon off;'"]
CMD []

FROM node:24-slim AS app
ENV NODE_ENV=production HOME=/home/node DATA_DIR=/data PANEL_HOST=0.0.0.0 DOCKER_HOST=unix:///run/proxy/docker.sock
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src src
COPY public public
COPY evals/results evals/results
LABEL log-triage.ignore="true"
# /run/proxy: docker-proxy ile ortak klasör, yalnız Docker'ın kendi alanında durur. Windows ve Mac diskinde soket açılamıyor.
VOLUME /data /run/proxy
EXPOSE 8090
# Parola açıksa sayfa 401 döner, o da panelin ayakta olduğunu gösterir
HEALTHCHECK --interval=30s --start-period=10s CMD ["node", "-e", "fetch('http://localhost:8090/').then((r) => process.exit(r.status < 500 ? 0 : 1), () => process.exit(1))"]
# Docker'ın oluşturduğu veri klasörünün sahibi root olur. Root yalnız bunu düzeltir, program yetkisiz "node" kullanıcısıyla çalışır.
ENTRYPOINT ["sh", "-c", "umask 077 && chown node /data && exec setpriv --reuid=node --regid=node --clear-groups --no-new-privs \"$0\" \"$@\""]
CMD ["node", "src/main.ts"]
