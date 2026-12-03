import { afterEach, beforeEach, describe, expect, test } from "bun:test";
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

describe.each(endpoints)("scraper upload $path", ({ path, body }) => {
	const post = (authorization?: string) =>
		newBackend().fetch(path, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(authorization ? { Authorization: authorization } : {}),
			},
			body: JSON.stringify(body),
		});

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
});
