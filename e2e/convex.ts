import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { config } from "dotenv";
import { localConvexEnv } from "../scripts/local-convex-env";

config({ path: ".env.local", quiet: true });

const run = promisify(execFile);

export type AccessGrant = {
	role: "ADMIN" | "STUDENT";
	canManageEvents: boolean;
};

async function convexRun(functionName: string, args: Record<string, string | boolean>) {
	await run("bunx", ["convex", "run", functionName, JSON.stringify(args)], {
		env: localConvexEnv(process.env),
	});
}

export async function seedAccessGrant(email: string, grant: AccessGrant) {
	await convexRun("e2e:seedAccessGrant", { email, ...grant });
}

export async function purgeAccount(email: string) {
	await convexRun("e2e:purgeAccount", { email });
}
