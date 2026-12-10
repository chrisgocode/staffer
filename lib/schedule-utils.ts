export const GRID_START_HOUR = 8;

export const GRID_END_HOUR = 21;

const GRID_HOURS = GRID_END_HOUR - GRID_START_HOUR;

const LATEST_SHIFT_START_HOUR = GRID_END_HOUR - 1;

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

	const duration = end - start;

	const top = ((start - GRID_START_HOUR) / GRID_HOURS) * 100;
	const height = (duration / GRID_HOURS) * 100;

	return { top: `${top}%`, height: `${height}%` };
}

export function snapToQuarterHour(time: string): string {
	const [hours, minutes] = time.split(":").map(Number);
	const roundedMinutes = Math.round(minutes / 15) * 15;

	if (roundedMinutes === 60) {
		const nextHour = (hours + 1) % 24;

		return `${nextHour.toString().padStart(2, "0")}:00`;
	}

	return `${hours.toString().padStart(2, "0")}:${roundedMinutes.toString().padStart(2, "0")}`;
}

function formatHour(hour: number) {
	const h = Math.floor(hour);
	const m = Math.round((hour - h) * 60);

	return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function positionToTime(topPercent: number, heightPercent: number) {
	const startHour = GRID_START_HOUR + (topPercent / 100) * GRID_HOURS;
	const endHour = startHour + (heightPercent / 100) * GRID_HOURS;

	return {
		startTime: snapToQuarterHour(
			formatHour(
				Math.max(GRID_START_HOUR, Math.min(LATEST_SHIFT_START_HOUR, startHour)),
			),
		),
		endTime: snapToQuarterHour(
			formatHour(Math.max(GRID_START_HOUR, Math.min(GRID_END_HOUR, endHour))),
		),
	};
}

export function calculateSnappedTime(percentY: number, duration?: number) {
	const hourOffset = (percentY / 100) * GRID_HOURS;
	const totalMinutes = (GRID_START_HOUR + hourOffset) * 60;
	const snappedMinutes = Math.round(totalMinutes / 15) * 15;

	const minMinutes = GRID_START_HOUR * 60;
	const maxMinutes = GRID_END_HOUR * 60;

	const clampedSnappedMinutes = Math.max(
		minMinutes,
		Math.min(snappedMinutes, maxMinutes),
	);

	const startHour = Math.floor(clampedSnappedMinutes / 60);
	const startMin = clampedSnappedMinutes % 60;
	const startTime = `${startHour.toString().padStart(2, "0")}:${startMin.toString().padStart(2, "0")}`;

	if (duration !== undefined && duration !== 0) {
		const endMinutes = Math.min(clampedSnappedMinutes + duration, maxMinutes);
		const endHour = Math.floor(endMinutes / 60);
		const endMin = endMinutes % 60;
		const endTime = `${endHour.toString().padStart(2, "0")}:${endMin.toString().padStart(2, "0")}`;

		return { startTime, endTime };
	}

	return { startTime, endTime: startTime };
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
