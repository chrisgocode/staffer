import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import { api } from "../convex/_generated/api";
import { type Backend, newBackend, signIn } from "./support/convex";

const POSTHOG_HOST = "https://posthog.test";

const sentEvent = z.object({ event: z.string(), distinct_id: z.string() });

const postHogBody = z.union([
	z.object({ batch: z.array(sentEvent) }).transform(({ batch }) => batch),
	sentEvent.transform((event) => [event]),
]);

const realFetch = globalThis.fetch;
let sentToPostHog: z.infer<typeof sentEvent>[] = [];

async function eventsIn(request: Request) {
	const body = Buffer.from(await request.arrayBuffer());
	const json = request.headers.get("Content-Encoding") === "gzip" ? gunzipSync(body) : body;

	return postHogBody.parse(JSON.parse(json.toString()));
}

beforeEach(() => {
	sentToPostHog = [];
	globalThis.fetch = Object.assign(
		async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);

			if (!request.url.startsWith(POSTHOG_HOST)) return realFetch(input, init);

			sentToPostHog.push(...(await eventsIn(request)));

			return Response.json({ status: 1 });
		},
		{ preconnect: () => {} },
	);
});

afterEach(() => {
	globalThis.fetch = realFetch;
	delete process.env.POSTHOG_PROJECT_TOKEN;
	delete process.env.POSTHOG_HOST;
});

async function uploadUnreadableSchedule(t: Backend) {
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["not a pdf"], { type: "application/pdf" })));

	await student.as.mutation(api.users.uploadSchedule, { storageId, filename: "schedule.pdf" });
	await t.finishAllScheduledFunctions(() => {});

	return student;
}

describe("server error tracking", () => {
	test("a schedule PDF that can't be read is reported as an exception for the student who uploaded it", async () => {
		process.env.POSTHOG_PROJECT_TOKEN = "phc_test";
		process.env.POSTHOG_HOST = POSTHOG_HOST;
		const t = newBackend();

		const student = await uploadUnreadableSchedule(t);

		expect(sentToPostHog).toEqual([{ event: "$exception", distinct_id: student.userId }]);
	});

	test("a deployment without a PostHog token reports nothing", async () => {
		const t = newBackend();

		await uploadUnreadableSchedule(t);

		expect(sentToPostHog).toEqual([]);
	});
});
