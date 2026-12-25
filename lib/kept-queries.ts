export const KEEP_QUERY_MS = 300_000;
export const KEPT_QUERY_LIMIT = 16;

type QueryKeeperOptions = {
	keepMs: number;
	limit: number;
	startTimer: (run: () => void, ms: number) => () => void;
};

type LiveQuery = {
	subscribe: (onUpdate: () => void) => () => void;
	hasFailed: () => boolean;
};

export function createQueryKeeper({ keepMs, limit, startTimer }: QueryKeeperOptions) {
	const viewers = new Map<string, number>();
	const kept = new Map<string, () => void>();

	const drop = (key: string) => {
		const release = kept.get(key);

		kept.delete(key);
		release?.();
	};

	const keep = (key: string, query: LiveQuery) => {
		if (query.hasFailed()) return;

		const unsubscribe = query.subscribe(() => {
			if (query.hasFailed()) drop(key);
		});

		const cancelTimer = startTimer(() => drop(key), keepMs);

		kept.set(key, () => {
			cancelTimer();
			unsubscribe();
		});

		for (const oldest of kept.keys()) {
			if (kept.size <= limit) break;

			drop(oldest);
		}
	};

	const subscribe = (key: string, query: LiveQuery, onUpdate: () => void) => {
		const unsubscribe = query.subscribe(onUpdate);

		viewers.set(key, (viewers.get(key) ?? 0) + 1);
		drop(key);

		return () => {
			const remaining = (viewers.get(key) ?? 1) - 1;

			if (remaining > 0) {
				viewers.set(key, remaining);
			} else {
				viewers.delete(key);
				keep(key, query);
			}

			unsubscribe();
		};
	};

	return { subscribe };
}
