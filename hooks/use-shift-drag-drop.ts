import { useRef } from "react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import {
	doesShiftConflict,
	getAllBlockedRanges,
	type SemesterDates,
} from "@/lib/schedule-conflict-utils";
import type {
	ScheduleInteraction,
	ScheduleInteractionAction,
} from "@/lib/schedule-interaction";
import type { Shift, StaffMember } from "@/lib/types";

interface UseShiftDragDropProps {
	interaction: ScheduleInteraction;
	dispatch: (action: ScheduleInteractionAction) => void;
	shifts: Shift[];
	onShiftsChange: (shifts: Shift[]) => void;
	staffMembers: StaffMember[];
	selectedSemester: string;
	/** Dates of the selected semester; classes outside them don't block. */
	semesterDates?: SemesterDates;
}

export function useShiftDragDrop({
	interaction,
	dispatch,
	shifts,
	onShiftsChange,
	staffMembers,
	selectedSemester,
	semesterDates,
}: UseShiftDragDropProps) {
	const tempIdCounter = useRef(0);

	const handleStaffDragStart = (staffMember: StaffMember) => {
		dispatch({ type: "staffDragStart", staffMember });
	};

	const handleStaffDragEnd = () => {
		dispatch({ type: "dragEnd" });
	};

	const handleShiftDragStart = (shift: Shift) => {
		dispatch({
			type: "shiftDragStart",
			shift,
			staffMember: staffMembers.find((s) => s._id === shift.userId) ?? null,
		});
	};

	const handleShiftDragEnd = () => {
		dispatch({ type: "dragEnd" });
	};

	const handleDayDragOver = (
		e: React.DragEvent,
		dayIndex: number,
		rect: DOMRect,
	) => {
		const relativeY = e.clientY - rect.top;
		dispatch({
			type: "previewAt",
			day: dayIndex,
			percentY: (relativeY / rect.height) * 100,
		});
	};

	const handleDayDragLeave = () => {
		dispatch({ type: "previewClear" });
	};

	const checkScheduleConflict = (
		staffMember: StaffMember | null | undefined,
		dayIndex: number,
		startTime: string,
		endTime: string,
	): boolean => {
		if (!staffMember) {
			return false;
		}

		// Only check class schedule conflicts - preferences are informational only for admins
		const blockedRanges = getAllBlockedRanges(
			staffMember.classSchedule ?? undefined,
			undefined, // Ignore preferences - admins can schedule over them
			selectedSemester,
			dayIndex,
			semesterDates,
		);

		return doesShiftConflict(startTime, endTime, blockedRanges);
	};

	const checkShiftOverlap = (
		userId: Id<"users">,
		dayOfWeek: number,
		startTime: string,
		endTime: string,
		excludeShiftId?: Id<"staffShifts">,
	): boolean => {
		// Find all shifts for the same user on the same day, excluding the shift being moved
		const userShiftsOnDay = shifts.filter(
			(shift) =>
				shift.userId === userId &&
				shift.dayOfWeek === dayOfWeek &&
				(!excludeShiftId || shift._id !== excludeShiftId),
		);

		// Convert existing shifts to BlockedTimeRange format
		const blockedRanges = userShiftsOnDay.map((shift) => ({
			dayOfWeek: shift.dayOfWeek,
			startTime: shift.startTime,
			endTime: shift.endTime,
			source: "class" as const, // Using "class" as placeholder for shift conflicts
		}));

		// Check for conflicts using doesShiftConflict
		return doesShiftConflict(startTime, endTime, blockedRanges);
	};

	const handleDayDrop = (dayIndex: number) => {
		dispatch({ type: "dragEnd" });

		if (interaction.kind === "movingShift" && interaction.preview) {
			const { shift, staffMember, preview } = interaction;

			// Preferences are informational only, so only class time blocks a drop.
			if (
				checkScheduleConflict(
					staffMember,
					dayIndex,
					preview.startTime,
					preview.endTime,
				)
			) {
				toast.error("Cannot schedule shift during class time");

				return;
			}

			if (
				checkShiftOverlap(
					shift.userId,
					dayIndex,
					preview.startTime,
					preview.endTime,
					shift._id,
				)
			) {
				toast.error("This conflicts with an existing shift");

				return;
			}

			onShiftsChange(
				shifts.map((s) =>
					s._id === shift._id
						? {
								...s,
								dayOfWeek: dayIndex,
								startTime: preview.startTime,
								endTime: preview.endTime,
							}
						: s,
				),
			);
		} else if (interaction.kind === "draggingNewStaff" && interaction.preview) {
			const { staffMember, preview } = interaction;

			if (
				checkScheduleConflict(
					staffMember,
					dayIndex,
					preview.startTime,
					preview.endTime,
				)
			) {
				toast.error("Cannot schedule shift during class time");

				return;
			}

			if (
				checkShiftOverlap(
					staffMember._id,
					dayIndex,
					preview.startTime,
					preview.endTime,
				)
			) {
				toast.error("This shift conflicts with an existing shift");

				return;
			}

			// Add new shift to local state with temporary ID
			tempIdCounter.current += 1;
			const maxZ = Math.max(0, ...shifts.map((s) => s.zIndex ?? 0));

			const newShift: Shift = {
				// SAFETY: a temporary ID until the shift is created in the database.
				// oxlint-disable-next-line typescript/no-unsafe-type-assertion
				_id: `temp-${tempIdCounter.current}` as Id<"staffShifts">,
				userId: staffMember._id,
				userName: staffMember.name,
				dayOfWeek: dayIndex,
				startTime: preview.startTime,
				endTime: preview.endTime,
				color: staffMember.color,
				zIndex: maxZ + 1,
			};

			onShiftsChange([...shifts, newShift]);
		}
	};

	return {
		handleStaffDragStart,
		handleStaffDragEnd,
		handleShiftDragStart,
		handleShiftDragEnd,
		handleDayDragOver,
		handleDayDragLeave,
		handleDayDrop,
	};
}
