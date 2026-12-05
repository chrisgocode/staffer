import { oneBasedMonthOf, yearOf } from "./dates";

export type Season = "Spring" | "Summer" | "Fall";

export type SemesterKey = { season: Season; year: number };

const SEASONS_BY_WORD = new Map<string, Season>([
	["spring", "Spring"],
	["summer", "Summer"],
	["fall", "Fall"],
]);

const SEMESTER_TEXT = /^(?<season>fall|spring|summer)\b\D*?(?<year>\d{4})\b/i;

const FIRST_MONTH_OF_ACADEMIC_YEAR = 8;

export function semesterKeyFromText(text: string): SemesterKey | null {
	const groups = SEMESTER_TEXT.exec(text)?.groups;
	const season = SEASONS_BY_WORD.get(groups?.season?.toLowerCase() ?? "");
	const year = groups?.year;

	if (season === undefined || year === undefined) return null;

	return { season, year: Number(year) };
}

export function semesterName(key: SemesterKey): string {
	return `${key.season} ${key.year}`;
}

export function academicYearStartingYear(key: SemesterKey): number {
	return key.season === "Spring" ? key.year - 1 : key.year;
}

export function academicYearStartingYearOfDate(isoDate: string): number {
	const year = yearOf(isoDate);

	return oneBasedMonthOf(isoDate) >= FIRST_MONTH_OF_ACADEMIC_YEAR
		? year
		: year - 1;
}
