import { useCallback, useRef, useState } from "react";

export function useInFlight<Kind extends string>() {
	const [rows, setRows] = useState<ReadonlyMap<string, Kind>>(new Map());
	const latestRows = useRef(rows);

	const begin = useCallback((key: string, kind: Kind) => {
		if (latestRows.current.has(key)) return false;
		latestRows.current = new Map(latestRows.current).set(key, kind);
		setRows(latestRows.current);

		return true;
	}, []);

	const end = useCallback((key: string) => {
		const next = new Map(latestRows.current);
		next.delete(key);
		latestRows.current = next;
		setRows(next);
	}, []);

	return { rows, begin, end };
}
