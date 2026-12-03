/**
 * Reads BU's official academic calendar (the registrar's WordPress page 1370)
 * into the holidays and semesters staffer stores, checks the result before it's
 * uploaded, and reports where the page no longer looks the way this parser
 * expects.
 *
 * Rows are read by meaning, not by cell position: a row is a month token
 * (carried forward when a row omits it), a day or day range, and a
 * description. That keeps small layout changes from silently breaking the
 * parse; when the layout does change, `drift` says how.
 */

export type Season = "Spring" | "Summer" | "Fall";

export type SemesterDates = {
	/** e.g. "Fall 2026" */
	semester: string;
	/** ISO date of the first day of classes, or null if the page has none. */
	startDate: string | null;
	/** ISO date of the last day of classes, or null if the page has none. */
	endDate: string | null;
};

export type Holiday = {
	date: string;
	name: string;
	semester: string;
	isMonday: boolean;
	isSubstitution: boolean;
};

export type CheckName =
	| "semester-bounds"
	| "next-fall-and-spring"
	| "holidays-inside-semesters"
	| "holidays-per-year";

export type CheckResult = {
	name: CheckName;
	ok: boolean;
	/** Why the check failed, one line per problem. Empty when it passes. */
	problems: string[];
};

export type CalendarReport = {
	semesters: SemesterDates[];
	holidays: Holiday[];
	checks: CheckResult[];
	/** Ways the page's structure differs from what's expected. Empty when it matches. */
	drift: string[];
};

/** Holidays may fall this many days before classes begin (MLK Day, Labor Day). */
const HOLIDAY_GRACE_DAYS = 7;
/** An academic year with fewer distinct holidays than this was misread. */
const MIN_HOLIDAYS_PER_YEAR = 3;
const SUBSTITUTION_NAME = "Monday Schedule (Substituted)";

/**
 * Reads BU's registrar WordPress page JSON. `today` (ISO date) decides which
 * academic years are current: earlier years on the page are ignored.
 */
export function readCalendar(page: unknown, today: string): CalendarReport {
	const html = renderedContent(page);
	const currentYear = academicYearOfDate(today);
	const sections = readSections(html).filter(
		(s) => academicYear(s.season, s.year) >= currentYear,
	);

	const drift = sections.flatMap((s) => s.drift);
	const semesters: SemesterDates[] = [];
	const holidays: Holiday[] = [];
	for (const section of sections) {
		const name = `${section.season} ${section.year}`;
		const begins = section.events.filter((e) => /classes begin/i.test(e.text));
		const lastDays = section.events.filter((e) =>
			/last day of classes/i.test(e.text),
		);
		semesters.push({
			semester: name,
			startDate: begins[0]?.dates[0] ?? null,
			endDate: lastDays.at(-1)?.dates.at(-1) ?? null,
		});
		for (const event of section.events) {
			holidays.push(...classify(event, name));
		}
	}

	return {
		semesters,
		holidays,
		checks: runChecks(semesters, holidays, today),
		drift,
	};
}

// ---------------------------------------------------------------------------
// Page → rows

function renderedContent(page: unknown): string {
	const rendered = (page as { content?: { rendered?: unknown } } | null)
		?.content?.rendered;
	if (typeof rendered !== "string") {
		throw new Error("BU calendar page has no content.rendered string");
	}
	return rendered;
}

type Cell = { tag: "td" | "th"; attrs: string; text: string };

/** Each table's rows, as cell lists. Tolerates unclosed `<tr>`s and `<td>`s. */
function readTables(html: string): Cell[][][] {
	const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
	const tables = withoutComments.match(/<table\b[\s\S]*?<\/table>/gi) ?? [];
	return tables.map((table) =>
		table
			.split(/<tr\b[^>]*>/i)
			.slice(1)
			.map((row) =>
				[
					...row.matchAll(
						/<(td|th)\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|<\/tr>|<\/table>|$)/gi,
					),
				].map((m) => ({
					tag: m[1]!.toLowerCase() as "td" | "th",
					attrs: m[2]!,
					text: textOf(m[3]!),
				})),
			)
			.filter((cells) => cells.length > 0),
	);
}

function textOf(fragment: string): string {
	return decodeEntities(fragment.replace(/<[^>]*>/g, " "))
		.replace(/\s+/g, " ")
		.trim();
}

const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	rsquo: "’",
	lsquo: "‘",
};

function decodeEntities(s: string): string {
	return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
		if (body[0] === "#") {
			const code =
				body[1] === "x" || body[1] === "X"
					? Number.parseInt(body.slice(2), 16)
					: Number.parseInt(body.slice(1), 10);
			return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
		}
		return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
	});
}

// ---------------------------------------------------------------------------
// Rows → semester sections, read by meaning

type CalendarEvent = { dates: string[]; text: string };

type Section = {
	season: Season;
	year: number;
	events: CalendarEvent[];
	drift: string[];
};

