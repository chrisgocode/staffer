import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { z } from "zod";
import worker, { type Env } from "../src/index";
import page from "./fixtures/bu-registrar-2026-12-03.json";
import drifted from "./fixtures/drifted-two-column.json";

const env: Env = {
	CONVEX_URL: "https://example-prod.convex.site",
	CONVEX_API_KEY: "convex-key",
	GITHUB_TOKEN: "github-token",
	GITHUB_REPOSITORY: "owner/repo",
};

// The fields of an upload or issue request body that these tests read.
const sentBody = z
	.object({
		semesters: z.array(z.unknown()).optional(),
		holidays: z.array(z.unknown()).optional(),
		title: z.string().optional(),
		labels: z.array(z.string()).optional(),
		body: z.string().optional(),
		state: z.string().optional(),
		state_reason: z.string().optional(),
	})
	.optional();

type SentRequest = {
	method: string;
	url: URL;
	headers: Headers;
	body: z.infer<typeof sentBody>;
};

type Issue = { number: number; title: string; labels: string[] };

type World = {
	bu: () => Response;
	convex: (path: string) => Response;
	openIssues: Issue[];
	gitHubIsDown: boolean;
};

let world: World;
let requests: SentRequest[];
const realFetch = globalThis.fetch;

beforeEach(() => {
	world = {
		bu: () => Response.json(page),
		convex: () => Response.json({ success: true }),
		openIssues: [],
		gitHubIsDown: false,
	};
	requests = [];
	globalThis.fetch = Object.assign(stubbedFetch, {
		preconnect: realFetch.preconnect,
	});
});

afterEach(() => {
	globalThis.fetch = realFetch;
});

async function stubbedFetch(
	input: string | URL | Request,
	init?: RequestInit,
): Promise<Response> {
	const request = new Request(input, init);
	const url = new URL(request.url);
	const text = await request.text();
	requests.push({
		method: request.method,
		url,
		headers: request.headers,
		body: text === "" ? undefined : sentBody.parse(JSON.parse(text)),
	});

	if (url.hostname === "www.bu.edu") return world.bu();

	if (url.hostname === "example-prod.convex.site") {
		return world.convex(url.pathname);
	}

	if (url.hostname === "api.github.com") return github(request.method, url);
	throw new Error(`unexpected fetch to ${url.href}`);
}

function github(method: string, url: URL): Response {
	if (method === "GET" && url.pathname === "/repos/owner/repo/issues") {
		if (world.gitHubIsDown) return new Response("down", { status: 502 });

		return Response.json(
			world.openIssues.map((issue) => ({
				number: issue.number,
				title: issue.title,
				labels: issue.labels.map((name) => ({ name })),
			})),
		);
	}

	if (method === "POST") return Response.json({ number: 1 }, { status: 201 });

	if (method === "PATCH") return Response.json({ number: 1 });

	return new Response("not found", { status: 404 });
}

function run(scheduledTime = Date.UTC(2026, 11, 7, 6)): Promise<void> {
	const controller: ScheduledController = {
		scheduledTime,
		cron: "0 6 * * 1",
		noRetry: () => {},
	};

	return worker.scheduled(controller, env);
}

/** Runs the cron, expecting it to rethrow, and returns what it threw. */
function failure(): Promise<string> {
	return run().then(
		() => "the run succeeded",
		(cause: unknown) => String(cause),
	);
}

function convexRejecting(rejectedPath: string, rejection: () => Response) {
	return (path: string) =>
		path === rejectedPath ? rejection() : Response.json({ success: true });
}

function pageWith(rendered: string) {
	return { ...page, content: { rendered } };
}

const pageWithNoLastDayOfClasses = pageWith(
	page.content.rendered.replaceAll("Last Day of Classes", "Classes wrap up"),
);

function uploadsTo(path: string) {
	return requests.filter(
		(r) => r.url.hostname === "example-prod.convex.site" && r.url.pathname === path,
	);
}

function issueText(request: SentRequest | undefined): string {
	return request?.body?.body ?? "";
}

function githubWrites() {
	return requests.filter(
		(r) => r.url.hostname === "api.github.com" && r.method !== "GET",
	);
}

