import { afterEach, beforeEach } from "bun:test";
import { gunzipSync } from "node:zlib";
import { z } from "zod";

export const POSTHOG_HOST = "https://posthog.test";

const sentEvent = z.object({
	event: z.string(),
	distinct_id: z.string(),
	properties: z.record(z.string(), z.unknown()),
});

const postHogBody = z.union([
	z.object({ batch: z.array(sentEvent) }).transform(({ batch }) => batch),
	sentEvent.transform((event) => [event]),
]);

export type SentEvent = z.infer<typeof sentEvent>;

async function eventsIn(request: Request) {
	const body = Buffer.from(await request.arrayBuffer());
	const json = request.headers.get("Content-Encoding") === "gzip" ? gunzipSync(body) : body;

	return postHogBody.parse(JSON.parse(json.toString()));
}

export function fakePostHog() {
	const realFetch = globalThis.fetch;
	const sent: SentEvent[] = [];

	beforeEach(() => {
		sent.length = 0;
		globalThis.fetch = Object.assign(
			async (input: RequestInfo | URL, init?: RequestInit) => {
				const request = new Request(input, init);

				if (!request.url.startsWith(POSTHOG_HOST)) return realFetch(input, init);

				sent.push(...(await eventsIn(request)));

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

	return {
		sent,
		connect() {
			process.env.POSTHOG_PROJECT_TOKEN = "phc_test";
			process.env.POSTHOG_HOST = POSTHOG_HOST;
		},
	};
}
