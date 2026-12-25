import type { Id } from "@/convex/_generated/dataModel";
import { lostAccessNote } from "@/lib/people-view";
import {
	doesShiftConflict,
	getClassBlockedRanges,
	type SemesterDates,
} from "@/lib/schedule-conflict-utils";
import { GRID_END_HOUR, GRID_START_HOUR } from "@/lib/schedule-utils";
import type { Shift, StaffMember } from "@/lib/types";

const PLACED_SHIFT_MINUTES = 60;

interface PlaceContext {
	shifts: Shift[];
	semesterDates?: SemesterDates;
	newShiftId: Id<"staffShifts">;
}

type PlaceOutcome = { kind: "changed"; shifts: Shift[] } | { kind: "refused"; reason: string };

type Placement = Pick<Shift, "userId" | "dayOfWeek" | "startTime" | "endTime">;

function refusalOf(
	placement: Placement,
	staffMember: StaffMember | null,
	movedShiftId: Id<"staffShifts"> | null,
	context: PlaceContext,
): PlaceOutcome | null {
	if (staffMember?.lostAccess) return { kind: "refused", reason: lostAccessNote(staffMember.name) };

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
	context: PlaceContext,
): PlaceOutcome {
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
	context: PlaceContext,
): PlaceOutcome {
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
	context: PlaceContext;
}): PlaceOutcome {
	const length = moving
		? minutesOf(moving.endTime) - minutesOf(moving.startTime)
		: PLACED_SHIFT_MINUTES;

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
