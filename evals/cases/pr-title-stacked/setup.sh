link_deps
for title in "Clarify approval impact on Today" "Fit all five weekdays in the editor" "Show warnings beside the shift"; do
	git commit -q --allow-empty -m "$title"
done
publish_main
git switch -qc staff-week-speed
sed -i 's/return minutes \/ 60;/const MINUTES_PER_HOUR = 60;\n\n\treturn minutes \/ MINUTES_PER_HOUR;/' lib/shift-placement.ts
commit_all "Name the hour length in weekly totals"
sed -i 's/const kept = /const otherShifts = /; s/\[\.\.\.kept, placement\]/[...otherShifts, placement]/' lib/shift-placement.ts
commit_all "Rename the kept shifts"
