import { describe, expect, test } from "bun:test";
import { readCalendar } from "../src/calendar";
import page from "./fixtures/bu-registrar-2026-12-03.json";
import drifted from "./fixtures/drifted-two-column.json";

const TODAY = "2026-12-03";
const current = readCalendar(page, TODAY);
const content = page.content.rendered;

function withContent(rendered: string) {
	return { content: { rendered } };
}

function pageWithOneSemester(header: string, rows: string) {
	return withContent(
		`<table><tr><th colspan="3">${header}</th></tr>${rows}</table>`,
	);
}

function readOneSemester(header: string, rows: string) {
	return readCalendar(pageWithOneSemester(header, rows), TODAY);
}

function row(...cells: string[]): string {
	return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
}

function withWeekdayColumnBeforeEveryDay(rendered: string): string {
	return rendered.replaceAll(
		'<td style="text-align:center;">',
		'<td>Wk</td><td style="text-align:center;">',
	);
}

function swapFirst(rendered: string, a: string, b: string): string {
	return rendered.replace(a, "\0").replace(b, a).replace("\0", b);
}

function failingChecks(report: ReturnType<typeof readCalendar>) {
	return report.checks.filter((check) => !check.ok);
}

describe("today's split month/day layout", () => {
	const report = current;

	test("finds every current semester's first and last day of classes", () => {
		expect(report.semesters).toEqual([
			{
				semester: "Summer 2027",
				startDate: "2027-05-18",
				endDate: "2027-08-06",
			},
			{ semester: "Fall 2027", startDate: "2027-09-02", endDate: "2027-12-09" },
			{
				semester: "Spring 2028",
				startDate: "2028-01-20",
				endDate: "2028-05-03",
			},
			{
				semester: "Summer 2026",
				startDate: "2026-05-19",
				endDate: "2026-08-07",
			},
			{ semester: "Fall 2026", startDate: "2026-09-02", endDate: "2026-12-10" },
			{
				semester: "Spring 2027",
				startDate: "2027-01-19",
				endDate: "2027-04-29",
			},
		]);
	});

	test("reads holidays, recess ranges and Monday substitutions", () => {
		expect(report.holidays.filter((h) => h.semester === "Fall 2026")).toEqual([
			{
				date: "2026-09-07",
				name: "Labor Day Holiday",
				semester: "Fall 2026",
				isMonday: true,
				isSubstitution: false,
			},
			{
				date: "2026-10-12",
				name: "Indigenous People’s Day Holiday",
				semester: "Fall 2026",
				isMonday: true,
				isSubstitution: false,
			},
			{
				date: "2026-10-13",
				name: "Monday Schedule (Substituted)",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: true,
			},
			{
				date: "2026-11-25",
				name: "Thanksgiving Recess",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: false,
			},
			{
				date: "2026-11-26",
				name: "Thanksgiving Recess",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: false,
			},
			{
				date: "2026-11-27",
				name: "Thanksgiving Recess",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: false,
			},
			{
				date: "2026-11-28",
				name: "Thanksgiving Recess",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: false,
			},
			{
				date: "2026-11-29",
				name: "Thanksgiving Recess",
				semester: "Fall 2026",
				isMonday: false,
				isSubstitution: false,
			},
		]);
	});

	test("carries the year over into January holidays of a Spring semester", () => {
		expect(
			report.holidays
				.filter((h) => h.semester === "Spring 2028")
				.map((h) => [h.date, h.name]),
		).toEqual([
			["2028-01-17", "MLK Jr. Day Holiday"],
			["2028-02-21", "Presidents’ Day Holiday"],
			["2028-02-22", "Monday Schedule (Substituted)"],
			["2028-03-04", "Spring Recess"],
			["2028-03-05", "Spring Recess"],
			["2028-03-06", "Spring Recess"],
			["2028-03-07", "Spring Recess"],
			["2028-03-08", "Spring Recess"],
			["2028-03-09", "Spring Recess"],
			["2028-03-10", "Spring Recess"],
			["2028-03-11", "Spring Recess"],
			["2028-03-12", "Spring Recess"],
			["2028-04-17", "Patriots’ Day Holiday"],
			["2028-04-19", "Monday Schedule (Substituted)"],
		]);
	});

	test("passes every check and matches the expected layout", () => {
		expect(report.checks).toEqual([
			{ name: "semester-bounds", ok: true, problems: [] },
			{ name: "next-fall-and-spring", ok: true, problems: [] },
			{ name: "holidays-inside-semesters", ok: true, problems: [] },
			{ name: "holidays-per-year", ok: true, problems: [] },
		]);
		expect(report.drift).toEqual([]);
	});
});

describe("today's data in BU's older two-column layout", () => {
	const report = readCalendar(drifted, TODAY);

	test("still reads the same semesters and holidays, and passes every check", () => {
		expect(report.semesters).toEqual(current.semesters);
		expect(report.holidays).toEqual(current.holidays);
		expect(report.checks.every((c) => c.ok)).toBe(true);
	});

	test("flags the layout change", () => {
		expect(report.drift).toContain(
			"Fall 2026: semester header isn't a three-column header row",
		);
		expect(report.drift).toContain(
			'Fall 2026: row "September 2 | Classes Begin; First Seven-Week Session Begins" has its month inside the date cell',
		);
	});
});

