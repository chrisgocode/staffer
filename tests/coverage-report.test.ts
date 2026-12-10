import { describe, expect, test } from "bun:test";
import { coverageTable, unloadedModules } from "../scripts/coverage-report";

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
