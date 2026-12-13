import { useRef, useState } from "react";

export function useAcknowledgement<Kind extends string>(durationMs = 2000) {
	const [shown, setShown] = useState<Kind | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

	const show = (kind: Kind) => {
		clearTimeout(timer.current);
		setShown(kind);
		timer.current = setTimeout(() => setShown(null), durationMs);
	};

	return { shown, show };
}