const MONTHS = [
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
const DASH = "\\s*[-–—]\\s*";
const DATE_CELL = new RegExp(
	`^(?:(${MONTH_WORD})\\s+)?(\\d{1,2})(?:${DASH}(?:(${MONTH_WORD})\\s+)?(\\d{1,2}))?\\**$`,
	"i",
);
const SEMESTER_HEADER = /^(fall|spring|summer)\b\D*?(\d{4})\b/i;

/** 0-based month index of a month word like "SEP", "Sept." or "September". */
function monthIndex(word: string): number {
	return MONTHS.indexOf(word.slice(0, 3).toLowerCase());
}

function readSections(html: string): Section[] {
	const sections: Section[] = [];
	for (const rows of readTables(html)) {
		let section: Section | null = null;
		let month: number | null = null; // carried forward between rows
		let lastMonth = -1;
		let year = 0;

		for (const cells of rows) {
			const header = semesterHeader(cells);
			if (header) {
				section = { ...header, events: [], drift: [] };
				sections.push(section);
				month = null;
				lastMonth = -1;
				year = header.year;
				const [cell] = cells;
				if (cell?.tag !== "th" || !/colspan\s*=\s*["']?3\b/i.test(cell.attrs)) {
					section.drift.push(
						`${header.season} ${header.year}: semester header isn't a three-column header row`,
					);
				}
				continue;
			}
			if (!section) continue; // rows before any semester header

			const label = `${section.season} ${section.year}`;
			const texts = cells.map((c) => c.text);
			const shape = texts.map((t) =>
				t === ""
					? "empty"
					: MONTH_TOKEN.test(t)
						? "month"
						: DATE_CELL.test(t)
							? "date"
							: "text",
			);
			const shapeKey = shape.join(",");
			const rowLabel = `${label}: row "${texts.join(" | ")}"`;

			if (
				shapeKey !== "month,date,text" &&
				shapeKey !== "date,text" &&
				shapeKey !== "month"
			) {
				section.drift.push(`${rowLabel} isn't a month / day / description row`);
			}

			const monthCell = texts[shape.indexOf("month")];
			if (monthCell !== undefined) month = monthIndex(monthCell);

			const dateAt = shape.indexOf("date");
			const textAt = shape.lastIndexOf("text");
			if (dateAt === -1 || textAt === -1) continue;

			const m = DATE_CELL.exec(texts[dateAt]!)!;
			const [, startMonthWord, startDay, endMonthWord, endDay] = m;
			if (startMonthWord) {
				section.drift.push(`${rowLabel} has its month inside the date cell`);
				month = monthIndex(startMonthWord);
			}
			if (month === null) {
				section.drift.push(`${rowLabel} has no month token before it`);
				continue;
			}
			if (month < lastMonth) year += 1; // e.g. DEC → JAN in a Fall section
			lastMonth = month;

			// A range ends in its own month word, or in the next month when the
			// end day is smaller ("29-2"), possibly in the next year.
			let endMonth = month;
			if (endMonthWord) endMonth = monthIndex(endMonthWord);
			else if (endDay !== undefined && Number(endDay) < Number(startDay)) {
				endMonth = (month + 1) % 12;
			}
			const endYear = endMonth < month ? year + 1 : year;
			const start = isoDate(year, month, Number(startDay));
			const end = isoDate(endYear, endMonth, Number(endDay ?? startDay));
			if (endMonthWord) {
				// An explicit end month is a month token: later rows carry it.
				month = lastMonth = endMonth;
				year = endYear;
			}
			if (!start || !end || end < start) {
				section.drift.push(`${rowLabel} has a date that doesn't exist`);
				continue;
			}
			section.events.push({
				dates: datesBetween(start, end),
				text: texts[textAt]!,
			});
		}
	}
	return sections;
}

function semesterHeader(
	cells: Cell[],
): { season: Season; year: number } | null {
	if (cells.length !== 1) return null;
	const m = SEMESTER_HEADER.exec(cells[0]!.text);
	if (!m) return null;
	const season = (m[1]![0]!.toUpperCase() +
		m[1]!.slice(1).toLowerCase()) as Season;
	return { season, year: Number(m[2]) };
}

// ---------------------------------------------------------------------------
// Events → holidays, by keyword

function classify(event: CalendarEvent, semester: string): Holiday[] {
	const text = event.text;
	const holidays = (
		name: string,
		flags: { isSubstitution: boolean; mayBeMonday: boolean },
	): Holiday[] =>
		event.dates.map((date) => ({
			date,
			name,
			semester,
			isMonday: flags.mayBeMonday && weekday(date) === 1,
			isSubstitution: flags.isSubstitution,
		}));

	if (/substitut/i.test(text) && /monday/i.test(text)) {
		return holidays(SUBSTITUTION_NAME, {
			isSubstitution: true,
			mayBeMonday: false,
		});
	}
	// Recess days are never flagged as Mondays, as the Python parser did.
	if (/\brecess\b/i.test(text)) {
		return holidays(text, { isSubstitution: false, mayBeMonday: false });
	}
	if (/\bholiday\b|classes suspended/i.test(text)) {
		return holidays(text.split(",")[0]!.trim(), {
			isSubstitution: false,
			mayBeMonday: true,
		});
	}
	return [];
}

// ---------------------------------------------------------------------------
// Checks before uploading

function runChecks(
	semesters: SemesterDates[],
	holidays: Holiday[],
	today: string,
): CheckResult[] {
	return [
		check("semester-bounds", semesterBoundsProblems(semesters)),
		check("next-fall-and-spring", nextFallAndSpringProblems(semesters, today)),
		check(
			"holidays-inside-semesters",
			holidaysInsideProblems(semesters, holidays),
		),
		check("holidays-per-year", holidaysPerYearProblems(semesters, holidays)),
	];
}

function check(name: CheckName, problems: string[]): CheckResult {
	return { name, ok: problems.length === 0, problems };
}

function semesterBoundsProblems(semesters: SemesterDates[]): string[] {
	return semesters.flatMap((s) => {
		if (!s.startDate) return [`${s.semester} has no first day of classes`];
		if (!s.endDate) return [`${s.semester} has no last day of classes`];
		if (s.endDate <= s.startDate) {
			return [
				`${s.semester} ends (${s.endDate}) before it starts (${s.startDate})`,
			];
		}
		return [];
	});
}

/**
 * The next Fall is the first one that hasn't reached September; the next
 * Spring is the first one that hasn't reached mid-January.
 */
function nextFallAndSpringProblems(
	semesters: SemesterDates[],
	today: string,
): string[] {
	const year = Number(today.slice(0, 4));
	const nextFall = `Fall ${today < `${year}-09-01` ? year : year + 1}`;
	const nextSpring = `Spring ${today < `${year}-01-15` ? year : year + 1}`;
	const names = new Set(semesters.map((s) => s.semester));
	return [nextFall, nextSpring]
		.filter((name) => !names.has(name))
		.map((name) => `${name} is missing`);
}

function holidaysInsideProblems(
	semesters: SemesterDates[],
	holidays: Holiday[],
): string[] {
	const bySemester = new Map(semesters.map((s) => [s.semester, s]));
	return holidays.flatMap((h) => {
		const s = bySemester.get(h.semester);
		if (!s?.startDate || !s.endDate) {
			return [`${h.name} on ${h.date} is in ${h.semester}, which has no dates`];
		}
		const earliest = addDays(s.startDate, -HOLIDAY_GRACE_DAYS);
		if (h.date < earliest || h.date > s.endDate) {
			return [
				`${h.name} on ${h.date} is outside ${h.semester} (${s.startDate} to ${s.endDate})`,
			];
		}
		return [];
	});
}

function holidaysPerYearProblems(
	semesters: SemesterDates[],
	holidays: Holiday[],
): string[] {
	const names = new Map<number, Set<string>>();
	for (const s of semesters)
		names.set(academicYearOfSemester(s.semester), new Set());
	for (const h of holidays) {
		if (h.isSubstitution) continue;
		names.get(academicYearOfSemester(h.semester))?.add(h.name);
	}
	return [...names]
		.filter(([, set]) => set.size < MIN_HOLIDAYS_PER_YEAR)
		.map(
			([year, set]) =>
				`${year}-${year + 1} has ${set.size} holiday(s); expected at least ${MIN_HOLIDAYS_PER_YEAR}`,
		);
}

// ---------------------------------------------------------------------------
// Dates

/**
 * BU's academic year Y–(Y+1) is Summer Y, Fall Y and Spring Y+1 (the page
 * groups them that way). Returns Y.
 */
function academicYear(season: Season, year: number): number {
	return season === "Spring" ? year - 1 : year;
}

function academicYearOfSemester(semester: string): number {
	const [season, year] = semester.split(" ") as [Season, string];
	return academicYear(season, Number(year));
}

/** The academic year a date falls in, switching over in August. */
function academicYearOfDate(iso: string): number {
	const year = Number(iso.slice(0, 4));
	return Number(iso.slice(5, 7)) >= 8 ? year : year - 1;
}

/** ISO date, or null when the day doesn't exist in that month. */
function isoDate(year: number, month: number, day: number): string | null {
	const d = new Date(Date.UTC(year, month, day));
	if (d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
	return d.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

function datesBetween(start: string, end: string): string[] {
	const dates: string[] = [];
	for (let d = start; d <= end; d = addDays(d, 1)) dates.push(d);
	return dates;
}

/** 0 = Sunday … 6 = Saturday. */
function weekday(iso: string): number {
	return new Date(`${iso}T00:00:00Z`).getUTCDay();
}
