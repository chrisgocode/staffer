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
		const { pathname } = new URL(url);
		throw new Error(
			`Couldn't reach ${service} for ${method} ${pathname}: ${messageOf(error)}`,
			{ cause: error },
		);
	}
}

export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
