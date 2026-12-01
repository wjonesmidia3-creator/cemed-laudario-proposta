#!/usr/bin/env bash
# Gera os PDFs de fechamento de um mês, um por cliente, em pastas separadas.
# Uso: ./gerar.sh 2026-11 [pasta_saida]      (precisa de python3 + jinja2 e node + playwright)
set -euo pipefail
cd "$(dirname "$0")"
MES="${1:?informe o mês, ex.: 2026-11}"
SAIDA="${2:-../Fechamento_${MES}}"
export DATA_DIR="meses/$MES/dados" NARR_DIR="meses/$MES/narr"
mkdir -p "$SAIDA"
grep -v '^#' clientes.txt | while IFS='|' read -r slug pasta; do
  [ -f "$DATA_DIR/$slug.json" ] || { echo "-- $slug: sem dados, pulando"; continue; }
  python3 build.py "$slug" >/dev/null
  mkdir -p "$SAIDA/$pasta"
  echo "== $pasta"
  node render.js "$slug.html" "$SAIDA/$pasta/Fechamento_${MES}_${pasta}.pdf"
  rm -f "$slug.html"
done
