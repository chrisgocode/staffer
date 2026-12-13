import { useQuery } from "convex/react";
import { CalendarCheck, CalendarClock, CalendarDays } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { formatTimeRange } from "@/lib/date-utils";
import { selectedOverlaps } from "@/lib/event-fit";
import type { Event } from "@/lib/types";
import type { Timeslot } from "@/lib/timeslots";

const labels = { class: "Class", work: "Confirmed work", preference: "Preferred time off" };

export function EventFitNote({ event, slots }: { event: Event; slots: Timeslot[] }) {
	const fit = useQuery(api.upcomingWork.getMyEventFit, { eventId: event._id });

	if (!fit) return null;

	const incomplete = slots.some((s) =>
		!s.startTime || s.startTime >= s.endTime || s.startTime < event.startTime || s.endTime > event.endTime,
	);

	const impacts = selectedOverlaps(fit.overlaps, incomplete ? [] : slots);
	const clear = fit.scheduleKnown && !impacts.length;
	const defaultIcon = clear ? CalendarCheck : CalendarDays;
	const Icon = impacts.length ? CalendarClock : defaultIcon;

	return (
		<output className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm">
			<Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
			<span className="grid gap-1">
				{incomplete && <span>Showing the whole event until you choose valid times.</span>}
				{clear && <span className="font-medium">Fits your schedule</span>}
				{impacts.length > 0 && <span className="font-medium">Check these times</span>}
				{impacts.map(({ source, startTime, endTime }) => (
					<span key={source + startTime + endTime}>{labels[source]} · {formatTimeRange(startTime, endTime)}</span>
				))}
				{!fit.scheduleKnown && <span>Class schedule unavailable. Check your times before signing up.</span>}
			</span>
		</output>
	);
}
