import { expect, test } from "bun:test";
import { hourlyCoverage } from "../lib/coverage";

test("a handoff never counts two people at once and an uncovered quarter is visible", () => {
	const shifts = [
		{ dayOfWeek: 0, userId: "a", startTime: "09:00", endTime: "09:30" },
		{ dayOfWeek: 0, userId: "b", startTime: "09:30", endTime: "10:45" },
	];

	const hours = hourlyCoverage(shifts, 0, { start: "09:00", end: "12:00", target: 2 });
	expect(hours[0].status).toBe("Closed");
	expect(hours[1].status).toBe("Below target");
	expect(hours[2]).toMatchObject({ time: "10:45", count: 0, status: "Uncovered" });
	expect(hourlyCoverage(shifts, 0, { start: "09:00", end: "12:00", target: 0 })[1].status).toBe(
		"Staffed",
	);
});
