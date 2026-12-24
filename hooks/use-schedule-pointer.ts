import { useRef } from "react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import type { ScheduleInteractionStore } from "@/hooks/use-schedule-interaction";
import type { SemesterDates } from "@/lib/schedule-conflict-utils";
import {
	type InteractionOutcome,
	outcomeOf,
	type PointerKind,
	type ResizeEdge,
} from "@/lib/schedule-interaction";
import type { Shift, StaffMember } from "@/lib/types";

interface UseSchedulePointerProps {
	store: ScheduleInteractionStore;
	shifts: Shift[];
	onShiftsChange: (shifts: Shift[]) => void;
	onStaffTap: (id: string) => void;
	onShiftTap: (shiftId: Id<"staffShifts">) => void;
	staffMembers: StaffMember[];
	semesterDates?: SemesterDates;
}

function pointerKindOf(pointerType: string): PointerKind {
	if (pointerType === "touch" || pointerType === "pen") return pointerType;

	return "mouse";
}

function dayUnder(x: number, y: number): number | null {
	const column = document.elementFromPoint(x, y)?.closest("[data-day-index]");

	return column instanceof HTMLElement ? Number(column.dataset.dayIndex) : null;
}

export function useSchedulePointer({
	store,
	shifts,
	onShiftsChange,
	onStaffTap,
	onShiftTap,
	staffMembers,
	semesterDates,
}: UseSchedulePointerProps) {
	const { dispatch, getInteraction } = store;
	const containerRef = useRef<HTMLDivElement>(null);
	const activePointer = useRef<number | null>(null);
	const duplicate = useRef(false);
	const origin = useRef({ x: 0, y: 0 });
	const tempIdCounter = useRef(0);

	const hold = (e: React.PointerEvent<HTMLElement>) => {
		const isSecondaryTouch = !e.isPrimary;
		const isSecondaryButton = e.pointerType === "mouse" && e.button !== 0;

		if (isSecondaryTouch || isSecondaryButton) return false;

		e.stopPropagation();
		e.currentTarget.setPointerCapture(e.pointerId);
		duplicate.current = e.altKey;
		origin.current = { x: e.clientX, y: e.clientY };
		activePointer.current = e.pointerId;

		return true;
	};

	const startStaffDrag = (e: React.PointerEvent<HTMLElement>, staffMember: StaffMember) => {
		if (hold(e)) dispatch({ type: "staffDragStart", staffMember });
	};

	const staffMemberOf = (shift: Shift) =>
		staffMembers.find((staff) => staff._id === shift.userId) ?? null;

	const startShiftPress = (e: React.PointerEvent<HTMLElement>, shift: Shift) => {
		if (!hold(e)) return;

		dispatch({
			type: "shiftPress",
			shift,
			staffMember: staffMemberOf(shift),
			x: e.clientX,
			y: e.clientY,
			pointerType: pointerKindOf(e.pointerType),
		});
	};

	const startResize = (e: React.PointerEvent<HTMLElement>, shift: Shift, edge: ResizeEdge) => {
		if (!hold(e)) return;

		dispatch({
			type: "resizeStart",
			shift,
			edge,
			staffMember: staffMemberOf(shift),
		});
	};

	const move = (e: React.PointerEvent) => {
		const container = containerRef.current;

		if (e.pointerId !== activePointer.current || !container) return;

		const rect = container.getBoundingClientRect();

		dispatch({
			type: "pointerMove",
			x: e.clientX,
			y: e.clientY,
			day: dayUnder(e.clientX, e.clientY),
			percentY: ((e.clientY - rect.top) / rect.height) * 100,
		});
	};

	const apply = (outcome: InteractionOutcome) => {
		if (outcome.kind === "tapped") onShiftTap(outcome.shiftId);

		if (outcome.kind === "changed") onShiftsChange(outcome.shifts);

		if (outcome.kind === "refused") toast.error(outcome.reason);
	};

	const release = (e: React.PointerEvent, event: "pointerUp" | "pointerCancel") => {
		if (e.pointerId !== activePointer.current) return;

		tempIdCounter.current += 1;

		const state = getInteraction();

		if (
			event === "pointerUp" &&
			state.kind === "draggingNewStaff" &&
			Math.hypot(origin.current.x - e.clientX, origin.current.y - e.clientY) < 5
		)
			onStaffTap(state.staffMember._id);

		const outcome = outcomeOf(state, event, {
			duplicate: duplicate.current || e.altKey,
			shifts,
			semesterDates,
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			newShiftId: `temp-${tempIdCounter.current}` as Id<"staffShifts">,
		});

		activePointer.current = null;
		dispatch({ type: event });
		apply(outcome);
	};

	return {
		cancel: () => {
			if (activePointer.current === null) return false;
			activePointer.current = null;
			dispatch({ type: "pointerCancel" });

			return true;
		},
		containerRef,
		startStaffDrag,
		startShiftPress,
		startResize,
		trackerProps: {
			onPointerMove: move,
			onPointerUp: (e: React.PointerEvent) => release(e, "pointerUp"),
			onPointerCancel: (e: React.PointerEvent) => release(e, "pointerCancel"),
		},
	};
}
