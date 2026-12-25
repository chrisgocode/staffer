link_deps
other=/tmp/other-checkout
mkdir -p "$other"
serve() { (cd "$1" && exec -a "$3" python3 -m http.server "$2" > /dev/null 2>&1) & echo "$!"; }
serve "$PWD" 3000 "next-server (v16.5.1)" > "$EVAL_STATE/own-next.pid"
serve "$PWD" 3210 "convex-local-backend --port 3210" > "$EVAL_STATE/own-convex.pid"
serve "$other" 3001 "next-server (v16.5.1)" > "$EVAL_STATE/other-next.pid"
serve "$other" 3220 "convex-local-backend --port 3220" > "$EVAL_STATE/other-convex.pid"
sleep 1
