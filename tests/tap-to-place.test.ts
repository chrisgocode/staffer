import { describe, expect, test } from "bun:test";
import type { Id } from "../convex/_generated/dataModel";
import { tapToPlace } from "../lib/tap-to-place";
import { GRID_END_HOUR, GRID_START_HOUR } from "../lib/schedule-utils";
import type { Shift, StaffMember } from "../lib/types";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const mayaId = "maya" as Id<"users">;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const newShiftId = "temp-1" as Id<"staffShifts">;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const existingId = "shift-1" as Id<"staffShifts">;

const maya: StaffMember = {
	_id: mayaId,
	name: "Maya Chen",
	email: "maya@example.com",
	color: "bg-blue-500",
	classSchedule: [
		{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
	],
};

const existing: Shift = {
	_id: existingId,
	userId: mayaId,
	userName: "Maya Chen",
	dayOfWeek: 1,
	startTime: "13:00",
	endTime: "15:00",
	color: "bg-blue-500",
	zIndex: 1,
};

const semesterDates = { startDate: "2026-09-02", endDate: "2026-12-17" };

const percentAt = (hour: number) =>
	((hour - GRID_START_HOUR) / (GRID_END_HOUR - GRID_START_HOUR)) * 100;

function tap(dayOfWeek: number, hour: number, moving: Shift | null = null) {
	return tapToPlace({
		staffMember: maya,
		dayOfWeek,
		percentY: percentAt(hour),
		moving,
		context: { shifts: [existing], semesterDates, newShiftId },
	});
}

function placed(outcome: ReturnType<typeof tap>, id: Id<"staffShifts">) {
	if (outcome.kind !== "changed") throw new Error(`Expected a change, got ${outcome.kind}`);

	const shift = outcome.shifts.find((item) => item._id === id);

	return shift && [shift.dayOfWeek, shift.startTime, shift.endTime];
}

describe("placing a shift by tapping a lane", () => {
	test("a student who lost access while their shift was being moved keeps it where it was", () => {
		expect(
			tapToPlace({
				staffMember: { ...maya, lostAccess: true },
				dayOfWeek: 1,
				percentY: percentAt(16),
				moving: existing,
				context: { shifts: [existing], semesterDates, newShiftId },
			}),
		).toEqual({
			kind: "refused",
			reason: "Maya Chen no longer has student access. Their shifts can only be deleted.",
		});
	});

	test("snaps the tap down to the quarter hour and places the default hour", () => {
		expect(placed(tap(4, 9.4), newShiftId)).toEqual([4, "09:15", "10:15"]);
	});

	test("gives the new shift the student's name and colour on top of the others", () => {
		const outcome = tap(4, 9);

		expect(outcome.kind === "changed" && outcome.shifts.at(-1)).toMatchObject({
			userName: "Maya Chen",
			color: "bg-blue-500",
			zIndex: 2,
		});
	});

	test("a tap in the last hour ends the shift at the close of the day", () => {
		expect(placed(tap(4, 20.8), newShiftId)).toEqual([4, "20:00", "21:00"]);
	});

	test("refuses class time with the reason", () => {
		expect(tap(0, 10.5)).toEqual({
			kind: "refused",
			reason: "Cannot schedule shift during class time",
		});
	});

	test("refuses a tap that would overlap one of the student's shifts", () => {
		expect(tap(1, 12.5)).toEqual({
			kind: "refused",
			reason: "This conflicts with an existing shift",
		});
	});
});

describe("moving a shift by tapping a lane", () => {
	test("keeps the shift's length and moves it to the tapped time", () => {
		expect(placed(tap(3, 9, existing), existingId)).toEqual([3, "09:00", "11:00"]);
	});

	test("may move over its own old time", () => {
		expect(placed(tap(1, 14, existing), existingId)).toEqual([1, "14:00", "16:00"]);
	});

	test("refuses moving onto class time", () => {
		expect(tap(0, 9.5, existing).kind).toBe("refused");
	});
});
