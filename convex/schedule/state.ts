import { v } from "convex/values";

export const classValidator = v.object({
	days: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	dates: v.string(),
});

/**
 * A user's class schedule upload. `current` is the schedule in force; `upload`
 * is the newest upload that has not replaced it, either still being parsed or
 * turned down. The two are independent: a new upload leaves `current` alone
 * until it parses.
 *
 * Every transition lives in `./upload.ts` and writes this field in one patch.
 */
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
