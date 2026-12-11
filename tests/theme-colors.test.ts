import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import themeColors from "../lib/theme-colors.json";


const styles = readFileSync("app/globals.css", "utf8");

const manifest = z
	.object({ theme_color: z.string(), background_color: z.string() })
	.parse(JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")));

function backgroundToken(selector: string) {
	const block = styles.split(`${selector} {`)[1]?.split("}")[0] ?? "";

	return /--bg:\s*(#[0-9a-f]{6});/.exec(block)?.[1] ?? "";
}

describe("theme colours", () => {
	test("the light theme colour is the light background token", () => {
		expect(themeColors.light).toBe(backgroundToken(":root"));
	});

	test("the dark theme colour is the dark background token", () => {
		expect(themeColors.dark).toBe(backgroundToken(".dark"));
	});

	test("the manifest opens on the light background", () => {
		expect(manifest.theme_color).toBe(themeColors.light);
		expect(manifest.background_color).toBe(themeColors.light);
	});
});
