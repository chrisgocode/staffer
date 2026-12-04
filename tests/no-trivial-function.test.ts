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

const flagged: Record<string, string> = {
	isRecord:
		'export function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }',
	isMissing:
		"export const isMissing = (value: unknown) => value === undefined || value === null;",
	isError:
		"export const isError = function (value: unknown) { return value instanceof Error; };",
	hasTitle:
		'export function hasTitle(issue: object) { return "title" in issue; }',
	isList: "export function isList(value: unknown) { return Array.isArray(value); }",
};

const allowed: Record<string, string> = {
	"inline callback": "export const kept = [1, null].filter((value) => value !== null);",
	"comparison with domain values":
		'export function isRole(value: string) { return value === "STUDENT" || value === "ADMIN"; }',
	"method call": 'export function isFilled(text: string) { return text.trim() !== ""; }',
	"more than one statement":
		"export function isNull(value: unknown) { console.info(value); return value === null; }",
	"check on something other than its parameters":
		'export function isBrowser() { return typeof window !== "undefined"; }',
	"nullish coalescing": "export const orNull = (value: unknown) => value ?? null;",
};

let dir: string;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "no-trivial-function-"));
	writeFileSync(
		join(dir, ".oxlintrc.json"),
		JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: [PLUGIN],
			rules: { "staffer/no-trivial-function": "error" },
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

describe("staffer/no-trivial-function", () => {
	test.each(Object.entries(flagged))("flags %s", (name, code) => {
		expect(lint(code)).toEqual([
			`\`${name}\` only wraps a shape check on its parameters. Inline the check where it's used instead of naming it.`,
		]);
	});

	test.each(Object.entries(allowed))("allows a %s", (_, code) => {
		expect(lint(code)).toEqual([]);
	});
});
