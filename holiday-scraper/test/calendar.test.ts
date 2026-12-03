import { describe, expect, test } from "bun:test";
import { readCalendar } from "../src/calendar";
import page from "./fixtures/bu-registrar-2026-12-03.json";
import drifted from "./fixtures/drifted-two-column.json";

const TODAY = "2026-12-03";

describe("today's split month/day layout", () => {
	const report = readCalendar(page, TODAY);

	test("finds every current semester's first and last day of classes", () => {
		expect(report.semesters).toEqual([
			{ semester: "Summer 2027", startDate: "2027-05-18", endDate: "2027-08-06" },
			{ semester: "Fall 2027", startDate: "2027-09-02", endDate: "2027-12-09" },
			{ semester: "Spring 2028", startDate: "2028-01-20", endDate: "2028-05-03" },
			{ semester: "Summer 2026", startDate: "2026-05-19", endDate: "2026-08-07" },
			{ semester: "Fall 2026", startDate: "2026-09-02", endDate: "2026-12-10" },
			{ semester: "Spring 2027", startDate: "2027-01-19", endDate: "2027-04-29" },
		]);
	});

	test("reads holidays, recess ranges and Monday substitutions", () => {
		expect(report.holidays.filter((h) => h.semester === "Fall 2026")).toEqual([
			{ date: "2026-09-07", name: "Labor Day Holiday", semester: "Fall 2026", isMonday: true, isSubstitution: false },
			{ date: "2026-10-12", name: "Indigenous People’s Day Holiday", semester: "Fall 2026", isMonday: true, isSubstitution: false },
			{ date: "2026-10-13", name: "Monday Schedule (Substituted)", semester: "Fall 2026", isMonday: false, isSubstitution: true },
			{ date: "2026-11-25", name: "Thanksgiving Recess", semester: "Fall 2026", isMonday: false, isSubstitution: false },
			{ date: "2026-11-26", name: "Thanksgiving Recess", semester: "Fall 2026", isMonday: false, isSubstitution: false },
			{ date: "2026-11-27", name: "Thanksgiving Recess", semester: "Fall 2026", isMonday: false, isSubstitution: false },
			{ date: "2026-11-28", name: "Thanksgiving Recess", semester: "Fall 2026", isMonday: false, isSubstitution: false },
			{ date: "2026-11-29", name: "Thanksgiving Recess", semester: "Fall 2026", isMonday: false, isSubstitution: false },
		]);
	});

	test("carries the year over into January holidays of a Spring semester", () => {
		expect(
			report.holidays.filter((h) => h.semester === "Spring 2028").map((h) => [h.date, h.name]),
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

describe("a drifted but valid page", () => {
	// Today's data in BU's older two-column layout: "September 2 | Classes Begin",
	// with no month tokens and single-column semester headers.
	const report = readCalendar(drifted, TODAY);
	const current = readCalendar(page, TODAY);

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

describe("a page with an extra column", () => {
	// A weekday column added before every day cell.
	const report = readCalendar(
		{
			content: {
				rendered: page.content.rendered.replaceAll(
					'<td style="text-align:center;">',
					'<td>Wk</td><td style="text-align:center;">',
				),
			},
		},
		TODAY,
	);

	test("still reads the page, but flags rows that aren't month / day / description", () => {
		expect(report.semesters).toEqual(readCalendar(page, TODAY).semesters);
		expect(report.checks.every((c) => c.ok)).toBe(true);
		expect(report.drift).toContain(
			'Fall 2026: row "Wk | 7 | Labor Day Holiday, Classes Suspended" isn\'t a month / day / description row',
		);
	});
});

describe("a page that fails a check", () => {
	const content = page.content.rendered;
	const withContent = (rendered: string) => ({ content: { rendered } });
	const failing = (report: ReturnType<typeof readCalendar>) =>
		report.checks.filter((c) => !c.ok);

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
		expect(failing(report)).toEqual([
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
						(d) => `Thanksgiving Recess on 2027-11-${d} is in Fall 2027, which has no dates`,
					),
				],
			},
		]);
	});

	test("semester-bounds: a semester that ends before it starts", () => {
		// Summer 2027's MAY 18 and AUG 6 labels swapped.
		const report = readCalendar(
			withContent(
				content
					.replace("Classes Begin; first six-week session begins", "SWAP")
					.replace(
						"Last Day of Classes: second six-week session ends",
						"Classes Begin; first six-week session begins",
					)
					.replace("SWAP", "Last Day of Classes: second six-week session ends"),
			),
			TODAY,
		);
		expect(failing(report).map((c) => [c.name, c.problems[0]])).toEqual([
			["semester-bounds", "Summer 2027 ends (2027-05-18) before it starts (2027-08-06)"],
			["holidays-inside-semesters", "Memorial Day Holiday on 2027-05-31 is outside Summer 2027 (2027-08-06 to 2027-05-18)"],
		]);
	});

	test("next-fall-and-spring: the next Fall isn't published yet", () => {
		const report = readCalendar(page, "2027-09-15");
		expect(failing(report)).toEqual([
			{ name: "next-fall-and-spring", ok: false, problems: ["Fall 2028 is missing"] },
		]);
	});

	test("holidays-inside-semesters: a holiday after its semester ends", () => {
		const report = readCalendar(
			withContent(
				content.replace("Fall Degree Award Date", "Winter Holiday, Classes Suspended"),
			),
			TODAY,
		);
		expect(failing(report)).toEqual([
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
			withContent(content.replaceAll("Holiday, Classes Suspended", "Observance")),
			TODAY,
		);
		expect(failing(report)).toEqual([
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
