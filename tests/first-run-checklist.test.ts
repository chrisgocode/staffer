import { describe, expect, test } from "bun:test";
import { checklistSteps, isChecklistFinished } from "../lib/first-run-checklist";

const freshStudent = {};

const readyStudent = {
	schedule: { current: { filename: "fall.pdf", classes: [] } },
	savedPreferenceSemesters: ["Fall 2026"],
	calendarFetchedAt: 1_700_000_000_000,
};

const states = (student: Parameters<typeof checklistSteps>[0]) =>
	checklistSteps(student).map((step) => [step.key, step.state]);

describe("the first-run checklist", () => {
	test("has every step to do for a fresh student", () => {
		expect(states(freshStudent)).toEqual([
			["schedule", "todo"],
			["preferences", "todo"],
			["calendar", "todo"],
		]);
		expect(isChecklistFinished(checklistSteps(freshStudent))).toBe(false);
	});

	test("marks each step done from the upload, saved preferences and a fetched calendar feed", () => {
		expect(states(readyStudent)).toEqual([
			["schedule", "done"],
			["preferences", "done"],
			["calendar", "done"],
		]);
		expect(isChecklistFinished(checklistSteps(readyStudent))).toBe(true);
	});

	test("shows a schedule that is still being read as in progress", () => {
		const reading = { schedule: { upload: { kind: "parsing" as const, filename: "fall.pdf" } } };

		expect(checklistSteps(reading)[0]).toMatchObject({
			state: "reading",
			detail: "Reading fall.pdf…",
		});
	});

	test("keeps the schedule step to do after a rejected upload", () => {
		const rejected = { schedule: { upload: { kind: "rejected" as const, message: "Not a PDF" } } };

		expect(checklistSteps(rejected)[0].state).toBe("todo");
	});

	test("does not count preferences until one semester is saved", () => {
		expect(checklistSteps({ savedPreferenceSemesters: [] })[1].state).toBe("todo");
	});

	test("finishes once every step is done or skipped", () => {
		const skippedTheRest = {
			schedule: readyStudent.schedule,
			dismissedChecklistSteps: ["preferences" as const, "calendar" as const],
		};

		expect(states(skippedTheRest)).toEqual([
			["schedule", "done"],
			["preferences", "skipped"],
			["calendar", "skipped"],
		]);
		expect(isChecklistFinished(checklistSteps(skippedTheRest))).toBe(true);
	});

	test("a finished step stays done even if it was skipped first", () => {
		expect(
			checklistSteps({ ...readyStudent, dismissedChecklistSteps: ["schedule"] })[0].state,
		).toBe("done");
	});
});
