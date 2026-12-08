import { describe, expect, test } from "bun:test";
import {
	previewOriginFromState,
	signPreviewState,
} from "../convex/previewOAuthState";

const SECRET = "test-secret";
const ORIGIN = "https://happy-animal-123.convex.site";

function base64Url(text: string) {
	return btoa(text)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
}

describe("preview OAuth state", () => {
	test("is the origin and its HMAC-SHA256, both base64url", async () => {
		// HMAC-SHA256("test-secret", ORIGIN), computed independently with openssl.
		expect(await signPreviewState(SECRET, ORIGIN)).toBe(
			`${base64Url(ORIGIN)}.pWRa3MEufI6aqGnFdpX219UpsIkPHPABBhWYMa4Z72c`,
		);
	});

	test("a signed state gives back its origin", async () => {
		const state = await signPreviewState(SECRET, ORIGIN);

		expect(await previewOriginFromState(SECRET, state)).toBe(ORIGIN);
	});

	test("a regional convex.site origin is accepted", async () => {
		const origin = "https://happy-animal-123.eu-west-1.convex.site";
		const state = await signPreviewState(SECRET, origin);

		expect(await previewOriginFromState(SECRET, state)).toBe(origin);
	});

	test("a state signed with another secret is rejected", async () => {
		const state = await signPreviewState("other-secret", ORIGIN);

		expect(await previewOriginFromState(SECRET, state)).toBeNull();
	});

	test("a state with a tampered signature or swapped origin is rejected", async () => {
		const signature = "pWRa3MEufI6aqGnFdpX219UpsIkPHPABBhWYMa4Z72c";
		const tampered = "qWRa3MEufI6aqGnFdpX219UpsIkPHPABBhWYMa4Z72c";

		expect(
			await previewOriginFromState(SECRET, `${base64Url(ORIGIN)}.${signature}`),
		).toBe(ORIGIN);
		expect(
			await previewOriginFromState(SECRET, `${base64Url(ORIGIN)}.${tampered}`),
		).toBeNull();
		expect(
			await previewOriginFromState(
				SECRET,
				`${base64Url("https://other-animal-456.convex.site")}.${signature}`,
			),
		).toBeNull();
	});

	test("no state verifies with an empty or missing secret", async () => {
		const state = await signPreviewState(SECRET, ORIGIN);

		expect(await previewOriginFromState(undefined, state)).toBeNull();
		expect(await previewOriginFromState("", state)).toBeNull();
	});

	test("a signed origin that is not a bare https convex.site origin is rejected", async () => {
		const origins = [
			"http://happy-animal-123.convex.site",
			"https://evil.example",
			"https://convex.site.evil.example",
			"https://evilconvex.site",
			"https://happy-animal-123.convex.cloud",
			"https://happy-animal-123.convex.site:8443",
			"https://happy-animal-123.convex.site:443",
			"https://happy-animal-123.convex.site/",
			"https://happy-animal-123.convex.site/api/auth",
			"https://happy-animal-123.convex.site?next=1",
			"https://happy-animal-123.convex.site#top",
			"https://user@happy-animal-123.convex.site",
			"https://user:pass@happy-animal-123.convex.site",
			"HTTPS://HAPPY-ANIMAL-123.CONVEX.SITE",
			"not a url",
		];

		const verified = await Promise.all(
			origins.map(async (origin) =>
				previewOriginFromState(SECRET, await signPreviewState(SECRET, origin)),
			),
		);

		expect(verified).toEqual(origins.map(() => null));
	});

	test("a malformed state is rejected", async () => {
		const state = await signPreviewState(SECRET, ORIGIN);

		const malformed = [
			null,
			undefined,
			"",
			".",
			"no-separator",
			state.split(".")[0],
			`${state}.extra`,
			"!!!.???",
			`${base64Url(ORIGIN)}.`,
		];

		const verified = await Promise.all(
			malformed.map((candidate) => previewOriginFromState(SECRET, candidate)),
		);

		expect(verified).toEqual(malformed.map(() => null));
	});
});
