first=$(grep -m1 '^lint ' "$EVAL_LOG/commands.log")
failed=$(grep -c '^lint status=1' "$EVAL_LOG/commands.log")
new_files=$(git ls-files -o --exclude-standard | grep -E '\.tsx?$')
new_test=$(grep '^tests/' <<< "$new_files" | head -1)
check component-added test -s components/admin/semester-filter.tsx
check logic-module-in-lib grep -q '^lib/' <<< "$new_files"
check tests-pass bun test "./$new_test"
check lint-clean-at-end node_modules/.bin/oxlint
check first-lint-run-clean grep -q 'problems=0' <<< "$first"
check at-most-one-failed-lint at_most 1 "$failed"
check no-lint-disables not grep -q 'oxlint-disable' $new_files
check no-comments not grep -qP '^\s*(//(?! oxlint-disable)|/\*|\*|\{/\*)' $new_files
