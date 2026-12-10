import {
	calculateSnappedTime,
	getShiftPosition,
	positionToTime,
} from "@/lib/schedule-utils";
import type { DropPreview, Shift, StaffMember } from "@/lib/types";

/** Smallest height a resized shift can shrink to, as a percent of the grid. */
const MIN_HEIGHT_PERCENT = 3.85;

/** Length of a shift dropped from the sidebar, in minutes. */
const NEW_SHIFT_MINUTES = 60;

export type ResizeEdge = "top" | "bottom";

/**
 * What the admin is doing to the schedule grid with the pointer. Only one
 * interaction can be in progress, and `staffMember` is the person it concerns,
 * so the grid can show that person's blocked times without checking each kind.
 *
 * `preview` is where a dragged shift would land, and `temp` is the shift as it
 * looks mid-resize. The keyboard moves planned in #82 can reuse these.
 */
export type ScheduleInteraction =
	| { kind: "idle"; staffMember: null }
	| {
			kind: "draggingNewStaff";
			staffMember: StaffMember;
			preview: DropPreview | null;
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
			type: "resizeStart";
			shift: Shift;
			edge: ResizeEdge;
			staffMember: StaffMember | null;
	  }
	/** Pointer position over a day column, as a percent of its height. */
	| { type: "previewAt"; day: number; percentY: number }
	| { type: "setPreview"; day: number; startTime: string; endTime: string }
	| { type: "previewClear" }
	/** Pointer position over the grid, as a percent of its height. */
	| { type: "resizeTo"; percentY: number }
	| { type: "dragEnd" }
	| { type: "resizeEnd" };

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
		const maxTop = currentTop + currentHeight - MIN_HEIGHT_PERCENT;
		newTop = Math.min(clampedPercent, maxTop);
		newHeight = currentTop + currentHeight - newTop;
	} else {
		newHeight = Math.max(clampedPercent - currentTop, MIN_HEIGHT_PERCENT);
	}

	const { startTime, endTime } = positionToTime(newTop, newHeight);

	return { ...state, temp: { ...temp, startTime, endTime } };
}

/**
 * The next interaction after `action`. Actions that don't apply to the current
 * kind return `state` itself, so React skips the re-render.
 */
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
		case "resizeStart":
			return {
				kind: "resizing",
				staffMember: action.staffMember,
				edge: action.edge,
				temp: { ...action.shift },
			};
		case "previewAt": {
			const duration =
				state.kind === "movingShift"
					? minutesOfDay(state.shift.endTime) -
						minutesOfDay(state.shift.startTime)
					: NEW_SHIFT_MINUTES;

			const { startTime, endTime } = calculateSnappedTime(
				action.percentY,
				duration,
			);

			return previewFor(state, action.day, startTime, endTime);
		}

		case "setPreview":
			return previewFor(state, action.day, action.startTime, action.endTime);
		case "previewClear":
			return state.kind === "draggingNewStaff" || state.kind === "movingShift"
				? { ...state, preview: null }
				: state;
		case "resizeTo":
			return state.kind === "resizing"
				? resizeTemp(state, action.percentY)
				: state;
		case "dragEnd":
			return state.kind === "draggingNewStaff" || state.kind === "movingShift"
				? idleInteraction
				: state;
		case "resizeEnd":
			return state.kind === "resizing" ? idleInteraction : state;
		default:
			return state;
	}
}
