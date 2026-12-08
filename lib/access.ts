import type { Route } from "next";

/**
 * The one definition of who a signed-in visitor is, and the one table of where
 * each state goes when a page does not allow it.
 */

/** The fields of `api.users.getCurrentUser` that decide access. */
type AccessUser = {
	accessStatus: "ACTIVE" | "REVOKED";
	role?: "ADMIN" | "STUDENT";
	canManageEvents: boolean;
};

export type AccessState =
	| { kind: "loading" }
	| { kind: "signedOut" }
	| { kind: "revoked" }
	| { kind: "admin" }
	| { kind: "eventManager" }
	| { kind: "student" };

export type AccessKind = AccessState["kind"];

/** `useQuery` gives `undefined` while loading and `null` when signed out. */
export function resolveAccess(
	user: AccessUser | null | undefined,
): AccessState {
	if (user === undefined) return { kind: "loading" };

	if (user === null) return { kind: "signedOut" };

	// An active user without a role has no grant, so treat them as revoked.
	if (user.accessStatus !== "ACTIVE" || user.role === undefined) {
		return { kind: "revoked" };
	}

	if (user.role === "ADMIN") return { kind: "admin" };

	return { kind: user.canManageEvents ? "eventManager" : "student" };
}

const HOME: Record<Exclude<AccessKind, "loading">, Route> = {
	signedOut: "/",
	revoked: "/unauthorized",
	admin: "/admin",
	eventManager: "/admin",
	student: "/student",
};

/**
 * Where a page sends a visitor it does not allow: to the visitor's own home.
 * Returns `null` when the visitor stays, or while access is still loading.
 */
export function redirectFor(
	kind: AccessKind,
	allowed: readonly AccessKind[],
): Route | null {
	if (kind === "loading" || allowed.includes(kind)) return null;

	return HOME[kind];
}

/** Which states each group of pages allows. */
export const PAGE_ACCESS = {
	/** `/`: only the sign-in screen; everyone else goes to their own home. */
	landing: ["signedOut"],
	/** `/admin` and the event pages under it. */
	adminEvents: ["admin", "eventManager"],
	/** `/admin/schedule` and `/admin/settings`. */
	adminOnly: ["admin"],
	/** `/student` pages. Event managers are students, so they stay. */
	student: ["student", "eventManager"],
} as const satisfies Record<string, readonly AccessKind[]>;
