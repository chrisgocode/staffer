import { useState } from "react";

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
