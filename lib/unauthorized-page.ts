import { resolveAccess } from "./access";

type UnauthorizedViewer = NonNullable<Parameters<typeof resolveAccess>[0]> & {
	email?: string;
};

type UnauthorizedAction = {
	kind: "signOut" | "visitHome";
	label: string;
};

type UnauthorizedMessage = {
	kind: "signedOut" | "noGrant" | "revoked" | "hasAccess";
	heading: string;
	explanation: string;
	howToAsk: string | null;
	signedInAs: string | null;
	action: UnauthorizedAction;
};

export type UnauthorizedView = { kind: "loading" } | UnauthorizedMessage;

const SIGN_OUT: UnauthorizedAction = {
	kind: "signOut",
	label: "Sign out and use another account",
};

function deniedView(
	kind: "noGrant" | "revoked",
	email: string | undefined,
): UnauthorizedMessage {
	const base = { kind, signedInAs: email ?? null, action: SIGN_OUT };

	if (kind === "noGrant") {
		return {
			...base,
			heading: "This account hasn't been approved yet.",
			explanation: "It isn't on the NC Event Staffing access list.",
			howToAsk:
				"Ask a Newbury Center admin to add this email under Settings → People & Access, then sign in again.",
		};
	}

	return {
		...base,
		heading: "Your access has been removed.",
		explanation: "An admin turned off this account's access to NC Event Staffing.",
		howToAsk:
			"Ask a Newbury Center admin to restore this email under Settings → People & Access, then sign in again.",
	};
}

export function unauthorizedView(
	user: UnauthorizedViewer | null | undefined,
): UnauthorizedView {
	const access = resolveAccess(user).kind;

	if (access === "loading") return { kind: "loading" };

	if (access === "signedOut") {
		return {
			kind: "signedOut",
			heading: "You're not signed in.",
			explanation: "Sign in with your @bu.edu Google account to continue.",
			howToAsk: null,
			signedInAs: null,
			action: { kind: "visitHome", label: "Go to sign in" },
		};
	}

	if (access === "revoked") {
		return deniedView(user?.role === undefined ? "noGrant" : "revoked", user?.email);
	}

	return {
		kind: "hasAccess",
		heading: "This account has access.",
		explanation: "There's nothing to fix here.",
		howToAsk: null,
		signedInAs: user?.email ?? null,
		action: { kind: "visitHome", label: "Continue to the app" },
	};
}
