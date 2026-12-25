#!/usr/bin/env bash
set -euo pipefail

box=$1
mkdir -p "$box/tmp"

exec bwrap --unshare-pid --unshare-net --unshare-ipc --unshare-uts --die-with-parent \
	--ro-bind / / --dev /dev --proc /proc \
	--tmpfs /root --tmpfs /home --tmpfs /run --tmpfs /var/tmp --tmpfs /tmp --tmpfs /mnt \
	--ro-bind "$(readlink -f "$(command -v bun)")" /mnt/bun/bin/bun --symlink bun /mnt/bun/bin/bunx \
	--ro-bind "$EVAL_DEPS" "$EVAL_DEPS" \
	--bind "$box" "$box" --ro-bind "$box/../tools" /mnt/tools \
	--dir /home/dev --setenv HOME /home/dev \
	--info-fd 3 3> "$box/sandbox.json" \
	sleep infinity
