import { describe, expect, test } from "bun:test";
import {
	type EventDialogAction,
	type EventDialogState,
	eventDialogSubmission,
	eventDialogTransition,
	eventDialogView,
	initialEventDialogState,
	eventTimeOptions,
} from "../lib/event-dialog-mode";

const student = { isStudent: true, hasSignup: false };
const studentWithSignup = { isStudent: true, hasSignup: true };

const studentWithScheduledSignup = {
	isStudent: true,
	hasSignup: true,
	signupStatus: "SCHEDULED",
} as const;

const studentWithPendingSignup = {
	isStudent: true,
	hasSignup: true,
	signupStatus: "PENDING",
} as const;

const staffMember = { isStudent: false, hasSignup: true };

const openEvent = { startTime: "10:00", endTime: "14:00", spotsAvailable: 3 };
const fullEvent = { ...openEvent, spotsAvailable: 0 };

function run(...actions: EventDialogAction[]): EventDialogState {
	return actions.reduce(eventDialogTransition, initialEventDialogState());
}

function fillSlot(index: number, startTime: string, endTime: string) {
	return [
		{ type: "timeslotChanged", index, field: "startTime", value: startTime },
		{ type: "timeslotChanged", index, field: "endTime", value: endTime },
	] satisfies EventDialogAction[];
}

const editedWithTwoSlots = run({
	type: "editPressed",
	signupTimeslots: [
		{ startTime: "10:00", endTime: "11:00" },
		{ startTime: "12:00", endTime: "13:00" },
	],
});

describe("a fresh event dialog", () => {
	test("has no signup action and one empty timeslot in the draft", () => {
		const state = initialEventDialogState();

		expect(state.signupAction).toBeNull();
		expect(
			state.timeslots.map(({ startTime, endTime }) => ({ startTime, endTime })),
		).toEqual([{ startTime: "", endTime: "" }]);
	});

	test("gives each call its own state so one dialog can't edit another's draft", () => {
		expect(initialEventDialogState()).not.toBe(initialEventDialogState());
	});
});

describe("the mode each viewer sees", () => {
	test("a student without a signup is filling in the sign up form", () => {
		expect(eventDialogView(run(), student, openEvent).mode).toBe("signUp");
	});

	test("a student with a signup is looking at their signup", () => {
		expect(eventDialogView(run(), studentWithSignup, openEvent).mode).toBe("viewSignup");
	});

	test("a student editing their signup is in edit mode", () => {
		expect(eventDialogView(editedWithTwoSlots, studentWithSignup, openEvent).mode).toBe(
			"edit",
		);
	});

	test("a student who pressed Cancel Signup is asked to confirm", () => {
		const state = run({ type: "cancelSignupPressed" });

		expect(eventDialogView(state, studentWithSignup, openEvent).mode).toBe(
			"confirmCancel",
		);
	});

	test("a non-student only ever sees the event, whatever they did", () => {
		for (const state of [
			run(),
			editedWithTwoSlots,
			run({ type: "cancelSignupPressed" }),
		]) {
			const view = eventDialogView(state, staffMember, openEvent);

			expect(view.mode).toBe("view");
			expect(view.showsAvailabilityForm).toBe(false);
			expect(view.showsSignupSummary).toBe(false);
			expect(view.showsBack).toBe(false);
		}
	});

	test("a signup action means nothing once the signup is gone", () => {
		const state = run({ type: "cancelSignupPressed" });

		const view = eventDialogView(state, student, openEvent);

		expect(view.mode).toBe("signUp");
		expect(view.showsSignupSummary).toBe(false);
	});
});

