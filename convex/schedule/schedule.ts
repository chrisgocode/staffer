import { ConvexError, v } from "convex/values";
import { dateInNewYork } from "../../lib/read-only-schedule";
import { resolveStudentSemesters } from "../../lib/semester-schedule";
import { internalMutation, query } from "../_generated/server";
import { getActiveIdentity } from "../permissions";
import { listScheduleShifts, shiftValidator } from "./shifts";
import { classValidator } from "./state";
import { findScheduleWithStatus, listPublishedSchedules } from "./status";
import { finishUpload } from "./upload";

export const finishScheduleUpload = internalMutation({
	args: {
		userId: v.id("users"),
		storageId: v.id("_storage"),
		classSchedule: v.array(classValidator),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await finishUpload(ctx, args.userId, {
			storageId: args.storageId,
			classes: args.classSchedule,
		});

		return null;
	},
});

export const getScheduleForSemester = query({
	args: { semester: v.string() },
	returns: v.union(
		v.object({
			_id: v.id("staffSchedules"),
			semester: v.string(),
			createdAt: v.number(),
			createdBy: v.id("users"),
			shifts: v.array(shiftValidator),
		}),
		v.null(),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "ADMIN") return null;

		const schedule = await findScheduleWithStatus(ctx, args.semester, "PUBLISHED");

		if (!schedule) return null;

		return {
			_id: schedule._id,
			semester: schedule.semester,
			createdAt: schedule.createdAt,
			createdBy: schedule.createdBy,
			shifts: await listScheduleShifts(ctx, schedule._id),
		};
	},
});

export const listSemesters = query({
	args: {},
	returns: v.object({
		semesters: v.array(
			v.object({
				semester: v.string(),
				startDate: v.string(),
				endDate: v.string(),
			}),
		),
		defaultSemester: v.optional(v.string()),
	}),
	handler: async (ctx) => {
		if (!(await getActiveIdentity(ctx))) return { semesters: [] };

		const semesters = (await ctx.db.query("semesters").collect())
			.map(({ semester, startDate, endDate }) => ({
				semester,
				startDate,
				endDate,
			}))
			.toSorted((a, b) => a.startDate.localeCompare(b.startDate));

		const publishedSchedules = await listPublishedSchedules(ctx);

		const { defaultSemester } = resolveStudentSemesters({
			semesters,
			publishedSchedules,
			today: dateInNewYork(),
		});

		return {
			semesters,
			defaultSemester: defaultSemester || undefined,
		};
	},
});

