import { useEffect, useRef } from "react";
import { toast } from "sonner";
import {
	doesShiftConflict,
	getAllBlockedRanges,
	type SemesterDates,
} from "@/lib/schedule-conflict-utils";
import type {
	ResizeEdge,
	ScheduleInteraction,
	ScheduleInteractionAction,
} from "@/lib/schedule-interaction";
import type { Shift, StaffMember } from "@/lib/types";

interface UseShiftResizeProps {
	/** The interaction store, which keeps the shift as it looks mid-resize. */
	getInteraction: () => ScheduleInteraction;
	dispatch: (action: ScheduleInteractionAction) => void;
	shifts: Shift[];
	onShiftsChange: (shifts: Shift[]) => void;
	staffMembers: StaffMember[];
	selectedSemester: string;
	/** Dates of the selected semester; classes outside them don't block. */
	semesterDates?: SemesterDates;
}

export function useShiftResize({
	getInteraction,
	dispatch,
	shifts,
	onShiftsChange,
	staffMembers,
	selectedSemester,
	semesterDates,
}: UseShiftResizeProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const shiftsRef = useRef<Shift[]>(shifts);
	const onShiftsChangeRef = useRef(onShiftsChange);

	// Keep refs in sync with latest values
	useEffect(() => {
		shiftsRef.current = shifts;
	}, [shifts]);

	useEffect(() => {
		onShiftsChangeRef.current = onShiftsChange;
	}, [onShiftsChange]);

	const conflictsWithClasses = (shift: Shift) => {
		// Validate against class schedule only - preferences are informational only for admins
		const staffMember = staffMembers.find((s) => s._id === shift.userId);

		if (!staffMember) return false;

		const blockedRanges = getAllBlockedRanges(
			staffMember.classSchedule ?? undefined,
			undefined, // Ignore preferences - admins can schedule over them
			selectedSemester,
			shift.dayOfWeek,
			semesterDates,
		);

		return doesShiftConflict(shift.startTime, shift.endTime, blockedRanges);
	};

	const handleMouseDown = (
		e: React.MouseEvent,
		shift: Shift,
		edge: ResizeEdge,
	) => {
		e.preventDefault();
		e.stopPropagation();
		dispatch({
			type: "resizeStart",
			shift,
			edge,
			staffMember: staffMembers.find((s) => s._id === shift.userId) ?? null,
		});

		const handleMouseMove = (event: MouseEvent) => {
			const container = containerRef.current;

			if (!container) return;

			const rect = container.getBoundingClientRect();
			const relativeY = event.clientY - rect.top;
			dispatch({ type: "resizeTo", percentY: (relativeY / rect.height) * 100 });
		};

		const handleMouseUp = () => {
			document.removeEventListener("mousemove", handleMouseMove);
			document.removeEventListener("mouseup", handleMouseUp);

			const current = getInteraction();
			dispatch({ type: "resizeEnd" });

			if (current.kind !== "resizing") return;

			const resized = current.temp;

			if (conflictsWithClasses(resized)) {
				toast.error("Cannot resize shift into class time");

				return;
			}

			// Update shift in local state
			onShiftsChangeRef.current(
				shiftsRef.current.map((s) =>
					s._id === shift._id
						? {
								...s,
								startTime: resized.startTime,
								endTime: resized.endTime,
							}
						: s,
				),
			);
		};

		document.addEventListener("mousemove", handleMouseMove);
		document.addEventListener("mouseup", handleMouseUp);
	};

	return {
		containerRef,
		handleMouseDown,
	};
}
