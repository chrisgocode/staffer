import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { v } from "convex/values";
import { z } from "zod";
import { internal } from "./_generated/api";
import { internalQuery, query } from "./_generated/server";
import type { GrantState } from "./grantLifecycle";

export type DemoEnv = Record<string, string | undefined>;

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

export function demoAccountsEnabled(env: DemoEnv) {
	return env.PREVIEW_DEMO_ACCOUNTS === "true";
}

export const demoAccountsOff =
	"Demo accounts only exist on a preview deployment (PREVIEW_DEMO_ACCOUNTS is not set to true)";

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

export const isEnabled = query({
	args: {},
	returns: v.boolean(),
	handler: () => demoAccountsEnabled(process.env),
});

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
