import type { KeyboardEvent } from "react";

export function activateOnKey(action: () => void) {
	return (event: KeyboardEvent) => {
		if (event.target !== event.currentTarget) return;

		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			action();
		}
	};
}
