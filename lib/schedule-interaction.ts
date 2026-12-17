import type { Id } from "@/convex/_generated/dataModel";
import {
	doesShiftConflict,
	getClassBlockedRanges,
	type SemesterDates,
} from "@/lib/schedule-conflict-utils";
import {
	calculateSnappedTime,
	GRID_END_HOUR,
	GRID_START_HOUR,
	getShiftPosition,
	positionToTime,
} from "@/lib/schedule-utils";
import type { DropPreview, Shift, StaffMember } from "@/lib/types";

const MIN_RESIZED_HEIGHT_PERCENT_OF_GRID = 3.85;

const SIDEBAR_DROPPED_SHIFT_MINUTES = 60;

const DRAG_THRESHOLD_PX = { mouse: 4, pen: 8, touch: 8 };

export type ResizeEdge = "top" | "bottom";

export type PointerKind = keyof typeof DRAG_THRESHOLD_PX;

export type ScheduleInteraction =
	| { kind: "idle"; staffMember: null }
	| {
			kind: "draggingNewStaff";
			staffMember: StaffMember;
			preview: DropPreview | null;
	  }
	| {
			kind: "pressingShift";
			staffMember: StaffMember | null;
			shift: Shift;
			origin: { x: number; y: number };
			pointerType: PointerKind;
	  }
	| {
			kind: "movingShift";
			staffMember: StaffMember | null;
			shift: Shift;
			preview: DropPreview | null;
	  }
	| {
			kind: "resizing";
			staffMember: StaffMember | null;
			edge: ResizeEdge;
			temp: Shift;
	  };

export type ScheduleInteractionAction =
	| { type: "staffDragStart"; staffMember: StaffMember }
	| { type: "shiftDragStart"; shift: Shift; staffMember: StaffMember | null }
	| {
			type: "shiftPress";
			shift: Shift;
			staffMember: StaffMember | null;
			x: number;
			y: number;
			pointerType: PointerKind;
	  }
	| {
			type: "pointerMove";
			x: number;
			y: number;
			day: number | null;
			percentY: number;
	  }
	| {
			type: "resizeStart";
			shift: Shift;
			edge: ResizeEdge;
			staffMember: StaffMember | null;
	  }
	| { type: "previewAt"; day: number; percentY: number }
	| { type: "setPreview"; day: number; startTime: string; endTime: string }
	| { type: "previewClear" }
	| { type: "resizeTo"; percentY: number }
	| { type: "pointerUp" }
	| { type: "pointerCancel" };

export const idleInteraction: ScheduleInteraction = {
	kind: "idle",
	staffMember: null,
};

