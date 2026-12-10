import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";

const PLUGIN = resolve(import.meta.dir, "../lint/staffer-plugin.mts");
const OXLINT = resolve(import.meta.dir, "../node_modules/.bin/oxlint");

const oxlintReport = z.object({
	diagnostics: z.array(z.object({ message: z.string() })),
});

const NO_COMMENTS_MESSAGE =
	"Remove this comment. Make the code say it instead: rename, extract a well-named function or constant, or simplify.";

const flagged = {
	"line comment": "// the answer\nexport const answer = 42;",
	"trailing line comment": "export const answer = 42; // the answer",
	"block comment": "/* the answer */\nexport const answer = 42;",
	"JSDoc comment": "/**\n * The answer.\n */\nexport const answer = 42;",
	"commented-out code": "// export const question = 6 * 7;\nexport const answer = 42;",
	"reason after a lint directive":
		"// oxlint-disable-next-line no-debugger -- still debugging\ndebugger;",
	"prose after a lint directive":
		"// eslint-disable-next-line because the api is odd\ndebugger;",
	"reason after a TypeScript directive":
		'// @ts-expect-error not in the types\nexport const length: number = "four";',
};

const allowed = {
	"lint directive": "// oxlint-disable-next-line no-debugger\ndebugger;",
	"block lint directive": "/* eslint-disable no-debugger */\ndebugger;",
	"lint directive naming several plugin rules":
		"// oxlint-disable-next-line no-debugger, @convex-dev/no-filter-in-query\ndebugger;",
	"TypeScript directive":
		'// @ts-expect-error\nexport const length: number = "four";',
	"URL inside a string": 'export const docs = "https://example.com/a//b";',
};

let dir: string;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "no-comments-"));
	writeFileSync(
		join(dir, ".oxlintrc.json"),
		JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: [PLUGIN],
			rules: { "staffer/no-comments": "error" },
		}),
	);
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
});

function lint(code: string): string[] {
	const file = join(dir, `${crypto.randomUUID()}.ts`);
	writeFileSync(file, code);

	const result = Bun.spawnSync([
		OXLINT,
		"-c",
		join(dir, ".oxlintrc.json"),
		"--format",
		"json",
		file,
	]);

	const report = oxlintReport.parse(JSON.parse(result.stdout.toString()));

	return report.diagnostics.map((diagnostic) => diagnostic.message);
}

describe("staffer/no-comments", () => {
	test.each(Object.entries(flagged))("flags a %s", (_, code) => {
		expect(lint(code)).toEqual([NO_COMMENTS_MESSAGE]);
	});

	test.each(Object.entries(allowed))("allows a %s", (_, code) => {
		expect(lint(code)).toEqual([]);
	});
});
