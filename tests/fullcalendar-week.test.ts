import { expect, test } from "bun:test";
import { columnPlacement, weekTime } from "../lib/fullcalendar-week";

test("a Friday shift stays on Friday at the same quarter hours in every browser time zone", () => {
	expect(
		columnPlacement(new Date(weekTime(4, "09:15")), new Date(weekTime(4, "13:45")), 5),
	).toEqual({
		column: 4,
		startTime: "09:15",
		endTime: "13:45",
	});
});

test("drawing overnight or past closing time cannot create a repeating shift", () => {
	expect(
		columnPlacement(new Date(weekTime(0, "09:00")), new Date(weekTime(1, "10:00")), 5),
	).toBeNull();
	expect(
		columnPlacement(new Date(weekTime(2, "20:15")), new Date(weekTime(2, "21:15")), 5),
	).toBeNull();
});

test("a seventh student's lane keeps its times and nothing lands past the last lane", () => {
	const start = new Date(weekTime(6, "10:00"));
	const end = new Date(weekTime(6, "12:30"));
	expect(columnPlacement(start, end, 7)).toEqual({
		column: 6,
		startTime: "10:00",
		endTime: "12:30",
	});
	expect(columnPlacement(start, end, 6)).toBeNull();
});
