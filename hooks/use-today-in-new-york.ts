import { newYorkMinute } from "@/lib/next-up";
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

export function useTodayInNewYork() {
	return useSyncExternalStore(subscribe, dateInNewYork, dateInNewYork);
}

export function useNewYorkMinute() {
	return useSyncExternalStore(subscribe, newYorkMinute, newYorkMinute);
}
