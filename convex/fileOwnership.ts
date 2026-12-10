import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/**
 * Convex storage does not record who uploaded a file, so a storage ID sent by
 * a client proves nothing. A file may be attached only if no other user's
 * avatar or schedule already refers to it.
 */
export async function assertNotOwnedByAnotherUser(
	ctx: MutationCtx,
	storageId: Id<"_storage">,
	userId: Id<"users">,
) {
	const holders = await Promise.all([
		ctx.db
			.query("users")
			.withIndex("by_image_id", (q) => q.eq("imageId", storageId))
			.collect(),
		ctx.db
			.query("users")
			.withIndex("by_current_schedule_file_id", (q) =>
				q.eq("schedule.current.fileId", storageId),
			)
			.collect(),
		ctx.db
			.query("users")
			.withIndex("by_upload_file_id", (q) =>
				q.eq("schedule.upload.fileId", storageId),
			)
			.collect(),
		// Users the schedule migration has not reached yet still hold their
		// files in the legacy fields. Remove with them.
		ctx.db
			.query("users")
			.withIndex("by_schedule_file_id", (q) => q.eq("scheduleFileId", storageId))
			.collect(),
		ctx.db
			.query("users")
			.withIndex("by_pending_schedule_file_id", (q) =>
				q.eq("pendingScheduleFileId", storageId),
			)
			.collect(),
	]);

	if (holders.flat().some((user) => user._id !== userId)) {
		throw new ConvexError("This file belongs to another user");
	}
}

const MB = 1024 * 1024;

const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** Avatars are served from our storage domain, so no SVG or HTML. */
export async function assertAvatarFile(
	ctx: MutationCtx,
	storageId: Id<"_storage">,
) {
	const file = await ctx.db.system.get("_storage", storageId);

	if (!file) throw new ConvexError("File not found");

	if (!file.contentType || !AVATAR_TYPES.has(file.contentType)) {
		throw new ConvexError("Avatars must be PNG, JPEG, GIF, or WebP images");
	}

	if (file.size > 5 * MB) {
		throw new ConvexError("Avatars must be 5 MB or smaller");
	}
}

export async function assertScheduleFile(
	ctx: MutationCtx,
	storageId: Id<"_storage">,
) {
	const file = await ctx.db.system.get("_storage", storageId);

	if (!file) throw new ConvexError("File not found");

	if (file.contentType !== "application/pdf") {
		throw new ConvexError("Schedules must be PDF files");
	}

	if (file.size > MB) {
		throw new ConvexError("Schedules must be 1 MB or smaller");
	}
}
