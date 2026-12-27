import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { config } from "dotenv";
import { googleIssuer } from "../e2e/config";
import { localConvexEnv } from "./local-convex-env";

const OPTIMISTIC_CONCURRENCY_FAILURE = "OptimisticConcurrencyControlFailure";
const ATTEMPTS = 5;

config({ path: ".env.local", quiet: true });

const childEnv = localConvexEnv(process.env);
const siteUrl = process.env.E2E_BASE_URL ?? "http://localhost:3100";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
	modulusLength: 2048,
});

const pem = privateKey.export({ type: "pkcs8", format: "pem" });

const jwks = JSON.stringify({
	keys: [{ use: "sig", ...publicKey.export({ format: "jwk" }) }],
});

const vapid = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });

const vapidPublicKey = Buffer.concat([
	Buffer.from([4]),
	Buffer.from(vapid.x ?? "", "base64url"),
	Buffer.from(vapid.y ?? "", "base64url"),
]).toString("base64url");

const directory = mkdtempSync(join(tmpdir(), "e2e-env-"));
const envFile = join(directory, ".env");

writeFileSync(
	envFile,
	[
		"E2E_TEST=1",
		`E2E_GOOGLE_ISSUER=${googleIssuer}`,
		"AUTH_GOOGLE_ID=e2e",
		"AUTH_GOOGLE_SECRET=e2e",
		`SITE_URL=${siteUrl}`,
		`JWT_PRIVATE_KEY="${pem.trimEnd().replaceAll("\n", " ")}"`,
		`JWKS='${jwks}'`,
		`VAPID_PUBLIC_KEY=${vapidPublicKey}`,
		`VAPID_PRIVATE_KEY=${vapid.d ?? ""}`,
	].join("\n"),
);

async function setEnvironment(attempt: number): Promise<number> {
	const result = Bun.spawnSync(
		["bunx", "convex", "env", "set", "--force", "--from-file", envFile],
		{ env: childEnv, stdout: "pipe", stderr: "pipe" },
	);

	const output = `${result.stdout.toString()}${result.stderr.toString()}`;

	process.stdout.write(output);

	const retryable =
		result.exitCode !== 0 &&
		output.includes(OPTIMISTIC_CONCURRENCY_FAILURE) &&
		attempt < ATTEMPTS;

	if (!retryable) return result.exitCode ?? 1;

	await Bun.sleep(500 * attempt);

	return setEnvironment(attempt + 1);
}

const exitCode = await setEnvironment(1);

rmSync(directory, { recursive: true });

process.exit(exitCode);
