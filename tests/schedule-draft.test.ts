import { describe, expect, test } from "bun:test";
import {
	draftBarView,
	editedByLabel,
	reviewLine,
	summarizeDraft,
	withShownIds,
} from "../lib/schedule-draft";

function shift(userName: string, dayOfWeek: number, startTime: string, endTime: string) {
	return { userId: userName.toLowerCase(), userName, dayOfWeek, startTime, endTime };
}

const samMonday = shift("Sam", 0, "09:00", "11:00");
const samWednesday = shift("Sam", 2, "13:00", "15:00");
const caraTuesday = shift("Cara", 1, "10:00", "12:00");

describe("the draft summary", () => {
	test("a draft that matches the published schedule has no changes", () => {
		const summary = summarizeDraft([caraTuesday, samMonday], [samMonday, caraTuesday]);

		expect(summary).toEqual({ added: [], changed: [], removed: [], total: 0 });
	});

	test("a shift only the draft has is added", () => {
		const summary = summarizeDraft([samMonday, caraTuesday], [samMonday]);

		expect(summary.added).toEqual([caraTuesday]);
		expect(summary.total).toBe(1);
	});

	test("a shift only the published schedule has is removed", () => {
		const summary = summarizeDraft([samMonday], [samMonday, caraTuesday]);

		expect(summary.removed).toEqual([caraTuesday]);
		expect(summary.total).toBe(1);
	});

	test("a shift moved to other times is one change, not an add and a remove", () => {
		const resized = shift("Sam", 0, "09:00", "12:00");

		const summary = summarizeDraft([resized], [samMonday]);

		expect(summary.changed).toEqual([{ before: samMonday, after: resized }]);
		expect(summary.added).toEqual([]);
		expect(summary.removed).toEqual([]);
		expect(summary.total).toBe(1);
	});

	test("a shift moved to another day counts as changed", () => {
		const movedToFriday = shift("Sam", 4, "09:00", "11:00");

		const summary = summarizeDraft([movedToFriday, samWednesday], [samMonday, samWednesday]);

		expect(summary.changed).toEqual([{ before: samMonday, after: movedToFriday }]);
		expect(summary.total).toBe(1);
	});

	test("shifts for different students are never paired as a change", () => {
		const caraMonday = shift("Cara", 0, "09:00", "11:00");

		const summary = summarizeDraft([caraMonday], [samMonday]);

		expect(summary.added).toEqual([caraMonday]);
		expect(summary.removed).toEqual([samMonday]);
		expect(summary.changed).toEqual([]);
		expect(summary.total).toBe(2);
	});

	test("a student with more shifts in the draft than before gets the extra ones as added", () => {
		const resized = shift("Sam", 0, "09:00", "12:00");

		const summary = summarizeDraft([resized, samWednesday], [samMonday]);

		expect(summary.changed).toEqual([{ before: samMonday, after: resized }]);
		expect(summary.added).toEqual([samWednesday]);
		expect(summary.total).toBe(2);
	});

	test("two identical shifts are matched one for one", () => {
		const summary = summarizeDraft([samMonday, samMonday], [samMonday]);

		expect(summary.added).toEqual([samMonday]);
		expect(summary.total).toBe(1);
	});

	test("an empty draft over a published schedule removes every shift", () => {
		const summary = summarizeDraft([], [samMonday, caraTuesday]);

		expect(summary.removed).toHaveLength(2);
		expect(summary.total).toBe(2);
	});

	test("the first schedule of a semester is all added", () => {
		const summary = summarizeDraft([samMonday, caraTuesday], []);

		expect(summary.added).toHaveLength(2);
		expect(summary.total).toBe(2);
	});
});

describe("the draft bar", () => {
	const none = { added: [], changed: [], removed: [], total: 0 };
	const three = { added: [samMonday, samWednesday, caraTuesday], changed: [], removed: [], total: 3 };

	test("says how many changes are unpublished and offers Review, Publish and Discard", () => {
		expect(draftBarView({ summary: three, hasDraft: true, isSaving: false })).toEqual({
			headline: "3 unpublished changes",
			canReview: true,
			canPublish: true,
			canDiscard: true,
		});
	});

	test("one change reads in the singular", () => {
		const one = { ...none, added: [samMonday], total: 1 };

		expect(draftBarView({ summary: one, hasDraft: true, isSaving: false }).headline).toBe(
			"1 unpublished change",
		);
	});

	test("a draft with no changes can only be discarded", () => {
		expect(draftBarView({ summary: none, hasDraft: true, isSaving: false })).toEqual({
			headline: "No unpublished changes",
			canReview: false,
			canPublish: false,
			canDiscard: true,
		});
	});

	test("while edits are still being saved nothing can be published or discarded", () => {
		expect(draftBarView({ summary: three, hasDraft: true, isSaving: true })).toEqual({
			headline: "3 unpublished changes",
			canReview: true,
			canPublish: false,
			canDiscard: false,
		});
	});

	test("with no draft saved there is nothing to discard", () => {
		expect(draftBarView({ summary: three, hasDraft: false, isSaving: false }).canDiscard).toBe(
			false,
		);
	});
});

describe("who edited the draft and when", () => {
	const editedAt = Date.parse("2026-03-02T15:00:00Z");
	const minutesLater = (minutes: number) => editedAt + minutes * 60_000;

	test("a moment ago", () => {
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(0))).toBe(
			"Edited by Alex · just now",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(0.9))).toBe(
			"Edited by Alex · just now",
		);
	});

	test("minutes", () => {
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(1))).toBe(
			"Edited by Alex · 1 min ago",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(2))).toBe(
			"Edited by Alex · 2 min ago",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(59))).toBe(
			"Edited by Alex · 59 min ago",
		);
	});

	test("hours and days", () => {
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(60))).toBe(
			"Edited by Alex · 1 hr ago",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(5 * 60 + 30))).toBe(
			"Edited by Alex · 5 hr ago",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(24 * 60))).toBe(
			"Edited by Alex · 1 day ago",
		);
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, minutesLater(3 * 24 * 60))).toBe(
			"Edited by Alex · 3 days ago",
		);
	});

	test("a clock slightly behind the server still reads as just now", () => {
		expect(editedByLabel({ name: "Alex", updatedAt: editedAt }, editedAt - 5000)).toBe(
			"Edited by Alex · just now",
		);
	});
});

describe("review lines", () => {
	test("name the student, the weekday and the times", () => {
		expect(reviewLine(samMonday)).toBe("Sam · Monday 9:00 AM - 11:00 AM");
		expect(reviewLine(shift("Cara", 4, "13:00", "17:30"))).toBe("Cara · Friday 1:00 PM - 5:30 PM");
	});
});

describe("a saved draft coming back from the server", () => {
	const shown = { ...samMonday, _id: "temp-1" };
	const saved = { ...samMonday, _id: "server-9" };

	test("keeps the id the editor already shows, so a drag that started before the save still finds its shift", () => {
		expect(withShownIds([saved], [shown])).toEqual([shown]);
	});

	test("keeps the server id for a shift the editor has never shown", () => {
		const other = { ...caraTuesday, _id: "server-10" };

		expect(withShownIds([saved, other], [shown])).toEqual([shown, other]);
	});

	test("gives each shown id to only one of two identical saved shifts", () => {
		const twin = { ...samMonday, _id: "server-11" };

		expect(withShownIds([saved, twin], [shown])).toEqual([shown, twin]);
	});
});
