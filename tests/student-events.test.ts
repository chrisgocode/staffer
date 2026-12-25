import { describe, expect, test } from "bun:test";
import { eventsInWindow, eventsWindowAt, lookBackTo, openedEvent, pastRange } from "../lib/student-events";

describe("which events a student's screen loads", () => {
	test("a month starting mid-week loads from the Monday of its first week", () => {
		expect(eventsWindowAt("2026-04-20")).toEqual({ recentFrom: "2026-03-30", loadedFrom: "2026-03-30" });
		expect(eventsWindowAt("2026-04-02")).toEqual({ recentFrom: "2026-03-30", loadedFrom: "2026-03-30" });
		expect(eventsWindowAt("2026-01-01").recentFrom).toBe("2025-12-29");
		expect(eventsWindowAt("2026-06-30").recentFrom).toBe("2026-06-01");
	});

	test("no past events are asked for until the calendar looks further back", () => {
		const window = eventsWindowAt("2026-04-20");

		expect(pastRange(window)).toBeNull();
		expect(pastRange(lookBackTo(window, new Date(2026, 3, 1)))).toBeNull();
		expect(pastRange(lookBackTo(window, new Date(2026, 4, 1)))).toBeNull();
	});

	test("an earlier month asks only for the days before those already loaded", () => {
		const march = lookBackTo(eventsWindowAt("2026-04-20"), new Date(2026, 2, 1));

		expect(pastRange(march)).toEqual({ startDate: "2026-02-23", endDate: "2026-03-29" });
	});

	test("an earlier week crossing two months has every day loaded", () => {
		const window = lookBackTo(eventsWindowAt("2026-05-06"), new Date(2026, 3, 1));

		expect(pastRange(window)).toEqual({ startDate: "2026-03-30", endDate: "2026-04-26" });
	});

	test("returning to a later month keeps the past events already loaded", () => {
		const january = lookBackTo(eventsWindowAt("2026-04-20"), new Date(2026, 0, 1));

		expect(lookBackTo(january, new Date(2026, 3, 20))).toEqual(january);
		expect(pastRange(lookBackTo(january, new Date(2026, 1, 1)))).toEqual({
			startDate: "2025-12-29",
			endDate: "2026-03-29",
		});
	});

	test("events on one day are listed by start time, then end time", () => {
		const lunch = { id: "lunch", startTime: "12:00", endTime: "13:00" };
		const longBreakfast = { id: "long breakfast", startTime: "08:00", endTime: "11:00" };
		const breakfast = { id: "breakfast", startTime: "08:00", endTime: "09:00" };
		const past = { id: "past", startTime: "10:00", endTime: "11:00" };

		expect(eventsInWindow([lunch, longBreakfast, breakfast], [past]).map((event) => event.id)).toEqual([
			"breakfast",
			"long breakfast",
			"past",
			"lunch",
		]);
	});
});

describe("the event a link opens", () => {
	const event = { _id: "winter-welcome" };

	test("an event already on screen opens straight away", () => {
		expect(openedEvent("winter-welcome", event, undefined)).toEqual({ kind: "open", event });
	});

	test("an older event waits while it loads, then opens", () => {
		expect(openedEvent("winter-welcome", undefined, undefined)).toEqual({ kind: "loading" });
		expect(openedEvent("winter-welcome", undefined, event)).toEqual({ kind: "open", event });
	});

	test("a removed event is unavailable, and no link opens nothing", () => {
		expect(openedEvent("winter-welcome", undefined, null)).toEqual({ kind: "unavailable" });
		expect(openedEvent(null, undefined, undefined)).toEqual({ kind: "closed" });
	});
});
