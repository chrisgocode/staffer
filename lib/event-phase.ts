export type EventPhase = "upcoming" | "past";

export function eventPhase(
	event: { date: string },
	today: string,
): EventPhase {
	return event.date < today ? "past" : "upcoming";
}
