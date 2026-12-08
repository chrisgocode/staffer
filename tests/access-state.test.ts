import { describe, expect, test } from "bun:test";
import {
	type AccessKind,
	PAGE_ACCESS,
	redirectFor,
	resolveAccess,
} from "../lib/access";

const admin = {
	accessStatus: "ACTIVE",
	role: "ADMIN",
	canManageEvents: false,
} as const;

const manager = {
	accessStatus: "ACTIVE",
	role: "STUDENT",
	canManageEvents: true,
} as const;

const student = {
	accessStatus: "ACTIVE",
	role: "STUDENT",
	canManageEvents: false,
} as const;

const revoked = {
	accessStatus: "REVOKED",
	role: "STUDENT",
	canManageEvents: false,
} as const;

describe("resolveAccess", () => {
	test("maps a user to one access state", () => {
		expect(resolveAccess(undefined)).toEqual({ kind: "loading" });
		expect(resolveAccess(null)).toEqual({ kind: "signedOut" });
		expect(resolveAccess(admin)).toEqual({ kind: "admin" });
		expect(resolveAccess(manager)).toEqual({ kind: "eventManager" });
		expect(resolveAccess(student)).toEqual({ kind: "student" });
		expect(resolveAccess(revoked)).toEqual({ kind: "revoked" });
	});

	test("an admin who can also manage events is an admin", () => {
		expect(resolveAccess({ ...admin, canManageEvents: true })).toEqual({
			kind: "admin",
		});
	});

	test("revoked admins and event managers are revoked", () => {
		expect(resolveAccess({ ...admin, accessStatus: "REVOKED" })).toEqual({
			kind: "revoked",
		});
		expect(resolveAccess({ ...manager, accessStatus: "REVOKED" })).toEqual({
			kind: "revoked",
		});
	});

	test("an active user without a role has no grant", () => {
		expect(
			resolveAccess({ accessStatus: "ACTIVE", canManageEvents: false }),
		).toEqual({ kind: "revoked" });
	});
});

describe("redirectFor", () => {
	const kinds: AccessKind[] = [
		"signedOut",
		"revoked",
		"admin",
		"eventManager",
		"student",
	];

	function destinations(allowed: readonly AccessKind[]) {
		return Object.fromEntries(
			kinds.map((kind) => [kind, redirectFor(kind, allowed)]),
		);
	}

	test("never redirects while access is loading", () => {
		for (const allowed of Object.values(PAGE_ACCESS)) {
			expect(redirectFor("loading", allowed)).toBeNull();
		}
	});

	test("admin event pages send everyone else to their own home", () => {
		expect(destinations(PAGE_ACCESS.adminEvents)).toEqual({
			signedOut: "/",
			revoked: "/unauthorized",
			admin: null,
			eventManager: null,
			student: "/student",
		});
	});

	test("admin schedule and settings keep event managers out", () => {
		expect(destinations(PAGE_ACCESS.adminOnly)).toEqual({
			signedOut: "/",
			revoked: "/unauthorized",
			admin: null,
			eventManager: "/admin",
			student: "/student",
		});
	});

	test("student pages send admins to /admin and everyone else home", () => {
		expect(destinations(PAGE_ACCESS.student)).toEqual({
			signedOut: "/",
			revoked: "/unauthorized",
			admin: "/admin",
			eventManager: null,
			student: null,
		});
	});

	test("the landing page only keeps signed-out visitors", () => {
		expect(destinations(PAGE_ACCESS.landing)).toEqual({
			signedOut: null,
			revoked: "/unauthorized",
			admin: "/admin",
			eventManager: "/admin",
			student: "/student",
		});
	});
});
