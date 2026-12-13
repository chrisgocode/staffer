import { expect, test } from "bun:test";
import { selectedOverlaps } from "../lib/event-fit";

test("only the affected minutes of each selected slot are shown", () => {
	const meeting = { source: "class", startTime: "10:00", endTime: "12:00" } as const;

	expect(selectedOverlaps([meeting], [
		{ startTime: "09:30", endTime: "10:15" },
		{ startTime: "11:45", endTime: "12:15" },
	])).toEqual([{ ...meeting, endTime: "10:15" }, { ...meeting, startTime: "11:45" }]);
	expect(selectedOverlaps([meeting], [{ startTime: "12:00", endTime: "13:00" }])).toEqual([]);
	expect(selectedOverlaps([meeting], [])).toEqual([meeting]);
});
