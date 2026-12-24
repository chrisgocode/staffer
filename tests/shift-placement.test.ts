import { describe, expect, test } from "bun:test";
import type { Id } from "../convex/_generated/dataModel";
import { placeShift, weeklyHoursWith } from "../lib/shift-placement";
import type { Shift, StaffMember } from "../lib/types";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const userId = (name: string) => name as Id<"users">;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const shiftId = (name: string) => name as Id<"staffShifts">;

const ada: StaffMember = {
	_id: userId("ada"),
	name: "Ada",
	email: "ada@example.com",
	color: "bg-red-500",
	classSchedule: [{ days: "Mo", startTime: "1:00 pm", endTime: "2:30 pm", dates: "" }],
};

const bob: StaffMember = {
	_id: userId("bob"),
	name: "Bob",
	email: "bob@example.com",
	color: "bg-blue-500",
	preferences: {
		schedule: {
			"Spring 2026": {
				monday: { isFullDayOff: false, timeBlocks: [{ start: "16:00", end: "18:00" }] },
				tuesday: { isFullDayOff: false, timeBlocks: [] },
				wednesday: { isFullDayOff: false, timeBlocks: [] },
				thursday: { isFullDayOff: false, timeBlocks: [] },
				friday: { isFullDayOff: false, timeBlocks: [] },
			},
		},
	},
};

const morning: Shift = {
	_id: shiftId("morning"),
	userId: ada._id,
	userName: "Ada",
	color: "bg-red-500",
	dayOfWeek: 1,
	startTime: "09:00",
	endTime: "11:00",
	zIndex: 7,
};

const afternoon: Shift = {
	...morning,
	_id: shiftId("afternoon"),
	startTime: "14:00",
	endTime: "16:00",
	zIndex: 3,
};

const draft = {
	shifts: [morning, afternoon],
	semester: { name: "Spring 2026" },
	newShiftId: shiftId("new"),
};

const at = (dayOfWeek: number, startTime: string, endTime: string) => ({
	dayOfWeek,
	startTime,
	endTime,
});

describe("placing a shift on the calendar", () => {
	test("drawing adds the student's shift on top of the others", () => {
		expect(placeShift(draft, ada, at(2, "09:00", "12:15"))).toEqual({
			problems: [],
			warnings: [],
			shifts: [
				morning,
				afternoon,
				{
					_id: shiftId("new"),
					userId: ada._id,
					userName: "Ada",
					color: "bg-red-500",
					dayOfWeek: 2,
					startTime: "09:00",
					endTime: "12:15",
					zIndex: 8,
				},
			],
		});
	});

	test("a student's shift cannot land in their class", () => {
		const placed = placeShift(draft, ada, at(0, "14:00", "15:00"));
		expect(placed.problems).toEqual(["Ada has class 1:00 PM – 2:30 PM"]);
		expect(placed.shifts).toBe(draft.shifts);
	});

	test("a shift cannot be moved onto the student's other shift", () => {
		const placed = placeShift(draft, ada, at(1, "15:00", "17:00"), morning);
		expect(placed.problems).toHaveLength(1);
		expect(placed.shifts).toBe(draft.shifts);
	});

	test("a shift may overlap its own old time when moved, but not when copied", () => {
		expect(placeShift(draft, ada, at(1, "10:00", "12:00"), morning).shifts).toEqual([
			{ ...morning, startTime: "10:00", endTime: "12:00" },
			afternoon,
		]);
		expect(placeShift(draft, ada, at(1, "10:00", "12:00")).problems).toHaveLength(1);
	});

	test("handing a shift over gives it the new student's name and colour", () => {
		expect(placeShift(draft, bob, at(1, "09:00", "11:00"), morning).shifts).toEqual([
			{ ...morning, userId: bob._id, userName: "Bob", color: "bg-blue-500" },
			afternoon,
		]);
	});

	test("a preference warns without blocking the shift", () => {
		const placed = placeShift(draft, bob, at(0, "15:00", "17:00"));
		expect(placed.problems).toEqual([]);
		expect(placed.warnings).toHaveLength(1);
		expect(placed.shifts).toHaveLength(3);
	});
});

describe("weekly hours while dragging", () => {
	test("a resized shift replaces its old hours", () => {
		expect(weeklyHoursWith(draft.shifts, ada._id, at(1, "09:00", "12:30"), morning._id)).toBe(5.5);
	});

	test("a new or copied shift adds to the week", () => {
		expect(weeklyHoursWith(draft.shifts, ada._id, at(2, "09:00", "10:00"))).toBe(5);
	});

	test("a shift handed to another student counts towards theirs", () => {
		expect(weeklyHoursWith(draft.shifts, bob._id, at(1, "09:00", "11:00"), morning._id)).toBe(2);
	});
});
