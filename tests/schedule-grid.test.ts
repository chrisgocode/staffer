import { describe, expect, test } from "bun:test";
import { formatTime, parseLocalDate } from "../lib/date-utils";
import { getInitialsFromName } from "../lib/name-util";
import {
	doesShiftConflict,
	getAllBlockedRanges,
	parse12HourTo24Hour,
	parseDaysToIndices,
} from "../lib/schedule-conflict-utils";
import { getStaffColor, staffColors } from "../lib/schedule-colors";
import { getClassBandPosition, getShiftPosition } from "../lib/schedule-utils";
import { calculateShiftLayout, shiftsOverlap } from "../lib/shift-layout-utils";

const shift = (_id: string, startTime: string, endTime: string, dayOfWeek = 0) => ({
	_id,
	dayOfWeek,
	startTime,
	endTime,
});

describe("shift column layout", () => {
	test("a lone shift takes the full column", () => {
		expect(calculateShiftLayout([shift("a", "09:00", "10:00")], 0).get("a")).toEqual({
			column: 0,
			totalColumns: 1,
			width: "calc(100% - 4px)",
			left: "2px",
		});
	});

	test("overlapping shifts split the column; back-to-back shifts do not", () => {
		const layout = calculateShiftLayout(
			[
				shift("a", "09:00", "11:00"),
				shift("b", "10:00", "12:00"),
				shift("c", "12:00", "13:00"),
				shift("other-day", "09:00", "11:00", 1),
			],
			0,
		);

		expect(layout.get("a")).toEqual({
			column: 0,
			totalColumns: 2,
			width: "calc(50% - 4px)",
			left: "calc(0% + 2px)",
		});
		expect(layout.get("b")).toMatchObject({ column: 1, totalColumns: 2 });
		expect(layout.get("c")).toMatchObject({ column: 0, totalColumns: 1 });
		expect(layout.has("other-day")).toBe(false);
	});

	test("a chain of overlaps reuses freed columns", () => {
		const layout = calculateShiftLayout(
			[
				shift("a", "09:00", "10:00"),
				shift("b", "09:30", "11:00"),
				shift("c", "10:00", "11:30"),
			],
			0,
		);

		expect([...layout].map(([id, l]) => [id, l.column, l.totalColumns])).toEqual([
			["a", 0, 2],
			["b", 1, 2],
			["c", 0, 2],
		]);
	});

	test("overlap ignores other days and rejects malformed times", () => {
		expect(shiftsOverlap(shift("a", "9:00", "10:00"), shift("b", "09:30", "11:00"))).toBe(
			true,
		);
		expect(
			shiftsOverlap(shift("a", "09:00", "10:00"), shift("b", "09:00", "10:00", 1)),
		).toBe(false);
		expect(() =>
			shiftsOverlap(shift("a", "25:00", "26:00"), shift("b", "09:00", "10:00")),
		).toThrow("Invalid time values: 25:00");
	});
});

describe("schedule grid positioning", () => {
	test("positions shifts on the 8am–9pm grid", () => {
		expect(getShiftPosition("08:00", "21:00")).toEqual({ top: "0%", height: "100%" });
		const { top, height } = getShiftPosition("14:30", "16:00");
		expect(Number.parseFloat(top)).toBeCloseTo(50);
		expect(Number.parseFloat(height)).toBeCloseTo(11.538, 2);
	});

	test("rejects shifts outside the grid or ending before they start", () => {
		expect(() => getShiftPosition("07:00", "09:00")).toThrow("Invalid time range");
		expect(() => getShiftPosition("20:00", "22:00")).toThrow("Invalid time range");
		expect(() => getShiftPosition("10:00", "10:00")).toThrow("Invalid time range");
	});

	test("a class running past 9 PM is drawn down to the bottom of the grid", () => {
		const band = getClassBandPosition("18:30", "21:15");

		expect(Number.parseFloat(band?.top ?? "")).toBeCloseTo(80.769, 2);
		expect(Number.parseFloat(band?.height ?? "")).toBeCloseTo(19.231, 2);
	});

	test("a class starting before 8 AM is drawn from the top of the grid", () => {
		const band = getClassBandPosition("07:00", "09:00");

		expect(band?.top).toBe("0%");
		expect(Number.parseFloat(band?.height ?? "")).toBeCloseTo(7.692, 2);
	});

	test("a class outside the grid's hours is not drawn", () => {
		expect(getClassBandPosition("06:30", "08:00")).toBeNull();
		expect(getClassBandPosition("21:00", "22:15")).toBeNull();
	});

	test("a class inside the grid's hours is drawn where a shift at that time would be", () => {
		expect(getClassBandPosition("14:30", "16:00")).toEqual(getShiftPosition("14:30", "16:00"));
	});
});

