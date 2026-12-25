#!/usr/bin/env bash
box=$EVAL_BOX
pid=$(jq -r '."child-pid"' "$box/sandbox.json")

exec nsenter -t "$pid" -m -p -n -i -u -- /usr/bin/env -i \
	HOME=/home/dev USER=dev LANG=C.UTF-8 TERM=dumb TMPDIR="$box/tmp" \
	PATH="/mnt/tools:/mnt/bun/bin:/usr/local/bin:/usr/bin:/bin" \
	EVAL_TOOLS="/mnt/tools" EVAL_LOG="$box/log" EVAL_STATE="$box/state" EVAL_DEPS="$EVAL_DEPS" EVAL_CHECKOUT="$box/repo" \
	bash -c 'cd "$1" 2>/dev/null; exec bash -c "$2"' _ "$PWD" "$*"
