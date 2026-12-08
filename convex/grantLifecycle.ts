import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { WithoutSystemFields } from "convex/server";

/**
 * What an access grant can become. `canManageEvents` only exists for an active
 * student, and a revoked grant keeps the role it had so it can be restored.
 */
export type GrantState =
	| { status: "REVOKED" }
	| { status: "ACTIVE"; role: "ADMIN" }
	| { status: "ACTIVE"; role: "STUDENT"; canManageEvents: boolean };

/** A cryptographically secure random token for a calendar feed URL. */
export function generateSecureToken(): string {
	const array = new Uint8Array(32);
	crypto.getRandomValues(array);

	return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
		"",
	);
}

/**
 * The only place a grant is written. Every transition (grant, change role,
 * revoke, restore, set event manager, first sign-in) goes through here so the
 * calendar token always matches the grant: an active student who has signed in
 * has one, everyone else has none.
 *
 * Pass `grant` when one exists for the email. `userId` links the grant to the
 * person at first sign-in; an existing link is kept.
 */
export async function saveGrant(
	db: MutationCtx["db"],
	args: {
		email: string;
		grant: Doc<"accessGrants"> | null;
		userId?: Id<"users">;
		state: GrantState;
	},
): Promise<Id<"accessGrants">> {
	const { email, grant, state } = args;
	const userId = grant?.userId ?? args.userId;

	let next: WithoutSystemFields<Doc<"accessGrants">>;

	if (state.status === "REVOKED") {
		if (!grant) throw new Error("Cannot revoke a grant that does not exist");
		next = { email, userId, status: "REVOKED", role: grant.role };
	} else if (state.role === "ADMIN") {
		next = { email, userId, status: "ACTIVE", role: "ADMIN" };
	} else {
		next = {
			email,
			userId,
			status: "ACTIVE",
			role: "STUDENT",
			canManageEvents: state.canManageEvents,
		};
	}

	let grantId: Id<"accessGrants">;

	if (grant) {
		await db.replace("accessGrants", grant._id, next);
		grantId = grant._id;
	} else {
		grantId = await db.insert("accessGrants", next);
	}

	const user = userId ? await db.get("users", userId) : null;

	if (user) {
		const calendarToken =
			next.status === "ACTIVE" && next.role === "STUDENT"
				? (user.calendarToken ?? generateSecureToken())
				: undefined;

		if (calendarToken !== user.calendarToken) {
			await db.patch("users", user._id, { calendarToken });
		}
	}

	return grantId;
}

/** The state a stored grant is in, to re-save it unchanged (first sign-in, migrations). */
export function stateOf(grant: Doc<"accessGrants">): GrantState {
	if (grant.status === "REVOKED") return { status: "REVOKED" };

	return grant.role === "ADMIN"
		? { status: "ACTIVE", role: "ADMIN" }
		: {
				status: "ACTIVE",
				role: "STUDENT",
				canManageEvents: grant.canManageEvents,
			};
}
