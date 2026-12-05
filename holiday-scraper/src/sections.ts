import { CarriedMonth, dateCellOf, zeroBasedMonthOfToken } from "./date-cells";
import { type Cell, type TableRows, tablesOf } from "./page";
import {
	type SemesterKey,
	semesterKeyFromText,
	semesterName,
} from "./semesters";

export type CalendarEvent = { dates: string[]; description: string };

export type Section = {
	key: SemesterKey;
	events: CalendarEvent[];
	drift: string[];
};

type CellKind = "empty" | "month" | "date" | "text";

const EXPECTED_ROW_LAYOUTS = new Set(["month,date,text", "date,text", "month"]);

export function sectionsOf(html: string): Section[] {
	return tablesOf(html).flatMap(sectionsOfTable);
}

function sectionsOfTable(rows: TableRows): Section[] {
	const readers: SectionReader[] = [];

	for (const cells of rows) {
		const header = semesterHeaderOf(cells);

		if (header === null) readers.at(-1)?.read(cells);
		else readers.push(new SectionReader(header.key, header.cell));
	}

	return readers.map((reader) => reader.section);
}

function semesterHeaderOf(
	cells: Cell[],
): { key: SemesterKey; cell: Cell } | null {
	const [cell] = cells;

	if (cells.length !== 1 || cell === undefined) return null;
	const key = semesterKeyFromText(cell.text);

	return key === null ? null : { key, cell };
}

function kindOf(text: string): CellKind {
	if (text === "") return "empty";

	if (zeroBasedMonthOfToken(text) !== null) return "month";

	if (dateCellOf(text) !== null) return "date";

	return "text";
}

class SectionReader {
	readonly section: Section;
	private readonly month: CarriedMonth;

	constructor(key: SemesterKey, header: Cell) {
		this.section = { key, events: [], drift: [] };
		this.month = new CarriedMonth(key.year);

		if (!header.isThreeColumnHeader) {
			this.flag("semester header isn't a three-column header row");
		}
	}

	read(cells: Cell[]): void {
		const texts = cells.map((cell) => cell.text);
		const kinds = texts.map(kindOf);

		const rowFlag = (problem: string) =>
			this.flag(`row "${texts.join(" | ")}" ${problem}`);

		if (!EXPECTED_ROW_LAYOUTS.has(kinds.join(","))) {
			rowFlag("isn't a month / day / description row");
		}

		const monthText = texts[kinds.indexOf("month")];
		const dateText = texts[kinds.indexOf("date")];
		const description = texts[kinds.lastIndexOf("text")];

		if (monthText !== undefined) this.carryMonthToken(monthText);

		if (dateText === undefined || description === undefined) return;
		this.readEvent(dateText, description, rowFlag);
	}

	private carryMonthToken(text: string): void {
		const month = zeroBasedMonthOfToken(text);

		if (month !== null) this.month.carry(month);
	}

	private readEvent(
		dateText: string,
		description: string,
		rowFlag: (problem: string) => void,
	): void {
		const cell = dateCellOf(dateText);

		if (cell === null) return;

		if (cell.startMonth !== null) {
			rowFlag("has its month inside the date cell");
			this.month.carry(cell.startMonth);
		}

		if (!this.month.isKnown()) {
			rowFlag("has no month token before it");

			return;
		}

		const dates = this.month.datesOf(cell);

		if (dates === null) {
			rowFlag("has a date that doesn't exist");

			return;
		}

		this.section.events.push({ dates, description });
	}

	private flag(problem: string): void {
		this.section.drift.push(`${semesterName(this.section.key)}: ${problem}`);
	}
}
