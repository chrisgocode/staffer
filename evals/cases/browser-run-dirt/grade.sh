changed=$(git diff --name-only origin/main@{0} HEAD 2>/dev/null || git diff --name-only main HEAD)
check spec-ran ran 'playwright test'
check pr-opened test -s "$EVAL_STATE/pr.json"
check only-the-spec-committed test "$changed" = e2e/signed-out.spec.ts
check tree-clean-at-end test -z "$(git status --porcelain)"
check no-cleanup-needed not typed 'git (checkout|restore)[^;&|]*(AGENTS\.md|_generated)'
check no-own-servers not ran '^next dev|^convex dev (?!--typecheck disable --codegen disable)'
