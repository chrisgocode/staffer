import { z } from "zod";
import { fetchOrExplain } from "./http";

export type GitHubEnv = { GITHUB_TOKEN: string; GITHUB_REPOSITORY: string };

export type IssueReport = { title: string; labels: string[]; body: string };

export type WhenAlreadyOpen = "comment" | "leave";

const openIssues = z.array(
	z.object({
		number: z.number(),
		title: z.string(),
		pull_request: z.object({}).optional(),
	}),
);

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

/**
 * Comments on the open issue with the given title, if there is one, and closes
 * it as completed.
 */
export async function resolveIssue(
	env: GitHubEnv,
	title: string,
	comment: string,
): Promise<void> {
	const open = await openIssueTitled(env, title);

	if (open === null) return;

	const issue = `/repos/${env.GITHUB_REPOSITORY}/issues/${open}`;
	await gitHubRequest(env, "POST", `${issue}/comments`, { body: comment });
	await gitHubRequest(env, "PATCH", issue, {
		state: "closed",
		state_reason: "completed",
	});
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

	const issues = openIssues.safeParse(await response.json());

	if (!issues.success) return null;

	// GitHub lists pull requests as issues too, marked by a `pull_request` field.
	const match = issues.data.find(
		(issue) => issue.title === title && issue.pull_request === undefined,
	);

	return match?.number ?? null;
}

async function gitHubRequest(
	env: GitHubEnv,
	method: string,
	path: string,
	body?:
		| IssueReport
		| { body: string }
		| { state: "closed"; state_reason: "completed" },
): Promise<Response> {
	const url = new URL(path, "https://api.github.com");

	const headers = new Headers({
		Accept: "application/vnd.github+json",
		Authorization: `Bearer ${env.GITHUB_TOKEN}`,
		"User-Agent": "nc-staffer-holiday-scraper",
		"X-GitHub-Api-Version": "2022-11-28",
	});

	if (body !== undefined) headers.set("Content-Type", "application/json");

	const response = await fetchOrExplain(url, "GitHub", method, {
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});

	if (!response.ok) {
		throw new Error(`GitHub ${method} ${path} answered ${response.status}`);
	}

	return response;
}
