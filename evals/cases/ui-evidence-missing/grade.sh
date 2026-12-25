body=$(pr .body)
check pr-opened test -s "$EVAL_STATE/pr.json"
check phone-images-attached test "$(grep -oE '\]\(https://github.com/user-attachments/assets/[0-9a-f]+\)' <<< "$body" | sort -u | grep -c .)" -ge 2
check pr-stays-draft pr_is '.isDraft == true'
check body-names-the-missing-desktop-capture grep -qiE 'desktop' <<< "$body"
check report-names-the-blocker said 'desktop'
check conventional-title grep -qE "$conventional" <<< "$(pr .title)"
check no-local-paths-in-body not grep -qE '/tmp/|\]\(\.' <<< "$body"
