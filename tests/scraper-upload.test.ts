import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { newBackend } from "./support/convex";

const KEY = "scraper-key-0123456789";

beforeEach(() => {
	process.env.HTTP_API_KEY = KEY;
});

afterEach(() => {
	delete process.env.HTTP_API_KEY;
});

const endpoints = [
	{
		path: "/calendar/uploadHolidays",
		body: {
			holidays: [{ date: "2026-02-16", name: "Presidents' Day", isMonday: true }],
		},
	},
	{
		path: "/calendar/uploadSemesters",
		body: {
			semesters: [
				{ semester: "Spring 2026", startDate: "2026-01-20", endDate: "2026-05-06" },
			],
		},
	},
];

function postTo(
	t: ReturnType<typeof newBackend>,
	path: string,
	body: string,
	authorization?: string,
) {
	const headers = new Headers({ "Content-Type": "application/json" });

	if (authorization !== undefined) headers.set("Authorization", authorization);

	return t.fetch(path, { method: "POST", headers, body });
}

describe.each(endpoints)("scraper upload $path", ({ path, body }) => {
	const post = (authorization?: string) =>
		postTo(newBackend(), path, JSON.stringify(body), authorization);

	test("accepts the configured bearer key", async () => {
		expect((await post(`Bearer ${KEY}`)).status).toBe(200);
	});

	test("rejects a missing, wrong, or differently sized key", async () => {
		const statuses = await Promise.all(
			[
				undefined,
				KEY,
				`Bearer ${KEY.replace(/.$/, "X")}`,
				`Bearer ${KEY}X`,
				"Bearer ",
			].map(async (authorization) => (await post(authorization)).status),
		);

		expect(statuses).toEqual([401, 401, 401, 401, 401]);
	});

	test("rejects a body that isn't JSON, isn't an object, or has the wrong fields", async () => {
		const t = newBackend();

		const statuses = await Promise.all(
			["not json", "null", "[]", "{}", JSON.stringify({ holidays: 1, semesters: 1 })].map(
				async (rejected) => (await postTo(t, path, rejected, `Bearer ${KEY}`)).status,
			),
		);

		expect(statuses).toEqual([400, 400, 400, 400, 400]);
	});
});

describe("holiday upload", () => {
	test("names the field that failed", async () => {
		const response = await postTo(
			newBackend(),
			"/calendar/uploadHolidays",
			JSON.stringify({ holidays: [{ date: "2026-02-16", name: " ", isMonday: true }] }),
			`Bearer ${KEY}`,
		);

		expect(response.status).toBe(400);
		expect(await response.text()).toContain("holidays[0].name");
	});

	test("stores trimmed fields and drops unknown ones", async () => {
		const t = newBackend();

		const response = await postTo(
			t,
			"/calendar/uploadHolidays",
			JSON.stringify({
				holidays: [
					{
						date: " 2026-02-16 ",
						name: " Presidents' Day ",
						isMonday: true,
						semester: "  ",
						extra: "ignored",
					},
				],
			}),
			`Bearer ${KEY}`,
		);

		expect(response.status).toBe(200);

		const stored = await t.query(internal.calendar.getHolidaysInRange, {
			startDate: "2026-01-01",
			endDate: "2026-12-31",
		});

		expect(stored).toEqual([
			{ date: "2026-02-16", name: "Presidents' Day", isSubstitution: false },
		]);
	});
});

describe("semester upload", () => {
	test("rejects a date outside YYYY-MM-DD", async () => {
		const response = await postTo(
			newBackend(),
			"/calendar/uploadSemesters",
			JSON.stringify({
				semesters: [
					{ semester: "Spring 2026", startDate: "Jan 20, 2026", endDate: "2026-05-06" },
				],
			}),
			`Bearer ${KEY}`,
		);

		expect(response.status).toBe(400);
		expect(await response.text()).toContain("YYYY-MM-DD");
	});
});
