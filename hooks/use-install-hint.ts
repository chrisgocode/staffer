import { useSyncExternalStore } from "react";
import { shouldShowInstallHint } from "@/lib/install-hint";

const DISMISSED_KEY = "install-hint-dismissed";
const STANDALONE_QUERY = "(display-mode: standalone)";

const listeners = new Set<() => void>();
let dismissedThisSession = false;

function subscribe(listener: () => void) {
	listeners.add(listener);
	window.addEventListener("storage", listener);

	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

function storedDismissal() {
	try {
		return localStorage.getItem(DISMISSED_KEY) === "true";
	} catch {
		return false;
	}
}

function currentlyShown() {
	return shouldShowInstallHint({
		userAgent: navigator.userAgent,
		maxTouchPoints: navigator.maxTouchPoints,
		standalone:
			matchMedia(STANDALONE_QUERY).matches ||
			("standalone" in navigator && navigator.standalone === true),
		dismissed: dismissedThisSession || storedDismissal(),
	});
}

function dismiss() {
	dismissedThisSession = true;

	try {
		localStorage.setItem(DISMISSED_KEY, "true");
	} catch (error) {
		console.warn("Could not remember that the install hint was dismissed", error);
	}

	for (const listener of listeners) listener();
}

export function useInstallHint() {
	const shown = useSyncExternalStore(subscribe, currentlyShown, () => false);

	return { shown, dismiss };
}
