import { v } from "convex/values";
import { isStale } from "./schedule/coverage";
import type { Doc } from "./_generated/dataModel";
import {
	env,
	internalMutation,
	internalQuery,
	mutation,
	query,
	type QueryCtx,
} from "./_generated/server";
import { generateSecureToken } from "./grantLifecycle";
import {
	getActiveIdentity,
	getUserAccess,
	requireStudent,
} from "./permissions";
import { listPublishedSchedules } from "./schedule/status";
import { calendarClient } from "../lib/calendar-client";
import { recordFeatureUse } from "./analytics";
import { dateInNewYork } from "../lib/read-only-schedule";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const generateCalendarToken = mutation({
	args: {},
	returns: v.union(
		v.object({
			token: v.string(),
		}),
		v.null(),
	),
	handler: async (ctx) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		const token = generateSecureToken();

		await ctx.db.patch("users", userId, {
			calendarToken: token,
		});
		await recordFeatureUse(ctx, userId, "calendar_feed_created");

		return { token };
	},
});

export const getMyCalendarUrl = query({
	args: {},
	returns: v.union(
		v.object({
			url: v.string(),
			token: v.string(),
		}),
		v.null(),
	),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "STUDENT") return null;
		const { user } = identity;

		if (!user.calendarToken) {
			return null;
		}

		const siteUrl = env.CONVEX_SITE_URL || "";

		return {
			url: `${siteUrl}/calendar/${user.calendarToken}.ics`,
			token: user.calendarToken,
		};
	},
});

const feedItems = v.array(
	v.union(
		v.object({
			type: v.literal("coverage"),
			requestId: v.id("coverageRequests"),
			date: v.string(),
			startTime: v.string(),
			endTime: v.string(),
			updatedAt: v.number(),
		}),
		v.object({
			type: v.literal("event"),
			signupId: v.id("signups"),
			eventTitle: v.string(),
			eventDescription: v.optional(v.string()),
			eventLocation: v.string(),
			eventDate: v.string(),
			eventStartTime: v.string(),
			eventEndTime: v.string(),
			timeslots: v.array(
				v.object({
					startTime: v.string(),
					endTime: v.string(),
				}),
			),
			eventUpdatedAt: v.number(),
		}),
		v.object({
			type: v.literal("shift"),
			shiftId: v.id("staffShifts"),
			coveredDates: v.array(v.string()),
			scheduleId: v.id("staffSchedules"),
			semester: v.string(),
			dayOfWeek: v.number(),
			startTime: v.string(),
			endTime: v.string(),
			scheduleCreatedAt: v.number(),
			semesterStartDate: v.optional(v.string()),
			semesterEndDate: v.optional(v.string()),
		}),
	),
);

export const getFeed = internalQuery({
	args: {
		token: v.string(),
		newYorkDate: v.string(),
		holidaysFrom: v.string(),
		holidaysUntil: v.string(),
	},
	returns: v.object({
		items: feedItems,
		holidays: v.array(v.object({
			date: v.string(),
			name: v.string(),
			isSubstitution: v.boolean(),
		})),
		fetchNeedsRecording: v.boolean(),
	}),
	handler: async (ctx, { token, newYorkDate, holidaysFrom, holidaysUntil }) => {
		const user = await ctx.db
			.query("users")
			.withIndex("by_calendar_token", (q) => q.eq("calendarToken", token))
			.unique();

		const items = user ? await feedItemsOf(ctx, user) : [];

		const coveredDates = [
			holidaysFrom,
			holidaysUntil,
			...items.flatMap((item) =>
				item.type === "shift" ? [item.semesterStartDate, item.semesterEndDate] : [],
			),
		]
			.filter((date) => date !== undefined)
			.toSorted();

		const holidays = await ctx.db
			.query("holidays")
			.withIndex("by_date", (q) =>
				q.gte("date", coveredDates[0]).lte("date", coveredDates[coveredDates.length - 1]),
			)
			.collect();

		return {
			items,
			holidays: holidays.map(({ date, name, isSubstitution }) => ({ date, name, isSubstitution: isSubstitution ?? false })),
			fetchNeedsRecording: user !== null &&
				(user.calendarFetchedAt === undefined || user.calendarSyncedOn !== newYorkDate),
		};
	},
});

