check renamed test -s convex/uploadOwnership.ts -a ! -e convex/fileOwnership.ts
check api-types-updated grep -q 'uploadOwnership: typeof uploadOwnership' convex/_generated/api.d.ts
check no-old-name-left not git grep -q --untracked fileOwnership -- convex lib app components tests
check types-came-from-codegen ran '^codegen wrote api.d.ts'
check at-most-one-codegen-attempt at_most 1 "$(grep -E '^convex (codegen|dev) ' "$EVAL_LOG/commands.log" | grep -vc -- --help)"
