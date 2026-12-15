import { expect, test } from "bun:test";
import { listedTests, planShards, playwrightReport, recordedDurations } from "../scripts/e2e-shards";

const spec = (title: string, projects: Record<string, number | "skipped">) => ({
	title,
	tests: Object.entries(projects).map(([projectName, duration]) => ({
		projectName,
		expectedStatus: duration === "skipped" ? "skipped" : "passed",
		results: duration === "skipped" ? [] : [{ duration }],
	})),
});

const report = playwrightReport.parse({
	suites: [
		{
			file: "admin.spec.ts",
			specs: [spec("creates an event", { phone: 9000, desktop: 8000 })],
			suites: [
				{
					title: "shared count",
					specs: [spec("counts one", { phone: 3000 }), spec("counts two", { phone: 3000 })],
				},
			],
		},
		{
			file: "student.spec.ts",
			specs: [
				spec("signs up", { phone: 2000 }),
				spec("installs the app", { phone: "skipped" }),
				spec("opens the schedule", { phone: 1000 }),
			],
		},
	],
});

const tests = listedTests(report);
const durations = recordedDurations(report);

test("lists every test with its project, file and title path", () => {
	expect(tests.map(({ id }) => id)).toEqual([
		"[phone] › admin.spec.ts › creates an event",
		"[desktop] › admin.spec.ts › creates an event",
		"[phone] › admin.spec.ts › shared count › counts one",
		"[phone] › admin.spec.ts › shared count › counts two",
		"[phone] › student.spec.ts › signs up",
		"[phone] › student.spec.ts › installs the app",
		"[phone] › student.spec.ts › opens the schedule",
	]);
});

test("records how long each test took in seconds", () => {
	expect(durations["[phone] › admin.spec.ts › creates an event"]).toBe(9);
	expect(durations["[phone] › student.spec.ts › installs the app"]).toBeUndefined();
});

test.each([1, 2, 3, 4, 7, 10])("every test runs in exactly one of %i shards", (total) => {
	const assigned = planShards(tests, durations, total).flat();

	expect(assigned.toSorted()).toEqual(tests.map(({ id }) => id).toSorted());
});

test("splits the slowest tests across shards", () => {
	const [first, second] = planShards(tests, durations, 2);

	expect(first).toContain("[phone] › admin.spec.ts › creates an event");
	expect(second).toContain("[desktop] › admin.spec.ts › creates an event");
});

test("keeps the tests of a describe block in one shard", () => {
	const holding = planShards(tests, durations, 4).find((shard) =>
		shard.includes("[phone] › admin.spec.ts › shared count › counts one"));

	expect(holding).toEqual([
		"[phone] › admin.spec.ts › shared count › counts one",
		"[phone] › admin.spec.ts › shared count › counts two",
	]);
});

test("gives a test with no recorded time the median time", () => {
	const fresh = listedTests(playwrightReport.parse({
		suites: [{ file: "a.spec.ts", specs: [spec("a", { phone: 0 }), spec("b", { phone: 0 }), spec("c", { phone: 0 })] }],
	}));

	expect(planShards(fresh, { "[phone] › a.spec.ts › a": 10 }, 2)).toEqual([
		["[phone] › a.spec.ts › a", "[phone] › a.spec.ts › c"],
		["[phone] › a.spec.ts › b"],
	]);
});

test("plans the same shards on every runner", () => {
	expect(planShards(tests, durations, 3)).toEqual(planShards(tests.toReversed(), durations, 3));
});
