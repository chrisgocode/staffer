import { useSyncExternalStore } from "react";

const phoneQuery = "(max-width: 767.98px)";

function subscribeToWidth(refresh: () => void) {
	const query = window.matchMedia(phoneQuery);
	query.addEventListener("change", refresh);

	return () => query.removeEventListener("change", refresh);
}

export function usePhone() {
	return useSyncExternalStore(
		subscribeToWidth,
		() => window.matchMedia(phoneQuery).matches,
		() => false,
	);
}
