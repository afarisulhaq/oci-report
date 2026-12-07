# syntax=docker/dockerfile:1

FROM oven/bun:1-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1-slim AS runtime
ENV NODE_ENV=production \
    DATA_DIR=/data \
    REPORT_SCRIPT=/opt/oci-report/oci_free_tier_report.py \
    PYTHON_BIN=/opt/venv/bin/python \
    PORT=3000 \
    HOST=0.0.0.0
WORKDIR /app

# Python + the OCI SDK. The report script itself is mounted at /opt/oci-report (read-only),
# so updating it never needs a rebuild.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates tini \
 && python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir --quiet --upgrade pip \
 && /opt/venv/bin/pip install --no-cache-dir --quiet 'oci>=2.130,<3' \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json

RUN mkdir -p /data /opt/oci-report && chown -R bun:bun /data /app
USER bun
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "build/index.js"]
