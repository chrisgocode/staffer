import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, newBackend, signIn, rejectionOf } from "./support/convex";

async function getToken(t: Backend, userId: Id<"users">) {
	return (await t.run((ctx) => ctx.db.get("users", userId)))?.calendarToken;
}

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

	return { t, admin };
}

describe("access grants", () => {
	test("admins grant access by normalized email", async () => {
		const { admin } = await setup();

		await admin.as.mutation(api.access.grantAccess, {
			email: "  New.Student@BU.edu ",
			role: "STUDENT",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === "new.student@bu.edu")).toMatchObject({
			role: "STUDENT",
			status: "ACTIVE",
			canManageEvents: false,
			state: "AWAITING_SIGN_IN",
		});
	});

	test("rejects malformed emails", async () => {
		const { admin } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.access.grantAccess, {
				email: "not-an-email",
				role: "STUDENT",
			}),
		)).toContain("Enter a valid email");
	});

	test("students cannot manage access or see grants", async () => {
		const { t } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		expect(await rejectionOf(
			student.as.mutation(api.access.grantAccess, {
				email: "x@bu.edu",
				role: "ADMIN",
			}),
		)).toContain("Admin access required");
		expect(await student.as.query(api.access.listAccessGrants, {})).toEqual([]);
	});

	test("revoked users lose access immediately", async () => {
		const { t } = await setup();

		const revoked = await signIn(t, {
			name: "Rae Revoked",
			role: "ADMIN",
			status: "REVOKED",
		});

		expect(await rejectionOf(
			revoked.as.mutation(api.access.grantAccess, {
				email: "x@bu.edu",
				role: "STUDENT",
			}),
		)).toContain("Active access required");
	});

	test("the final active administrator cannot be revoked or demoted", async () => {
		const { admin } = await setup();

		expect(await rejectionOf(
			admin.as.mutation(api.access.revokeAccess, { email: admin.email }),
		)).toContain("The final active administrator cannot be removed");
		expect(await rejectionOf(
			admin.as.mutation(api.access.grantAccess, {
				email: admin.email,
				role: "STUDENT",
			}),
		)).toContain("The final active administrator cannot be removed");
	});

	test("an administrator can be revoked while another remains", async () => {
		const { t, admin } = await setup();
		const other = await signIn(t, { name: "Otto Admin", role: "ADMIN" });

		await admin.as.mutation(api.access.revokeAccess, { email: other.email });

		expect(await rejectionOf(
			other.as.mutation(api.access.grantAccess, {
				email: "x@bu.edu",
				role: "STUDENT",
			}),
		)).toContain("Active access required");
	});

	test("revoking a student invalidates their calendar feed token", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const before = await student.as.query(api.calendar.getMyCalendarUrl, {});

		await admin.as.mutation(api.access.revokeAccess, { email: student.email });

		expect(await getToken(t, student.userId)).toBeUndefined();
		expect(before).not.toBeNull();
	});

	test("restoring a student gives them a fresh calendar token", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const original = await getToken(t, student.userId);

		await admin.as.mutation(api.access.revokeAccess, { email: student.email });
		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "STUDENT",
		});

		const restored = await getToken(t, student.userId);
		expect(restored).toBeString();
		expect(restored).not.toBe(original);
	});

	test("making a student an administrator removes their calendar token", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "ADMIN",
		});
		expect(await getToken(t, student.userId)).toBeUndefined();

		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "STUDENT",
		});
		expect(await getToken(t, student.userId)).toBeString();
	});

	test("granting an email that already has an account links it and issues a token", async () => {
		const { t, admin } = await setup();

		const userId = await t.run((ctx) =>
			ctx.db.insert("users", { name: "Pat", email: "pat@bu.edu" }),
		);

		await admin.as.mutation(api.access.grantAccess, {
			email: "pat@bu.edu",
			role: "STUDENT",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === "pat@bu.edu")).toMatchObject({
			state: "ACTIVE",
			userId,
		});
		expect(await getToken(t, userId)).toBeString();
	});

	test("a grant is awaiting sign-in until linked, and revoked once revoked", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await admin.as.mutation(api.access.grantAccess, {
			email: "new@bu.edu",
			role: "STUDENT",
		});
		await admin.as.mutation(api.access.revokeAccess, { email: student.email });

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === "new@bu.edu")?.state).toBe(
			"AWAITING_SIGN_IN",
		);
		expect(grants.find((g) => g.email === student.email)?.state).toBe("REVOKED");
		expect(grants.find((g) => g.email === admin.email)?.state).toBe("ACTIVE");
	});

	test("event management can be delegated only to active students", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await admin.as.mutation(api.access.setCanManageEvents, {
			userId: student.userId,
			canManageEvents: true,
		});
		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === student.email)?.canManageEvents).toBe(
			true,
		);

		expect(await rejectionOf(
			admin.as.mutation(api.access.setCanManageEvents, {
				userId: admin.userId,
				canManageEvents: true,
			}),
		)).toContain("Event management can only be changed for active students");
	});

	test("promoting a student to admin clears event-manager delegation", async () => {
		const { t, admin } = await setup();

		const student = await signIn(t, {
			name: "Sam Student",
			role: "STUDENT",
			canManageEvents: true,
		});

		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "ADMIN",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === student.email)).toMatchObject({
			role: "ADMIN",
			canManageEvents: false,
		});
	});

	test("revoking an event manager and restoring them as a student starts without event management", async () => {
		const { t, admin } = await setup();

		const student = await signIn(t, {
			name: "Sam Student",
			role: "STUDENT",
			canManageEvents: true,
		});

		await admin.as.mutation(api.access.revokeAccess, { email: student.email });
		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "STUDENT",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === student.email)).toMatchObject({
			state: "ACTIVE",
			canManageEvents: false,
		});
	});

	test("an event manager stays one when re-granted as a student", async () => {
		const { t, admin } = await setup();

		const student = await signIn(t, {
			name: "Sam Student",
			role: "STUDENT",
			canManageEvents: true,
		});

		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "STUDENT",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});
		expect(grants.find((g) => g.email === student.email)?.canManageEvents).toBe(
			true,
		);
	});
});

