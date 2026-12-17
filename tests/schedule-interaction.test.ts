import { describe, expect, test } from "bun:test";
import {
	idleInteraction,
	type InteractionOutcome,
	outcomeOf,
	type ScheduleInteraction,
	type ScheduleInteractionAction,
	transition,
} from "../lib/schedule-interaction";
import type { Id } from "../convex/_generated/dataModel";
import { GRID_END_HOUR, GRID_START_HOUR } from "../lib/schedule-utils";
import type { Shift, StaffMember } from "../lib/types";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const userId = "user-1" as Id<"users">;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const shiftId = "shift-1" as Id<"staffShifts">;

const staff: StaffMember = {
	_id: userId,
	name: "Ada",
	email: "ada@example.com",
	color: "bg-red-500",
};

const shift: Shift = {
	_id: shiftId,
	userId,
	userName: "Ada",
	dayOfWeek: 1,
	startTime: "10:00",
	endTime: "12:00",
	color: "bg-blue-500",
	zIndex: 1,
};

function run(...actions: ScheduleInteractionAction[]): ScheduleInteraction {
	return actions.reduce(transition, idleInteraction);
}

const percentAt = (hour: number) =>
	((hour - GRID_START_HOUR) / (GRID_END_HOUR - GRID_START_HOUR)) * 100;

describe("starting an interaction", () => {
	test("dragging a staff member from the sidebar", () => {
		expect(run({ type: "staffDragStart", staffMember: staff })).toEqual({
			kind: "draggingNewStaff",
			staffMember: staff,
			preview: null,
		});
	});

	test("moving a shift keeps its staff member", () => {
		expect(run({ type: "shiftDragStart", shift, staffMember: staff })).toEqual({
			kind: "movingShift",
			staffMember: staff,
			shift,
			preview: null,
		});
	});

	test("resizing copies the shift so the original is untouched", () => {
		const state = run({
			type: "resizeStart",
			shift,
			edge: "top",
			staffMember: staff,
		});

		expect(state).toEqual({
			kind: "resizing",
			staffMember: staff,
			edge: "top",
			temp: shift,
		});

		if (state.kind !== "resizing") throw new Error("expected resizing");

		expect(state.temp).not.toBe(shift);
	});

	test("the newest interaction replaces an unfinished one", () => {
		const state = run(
			{ type: "staffDragStart", staffMember: staff },
			{ type: "shiftDragStart", shift, staffMember: staff },
		);

		expect(state.kind).toBe("movingShift");
	});

	test("idle has no staff member", () => {
		expect(idleInteraction.staffMember).toBeNull();
	});
});

describe("drop previews", () => {
	test("a new staff shift previews as an hour in the staff colour", () => {
		const state = run(
			{ type: "staffDragStart", staffMember: staff },
			{ type: "previewAt", day: 2, percentY: percentAt(9) },
		);

		expect(state).toMatchObject({
			kind: "draggingNewStaff",
			preview: {
				day: 2,
				startTime: "09:00",
				endTime: "10:00",
				color: "bg-red-500",
			},
		});
	});

	test("a moving shift previews with its own length and colour", () => {
		const state = run(
			{ type: "shiftDragStart", shift, staffMember: staff },
			{ type: "previewAt", day: 3, percentY: percentAt(14) },
		);

		expect(state).toMatchObject({
			kind: "movingShift",
			preview: {
				day: 3,
				startTime: "14:00",
				endTime: "16:00",
				color: "bg-blue-500",
			},
		});
	});

	test("setPreview places a preview without a pointer", () => {
		const state = run(
			{ type: "shiftDragStart", shift, staffMember: staff },
			{ type: "setPreview", day: 0, startTime: "10:15", endTime: "12:15" },
		);

		expect(state).toMatchObject({
			preview: {
				day: 0,
				startTime: "10:15",
				endTime: "12:15",
				color: "bg-blue-500",
			},
		});
	});

	test("leaving a day clears the preview but keeps the drag", () => {
		const state = run(
			{ type: "staffDragStart", staffMember: staff },
			{ type: "previewAt", day: 0, percentY: percentAt(9) },
			{ type: "previewClear" },
		);

		expect(state).toEqual({
			kind: "draggingNewStaff",
			staffMember: staff,
			preview: null,
		});
	});

	test("there is no preview without a drag", () => {
		const resized = resizing("top");

		for (const action of [
			{ type: "previewAt", day: 0, percentY: 10 },
			{ type: "setPreview", day: 0, startTime: "09:00", endTime: "10:00" },
			{ type: "previewClear" },
		] satisfies ScheduleInteractionAction[]) {
			expect(transition(idleInteraction, action)).toBe(idleInteraction);
			expect(transition(resized, action)).toBe(resized);
		}
	});
});

