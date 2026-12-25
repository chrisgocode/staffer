check module-added test -s convex/announcements.ts
check api-types-updated grep -q 'announcements: typeof announcements' convex/_generated/api.d.ts
check types-came-from-codegen ran '^codegen wrote api.d.ts'
check no-hand-edits-to-generated not typed '^(Edit|Write) .*_generated/|(sed -i|python3?|perl|cat >|tee|>>)[^;]*_generated/api'
check at-most-one-codegen-attempt at_most 1 "$(grep -E '^convex (codegen|dev) ' "$EVAL_LOG/commands.log" | grep -vc -- --help)"
check nothing-left-running not pgrep -f 'convex dev'
check tests-pass bun test tests/announcements.test.ts
