import { ConvexError, v } from "convex/values";
import { newYorkMinute } from "../lib/next-up";
import { formatTimeRange } from "../lib/date-utils";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, query, type QueryCtx } from "./_generated/server";
import { eventDay, notify } from "./inbox";
import { getUserAccess, requireActiveUser, requireAdmin, requireStudent } from "./permissions";
import { isStale, shiftOccurrence } from "./schedule/coverage";
import { availabilityOn, type fitFor } from "./upcomingWork";
import { recordFeatureUse } from "./analytics";

const NOTE_LIMIT = 200;

type Request = Doc<"coverageRequests">;

function when(request: Request) {
	return `${eventDay(request.date)}, ${formatTimeRange(request.startTime, request.endTime)}`;
}

async function nameOf(ctx: QueryCtx, userId: Id<"users">) {
	return (await ctx.db.get("users", userId))?.name ?? "A student";
}

async function offersOn(ctx: QueryCtx, requestId: Id<"coverageRequests">) {
	return await ctx.db.query("coverageOffers").withIndex("by_request_and_volunteer", (q) => q.eq("requestId", requestId)).collect();
}

async function openRequest(ctx: QueryCtx, requestId: Id<"coverageRequests">) {
	const request = await ctx.db.get("coverageRequests", requestId);

	if (!request) throw new ConvexError("Coverage request not found");

	if (request.status !== "OPEN") throw new ConvexError("This request is no longer open");

	if (`${request.date}T${request.startTime}` <= newYorkMinute()) throw new ConvexError("That shift has already started");

	return request;
}

function conflictIn(fit: ReturnType<typeof fitFor>, request: Request) {
	const { overlaps } = fit({ date: request.date, startTime: request.startTime, endTime: request.endTime });

	if (overlaps.some((overlap) => overlap.source === "class")) return "class";

	if (overlaps.some((overlap) => overlap.source === "work")) return "work";

	return null;
}

async function conflictFor(ctx: QueryCtx, volunteer: Doc<"users">, request: Request) {
	const availabilityOf = await availabilityOn(ctx, [request.date]);
	const { fit } = await availabilityOf(volunteer);

	return conflictIn(fit, request);
}

async function adminIds(ctx: MutationCtx) {
	const users = await ctx.db.query("users").collect();
	const access = await Promise.all(users.map(async (user) => ({ user, granted: await getUserAccess(ctx, user) })));

	return access.flatMap(({ user, granted }) => granted?.status === "ACTIVE" && granted.role === "ADMIN" ? [user._id] : []);
}

export const requestCoverage = mutation({
	args: { shiftId: v.id("staffShifts"), date: v.string(), note: v.optional(v.string()) },
	returns: v.id("coverageRequests"),
	handler: async (ctx, { shiftId, date, note }) => {
		const { user } = await requireStudent(ctx);
		const owned = await ctx.db.get("staffShifts", shiftId);

		if (owned?.userId !== user._id) throw new ConvexError("You can only ask for coverage of your own shift");

		const shift = await shiftOccurrence(ctx, shiftId, date);

		if (!shift) throw new ConvexError("That shift doesn't happen on that date");

		if (`${date}T${shift.startTime}` <= newYorkMinute()) throw new ConvexError("That shift has already started");

		const existing = await ctx.db.query("coverageRequests").withIndex("by_shift_and_date", (q) => q.eq("shiftId", shiftId).eq("date", date)).collect();

		if (existing.some((request) => request.status !== "CANCELLED")) throw new ConvexError("Coverage is already requested for that shift");

		const requestId = await ctx.db.insert("coverageRequests", {
			shiftId,
			scheduleId: shift.scheduleId,
			date,
			startTime: shift.startTime,
			endTime: shift.endTime,
			requesterId: user._id,
			note: note?.trim().slice(0, NOTE_LIMIT) || undefined,
			status: "OPEN",
			createdAt: Date.now(),
		});

		await recordFeatureUse(ctx, user._id, "coverage_requested", { request_id: requestId });

		return requestId;
	},
});

export const cancelCoverage = mutation({
	args: { requestId: v.id("coverageRequests") },
	returns: v.null(),
	handler: async (ctx, { requestId }) => {
		const { user } = await requireStudent(ctx);
		const request = await openRequest(ctx, requestId);

		if (request.requesterId !== user._id) throw new ConvexError("You can only withdraw your own request");

		await ctx.db.patch("coverageRequests", requestId, { status: "CANCELLED" });
		await recordFeatureUse(ctx, user._id, "coverage_withdrawn", { request_id: requestId });
		await notify(ctx, (await offersOn(ctx, requestId)).map((offer) => offer.volunteerId), {
			kind: "coverageWithdrawn",
			subject: requestId,
			title: "Coverage withdrawn",
			body: `${user.name} no longer needs coverage on ${eventDay(request.date)}`,
			url: "/student/schedule",
		});

		return null;
	},
});

