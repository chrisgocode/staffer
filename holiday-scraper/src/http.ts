/** `fetch`, but a network error says which service and call it came from. */
export async function fetchOrExplain(
	url: string | URL,
	service: string,
	method: string,
	init: RequestInit = {},
): Promise<Response> {
	try {
		return await fetch(url, { ...init, method });
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		const { pathname } = new URL(url);
		throw new Error(`Couldn't reach ${service} for ${method} ${pathname}: ${reason}`, {
			cause: error,
		});
	}
}
