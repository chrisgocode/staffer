import { useSyncExternalStore } from "react";
import { dateInNewYork } from "@/lib/read-only-schedule";

const REFRESH_INTERVAL_MS = 60_000;

function subscribe(onChange: () => void) {
	const onVisibilityChange = () => {
		if (document.visibilityState === "visible") onChange();
	};

	const interval = setInterval(onChange, REFRESH_INTERVAL_MS);

	window.addEventListener("focus", onChange);
	document.addEventListener("visibilitychange", onVisibilityChange);

	return () => {
		clearInterval(interval);
		window.removeEventListener("focus", onChange);
		document.removeEventListener("visibilitychange", onVisibilityChange);
	};
}

/**
 * Today's New York date (`YYYY-MM-DD`), kept current so a tab left open
 * overnight moves on to the next day: it re-reads the clock when the window
 * regains focus or becomes visible, and once a minute while it stays open.
 */
export function useTodayInNewYork() {
	return useSyncExternalStore(subscribe, dateInNewYork, dateInNewYork);
}
