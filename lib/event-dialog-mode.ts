import { type Timeslot, timeslotsOverlap } from "@/lib/timeslots";

export type EventDialogMode = "view" | "signUp" | "viewSignup" | "edit" | "confirmCancel";

export type SignupAction = "edit" | "confirmCancel";

export function eventDialogMode({
	isStudent,
	hasSignup,
	signupAction,
}: {
	isStudent: boolean;
	hasSignup: boolean;
	signupAction: SignupAction | null;
}): EventDialogMode {
	if (!isStudent) return "view";

	if (!hasSignup) return "signUp";

	return signupAction ?? "viewSignup";
}

export type DraftTimeslot = {
	id: number;
	startTime: string;
	endTime: string;
};

const MAX_TIMESLOTS = 2;

const REAPPROVAL_WARNING =
	"You are scheduled for this event. Changing your times sends your signup back for approval and gives up your spot until an admin confirms it again.";

export type EventDialogState = {
	specific: boolean;
	saving: boolean;
	signupAction: SignupAction | null;
	timeslots: DraftTimeslot[];
	nextTimeslotId: number;
};

export type EventDialogAction =
	| { type: "editPressed"; signupTimeslots: Timeslot[] }
	| { type: "chooseAvailability"; specific: boolean }
	| { type: "saveStarted" }
	| { type: "saveRejected" }
	| { type: "cancelSignupPressed" }
	| { type: "cancelConfirmed" }
	| { type: "cancelFailed" }
	| { type: "backPressed" }
	| { type: "submitted" }
	| { type: "closed" }
	| { type: "timeslotAdded" }
	| { type: "timeslotRemoved"; index: number }
	| {
			type: "timeslotChanged";
			index: number;
			field: "startTime" | "endTime";
			value: string;
	  };

export function initialEventDialogState(): EventDialogState {
	return {
		specific: false,
		saving: false,
		signupAction: null,
		timeslots: [{ id: 0, startTime: "", endTime: "" }],
		nextTimeslotId: 1,
	};
}

function startEditing(
	state: EventDialogState,
	signupTimeslots: Timeslot[],
): EventDialogState {
	const source =
		signupTimeslots.length > 0 ? signupTimeslots : [{ startTime: "", endTime: "" }];

	return {
		specific: signupTimeslots.length > 0,
		saving: false,
		signupAction: "edit",
		timeslots: source.map(({ startTime, endTime }, index) => ({
			id: state.nextTimeslotId + index,
			startTime,
			endTime,
		})),
		nextTimeslotId: state.nextTimeslotId + source.length,
	};
}

function addTimeslot(state: EventDialogState): EventDialogState {
	if (state.timeslots.length >= MAX_TIMESLOTS) return state;

	return {
		...state,
		timeslots: [
			...state.timeslots,
			{ id: state.nextTimeslotId, startTime: "", endTime: "" },
		],
		nextTimeslotId: state.nextTimeslotId + 1,
	};
}

function removeTimeslot(state: EventDialogState, removedIndex: number): EventDialogState {
	if (state.timeslots.length <= 1) return state;

	return {
		...state,
		timeslots: state.timeslots.filter((_, index) => index !== removedIndex),
	};
}

function changeTimeslot(
	state: EventDialogState,
	change: Extract<EventDialogAction, { type: "timeslotChanged" }>,
): EventDialogState {
	return {
		...state,
		specific: true,
		timeslots: state.timeslots.map((slot, index) =>
			index === change.index ? { ...slot, [change.field]: change.value } : slot,
		),
	};
}

export function eventDialogTransition(
	state: EventDialogState,
	action: EventDialogAction,
): EventDialogState {
	switch (action.type) {
		case "chooseAvailability":
			return { ...state, specific: action.specific };
		case "saveStarted":
			return { ...state, saving: true };
		case "saveRejected":
			return { ...state, saving: false };
		case "editPressed":
			return startEditing(state, action.signupTimeslots);
		case "cancelSignupPressed":
			return { ...state, signupAction: "confirmCancel" };
		case "cancelFailed":
			return { ...state, signupAction: null };
		case "cancelConfirmed":
		case "backPressed":
		case "submitted":
		case "closed":
			return initialEventDialogState();
		case "timeslotAdded":
			return addTimeslot(state);
		case "timeslotRemoved":
			return removeTimeslot(state, action.index);
		case "timeslotChanged":
			return changeTimeslot(state, action);
		default:
			return state;
	}
}