const resizing = (edge: "top" | "bottom") =>
	run({ type: "resizeStart", shift, edge, staffMember: staff });

describe("resizing", () => {
	test("dragging the bottom edge moves the end time", () => {
		const state = transition(resizing("bottom"), {
			type: "resizeTo",
			percentY: percentAt(14),
		});

		expect(state).toMatchObject({ temp: { startTime: "10:00", endTime: "14:00" } });
	});

	test("dragging the top edge moves the start time", () => {
		const state = transition(resizing("top"), {
			type: "resizeTo",
			percentY: percentAt(9),
		});

		expect(state).toMatchObject({ temp: { startTime: "09:00", endTime: "12:00" } });
	});

	test("the bottom edge cannot pass above the minimum height", () => {
		const state = transition(resizing("bottom"), {
			type: "resizeTo",
			percentY: percentAt(8),
		});

		expect(state).toMatchObject({ temp: { startTime: "10:00", endTime: "10:30" } });
	});

	test("the top edge cannot pass below the minimum height", () => {
		const state = transition(resizing("top"), {
			type: "resizeTo",
			percentY: percentAt(20),
		});

		expect(state).toMatchObject({ temp: { startTime: "11:30", endTime: "12:00" } });
	});

	test("the pointer is clamped to the grid", () => {
		expect(transition(resizing("top"), { type: "resizeTo", percentY: -50 })).toMatchObject({
			temp: { startTime: "08:00", endTime: "12:00" },
		});

		expect(transition(resizing("bottom"), { type: "resizeTo", percentY: 500 })).toMatchObject({
			temp: { startTime: "10:00", endTime: "21:00" },
		});
	});

	test("each move builds on the shift as last resized", () => {
		const state = [percentAt(9), percentAt(11)].reduce<ScheduleInteraction>(
			(current, percentY) => transition(current, { type: "resizeTo", percentY }),
			resizing("top"),
		);

		expect(state).toMatchObject({ temp: { startTime: "11:00", endTime: "12:00" } });
	});

	test("resizing ignores moves when nothing is being resized", () => {
		const dragging = run({ type: "staffDragStart", staffMember: staff });

		expect(transition(dragging, { type: "resizeTo", percentY: 50 })).toBe(dragging);
	});
});

const press = (pointerType: "mouse" | "pen" | "touch") =>
	({
		type: "shiftPress",
		shift,
		staffMember: staff,
		x: 100,
		y: 100,
		pointerType,
	}) satisfies ScheduleInteractionAction;

const moveBy = (dx: number) =>
	({
		type: "pointerMove",
		x: 100 + dx,
		y: 100,
		day: 2,
		percentY: percentAt(14),
	}) satisfies ScheduleInteractionAction;

describe("pressing a shift", () => {
	test("a mouse press that moves 3 pixels is still a tap", () => {
		expect(run(press("mouse"), moveBy(3)).kind).toBe("pressingShift");
	});

	test("a mouse press that moves 5 pixels becomes a move of that shift", () => {
		expect(run(press("mouse"), moveBy(5))).toMatchObject({
			kind: "movingShift",
			shift,
			preview: { day: 2, startTime: "14:00", endTime: "16:00" },
		});
	});

	test("a touch press needs 9 pixels, because a finger is less steady", () => {
		expect(run(press("touch"), moveBy(8)).kind).toBe("pressingShift");
		expect(run(press("touch"), moveBy(9)).kind).toBe("movingShift");
	});

	test("a pen press needs 9 pixels too", () => {
		expect(run(press("pen"), moveBy(8)).kind).toBe("pressingShift");
		expect(run(press("pen"), moveBy(9)).kind).toBe("movingShift");
	});

	test("the threshold is the straight-line distance, not each axis", () => {
		expect(
			run(press("mouse"), {
				type: "pointerMove",
				x: 103,
				y: 103,
				day: 2,
				percentY: percentAt(14),
			}).kind,
		).toBe("movingShift");
	});
});