describe("a page with a weekday column before every day", () => {
	const report = readCalendar(
		withContent(withWeekdayColumnBeforeEveryDay(content)),
		TODAY,
	);

	test("still reads the page, but flags rows that aren't month / day / description", () => {
		expect(report.semesters).toEqual(current.semesters);
		expect(report.checks.every((c) => c.ok)).toBe(true);
		expect(report.drift).toContain(
			'Fall 2026: row "Wk | 7 | Labor Day Holiday, Classes Suspended" isn\'t a month / day / description row',
		);
	});
});

describe("rows read by meaning", () => {
	test("a range into January moves later rows into the next year", () => {
		const report = readOneSemester(
			"Fall 2027",
			row("SEP", "2", "Classes Begin") +
				row("DEC", "9", "Last Day of Classes") +
				row("23 - Jan 2", "Winter Recess") +
				row("14", "Winter Holiday, Classes Suspended"),
		);

		expect(report.holidays.map((h) => h.date)).toEqual([
			"2027-12-23",
			"2027-12-24",
			"2027-12-25",
			"2027-12-26",
			"2027-12-27",
			"2027-12-28",
			"2027-12-29",
			"2027-12-30",
			"2027-12-31",
			"2028-01-01",
			"2028-01-02",
			"2028-01-14",
		]);
	});

	test("a day range that wraps into the next month", () => {
		const report = readOneSemester(
			"Fall 2027",
			row("NOV", "29-2", "Thanksgiving Recess"),
		);

		expect(report.holidays.map((h) => h.date)).toEqual([
			"2027-11-29",
			"2027-11-30",
			"2027-12-01",
			"2027-12-02",
		]);
	});

	test("a semester header with more text after the year", () => {
		const report = readOneSemester(
			"Summer 2027 (12-week session)",
			row("MAY", "18", "Classes Begin") +
				row("AUG", "6", "Last Day of Classes"),
		);

		expect(report.semesters).toEqual([
			{
				semester: "Summer 2027",
				startDate: "2027-05-18",
				endDate: "2027-08-06",
			},
		]);
	});

	test("an empty trailing cell isn't taken as the description", () => {
		const report = readOneSemester(
			"Fall 2027",
			row("SEP", "2", "Classes Begin", ""),
		);

		expect(report.semesters[0]?.startDate).toBe("2027-09-02");
		expect(report.drift).toEqual([
			`Fall 2027: row "SEP | 2 | Classes Begin | " isn't a month / day / description row`,
		]);
	});
});

describe("a page that fails a check", () => {
	test("semester-bounds: a semester with no last day of classes", () => {
		const report = readCalendar(
			withContent(
				content.replace(
					"Last Day of Classes; Second Seven-Week Session Ends",
					"Second Seven-Week Session Ends",
				),
			),
			TODAY,
		);

		expect(failingChecks(report)).toEqual([
			{
				name: "semester-bounds",
				ok: false,
				problems: ["Fall 2027 has no last day of classes"],
			},
			{
				name: "holidays-inside-semesters",
				ok: false,
				problems: [
					"Labor Day Holiday on 2027-09-06 is in Fall 2027, which has no dates",
					"Indigenous People’s Day Holiday on 2027-10-11 is in Fall 2027, which has no dates",
					"Monday Schedule (Substituted) on 2027-10-12 is in Fall 2027, which has no dates",
					...[24, 25, 26, 27, 28].map(
						(d) =>
							`Thanksgiving Recess on 2027-11-${d} is in Fall 2027, which has no dates`,
					),
				],
			},
		]);
	});

	test("semester-bounds: Summer 2027's first and last day labels swapped", () => {
		const report = readCalendar(
			withContent(
				swapFirst(
					content,
					"Classes Begin; first six-week session begins",
					"Last Day of Classes: second six-week session ends",
				),
			),
			TODAY,
		);

		expect(failingChecks(report).map((c) => [c.name, c.problems[0]])).toEqual([
			[
				"semester-bounds",
				"Summer 2027 ends (2027-05-18) before it starts (2027-08-06)",
			],
			[
				"holidays-inside-semesters",
				"Memorial Day Holiday on 2027-05-31 is outside Summer 2027 (2027-08-06 to 2027-05-18)",
			],
		]);
	});

	test("next-fall-and-spring: the next Fall isn't published yet", () => {
		const report = readCalendar(page, "2027-09-15");
		expect(failingChecks(report)).toEqual([
			{
				name: "next-fall-and-spring",
				ok: false,
				problems: ["Fall 2028 is missing"],
			},
		]);
	});

	test("holidays-inside-semesters: a holiday after its semester ends", () => {
		const report = readCalendar(
			withContent(
				content.replace(
					"Fall Degree Award Date",
					"Winter Holiday, Classes Suspended",
				),
			),
			TODAY,
		);

		expect(failingChecks(report)).toEqual([
			{
				name: "holidays-inside-semesters",
				ok: false,
				problems: [
					"Winter Holiday on 2028-01-14 is outside Fall 2027 (2027-09-02 to 2027-12-09)",
				],
			},
		]);
	});

	test("holidays-per-year: an academic year with only its recesses", () => {
		const report = readCalendar(
			withContent(
				content.replaceAll("Holiday, Classes Suspended", "Observance"),
			),
			TODAY,
		);

		expect(failingChecks(report)).toEqual([
			{
				name: "holidays-per-year",
				ok: false,
				problems: [
					"2027-2028 has 2 holiday(s); expected at least 3",
					"2026-2027 has 2 holiday(s); expected at least 3",
				],
			},
		]);
	});
});
