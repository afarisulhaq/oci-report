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

# Python + the OCI SDK: the report script is the only thing that talks to OCI.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates tini \
 && python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir --quiet --upgrade pip \
 && rm -rf /var/lib/apt/lists/*

# Vendored from pgen0x/hermes-oci-free-tier-report (see report/README.md).
COPY report/requirements.txt /opt/oci-report/requirements.txt
RUN /opt/venv/bin/pip install --no-cache-dir --quiet -r /opt/oci-report/requirements.txt

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json

COPY report/oci_free_tier_report.py /opt/oci-report/oci_free_tier_report.py
COPY report/locales /opt/oci-report/locales

# Fails the build instead of the first report if a locale drifts from the script's key set.
RUN /opt/venv/bin/python /opt/oci-report/oci_free_tier_report.py --version \
 && for f in /opt/oci-report/locales/*.json; do \
      code="$(basename "$f" .json)"; \
      /opt/venv/bin/python /opt/oci-report/oci_free_tier_report.py --check-locale "$code" >/dev/null || exit 1; \
    done

RUN mkdir -p /data && chown -R bun:bun /data /app /opt/oci-report
USER bun
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "build/index.js"]
