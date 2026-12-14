import { useCallback, useSyncExternalStore } from "react";

export function usePhone() {
	return useViewport("(max-width: 767.98px)");
}

export function useViewport(query: string) {
	const subscribe = useCallback((refresh: () => void) => {
		const media = window.matchMedia(query);
		media.addEventListener("change", refresh);

		return () => media.removeEventListener("change", refresh);
	}, [query]);

	return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
