/* oxlint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */
import type { ResizeEdge } from "@/lib/schedule-interaction";
import { getShiftPosition } from "@/lib/schedule-utils";
import type { ShiftLayout } from "@/lib/shift-layout-utils";
import { testIds } from "@/lib/test-ids";
import type { Shift } from "@/lib/types";
import { formatTimeRange } from "@/lib/date-utils";

const MAX_Z_INDEX_BELOW_DIALOGS = 40;

interface ShiftCardProps {
	shift: Shift;
	displayShift: Shift;
	isDragging: boolean;
	isMoving: boolean;
	layout?: ShiftLayout;
	onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
	onResizePointerDown: (
		e: React.PointerEvent<HTMLElement>,
		edge: ResizeEdge,
	) => void;
}

const RESIZE_HANDLE_PLACEMENT = {
	top: "top-0 items-start",
	bottom: "bottom-0 items-end",
} as const;

function ResizeHandle({
	edge,
	onPointerDown,
}: {
	edge: ResizeEdge;
	onPointerDown: (e: React.PointerEvent<HTMLElement>, edge: ResizeEdge) => void;
}) {
	return (
		<div
			data-testid={
				edge === "top" ? testIds.shiftResizeStart : testIds.shiftResizeEnd
			}
			className={`absolute left-0 right-0 flex h-6 max-h-[40%] touch-none justify-center cursor-ns-resize ${RESIZE_HANDLE_PLACEMENT[edge]}`}
			onPointerDown={(e) => onPointerDown(e, edge)}
		>
			<span className="m-0.5 h-1 w-8 rounded-full bg-foreground/25" />
		</div>
	);
}

export function ShiftCard({
	shift,
	displayShift,
	isDragging,
	isMoving,
	layout,
	onPointerDown,
	onResizePointerDown,
}: ShiftCardProps) {
	const position = getShiftPosition(
		displayShift.startTime,
		displayShift.endTime,
	);

	const positioningClass = layout ? "absolute" : "absolute left-1 right-1";
	const safeZIndex = Math.min(shift.zIndex, MAX_Z_INDEX_BELOW_DIALOGS);

	const positioningStyle = layout
		? {
				top: position.top,
				height: position.height,
				zIndex: safeZIndex,
				left: layout.left,
				width: layout.width,
			}
		: {
				top: position.top,
				height: position.height,
				zIndex: safeZIndex,
			};

	return (
		<div
			data-testid={testIds.scheduleShift}
			className={`${positioningClass} touch-none select-none rounded-md border-l-2 p-2 pointer-events-auto transition-all ${
				shift.color
			} ${
				isDragging
					? "ring-2 ring-primary shadow-lg"
					: "hover:scale-[1.02] cursor-move hover:shadow-md"
			} ${isMoving ? "opacity-30" : ""}`}
			style={positioningStyle}
			onPointerDown={onPointerDown}
		>
			<ResizeHandle edge="top" onPointerDown={onResizePointerDown} />

			<div className="text-xs font-semibold truncate">
				{displayShift.userName}
			</div>
			<div className="text-xs opacity-80 truncate">Student Staff</div>
			{!layout && (
				<div className="text-xs opacity-70 mt-1">
					{formatTimeRange(displayShift.startTime, displayShift.endTime)}
				</div>
			)}

			<ResizeHandle edge="bottom" onPointerDown={onResizePointerDown} />
		</div>
	);
}
