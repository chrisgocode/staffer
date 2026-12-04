import { addDays, yearOf } from "./dates";
import type { Holiday } from "./holidays";
import {
	type SemesterKey,
	academicYearStartingYear,
	semesterName,
} from "./semesters";

export type SemesterReading = {
	key: SemesterKey;
	name: string;
	startDate: string | null;
	endDate: string | null;
	holidays: Holiday[];
};

export type CheckName =
	| "semester-bounds"
	| "next-fall-and-spring"
	| "holidays-inside-semesters"
	| "holidays-per-year";

export type CheckResult = { name: CheckName; ok: boolean; problems: string[] };

const DAYS_A_HOLIDAY_MAY_PRECEDE_CLASSES = 7;
const MIN_DISTINCT_HOLIDAYS_PER_ACADEMIC_YEAR = 3;
const FALL_HAS_STARTED_BY = "09-01";
const SPRING_HAS_STARTED_BY = "01-15";

export function runChecks(
	readings: SemesterReading[],
	today: string,
): CheckResult[] {
	return [
		result("semester-bounds", readings.flatMap(boundsProblems)),
		result("next-fall-and-spring", missingUpcomingSemesters(readings, today)),
		result(
			"holidays-inside-semesters",
			readings.flatMap(holidaysOutsideSemester),
		),
		result("holidays-per-year", academicYearsWithFewHolidays(readings)),
	];
}

function result(name: CheckName, problems: string[]): CheckResult {
	return { name, ok: problems.length === 0, problems };
}

function boundsProblems(reading: SemesterReading): string[] {
	const { name, startDate, endDate } = reading;
	if (startDate === null) return [`${name} has no first day of classes`];
	if (endDate === null) return [`${name} has no last day of classes`];
	if (endDate <= startDate) {
		return [`${name} ends (${endDate}) before it starts (${startDate})`];
	}
	return [];
}

function missingUpcomingSemesters(
	readings: SemesterReading[],
	today: string,
): string[] {
	const names = new Set(readings.map((reading) => reading.name));
	return [
		upcomingSemesterName("Fall", FALL_HAS_STARTED_BY, today),
		upcomingSemesterName("Spring", SPRING_HAS_STARTED_BY, today),
	]
		.filter((name) => !names.has(name))
		.map((name) => `${name} is missing`);
}

function upcomingSemesterName(
	season: "Fall" | "Spring",
	hasStartedBy: string,
	today: string,
): string {
	const year = yearOf(today);
	const hasStartedThisYear = today >= `${year}-${hasStartedBy}`;
	return semesterName({ season, year: hasStartedThisYear ? year + 1 : year });
}

function holidaysOutsideSemester(reading: SemesterReading): string[] {
	const { name, startDate, endDate, holidays } = reading;
	if (startDate === null || endDate === null) {
		return holidays.map(
			(h) => `${h.name} on ${h.date} is in ${name}, which has no dates`,
		);
	}
	const earliest = addDays(startDate, -DAYS_A_HOLIDAY_MAY_PRECEDE_CLASSES);
	return holidays
		.filter((h) => h.date < earliest || h.date > endDate)
		.map(
			(h) =>
				`${h.name} on ${h.date} is outside ${name} (${startDate} to ${endDate})`,
		);
}

function academicYearsWithFewHolidays(readings: SemesterReading[]): string[] {
	const holidayNamesByYear = new Map<number, Set<string>>();
	for (const reading of readings) {
		const year = academicYearStartingYear(reading.key);
		const names = holidayNamesByYear.get(year) ?? new Set<string>();
		for (const holiday of reading.holidays) {
			if (!holiday.isSubstitution) names.add(holiday.name);
		}
		holidayNamesByYear.set(year, names);
	}
	return [...holidayNamesByYear]
		.filter(([, names]) => names.size < MIN_DISTINCT_HOLIDAYS_PER_ACADEMIC_YEAR)
		.map(
			([year, names]) =>
				`${year}-${year + 1} has ${names.size} holiday(s); expected at least ${MIN_DISTINCT_HOLIDAYS_PER_ACADEMIC_YEAR}`,
		);
}
