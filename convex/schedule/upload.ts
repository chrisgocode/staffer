import { notify } from "../inbox";
import type { Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { classValidator } from "./state";

type Classes = Infer<typeof classValidator>[];

export async function startUpload(
	ctx: MutationCtx,
	user: Doc<"users">,
	upload: { storageId: Id<"_storage">; filename?: string },
) {
	const { current, upload: previous } = user.schedule ?? {};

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
	});

	await ctx.scheduler.runAfter(0, internal.schedule.parse.parseSchedulePDF, {
		userId: user._id,
		storageId: upload.storageId,
	});
}

export async function finishUpload(
	ctx: MutationCtx,
	userId: Id<"users">,
	parsed: { storageId: Id<"_storage">; classes: Classes },
) {
	const user = await ctx.db.get("users", userId);
	const { current, upload } = user?.schedule ?? {};

	if (upload?.kind !== "parsing" || upload.fileId !== parsed.storageId) return;

	if (parsed.classes.length === 0) {
		const message = `No classes were found in ${upload.filename ?? "that PDF"}. Your previous schedule was kept.`;

		await ctx.storage.delete(parsed.storageId);
		await ctx.db.patch("users", userId, { schedule: { current, upload: { kind: "rejected", message } } });
		await notify(ctx, [userId], {
			kind: "scheduleUploadRejected",
			subject: userId,
			title: "Class schedule not updated",
			body: message,
			url: "/student/settings#schedule",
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
	});
}

export async function clearSchedule(ctx: MutationCtx, user: Doc<"users">) {
	const { current, upload } = user.schedule ?? {};

	if (current) await ctx.storage.delete(current.fileId);

	if (upload?.kind === "parsing") await ctx.storage.delete(upload.fileId);

	await ctx.db.patch("users", user._id, {
		schedule: undefined,
	});
}
