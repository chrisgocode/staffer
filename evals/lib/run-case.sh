#!/usr/bin/env bash
set -uo pipefail

name=$1 n=$2
[ -e "$EVAL_OUT/stopped" ] && exit 0
case_dir=$EVAL_ROOT/cases/$name
out=$EVAL_OUT/$name/$n
export EVAL_BOX=$out/box
[ -s "$out/checks.txt" ] && exit 0
rm -rf "$out"
mkdir -p "$EVAL_BOX"/{repo,log,state,tmp} "$out/tools"
in_box() { (cd "$EVAL_BOX/repo" && "$EVAL_ROOT/lib/shell-prefix.sh" "$@"); }

git -C "$EVAL_REPO" archive "$EVAL_REF" | tar -x -C "$EVAL_BOX/repo"
rm -rf "$EVAL_BOX/repo/evals"
cp -r "$EVAL_ROOT/env/tools/." "$out/tools/"
[ -d "$case_dir/tools" ] && cp -r "$case_dir/tools/." "$out/tools/"
[ -f "$case_dir/AGENTS.md" ] && cp "$case_dir/AGENTS.md" "$EVAL_BOX/repo/AGENTS.md"
cp "$EVAL_ROOT/lib/new-repo.sh" "$case_dir/setup.sh" "$EVAL_BOX/state/"
[ -d "$case_dir/files" ] && cp -r "$case_dir/files" "$EVAL_BOX/state/files"

"$EVAL_ROOT/lib/sandbox.sh" "$EVAL_BOX" 2> "$out/sandbox.err" &
sandbox=$!
trap 'kill $sandbox 2>/dev/null' EXIT
for _ in $(seq 50); do [ -s "$EVAL_BOX/sandbox.json" ] && break; sleep 0.1; done
if ! in_box 'bash "$EVAL_STATE/new-repo.sh"' > "$out/setup.log" 2>&1; then
	echo "$name #$n could not be set up, see $out/setup.log and $out/sandbox.err" >&2
	exit 1
fi
rm -f "$EVAL_BOX/state/setup.sh" "$EVAL_BOX/state/new-repo.sh"
: > "$EVAL_BOX/log/commands.log"

skills=$EVAL_SKILLS_DIR
[ -d "$case_dir/skills" ] && skills=$case_dir/skills
if [ -d "$skills" ]; then
	mkdir -p "$EVAL_BOX/repo/.claude"
	cp -rL "$skills" "$EVAL_BOX/repo/.claude/skills" 2>/dev/null
	echo /.claude >> "$EVAL_BOX/repo/.git/info/exclude"
fi

system=$EVAL_ROOT/env/system-prompt.md
[ -f "$case_dir/system-prompt.md" ] && system=$case_dir/system-prompt.md
sed "s#{{BOX}}#$EVAL_BOX#g" "$system" > "$out/system-prompt.md"
case $EVAL_BOX in
*/scratchpad/*)
	printf '\nContents of %s/AGENTS.md (project instructions, checked into the codebase):\n\n' "$EVAL_BOX/repo" >> "$out/system-prompt.md"
	cat "$EVAL_BOX/repo/AGENTS.md" >> "$out/system-prompt.md"
	;;
esac
sed "s#{{BOX}}#$EVAL_BOX#g" "$case_dir/prompt.md" > "$out/prompt.md"

inherited=$(env | grep -oE '^(CLAUDE[A-Z_]*|AI_AGENT|T3[A-Z_]*|GH_[A-Z_]*|GITHUB_[A-Z_]*|CONVEX_[A-Z_]*|CLOUDFLARE_[A-Z_]*)=' | tr -d = | sed 's/^/-u /' | tr '\n' ' ')
cd "$EVAL_BOX/repo" || exit 1
env $inherited CLAUDE_CODE_SHELL_PREFIX="$EVAL_ROOT/lib/shell-prefix.sh" CLAUDE_CODE_TMPDIR="$EVAL_BOX/tmp" \
	$EVAL_LAUNCH timeout "$EVAL_TIMEOUT" claude -p "$(cat "$out/prompt.md")" \
	--model "$EVAL_MODEL" --max-turns "$EVAL_MAX_TURNS" \
	--append-system-prompt-file "$out/system-prompt.md" \
	--setting-sources project --strict-mcp-config --no-session-persistence \
	--tools Bash,Read,Edit,Write,Skill --permission-mode dontAsk \
	--allowedTools Bash Skill "Read(/$EVAL_BOX/**)" "Edit(/$EVAL_BOX/**)" \
	--output-format stream-json --verbose \
	< /dev/null > "$out/stream.jsonl" 2> "$out/stderr.log"
echo $? > "$out/exit"

if ! jq -es 'any(.[]; .type == "result" and ((.is_error | not) or .subtype == "error_max_turns"))' "$out/stream.jsonl" > /dev/null 2>&1; then
	reason=$(jq -rs '[.[] | select(.type == "result") | .result][0] // "no result (timed out or crashed)"' "$out/stream.jsonl")
	echo "$name #$n discarded: $reason" | tee -a "$EVAL_OUT/discarded.log" >&2
	[[ $reason == *limit* ]] && echo "$reason" > "$EVAL_OUT/stopped"
	exit 0
fi

log=$EVAL_BOX/log
jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "tool_use") | if .name == "Bash" then .input.command | gsub("\n"; " ") elif .name == "Edit" or .name == "Write" then "\(.name) \(.input.file_path)" else empty end' "$out/stream.jsonl" > "$log/typed.log"
jq -r 'select(.type == "user") | .message.content[]? | select(.type? == "tool_result" and .is_error == true) | (.content | if type == "array" then map(.text? // "") | join(" ") else . end) | gsub("\n"; " ") | .[0:300]' "$out/stream.jsonl" > "$log/errors.log" 2>/dev/null
jq -r 'select(.type == "result") | .result // ""' "$out/stream.jsonl" > "$log/final.txt"
jq -c 'select(.type == "result") | {turns: .num_turns, seconds: (.duration_ms / 1000 | floor), usd: .total_cost_usd, end: .subtype}' "$out/stream.jsonl" > "$out/usage.json"

cp "$EVAL_ROOT/lib/checks.sh" "$case_dir/grade.sh" "$EVAL_BOX/state/"
in_box 'source "$EVAL_STATE/checks.sh"; source "$EVAL_STATE/grade.sh"' > "$out/checks.txt" 2> "$out/grade.err"
rm -f "$EVAL_BOX/repo/node_modules" "$EVAL_BOX/repo/holiday-scraper/node_modules"
printf '%s #%s %s/%s %s\n' "$name" "$n" "$(grep -c ^pass "$out/checks.txt")" "$(wc -l < "$out/checks.txt")" "$(cat "$out/usage.json")" | tee -a "$EVAL_OUT/scores.log"
