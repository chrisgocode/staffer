import { convexAuth } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { normalizeEmail } from "./accessControl";
import { demoProviders } from "./demoAccounts";
import { saveGrant, stateOf } from "./grantLifecycle";
import {
	type GoogleEnv,
	googleProvider,
	previewVerifierSignature,
	verifierSignature,
} from "./previewGoogle";

function googleEnv(): GoogleEnv {
	return {
		E2E_TEST: process.env.E2E_TEST,
		E2E_GOOGLE_ISSUER: process.env.E2E_GOOGLE_ISSUER,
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
	providers: [googleProvider(googleEnv()), ...demoProviders(process.env)],
	callbacks: {
		async afterUserCreatedOrUpdated(ctx, args) {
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

			const finishSignInSoTheAppCanShowUnauthorized = !grant;

			if (finishSignInSoTheAppCanShowUnauthorized) return;

			const signedInUser = await db.get(args.userId);

			if (!signedInUser) throw new Error("User profile was not created");

			const googleOverwroteTheirChosenName =
				signedInUser.customName !== undefined &&
				signedInUser.customName !== "" &&
				signedInUser.customName !== signedInUser.name;

			if (googleOverwroteTheirChosenName) {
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

type ConvexAuthStoreHandler = (
	ctx: MutationCtx,
	args: { args: unknown },
	// oxlint-disable-next-line anti-slop/no-unknown-returns
) => Promise<unknown>;

const convexAuthPrivateStoreHandler = (
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	convexAuthStore as typeof convexAuthStore & {
		_handler?: ConvexAuthStoreHandler;
	}
)._handler;

if (!convexAuthPrivateStoreHandler) {
	throw new Error("Convex Auth's store no longer exposes `_handler`");
}

export const store = internalMutation({
	args: { args: v.any() },
	returns: v.any(),
	handler: async (ctx, { args }) => {
		const signature = verifierSignature.safeParse(args);

		return await convexAuthPrivateStoreHandler(ctx, {
			args: signature.success
				? previewVerifierSignature(signature.data, googleEnv())
				: args,
		});
	},
});
