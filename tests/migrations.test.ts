import { describe, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { newBackend } from "./support/convex";

describe("clearLegacyAccessFields", () => {
	test("removes legacy fields and brings tokens in line with the grants", async () => {
		const t = newBackend();

		const ids = await t.run(async (ctx) => {
			const legacyUser = await ctx.db.insert("users", {
				name: "Sam",
				email: "sam@bu.edu",
				role: "STUDENT",
				canManageEvents: true,
			});

			const restored = await ctx.db.insert("users", {
				name: "Rae",
				email: "rae@bu.edu",
			});

			const admin = await ctx.db.insert("users", {
				name: "Ada",
				email: "ada@bu.edu",
				calendarToken: "left-over",
			});

			const revoked = await ctx.db.insert("users", {
				name: "Rob",
				email: "rob@bu.edu",
				calendarToken: "left-over",
			});

			await ctx.db.insert("accessGrants", {
				email: "sam@bu.edu",
				status: "ACTIVE",
				role: "STUDENT",
				canManageEvents: true,
				userId: legacyUser,
			});
			await ctx.db.insert("accessGrants", {
				email: "rae@bu.edu",
				status: "ACTIVE",
				role: "STUDENT",
				canManageEvents: false,
				userId: restored,
			});
			await ctx.db.insert("accessGrants", {
				email: "ada@bu.edu",
				status: "ACTIVE",
				role: "ADMIN",
				canManageEvents: false,
				userId: admin,
			});
			await ctx.db.insert("accessGrants", {
				email: "rob@bu.edu",
				status: "REVOKED",
				role: "STUDENT",
				canManageEvents: true,
				userId: revoked,
			});
			await ctx.db.insert("accessGrants", {
				email: "new@bu.edu",
				status: "ACTIVE",
				role: "STUDENT",
				canManageEvents: false,
			});

			return { legacyUser, restored, admin, revoked };
		});

		expect(await t.mutation(internal.migrations.clearLegacyAccessFields, {})).toEqual({
			usersCleared: 1,
			grantsSaved: 5,
		});

		const { users, grants } = await t.run(async (ctx) => ({
			users: await Promise.all(
				[ids.legacyUser, ids.restored, ids.admin, ids.revoked].map((id) =>
					ctx.db.get("users", id),
				),
			),
			grants: await ctx.db.query("accessGrants").collect(),
		}));

		const [legacyUser, restored, admin, revoked] = users;

		expect(legacyUser).not.toHaveProperty("role");
		expect(legacyUser).not.toHaveProperty("canManageEvents");
		expect(legacyUser?.calendarToken).toBeString();
		expect(restored?.calendarToken).toBeString();
		expect(admin?.calendarToken).toBeUndefined();
		expect(revoked?.calendarToken).toBeUndefined();

		for (const grant of grants) {
			if (grant.status === "ACTIVE" && grant.role === "STUDENT") continue;
			expect(grant).not.toHaveProperty("canManageEvents");
		}

		expect(grants.find((g) => g.email === "sam@bu.edu")).toMatchObject({
			canManageEvents: true,
		});
		expect(grants.find((g) => g.email === "rob@bu.edu")).toMatchObject({
			status: "REVOKED",
			role: "STUDENT",
		});
	});

	test("is safe to run again", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("users", { name: "Sam", email: "sam@bu.edu", role: "ADMIN" }),
		);

		await t.mutation(internal.migrations.clearLegacyAccessFields, {});

		expect(await t.mutation(internal.migrations.clearLegacyAccessFields, {})).toEqual({
			usersCleared: 0,
			grantsSaved: 0,
		});
	});
});
