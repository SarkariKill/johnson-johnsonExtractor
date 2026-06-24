#!/bin/bash
set -e
cd "$(dirname "$0")"
pip install -r requirements.txt -q
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8090}" --reload
