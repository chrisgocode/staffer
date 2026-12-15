import type { Page } from "@playwright/test";
import { expect, expectMobileBasics, test } from "./fixtures";

async function comeBackToTheTab(page: Page) {
	await expect(async () => {
		const checked = page.waitForRequest("**/api/version", { timeout: 1000 });

		await page.evaluate(() => window.dispatchEvent(new Event("focus")));
		await checked;
	}).toPass();
}

test("an open tab on the deployed version is not asked to refresh", async ({ signIn }) => {
	const { page } = await signIn("student");
	const answered = page.waitForResponse("**/api/version");

	await comeBackToTheTab(page);
	await answered;

	await expect(page.getByText("NC Staffer has been updated")).toHaveCount(0);
});

test("an open tab learns about each new deployment when the user comes back, Later waits for the next one and Refresh reloads", async ({
	signIn,
}) => {
	const { page } = await signIn("student");

	await page.route("**/api/version", (route) => route.fulfill({ json: { version: "a-newer-deployment" } }));
	await comeBackToTheTab(page);

	const notice = page.getByRole("listitem").filter({ hasText: "NC Staffer has been updated" });

	await expect(notice).toBeVisible();
	await expect(notice).toContainText("Refresh to get the latest version.");

	const tabBarBox = await page.getByRole("navigation", { name: "Main" }).boundingBox();

	await expect
		.poll(async () => {
			const noticeBox = await notice.boundingBox();

			return (noticeBox?.y ?? 0) + (noticeBox?.height ?? 0);
		})
		.toBeLessThanOrEqual(tabBarBox?.y ?? 0);
	await expectMobileBasics(page);

	await notice.getByRole("button", { name: "Later" }).click();
	await expect(notice).toHaveCount(0);
	await comeBackToTheTab(page);
	await expect(page.getByText("NC Staffer has been updated")).toHaveCount(0);

	await page.unroute("**/api/version");
	await page.route("**/api/version", (route) => route.fulfill({ json: { version: "an-even-newer-deployment" } }));
	await comeBackToTheTab(page);
	await expect(notice).toBeVisible();

	await page.unroute("**/api/version");
	await page.evaluate(() => {
		Object.assign(window, { beforeRefresh: true });
	});
	await notice.getByRole("button", { name: "Refresh" }).click();

	await expect.poll(() => page.evaluate(() => "beforeRefresh" in window)).toBe(false);
	await expect(notice).toHaveCount(0);
});
