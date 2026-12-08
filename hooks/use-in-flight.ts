import { useState } from "react";

/**
 * Which rows have a request running, and which kind. Calling `begin` for a
 * row that already has one returns false, so a repeat click does nothing.
 */
export function useInFlight<Kind extends string>() {
	const [rows, setRows] = useState<ReadonlyMap<string, Kind>>(new Map());

	const begin = (key: string, kind: Kind) => {
		if (rows.has(key)) return false;
		setRows((current) => new Map(current).set(key, kind));

		return true;
	};

	const end = (key: string) =>
		setRows((current) => {
			const next = new Map(current);
			next.delete(key);

			return next;
		});

	return { rows, begin, end };
}
