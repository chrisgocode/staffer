const MONDAY = 1;

export function isoDateIfExists(
	year: number,
	zeroBasedMonth: number,
	day: number,
): string | null {
	const date = new Date(Date.UTC(year, zeroBasedMonth, day));

	const exists =
		date.getUTCMonth() === zeroBasedMonth && date.getUTCDate() === day;

	return exists ? date.toISOString().slice(0, 10) : null;
}

export function addDays(isoDate: string, days: number): string {
	const date = new Date(`${isoDate}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);

	return date.toISOString().slice(0, 10);
}

export function datesFromTo(start: string, end: string): string[] {
	const dates: string[] = [];

	for (let date = start; date <= end; date = addDays(date, 1)) {
		dates.push(date);
	}

	return dates;
}

export function isMonday(isoDate: string): boolean {
	return new Date(`${isoDate}T00:00:00Z`).getUTCDay() === MONDAY;
}

export function yearOf(isoDate: string): number {
	return Number(isoDate.slice(0, 4));
}

export function oneBasedMonthOf(isoDate: string): number {
	return Number(isoDate.slice(5, 7));
}
