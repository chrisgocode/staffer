import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acquireE2eLock } from "../scripts/e2e-lock";

let directory: string;
let lockPath: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), "e2e-lock-test-"));
	lockPath = join(directory, "e2e.lock");
});

afterEach(() => {
	rmSync(directory, { recursive: true, force: true });
});

function exitedPid() {
	const child = Bun.spawnSync(["true"]);

	return child.pid;
}

describe("the machine-wide browser test lock", () => {
	test("a second run waits until the first run releases the lock", async () => {
		const releaseFirst = await acquireE2eLock(lockPath, { pollMs: 10 });
		let secondStarted = false;

		const second = acquireE2eLock(lockPath, { pollMs: 10 }).then((release) => {
			secondStarted = true;

			return release;
		});

		await Bun.sleep(50);
		expect(secondStarted).toBe(false);

		releaseFirst();
		const releaseSecond = await second;

		expect(secondStarted).toBe(true);
		releaseSecond();
	});

	test("a waiting run is told which checkout holds the lock", async () => {
		const releaseFirst = await acquireE2eLock(lockPath, { pollMs: 10 });
		const holders: string[] = [];

		const second = acquireE2eLock(lockPath, {
			pollMs: 10,
			onWait: (holder) => holders.push(holder.cwd),
		});

		await Bun.sleep(30);
		releaseFirst();
		(await second)();

		expect(holders).toEqual([process.cwd()]);
	});

	test("a lock left by a run that no longer exists is taken over", async () => {
		writeFileSync(
			lockPath,
			JSON.stringify({ pid: exitedPid(), cwd: "/gone/worktree" }),
		);

		const release = await acquireE2eLock(lockPath, { pollMs: 10 });

		release();
	});
});
