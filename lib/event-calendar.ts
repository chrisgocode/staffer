export function formatCalendarDate(date: Date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function mondayOffset(date: Date) {
	return (date.getDay() + 6) % 7;
}

export function eventWeekDates(date: Date) {
	const monday = moveEventDay(date, -mondayOffset(date));

	return Array.from({ length: 7 }, (_, index) => {
		return moveEventDay(monday, index);
	});
}

export function moveEventDay(date: Date, amount: number) {
	const next = new Date(date);
	next.setDate(date.getDate() + amount);

	return next;
}

export function eventsForDate<T extends { date: string }>(
	events: T[],
	date: Date,
) {
	const selectedDate = formatCalendarDate(date);

	return events.filter((event) => event.date === selectedDate);
}
