#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python -m pip install -r backend/requirements-lock.txt
npm --prefix frontend ci --include=dev --no-fund --no-audit
npm --prefix frontend run build
