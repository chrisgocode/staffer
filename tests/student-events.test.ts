import { describe, expect, test } from "bun:test";
import { eventWeekDates, formatCalendarDate, moveEventDay } from "../lib/event-calendar";
import {
	calendarEvents,
	openedEvent,
	pastEventsShown,
	pastEventsToPrepare,
	recentEventsFrom,
} from "../lib/student-events";

describe("which events a student's screen loads", () => {
	test("a month starting mid-week loads from the Monday of its first week", () => {
		expect(recentEventsFrom("2026-04-20")).toBe("2026-03-30");
		expect(recentEventsFrom("2026-04-02")).toBe("2026-03-30");
		expect(recentEventsFrom("2026-01-01")).toBe("2025-12-29");
		expect(recentEventsFrom("2026-06-30")).toBe("2026-06-01");
	});

	test("this month and later ones need no past events", () => {
		expect(pastEventsShown("2026-03-30", new Date(2026, 3, 1))).toBeNull();
		expect(pastEventsShown("2026-03-30", new Date(2026, 4, 1))).toBeNull();
	});

	test("the month before this one stops where the recent events begin", () => {
		expect(pastEventsShown("2026-03-30", new Date(2026, 2, 1))).toEqual({
			startDate: "2026-02-23",
			endDate: "2026-03-29",
		});
	});

	test("an earlier month loads its own full weeks", () => {
		expect(pastEventsShown("2026-03-30", new Date(2026, 0, 15))).toEqual({
			startDate: "2025-12-29",
			endDate: "2026-02-01",
		});
	});

	test("the month before the one on screen is prepared, so going back is instant", () => {
		expect(pastEventsToPrepare("2026-03-30", new Date(2026, 3, 20))).toEqual({
			startDate: "2026-02-23",
			endDate: "2026-03-29",
		});

		expect(pastEventsToPrepare("2026-03-30", new Date(2026, 0, 31))).toEqual({
			startDate: "2025-12-01",
			endDate: "2026-01-04",
		});

		expect(pastEventsToPrepare("2026-03-30", new Date(2026, 5, 1))).toBeNull();
	});

	test("every day in the week and month on screen is loaded, however far back", () => {
		const missing: string[] = [];

		for (let daysBack = 0; daysBack < 1500; daysBack++) {
			const date = moveEventDay(new Date(2028, 3, 20), -daysBack);
			const past = pastEventsShown("2028-03-27", date);

			const monthDays = Array.from({ length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() }, (_, index) =>
				new Date(date.getFullYear(), date.getMonth(), index + 1),
			);

			for (const day of [...eventWeekDates(date), ...monthDays]) {
				const shown = formatCalendarDate(day);
				const loaded = past !== null && past.startDate <= shown && shown <= past.endDate;

				if (shown < "2028-03-27" && !loaded) missing.push(shown);
			}
		}

		expect(missing).toEqual([]);
	});

	test("events on one day are listed by start time, then end time", () => {
		const lunch = { id: "lunch", startTime: "12:00", endTime: "13:00" };
		const longBreakfast = { id: "long breakfast", startTime: "08:00", endTime: "11:00" };
		const breakfast = { id: "breakfast", startTime: "08:00", endTime: "09:00" };
		const past = { id: "past", startTime: "10:00", endTime: "11:00" };

		expect(calendarEvents([lunch, longBreakfast, breakfast], [past]).map((event) => event.id)).toEqual([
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
