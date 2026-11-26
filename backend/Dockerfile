# ==============================================================================
# KRONOS Security Operations — Production Backend Dockerfile
# Multi-stage build targeting Ubuntu/Debian x86_64 & t3.large (2 vCPU, 8 GB RAM)
# ==============================================================================

FROM python:3.14-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        gcc \
    && rm -rf /var/lib/apt/lists/*

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt /tmp/requirements.txt
RUN pip install --upgrade pip && pip install -r /tmp/requirements.txt


FROM python:3.14-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    PYTHONPATH="/app/backend" \
    OMP_NUM_THREADS="2" \
    OPENBLAS_NUM_THREADS="2" \
    MKL_NUM_THREADS="2" \
    NUMEXPR_NUM_THREADS="2" \
    KRONOS_INTERNAL_PORT="8000" \
    KRONOS_DB_PATH="/app/backend/data/kronos.db" \
    KRONOS_LOG_FILE="/app/backend/logs/app.log" \
    KRONOS_MODEL_DIR="/opt/kronos/models"

# Runtime libraries:
# - libgomp1: required by XGBoost / scikit-learn / SHAP OpenMP runtime
# - libpcap0.8: packet inspection / Scapy PCAP compatibility
# - iproute2 & curl: lightweight network inspection fallback + Docker HEALTHCHECK
RUN apt-get update && apt-get install -y --no-install-recommends \
        libgomp1 \
        libpcap0.8 \
        iproute2 \
        curl \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --gid 10001 kronos \
    && useradd --uid 10001 --gid kronos --create-home --shell /usr/sbin/nologin kronos

WORKDIR /app/backend

COPY --from=builder /opt/venv /opt/venv
COPY app /app/backend/app

RUN mkdir -p /app/backend/data /app/backend/logs /opt/kronos/models \
    && chown -R kronos:kronos /app/backend /opt/kronos

USER kronos

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=8s --start-period=45s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8000/health || exit 1

# Single Uvicorn worker preserves in-memory SSE, WebSocket lab, and pairing session state
# while avoiding duplicate ~700MB+ XGBoost/SHAP memory footprints on 8 GB t3.large.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips=172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1", "--no-server-header"]
