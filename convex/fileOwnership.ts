import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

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
	]);

	if (holders.flat().some((user) => user._id !== userId)) {
		throw new ConvexError("This file belongs to another user");
	}
}

const MB = 1024 * 1024;

const AVATAR_TYPES_SAFE_TO_SERVE_FROM_OUR_DOMAIN = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export async function assertAvatarFile(
	ctx: MutationCtx,
	storageId: Id<"_storage">,
) {
	const file = await ctx.db.system.get("_storage", storageId);

	if (!file) throw new ConvexError("File not found");

	if (!file.contentType || !AVATAR_TYPES_SAFE_TO_SERVE_FROM_OUR_DOMAIN.has(file.contentType)) {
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