describe("granting access to several emails at once", () => {
	test("creates one student grant per new email", async () => {
		const { admin } = await setup();

		const result = await admin.as.mutation(api.access.grantAccessToMany, {
			emails: ["ana@bu.edu", "ben@bu.edu", "cy@bu.edu"],
			role: "STUDENT",
		});

		expect(result).toEqual({
			granted: ["ana@bu.edu", "ben@bu.edu", "cy@bu.edu"],
			duplicates: [],
			invalid: [],
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});

		expect(
			grants
				.filter((grant) => grant.email !== "ada.admin@bu.edu")
				.map((grant) => [grant.email, grant.role, grant.state]),
		).toEqual([
			["ana@bu.edu", "STUDENT", "AWAITING_SIGN_IN"],
			["ben@bu.edu", "STUDENT", "AWAITING_SIGN_IN"],
			["cy@bu.edu", "STUDENT", "AWAITING_SIGN_IN"],
		]);
	});

	test("reports emails already listed or repeated, and leaves their grants alone", async () => {
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await admin.as.mutation(api.access.revokeAccess, { email: student.email });

		const result = await admin.as.mutation(api.access.grantAccessToMany, {
			emails: ["Sam.Student@bu.edu", "ada.admin@bu.edu", "new@bu.edu", "NEW@bu.edu"],
			role: "STUDENT",
		});

		expect(result).toEqual({
			granted: ["new@bu.edu"],
			duplicates: ["sam.student@bu.edu", "ada.admin@bu.edu", "new@bu.edu"],
			invalid: [],
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});

		expect(grants.find((grant) => grant.email === student.email)?.status).toBe("REVOKED");
		expect(grants.find((grant) => grant.email === "ada.admin@bu.edu")?.role).toBe("ADMIN");
	});

	test("reports invalid addresses and grants the rest", async () => {
		const { admin } = await setup();

		expect(
			await admin.as.mutation(api.access.grantAccessToMany, {
				emails: ["ana@bu.edu", "not-an-email", "ben@"],
				role: "ADMIN",
			}),
		).toEqual({ granted: ["ana@bu.edu"], duplicates: [], invalid: ["not-an-email", "ben@"] });

		const grants = await admin.as.query(api.access.listAccessGrants, {});

		expect(grants.find((grant) => grant.email === "ana@bu.edu")?.role).toBe("ADMIN");
	});

	test("links an email that already has an account", async () => {
		const { t, admin } = await setup();

		const userId = await t.run((ctx) =>
			ctx.db.insert("users", { name: "Dee Early", email: "dee@bu.edu" }),
		);

		await admin.as.mutation(api.access.grantAccessToMany, {
			emails: ["dee@bu.edu"],
			role: "STUDENT",
		});

		const grants = await admin.as.query(api.access.listAccessGrants, {});

		expect(grants.find((grant) => grant.email === "dee@bu.edu")).toMatchObject({
			userId,
			state: "ACTIVE",
		});
		expect(await getToken(t, userId)).toBeString();
	});

	test("takes at most 200 emails at once", async () => {
		const { admin } = await setup();

		const emails = Array.from({ length: 201 }, (_, index) => `s${index}@bu.edu`);

		expect(
			await rejectionOf(admin.as.mutation(api.access.grantAccessToMany, { emails, role: "STUDENT" })),
		).toBe("Paste at most 200 emails at a time");
	});

	test("is for administrators only", async () => {
		const { t } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		expect(
			await rejectionOf(
				student.as.mutation(api.access.grantAccessToMany, { emails: ["x@bu.edu"], role: "STUDENT" }),
			),
		).toBeString();
	});
});
