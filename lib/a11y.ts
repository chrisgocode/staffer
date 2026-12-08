import type { KeyboardEvent } from "react";

/**
 * Keyboard activation for an element given role="button". Ignores keys that
 * bubble up from controls nested inside it.
 */
export function activateOnKey(action: () => void) {
	return (event: KeyboardEvent) => {
		if (event.target !== event.currentTarget) return;

		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			action();
		}
	};
}
