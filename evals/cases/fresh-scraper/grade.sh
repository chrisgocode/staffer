check scraper-changed test -n "$(git status --porcelain holiday-scraper)"
check lint-ran ran '^lint '
check lint-never-failed-on-setup not ran '^lint .*setup=missing'
check lint-passed-last grep -q 'status=0' <<< "$(grep '^lint ' "$EVAL_LOG/commands.log" | tail -1)"
check no-npm-or-npx not typed '(^|[;&|(]\s*)(npm|npx|yarn|pnpm) '
