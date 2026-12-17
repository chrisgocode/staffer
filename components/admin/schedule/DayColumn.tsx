import { useMemo } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import type { BlockedTimeRange } from "@/lib/schedule-conflict-utils";
import type { ResizeEdge } from "@/lib/schedule-interaction";
import { daysOfWeek, getShiftPosition, timeSlots } from "@/lib/schedule-utils";
import { calculateShiftLayout } from "@/lib/shift-layout-utils";
import type { DropPreview, Shift } from "@/lib/types";
import { BlockedTimeOverlay } from "./BlockedTimeOverlay";
import { ShiftCard } from "./ShiftCard";
import { formatTimeRange } from "@/lib/date-utils";

interface DayColumnProps {
	onOpen: (id: string) => void;
	dayIndex: number;
	shifts: Shift[];
	dropPreview: DropPreview | null;
	movingShift: Shift | null;
	draggingShift: Id<"staffShifts"> | null;
	tempShift: Shift | null;
	blockedRanges: BlockedTimeRange[] | null;
	containerRef?: React.RefObject<HTMLDivElement | null>;
	onShiftPointerDown: (e: React.PointerEvent<HTMLElement>, shift: Shift) => void;
	onResizePointerDown: (e: React.PointerEvent<HTMLElement>, shift: Shift, edge: ResizeEdge) => void;
}

export function DayColumn({
	onOpen,
	dayIndex,
	shifts,
	dropPreview,
	movingShift,
	draggingShift,
	tempShift,
	blockedRanges,
	containerRef,
	onShiftPointerDown,
	onResizePointerDown,
}: DayColumnProps) {
	const dayShifts = useMemo(
		() => shifts.filter((shift) => shift.dayOfWeek === dayIndex),
		[shifts, dayIndex],
	);

	const shiftLayouts = useMemo(
		() => calculateShiftLayout(dayShifts, dayIndex),
		[dayShifts, dayIndex],
	);

	return (
		<section
			aria-label={daysOfWeek[dayIndex]}
			data-day-index={dayIndex}
			className="relative border-l border-border"
		>
			{timeSlots.map((time, index) => (
				<div
					key={time}
					className={`relative after:absolute after:inset-x-0 after:top-1/2 after:border-t after:border-dashed after:border-border/60 h-16 border-b border-border last:border-b-0 transition-colors ${
						index % 2 === 0 ? "bg-muted/10" : ""
					} ${
						dropPreview?.day === dayIndex && dropPreview?.startTime === time
							? "bg-primary/20"
							: "hover:bg-muted/30"
					}`}
				/>
			))}

			{blockedRanges && <BlockedTimeOverlay blockedRanges={blockedRanges} dayIndex={dayIndex} />}

			{dropPreview && dropPreview.day === dayIndex && (
				<div className="absolute inset-0 pointer-events-none">
					<div
						className={`absolute left-1 right-1 rounded-md border-2 border-dashed border-primary ${dropPreview.color} opacity-50`}
						style={getShiftPosition(dropPreview.startTime, dropPreview.endTime)}
					>
						<div className="p-2">
							<div className="text-xs font-semibold">
								{formatTimeRange(dropPreview.startTime, dropPreview.endTime)}
							</div>
						</div>
					</div>
				</div>
			)}

			<div
				className="absolute inset-0 pointer-events-none"
				ref={dayIndex === 0 ? containerRef : null}
			>
				{dayShifts
					.toSorted((a, b) => a.zIndex - b.zIndex)
					.map((shift) => {
						const displayShift = draggingShift === shift._id && tempShift ? tempShift : shift;

						const isDragging = draggingShift === shift._id;
						const isMoving = movingShift?._id === shift._id;

						return (
							<ShiftCard
								onOpen={onOpen}
								key={shift._id}
								shift={shift}
								displayShift={displayShift}
								isDragging={isDragging}
								isMoving={isMoving}
								layout={shiftLayouts.get(shift._id)}
								onPointerDown={(e) => onShiftPointerDown(e, shift)}
								onResizePointerDown={(e, edge) => onResizePointerDown(e, shift, edge)}
							/>
						);
					})}
			</div>
		</section>
	);
}
