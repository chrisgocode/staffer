import { describe, expect, test } from "bun:test";
import { lintFixtures } from "./support/lint-fixtures";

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

const lint = lintFixtures("staffer/no-comments", [
	...Object.values(flagged),
	...Object.values(allowed),
]);

describe("staffer/no-comments", () => {
	test.each(Object.entries(flagged))("flags a %s", (_, code) => {
		expect(lint(code)).toEqual([NO_COMMENTS_MESSAGE]);
	});

	test.each(Object.entries(allowed))("allows a %s", (_, code) => {
		expect(lint(code)).toEqual([]);
	});
});
