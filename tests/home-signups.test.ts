import { expect, test } from "bun:test";
import { capacity, needsStaff, tracker } from "../lib/home-signups";

const open = {
	_id: "open",
	date: "2026-03-08",
	startTime: "10:00",
	spotsAvailable: 2,
	spotsTotal: 5,
};

test("Sunday and Monday fall into different New York weeks across daylight saving", () => {
	const monday = { ...open, _id: "monday", date: "2026-03-09" };

	const events = [
		monday,
		{ ...open, spotsAvailable: 0 },
		open,
		{ ...open, _id: "mine" },
		{ ...open, date: "2026-03-07" },
	];

	const mine = [{ eventId: "mine" }];
	expect(needsStaff(events, mine, "2026-03-08", "This week")).toEqual([open]);
	expect(needsStaff(events, mine, "2026-03-08", "Next week")).toEqual([monday]);
	expect(needsStaff(events, mine, "2026-03-08", "Needs staff")).toEqual([
		open,
		monday,
	]);
});

test("capacity uses open spots without subtracting requests", () => {
	expect(capacity(open)).toEqual({ label: "2 of 5 spots left", filled: 60 });
	expect(capacity({ ...open, spotsAvailable: 1 }).label).toBe("1 of 5 spots left");
});

test("a requested spot is only scheduled after approval", () => {
	expect(tracker("PENDING")).toEqual({
		scheduled: false,
		label: "Awaiting approval",
	});
	expect(tracker("SCHEDULED")).toEqual({ scheduled: true, label: "Confirmed" });
});
