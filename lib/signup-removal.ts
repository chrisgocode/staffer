export type ManagedSignupStatus = "PENDING" | "SCHEDULED";

export type SignupCardAction = {
	kind: "approve" | "reject" | "remove";
	label: string;
};

const pendingActions: SignupCardAction[] = [
	{ kind: "approve", label: "Approve" },
	{ kind: "reject", label: "Reject" },
];

const scheduledActions: SignupCardAction[] = [
	{ kind: "remove", label: "Remove from Event" },
];

export function signupActions(status: ManagedSignupStatus) {
	return status === "PENDING" ? pendingActions : scheduledActions;
}

const rejectWording = {
	title: "Reject Signup",
	description:
		"This deletes the signup request. The student can sign up again while spots are open.",
	confirmLabel: "Reject Signup",
	successTitle: "Signup Rejected",
	successDescription: "The student can sign up again while spots are open",
	failureFallback: "Failed to reject signup",
};

const removeWording = {
	title: "Remove Student",
	description:
		"Are you sure you want to remove this student from the event? This action cannot be undone.",
	confirmLabel: "Remove Student",
	successTitle: "Student Removed",
	successDescription: "The student has been removed from this event",
	failureFallback: "Failed to remove student",
};

export function removalWording(status: ManagedSignupStatus) {
	return status === "PENDING" ? rejectWording : removeWording;
}
