import type { Id } from "@/convex/_generated/dataModel";
import { minutesOf } from "./coverage";
import { shiftSheetPreview } from "./people-view";
import type { SemesterDates } from "./schedule-conflict-utils";
import type { Shift, StaffMember } from "./types";

export type Placement = Pick<Shift, "dayOfWeek" | "startTime" | "endTime">;

export function placeShift(
	draft: {
		shifts: Shift[];
		semester: { name: string; dates?: SemesterDates };
		newShiftId: Id<"staffShifts">;
	},
	member: StaffMember,
	placement: Placement,
	moved?: Shift,
) {
	const { shifts, semester, newShiftId } = draft;

	const { problems, warnings } = shiftSheetPreview({
		shift: { ...placement, userId: member._id },
		shiftId: moved?._id ?? null,
		staffMember: member,
		shifts,
		semester,
	});

	if (problems.length) return { problems, warnings, shifts };

	const placed = {
		...placement,
		userId: member._id,
		userName: member.name,
		color: member.color,
	};

	return {
		problems,
		warnings,
		shifts: moved
			? shifts.map((shift) => (shift._id === moved._id ? { ...shift, ...placed } : shift))
			: [
					...shifts,
					{
						...placed,
						_id: newShiftId,
						zIndex: Math.max(0, ...shifts.map((shift) => shift.zIndex)) + 1,
					},
				],
	};
}

export function weeklyHoursWith(
	shifts: Shift[],
	userId: Id<"users">,
	placement: Placement,
	replacedId?: Id<"staffShifts">,
) {
	const kept = shifts.filter((shift) => shift.userId === userId && shift._id !== replacedId);

	const minutes = [...kept, placement].reduce(
		(total, { startTime, endTime }) => total + minutesOf(endTime) - minutesOf(startTime),
		0,
	);

	return minutes / 60;
}
