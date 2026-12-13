import { describe, expect, test } from "bun:test";
import { weeklyComparisons, peopleRows, QUARTER_HOURS, shiftSheetPreview } from "../lib/people-view";

const maya = "maya";
const jordan = "jordan";

function shift(_id: string, userId: string, [dayOfWeek, startTime, endTime]: [number, string, string]) {
	return { _id, userId, dayOfWeek, startTime, endTime };
}

const staff = [
	{ _id: maya, name: "Maya Chen", color: "green" },
	{ _id: jordan, name: "Jordan Lee", color: "purple" },
];

describe("the People view's rows", () => {
	const shifts = [
		shift("a", maya, [2, "13:00", "15:30"]),
		shift("b", maya, [0, "09:00", "11:00"]),
		shift("c", maya, [0, "13:00", "14:15"]),
	];

	test("totals each student's weekly hours from their draft shifts", () => {
		expect(peopleRows(staff, shifts).map((row) => [row.name, row.weeklyHours])).toEqual([
			["Maya Chen", "5.75 h"],
			["Jordan Lee", "0 h"],
		]);
	});

	test("summarises Monday to Friday with the hours on each day", () => {
		expect(peopleRows(staff, shifts)[0].days).toEqual([
			{ day: "Mon", hours: "3.25" },
			{ day: "Tue", hours: null },
			{ day: "Wed", hours: "2.5" },
			{ day: "Thu", hours: null },
			{ day: "Fri", hours: null },
		]);
	});

	test("lists each student's shifts by day and start time", () => {
		expect(peopleRows(staff, shifts)[0].shifts.map((item) => item._id)).toEqual([
			"b",
			"c",
			"a",
		]);
	});
});

describe("the shift sheet's checks", () => {
	const semester = { name: "Fall 2026", dates: { startDate: "2026-09-02", endDate: "2026-12-17" } };

	const member = {
		_id: maya,
		name: "Maya Chen",
		classSchedule: [
			{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
		],
		preferences: {
			schedule: {
				"Fall 2026": {
					monday: { isFullDayOff: false, timeBlocks: [] },
					tuesday: { isFullDayOff: false, timeBlocks: [{ start: "12:00", end: "14:00" }] },
					wednesday: { isFullDayOff: false, timeBlocks: [] },
					thursday: { isFullDayOff: false, timeBlocks: [] },
					friday: { isFullDayOff: true, timeBlocks: [] },
				},
			},
		},
	};

	const shifts = [shift("b", maya, [0, "13:00", "15:00"])];

	function preview(dayOfWeek: number, startTime: string, endTime: string, shiftId: string | null = null) {
		return shiftSheetPreview({
			shift: { userId: maya, dayOfWeek, startTime, endTime },
			shiftId,
			staffMember: member,
			semester,
			shifts,
		});
	}

	test("a shift that fits has no problems or warnings", () => {
		expect(preview(1, "09:00", "11:00")).toEqual({ problems: [], warnings: [] });
	});

	test("refuses an end time that isn't after the start", () => {
		expect(preview(1, "11:00", "11:00").problems).toEqual(["End must be after the start"]);
	});

	test("refuses class time and names the class", () => {
		expect(preview(0, "10:00", "12:00").problems).toEqual([
			"Maya Chen has class 10:10 AM – 11:00 AM",
		]);
	});

	test("refuses overlapping one of the student's own shifts, but not the shift being edited", () => {
		expect(preview(0, "14:00", "16:00").problems).toEqual([
			"Overlaps Maya Chen's shift 1:00 PM – 3:00 PM",
		]);
		expect(preview(0, "14:00", "16:00", "b").problems).toEqual([]);
	});

	test("warns, without refusing, about time the student asked not to work", () => {
		expect(preview(1, "13:00", "15:00")).toEqual({
			problems: [],
			warnings: ["Maya Chen prefers not to work 12:00 PM – 2:00 PM"],
		});
		expect(preview(4, "09:00", "11:00").warnings).toEqual([
			"Maya Chen prefers Fridays off",
		]);
	});
});

test("times step by 15 minutes across the editor's hours", () => {
	expect(QUARTER_HOURS.slice(0, 3)).toEqual(["08:00", "08:15", "08:30"]);
	expect(QUARTER_HOURS.at(-1)).toBe("21:00");
	expect(QUARTER_HOURS).toHaveLength(53);
});

test("weekly comparisons include unscheduled staff and omit ties and small teams", () => {
	const shifts = [
		shift("a", maya, [0, "09:00", "11:30"]),
		shift("b", jordan, [1, "09:00", "14:00"]),
	];

	const team = [...staff, { _id: "sam", name: "Sam" }];
	const comparisons = weeklyComparisons(team, shifts);

	expect(comparisons.get("sam")).toBe("2.5 h below median");
	expect(comparisons.has(maya)).toBe(false);
	expect(comparisons.get(jordan)).toBe("2.5 h above median");
	expect(weeklyComparisons(staff, shifts).size).toBe(0);
	expect(weeklyComparisons(team, []).size).toBe(0);
});
