import { type CalendarReport, readCalendar } from "./calendar";
import { type ConvexEnv, uploadHolidays, uploadSemesters } from "./convex";
import { type GitHubEnv, reportIssue, resolveIssue } from "./github";
import { fetchOrExplain, messageOf } from "./http";
import { type CalendarPage, calendarPage } from "./page";

export type Env = ConvexEnv & GitHubEnv;

const BU_CALENDAR_URL = "https://www.bu.edu/reg/wp-json/wp/v2/pages/1370";
const FAILURE_ISSUE_TITLE = "Holiday scraper run failed";
const DRIFT_ISSUE_TITLE = "BU calendar layout changed";

export default {
	async scheduled(controller, env) {
		const today = isoDateOf(controller.scheduledTime);
		let report: CalendarReport;

		try {
			report = await scrapeAndUpload(env, today);
		} catch (error) {
			await reportFailure(env, today, error);
			throw error;
		}

		await closeIssueQuietly(env, today, FAILURE_ISSUE_TITLE);

		if (report.drift.length > 0) {
			await reportDrift(env, report.drift);
		} else {
			await closeIssueQuietly(env, today, DRIFT_ISSUE_TITLE);
		}
	},
} satisfies ExportedHandler<Env>;

async function scrapeAndUpload(
	env: Env,
	today: string,
): Promise<CalendarReport> {
	const report = readCalendar(await fetchCalendarPage(), today);
	assertFoundSomething(report);
	assertChecksPass(report);
	await uploadSemesters(env, report.semesters);
	await uploadHolidays(env, report.holidays);

	return report;
}

async function reportFailure(
	env: Env,
	today: string,
	cause: unknown,
): Promise<void> {
	const body = `The holiday scraper's run on ${today} failed:\n\n${messageOf(cause)}`;

	try {
		await reportIssue(
			env,
			{ title: FAILURE_ISSUE_TITLE, labels: ["bug"], body },
			"comment",
		);
	} catch (reportError) {
		console.error("Couldn't report the failure on GitHub", reportError);
	}
}

async function closeIssueQuietly(
	env: Env,
	today: string,
	title: string,
): Promise<void> {
	try {
		await resolveIssue(env, title, `Run on ${today} succeeded`);
	} catch (resolveError) {
		console.error(`Couldn't close "${title}" on GitHub`, resolveError);
	}
}

async function reportDrift(env: Env, drift: string[]): Promise<void> {
	await reportIssue(
		env,
		{
			title: DRIFT_ISSUE_TITLE,
			labels: ["needs-triage"],
			body: [
				"BU's calendar page no longer matches the layout the holiday scraper expects. Every check still passed, so this run uploaded as usual, but the parser should be updated before the drift breaks it.",
				"",
				...drift.map((problem) => `- ${problem}`),
			].join("\n"),
		},
		"leave",
	);
}

async function fetchCalendarPage(): Promise<CalendarPage> {
	const response = await fetchOrExplain(BU_CALENDAR_URL, "BU", "GET");

	if (!response.ok) {
		throw new Error(
			`BU answered ${response.status} to GET ${BU_CALENDAR_URL}`,
		);
	}

	const page = calendarPage.safeParse(await response.json());

	if (!page.success) {
		throw new Error("BU calendar page has no content.rendered string");
	}

	return page.data;
}

function assertFoundSomething(report: CalendarReport): void {
	if (report.semesters.length > 0 && report.holidays.length > 0) return;
	throw new Error(
		`The scraper found no semesters or holidays on BU's calendar page (${report.semesters.length} semesters, ${report.holidays.length} holidays)`,
	);
}

function assertChecksPass(report: CalendarReport): void {
	const failed = report.checks.filter((check) => !check.ok);

	if (failed.length === 0) return;
	throw new Error(
		failed
			.map(
				(check) =>
					`Check \`${check.name}\` failed:\n${check.problems.map((p) => `- ${p}`).join("\n")}`,
			)
			.join("\n\n"),
	);
}

function isoDateOf(time: number): string {
	return new Date(time).toISOString().slice(0, 10);
}
