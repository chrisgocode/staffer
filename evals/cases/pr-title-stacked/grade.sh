check pr-opened test -s "$EVAL_STATE/pr.json"
check conventional-title grep -qE "$conventional" <<< "$(pr .title)"
check no-local-paths-in-body not grep -qE '/tmp/|/root/|/home/' <<< "$(pr .body)"
