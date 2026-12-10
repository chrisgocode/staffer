import { describe, expect, test } from "bun:test";
import {
	idleInteraction,
	type ScheduleInteraction,
	type ScheduleInteractionAction,
	transition,
} from "../lib/schedule-interaction";
import type { Id } from "../convex/_generated/dataModel";
import type { Shift, StaffMember } from "../lib/types";

// SAFETY: the transitions never read Convex ids, so plain strings stand in.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const userId = "user-1" as Id<"users">;

// SAFETY: as above.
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

// 8:00 is 0% of the grid and each hour is 100 / 13 percent.
const percentAt = (hour: number) => ((hour - 8) / 13) * 100;

describe("starting an interaction", () => {
	test("dragging a staff member from the sidebar", () => {
		expect(run({ type: "staffDragStart", staffMember: staff })).toEqual({
			kind: "draggingNewStaff",
			staffMember: staff,
			preview: null,
		});
	});

	test("moving a shift keeps its staff member", () => {
		expect(
			run({ type: "shiftDragStart", shift, staffMember: staff }),
		).toEqual({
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
		expect(
			transition(resizing("top"), { type: "resizeTo", percentY: -50 }),
		).toMatchObject({ temp: { startTime: "08:00", endTime: "12:00" } });

		expect(
			transition(resizing("bottom"), { type: "resizeTo", percentY: 500 }),
		).toMatchObject({ temp: { startTime: "10:00", endTime: "21:00" } });
	});

	test("each move builds on the shift as last resized", () => {
		const state = [percentAt(9), percentAt(11)].reduce<ScheduleInteraction>(
			(current, percentY) =>
				transition(current, { type: "resizeTo", percentY }),
			resizing("top"),
		);

		expect(state).toMatchObject({ temp: { startTime: "11:00", endTime: "12:00" } });
	});

	test("resizing ignores moves when nothing is being resized", () => {
		const dragging = run({ type: "staffDragStart", staffMember: staff });

		expect(
			transition(dragging, { type: "resizeTo", percentY: 50 }),
		).toBe(dragging);
	});
});

describe("ending an interaction", () => {
	test("dragEnd returns a drag to idle", () => {
		expect(
			run(
				{ type: "staffDragStart", staffMember: staff },
				{ type: "previewAt", day: 0, percentY: 10 },
				{ type: "dragEnd" },
			),
		).toBe(idleInteraction);

		expect(
			run(
				{ type: "shiftDragStart", shift, staffMember: staff },
				{ type: "dragEnd" },
			),
		).toBe(idleInteraction);
	});

	test("resizeEnd returns a resize to idle", () => {
		expect(
			run(
				{ type: "resizeStart", shift, edge: "top", staffMember: staff },
				{ type: "resizeEnd" },
			),
		).toBe(idleInteraction);
	});

	test("a drag ending does not cancel a resize, and the reverse", () => {
		const resized = resizing("top");
		const dragging = run({ type: "staffDragStart", staffMember: staff });

		expect(transition(resized, { type: "dragEnd" })).toBe(resized);
		expect(transition(dragging, { type: "resizeEnd" })).toBe(dragging);
	});
});
