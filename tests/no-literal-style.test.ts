import { describe, expect, test } from "bun:test";
import { lintFixtures } from "./support/lint-fixtures";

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

const lint = lintFixtures("staffer/no-literal-style", [
	...Object.values(flagged),
	...Object.values(allowed),
]);

describe("staffer/no-literal-style", () => {
	test.each(Object.entries(flagged))("flags a %s", (_, code) => {
		expect(lint(code)).toHaveLength(1);
	});

	test.each(Object.entries(allowed))("allows %s", (_, code) => {
		expect(lint(code)).toEqual([]);
	});
});
