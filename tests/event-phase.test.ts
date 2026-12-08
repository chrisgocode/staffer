import { describe, expect, test } from "bun:test";
import { eventPhase } from "../lib/event-phase";
import { dateInNewYork } from "../lib/read-only-schedule";

describe("eventPhase", () => {
	test("an event dated before today is past", () => {
		expect(eventPhase({ date: "2026-03-09" }, "2026-03-10")).toBe("past");
	});

	test("an event dated today is still upcoming", () => {
		expect(eventPhase({ date: "2026-03-10" }, "2026-03-10")).toBe("upcoming");
	});

	test("an event dated after today is upcoming", () => {
		expect(eventPhase({ date: "2026-03-11" }, "2026-03-10")).toBe("upcoming");
	});

	test("compares across month and year boundaries", () => {
		expect(eventPhase({ date: "2026-12-31" }, "2027-01-01")).toBe("past");
		expect(eventPhase({ date: "2027-01-01" }, "2026-12-31")).toBe("upcoming");
	});

	// 2026-03-10T03:30Z is 23:30 on Mar 9 in New York (EDT, UTC-4) but already
	// Mar 10 in UTC and in time zones east of New York.
	test("uses the New York date around New York midnight", () => {
		const beforeMidnight = new Date("2026-03-10T03:30:00Z");
		const afterMidnight = new Date("2026-03-10T04:30:00Z");

		expect(
			eventPhase({ date: "2026-03-09" }, dateInNewYork(beforeMidnight)),
		).toBe("upcoming");
		expect(
			eventPhase({ date: "2026-03-09" }, dateInNewYork(afterMidnight)),
		).toBe("past");
	});

	// 2026-03-10T06:00Z is 02:00 on Mar 10 in New York, but 23:00 on Mar 9 on
	// the US West Coast (PDT, UTC-7): a browser-local "today" would still call
	// Mar 9 events upcoming while New York has moved on.
	test("does not depend on the process time zone", () => {
		const instant = new Date("2026-03-10T06:00:00Z");

		expect(eventPhase({ date: "2026-03-09" }, dateInNewYork(instant))).toBe(
			"past",
		);
		expect(eventPhase({ date: "2026-03-10" }, dateInNewYork(instant))).toBe(
			"upcoming",
		);
	});

	test("follows daylight saving changes", () => {
		// Winter (EST, UTC-5): 04:30Z on Nov 2 is still 23:30 on Nov 1 in New York.
		const winterBefore = new Date("2026-11-02T04:30:00Z");
		const winterAfter = new Date("2026-11-02T05:30:00Z");

		expect(
			eventPhase({ date: "2026-11-01" }, dateInNewYork(winterBefore)),
		).toBe("upcoming");
		expect(
			eventPhase({ date: "2026-11-01" }, dateInNewYork(winterAfter)),
		).toBe("past");
	});
});
