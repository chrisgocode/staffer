import type { Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { clearedLegacyScheduleFields, effectiveSchedule } from "./legacy";
import type { classValidator } from "./state";

type Classes = Infer<typeof classValidator>[];

/*
 * Each transition starts from `effectiveSchedule`, so a user the migration has
 * not reached yet is handled from their legacy fields, and writes `schedule`
 * together with `clearedLegacyScheduleFields`. Any write migrates the user, and
 * the files named by the legacy fields are deleted like any others.
 */

/**
 * Starts parsing a new schedule PDF. The current schedule stays in force until
 * the PDF parses (see `finishUpload`). A newer upload supersedes one still
 * being parsed, and re-sending the file already in force does nothing.
 */
export async function startUpload(
	ctx: MutationCtx,
	user: Doc<"users">,
	upload: { storageId: Id<"_storage">; filename?: string },
) {
	const { current, upload: previous } = effectiveSchedule(user) ?? {};

	if (upload.storageId === current?.fileId) return;

	if (previous?.kind === "parsing" && previous.fileId !== upload.storageId) {
		await ctx.storage.delete(previous.fileId);
	}

	await ctx.db.patch("users", user._id, {
		schedule: {
			current,
			upload: {
				kind: "parsing",
				fileId: upload.storageId,
				filename: upload.filename,
			},
		},
		...clearedLegacyScheduleFields,
	});

	await ctx.scheduler.runAfter(0, internal.schedule.parse.parseSchedulePDF, {
		userId: user._id,
		storageId: upload.storageId,
	});
}

/**
 * Applies a parsed schedule PDF. Only the user's latest upload is applied; one
 * superseded or deleted while parsing is ignored. A PDF with no classes is
 * discarded and the previous schedule stays in force.
 */
export async function finishUpload(
	ctx: MutationCtx,
	userId: Id<"users">,
	parsed: { storageId: Id<"_storage">; classes: Classes },
) {
	const user = await ctx.db.get("users", userId);
	const { current, upload } = (user && effectiveSchedule(user)) ?? {};

	if (upload?.kind !== "parsing" || upload.fileId !== parsed.storageId) return;

	if (parsed.classes.length === 0) {
		await ctx.storage.delete(parsed.storageId);
		await ctx.db.patch("users", userId, {
			schedule: {
				current,
				upload: {
					kind: "rejected",
					message: `No classes were found in ${upload.filename ?? "that PDF"}. Your previous schedule was kept.`,
				},
			},
			...clearedLegacyScheduleFields,
		});

		return;
	}

	if (current) await ctx.storage.delete(current.fileId);

	await ctx.db.patch("users", userId, {
		schedule: {
			current: {
				fileId: parsed.storageId,
				filename: upload.filename,
				classes: parsed.classes,
			},
		},
		...clearedLegacyScheduleFields,
	});
}

/** Removes the schedule and any upload in progress, and their files. */
export async function clearSchedule(ctx: MutationCtx, user: Doc<"users">) {
	const { current, upload } = effectiveSchedule(user) ?? {};

	if (current) await ctx.storage.delete(current.fileId);

	if (upload?.kind === "parsing") await ctx.storage.delete(upload.fileId);

	await ctx.db.patch("users", user._id, {
		schedule: undefined,
		...clearedLegacyScheduleFields,
	});
}
