"use client";

import { useEffect, useRef, useState } from "react";

export function useLeaveGuard(active: boolean) {
	const [heldLink, setHeldLink] = useState<HTMLAnchorElement | null>(null);
	const released = useRef(false);

	useEffect(() => {
		const warnBeforeUnload = (event: BeforeUnloadEvent) => {
			if (active && !released.current) event.preventDefault();
		};

		const holdLink = (event: MouseEvent) => {
			const isPlainClick =
				event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

			const link = event.target instanceof Element ? event.target.closest("a[href]") : null;

			if (!active || released.current || !isPlainClick || !(link instanceof HTMLAnchorElement)) {
				return;
			}

			const destination = new URL(link.href);

			if (
				link.target === "_blank" ||
				destination.origin !== location.origin ||
				destination.pathname === location.pathname
			) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			setHeldLink(link);
		};

		window.addEventListener("beforeunload", warnBeforeUnload);
		document.addEventListener("click", holdLink, true);

		return () => {
			window.removeEventListener("beforeunload", warnBeforeUnload);
			document.removeEventListener("click", holdLink, true);
		};
	}, [active]);

	return {
		isHolding: heldLink !== null,
		stay: () => setHeldLink(null),
		leave: () => {
			released.current = true;
			heldLink?.click();
			setHeldLink(null);
		},
	};
}
