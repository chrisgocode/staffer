import { spawnSync } from "node:child_process";

const deployment = process.env.CONVEX_DEPLOYMENT ?? "";

const usesHostedDeployment =
	deployment !== "" && !/^(anonymous|local):/.test(deployment);

const args = usesHostedDeployment
	? ["convex", "codegen"]
	: ["convex", "dev", "--once", "--typecheck", "disable"];

const { status } = spawnSync("bunx", args, {
	stdio: "inherit",
	env: {
		...process.env,
		CONVEX_AGENT_MODE: "anonymous",
		CONVEX_DEPLOY_KEY: "",
		CONVEX_SELF_HOSTED_URL: "",
		CONVEX_SELF_HOSTED_ADMIN_KEY: "",
	},
});

process.exit(status ?? 1);
