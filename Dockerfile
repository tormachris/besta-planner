FROM nginx/nginx-unprivileged:trixie@sha256:5eaa31d10e7c17074c2d5ab0fe71e7a232682ed896e5f909905343b9a3a1ea64

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY dist/ /srv/planner/

USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD ["curl", "-fsS", "-o", "/dev/null", "http://127.0.0.1:8080/"]
