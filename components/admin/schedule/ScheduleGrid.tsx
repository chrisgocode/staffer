import type { Id } from "@/convex/_generated/dataModel";
import type { BlockedTimeRange } from "@/lib/schedule-conflict-utils";
import type { ResizeEdge } from "@/lib/schedule-interaction";
import { daysOfWeek, timeSlots } from "@/lib/schedule-utils";
import type { DropPreview, Shift } from "@/lib/types";
import { DayColumn } from "./DayColumn";
import { formatTime } from "@/lib/date-utils";

interface ScheduleGridProps {
	onOpen: (id: string) => void;
	shifts: Shift[];
	dropPreview: DropPreview | null;
	movingShift: Shift | null;
	draggingShift: Id<"staffShifts"> | null;
	tempShift: Shift | null;
	blockedRanges: Record<number, BlockedTimeRange[]> | null;
	containerRef: React.RefObject<HTMLDivElement | null>;
	onShiftPointerDown: (e: React.PointerEvent<HTMLElement>, shift: Shift) => void;
	onResizePointerDown: (e: React.PointerEvent<HTMLElement>, shift: Shift, edge: ResizeEdge) => void;
}

export function ScheduleGrid({
	onOpen,
	shifts,
	dropPreview,
	movingShift,
	draggingShift,
	tempShift,
	blockedRanges,
	containerRef,
	onShiftPointerDown,
	onResizePointerDown,
}: ScheduleGridProps) {
	return (
		// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
		<section
			aria-label="Weekly schedule"
			tabIndex={0}
			className="border border-border rounded-lg overflow-x-auto"
		>
			<div className="min-w-160">
				<div className="grid grid-cols-[80px_repeat(5,1fr)] bg-muted/50 border-b border-border">
					<div className="p-3 text-xs font-medium text-muted-foreground">Time</div>
					{daysOfWeek.map((day) => (
						<div key={day} className="p-3 text-center border-l border-border">
							<div className="text-sm font-semibold text-foreground">{day}</div>
						</div>
					))}
				</div>

				<div className="grid grid-cols-[80px_repeat(5,1fr)] relative">
					<div className="border-r border-border">
						{timeSlots.map((time) => (
							<div
								key={time}
								className="h-16 px-3 py-2 text-xs text-muted-foreground border-b border-border last:border-b-0"
							>
								{formatTime(time)}
							</div>
						))}
					</div>

					{[0, 1, 2, 3, 4].map((dayIndex) => (
						<DayColumn
							onOpen={onOpen}
							key={dayIndex}
							dayIndex={dayIndex}
							shifts={shifts}
							dropPreview={dropPreview}
							movingShift={movingShift}
							draggingShift={draggingShift}
							tempShift={tempShift}
							blockedRanges={blockedRanges?.[dayIndex] || null}
							containerRef={dayIndex === 0 ? containerRef : undefined}
							onShiftPointerDown={onShiftPointerDown}
							onResizePointerDown={onResizePointerDown}
						/>
					))}
				</div>
			</div>
		</section>
	);
}