describe("what the dialog shows in each mode", () => {
	test("sign up shows the optional availability form, no Back, and the sign up button", () => {
		expect(eventDialogView(run(), student, openEvent)).toMatchObject({
			showsAvailabilityForm: true,
			availabilityHeading: "Select Your Availability (Optional)",
			showsSignupSummary: false,
			showsBack: false,
			submitLabel: "Sign Up for Event",
			submitEnabled: true,
		});
	});

	test("viewing a signup shows the summary with Cancel Signup and no form", () => {
		expect(eventDialogView(run(), studentWithSignup, openEvent)).toMatchObject({
			showsAvailabilityForm: false,
			showsSignupSummary: true,
			showsBack: false,
			cancelSignupLabel: "Cancel Signup",
			confirmingCancel: false,
		});
	});

	test("editing shows the update form with Back and the update button", () => {
		expect(
			eventDialogView(editedWithTwoSlots, studentWithSignup, openEvent),
		).toMatchObject({
			showsAvailabilityForm: true,
			availabilityHeading: "Update Your Availability",
			showsSignupSummary: false,
			showsBack: true,
			submitLabel: "Update Signup",
			submitEnabled: true,
		});
	});

	test("editing a scheduled signup warns that saving requests approval again", () => {
		expect(
			eventDialogView(editedWithTwoSlots, studentWithScheduledSignup, openEvent),
		).toMatchObject({
			reapprovalWarning:
				"You are scheduled for this event. Changing your times sends your signup back for approval and gives up your spot until an admin confirms it again.",
			submitLabel: "Update and Request Approval",
		});
	});

	test("editing a pending signup has no warning and keeps the plain update button", () => {
		expect(
			eventDialogView(editedWithTwoSlots, studentWithPendingSignup, openEvent),
		).toMatchObject({
			reapprovalWarning: null,
			submitLabel: "Update Signup",
		});
	});

	test("a scheduled signup shows no warning until the student starts editing", () => {
		for (const state of [run(), run({ type: "cancelSignupPressed" })]) {
			expect(
				eventDialogView(state, studentWithScheduledSignup, openEvent).reapprovalWarning,
			).toBeNull();
		}
	});

	test("signing up shows no warning", () => {
		expect(eventDialogView(run(), student, openEvent).reapprovalWarning).toBeNull();
	});

	test("confirming a cancellation keeps the summary and asks 'Are you sure?'", () => {
		const state = run({ type: "cancelSignupPressed" });

		expect(eventDialogView(state, studentWithSignup, openEvent)).toMatchObject({
			showsAvailabilityForm: false,
			showsSignupSummary: true,
			cancelSignupLabel: "Are you sure?",
			confirmingCancel: true,
		});
	});
});

describe("when submitting is enabled", () => {
	test("a full event cannot take another sign up", () => {
		expect(eventDialogView(run(), student, fullEvent)).toMatchObject({
			submitLabel: "Event Full",
			submitEnabled: false,
		});
	});

	test("a student who already signed up can still update on a full event", () => {
		expect(
			eventDialogView(editedWithTwoSlots, studentWithSignup, fullEvent),
		).toMatchObject({ submitLabel: "Update Signup", submitEnabled: true });
	});
});

describe("editing a signup", () => {
	test("starts the draft from the signup's own timeslots", () => {
		expect(
			editedWithTwoSlots.timeslots.map(({ startTime, endTime }) => ({
				startTime,
				endTime,
			})),
		).toEqual([
			{ startTime: "10:00", endTime: "11:00" },
			{ startTime: "12:00", endTime: "13:00" },
		]);
		expect(editedWithTwoSlots.signupAction).toBe("edit");
	});

	test("a signup that works the whole event starts from one empty timeslot", () => {
		const state = run({ type: "editPressed", signupTimeslots: [] });

		expect(
			state.timeslots.map(({ startTime, endTime }) => ({ startTime, endTime })),
		).toEqual([{ startTime: "", endTime: "" }]);
		expect(state.signupAction).toBe("edit");
	});

	test("can be chosen while a cancellation is awaiting confirmation", () => {
		const state = run(
			{ type: "cancelSignupPressed" },
			{ type: "editPressed", signupTimeslots: [] },
		);

		expect(state.signupAction).toBe("edit");
	});

	test("pressing Back leaves edit mode and discards the draft", () => {
		const state = run(
			{
				type: "editPressed",
				signupTimeslots: [{ startTime: "10:00", endTime: "11:00" }],
			},
			{ type: "backPressed" },
		);

		expect(state.signupAction).toBeNull();
		expect(
			state.timeslots.map(({ startTime, endTime }) => ({ startTime, endTime })),
		).toEqual([{ startTime: "", endTime: "" }]);
	});
});

