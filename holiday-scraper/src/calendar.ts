import { type CheckResult, type SemesterReading, runChecks } from "./checks";
import { type Holiday, holidaysOf } from "./holidays";
import type { CalendarPage } from "./page";
import { type CalendarEvent, type Section, sectionsOf } from "./sections";
import {
	academicYearStartingYear,
	academicYearStartingYearOfDate,
	semesterName,
} from "./semesters";

export type { CheckName, CheckResult } from "./checks";

export type { Holiday } from "./holidays";

export type SemesterDates = {
	semester: string;
	startDate: string | null;
	endDate: string | null;
};

export type CalendarReport = {
	semesters: SemesterDates[];
	holidays: Holiday[];
	checks: CheckResult[];
	drift: string[];
};

export function readCalendar(page: CalendarPage, today: string): CalendarReport {
	const currentAcademicYear = academicYearStartingYearOfDate(today);

	const sections = sectionsOf(page.content.rendered).filter(
		(section) => academicYearStartingYear(section.key) >= currentAcademicYear,
	);

	const readings = sections.map(readingOf);

	return {
		semesters: readings.map(({ name, startDate, endDate }) => ({
			semester: name,
			startDate,
			endDate,
		})),
		holidays: readings.flatMap((reading) => reading.holidays),
		checks: runChecks(readings, today),
		drift: sections.flatMap((section) => section.drift),
	};
}

function readingOf(section: Section): SemesterReading {
	const name = semesterName(section.key);

	return {
		key: section.key,
		name,
		startDate: firstDayOfClasses(section.events),
		endDate: lastDayOfClasses(section.events),
		holidays: section.events.flatMap((event) => holidaysOf(event, name)),
	};
}

function firstDayOfClasses(events: CalendarEvent[]): string | null {
	const begins = events.find((e) => /classes begin/i.test(e.description));

	return begins?.dates[0] ?? null;
}

function lastDayOfClasses(events: CalendarEvent[]): string | null {
	const lastDay = events.findLast((e) =>
		/last day of classes/i.test(e.description),
	);

	return lastDay?.dates.at(-1) ?? null;
}
