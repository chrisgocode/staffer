import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { type Backend, newBackend, rejectionOf } from "./support/convex";

const adminEmail = "ada.admin@bu.edu";
const studentEmail = "sam.student@bu.edu";

let previous: string | undefined;

beforeEach(() => {
	previous = process.env.PREVIEW_ACCESS_SEEDING;
	process.env.PREVIEW_ACCESS_SEEDING = "true";
});

afterEach(() => {
	if (previous === undefined) delete process.env.PREVIEW_ACCESS_SEEDING;
	else process.env.PREVIEW_ACCESS_SEEDING = previous;
});

function grantFor(t: Backend, email: string) {
	return t.run((ctx) =>
		ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", email))
			.unique(),
	);
}

describe("seedPreviewAccess", () => {
	test("creates an active admin and an active student without event management", async () => {
		const t = newBackend();

		const result = await t.mutation(internal.previewSeed.seedPreviewAccess, {
			admins: [adminEmail],
			students: [studentEmail],
		});

		expect(result).toEqual({ created: 2, skipped: 0 });
		expect(await grantFor(t, adminEmail)).toMatchObject({
			status: "ACTIVE",
			role: "ADMIN",
		});
		expect(await grantFor(t, studentEmail)).toMatchObject({
			status: "ACTIVE",
			role: "STUDENT",
			canManageEvents: false,
		});
	});

	test("skips an email that already has a grant and leaves it unchanged", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: studentEmail,
				status: "REVOKED",
				role: "STUDENT",
			}),
		);
		const before = await grantFor(t, studentEmail);

		const result = await t.mutation(internal.previewSeed.seedPreviewAccess, {
			admins: [adminEmail],
			students: [studentEmail],
		});

		expect(result).toEqual({ created: 1, skipped: 1 });
		expect(await grantFor(t, studentEmail)).toEqual(before);
	});

	test("running twice creates nothing the second time", async () => {
		const t = newBackend();
		const args = { admins: [adminEmail], students: [studentEmail] };
		await t.mutation(internal.previewSeed.seedPreviewAccess, args);

		const again = await t.mutation(internal.previewSeed.seedPreviewAccess, args);

		expect(again).toEqual({ created: 0, skipped: 2 });
		expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toHaveLength(2);
	});

	test("normalizes emails, so a repeated address in another case is one grant", async () => {
		const t = newBackend();

		const result = await t.mutation(internal.previewSeed.seedPreviewAccess, {
			admins: ["  Ada.Admin@BU.edu ", adminEmail],
			students: [],
		});

		expect(result).toEqual({ created: 1, skipped: 0 });
		expect(await grantFor(t, adminEmail)).toMatchObject({ role: "ADMIN" });
	});

	test("rejects an email in both lists and creates nothing", async () => {
		const t = newBackend();

		const message = await rejectionOf(
			t.mutation(internal.previewSeed.seedPreviewAccess, {
				admins: [adminEmail, studentEmail],
				students: [studentEmail.toUpperCase()],
			}),
		);

		expect(message).toContain("one grant");

		expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual([]);
	});

	test("refuses to run without the preview marker", async () => {
		const t = newBackend();
		delete process.env.PREVIEW_ACCESS_SEEDING;

		const message = await rejectionOf(
			t.mutation(internal.previewSeed.seedPreviewAccess, {
				admins: [adminEmail],
				students: [],
			}),
		);

		expect(message).toContain("only runs on a preview");

		expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual([]);
	});

	test("a seeded student gets a calendar token on first sign-in", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedPreviewAccess, {
			admins: [],
			students: [studentEmail],
		});
		await t.run((ctx) => ctx.db.insert("authVerifiers", { signature: "seed" }));

		await t.mutation(internal.auth.store, {
			args: {
				type: "userOAuth",
				provider: "google",
				providerAccountId: "google-sam",
				profile: { email: studentEmail, name: "Samuel Student" },
				signature: "seed",
			},
		});

		const { grant, user } = await t.run(async (ctx) => ({
			user: await ctx.db
				.query("users")
				.withIndex("email", (q) => q.eq("email", studentEmail))
				.unique(),
			grant: await ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", studentEmail))
				.unique(),
		}));

		expect(grant?.userId).toBe(user?._id);
		expect(user?.calendarToken).toBeString();
	});
});
