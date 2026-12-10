import { describe, expect, test } from "bun:test";
import { localConvexEnv } from "../scripts/local-convex-env";

const deployKeys = {
	CONVEX_DEPLOY_KEY: "prod:happy-cat-123|key",
	CONVEX_DEPLOYMENT_TOKEN: "token",
};

describe("the e2e setup script's deployment guard", () => {
	test.each(["local:local-chris-staffer", "anonymous:anonymous-agent"])(
		"a local deployment (%s) is allowed",
		(deployment) => {
			const env = localConvexEnv({
				CONVEX_DEPLOYMENT: deployment,
				SITE_URL: "kept",
			});

			expect(env.CONVEX_DEPLOYMENT).toBe(deployment);
			expect(env.SITE_URL).toBe("kept");
		},
	);

	test("deploy keys are blanked, so the CLI cannot reach production through them", () => {
		const env = localConvexEnv({
			...deployKeys,
			CONVEX_DEPLOYMENT: "anonymous:anonymous-agent",
			CONVEX_SELF_HOSTED_URL: "https://convex.example.com",
			CONVEX_SELF_HOSTED_ADMIN_KEY: "admin",
		});

		expect(env).toMatchObject({
			CONVEX_DEPLOY_KEY: "",
			CONVEX_DEPLOYMENT_TOKEN: "",
			CONVEX_SELF_HOSTED_URL: "",
			CONVEX_SELF_HOSTED_ADMIN_KEY: "",
		});
	});

	test.each([
		{ CONVEX_DEPLOYMENT: "prod:happy-cat-123" },
		{ CONVEX_DEPLOYMENT: "dev:happy-cat-123", ...deployKeys },
		{ CONVEX_DEPLOYMENT: "anonymous:happy-cat-123" },
		{ CONVEX_DEPLOYMENT: "local:local-a:b" },
		{ CONVEX_SELF_HOSTED_URL: "http://127.0.0.1:3210" },
		{ ...deployKeys },
		{},
	])("any other deployment is refused: %o", (env) => {
		expect(() => localConvexEnv(env)).toThrow(
			"Refusing to run against a non-local Convex deployment",
		);
	});
});
