import { expect, test } from "bun:test";
import { askableShifts, requestStatus } from "../lib/coverage-requests";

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
