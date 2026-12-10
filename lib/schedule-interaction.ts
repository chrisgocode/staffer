import {
	calculateSnappedTime,
	getShiftPosition,
	positionToTime,
} from "@/lib/schedule-utils";
import type { DropPreview, Shift, StaffMember } from "@/lib/types";

const MIN_RESIZED_HEIGHT_PERCENT_OF_GRID = 3.85;

const SIDEBAR_DROPPED_SHIFT_MINUTES = 60;

export type ResizeEdge = "top" | "bottom";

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
	| { type: "previewAt"; day: number; percentY: number }
	| { type: "setPreview"; day: number; startTime: string; endTime: string }
	| { type: "previewClear" }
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

type DraggingInteraction = Extract<
	ScheduleInteraction,
	{ kind: "draggingNewStaff" | "movingShift" }
>;

function isDragging(
	state: ScheduleInteraction,
): state is DraggingInteraction {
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
		case "previewAt":
			return previewAtPointer(state, action.day, action.percentY);
		case "setPreview":
			return previewFor(state, action.day, action.startTime, action.endTime);
		case "previewClear":
			return isDragging(state) ? { ...state, preview: null } : state;
		case "resizeTo":
			return state.kind === "resizing"
				? resizeTemp(state, action.percentY)
				: state;
		case "dragEnd":
			return isDragging(state) ? idleInteraction : state;
		case "resizeEnd":
			return state.kind === "resizing" ? idleInteraction : state;
		default:
			return state;
	}
}

export function gridViewOf(interaction: ScheduleInteraction) {
	return {
		dropPreview: isDragging(interaction) ? interaction.preview : null,
		movingShift: interaction.kind === "movingShift" ? interaction.shift : null,
		draggingShift:
			interaction.kind === "resizing" ? interaction.temp._id : null,
		tempShift: interaction.kind === "resizing" ? interaction.temp : null,
	};
}

type PublishableShift = Pick<
	Shift,
	"userId" | "dayOfWeek" | "startTime" | "endTime"
>;

function publishedFieldsKey(shift: PublishableShift) {
	return `${shift.userId}-${shift.dayOfWeek}-${shift.startTime}-${shift.endTime}`;
}

export function hasUnpublishedChanges(
	shifts: PublishableShift[],
	publishedShifts: PublishableShift[],
): boolean {
	const draftKeys = shifts.map(publishedFieldsKey).toSorted();
	const publishedKeys = publishedShifts.map(publishedFieldsKey).toSorted();

	return (
		draftKeys.length !== publishedKeys.length ||
		draftKeys.some((key, index) => key !== publishedKeys[index])
	);
}
