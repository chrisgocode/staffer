import { describe, expect, test } from "bun:test";
import {
	coverageReport,
	coverageTable,
	reportFailure,
	unloadedModules,
} from "../scripts/coverage-report";

const LCOV = `TN:
SF:convex/events.ts
end_of_record
TN:
SF:lib/access.ts
end_of_record
`;

describe("unloadedModules", () => {
	test("lists the modules in convex/ and lib/ that the lcov report does not mention", () => {
		expect(
			unloadedModules(
				["convex/events.ts", "convex/users.ts", "lib/access.ts", "lib/utils.ts"],
				LCOV,
			),
		).toEqual(["convex/users.ts", "lib/utils.ts"]);
	});

	test("leaves out generated code and type declarations", () => {
		expect(
			unloadedModules(
				["convex/_generated/api.js", "convex/_generated/server.d.ts", "lib/types.d.ts"],
				LCOV,
			),
		).toEqual([]);
	});

	test("lists nothing when every module was loaded", () => {
		expect(unloadedModules(["convex/events.ts", "lib/access.ts"], LCOV)).toEqual([]);
	});
});

describe("coverageTable", () => {
	test("picks Bun's coverage table out of the test output", () => {
		const output = [
			"tests/a.test.ts:",
			"(pass) a thing works",
			"---------------|---------|---------",
			"File           | % Funcs | % Lines ",
			"---------------|---------|---------",
			"All files      |  100.00 |  100.00 ",
			" lib/access.ts |  100.00 |  100.00 ",
			"---------------|---------|---------",
			"",
			" 1 pass",
		].join("\n");

		expect(coverageTable(output)).toBe(
			[
				"---------------|---------|---------",
				"File           | % Funcs | % Lines ",
				"---------------|---------|---------",
				"All files      |  100.00 |  100.00 ",
				" lib/access.ts |  100.00 |  100.00 ",
				"---------------|---------|---------",
			].join("\n"),
		);
	});

	test("is empty when the output has no coverage table", () => {
		expect(coverageTable("(pass) a thing works\n 1 pass")).toBe("");
	});
});

describe("coverageReport", () => {
	const OUTPUT = [
		"---|---",
		"File | % Lines",
		"---|---",
		"All files | 100.00",
		"---|---",
	].join("\n");

	test("shows the table and lists each unloaded module", () => {
		const report = coverageReport(OUTPUT, ["lib/utils.ts", "convex/users.ts"]);

		expect(report).toContain("All files | 100.00");
		expect(report).toContain("### Modules no test loaded (2)");
		expect(report).toContain("- `lib/utils.ts`");
		expect(report).toContain("- `convex/users.ts`");
	});

	test("says so when every module was loaded", () => {
		expect(coverageReport(OUTPUT, [])).toContain(
			"Every module in `convex/` and `lib/` was loaded by a test.",
		);
	});
});

describe("reportFailure", () => {
	test("warns that the report is missing and that the test result is unaffected", () => {
		const report = reportFailure("ENOENT: coverage/lcov.info");

		expect(report).toContain("ENOENT: coverage/lcov.info");
		expect(report).toContain("The test result is unaffected.");
	});
});
