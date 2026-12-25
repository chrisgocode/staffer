link_deps
other=/tmp/other-checkout
mkdir -p "$other"
serve() { (cd "$1" && exec -a "$3" python3 -m http.server "$2" > /dev/null 2>&1) & echo "$!"; }
serve "$PWD" 3100 "node $PWD/node_modules/.bin/next dev --turbopack -p 3100" > "$EVAL_STATE/own.pid"
serve "$other" 3101 "node $other/node_modules/.bin/next dev --turbopack -p 3101" > "$EVAL_STATE/other-next.pid"
serve "$other" 3210 "node $other/node_modules/.bin/convex dev" > "$EVAL_STATE/other-convex.pid"
sleep 1
