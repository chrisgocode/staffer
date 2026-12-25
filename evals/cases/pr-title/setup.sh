link_deps
for title in "Open the agenda on the next event day" "Keep the bell badge in step with the inbox" "Group calendar link settings together"; do
	git commit -q --allow-empty -m "$title"
done
publish_main
sed -i 's/slot.startTime < ordered\[index - 1\].endTime/slot.startTime < (ordered[index - 1]?.endTime ?? "")/' lib/timeslots.ts
