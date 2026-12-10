const LOCAL_DEPLOYMENT = /^(local:local-|anonymous:anonymous-)[^:]+$/;

export type ProcessEnv = Record<string, string | undefined>;

export function localConvexEnv<Env extends ProcessEnv>(env: Env) {
	const deployment = env.CONVEX_DEPLOYMENT ?? "";

	if (!LOCAL_DEPLOYMENT.test(deployment)) {
		throw new Error(
			`Refusing to run against a non-local Convex deployment (CONVEX_DEPLOYMENT=${deployment || "unset"}). Start one with CONVEX_AGENT_MODE=anonymous bunx convex dev.`,
		);
	}

	return {
		...env,
		CONVEX_DEPLOY_KEY: "",
		CONVEX_DEPLOYMENT_TOKEN: "",
		CONVEX_SELF_HOSTED_URL: "",
		CONVEX_SELF_HOSTED_ADMIN_KEY: "",
	};
}
