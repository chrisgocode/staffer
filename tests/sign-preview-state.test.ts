import { describe, expect, test } from "bun:test";
import { previewOriginFromState } from "../convex/previewOAuthState";

const SCRIPT = `${import.meta.dir}/../scripts/sign-preview-state.ts`;
const SECRET = "test-secret";
const ORIGIN = "https://happy-animal-123.convex.site";

/** Runs the script the way CI does: secret in the environment, origin in argv. */
function sign(origin: string | undefined, secret: string | undefined) {
	const env = { ...process.env };
	delete env.PREVIEW_OAUTH_STATE_SECRET;

	if (secret !== undefined) env.PREVIEW_OAUTH_STATE_SECRET = secret;

	const result = Bun.spawnSync(
		["bun", SCRIPT, ...(origin === undefined ? [] : [origin])],
		{ env },
	);

	return {
		exitCode: result.exitCode,
		stdout: result.stdout.toString().trim(),
		stderr: result.stderr.toString(),
	};
}

describe("sign-preview-state script", () => {
	test("prints a state the forwarder accepts for that origin", async () => {
		const { exitCode, stdout } = sign(ORIGIN, SECRET);

		expect(exitCode).toBe(0);
		expect(await previewOriginFromState(SECRET, stdout)).toBe(ORIGIN);
	});

	test("fails without the secret in the environment", () => {
		for (const secret of [undefined, ""]) {
			const { exitCode, stdout, stderr } = sign(ORIGIN, secret);
			expect(exitCode).toBe(1);
			expect(stdout).toBe("");
			expect(stderr).toContain("PREVIEW_OAUTH_STATE_SECRET is not set");
		}
	});

	test("fails without an origin", () => {
		const { exitCode, stderr } = sign(undefined, SECRET);

		expect(exitCode).toBe(1);
		expect(stderr).toContain("Usage:");
	});

	test("fails for an origin the forwarder would refuse", () => {
		for (const origin of [
			"https://happy-animal-123.convex.cloud",
			"https://happy-animal-123.convex.site/",
			"http://happy-animal-123.convex.site",
		]) {
			const { exitCode, stdout, stderr } = sign(origin, SECRET);
			expect(exitCode).toBe(1);
			expect(stdout).toBe("");
			expect(stderr).toContain("Not a bare https://*.convex.site origin");
		}
	});
});
