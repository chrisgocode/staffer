import { describe, expect, test } from "bun:test";
import { coverage } from "../lib/coverage";

const shifts = [
	{ userId: "maya", dayOfWeek: 0, startTime: "09:00", endTime: "10:00" },
	{ userId: "jo", dayOfWeek: 0, startTime: "09:30", endTime: "11:00" },
	{ userId: "maya", dayOfWeek: 0, startTime: "10:00", endTime: "10:15" },
	{ userId: "jo", dayOfWeek: 2, startTime: "20:00", endTime: "21:00" },
];

describe("coverage", () => {
	test("has a row per half hour from 8 AM to the 8:30 PM slot, each with Mon–Fri cells", () => {
		const rows = coverage(shifts);

		expect(rows).toHaveLength(26);
		expect(rows[0].time).toBe("08:00");
		expect(rows.at(-1)?.time).toBe("20:30");
		expect(rows[0].cells.map((cell) => cell.day)).toEqual([0, 1, 2, 3, 4]);
	});

	test("counts the students on shift during each half hour", () => {
		const monday = coverage(shifts).map((row) => [row.time, row.cells[0].count]);

		expect(monday.slice(1, 7)).toEqual([
			["08:30", 0],
			["09:00", 1],
			["09:30", 2],
			["10:00", 2],
			["10:30", 1],
			["11:00", 0],
		]);
	});

	test("counts a student once even with two shifts in the same half hour", () => {
		const twoShifts = coverage([
			{ userId: "maya", dayOfWeek: 1, startTime: "09:00", endTime: "09:15" },
			{ userId: "maya", dayOfWeek: 1, startTime: "09:15", endTime: "09:30" },
		]);

		expect(twoShifts[2].cells[1].count).toBe(1);
	});

	test("marks cells with no one scheduled as zero", () => {
		const rows = coverage(shifts);

		expect(rows[0].cells[0]).toEqual({ day: 0, count: 0, zero: true });
		expect(rows[2].cells[0]).toEqual({ day: 0, count: 1, zero: false });
		expect(rows[25].cells[2]).toEqual({ day: 2, count: 1, zero: false });
		expect(rows[25].cells[3]).toEqual({ day: 3, count: 0, zero: true });
	});

	test("with no shifts every cell is zero", () => {
		const cells = coverage([]).flatMap((row) => row.cells);

		expect(cells).toHaveLength(130);
		expect(cells.every((cell) => cell.zero)).toBe(true);
	});
});
