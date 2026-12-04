#!/usr/bin/env bash
# Usage: bash agy-tasks/run.sh <task name>   Backs up the project, then gives Antigravity one task.
set -euo pipefail
task=${1:?give a task name, for example 001-trial}
cd "$(dirname "$0")/.."
test -f "agy-tasks/tasks/$task.md" || { echo "No task file: agy-tasks/tasks/$task.md" >&2; exit 1; }

out=../../GeoHarmonix-backups # outside the project, so agy never edits a backup
mkdir -p "$out"
stamp=$(date +%Y%m%d-%H%M%S)
tar -czf "$out/$stamp-before-$task.tar.gz" \
  --exclude=node_modules --exclude=.venv --exclude=.next --exclude=.env --exclude=.env.local .
echo "Backup: $out/$stamp-before-$task.tar.gz"

# shortcut: no lock against a second agy in this folder; Claude checks the terminal before starting.
agy -p "Read agy-tasks/RULES.md, then do the task in agy-tasks/tasks/$task.md. Do only that task." \
  --mode accept-edits --print-timeout 30m --log-file "$out/$stamp-$task.log" 2>&1 | tee "$out/$stamp-$task.out"
