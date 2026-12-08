# syntax=docker/dockerfile:1

FROM oven/bun:1-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Runtime deps only: devDependencies (vite, typescript, svelte-check) never reach the image.
FROM oven/bun:1-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM python:3.12-slim AS runtime
ENV NODE_ENV=production \
    DATA_DIR=/data \
    REPORT_SCRIPT=/opt/oci-report/oci_free_tier_report.py \
    PYTHON_BIN=/opt/venv/bin/python \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=3000 \
    HOST=0.0.0.0
WORKDIR /app

# Python base already ships python3 + ca-certificates; only bun is borrowed from the other image.
COPY --from=oven/bun:1-slim /usr/local/bin/bun /usr/local/bin/bun

COPY report/requirements.txt report/oci_free_tier_report.py /opt/oci-report/

# The OCI SDK bundles models for all ~180 services (487MB installed). Keep only the service
# packages this report touches — the allowlist is derived from the script itself, plus the few
# infrastructure packages the SDK imports internally — then verify every `oci.<module>.<symbol>`
# reference still imports, so a new API call fails the build instead of the first scheduled run.
# python:*-slim has no `bun` user; recreate the same uid/gid the bun images use so /data
# volume permissions stay identical to before.
RUN set -eux; \
    groupadd --gid 1000 bun; \
    useradd --uid 1000 --gid 1000 --create-home --shell /bin/sh bun; \
    apt-get update; \
    apt-get install -y --no-install-recommends tini; \
    rm -rf /var/lib/apt/lists/*; \
    python3 -m venv /opt/venv; \
    /opt/venv/bin/pip install --no-cache-dir --quiet -r /opt/oci-report/requirements.txt; \
    keep="auth pagination retry circuit_breaker dns md work_requests"; \
    keep="$keep $(grep -oE 'oci\.[a-z_]+\.[A-Za-z_]' /opt/oci-report/oci_free_tier_report.py | cut -d. -f2 | sort -u | tr '\n' ' ')"; \
    for dir in /opt/venv/lib/python*/site-packages/oci/*/; do \
        name="$(basename "$dir")"; \
        case "$name" in _*) continue ;; esac; \
        case " $keep " in *" $name "*) ;; *) rm -rf "$dir" ;; esac; \
    done; \
    find /opt/venv -name '__pycache__' -type d -prune -exec rm -rf {} +; \
    rm -rf /opt/venv/lib/python*/site-packages/{pip,setuptools,_distutils_hack,pkg_resources}* \
           /opt/venv/lib/python*/site-packages/{pip,setuptools}-*.dist-info; \
    for sym in $(grep -oE 'oci\.[a-z_]+\.[A-Za-z_][A-Za-z0-9_]*' /opt/oci-report/oci_free_tier_report.py | sort -u); do \
        /opt/venv/bin/python -c "import importlib, sys; m, a = sys.argv[1].rsplit('.', 1); getattr(importlib.import_module(m), a)" "$sym"; \
    done

COPY report/locales /opt/oci-report/locales

# Fails the build instead of the first report if a locale drifts from the script's key set.
RUN /opt/venv/bin/python /opt/oci-report/oci_free_tier_report.py --version \
 && for f in /opt/oci-report/locales/*.json; do \
      code="$(basename "$f" .json)"; \
      /opt/venv/bin/python /opt/oci-report/oci_free_tier_report.py --check-locale "$code" >/dev/null || exit 1; \
    done \
 && mkdir -p /data && chown bun:bun /data

COPY --chown=bun:bun --from=build /app/build ./build
COPY --chown=bun:bun --from=build /app/package.json ./package.json
COPY --chown=bun:bun --from=deps /app/node_modules ./node_modules

USER bun
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "build/index.js"]
