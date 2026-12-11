import { describe, expect, test } from "bun:test";
import { unauthorizedView } from "../lib/unauthorized-page";

const noGrant = {
	email: "pat@bu.edu",
	accessStatus: "REVOKED",
	role: undefined,
	canManageEvents: false,
} as const;

const revokedStudent = {
	email: "pat@bu.edu",
	accessStatus: "REVOKED",
	role: "STUDENT",
	canManageEvents: false,
} as const;

const activeStudent = {
	email: "pat@bu.edu",
	accessStatus: "ACTIVE",
	role: "STUDENT",
	canManageEvents: false,
} as const;

describe("unauthorized page", () => {
	test("an account without a grant is told it has not been approved yet", () => {
		expect(unauthorizedView(noGrant)).toEqual({
			kind: "noGrant",
			heading: "This account hasn't been approved yet.",
			explanation: "It isn't on the NC Event Staffing access list.",
			howToAsk:
				"Ask a Newbury Center admin to add this email under Settings → People & Access, then sign in again.",
			signedInAs: "pat@bu.edu",
			action: { kind: "signOut", label: "Sign out and use another account" },
		});
	});

	test("a revoked account is told its access was removed", () => {
		expect(unauthorizedView(revokedStudent)).toEqual({
			kind: "revoked",
			heading: "Your access has been removed.",
			explanation: "An admin turned off this account's access to NC Event Staffing.",
			howToAsk:
				"Ask a Newbury Center admin to restore this email under Settings → People & Access, then sign in again.",
			signedInAs: "pat@bu.edu",
			action: { kind: "signOut", label: "Sign out and use another account" },
		});
	});

	test("a revoked admin is told its access was removed, not that it was never approved", () => {
		const view = unauthorizedView({ ...revokedStudent, role: "ADMIN" });

		expect(view.kind).toBe("revoked");
	});

	test("an account with no email on file is not shown a signed-in line", () => {
		const view = unauthorizedView({
			accessStatus: "REVOKED",
			role: undefined,
			canManageEvents: false,
		});

		expect(view).toMatchObject({ kind: "noGrant", signedInAs: null });
	});

	test("nothing is said while the account is still loading", () => {
		expect(unauthorizedView(undefined)).toEqual({ kind: "loading" });
	});

	test("a signed-out visitor is pointed to sign in", () => {
		expect(unauthorizedView(null)).toMatchObject({
			kind: "signedOut",
			howToAsk: null,
			signedInAs: null,
			action: { kind: "visitHome", label: "Go to sign in" },
		});
	});

	test("an account that has access is sent on to the app instead of told it is denied", () => {
		expect(unauthorizedView(activeStudent)).toMatchObject({
			kind: "hasAccess",
			heading: "This account has access.",
			howToAsk: null,
			signedInAs: "pat@bu.edu",
			action: { kind: "visitHome", label: "Continue to the app" },
		});
	});
});
