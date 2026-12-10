import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { WithoutSystemFields } from "convex/server";

export type GrantState =
	| { status: "REVOKED" }
	| { status: "ACTIVE"; role: "ADMIN" }
	| { status: "ACTIVE"; role: "STUDENT"; canManageEvents: boolean };

export function generateSecureToken(): string {
	const array = new Uint8Array(32);
	crypto.getRandomValues(array);

	return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
		"",
	);
}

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
