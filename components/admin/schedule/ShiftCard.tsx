import { StaffFocus } from "./StaffFocus";
import { useContext } from "react";
/* oxlint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */
import * as Tooltip from "@radix-ui/react-tooltip";
import { minutesOf } from "@/lib/coverage";
import type { ResizeEdge } from "@/lib/schedule-interaction";
import { getShiftPosition } from "@/lib/schedule-utils";
import type { ShiftLayout } from "@/lib/shift-layout-utils";
import { testIds } from "@/lib/test-ids";
import type { Shift } from "@/lib/types";
import { formatTimeRange } from "@/lib/date-utils";

const MAX_Z_INDEX_BELOW_DIALOGS = 40;

interface ShiftCardProps {
	onOpen: (id: string) => void;
	shift: Shift;
	displayShift: Shift;
	isDragging: boolean;
	isMoving: boolean;
	layout?: ShiftLayout;
	onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
	onResizePointerDown: (e: React.PointerEvent<HTMLElement>, edge: ResizeEdge) => void;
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
			data-testid={edge === "top" ? testIds.shiftResizeStart : testIds.shiftResizeEnd}
			className={`absolute left-0 right-0 flex h-6 max-h-[40%] touch-none justify-center cursor-ns-resize ${RESIZE_HANDLE_PLACEMENT[edge]}`}
			onPointerDown={(e) => onPointerDown(e, edge)}
		>
			<span className="m-0.5 h-1 w-8 rounded-full bg-foreground/40 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
		</div>
	);
}

export function ShiftCard({
	onOpen,
	shift,
	displayShift,
	isDragging,
	isMoving,
	layout,
	onPointerDown,
	onResizePointerDown,
}: ShiftCardProps) {
	const focus = useContext(StaffFocus);
	const position = getShiftPosition(displayShift.startTime, displayShift.endTime);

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

	const { userName, startTime, endTime } = displayShift;
	const names = userName.trim().split(/\s+/);
	const last = names.length > 1 ? names.at(-1)?.[0] : "";
	const range = formatTimeRange(startTime, endTime);
	const details = range + " · " + (minutesOf(endTime) - minutesOf(startTime)) / 60 + " h";

	return (
		<Tooltip.Provider delayDuration={180}>
			<Tooltip.Root>
				<Tooltip.Trigger asChild>
					<button
						type="button"
						onPointerEnter={(e) => {
							if (e.pointerType === "mouse") focus?.hover(shift.userId);
						}}
						onPointerLeave={() => focus?.hover(null)}
						onBlur={() => focus?.hover(null)}
						onFocus={(e) => {
							if (e.target.matches(":focus-visible")) focus?.hover(shift.userId);
						}}
						aria-label={userName + ", " + details}
						onClick={(e) => {
							if (e.detail === 0) onOpen(shift._id);
						}}
						data-testid={testIds.scheduleShift}
						className={`${focus?.highlight === shift.userId ? "ring-2 ring-primary" : ""} ${positioningClass} touch-none select-none group @container overflow-hidden rounded-md border-l-[3px] text-left focus-visible:ring-2 focus-visible:ring-primary pointer-events-auto transition-shadow ${
							shift.color
						} ${
							isDragging
								? "ring-2 ring-primary shadow-lg"
								: "hover:ring-2 hover:ring-primary cursor-move hover:shadow-md"
						} ${isMoving ? "opacity-30" : ""}`}
						style={positioningStyle}
						onPointerDown={onPointerDown}
					>
						<ResizeHandle edge="top" onPointerDown={onResizePointerDown} />

						<span className="pointer-events-none absolute inset-x-0 top-0.5 truncate text-center text-xs font-semibold @[60px]:px-1.5 @[60px]:text-left">
							<span className="hidden text-[10px] @[21px]:text-xs @[16px]:inline @[60px]:hidden">
								{names[0][0]}
								{last}
							</span>
							<span className="hidden @[60px]:inline @[112px]:hidden">
								{names[0]}
								{last && " " + last + "."}
							</span>
							<span className="hidden @[112px]:inline">{userName}</span>
							<span className="hidden text-[11px] font-normal @[130px]:block">{range}</span>
						</span>
						<ResizeHandle edge="bottom" onPointerDown={onResizePointerDown} />
					</button>
				</Tooltip.Trigger>
				<Tooltip.Portal>
					<Tooltip.Content
						sideOffset={6}
						className="pointer-events-none z-50 rounded-lg border bg-surface px-3 py-2 text-sm shadow-lg"
					>
						<strong>{userName}</strong>
						<div>{details}</div>
					</Tooltip.Content>
				</Tooltip.Portal>
			</Tooltip.Root>
		</Tooltip.Provider>
	);
}
