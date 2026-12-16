import { describe, expect, test } from "bun:test";
import { calendarClient } from "../lib/calendar-client";

describe("which calendar app fetched a student's calendar feed", () => {
	test("Google Calendar's importer", () => {
		expect(calendarClient("Google-Calendar-Importer")).toBe("google");
	});

	test("Apple Calendar on an iPhone and on a Mac", () => {
		expect(calendarClient("iOS/17.4.1 (21E236) dataaccessd/1.0")).toBe("apple");
		expect(calendarClient("macOS/14.4 (23E214) CalendarAgent/988")).toBe("apple");
	});

	test("Outlook and Exchange", () => {
		expect(calendarClient("Microsoft Office/16.0 (Windows NT 10.0; Microsoft Outlook 16.0.17531; Pro)")).toBe("outlook");
		expect(calendarClient("Microsoft.Exchange/15.20 (Windows NT 10.0; Win64; x64)")).toBe("outlook");
	});

	test("anything else, or no user agent at all, is other", () => {
		expect(calendarClient("Thunderbird/128.0")).toBe("other");
		expect(calendarClient(null)).toBe("other");
	});
});
