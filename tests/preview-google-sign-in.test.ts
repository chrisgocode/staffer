import Google from "@auth/core/providers/google";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import { internal } from "../convex/_generated/api";
import { googleProvider } from "../convex/previewGoogle";
import {
	callbackStep,
	oauthOptions,
	signInStep,
} from "./support/convex-auth-oauth";
import { newBackend } from "./support/convex";

const PREVIEW_SITE = "https://happy-animal-123.convex.site";

const FORWARDER =
	"https://prod-animal-456.convex.site/api/preview-oauth/callback/google";

// Shaped like a real signed state, which has a dot in it.
const STATE = "aHR0cHM6Ly9oYXBweS1hbmltYWwtMTIzLmNvbnZleC5zaXRl.c2lnbmF0dXJl";
const ISSUER = "https://accounts.google.com";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const CLIENT_ID = "preview-client-id";

const PREVIEW_ENV = {
	PREVIEW_OAUTH_CALLBACK_URL: FORWARDER,
	PREVIEW_OAUTH_STATE: STATE,
};

const TEST_ENV = {
	CONVEX_SITE_URL: PREVIEW_SITE,
	AUTH_GOOGLE_ID: CLIENT_ID,
	AUTH_GOOGLE_SECRET: "preview-client-secret",
	...PREVIEW_ENV,
};

function stubFetch(respond: (url: string, init?: RequestInit) => Response) {
	const fakeFetch = (input: RequestInfo | URL, init?: RequestInit) =>
		Promise.resolve(
			respond(input instanceof Request ? input.url : String(input), init),
		);

	// Bun's fetch type has a `preconnect` member the code under test never uses.
	globalThis.fetch = Object.assign(fakeFetch, { preconnect: () => {} });
}

function base64UrlJson(value: Record<string, string | number>) {
	return Buffer.from(JSON.stringify(value)).toString("base64url");
}

// Google, as far as Convex Auth talks to it: discovery and the code exchange.
function stubGoogle() {
	const tokenRequests: URLSearchParams[] = [];
	stubFetch((url, init) => {
		if (url === `${ISSUER}/.well-known/openid-configuration`) {
			return Response.json({
				issuer: ISSUER,
				authorization_endpoint: `${ISSUER}/o/oauth2/v2/auth`,
				token_endpoint: TOKEN_ENDPOINT,
				jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
				code_challenge_methods_supported: ["S256"],
			});
		}

		if (url === TOKEN_ENDPOINT) {
			tokenRequests.push(
				new URLSearchParams(
					init?.body instanceof URLSearchParams ? init.body : undefined,
				),
			);
			const now = Math.floor(Date.now() / 1000);

			const idToken = [
				base64UrlJson({ alg: "RS256" }),
				base64UrlJson({
					iss: ISSUER,
					aud: CLIENT_ID,
					sub: "google-sam",
					email: "sam.student@bu.edu",
					name: "Sam Student",
					iat: now,
					exp: now + 3600,
				}),
				"signature",
			].join(".");

			return Response.json({
				access_token: "access-token",
				token_type: "Bearer",
				id_token: idToken,
			});
		}

		throw new Error(`Unexpected request to ${url}`);
	});

	return tokenRequests;
}

function previewOptions() {
	return oauthOptions(googleProvider(PREVIEW_ENV), "google");
}

function cookieJar(cookies: Array<{ name: string; value: string }>) {
	return Object.fromEntries(cookies.map(({ name, value }) => [name, value]));
}

/** What a promise rejected with, or null if it resolved. */
function rejection(promise: Promise<unknown>) {
	return promise.then(
		() => null,
		(cause: unknown) => cause,
	);
}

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
	// Undoes the console spies.
	mock.restore();
});

