type SemesterRange = { startDate: string; endDate: string };

type Holiday = { date: string; isSubstitution: boolean };

export function dateInNewYork(date = new Date()) {
	if (!Number.isFinite(date.getTime())) throw new RangeError("Invalid date");

	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date);

	const value = (type: "year" | "month" | "day") =>
		parts.find((part) => part.type === type)?.value;

	const year = value("year");
	const month = value("month");
	const day = value("day");

	if (!year || !month || !day) {
		throw new Error("Date formatter did not return year, month, and day");
	}

	return `${year}-${month}-${day}`;
}

function addDays(date: string, amount: number) {
	const next = new Date(`${date}T00:00:00Z`);
	next.setUTCDate(next.getUTCDate() + amount);

	return next.toISOString().slice(0, 10);
}

const SUNDAY = 0;

const SATURDAY = 6;

function weekdayOf(date: string) {
	return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function firstWeekdayOnOrAfter(date: string) {
	if (weekdayOf(date) === SATURDAY) return addDays(date, 2);

	if (weekdayOf(date) === SUNDAY) return addDays(date, 1);

	return date;
}

function lastWeekdayOnOrBefore(date: string) {
	if (weekdayOf(date) === SATURDAY) return addDays(date, -1);

	if (weekdayOf(date) === SUNDAY) return addDays(date, -2);

	return date;
}

export function initialScheduleDate(today: string, semester?: SemesterRange) {
	if (!semester) return firstWeekdayOnOrAfter(today);

	if (today > semester.endDate) return lastWeekdayOnOrBefore(semester.endDate);

	const firstWeekday = firstWeekdayOnOrAfter(
		today < semester.startDate ? semester.startDate : today,
	);

	return firstWeekday > semester.endDate
		? lastWeekdayOnOrBefore(semester.endDate)
		: firstWeekday;
}

export type CoveredDate = { shiftId: string; date: string; userId: string; userName: string; isCurrentUser: boolean };

export function shiftsForDate<T extends { dayOfWeek: number }>({
	date,
	semester,
	shifts,
	holidays,
	coverage = [],
}: {
	date: string;
	semester?: SemesterRange;
	shifts: T[];
	holidays: Holiday[];
	coverage?: CoveredDate[];
}) {
	if (semester && (date < semester.startDate || date > semester.endDate)) {
		return [];
	}

	const holiday = holidays.find((candidate) => candidate.date === date);

	if (holiday && !holiday.isSubstitution) return [];

	const dayOfWeek = holiday?.isSubstitution
		? 0
		: new Date(`${date}T00:00:00Z`).getUTCDay() - 1;

	return shifts.filter((shift) => shift.dayOfWeek === dayOfWeek).map((shift) => {
		const swap = coverage.find((covered) => covered.date === date && "_id" in shift && covered.shiftId === shift._id);

		return swap ? { ...shift, userId: swap.userId, userName: swap.userName, isCurrentUser: swap.isCurrentUser } : shift;
	});
}
