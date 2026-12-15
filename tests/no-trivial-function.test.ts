import { describe, expect, test } from "bun:test";
import { lintFixtures } from "./support/lint-fixtures";

const flagged = {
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

const allowed = {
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

const lint = lintFixtures("staffer/no-trivial-function", [
	...Object.values(flagged),
	...Object.values(allowed),
]);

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
