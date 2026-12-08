import { customFetch } from "@auth/core";
import Google from "@auth/core/providers/google";
import { z } from "zod";

// The preview side of Google sign-in forwarded through production (see
// previewOAuthState.ts and http.ts). Convex Auth has no redirect-proxy support,
// so this relies on `authorization.params`, the `customFetch` hook, and the
// verifier signature format. tests/preview-google-sign-in.test.ts catches a
// Convex Auth upgrade that changes one.

/** The deployment's preview sign-in variables. CI sets both on a preview. */
export type PreviewEnv = {
	PREVIEW_OAUTH_CALLBACK_URL?: string;
	PREVIEW_OAUTH_STATE?: string;
};

/** The forwarder and state, only on a preview: production sets neither. */
function previewSettings(env: PreviewEnv) {
	const {
		PREVIEW_OAUTH_CALLBACK_URL: forwarderUrl,
		PREVIEW_OAUTH_STATE: state,
	} = env;

	return forwarderUrl && state ? { forwarderUrl, state } : null;
}

/** The Google provider for this deployment's environment. */
export function googleProvider(env: PreviewEnv) {
	const preview = previewSettings(env);

	// PR previews sign in through production's forwarder.
	return preview ? previewGoogle(preview.forwarderUrl, preview.state) : Google;
}

/**
 * The Google provider for a preview deployment: Google redirects to
 * production's forwarder, carrying the state that names this preview.
 */
function previewGoogle(forwarderUrl: string, state: string) {
	return {
		...Google({
			authorization: { params: { redirect_uri: forwarderUrl, state } },
		}),
		// Convex Auth rebuilds redirect_uri from this deployment's URL for the
		// code exchange, but Google requires the one it redirected to. Inside
		// `Google({...})` this would be dropped: Convex Auth merges options with
		// `for...in`, which skips symbol keys.
		// SAFETY: the hook is only called, never inspected for fetch's
		// extra members.
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		[customFetch]: (async (input: RequestInfo | URL, init?: RequestInit) => {
			const body = init?.body;

			const isCodeExchange =
				body instanceof URLSearchParams && body.has("redirect_uri");

			if (isCodeExchange) body.set("redirect_uri", forwarderUrl);
			const response = await fetch(input, init);

			// Convex Auth logs a failed exchange without Google's reason. An error
			// body holds only an error code and description, no secrets.
			if (isCodeExchange && !response.ok) {
				// Convex Auth sends "decoy" when the browser didn't return the PKCE
				// cookie, the part of this flow the extra redirect puts at risk.
				const pkceCookie =
					body.get("code_verifier") === "decoy" ? "missing" : "present";

				console.error(
					`Google rejected the preview code exchange (${response.status}, PKCE cookie ${pkceCookie}): ${await response.clone().text()}`,
				);
			}

			return response;
		}) as typeof fetch,
	};
}

/** The `auth:store` call that saves a verifier signature. */
export const verifierSignature = z.looseObject({
	type: z.literal("verifierSignature"),
	signature: z.string(),
});

export type VerifierSignature = z.infer<typeof verifierSignature>;

/**
 * The verifier signature to save, as the callback will compute it. Convex Auth
 * signs "<pkce> <state>" on the sign-in leg because the state is on the Google
 * URL, but only "<pkce>" on the callback, since Google's checks don't include
 * state. Off a preview it is saved unchanged.
 */
export function previewVerifierSignature(
	args: VerifierSignature,
	env: PreviewEnv,
): VerifierSignature {
	const preview = previewSettings(env);

	if (!preview) return args;

	return {
		...args,
		signature: args.signature.replace(` ${preview.state}`, ""),
	};
}
