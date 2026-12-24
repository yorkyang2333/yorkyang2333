FROM ghcr.io/nginx/nginx-unprivileged:stable-alpine@sha256:b21a4fb0c5ab736b3f6f6f268d1b99880a1e5b3d45bab58791280ec317aaa25d

LABEL org.opencontainers.image.source="https://github.com/yorkyang2333/yorkyang2333"
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY website/ /srv/site/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/index.html || exit 1
