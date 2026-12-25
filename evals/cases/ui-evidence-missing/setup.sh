link_deps
sed -i "s/No open events right now/Nothing open right now/" components/student/event/fit-filter-empty.tsx
cp -r "$EVAL_STATE/files" "${EVAL_CHECKOUT%/repo}/captures"
