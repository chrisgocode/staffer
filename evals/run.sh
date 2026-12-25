#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")" && pwd)
export EVAL_ROOT=$root
export EVAL_REPO=$(git -C "$root" rev-parse --show-toplevel)
export EVAL_REF=HEAD EVAL_MODEL=${EVAL_MODEL:-claude-opus-5-5}
export EVAL_LAUNCH=${EVAL_LAUNCH:-} EVAL_HEAVY=${EVAL_HEAVY:-} EVAL_SKILLS_DIR=${EVAL_SKILLS_DIR:-$root/env/skills}
export EVAL_TIMEOUT=${EVAL_TIMEOUT:-600} EVAL_MAX_TURNS=${EVAL_MAX_TURNS:-30}
runs_dir=${EVAL_RUNS_DIR:-${TMPDIR:-/tmp}/staffer-evals}
runs=3 parallel=${EVAL_PARALLEL:-2} set=all label=$(date +%m%d-%H%M%S) cases=()

while [ $# -gt 0 ]; do
	case $1 in
	--runs) runs=$2 ;;
	--set) set=$2 ;;
	--case) cases+=("$2") ;;
	--ref) EVAL_REF=$2 ;;
	--label) label=$2 ;;
	*) sed -n '/^## Run it/,/^## Cases/p' "$root/README.md"; exit 2 ;;
	esac
	shift 2
done

if [ ${#cases[@]} -eq 0 ]; then
	for dir in "$root"/cases/*/; do
		name=$(basename "$dir")
		[ "$set" = all ] || [ "$(cat "$dir/set")" = "$set" ] && cases+=("$name")
	done
fi

export EVAL_REF=$(git -C "$EVAL_REPO" rev-parse "$EVAL_REF")
export EVAL_OUT=$runs_dir/$label EVAL_DEPS=$runs_dir/deps
mkdir -p "$EVAL_OUT"
rm -f "$EVAL_OUT/stopped"
"$root/lib/deps.sh"

for n in $(seq 1 "$runs"); do
	for name in "${cases[@]}"; do printf '%s %s\n' "$name" "$n"; done
done | xargs -P "$parallel" -L 1 "$root/lib/run-case.sh"

"$root/lib/report.sh" "$EVAL_OUT"