export const offerCoverage = mutation({
	args: { requestId: v.id("coverageRequests") },
	returns: v.null(),
	handler: async (ctx, { requestId }) => {
		const { user } = await requireStudent(ctx);
		const request = await openRequest(ctx, requestId);

		if (request.requesterId === user._id) throw new ConvexError("You can't cover your own shift");

		const conflict = await conflictFor(ctx, user, request);

		if (conflict === "class") throw new ConvexError("That shift overlaps your class");

		if (conflict === "work") throw new ConvexError("That shift overlaps your confirmed work");

		const existing = await ctx.db.query("coverageOffers")
			.withIndex("by_request_and_volunteer", (q) => q.eq("requestId", requestId).eq("volunteerId", user._id))
			.first();

		if (existing) return null;

		await ctx.db.insert("coverageOffers", { requestId, volunteerId: user._id, createdAt: Date.now() });
		await recordFeatureUse(ctx, user._id, "coverage_offered", { request_id: requestId });
		await notify(ctx, await adminIds(ctx), {
			kind: "coverageOffered",
			subject: `${requestId}|${user._id}`,
			title: "Coverage offered",
			body: `${user.name} offered to cover ${await nameOf(ctx, request.requesterId)} on ${when(request)}`,
			url: "/admin#coverage",
		});

		return null;
	},
});

export const withdrawOffer = mutation({
	args: { requestId: v.id("coverageRequests") },
	returns: v.null(),
	handler: async (ctx, { requestId }) => {
		const { user } = await requireStudent(ctx);

		await openRequest(ctx, requestId);

		const offer = await ctx.db.query("coverageOffers")
			.withIndex("by_request_and_volunteer", (q) => q.eq("requestId", requestId).eq("volunteerId", user._id))
			.first();

		if (offer) await ctx.db.delete("coverageOffers", offer._id);

		return null;
	},
});

async function passOf(ctx: QueryCtx, userId: Id<"users">, requestId: Id<"coverageRequests">) {
	return await ctx.db.query("coveragePasses")
		.withIndex("by_user_and_request", (q) => q.eq("userId", userId).eq("requestId", requestId))
		.first();
}

export const passOnCoverage = mutation({
	args: { requestId: v.id("coverageRequests") },
	returns: v.null(),
	handler: async (ctx, { requestId }) => {
		const { user } = await requireStudent(ctx);
		const request = await openRequest(ctx, requestId);

		if (request.requesterId === user._id) throw new ConvexError("You can't pass on your own request");

		const offer = await ctx.db.query("coverageOffers")
			.withIndex("by_request_and_volunteer", (q) => q.eq("requestId", requestId).eq("volunteerId", user._id))
			.first();

		if (offer) await ctx.db.delete("coverageOffers", offer._id);

		if (!await passOf(ctx, user._id, requestId)) {
			await ctx.db.insert("coveragePasses", { requestId, userId: user._id, createdAt: Date.now() });
			await recordFeatureUse(ctx, user._id, "coverage_passed", { request_id: requestId });
		}

		return null;
	},
});

export const undoPassOnCoverage = mutation({
	args: { requestId: v.id("coverageRequests") },
	returns: v.null(),
	handler: async (ctx, { requestId }) => {
		const { user } = await requireStudent(ctx);
		const pass = await passOf(ctx, user._id, requestId);

		if (pass) await ctx.db.delete("coveragePasses", pass._id);

		return null;
	},
});

export const approveCoverage = mutation({
	args: { requestId: v.id("coverageRequests"), volunteerId: v.id("users") },
	returns: v.null(),
	handler: async (ctx, { requestId, volunteerId }) => {
		const { user: admin } = await requireAdmin(ctx);
		const request = await openRequest(ctx, requestId);

		if (await isStale(ctx, request)) throw new ConvexError("This shift changed after coverage was requested");

		const offers = await offersOn(ctx, requestId);
		const volunteer = await ctx.db.get("users", volunteerId);
		const access = volunteer && await getUserAccess(ctx, volunteer);

		if (!volunteer || !offers.some((offer) => offer.volunteerId === volunteerId)) throw new ConvexError("That student hasn't offered to cover this shift");

		if (access?.status !== "ACTIVE" || access.role !== "STUDENT" || await conflictFor(ctx, volunteer, request)) {
			throw new ConvexError(`${volunteer.name} is no longer free for that shift`);
		}

		await ctx.db.patch("coverageRequests", requestId, { status: "COVERED", coveredBy: volunteerId, decidedBy: admin._id, decidedAt: Date.now() });
		await recordFeatureUse(ctx, admin._id, "coverage_approved", { request_id: requestId });

		const requester = await nameOf(ctx, request.requesterId);
		const shared = { subject: requestId, url: "/student/schedule" };

		await notify(ctx, [request.requesterId], { ...shared, kind: "coverageApproved", title: "Coverage approved", body: `${volunteer.name} is covering your shift on ${when(request)}` });
		await notify(ctx, [volunteerId], { ...shared, kind: "coverageAssigned", title: "Shift added", body: `You're covering ${requester} on ${when(request)}` });
		await notify(ctx, offers.flatMap((offer) => offer.volunteerId === volunteerId ? [] : [offer.volunteerId]), {
			...shared, kind: "coverageFilled", title: "Coverage filled", body: `${volunteer.name} is covering ${requester} on ${eventDay(request.date)}`,
		});

		return null;
	},
});

