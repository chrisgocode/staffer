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
});