describe("Google sign-in on a preview", () => {
	test("sends Google to production's forwarder with the signed state", async () => {
		stubGoogle();

		const { redirect } = await signInStep(await previewOptions());

		const url = new URL(redirect);
		expect(url.origin + url.pathname).toBe(`${ISSUER}/o/oauth2/v2/auth`);
		expect(url.searchParams.get("redirect_uri")).toBe(FORWARDER);
		expect(url.searchParams.get("state")).toBe(STATE);
		expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
	});

	test("completes through the forwarder and signs the user in", async () => {
		const tokenRequests = stubGoogle();
		const t = newBackend();
		// `signIn("google")` creates a verifier before redirecting to the
		// sign-in route.
		const verifier = await t.run((ctx) => ctx.db.insert("authVerifiers", {}));

		// The sign-in route, on the preview's own host.
		const signIn = await signInStep(await previewOptions());
		await t.mutation(internal.auth.store, {
			args: {
				type: "verifierSignature",
				verifier,
				signature: signIn.signature,
			},
		});

		// The callback, as production's forwarder passes it on from Google.
		const callback = await callbackStep(
			{ code: "google-code", state: STATE },
			cookieJar(signIn.cookies),
			await previewOptions(),
		);

		expect(tokenRequests).toHaveLength(1);
		expect(tokenRequests[0].get("redirect_uri")).toBe(FORWARDER);
		expect(tokenRequests[0].get("code")).toBe("google-code");
		expect(tokenRequests[0].get("code_verifier")).not.toBe("decoy");

		const saved = await t.run((ctx) => ctx.db.get(verifier));
		expect(saved?.signature).toBe(callback.signature);

		await t.mutation(internal.auth.store, {
			args: {
				type: "userOAuth",
				provider: "google",
				providerAccountId: callback.profile.sub,
				profile: {
					email: callback.profile.email,
					name: callback.profile.name,
				},
				signature: callback.signature,
			},
		});

		const account = await t.run((ctx) =>
			ctx.db
				.query("authAccounts")
				.withIndex("providerAndAccountId", (q) =>
					q.eq("provider", "google").eq("providerAccountId", "google-sam"),
				)
				.unique(),
		);

		expect(account).not.toBeNull();
	});

	test("a rejected code exchange logs Google's reason", async () => {
		stubGoogle();
		const signIn = await signInStep(await previewOptions());
		// Built before Google starts refusing, since building it runs discovery.
		const options = await previewOptions();
		stubFetch(() =>
			Response.json(
				{ error: "invalid_client", error_description: "Unauthorized" },
				{ status: 401 },
			),
		);
		const logged = spyOn(console, "error").mockImplementation(() => {});

		const error = await rejection(
			callbackStep(
				{ code: "google-code", state: STATE },
				cookieJar(signIn.cookies),
				options,
			),
		);

		expect(error).toBeInstanceOf(Error);
		expect(logged).toHaveBeenCalledWith(
			expect.stringContaining(
				'(401, PKCE cookie present): {"error":"invalid_client"',
			),
		);
	});

	test("a code exchange without the PKCE cookie says the cookie is missing", async () => {
		stubGoogle();
		const options = await previewOptions();
		stubFetch(() => Response.json({ error: "invalid_grant" }, { status: 400 }));
		const logged = spyOn(console, "error").mockImplementation(() => {});

		const error = await rejection(
			callbackStep({ code: "google-code", state: STATE }, {}, options),
		);

		expect(error).toBeInstanceOf(Error);
		expect(logged).toHaveBeenCalledWith(
			expect.stringContaining("(400, PKCE cookie missing)"),
		);
	});
});

describe("Google sign-in outside a preview", () => {
	test("is the plain Google provider unless both preview variables are set", () => {
		expect(googleProvider({})).toBe(Google);
		expect(googleProvider({ PREVIEW_OAUTH_CALLBACK_URL: FORWARDER })).toBe(
			Google,
		);
		expect(googleProvider({ PREVIEW_OAUTH_STATE: STATE })).toBe(Google);
		expect(
			googleProvider({
				PREVIEW_OAUTH_CALLBACK_URL: "",
				PREVIEW_OAUTH_STATE: "",
			}),
		).toBe(Google);
	});

	test("stores the verifier signature unchanged", async () => {
		delete process.env.PREVIEW_OAUTH_STATE;
		const t = newBackend();
		const verifier = await t.run((ctx) => ctx.db.insert("authVerifiers", {}));

		await t.mutation(internal.auth.store, {
			args: {
				type: "verifierSignature",
				verifier,
				signature: `pkce-verifier ${STATE}`,
			},
		});

		const row = await t.run((ctx) => ctx.db.get(verifier));
		expect(row?.signature).toBe(`pkce-verifier ${STATE}`);
	});
});
