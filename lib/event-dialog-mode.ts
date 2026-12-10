export type EventDialogMode =
	| "view"
	| "signUp"
	| "viewSignup"
	| "edit"
	| "confirmCancel";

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
