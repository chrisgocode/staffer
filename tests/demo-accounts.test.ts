import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { z } from "zod";
import { api, internal } from "../convex/_generated/api";
import { demoAccounts, demoProviders } from "../convex/demoAccounts";
import { type Backend, newBackend, rejectionOf } from "./support/convex";

const { privateKey } = generateKeyPairSync("rsa", {
	modulusLength: 2048,
	privateKeyEncoding: { type: "pkcs8", format: "pem" },
	publicKeyEncoding: { type: "spki", format: "pem" },
});

const env = {
	PREVIEW_DEMO_ACCOUNTS: "true",
	JWT_PRIVATE_KEY: privateKey,
	CONVEX_SITE_URL: "https://happy-animal-123.convex.site",
};

const saved = Object.fromEntries(
	Object.keys(env).map((key) => [key, process.env[key]]),
);

beforeEach(() => {
	Object.assign(process.env, env);
});

afterEach(() => {
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

function grantFor(t: Backend, email: string) {
	return t.run((ctx) =>
		ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", email))
			.unique(),
	);
}

function userFor(t: Backend, email: string) {
	return t.run((ctx) =>
		ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", email))
			.unique(),
	);
}

/** Every document in the tables the seed writes, to compare before and after. */
function everything(t: Backend) {
	return t.run(async (ctx) => ({
		users: await ctx.db.query("users").collect(),
		grants: await ctx.db.query("accessGrants").collect(),
		events: await ctx.db.query("events").collect(),
		signups: await ctx.db.query("signups").collect(),
		semesters: await ctx.db.query("semesters").collect(),
		schedules: await ctx.db.query("staffSchedules").collect(),
		shifts: await ctx.db.query("staffShifts").collect(),
	}));
}

/** Signs in the way the landing page's buttons do, and acts as that session. */
async function signInAsDemo(t: Backend, account: string) {
	const result = await t.action(api.auth.signIn, {
		provider: "demo",
		params: { account },
	});

	const token = result.tokens?.token;

	if (!token) throw new Error("Sign-in returned no tokens");

	const { sub } = z
		.object({ sub: z.string() })
		.parse(
			JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()),
		);

	return t.withIdentity({ subject: sub });
}

describe("demo accounts are off without PREVIEW_DEMO_ACCOUNTS", () => {
	test("the sign-in provider isn't registered", () => {
		expect(demoProviders({})).toEqual([]);
		expect(demoProviders({ PREVIEW_DEMO_ACCOUNTS: "" })).toEqual([]);
		expect(demoProviders({ PREVIEW_DEMO_ACCOUNTS: "false" })).toEqual([]);
		expect(demoProviders({ PREVIEW_DEMO_ACCOUNTS: "true" })).toMatchObject([
			{ type: "credentials", options: { id: "demo" } },
		]);
	});

	test("the seed refuses to run and creates nothing", async () => {
		const t = newBackend();
		delete process.env.PREVIEW_DEMO_ACCOUNTS;

		const message = await rejectionOf(
			t.mutation(internal.previewSeed.seedDemoAccounts, {}),
		);

		expect(message).toContain("PREVIEW_DEMO_ACCOUNTS");
		expect((await everything(t)).users).toEqual([]);
		expect((await everything(t)).grants).toEqual([]);
	});

	test("the public query says the buttons are hidden", async () => {
		const t = newBackend();
		delete process.env.PREVIEW_DEMO_ACCOUNTS;

		expect(await t.query(api.demoAccounts.isEnabled, {})).toBe(false);

		process.env.PREVIEW_DEMO_ACCOUNTS = "false";

		expect(await t.query(api.demoAccounts.isEnabled, {})).toBe(false);

		process.env.PREVIEW_DEMO_ACCOUNTS = "true";

		expect(await t.query(api.demoAccounts.isEnabled, {})).toBe(true);
	});

	test("signing in stops working, even for a seeded account", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});
		await signInAsDemo(t, "admin");
		delete process.env.PREVIEW_DEMO_ACCOUNTS;

		const message = await rejectionOf(
			t.action(api.auth.signIn, {
				provider: "demo",
				params: { account: "admin" },
			}),
		);

		expect(message).toContain("PREVIEW_DEMO_ACCOUNTS");
	});
});

