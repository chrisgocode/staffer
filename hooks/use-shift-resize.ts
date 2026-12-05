import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import {
	doesShiftConflict,
	getAllBlockedRanges,
	type SemesterDates,
} from "@/lib/schedule-conflict-utils";
import { getShiftPosition, positionToTime } from "@/lib/schedule-utils";
import type { Shift, StaffMember } from "@/lib/types";

const MIN_HEIGHT_PERCENT = 3.85;

interface UseShiftResizeProps {
	shifts: Shift[];
	onShiftsChange: (shifts: Shift[]) => void;
	staffMembers: StaffMember[];
	selectedSemester: string;
	/** Dates of the selected semester; classes outside them don't block. */
	semesterDates?: SemesterDates;
}

export function useShiftResize({
	shifts,
	onShiftsChange,
	staffMembers,
	selectedSemester,
	semesterDates,
}: UseShiftResizeProps) {
	const [draggingShift, setDraggingShift] = useState<Id<"staffShifts"> | null>(
		null,
	);

	const [tempShift, setTempShift] = useState<Shift | null>(null);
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
		edge: "top" | "bottom",
	) => {
		e.preventDefault();
		e.stopPropagation();
		let resized: Shift = { ...shift };
		setDraggingShift(shift._id);
		setTempShift(resized);

		const handleMouseMove = (event: MouseEvent) => {
			const container = containerRef.current;

			if (!container) return;

			const rect = container.getBoundingClientRect();
			const relativeY = event.clientY - rect.top;
			const percentY = (relativeY / rect.height) * 100;
			const clampedPercent = Math.max(0, Math.min(100, percentY));

			const currentPosition = getShiftPosition(
				resized.startTime,
				resized.endTime,
			);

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

			const newTimes = positionToTime(newTop, newHeight);
			resized = {
				...resized,
				startTime: newTimes.startTime,
				endTime: newTimes.endTime,
			};
			setTempShift(resized);
		};

		const handleMouseUp = () => {
			document.removeEventListener("mousemove", handleMouseMove);
			document.removeEventListener("mouseup", handleMouseUp);
			setDraggingShift(null);
			setTempShift(null);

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
		draggingShift,
		tempShift,
		resizingShift: tempShift,
		containerRef,
		handleMouseDown,
	};
}
