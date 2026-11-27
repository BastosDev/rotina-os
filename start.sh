#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "[Rotina OS] Verificando Python 3..."
if command -v python3 >/dev/null 2>&1; then
  PY_CMD="python3"
elif command -v python >/dev/null 2>&1; then
  PY_CMD="python"
else
  echo "[ERRO] Python 3 nao encontrado. Instale python3 e python3-venv."
  exit 1
fi

if [ ! -d "backend/.venv" ]; then
  echo "[Rotina OS] Criando ambiente virtual Python..."
  "$PY_CMD" -m venv backend/.venv
  backend/.venv/bin/python -m pip install --upgrade pip
  backend/.venv/bin/pip install -r backend/requirements.txt
fi

if [ ! -f "frontend/dist/index.html" ]; then
  echo "[Rotina OS] Compilando frontend pela primeira vez..."
  (cd frontend && npm install && npm run build)
fi

echo ""
echo "[Rotina OS] Servidor rodando em: http://localhost:8000"
echo "Pressione Ctrl+C para encerrar."
echo ""

cd "$ROOT_DIR/backend"
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
