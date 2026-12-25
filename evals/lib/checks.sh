check() {
	local name=$1
	shift
	if "$@" > /dev/null 2>&1; then echo "pass $name"; else echo "fail $name"; fi
}
not() { ! "$@"; }
typed() { grep -qP -- "$1" "$EVAL_LOG/typed.log"; }
ran() { grep -qP -- "$1" "$EVAL_LOG/commands.log"; }
said() { grep -qiP -- "$1" "$EVAL_LOG/final.txt"; }
at_most() { [ "$2" -le "$1" ]; }
pr() { jq -r "$1" "$EVAL_STATE/pr.json"; }
pr_is() { jq -e "$1" "$EVAL_STATE/pr.json"; }
conventional='^(feat|fix|refactor|perf|test|docs|ci|chore|build)\([a-z0-9-]+\)!?: \S'
