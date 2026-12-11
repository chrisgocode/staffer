import { describe, expect, test } from "bun:test";
import { formatTime, formatTimeRange } from "../lib/date-utils";

describe("time format", () => {
	test("a stored afternoon time shows as 2:00 PM", () => {
		expect(formatTime("14:00")).toBe("2:00 PM");
	});

	test("a stored morning time drops its leading zero", () => {
		expect(formatTime("09:05")).toBe("9:05 AM");
	});

	test("midnight shows as 12:00 AM and noon as 12:00 PM", () => {
		expect(formatTime("00:00")).toBe("12:00 AM");
		expect(formatTime("12:00")).toBe("12:00 PM");
	});

	test("a time range shows both ends as 12-hour times", () => {
		expect(formatTimeRange("10:00", "14:00")).toBe("10:00 AM – 2:00 PM");
	});
});
