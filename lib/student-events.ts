import { parseLocalDate } from "./date-utils";
import { eventWeekDates, formatCalendarDate, moveEventDay } from "./event-calendar";

export const LAST_EVENT_DATE = "9999-12-31";

type EventsWindow = { recentFrom: string; loadedFrom: string };

function firstCalendarDay(date: Date) {
	const [monday] = eventWeekDates(new Date(date.getFullYear(), date.getMonth(), 1));

	return formatCalendarDate(monday);
}

export function eventsWindowAt(today: string): EventsWindow {
	const recentFrom = firstCalendarDay(parseLocalDate(today));

	return { recentFrom, loadedFrom: recentFrom };
}

export function lookBackTo(window: EventsWindow, date: Date): EventsWindow {
	const firstDay = firstCalendarDay(date);

	return firstDay < window.loadedFrom ? { ...window, loadedFrom: firstDay } : window;
}

export function pastRange({ recentFrom, loadedFrom }: EventsWindow) {
	if (loadedFrom === recentFrom) return null;

	return {
		startDate: loadedFrom,
		endDate: formatCalendarDate(moveEventDay(parseLocalDate(recentFrom), -1)),
	};
}

export function eventsInWindow<T extends { startTime: string; endTime: string }>(recent: T[], past: T[]) {
	return [...past, ...recent].toSorted(
		(a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime),
	);
}

export function openedEvent<T>(eventId: string | null, listed: T | undefined, linked: T | null | undefined) {
	if (eventId === null) return { kind: "closed" } as const;

	const event = listed ?? linked;

	if (event === undefined) return { kind: "loading" } as const;

	return event === null ? { kind: "unavailable" } as const : { kind: "open", event } as const;
}