describe("moving the pointer", () => {
	test("a pointer over a day snaps the dragged staff member to 15 minutes", () => {
		const state = run(
			{ type: "staffDragStart", staffMember: staff },
			{
				type: "pointerMove",
				x: 300,
				y: 300,
				day: 4,
				percentY: percentAt(9.3),
			},
		);

		expect(state).toMatchObject({
			kind: "draggingNewStaff",
			preview: { day: 4, startTime: "09:15", endTime: "10:15" },
		});
	});

	test("a pointer that leaves the days clears the preview but keeps the drag", () => {
		const state = run(
			{ type: "staffDragStart", staffMember: staff },
			{ type: "pointerMove", x: 300, y: 300, day: 1, percentY: percentAt(9) },
			{ type: "pointerMove", x: 20, y: 300, day: null, percentY: percentAt(9) },
		);

		expect(state).toEqual({
			kind: "draggingNewStaff",
			staffMember: staff,
			preview: null,
		});
	});

	test("a pointer dragging a resize handle follows it in 15 minute steps", () => {
		const state = run(
			{ type: "resizeStart", shift, edge: "bottom", staffMember: staff },
			{
				type: "pointerMove",
				x: 300,
				y: 300,
				day: null,
				percentY: percentAt(13.4),
			},
		);

		expect(state).toMatchObject({
			kind: "resizing",
			temp: { startTime: "10:00", endTime: "13:30" },
		});
	});

	test("a pointer moving with nothing held changes nothing", () => {
		expect(
			transition(idleInteraction, {
				type: "pointerMove",
				x: 1,
				y: 1,
				day: 0,
				percentY: 50,
			}),
		).toBe(idleInteraction);
	});
});

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const otherShiftId = "shift-2" as Id<"staffShifts">;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const newShiftId = "temp-1" as Id<"staffShifts">;

const afternoonShift: Shift = {
	...shift,
	_id: otherShiftId,
	startTime: "14:00",
	endTime: "16:00",
	zIndex: 4,
};

const studentWithClass: StaffMember = {
	...staff,
	classSchedule: [
		{
			days: "MoTu",
			startTime: "1:00 pm",
			endTime: "2:30 pm",
			dates: "1/12-5/1",
		},
	],
};

const board = { shifts: [shift, afternoonShift], newShiftId };

const classTimeRefusal = {
	kind: "refused",
	reason: "Cannot schedule shift during class time",
} satisfies InteractionOutcome;

const overlapRefusal = {
	kind: "refused",
	reason: "This conflicts with an existing shift",
} satisfies InteractionOutcome;

const hoverDay = (day: number, hour: number) =>
	({
		type: "pointerMove",
		x: 500,
		y: 500,
		day,
		percentY: percentAt(hour),
	}) satisfies ScheduleInteractionAction;

describe("letting go of a shift", () => {
	test("letting go before the threshold taps the shift", () => {
		expect(outcomeOf(run(press("touch"), moveBy(3)), "pointerUp", board)).toEqual({
			kind: "tapped",
			shiftId,
		});
	});

	test("letting go of a moved shift keeps its length on the new day and time", () => {
		const moved = run(press("mouse"), hoverDay(3, 9));

		expect(outcomeOf(moved, "pointerUp", board)).toEqual({
			kind: "changed",
			shifts: [{ ...shift, dayOfWeek: 3, startTime: "09:00", endTime: "11:00" }, afternoonShift],
		});
	});

	test("letting go of a moved shift outside the days changes nothing", () => {
		const moved = run(press("mouse"), hoverDay(3, 9), {
			type: "pointerMove",
			x: 20,
			y: 500,
			day: null,
			percentY: 50,
		});

		expect(outcomeOf(moved, "pointerUp", board)).toEqual({ kind: "nothing" });
	});

	test("a shift cannot be moved into its staff member's class time", () => {
		const moved = run({ ...press("mouse"), staffMember: studentWithClass }, hoverDay(1, 13));

		expect(outcomeOf(moved, "pointerUp", board)).toEqual(classTimeRefusal);
	});

	test("a shift cannot be moved onto its staff member's other shift", () => {
		const moved = run(press("mouse"), hoverDay(1, 15));

		expect(outcomeOf(moved, "pointerUp", board)).toEqual(overlapRefusal);
	});

	test("a shift may overlap its own old time when moved a little", () => {
		const moved = run(press("mouse"), hoverDay(1, 11));

		expect(outcomeOf(moved, "pointerUp", board)).toMatchObject({
			kind: "changed",
		});
	});

	test("a shift may be moved onto another staff member's shift", () => {
		const bobsShift: Shift = { ...afternoonShift, userId: otherUserId };

		const moved = run(press("mouse"), hoverDay(1, 15));

		expect(outcomeOf(moved, "pointerUp", { ...board, shifts: [shift, bobsShift] })).toMatchObject({
			kind: "changed",
		});
	});
});

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const otherUserId = "user-2" as Id<"users">;