describe("seedDemoAccounts", () => {
	test("creates an active admin, a student and an event manager through saveGrant", async () => {
		const t = newBackend();

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		const admin = await userFor(t, demoAccounts.admin.email);
		const student = await userFor(t, demoAccounts.student.email);
		const manager = await userFor(t, demoAccounts.eventManager.email);

		expect(await grantFor(t, demoAccounts.admin.email)).toMatchObject({
			status: "ACTIVE",
			role: "ADMIN",
			userId: admin?._id,
		});
		expect(await grantFor(t, demoAccounts.student.email)).toMatchObject({
			status: "ACTIVE",
			role: "STUDENT",
			canManageEvents: false,
			userId: student?._id,
		});
		expect(await grantFor(t, demoAccounts.eventManager.email)).toMatchObject({
			status: "ACTIVE",
			role: "STUDENT",
			canManageEvents: true,
			userId: manager?._id,
		});
		// saveGrant keeps the token in step: students have one, the admin has none.
		expect(student?.calendarToken).toBeString();
		expect(manager?.calendarToken).toBeString();
		expect(admin?.calendarToken).toBeUndefined();
	});

	test("adds a few upcoming events, signups and a published schedule", async () => {
		const t = newBackend();

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		const data = await everything(t);

		expect(data.events.length).toBeGreaterThanOrEqual(3);
		expect(data.signups.length).toBeGreaterThanOrEqual(2);
		expect(data.schedules).toMatchObject([{ isActive: true }]);
		expect(data.shifts.length).toBeGreaterThanOrEqual(2);

		for (const event of data.events) {
			// Open spots follow the confirmed signups.
			const confirmed = data.signups.filter(
				(signup) => signup.eventId === event._id && signup.status === "SCHEDULED",
			).length;

			expect(event.spotsAvailable).toBe(event.spotsTotal - confirmed);
		}

		const admin = data.users.find((u) => u.email === demoAccounts.admin.email);
		const student = await signInAsDemo(t, "student");
		const events = await student.query(api.events.listEvents, {});

		expect(events).toHaveLength(data.events.length);
		expect(events.every((event) => event.createdBy === admin?._id)).toBe(true);

		const schedule = await (await signInAsDemo(t, "admin")).query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: data.semesters[0]?.semester ?? "" },
		);

		expect(schedule?.shifts).toHaveLength(data.shifts.length);
	});

	test("running it again changes nothing", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});
		const before = await everything(t);

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		expect(await everything(t)).toEqual(before);
	});

	test("keeps a grant someone changed in the preview", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});
		const admin = await signInAsDemo(t, "admin");
		await admin.mutation(api.access.revokeAccess, {
			email: demoAccounts.student.email,
		});
		const before = await grantFor(t, demoAccounts.student.email);

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		expect(before).toMatchObject({ status: "REVOKED" });
		expect(await grantFor(t, demoAccounts.student.email)).toEqual(before);
	});

	test("keeps a grant that already exists for a demo email", async () => {
		const t = newBackend();
		await t.run((ctx) =>
			ctx.db.insert("accessGrants", {
				email: demoAccounts.student.email,
				status: "ACTIVE",
				role: "ADMIN",
			}),
		);

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		expect(await grantFor(t, demoAccounts.student.email)).toMatchObject({
			status: "ACTIVE",
			role: "ADMIN",
		});
	});

	test("doesn't bring back sample data someone deleted", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});
		const [event] = (await everything(t)).events;

		if (event === undefined) throw new Error("No sample events");
		await t.run(async (ctx) => {
			await ctx.db.delete("events", event._id);
		});
		const before = await everything(t);

		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		expect(await everything(t)).toEqual(before);
	});
});

describe("signing in as a demo account", () => {
	test.each([
		{ account: "admin", role: "ADMIN", canManageEvents: false },
		{ account: "student", role: "STUDENT", canManageEvents: false },
		{ account: "eventManager", role: "STUDENT", canManageEvents: true },
	] as const)(
		"$account gets an active session with the account's access",
		async ({ account, role, canManageEvents }) => {
			const t = newBackend();
			await t.mutation(internal.previewSeed.seedDemoAccounts, {});

			const session = await signInAsDemo(t, account);

			expect(await session.query(api.users.getCurrentUser, {})).toMatchObject({
				email: demoAccounts[account].email,
				name: demoAccounts[account].name,
				accessStatus: "ACTIVE",
				role,
				canManageEvents,
			});
		},
	);

	test("a revoked demo account signs in but has no access", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});
		const admin = await signInAsDemo(t, "admin");
		await admin.mutation(api.access.revokeAccess, {
			email: demoAccounts.student.email,
		});

		const session = await signInAsDemo(t, "student");

		expect(await session.query(api.users.getCurrentUser, {})).toMatchObject({
			accessStatus: "REVOKED",
		});
	});

	test("an account that isn't a demo account is refused", async () => {
		const t = newBackend();
		await t.mutation(internal.previewSeed.seedDemoAccounts, {});

		const message = await rejectionOf(
			t.action(api.auth.signIn, {
				provider: "demo",
				params: { account: "someone@bu.edu" },
			}),
		);

		expect(message).toContain("not a demo account");
		expect(await t.run((ctx) => ctx.db.query("authSessions").collect())).toEqual(
			[],
		);
	});

	test("says to seed when the accounts don't exist yet", async () => {
		const t = newBackend();

		const message = await rejectionOf(
			t.action(api.auth.signIn, {
				provider: "demo",
				params: { account: "admin" },
			}),
		);

		expect(message).toContain("seed");
	});
});
