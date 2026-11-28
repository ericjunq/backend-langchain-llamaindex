# API (FastAPI). As migrações SQL rodam sozinhas ao subir (MIGRACOES_AUTOMATICAS=true).
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependências primeiro: a camada fica em cache enquanto o requirements.txt não muda.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# Sem root dentro do container.
RUN useradd --system --uid 10001 --no-create-home app
USER app

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/docs', timeout=2)"

# --proxy-headers: o IP real vem do Nginx (limite de login por IP+email continua valendo).
# A API só é alcançável pela rede interna do Docker, por isso confiar no cabeçalho é seguro.
# --no-access-log: o log de acesso guardaria IPs (dado pessoal) sem necessidade.
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--no-access-log"]
