import { describe, expect, test } from "bun:test";
import { createQueryKeeper } from "@/lib/kept-queries";

const FIVE_MINUTES = 300_000;

function harness(limit = 3) {
	const listeners = new Map<string, Set<() => void>>();
	const failing = new Set<string>();
	const connections: string[] = [];
	const timers = new Set<{ run: () => void; at: number }>();
	let now = 0;

	const keeper = createQueryKeeper({
		keepMs: FIVE_MINUTES,
		limit,
		startTimer: (run, ms) => {
			const timer = { run, at: now + ms };
			timers.add(timer);

			return () => timers.delete(timer);
		},
	});

	const show = (query: string, onUpdate = () => {}) =>
		keeper.subscribe(
			query,
			{
				subscribe: (listener) => {
					const subscription = () => listener();
					const open = listeners.get(query) ?? new Set();

					if (open.size === 0) connections.push(query);

					listeners.set(query, open.add(subscription));

					return () => {
						if (!open.delete(subscription)) throw new Error(`${query} was released twice`);
					};
				},
				hasFailed: () => failing.has(query),
			},
			onUpdate,
		);

	const live = () =>
		[...listeners].flatMap(([query, open]) => (open.size > 0 ? [query] : []));

	const subscriptions = (query: string) => listeners.get(query)?.size ?? 0;

	const update = (query: string) => {
		for (const listener of listeners.get(query) ?? []) listener();
	};

	const fail = (query: string) => {
		failing.add(query);
		update(query);
	};

	const wait = (ms: number) => {
		now += ms;

		for (const timer of timers) {
			if (timer.at > now) continue;

			timers.delete(timer);
			timer.run();
		}
	};

	return { show, live, subscriptions, update, fail, wait, connections };
}

describe("keeping a screen's data live after leaving it", () => {
	test("data stays live for five minutes after its screen closes, then stops", () => {
		const { show, live, wait } = harness();

		show("events")();
		wait(FIVE_MINUTES - 1);
		expect(live()).toEqual(["events"]);

		wait(1);
		expect(live()).toEqual([]);
	});

	test("coming back in time reuses the live data and shows its updates", () => {
		const { show, update, wait, connections } = harness();
		let updates = 0;

		show("events")();
		wait(FIVE_MINUTES - 1);
		show("events", () => {
			updates += 1;
		});
		update("events");

		expect(connections).toEqual(["events"]);
		expect(updates).toBe(1);
	});

	test("an open screen never expires, and leaving it again starts a new five minutes", () => {
		const { show, live, wait } = harness();

		show("events")();
		const leave = show("events");
		wait(FIVE_MINUTES * 2);
		expect(live()).toEqual(["events"]);

		leave();
		wait(FIVE_MINUTES - 1);
		expect(live()).toEqual(["events"]);

		wait(1);
		expect(live()).toEqual([]);
	});

	test("coming back after the data expired asks for it again", () => {
		const { show, live, wait, connections } = harness();

		show("events")();
		wait(FIVE_MINUTES);
		show("events");

		expect(connections).toEqual(["events", "events"]);
		expect(live()).toEqual(["events"]);
	});

	test("past the limit, the data left longest ago stops first", () => {
		const { show, live } = harness(2);

		show("home")();
		show("events")();
		show("home")();
		show("schedule")();

		expect(live()).toEqual(["home", "schedule"]);
	});

	test("data on an open screen does not count towards the limit", () => {
		const { show, live } = harness(1);

		show("user");
		show("home");
		show("events")();

		expect(live()).toEqual(["user", "home", "events"]);
	});

	test("data two components share is only kept once the last one closes", () => {
		const { show, live, wait } = harness(1);
		const closeFirst = show("user");
		const closeSecond = show("user");

		show("events")();
		closeFirst();
		expect(live()).toEqual(["user", "events"]);

		closeSecond();
		expect(live()).toEqual(["user"]);

		wait(FIVE_MINUTES);
		expect(live()).toEqual([]);
	});

	test("closing and reopening a screen at once leaves one subscription, and none after it closes for good", () => {
		const { show, subscriptions, wait } = harness();

		show("events")();
		const leave = show("events");
		expect(subscriptions("events")).toBe(1);

		wait(FIVE_MINUTES * 2);
		expect(subscriptions("events")).toBe(1);

		leave();
		expect(subscriptions("events")).toBe(1);

		wait(FIVE_MINUTES);
		expect(subscriptions("events")).toBe(0);
	});

	test("a tab pushed out by many one-off queries loads its data again when opened", () => {
		const { show, live, connections } = harness(2);

		show("home")();
		show("signups for event 1")();
		show("signups for event 2")();
		show("home");

		expect(connections.filter((query) => query === "home")).toHaveLength(2);
		expect(live()).toContain("home");
	});

	test("a query that failed is not kept", () => {
		const { show, live, fail } = harness();
		const leave = show("events");

		fail("events");
		leave();

		expect(live()).toEqual([]);
	});

	test("a kept query that fails later stops being kept", () => {
		const { show, live, fail, wait } = harness();

		show("events")();
		fail("events");
		expect(live()).toEqual([]);

		wait(FIVE_MINUTES);
		expect(live()).toEqual([]);
	});
});
