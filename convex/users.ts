import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalQuery, mutation, query } from "./_generated/server";
import {
	assertAvatarFile,
	assertNotOwnedByAnotherUser,
	assertScheduleFile,
} from "./fileOwnership";
import { checklistStepValidator, scheduleValidator } from "./schedule/state";
import { clearSchedule, startUpload } from "./schedule/upload";
import {
	getActiveIdentity,
	getUserAccess,
	requireActiveUser,
} from "./permissions";
import { recordFeatureUse } from "./analytics";

export const getAccess = query({
	args: {},
	returns: v.union(
		v.null(),
		v.object({
			accessStatus: v.union(v.literal("ACTIVE"), v.literal("REVOKED")),
			role: v.optional(v.union(v.literal("ADMIN"), v.literal("STUDENT"))),
			canManageEvents: v.boolean(),
		}),
	),
	handler: async (ctx) => {
		const userId = await getAuthUserId(ctx);

		if (userId === null) return null;

		const user = await ctx.db.get("users", userId);

		if (!user) return null;

		const access = await getUserAccess(ctx, user);

		return {
			accessStatus: access?.status ?? "REVOKED",
			role: access?.role,
			canManageEvents: access?.canManageEvents ?? false,
		};
	},
});

export const getCurrentUser = query({
	args: {},
	returns: v.union(
		v.null(),
		v.object({
			_id: v.id("users"),
			_creationTime: v.number(),
			name: v.optional(v.string()),
			customName: v.optional(v.string()),
			email: v.optional(v.string()),
			phone: v.optional(v.string()),
			image: v.optional(v.string()),
			imageId: v.optional(v.id("_storage")),
			imageUrl: v.optional(v.string()),
			emailVerificationTime: v.optional(v.number()),
			phoneVerificationTime: v.optional(v.number()),
			accessStatus: v.union(v.literal("ACTIVE"), v.literal("REVOKED")),
			role: v.optional(v.union(v.literal("ADMIN"), v.literal("STUDENT"))),
			canManageEvents: v.boolean(),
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
		}),
	),
	handler: async (ctx) => {
		const userId = await getAuthUserId(ctx);

		if (userId === null) {
			return null;
		}

		const user = await ctx.db.get("users", userId);

		if (!user) {
			return null;
		}

		let imageUrl: string | undefined;

		if (user.imageId) {
			imageUrl = (await ctx.storage.getUrl(user.imageId)) ?? undefined;
		} else if (user.image) {
			imageUrl = user.image;
		}

		const access = await getUserAccess(ctx, user);

		return {
			...user,
			imageUrl,
			accessStatus: access?.status ?? "REVOKED",
			role: access?.role,
			canManageEvents: access?.canManageEvents ?? false,
		};
	},
});

export const generateUploadUrl = mutation({
	args: {},
	returns: v.string(),
	handler: async (ctx) => {
		await requireActiveUser(ctx);

		return await ctx.storage.generateUploadUrl();
	},
});

export const updateUserAvatar = mutation({
	args: { storageId: v.id("_storage") },
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user: activeUser } = await requireActiveUser(ctx);
		const userId = activeUser._id;
		await assertNotOwnedByAnotherUser(ctx, args.storageId, userId);
		await assertAvatarFile(ctx, args.storageId);

		await ctx.db.patch("users", userId, {
			imageId: args.storageId,
		});

		const replacedImageId =
			activeUser.imageId !== args.storageId ? activeUser.imageId : undefined;

		if (replacedImageId) {
			await ctx.storage.delete(replacedImageId);
		}

		return null;
	},
});

export const deleteUserAvatar = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const { user: activeUser } = await requireActiveUser(ctx);
		const userId = activeUser._id;

		await ctx.db.patch("users", userId, {
			imageId: undefined,
		});

		if (activeUser.imageId) {
			await ctx.storage.delete(activeUser.imageId);
		}

		return null;
	},
});

export const updateUserName = mutation({
	args: {
		name: v.string(),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user: activeUser } = await requireActiveUser(ctx);
		const userId = activeUser._id;

		const name = args.name.trim();

		if (name.length === 0 || name.length > 80) {
			throw new ConvexError("Name must be 1 to 80 characters");
		}

		await ctx.db.patch("users", userId, { name, customName: name });

		return null;
	},
});

