import { describe, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { type Backend, newBackend } from "./support/convex";

const profile = {
	email: "sam.student@bu.edu",
	name: "Samuel Student",
	image: "https://lh3.googleusercontent.com/sam",
};

/**
 * Completes a Google OAuth sign-in the way Convex Auth's callback does: the
 * verifier stands in for the state saved when the redirect began.
 */
async function signInWithGoogle(t: Backend, signature: string) {
	await t.run((ctx) => ctx.db.insert("authVerifiers", { signature }));
	await t.mutation(internal.auth.store, {
		args: {
			type: "userOAuth",
			provider: "google",
			providerAccountId: "google-sam",
			profile,
			signature,
		},
	});

	const user = await t.run((ctx) =>
		ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", profile.email))
			.unique(),
	);

	if (!user) throw new Error("Sign-in did not create a user");

	return t.withIdentity({ subject: `${user._id}|session` });
}

describe("Google sign-in", () => {
	test("signing in again keeps the name a student chose", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: profile.email,
				role: "STUDENT",
				status: "ACTIVE",
				canManageEvents: false,
			}),
		);
		const student = await signInWithGoogle(t, "first");
		await student.mutation(api.users.updateUserName, { name: "Sam" });

		await signInWithGoogle(t, "second");

		expect((await student.query(api.users.getCurrentUser, {}))?.name).toBe("Sam");
	});

	test("the first sign-in links an awaiting grant and gives a student a calendar token", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: profile.email,
				role: "STUDENT",
				status: "ACTIVE",
				canManageEvents: false,
			}),
		);

		const student = await signInWithGoogle(t, "first");

		const { grant, user } = await t.run(async (ctx) => ({
			user: await ctx.db
				.query("users")
				.withIndex("email", (q) => q.eq("email", profile.email))
				.unique(),
			grant: await ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", profile.email))
				.unique(),
		}));

		expect(grant?.userId).toBe(user?._id);
		expect(user?.calendarToken).toBeString();
		expect(await student.query(api.calendar.getMyCalendarUrl, {})).not.toBeNull();
	});

	test("an administrator gets no calendar token at sign-in", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: profile.email,
				role: "ADMIN",
				status: "ACTIVE",
			}),
		);

		await signInWithGoogle(t, "first");

		const user = await t.run((ctx) =>
			ctx.db
				.query("users")
				.withIndex("email", (q) => q.eq("email", profile.email))
				.unique(),
		);

		expect(user?.calendarToken).toBeUndefined();
	});

	test("an email without a grant gets no access, even if the old env lists name it", async () => {
		const t = newBackend();
		const previous = process.env.ADMIN_EMAILS;
		process.env.ADMIN_EMAILS = profile.email;

		try {
			const person = await signInWithGoogle(t, "first");
			const current = await person.query(api.users.getCurrentUser, {});

			expect(current?.accessStatus).toBe("REVOKED");
			expect(current?.role).toBeUndefined();
			expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual(
				[],
			);
		} finally {
			if (previous === undefined) delete process.env.ADMIN_EMAILS;
			else process.env.ADMIN_EMAILS = previous;
		}
	});

	test("a revoked grant stays revoked and unlinked at sign-in", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: profile.email,
				role: "STUDENT",
				status: "REVOKED",
			}),
		);

		const person = await signInWithGoogle(t, "first");

		expect((await person.query(api.users.getCurrentUser, {}))?.accessStatus).toBe(
			"REVOKED",
		);
		expect(
			(await t.run((ctx) => ctx.db.query("accessGrants").unique()))?.userId,
		).toBeUndefined();
	});
});
