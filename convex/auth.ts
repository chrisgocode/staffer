import { convexAuth } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { normalizeEmail } from "./accessControl";
import { demoProviders } from "./demoAccounts";
import { saveGrant, stateOf } from "./grantLifecycle";
import {
	googleProvider,
	type PreviewEnv,
	previewVerifierSignature,
	verifierSignature,
} from "./previewGoogle";

function previewEnv(): PreviewEnv {
	return {
		PREVIEW_OAUTH_CALLBACK_URL: process.env.PREVIEW_OAUTH_CALLBACK_URL,
		PREVIEW_OAUTH_STATE: process.env.PREVIEW_OAUTH_STATE,
	};
}

const {
	auth,
	signIn,
	signOut,
	store: convexAuthStore,
	isAuthenticated,
} = convexAuth({
	providers: [googleProvider(previewEnv()), ...demoProviders(process.env)],
	callbacks: {
		async afterUserCreatedOrUpdated(ctx, args) {
			// SAFETY: Convex Auth exposes an untyped callback context even though this
			// runs inside our app's mutation transaction.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			const db = ctx.db as MutationCtx["db"];
			const email = normalizeEmail(args.profile.email ?? "");

			if (!email) throw new Error("Google did not provide an email address");

			const existingUserGrant = await db
				.query("accessGrants")
				.withIndex("by_user", (q) => q.eq("userId", args.userId))
				.unique();

			const grant = await db
				.query("accessGrants")
				.withIndex("by_email", (q) => q.eq("email", email))
				.unique();

			if (existingUserGrant && existingUserGrant._id !== grant?._id) {
				throw new Error("This account is linked to another access grant");
			}

			// No grant: finish authentication so the app can route denied users to /unauthorized.
			if (!grant) return;

			const signedInUser = await db.get(args.userId);

			if (!signedInUser) throw new Error("User profile was not created");

			if (signedInUser.customName && signedInUser.customName !== signedInUser.name) {
				await db.patch(args.userId, { name: signedInUser.customName });
			}

			if (grant.status !== "ACTIVE") return;

			if (grant.userId && grant.userId !== args.userId) {
				throw new Error("This access grant is linked to another account");
			}

			await saveGrant(db, {
				email: grant.email,
				grant,
				userId: args.userId,
				state: stateOf(grant),
			});
		},
	},
});

export { auth, signIn, signOut, isAuthenticated };

// Convex Auth's own store handler. `_handler` is private Convex API, so keep
// `@convex-dev/auth` and `convex` on versions where it still exists.
type ConvexAuthStoreHandler = (
	ctx: MutationCtx,
	args: { args: unknown },
	// oxlint-disable-next-line anti-slop/no-unknown-returns -- passed back to Convex Auth untouched
) => Promise<unknown>;

const convexAuthHandler = (
	// SAFETY: the check below fails the deploy if `_handler` is ever missing.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	convexAuthStore as typeof convexAuthStore & {
		_handler?: ConvexAuthStoreHandler;
	}
)._handler;

// Fail the deploy, not the first sign-in, if an upgrade drops it.
if (!convexAuthHandler) {
	throw new Error("Convex Auth's store no longer exposes `_handler`");
}

/**
 * Convex Auth calls `auth:store` by name, so this replaces its store. On a PR
 * preview it saves the verifier signature the Google callback will look up
 * (see previewGoogle.ts); everything else goes to Convex Auth unchanged.
 */
export const store = internalMutation({
	// Convex Auth's own argument validator isn't exported, and `_handler` skips
	// validation, so these arguments go unchecked. Only Convex Auth's own
	// functions call this internal mutation.
	args: { args: v.any() },
	// Whatever Convex Auth's handler returns for each call type.
	returns: v.any(),
	handler: async (ctx, { args }) => {
		const signature = verifierSignature.safeParse(args);

		return await convexAuthHandler(ctx, {
			args: signature.success
				? previewVerifierSignature(signature.data, previewEnv())
				: args,
		});
	},
});
