import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import themeColors from "../lib/theme-colors.json";

const SOURCE = "public/favicon.svg";
const OUTPUT_DIRECTORY = "public/icons";
const ARTWORK_CENTER = { x: 50, y: 55 };
const ARTWORK_RADIUS = 43;

type Icon = {
	file: string;
	size: number;
	fill: number;
	background: string;
};

const ICONS: Icon[] = [
	{ file: "icon-192.png", size: 192, fill: 0.9, background: "transparent" },
	{ file: "icon-512.png", size: 512, fill: 0.9, background: "transparent" },
	{
		file: "icon-maskable-512.png",
		size: 512,
		fill: 0.8,
		background: themeColors.light,
	},
	{
		file: "apple-touch-icon.png",
		size: 180,
		fill: 0.8,
		background: themeColors.light,
	},
];

function framed(artwork: string, { fill, background, size }: Icon) {
	const half = ARTWORK_RADIUS / fill;

	const viewBox = [
		ARTWORK_CENTER.x - half,
		ARTWORK_CENTER.y - half,
		half * 2,
		half * 2,
	].join(" ");

	const sized = artwork.replace(
		"<svg",
		`<svg width="${size}" height="${size}" viewBox="${viewBox}"`,
	);

	return `<!doctype html><body style="margin:0;background:${background}">${sized}</body>`;
}

const artwork = (await readFile(SOURCE, "utf8")).replace(/viewBox="[^"]*"/, "");
const browser = await chromium.launch();

await Promise.all(
	ICONS.map(async (icon) => {
		const page = await browser.newPage({
			viewport: { width: icon.size, height: icon.size },
		});

		await page.setContent(framed(artwork, icon));
		await page.screenshot({
			path: `${OUTPUT_DIRECTORY}/${icon.file}`,
			omitBackground: icon.background === "transparent",
		});
		await page.close();
	}),
);

await browser.close();
