import { addWeeks, formatISO, parseISO, startOfWeek } from "date-fns";
import type { SignupStatus } from "./signup-status";

export const filters = ["Needs staff", "This week", "Next week"] as const;

export type HomeFilter = (typeof filters)[number];

type Opportunity = {
	_id: string;
	date: string;
	startTime: string;
	spotsAvailable: number;
};

export function needsStaff<T extends Opportunity>(
	events: T[],
	signups: { eventId: string }[],
	today: string,
	filter: HomeFilter,
) {
	const mine = new Set(signups.map((item) => item.eventId));
	const monday = startOfWeek(parseISO(today), { weekStartsOn: 1 });
	const next = formatISO(addWeeks(monday, 1), { representation: "date" });
	const following = formatISO(addWeeks(monday, 2), { representation: "date" });

	return events
		.filter((event) => {
			if (mine.has(event._id) || event.spotsAvailable <= 0 || event.date < today)
				return false;

			if (filter === "This week") return event.date < next;

			if (filter === "Next week") return event.date >= next && event.date < following;

			return true;
		})
		.toSorted(
			(a, b) =>
				a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
		);
}

export function capacity({
	spotsAvailable,
	spotsTotal,
}: {
	spotsAvailable: number;
	spotsTotal: number;
}) {
	return {
		label: spotsAvailable + " of " + spotsTotal + " spots left",
		filled: spotsTotal
			? Math.round((100 * (spotsTotal - spotsAvailable)) / spotsTotal)
			: 0,
	};
}

export function tracker(status: SignupStatus) {
	return status === "SCHEDULED"
		? { scheduled: true, label: "Confirmed" }
		: { scheduled: false, label: "Awaiting approval" };
}