export type EventDialogViewer = {
	isStudent: boolean;
	hasSignup: boolean;
	signupStatus?: "PENDING" | "SCHEDULED";
};

export type EventDialogEvent = {
	startTime: string;
	endTime: string;
	spotsAvailable: number;
};

export type EventDialogView = {
	mode: EventDialogMode;
	showsAvailabilityForm: boolean;
	availabilityHeading: string;
	showsSignupSummary: boolean;
	showsBack: boolean;
	submitLabel: string;
	reapprovalWarning: string | null;
	submitEnabled: boolean;
	cancelSignupLabel: string;
	confirmingCancel: boolean;
	canAddTimeslot: boolean;
	canRemoveTimeslot: boolean;
};

export function eventDialogView(
	state: EventDialogState,
	viewer: EventDialogViewer,
	event: EventDialogEvent,
): EventDialogView {
	const mode = eventDialogMode({ ...viewer, signupAction: state.signupAction });
	const editing = mode === "edit";
	const isFull = event.spotsAvailable <= 0;
	const needsReapproval = editing && viewer.signupStatus === "SCHEDULED";

	let submitLabel = "Sign Up for Event";

	if (needsReapproval) submitLabel = "Update and Request Approval";
	else if (editing) submitLabel = "Update Signup";
	else if (isFull) submitLabel = "Event Full";

	return {
		mode,
		showsAvailabilityForm: mode === "signUp" || editing,
		availabilityHeading: editing
			? "Update Your Availability"
			: "Select Your Availability (Optional)",
		showsSignupSummary: mode === "viewSignup" || mode === "confirmCancel",
		showsBack: editing,
		submitLabel,
		reapprovalWarning: needsReapproval ? REAPPROVAL_WARNING : null,
		submitEnabled: !state.saving && !(mode === "signUp" && isFull),
		cancelSignupLabel: mode === "confirmCancel" ? "Are you sure?" : "Cancel Signup",
		confirmingCancel: mode === "confirmCancel",
		canAddTimeslot: state.timeslots.length < MAX_TIMESLOTS,
		canRemoveTimeslot: state.timeslots.length > 1,
	};
}

export type SubmissionProblem = "eventFull" | "invalidTimeRange" | "overlappingTimeslots";

export type EventDialogSubmission =
	| { kind: "blocked"; problem: SubmissionProblem }
	| { kind: "signUp" | "update"; timeslots: Timeslot[] };

function blockingProblem(
	filled: Timeslot[],
	event: EventDialogEvent,
): SubmissionProblem | null {
	const outsideEvent = filled.some(
		(slot) =>
			slot.startTime < event.startTime ||
			slot.endTime > event.endTime ||
			slot.startTime >= slot.endTime,
	);

	if (outsideEvent) return "invalidTimeRange";

	return timeslotsOverlap(filled) ? "overlappingTimeslots" : null;
}

export function eventDialogSubmission(
	state: EventDialogState,
	viewer: EventDialogViewer,
	event: EventDialogEvent,
): EventDialogSubmission | null {
	const { mode, submitEnabled } = eventDialogView(state, viewer, event);

	if (mode !== "signUp" && mode !== "edit") return null;

	if (state.saving) return null;

	if (!submitEnabled) return { kind: "blocked", problem: "eventFull" };

	const filled = (state.specific ? state.timeslots : [])
		.filter((slot) => slot.startTime && slot.endTime)
		.map(({ startTime, endTime }) => ({ startTime, endTime }));

	if (state.specific && filled.length !== state.timeslots.length)
		return { kind: "blocked", problem: "invalidTimeRange" };
	const problem = blockingProblem(filled, event);

	if (problem) return { kind: "blocked", problem };

	const leftEmptyToWorkTheWholeEvent = filled.length === 0;

	return {
		kind: mode === "edit" ? "update" : "signUp",
		timeslots: leftEmptyToWorkTheWholeEvent
			? [{ startTime: event.startTime, endTime: event.endTime }]
			: filled,
	};
}

export function eventTimeOptions(event: Timeslot) {
	const options: string[] = [];

	for (let minute = 0; minute < 1440; minute += 15) {
		const time =
			String(Math.floor(minute / 60)).padStart(2, "0") +
			":" +
			String(minute % 60).padStart(2, "0");

		if (time >= event.startTime && time <= event.endTime) options.push(time);
	}

	return options;
}
