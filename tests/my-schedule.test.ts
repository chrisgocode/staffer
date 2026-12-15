import { expect, test } from "bun:test";
import { calendarDays, movePeriod, nextShiftDate, scheduleDay } from "../lib/my-schedule";

const mine = {
	dayOfWeek: 0,
	isCurrentUser: true,
	startTime: "14:00",
	endTime: "17:00",
};

const coworker = {
	...mine,
	isCurrentUser: false,
	startTime: "09:00",
	endTime: "12:00",
};

const event = {
	eventId: "panel",
	date: "2026-02-17",
	startTime: "12:30",
	endTime: "13:30",
	status: "PENDING",
};

const source = {
	shifts: [mine, coworker],
	holidays: [
		{ date: "2026-02-16", name: "Presidents Day", isSubstitution: false },
		{ date: "2026-02-17", name: "Makeup", isSubstitution: true },
	],
	events: [event],
	everyone: false,
};

test("a Monday-first strip labels closures, substitute days and weekend requests", () => {
	const days = calendarDays("2026-02-18", false, {
		...source,
		events: [{ ...event, date: "2026-02-22" }],
	});

	expect(days).toHaveLength(7);
	expect(days[0]).toMatchObject({
		date: "2026-02-16",
		label: "Presidents Day · Closed",
		working: false,
	});
	expect(days[1]).toMatchObject({
		date: "2026-02-17",
		label: "Makeup · Monday schedule",
		working: true,
	});
	expect(days[6]).toMatchObject({
		date: "2026-02-22",
		working: false,
		pending: true,
	});
});

test("the agenda keeps personal events, orders shifts and places Now between start times", () => {
	const today = "2026-02-17";
	const personal = scheduleDay(today, source, today + "T13:10");
	expect(personal.map((row) => row.kind)).toEqual(["event", "now", "shift"]);
	expect(
		scheduleDay(today, { ...source, everyone: true }, "2026-02-18T12:00").map(
			(row) => row.startTime,
		),
	).toEqual(["09:00", "12:30", "14:00"]);
	expect(scheduleDay("2026-02-16", source, "2026-02-18T12:00")).toEqual([]);
});

test("the month marks only scheduled work and stops at semester boundaries", () => {
	const semester = { startDate: "2026-02-17", endDate: "2026-02-25" };

	const days = calendarDays("2026-02-17", true, {
		...source,
		semester,
		events: [{ ...event, date: "2026-02-21", status: "SCHEDULED" }],
	});

	expect(days.filter((day) => day.working).map((day) => day.date)).toEqual([
		"2026-02-17",
		"2026-02-21",
		"2026-02-23",
	]);
	expect(movePeriod("2026-02-17", 1, false, semester)).toBe("2026-02-24");
	expect(movePeriod("2026-02-24", 1, false, semester)).toBeNull();
	expect(movePeriod("2026-02-17", -1, true, semester)).toBeNull();
});

test("the next shift skips closed days, coworkers and days past semester end", () => {
	const term = { startDate: "2026-02-01", endDate: "2026-02-22" };
	expect(nextShiftDate("2026-02-15", { ...source, semester: term })).toBe("2026-02-17");
	expect(nextShiftDate("2026-02-18", { ...source, semester: term })).toBeNull();
	expect(nextShiftDate("2026-02-15", { ...source, everyone: true, shifts: [coworker] })).toBeNull();
});

test("a student covering one coworker shift can jump to it without a recurring shift", () => {
	const coverage = [{ shiftId: "staff", date: "2026-03-09", userId: "me", userName: "Sam", isCurrentUser: true }];

	expect(nextShiftDate("2026-02-18", { ...source, shifts: [{ ...coworker, _id: "staff" }], coverage })).toBe("2026-03-09");
});
