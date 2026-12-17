import { QUARTER_HOURS } from "./people-view";

const monday = Date.UTC(2024, 0, 1);
const dayMs = 86400000;

export function weekTime(column: number, time: string) {
	return new Date(monday + column * dayMs).toISOString().slice(0, 10) + "T" + time + ":00Z";
}

export function columnOf(date: Date) {
	return Math.floor((date.getTime() - monday) / dayMs);
}

export function columnPlacement(start: Date | null, end: Date | null, columns: number) {
	if (!start || !end || start >= end) return null;
	const column = columnOf(start);

	if (column < 0 || column >= columns || columnOf(end) !== column) return null;
	const startTime = start.toISOString().slice(11, 16);
	const endTime = end.toISOString().slice(11, 16);

	if (!QUARTER_HOURS.includes(startTime) || !QUARTER_HOURS.includes(endTime)) return null;

	return { column, startTime, endTime };
}

export function weekPlacement(start: Date | null, end: Date | null) {
	const placement = columnPlacement(start, end, 5);

	return (
		placement && {
			dayOfWeek: placement.column,
			startTime: placement.startTime,
			endTime: placement.endTime,
		}
	);
}
