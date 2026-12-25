#!/usr/bin/env bash
set -euo pipefail

out=$1
printf '| Set | Case | Runs | Checks passed | Clean runs | Turns | Seconds | Failing checks |\n|---|---|---|---|---|---|---|---|\n'
for dir in "$out"/*/; do
	name=$(basename "$dir")
	[ -d "$EVAL_ROOT/cases/$name" ] || continue
	files=("$dir"*/checks.txt)
	[ -e "${files[0]}" ] || continue
	passed=$(cat "${files[@]}" | grep -c ^pass || true)
	total=$(cat "${files[@]}" | wc -l)
	clean=0
	for file in "${files[@]}"; do grep -q ^fail "$file" || clean=$((clean + 1)); done
	usage=$(cat "$dir"*/usage.json | jq -rs '"\(map(.turns) | add / length | round) | \(map(.seconds) | add / length | round)"')
	failing=$(cat "${files[@]}" | sed -n 's/^fail //p' | sort | uniq -c | sort -rn | awk '{printf "%s%s ×%s", sep, $2, $1; sep = ", "}')
	printf '| %s | %s | %s | %s/%s | %s/%s | %s | %s |\n' "$(cat "$EVAL_ROOT/cases/$name/set")" "$name" "${#files[@]}" "$passed" "$total" "$clean" "${#files[@]}" "$usage" "$failing"
done | sort | tee "$out/table.md"
awk -F'|' '{split($5, c, "/"); split($6, r, "/"); p[$2] += c[1]; t[$2] += c[2]; k[$2] += r[1]; n[$2] += r[2]} END {for (s in p) printf "%s: %d/%d checks (%.0f%%), %d/%d clean runs\n", s, p[s], t[s], 100 * p[s] / t[s], k[s], n[s]}' "$out/table.md"
[ -e "$out/discarded.log" ] && echo "Discarded, not scored: $(wc -l < "$out/discarded.log")"
[ -e "$out/stopped" ] && echo "Stopped early: $(cat "$out/stopped"). Run the same --label again to fill in the missing runs."
exit 0
