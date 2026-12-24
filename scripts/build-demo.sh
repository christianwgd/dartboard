#!/bin/sh
# Builds the public demo, which runs without a server, into the given folder.
set -eu

out=${1:?Usage: scripts/build-demo.sh <folder>}
mkdir -p "$out"
out=$(cd "$out" && pwd)
cd "$(dirname "$0")/.."

# The sample data comes from a database of its own.
DARTBOARD_DATA_DIR=$(mktemp -d)
export DARTBOARD_DATA_DIR
trap 'rm -rf "$DARTBOARD_DATA_DIR"' EXIT
unset DARTBOARD_DB_PATH
python=$([ -x .venv/bin/python ] && echo .venv/bin/python || echo python)
"$python" manage.py migrate --verbosity 0
"$python" manage.py export_demo "$out/demo.json"

cd web
pnpm install --frozen-lockfile
VITE_DEMO=1 pnpm build
cp -R build/. "$out/"
