import { ConvexError, v } from "convex/values";
import { dateInNewYork } from "../lib/read-only-schedule";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import {
	demoAccounts,
	demoAccountsEnabled,
	demoAccountsOff,
} from "./demoAccounts";
import { syncOpenSpots } from "./eventCapacity";
import { saveGrant } from "./grantLifecycle";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The semester the sample schedule is published for. */
const demoSemester = "Demo Semester";

/**
 * Gives a fresh PR preview demo accounts and a little data to look at.
 * preview.yml runs it with `convex deploy --preview-run`, which Convex only
 * does for a preview deployment, after every deploy.
 *
 * - Creates each demo account's user and, through `saveGrant`, an active
 *   grant, only when missing. A grant that exists is never touched, so a role
 *   change or revoke made in the preview survives the next push.
 * - Adds sample events, signups and a published schedule only in the run that
 *   creates the demo administrator, i.e. on a fresh preview. A later deploy
 *   never brings back what someone deleted.
 * - Throws unless `PREVIEW_DEMO_ACCOUNTS` is `true`, which production must
 *   never have (`demoAccounts.ts`). Internal, so only a deploy key calls it.
 */
export const seedDemoAccounts = internalMutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		if (!demoAccountsEnabled(process.env)) {
			throw new ConvexError(demoAccountsOff);
		}

		const admin = await ensureAccount(ctx, demoAccounts.admin);
		const student = await ensureAccount(ctx, demoAccounts.student);
		const manager = await ensureAccount(ctx, demoAccounts.eventManager);

		if (admin.created) {
			await addSampleData(ctx, {
				admin: admin.userId,
				student: student.userId,
				manager: manager.userId,
			});
		}

		return null;
	},
});

/** The account's user, and its grant when it has none. */
async function ensureAccount(
	ctx: MutationCtx,
	account: (typeof demoAccounts)[keyof typeof demoAccounts],
) {
	const existing = await ctx.db
		.query("users")
		.withIndex("email", (q) => q.eq("email", account.email))
		.unique();

	const userId =
		existing?._id ??
		(await ctx.db.insert("users", { name: account.name, email: account.email }));

	const grant = await ctx.db
		.query("accessGrants")
		.withIndex("by_email", (q) => q.eq("email", account.email))
		.unique();

	if (!grant) {
		await saveGrant(ctx.db, {
			email: account.email,
			grant: null,
			userId,
			state: account.state,
		});
	}

	return { userId, created: !existing };
}

async function addSampleData(
	ctx: MutationCtx,
	users: {
		admin: Id<"users">;
		student: Id<"users">;
		manager: Id<"users">;
	},
) {
	const now = Date.now();
	const inDays = (days: number) => dateInNewYork(new Date(now + days * DAY_MS));

	const event = (
		days: number,
		details: {
			title: string;
			location: string;
			startTime: string;
			endTime: string;
			spotsTotal: number;
		},
	) =>
		ctx.db.insert("events", {
			...details,
			date: inDays(days),
			createdBy: users.admin,
			spotsAvailable: details.spotsTotal,
			updatedAt: now,
		});

	const openHouse = await event(2, {
		title: "Welcome Open House",
		location: "Newbury Center Lounge",
		startTime: "10:00",
		endTime: "14:00",
		spotsTotal: 6,
	});

	const workshop = await event(5, {
		title: "Resume Workshop",
		location: "Study Room 2",
		startTime: "13:00",
		endTime: "16:00",
		spotsTotal: 3,
	});

	await event(9, {
		title: "Game Night",
		location: "Newbury Center Lounge",
		startTime: "18:00",
		endTime: "21:00",
		spotsTotal: 10,
	});

	const signups = [
		{ eventId: openHouse, user: users.student, status: "SCHEDULED", start: "10:00", end: "12:00" },
		{ eventId: workshop, user: users.student, status: "PENDING", start: "13:00", end: "15:00" },
		{ eventId: openHouse, user: users.manager, status: "PENDING", start: "12:00", end: "14:00" },
	] as const;

	for (const signup of signups) {
		const person = await ctx.db.get("users", signup.user);

		if (!person) throw new Error("A demo user is missing");
		await ctx.db.insert("signups", {
			eventId: signup.eventId,
			studentId: signup.user,
			studentName: person.name,
			studentEmail: person.email,
			status: signup.status,
			timeslots: [{ startTime: signup.start, endTime: signup.end }],
		});
	}

	await syncOpenSpots(ctx, openHouse);
	await syncOpenSpots(ctx, workshop);

	await ctx.db.insert("semesters", {
		semester: demoSemester,
		startDate: inDays(-60),
		endDate: inDays(60),
		createdAt: now,
	});

	const scheduleId = await ctx.db.insert("staffSchedules", {
		semester: demoSemester,
		createdAt: now,
		createdBy: users.admin,
		isActive: true,
	});

	const shifts = [
		{ userId: users.student, dayOfWeek: 0, startTime: "09:00", endTime: "13:00" },
		{ userId: users.student, dayOfWeek: 2, startTime: "13:00", endTime: "17:00" },
		{ userId: users.manager, dayOfWeek: 1, startTime: "09:00", endTime: "13:00" },
		{ userId: users.manager, dayOfWeek: 3, startTime: "13:00", endTime: "17:00" },
	];

	for (const shift of shifts) {
		await ctx.db.insert("staffShifts", { scheduleId, ...shift });
	}
}
