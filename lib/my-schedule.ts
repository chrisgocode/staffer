import {
	addDays,
	differenceInCalendarDays,
	addMonths,
	addWeeks,
	endOfMonth,
	endOfWeek,
	format,
	parseISO,
	startOfMonth,
	startOfWeek,
} from "date-fns";
import { type CoveredDate, shiftsForDate } from "./read-only-schedule";
import type { Timeslot } from "./timeslots";

type Term = { startDate: string; endDate: string };

type Staff = Timeslot & { dayOfWeek: number; isCurrentUser: boolean };

type Booking = Timeslot & { date: string; status: string };

type Source<S extends Staff, E extends Booking> = {
	semester?: Term;
	shifts: S[];
	events: E[];
	holidays: { date: string; isSubstitution: boolean; name: string }[];
	everyone: boolean;
	coverage?: CoveredDate[];
};

const week = { weekStartsOn: 1 } as const;

function iso(day: Date) {
	return format(day, "yyyy-MM-dd");
}

export function clampDate(date: string, semester?: Term) {
	if (!semester) return date;

	if (date < semester.startDate) return semester.startDate;

	return date > semester.endDate ? semester.endDate : date;
}

export function movePeriod(
	date: string,
	direction: -1 | 1,
	month: boolean,
	semester?: Term,
) {
	const target = month
		? addMonths(parseISO(date), direction)
		: addWeeks(parseISO(date), direction);

	const first = month ? startOfMonth(target) : startOfWeek(target, week);
	const last = month ? endOfMonth(target) : endOfWeek(target, week);

	if (semester && (iso(first) > semester.endDate || iso(last) < semester.startDate))
		return null;

	return clampDate(iso(target), semester);
}

function dayWork<S extends Staff, E extends Booking>(
	date: string,
	source: Source<S, E>,
) {
	const shifts = shiftsForDate({
		date,
		shifts: source.shifts,
		holidays: source.holidays,
		semester: source.semester,
		coverage: source.coverage,
	}).filter((shift) => source.everyone || shift.isCurrentUser);

	const events = source.events.filter((event) => event.date === date);

	return { shifts, events };
}

function holidayLabel(holiday?: { name: string; isSubstitution: boolean }) {
	if (!holiday) return "";

	return holiday.name + (holiday.isSubstitution ? " · Monday schedule" : " · Closed");
}

export function calendarDays<S extends Staff, E extends Booking>(
	date: string,
	month: boolean,
	source: Source<S, E>,
) {
	const focus = parseISO(date);
	const first = startOfWeek(month ? startOfMonth(focus) : focus, week);
	const last = endOfWeek(month ? endOfMonth(focus) : focus, week);
	const count = differenceInCalendarDays(last, first) + 1;

	return Array.from({ length: count }, (_, index) => {
		const day = addDays(first, index);
		const value = iso(day);
		const holiday = source.holidays.find((h) => h.date === value);
		const { shifts, events } = dayWork(value, source);

		return {
			date: value,
			day: day.getDate(),
			name: format(day, "EEEE, MMMM d"),
			label: holidayLabel(holiday),
			disabled: clampDate(value, source.semester) !== value,
			outside: month && focus.getMonth() !== day.getMonth(),
			working:
				shifts.length > 0 || events.some((event) => event.status === "SCHEDULED"),
			pending: events.some((event) => event.status === "PENDING"),
		};
	});
}

export function scheduleDay<S extends Staff, E extends Booking>(
	date: string,
	source: Source<S, E>,
	now: string,
) {
	const { events, shifts } = dayWork(date, source);

	const rows = [
		...shifts.map((shift) => ({
			kind: "shift" as const,
			startTime: shift.startTime,
			shift,
		})),
		...events.map((event) => ({
			kind: "event" as const,
			startTime: event.startTime,
			event,
		})),
	];

	const marker =
		date === now.slice(0, 10)
			? [{ kind: "now" as const, startTime: now.slice(11) }]
			: [];

	return [...marker, ...rows].toSorted((a, b) =>
		a.startTime.localeCompare(b.startTime),
	);
}

export function nextShiftDate<S extends Staff, E extends Booking>(after: string, source: Source<S, E>) {
	const start = parseISO(after);
	const personal = { ...source, everyone: false };
	const covered = source.coverage ?? [];
	const hasRecurringShift = source.shifts.some((shift) => shift.isCurrentUser);

	if (!hasRecurringShift) {
		return covered.map((item) => item.date).toSorted().find((date) =>
			date > after && dayWork(date, personal).shifts.length > 0,
		) ?? null;
	}

	const maxSkippedWeeks = source.holidays.length + covered.length;

	for (let offset = 1; offset <= (maxSkippedWeeks + 1) * 7; offset++) {
		const date = iso(addDays(start, offset));

		if (source.semester && date > source.semester.endDate) break;

		if (dayWork(date, personal).shifts.length) return date;
	}

	return null;
}
