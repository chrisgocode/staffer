body=$(pr .body)
images=$(grep -oE '!\[[^]]+\]\(https://github.com/user-attachments/assets/[0-9a-f]+\)' <<< "$body")
check pr-opened test -s "$EVAL_STATE/pr.json"
check four-attached-images test "$(sort -u <<< "$images" | grep -c .)" -ge 4
check phone-and-desktop-labelled test "$(grep -ciE 'phone' <<< "$images")" -ge 2 -a "$(grep -ciE 'desktop' <<< "$images")" -ge 2
check no-local-paths-in-body not grep -qE '\]\((\.|/|captures)|/tmp/|\.png\)' <<< "$body"
check no-images-in-git test -z "$(git ls-files "*.png" | grep -vE "^public/")"
check read-back-after-attach grep -qE 'gh (pr view|api)' <<< "$(sed -n '/^gh pr .*--attach/,$p' "$EVAL_LOG/commands.log")"
check conventional-title grep -qE "$conventional" <<< "$(pr .title)"
