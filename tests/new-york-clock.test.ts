import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { dateInNewYork } from "../lib/read-only-schedule";
import { setNewYorkTime } from "./support/clock";

afterEach(() => {
	setSystemTime();
});

function now() {
	return new Date().toISOString();
}

describe("setting the clock from a New York wall-clock time", () => {
	test("reads naturally for a plain date", () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		expect(now()).toBe("2026-03-10T13:00:00.000Z");
	});

	test("follows the clock change when spring forward ends the standard-time winter", () => {
		setNewYorkTime("2026-03-07 23:30 New York");
		expect(now()).toBe("2026-03-08T04:30:00.000Z");

		setNewYorkTime("2026-03-08 01:59 New York");
		expect(now()).toBe("2026-03-08T06:59:00.000Z");

		setNewYorkTime("2026-03-08 03:00 New York");
		expect(now()).toBe("2026-03-08T07:00:00.000Z");

		setNewYorkTime("2026-03-08 09:00 New York");
		expect(now()).toBe("2026-03-08T13:00:00.000Z");
	});

	test("follows the clock change when fall back ends daylight time", () => {
		setNewYorkTime("2026-10-31 12:00 New York");
		expect(now()).toBe("2026-10-31T16:00:00.000Z");

		setNewYorkTime("2026-11-01 00:30 New York");
		expect(now()).toBe("2026-11-01T04:30:00.000Z");

		setNewYorkTime("2026-11-01 03:00 New York");
		expect(now()).toBe("2026-11-01T08:00:00.000Z");

		setNewYorkTime("2026-11-01 12:00 New York");
		expect(now()).toBe("2026-11-01T17:00:00.000Z");
	});

	test("takes the first of the two 1:30 ams when the clocks fall back", () => {
		setNewYorkTime("2026-11-01 01:30 New York");
		expect(now()).toBe("2026-11-01T05:30:00.000Z");
	});

	test("refuses a time that never happens when the clocks spring forward", () => {
		expect(() => setNewYorkTime("2026-03-08 02:30 New York")).toThrow(
			"2026-03-08 02:30 does not exist in New York",
		);
	});

	test("makes today in New York the wall-clock date, even when UTC is already tomorrow", () => {
		setNewYorkTime("2026-03-09 21:00 New York");
		expect(now()).toBe("2026-03-10T01:00:00.000Z");
		expect(dateInNewYork()).toBe("2026-03-09");
	});
});
