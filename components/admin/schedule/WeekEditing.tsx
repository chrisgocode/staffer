import { useState } from "react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Button } from "@/components/ui/button";
import { QUARTER_HOURS } from "@/lib/people-view";
import { minutesOf } from "@/lib/coverage";
import { daysOfWeek } from "@/lib/schedule-utils";
import { formatTimeRange } from "@/lib/date-utils";
import type { ScheduleInteraction } from "@/lib/schedule-interaction";
import type { Shift, StaffMember } from "@/lib/types";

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

function duration(shift: Shift) {
	return (minutesOf(shift.endTime) - minutesOf(shift.startTime)) / 60;
}

export function ResizeStatus({
	interaction,
	shifts,
}: {
	interaction: ScheduleInteraction;
	shifts: Shift[];
}) {
	if (interaction.kind !== "resizing") return null;
	const { temp } = interaction;

	const total = shifts.reduce(
		(sum, s) => (s.userId === temp.userId && s._id !== temp._id ? sum + duration(s) : sum),
		duration(temp),
	);

	return (
		<output className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg">
			{temp.userName} · {formatTimeRange(temp.startTime, temp.endTime)} · {duration(temp)} h ·{" "}
			{total} h this week
		</output>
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
