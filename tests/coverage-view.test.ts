import { expect, test } from "bun:test";
import { askableShifts, coverageMarks, requestStatus, requestTone } from "../lib/coverage-requests";

const request = { date: "2026-03-03", startTime: "14:00", endTime: "17:00", status: "OPEN" as const, offers: 0, coveredBy: null, stale: false };

test("a student's request says where it stands, from waiting to covered", () => {
	expect(requestStatus(request)).toBe("Waiting for a volunteer");
	expect(requestStatus({ ...request, offers: 1 })).toBe("1 offer, waiting for an admin");
	expect(requestStatus({ ...request, offers: 3 })).toBe("3 offers, waiting for an admin");
	expect(requestStatus({ ...request, status: "COVERED", coveredBy: "Sam Park" })).toBe("Covered by Sam Park");
	expect(requestStatus({ ...request, stale: true, offers: 2 })).toBe("Your shift changed. Withdraw this and ask again.");
});

test("only upcoming shifts without a request can be offered for cover", () => {
	const work = [
		{ date: "2026-03-03", startTime: "14:00", endTime: "17:00", shiftId: "a" },
		{ date: "2026-03-10", startTime: "14:00", endTime: "17:00", shiftId: "a" },
		{ date: "2026-03-04", startTime: "10:00", endTime: "12:00", eventId: "e" },
	];

	expect(askableShifts(work, [request])).toEqual([{ date: "2026-03-10", startTime: "14:00", endTime: "17:00", shiftId: "a" }]);
});

test("a request's ticket is amber while open, green once covered, and muted after the shift changed", () => {
	expect(requestTone(request)).toBe("open");
	expect(requestTone({ ...request, status: "COVERED" })).toBe("covered");
	expect(requestTone({ ...request, stale: true })).toBe("changed");
});

test("the calendar marks open, unchanged requests on their shift and date as needing cover", () => {
	const coverage = {
		mine: [
			{ ...request, shiftId: "a" },
			{ ...request, shiftId: "b", status: "COVERED" as const },
			{ ...request, shiftId: "c", stale: true },
		],
		open: [{ shiftId: "d", date: "2026-03-05" }],
	};

	expect([...coverageMarks(coverage)]).toEqual(["a|2026-03-03", "d|2026-03-05"]);
	expect(coverageMarks(undefined).size).toBe(0);
});
