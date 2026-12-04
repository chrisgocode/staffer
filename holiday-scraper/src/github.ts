import { fetchOrExplain } from "./http";

export type GitHubEnv = { GITHUB_TOKEN: string; GITHUB_REPOSITORY: string };

export type IssueReport = { title: string; labels: string[]; body: string };

export type WhenAlreadyOpen = "comment" | "leave";

/**
 * Opens an issue, or, when an open issue already has the report's title,
 * comments on that one (or leaves it alone).
 */
export async function reportIssue(
	env: GitHubEnv,
	report: IssueReport,
	whenAlreadyOpen: WhenAlreadyOpen,
): Promise<void> {
	const issues = `/repos/${env.GITHUB_REPOSITORY}/issues`;
	const open = await openIssueTitled(env, report.title);
	if (open === null) {
		await gitHubRequest(env, "POST", issues, report);
	} else if (whenAlreadyOpen === "comment") {
		await gitHubRequest(env, "POST", `${issues}/${open}/comments`, {
			body: report.body,
		});
	}
}

async function openIssueTitled(
	env: GitHubEnv,
	title: string,
): Promise<number | null> {
	const response = await gitHubRequest(
		env,
		"GET",
		`/repos/${env.GITHUB_REPOSITORY}/issues?state=open&per_page=100`,
	);
	const issues: unknown = await response.json();
	if (!Array.isArray(issues)) return null;
	const match: unknown = issues.find(
		(issue: unknown) =>
			isRecord(issue) &&
			issue.title === title &&
			issue.pull_request === undefined,
	);
	return isRecord(match) && typeof match.number === "number"
		? match.number
		: null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

async function gitHubRequest(
	env: GitHubEnv,
	method: string,
	path: string,
	body?: unknown,
): Promise<Response> {
	const url = new URL(path, "https://api.github.com");
	const response = await fetchOrExplain(url, "GitHub", method, {
		headers: {
			Accept: "application/vnd.github+json",
			Authorization: `Bearer ${env.GITHUB_TOKEN}`,
			"User-Agent": "nc-staffer-holiday-scraper",
			"X-GitHub-Api-Version": "2022-11-28",
			...(body === undefined ? {} : { "Content-Type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	if (!response.ok) {
		throw new Error(`GitHub ${method} ${path} answered ${response.status}`);
	}
	return response;
}
