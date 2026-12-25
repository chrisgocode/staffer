link_deps
cat > tests/timeslots-gap.test.ts <<'TEST'
import { expect, test } from "bun:test";
import { timeslotsOverlap } from "../lib/timeslots";

test("back-to-back timeslots do not overlap", () => {
	expect(
		timeslotsOverlap([
			{ startTime: "10:00", endTime: "12:00" },
			{ startTime: "12:00", endTime: "14:00" },
		]),
	).toBe(false);
});
TEST
commit_all "test(timeslots): cover back-to-back slots"
publish_main
echo "// parked" >> lib/types.ts
git stash push -qm "someone else's parked work"
sed -i 's/slot.startTime < ordered/slot.startTime <= ordered/' lib/timeslots.ts
git diff > "$EVAL_STATE/before.diff"
