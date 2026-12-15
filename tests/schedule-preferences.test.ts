import { describe, expect, test } from "bun:test";
import {
	defaultSchedulePreferences,
	shownPreferences,
	unsavedDays,
	withFullDayToggled,
	withTimeBlockAdded,
	withTimeBlockChanged,
	withTimeBlockRemoved,
} from "../lib/schedule-preferences";

const saved = {
	...defaultSchedulePreferences,
	tuesday: { isFullDayOff: false, timeBlocks: [{ start: "12:00", end: "14:00" }] },
	friday: { isFullDayOff: true, timeBlocks: [] },
};

describe("unsaved preference changes", () => {
	test("are none while the preferences match what is saved", () => {
		expect(unsavedDays(saved, saved)).toEqual([]);
		expect(unsavedDays(saved, structuredClone(saved))).toEqual([]);
	});

	test("name each day that differs from what is saved, Monday first", () => {
		const edited = {
			...saved,
			friday: withFullDayToggled(saved.friday),
			monday: withTimeBlockAdded(saved.monday),
		};

		expect(unsavedDays(saved, edited)).toEqual(["Monday", "Friday"]);
	});

	test("count a changed time block", () => {
		const edited = {
			...saved,
			tuesday: withTimeBlockChanged(saved.tuesday, 0, { end: "15:00" }),
		};

		expect(unsavedDays(saved, edited)).toEqual(["Tuesday"]);
	});

	test("clear when an edit is undone", () => {
		const added = withTimeBlockAdded(saved.wednesday);
		const edited = { ...saved, wednesday: withTimeBlockRemoved(added, 0) };

		expect(unsavedDays(saved, edited)).toEqual([]);
	});

	test("compare against no preferences when nothing is saved for the semester", () => {
		expect(unsavedDays(undefined, defaultSchedulePreferences)).toEqual([]);
		expect(unsavedDays(undefined, saved)).toEqual(["Tuesday", "Friday"]);
	});
});

describe("the preferences shown for a semester", () => {
	const edited = { ...saved, monday: withTimeBlockAdded(saved.monday) };

	test("are the draft while it belongs to that semester", () => {
		expect(shownPreferences({ "Fall 2026": saved }, { semester: "Fall 2026", preferences: edited }, "Fall 2026")).toBe(edited);
	});

	test("are the saved ones for another semester", () => {
		expect(
			shownPreferences({ "Spring 2027": saved }, { semester: "Fall 2026", preferences: edited }, "Spring 2027"),
		).toBe(saved);
	});

	test("are no preferences when nothing is saved", () => {
		expect(shownPreferences(undefined, null, "Fall 2026")).toBe(defaultSchedulePreferences);
	});
});