describe("cancelling a signup", () => {
	test("pressing Cancel Signup asks for confirmation first", () => {
		expect(run({ type: "cancelSignupPressed" }).signupAction).toBe("confirmCancel");
	});

	test("once the cancellation goes through, the dialog starts over", () => {
		expect(run({ type: "cancelSignupPressed" }, { type: "cancelConfirmed" })).toEqual(
			initialEventDialogState(),
		);
	});

	test("a failed cancellation returns to looking at the signup", () => {
		const state = run({ type: "cancelSignupPressed" }, { type: "cancelFailed" });

		expect(eventDialogView(state, studentWithSignup, openEvent).mode).toBe("viewSignup");
	});
});

describe("leaving the dialog", () => {
	test("closing it mid-edit discards the action and the draft", () => {
		const state = run(
			{
				type: "editPressed",
				signupTimeslots: [{ startTime: "10:00", endTime: "11:00" }],
			},
			{ type: "closed" },
		);

		expect(state).toEqual(initialEventDialogState());
	});

	test("submitting a signup starts the dialog over", () => {
		const state = run(...fillSlot(0, "10:00", "11:00"), { type: "submitted" });

		expect(state).toEqual(initialEventDialogState());
	});
});

function times(state: EventDialogState) {
	return state.timeslots.map(({ startTime, endTime }) => [startTime, endTime]);
}

describe("changing the timeslot draft", () => {
	test("sets the start and end of one timeslot", () => {
		expect(times(run(...fillSlot(0, "10:30", "12:00")))).toEqual([["10:30", "12:00"]]);
	});

	test("a second timeslot can be added", () => {
		const state = run({ type: "timeslotAdded" });
		const view = eventDialogView(state, student, openEvent);

		expect(times(state)).toEqual([
			["", ""],
			["", ""],
		]);
		expect(view.canAddTimeslot).toBe(false);
		expect(view.canRemoveTimeslot).toBe(true);
	});

	test("a student can't have more than two timeslots", () => {
		const state = run({ type: "timeslotAdded" }, { type: "timeslotAdded" });

		expect(state.timeslots).toHaveLength(2);
	});

	test("a lone timeslot can't be removed", () => {
		const state = run({ type: "timeslotRemoved", index: 0 });
		const view = eventDialogView(state, student, openEvent);

		expect(state.timeslots).toHaveLength(1);
		expect(view.canAddTimeslot).toBe(true);
		expect(view.canRemoveTimeslot).toBe(false);
	});

	test("removing the first of two keeps the second's times", () => {
		const state = run(
			...fillSlot(0, "10:00", "11:00"),
			{ type: "timeslotAdded" },
			...fillSlot(1, "12:00", "13:00"),
			{ type: "timeslotRemoved", index: 0 },
		);

		expect(times(state)).toEqual([["12:00", "13:00"]]);
	});

	test("each timeslot keeps its own key through changes and removals", () => {
		const added = run({ type: "timeslotAdded" });
		const [first, second] = added.timeslots;

		const removedFirst = run(
			{ type: "timeslotAdded" },
			...fillSlot(1, "12:00", "13:00"),
			{ type: "timeslotRemoved", index: 0 },
		);

		expect(first.id).not.toBe(second.id);
		expect(removedFirst.timeslots[0].id).toBe(second.id);
	});

	test("a timeslot added after a removal doesn't reuse the removed one's key", () => {
		const twoSlots = run({ type: "timeslotAdded" });
		const removedId = twoSlots.timeslots[1].id;

		const readded = run(
			{ type: "timeslotAdded" },
			{ type: "timeslotRemoved", index: 1 },
			{ type: "timeslotAdded" },
		);

		expect(readded.timeslots[1].id).not.toBe(removedId);
	});
});