export const uploadSchedule = mutation({
	args: {
		storageId: v.id("_storage"),
		filename: v.optional(v.string()),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireActiveUser(ctx);
		await assertNotOwnedByAnotherUser(ctx, args.storageId, user._id);
		await assertScheduleFile(ctx, args.storageId);

		await startUpload(ctx, user, args);
		await recordFeatureUse(ctx, user._id, "class_schedule_uploaded");

		return null;
	},
});

export const deleteSchedule = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);
		await clearSchedule(ctx, user);
		await recordFeatureUse(ctx, user._id, "class_schedule_deleted");

		return null;
	},
});

export const currentScheduleFile = internalQuery({
	args: {},
	returns: v.union(
		v.null(),
		v.object({ fileId: v.id("_storage"), filename: v.optional(v.string()) }),
	),
	handler: async (ctx) => {
		const current = (await getActiveIdentity(ctx))?.user.schedule?.current;

		return current ? { fileId: current.fileId, filename: current.filename } : null;
	},
});

export const scheduleFile = action({
	args: {},
	returns: v.union(v.null(), v.object({ filename: v.string(), bytes: v.bytes() })),
	handler: async (ctx): Promise<{ filename: string; bytes: ArrayBuffer } | null> => {
		const current = await ctx.runQuery(internal.users.currentScheduleFile, {});

		if (!current) return null;

		const blob = await ctx.storage.get(current.fileId);

		if (!blob) return null;

		return {
			filename: current.filename || "schedule.pdf",
			bytes: await blob.arrayBuffer(),
		};
	},
});

export const updateCalendarPreferences = mutation({
	args: {
		enlarged: v.optional(v.boolean()),
		view: v.optional(v.union(v.literal("month"), v.literal("week"))),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireActiveUser(ctx);
		const userId = user._id;

		const currentPreferences = user.preferences ?? {};
		const currentUi = currentPreferences.ui ?? {};

		const currentCalendar = currentUi.calendar ?? {
			enlarged: false,
			view: "month" as const,
		};

		const updatedCalendar = {
			...currentCalendar,
			...(args.enlarged !== undefined && { enlarged: args.enlarged }),
			...(args.view !== undefined && { view: args.view }),
		};

		await ctx.db.patch("users", userId, {
			preferences: {
				...currentPreferences,
				ui: {
					...currentUi,
					calendar: updatedCalendar,
				},
			},
		});

		return null;
	},
});

export const updateSchedulePreferences = mutation({
	args: {
		semester: v.string(),
		preferences: v.object({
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
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireActiveUser(ctx);
		const userId = user._id;

		const currentPreferences = user.preferences ?? {};
		const currentSchedule = currentPreferences.schedule ?? {};

		await ctx.db.patch("users", userId, {
			preferences: {
				...currentPreferences,
				schedule: {
					...currentSchedule,
					[args.semester]: args.preferences,
				},
			},
		});
		await recordFeatureUse(ctx, userId, "schedule_preferences_updated", { semester: args.semester });

		return null;
	},
});

export const getFirstRunChecklist = query({
	args: {},
	returns: v.union(
		v.null(),
		v.object({
			schedule: v.optional(scheduleValidator),
			savedPreferenceSemesters: v.array(v.string()),
			calendarFetchedAt: v.optional(v.number()),
			dismissedChecklistSteps: v.array(checklistStepValidator),
		}),
	),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (identity?.access.role !== "STUDENT") return null;

		const { user } = identity;

		return {
			schedule: user.schedule,
			savedPreferenceSemesters: Object.keys(user.preferences?.schedule ?? {}),
			calendarFetchedAt: user.calendarFetchedAt,
			dismissedChecklistSteps: user.dismissedChecklistSteps ?? [],
		};
	},
});

export const skipChecklistStep = mutation({
	args: { step: checklistStepValidator },
	returns: v.null(),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (identity?.access.role !== "STUDENT") {
			throw new ConvexError("Only students have a first-run checklist");
		}

		const dismissed = identity.user.dismissedChecklistSteps ?? [];

		if (dismissed.includes(args.step)) return null;

		await ctx.db.patch("users", identity.user._id, {
			dismissedChecklistSteps: [...dismissed, args.step],
		});

		return null;
	},
});

export const claimRedesignWelcome = mutation({
	args: {},
	returns: v.boolean(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		if (user.seenRedesignWelcome) return false;

		await ctx.db.patch("users", user._id, { seenRedesignWelcome: true });

		return true;
	},
});
