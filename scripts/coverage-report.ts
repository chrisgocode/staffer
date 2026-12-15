import { appendFileSync } from "node:fs";
import { pullRequestTests } from "./affected-tests";

const COVERAGE_DIR = "coverage";
const SOURCE_GLOB = "{convex,lib}/**/*.{ts,tsx}";
const TABLE_RULE = /^-+\|[-|]+$/;

export function unloadedModules(sourceFiles: string[], lcov: string): string[] {
	const loaded = new Set(
		lcov
			.split("\n")
			.filter((line) => line.startsWith("SF:"))
			.map((line) => line.slice("SF:".length).trim()),
	);

	return sourceFiles
		.filter(
			(file) =>
				!file.includes("/_generated/") &&
				!file.endsWith(".d.ts") &&
				!loaded.has(file),
		)
		.toSorted();
}

export function coverageTable(testOutput: string): string {
	const lines = testOutput.split("\n");
	const first = lines.findIndex((line) => TABLE_RULE.test(line));
	const last = lines.findLastIndex((line) => TABLE_RULE.test(line));

	return first === -1 ? "" : lines.slice(first, last + 1).join("\n");
}

export function coverageReport(testOutput: string, unloaded: string[]): string {
	return [
		"## Test coverage (report only)",
		"",
		"```",
		coverageTable(testOutput) || "No coverage table in the test output.",
		"```",
		"",
		`### Modules no test loaded (${unloaded.length})`,
		"",
		"Bun leaves these out of the table above. Generated code is excluded.",
		"",
		...(unloaded.length === 0
			? ["Every module in `convex/` and `lib/` was loaded by a test."]
			: unloaded.map((file) => `- \`${file}\``)),
		"",
	].join("\n");
}

export function reportFailure(reason: string): string {
	return [
		"## Test coverage (report only)",
		"",
		`Warning: the coverage report could not be built (${reason}). The test result is unaffected.`,
		"",
	].join("\n");
}

if (import.meta.main) {
	const selected = process.env.SELECT_AFFECTED_TESTS === "true"
		? await pullRequestTests().catch(() => null)
		: null;

	console.info(selected ? `Affected tests: ${selected.join(", ")}` : "Running all unit tests");

	const tests = Bun.spawn(
		[
			"bun",
			"test",
			...(selected?.map((path) => `./${path}`) ?? ["tests"]),
			"--coverage",
			"--coverage-reporter=text",
			"--coverage-reporter=lcov",
			`--coverage-dir=${COVERAGE_DIR}`,
		],
		{ stdout: "inherit", stderr: "pipe" },
	);

	let testOutput = "";

	for await (const chunk of tests.stderr) {
		process.stderr.write(chunk);
		testOutput += new TextDecoder().decode(chunk, { stream: true });
	}

	const exitCode = await tests.exited;

	let report: string;

	try {
		const sourceFiles = await Array.fromAsync(new Bun.Glob(SOURCE_GLOB).scan("."));
		const lcov = await Bun.file(`${COVERAGE_DIR}/lcov.info`).text();

		report = selected
			? `## Affected tests only (${selected.length} files)\n\n\`\`\`\n${coverageTable(testOutput)}\n\`\`\`\n`
			: coverageReport(testOutput, unloadedModules(sourceFiles, lcov));
	} catch (error) {
		report = reportFailure(String(error));
	}

	try {
		if (process.env.GITHUB_STEP_SUMMARY) {
			appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
		}
	} catch (error) {
		console.warn(`Could not write the coverage report to the job summary: ${String(error)}`);
	}

	console.info(`\n${report}`);
	process.exit(exitCode);
}