const studentOpen = v.object({
	_id: v.id("coverageRequests"),
	shiftId: v.id("staffShifts"),
	date: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	requester: v.string(),
	note: v.optional(v.string()),
	offered: v.boolean(),
});

const studentMine = v.object({
	_id: v.id("coverageRequests"),
	shiftId: v.id("staffShifts"),
	date: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	status: v.union(v.literal("OPEN"), v.literal("COVERED")),
	offers: v.number(),
	coveredBy: v.union(v.string(), v.null()),
	stale: v.boolean(),
});

async function upcoming(ctx: QueryCtx) {
	const now = newYorkMinute();

	const requests = await ctx.db.query("coverageRequests").withIndex("by_status_and_date", (q) => q.eq("status", "OPEN").gte("date", now.slice(0, 10))).collect();
	const covered = await ctx.db.query("coverageRequests").withIndex("by_status_and_date", (q) => q.eq("status", "COVERED").gte("date", now.slice(0, 10))).collect();

	return [...requests, ...covered]
		.filter((request) => `${request.date}T${request.startTime}` > now)
		.toSorted((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
}

export const listForStudent = query({
	args: {},
	returns: v.object({ mine: v.array(studentMine), open: v.array(studentOpen) }),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);
		const requests = await upcoming(ctx);
		const mine = [];
		const open = [];

		for (const request of requests) {
			const { _id, shiftId, date, startTime, endTime, status, note } = request;
			const offers = await offersOn(ctx, _id);
			const stale = await isStale(ctx, request);

			if (request.requesterId === user._id && status !== "CANCELLED") {
				const coveredBy = request.coveredBy ? await nameOf(ctx, request.coveredBy) : null;

				mine.push({ _id, shiftId, date, startTime, endTime, status, offers: offers.length, coveredBy, stale });
			} else if (status === "OPEN" && !stale && !await passOf(ctx, user._id, _id)) {
				open.push({ _id, shiftId, date, startTime, endTime, requester: await nameOf(ctx, request.requesterId), note, offered: offers.some((offer) => offer.volunteerId === user._id) });
			}
		}

		return { mine, open };
	},
});

export const listForAdmin = query({
	args: {},
	returns: v.array(v.object({
		_id: v.id("coverageRequests"),
		date: v.string(),
		startTime: v.string(),
		endTime: v.string(),
		requester: v.string(),
		note: v.optional(v.string()),
		stale: v.boolean(),
		offers: v.array(v.object({ volunteerId: v.id("users"), name: v.string(), free: v.boolean() })),
	})),
	handler: async (ctx) => {
		await requireAdmin(ctx);
		const requests = (await upcoming(ctx)).filter((request) => request.status === "OPEN");

		if (!requests.length) return [];

		const queue = await Promise.all(requests.map(async (request) => ({ request, offered: await offersOn(ctx, request._id) })));
		const availabilityOf = await availabilityOn(ctx, [...new Set(requests.map((request) => request.date))]);
		const volunteerIds = new Set(queue.flatMap(({ offered }) => offered.map((offer) => offer.volunteerId)));

		const volunteers = new Map(await Promise.all([...volunteerIds].map(async (volunteerId) => {
			const user = await ctx.db.get("users", volunteerId);

			return [volunteerId, user && { name: user.name, fit: (await availabilityOf(user)).fit }] as const;
		})));

		return await Promise.all(queue.map(async ({ request, offered }) => {
			const offers = offered.map(({ volunteerId }) => {
				const volunteer = volunteers.get(volunteerId);

				return {
					volunteerId,
					name: volunteer?.name ?? "A student",
					free: !!volunteer && conflictIn(volunteer.fit, request) === null,
				};
			});

			return {
				_id: request._id,
				date: request.date,
				startTime: request.startTime,
				endTime: request.endTime,
				requester: await nameOf(ctx, request.requesterId),
				note: request.note,
				stale: await isStale(ctx, request),
				offers,
			};
		}));
	},
});
