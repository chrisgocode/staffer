import { postHogRelayRequest } from "@/lib/posthog-relay";

export const dynamic = "force-dynamic";

async function relay(request: Request) {
	const response = await fetch(await postHogRelayRequest(request));
	const headers = new Headers(response.headers);

	headers.delete("content-encoding");
	headers.delete("content-length");

	return new Response(response.body, { status: response.status, headers });
}

export { relay as GET, relay as POST };
