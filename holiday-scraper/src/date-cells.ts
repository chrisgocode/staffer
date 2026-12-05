import { datesFromTo, isoDateIfExists } from "./dates";

export type DateCell = {
	startMonth: number | null;
	startDay: number;
	endMonth: number | null;
	endDay: number | null;
};

const MONTH_ABBREVIATIONS = [
	"jan",
	"feb",
	"mar",
	"apr",
	"may",
	"jun",
	"jul",
	"aug",
	"sep",
	"oct",
	"nov",
	"dec",
];

const MONTH_WORD =
	"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";

const MONTH_TOKEN = new RegExp(`^${MONTH_WORD}$`, "i");
const DASH = "\\s*[-\u2013\u2014]\\s*";

const DAY_OR_DAY_RANGE = new RegExp(
	`^(?:(?<startMonth>${MONTH_WORD})\\s+)?(?<startDay>\\d{1,2})(?:${DASH}(?:(?<endMonth>${MONTH_WORD})\\s+)?(?<endDay>\\d{1,2}))?\\**$`,
	"i",
);

export function zeroBasedMonthOfToken(text: string): number | null {
	if (!MONTH_TOKEN.test(text)) return null;

	return MONTH_ABBREVIATIONS.indexOf(text.slice(0, 3).toLowerCase());
}

export function dateCellOf(text: string): DateCell | null {
	const groups = DAY_OR_DAY_RANGE.exec(text)?.groups;

	if (groups?.startDay === undefined) return null;

	return {
		startMonth: monthOrNull(groups.startMonth),
		startDay: Number(groups.startDay),
		endMonth: monthOrNull(groups.endMonth),
		endDay: groups.endDay === undefined ? null : Number(groups.endDay),
	};
}

function monthOrNull(word: string | undefined): number | null {
	return word === undefined ? null : zeroBasedMonthOfToken(word);
}

export class CarriedMonth {
	private month: number | null = null;
	private latestMonth = -1;
	private year: number;

	constructor(semesterYear: number) {
		this.year = semesterYear;
	}

	carry(month: number): void {
		this.month = month;
	}

	isKnown(): boolean {
		return this.month !== null;
	}

	datesOf(cell: DateCell): string[] | null {
		if (this.month === null) return null;
		const startMonth = this.month;
		this.moveToNextYearWhenMonthsWrap(startMonth);
		const startYear = this.year;
		const endMonth = endMonthOf(cell, startMonth);
		const endYear = endMonth < startMonth ? startYear + 1 : startYear;

		if (cell.endMonth !== null) this.carryInto(endMonth, endYear);

		const start = isoDateIfExists(startYear, startMonth, cell.startDay);

		const end = isoDateIfExists(
			endYear,
			endMonth,
			cell.endDay ?? cell.startDay,
		);

		if (start === null || end === null || end < start) return null;

		return datesFromTo(start, end);
	}

	private moveToNextYearWhenMonthsWrap(month: number): void {
		if (month < this.latestMonth) this.year += 1;
		this.latestMonth = month;
	}

	private carryInto(month: number, year: number): void {
		this.month = month;
		this.latestMonth = month;
		this.year = year;
	}
}

function endMonthOf(cell: DateCell, startMonth: number): number {
	if (cell.endMonth !== null) return cell.endMonth;

	const wrapsIntoNextMonth =
		cell.endDay !== null && cell.endDay < cell.startDay;

	return wrapsIntoNextMonth ? (startMonth + 1) % 12 : startMonth;
}