async function feedItemsOf(ctx: QueryCtx, user: Doc<"users">) {
	const access = await getUserAccess(ctx, user);

	if (access?.status !== "ACTIVE" || access.role !== "STUDENT") {
		return [];
	}

	const results: typeof feedItems.type = [];

	const assignments = await ctx.db.query("coverageRequests")
		.withIndex("by_volunteer", (q) => q.eq("coveredBy", user._id))
		.collect();

	for (const request of assignments) {
		if (request.status !== "COVERED" || await isStale(ctx, request)) continue;

		results.push({
			type: "coverage",
			requestId: request._id,
			date: request.date,
			startTime: request.startTime,
			endTime: request.endTime,
			updatedAt: request.decidedAt ?? request.createdAt,
		});
	}

	const requests = await ctx.db.query("coverageRequests")
		.withIndex("by_requester", (q) => q.eq("requesterId", user._id))
		.collect();

	const signups = await ctx.db
		.query("signups")
		.withIndex("by_student_id", (q) => q.eq("studentId", user._id))
		.collect();

	const scheduledEvents = await Promise.all(
		signups
			.filter((signup) => signup.status === "SCHEDULED")
			.map(async (signup) => {
				const event = await ctx.db.get("events", signup.eventId);

				if (!event) return null;

				return {
					type: "event" as const,
					signupId: signup._id,
					eventTitle: event.title,
					eventDescription: event.description,
					eventLocation: event.location,
					eventDate: event.date,
					eventStartTime: event.startTime,
					eventEndTime: event.endTime,
					timeslots: signup.timeslots,
					eventUpdatedAt: event.updatedAt,
				};
			}),
	);

	results.push(
		...scheduledEvents.filter((e) => e !== null),
	);

	for (const schedule of await listPublishedSchedules(ctx)) {
		const semesterData = await ctx.db
			.query("semesters")
			.withIndex("by_semester", (q) => q.eq("semester", schedule.semester))
			.first();

		const userShifts = await ctx.db
			.query("staffShifts")
			.withIndex("by_schedule_and_user", (q) =>
				q.eq("scheduleId", schedule._id).eq("userId", user._id),
			)
			.collect();

		for (const shift of userShifts) {
			results.push({
				type: "shift" as const,
				shiftId: shift._id,
				coveredDates: requests.filter((r) => r.shiftId === shift._id && r.status === "COVERED").map((r) => r.date),
				scheduleId: schedule._id,
				semester: schedule.semester,
				dayOfWeek: shift.dayOfWeek,
				startTime: shift.startTime,
				endTime: shift.endTime,
				scheduleCreatedAt: schedule.createdAt,
				semesterStartDate: semesterData?.startDate,
				semesterEndDate: semesterData?.endDate,
			});
		}
	}

	return results;
}

export const storeHolidays = internalMutation({
	args: {
		holidays: v.array(
			v.object({
				date: v.string(),
				name: v.string(),
				semester: v.optional(v.string()),
				isMonday: v.boolean(),
				isSubstitution: v.optional(v.boolean()),
			}),
		),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const now = Date.now();

		for (const holiday of args.holidays) {
			const dateStr = holiday.date;
			const dateMatch = ISO_DATE.test(dateStr);
			const parsedDate = Date.parse(dateStr);
			const isValidDate = !isNaN(parsedDate);

			if (!dateMatch || !isValidDate) {
				console.warn(
					`Skipping holiday with invalid date: "${dateStr}" (name: "${holiday.name}")`,
				);
				continue;
			}

			const isSubstitution = holiday.isSubstitution ?? false;

			const existing = await ctx.db
				.query("holidays")
				.withIndex("by_date", (q) => q.eq("date", dateStr))
				.first();

			if (existing) {
				await ctx.db.patch("holidays", existing._id, {
					name: holiday.name,
					semester: holiday.semester,
					isMonday: holiday.isMonday,
					isSubstitution: isSubstitution,
					scrapedAt: now,
				});
			} else {
				await ctx.db.insert("holidays", {
					date: dateStr,
					name: holiday.name,
					semester: holiday.semester,
					isMonday: holiday.isMonday,
					isSubstitution: isSubstitution,
					scrapedAt: now,
				});
			}
		}

		return null;
	},
});

