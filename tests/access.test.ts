import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { newBackend, signIn, rejectionOf } from "./support/convex";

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
			hasSignedIn: false,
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
		await student.as.mutation(api.calendar.generateCalendarToken, {});

		await admin.as.mutation(api.access.revokeAccess, { email: student.email });
		await admin.as.mutation(api.access.grantAccess, {
			email: student.email,
			role: "STUDENT",
		});

		expect(await student.as.query(api.calendar.getMyCalendarUrl, {})).toBeNull();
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
});
