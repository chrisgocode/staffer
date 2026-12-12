import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import {
	type Backend,
	createEvent,
	createSignup,
	newBackend,
	rejectionOf,
	signIn,
} from "./support/convex";

const E2E_EMAIL = "e2e-student-1a2b3c4d@example.com";

const OTHER_E2E_EMAIL = "e2e-admin-5e6f7a8b@example.com";

const REFUSAL = "Browser-test helpers only run when E2E_TEST=1";

const savedFlag = process.env.E2E_TEST;

beforeEach(() => {
	process.env.E2E_TEST = "1";
});

afterEach(() => {
	setSystemTime();

	if (savedFlag === undefined) delete process.env.E2E_TEST;
	else process.env.E2E_TEST = savedFlag;
});

async function signInWithGoogle(
	t: Backend,
	email: string,
	name = "E2E Student",
) {
	const signature = "pkce-verifier";
	await t.run((ctx) => ctx.db.insert("authVerifiers", { signature }));
	await t.mutation(internal.auth.store, {
		args: {
			type: "userOAuth",
			provider: "google",
			providerAccountId: `e2e-${email}`,
			profile: { email, name },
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

async function signedInAccount(
	t: Backend,
	email: string,
	role: "ADMIN" | "STUDENT" = "STUDENT",
	name = "E2E Student",
) {
	await t.mutation(internal.e2e.seedAccessGrant, {
		email,
		role,
		canManageEvents: false,
	});

	return await signInWithGoogle(t, email, name);
}

type Seeder = (t: Backend, ownerEmail: string) => Promise<void>;

const seeders = {
	seedEvent: async (t, ownerEmail) => {
		await t.mutation(internal.e2e.seedEvent, { ownerEmail });
	},
	seedSemester: async (t, ownerEmail) => {
		await t.mutation(internal.e2e.seedSemester, { ownerEmail });
	},
	seedStaffSchedule: async (t, ownerEmail) => {
		await t.mutation(internal.e2e.seedStaffSchedule, { ownerEmail, shifts: [] });
	},
} satisfies Record<string, Seeder>;

describe("the browser-test seeders", () => {
	for (const [name, seed] of Object.entries(seeders)) {
		for (const flag of [undefined, "0", "true", ""]) {
			test(`${name} refuses to seed when E2E_TEST is ${JSON.stringify(flag)}`, async () => {
				const t = newBackend();
				await signedInAccount(t, E2E_EMAIL, "ADMIN");

				if (flag === undefined) delete process.env.E2E_TEST;
				else process.env.E2E_TEST = flag;

				const message = await rejectionOf(seed(t, E2E_EMAIL));

				expect(message).toContain(REFUSAL);

				expect(
					await t.run(async (ctx) => ({
						events: await ctx.db.query("events").collect(),
						semesters: await ctx.db.query("semesters").collect(),
						schedules: await ctx.db.query("staffSchedules").collect(),
					})),
				).toEqual({ events: [], semesters: [], schedules: [] });
			});
		}

		test(`${name} refuses an owner outside the browser-test namespace`, async () => {
			const message = await rejectionOf(seed(newBackend(), "chris@bu.edu"));

			expect(message).toContain("not a browser-test account");
		});
	}
});

describe("a seeded event", () => {
	test("is Open House at Main Hall from 10:00 to 14:00 with 2 open spots, a week from today in New York", async () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		const t = newBackend();
		const { user } = await signedInAccount(t, E2E_EMAIL, "ADMIN");
		const { as } = await signedInAccount(t, OTHER_E2E_EMAIL);

		await t.mutation(internal.e2e.seedEvent, { ownerEmail: E2E_EMAIL });

		const events = await as.query(api.events.listEvents, {});
		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({
			title: "Open House",
			location: "Main Hall",
			date: "2026-03-17",
			startTime: "10:00",
			endTime: "14:00",
			spotsTotal: 2,
			spotsAvailable: 2,
			createdBy: user._id,
		});
	});

	test("counts days from today in New York, not UTC", async () => {
		setNewYorkTime("2026-03-10 22:00 New York");
		const t = newBackend();
		await signedInAccount(t, E2E_EMAIL, "ADMIN");

		await t.mutation(internal.e2e.seedEvent, {
			ownerEmail: E2E_EMAIL,
			daysFromToday: 2,
		});

		const [event] = await t.run((ctx) => ctx.db.query("events").collect());
		expect(event.date).toBe("2026-03-12");
	});

	test("takes its title, place, hours and spots from the caller", async () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		const t = newBackend();
		await signedInAccount(t, E2E_EMAIL, "ADMIN");

		await t.mutation(internal.e2e.seedEvent, {
			ownerEmail: E2E_EMAIL,
			title: "Spring Fair",
			location: "Plaza",
			startTime: "09:00",
			endTime: "12:30",
			spotsTotal: 5,
			daysFromToday: 1,
		});

		const [event] = await t.run((ctx) => ctx.db.query("events").collect());
		expect(event).toMatchObject({
			title: "Spring Fair",
			location: "Plaza",
			date: "2026-03-11",
			startTime: "09:00",
			endTime: "12:30",
			spotsTotal: 5,
			spotsAvailable: 5,
		});
	});

	test("is an upcoming event a student can sign up for", async () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		const t = newBackend();
		await signedInAccount(t, E2E_EMAIL, "ADMIN");
		const student = await signedInAccount(t, OTHER_E2E_EMAIL);
		await t.mutation(internal.e2e.seedEvent, { ownerEmail: E2E_EMAIL });
		const [event] = await student.as.query(api.events.listUpcomingEvents, {});

		await student.as.mutation(api.signups.signupForEvent, {
			eventId: event._id,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, {
				eventId: event._id,
			}),
		).toMatchObject({ status: "PENDING" });
	});

	test("needs an owner who has signed in", async () => {
		const t = newBackend();

		const message = await rejectionOf(
			t.mutation(internal.e2e.seedEvent, { ownerEmail: E2E_EMAIL }),
		);

		expect(message).toContain(`${E2E_EMAIL} has not signed in`);
		expect(await t.run((ctx) => ctx.db.query("events").collect())).toEqual([]);
	});
});

describe("a seeded semester", () => {
	test("is Spring 2026, 20 January to 6 May, named for the account that seeded it", async () => {
		const t = newBackend();
		const { as } = await signedInAccount(t, E2E_EMAIL);

		const name = await t.mutation(internal.e2e.seedSemester, {
			ownerEmail: E2E_EMAIL,
		});

		expect(name).toBe(`Spring 2026 (${E2E_EMAIL})`);

		const { semesters } = await as.query(api.schedule.schedule.listSemesters, {});

		expect(semesters).toEqual([
			{
				semester: `Spring 2026 (${E2E_EMAIL})`,
				startDate: "2026-01-20",
				endDate: "2026-05-06",
			},
		]);
	});

	test("takes its name and dates from the caller", async () => {
		const t = newBackend();
		const { as } = await signedInAccount(t, E2E_EMAIL);

		await t.mutation(internal.e2e.seedSemester, {
			ownerEmail: E2E_EMAIL,
			semester: "Fall 2026",
			startDate: "2026-09-02",
			endDate: "2026-12-10",
		});

		const { semesters } = await as.query(api.schedule.schedule.listSemesters, {});

		expect(semesters).toEqual([
			{
				semester: `Fall 2026 (${E2E_EMAIL})`,
				startDate: "2026-09-02",
				endDate: "2026-12-10",
			},
		]);
	});

	test("does not clash with a semester another account seeded under the same name", async () => {
		const t = newBackend();
		await signedInAccount(t, E2E_EMAIL);
		await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN");

		await t.mutation(internal.e2e.seedSemester, { ownerEmail: E2E_EMAIL });
		await t.mutation(internal.e2e.seedSemester, { ownerEmail: OTHER_E2E_EMAIL });

		const semesters = await t.run((ctx) => ctx.db.query("semesters").collect());
		expect(semesters.map((semester) => semester.semester).toSorted()).toEqual([
			`Spring 2026 (${OTHER_E2E_EMAIL})`,
			`Spring 2026 (${E2E_EMAIL})`,
		]);
	});
});

async function seedSpringWithShift(t: Backend) {
	const admin = await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN", "E2E Admin");
	const student = await signedInAccount(t, E2E_EMAIL);

	await t.mutation(internal.e2e.seedSemester, { ownerEmail: OTHER_E2E_EMAIL });

	await t.mutation(internal.e2e.seedStaffSchedule, {
		ownerEmail: OTHER_E2E_EMAIL,
		shifts: [
			{
				staffEmail: E2E_EMAIL,
				dayOfWeek: 1,
				startTime: "09:00",
				endTime: "11:00",
			},
		],
	});

	return { admin, student };
}

describe("a seeded staff schedule", () => {
	test("is the published schedule for Spring 2026, with the shifts the caller gives", async () => {
		const t = newBackend();
		const { admin } = await seedSpringWithShift(t);

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: `Spring 2026 (${OTHER_E2E_EMAIL})` },
		);

		expect(
			schedule?.shifts.map((shift) => [
				shift.userName,
				shift.dayOfWeek,
				shift.startTime,
				shift.endTime,
			]),
		).toEqual([["E2E Student", 1, "09:00", "11:00"]]);
	});

	test("is the schedule a student sees while its semester is on", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const t = newBackend();
		const { student } = await seedSpringWithShift(t);

		const view = await student.as.query(
			api.schedule.schedule.getStudentSchedule,
			{},
		);

		expect(view.selectedSemester).toBe(`Spring 2026 (${OTHER_E2E_EMAIL})`);
		expect(view.schedule?.shifts.map((shift) => shift.isCurrentUser)).toEqual([
			true,
		]);
	});

	test("belongs to the semester the caller names", async () => {
		const t = newBackend();
		const admin = await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN");
		await signedInAccount(t, E2E_EMAIL);

		await t.mutation(internal.e2e.seedStaffSchedule, {
			ownerEmail: OTHER_E2E_EMAIL,
			semester: "Fall 2026",
			shifts: [
				{
					staffEmail: E2E_EMAIL,
					dayOfWeek: 0,
					startTime: "09:00",
					endTime: "10:00",
				},
			],
		});

		const fall = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: `Fall 2026 (${OTHER_E2E_EMAIL})` },
		);

		expect(fall?.shifts).toHaveLength(1);
	});

	test("needs every staff member to have signed in", async () => {
		const t = newBackend();
		await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN");

		const message = await rejectionOf(
			t.mutation(internal.e2e.seedStaffSchedule, {
				ownerEmail: OTHER_E2E_EMAIL,
				shifts: [
					{
						staffEmail: E2E_EMAIL,
						dayOfWeek: 1,
						startTime: "09:00",
						endTime: "11:00",
					},
				],
			}),
		);

		expect(message).toContain(`${E2E_EMAIL} has not signed in`);
		expect(
			await t.run((ctx) => ctx.db.query("staffSchedules").collect()),
		).toEqual([]);
	});

	test("refuses a staff member outside the browser-test namespace", async () => {
		const t = newBackend();
		await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN");

		const message = await rejectionOf(
			t.mutation(internal.e2e.seedStaffSchedule, {
				ownerEmail: OTHER_E2E_EMAIL,
				shifts: [
					{
						staffEmail: "chris@bu.edu",
						dayOfWeek: 1,
						startTime: "09:00",
						endTime: "11:00",
					},
				],
			}),
		);

		expect(message).toContain("not a browser-test account");
	});
});

