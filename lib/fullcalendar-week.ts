import { QUARTER_HOURS } from "./people-view";

const monday = Date.UTC(2024, 0, 1);
const dayMs = 86400000;

export function weekTime(day: number, time: string) {
	return new Date(monday + day * dayMs).toISOString().slice(0, 10) + "T" + time + ":00Z";
}

export function weekPlacement(start: Date | null, end: Date | null) {
	if (!start || !end || start >= end) return null;
	const dayOfWeek = Math.floor((start.getTime() - monday) / dayMs);

	if (dayOfWeek < 0 || dayOfWeek > 4 || Math.floor((end.getTime() - monday) / dayMs) !== dayOfWeek)
		return null;
	const startTime = start.toISOString().slice(11, 16);
	const endTime = end.toISOString().slice(11, 16);

	if (!QUARTER_HOURS.includes(startTime) || !QUARTER_HOURS.includes(endTime)) return null;

	return { dayOfWeek, startTime, endTime };
}
