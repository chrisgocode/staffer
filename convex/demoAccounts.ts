import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { v } from "convex/values";
import { z } from "zod";
import { internal } from "./_generated/api";
import { env, internalQuery, query } from "./_generated/server";
import type { GrantState } from "./grantLifecycle";

type DemoEnv = Partial<Pick<typeof env, "PREVIEW_DEMO_ACCOUNTS">>;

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

export function demoAccountsEnabled(settings: DemoEnv) {
	return settings.PREVIEW_DEMO_ACCOUNTS === "true";
}

export const demoAccountsOff =
	"Demo accounts only exist on a preview deployment (PREVIEW_DEMO_ACCOUNTS is not set to true)";

export function demoProviders(settings: DemoEnv) {
	if (!demoAccountsEnabled(settings)) return [];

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
	handler: () => demoAccountsEnabled(env),
});

export const userFor = internalQuery({
	args: { account: v.string() },
	returns: v.union(v.id("users"), v.null()),
	handler: async (ctx, args) => {
		if (!demoAccountsEnabled(env)) throw new Error(demoAccountsOff);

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
