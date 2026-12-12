import { describe, expect, test } from "bun:test";
import { eventNumbers, eventSegments, staffing } from "../lib/event-list";

function event(title: string, date: string, startTime = "10:00") {
	return { title, date, startTime, spotsTotal: 4, spotsAvailable: 4, pendingCount: 0 };
}

describe("splitting the events list into Upcoming and Past", () => {
	const today = "2026-03-10";

	const events = [
		event("Winter Mixer", "2026-02-03"),
		event("Last Week's Fair", "2026-03-03"),
		event("Morning Tour", "2026-03-10", "09:00"),
		event("Career Fair", "2026-03-10", "13:00"),
		event("Spring Gala", "2026-04-01"),
	];

	test("today's events count as upcoming, soonest first", () => {
		expect(eventSegments(events, today).Upcoming.map((item) => item.title)).toEqual([
			"Morning Tour",
			"Career Fair",
			"Spring Gala",
		]);
	});

	test("past events are listed most recent first", () => {
		expect(eventSegments(events, today).Past.map((item) => item.title)).toEqual([
			"Last Week's Fair",
			"Winter Mixer",
		]);
	});
});

describe("an event row's staffing", () => {
	test("labels scheduled spots and fills the bar by them", () => {
		expect(
			staffing({ spotsTotal: 5, spotsAvailable: 2, pendingCount: 0 }),
		).toEqual({ label: "3 of 5 scheduled", filled: 60, pending: null });
	});

	test("names pending signups separately so they don't read as filled", () => {
		expect(
			staffing({ spotsTotal: 4, spotsAvailable: 4, pendingCount: 2 }).pending,
		).toBe("2 pending");
	});

	test("a full event fills the bar", () => {
		expect(staffing({ spotsTotal: 3, spotsAvailable: 0, pendingCount: 1 })).toEqual({
			label: "3 of 3 scheduled",
			filled: 100,
			pending: "1 pending",
		});
	});
});

describe("the numbers an event page leads with", () => {
	test("counts scheduled and pending signups and the open spots", () => {
		expect(
			eventNumbers({ spotsAvailable: 1 }, [
				{ status: "SCHEDULED" },
				{ status: "SCHEDULED" },
				{ status: "PENDING" },
			]),
		).toEqual([
			{ label: "Scheduled", value: 2 },
			{ label: "Pending", value: 1 },
			{ label: "Open", value: 1 },
		]);
	});
});
