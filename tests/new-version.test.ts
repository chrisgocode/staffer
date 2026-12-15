import { afterEach, describe, expect, test } from "bun:test";
import { createVersionWatch, fetchDeployedVersion } from "@/lib/new-version";

type Reply = { resolve: (version: string | null) => void; reject: (error: Error) => void; signal: AbortSignal };

function harness(currentVersion = "v1") {
	const replies: Reply[] = [];
	const timers = new Map<number, () => void>();
	const notified: string[] = [];
	const page = { visible: true };
	let nextTimer = 0;

	const watch = createVersionWatch({
		currentVersion,
		isVisible: () => page.visible,
		fetchVersion: (signal) =>
			new Promise((resolve, reject) => {
				replies.push({ resolve, reject, signal });
			}),
		startTimer: (run) => {
			const id = nextTimer++;
			timers.set(id, run);

			return () => timers.delete(id);
		},
		onNewVersion: (version) => notified.push(version),
	});

	const answer = async (version: string | null) => {
		replies.at(-1)?.resolve(version);
		await Promise.resolve();
	};

	const timeOut = () => {
		for (const run of timers.values()) run();
	};

	return { watch, replies, timers, notified, page, answer, timeOut };
}

describe("watching for a new deployment", () => {
	test("a newer deployed version prompts a refresh", async () => {
		const { watch, notified, answer } = harness();

		watch.check();
		await answer("v2");

		expect(notified).toEqual(["v2"]);
	});

	test("the same deployed version stays quiet", async () => {
		const { watch, notified, answer } = harness();

		watch.check();
		await answer("v1");

		expect(notified).toEqual([]);
	});

	test("each new deployment prompts once, even when deploys alternate", async () => {
		const { watch, notified, answer } = harness();

		watch.check();
		await answer("v2");
		watch.check();
		await answer("v2");
		watch.check();
		await answer("v3");
		watch.check();
		await answer("v2");
		watch.check();
		await answer("v1");
		watch.check();
		await answer("v3");

		expect(notified).toEqual(["v2", "v3"]);
	});

	test("failed, empty and unknown answers never prompt and the next check still runs", async () => {
		const { watch, replies, notified, answer } = harness();

		watch.check();
		replies[0].reject(new Error("offline"));
		await Promise.resolve();
		watch.check();
		await answer(null);
		watch.check();
		await answer("");
		watch.check();
		await answer("v2");

		expect(replies).toHaveLength(4);
		expect(notified).toEqual(["v2"]);
	});

	test("a hidden page does not check", () => {
		const { watch, replies, page } = harness();

		page.visible = false;
		watch.check();

		expect(replies).toHaveLength(0);
	});

	test("checks that overlap share one request", async () => {
		const { watch, replies, answer } = harness();

		watch.check();
		watch.check();
		watch.check();
		expect(replies).toHaveLength(1);

		await answer("v1");
		watch.check();
		expect(replies).toHaveLength(2);
	});

	test("a hung request gives up so later checks run, and its late answer is ignored", async () => {
		const { watch, replies, notified, timeOut } = harness();

		watch.check();
		timeOut();
		expect(replies[0].signal.aborted).toBe(true);

		watch.check();
		expect(replies).toHaveLength(2);

		replies[0].resolve("stale");
		await Promise.resolve();
		expect(notified).toEqual([]);

		replies[1].resolve("v2");
		await Promise.resolve();
		expect(notified).toEqual(["v2"]);
	});

	test("stopping cancels the request in flight and ignores its answer", async () => {
		const { watch, replies, timers, notified } = harness();

		watch.check();
		watch.stop();
		replies[0].resolve("v2");
		await Promise.resolve();
		watch.check();

		expect(replies[0].signal.aborted).toBe(true);
		expect(timers.size).toBe(0);
		expect(replies).toHaveLength(1);
		expect(notified).toEqual([]);
	});
});

describe("reading the deployed version", () => {
	const realFetch = globalThis.fetch;

	afterEach(() => {
		globalThis.fetch = realFetch;
	});

	const serve = (response: Response) => {
		const requests: { url: string | URL | Request; init?: RequestInit }[] = [];

		globalThis.fetch = Object.assign(
			(url: string | URL | Request, init?: RequestInit) => {
				requests.push({ url, init });

				return Promise.resolve(response);
			},
			{ preconnect: realFetch.preconnect },
		);

		return requests;
	};

	test("asks the version endpoint, bypassing the cache", async () => {
		const requests = serve(Response.json({ version: "abc123" }));
		const signal = new AbortController().signal;

		expect(await fetchDeployedVersion(signal)).toBe("abc123");
		expect(requests).toEqual([{ url: "/api/version", init: { cache: "no-store", signal } }]);
	});

	test.each([
		["an error page", new Response("<html>", { status: 502 })],
		["a body that is not JSON", new Response("<html>", { status: 200 })],
		["a missing version", Response.json({})],
		["a version that is not text", Response.json({ version: 42 })],
		["an empty version", Response.json({ version: "" })],
	])("%s counts as unknown", async (_, response) => {
		serve(response);

		expect(await fetchDeployedVersion(new AbortController().signal)).toBeNull();
	});
});
