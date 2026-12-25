import { describe, expect, test } from "bun:test";
import { scheduleEditorView } from "../lib/schedule-editor-view";

const loaded = {
	semesters: [{ semester: "Spring 2026" }],
	schedule: { shifts: [] },
	draft: null,
	staff: [{ name: "Avery" }],
};

describe("staff schedule editor view", () => {
	test.each([
		["the semesters", { semesters: undefined }],
		["the chosen semester's schedule", { schedule: undefined }],
		["the server draft", { draft: undefined }],
		["the staff list", { staff: undefined }],
	])("is loading while %s has not arrived", (_, waiting) => {
		expect(scheduleEditorView({ ...loaded, ...waiting })).toEqual({ status: "loading" });
	});

	test("with no semesters, says they arrive from the BU registrar import without waiting for the rest", () => {
		expect(
			scheduleEditorView({
				semesters: [],
				schedule: undefined,
				draft: undefined,
				staff: undefined,
			}),
		).toEqual({
			status: "noSemesters",
			heading: "No semesters yet",
			message:
				"Semesters arrive from the BU registrar import. Once one is imported, you can build its weekly staff schedule here.",
		});
	});

	test.each([
		["a published schedule", {}],
		["no published schedule yet", { schedule: null }],
	])("is ready with the semester picker for a semester with %s", (_, semester) => {
		expect(scheduleEditorView({ ...loaded, ...semester })).toEqual({
			status: "ready",
			headerNote: "The weekly pattern that repeats all semester.",
			headerControls: ["semesterPicker"],
		});
	});
});