describe("a healthy run", () => {
	test("closes the open failure issue with a comment saying the run succeeded", async () => {
		world.openIssues = [
			{ number: 3, title: "Some other issue", labels: [] },
			{ number: 12, title: "Holiday scraper run failed", labels: ["bug"] },
		];

		await run();

		const [comment, close, ...others] = githubWrites();
		expect(others).toEqual([]);
		expect(comment?.method).toBe("POST");
		expect(comment?.url.pathname).toBe("/repos/owner/repo/issues/12/comments");
		expect(issueText(comment)).toBe("Run on 2026-12-07 succeeded");
		expect(close?.method).toBe("PATCH");
		expect(close?.url.pathname).toBe("/repos/owner/repo/issues/12");
		expect(close?.body).toMatchObject({
			state: "closed",
			state_reason: "completed",
		});
	});

	test("closes the open layout-changed issue once the layout matches again", async () => {
		world.openIssues = [
			{ number: 7, title: "BU calendar layout changed", labels: [] },
		];

		await run();

		expect(githubWrites().map((w) => `${w.method} ${w.url.pathname}`)).toEqual([
			"POST /repos/owner/repo/issues/7/comments",
			"PATCH /repos/owner/repo/issues/7",
		]);
	});

	test("closes both issues when both are open", async () => {
		world.openIssues = [
			{ number: 7, title: "BU calendar layout changed", labels: [] },
			{ number: 12, title: "Holiday scraper run failed", labels: ["bug"] },
		];

		await run();

		expect(githubWrites().map((w) => `${w.method} ${w.url.pathname}`)).toEqual([
			"POST /repos/owner/repo/issues/12/comments",
			"PATCH /repos/owner/repo/issues/12",
			"POST /repos/owner/repo/issues/7/comments",
			"PATCH /repos/owner/repo/issues/7",
		]);
	});

	test("still succeeds when GitHub is down", async () => {
		world.gitHubIsDown = true;

		await run();

		expect(uploadsTo("/calendar/uploadHolidays")).toHaveLength(1);
	});

	test("uploads semesters and holidays to Convex with the Bearer key", async () => {
		await run();

		const [semesters] = uploadsTo("/calendar/uploadSemesters");
		const [holidays] = uploadsTo("/calendar/uploadHolidays");
		expect(semesters?.method).toBe("POST");
		expect(semesters?.headers.get("Authorization")).toBe("Bearer convex-key");
		expect(semesters?.body?.semesters).toContainEqual({
			semester: "Spring 2027",
			startDate: "2027-01-19",
			endDate: "2027-04-29",
		});
		expect(holidays?.headers.get("Authorization")).toBe("Bearer convex-key");
		expect(holidays?.body?.holidays).toContainEqual({
			date: "2026-09-07",
			name: "Labor Day Holiday",
			semester: "Fall 2026",
			isMonday: true,
			isSubstitution: false,
		});
		expect(githubWrites()).toEqual([]);
	});
});

describe("a failed check", () => {
	beforeEach(() => {
		world.bu = () => Response.json(pageWithNoLastDayOfClasses);
	});

	test("uploads nothing", async () => {
		await run().catch(() => {});

		expect(uploadsTo("/calendar/uploadSemesters")).toEqual([]);
		expect(uploadsTo("/calendar/uploadHolidays")).toEqual([]);
	});

	test("opens a bug issue naming the check, then rethrows", async () => {
		expect(await failure()).toMatch(/semester-bounds/);

		const [issue] = githubWrites();
		expect(issue?.url.pathname).toBe("/repos/owner/repo/issues");
		expect(issue?.headers.get("Authorization")).toBe("Bearer github-token");
		expect(issue?.body).toMatchObject({
			title: "Holiday scraper run failed",
			labels: ["bug"],
		});
		expect(issueText(issue)).toContain("semester-bounds");
		expect(issueText(issue)).toContain("Fall 2026 has no last day of classes");
	});

	test("comments on the open failure issue instead of opening another", async () => {
		world.openIssues = [
			{ number: 7, title: "BU calendar layout changed", labels: [] },
			{ number: 12, title: "Holiday scraper run failed", labels: ["bug"] },
		];

		expect(await failure()).toMatch(/semester-bounds/);

		const writes = githubWrites();
		expect(writes.map((w) => w.url.pathname)).toEqual([
			"/repos/owner/repo/issues/12/comments",
		]);
		expect(issueText(writes[0])).toContain("semester-bounds");
	});

	test("still rethrows the check failure when GitHub is down", async () => {
		world.gitHubIsDown = true;

		expect(await failure()).toMatch(/semester-bounds/);
	});

	test("leaves the open layout-changed issue open", async () => {
		world.openIssues = [
			{ number: 7, title: "BU calendar layout changed", labels: [] },
		];

		await failure();

		expect(githubWrites().map((w) => `${w.method} ${w.url.pathname}`)).toEqual([
			"POST /repos/owner/repo/issues",
		]);
	});
});

