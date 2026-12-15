import { useEffect, useState } from "react";

export function useOutOfView(element: Element | null, topOffsetPx: number) {
	const [outOfView, setOutOfView] = useState(false);

	useEffect(() => {
		if (element === null) return undefined;

		const observer = new IntersectionObserver(
			(entries) => setOutOfView(!(entries.at(-1)?.isIntersecting ?? true)),
			{ rootMargin: `-${topOffsetPx}px 0px 0px 0px` },
		);

		observer.observe(element);

		return () => observer.disconnect();
	}, [element, topOffsetPx]);

	return outOfView;
}