function minutesOfDay(time: string): number {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

function previewFor(
	state: ScheduleInteraction,
	day: number,
	startTime: string,
	endTime: string,
): ScheduleInteraction {
	if (state.kind === "draggingNewStaff") {
		return {
			...state,
			preview: { day, startTime, endTime, color: state.staffMember.color },
		};
	}

	if (state.kind === "movingShift") {
		return {
			...state,
			preview: { day, startTime, endTime, color: state.shift.color },
		};
	}

	return state;
}

type DraggingInteraction = Extract<
	ScheduleInteraction,
	{ kind: "draggingNewStaff" | "movingShift" }
>;

function isDragging(state: ScheduleInteraction): state is DraggingInteraction {
	return state.kind === "draggingNewStaff" || state.kind === "movingShift";
}

function previewAtPointer(
	state: ScheduleInteraction,
	day: number,
	percentY: number,
): ScheduleInteraction {
	const duration =
		state.kind === "movingShift"
			? minutesOfDay(state.shift.endTime) - minutesOfDay(state.shift.startTime)
			: SIDEBAR_DROPPED_SHIFT_MINUTES;

	const { startTime, endTime } = calculateSnappedTime(percentY, duration);

	return previewFor(state, day, startTime, endTime);
}

function resizeTemp(
	state: Extract<ScheduleInteraction, { kind: "resizing" }>,
	percentY: number,
): ScheduleInteraction {
	const { temp, edge } = state;
	const clampedPercent = Math.max(0, Math.min(100, percentY));
	const currentPosition = getShiftPosition(temp.startTime, temp.endTime);
	const currentTop = Number.parseFloat(currentPosition.top);
	const currentHeight = Number.parseFloat(currentPosition.height);

	let newTop = currentTop;
	let newHeight = currentHeight;

	if (edge === "top") {
		const maxTop = currentTop + currentHeight - MIN_RESIZED_HEIGHT_PERCENT_OF_GRID;
		newTop = Math.min(clampedPercent, maxTop);
		newHeight = currentTop + currentHeight - newTop;
	} else {
		newHeight = Math.max(clampedPercent - currentTop, MIN_RESIZED_HEIGHT_PERCENT_OF_GRID);
	}

	const { startTime, endTime } = positionToTime(newTop, newHeight);

	return { ...state, temp: { ...temp, startTime, endTime } };
}

function pointerMoved(
	state: ScheduleInteraction,
	action: Extract<ScheduleInteractionAction, { type: "pointerMove" }>,
): ScheduleInteraction {
	if (state.kind === "pressingShift") {
		const travelled = Math.hypot(action.x - state.origin.x, action.y - state.origin.y);

		if (travelled <= DRAG_THRESHOLD_PX[state.pointerType]) return state;

		return pointerMoved(
			{
				kind: "movingShift",
				staffMember: state.staffMember,
				shift: state.shift,
				preview: null,
			},
			action,
		);
	}

	if (state.kind === "resizing") {
		return resizeTemp(state, action.percentY);
	}

	if (action.day === null) {
		return isDragging(state) ? { ...state, preview: null } : state;
	}

	return previewAtPointer(state, action.day, action.percentY);
}

export function transition(
	state: ScheduleInteraction,
	action: ScheduleInteractionAction,
): ScheduleInteraction {
	switch (action.type) {
		case "staffDragStart":
			return {
				kind: "draggingNewStaff",
				staffMember: action.staffMember,
				preview: null,
			};
		case "shiftDragStart":
			return {
				kind: "movingShift",
				staffMember: action.staffMember,
				shift: action.shift,
				preview: null,
			};
		case "shiftPress":
			return {
				kind: "pressingShift",
				staffMember: action.staffMember,
				shift: action.shift,
				origin: { x: action.x, y: action.y },
				pointerType: action.pointerType,
			};
		case "pointerMove":
			return pointerMoved(state, action);
		case "resizeStart":
			return {
				kind: "resizing",
				staffMember: action.staffMember,
				edge: action.edge,
				temp: { ...action.shift },
			};
		case "previewAt":
			return previewAtPointer(state, action.day, action.percentY);
		case "setPreview":
			return previewFor(state, action.day, action.startTime, action.endTime);
		case "previewClear":
			return isDragging(state) ? { ...state, preview: null } : state;
		case "resizeTo":
			return state.kind === "resizing" ? resizeTemp(state, action.percentY) : state;
		case "pointerUp":
		case "pointerCancel":
			return idleInteraction;
		default:
			return state;
	}
}

export interface ReleaseContext {
	duplicate?: boolean;
	shifts: Shift[];
	semesterDates?: SemesterDates;
	newShiftId: Id<"staffShifts">;
}

export type InteractionOutcome =
	| { kind: "nothing" }
	| { kind: "tapped"; shiftId: Id<"staffShifts"> }
	| { kind: "changed"; shifts: Shift[] }
	| { kind: "refused"; reason: string };

const NOTHING: InteractionOutcome = { kind: "nothing" };

type Placement = Pick<Shift, "userId" | "dayOfWeek" | "startTime" | "endTime">;

function refusalOf(
	placement: Placement,
	staffMember: StaffMember | null,
	movedShiftId: Id<"staffShifts"> | null,
	context: ReleaseContext,
): InteractionOutcome | null {
	const classBlockedRanges = getClassBlockedRanges(
		staffMember?.classSchedule ?? [],
		placement.dayOfWeek,
		context.semesterDates,
	);

	if (doesShiftConflict(placement.startTime, placement.endTime, classBlockedRanges)) {
		return { kind: "refused", reason: "Cannot schedule shift during class time" };
	}

	const overlapsOwnShift = context.shifts.some(
		(other) =>
			other.userId === placement.userId &&
			other.dayOfWeek === placement.dayOfWeek &&
			other._id !== movedShiftId &&
			doesShiftConflict(placement.startTime, placement.endTime, [other]),
	);

	return overlapsOwnShift
		? { kind: "refused", reason: "This conflicts with an existing shift" }
		: null;
}

function withChanges(
	shiftId: Id<"staffShifts">,
	changes: Pick<Shift, "dayOfWeek" | "startTime" | "endTime">,
	context: ReleaseContext,
): InteractionOutcome {
	return {
		kind: "changed",
		shifts: context.shifts.map((shift) =>
			shift._id === shiftId ? { ...shift, ...changes } : shift,
		),
	};
}

function withNewShift(
	placement: Placement,
	staffMember: StaffMember,
	context: ReleaseContext,
): InteractionOutcome {
	const refusal = refusalOf(placement, staffMember, null, context);

	if (refusal) return refusal;

	const maxZ = Math.max(0, ...context.shifts.map((shift) => shift.zIndex ?? 0));

	return {
		kind: "changed",
		shifts: [
			...context.shifts,
			{
				...placement,
				_id: context.newShiftId,
				userName: staffMember.name,
				color: staffMember.color,
				zIndex: maxZ + 1,
			},
		],
	};
}

function placedShift(
	state: Extract<ScheduleInteraction, { kind: "draggingNewStaff" }>,
	preview: DropPreview,
	context: ReleaseContext,
): InteractionOutcome {
	return withNewShift(
		{
			userId: state.staffMember._id,
			dayOfWeek: preview.day,
			startTime: preview.startTime,
			endTime: preview.endTime,
		},
		state.staffMember,
		context,
	);
}

const GRID_START_MINUTES = GRID_START_HOUR * 60;

const GRID_END_MINUTES = GRID_END_HOUR * 60;

function clockTime(minutes: number) {
	return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function minutesOf(time: string) {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

export function tapToPlace({
	staffMember,
	dayOfWeek,
	percentY,
	moving,
	context,
}: {
	staffMember: StaffMember;
	dayOfWeek: number;
	percentY: number;
	moving: Shift | null;
	context: ReleaseContext;
}): InteractionOutcome {
	const length = moving
		? minutesOf(moving.endTime) - minutesOf(moving.startTime)
		: SIDEBAR_DROPPED_SHIFT_MINUTES;

	const tapped =
		GRID_START_MINUTES +
		Math.floor(((percentY / 100) * (GRID_END_MINUTES - GRID_START_MINUTES)) / 15) * 15;

	const start = Math.max(GRID_START_MINUTES, Math.min(tapped, GRID_END_MINUTES - length));

	const placement = {
		userId: staffMember._id,
		dayOfWeek,
		startTime: clockTime(start),
		endTime: clockTime(start + length),
	};

	if (!moving) return withNewShift(placement, staffMember, context);

	return (
		refusalOf(placement, staffMember, moving._id, context) ??
		withChanges(moving._id, placement, context)
	);
}

function movedShift(
	state: Extract<ScheduleInteraction, { kind: "movingShift" }>,
	preview: DropPreview,
	context: ReleaseContext,
): InteractionOutcome {
	const placement = {
		userId: state.shift.userId,
		dayOfWeek: preview.day,
		startTime: preview.startTime,
		endTime: preview.endTime,
	};

	if (context.duplicate && state.staffMember)
		return withNewShift(placement, state.staffMember, context);

	return (
		refusalOf(placement, state.staffMember, state.shift._id, context) ??
		withChanges(state.shift._id, placement, context)
	);
}

function resizedShift(
	state: Extract<ScheduleInteraction, { kind: "resizing" }>,
	context: ReleaseContext,
): InteractionOutcome {
	const { temp } = state;

	return (
		refusalOf(temp, state.staffMember, temp._id, context) ?? withChanges(temp._id, temp, context)
	);
}

export function outcomeOf(
	state: ScheduleInteraction,
	event: "pointerUp" | "pointerCancel",
	context: ReleaseContext,
): InteractionOutcome {
	if (event === "pointerCancel") return NOTHING;

	if (state.kind === "pressingShift") {
		return { kind: "tapped", shiftId: state.shift._id };
	}

	if (state.kind === "resizing") return resizedShift(state, context);

	if (state.kind === "movingShift" && state.preview) {
		return movedShift(state, state.preview, context);
	}

	if (state.kind === "draggingNewStaff" && state.preview) {
		return placedShift(state, state.preview, context);
	}

	return NOTHING;
}

export function gridViewOf(interaction: ScheduleInteraction) {
	return {
		dropPreview: isDragging(interaction) ? interaction.preview : null,
		movingShift: interaction.kind === "movingShift" ? interaction.shift : null,
		draggingShift: interaction.kind === "resizing" ? interaction.temp._id : null,
		tempShift: interaction.kind === "resizing" ? interaction.temp : null,
	};
}