describe("what submitting does", () => {
	test("a non-student can't submit anything", () => {
		expect(eventDialogSubmission(run(), staffMember, openEvent)).toBeNull();
	});

	test("a student looking at their signup can't submit anything", () => {
		expect(eventDialogSubmission(run(), studentWithSignup, openEvent)).toBeNull();
	});

	test("a full event blocks a new sign up", () => {
		expect(eventDialogSubmission(run(), student, fullEvent)).toEqual({
			kind: "blocked",
			problem: "eventFull",
		});
	});

	test("a student who left the form empty works the whole event", () => {
		expect(eventDialogSubmission(run(), student, openEvent)).toEqual({
			kind: "signUp",
			timeslots: [{ startTime: "10:00", endTime: "14:00" }],
		});
	});

	test("a student signs up with the timeslots they filled in", () => {
		const state = run(
			...fillSlot(0, "10:00", "11:00"),
			{ type: "timeslotAdded" },
			...fillSlot(1, "12:00", "13:30"),
		);

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "signUp",
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:30" },
			],
		});
	});

	test("an incomplete specific time cannot silently request the whole event", () => {
		const state = run({
			type: "timeslotChanged",
			index: 0,
			field: "startTime",
			value: "10:00",
		});

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "blocked",
			problem: "invalidTimeRange",
		});
	});

	test("updating a signup sends the edited timeslots", () => {
		const state = run(
			{
				type: "editPressed",
				signupTimeslots: [{ startTime: "10:00", endTime: "11:00" }],
			},
			...fillSlot(0, "11:00", "12:00"),
		);

		expect(eventDialogSubmission(state, studentWithSignup, openEvent)).toEqual({
			kind: "update",
			timeslots: [{ startTime: "11:00", endTime: "12:00" }],
		});
	});

	test("updating still works on a full event", () => {
		const state = run({ type: "editPressed", signupTimeslots: [] });

		expect(eventDialogSubmission(state, studentWithSignup, fullEvent)).toEqual({
			kind: "update",
			timeslots: [{ startTime: "10:00", endTime: "14:00" }],
		});
	});

	test("a timeslot that starts before the event is blocked", () => {
		const state = run(...fillSlot(0, "09:00", "11:00"));

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "blocked",
			problem: "invalidTimeRange",
		});
	});

	test("a timeslot that ends after the event is blocked", () => {
		const state = run(...fillSlot(0, "13:00", "15:00"));

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "blocked",
			problem: "invalidTimeRange",
		});
	});

	test("a timeslot that ends before it starts is blocked", () => {
		const state = run(...fillSlot(0, "12:00", "11:00"));

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "blocked",
			problem: "invalidTimeRange",
		});
	});

	test("a timeslot that fills the whole event is fine", () => {
		const state = run(...fillSlot(0, "10:00", "14:00"));

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "signUp",
			timeslots: [{ startTime: "10:00", endTime: "14:00" }],
		});
	});

	test("two overlapping timeslots are blocked", () => {
		const state = run(
			...fillSlot(0, "10:00", "12:00"),
			{ type: "timeslotAdded" },
			...fillSlot(1, "11:00", "13:00"),
		);

		expect(eventDialogSubmission(state, student, openEvent)).toEqual({
			kind: "blocked",
			problem: "overlappingTimeslots",
		});
	});

	test("two timeslots that only touch are fine", () => {
		const state = run(
			...fillSlot(0, "10:00", "12:00"),
			{ type: "timeslotAdded" },
			...fillSlot(1, "12:00", "13:00"),
		);

		expect(eventDialogSubmission(state, student, openEvent)).toMatchObject({
			kind: "signUp",
		});
	});
});

test("specific time options use quarter hours inside the event", () => {
	expect(eventTimeOptions({ startTime: "10:04", endTime: "10:55" })).toEqual([
		"10:15",
		"10:30",
		"10:45",
	]);
});

test("specific times survive a rejected request and switching to whole event", () => {
	const draft = run(
		{ type: "chooseAvailability", specific: true },
		...fillSlot(0, "11:00", "11:45"),
		{ type: "saveStarted" },
		{ type: "saveRejected" },
	);

	expect(eventDialogSubmission(draft, student, openEvent)).toEqual({
		kind: "signUp",
		timeslots: [{ startTime: "11:00", endTime: "11:45" }],
	});

	const whole = eventDialogTransition(draft, {
		type: "chooseAvailability",
		specific: false,
	});

	expect(eventDialogSubmission(whole, student, openEvent)).toEqual({
		kind: "signUp",
		timeslots: [{ startTime: "10:00", endTime: "14:00" }],
	});
});
