import {
	CoverageStrip,
	CoverageOptions,
	type useCoverageStrip,
	type PickCoverage,
} from "./CoverageStrip";
import type { Id } from "@/convex/_generated/dataModel";
import type { BlockedTimeRange } from "@/lib/schedule-conflict-utils";
import type { ResizeEdge } from "@/lib/schedule-interaction";
import { daysOfWeek, timeSlots } from "@/lib/schedule-utils";
import type { DropPreview, Shift } from "@/lib/types";
import { DayColumn } from "./DayColumn";
import { formatTime } from "@/lib/date-utils";

interface ScheduleGridProps {
	onSlot?: (day: number, index: number) => void;
	strip?: ReturnType<typeof useCoverageStrip>;
	pick?: PickCoverage;
	onDay?: (day: number) => void;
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
	onSlot,
	strip,
	pick,
	onDay,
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
		<div className="min-w-0 space-y-1">
			{strip && <CoverageOptions strip={strip} />}
			{
				// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
				<section
					aria-label="Weekly schedule"
					tabIndex={0}
					className="border border-border rounded-lg isolate overflow-auto max-h-[max(22rem,calc(100dvh-16rem))] group-data-[fullscreen=true]/editor:max-h-[max(22rem,calc(100dvh-9rem))]"
				>
					<div className="min-w-160">
						<div className="sticky top-0 z-[51] grid grid-cols-[80px_repeat(5,1fr)] bg-muted border-b border-border">
							<div className="sticky left-0 z-10 bg-muted p-3 text-xs font-medium text-muted-foreground">
								Time
							</div>
							{daysOfWeek.map((day, index) => (
								<div key={day} className="min-w-0 border-l">
									<button
										type="button"
										disabled={!onDay}
										onClick={() => onDay?.(index)}
										className="w-full p-3 text-center hover:bg-primary/10 hover:text-primary"
									>
										<div className="text-sm font-semibold ">{day}</div>
									</button>
									{strip?.enabled && pick && (
										<CoverageStrip
											shifts={shifts}
											day={index}
											settings={strip.settings}
											pick={pick}
										/>
									)}
								</div>
							))}
						</div>

						<div className="grid grid-cols-[80px_repeat(5,1fr)] relative">
							<div className="sticky left-0 z-50 bg-surface border-r border-border">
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
									onSlot={onSlot}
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
			}
		</div>
	);
}