describe("each failure kind opens a bug issue naming its cause, then rethrows", () => {
	test("BU can't be reached", async () => {
		world.bu = () => {
			throw new TypeError("network connection lost");
		};

		expect(await failure()).toContain("Error");

		const text = issueText(githubWrites()[0]);
		expect(text).toContain("Couldn't reach BU");
		expect(text).toContain("network connection lost");
		expect(uploadsTo("/calendar/uploadSemesters")).toEqual([]);
	});

	test("BU answers with an error status", async () => {
		world.bu = () => new Response("gone", { status: 503 });

		expect(await failure()).toContain("Error");

		expect(issueText(githubWrites()[0])).toContain("503");
		expect(uploadsTo("/calendar/uploadSemesters")).toEqual([]);
	});

	test("BU's page has no calendar in it", async () => {
		world.bu = () => Response.json(pageWith("<p>Calendar coming soon</p>"));

		expect(await failure()).toContain("Error");

		expect(issueText(githubWrites()[0])).toContain("found no semesters");
		expect(uploadsTo("/calendar/uploadSemesters")).toEqual([]);
	});

	test("BU's JSON isn't a WordPress page", async () => {
		world.bu = () => Response.json({ content: { raw: "<table></table>" } });

		expect(await failure()).toContain("Error");

		expect(issueText(githubWrites()[0])).toContain("no content.rendered string");
		expect(uploadsTo("/calendar/uploadSemesters")).toEqual([]);
	});

	test("Convex rejects the semesters, so holidays aren't uploaded", async () => {
		world.convex = () => new Response("Invalid API key", { status: 401 });

		expect(await failure()).toContain("Error");

		const text = issueText(githubWrites()[0]);
		expect(text).toContain("/calendar/uploadSemesters");
		expect(text).toContain("401");
		expect(uploadsTo("/calendar/uploadHolidays")).toEqual([]);
	});

	test("Convex rejects the holidays", async () => {
		world.convex = convexRejecting(
			"/calendar/uploadHolidays",
			() => new Response("Too many holidays", { status: 400 }),
		);

		expect(await failure()).toContain("Error");

		const text = issueText(githubWrites()[0]);
		expect(text).toContain("/calendar/uploadHolidays");
		expect(text).toContain("400");
		expect(text).toContain("Too many holidays");
	});
});

describe("a drifted layout that still passes every check", () => {
	beforeEach(() => {
		world.bu = () => Response.json(drifted);
	});

	test("uploads as usual and opens a separate layout-changed issue", async () => {
		await run();

		expect(uploadsTo("/calendar/uploadSemesters")).toHaveLength(1);
		expect(uploadsTo("/calendar/uploadHolidays")).toHaveLength(1);
		const [issue, ...others] = githubWrites();
		expect(others).toEqual([]);
		expect(issue?.url.pathname).toBe("/repos/owner/repo/issues");
		expect(issue?.body).toMatchObject({ title: "BU calendar layout changed" });
		expect(issue?.body).not.toMatchObject({ labels: ["bug"] });
		expect(issueText(issue)).toContain(
			"Fall 2026: semester header isn't a three-column header row",
		);
	});

	test("leaves an already-open layout-changed issue alone", async () => {
		world.openIssues = [
			{ number: 7, title: "BU calendar layout changed", labels: [] },
		];

		await run();

		expect(githubWrites()).toEqual([]);
		expect(uploadsTo("/calendar/uploadHolidays")).toHaveLength(1);
	});

	test("closes the open failure issue, since the run succeeded", async () => {
		world.openIssues = [
			{ number: 12, title: "Holiday scraper run failed", labels: ["bug"] },
		];

		await run();

		expect(githubWrites().map((w) => `${w.method} ${w.url.pathname}`)).toEqual([
			"POST /repos/owner/repo/issues/12/comments",
			"PATCH /repos/owner/repo/issues/12",
			"POST /repos/owner/repo/issues",
		]);
	});
});