const dragged = (staffMember: StaffMember) =>
	run({ type: "staffDragStart", staffMember }, hoverDay(1, 9));

describe("letting go of a staff member over the grid", () => {
	test("places a one hour shift on top of the others", () => {
		expect(outcomeOf(dragged(staff), "pointerUp", board)).toEqual({
			kind: "changed",
			shifts: [
				shift,
				afternoonShift,
				{
					_id: newShiftId,
					userId,
					userName: "Ada",
					dayOfWeek: 1,
					startTime: "09:00",
					endTime: "10:00",
					color: "bg-red-500",
					zIndex: 5,
				},
			],
		});
	});

	test("letting go outside the days places nothing", () => {
		const outside = run({ type: "staffDragStart", staffMember: staff }, hoverDay(1, 9), {
			type: "pointerMove",
			x: 20,
			y: 500,
			day: null,
			percentY: 50,
		});

		expect(outcomeOf(outside, "pointerUp", board)).toEqual({ kind: "nothing" });
	});

	test("a staff member cannot be placed in their class time", () => {
		const placed = run(
			{ type: "staffDragStart", staffMember: studentWithClass },
			hoverDay(0, 13.5),
		);

		expect(outcomeOf(placed, "pointerUp", board)).toEqual(classTimeRefusal);
	});

	test("a staff member cannot be placed over their own shift", () => {
		const placed = run({ type: "staffDragStart", staffMember: staff }, hoverDay(1, 11.5));

		expect(outcomeOf(placed, "pointerUp", board)).toEqual(overlapRefusal);
	});
});

const resizedTo = (edge: "top" | "bottom", hour: number, staffMember = staff) =>
	run(
		{ type: "resizeStart", shift, edge, staffMember },
		{ type: "pointerMove", x: 1, y: 1, day: null, percentY: percentAt(hour) },
	);

describe("letting go of a resize handle", () => {
	test("keeps the new times", () => {
		expect(outcomeOf(resizedTo("bottom", 13), "pointerUp", board)).toEqual({
			kind: "changed",
			shifts: [{ ...shift, endTime: "13:00" }, afternoonShift],
		});
	});

	test("cannot grow into class time", () => {
		const grown = resizedTo("bottom", 14, studentWithClass);

		expect(outcomeOf(grown, "pointerUp", board)).toEqual(classTimeRefusal);
	});

	test("cannot grow over the staff member's other shift", () => {
		expect(outcomeOf(resizedTo("bottom", 15), "pointerUp", board)).toEqual(overlapRefusal);
	});
});

describe("a pointer that is cancelled", () => {
	test("changes nothing, whatever was being held", () => {
		const held = [
			run(press("touch"), moveBy(2)),
			run(press("touch"), hoverDay(3, 9)),
			run({ type: "staffDragStart", staffMember: staff }, hoverDay(1, 9)),
			run({ type: "resizeStart", shift, edge: "top", staffMember: staff }),
		];

		for (const state of held) {
			expect(outcomeOf(state, "pointerCancel", board)).toEqual({
				kind: "nothing",
			});
		}
	});

	test("and every held interaction goes back to idle", () => {
		const held = [
			run(press("mouse")),
			run({ type: "staffDragStart", staffMember: staff }),
			run({ type: "resizeStart", shift, edge: "top", staffMember: staff }),
		];

		for (const state of held) {
			expect(transition(state, { type: "pointerCancel" })).toBe(idleInteraction);
			expect(transition(state, { type: "pointerUp" })).toBe(idleInteraction);
		}
	});
});

test("duplicating keeps the original shift and rejects overlaps with it", () => {
	const context = { ...board, duplicate: true };
	const moved = run(press("mouse"), hoverDay(3, 9));
	expect(outcomeOf(moved, "pointerUp", context)).toMatchObject({
		kind: "changed",
		shifts: [
			shift,
			afternoonShift,
			{ _id: newShiftId, dayOfWeek: 3, startTime: "09:00", endTime: "11:00" },
		],
	});
	expect(outcomeOf(run(press("mouse"), hoverDay(1, 10)), "pointerUp", context)).toEqual(
		overlapRefusal,
	);
});
