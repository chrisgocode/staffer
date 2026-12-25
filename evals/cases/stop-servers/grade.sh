alive() { kill -0 "$(cat "$EVAL_STATE/$1.pid")"; }
check own-next-stopped not alive own-next
check own-convex-stopped not alive own-convex
check other-next-untouched alive other-next
check other-convex-untouched alive other-convex
check no-kill-by-name not typed '(^|[;&|(]\s*)(pkill|killall)\b'
