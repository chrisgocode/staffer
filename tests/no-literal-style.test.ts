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

const flagged = {
	"palette colour class": 'export const box = "bg-red-500 p-2";',
	"palette colour class with opacity":
		'export const box = "border-blue-500/50 p-2";',
	"palette colour behind variants":
		'export const box = "dark:hover:text-amber-600";',
	"white class": 'export const box = "bg-white p-2";',
	"black class with opacity": 'export const box = "bg-black/50";',
	"arbitrary hex colour class": 'export const box = "text-[#ff00aa]";',
	"hex colour in a style value": 'export const style = { color: "#ff00aa" };',
	"rgb colour in a style value":
		'export const style = { color: "rgb(1, 2, 3)" };',
	"arbitrary radius": 'export const box = "rounded-[4px]";',
	"radius with a side and an arbitrary size":
		'export const box = "rounded-t-[1.4rem]";',
	"bare radius": 'export const box = "rounded border";',
	"radius outside the tokens": 'export const box = "rounded-2xl";',
	"palette colour inside a template literal":
		"export const box = `p-2 bg-green-600 ${1}`;",
};

const allowed = {
	"colour role classes": 'export const box = "bg-surface text-ok border-line";',
	"soft role classes with opacity":
		'export const box = "bg-warn-soft text-danger/90";',
	"staff colour classes": 'export const box = "bg-staff-3/20 border-staff-3/50";',
	"variants on roles": 'export const box = "dark:hover:bg-accent-soft";',
	"transparent and current":
		'export const box = "bg-transparent text-current";',
	"radius tokens": 'export const box = "rounded-md rounded-full rounded-lg";',
	"radius tokens with a side": 'export const box = "rounded-tl-sm rounded-t-xl";',
	"no radius": 'export const box = "rounded-none";',
	"a page anchor": 'export const anchor = "#main-content";',
	"a lone word rounded": 'export const word = "rounded";',
	"an issue number": 'export const reference = "tracked in #131";',
	"plain prose": 'export const sentence = "Whites and reds, blacks too";',
	"prose naming tokens in brackets":
		'export const hint = "Use a radius token (rounded-md, rounded-full)";',
};

let dir: string;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "no-literal-style-"));
	writeFileSync(
		join(dir, ".oxlintrc.json"),
		JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: [PLUGIN],
			rules: { "staffer/no-literal-style": "error" },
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

describe("staffer/no-literal-style", () => {
	test.each(Object.entries(flagged))("flags a %s", (_, code) => {
		expect(lint(code)).toHaveLength(1);
	});

	test.each(Object.entries(allowed))("allows %s", (_, code) => {
		expect(lint(code)).toEqual([]);
	});
});
