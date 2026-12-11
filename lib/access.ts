import type { Route } from "next";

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

export function resolveAccess(
	user: AccessUser | null | undefined,
): AccessState {
	if (user === undefined) return { kind: "loading" };

	if (user === null) return { kind: "signedOut" };

	const hasNoGrant = user.role === undefined;

	if (user.accessStatus !== "ACTIVE" || hasNoGrant) {
		return { kind: "revoked" };
	}

	if (user.role === "ADMIN") return { kind: "admin" };

	return { kind: user.canManageEvents ? "eventManager" : "student" };
}

const HOME: Record<Exclude<AccessKind, "loading">, Route> = {
	signedOut: "/",
	revoked: "/unauthorized",
	admin: "/admin",
	eventManager: "/student",
	student: "/student",
};

export function redirectFor(
	kind: AccessKind,
	allowed: readonly AccessKind[],
): Route | null {
	if (kind === "loading" || allowed.includes(kind)) return null;

	return HOME[kind];
}

export const ROUTE_ACCESS = {
	"/": ["signedOut"],
	"/admin": ["admin", "eventManager"],
	"/admin/people": ["admin"],
	"/admin/schedule": ["admin"],
	"/admin/settings": ["admin"],
	"/student": ["student", "eventManager"],
} as const satisfies Partial<Record<Route, readonly AccessKind[]>>;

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

export function accessRedirect(pathname: string, kind: AccessKind): Route | null {
	const allowed = rulesFor(pathname);

	return allowed === null ? null : redirectFor(kind, allowed);
}
