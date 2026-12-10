import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { v } from "convex/values";
import { z } from "zod";
import { internal } from "./_generated/api";
import { internalQuery, query } from "./_generated/server";
import type { GrantState } from "./grantLifecycle";

/**
 * One-click demo accounts for PR previews, so testing a PR needs no real
 * Google account. They exist only where the Convex env var
 * `PREVIEW_DEMO_ACCOUNTS` is `true`: set it in the project's *preview* default
 * environment variables, and never on production. Without it the sign-in
 * provider isn't registered, the seed throws, and the public query answers
 * `false`. There is no password, so anyone who can open a preview can sign in
 * as the demo administrator; a preview backend only holds seed data
 * (docs/releases.md).
 */
export type DemoEnv = Record<string, string | undefined>;

/** The fixed accounts. Their `.invalid` addresses can't belong to a Google account. */
export const demoAccounts = {
	admin: {
		name: "Demo Admin",
		email: "demo.admin@demo.invalid",
		state: { status: "ACTIVE", role: "ADMIN" },
	},
	student: {
		name: "Demo Student",
		email: "demo.student@demo.invalid",
		state: { status: "ACTIVE", role: "STUDENT", canManageEvents: false },
	},
	eventManager: {
		name: "Demo Event Manager",
		email: "demo.event.manager@demo.invalid",
		state: { status: "ACTIVE", role: "STUDENT", canManageEvents: true },
	},
} as const satisfies Record<
	string,
	{ name: string; email: string; state: GrantState }
>;

/** Whether this deployment is one that has demo accounts. */
export function demoAccountsEnabled(env: DemoEnv) {
	return env.PREVIEW_DEMO_ACCOUNTS === "true";
}

/** The reason every demo-account entry point gives when the variable is missing. */
export const demoAccountsOff =
	"Demo accounts only exist on a preview deployment (PREVIEW_DEMO_ACCOUNTS is not set to true)";

/**
 * The demo sign-in provider, registered only where demo accounts are enabled.
 * `signIn("demo", { account })` signs in as the seeded account of that name.
 */
export function demoProviders(env: DemoEnv) {
	if (!demoAccountsEnabled(env)) return [];

	return [
		ConvexCredentials({
			id: "demo",
			authorize: async (credentials, ctx) => {
				const { account } = z
					.object({ account: z.string() })
					.parse(credentials);

				const userId = await ctx.runQuery(internal.demoAccounts.userFor, {
					account,
				});

				if (!userId) {
					throw new Error(
						`"${account}" is not a demo account, or the preview has not been seeded yet`,
					);
				}

				return { userId };
			},
		}),
	];
}

/** Whether the landing page should offer the demo buttons. */
export const isEnabled = query({
	args: {},
	returns: v.boolean(),
	handler: () => demoAccountsEnabled(process.env),
});

/**
 * The seeded user for a demo account name, or null for an unknown name or an
 * account the seed hasn't created. Checks the variable again, so turning it
 * off stops sign-in even for a provider an older isolate still holds.
 */
export const userFor = internalQuery({
	args: { account: v.string() },
	returns: v.union(v.id("users"), v.null()),
	handler: async (ctx, args) => {
		if (!demoAccountsEnabled(process.env)) throw new Error(demoAccountsOff);

		const demo = Object.entries(demoAccounts).find(
			([name]) => name === args.account,
		)?.[1];

		if (!demo) return null;

		const user = await ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", demo.email))
			.unique();

		return user?._id ?? null;
	},
});
