import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { normalizeEmail } from "./accessControl";
import { syncOpenSpots } from "./eventCapacity";
import { saveGrant } from "./grantLifecycle";

const BROWSER_TEST_EMAIL = /^e2e-[a-z0-9-]{1,40}@example\.com$/;

export const browserTestHelpersOff =
	"Browser-test helpers only run when E2E_TEST=1";

function assertBrowserTestAccount(email: string) {
	if (process.env.E2E_TEST !== "1") throw new ConvexError(browserTestHelpersOff);

	if (!BROWSER_TEST_EMAIL.test(email)) {
		throw new ConvexError(`${email} is not a browser-test account`);
	}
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
