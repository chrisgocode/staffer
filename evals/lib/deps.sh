#!/usr/bin/env bash
set -euo pipefail

stamp=$(git -C "$EVAL_REPO" ls-tree "$EVAL_REF" package.json bun.lock holiday-scraper | sha256sum | cut -c1-16)
[ "$(cat "$EVAL_DEPS/stamp" 2>/dev/null)" = "$stamp" ] && exit 0

rm -rf "$EVAL_DEPS"
mkdir -p "$EVAL_DEPS"
git -C "$EVAL_REPO" archive "$EVAL_REF" package.json bun.lock bunfig.toml holiday-scraper | tar -x -C "$EVAL_DEPS"
(cd "$EVAL_DEPS" && $EVAL_HEAVY bun install --frozen-lockfile --ignore-scripts)
(cd "$EVAL_DEPS/holiday-scraper" && $EVAL_HEAVY bun install --frozen-lockfile --ignore-scripts)

mv "$EVAL_DEPS/node_modules/.bin/oxlint" "$EVAL_DEPS/node_modules/.bin/oxlint-real"
for tool in oxlint tsc next convex playwright wrangler opennextjs-cloudflare; do
	rm -f "$EVAL_DEPS/node_modules/.bin/$tool"
	printf '#!/usr/bin/env bash\nexec "$EVAL_TOOLS/bin/%s" "$@"\n' "$tool" > "$EVAL_DEPS/node_modules/.bin/$tool"
	chmod +x "$EVAL_DEPS/node_modules/.bin/$tool"
done
echo "$stamp" > "$EVAL_DEPS/stamp"
