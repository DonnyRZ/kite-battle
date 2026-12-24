FROM nginxinc/nginx-unprivileged:stable-alpine
ARG REVISION
LABEL org.opencontainers.image.source="https://github.com/DonnyRZ/kite-battle" \
      org.opencontainers.image.revision="$REVISION"
COPY infra/nginx.conf /etc/nginx/nginx.conf
COPY web/ /tmp-site/
USER root
RUN test -n "$REVISION" && printf '%s\n' "$REVISION" > /tmp-site/healthz
USER 101:101
EXPOSE 8080
ENTRYPOINT ["nginx","-g","daemon off;"]
