import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { newBackend, rejectionOf, signIn } from "./support/convex";

async function freshStudent() {
	const t = newBackend();
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

	return { t, student };
}

describe("a student's first-run checklist", () => {
	test("starts with nothing uploaded, saved, fetched or skipped", async () => {
		const { student } = await freshStudent();

		expect(await student.as.query(api.users.getFirstRunChecklist, {})).toEqual({
			schedule: undefined,
			savedPreferenceSemesters: [],
			calendarFetchedAt: undefined,
			dismissedChecklistSteps: [],
		});
	});

	test("records the first fetch of the student's calendar feed and keeps it", async () => {
		const { t, student } = await freshStudent();

		const { token } = await student.as.mutation(api.calendar.generateCalendarToken, {});

		await t.fetch(`/calendar/${token}.ics`);
		const first = (await student.as.query(api.users.getFirstRunChecklist, {}))?.calendarFetchedAt;

		await t.fetch(`/calendar/${token}.ics`);
		const second = (await student.as.query(api.users.getFirstRunChecklist, {}))?.calendarFetchedAt;

		expect(first).toBeNumber();
		expect(second).toBe(first);
	});

	test("ignores a fetch with an unknown token", async () => {
		const { t, student } = await freshStudent();

		await t.fetch("/calendar/not-a-real-token.ics");

		expect(
			(await student.as.query(api.users.getFirstRunChecklist, {}))?.calendarFetchedAt,
		).toBeUndefined();
	});

	test("remembers a skipped step once", async () => {
		const { student } = await freshStudent();

		await student.as.mutation(api.users.skipChecklistStep, { step: "calendar" });
		await student.as.mutation(api.users.skipChecklistStep, { step: "calendar" });

		expect(
			(await student.as.query(api.users.getFirstRunChecklist, {}))?.dismissedChecklistSteps,
		).toEqual(["calendar"]);
	});

	test("lists the semesters the student saved preferences for", async () => {
		const { student } = await freshStudent();
		const open = { isFullDayOff: false, timeBlocks: [] };

		await student.as.mutation(api.users.updateSchedulePreferences, {
			semester: "Fall 2026",
			preferences: { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open },
		});

		expect(
			(await student.as.query(api.users.getFirstRunChecklist, {}))?.savedPreferenceSemesters,
		).toEqual(["Fall 2026"]);
	});

	test("is not shown to an admin", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

		expect(await admin.as.query(api.users.getFirstRunChecklist, {})).toBeNull();
		expect(
			await rejectionOf(admin.as.mutation(api.users.skipChecklistStep, { step: "schedule" })),
		).toBe("Only students have a first-run checklist");
	});
});