describe("a seeded class schedule", () => {
	test("is the student's current schedule with the classes the caller gives", async () => {
		const t = newBackend();
		const student = await signedInAccount(t, E2E_EMAIL);

		const classes = [
			{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
		];

		await t.mutation(internal.e2e.seedClassSchedule, { email: E2E_EMAIL, classes });

		const user = await student.as.query(api.users.getCurrentUser, {});

		expect(user?.schedule?.current?.filename).toBe("class-schedule.pdf");
		expect(user?.schedule?.current?.classes).toEqual(classes);
	});

	test("needs a browser-test account", async () => {
		const t = newBackend();

		expect(
			await rejectionOf(
				t.mutation(internal.e2e.seedClassSchedule, {
					email: "someone@bu.edu",
					classes: [],
				}),
			),
		).toBe("someone@bu.edu is not a browser-test account");
	});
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

describe("a revoked access grant", () => {
	for (const flag of [undefined, "0", "true", ""]) {
		test(`cannot be made when E2E_TEST is ${JSON.stringify(flag)}`, async () => {
			const t = newBackend();
			const { as } = await signedInAccount(t, E2E_EMAIL);

			if (flag === undefined) delete process.env.E2E_TEST;
			else process.env.E2E_TEST = flag;

			const message = await rejectionOf(
				t.mutation(internal.e2e.revokeAccessGrant, { email: E2E_EMAIL }),
			);

			expect(message).toContain(REFUSAL);
			expect((await as.query(api.users.getAccess, {}))?.accessStatus).toBe(
				"ACTIVE",
			);
		});
	}

	test("turns a signed-in student's access off", async () => {
		const t = newBackend();
		const { as } = await signedInAccount(t, E2E_EMAIL);

		await t.mutation(internal.e2e.revokeAccessGrant, { email: E2E_EMAIL });

		expect(await as.query(api.users.getAccess, {})).toEqual({
			accessStatus: "REVOKED",
			role: "STUDENT",
			canManageEvents: false,
		});
	});

	test("is refused for an email outside the browser-test namespace", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const message = await rejectionOf(
			t.mutation(internal.e2e.revokeAccessGrant, { email: student.email }),
		);

		expect(message).toContain("not a browser-test account");
	});

	test("needs an account that has a grant", async () => {
		const t = newBackend();

		const message = await rejectionOf(
			t.mutation(internal.e2e.revokeAccessGrant, { email: E2E_EMAIL }),
		);

		expect(message).toContain(`${E2E_EMAIL} has no access grant`);
	});
});

async function seedEverythingFor(t: Backend, ownerEmail: string) {
	await t.mutation(internal.e2e.seedEvent, { ownerEmail });
	await t.mutation(internal.e2e.seedSemester, { ownerEmail });

	await t.mutation(internal.e2e.seedStaffSchedule, {
		ownerEmail,
		shifts: [
			{
				staffEmail: ownerEmail,
				dayOfWeek: 1,
				startTime: "09:00",
				endTime: "11:00",
			},
		],
	});
}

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

	test("removes the events, semesters and staff schedule it seeded and leaves another account's", async () => {
		const t = newBackend();
		const { user } = await signedInAccount(t, E2E_EMAIL, "ADMIN");
		await signedInAccount(t, OTHER_E2E_EMAIL, "ADMIN");

		await seedEverythingFor(t, E2E_EMAIL);
		await seedEverythingFor(t, OTHER_E2E_EMAIL);

		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		const left = await t.run(async (ctx) => ({
			events: await ctx.db.query("events").collect(),
			semesters: await ctx.db.query("semesters").collect(),
			schedules: await ctx.db.query("staffSchedules").collect(),
			shifts: await ctx.db.query("staffShifts").collect(),
		}));

		expect(left.events.map((event) => event.createdBy)).not.toContain(user._id);
		expect(left.events).toHaveLength(1);
		expect(left.semesters.map((semester) => semester.semester)).toEqual([
			`Spring 2026 (${OTHER_E2E_EMAIL})`,
		]);
		expect(left.schedules.map((schedule) => schedule.semester)).toEqual([
			`Spring 2026 (${OTHER_E2E_EMAIL})`,
		]);
		expect(left.shifts).toHaveLength(1);
	});

	test("removes a semester it seeded even when the account never signed in", async () => {
		const t = newBackend();

		await t.mutation(internal.e2e.seedSemester, { ownerEmail: E2E_EMAIL });
		await t.mutation(internal.e2e.purgeAccount, { email: E2E_EMAIL });

		expect(await t.run((ctx) => ctx.db.query("semesters").collect())).toEqual([]);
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
