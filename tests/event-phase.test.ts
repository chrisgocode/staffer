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

	test("uses the New York date around New York midnight", () => {
		const elevenThirtyPmMarch9InNewYork = new Date("2026-03-10T03:30:00Z");
		const twelveThirtyAmMarch10InNewYork = new Date("2026-03-10T04:30:00Z");

		expect(
			eventPhase({ date: "2026-03-09" }, dateInNewYork(elevenThirtyPmMarch9InNewYork)),
		).toBe("upcoming");
		expect(
			eventPhase({ date: "2026-03-09" }, dateInNewYork(twelveThirtyAmMarch10InNewYork)),
		).toBe("past");
	});

	test("does not depend on the process time zone", () => {
		const twoAmInNewYorkButStillMarch9OnTheWestCoast = new Date(
			"2026-03-10T06:00:00Z",
		);

		expect(eventPhase({ date: "2026-03-09" }, dateInNewYork(twoAmInNewYorkButStillMarch9OnTheWestCoast))).toBe(
			"past",
		);
		expect(eventPhase({ date: "2026-03-10" }, dateInNewYork(twoAmInNewYorkButStillMarch9OnTheWestCoast))).toBe(
			"upcoming",
		);
	});

	test("follows daylight saving changes", () => {
		const elevenThirtyPmNov1InNewYorkWinter = new Date("2026-11-02T04:30:00Z");
		const twelveThirtyAmNov2InNewYorkWinter = new Date("2026-11-02T05:30:00Z");

		expect(
			eventPhase({ date: "2026-11-01" }, dateInNewYork(elevenThirtyPmNov1InNewYorkWinter)),
		).toBe("upcoming");
		expect(
			eventPhase({ date: "2026-11-01" }, dateInNewYork(twelveThirtyAmNov2InNewYorkWinter)),
		).toBe("past");
	});
});
