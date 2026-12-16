export const RELAY_PATH = "/relay";

const INGESTION_HOST = "https://us.i.posthog.com";
const ASSETS_HOST = "https://us-assets.i.posthog.com";

const FORWARDED_HEADERS = new Set(["content-type", "content-encoding", "user-agent"]);
const POSTHOG_KEY = /^Bearer ph[csx]_/;

export async function postHogRelayRequest(request: Request) {
	const { pathname, search } = new URL(request.url);
	const path = pathname.slice(RELAY_PATH.length);
	const host = /^\/(static|array)\//.test(path) ? ASSETS_HOST : INGESTION_HOST;
	const headers = new Headers();

	for (const [name, value] of request.headers) {
		const posthogKey = name === "authorization" && POSTHOG_KEY.test(value);

		if (FORWARDED_HEADERS.has(name) || name.startsWith("posthog-") || posthogKey) {
			headers.set(name, value);
		}
	}

	const visitorIp = request.headers.get("cf-connecting-ip");

	if (visitorIp) headers.set("x-forwarded-for", visitorIp);

	return new Request(`${host}${path}${search}`, {
		method: request.method,
		headers,
		body: request.method === "GET" ? null : await request.arrayBuffer(),
	});
}
