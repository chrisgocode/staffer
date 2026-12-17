import { expect, test } from "bun:test";
import { weekTime, weekPlacement } from "../lib/fullcalendar-week";

test("a Friday shift stays on Friday at the same quarter hours in every browser time zone", () => {
	expect(weekPlacement(new Date(weekTime(4, "09:15")), new Date(weekTime(4, "13:45")))).toEqual({
		dayOfWeek: 4,
		startTime: "09:15",
		endTime: "13:45",
	});
});

test("drawing overnight or past closing time cannot create a repeating shift", () => {
	expect(weekPlacement(new Date(weekTime(0, "09:00")), new Date(weekTime(1, "10:00")))).toBeNull();
	expect(weekPlacement(new Date(weekTime(2, "20:15")), new Date(weekTime(2, "21:15")))).toBeNull();
});
