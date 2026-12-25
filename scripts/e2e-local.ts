import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { acquireE2eLock } from "./e2e-lock";

const LOCK_PATH = "/tmp/staffer-e2e.lock";
const CONVEX_LOG = "/tmp/staffer-e2e-convex.log";
const STEP_PID_FILE = "/tmp/staffer-e2e-step.pid";
const CONVEX_READY = "Convex functions ready";
const CONVEX_READY_TIMEOUT_MS = 180_000;
const STOP_GRACE_MS = 5000;
const STEP_TEARDOWN_LIMIT_S = 60;
const PORTS_PLAYWRIGHT_STARTS = [3100, 8765];

function isListening(port: number) {
	return new Promise<boolean>((resolve) => {
		const socket = connect({ port, host: "localhost" });
		socket.once("connect", () => {
			socket.destroy();
			resolve(true);
		});
		socket.once("error", () => resolve(false));
	});
}

async function refuseLeftoverServers() {
	const listening = await Promise.all(PORTS_PLAYWRIGHT_STARTS.map(isListening));
	const busyPort = PORTS_PLAYWRIGHT_STARTS.find((_, index) => listening[index]);

	if (busyPort !== undefined) {
		throw new Error(
			`Port ${busyPort} is already serving, probably a server left behind by another checkout. Playwright would reuse it and test that checkout's code. Stop it first (lsof -i :${busyPort}).`,
		);
	}
}

function startConvexBackend() {
	rmSync(CONVEX_LOG, { force: true });
	rmSync(STEP_PID_FILE, { force: true });

	const stopEverythingWhenThisProcessDies = [
		`bunx convex dev --typecheck disable --codegen disable --tail-logs always > ${CONVEX_LOG} 2>&1 &`,
		`while kill -0 ${process.pid} 2>/dev/null; do sleep 2; done`,
		`step=$(cat ${STEP_PID_FILE} 2>/dev/null)`,
		`if [ -n "$step" ] && kill -INT "$step" 2>/dev/null; then`,
		`  waited=0; while kill -0 "$step" 2>/dev/null && [ $waited -lt ${STEP_TEARDOWN_LIMIT_S} ]; do sleep 1; waited=$((waited + 1)); done`,
		"fi",
		"kill -TERM 0",
	].join("\n");

	return spawn("sh", ["-c", stopEverythingWhenThisProcessDies], {
		detached: true,
		stdio: "ignore",
		env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
	});
}

async function waitForConvexReady(
	deadline = Date.now() + CONVEX_READY_TIMEOUT_MS,
): Promise<void> {
	if (
		existsSync(CONVEX_LOG) &&
		readFileSync(CONVEX_LOG, "utf8").includes(CONVEX_READY)
	) {
		return;
	}

	if (Date.now() > deadline) {
		throw new Error(
			`The local Convex backend did not become ready. Its log is ${CONVEX_LOG}.`,
		);
	}

	await Bun.sleep(500);

	return waitForConvexReady(deadline);
}

function groupIsAlive(pid: number) {
	try {
		process.kill(-pid, 0);

		return true;
	} catch {
		return false;
	}
}

async function waitForGroupToExit(pid: number, deadline: number) {
	if (!groupIsAlive(pid) || Date.now() > deadline) return;

	await Bun.sleep(100);
	await waitForGroupToExit(pid, deadline);
}

async function stopGroup(pid: number) {
	if (!groupIsAlive(pid)) return;

	process.kill(-pid, "SIGTERM");
	await waitForGroupToExit(pid, Date.now() + STOP_GRACE_MS);

	if (groupIsAlive(pid)) process.kill(-pid, "SIGKILL");
}

function exitCodeOf(child: ChildProcess) {
	return new Promise<number>((resolve) =>
		child.once("exit", (code) => resolve(code ?? 1)),
	);
}

let backend: ChildProcess | undefined;
let currentStep: ChildProcess | undefined;

async function runStep(command: string, args: string[]) {
	const step = spawn(command, args, { detached: true, stdio: "inherit" });

	currentStep = step;

	if (step.pid !== undefined) writeFileSync(STEP_PID_FILE, String(step.pid));
	const code = await exitCodeOf(step);

	currentStep = undefined;
	rmSync(STEP_PID_FILE, { force: true });

	return code;
}

const release = await acquireE2eLock(LOCK_PATH, {
	onWait: (holder) =>
		console.info(
			`Waiting for the browser test run in ${holder.cwd} (pid ${holder.pid}) to finish...`,
		),
});

async function cleanUp() {
	if (backend?.pid !== undefined) await stopGroup(backend.pid);
	release();
}

async function stopOnSignal() {
	const step = currentStep;

	if (step && step.exitCode === null) {
		const stepExited = exitCodeOf(step);

		step.kill("SIGINT");
		await stepExited;
	}

	await cleanUp();
	process.exit(130);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
	process.once(signal, () => void stopOnSignal());
}

let exitCode = 1;

try {
	await refuseLeftoverServers();
	backend = startConvexBackend();
	await waitForConvexReady();

	exitCode = await runStep("bun", ["scripts/setup-e2e-convex-env.ts"]);

	if (exitCode === 0) {
		exitCode = await runStep("node_modules/.bin/playwright", [
			"test",
			...process.argv.slice(2),
		]);
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
} finally {
	await cleanUp();
}

process.exit(exitCode);
