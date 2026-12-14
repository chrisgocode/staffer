import { linkSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { z } from "zod";

const LockHolder = z.object({ pid: z.number(), cwd: z.string() });

export type LockHolder = z.infer<typeof LockHolder>;

type LockOptions = {
	pollMs?: number;
	onWait?: (holder: LockHolder) => void;
};

const AlreadyExists = z.object({ code: z.literal("EEXIST") });

const NotPermitted = z.object({ code: z.literal("EPERM") });

function claim(lockPath: string) {
	const draft = `${lockPath}.${process.pid}`;

	writeFileSync(
		draft,
		JSON.stringify({ pid: process.pid, cwd: process.cwd() }),
	);

	try {
		linkSync(draft, lockPath);

		return true;
	} catch (error) {
		if (AlreadyExists.safeParse(error).success) return false;

		throw error;
	} finally {
		rmSync(draft, { force: true });
	}
}

function currentHolder(lockPath: string) {
	try {
		return LockHolder.parse(JSON.parse(readFileSync(lockPath, "utf8")));
	} catch {
		return undefined;
	}
}

function isRunning(pid: number) {
	try {
		process.kill(pid, 0);

		return true;
	} catch (error) {
		return NotPermitted.safeParse(error).success;
	}
}

async function waitForLock(
	lockPath: string,
	{ pollMs = 2000, onWait }: LockOptions,
	announcedPid?: number,
): Promise<void> {
	if (claim(lockPath)) return;

	const holder = currentHolder(lockPath);

	if (!holder || !isRunning(holder.pid)) {
		rmSync(lockPath, { force: true });

		return waitForLock(lockPath, { pollMs, onWait }, announcedPid);
	}

	if (announcedPid !== holder.pid) onWait?.(holder);

	await Bun.sleep(pollMs);

	return waitForLock(lockPath, { pollMs, onWait }, holder.pid);
}

export async function acquireE2eLock(
	lockPath: string,
	options: LockOptions = {},
) {
	await waitForLock(lockPath, options);

	return () => rmSync(lockPath, { force: true });
}
