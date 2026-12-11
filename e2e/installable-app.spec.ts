import type { APIRequestContext, Page } from "@playwright/test";
import { z } from "zod";
import { expect, test } from "./fixtures";

const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;

const manifestSchema = z.object({
	display: z.string(),
	start_url: z.string(),
	icons: z.array(
		z.object({
			src: z.string(),
			sizes: z.string(),
			purpose: z.string().default("any"),
		}),
	),
});

async function fetchUnredirected(request: APIRequestContext, path: string) {
	const response = await request.get(path, { maxRedirects: 0 });

	expect(response.status(), `${path} status`).toBe(200);

	return response;
}

async function linkedHref(page: Page, rel: string) {
	const href = await page.locator(`link[rel="${rel}"]`).getAttribute("href");

	expect(href, `<link rel="${rel}">`).not.toBeNull();

	return href ?? "";
}

async function pngSize(request: APIRequestContext, path: string) {
	const response = await fetchUnredirected(request, path);

	expect(response.headers()["content-type"]).toBe("image/png");

	const bytes = await response.body();

	return [
		bytes.readUInt32BE(PNG_WIDTH_OFFSET),
		bytes.readUInt32BE(PNG_HEIGHT_OFFSET),
	];
}

test("a signed-out visitor can fetch the manifest it links to", async ({
	page,
	request,
}) => {
	await page.goto("/");

	const response = await fetchUnredirected(
		request,
		await linkedHref(page, "manifest"),
	);

	const manifest = manifestSchema.parse(await response.json());

	expect(response.headers()["content-type"]).toContain(
		"application/manifest+json",
	);
	expect(manifest.display).toBe("standalone");
	expect(manifest.start_url).toBe("/");
});

test("the manifest lists a 192 icon, a 512 icon and a maskable 512 icon that are served as PNGs of that size", async ({
	page,
	request,
}) => {
	await page.goto("/");

	const response = await fetchUnredirected(
		request,
		await linkedHref(page, "manifest"),
	);

	const manifest = manifestSchema.parse(await response.json());

	const listed = manifest.icons.map(({ sizes, purpose }) => [sizes, purpose]);

	expect(listed).toEqual(
		expect.arrayContaining([
			["192x192", "any"],
			["512x512", "any"],
			["512x512", "maskable"],
		]),
	);

	await Promise.all(
		manifest.icons.map(async ({ src, sizes }) => {
			const [width, height] = sizes.split("x").map(Number);

			expect(await pngSize(request, src), src).toEqual([width, height]);
		}),
	);
});

test("the page links a 180 Apple touch icon and a theme colour for each colour scheme", async ({
	page,
	request,
}) => {
	await page.goto("/");

	expect(
		await pngSize(request, await linkedHref(page, "apple-touch-icon")),
	).toEqual([180, 180]);

	const schemes = await page
		.locator('meta[name="theme-color"]')
		.evaluateAll((tags) => tags.map((tag) => tag.getAttribute("media")));

	expect(new Set(schemes)).toEqual(
		new Set(["(prefers-color-scheme: light)", "(prefers-color-scheme: dark)"]),
	);
});
