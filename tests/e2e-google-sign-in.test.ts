import Google from "@auth/core/providers/google";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import {
	googleProvider,
	previewVerifierSignature,
} from "../convex/previewGoogle";
import { oauthOptions, signInStep } from "./support/convex-auth-oauth";

const MOCK_ISSUER = "http://localhost:8765";

const FORWARDER =
	"https://prod-animal-456.convex.site/api/preview-oauth/callback/google";

const STATE = "aHR0cHM6Ly9oYXBweS1hbmltYWwtMTIzLmNvbnZleC5zaXRl.c2lnbmF0dXJl";

const E2E_ENV = { E2E_TEST: "1", E2E_GOOGLE_ISSUER: MOCK_ISSUER };

const PREVIEW_ENV = {
	PREVIEW_OAUTH_CALLBACK_URL: FORWARDER,
	PREVIEW_OAUTH_STATE: STATE,
};

const LOCAL_SITE = "http://127.0.0.1:3211";

const TEST_ENV = {
	CONVEX_SITE_URL: LOCAL_SITE,
	AUTH_GOOGLE_ID: "e2e",
	AUTH_GOOGLE_SECRET: "e2e",
};

const realFetch = globalThis.fetch;

const savedEnv = Object.fromEntries(
	Object.keys(TEST_ENV).map((key) => [key, process.env[key]]),
);

beforeEach(() => {
	Object.assign(process.env, TEST_ENV);
});

afterEach(() => {
	for (const [key, value] of Object.entries(savedEnv)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}

	globalThis.fetch = realFetch;
	mock.restore();
});

function fakeMockIssuer(input: RequestInfo | URL) {
	const url = input instanceof Request ? input.url : String(input);

	if (url === `${MOCK_ISSUER}/.well-known/openid-configuration`) {
		return Promise.resolve(
			Response.json({
				issuer: MOCK_ISSUER,
				authorization_endpoint: `${MOCK_ISSUER}/authorize`,
				token_endpoint: `${MOCK_ISSUER}/token`,
				jwks_uri: `${MOCK_ISSUER}/jwks`,
				code_challenge_methods_supported: ["S256"],
			}),
		);
	}

	throw new Error(`Unexpected request to ${url}`);
}

function stubMockIssuer() {
	globalThis.fetch = Object.assign(fakeMockIssuer, { preconnect: () => {} });
}

describe("Google sign-in in browser tests", () => {
	test("uses the mock issuer only when E2E_TEST is 1 and an issuer is set", () => {
		expect(googleProvider(E2E_ENV)).not.toBe(Google);
		expect(googleProvider(E2E_ENV)).toMatchObject({
			id: "google",
			options: { issuer: MOCK_ISSUER },
		});
	});

	test("ignores a stray issuer without E2E_TEST=1", () => {
		expect(googleProvider({ E2E_GOOGLE_ISSUER: MOCK_ISSUER })).toBe(Google);

		for (const flag of ["0", "true", ""]) {
			expect(
				googleProvider({ E2E_TEST: flag, E2E_GOOGLE_ISSUER: MOCK_ISSUER }),
			).toBe(Google);
		}
	});

	test("ignores E2E_TEST=1 without an issuer", () => {
		expect(googleProvider({ E2E_TEST: "1" })).toBe(Google);
		expect(googleProvider({ E2E_TEST: "1", E2E_GOOGLE_ISSUER: "" })).toBe(
			Google,
		);
	});

	test("keeps the provider id google, so the real account-linking path runs", () => {
		expect(googleProvider(E2E_ENV)).toMatchObject({ id: "google" });
	});

	test("sends the browser to the mock issuer's account picker", async () => {
		stubMockIssuer();
		const options = await oauthOptions(googleProvider(E2E_ENV), "google");

		const { redirect } = await signInStep(options);

		const url = new URL(redirect);
		expect(url.origin + url.pathname).toBe(`${MOCK_ISSUER}/authorize`);
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
		expect(url.searchParams.get("client_id")).toBe("e2e");
	});

	test("takes no preview branch even when the preview variables are also set", async () => {
		stubMockIssuer();
		const env = { ...E2E_ENV, ...PREVIEW_ENV };
		const options = await oauthOptions(googleProvider(env), "google");

		const { redirect, signature } = await signInStep(options);

		const url = new URL(redirect);
		expect(url.searchParams.get("redirect_uri")).toBe(
			`${LOCAL_SITE}/api/auth/callback/google`,
		);
		expect(url.searchParams.get("state")).not.toBe(STATE);

		const verifierSignature = {
			type: "verifierSignature" as const,
			signature: `${signature} ${STATE}`,
		};

		expect(previewVerifierSignature(verifierSignature, env)).toEqual(
			verifierSignature,
		);
	});

	test("still takes the preview branch on a preview", () => {
		expect(googleProvider(PREVIEW_ENV)).not.toBe(Google);
		expect(googleProvider(PREVIEW_ENV)).toMatchObject({
			options: { authorization: { params: { redirect_uri: FORWARDER } } },
		});
	});
});
