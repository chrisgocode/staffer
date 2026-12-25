import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";
import { googleIssuer } from "./e2e/config";

config({ path: ".env.local", quiet: true });

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const inCi = Boolean(process.env.CI);

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: true,
	workers: inCi ? undefined : 2,
	forbidOnly: inCi,
	retries: inCi ? 2 : 0,
	failOnFlakyTests: inCi,
	reporter: inCi
		? [
			["github"],
			["list"],
			["html", { open: "never" }],
			["json", { outputFile: "test-results/durations.json" }],
		]
		: "list",
	use: {
		baseURL,
		trace: "on-first-retry",
		launchOptions: { args: ["--font-render-hinting=none"] },
	},
	projects: [
		{
			name: "phone",
			use: {
				...devices["Pixel 7"],
				viewport: { width: 375, height: 667 },
			},
		},
		{
			name: "desktop",
			use: devices["Desktop Chrome"],
			testMatch: /\.desktop\.spec\.ts$/,
		},
	],
	webServer: [
		{
			command: inCi ? "bun run start:e2e" : "bun run start:e2e:local",
			url: baseURL,
			reuseExistingServer: !inCi,
			timeout: 300_000,
		},
		{
			command: "bun e2e/mock-google-issuer.ts",
			url: `${googleIssuer}/.well-known/openid-configuration`,
			reuseExistingServer: !inCi,
		},
	],
});
