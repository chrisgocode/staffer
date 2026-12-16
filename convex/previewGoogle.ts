import { customFetch } from "@auth/core";
import Google from "@auth/core/providers/google";
import { z } from "zod";
import type { env } from "./_generated/server";

const CONVEX_AUTH_VERIFIER_WHEN_PKCE_COOKIE_MISSING = "decoy";

type GoogleEnv = Partial<
	Pick<
		typeof env,
		| "E2E_TEST"
		| "E2E_GOOGLE_ISSUER"
		| "PREVIEW_OAUTH_CALLBACK_URL"
		| "PREVIEW_OAUTH_STATE"
	>
>;

function mockIssuer(env: GoogleEnv) {
	return env.E2E_TEST === "1" && env.E2E_GOOGLE_ISSUER
		? env.E2E_GOOGLE_ISSUER
		: null;
}

function previewSettings(env: GoogleEnv) {
	if (mockIssuer(env)) return null;

	const {
		PREVIEW_OAUTH_CALLBACK_URL: forwarderUrl,
		PREVIEW_OAUTH_STATE: state,
	} = env;

	return forwarderUrl && state ? { forwarderUrl, state } : null;
}

export function googleProvider(env: GoogleEnv) {
	const issuer = mockIssuer(env);

	if (issuer) return Google({ issuer });

	const preview = previewSettings(env);

	return preview ? previewGoogle(preview.forwarderUrl, preview.state) : Google;
}

function previewGoogle(forwarderUrl: string, state: string) {
	return {
		...Google({
			authorization: { params: { redirect_uri: forwarderUrl, state } },
		}),
		[customFetch]: fetchWithCodeExchangeRedirectedTo(forwarderUrl),
	};
}

function fetchWithCodeExchangeRedirectedTo(forwarderUrl: string) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return (async (input: RequestInfo | URL, init?: RequestInit) => {
		const body = init?.body;

		const isCodeExchange =
			body instanceof URLSearchParams && body.has("redirect_uri");

		if (isCodeExchange) body.set("redirect_uri", forwarderUrl);
		const response = await fetch(input, init);

		if (isCodeExchange && !response.ok) {
			await logRejectedCodeExchange(response, body);
		}

		return response;
	}) as typeof fetch;
}

async function logRejectedCodeExchange(
	response: Response,
	codeExchange: URLSearchParams,
) {
	const pkceCookie =
		codeExchange.get("code_verifier") ===
		CONVEX_AUTH_VERIFIER_WHEN_PKCE_COOKIE_MISSING
			? "missing"
			: "present";

	console.error(
		`Google rejected the preview code exchange (${response.status}, PKCE cookie ${pkceCookie}): ${await response.clone().text()}`,
	);
}

export const verifierSignature = z.looseObject({
	type: z.literal("verifierSignature"),
	signature: z.string(),
});

export type VerifierSignature = z.infer<typeof verifierSignature>;

export function previewVerifierSignature(
	args: VerifierSignature,
	env: GoogleEnv,
): VerifierSignature {
	const preview = previewSettings(env);

	if (!preview) return args;

	const signatureTheCallbackComputes = args.signature.replace(
		` ${preview.state}`,
		"",
	);

	return { ...args, signature: signatureTheCallbackComputes };
}
