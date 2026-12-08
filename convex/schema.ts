import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { scheduleValidator } from "./schedule/state";

const roleValidator = v.union(v.literal("ADMIN"), v.literal("STUDENT"));

/**
 * The schema is normally optional, but Convex Auth
 * requires indexes defined on `authTables`.
 * The schema provides more precise TypeScript types.
 */
export default defineSchema({
	...authTables,

	users: defineTable({
		name: v.string(),
		// The name the user typed in settings. Convex Auth copies the Google
		// profile name onto `name` at every sign-in; this restores it after.
		customName: v.optional(v.string()),
		image: v.optional(v.string()),
		imageId: v.optional(
			v.id("_storage"), // Convex storage ID
		),
		email: v.string(),
		emailVerificationTime: v.optional(v.number()),
		phone: v.optional(v.string()),
		phoneVerificationTime: v.optional(v.number()),
		// Deploy-1 transition only: legacy access fields. Nothing reads them;
		// migrations:clearLegacyAccessFields deletes them from stored users, and
		// the follow-up deploy drops them (and the by_role index) from the schema.
		role: v.optional(roleValidator),
		canManageEvents: v.optional(v.boolean()),
		calendarToken: v.optional(v.string()),
		schedule: v.optional(scheduleValidator),
		// Legacy schedule fields (`classSchedule` below is one too). `schedule`
		// replaces them, and
		// `internal.schedule.migrate.migrateScheduleState` moves each user
		// across. Delete them once it reports nothing left to migrate; see
		// docs/migrations/schedule-upload-state.md.
		scheduleFileId: v.optional(v.id("_storage")),
		scheduleFilename: v.optional(v.string()),
		pendingScheduleFileId: v.optional(v.id("_storage")),
		pendingScheduleFilename: v.optional(v.string()),
		scheduleUploadError: v.optional(v.string()),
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
										start: v.string(), // "09:00" (24-hour format)
										end: v.string(), // "17:00" (24-hour format)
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
		.index("by_role", ["role"])
		.index("by_calendar_token", ["calendarToken"])
		.index("by_image_id", ["imageId"])
		.index("by_current_schedule_file_id", ["schedule.current.fileId"])
		.index("by_upload_file_id", ["schedule.upload.fileId"])
		.index("by_schedule_file_id", ["scheduleFileId"])
		.index("by_pending_schedule_file_id", ["pendingScheduleFileId"]),

	// A person's access. Only an active student can have `canManageEvents`; a
	// revoked grant keeps its role for Restore. An ACTIVE grant without `userId`
	// is awaiting first sign-in. Write it only through saveGrant
	// (grantLifecycle.ts), which also syncs the calendar token.
	accessGrants: defineTable(
		v.union(
			v.object({
				email: v.string(),
				userId: v.optional(v.id("users")),
				status: v.literal("REVOKED"),
				role: roleValidator,
				// Deploy-1 transition only: removed by migrations:clearLegacyAccessFields,
				// then dropped from this schema in the follow-up deploy.
				canManageEvents: v.optional(v.boolean()),
			}),
			v.object({
				email: v.string(),
				userId: v.optional(v.id("users")),
				status: v.literal("ACTIVE"),
				role: v.literal("ADMIN"),
				// Deploy-1 transition only, as above.
				canManageEvents: v.optional(v.boolean()),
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
		// Kept beside by_event_and_student: it lists an event's signups in the
		// order they were made, not by student ID.
		// oxlint-disable-next-line @convex-dev/no-duplicate-indexes
		.index("by_event_id", ["eventId"])
		.index("by_student_id", ["studentId"])
		.index("by_event_and_student", ["eventId", "studentId"]),

	staffSchedules: defineTable({
		semester: v.string(),
		createdAt: v.number(),
		createdBy: v.id("users"),
		isActive: v.boolean(),
	})
		.index("by_semester_and_active", ["semester", "isActive"]),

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
});
