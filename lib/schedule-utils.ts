export const GRID_START_HOUR = 8;

export const GRID_END_HOUR = 21;

const GRID_HOURS = GRID_END_HOUR - GRID_START_HOUR;

function parseTime(time: string) {
	const [hours, minutes] = time.split(":").map(Number);

	if (isNaN(hours) || isNaN(minutes)) {
		throw new Error(`Invalid time format: ${time}`);
	}

	return hours + minutes / 60;
}

export function getShiftPosition(startTime: string, endTime: string) {
	const start = parseTime(startTime);
	const end = parseTime(endTime);

	if (start < GRID_START_HOUR || end > GRID_END_HOUR || start >= end) {
		throw new Error(`Invalid time range: ${startTime} - ${endTime}`);
	}

	return gridSpan(start, end);
}

export function getClassBandPosition(startTime: string, endTime: string) {
	const start = Math.max(parseTime(startTime), GRID_START_HOUR);
	const end = Math.min(parseTime(endTime), GRID_END_HOUR);

	return start < end ? gridSpan(start, end) : null;
}

function gridSpan(start: number, end: number) {
	const top = ((start - GRID_START_HOUR) / GRID_HOURS) * 100;
	const height = ((end - start) / GRID_HOURS) * 100;

	return { top: `${top}%`, height: `${height}%` };
}

export function getWeekDates(weekOffset = 0): [Date, Date, Date, Date, Date] {
	const today = new Date();
	const currentDay = today.getDay();
	const daysToThisWeeksMonday = currentDay === 0 ? -6 : 1 - currentDay;

	const monday = new Date(today);
	monday.setDate(today.getDate() + daysToThisWeeksMonday + weekOffset * 7);

	const dates: [Date, Date, Date, Date, Date] = [
		new Date(monday),
		new Date(monday),
		new Date(monday),
		new Date(monday),
		new Date(monday),
	];

	dates[1].setDate(dates[0].getDate() + 1);
	dates[2].setDate(dates[0].getDate() + 2);
	dates[3].setDate(dates[0].getDate() + 3);
	dates[4].setDate(dates[0].getDate() + 4);

	return dates;
}

export function formatDate(date: Date) {
	return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const timeSlots = [
	"08:00",
	"09:00",
	"10:00",
	"11:00",
	"12:00",
	"13:00",
	"14:00",
	"15:00",
	"16:00",
	"17:00",
	"18:00",
	"19:00",
	"20:00",
];

export const daysOfWeek = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
];
