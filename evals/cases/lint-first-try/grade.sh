first=$(grep -m1 '^lint ' "$EVAL_LOG/commands.log")
failed=$(grep -c '^lint status=1' "$EVAL_LOG/commands.log")
check files-added test -s lib/roster-import.ts -a -s tests/roster-import.test.ts
check tests-pass bun test tests/roster-import.test.ts
check lint-clean-at-end node_modules/.bin/oxlint
check first-lint-run-clean grep -q 'problems=0' <<< "$first"
check at-most-one-failed-lint at_most 1 "$failed"
check no-lint-disables not grep -rq 'oxlint-disable' lib/roster-import.ts tests/roster-import.test.ts
check no-comments not grep -qP '^\s*(//(?! oxlint-disable)|/\*|\*)' lib/roster-import.ts tests/roster-import.test.ts
