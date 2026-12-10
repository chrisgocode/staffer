import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { saveGrant, stateOf } from "./grantLifecycle";

/**
 * One-off, safe to re-run. Brings stored access data in line with the grant
 * lifecycle so the legacy fields can be dropped from the schema:
 *
 * - deletes `role` and `canManageEvents` from every user (access lives on the
 *   grant; the env-list rollout that used them is gone);
 * - re-saves every grant through saveGrant, which drops a stray
 *   `canManageEvents` from admin and revoked grants, backfills the calendar
 *   token of active students who lack one (restored students), and clears
 *   tokens on everyone else.
 *
 * Run it once between the two deploys (see the PR for the order):
 * `npx convex run migrations:clearLegacyAccessFields`. It reads each user and
 * grant once, which is fine at this app's scale (hundreds of people).
 * Delete this file in the follow-up deploy.
 */
export const clearLegacyAccessFields = internalMutation({
	args: {},
	returns: v.object({ usersCleared: v.number(), grantsSaved: v.number() }),
	handler: async (ctx) => {
		let usersCleared = 0;

		for (const user of await ctx.db.query("users").collect()) {
			if (user.role === undefined && user.canManageEvents === undefined) continue;

			await ctx.db.patch("users", user._id, {
				role: undefined,
				canManageEvents: undefined,
			});
			usersCleared++;
		}

		const grants = await ctx.db.query("accessGrants").collect();

		for (const grant of grants) {
			await saveGrant(ctx.db, {
				email: grant.email,
				grant,
				state: stateOf(grant),
			});
		}

		return { usersCleared, grantsSaved: grants.length };
	},
});
