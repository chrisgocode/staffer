export type EventPhase = "upcoming" | "past";

/**
 * Whether an event is still to come or already over. Events are dated in
 * New York, so `today` must be a `YYYY-MM-DD` New York date from
 * `dateInNewYork()`, never a browser-local date. An event dated today is still
 * upcoming; it becomes past once New York's date moves on.
 *
 * Shared by the Convex functions and the event lists so the two can't disagree.
 */
export function eventPhase(
	event: { date: string },
	today: string,
): EventPhase {
	return event.date < today ? "past" : "upcoming";
}
