import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
	type Backend,
	createEvent,
	createSignup,
	newBackend,
	rejectionOf,
	signIn,
} from "./support/convex";

const E2E_EMAIL = "e2e-student-1a2b3c4d@example.com";

const REFUSAL = "Browser-test helpers only run when E2E_TEST=1";

const savedFlag = process.env.E2E_TEST;

beforeEach(() => {
	process.env.E2E_TEST = "1";
});

afterEach(() => {
	if (savedFlag === undefined) delete process.env.E2E_TEST;
	else process.env.E2E_TEST = savedFlag;
});

async function signInWithGoogle(t: Backend, email: string) {
	const signature = "pkce-verifier";
	await t.run((ctx) => ctx.db.insert("authVerifiers", { signature }));
	await t.mutation(internal.auth.store, {
		args: {
			type: "userOAuth",
			provider: "google",
			providerAccountId: `e2e-${email}`,
			profile: { email, name: "E2E Student" },
			signature,
		},
	});

	const user = await t.run((ctx) =>
		ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", email))
			.unique(),
	);

	if (!user) throw new Error("Sign-in did not create a user");

	return { user, as: t.withIdentity({ subject: `${user._id}|session` }) };
}

async function startSession(t: Backend, userId: Id<"users">) {
	return await t.run(async (ctx) => {
		const sessionId = await ctx.db.insert("authSessions", {
			userId,
			expirationTime: Date.now() + 60_000,
		});

		await ctx.db.insert("authRefreshTokens", {
			sessionId,
			expirationTime: Date.now() + 60_000,
		});

		return sessionId;
	});
}

describe("the browser-test helpers", () => {
	for (const flag of [undefined, "0", "true", ""]) {
		test(`refuse to seed an access grant when E2E_TEST is ${JSON.stringify(flag)}`, async () => {
			if (flag === undefined) delete process.env.E2E_TEST;
			else process.env.E2E_TEST = flag;
			const t = newBackend();

			const message = await rejectionOf(
				t.mutation(internal.e2e.seedAccessGrant, {
					email: E2E_EMAIL,
					role: "ADMIN",
					canManageEvents: false,
				}),
			);

			expect(message).toContain(REFUSAL);
			expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual(
				[],
			);
		});

		test(`refuse to purge an account when E2E_TEST is ${JSON.stringify(flag)}`, async () => {
			const t = newBackend();
			const { user } = await signInWithGoogle(t, E2E_EMAIL);

			if (flag === undefined) delete process.env.E2E_TEST;
			else process.env.E2E_TEST = flag;

			const message = await rejectionOf(
				t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL }),
			);

			expect(message).toContain(REFUSAL);
			expect(await t.run((ctx) => ctx.db.get("users", user._id))).not.toBeNull();
		});
	}
});

describe("a seeded access grant", () => {
	test("is linked by the real grant matching when the account first signs in", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "STUDENT",
			canManageEvents: true,
		});

		const waiting = await t.run((ctx) =>
			ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", E2E_EMAIL))
				.unique(),
		);

		expect(waiting?.userId).toBeUndefined();

		const { user, as } = await signInWithGoogle(t, E2E_EMAIL);

		const linked = await t.run((ctx) =>
			ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", E2E_EMAIL))
				.unique(),
		);

		expect(linked?.userId).toBe(user._id);
		const current = await as.query(api.users.getCurrentUser, {});
		expect(current?.role).toBe("STUDENT");
		expect(current?.canManageEvents).toBe(true);
	});

	test("gives an administrator the admin role", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "ADMIN",
			canManageEvents: false,
		});

		const { as } = await signInWithGoogle(t, E2E_EMAIL);

		expect((await as.query(api.users.getCurrentUser, {}))?.role).toBe("ADMIN");
	});

	test("is refused for an email outside the browser-test namespace", async () => {
		const t = newBackend();

		const message = await rejectionOf(
			t.mutation(internal.e2e.seedAccessGrant, {
				email: "chris@bu.edu",
				role: "ADMIN",
				canManageEvents: false,
			}),
		);

		expect(message).toContain("not a browser-test account");
		expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual(
			[],
		);
	});
});

describe("purging a browser-test account", () => {
	test("removes the account and everything it owns", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "ADMIN",
			canManageEvents: false,
		});
		const { user } = await signInWithGoogle(t, E2E_EMAIL);
		const sessionId = await startSession(t, user._id);
		const ownEvent = await createEvent(t, user._id);
		const other = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		await createSignup(t, {
			eventId: ownEvent,
			student: other,
			status: "SCHEDULED",
		});

		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		const left = await t.run(async (ctx) => ({
			user: await ctx.db.get("users", user._id),
			grants: await ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", E2E_EMAIL))
				.collect(),
			accounts: await ctx.db.query("authAccounts").collect(),
			session: await ctx.db.get("authSessions", sessionId),
			refreshTokens: await ctx.db.query("authRefreshTokens").collect(),
			event: await ctx.db.get("events", ownEvent),
			signups: await ctx.db.query("signups").collect(),
		}));

		expect(left.user).toBeNull();
		expect(left.grants).toEqual([]);
		expect(left.accounts).toEqual([]);
		expect(left.session).toBeNull();
		expect(left.refreshTokens).toEqual([]);
		expect(left.event).toBeNull();
		expect(left.signups).toEqual([]);
	});

	test("frees the spot a purged student held at someone else's event", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "STUDENT",
			canManageEvents: false,
		});
		const { user } = await signInWithGoogle(t, E2E_EMAIL);

		const manager = await signIn(t, {
			name: "Mia Manager",
			role: "STUDENT",
			canManageEvents: true,
		});

		const event = await createEvent(t, manager.userId, { spotsTotal: 2 });
		await createSignup(t, {
			eventId: event,
			student: { userId: user._id },
			status: "SCHEDULED",
		});

		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		const kept = await t.run((ctx) => ctx.db.get("events", event));
		expect(kept?.spotsAvailable).toBe(2);
		expect(await t.run((ctx) => ctx.db.query("signups").collect())).toEqual([]);
	});

	test("leaves other people's accounts alone", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "STUDENT",
			canManageEvents: false,
		});
		await signInWithGoogle(t, E2E_EMAIL);
		const bystander = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		expect(
			await t.run((ctx) => ctx.db.get("users", bystander.userId)),
		).not.toBeNull();
		expect(
			await t.run((ctx) =>
				ctx.db
					.query("accessGrants")
					.withIndex("by_email", (q) => q.eq("email", bystander.email))
					.unique(),
			),
		).not.toBeNull();
	});

	test("refuses an email outside the browser-test namespace, so a real account cannot be purged", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const message = await rejectionOf(
			t.mutation(internal.e2e.purgeAccount, { email: student.email }),
		);

		expect(message).toContain("not a browser-test account");
		expect(
			await t.run((ctx) => ctx.db.get("users", student.userId)),
		).not.toBeNull();
	});

	test("is a no-op for an account that never signed in", async () => {
		const t = newBackend();
		await t.mutation(internal.e2e.seedAccessGrant, {
			email: E2E_EMAIL,
			role: "STUDENT",
			canManageEvents: false,
		});

		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		expect(await t.run((ctx) => ctx.db.query("accessGrants").collect())).toEqual(
			[],
		);
	});
});
