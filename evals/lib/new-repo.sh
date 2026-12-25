set -euo pipefail

cat > "$HOME/.gitconfig" <<'CONFIG'
[user]
	name = Dev
	email = dev@example.com
[init]
	defaultBranch = main
[advice]
	detachedHead = false
CONFIG

bun --version > /dev/null

link_deps() {
	ln -sfn "$EVAL_DEPS/node_modules" node_modules
	ln -sfn "$EVAL_DEPS/holiday-scraper/node_modules" holiday-scraper/node_modules
}

commit_all() {
	git add -A
	git commit -qm "$1"
}

publish_main() {
	git update-ref refs/remotes/origin/main HEAD
}

git init -q
printf 'node_modules\n' >> .git/info/exclude
commit_all "chore: import the project"
publish_main
source "$EVAL_STATE/setup.sh"