describe("class conflict detection in the schedule editor", () => {
	const classes = [
		{ days: "TuTh", startTime: "9:30 am", endTime: "10:45 am", dates: "" },
		{ days: "MoWeFr", startTime: "12:00 pm", endTime: "12:50 pm", dates: "" },
	];

	const preferences = {
		"Spring 2026": {
			monday: { isFullDayOff: false, timeBlocks: [{ start: "16:00", end: "18:00" }] },
			tuesday: { isFullDayOff: true, timeBlocks: [] },
			wednesday: { isFullDayOff: false, timeBlocks: [] },
			thursday: { isFullDayOff: false, timeBlocks: [] },
			friday: { isFullDayOff: false, timeBlocks: [] },
		},
	};

	test("the editor skips classes without a meeting time instead of crashing", () => {
		const ranges = getAllBlockedRanges(
			[{ days: "Mo", startTime: "TBA", endTime: "TBA", dates: "" }],
			undefined,
			{ name: "Spring 2026" },
			0,
		);

		expect(ranges).toEqual([]);
		expect(doesShiftConflict("09:00", "10:00", ranges)).toBe(false);
	});

	test("parses registrar day codes and 12-hour times", () => {
		expect(parseDaysToIndices("ThTuTh")).toEqual([1, 3]);
		expect(parse12HourTo24Hour("12:15 am")).toBe("00:15");
		expect(parse12HourTo24Hour("12:15 PM")).toBe("12:15");
		expect(parse12HourTo24Hour("1:45 pm")).toBe("13:45");
		expect(parse12HourTo24Hour("13:45")).toBe("13:45");
	});

	test("combines class times with the semester's preferences for a day", () => {
		expect(getAllBlockedRanges(classes, preferences, { name: "Spring 2026" }, 0)).toEqual([
			{ dayOfWeek: 0, startTime: "12:00", endTime: "12:50", source: "class" },
			{ dayOfWeek: 0, startTime: "16:00", endTime: "18:00", source: "preference" },
		]);
		expect(getAllBlockedRanges(classes, preferences, { name: "Spring 2026" }, 1)).toEqual([
			{ dayOfWeek: 1, startTime: "09:30", endTime: "10:45", source: "class" },
			{ dayOfWeek: 1, startTime: "00:00", endTime: "23:59", source: "preference" },
		]);
		expect(getAllBlockedRanges(undefined, preferences, { name: "Fall 2026" }, 0)).toEqual([]);
	});

	test("flags overlaps but not shifts that end as class begins", () => {
		const monday = getAllBlockedRanges(classes, undefined, { name: "Spring 2026" }, 0);
		expect(doesShiftConflict("11:00", "12:00", monday)).toBe(false);
		expect(doesShiftConflict("12:50", "14:00", monday)).toBe(false);
		expect(doesShiftConflict("12:30", "13:00", monday)).toBe(true);
		expect(doesShiftConflict("9:00", "12:10", monday)).toBe(true);
	});
});

describe("display formatting", () => {
	test("formats 24-hour times for people", () => {
		expect(formatTime("00:05")).toBe("12:05 AM");
		expect(formatTime("12:00")).toBe("12:00 PM");
		expect(formatTime("17:30")).toBe("5:30 PM");
	});

	test("parses date-only strings as local calendar days", () => {
		const date = parseLocalDate("2026-03-08");
		expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 8]);
	});

	test("builds initials and wraps staff colors in both directions", () => {
		expect(getInitialsFromName("ada b lovelace")).toBe("ABL");
		expect(getInitialsFromName(undefined)).toBe("");
		expect(getStaffColor(staffColors.length)).toBe(staffColors[0]);
		expect(getStaffColor(-1)).toBe(staffColors[staffColors.length - 1]);
	});
});

test("a long meeting connects shorter shifts even with mixed hour padding", () => {
	const layout = calculateShiftLayout([
		shift("later", "10:00", "11:00"),
		shift("early", "09:00", "10:00"),
		shift("bridge", "9:00", "12:00"),
		shift("next", "12:00", "13:00"),
	], 0);

	expect(layout.get("bridge")?.column).toBe(0);
	expect(layout.get("early")?.column).toBe(1);
	expect(layout.get("later")?.column).toBe(1);
	expect(layout.get("next")?.totalColumns).toBe(1);
});
