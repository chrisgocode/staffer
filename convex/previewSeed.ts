import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { normalizeEmail } from "./accessControl";
import { saveGrant } from "./grantLifecycle";

/**
 * Gives a fresh PR preview an administrator and a student to test with.
 * preview.yml runs it after every deploy with the emails from the
 * `PREVIEW_ADMIN_EMAILS` and `PREVIEW_STUDENT_EMAILS` repository variables.
 *
 * - Creates an active grant (ADMIN, or STUDENT without event management) only
 *   for an email that has none, so a re-run on the next push never overwrites
 *   a grant someone changed or revoked in the preview.
 * - An email holds one grant, so one in both lists is rejected.
 * - Refuses to run unless `PREVIEW_ACCESS_SEEDING` is set, which preview.yml
 *   sets on the preview with the preview deploy key and which production must
 *   never have. (`PREVIEW_OAUTH_*` is not usable for this: preview.yml sets
 *   them only after the seed has run.) Internal, so only a deploy key can call it.
 */
export const seedPreviewAccess = internalMutation({
	args: { admins: v.array(v.string()), students: v.array(v.string()) },
	returns: v.object({ created: v.number(), skipped: v.number() }),
	handler: async (ctx, args) => {
		if (process.env.PREVIEW_ACCESS_SEEDING !== "true") {
			throw new ConvexError(
				"Access seeding only runs on a preview deployment (PREVIEW_ACCESS_SEEDING is not set)",
			);
		}

		const admins = new Set(args.admins.map(normalizeEmail).filter(Boolean));
		const students = new Set(args.students.map(normalizeEmail).filter(Boolean));
		const both = [...admins].filter((email) => students.has(email));

		if (both.length > 0) {
			throw new ConvexError(
				`An email can hold one grant, but is in both lists: ${both.join(", ")}`,
			);
		}

		const wanted = [
			...[...admins].map((email) => ({ email, role: "ADMIN" as const })),
			...[...students].map((email) => ({ email, role: "STUDENT" as const })),
		];

		let created = 0;

		for (const { email, role } of wanted) {
			const grant = await ctx.db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", email))
				.unique();

			if (grant) continue;

			await saveGrant(ctx.db, {
				email,
				grant: null,
				state:
					role === "ADMIN"
						? { status: "ACTIVE", role }
						: { status: "ACTIVE", role, canManageEvents: false },
			});
			created++;
		}

		return { created, skipped: wanted.length - created };
	},
});
