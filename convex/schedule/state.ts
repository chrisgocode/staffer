import { v } from "convex/values";

export const classValidator = v.object({
	days: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	dates: v.string(),
});

export const scheduleValidator = v.object({
	current: v.optional(
		v.object({
			fileId: v.id("_storage"),
			filename: v.optional(v.string()),
			classes: v.array(classValidator),
		}),
	),
	upload: v.optional(
		v.union(
			v.object({
				kind: v.literal("parsing"),
				fileId: v.id("_storage"),
				filename: v.optional(v.string()),
			}),
			v.object({ kind: v.literal("rejected"), message: v.string() }),
		),
	),
});

export const scheduleStatusValidator = v.union(
	v.literal("DRAFT"),
	v.literal("PUBLISHED"),
	v.literal("SUPERSEDED"),
);

export const checklistStepValidator = v.union(
	v.literal("schedule"),
	v.literal("preferences"),
	v.literal("calendar"),
);
