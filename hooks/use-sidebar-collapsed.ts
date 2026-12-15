import { useSyncExternalStore } from "react";

const COLLAPSED_KEY = "sidebar-collapsed";

const listeners = new Set<() => void>();
let collapsedThisSession: boolean | null = null;

function subscribe(listener: () => void) {
	listeners.add(listener);
	window.addEventListener("storage", listener);

	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

function storedCollapsed() {
	try {
		return localStorage.getItem(COLLAPSED_KEY) === "true";
	} catch {
		return false;
	}
}

function currentlyCollapsed() {
	return collapsedThisSession ?? storedCollapsed();
}

function toggle() {
	const collapsed = !currentlyCollapsed();
	collapsedThisSession = collapsed;

	try {
		localStorage.setItem(COLLAPSED_KEY, String(collapsed));
	} catch (error) {
		console.warn("Could not remember the sidebar state", error);
	}

	for (const listener of listeners) listener();
}

export function useSidebarCollapsed() {
	const collapsed = useSyncExternalStore(subscribe, currentlyCollapsed, () => false);

	return { collapsed, toggle };
}