export const getStudentSchedule = query({
	args: { semester: v.optional(v.string()), date: v.optional(v.string()) },
	returns: v.object({
		selectedSemester: v.optional(v.string()),
		visibleSemesters: v.array(
			v.object({
				semester: v.string(),
				startDate: v.optional(v.string()),
				endDate: v.optional(v.string()),
			}),
		),
		schedule: v.union(
			v.object({
				shifts: v.array(
					v.object({
						_id: v.id("staffShifts"),
						userId: v.id("users"),
						userName: v.string(),
						dayOfWeek: v.number(),
						startTime: v.string(),
						endTime: v.string(),
						isCurrentUser: v.boolean(),
					}),
				),
			}),
			v.null(),
		),
		holidays: v.array(
			v.object({
				date: v.string(),
				name: v.string(),
				isSubstitution: v.boolean(),
			}),
		),
		coverage: v.array(v.object({
			shiftId: v.id("staffShifts"),
			date: v.string(),
			userId: v.id("users"),
			userName: v.string(),
			isCurrentUser: v.boolean(),
		})),
	}),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "STUDENT") {
			return { visibleSemesters: [], schedule: null, holidays: [], coverage: [] };
		}

		const { user } = identity;
		const semesters = await ctx.db.query("semesters").collect();

		const publishedSchedules = await listPublishedSchedules(ctx);

		const visibility = resolveStudentSemesters({
			semesters,
			publishedSchedules,
			today: dateInNewYork(),
		});

		if (args.semester && !visibility.allowedSemesters.includes(args.semester)) {
			throw new ConvexError("This semester is not available");
		}

		const date = args.date;

		const linked = date ? semesters.find((term) =>
			visibility.allowedSemesters.includes(term.semester) &&
			term.startDate <= date && date <= term.endDate,
		) : undefined;

		const selectedSemester = args.semester ?? linked?.semester ?? visibility.defaultSemester;

		const semesterDates = semesters.find(
			(semester) => semester.semester === selectedSemester,
		);

		const selectedSchedule = publishedSchedules.find(
			(schedule) => schedule.semester === selectedSemester,
		);

		const shifts = selectedSchedule
			? await listScheduleShifts(ctx, selectedSchedule._id)
			: [];

		const enrichedShifts = shifts.map((shift) => ({
			...shift,
			isCurrentUser: shift.userId === user._id,
		}));

		const holidays = semesterDates
			? await ctx.db
					.query("holidays")
					.withIndex("by_date", (q) =>
						q
							.gte("date", semesterDates.startDate)
							.lte("date", semesterDates.endDate),
					)
					.collect()
			: [];

		const visibleSemesters = visibility.allowedSemesters.map((semester) => {
			const dates = semesters.find((item) => item.semester === semester);

			return dates
				? {
						semester,
						startDate: dates.startDate,
						endDate: dates.endDate,
					}
				: { semester };
		});

		const covered = selectedSchedule && semesterDates ? await ctx.db.query("coverageRequests")
			.withIndex("by_status_and_date", (q) => q.eq("status", "COVERED").gte("date", semesterDates.startDate).lte("date", semesterDates.endDate))
			.collect() : [];

		const coverage = (await Promise.all(covered.map(async (request) => {
			const volunteer = request.coveredBy && await ctx.db.get("users", request.coveredBy);

			return volunteer && request.scheduleId === selectedSchedule?._id ? [{
				shiftId: request.shiftId,
				date: request.date,
				userId: volunteer._id,
				userName: volunteer.name,
				isCurrentUser: volunteer._id === user._id,
			}] : [];
		}))).flat();

		return {
			coverage,
			selectedSemester: selectedSemester || undefined,
			visibleSemesters,
			schedule: selectedSchedule ? { shifts: enrichedShifts } : null,
			holidays: holidays.map((holiday) => ({
				date: holiday.date,
				name: holiday.name,
				isSubstitution: holiday.isSubstitution ?? false,
			})),
		};
	},
});

export const getStaffMembers = query({
	args: {},
	returns: v.array(
		v.object({
			_id: v.id("users"),
			name: v.string(),
			email: v.string(),
			classSchedule: v.optional(
				v.array(
					v.object({
						days: v.string(),
						startTime: v.string(),
						endTime: v.string(),
						dates: v.string(),
					}),
				),
			),
			preferences: v.optional(
				v.object({
					schedule: v.optional(
						v.record(
							v.string(),
							v.object({
								monday: v.object({
									isFullDayOff: v.boolean(),
									timeBlocks: v.array(
										v.object({
											start: v.string(),
											end: v.string(),
										}),
									),
								}),
								tuesday: v.object({
									isFullDayOff: v.boolean(),
									timeBlocks: v.array(
										v.object({
											start: v.string(),
											end: v.string(),
										}),
									),
								}),
								wednesday: v.object({
									isFullDayOff: v.boolean(),
									timeBlocks: v.array(
										v.object({
											start: v.string(),
											end: v.string(),
										}),
									),
								}),
								thursday: v.object({
									isFullDayOff: v.boolean(),
									timeBlocks: v.array(
										v.object({
											start: v.string(),
											end: v.string(),
										}),
									),
								}),
								friday: v.object({
									isFullDayOff: v.boolean(),
									timeBlocks: v.array(
										v.object({
											start: v.string(),
											end: v.string(),
										}),
									),
								}),
							}),
						),
					),
					ui: v.optional(
						v.object({
							calendar: v.optional(
								v.object({
									enlarged: v.boolean(),
									view: v.union(v.literal("month"), v.literal("week")),
								}),
							),
						}),
					),
				}),
			),
		}),
	),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "ADMIN") return [];

		const grants = await ctx.db
			.query("accessGrants")
			.withIndex("by_status_and_role", (q) =>
				q.eq("status", "ACTIVE").eq("role", "STUDENT"),
			)
			.collect();

		const staff = await Promise.all(
			grants.map((grant) =>
				grant.userId ? ctx.db.get("users", grant.userId) : Promise.resolve(null),
			),
		);

		return staff
			.filter((user) => user !== null)
			.map((user) => ({
				_id: user._id,
				name: user.name,
				email: user.email,
				classSchedule: user.schedule?.current?.classes,
				preferences: user.preferences,
			}));
	},
});
