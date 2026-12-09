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

/**
 * Which access kinds each page prefix allows. The most specific prefix wins, so
 * `/admin/schedule` is admin only while the rest of `/admin` also admits event
 * managers. `/` matches only the landing page. Routes with no matching prefix,
 * such as `/unauthorized`, are not checked.
 */
export const ROUTE_ACCESS = {
	/** Only the sign-in screen; everyone else goes to their own home. */
	"/": ["signedOut"],
	/** `/admin` and the event pages under it. */
	"/admin": ["admin", "eventManager"],
	"/admin/schedule": ["admin"],
	"/admin/settings": ["admin"],
	/** Event managers are students, so they stay on student pages. */
	"/student": ["student", "eventManager"],
} as const satisfies Partial<Record<Route, readonly AccessKind[]>>;

/** The access kinds allowed on `pathname`, or `null` when it is not checked. */
export function rulesFor(pathname: string): readonly AccessKind[] | null {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
	let best: { prefix: string; allowed: readonly AccessKind[] } | null = null;

	for (const [prefix, allowed] of Object.entries(ROUTE_ACCESS)) {
		const matches =
			prefix === "/" ? path === "/" : path === prefix || path.startsWith(`${prefix}/`);

		if (matches && (best === null || prefix.length > best.prefix.length)) {
			best = { prefix, allowed };
		}
	}

	return best?.allowed ?? null;
}

/**
 * The middleware decision: where a visitor of this kind goes instead of
 * `pathname`, or `null` to let the request through.
 */
export function accessRedirect(pathname: string, kind: AccessKind): Route | null {
	const allowed = rulesFor(pathname);

	return allowed === null ? null : redirectFor(kind, allowed);
}
