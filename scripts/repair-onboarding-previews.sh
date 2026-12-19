#!/usr/bin/env bash
# Load the brandforge-worker Cloud Run environment and run the onboarding
# preview repair script against production.
#
# Usage:
#   scripts/repair-onboarding-previews.sh --dry-run
#   scripts/repair-onboarding-previews.sh --since=2026-12-01
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="$(mktemp -d /tmp/brandforge-repair.XXXXXX)"
trap 'rm -rf "$WORK_DIR"' EXIT

export PATH="$HOME/.local/bin:$PATH"

gcloud run services describe brandforge-worker \
  --region=europe-west1 \
  --format="yaml(spec.template.spec.containers[0].env)" 2>/dev/null \
  > "$WORK_DIR/env.yaml"

cat > "$WORK_DIR/extract-env.py" <<'PY'
import sys, yaml

with open(sys.argv[1], "r", encoding="utf-8") as handle:
    data = yaml.safe_load(handle) or {}

def find_env(node):
    if isinstance(node, dict):
        if isinstance(node.get("env"), list):
            return node["env"]
        for value in node.values():
            found = find_env(value)
            if found is not None:
                return found
    elif isinstance(node, list):
        for value in node:
            found = find_env(value)
            if found is not None:
                return found
    return None

env = find_env(data) or []
count = 0
for entry in env:
    if not isinstance(entry, dict):
        continue
    name = entry.get("name")
    value = entry.get("value")
    if not name or value is None:
        continue
    # Single-quote-safe shell export.
    escaped = str(value).replace("'", "'\\''")
    print(f"export {name}='{escaped}'")
    count += 1
print(f"# extracted {count} environment variables", file=sys.stderr)
PY

python3 "$WORK_DIR/extract-env.py" "$WORK_DIR/env.yaml" > "$WORK_DIR/env.sh"

# shellcheck disable=SC1090
source "$WORK_DIR/env.sh"

cd "$REPO_ROOT"
NODE_OPTIONS="--conditions=react-server" npx tsx scripts/repair-onboarding-previews.ts "$@"