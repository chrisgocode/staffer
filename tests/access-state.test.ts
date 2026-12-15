import { describe, expect, test } from "bun:test";
import {
	type AccessKind,
	accessRedirect,
	rulesFor,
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

const kinds: AccessKind[] = [
	"signedOut",
	"revoked",
	"admin",
	"eventManager",
	"student",
];

describe("redirectFor", () => {
	test("never redirects while access is loading", () => {
		expect(redirectFor("loading", ["admin"])).toBeNull();
	});

	test("keeps allowed kinds and sends the rest to their own home", () => {
		expect(redirectFor("admin", ["admin"])).toBeNull();
		expect(redirectFor("signedOut", ["admin"])).toBe("/");
		expect(redirectFor("revoked", ["admin"])).toBe("/unauthorized");
		expect(redirectFor("eventManager", ["admin"])).toBe("/student");
		expect(redirectFor("student", ["admin"])).toBe("/student");
	});
});

describe("rulesFor", () => {
	test("admin schedule, people and settings are admin only", () => {
		expect(rulesFor("/admin/schedule")).toEqual(["admin"]);
		expect(rulesFor("/admin/people")).toEqual(["admin"]);
		expect(rulesFor("/admin/settings")).toEqual(["admin"]);
		expect(rulesFor("/admin/schedule/")).toEqual(["admin"]);
	});

	test("the rest of /admin admits event managers", () => {
		for (const path of [
			"/admin",
			"/admin/events",
			"/admin/event/abc123",
			"/admin/other",
		]) {
			expect(rulesFor(path)).toEqual(["admin", "eventManager"]);
		}
	});

	test("every student page admits students and event managers", () => {
		for (const path of ["/student", "/student/settings", "/student/schedule"]) {
			expect(rulesFor(path)).toEqual(["student", "eventManager"]);
		}
	});

	test("/ matches exactly and is signed-out only", () => {
		expect(rulesFor("/")).toEqual(["signedOut"]);
	});

	test("prefixes match whole segments only", () => {
		expect(rulesFor("/administrator")).toBeNull();
		expect(rulesFor("/students-guide")).toBeNull();
		expect(rulesFor("/admin/schedules")).toEqual(["admin", "eventManager"]);
	});

	test("/unauthorized and unlisted routes are not checked", () => {
		for (const path of ["/unauthorized", "/favicon.svg", "/api/auth", "/nope"]) {
			expect([path, rulesFor(path)]).toEqual([path, null]);
		}
	});
});

function destinations(pathname: string) {
	return Object.fromEntries(
		kinds.map((kind) => [kind, accessRedirect(pathname, kind)]),
	);
}

describe("accessRedirect", () => {
	test("admin event pages send everyone else to their own home", () => {
		for (const path of ["/admin", "/admin/event/abc123"]) {
			expect(destinations(path)).toEqual({
				signedOut: "/",
				revoked: "/unauthorized",
				admin: null,
				eventManager: null,
				student: "/student",
			});
		}
	});

	test("admin schedule, people and settings send event managers to the student home", () => {
		for (const path of [
			"/admin/schedule",
			"/admin/people",
			"/admin/settings",
		]) {
			expect(destinations(path)).toEqual({
				signedOut: "/",
				revoked: "/unauthorized",
				admin: null,
				eventManager: "/student",
				student: "/student",
			});
		}
	});

	test("student pages send admins to /admin and everyone else home", () => {
		for (const path of ["/student", "/student/settings", "/student/schedule"]) {
			expect(destinations(path)).toEqual({
				signedOut: "/",
				revoked: "/unauthorized",
				admin: "/admin",
				eventManager: null,
				student: null,
			});
		}
	});

	test("the landing page only keeps signed-out visitors", () => {
		expect(destinations("/")).toEqual({
			signedOut: null,
			revoked: "/unauthorized",
			admin: "/admin",
			eventManager: "/student",
			student: "/student",
		});
	});

	test("unchecked routes always pass", () => {
		for (const kind of kinds) {
			expect(accessRedirect("/unauthorized", kind)).toBeNull();
			expect(accessRedirect("/api/auth", kind)).toBeNull();
		}
	});

	test("every destination is itself allowed, so there is no redirect chain", () => {
		for (const path of ["/", "/admin", "/admin/schedule", "/student"]) {
			for (const kind of kinds) {
				const destination = accessRedirect(path, kind);

				if (destination !== null) {
					expect(accessRedirect(destination, kind)).toBeNull();
				}
			}
		}
	});
});
