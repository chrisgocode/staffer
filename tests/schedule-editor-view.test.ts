import { describe, expect, test } from "bun:test";
import { scheduleEditorView } from "../lib/schedule-editor-view";

const spring = { semester: "Spring 2026" };
const aPublishedSchedule = { shifts: [] };
const aStaffMember = { name: "Avery" };

describe("staff schedule editor view", () => {
	test("is loading until the semesters have answered", () => {
		expect(
			scheduleEditorView({
				semesters: undefined,
				schedule: undefined,
				draft: null,
				staff: undefined,
			}).status,
		).toBe("loading");
	});

	test("shows the empty state when there are no semesters, even though the schedule query is skipped", () => {
		expect(
			scheduleEditorView({
				semesters: [],
				schedule: undefined,
				draft: null,
				staff: [aStaffMember],
			}).status,
		).toBe("noSemesters");
	});

	test("shows the empty state when there are no semesters and no staff yet", () => {
		expect(
			scheduleEditorView({
				semesters: [],
				schedule: undefined,
				draft: null,
				staff: undefined,
			}).status,
		).toBe("noSemesters");
	});

	test("the empty state says semesters arrive from the BU registrar import", () => {
		const view = scheduleEditorView({
			semesters: [],
			schedule: undefined,
			draft: null,
			staff: [],
		});

		expect(view).toEqual({
			status: "noSemesters",
			heading: "No semesters yet",
			message:
				"Semesters arrive from the BU registrar import. Once one is imported, you can build its weekly staff schedule here.",
		});
	});

	test("is loading while the chosen semester's schedule is still on its way", () => {
		expect(
			scheduleEditorView({
				semesters: [spring],
				schedule: undefined,
				draft: null,
				staff: [aStaffMember],
			}).status,
		).toBe("loading");
	});

	test("is loading while the staff list is still on its way", () => {
		expect(
			scheduleEditorView({
				semesters: [spring],
				schedule: aPublishedSchedule,
				draft: null,
				staff: undefined,
			}).status,
		).toBe("loading");
	});

	test("is ready once a semester has a published schedule", () => {
		expect(
			scheduleEditorView({
				semesters: [spring],
				schedule: aPublishedSchedule,
				draft: null,
				staff: [aStaffMember],
			}).status,
		).toBe("ready");
	});

	test("is ready, not loading, for a semester that has no published schedule yet", () => {
		expect(
			scheduleEditorView({
				semesters: [spring],
				schedule: null,
				draft: null,
				staff: [],
			}).status,
		).toBe("ready");
	});

	test("the ready header shows only the semester picker, with no week navigation or publish", () => {
		const view = scheduleEditorView({
			semesters: [spring],
			schedule: null,
			draft: null,
			staff: [],
		});

		expect(view).toEqual({
			status: "ready",
			headerNote: "The weekly pattern that repeats all semester.",
			headerControls: ["semesterPicker"],
		});
	});

	test("is loading while the server draft is pending", () => {
		expect(
			scheduleEditorView({
				semesters: [spring],
				schedule: null,
				draft: undefined,
				staff: [],
			}).status,
		).toBe("loading");
	});
});