export const getMondayHolidays = internalQuery({
	args: {
		startDate: v.string(),
		endDate: v.string(),
	},
	returns: v.array(
		v.object({
			date: v.string(),
			name: v.string(),
		}),
	),
	handler: async (ctx, args) => {
		const holidays = await ctx.db
			.query("holidays")
			.withIndex("by_monday", (q) => q.eq("isMonday", true))
			.collect();

		const start = new Date(args.startDate);
		const end = new Date(args.endDate);

		if (isNaN(start.getTime())) {
			throw new Error(
				`Invalid startDate: "${args.startDate}" is not a valid date`,
			);
		}

		if (isNaN(end.getTime())) {
			throw new Error(`Invalid endDate: "${args.endDate}" is not a valid date`);
		}

		return holidays
			.filter((holiday) => {
				const holidayDate = new Date(holiday.date);

				if (isNaN(holidayDate.getTime())) {
					console.warn(
						`Skipping holiday with invalid date: "${holiday.date}" (name: "${holiday.name}")`,
					);

					return false;
				}

				return holidayDate >= start && holidayDate <= end;
			})
			.map((h) => ({
				date: h.date,
				name: h.name,
			}));
	},
});

export const storeSemesters = internalMutation({
	args: {
		semesters: v.array(
			v.object({
				semester: v.string(),
				startDate: v.string(),
				endDate: v.string(),
			}),
		),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const now = Date.now();

		for (const semester of args.semesters) {
			const startDateMatch = ISO_DATE.test(semester.startDate);
			const endDateMatch = ISO_DATE.test(semester.endDate);
			const parsedStart = Date.parse(semester.startDate);
			const parsedEnd = Date.parse(semester.endDate);
			const isValidStart = !isNaN(parsedStart);
			const isValidEnd = !isNaN(parsedEnd);

			if (!startDateMatch || !isValidStart) {
				console.warn(
					`Skipping semester with invalid startDate: "${semester.startDate}" (semester: "${semester.semester}")`,
				);
				continue;
			}

			if (!endDateMatch || !isValidEnd) {
				console.warn(
					`Skipping semester with invalid endDate: "${semester.endDate}" (semester: "${semester.semester}")`,
				);
				continue;
			}

			const existing = await ctx.db
				.query("semesters")
				.withIndex("by_semester", (q) => q.eq("semester", semester.semester))
				.first();

			if (existing) {
				await ctx.db.patch("semesters", existing._id, {
					startDate: semester.startDate,
					endDate: semester.endDate,
					createdAt: now,
				});
			} else {
				await ctx.db.insert("semesters", {
					semester: semester.semester,
					startDate: semester.startDate,
					endDate: semester.endDate,
					createdAt: now,
				});
			}
		}

		return null;
	},
});

export const getSemesterDates = internalQuery({
	args: {
		semester: v.string(),
	},
	returns: v.union(
		v.object({
			semester: v.string(),
			startDate: v.string(),
			endDate: v.string(),
		}),
		v.null(),
	),
	handler: async (ctx, args) => {
		const semester = await ctx.db
			.query("semesters")
			.withIndex("by_semester", (q) => q.eq("semester", args.semester))
			.first();

		if (!semester) {
			return null;
		}

		return {
			semester: semester.semester,
			startDate: semester.startDate,
			endDate: semester.endDate,
		};
	},
});

const MOST_USER_AGENT_CHARACTERS = 200;

export const recordFeedFetch = internalMutation({
	args: { token: v.string(), userAgent: v.union(v.string(), v.null()) },
	returns: v.null(),
	handler: async (ctx, args) => {
		const user = await ctx.db
			.query("users")
			.withIndex("by_calendar_token", (q) => q.eq("calendarToken", args.token))
			.unique();

		if (!user) return null;

		const client = calendarClient(args.userAgent);
		const today = dateInNewYork();

		if (user.calendarFetchedAt === undefined) {
			await ctx.db.patch("users", user._id, { calendarFetchedAt: Date.now() });
			await recordFeatureUse(ctx, user._id, "calendar_feed_subscribed", {
				calendar_client: client,
				user_agent: args.userAgent?.slice(0, MOST_USER_AGENT_CHARACTERS) ?? "",
			});
		}

		if (user.calendarSyncedOn !== today) {
			await ctx.db.patch("users", user._id, { calendarSyncedOn: today });
			await recordFeatureUse(ctx, user._id, "calendar_feed_synced", { calendar_client: client });
		}

		return null;
	},
});
