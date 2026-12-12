import { eventPhase } from "./event-phase";
import type { SignupStatus } from "./signup-status";

export const segments = ["Upcoming", "Past"] as const;

export type EventSegment = (typeof segments)[number];

type ListedEvent = { date: string; startTime: string };

export function eventSegments<T extends ListedEvent>(
	events: T[],
	today: string,
): Record<EventSegment, T[]> {
	const chronological = events.toSorted(
		(a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
	);

	return {
		Upcoming: chronological.filter((event) => eventPhase(event, today) === "upcoming"),
		Past: chronological.filter((event) => eventPhase(event, today) === "past").toReversed(),
	};
}

export function staffing({
	spotsTotal,
	spotsAvailable,
	pendingCount,
}: {
	spotsTotal: number;
	spotsAvailable: number;
	pendingCount: number;
}) {
	const scheduled = spotsTotal - spotsAvailable;

	return {
		label: scheduled + " of " + spotsTotal + " scheduled",
		filled: spotsTotal ? Math.round((100 * scheduled) / spotsTotal) : 0,
		pending: pendingCount > 0 ? pendingCount + " pending" : null,
	};
}

export function eventNumbers(
	event: { spotsAvailable: number },
	signups: { status: SignupStatus }[],
) {
	return [
		{
			label: "Scheduled",
			value: signups.filter((signup) => signup.status === "SCHEDULED").length,
		},
		{
			label: "Pending",
			value: signups.filter((signup) => signup.status === "PENDING").length,
		},
		{ label: "Open", value: event.spotsAvailable },
	];
}
