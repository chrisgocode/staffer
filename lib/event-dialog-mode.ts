/**
 * What the event detail dialog is showing. Exactly one at a time:
 *
 * - `view`: not a student, so the event and its roster only.
 * - `signUp`: a student with no signup yet, filling in the form.
 * - `viewSignup`: a student looking at their own signup.
 * - `edit`: a student changing their signup's timeslots.
 * - `confirmCancel`: a student who pressed "Cancel Signup" once and is asked
 *   to confirm.
 */
export type EventDialogMode =
	| "view"
	| "signUp"
	| "viewSignup"
	| "edit"
	| "confirmCancel";

/** What a student with a signup is doing to it, beyond looking at it. */
export type SignupAction = "edit" | "confirmCancel";

/**
 * The dialog's mode, from who is looking, whether they have a signup, and the
 * one piece of local state: the action under way on that signup. The action
 * means nothing without a signup, so it's ignored then.
 */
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
