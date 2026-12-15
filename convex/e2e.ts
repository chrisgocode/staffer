import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { dateInNewYork } from "../lib/read-only-schedule";
import { normalizeEmail } from "./accessControl";
import { syncOpenSpots } from "./eventCapacity";
import { saveGrant } from "./grantLifecycle";
import { classValidator } from "./schedule/state";
import { effectiveStatus, schedulesOfSemester } from "./schedule/status";

const BROWSER_TEST_EMAIL = /^e2e-[a-z0-9-]{1,40}@example\.com$/;

export const browserTestHelpersOff =
	"Browser-test helpers only run when E2E_TEST=1";

function assertBrowserTestAccount(email: string) {
	if (process.env.E2E_TEST !== "1") throw new ConvexError(browserTestHelpersOff);

	if (!BROWSER_TEST_EMAIL.test(email)) {
		throw new ConvexError(`${email} is not a browser-test account`);
	}
}

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

const DEFAULT_SEMESTER = "Spring 2026";

function taggedSemester(email: string, semester: string) {
	return `${semester} (${normalizeEmail(email)})`;
}

function daysFromTodayInNewYork(days: number) {
	const today = Date.parse(`${dateInNewYork()}T00:00:00Z`);

	return new Date(today + days * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
}

async function signedInUser(ctx: MutationCtx, email: string) {
	assertBrowserTestAccount(email);

	const user = await ctx.db
		.query("users")
		.withIndex("email", (q) => q.eq("email", normalizeEmail(email)))
		.unique();

	if (!user) throw new ConvexError(`${email} has not signed in`);

	return user;
}

export const seedAccessGrant = internalMutation({
	args: {
		email: v.string(),
		role: v.union(v.literal("ADMIN"), v.literal("STUDENT")),
		canManageEvents: v.boolean(),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		assertBrowserTestAccount(args.email);

		const email = normalizeEmail(args.email);

		const grant = await ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", email))
			.unique();

		await saveGrant(ctx.db, {
			email,
			grant,
			state:
				args.role === "ADMIN"
					? { status: "ACTIVE", role: "ADMIN" }
					: {
							status: "ACTIVE",
							role: "STUDENT",
							canManageEvents: args.canManageEvents,
						},
		});

		return null;
	},
});

export const revokeAccessGrant = internalMutation({
	args: { email: v.string() },
	returns: v.null(),
	handler: async (ctx, args) => {
		assertBrowserTestAccount(args.email);

		const email = normalizeEmail(args.email);

		const grant = await ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", email))
			.unique();

		if (!grant) throw new ConvexError(`${email} has no access grant`);

		await saveGrant(ctx.db, { email, grant, state: { status: "REVOKED" } });

		return null;
	},
});

export const seedEvent = internalMutation({
	args: {
		ownerEmail: v.string(),
		title: v.optional(v.string()),
		description: v.optional(v.string()),
		location: v.optional(v.string()),
		startTime: v.optional(v.string()),
		endTime: v.optional(v.string()),
		spotsTotal: v.optional(v.number()),
		daysFromToday: v.optional(v.number()),
	},
	returns: v.id("events"),
	handler: async (ctx, args) => {
		const owner = await signedInUser(ctx, args.ownerEmail);
		const spotsTotal = args.spotsTotal ?? 2;

		return await ctx.db.insert("events", {
			title: args.title ?? "Open House",
			description: args.description,
			location: args.location ?? "Main Hall",
			date: daysFromTodayInNewYork(args.daysFromToday ?? 7),
			startTime: args.startTime ?? "10:00",
			endTime: args.endTime ?? "14:00",
			spotsTotal,
			spotsAvailable: spotsTotal,
			updatedAt: Date.now(),
			createdBy: owner._id,
		});
	},
});

export const seedSemester = internalMutation({
	args: {
		ownerEmail: v.string(),
		semester: v.optional(v.string()),
		startDate: v.optional(v.string()),
		endDate: v.optional(v.string()),
	},
	returns: v.string(),
	handler: async (ctx, args) => {
		assertBrowserTestAccount(args.ownerEmail);

		const semester = taggedSemester(
			args.ownerEmail,
			args.semester ?? DEFAULT_SEMESTER,
		);

		await ctx.db.insert("semesters", {
			semester,
			startDate: args.startDate ?? "2026-01-20",
			endDate: args.endDate ?? "2026-05-06",
			createdAt: Date.now(),
		});

		return semester;
	},
});

export const seedStaffSchedule = internalMutation({
	args: {
		ownerEmail: v.string(),
		semester: v.optional(v.string()),
		shifts: v.array(
			v.object({
				staffEmail: v.string(),
				dayOfWeek: v.number(),
				startTime: v.string(),
				endTime: v.string(),
			}),
		),
	},
	returns: v.id("staffSchedules"),
	handler: async (ctx, args) => {
		const owner = await signedInUser(ctx, args.ownerEmail);

		const shifts = await Promise.all(
			args.shifts.map(async ({ staffEmail, ...shift }) => ({
				...shift,
				userId: (await signedInUser(ctx, staffEmail))._id,
			})),
		);

		const semester = taggedSemester(args.ownerEmail, args.semester ?? DEFAULT_SEMESTER);

		for (const schedule of await schedulesOfSemester(ctx, semester)) {
			if (effectiveStatus(schedule) === "PUBLISHED") {
				await ctx.db.patch("staffSchedules", schedule._id, { status: "SUPERSEDED", isActive: undefined });
			}
		}

		const scheduleId = await ctx.db.insert("staffSchedules", {
			semester,
			createdAt: Date.now(),
			createdBy: owner._id,
			status: "PUBLISHED",
		});

		await Promise.all(
			shifts.map((shift) => ctx.db.insert("staffShifts", { scheduleId, ...shift })),
		);

		return scheduleId;
	},
});

export const seedClassSchedule = internalMutation({
	args: { email: v.string(), classes: v.array(classValidator) },
	returns: v.null(),
	handler: async (ctx, args) => {
		const user = await signedInUser(ctx, args.email);

		const fileId = await ctx.storage.store(
			new Blob(["%PDF-1.4"], { type: "application/pdf" }),
		);

		if (user.schedule?.current) await ctx.storage.delete(user.schedule.current.fileId);

		await ctx.db.patch("users", user._id, {
			schedule: {
				current: { fileId, filename: "class-schedule.pdf", classes: args.classes },
			},
		});

		return null;
	},
});

export const purgeAccount = internalMutation({
	args: { email: v.string() },
	returns: v.null(),
	handler: async (ctx, args) => {
		assertBrowserTestAccount(args.email);

		const email = normalizeEmail(args.email);

		const user = await ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", email))
			.unique();

		await deleteGrants(ctx, { email, userId: user?._id });
		await deleteSemestersSeededFor(ctx, email);

		if (!user) return null;

		await deleteSignupsOf(ctx, user._id);
		await deleteEventsCreatedBy(ctx, user._id);
		await deleteStaffWorkOf(ctx, user._id);
		await deleteSignInRecordsOf(ctx, user._id);
		await deleteFilesOf(ctx, user);
		await ctx.db.delete("users", user._id);

		return null;
	},
});

async function deleteGrants(
	ctx: MutationCtx,
	owner: { email: string; userId: Id<"users"> | undefined },
) {
	const byEmail = await ctx.db
		.query("accessGrants")
		.withIndex("by_email", (q) => q.eq("email", owner.email))
		.collect();

	const { userId } = owner;

	const byUser = userId
		? await ctx.db
				.query("accessGrants")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.collect()
		: [];

	const grantIds = new Set([...byEmail, ...byUser].map((grant) => grant._id));

	await Promise.all(
		[...grantIds].map((grantId) => ctx.db.delete("accessGrants", grantId)),
	);
}

async function deleteSemestersSeededFor(ctx: MutationCtx, email: string) {
	const tag = ` (${email})`;

	const semesters = (await ctx.db.query("semesters").collect()).filter(
		(semester) => semester.semester.endsWith(tag),
	);

	await Promise.all(
		semesters.map((semester) => ctx.db.delete("semesters", semester._id)),
	);
}

async function deleteSignupsOf(ctx: MutationCtx, studentId: Id<"users">) {
	const signups = await ctx.db
		.query("signups")
		.withIndex("by_student_id", (q) => q.eq("studentId", studentId))
		.collect();

	await Promise.all(
		signups.map((signup) => ctx.db.delete("signups", signup._id)),
	);

	const eventIds = new Set(signups.map((signup) => signup.eventId));

	await Promise.all(
		[...eventIds].map((eventId) => syncOpenSpots(ctx, eventId)),
	);
}

async function deleteEventsCreatedBy(ctx: MutationCtx, userId: Id<"users">) {
	const events = (await ctx.db.query("events").collect()).filter(
		(event) => event.createdBy === userId,
	);

	for (const event of events) {
		const signups = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", event._id))
			.collect();

		await Promise.all(
			signups.map((signup) => ctx.db.delete("signups", signup._id)),
		);
		await ctx.db.delete("events", event._id);
	}
}

async function deleteStaffWorkOf(ctx: MutationCtx, userId: Id<"users">) {
	const schedules = (await ctx.db.query("staffSchedules").collect()).filter(
		(schedule) => schedule.createdBy === userId,
	);

	const scheduleIds = new Set(schedules.map((schedule) => schedule._id));

	const shifts = (await ctx.db.query("staffShifts").collect()).filter(
		(shift) => shift.userId === userId || scheduleIds.has(shift.scheduleId),
	);

	await Promise.all(shifts.map((shift) => ctx.db.delete("staffShifts", shift._id)));
	await Promise.all(
		schedules.map((schedule) => ctx.db.delete("staffSchedules", schedule._id)),
	);
}

async function deleteSignInRecordsOf(ctx: MutationCtx, userId: Id<"users">) {
	const accounts = await ctx.db
		.query("authAccounts")
		.withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
		.collect();

	const sessions = await ctx.db
		.query("authSessions")
		.withIndex("userId", (q) => q.eq("userId", userId))
		.collect();

	for (const account of accounts) {
		const codes = await ctx.db
			.query("authVerificationCodes")
			.withIndex("accountId", (q) => q.eq("accountId", account._id))
			.collect();

		await Promise.all(
			codes.map((code) => ctx.db.delete("authVerificationCodes", code._id)),
		);
		await ctx.db.delete("authAccounts", account._id);
	}

	for (const session of sessions) {
		const tokens = await ctx.db
			.query("authRefreshTokens")
			.withIndex("sessionId", (q) => q.eq("sessionId", session._id))
			.collect();

		await Promise.all(
			tokens.map((token) => ctx.db.delete("authRefreshTokens", token._id)),
		);
		await ctx.db.delete("authSessions", session._id);
	}
}

async function deleteFilesOf(ctx: MutationCtx, user: Doc<"users">) {
	const fileIds = [
		user.imageId,
		user.schedule?.current?.fileId,
		user.schedule?.upload?.kind === "parsing"
			? user.schedule.upload.fileId
			: undefined,
	].filter((fileId) => fileId !== undefined);

	await Promise.all(fileIds.map((fileId) => ctx.storage.delete(fileId)));
}
