import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { checklistStepValidator, scheduleStatusValidator, scheduleValidator } from "./schedule/state";

export const notificationKind = v.union(
	v.literal("signupApproved"),
	v.literal("signupRejected"),
	v.literal("signupRemoved"),
	v.literal("signupCancelled"),
	v.literal("eventChanged"),
	v.literal("eventCancelled"),
	v.literal("schedulePublished"),
	v.literal("scheduleUploadRejected"),
	v.literal("coverageOffered"),
	v.literal("coverageApproved"),
	v.literal("coverageAssigned"),
	v.literal("coverageFilled"),
	v.literal("coverageWithdrawn"),
);

const roleValidator = v.union(v.literal("ADMIN"), v.literal("STUDENT"));

export default defineSchema({
	...authTables,

	users: defineTable({
		name: v.string(),
		customName: v.optional(v.string()),
		image: v.optional(v.string()),
		imageId: v.optional(v.id("_storage")),
		email: v.string(),
		emailVerificationTime: v.optional(v.number()),
		phone: v.optional(v.string()),
		phoneVerificationTime: v.optional(v.number()),
		calendarToken: v.optional(v.string()),
		calendarFetchedAt: v.optional(v.number()),
		calendarSyncedOn: v.optional(v.string()),
		seenRedesignWelcome: v.optional(v.boolean()),
		dismissedChecklistSteps: v.optional(v.array(checklistStepValidator)),
		schedule: v.optional(scheduleValidator),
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
	})
		.index("email", ["email"])
		.index("by_calendar_token", ["calendarToken"])
		.index("by_image_id", ["imageId"])
		.index("by_current_schedule_file_id", ["schedule.current.fileId"])
		.index("by_upload_file_id", ["schedule.upload.fileId"]),

	accessGrants: defineTable(
		v.union(
			v.object({
				email: v.string(),
				userId: v.optional(v.id("users")),
				status: v.literal("REVOKED"),
				role: roleValidator,
			}),
			v.object({
				email: v.string(),
				userId: v.optional(v.id("users")),
				status: v.literal("ACTIVE"),
				role: v.literal("ADMIN"),
			}),
			v.object({
				email: v.string(),
				userId: v.optional(v.id("users")),
				status: v.literal("ACTIVE"),
				role: v.literal("STUDENT"),
				canManageEvents: v.boolean(),
			}),
		),
	)
		.index("by_email", ["email"])
		.index("by_user", ["userId"])
		.index("by_status_and_role", ["status", "role"]),

	events: defineTable({
		title: v.string(),
		description: v.optional(v.string()),
		location: v.string(),
		date: v.string(),
		startTime: v.string(),
		endTime: v.string(),
		createdBy: v.id("users"),
		spotsAvailable: v.number(),
		spotsTotal: v.number(),
		updatedAt: v.number(),
	})
		.index("by_start_and_end_time", ["startTime", "endTime"])
		.index("by_date", ["date"]),

	signups: defineTable({
		eventId: v.id("events"),
		studentId: v.id("users"),
		studentName: v.string(),
		studentEmail: v.string(),
		status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
		timeslots: v.array(
			v.object({
				startTime: v.string(),
				endTime: v.string(),
			}),
		),
	})
		// oxlint-disable-next-line @convex-dev/no-duplicate-indexes
		.index("by_event_id", ["eventId"])
		.index("by_event_and_status", ["eventId", "status"])
		.index("by_student_id", ["studentId"])
		.index("by_event_and_student", ["eventId", "studentId"])
		.index("by_status", ["status"]),

	staffSchedules: defineTable({
		semester: v.string(),
		createdAt: v.number(),
		createdBy: v.id("users"),
		status: v.optional(scheduleStatusValidator),
		isActive: v.optional(v.boolean()),
		updatedAt: v.optional(v.number()),
		updatedBy: v.optional(v.id("users")),
	})
		.index("by_semester_and_status", ["semester", "status"])
		.index("by_status", ["status"]),

	staffShifts: defineTable({
		scheduleId: v.id("staffSchedules"),
		userId: v.id("users"),
		dayOfWeek: v.number(),
		startTime: v.string(),
		endTime: v.string(),
	})
		.index("by_schedule_and_day", ["scheduleId", "dayOfWeek"])
		.index("by_schedule_and_user", ["scheduleId", "userId"]),

	holidays: defineTable({
		date: v.string(),
		name: v.string(),
		semester: v.optional(v.string()),
		isMonday: v.boolean(),
		isSubstitution: v.optional(v.boolean()),
		scrapedAt: v.number(),
	})
		.index("by_date", ["date"])
		.index("by_semester", ["semester"])
		.index("by_monday", ["isMonday"]),

	semesters: defineTable({
		semester: v.string(),
		startDate: v.string(),
		endDate: v.string(),
		createdAt: v.number(),
	}).index("by_semester", ["semester"]),

	notifications: defineTable({
		userId: v.id("users"),
		kind: notificationKind,
		subject: v.string(),
		title: v.string(),
		body: v.string(),
		url: v.string(),
		readAt: v.optional(v.number()),
		createdAt: v.number(),
	})
		.index("by_user_and_created", ["userId", "createdAt"])
		.index("by_user_and_read", ["userId", "readAt"])
		.index("by_kind_and_subject", ["kind", "subject"]),

	coverageRequests: defineTable({
		shiftId: v.id("staffShifts"),
		scheduleId: v.id("staffSchedules"),
		date: v.string(),
		startTime: v.string(),
		endTime: v.string(),
		requesterId: v.id("users"),
		note: v.optional(v.string()),
		status: v.union(v.literal("OPEN"), v.literal("COVERED"), v.literal("CANCELLED")),
		coveredBy: v.optional(v.id("users")),
		decidedBy: v.optional(v.id("users")),
		decidedAt: v.optional(v.number()),
		createdAt: v.number(),
	})
		.index("by_status_and_date", ["status", "date"])
		.index("by_schedule", ["scheduleId"])
		.index("by_shift_and_date", ["shiftId", "date"])
		.index("by_volunteer", ["coveredBy"])
		.index("by_requester", ["requesterId"]),

	coverageOffers: defineTable({
		requestId: v.id("coverageRequests"),
		volunteerId: v.id("users"),
		createdAt: v.number(),
	})
		.index("by_request_and_volunteer", ["requestId", "volunteerId"]),

	pushSubscriptions: defineTable({
		userId: v.id("users"),
		endpoint: v.string(),
		p256dh: v.string(),
		auth: v.string(),
		createdAt: v.number(),
	})
		.index("by_user", ["userId"])
		.index("by_endpoint", ["endpoint"]),

	coveragePasses: defineTable({
		requestId: v.id("coverageRequests"),
		userId: v.id("users"),
		createdAt: v.number(),
	})
		.index("by_user_and_request", ["userId", "requestId"]),
});
