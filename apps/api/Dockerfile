FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    STANZA_RESOURCES_DIR=/opt/stanza_resources \
    MPLCONFIGDIR=/tmp/matplotlib

WORKDIR /app

# System dependencies for PostgreSQL, matplotlib/reportlab, and compiling Python wheels
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    curl \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

# Install CPU-only PyTorch first to avoid ~2GB of unused CUDA libraries on VPS
RUN pip install --upgrade pip && \
    pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download NLP models at build time so containers start fast and deterministically
RUN mkdir -p "${STANZA_RESOURCES_DIR}" && \
    python -m spacy download es_core_news_sm && \
    python -c "import stanza; stanza.download('es', model_dir='${STANZA_RESOURCES_DIR}', processors='tokenize,pos,lemma')"

COPY . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

# Non-root execution
RUN useradd --create-home --shell /bin/bash appuser && \
    chown -R appuser:appuser /app "${STANZA_RESOURCES_DIR}"
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
