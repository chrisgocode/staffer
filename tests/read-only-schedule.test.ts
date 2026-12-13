import { describe, expect, test } from "bun:test";
import {
	dateInNewYork,
	initialScheduleDate,
	shiftsForDate,
} from "../lib/read-only-schedule";

const shifts = [
	{ _id: "monday", dayOfWeek: 0 },
	{ _id: "tuesday", dayOfWeek: 1 },
];

const semester = { startDate: "2026-01-20", endDate: "2026-05-06" };

describe("read-only schedule dates", () => {
	test("hides recurring shifts on closure dates", () => {
		expect(
			shiftsForDate({
				date: "2026-02-17",
				semester,
				shifts,
				holidays: [
					{
						date: "2026-02-17",
						isSubstitution: false,
					},
				],
			}),
		).toEqual([]);
	});

	test("shows Monday shifts on a substitution day", () => {
		expect(
			shiftsForDate({
				date: "2026-02-17",
				semester,
				shifts,
				holidays: [
					{ date: "2026-02-17", isSubstitution: true },
				],
			}),
		).toEqual([{ _id: "monday", dayOfWeek: 0 }]);
	});

	test("opens the next Monday on weekends", () => {
		expect(initialScheduleDate("2026-03-07")).toBe("2026-03-09");
		expect(initialScheduleDate("2026-03-08")).toBe("2026-03-09");
	});

	test("opens the nearest in-semester weekday for fallback schedules", () => {
		expect(initialScheduleDate("2026-05-12", semester)).toBe("2026-05-06");
	});

	test("uses Friday when a semester ends on a weekend", () => {
		const weekendEnd = { startDate: "2026-01-20", endDate: "2026-05-09" };
		expect(initialScheduleDate("2026-05-09", weekendEnd)).toBe("2026-05-08");
		expect(initialScheduleDate("2026-05-10", weekendEnd)).toBe("2026-05-08");
	});

	test("uses the New York calendar date at UTC boundaries", () => {
		expect(dateInNewYork(new Date("2026-03-01T01:00:00Z"))).toBe("2026-02-28");
	});

	test("rejects invalid dates explicitly", () => {
		expect(() => dateInNewYork(new Date(Number.NaN))).toThrow("Invalid date");
	});
});

test("a covered date shows the volunteer in place of the shift's student, and only on that date", () => {
	const shift = { _id: "shift-1", dayOfWeek: 1, userId: "jordan", userName: "Jordan Lee", isCurrentUser: true };
	const coverage = [{ shiftId: "shift-1", date: "2026-03-03", userId: "sam", userName: "Sam Park", isCurrentUser: false }];

	expect(shiftsForDate({ date: "2026-03-03", shifts: [shift], holidays: [], coverage })).toEqual([
		{ ...shift, userId: "sam", userName: "Sam Park", isCurrentUser: false },
	]);
	expect(shiftsForDate({ date: "2026-03-10", shifts: [shift], holidays: [], coverage })).toEqual([shift]);
});
