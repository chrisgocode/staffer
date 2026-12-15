import { expect, test } from "bun:test";
import { affectedTests } from "../scripts/affected-tests";

test("a screen logic edit selects direct and transitive tests", async () => {
	const selected = await affectedTests(["lib/schedule-utils.ts"]);

	expect(selected).toContain("tests/schedule-grid.test.ts");
	expect(selected).toContain("tests/people-view.test.ts");
	expect(selected).not.toContain("tests/no-comments.test.ts");
});

test("an edited test selects itself", async () => {
	expect(await affectedTests(["tests/navigation.test.ts"])).toEqual(["tests/navigation.test.ts"]);
});

test.each([
	"convex/events.ts",
	"lib/date-utils.ts",
	"tests/support/setup.ts",
	"bun.lock",
	"lib/missing.ts",
	"lint/staffer-plugin.mts",
])("runs the full suite when a change includes %s", async (file) => {
	expect(await affectedTests(["tests/navigation.test.ts", file])).toBeNull();
});
