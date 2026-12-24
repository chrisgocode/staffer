import { useState } from "react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Button } from "@/components/ui/button";
import { QUARTER_HOURS } from "@/lib/people-view";
import { daysOfWeek } from "@/lib/schedule-utils";
import { formatTimeRange } from "@/lib/date-utils";
import type { StaffMember } from "@/lib/types";

function placement(dayOfWeek: number, index: number, end = index + 4) {
	return {
		dayOfWeek,
		startTime: QUARTER_HOURS[index],
		endTime: QUARTER_HOURS[Math.min(end, QUARTER_HOURS.length - 1)],
	};
}

export function useSlot(selected: StaffMember | null, openSheet: (key: string) => void) {
	const [pending, setPending] = useState<{ day: number; index: number; end: number } | null>(null);

	function pick(member: StaffMember, slot = pending) {
		if (!slot) return;
		setPending(null);
		openSheet(["new", member._id, slot.day, slot.index, slot.end].join(":"));
	}

	function open(day: number, index: number, end = index + 4) {
		if (selected) pick(selected, { day, index, end });
		else setPending({ day, index, end });
	}

	return { open, pick, pending, initial, close: () => setPending(null) };
}

export function SlotPicker({
	slot,
	staff,
}: {
	slot: ReturnType<typeof useSlot>;
	staff: StaffMember[];
}) {
	if (!slot.pending) return null;
	const { day, index, end } = slot.pending;
	const { startTime, endTime } = placement(day, index, end);

	return (
		<ResponsiveSheet
			open
			title={daysOfWeek[day] + " · " + formatTimeRange(startTime, endTime)}
			onOpenChange={(open) => {
				if (!open) slot.close();
			}}
			footer={
				<Button variant="outline" onClick={slot.close}>
					Cancel
				</Button>
			}
		>
			<div className="grid gap-2">
				<p>Choose a student</p>
				{!staff.length && <p>No staff available</p>}
				{staff.map((member) => (
					<Button key={member._id} variant="outline" onClick={() => slot.pick(member)}>
						{member.name}
					</Button>
				))}
			</div>
		</ResponsiveSheet>
	);
}

function initial(value: string | null) {
	const [, , day, index, end] = value?.split(":") ?? [];

	if (!daysOfWeek[Number(day)] || !QUARTER_HOURS[Number(index) + 1]) return undefined;

	return placement(
		Number(day),
		Number(index),
		Number(end) > Number(index) && Number.isInteger(Number(end)) ? Number(end) : undefined,
	);
}
