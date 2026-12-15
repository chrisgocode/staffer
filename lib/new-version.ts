import { z } from "zod";

export const VERSION_POLL_MS = 60_000;
const VERSION_CHECK_TIMEOUT_MS = 10_000;

const versionResponse = z.object({ version: z.string().min(1) });

type VersionWatchOptions = {
	currentVersion: string;
	isVisible: () => boolean;
	fetchVersion: (signal: AbortSignal) => Promise<string | null>;
	startTimer: (run: () => void, ms: number) => () => void;
	onNewVersion: (version: string) => void;
};

type Check = { controller: AbortController; cancelTimeout: () => void };

export async function fetchDeployedVersion(signal: AbortSignal) {
	const response = await fetch("/api/version", { cache: "no-store", signal });

	if (!response.ok) return null;

	const body: unknown = await response.json().catch(() => null);

	return versionResponse.safeParse(body).data?.version ?? null;
}

export function createVersionWatch({
	currentVersion,
	isVisible,
	fetchVersion,
	startTimer,
	onNewVersion,
}: VersionWatchOptions) {
	const seen = new Set([currentVersion]);
	let pending: Check | null = null;
	let stopped = false;

	const settle = (check: Check, version: string | null) => {
		if (pending !== check) return;

		pending = null;
		check.cancelTimeout();

		if (!version || seen.has(version)) return;

		seen.add(version);
		onNewVersion(version);
	};

	const check = () => {
		if (stopped || pending || !isVisible()) return;

		const current: Check = { controller: new AbortController(), cancelTimeout: () => {} };

		pending = current;
		current.cancelTimeout = startTimer(() => {
			current.controller.abort();
			settle(current, null);
		}, VERSION_CHECK_TIMEOUT_MS);

		fetchVersion(current.controller.signal).then(
			(version) => settle(current, version),
			() => settle(current, null),
		);
	};

	const stop = () => {
		stopped = true;
		pending?.cancelTimeout();
		pending?.controller.abort();
		pending = null;
	};

	return { check, stop };
}
