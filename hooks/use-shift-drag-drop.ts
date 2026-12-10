import { useRef } from "react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import {
	doesShiftConflict,
	getClassBlockedRanges,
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
	semesterDates?: SemesterDates;
}

export function useShiftDragDrop({
	interaction,
	dispatch,
	shifts,
	onShiftsChange,
	staffMembers,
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

		const classBlockedRanges = getClassBlockedRanges(
			staffMember.classSchedule ?? [],
			dayIndex,
			semesterDates,
		);

		return doesShiftConflict(startTime, endTime, classBlockedRanges);
	};

	const overlapsStaffMembersOtherShifts = (
		placement: Pick<Shift, "userId" | "dayOfWeek" | "startTime" | "endTime"> & {
			movedShiftId?: Id<"staffShifts">;
		},
	): boolean =>
		shifts.some(
			(other) =>
				other.userId === placement.userId &&
				other.dayOfWeek === placement.dayOfWeek &&
				other._id !== placement.movedShiftId &&
				doesShiftConflict(placement.startTime, placement.endTime, [other]),
		);

	const handleDayDrop = (dayIndex: number) => {
		dispatch({ type: "dragEnd" });

		if (interaction.kind === "movingShift" && interaction.preview) {
			const { shift, staffMember, preview } = interaction;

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
				overlapsStaffMembersOtherShifts({
					userId: shift.userId,
					dayOfWeek: dayIndex,
					startTime: preview.startTime,
					endTime: preview.endTime,
					movedShiftId: shift._id,
				})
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
				overlapsStaffMembersOtherShifts({
					userId: staffMember._id,
					dayOfWeek: dayIndex,
					startTime: preview.startTime,
					endTime: preview.endTime,
				})
			) {
				toast.error("This shift conflicts with an existing shift");

				return;
			}

			tempIdCounter.current += 1;
			const maxZ = Math.max(0, ...shifts.map((s) => s.zIndex ?? 0));

			const newShift: Shift = {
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
