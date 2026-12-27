import { parseLocalDate } from "./date-utils";
import { eventWeekDates, formatCalendarDate, mondayOffset, moveEventDay } from "./event-calendar";

export const LAST_EVENT_DATE = "9999-12-31";

export function recentEventsFrom(today: string) {
	return firstCalendarDay(parseLocalDate(today));
}

export function pastEventsShown(recentFrom: string, date: Date) {
	const startDate = firstCalendarDay(date);

	if (startDate >= recentFrom) return null;

	const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
	const sunday = formatCalendarDate(moveEventDay(lastDay, 6 - mondayOffset(lastDay)));
	const beforeRecent = formatCalendarDate(moveEventDay(parseLocalDate(recentFrom), -1));

	return { startDate, endDate: sunday < beforeRecent ? sunday : beforeRecent };
}

export function pastEventsToPrepare(recentFrom: string, date: Date) {
	return pastEventsShown(recentFrom, new Date(date.getFullYear(), date.getMonth() - 1, 1));
}

function firstCalendarDay(date: Date) {
	const [monday] = eventWeekDates(new Date(date.getFullYear(), date.getMonth(), 1));

	return formatCalendarDate(monday);
}

export function calendarEvents<T extends { startTime: string; endTime: string }>(recent: T[], past: T[]) {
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
