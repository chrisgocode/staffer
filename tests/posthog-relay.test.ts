import { describe, expect, test } from "bun:test";
import { RELAY_PATH, postHogRelayRequest } from "../lib/posthog-relay";

const PROJECT_TOKEN_AUTHORIZATION = "Bearer phc_oUU2jTFkpdTkx8AtyjJ7FDMVK3dmdRv7TnP5NMu8rzB8";

function fromBrowser(path: string, init?: RequestInit) {
	return new Request(`https://nc-staffer.com${RELAY_PATH}${path}`, init);
}

describe("relaying browser analytics to PostHog through our own domain", () => {
	test("the SDK's scripts and remote config come from PostHog's assets host", async () => {
		expect((await postHogRelayRequest(fromBrowser("/static/array.js"))).url).toBe(
			"https://us-assets.i.posthog.com/static/array.js",
		);
		expect((await postHogRelayRequest(fromBrowser("/array/phc_abc/config.js"))).url).toBe(
			"https://us-assets.i.posthog.com/array/phc_abc/config.js",
		);
	});

	test("events go to PostHog's ingestion host with their trailing slash and query string", async () => {
		expect((await postHogRelayRequest(fromBrowser("/e/?ip=0&ver=1.463.0"))).url).toBe(
			"https://us.i.posthog.com/e/?ip=0&ver=1.463.0",
		);
	});

	test("a student's sign-in cookies and app credentials never reach PostHog", async () => {
		const relayed = await postHogRelayRequest(
			fromBrowser("/e/", {
				method: "POST",
				headers: {
					cookie: "__convexAuthJWT=secret; __convexAuthRefreshToken=secret",
					authorization: "Bearer convex-session-token",
				},
			}),
		);

		expect(relayed.headers.get("cookie")).toBeNull();
		expect(relayed.headers.get("authorization")).toBeNull();
	});

	test("PostHog still gets what it needs: the project token, its own headers, the body format and the visitor's IP", async () => {
		const relayed = await postHogRelayRequest(
			fromBrowser("/i/v1/e", {
				method: "POST",
				headers: {
					authorization: PROJECT_TOKEN_AUTHORIZATION,
					"PostHog-Sdk-Info": "posthog-js/1.463.0",
					"Content-Type": "text/plain",
					"Content-Encoding": "gzip",
					"User-Agent": "Mozilla/5.0 (iPhone)",
					"CF-Connecting-IP": "203.0.113.7",
				},
				body: "{}",
			}),
		);

		expect(relayed.method).toBe("POST");
		expect(Object.fromEntries(relayed.headers)).toEqual({
			authorization: PROJECT_TOKEN_AUTHORIZATION,
			"posthog-sdk-info": "posthog-js/1.463.0",
			"content-type": "text/plain",
			"content-encoding": "gzip",
			"user-agent": "Mozilla/5.0 (iPhone)",
			"x-forwarded-for": "203.0.113.7",
		});
	});
});
