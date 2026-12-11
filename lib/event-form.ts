export type EventFormValues = {
	title: string;
	description: string;
	date: string;
	startTime: string;
	endTime: string;
	location: string;
	spotsTotal: string;
};

export type EventFormState = {
	values: EventFormValues;
	startingValues: EventFormValues;
	status: "editing" | "saving";
};

export type EventFormAction =
	| { type: "fieldChanged"; field: keyof EventFormValues; value: string }
	| { type: "saveStarted" }
	| { type: "saveAccepted" }
	| { type: "saveRejected" };

export type EventFormSubmission =
	| { kind: "invalid"; message: string }
	| {
			kind: "valid";
			event: Omit<EventFormValues, "spotsTotal"> & { spotsTotal: number };
	  };

export function blankEventForm(): EventFormValues {
	return {
		title: "",
		description: "",
		date: "",
		startTime: "",
		endTime: "",
		location: "",
		spotsTotal: "",
	};
}

export function eventFormValuesOf(event: {
	title: string;
	description?: string;
	date: string;
	startTime: string;
	endTime: string;
	location: string;
	spotsTotal: number;
}): EventFormValues {
	return {
		title: event.title,
		description: event.description ?? "",
		date: event.date,
		startTime: event.startTime,
		endTime: event.endTime,
		location: event.location,
		spotsTotal: event.spotsTotal.toString(),
	};
}

export function initialEventFormState(values: EventFormValues): EventFormState {
	return { values, startingValues: values, status: "editing" };
}

export function eventFormTransition(
	state: EventFormState,
	action: EventFormAction,
): EventFormState {
	if (action.type === "fieldChanged") {
		return {
			...state,
			values: { ...state.values, [action.field]: action.value },
		};
	}

	if (action.type === "saveAccepted") {
		return initialEventFormState(state.startingValues);
	}

	if (action.type === "saveRejected") return { ...state, status: "editing" };

	return state.status === "saving" ? state : { ...state, status: "saving" };
}

function timeStep(current: string, initial: string) {
	const legacy = current !== "" && current === initial && Number(current.slice(3)) % 15 !== 0;

	return legacy ? 60 : 900;
}

export function eventFormView(state: EventFormState) {
	const isSaving = state.status === "saving";

	return {
		startStep: timeStep(state.values.startTime, state.startingValues.startTime),
		endStep: timeStep(state.values.endTime, state.startingValues.endTime),
		isSaving,
		canSubmit: !isSaving,
		canDismiss: !isSaving,
	};
}

export function eventFormSubmission(values: EventFormValues): EventFormSubmission {
	if (values.startTime >= values.endTime) {
		return {
			kind: "invalid",
			message: "Event end time must be after start time",
		};
	}

	const spotsTotal = Number(values.spotsTotal);

	if (
		values.spotsTotal.trim() === "" ||
		!Number.isInteger(spotsTotal) ||
		spotsTotal < 1
	) {
		return {
			kind: "invalid",
			message: "Total spots must be a whole number greater than 0",
		};
	}

	return { kind: "valid", event: { ...values, spotsTotal } };
}
