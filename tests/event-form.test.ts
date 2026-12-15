import { describe, expect, test } from "bun:test";
import {
	type EventFormAction,
	type EventFormValues,
	blankEventForm,
	eventFormSubmission,
	eventFormTransition,
	eventFormValuesOf,
	eventFormView,
	initialEventFormState,
} from "../lib/event-form";

const careerFair: EventFormValues = {
	title: "Career Fair",
	description: "Meet employers",
	date: "2026-04-01",
	startTime: "09:00",
	endTime: "12:00",
	location: "Gym",
	spotsTotal: "15",
};

function run(values: EventFormValues, ...actions: EventFormAction[]) {
	return actions.reduce(eventFormTransition, initialEventFormState(values));
}

describe("an event form's validation", () => {
	test("accepts an event that ends after it starts with a positive spot count", () => {
		expect(eventFormSubmission(careerFair)).toEqual({
			kind: "valid",
			event: {
				title: "Career Fair",
				description: "Meet employers",
				date: "2026-04-01",
				startTime: "09:00",
				endTime: "12:00",
				location: "Gym",
				spotsTotal: 15,
			},
		});
	});

	test("refuses an end time before the start time", () => {
		expect(eventFormSubmission({ ...careerFair, endTime: "08:30" })).toEqual({
			kind: "invalid",
			message: "Event end time must be after start time",
		});
	});

	test("refuses an end time equal to the start time", () => {
		expect(eventFormSubmission({ ...careerFair, endTime: "09:00" })).toEqual({
			kind: "invalid",
			message: "Event end time must be after start time",
		});
	});

	test.each(["0", "-3", "", "2.5", "many"])(
		"refuses %p as the number of spots",
		(spotsTotal) => {
			expect(eventFormSubmission({ ...careerFair, spotsTotal })).toEqual({
				kind: "invalid",
				message: "Total spots must be a whole number greater than 0",
			});
		},
	);

	test("reports the end time problem before the spots problem", () => {
		expect(
			eventFormSubmission({ ...careerFair, endTime: "09:00", spotsTotal: "0" }),
		).toEqual({
			kind: "invalid",
			message: "Event end time must be after start time",
		});
	});
});

describe("an event form while it saves", () => {
	test("can be submitted before anything is sent", () => {
		expect(eventFormView(run(careerFair)).canSubmit).toBe(true);
		expect(eventFormView(run(careerFair)).isSaving).toBe(false);
	});

	test("shows a saving state that disables submit and closing", () => {
		const view = eventFormView(run(careerFair, { type: "saveStarted" }));

		expect(view.isSaving).toBe(true);
		expect(view.canSubmit).toBe(false);
		expect(view.canDismiss).toBe(false);
	});

	test("keeps everything typed when the server rejects the event", () => {
		const state = run(
			careerFair,
			{ type: "fieldChanged", field: "title", value: "Spring Career Fair" },
			{ type: "saveStarted" },
			{ type: "saveRejected" },
		);

		expect(state.values).toEqual({ ...careerFair, title: "Spring Career Fair" });
		expect(eventFormView(state).canSubmit).toBe(true);
		expect(eventFormView(state).canDismiss).toBe(true);
	});

	test("goes back to the blank form it started from once the server accepts", () => {
		const state = run(
			blankEventForm(),
			{ type: "fieldChanged", field: "title", value: "Career Fair" },
			{ type: "saveStarted" },
			{ type: "saveAccepted" },
		);

		expect(state.values).toEqual(blankEventForm());
		expect(eventFormView(state).isSaving).toBe(false);
	});

	test("ignores a second save while one is in flight", () => {
		const saving = run(careerFair, { type: "saveStarted" });

		expect(eventFormTransition(saving, { type: "saveStarted" })).toBe(saving);
	});
});

describe("a blank event form", () => {
	test("starts with every field empty", () => {
		expect(blankEventForm()).toEqual({
			title: "",
			description: "",
			date: "",
			startTime: "",
			endTime: "",
			location: "",
			spotsTotal: "",
		});
	});
});

describe("an edit form", () => {
	test("starts from the event's current details", () => {
		expect(
			eventFormValuesOf({
				title: "Career Fair",
				description: undefined,
				date: "2026-04-01",
				startTime: "09:00",
				endTime: "12:00",
				location: "Gym",
				spotsTotal: 15,
			}),
		).toEqual({ ...careerFair, description: "" });
	});
});

test("time fields use quarter hours while keeping an existing off-grid time editable", () => {
	expect(eventFormView(initialEventFormState(blankEventForm())).startStep).toBe(900);
	const legacy = initialEventFormState({ ...careerFair, startTime: "09:05" });
	expect(eventFormView(legacy).startStep).toBe(60);
	expect(
		eventFormView(
			eventFormTransition(legacy, {
				type: "fieldChanged",
				field: "startTime",
				value: "08:45",
			}),
		).startStep,
	).toBe(900);
});
